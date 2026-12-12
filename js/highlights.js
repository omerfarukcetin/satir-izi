// Alıntı düzenleme, Alıntılarım ekranı ve yapay zekâ sonuçlarının onay ekranı.
import { queue } from './instagram.js';
import { el, includesTr, comparePage, compareTr, toast, confirmDialog, choiceDialog, debounce, formatDate } from './utils.js';
import { icon } from './icons.js';
import { MARK_TYPES } from './database.js';
import { state, bookById, findDuplicate, saveHighlights } from './store.js';
import { refresh } from './router.js';
import { button, pageHeader, emptyState, highlightCard, field, select } from './ui.js';
import { tagInput, hasTag } from './tags.js';
import { getSugg, setSugg } from './tagsugg.js';
import { allCategories, vocabulary, analyzeOne, textHash, KINDS, findTopic, addTopicToTree, titleTopic, topicTree, cleanPerson } from './classify.js';
import { hasApiKey, foldKey } from './gemini.js';
import { quotesHeader } from './qnav.js';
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
    const isP = t => /^ki[şs]i\//i.test(t);
    const allTags = [...(h.tags || []), ...(base === sg ? (sg.tags || []) : [])];
    const tags = tagInput(allTags.filter(t => !isP(t)), { quick: 3 });
    const persons = tagInput(allTags.filter(isP).map(t => t.replace(/^ki[şs]i\//i, '')), { pool: voc.persons, listId: 'person-suggest', placeholder: 'Şahsiyet adı yaz, Enter’a bas', label: 'Şahsiyet ekle', max: 6, quick: 3, mark: '' });
    const topics = tagInput((base.topics || []).slice(0, 2), { pool: voc.topics, listId: 'topic-suggest', placeholder: 'Ana konu (sonra isteğe bağlı yan konu)', label: 'Konu ekle', max: 2, quick: 3 });
    const cats = allCategories();
    const mainCat = el('select', { 'aria-label': 'Ana kategori' }, el('option', { value: '' }, '— seçilmedi —'), cats.map(c => el('option', { value: c }, c)));
    mainCat.value = base.categories?.[0] || '';
    const kind = el('select', { 'aria-label': 'Alıntı türü' }, el('option', { value: '' }, '— seçilmedi —'), KINDS.map(k => el('option', { value: k }, k)));
    kind.value = base.kind || '';
    const ideaBox = el('textarea', { rows: 2, maxlength: 600, placeholder: 'Alıntının temel mesajı (1-2 cümle)' });
    ideaBox.value = h.idea || sg?.idea || '';
    const related = relatedEditor(h.id);
    const suggOut = el('span', { class: 'muted small' });
    const suggBtn = button('Yapay zekâ ile analiz et', { icon: 'scan', small: true, variant: 'ghost',
      title: 'Kategori, konu, şahsiyet, tür ve ana fikir önerir', onClick: async () => {
        // Düğme hiç sessizce kapalı kalmaz: neden çalışmadığı yanında yazar
        if (!hasApiKey()) { suggOut.replaceChildren('Gemini anahtarı girilmemiş. ', el('a', { href: '#/ayarlar', onclick: () => dlg.close() }, 'Ayarlar’dan gir')); return; }
        if (navigator.onLine === false) { suggOut.textContent = 'İnternet bağlantısı yok.'; return; }
        if (!text.value.trim()) { toast('Önce alıntı metnini yaz.'); return; }
        suggBtn.disabled = true; suggOut.textContent = 'Analiz ediliyor…';
        try {
          const r = await analyzeOne({ id: h.id, text: text.value, comment: comment.value, bookId: h.bookId });
          if (!r) { suggOut.textContent = 'Yapay zekâdan sonuç gelmedi; biraz sonra yeniden dene.'; return; }
          if (r.categories[0]) mainCat.value = r.categories[0];
          r.topics.forEach(t => topics.add(t)); if (!r.topics.length && r.newTopic) topics.add(r.newTopic.t); r.tags.forEach(t => (isP(t) ? persons.add(t.replace(/^ki[şs]i\//i, '')) : tags.add(t)));
          if (r.kind) kind.value = r.kind;
          if (r.idea) ideaBox.value = r.idea;
          suggOut.textContent = 'Öneriler alanlara yerleştirildi; istediğini değiştir.';
        } catch (e) { suggOut.textContent = 'Analiz yapılamadı: ' + (e.full || e.message || e); console.warn('Analiz', e); }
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
      // Konular sözlükteki yazımıyla; sözlükte olmayan yeni konu seçili kategoriye eklenir
      const tps = [];
      for (const x of topics.get().map(x => x.split('/').pop().trim()).filter(Boolean)) {
        const f = findTopic(x);
        if (!f) await addTopicToTree(mainCat.value || 'Diğer', x);
        tps.push(f?.t || titleTopic(x));
      }
      if (!mainCat.value && tps[0]) mainCat.value = findTopic(tps[0])?.c || '';
      try {
        [result] = await saveHighlights([{
          ...h, autoCls: false, text: t, page: page.value.trim(), markType: mark.value,
          comment: comment.value, idea: ideaBox.value.trim(), tags: [...tags.get().map(x => isP(x) ? x : x.split('/').pop().trim()), ...persons.get().map(cleanPerson).filter(Boolean).map(x => 'kişi/' + x)].filter(Boolean), favorite: fav.checked,
          categories: mainCat.value ? [mainCat.value] : [], topics: [...new Set(tps)].slice(0, 2), kind: kind.value,
          ...(mainCat.value || tps.length ? { aiv: textHash(t) } : {}), links: related.get(),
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
      // Önde: metin, sayfa, not, kategori › konu, şahsiyet. Seyrek kullanılanlar "Diğer alanlar" altında katlı
      field('Sayfa', page),
      el('div', { class: 'comment-field' }, field('Kişisel not (kendi yorumun)', comment),
        el('div', { class: 'row-actions' }, wikiButton(comment))),
      el('fieldset', { class: 'cls-fieldset' }, el('legend', {}, 'Konu'), suggestRow,
        field('Kategori', mainCat),
        el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Konu'), topics.root, el('span', { class: 'field-hint' }, 'İlki ana konu, ikincisi isteğe bağlı yan konu.')),
        el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Şahsiyetler'), persons.root)),
      el('details', { class: 'more-fields' },
        el('summary', {}, el('span', {}, 'Diğer alanlar'), el('span', { class: 'muted small' }, 'Ana fikir, tür, etiketler, işaret, ilgili alıntılar, favori')),
        el('div', { class: 'more-fields-body' },
          field('Ana fikir', ideaBox),
          el('div', { class: 'grid-2' }, field('Alıntı türü', kind), field('İşaret türü', mark)),
          el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Etiketler (isteğe bağlı)'), tags.root),
          el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'İlgili alıntılar ve notlar'), related.root),
          el('label', { class: 'check' }, fav, el('span', {}, 'Favorilere ekle')))),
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
const fold = t => foldKey(t);
/** Konu filtresi: "k:Kategori" → o kategorinin tüm alıntıları; aksi hâlde ana/yan konu eşleşmesi */
function topicMatch(h, v) {
  if (v.startsWith('k:')) return fold(h.categories?.[0]) === fold(v.slice(2));
  return (h.topics || []).some(t => fold(t) === fold(v));
}
const hlState = { q: '', book: '', fav: false, unshared: false, sort: 'new', limit: 60, tag: '', panel: false, topic: '' };

export function highlightsView({ params } = {}) {
  if (params?.has('etiket')) { hlState.tag = params.get('etiket') || ''; hlState.limit = 60; }
  if (params?.has('konu')) { hlState.topic = params.get('konu') || ''; hlState.limit = 60; }
  const list = el('div', { class: 'hl-list' });
  const countEl = el('p', { class: 'muted small' });
  const draw = () => {
    let items = state.highlights.filter(h => {
      if (hlState.book && h.bookId !== hlState.book) return false;
      if (hlState.fav && !h.favorite) return false;
      if (hlState.unshared && h.sharedAt) return false;
      if (hlState.tag && !hasTag(h, hlState.tag, 'comment')) return false;
      if (hlState.topic && !topicMatch(h, hlState.topic)) return false;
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
    // Sayı yalnızca filtre/arama varken (toplam zaten başlıkta yazıyor)
    const filtered = hlState.q || hlState.topic || hlState.book || hlState.fav || hlState.unshared || hlState.tag;
    countEl.textContent = filtered ? `${items.length} sonuç` : ''; countEl.hidden = !filtered;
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
  const unBtn = el('button', { type: 'button', class: 'chip-btn', 'aria-pressed': String(hlState.unshared), title: 'Yalnızca paylaşılmamış alıntılar' }, icon('share', { size: 16 }), el('span', {}, 'Paylaşılmadı'));
  unBtn.onclick = () => { hlState.unshared = !hlState.unshared; unBtn.setAttribute('aria-pressed', String(hlState.unshared)); draw(); };
  // Konu filtresi: arama altında yatay kaydırılan çipler (en çok alıntısı olan konular önde); "Diğer…" tam listeyi açar
  const tcount = new Map();
  for (const h of state.highlights) for (const t of h.topics || []) tcount.set(t, (tcount.get(t) || 0) + 1);
  const topTopics = [...tcount].sort((x, y) => y[1] - x[1]).map(([t]) => t);
  const topicChips = el('div', { class: 'topic-chips', role: 'tablist', 'aria-label': 'Konu filtresi' });
  const setTopic = v => { hlState.topic = v; hlState.limit = 60; drawTopicChips(); draw(); };
  const label = v => v.startsWith('k:') ? v.slice(2) + ' (tümü)' : v;
  const drawTopicChips = () => {
    const shown = topTopics.slice(0, 10);
    if (hlState.topic && !shown.includes(hlState.topic)) shown.unshift(hlState.topic);
    const chip = (v, text) => el('button', { type: 'button', role: 'tab', class: 'tchip' + (hlState.topic === v ? ' on' : ''), 'aria-selected': String(hlState.topic === v), onclick: () => setTopic(hlState.topic === v && v ? '' : v) }, text);
    topicChips.replaceChildren(chip('', 'Tümü'), ...shown.map(t => chip(t, label(t))),
      topTopics.length > 10 || topicTree().length ? el('button', { type: 'button', class: 'tchip tchip-more', onclick: async () => {
        const v = await choiceDialog({ title: 'Konu seç', options: topicTree().flatMap(g => {
          const cn = state.highlights.filter(h => topicMatch(h, 'k:' + g.c)).length;
          const ts = g.t.filter(t => tcount.get(t));
          return cn || ts.length ? [{ value: 'k:' + g.c, label: g.c, description: `Kategorinin tümü · ${cn} alıntı` }, ...ts.map(t => ({ value: t, label: '— ' + t, description: `${tcount.get(t)} alıntı` }))] : [];
        }) });
        if (v) setTopic(v);
      } }, 'Diğer…') : null);
  };
  drawTopicChips();
  draw();
  // Araçlar ve filtreler tek "Filtre" düğmesinin altında; ekranda arama ve alıntılar öne çıkar
  const active = () => (hlState.book ? 1 : 0) + (hlState.fav ? 1 : 0) + (hlState.unshared ? 1 : 0) + (hlState.sort !== 'new' ? 1 : 0);
  const badge = el('span', { class: 'f-badge' });
  const setBadge = () => { const n = active(); badge.textContent = n ? String(n) : ''; badge.hidden = !n; };
  [bookSel, sortSel].forEach(x => x.addEventListener('change', setBadge)); favBtn.addEventListener('click', setBadge); unBtn.addEventListener('click', setBadge); setBadge();
  const panel = el('div', { class: 'hl-filter', hidden: !hlState.panel },
    el('div', { class: 'toolbar' }, bookSel, sortSel, favBtn, unBtn),
    el('div', { class: 'hl-tools' }, button('Etiketler', { icon: 'note', small: true, variant: 'ghost', href: '#/etiketler' }),
      button(`Paylaşım listesi${queue().length ? ` (${queue().length})` : ''}`, { icon: 'share', small: true, variant: 'ghost', href: '#/paylasim' })));
  const fBtn = el('button', { type: 'button', class: 'icon-btn f-btn', 'aria-expanded': String(!!hlState.panel), 'aria-label': 'Filtreler ve araçlar', title: 'Filtreler ve araçlar' }, icon('list', { size: 18 }), badge);
  fBtn.onclick = () => { hlState.panel = !hlState.panel; panel.hidden = !hlState.panel; fBtn.setAttribute('aria-expanded', String(hlState.panel)); };
  return el('section', {},
    ...quotesHeader('liste'),
    hlState.tag ? el('div', { class: 'active-filter' }, el('span', {}, 'Etiket: ', el('strong', {}, '#' + hlState.tag)),
      button('Filtreyi kaldır', { small: true, variant: 'ghost', icon: 'x', onClick: () => { hlState.tag = ''; location.hash = '#/alintilar'; } })) : null,
    el('div', { class: 'toolbar hl-top' }, el('div', { class: 'search' }, icon('search', { size: 18 }), search), fBtn),
    topicChips,
    panel,
    countEl, list);
}
