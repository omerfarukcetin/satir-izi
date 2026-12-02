// Alıntı düzenleme, Alıntılarım ekranı ve yapay zekâ sonuçlarının onay ekranı.
import { el, includesTr, comparePage, compareTr, toast, confirmDialog, debounce, formatDate } from './utils.js';
import { icon } from './icons.js';
import { MARK_TYPES } from './database.js';
import { state, bookById, findDuplicate, saveHighlights } from './store.js';
import { refresh } from './router.js';
import { button, pageHeader, emptyState, highlightCard, field, select } from './ui.js';
import { tagInput, hasTag } from './tags.js';
import { getSugg, setSugg } from './tagsugg.js';
import { allCategories, vocabulary, analyzeOne, addCategory, textHash, KINDS } from './classify.js';
import { hasApiKey } from './gemini.js';
import { wikiButton, relatedEditor, syncBacklinks } from './links.js';
import { saveNote } from './store.js';


// ---------- Tek alıntı düzenleyici (manuel ekleme dahil; çevrimdışı çalışır) ----------
export function openHighlightEditor(h) {
  return new Promise(resolve => {
    const isNew = !h.id;
    const book = bookById(h.bookId);
    const text = el('textarea', { rows: 6, maxlength: 20000, placeholder: 'Kitaptaki metni olduğu gibi yaz…', 'aria-required': 'true' });
    text.value = h.text || '';
    const page = el('input', { maxlength: 30, inputmode: 'numeric', value: h.page || '', placeholder: 'örn. 42' });
    const mark = select(MARK_TYPES, h.markType || (isNew ? 'manuel' : 'diger'));
    const comment = el('textarea', { rows: 3, maxlength: 20000, placeholder: 'Bu alıntı sana ne düşündürdü?' });
    comment.value = h.comment || '';
    // Sınıflandırma: kayıtlı değerler; yoksa hazır yapay zekâ önerisi
    const sg = h.id ? getSugg(h.id) : null;
    const base = (h.categories?.length || h.topics?.length) ? h : (sg || {});
    const voc = vocabulary();
    const tags = tagInput([...(h.tags || []), ...(base === sg ? (sg.tags || []) : [])]);
    const topics = tagInput(base.topics || [], { pool: voc.topics, listId: 'topic-suggest', placeholder: 'Konu yaz, Enter’a bas', label: 'Konu ekle', max: 4, quick: 6 });
    const cats = allCategories();
    const mainCat = el('select', { 'aria-label': 'Ana kategori' }, el('option', { value: '' }, '— seçilmedi —'), cats.map(c => el('option', { value: c }, c)));
    mainCat.value = base.categories?.[0] || '';
    const relBox = el('div', { class: 'chips rel-cats' });
    let rel = new Set((base.categories || []).slice(1));
    const drawRel = () => relBox.replaceChildren(...cats.filter(c => c !== mainCat.value).map(c => el('button', { type: 'button', class: 'chip-btn chip-sm', 'aria-pressed': String(rel.has(c)), onclick: () => {
      if (rel.has(c)) rel.delete(c); else if (rel.size < 2) rel.add(c); else { toast('En fazla 2 ilişkili kategori.'); return; } drawRel(); } }, c)));
    mainCat.onchange = () => { rel.delete(mainCat.value); drawRel(); };
    drawRel();
    const kind = el('select', { 'aria-label': 'Alıntı türü' }, el('option', { value: '' }, '— seçilmedi —'), KINDS.map(k => el('option', { value: k }, k)));
    kind.value = base.kind || '';
    const ideaBox = el('textarea', { rows: 2, maxlength: 600, placeholder: 'Alıntının temel mesajı (1-2 cümle)' });
    ideaBox.value = h.idea || sg?.idea || '';
    const related = relatedEditor(h.id);
    const suggOut = el('span', { class: 'muted small' });
    const suggBtn = button('Yapay zekâ ile analiz et', { icon: 'scan', small: true, variant: 'ghost', disabled: !hasApiKey() || navigator.onLine === false,
      title: hasApiKey() ? 'Kategori, konu, etiket, tür ve ana fikir önerir' : 'Ayarlar’dan Gemini anahtarı gir', onClick: async () => {
        if (!text.value.trim()) { toast('Önce alıntı metnini yaz.'); return; }
        suggBtn.disabled = true; suggOut.textContent = 'Analiz ediliyor…';
        try {
          const r = await analyzeOne({ id: h.id, text: text.value, comment: comment.value, bookId: h.bookId });
          if (!r) { suggOut.textContent = 'Sonuç gelmedi.'; return; }
          if (r.newCategory && await confirmDialog({ title: "Yeni ana kategori önerisi", message: `Yapay zekâ “${r.newCategory}” adında yeni bir ana kategori öneriyor. Eklensin mi?`, confirmLabel: "Ekle" })) {
            await addCategory(r.newCategory); mainCat.append(el('option', { value: r.newCategory }, r.newCategory)); mainCat.value = r.newCategory;
          } else if (r.categories[0]) mainCat.value = r.categories[0];
          rel = new Set(r.categories.slice(1).filter(c => c !== mainCat.value)); drawRel();
          r.topics.forEach(t => topics.add(t)); r.tags.forEach(t => tags.add(t));
          if (r.kind) kind.value = r.kind;
          if (r.idea) ideaBox.value = r.idea;
          suggOut.textContent = 'Öneriler alanlara yerleştirildi; istediğini değiştir.';
        } catch (e) { suggOut.textContent = e.full || e.message; }
        finally { suggBtn.disabled = false; }
      } });
    const suggestRow = el('div', { class: 'suggest-row' }, suggBtn, suggOut);
    const fav = el('input', { type: 'checkbox', checked: !!h.favorite });
    const error = el('p', { class: 'form-error', role: 'alert', hidden: true });
    let result = null;

    const save = async () => {
      const t = text.value.trim();
      if (!t) { error.textContent = 'Alıntı metni boş olamaz.'; error.hidden = false; text.focus(); return; }
      const dup = findDuplicate(h.bookId, t, h.id);
      if (dup && !await confirmDialog({
        title: 'Bu alıntı zaten kayıtlı',
        message: `Aynı metin bu kitapta ${dup.page ? dup.page + '. sayfada' : 'kayıtlı'} (${formatDate(dup.createdAt)}). Yine de ayrı bir kayıt olarak eklensin mi?`,
        confirmLabel: 'Yine de kaydet',
      })) return;
      try {
        [result] = await saveHighlights([{
          ...h, text: t, page: page.value.trim(), markType: mark.value,
          comment: comment.value, idea: ideaBox.value.trim(), tags: tags.get(), favorite: fav.checked,
          categories: mainCat.value ? [mainCat.value, ...[...rel].filter(c => c !== mainCat.value)].slice(0, 3) : [], topics: topics.get(), kind: kind.value,
          ...(mainCat.value || topics.get().length ? { aiv: textHash(t) } : {}), links: related.get(),
          source: h.source || 'manuel',
        }]);
        await syncBacklinks(result.id, related.get(), { highlight: saveHighlights, note: saveNote });
        if (result.categories?.length && h.id) setSugg(h.id, null);
        dlg.close();
        toast(isNew ? 'Alıntı kaydedildi.' : 'Alıntı güncellendi.');
      } catch (e) { error.textContent = 'Kaydedilemedi: ' + e.message; error.hidden = false; }
    };

    const dlg = el('dialog', { class: 'dialog dialog-wide' },
      el('h2', {}, isNew ? 'Alıntı ekle' : 'Alıntıyı düzenle'),
      book ? el('p', { class: 'muted' }, `${book.title} · ${book.author}`) : null,
      field('Kitaptan alıntı *', text),
      el('div', { class: 'grid-2' }, field('Sayfa', page), field('İşaret türü', mark)),
      el('div', { class: 'comment-field' }, field('Kişisel not (kendi yorumun)', comment, 'Başka bir kitaba [[Kitap adı]], konuya #etiket ile bağlantı verebilirsin.'),
        el('div', { class: 'row-actions' }, wikiButton(comment))),
      el('fieldset', { class: 'cls-fieldset' }, el('legend', {}, 'Sınıflandırma'), suggestRow,
        el('div', { class: 'grid-2' }, field('Ana kategori', mainCat), field('Alıntı türü', kind)),
        el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'İlişkili kategoriler (en fazla 2)'), relBox),
        el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Konular'), topics.root),
        el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Etiketler (3-5 kavram)'), tags.root),
        field('Ana fikir', ideaBox)),
      el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'İlgili alıntılar ve notlar'), related.root),
      el('label', { class: 'check' }, fav, el('span', {}, 'Favorilere ekle')),
      error,
      el('div', { class: 'row-actions end sticky-actions' },
        button('Vazgeç', { onClick: () => dlg.close() }),
        button('Kaydet', { variant: 'primary', icon: 'check', onClick: save })));
    dlg.addEventListener('close', () => { dlg.remove(); resolve(result); });
    document.body.append(dlg);
    dlg.showModal();
    text.focus();
  });
}

// ---------- Alıntılarım ----------
const hlState = { q: '', book: '', fav: false, sort: 'new', limit: 60, tag: '', panel: false };

export function highlightsView({ params } = {}) {
  if (params?.has('etiket')) { hlState.tag = params.get('etiket') || ''; hlState.limit = 60; }
  const list = el('div', { class: 'hl-list' });
  const countEl = el('p', { class: 'muted small' });
  const draw = () => {
    let items = state.highlights.filter(h => {
      if (hlState.book && h.bookId !== hlState.book) return false;
      if (hlState.fav && !h.favorite) return false;
      if (hlState.tag && !hasTag(h, hlState.tag, 'comment')) return false;
      if (!hlState.q) return true;
      const b = bookById(h.bookId);
      return includesTr(`${h.text} ${h.comment} ${h.idea || ""} ${(h.topics || []).join(' ')} ${(h.categories || []).join(' ')} ${(h.tags || []).join(' ')} ${h.page} ${b?.title} ${b?.author}`, hlState.q);
    });
    const s = {
      new: (a, b) => b.createdAt.localeCompare(a.createdAt),
      old: (a, b) => a.createdAt.localeCompare(b.createdAt),
      book: (a, b) => compareTr(bookById(a.bookId)?.title, bookById(b.bookId)?.title) || comparePage(a.page, b.page),
    }[hlState.sort];
    items.sort(s);
    countEl.textContent = `${items.length} alıntı`;
    const shown = items.slice(0, hlState.limit);
    const edit = async h => { if (await openHighlightEditor(h)) refresh(); };
    list.replaceChildren(...(shown.length ? shown.map(h => highlightCard(h, { showBook: true, onEdit: edit }))
      : [emptyState(state.highlights.length ? 'Aramaya uygun alıntı bulunamadı.' : 'Henüz alıntı yok. Bir kitap sayfası tarayarak başla.',
        state.highlights.length ? null : button('Sayfa tara', { icon: 'camera', variant: 'primary', href: '#/tara' }))]));
    if (items.length > shown.length) list.append(button(`Daha fazla göster (${items.length - shown.length})`, { onClick: () => { hlState.limit += 60; draw(); } }));
  };
  const search = el('input', { type: 'search', placeholder: 'Alıntı, not, etiket, sayfa ara…', value: hlState.q, 'aria-label': 'Alıntılarda ara' });
  search.oninput = debounce(() => { hlState.q = search.value; hlState.limit = 60; draw(); }, 150);
  const bookSel = select([{ value: '', label: 'Tüm kitaplar' }, ...[...state.books].sort((a, b) => compareTr(a.title, b.title)).map(b => ({ value: b.id, label: b.title }))], hlState.book, { 'aria-label': 'Kitap filtresi' });
  bookSel.onchange = () => { hlState.book = bookSel.value; draw(); };
  const sortSel = select([{ value: 'new', label: 'En yeni' }, { value: 'old', label: 'En eski' }, { value: 'book', label: 'Kitaba göre' }], hlState.sort, { 'aria-label': 'Sıralama' });
  sortSel.onchange = () => { hlState.sort = sortSel.value; draw(); };
  const favBtn = el('button', { type: 'button', class: 'chip-btn fav-toggle', 'aria-pressed': String(hlState.fav), 'aria-label': 'Yalnızca favoriler', title: 'Yalnızca favoriler' }, icon('star', { size: 16 }), el('span', { class: 'hide-narrow' }, 'Favoriler'));
  favBtn.onclick = () => { hlState.fav = !hlState.fav; favBtn.setAttribute('aria-pressed', String(hlState.fav)); draw(); };
  draw();
  // Araçlar ve filtreler tek "Filtre" düğmesinin altında; ekranda arama ve alıntılar öne çıkar
  const active = () => (hlState.book ? 1 : 0) + (hlState.fav ? 1 : 0) + (hlState.sort !== 'new' ? 1 : 0);
  const badge = el('span', { class: 'f-badge' });
  const setBadge = () => { const n = active(); badge.textContent = n ? String(n) : ''; badge.hidden = !n; };
  [bookSel, sortSel].forEach(x => x.addEventListener('change', setBadge)); favBtn.addEventListener('click', setBadge); setBadge();
  const panel = el('div', { class: 'hl-filter', hidden: !hlState.panel },
    el('div', { class: 'toolbar' }, bookSel, sortSel, favBtn),
    el('div', { class: 'hl-tools' },
      button('Arşivine sor', { icon: 'chat', small: true, variant: 'ghost', href: '#/sor' }),
      button('Etiketler', { icon: 'note', small: true, variant: 'ghost', href: '#/etiketler' }),
      button('Harita', { icon: 'graph', small: true, variant: 'ghost', href: '#/harita' })));
  const fBtn = el('button', { type: 'button', class: 'icon-btn f-btn', 'aria-expanded': String(!!hlState.panel), 'aria-label': 'Filtreler ve araçlar', title: 'Filtreler ve araçlar' }, icon('list', { size: 18 }), badge);
  fBtn.onclick = () => { hlState.panel = !hlState.panel; panel.hidden = !hlState.panel; fBtn.setAttribute('aria-expanded', String(hlState.panel)); };
  return el('section', {},
    pageHeader('Alıntılarım', { actions: [button('Bilgi Arşivim', { small: true, icon: 'graph', href: '#/arsiv' })] }),
    hlState.tag ? el('div', { class: 'active-filter' }, el('span', {}, 'Etiket: ', el('strong', {}, '#' + hlState.tag)),
      button('Filtreyi kaldır', { small: true, variant: 'ghost', icon: 'x', onClick: () => { hlState.tag = ''; location.hash = '#/alintilar'; } })) : null,
    el('div', { class: 'toolbar hl-top' }, el('div', { class: 'search' }, icon('search', { size: 18 }), search), fBtn),
    panel,
    countEl, list);
}
