// Kitap listesi, kitap detay ekranı, kitap formu ve kişisel notlar.
import { el, includesTr, compareTr, comparePage, toast, confirmDialog, choiceDialog, formatDate } from './utils.js';
import { icon } from './icons.js';
import { BOOK_STATUSES, statusLabel } from './database.js';
import { state, bookById, highlightsOf, notesOf, saveBook, deleteBook, saveNote, deleteNote, realBooks, articles } from './store.js';
import { openArticleForm, addArticle, safeUrl, hostOf } from './articles.js';
import { navigate, refresh } from './router.js';
import { button, iconButton, pageHeader, emptyState, cover, bookCard, progressBar, progressInfo, statusChip, highlightCard, field, select } from './ui.js';
import { fileToCover, cleanCoverEdges, canvasToCover } from './scanner.js';
import { lookupIsbn, normalizeIsbn, photoForReading, searchByTitle, resolveRemoteCover } from './bookinfo.js';
import { extractBookInfo, extractBookFromUrl, hasApiKey, slugHint } from './gemini.js';
import { openHighlightEditor } from './highlights.js';
import { exportBook } from './export.js';
import { openPrint } from './print.js';
import { openStoryDialog, openMonthStory, openYearStory, openStreakStory } from './story.js';
import { pendingCallout } from './review.js';
import { reportSection, startReport } from './report.js';
import { tagInput } from './tags.js';
import { renderRich, backlinksToBook, linkChip, wikiButton, relatedEditor, syncBacklinks } from './links.js';
import { relatedBlock } from './ui.js';
import { saveHighlights, findDuplicate } from './store.js';
import { queuePages, pendingInbox } from './bridge.js';
import { formatDate as fmtDay } from './utils.js';

// ---------- Otomatik doldurma (kapak fotoğrafı / ISBN) ----------
function append(parent, ...children) { parent.append(...children.filter(Boolean)); return parent; }
let dlgAbort = null;

function autoFillBox({ f, more, hasCover, setCover }) {
  let ctrl = null;
  const status = el('p', { class: 'autofill-status', role: 'status', 'aria-live': 'polite' });
  const cam = el('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true });
  const gal = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
  const isbnIn = el('input', { inputmode: 'numeric', placeholder: 'ISBN (ör. 9789750726439)', 'aria-label': 'ISBN', maxlength: 20 });
  const online = navigator.onLine !== false, key = hasApiKey();
  const camBtn = button('Kapağın fotoğrafını çek', { icon: 'camera', small: true, variant: 'primary', disabled: !online || !key, onClick: () => cam.click() });
  const galBtn = button('Fotoğraf seç', { icon: 'image', small: true, disabled: !online || !key, onClick: () => gal.click() });
  const findBtn = button('Bul', { icon: 'search', small: true, disabled: !online, onClick: () => byIsbn(isbnIn.value) });
  const urlIn = el('input', { type: 'url', inputmode: 'url', placeholder: 'Kitap bağlantısı (1000kitap, Kitapyurdu, D&R…)', 'aria-label': 'Kitap bağlantısı' });
  const urlBtn = button('Getir', { icon: 'download', small: true, disabled: !online, onClick: () => byUrl(urlIn.value) });
  urlIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); byUrl(urlIn.value); } });
  urlIn.addEventListener('paste', () => setTimeout(() => { if (/^https?:\/\//.test(urlIn.value.trim()) && !urlBtn.disabled) byUrl(urlIn.value); }, 0));
  isbnIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); byIsbn(isbnIn.value); } });

  const say = (text, kind = '') => {
    status.replaceChildren(...[kind === 'busy' ? el('span', { class: 'spinner spinner-sm', 'aria-hidden': 'true' }) : null, text].filter(Boolean));
    status.dataset.kind = kind;
  };
  const busy = on => { [camBtn, galBtn, findBtn, isbnIn, urlBtn, urlIn].forEach(b => { b.disabled = on || ([camBtn, galBtn].includes(b) && !key) || !online; }); };

  /** Yalnızca boş alanları doldurur; doldurulanların adlarını döner. */
  const apply = info => {
    const filled = [];
    const set = (input, value, label) => {
      if (value === null || value === undefined || value === '') return;
      if (String(input.value).trim()) return;
      input.value = String(value);
      filled.push(label);
    };
    set(f.title, info.title, 'kitap adı');
    set(f.author, info.author, 'yazar');
    set(f.publisher, info.publisher, 'yayınevi');
    set(f.isbn, info.isbn && normalizeIsbn(info.isbn) ? normalizeIsbn(info.isbn) : '', 'ISBN');
    set(f.totalPages, info.totalPages, 'sayfa sayısı');
    if (info.cover && !hasCover()) { setCover(info.cover); filled.push('kapak'); }
    if (filled.some(x => ['yayınevi', 'ISBN', 'sayfa sayısı', 'kapak'].includes(x))) more.open = true;
    return filled;
  };

  async function byIsbn(raw, { quiet = false, prefix = [] } = {}) {
    const isbn = normalizeIsbn(raw);
    if (!isbn) { if (!quiet) say('Geçerli bir ISBN değil. 13 (veya 10) haneli numarayı kontrol et.', 'error'); return; }
    ctrl?.abort(); ctrl = new AbortController(); busy(true);
    say('Kataloglarda aranıyor…', 'busy');
    try {
      const r = await lookupIsbn(isbn, { signal: ctrl.signal });
      if (!f.isbn.value.trim()) f.isbn.value = isbn;
      if (!r.found) {
        say(prefix.length ? `Doldurulan: ${prefix.join(', ')}. ISBN kataloglarda bulunamadı; kalan bilgileri elle girebilirsin.` : r.reason === 'offline' ? 'İnternet bağlantısı yok.' : 'Bu ISBN ücretsiz kataloglarda bulunamadı. Kapağın fotoğrafını çekmeyi dene.', r.found ? 'ok' : 'warn');
        return;
      }
      const filled = [...prefix, ...apply(r)];
      say(filled.length ? `Doldurulan: ${[...new Set(filled)].join(', ')} (${r.sources.join(' + ')}). Kontrol edip kaydet.` : 'Kitap bulundu ama doldurulacak boş alan kalmadı.', 'ok');
    } finally { busy(false); }
  }

  async function byPhoto(files) {
    const list = [...files].filter(x => !x.type || x.type.startsWith('image/')).slice(0, 3);
    if (!list.length) return;
    ctrl?.abort(); ctrl = new AbortController(); busy(true);
    say('Kapak okunuyor…', 'busy');
    try {
      const images = [];
      for (const file of list) images.push(await photoForReading(file)); // yalnızca okuma için; saklanmaz
      const info = await extractBookInfo({ images, signal: ctrl.signal });
      if (!info.title && !info.author && !info.isbn) { say('Fotoğrafta kitap bilgisi okunamadı. Kapağı düz ve yakından çekmeyi dene.', 'warn'); return; }
      const filled = apply(info);
      if (normalizeIsbn(info.isbn)) { busy(false); await byIsbn(info.isbn, { quiet: true, prefix: filled }); return; }
      say(`Doldurulan: ${filled.join(', ') || 'yok'}.${info.isbn ? '' : ' ISBN için arka kapağın fotoğrafını da ekleyebilirsin.'} Kontrol edip kaydet.`, 'ok');
    } catch (e) {
      if (e.code !== 'aborted') say(e.full || e.message || 'Okunamadı.', 'error');
    } finally { busy(false); }
  }
  async function byUrl(raw) {
    if (!raw.trim()) { say('Önce bir bağlantı yapıştır.', 'warn'); return; }
    ctrl?.abort(); ctrl = new AbortController(); busy(true);
    say('Bağlantı okunuyor… (10–30 saniye sürebilir)', 'busy');
    let info = null, why = '';
    try {
      if (key) info = await extractBookFromUrl({ url: raw, signal: ctrl.signal });
    } catch (e) {
      if (e.code === 'aborted') { busy(false); return; }
      if (e.code === 'bad_url') { say(e.full, 'error'); busy(false); return; }
      why = e.code === 'quota' || e.code === 'quota_minute' || e.code === 'no_free_tier' ? 'Gemini kotası dolu' : 'Sayfa Gemini ile okunamadı';
    }
    try {
      if (info && (info.title || info.author || info.isbn)) {
        // Sayfadaki kapak (katalog kapağından önce gelir; doğrulanmadan kabul edilmez)
        if (info.coverUrl && !hasCover()) { say('Kapak alınıyor…', 'busy'); info.cover = await resolveRemoteCover(info.coverUrl, { signal: ctrl.signal }); }
        const filled = apply(info);
        if (normalizeIsbn(info.isbn)) { busy(false); await byIsbn(info.isbn, { quiet: true, prefix: filled }); say(`${status.textContent} (sayfadan okundu)`, 'ok'); return; }
        say(`Doldurulan: ${filled.join(', ') || 'yok'} (sayfadan okundu). Kontrol edip kaydet.`, 'ok');
        return;
      }
      // Yedek: bağlantıdaki adı ücretsiz kataloglarda ara (Gemini kotası harcamaz)
      const hint = slugHint(raw);
      if (!why) why = 'Sayfa açılamadı';
      if (!hint) { say(`${why}; bağlantıda kitap adı da yok. Kapağın fotoğrafını veya ISBN’i dene.`, 'warn'); return; }
      say(`${why}; “${hint}” kataloglarda aranıyor…`, 'busy');
      const found = await searchByTitle(hint, { signal: ctrl.signal });
      if (!found) { say(`${why} ve “${hint}” kataloglarda bulunamadı. Kapağın fotoğrafını çekmeyi dene.`, 'warn'); return; }
      if (found.coverUrl && !hasCover()) found.cover = await resolveRemoteCover(found.coverUrl, { signal: ctrl.signal });
      const filled = apply(found);
      const whyLc = why.startsWith('Gemini') ? why : why.charAt(0).toLocaleLowerCase('tr') + why.slice(1);
      const note = `${whyLc}; ${found.source} kataloğunda adla bulundu — baskı farklı olabilir, kontrol et`;
      if (normalizeIsbn(found.isbn)) { busy(false); await byIsbn(found.isbn, { quiet: true, prefix: filled }); say(`${status.textContent.replace(/ Kontrol edip kaydet\.$/, '')} (${note}).`, 'warn'); return; }
      say(`Doldurulan: ${filled.join(', ') || 'yok'} (${note}).`, 'warn');
    } catch (e) {
      if (e.code !== 'aborted') say(e.full || e.message || 'Bağlantı okunamadı.', 'error');
    } finally { busy(false); }
  }

  for (const inp of [cam, gal]) inp.onchange = () => { const files = [...inp.files]; inp.value = ''; byPhoto(files); };

  const root = el('div', { class: 'autofill' },
    el('p', { class: 'autofill-title' }, icon('scan', { size: 18 }), el('strong', {}, 'Otomatik doldur')),
    el('div', { class: 'row-actions' }, camBtn, galBtn),
    el('div', { class: 'isbn-row' }, isbnIn, findBtn),
    el('div', { class: 'isbn-row' }, urlIn, urlBtn),
    status, cam, gal,
    el('p', { class: 'muted small' }, !online ? 'Otomatik doldurma için internet gerekiyor.'
      : !key ? 'Fotoğrafla doldurmak için Ayarlar’dan Gemini anahtarını gir. ISBN ile arama anahtarsız çalışır.'
        : 'İpucu: ön kapakla birlikte arka kapağı (barkod) da seçersen ISBN ve yayınevi de okunur. Fotoğraf yalnızca okumak için Gemini’ye gönderilir; kapak olarak kullanılmaz ve saklanmaz. Bağlantı da Gemini’ye gönderilir; sayfa açılamazsa bağlantıdaki ad ücretsiz kataloglarda aranır.'));
  return { root, abort: () => ctrl?.abort() };
}

// ---------- Kitap formu ----------
export function openBookForm(book = null, { past = false } = {}) {
  return new Promise(resolve => {
    const b = book || (past ? { status: 'tamamlandi' } : {});
    let coverData = b.cover || '';
    const f = {
      title: el('input', { required: true, maxlength: 300, value: b.title || '', autocomplete: 'off' }),
      author: el('input', { required: true, maxlength: 200, value: b.author || '', autocomplete: 'off' }),
      publisher: el('input', { maxlength: 200, value: b.publisher || '' }),
      isbn: el('input', { maxlength: 20, inputmode: 'numeric', value: b.isbn || '' }),
      category: el('input', { maxlength: 80, value: b.category || '', list: 'category-list' }),
      status: select(BOOK_STATUSES, b.status || (book ? 'okunacak' : 'okunuyor')),
      totalPages: el('input', { type: 'number', min: 0, max: 100000, inputmode: 'numeric', value: b.totalPages ?? '' }),
      readPages: el('input', { type: 'number', min: 0, max: 100000, inputmode: 'numeric', value: b.readPages ?? '', disabled: !!b.sefer }),
      startDate: el('input', { type: 'date', value: b.startDate || '' }),
      endDate: el('input', { type: 'date', value: b.endDate || '' }),
      rating: select([{ value: '0', label: 'Puan yok' }, ...[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(n => ({ value: String(n), label: `${n} / 10` }))], String(b.rating || 0)),
      review: el('textarea', { rows: 4, maxlength: 50000 }, b.review || ''),
    };
    f.review.value = b.review || '';
    const categories = [...new Set(state.books.map(x => x.category).filter(Boolean))];
    const datalist = el('datalist', { id: 'category-list' }, categories.map(c => el('option', { value: c })));

    const coverPreview = el('div', { class: 'cover-edit' });
    const coverInput = el('input', { type: 'file', accept: 'image/*', hidden: true });
    // Kapak bağlantısı (görselin kendi adresi)
    const coverUrlIn = el('input', { type: 'url', inputmode: 'url', placeholder: 'Kapak görselinin bağlantısı (https://…jpg)', 'aria-label': 'Kapak görselinin bağlantısı' });
    const coverUrlMsg = el('p', { class: 'muted small', role: 'status' });
    const coverUrlBtn = button('Ekle', { icon: 'download', small: true, onClick: () => coverFromUrl() });
    const coverUrlRow = el('div', { class: 'cover-url', hidden: true }, el('div', { class: 'isbn-row' }, coverUrlIn, coverUrlBtn), coverUrlMsg,
      el('p', { class: 'muted small' }, 'İpucu: tarayıcıda kapağa uzun basıp (veya sağ tıklayıp) “Resim adresini kopyala”yı seç. Kitap sayfasının bağlantısı için yukarıdaki “Otomatik doldur”u kullan.'));
    let coverBusy = false;
    async function coverFromUrl() {
      let raw = coverUrlIn.value.trim();
      if (!raw) { coverUrlMsg.textContent = 'Önce bir bağlantı yapıştır.'; return; }
      if (/^http:\/\//i.test(raw)) raw = 'https://' + raw.slice(7);
      if (!/^https:\/\/[^\s"'<>]{4,1000}$/.test(raw)) { coverUrlMsg.textContent = 'Geçerli bir https bağlantısı gir.'; return; }
      if (navigator.onLine === false) { coverUrlMsg.textContent = 'Kapağı bağlantıdan almak için internet gerekiyor.'; return; }
      if (coverBusy) return;
      coverBusy = true; coverUrlBtn.disabled = true; coverUrlMsg.textContent = 'Kapak alınıyor…';
      try {
        const c = await resolveRemoteCover(raw, { strict: false });
        if (!c) { coverUrlMsg.textContent = 'Bu bağlantıda bir görsel bulunamadı. Bağlantının bir sayfa değil, doğrudan resim olduğundan emin ol.'; return; }
        coverData = c; drawCover();
        coverUrlIn.value = '';
        coverUrlMsg.textContent = c.startsWith('data:') ? 'Kapak eklendi ve cihaza kaydedildi.' : 'Kapak eklendi. Site indirmeye izin vermediği için bağlantı olarak saklandı: internet yokken görünmeyebilir ve alıntı kartına eklenemez.';
      } finally { coverBusy = false; coverUrlBtn.disabled = false; }
    }
    coverUrlIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); coverFromUrl(); } });
    coverUrlIn.addEventListener('paste', () => setTimeout(() => { if (/^https?:\/\//i.test(coverUrlIn.value.trim())) coverFromUrl(); }, 0));
    // Önceki sürümlerde saydam kapaklar JPEG'e çevrilirken etrafı siyahlaşıyordu: bu durumda temizleme önerilir
    const edgeFix = el('div', { class: 'cover-fix', hidden: true });
    const checkEdges = async data => {
      edgeFix.hidden = true;
      if (!data?.startsWith('data:image/jpeg')) return;
      const img = new Image(); img.src = data;
      try { await img.decode(); } catch { return; }
      if (data !== coverData) return;
      const cleaned = cleanCoverEdges(img);
      if (!cleaned) return;
      edgeFix.replaceChildren(
        el('span', { class: 'muted small' }, 'Kapağın etrafında düz siyah/beyaz zemin var.'),
        button('Kenarları temizle', { small: true, icon: 'image', onClick: async () => { coverData = await canvasToCover(cleaned); drawCover(); toast('Kapağın zemini temizlendi. Kaydetmeyi unutma.'); } }));
      edgeFix.hidden = false;
    };
    const drawCover = () => { coverPreview.replaceChildren(
      cover({ title: f.title.value || '?', cover: coverData }, 'md'),
      el('div', { class: 'cover-tools' },
        el('div', { class: 'row-actions' },
          button(coverData ? 'Kapağı değiştir' : 'Kapak ekle', { icon: 'image', small: true, onClick: () => coverInput.click() }),
          button('Bağlantıdan', { icon: 'link', small: true, variant: 'ghost', attrs: { 'aria-expanded': String(!coverUrlRow.hidden) }, onClick: e => { coverUrlRow.hidden = !coverUrlRow.hidden; e.currentTarget.setAttribute('aria-expanded', String(!coverUrlRow.hidden)); if (!coverUrlRow.hidden) coverUrlIn.focus(); } }),
          coverData ? button('Kaldır', { small: true, variant: 'ghost', onClick: () => { coverData = ''; drawCover(); } }) : null),
        edgeFix,
        coverUrlRow)); checkEdges(coverData); };
    coverInput.onchange = async () => {
      const file = coverInput.files[0]; coverInput.value = '';
      if (!file) return;
      try { coverData = await fileToCover(file); drawCover(); } catch (e) { toast(e.message, { type: 'error' }); }
    };
    drawCover();

    // Durum değişince tarihleri akıllıca doldur
    f.status.onchange = () => {
      const today = new Date().toISOString().slice(0, 10);
      if (f.status.value === 'okunuyor' && !f.startDate.value) f.startDate.value = today;
      if (f.status.value === 'tamamlandi') {
        // Bugünün tarihi önerilir ama gizli kalmaz: alan açılır, eskiden okunduysa değiştirilir ya da silinir
        if (!f.endDate.value) { f.endDate.value = today; more.open = true; endHint.hidden = false; }
        if (f.totalPages.value && !f.readPages.value) f.readPages.value = f.totalPages.value;
      }
    };

    const error = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const endHint = el('p', { class: 'muted small', hidden: true }, 'Bugünün tarihi yazıldı. Kitabı daha önce okuduysan bitirdiğin tarihi seç ya da boş bırak; tarihsiz kitap aylık istatistiğe girmez.');
    let result = null;
    const more = el('details', { class: 'more-fields', open: !!book || past });
    const auto = autoFillBox({
      f, more,
      hasCover: () => !!coverData,
      setCover: c => { coverData = c; drawCover(); },
    });
    dlgAbort = auto.abort;
    const form = el('form', { class: 'form', novalidate: true },
      el('h2', {}, book ? 'Kitabı düzenle' : past ? 'Okuduğum bir kitap' : 'Yeni kitap'),
      past ? el('p', { class: 'muted small' }, 'Daha önce okuduğun kitabı ekle. Bitirme tarihini (bilmiyorsan yaklaşık ayın ilk gününü) girersen istatistiklerde o aya sayılır.') : null,
      book ? el('details', { class: 'autofill-wrap' }, el('summary', {}, 'Bilgileri otomatik doldur'), auto.root) : auto.root,
      field('Kitap adı *', f.title),
      field('Yazar *', f.author),
      append(more,
        el('summary', {}, 'Diğer bilgiler (isteğe bağlı)'),
        coverPreview, coverInput,
        el('div', { class: 'grid-2' },
          field('Okuma durumu', f.status),
          field('Kategori', f.category), datalist,
          field('Yayınevi', f.publisher),
          field('ISBN', f.isbn),
          field('Toplam sayfa', f.totalPages),
          field('Okunan sayfa', f.readPages, b.sefer ? 'Sefer’e bağlı: okunan sayfa Sefer’deki kayıtlardan gelir.' : undefined),
          field('Başlama tarihi', f.startDate),
          el('div', { class: 'field-wrap' }, field('Bitirme tarihi', f.endDate),
            endHint,
            el('button', { type: 'button', class: 'linkish small', onclick: () => { f.endDate.value = ''; endHint.hidden = true; } }, 'Tarihini bilmiyorum (boş bırak)')),
          field('Puan', f.rating)),
        field('Kişisel değerlendirme', f.review)),
      error,
      el('div', { class: 'row-actions end sticky-actions' },
        button('Vazgeç', { onClick: () => dlg.close() }),
        button('Kaydet', { variant: 'primary', type: 'submit', icon: 'check' })));

    form.onsubmit = async e => {
      e.preventDefault();
      const title = f.title.value.trim(), author = f.author.value.trim();
      if (!title || !author) { error.textContent = 'Kitap adı ve yazar zorunludur.'; error.hidden = false; (title ? f.author : f.title).focus(); return; }
      const total = f.totalPages.value === '' ? null : Number(f.totalPages.value);
      let read = b.sefer ? (b.readPages ?? null) : (f.readPages.value === '' ? null : Number(f.readPages.value));
      if (f.status.value === 'tamamlandi' && read === null && total !== null) read = total; // bitmiş kitap: okunan = toplam
      if (total !== null && read !== null && read > total) { error.textContent = 'Okunan sayfa, toplam sayfadan büyük olamaz.'; error.hidden = false; return; }
      if (f.startDate.value && f.endDate.value && f.endDate.value < f.startDate.value) { error.textContent = 'Bitirme tarihi başlama tarihinden önce olamaz.'; error.hidden = false; return; }
      try {
        result = await saveBook({
          id: book?.id, title, author,
          publisher: f.publisher.value, isbn: f.isbn.value, category: f.category.value,
          status: f.status.value, totalPages: total, readPages: read,
          startDate: f.startDate.value, endDate: f.endDate.value,
          rating: Number(f.rating.value), review: f.review.value, cover: coverData,
        });
        dlg.close();
      } catch (err) { error.textContent = err.message; error.hidden = false; }
    };

    const dlg = el('dialog', { class: 'dialog dialog-wide' }, form);
    dlg.addEventListener('close', () => { dlgAbort?.(); dlg.remove(); resolve(result); });
    document.body.append(dlg);
    dlg.showModal();
    f.title.focus();
    if (past) f.status.value = 'tamamlandi';
  });
}

// ---------- Kitaplarım ----------
const listState = { q: '', sort: 'updated', view: localView(), status: 'all', closed: new Set(['tamamlandi', 'yarim']),
  group: localGroup(), kind: localKind(), f: { cat: '', author: '', rating: 0, year: '' } }; // filtreler oturum boyunca
// Kitaplar · Makaleler sekmesi (cihazda hatırlanır)
function localKind() { try { return localStorage.getItem('satir-izi-books-kind') === 'makale' ? 'makale' : 'kitap'; } catch { return 'kitap'; } }
function localGroup() { try { const v = localStorage.getItem('satir-izi-books-group'); return ['durum', 'kategori', 'yazar'].includes(v) ? v : 'durum'; } catch { return 'durum'; } }
// Görünüm: 'shelf' (raflar: okuduklarım büyük kart, diğerleri yatay raf), 'list' (satırlar), 'grid' (kapaklar)
function localView() { try { const v = localStorage.getItem('satir-izi-books-view2'); return ['shelf', 'list', 'grid'].includes(v) ? v : 'shelf'; } catch { return 'shelf'; } }
// Bölümler: önce okunanlar; bitenler ve yarım kalanlar başta katlı
const SECTIONS = [
  { value: 'okunuyor', label: 'Okuyorum' }, { value: 'okunacak', label: 'Okuyacaklarım' },
  { value: 'tamamlandi', label: 'Bitirdiklerim' }, { value: 'yarim', label: 'Yarım bıraktıklarım' },
];

/** İnce kitap satırı: küçük kapak, ad, yazar ve duruma göre tek satır bilgi */
function bookRow(b, n) {
  const p = progressInfo(b);
  const meta = b.status === 'okunuyor' && p ? `%${p.pct} · ${p.read}/${p.total} sayfa`
    : b.status === 'tamamlandi' ? (b.endDate ? `${formatDate(b.endDate)} bitti` : 'Bitti')
    : b.status === 'yarim' ? 'Yarım bırakıldı' : null;
  const bar = b.status === 'okunuyor' && p ? el('span', { class: 'hb-bar' }, el('i')) : null;
  if (bar) bar.firstChild.style.width = p.pct + '%';
  return el('a', { class: 'home-book book-row', href: `#/kitap/${encodeURIComponent(b.id)}` },
    cover(b, 'xs'),
    el('span', { class: 'hb-body' },
      el('strong', {}, b.title),
      el('span', { class: 'muted small' }, (b.type === 'makale'
        ? [b.author, b.source, b.status === 'tamamlandi' ? (b.endDate ? formatDate(b.endDate) : '') : b.status === 'okunuyor' ? 'Okuyorum' : b.status === 'okunacak' ? 'Okuyacağım' : 'Yarım kaldı']
        : [b.author, meta]).filter(Boolean).join(' · ')),
      bar),
    n ? el('span', { class: 'book-row-count', title: `${n} alıntı`, 'aria-label': `${n} alıntı` }, icon('quote', { size: 14 }), String(n)) : null);
}
/** Okuduğum kitap: büyük kapak, ilerleme ve kaldığın yer */
function nowCard(b, n) {
  const p = progressInfo(b);
  const bar = el('span', { class: 'now-bar' }, el('i')); if (p) bar.firstChild.style.width = p.pct + '%';
  return el('a', { class: 'now-card', href: `#/kitap/${encodeURIComponent(b.id)}` },
    cover(b, 'now'),
    el('span', { class: 'now-body' },
      el('strong', { class: 'now-title' }, b.title),
      b.author ? el('span', { class: 'now-author' }, b.author) : null,
      p ? el('span', { class: 'now-prog' }, bar, el('span', { class: 'now-nums' }, el('b', {}, `%${p.pct}`), ` · ${p.read} / ${p.total} sayfa`)) : el('span', { class: 'muted small' }, 'Sayfa sayısı yok'),
      n ? el('span', { class: 'now-count' }, icon('quote', { size: 14 }), `${n} alıntı`) : null));
}
/** Raf kutucuğu: kapak ve altında ad */
function shelfTile(b) {
  const meta = b.status === 'tamamlandi' && b.endDate ? formatDate(b.endDate) : b.author;
  return el('a', { class: 'shelf-tile', href: `#/kitap/${encodeURIComponent(b.id)}`, title: b.title },
    cover(b, 'shelf'), el('span', { class: 'shelf-tile-title' }, b.title), meta ? el('span', { class: 'shelf-tile-meta' }, meta) : null);
}
function bookTile(b) {
  return el('a', { class: 'book-tile', href: `#/kitap/${encodeURIComponent(b.id)}`, title: b.title }, cover(b, 'tile'), el('span', { class: 'book-tile-title' }, b.title));
}

export function booksView({ params } = {}) {
  const tur = params?.get?.('tur');
  if (tur === 'makale' || tur === 'kitap') { listState.kind = tur; try { localStorage.setItem('satir-izi-books-kind', tur); } catch { /* */ } }
  const art = listState.kind === 'makale';
  const pool = () => (art ? articles() : realBooks());
  const view = art ? 'list' : listState.view; // makalelerin kapağı yok: hep liste
  const counts = new Map();
  for (const h of state.highlights) counts.set(h.bookId, (counts.get(h.bookId) || 0) + 1);
  const sorters = {
    updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
    created: (a, b) => b.createdAt.localeCompare(a.createdAt),
    title: (a, b) => compareTr(a.title, b.title),
    author: (a, b) => compareTr(a.author, b.author) || compareTr(a.title, b.title),
    highlights: (a, b) => (counts.get(b.id) || 0) - (counts.get(a.id) || 0),
  };
  const items = books => view === 'grid'  // raf görünümünde tek liste satırlarla
    ? el('div', { class: 'book-grid' }, books.map(bookTile))
    : el('div', { class: 'home-books' }, books.map(b => bookRow(b, counts.get(b.id) || 0)));

  const list = el('div', { class: 'book-sections' });
  const draw = () => {
    if (!pool().length) {
      list.replaceChildren(art
        ? emptyState('Henüz makale eklemedin. Okuduğun bir makaleyi ekle; altını çizdiğin kısımları yapıştırınca alıntıların konulara ve haritaya katılır.', button('Makale ekle', { icon: 'plus', variant: 'primary', onClick: addArticle }))
        : emptyState('Henüz kitap eklemedin. İlk kitabını ekleyerek başla.', button('Kitap ekle', { icon: 'plus', variant: 'primary', onClick: addBook })));
      drawChips(); return;
    }
    const F = listState.f;
    const found = pool().filter(b => includesTr(`${b.title} ${b.author} ${b.publisher} ${b.source || ''} ${b.category} ${b.isbn}`, listState.q)
      && (!F.cat || bookCat(b) === F.cat) && (!F.author || b.author === F.author)
      && (!F.rating || (b.rating || 0) >= F.rating) && (!F.year || String(b.endDate || '').startsWith(F.year))).sort(sorters[listState.sort]);
    drawChips(); drawFilterChips();
    // Kategoriye ya da yazara göre gruplama (durum seçili değilken ve arama yokken)
    if (listState.group !== 'durum' && listState.status === 'all' && !listState.q.trim()) {
      const key = listState.group === 'kategori' ? b => bookCat(b) || 'Kategorisiz' : b => b.author || 'Yazarı belirtilmemiş';
      const groups = new Map();
      for (const b of found) { const k = key(b); (groups.get(k) || groups.set(k, []).get(k)).push(b); }
      const ordered = [...groups].sort((a, b) => (a[0].startsWith('Kategorisiz') || a[0].startsWith('Yazarı')) - (b[0].startsWith('Kategorisiz') || b[0].startsWith('Yazarı')) || b[1].length - a[1].length || compareTr(a[0], b[0]));
      list.replaceChildren(...(ordered.length ? ordered.map(([k, books]) => el('section', { class: 'shelf' },
        el('div', { class: 'shelf-head' }, el('h2', {}, k), el('span', { class: 'shelf-n' }, String(books.length))),
        view === 'shelf' ? el('div', { class: 'shelf-row' }, books.map(shelfTile)) : items(books))) : [emptyState('Filtreye uygun kitap yok.')]));
      return;
    }
    if (listState.status !== 'all') { // durum düğmesi seçiliyse bölümsüz tek liste
      const f = found.filter(b => b.status === listState.status);
      list.replaceChildren(f.length ? items(f) : emptyState(activeFilters() ? 'Filtreye uygun kitap yok.' : 'Bu bölümde kitap yok.'));
      return;
    }
    if (listState.q.trim()) { // aramada bölümsüz tek liste
      list.replaceChildren(found.length ? items(found) : emptyState('Aramaya uygun kitap bulunamadı.'));
      return;
    }
    // Bölümler (Okuyorum, Okuyacağım, Okudum…): seçili görünüme göre raf, liste ya da kapak ızgarası
    const shelf = view === 'shelf';
    list.replaceChildren(...SECTIONS.map(sec => {
      const books = found.filter(b => b.status === sec.value);
      if (!books.length) return null;
      const head = el('div', { class: 'shelf-head' }, el('h2', {}, art ? ({ okunuyor: 'Okuyorum', okunacak: 'Okuyacaklarım', tamamlandi: 'Okuduklarım', yarim: 'Yarım kalanlar' })[sec.value] : sec.label), el('span', { class: 'shelf-n' }, String(books.length)),
        shelf && sec.value !== 'okunuyor' && books.length > 3 ? el('button', { type: 'button', class: 'shelf-all', onclick: () => { listState.status = sec.value; draw(); } }, 'Tümü', icon('chevron', { size: 14 })) : null);
      if (!shelf) return el('section', { class: 'shelf' }, head, items(books));
      if (sec.value === 'okunuyor') return el('section', { class: 'shelf shelf-now' }, head, el('div', { class: 'now-list' }, books.map(b => nowCard(b, counts.get(b.id) || 0))));
      return el('section', { class: 'shelf' }, head, el('div', { class: 'shelf-row' }, books.map(shelfTile)));
    }).filter(Boolean));
  };

  const search = el('input', { type: 'search', placeholder: art ? 'Makale ara…' : 'Kitap ara…', value: listState.q, 'aria-label': 'Kitaplarda ara (ad, yazar, yayınevi)' });
  search.oninput = () => { listState.q = search.value; draw(); };
  // Görünüm ve sıralama tek düğmede (arama satırı sade kalır); seçim cihazda hatırlanır
  const VIEWS = { shelf: ['Raflar', 'layers'], list: ['Liste', 'list'], grid: ['Kapaklar', 'grid'] };
  const SORTS = [['updated', 'Son işlem'], ['created', 'Yeni eklenen'], ['title', 'Ada göre'], ['author', 'Yazara göre'], ['highlights', 'En çok alıntı']];
  const viewBtn = el('button', { type: 'button', class: 'icon-btn view-toggle', 'aria-label': `Görünüm ve sıralama: ${VIEWS[listState.view][0]}`, title: 'Görünüm ve sıralama' },
    icon(VIEWS[listState.view][1], { size: 20 }));
  viewBtn.onclick = () => {
    const opt = (k, v, label, cur) => el('button', { type: 'button', class: 'vs-opt' + (cur === v ? ' on' : ''), 'aria-pressed': String(cur === v), onclick: () => {
      if (k === 'view') { listState.view = v; try { localStorage.setItem('satir-izi-books-view2', v); } catch { /* */ } }
      else listState.sort = v;
      dlg.close(); refresh();
    } }, k === 'view' ? icon(VIEWS[v][1], { size: 18 }) : null, label);
    const dlg = el('dialog', { class: 'dialog' },
      el('h2', {}, 'Görünüm'), el('div', { class: 'vs-row' }, Object.entries(VIEWS).map(([v, [l]]) => opt('view', v, l, listState.view))),
      el('h2', { class: 'vs-h' }, 'Sıralama'), el('div', { class: 'vs-col' }, SORTS.map(([v, l]) => opt('sort', v, l, listState.sort))),
      el('div', { class: 'row-actions end' }, button('Kapat', { onClick: () => dlg.close() })));
    dlg.addEventListener('close', () => dlg.remove()); document.body.append(dlg); dlg.showModal();
  };

  // Durum düğmeleri: Tümü / Okuyorum / Okuyacağım / Okudum / Yarım
  const chips = el('div', { class: 'status-chips', role: 'tablist', 'aria-label': 'Kitap durumu' });
  function drawChips() {
    const n = v => pool().filter(b => v === 'all' || b.status === v).length;
    const opts = [{ value: 'all', label: 'Tümü' }, { value: 'okunuyor', label: 'Okuyorum' }, { value: 'okunacak', label: 'Okuyacağım' }, { value: 'tamamlandi', label: 'Okudum' }, { value: 'yarim', label: 'Yarım' }]
      .filter(o => o.value === 'all' || n(o.value));
    if (!opts.some(o => o.value === listState.status)) listState.status = 'all';
    chips.replaceChildren(...opts.map(o => {
      const b = el('button', { type: 'button', role: 'tab', class: `status-chip ${listState.status === o.value ? 'on' : ''}`, 'aria-selected': String(listState.status === o.value) }, o.label, el('span', {}, String(n(o.value))));
      b.onclick = () => { listState.status = o.value; draw(); };
      return b;
    }));
  }

  // Etkin filtreler: durum çiplerinin altında, × ile kaldırılır
  const fChips = el('div', { class: 'filter-chips' });
  const activeFilters = () => [listState.f.cat, listState.f.author, listState.f.rating, listState.f.year].filter(Boolean).length + (listState.group !== 'durum' ? 1 : 0);
  function drawFilterChips() {
    const F = listState.f, c = [];
    const chip = (label, clear) => el('button', { type: 'button', class: 'fchip', onclick: () => { clear(); refresh(); } }, label, icon('x', { size: 14 }));
    if (listState.group !== 'durum') c.push(chip(listState.group === 'kategori' ? 'Kategoriye göre' : 'Yazara göre', () => { listState.group = 'durum'; try { localStorage.setItem('satir-izi-books-group', 'durum'); } catch { /* */ } }));
    if (F.cat) c.push(chip(F.cat, () => { F.cat = ''; }));
    if (F.author) c.push(chip(F.author, () => { F.author = ''; }));
    if (F.rating) c.push(chip(`${F.rating}/10 ve üstü`, () => { F.rating = 0; }));
    if (F.year) c.push(chip(`${F.year}’te bitenler`, () => { F.year = ''; }));
    fChips.replaceChildren(...c); fChips.hidden = !c.length;
    filterBtn.classList.toggle('on', !!activeFilters());
    fBadge.textContent = activeFilters() || ''; fBadge.hidden = !activeFilters();
  }
  const fBadge = el('span', { class: 'f-badge', hidden: true });
  const filterBtn = el('button', { type: 'button', class: 'icon-btn filter-btn', 'aria-label': 'Filtrele ve grupla', title: 'Filtrele ve grupla' }, icon('filter', { size: 20 }), fBadge);
  filterBtn.onclick = () => openBookFilter();

  draw();
  return el('section', {},
    pageHeader('Kitaplarım', { actions: art ? [button('Makale ekle', { small: true, icon: 'plus', onClick: addArticle })] : [button('Story', { small: true, icon: 'share', onClick: async () => {
      const v = await choiceDialog({ title: 'Story hazırla', options: [
        { value: 'ay', label: 'Ayın kitapları', description: 'Bir ayda bitirdiğin kitaplar tek görselde' },
        { value: 'yil', label: 'Yıllık özet', description: 'Yılın kitapları, sayfaları, ayları, konuları ve alıntısı; art arda kartlar' },
        { value: 'seri', label: 'Okuma serisi', description: 'Sefer’deki kitap okuma serin ve son 35 günün takvimi' }] });
      if (v === 'ay') openMonthStory(realBooks()); else if (v === 'yil') openYearStory(realBooks()); else if (v === 'seri') openStreakStory(realBooks());
    } })] }),
    el('nav', { class: 'q-seg kind-seg', 'aria-label': 'Kitaplar ve makaleler' },
      el('a', { href: '#/kitaplar?tur=kitap', class: 'q-seg-btn', 'aria-current': art ? null : 'page' }, 'Kitaplar', el('span', { class: 'kind-n' }, String(realBooks().length))),
      el('a', { href: '#/kitaplar?tur=makale', class: 'q-seg-btn', 'aria-current': art ? 'page' : null }, 'Makaleler', el('span', { class: 'kind-n' }, String(articles().length)))),
    art ? articleStats() : libraryStats(),
    chips, fChips,
    el('div', { class: 'toolbar books-toolbar' }, el('div', { class: 'search' }, icon('search', { size: 18 }), search), filterBtn, art ? null : viewBtn),
    list);
}

/** Kütüphane özeti: toplam kitap, bu yıl bitirilen, şu an okunan, okunan sayfa */
function libraryStats() {
  const year = new Date().getFullYear() + '-';
  const B = realBooks();
  const done = B.filter(b => b.status === 'tamamlandi');
  const pages = B.reduce((t, b) => t + (b.status === 'tamamlandi' ? (b.totalPages || b.readPages || 0) : (b.readPages || 0)), 0);
  const item = (n, label) => el('span', {}, el('b', {}, n.toLocaleString('tr-TR')), ' ', label);
  return el('a', { class: 'lib-line', href: '#/istatistik', title: 'İstatistikler' },
    item(B.length, 'kitap'),
    item(B.filter(b => b.status === 'okunuyor').length, 'okuyorum'),
    item(done.filter(b => (b.endDate || '').startsWith(year)).length, 'bu yıl bitti'),
    item(pages, 'sayfa'),
    icon('chevron', { size: 16 }));
}

/** Makale özeti: toplam, okunan, bu yıl okunan, alıntı */
function articleStats() {
  const A = articles(), ids = new Set(A.map(a => a.id)), year = new Date().getFullYear() + '-';
  const q = state.highlights.filter(h => ids.has(h.bookId)).length;
  const item = (n, label) => el('span', {}, el('b', {}, n.toLocaleString('tr-TR')), ' ', label);
  return el('div', { class: 'lib-line' }, item(A.length, 'makale'), item(A.filter(a => a.status === 'tamamlandi').length, 'okudum'),
    item(A.filter(a => a.status === 'tamamlandi' && (a.endDate || '').startsWith(year)).length, 'bu yıl'), item(q, 'alıntı'));
}

/** Toplu kitap ekleme: her satıra bir kitap; "Kitap adı - Yazar" yazılabilir. Eksik bilgiler kataloglardan doldurulur. */
export function openBulkBooks() {
  const ta = el('textarea', { rows: 8, placeholder: 'Her satıra bir kitap yaz.\nÖrnek:\nHayvan Çiftliği - George Orwell\nRiyazüssalihin\nSuç ve Ceza', 'aria-label': 'Kitap listesi' });
  const st = select(BOOK_STATUSES, 'okunacak', { 'aria-label': 'Durum' });
  const info = el('p', { class: 'muted small' }, 'Yazarı ve sayfa sayısını kataloglardan bulmaya çalışırız. Bulunamayanları sonra düzenleyebilirsin.');
  const ok = el('button', { class: 'btn btn-primary', type: 'button' }, 'Ekle');
  const cancel = el('button', { class: 'btn btn-secondary', type: 'button' }, 'Vazgeç');
  const dlg = el('dialog', { class: 'dialog' }, el('h2', {}, 'Toplu kitap ekle'), ta, field('Hepsinin durumu', st), info, el('div', { class: 'row-actions end' }, cancel, ok));
  let busy = false;
  cancel.onclick = () => { if (!busy) dlg.close(); };
  dlg.addEventListener('close', () => dlg.remove());
  ok.onclick = async () => {
    const lines = ta.value.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 60);
    if (!lines.length) { toast('En az bir kitap adı yaz.'); return; }
    busy = true; ok.disabled = cancel.disabled = true; ta.disabled = true;
    let added = 0, skipped = 0, guessed = 0;
    for (const [i, line] of lines.entries()) {
      info.textContent = `${i + 1} / ${lines.length}: ${line}`;
      const m = line.split(/\s+[-–—]\s+/);
      const title = m[0].trim(), author = (m[1] || '').trim();
      if (state.books.some(b => includesTr(b.title, title) && includesTr(title, b.title))) { skipped++; continue; }
      let found = null;
      try { found = await searchByTitle(author ? `${title} ${author}` : title); } catch { found = null; }
      let coverUrl = '';
      if (found?.coverUrl) { try { coverUrl = (await resolveRemoteCover(found.coverUrl)) || ''; } catch { coverUrl = ''; } }
      try {
        await saveBook({ title, author: author || found?.author || 'Yazar bilinmiyor', publisher: found?.publisher || '', isbn: found?.isbn || '',
          totalPages: found?.totalPages || null, cover: coverUrl, status: st.value, ...(st.value === 'tamamlandi' ? { endDate: '' } : {}) });
        added++; if (found) guessed++;
      } catch { skipped++; }
    }
    busy = false; dlg.close();
    toast(`${added} kitap eklendi${guessed ? `, ${guessed} tanesinin bilgisi bulundu` : ''}${skipped ? `. ${skipped} satır atlandı (zaten var ya da eklenemedi)` : ''}.`);
    refresh();
  };
  document.body.append(dlg);
  dlg.showModal();
  ta.focus();
}

export async function addPastBook() {
  const b = await openBookForm(null, { past: true });
  if (b) { toast('Kitap eklendi. Alıntılarını “Toplu alıntı gir” ile ekleyebilirsin.'); navigate(`kitap/${encodeURIComponent(b.id)}`); }
}

export async function addBook() {
  const b = await openBookForm();
  if (b) { toast('Kitap eklendi.'); navigate(`kitap/${encodeURIComponent(b.id)}`); }
}

// ---------- Kitap detayı ----------
const detailSort = { by: 'page' };

export function bookDetailView({ parts, params } = {}) {
  const book = bookById(parts[1]);
  const art = book?.type === 'makale';
  if (!book) return el('section', {}, pageHeader('Kitap bulunamadı', { back: '#/kitaplar' }), emptyState('Bu kitap silinmiş olabilir.'));

  const hls = highlightsOf(book.id);
  const notes = notesOf(book.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  // Künye: kapak, ad, yazar, durum ve ilerleme; ayrıntılar tek satırlık soluk bir yazıda
  const detailLine = art ? [book.source && !(safeUrl(book.url) && hostOf(book.url) === book.source) ? book.source : '', book.endDate && book.status === 'tamamlandi' ? `${formatDate(book.endDate)} okundu` : null].filter(Boolean).join(' · ')
    : [book.publisher, book.category, book.startDate ? `${formatDate(book.startDate)} başladı` : null, book.endDate ? `${formatDate(book.endDate)} bitti` : null].filter(Boolean).join(' · ');
  const editBook = async () => { if (await (art ? openArticleForm(book) : openBookForm(book))) { toast(art ? 'Makale güncellendi.' : 'Kitap güncellendi.'); refresh(); } };
  const link = art && safeUrl(book.url) ? el('a', { class: 'art-link', href: safeUrl(book.url), target: '_blank', rel: 'noopener noreferrer' }, icon('link', { size: 16 }), el('span', {}, hostOf(book.url) || 'Bağlantıyı aç')) : null;
  const info = el('div', { class: 'book-hero book-hero-slim' },
    cover(book, 'lg'),
    el('div', { class: 'book-hero-body' },
      el('div', { class: 'bh-title-row' }, el('h1', {}, book.title), art ? null : iconButton('share', 'Story görseli', () => openStoryDialog(book)), iconButton('edit', art ? 'Makaleyi düzenle' : 'Kitabı düzenle', editBook)),
      book.author ? el('p', { class: 'book-author' }, book.author) : null,
      el('div', { class: 'book-card-meta' }, statusChip(book.status, { article: art }), book.rating ? el('span', { class: 'rating', 'aria-label': `${book.rating} / 10 puan` }, '★ ', el('b', {}, String(book.rating)), el('span', { class: 'rating-of' }, '/10')) : null),
      art ? null : progressBar(book),
      detailLine ? el('p', { class: 'bh-details muted small' }, detailLine) : null,
      link));

  // Eylemler: iki ana iş görünür, gerisi "Diğer" menüsünde
  const more = async () => {
    const v = await choiceDialog({ title: book.title, options: art ? [
      link ? { value: 'open', label: 'Makaleyi aç', description: hostOf(book.url) } : null,
      { value: 'bulk', label: 'Metin yapıştır', description: 'Altını çizdiğin kısımlar; her paragraf ayrı alıntı' },
      { value: 'note', label: 'Not ekle', description: 'Makaleye bağlı kişisel not' },
      { value: 'pdf', label: 'PDF olarak al', description: 'Alıntılar sade, yazdırılabilir bir sayfada' },
      { value: 'map', label: 'Haritada gör', description: 'Bu makalenin konularla bağları' },
      { value: 'export', label: 'Dışa aktar', description: 'Markdown, düz metin veya tablo' },
      { value: 'edit', label: 'Makaleyi düzenle' },
      { value: 'delete', label: 'Makaleyi sil', description: `${hls.length} alıntı ve ${notes.length} notla birlikte`, danger: true },
    ] : [
      { value: 'story', label: 'Story görseli', description: '“Sıradaki kitap…” gibi bir başlıkla kapaklı dikey görsel' },
      { value: 'batch', label: 'Toplu tara', description: 'Birden çok sayfanın fotoğrafını sırayla işle' },
      { value: 'bulk', label: 'Toplu alıntı gir', description: 'Eski kitaplar için alıntıları elle, topluca yaz' },
      { value: 'note', label: 'Not ekle', description: 'Kitaba bağlı kişisel not' },
      book.report ? null : { value: 'report', label: 'Kitap raporu oluştur', description: 'Alıntılarından ve notlarından kısa özet (Gemini)' },
      { value: 'pdf', label: 'PDF olarak al', description: 'Alıntılar sade, yazdırılabilir bir sayfada' },
      { value: 'map', label: 'Haritada gör', description: 'Bu kitabın konularla bağları' },
      { value: 'export', label: 'Dışa aktar', description: 'Markdown, düz metin veya tablo' },
      { value: 'edit', label: 'Kitabı düzenle' },
      { value: 'delete', label: 'Kitabı sil', description: `${hls.length} alıntı ve ${notes.length} notla birlikte`, danger: true },
    ] });
    if (v === 'open') window.open(safeUrl(book.url), '_blank', 'noopener,noreferrer');
    else if (v === 'story') openStoryDialog(book);
    else if (v === 'batch') location.hash = `#/toplu?kitap=${encodeURIComponent(book.id)}`;
    else if (v === 'bulk') openBulkEntry(book);
    else if (v === 'note') (openFolds.add('Notlarım'), openNoteEditor(book.id));
    else if (v === 'report') startReport(book);
    else if (v === 'edit') editBook();
    else if (v === 'pdf') openPrint('kitap=' + encodeURIComponent(book.id));
    else if (v === 'map') location.hash = '#/harita?odak=' + encodeURIComponent('kitap:' + book.id);
    else if (v === 'export') {
      const f = await choiceDialog({ title: 'Dışa aktar', message: `${book.title} için biçim seçin.`, options: [
        { value: 'pdf', label: 'PDF', description: 'Sade, yazdırılabilir sayfa' },
        { value: 'md', label: 'Markdown (.md)', description: 'Obsidian ve not uygulamalarıyla uyumlu' },
        { value: 'txt', label: 'Düz metin (.txt)' },
        { value: 'csv', label: 'Tablo (.csv)', description: 'Excel / Google E-Tablolar' },
      ] });
      if (f === 'pdf') openPrint('kitap=' + encodeURIComponent(book.id)); else if (f) exportBook(book, f);
    } else if (v === 'delete') {
      const ok = await confirmDialog({
        title: art ? 'Makale silinsin mi?' : 'Kitap silinsin mi?',
        message: `“${book.title}” ile birlikte ${hls.length} alıntı ve ${notes.length} not kalıcı olarak silinecek. Bu işlem geri alınamaz.`,
        confirmLabel: art ? 'Makaleyi sil' : 'Kitabı sil', danger: true,
      });
      if (!ok) return;
      await deleteBook(book.id);
      toast(art ? 'Makale silindi.' : 'Kitap silindi.');
      navigate('kitaplar');
    }
  };
  const actions = art ? el('div', { class: 'book-actions' },
    button('Metin yapıştır', { icon: 'copy', variant: 'primary', onClick: () => openBulkEntry(book) }),
    button('Alıntı ekle', { icon: 'plus', onClick: async () => { if (await openHighlightEditor({ bookId: book.id })) refresh(); } }),
    button('Diğer', { icon: 'more', variant: 'ghost', onClick: more, attrs: { 'aria-haspopup': 'dialog', 'aria-label': 'Diğer işlemler', title: 'Diğer işlemler' } }))
  : el('div', { class: 'book-actions' },
    button('Sayfa tara', { icon: 'camera', variant: 'primary', href: `#/tara?kitap=${encodeURIComponent(book.id)}` }),
    button('Alıntı ekle', { icon: 'plus', onClick: async () => { if (await openHighlightEditor({ bookId: book.id })) refresh(); } }),
    button('Diğer', { icon: 'more', variant: 'ghost', onClick: more, attrs: { 'aria-haspopup': 'dialog', 'aria-label': 'Diğer işlemler', title: 'Diğer işlemler' } }));

  const draftBox = pendingCallout(book.id);
  const seferBox = art ? null : seferInfo(book);

  const review = book.review?.trim() ? el('section', { class: 'card' }, el('h2', {}, 'Değerlendirmem'), el('p', { class: 'prewrap' }, book.review)) : null;

  const notesSection = notes.length ? el('section', { class: 'book-sec' },
    el('div', { class: 'section-head' }, el('h2', {}, `Notlarım (${notes.length})`), button('Not ekle', { icon: 'plus', small: true, variant: 'ghost', onClick: () => (openFolds.add('Notlarım'), openNoteEditor(book.id)) })),
    notes.map(n => el('article', { class: 'note-card' },
      el('p', { class: 'prewrap' }, renderRich(n.text)),
      n.tags?.length ? el('div', { class: 'tags' }, n.tags.map(t => el('a', { class: 'tag', href: `#/alintilar?etiket=${encodeURIComponent(t)}` }, '#' + t))) : null,
      relatedBlock(n.id),
      el('div', { class: 'hl-actions' }, el('span', { class: 'muted small' }, formatDate(n.updatedAt, true)),
        el('div', { class: 'row-actions' },
          iconButton('edit', 'Notu düzenle', () => openNoteEditor(book.id, n)),
          iconButton('trash', 'Notu sil', async () => {
            if (await confirmDialog({ title: 'Not silinsin mi?', confirmLabel: 'Sil', danger: true })) { await deleteNote(n.id); refresh(); }
          })))))) : null;

  const back = backlinksToBook(book.id);
  const backSection = back.length ? el('section', {},
    el('h2', {}, 'Bu kitaba bağlantı verenler'),
    el('p', { class: 'muted small' }, 'Başka kitaplardaki notlarında [[' + book.title + ']] diye andığın yerler.'),
    el('div', { class: 'link-list' }, back.map(r => linkChip(r)))) : null;

  const sortBy = art && detailSort.by === 'page' ? 'old' : detailSort.by;
  const sortSel = select([art ? null : { value: 'page', label: 'Sayfaya göre' }, { value: 'old', label: art ? 'Metindeki sıra' : 'En eski' }, { value: 'new', label: 'En yeni' }].filter(Boolean), sortBy, { 'aria-label': 'Alıntı sıralaması', class: 'select-pill' });
  sortSel.onchange = () => { detailSort.by = sortSel.value; refresh(); };
  const sorted = [...hls].sort(sortBy === 'page'
    ? (a, b) => comparePage(a.page, b.page) || a.createdAt.localeCompare(b.createdAt)
    : sortBy === 'new' ? (a, b) => b.createdAt.localeCompare(a.createdAt) : (a, b) => a.createdAt.localeCompare(b.createdAt));
  const edit = async h => { if (await openHighlightEditor(h)) refresh(); };

  return el('section', {},
    el('header', { class: 'page-header has-back page-header-slim' }, el('div', { class: 'page-title-row' },
      el('a', { class: 'back-btn', href: art ? '#/kitaplar?tur=makale' : '#/kitaplar?tur=kitap', 'aria-label': art ? 'Makalelere dön' : 'Kitaplarım’a dön', title: art ? 'Makaleler' : 'Kitaplarım' }, icon('back', { size: 22 })),
      el('div', { class: 'page-title-text' }, el('span', { class: 'muted slim-title' }, art ? 'Makaleler' : 'Kitaplarım')))),
    info, actions, draftBox,
    // Asıl içerik önce: alıntılar. Diğer bölümler altta katlı başlıklar (dokununca açılır)
    el('section', { class: 'book-sec' },
      el('div', { class: 'section-head' }, el('h2', {}, `Alıntılar (${hls.length})`), hls.length > 1 ? sortSel : null),
      hls.length ? el('div', { class: 'hl-list' }, sorted.map(h => highlightCard(h, { onEdit: edit })))
        : emptyState(art ? 'Henüz alıntı yok. Makaleden altını çizdiğin kısımları “Metin yapıştır” ile ekle; her paragraf ayrı alıntı olur.' : 'Henüz alıntı yok. Altını çizdiğin bir sayfanın fotoğrafını tara veya elle ekle.')),
    fold(`Notlarım (${notes.length})`, notesSection),
    book.report ? fold('Kitap raporu', reportSection(book)) : null,
    fold('Değerlendirmem', review),
    fold('Sefer', seferBox),
    fold(`Bu kitaba bağlantı verenler (${back.length})`, backSection),
    // Yeni eklenen makalede yapıştırma penceresi kendiliğinden açılır
    art && params?.get?.('yapistir') === '1' && !hls.length ? (setTimeout(() => { history.replaceState(null, '', `#/kitap/${encodeURIComponent(book.id)}`); openBulkEntry(book); }, 50), null) : null);
}

/** Kitap sayfasında katlı bölüm: içerik yoksa hiç görünmez; açık/kapalı oturum boyunca hatırlanır */
const openFolds = new Set();
function fold(title, content, key = title.replace(/\s*\(.*$/, '')) {
  if (!content) return null;
  const d = el('details', { class: 'book-fold', open: openFolds.has(key) }, el('summary', {}, el('span', {}, title), icon('chevron', { size: 16 })), el('div', { class: 'book-fold-body' }, content));
  d.addEventListener('toggle', () => { if (d.open) openFolds.add(key); else openFolds.delete(key); });
  return d;
}

function seferInfo(book) {
  const embedded = document.documentElement.classList.contains('embedded');
  const target = embedded ? '_top' : undefined;
  if (!book.sefer) {
    if (book.status !== 'okunuyor') return null;
    return el('p', { class: 'muted small sefer-hint' }, icon('chevron', { size: 14 }),
      'Bu kitabı Sefer’deki bir okuma görevine bağlarsan sayfa ilerlemen ve serin otomatik güncellenir. Sefer’de görevi aç → “Kitabı değiştir” → “Kütüphaneden seç”. ',
      el('a', { href: '../sefer/#bugun', target }, 'Sefer’i aç'));
  }
  const s = book.sefer;
  if (book.status === 'tamamlandi') {
    return el('div', { class: 'sefer-box' }, el('div', {}, el('strong', {}, 'Sefer’de tamamlandı'), el('span', { class: 'muted small' }, ` · ${s.task}`)),
      button('Sefer’de aç', { small: true, href: '../sefer/#takip', attrs: { target } }));
  }
  const pending = pendingInbox(book.id);
  const parts = [s.goal ? `günde ${s.goal} sayfa` : null, s.streak ? `${s.streak} günlük seri` : null, s.due ? `hedef ${fmtDay(s.due)}` : null].filter(Boolean);
  const inSefer = document.documentElement.classList.contains('sefer-nav');
  // Tek satır: Sefer'deki görev ve tek düğme (Sefer içindeyse sayfa girişi Sefer'in kitap ekranında açılır)
  const go = inSefer
    ? button('Sayfa gir', { small: true, variant: 'primary', icon: 'plus', onClick: () => { try { window.parent.postMessage({ type: 'si-openbook', id: book.id }, location.origin); } catch { openReadDialog(book); } } })
    : button('Bugün okudum', { small: true, variant: 'primary', icon: 'plus', onClick: () => openReadDialog(book) });
  return el('div', { class: 'sefer-box sefer-line' },
    el('div', { class: 'sl-tx' }, el('strong', {}, 'Sefer’de takipte'), el('span', { class: 'muted small' }, ` · ${s.task}${parts.length ? ' · ' + parts.join(' · ') : ''}`),
      pending ? el('p', { class: 'small warn-text' }, `${pending} sayfa Sefer açıldığında işlenecek.`) : null),
    go);
}

function openReadDialog(book) {
  const inp = el('input', { type: 'number', min: 1, max: 2000, inputmode: 'numeric', value: '10', 'aria-label': 'Sayfa sayısı' });
  const embedded = document.documentElement.classList.contains('embedded');
  const dlg = el('dialog', { class: 'dialog' },
    el('h2', {}, 'Bugün kaç sayfa okudun?'),
    el('p', { class: 'muted' }, `${book.title} · Kayıt Sefer’deki “${book.sefer.task}” görevine eklenir; serin ve ilerlemen oradan hesaplanır.`),
    inp,
    el('div', { class: 'row-actions end' },
      button('Vazgeç', { onClick: () => dlg.close() }),
      button('Kaydet', { variant: 'primary', icon: 'check', onClick: () => {
        const n = Math.round(Number(inp.value));
        if (!(n > 0)) { toast('Bir sayfa sayısı yaz.'); return; }
        queuePages(book.id, n);
        dlg.close();
        toast(embedded ? `${n} sayfa Sefer’e kaydedildi.` : `${n} sayfa Sefer’e iletildi; Sefer’i açtığında işlenecek.`, embedded ? {} : { actionLabel: 'Sefer’i aç', action: () => { location.href = '../sefer/#bugun'; } });
        refresh();
      } })));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  inp.select();
}

function fact(k, v) { return el('div', {}, el('dt', {}, k), el('dd', {}, v)); }

export function openNoteEditor(bookId, note = null) {
  const ta = el('textarea', { rows: 8, maxlength: 50000, placeholder: 'Bu kitapla ilgili düşüncelerin… Başka kitaba [[Kitap adı]], konuya #etiket ile bağlanabilirsin.' });
  ta.value = note?.text || '';
  const tags = tagInput(note?.tags || []);
  const related = relatedEditor(note?.id);
  const dlg = el('dialog', { class: 'dialog dialog-wide' },
    el('h2', {}, note ? 'Notu düzenle' : 'Kişisel not'),
    el('p', { class: 'muted' }, 'Kitaptan alıntı değil, kendi düşüncen. Alıntılardan ayrı saklanır.'),
    ta,
    el('div', { class: 'row-actions' }, wikiButton(ta)),
    el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Etiketler'), tags.root),
    el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'İlgili alıntılar ve notlar'), related.root),
    el('div', { class: 'row-actions end sticky-actions' },
      button('Vazgeç', { onClick: () => dlg.close() }),
      button('Kaydet', { variant: 'primary', icon: 'check', onClick: async () => {
        try {
          const saved = await saveNote({ id: note?.id, bookId, text: ta.value, tags: tags.get(), links: related.get() });
          await syncBacklinks(saved.id, related.get(), { highlight: saveHighlights, note: saveNote });
          dlg.close(); toast('Not kaydedildi.'); refresh();
        } catch (e) { toast(e.message, { type: 'error' }); }
      } })));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  ta.focus();
}

// ---------- Toplu elle alıntı girişi (eski kitaplar için) ----------
const QUOTES = /^[“"«„']+|[”"»']+$/g;
/** Yapıştırılan metni alıntılara böler; "s. 42", "42:", "(s. 42)" gibi sayfa işaretlerini ayırır. */
export function parseBulk(text, { perLine = false } = {}) {
  const blocks = String(text || '').replace(/\r\n?/g, '\n').split(perLine ? /\n+/ : /\n\s*\n/).map(b => b.trim()).filter(Boolean);
  return blocks.map(b => {
    let page = '', t = b;
    let m = t.match(/^\s*(?:s\.?|sf\.?|sayfa)\s*(\d{1,5})\s*[:\-–—.)]?\s+/i) || t.match(/^\s*(\d{1,5})\s*[:–—-]\s+/);
    if (m) { page = m[1]; t = t.slice(m[0].length); }
    else if ((m = t.match(/\s*\(\s*(?:s\.?|sf\.?|sayfa)\s*(\d{1,5})\s*\)\s*$/i) || t.match(/\s+[-–—]\s*(?:s\.?|sf\.?|sayfa)\s*(\d{1,5})\s*$/i))) { page = m[1]; t = t.slice(0, m.index); }
    t = t.trim().replace(QUOTES, '').trim();
    return { text: t, page };
  }).filter(x => x.text);
}

export function openBulkEntry(book) {
  const ta = el('textarea', { rows: 12, placeholder: book.type === 'makale' ? 'Birinci alıntı…\n\nİkinci alıntı…' : 's. 42 İnsan, okuduğu kitapların toplamıdır.\n\ns. 57 Bir başka alıntı…\n\nSayfa numarası yazmazsan boş kalır.' });
  const perLine = el('input', { type: 'checkbox' });
  const count = el('p', { class: 'muted small' }, 'Henüz alıntı yok.');
  const today = new Date().toISOString().slice(0, 10);
  const defDate = book.status === 'tamamlandi' && book.endDate ? book.endDate : today;
  const date = el('input', { type: 'date', value: defDate, max: today });
  const tags = tagInput([]);
  const upd = () => {
    const items = parseBulk(ta.value, { perLine: perLine.checked });
    const pages = items.filter(i => i.page).length;
    count.textContent = items.length ? `${items.length} alıntı bulundu${pages ? `, ${pages} tanesinde sayfa numarası var` : ''}.` : 'Henüz alıntı yok.';
  };
  ta.oninput = upd; perLine.onchange = upd;
  const dlg = el('dialog', { class: 'dialog dialog-wide' },
    el('h2', {}, book.type === 'makale' ? 'Metin yapıştır' : 'Toplu alıntı gir'),
    el('p', { class: 'muted' }, book.type === 'makale' ? `${book.title} · Makaleden altını çizdiğin kısımları yapıştır; her paragraf ayrı bir alıntı olur (aralarında boş satır). Kaydettikten sonra yapay zekâ ayarın açıksa konuları ve şahsiyetleri önerilir.` : `${book.title} · Alıntıları yapıştır veya yaz; her alıntıyı boş bir satırla ayır. Başına “s. 42” ya da “42:”, sonuna “(s. 42)” yazarsan sayfa numarası ayrılır.`),
    ta,
    el('label', { class: 'check' }, perLine, el('span', {}, 'Her satır ayrı bir alıntı')),
    count,
    el('div', { class: 'grid-2' },
      field('Eklenme tarihi', date, book.endDate ? 'Varsayılan: kitabı bitirdiğin tarih. İstatistikler bu tarihe göre sayar.' : 'İstatistiklerde bu tarihe sayılır.'),
      el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Hepsine etiket'), tags.root)),
    el('div', { class: 'row-actions end sticky-actions' },
      button('Vazgeç', { onClick: () => dlg.close() }),
      button('Kaydet', { variant: 'primary', icon: 'check', onClick: async () => {
        let items = parseBulk(ta.value, { perLine: perLine.checked });
        if (!items.length) { toast('Kaydedilecek alıntı yok.'); return; }
        const dups = items.filter(i => findDuplicate(book.id, i.text));
        if (dups.length) {
          const c = await choiceDialog({ title: 'Mükerrer alıntı', message: `${dups.length} alıntı bu kitapta zaten kayıtlı.`, options: [
            { value: 'skip', label: 'Tekrarları atla', description: `${items.length - dups.length} yeni alıntı kaydedilir` },
            { value: 'all', label: 'Hepsini kaydet' }] });
          if (!c) return;
          if (c === 'skip') items = items.filter(i => !dups.includes(i));
        }
        const d = date.value || today;
        const createdAt = new Date(`${d}T12:00:00`).toISOString();
        const t = tags.get();
        // Her alıntıya bir milisaniye ara: yapıştırılan sıra korunur
        const base = Date.parse(createdAt);
        const saved = await saveHighlights(items.map((i, k) => ({ bookId: book.id, text: i.text, page: i.page, markType: 'manuel', source: 'manuel', tags: t, createdAt: new Date(base + k).toISOString() })));
        dlg.close();
        toast(`${saved.length} alıntı kaydedildi.`);
        refresh();
      } })));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  ta.focus();
}

export { statusLabel };

/** Ekle › Kitap ekle: yeni, daha önce okunmuş ya da toplu */
export async function addBooksMenu() {
  const v = await choiceDialog({ title: 'Kitap ekle', options: [
    { value: 'new', label: 'Yeni kitap', description: 'Okuduğun ya da okuyacağın bir kitap' },
    { value: 'past', label: 'Daha önce okuduğum kitap', description: 'Bitirme tarihiyle; istatistiklerde o aya sayılır' },
    { value: 'bulk', label: 'Toplu kitap ekle', description: 'Birden çok kitabı liste olarak' },
    { value: 'article', label: 'Makale', description: 'Okuduğun bir makale ya da yazı' },
  ] });
  if (v === 'article') return addArticle();
  if (v === 'new') return addBook(); if (v === 'past') return addPastBook(); if (v === 'bulk') return openBulkBooks();
}

/** Kitabın kategorisi: kitaba girilen kategori; yoksa alıntılarının en sık kategorisi */
function bookCat(b) {
  if (b.category?.trim()) return b.category.trim();
  const m = new Map();
  for (const h of state.highlights) if (h.bookId === b.id && h.categories?.[0]) m.set(h.categories[0], (m.get(h.categories[0]) || 0) + 1);
  return [...m].sort((x, y) => y[1] - x[1])[0]?.[0] || '';
}

/** Filtrele ve grupla penceresi: gruplama, kategori, yazar, puan, bitirme yılı */
function openBookFilter() {
  const F = listState.f;
  const cnt = arr => { const m = new Map(); arr.filter(Boolean).forEach(v => m.set(v, (m.get(v) || 0) + 1)); return [...m].sort((a, b) => b[1] - a[1] || compareTr(a[0], b[0])); };
  const sel = (label, cur, opts, on) => { const x = select([{ value: '', label: 'Tümü' }, ...opts], String(cur || ''), { 'aria-label': label }); x.onchange = () => { on(x.value); refresh(); }; return field(label, x); };
  const grp = v => el('button', { type: 'button', class: 'vs-opt' + (listState.group === v ? ' on' : ''), onclick: () => {
    listState.group = v; try { localStorage.setItem('satir-izi-books-group', v); } catch { /* */ } dlg.close(); refresh();
  } }, { durum: 'Duruma göre', kategori: 'Kategoriye göre', yazar: 'Yazara göre' }[v]);
  const cats = cnt(state.books.map(bookCat)), authors = cnt(state.books.map(b => b.author));
  const years = cnt(state.books.filter(b => b.status === 'tamamlandi' && b.endDate).map(b => b.endDate.slice(0, 4))).sort((a, b) => b[0].localeCompare(a[0]));
  const dlg = el('dialog', { class: 'dialog' },
    el('h2', {}, 'Grupla'), el('div', { class: 'vs-row' }, ['durum', 'kategori', 'yazar'].map(grp)),
    el('h2', { class: 'vs-h' }, 'Filtrele'),
    cats.length ? sel('Kategori', F.cat, cats.map(([v, n]) => ({ value: v, label: `${v} (${n})` })), v => { F.cat = v; }) : el('p', { class: 'muted small' }, 'Kitaplarında kategori yok. Kitap bilgilerinden ya da alıntıların konusundan gelir.'),
    sel('Yazar', F.author, authors.map(([v, n]) => ({ value: v, label: `${v} (${n})` })), v => { F.author = v; }),
    sel('Puan', F.rating, [{ value: '10', label: '10 / 10' }, { value: '9', label: '9 ve üstü' }, { value: '8', label: '8 ve üstü' }, { value: '7', label: '7 ve üstü' }, { value: '5', label: '5 ve üstü' }], v => { F.rating = +v || 0; }),
    years.length ? sel('Bitirme yılı', F.year, years.map(([v, n]) => ({ value: v, label: `${v} (${n})` })), v => { F.year = v; }) : null,
    el('div', { class: 'row-actions end' },
      button('Temizle', { variant: 'ghost', onClick: () => { Object.assign(F, { cat: '', author: '', rating: 0, year: '' }); listState.group = 'durum'; try { localStorage.setItem('satir-izi-books-group', 'durum'); } catch { /* */ } dlg.close(); refresh(); } }),
      button('Tamam', { variant: 'primary', onClick: () => dlg.close() })));
  dlg.addEventListener('close', () => dlg.remove()); document.body.append(dlg); dlg.showModal();
}
