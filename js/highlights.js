// Alıntı düzenleme, Alıntılarım ekranı ve yapay zekâ sonuçlarının onay ekranı.
import { el, includesTr, comparePage, compareTr, toast, confirmDialog, debounce, formatDate } from './utils.js';
import { icon } from './icons.js';
import { MARK_TYPES } from './database.js';
import { state, bookById, findDuplicate, saveHighlights } from './store.js';
import { refresh } from './router.js';
import { button, pageHeader, emptyState, highlightCard, field, select } from './ui.js';
import { tagInput, hasTag } from './tags.js';
import { getSugg, setSugg } from './tagsugg.js';
import { allCategories, vocabulary, analyzeOne, textHash, KINDS, findTopic, addTopicToTree, titleTopic, topicTree, cleanPerson } from './classify.js';
import { hasApiKey, foldKey } from './gemini.js';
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
    const tags = tagInput(allTags.filter(t => !isP(t)));
    const persons = tagInput(allTags.filter(isP).map(t => t.replace(/^ki[şs]i\//i, '')), { pool: voc.persons, listId: 'person-suggest', placeholder: 'Şahsiyet adı yaz, Enter’a bas', label: 'Şahsiyet ekle', max: 6, quick: 6, mark: '' });
    const topics = tagInput((base.topics || []).slice(0, 2), { pool: voc.topics, listId: 'topic-suggest', placeholder: 'Ana konu (sonra isteğe bağlı yan konu)', label: 'Konu ekle', max: 2, quick: 6 });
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
          ...h, text: t, page: page.value.trim(), markType: mark.value,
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
      el('div', { class: 'grid-2' }, field('Sayfa', page), field('İşaret türü', mark)),
      el('div', { class: 'comment-field' }, field('Kişisel not (kendi yorumun)', comment, 'Başka bir kitaba [[Kitap adı]], konuya #etiket ile bağlantı verebilirsin.'),
        el('div', { class: 'row-actions' }, wikiButton(comment))),
      el('fieldset', { class: 'cls-fieldset' }, el('legend', {}, 'Sınıflandırma'), suggestRow,
        el('div', { class: 'grid-2' }, field('Ana kategori', mainCat), field('Alıntı türü', kind)),
        el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Konu'), topics.root, el('span', { class: 'field-hint' }, 'İlki ana konu, ikincisi isteğe bağlı yan konu. Listede olmayan konu yazarsan konu listene eklenir.')),
        el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Şahsiyetler'), persons.root, el('span', { class: 'field-hint' }, 'Alıntıda adı geçen ya da alıntının hakkında olduğu kişiler (ör. II. Abdülhamid).')),
        el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Etiketler (isteğe bağlı)'), tags.root),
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
const fold = t => foldKey(t);
/** Konu filtresi: "k:Kategori" → o kategorinin tüm alıntıları; aksi hâlde ana/yan konu eşleşmesi */
function topicMatch(h, v) {
  if (v.startsWith('k:')) return fold(h.categories?.[0]) === fold(v.slice(2));
  return (h.topics || []).some(t => fold(t) === fold(v));
}
const hlState = { q: '', book: '', fav: false, sort: 'new', limit: 60, tag: '', panel: false, topic: '' };

export function highlightsView({ params } = {}) {
  if (params?.has('etiket')) { hlState.tag = params.get('etiket') || ''; hlState.limit = 60; }
  if (params?.has('konu')) { hlState.topic = params.get('konu') || ''; hlState.limit = 60; }
  const list = el('div', { class: 'hl-list' });
  const countEl = el('p', { class: 'muted small' });
  const draw = () => {
    let items = state.highlights.filter(h => {
      if (hlState.book && h.bookId !== hlState.book) return false;
      if (hlState.fav && !h.favorite) return false;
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
  // Konu filtresi (öne çıkan): kategori grupları altında konular; "k:" ile tüm kategori seçilebilir
  const topicSel = el('select', { class: 'topic-filter', 'aria-label': 'Konu filtresi' }, el('option', { value: '' }, 'Tüm konular'),
    topicTree().map(g => {
      const n = c => state.highlights.filter(h => topicMatch(h, c)).length;
      const ts = g.t.map(t => ({ t, n: n(t) })).filter(x => x.n);
      const cn = n('k:' + g.c);
      return cn || ts.length ? el('optgroup', { label: g.c }, el('option', { value: 'k:' + g.c }, `Tüm ${g.c} (${cn})`), ts.map(x => el('option', { value: x.t }, `${x.t} (${x.n})`))) : null;
    }));
  topicSel.value = hlState.topic;
  topicSel.onchange = () => { hlState.topic = topicSel.value; hlState.limit = 60; draw(); };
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
      button('Konular', { icon: 'note', small: true, variant: 'ghost', href: '#/etiketler' }),
      button('Harita', { icon: 'graph', small: true, variant: 'ghost', href: '#/harita' })));
  const fBtn = el('button', { type: 'button', class: 'icon-btn f-btn', 'aria-expanded': String(!!hlState.panel), 'aria-label': 'Filtreler ve araçlar', title: 'Filtreler ve araçlar' }, icon('list', { size: 18 }), badge);
  fBtn.onclick = () => { hlState.panel = !hlState.panel; panel.hidden = !hlState.panel; fBtn.setAttribute('aria-expanded', String(hlState.panel)); };
  return el('section', {},
    pageHeader('Alıntılarım', { actions: [button('Harita', { small: true, icon: 'graph', variant: 'ghost', href: '#/harita' }), button('Bilgi Arşivim', { small: true, icon: 'layers', href: '#/arsiv' })] }),
    hlState.tag ? el('div', { class: 'active-filter' }, el('span', {}, 'Etiket: ', el('strong', {}, '#' + hlState.tag)),
      button('Filtreyi kaldır', { small: true, variant: 'ghost', icon: 'x', onClick: () => { hlState.tag = ''; location.hash = '#/alintilar'; } })) : null,
    el('div', { class: 'toolbar hl-top' }, el('div', { class: 'search' }, icon('search', { size: 18 }), search), fBtn),
    topicSel,
    panel,
    countEl, list);
}
