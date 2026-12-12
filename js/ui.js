// Ortak arayüz parçaları.
import { el, formatDate, copyText, toast, confirmDialog, choiceDialog } from './utils.js';
import { icon } from './icons.js';
import { markLabel, statusLabel } from './database.js';
import { bookById, toggleFavorite, deleteHighlight, saveHighlights } from './store.js';
import { getSugg } from './tagsugg.js';
import { applySuggestion, dismissSuggestion, reanalyze, catTone, findTopic } from './classify.js';
import { refresh } from './router.js';
import { renderRich, relatedOf, linkChip } from './links.js';
import { openShareDialog } from './share.js';
import { setShared, setQueued } from './instagram.js';

export function button(label, { icon: ic, onClick, variant = 'secondary', small = false, type = 'button', title, disabled, href, attrs = {} } = {}) {
  const cls = `btn btn-${variant}${small ? ' btn-small' : ''}`;
  const content = [ic ? icon(ic, { size: small ? 18 : 20 }) : null, label ? el('span', {}, label) : null];
  if (href) return el('a', { class: cls, href, title, ...attrs }, content);
  return el('button', { class: cls, type, title, disabled, onclick: onClick, ...attrs }, content);
}

export function iconButton(ic, label, onClick, { pressed, variant = 'ghost', filled = false } = {}) {
  return el('button', {
    class: `icon-btn icon-btn-${variant}`, type: 'button', title: label, 'aria-label': label,
    'aria-pressed': pressed === undefined ? undefined : String(!!pressed), onclick: onClick,
  }, icon(ic, { filled }));
}

export function pageHeader(title, { back, actions = [], subtitle } = {}) {
  // Alt sayfalarda geri düğmesi başlıkla aynı satırda, solda; başlık kaydırınca üstte sabit kalır
  if (back) return el('header', { class: 'page-header has-back' },
    el('div', { class: 'page-title-row' },
      el('a', { class: 'back-btn', href: back, 'aria-label': 'Geri', title: 'Geri' }, icon('back', { size: 22 })),
      el('div', { class: 'page-title-text' }, el('h1', {}, title), subtitle ? el('p', { class: 'muted' }, subtitle) : null),
      actions.length ? el('div', { class: 'row-actions' }, actions) : null));
  return el('header', { class: 'page-header' },
    el('div', { class: 'page-title-row' },
      el('div', {}, el('h1', {}, title), subtitle ? el('p', { class: 'muted' }, subtitle) : null),
      actions.length ? el('div', { class: 'row-actions' }, actions) : null));
}

export function emptyState(text, action) {
  return el('div', { class: 'empty' }, el('p', {}, text), action || null);
}

export function cover(book, size = 'md') {
  if (book?.cover) {
    // Saydam kapak (açılı kitap fotoğrafı gibi) kırpılmadan, zeminsiz gösterilir
    const free = /^data:image\/(png|webp)/.test(book.cover);
    const img = el('img', { class: `cover cover-${size}${free ? ' cover-free' : ''}`, src: book.cover, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
    // Uzak kapak açılamazsa (çevrimdışı vb.) harf kapağa dön
    img.addEventListener('error', () => img.replaceWith(cover({ ...book, cover: '' }, size)), { once: true });
    return img;
  }
  // Makale: kapak yerine sade bir belge simgesi
  if (book?.type === 'makale') return el('div', { class: `cover cover-${size} cover-placeholder cover-article`, 'aria-hidden': 'true' }, icon('note', { size: ['xs', 'sm'].includes(size) ? 18 : 30 }));
  const initials = (book?.title || '?').trim().slice(0, 1).toLocaleUpperCase('tr');
  // Büyük boylarda kapaksız kitap: adı ve yazarıyla, kitaba özgü renkte sade bir kapak
  if (['tile', 'lg', 'shelf', 'now'].includes(size)) {
    let h = 0; for (const c of book?.title || '') h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return el('div', { class: `cover cover-${size} cover-placeholder cover-titled tone-${h % 6}`, 'aria-hidden': 'true' },
      el('span', { class: 'ct-title' }, book?.title || ''), book?.author ? el('span', { class: 'ct-author' }, book.author) : null);
  }
  return el('div', { class: `cover cover-${size} cover-placeholder`, 'aria-hidden': 'true' }, el('span', {}, initials));
}

export function progressInfo(book) {
  if (!book.totalPages) return null;
  const read = Math.min(book.readPages || 0, book.totalPages);
  return { read, total: book.totalPages, pct: Math.round(read / book.totalPages * 100) };
}

export function progressBar(book) {
  const p = progressInfo(book);
  if (!p) return null;
  const fill = el('span');
  fill.style.width = `${p.pct}%`; // CSP: style özniteliği yerine CSSOM
  return el('div', { class: 'progress-wrap' },
    el('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(p.pct), 'aria-label': 'Okuma ilerlemesi' }, fill),
    el('span', { class: 'muted small' }, `${p.read} / ${p.total} sayfa · %${p.pct}`));
}

export function statusChip(status, { article = false } = {}) {
  return el('span', { class: `chip status-${status}` }, article ? ({ okunacak: 'Okunacak', okunuyor: 'Okunuyor', tamamlandi: 'Okundu', yarim: 'Yarım kaldı' })[status] || statusLabel(status) : statusLabel(status));
}

export function bookCard(book, highlightCount) {
  return el('a', { class: 'book-card', href: `#/kitap/${encodeURIComponent(book.id)}` },
    cover(book, 'sm'),
    el('div', { class: 'book-card-body' },
      el('strong', { class: 'book-title' }, book.title),
      el('span', { class: 'muted' }, book.author || 'Yazar belirtilmedi'),
      el('div', { class: 'book-card-meta' }, statusChip(book.status), el('span', { class: 'muted small' }, `${highlightCount} alıntı`)),
      progressBar(book)));
}

/**
 * Alıntı kartı.
 * opts.showBook: kitap adını göster; opts.onEdit: düzenleme
 */
export function highlightCard(h, { showBook = false, onEdit, open = false, quick = false } = {}) {
  const book = showBook ? bookById(h.bookId) : null;
  const meta = el('div', { class: 'hl-meta' },
    // Makale alıntısında sayfa yoksa rozet gösterilmez
    h.page ? el('span', { class: 'hl-page' }, `Sayfa ${h.page}`) : bookById(h.bookId)?.type === 'makale' ? null : el('span', { class: 'hl-page' }, 'Sayfa yok'),
    ['diger', 'manuel', undefined, ''].includes(h.markType) ? null : el('span', { class: 'hl-mark' }, markLabel(h.markType)),
    h.sharedAt ? el('span', { class: 'hl-flag is-shared', title: 'Paylaşıldı: ' + formatDate(h.sharedAt) }, icon('check', { size: 13 }), 'Paylaşıldı')
      : h.queuedAt ? el('a', { class: 'hl-flag is-queued', href: '#/paylasim', title: 'Paylaşım listesinde' }, icon('share', { size: 13 }), 'Sırada') : null);
  // İşlemler: ⋯ menüsü (paylaş, kopyala, düzenle, analiz, sil). Alıntı sayfasında sık olanlar kartın altında simge satırı
  const doCopy = async () => {
    const src = bookById(h.bookId);
    const text = `“${h.text}”\n— ${src?.author || ''}, ${src?.title || ''}${h.page ? ', s. ' + h.page : ''}`;
    toast(await copyText(text) ? 'Alıntı panoya kopyalandı.' : 'Kopyalanamadı.');
  };
  const doDelete = async () => {
    if (!await confirmDialog({ title: 'Alıntı silinsin mi?', message: 'Bu işlem geri alınamaz.', confirmLabel: 'Sil', danger: true })) return;
    await deleteHighlight(h.id); toast('Alıntı silindi.'); refresh();
  };
  const menu = async () => {
    const v = await choiceDialog({ title: 'Alıntı', options: [
      { value: 'share', label: 'Paylaş', description: 'Görsel kart ya da metin' },
      h.sharedAt ? null : { value: 'queue', label: h.queuedAt ? 'Paylaşım listesinden çıkar' : 'Paylaşım listesine ekle', description: h.queuedAt ? null : 'Instagram’da sırayla paylaşmak için' },
      { value: 'shared', label: h.sharedAt ? 'Paylaşıldı işaretini kaldır' : 'Paylaşıldı olarak işaretle' },
      { value: 'copy', label: 'Kopyala' },
      onEdit ? { value: 'edit', label: 'Düzenle' } : null,
      { value: 'ai', label: 'Yapay zekâ ile analiz et', description: 'Konu, şahsiyet ve ana fikir önerir' },
      { value: 'del', label: 'Sil', danger: true },
    ].filter(Boolean) });
    if (v === 'queue') { await setQueued(h.id, !h.queuedAt); toast(h.queuedAt ? 'Paylaşım listesinden çıkarıldı.' : 'Paylaşım listesine eklendi.', h.queuedAt ? {} : { action: () => { location.hash = '#/paylasim'; }, actionLabel: 'Listeyi aç' }); refresh(); return; }
    if (v === 'shared') { await setShared(h.id, !h.sharedAt); toast(h.sharedAt ? 'Paylaşıldı işareti kaldırıldı.' : 'Paylaşıldı olarak işaretlendi.'); refresh(); return; }
    if (v === 'share') openShareDialog(h); else if (v === 'copy') doCopy(); else if (v === 'edit') onEdit(h);
    else if (v === 'ai') { toast('Analiz ediliyor…'); await reanalyze(h); } else if (v === 'del') doDelete();
  };
  const more = quick ? el('div', { class: 'hl-quick' },
    el('button', { type: 'button', class: 'hl-quick-btn', onclick: () => openShareDialog(h) }, icon('share', { size: 18 }), 'Paylaş'),
    el('button', { type: 'button', class: 'hl-quick-btn', onclick: doCopy }, icon('copy', { size: 18 }), 'Kopyala'),
    onEdit ? el('button', { type: 'button', class: 'hl-quick-btn', onclick: () => onEdit(h) }, icon('edit', { size: 18 }), 'Düzenle') : null) : null;
  const actions = el('div', { class: 'row-actions hl-tools' },
    iconButton('star', h.favorite ? 'Favorilerden çıkar' : 'Favorilere ekle', async () => { await toggleFavorite(h.id); refresh(); }, { pressed: h.favorite, filled: h.favorite }),
    iconButton('more', 'Diğer işlemler', menu));
  const linked = h.topics?.length || (h.tags || []).length;
  // Kapalıyken: sayfa, kitap, metin (uzunsa kısaltılmış), Kategori › Konu. Dokununca: ana fikir, not, şahsiyet, etiket, tarih
  const cls = classBlock(h);
  const detail = el('div', { class: 'hl-detail' },
    h.idea ? el('div', { class: 'hl-idea-box' }, el('span', { class: 'hl-idea-label' }, icon('sparkle', { size: 16 }), 'Ana fikir'), el('p', {}, h.idea)) : null,
    h.comment?.trim() ? el('div', { class: 'hl-comment' }, el('span', { class: 'hl-comment-label' }, 'Kişisel not'), el('p', {}, renderRich(h.comment))) : null,
    cls.rowP || cls.chips ? el('div', { class: 'hl-class' }, cls.rowP, cls.chips) : null,
    relatedBlock(h.id),
    el('div', { class: 'hl-actions' },
      el('span', { class: 'muted small' }, formatDate(h.createdAt)),
      linked ? el('a', { class: 'hl-rel-link', href: `#/alinti/${encodeURIComponent(h.id)}` }, icon('graph', { size: 16 }), 'İlişkili alıntılar', icon('chevron', { size: 16 })) : null));
  const long = h.text.length > 320;
  const hasMore = long || detail.children.length > 1 || !!(h.idea || h.comment?.trim() || cls.rowP || cls.chips);
  const toggle = hasMore ? el('button', { type: 'button', class: 'hl-expand', 'aria-expanded': String(open) }, el('span', {}, open ? 'Kapat' : 'Ayrıntılar'), icon('chevron', { size: 16 })) : null;
  const setOpen = v => { card.classList.toggle('is-open', v); toggle?.setAttribute('aria-expanded', String(v)); if (toggle) toggle.firstChild.textContent = v ? 'Kapat' : 'Ayrıntılar'; };
  if (toggle) toggle.onclick = () => setOpen(!card.classList.contains('is-open'));
  const text = el('blockquote', { class: 'hl-text' + (long ? ' is-long' : '') }, h.text);
  // Metne dokunmak da açar/kapatır (metin seçimi yapılıyorsa değil)
  text.addEventListener('click', () => { if (hasMore && !String(getSelection?.() || '')) setOpen(!card.classList.contains('is-open')); });
  const card = el('article', { class: 'hl-card' + (h.favorite ? ' is-fav' : '') + (open ? ' is-open' : '') + (quick ? ' has-quick' : '') },
    // Üst satırda gösterilecek bilgi yoksa (ör. makale alıntısı) yıldız ve ⋯ köşeye yaslanır, metin hemen başlar
    meta.childElementCount || book ? el('div', { class: 'hl-top' }, meta, actions) : el('div', { class: 'hl-top hl-top-solo' }, actions),
    book ? el('a', { class: 'hl-bookline', href: `#/kitap/${encodeURIComponent(book.id)}` }, icon('book', { size: 18 }),
      el('span', {}, el('b', {}, book.title), book.author ? el('small', {}, book.author) : null)) : null,
    text,
    cls.row ? el('div', { class: 'hl-class hl-class-main' }, cls.row) : null,
    suggestRow(h, onEdit),
    detail,
    more,
    toggle);
  return card;
}

/** Kartın altında: yapay zekânın önerisi. Parçalar seçili gelir; dokununca seçim kalkar/gelir. Onayla → uygulanır. */
function suggestRow(h, onEdit) {
  const sg = getSugg(h.id);
  if (!sg || !(sg.categories?.length || sg.tags?.length || sg.topics?.length || sg.newTopic)) return null;
  const on = new Set();                                                   // seçili parçalar: "c:..", "t:..", "g:..", "k:..", "n:.."
  const freshG = new Set(sg.fresh?.tags || []);
  // Konular: sözlükte olanlar doğrudan; sözlükte olmayan (yeni konu önerisi) onaylanırsa sözlüğe eklenir
  const known = (sg.topics || []).map(t => findTopic(t)?.t).filter(Boolean);
  const fresh = [sg.newTopic?.t, ...(sg.topics || []).filter(t => !findTopic(t))].filter(Boolean).slice(0, 1);
  const chip = (key, label, extra = '', note = null, preset = true) => {
    if (preset) on.add(key);
    const b = el('button', { type: 'button', class: 'chip-btn chip-sm sg-chip ' + extra, 'aria-pressed': String(preset), onclick: () => {
      const v = !on.has(key); v ? on.add(key) : on.delete(key); b.setAttribute('aria-pressed', String(v));
    } }, label, note ? el('small', {}, ' ' + note) : null);
    return b;
  };
  const group = (title, chips) => chips.length ? el('div', { class: 'sg-group' }, el('span', { class: 'sg-label' }, title), el('div', { class: 'sg-chips' }, chips)) : null;
  const cats = sg.categories || [];
  const pick = prefix => [...on].filter(k => k.startsWith(prefix)).map(k => k.slice(2));
  return el('div', { class: 'tag-sugg' },
    el('div', { class: 'sg-head' }, el('strong', {}, 'Yapay zekâ önerisi'), el('span', { class: 'muted small' }, 'İstemediğine dokun, sonra onayla')),
    sg.idea ? el('p', { class: 'tag-sugg-idea' }, sg.idea) : null,
    group('Kategori', cats.slice(0, 1).map(c => chip('c:' + c, c, 'is-main'))),
    group('Konu', [...known.slice(0, 2).map((t, i) => chip('t:' + t, t, i ? '' : 'is-main', i ? 'yan' : null)),
      ...fresh.map(t => chip('n:' + t, t, 'is-new', 'yeni konu', !known.length))]),
    group('Etiketler', (sg.tags || []).filter(t => !(h.tags || []).includes(t)).map(t => chip('g:' + t, '#' + t, freshG.has(t) ? 'is-new' : '', freshG.has(t) ? 'yeni' : null))),
    group('Tür', sg.kind ? [chip('k:' + sg.kind, sg.kind)] : []),
    el('div', { class: 'tag-sugg-actions' },
      el('button', { type: 'button', class: 'btn btn-primary btn-small', onclick: async () => {
        const nt = pick('n:')[0];
        await applySuggestion(h, { categories: pick('c:'), topics: pick('t:'), tags: pick('g:'), kind: pick('k:')[0] || '', idea: sg.idea,
          newTopic: nt ? { c: pick('c:')[0] || sg.newTopic?.c || sg.categories?.[0], t: nt } : null });
        toast('Sınıflandırma kaydedildi.'); refresh();
      } }, 'Onayla'),
      onEdit ? el('button', { type: 'button', class: 'tag-sugg-x', onclick: () => onEdit(h) }, 'Düzenle') : null,
      el('button', { type: 'button', class: 'tag-sugg-x', onclick: async () => { await dismissSuggestion(h); refresh(); } }, 'Reddet')));
}

/** Sınıflandırma + etiketler: tek düzenli blok. Üstte "Kategori › konu · tür", altında etiketler. */
const fk = t => String(t || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').trim();
function classBlock(h) {
  const cat = h.categories?.[0], topics = h.topics || [];
  const topicKeys = new Set(topics.map(fk));
  const tags = (h.tags || []).filter(t => !topicKeys.has(fk(t)));
  const cap = t => t.charAt(0).toLocaleUpperCase('tr') + t.slice(1);
  // Tek satır: Kategori › Ana konu · yan konu (konu esas); tür sağda küçük
  const row = cat || topics.length || h.kind ? el('div', { class: 'cls-row' + (cat ? ` cat-${catTone(cat)}` : '') }, icon('folder', { size: 18 }),
    el('span', { class: 'cls-path' },
      cat ? el('a', { class: 'cls-cat', href: `#/arsiv?kategori=${encodeURIComponent(cat)}` }, cat) : null,
      cat && topics.length ? el('span', { class: 'cls-sep', 'aria-hidden': 'true' }, ' › ') : null,
      topics.map((t, i) => [i ? el('span', { class: 'cls-sep', 'aria-hidden': 'true' }, ' · ') : null,
        el('a', { class: i ? 'cls-side' : 'cls-topic', href: `#/arsiv?konu=${encodeURIComponent(t)}` }, cap(t))]).flat(),
      !cat && !topics.length ? el('span', { class: 'muted' }, 'Konu yok') : null),
    h.kind ? el('span', { class: 'cls-kind' }, cap(h.kind)) : null) : null;
  const isP = t => /^ki[şs]i\//i.test(t);
  const people = tags.filter(isP).map(t => t.replace(/^ki[şs]i\//i, ''));
  const rowP = people.length ? el('div', { class: 'cls-row cls-people' }, icon('user', { size: 18 }),
    el('span', { class: 'cls-path' }, people.map((p, i) => [i ? el('span', { class: 'cls-sep', 'aria-hidden': 'true' }, ' · ') : null,
      el('a', { class: 'cls-person', href: `#/arsiv?kisi=${encodeURIComponent(p)}` }, p)]).flat())) : null;
  const plain = tags.filter(t => !isP(t));
  const chips = plain.length ? el('div', { class: 'tags' }, plain.map(t =>
    el('a', { class: 'tag', href: `#/alintilar?etiket=${encodeURIComponent(t)}` }, '#' + cap(t)))) : null;
  if (row && h.autoCls) row.append(el('span', { class: 'cls-auto', title: 'Yapay zekâ sınıflandırdı; düzenleyerek değiştirebilirsin' }, icon('sparkle', { size: 14 })));
  return { row, rowP, chips };
}

export function relatedBlock(id) {
  const rel = relatedOf(id);
  if (!rel.length) return null;
  return el('details', { class: 'related' }, el('summary', {}, `${rel.length} ilgili kayıt`), el('div', { class: 'link-list' }, rel.map(r => linkChip(r))));
}

export function field(label, input, hint) {
  return el('label', { class: 'field' }, el('span', { class: 'field-label' }, label), input, hint ? el('span', { class: 'field-hint' }, hint) : null);
}

export function select(options, value, attrs = {}) {
  return el('select', attrs, options.map(o => el('option', { value: o.value, selected: o.value === value }, o.label)));
}
