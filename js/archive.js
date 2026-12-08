// Bilgi Arşivim: kitaplardan bağımsız olarak bütün alıntılar — kategori, konu ve etikete göre;
// ilişkili kavramlar, benzer alıntılar, konu özetleri ve istatistikler.
import { el, toast, includesTr, compareTr, isOnline, choiceDialog, confirmDialog } from './utils.js';
import { icon } from './icons.js';
import { state, bookById, saveHighlights } from './store.js';
import { refresh } from './router.js';
import { button, iconButton, pageHeader, emptyState, highlightCard } from './ui.js';
import { askArchive, hasApiKey, foldKey } from './gemini.js';
import { selectItems, renderAnswer } from './ask.js';
import { allCategories, pendingCount, analyzeAll, autoTagOn, isClassified, saveCategories, applySuggestion, catTone, autoApplyOn, topicTree, findTopic, editTopic, allPersons, findPerson } from './classify.js';
import { migrationBanner, topicsPanel, addCategory } from './topics.js';
import { quotesHeader } from './qnav.js';
import { openPrint } from './print.js';
import { getSugg } from './tagsugg.js';
import { setSetting } from './database.js';
import { openHighlightEditor } from './highlights.js';
import { askName } from './tags.js';

const TYPES = { kategori: 'Kategori', konu: 'Konu', kisi: 'Şahsiyet', etiket: 'Etiket' };
const PLURAL = { kategori: 'Kategoriler', konu: 'Konular', kisi: 'Şahsiyetler', etiket: 'Etiketler' };
const view = { tab: 'konu', f: null, q: '', summary: null, limit: 40 };   // f: { type, value }

const isMeta = t => /^(t[üu]r|ki[şs]i)\//i.test(t);
/** Alıntının bir türdeki değerleri */
function valuesOf(h, type) {
  if (type === 'kategori') return h.categories || [];
  if (type === 'konu') return h.topics || [];
  if (type === 'etiket') return (h.tags || []).filter(t => !isMeta(t));
  if (type === 'kisi') return (h.tags || []).filter(t => /^ki[şs]i\//i.test(t)).map(t => t.replace(/^ki[şs]i\//i, ''));
  return [];
}
const matches = (h, f) => valuesOf(h, f.type).some(v => foldKey(v) === foldKey(f.value));

/** Sayımlar: [{ name, n }] çoktan aza */
function counts(type, list = state.highlights) {
  const m = new Map();
  for (const h of list) for (const v of valuesOf(h, type)) { const k = foldKey(v); const e = m.get(k) || { name: v, n: 0 }; e.n++; m.set(k, e); }
  if (type === 'kategori') for (const c of allCategories()) if (!m.has(foldKey(c))) m.set(foldKey(c), { name: c, n: 0 });
  return [...m.values()].sort((a, b) => b.n - a.n || compareTr(a.name, b.name));
}

/** Bir filtreyle birlikte en sık geçen konu ve etiketler (ilişkili kavramlar) */
function relatedOf(f, list) {
  const out = [], seen = new Set([foldKey(f.value)]);
  for (const type of ['konu', 'etiket']) for (const c of counts(type, list)) {
    if (!c.n || seen.has(foldKey(c.name))) continue;
    seen.add(foldKey(c.name)); out.push({ type, ...c });
  }
  return out.sort((a, b) => b.n - a.n).slice(0, 10);
}

/** Benzer alıntılar: ortak konu, etiket, kategori ve kişiye göre puan; farklı kitaplar öne çıkar */
export function similarTo(h, n = 5) {
  const sets = t => new Set(valuesOf(h, t).map(foldKey));
  const T = sets('konu'), G = sets('etiket'), C = sets('kategori'), P = sets('kisi');
  if (!T.size && !G.size && !C.size) return [];
  const score = x => {
    let s = 0;
    for (const v of valuesOf(x, 'konu')) if (T.has(foldKey(v))) s += 4;
    for (const v of valuesOf(x, 'etiket')) if (G.has(foldKey(v))) s += 3;
    for (const v of valuesOf(x, 'kisi')) if (P.has(foldKey(v))) s += 2;
    if (x.categories?.[0] && C.has(foldKey(x.categories[0]))) s += 1;
    if (s && x.bookId !== h.bookId) s += 1;
    return s;
  };
  return state.highlights.filter(x => x.id !== h.id).map(x => ({ x, s: score(x) })).filter(e => e.s >= 4).sort((a, b) => b.s - a.s).slice(0, n).map(e => e.x);
}

function miniQuote(h) {
  const b = bookById(h.bookId);
  return el('a', { class: 'arc-mini', href: `#/kitap/${encodeURIComponent(h.bookId)}` },
    el('span', { class: 'arc-mini-text' }, h.text.length > 180 ? h.text.slice(0, 180) + '…' : h.text),
    el('span', { class: 'muted small' }, `${b?.title || ''}${b?.author ? ' · ' + b.author : ''}${h.page ? ' · s. ' + h.page : ''}`));
}

function card(h) {
  const sim = similarTo(h);
  return el('div', { class: 'arc-item' },
    // Kitap adı grup başlığında yazıyor; kartta tekrar edilmez
    highlightCard(h, { showBook: false, onEdit: x => openHighlightEditor(x).then(r => r && refresh()) }),
    sim.length ? el('details', { class: 'arc-sim' }, el('summary', {}, `Benzer alıntılar (${sim.length})`), el('div', { class: 'arc-mini-list' }, sim.map(miniQuote))) : null);
}

/** Kategori kartları: her kategori kendi renginde; alıntı sayısı ve en çok geçen konusu */
function catCards() {
  const list = counts('kategori');
  const empty = list.filter(c => !c.n);
  return el('div', { class: 'cat-wrap' }, el('div', { class: 'cat-grid' }, list.filter(c => c.n).map(c => {
    const qs = state.highlights.filter(h => h.categories?.[0] && foldKey(h.categories[0]) === foldKey(c.name));
    const top = counts('konu', qs)[0];
    return el('button', { type: 'button', class: `cat-card cat-${catTone(c.name)}${c.n ? '' : ' is-empty'}`, onclick: () => pick('kategori', c.name) },
      el('span', { class: 'cat-name' }, c.name),
      el('span', { class: 'cat-n' }, c.n ? `${c.n} alıntı` : 'Henüz yok'),
      top ? el('span', { class: 'cat-top' }, `En çok: ${top.name}`) : null);
  })),
  empty.length ? el('p', { class: 'cat-empty' }, el('span', { class: 'muted' }, 'Henüz alıntısı olmayan: '),
    empty.map((c, i) => [i ? ', ' : '', el('span', { class: `cat-dot cat-${catTone(c.name)}` }), c.name]).flat()) : null);
}

/** Bar listesi (sayılarla) */
function bars(list, type, { max = 8, onPick } = {}) {
  const top = list.filter(x => x.n).slice(0, max);
  if (!top.length) return el('p', { class: 'muted small' }, 'Henüz yok.');
  const peak = top[0].n;
  return el('div', { class: 'arc-bars' }, top.map(x => el('button', { type: 'button', class: 'arc-bar', onclick: () => (onPick || pick)(type, x.name) },
    el('span', { class: 'arc-bar-name' }, type === 'etiket' ? '#' + x.name : x.name),
    el('span', { class: 'arc-bar-track' }, el('span', { class: 'arc-bar-fill', style: `width:${Math.max(6, Math.round(x.n / peak * 100))}%` })),
    el('span', { class: 'arc-bar-n' }, String(x.n)))));
}

function pick(type, value) { view.f = { type, value }; view.summary = null; view.limit = 40; view.q = ''; location.hash = `#/arsiv?${type}=${encodeURIComponent(value)}`; }

/** Zaman içinde ilgi: son 6 ayın en çok kategorileri */
function timeline() {
  const months = new Map();
  for (const h of state.highlights) {
    const c = h.categories?.[0]; if (!c) continue;
    const k = String(h.createdAt || '').slice(0, 7); if (!k) continue;
    const m = months.get(k) || new Map(); m.set(c, (m.get(c) || 0) + 1); months.set(k, m);
  }
  const keys = [...months.keys()].sort().slice(-6);
  if (!keys.length) return el('p', { class: 'muted small' }, 'Sınıflandırılmış alıntılar biriktikçe burada aylara göre ilgi alanların görünür.');
  const name = k => new Date(k + '-01T12:00:00').toLocaleDateString('tr-TR', { month: 'long', year: '2-digit' });
  return el('div', { class: 'arc-time' }, keys.map(k => {
    const top = [...months.get(k)].sort((a, b) => b[1] - a[1]).slice(0, 2);
    return el('div', { class: 'arc-time-row' }, el('span', { class: 'arc-time-m' }, name(k)),
      el('span', {}, top.map(([c, n], i) => el('span', { class: i ? 'muted' : '' }, (i ? ' · ' : '') + `${c} (${n})`))));
  }));
}

/** En sık birlikte geçen kavram çiftleri */
function pairs() {
  const m = new Map();
  for (const h of state.highlights) {
    const vs = [...new Set([...valuesOf(h, 'konu'), ...valuesOf(h, 'etiket')].map(v => v.toLocaleLowerCase('tr')))].sort(compareTr);
    for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) { const k = vs[i] + '\u0000' + vs[j]; m.set(k, (m.get(k) || 0) + 1); }
  }
  const top = [...m].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 6);
  if (!top.length) return el('p', { class: 'muted small' }, 'Aynı alıntılarda birlikte geçen kavramlar burada görünecek.');
  return el('div', { class: 'chips' }, top.map(([k, n]) => { const [a, b] = k.split('\u0000'); return el('span', { class: 'chip chip-soft' }, `${a} ↔ ${b} · ${n}`); }));
}

/** Yapay zekâ ile konu özeti / karşılaştırma (yalnızca bu alıntılardan, kaynaklı) */
function aiBox(f, list, canAI) {
  const out = el('div', { class: 'arc-ai-out' });
  const draw = () => out.replaceChildren(view.summary && view.summary.key === f.type + f.value ? renderAnswer(view.summary.turn) : '');
  const run = async (q) => {
    if (!canAI) { toast('Bunun için internet ve Gemini anahtarı gerekli.'); return; }
    const ids = new Set(list.map(h => h.id));
    const sel = selectItems(q).items.filter(it => ids.has(it.id));
    const items = (sel.length ? sel : selectItems(q).items).map((it, i) => ({ ...it, key: 'K' + (i + 1) }));
    const turn = { q, pending: true, items, considered: items.length };
    view.summary = { key: f.type + f.value, turn }; draw();
    try { turn.result = await askArchive({ question: q, items }); } catch (e) { turn.error = e.full || e.message; }
    finally { turn.pending = false; draw(); }
  };
  const v = f.value;
  draw();
  return el('div', { class: 'arc-ai' },
    el('div', { class: 'chips' },
      button('Bütüncül özet', { small: true, variant: 'primary', icon: 'scan', disabled: !canAI, onClick: () => run(`“${v}” hakkındaki alıntılarımdan bütüncül bir özet çıkar: ortak düşünceler, farklı vurgular ve öne çıkan dersler.`) }),
      button('Yazarları karşılaştır', { small: true, variant: 'ghost', disabled: !canAI, onClick: () => run(`Farklı yazarların “${v}” hakkındaki düşüncelerini alıntılarıma göre karşılaştır; benzerlik ve farkları yazar ve kitap adıyla göster.`) })),
    out);
}

/** Kategorileri düzenle: yeniden adlandır, sil, ekle (alıntılar da güncellenir) */
export function editCategories() {
  const used = counts('kategori');
  const names = [...new Set([...allCategories(), ...used.filter(u => u.n).map(u => u.name)])];
  const nOf = n => used.find(u => foldKey(u.name) === foldKey(n))?.n || 0;
  const rows = names.map(name => ({ name, input: el('input', { value: name, maxlength: 40, 'aria-label': 'Kategori adı' }), removed: false }));
  const box = el('div', { class: 'cat-edit' });
  const draw = () => box.replaceChildren(...rows.map(r => el('div', { class: 'cat-row' + (r.removed ? ' is-removed' : '') },
    r.input, el('span', { class: 'muted small' }, r.name ? String(nOf(r.name)) : 'yeni'),
    el('button', { type: 'button', class: 'icon-btn icon-btn-ghost', 'aria-label': r.removed ? 'Geri al' : 'Sil', title: r.removed ? 'Geri al' : 'Sil', onclick: () => { r.removed = !r.removed; r.input.disabled = r.removed; draw(); } }, icon(r.removed ? 'rotateRight' : 'trash', { size: 16 })))));
  draw();
  const add = el('input', { placeholder: 'Yeni kategori adı', maxlength: 40, 'aria-label': 'Yeni kategori' });
  const addBtn = button('Ekle', { small: true, onClick: () => { const v = add.value.trim(); if (!v) return; if (rows.some(r => !r.removed && foldKey(r.input.value) === foldKey(v))) { toast('Bu kategori zaten var.'); return; } rows.push({ name: '', input: el('input', { value: v, maxlength: 40 }), removed: false }); add.value = ''; draw(); } });
  add.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addBtn.click(); } });
  const dlg = el('dialog', { class: 'dialog' },
    el('h2', {}, 'Kategoriler'),
    el('p', { class: 'muted small' }, 'Yapay zekâ yalnızca bu listeden seçer. Adını değiştirdiğin veya sildiğin kategori alıntılarda da güncellenir; silinen kategorinin alıntıları silinmez.'),
    box, el('div', { class: 'cat-add' }, add, addBtn),
    el('div', { class: 'row-actions end' },
      button('Vazgeç', { onClick: () => dlg.close() }),
      button('Kaydet', { variant: 'primary', icon: 'check', onClick: async () => {
        const live = rows.filter(r => !r.removed && r.input.value.trim());
        if (!live.length) { toast('En az bir kategori kalmalı.'); return; }
        const n = await saveCategories(live.map(r => r.input.value), rows.filter(r => r.name && !r.removed).map(r => [r.name, r.input.value.trim()]), rows.filter(r => r.name && r.removed).map(r => r.name));
        dlg.close(); toast(n ? `Kategoriler kaydedildi; ${n} alıntı güncellendi.` : 'Kategoriler kaydedildi.'); refresh();
      } })));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg); dlg.showModal();
}

function topicMenu(name) {
  return async () => {
    const v = await choiceDialog({ title: name, options: [
      { value: 'rename', label: 'Yeniden adlandır' },
      { value: 'merge', label: 'Başka konuyla birleştir' },
      { value: 'delete', label: 'Konuyu kaldır', description: 'Alıntılar silinmez', danger: true },
    ] });
    if (!v) return;
    let to = null;
    if (v === 'rename') {
      to = await askName('Konuyu yeniden adlandır', name, '');
      if (!to || !to.trim() || to.trim() === name) return;
    } else if (v === 'merge') {
      to = await choiceDialog({ title: `“${name}” hangi konuya katılsın?`, options: topicTree().flatMap(g => g.t.filter(t => foldKey(t) !== foldKey(name)).map(t => ({ value: t, label: t, description: g.c }))) });
      if (!to) return;
    } else if (!await confirmDialog({ title: `“${name}” kaldırılsın mı?`, message: 'Bu konu bütün alıntılardan ve konu listesinden kaldırılır.', confirmLabel: 'Kaldır', danger: true })) return;
    const n = await editTopic(name, to ? { rename: to } : { remove: true });
    toast(`${n} alıntı güncellendi.`);
    if (to) pick('konu', findTopic(to)?.t || to); else { view.f = null; location.hash = '#/konular'; }
  };
}

/** Konu dizini: kategoriye göre gruplu, sayılarıyla */
function topicDir() {
  const kc = new Map(counts('konu').map(c => [foldKey(c.name), c.n]));
  const tree = topicTree().map(g => ({ c: g.c, t: [...g.t] }));
  // Listede olmayan konular da alıntının kategorisi altında görünsün
  const known = new Set(tree.flatMap(g => g.t.map(foldKey)));
  for (const h of state.highlights) for (const t of h.topics || []) {
    if (known.has(foldKey(t))) continue; known.add(foldKey(t));
    const c = h.categories?.[0] || 'Diğer';
    (tree.find(g => foldKey(g.c) === foldKey(c)) || (tree.push({ c, t: [] }), tree[tree.length - 1])).t.push(t);
  }
  const groups = tree.map(g => ({ g, ts: g.t.map(t => ({ t, n: kc.get(foldKey(t)) || 0 })).filter(x => x.n).sort((a, b) => b.n - a.n) })).filter(x => x.ts.length);
  if (!groups.length) return el('p', { class: 'muted small' }, 'Henüz konusu olan alıntı yok.');
  return el('div', { class: 'topic-dir' }, groups.map(({ g, ts }) => el('div', { class: `topic-dir-g cat-${catTone(g.c)}` },
    el('button', { type: 'button', class: 'topic-dir-cat', onclick: () => pick('kategori', g.c) }, el('span', { class: 'cat-dot' }), g.c),
    el('div', { class: 'chips' }, ts.map(x => el('button', { type: 'button', class: 'chip-btn chip-sm', onclick: () => pick('konu', x.t) }, x.t, el('small', {}, ' ' + x.n)))))));
}

/** Konular bölümünün ⋯ menüsü */
async function konularMenu() {
  const v = await choiceDialog({ title: 'Konular', options: [
    { value: 'add', label: 'Kategori ekle' },
    { value: 'edit', label: 'Kategorileri düzenle', description: 'Sırala, yeniden adlandır, sil' },
    { value: 'stats', label: 'İstatistikler', description: 'En çok okuduğun konular, birlikte geçen kavramlar, zaman içinde' },
    { value: 'tags', label: 'Etiketler', description: 'İsteğe bağlı etiketleri düzenle' },
  ] });
  if (v === 'add') addCategory(); else if (v === 'edit') editCategories(); else if (v === 'tags') location.hash = '#/etiketler';
  else if (v === 'stats') {
    const dlg = el('dialog', { class: 'dialog dialog-wide' }, el('h2', {}, 'İstatistikler'),
      el('div', { class: 'arc-dir' }, catCards()),
      el('div', { class: 'arc-stats' },
        el('div', { class: 'arc-stat card' }, el('h3', {}, 'En çok okuduğun konular'), bars(counts('konu'), 'konu', { max: 5 })),
        el('div', { class: 'arc-stat card' }, el('h3', {}, 'Birlikte geçen kavramlar'), pairs()),
        el('div', { class: 'arc-stat card' }, el('h3', {}, 'Zaman içinde ilgi alanların'), timeline())),
      el('div', { class: 'row-actions end' }, button('Kapat', { onClick: () => dlg.close() })));
    dlg.addEventListener('close', () => dlg.remove());
    dlg.addEventListener('click', e => { if (e.target.closest('a,button.chip-btn,.arc-cat')) dlg.close(); });
    document.body.append(dlg); dlg.showModal();
  }
}

/** Konu / şahsiyet / kategori / etiket sayfasının başlığı: ad, tek satır bilgi, simge düğmeler */
function focusHeader(f, base, back) {
  const ft = f.type === 'konu' ? findTopic(f.value) : null;
  const nb = new Set(base.map(h => h.bookId)).size;
  const sub = [ft ? `${ft.c} › Konu` : TYPES[f.type], `${base.length} alıntı`, `${nb} kitap`].join(' · ');
  return pageHeader(f.type === 'etiket' ? '#' + f.value : f.value, { back, subtitle: sub, actions: [
    iconButton('download', 'PDF olarak al', () => openPrint(`${f.type}=${encodeURIComponent(f.value)}`)),
    f.type === 'konu' || f.type === 'kisi' ? iconButton('send', f.type === 'konu' ? 'Bu konuya sor' : 'Bu şahsiyete sor', () => { location.hash = `#/sor?${f.type}=${encodeURIComponent(f.value)}`; }) : null,
    f.type !== 'kategori' ? iconButton('graph', 'Haritada gör', () => { location.hash = '#/harita?odak=' + encodeURIComponent(`${f.type}:${f.value}`); }) : null,
    f.type === 'konu' ? iconButton('more', 'Konuyu düzenle', topicMenu(f.value)) : null,
  ].filter(Boolean) });
}

export function archiveView({ params } = {}) {
  for (const t of Object.keys(TYPES)) if (params?.has(t)) { const val = params.get(t); if (!view.f || view.f.type !== t || view.f.value !== val) { view.f = { type: t, value: val }; view.summary = null; view.limit = 40; } }
  if (params && ![...Object.keys(TYPES)].some(t => params.has(t))) view.f = null;
  const all = state.highlights;
  if (!all.length) return el('section', {}, ...quotesHeader('konu'), emptyState('Alıntı ekledikçe burada konularına göre düzenlenmiş kişisel arşivin oluşur.'));
  const canAI = hasApiKey() && isOnline();
  const classified = all.filter(isClassified).length;
  const pending = pendingCount();
  const waiting = all.filter(h => !isClassified(h) && getSugg(h.id)).length;

  // Yapay zekâ durumu (tek satır)
  // Yalnızca yapılacak bir şey varsa görünür: analiz edilmemiş alıntı ya da onay bekleyen öneri. Ayarlar: Ayarlar › Yapay zekâ
  const status = pending && canAI || waiting ? el('div', { class: 'arc-status' },
    el('span', { class: 'muted small' }, [pending ? `${pending} alıntı analiz edilmedi` : '', waiting ? `${waiting} öneri onay bekliyor` : ''].filter(Boolean).join(' · ')),
    pending && canAI ? button(`${pending} alıntıyı analiz et`, { small: true, variant: 'primary', icon: 'scan', onClick: async e => {
      const b = e.currentTarget; b.disabled = true; b.lastChild.textContent = 'Analiz ediliyor…';
      const r = await analyzeAll(n => { b.lastChild.textContent = `Analiz ediliyor… ${n}/${pending}`; });
      if (r.done) { location.hash = '#/arsiv?onay='; } else { b.disabled = false; b.lastChild.textContent = `${pending} alıntıyı analiz et`; }
    } }) : null,
    waiting ? button('Onay bekleyenler', { small: true, variant: 'ghost', onClick: () => { view.f = { type: 'onay', value: '' }; location.hash = '#/arsiv?onay='; } }) : null) : null;

  // Arama: kelimeyle anında; "Anlamına göre ara" yapay zekâyla
  const search = el('input', { type: 'search', placeholder: params?.toString() ? 'Bu alıntılarda ara' : 'Arşivde ara', value: view.q, 'aria-label': 'Alıntılarda ara' });
  const semOut = el('div', {});
  search.addEventListener('input', () => { view.q = search.value; drawList(); });
  const semBtn = button('Anlamına göre ara', { small: true, variant: 'ghost', icon: 'scan', disabled: !canAI, onClick: async () => {
    const q = search.value.trim(); if (!q) { toast('Önce ne aradığını yaz.'); return; }
    const { items } = selectItems(q);
    const turn = { q, pending: true, items, considered: items.length };
    semOut.replaceChildren(renderAnswer(turn));
    try { turn.result = await askArchive({ question: `Şu düşünceyle anlamca ilgili alıntılarımı bul ve kısaca neden ilgili olduklarını söyle: ${q}`, items }); } catch (e) { turn.error = e.full || e.message; }
    finally { turn.pending = false; semOut.replaceChildren(renderAnswer(turn)); }
  } });

  const listBox = el('div', { class: 'arc-list' });
  const f = params?.has('onay') ? { type: 'onay', value: '' } : view.f;
  const base = f ? (f.type === 'onay' ? all.filter(h => !isClassified(h) && getSugg(h.id)) : all.filter(h => matches(h, f))) : all;
  function drawList() {
    const q = view.q.trim();
    const rows = (q ? base.filter(h => includesTr(`${h.text} ${h.comment} ${h.idea || ''} ${(h.topics || []).join(' ')} ${(h.categories || []).join(' ')} ${(h.tags || []).join(' ')} ${bookById(h.bookId)?.title} ${bookById(h.bookId)?.author}`, q)) : base)
      .slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    if (!f && !q) { listBox.replaceChildren(); return; }
    // Farklı kitaplardaki aynı konudaki alıntılar: kitaba göre gruplu
    const groups = new Map();
    for (const h of rows.slice(0, view.limit)) { const g = groups.get(h.bookId) || []; g.push(h); groups.set(h.bookId, g); }
    listBox.replaceChildren(...[
      q || !f || f.type === 'onay' ? el('p', { class: 'muted small' }, `${rows.length} alıntı · ${new Set(rows.map(h => h.bookId)).size} kitap`) : null,
      ...[...groups].map(([bid, hs]) => { const b = bookById(bid); return el('div', { class: 'arc-group' },
        el('a', { class: 'arc-group-title', href: `#/kitap/${encodeURIComponent(bid)}` }, b?.title || 'Kitap', b?.author ? el('span', { class: 'muted' }, ' · ' + b.author) : null),
        hs.map(card)); }),
      rows.length > view.limit ? button(`Daha fazla göster (${rows.length - view.limit})`, { small: true, variant: 'ghost', onClick: () => { view.limit += 40; drawList(); } }) : null].filter(Boolean));
  }
  drawList();

  // Üst kısım: filtre seçiliyse filtre başlığı + ilişkili kavramlar + yapay zekâ; değilse sekmeli dizin ve istatistikler
  let top;
  if (f && f.type !== 'onay') {
    const rel = relatedOf(f, base).filter(r => !['kategori', 'kisi'].includes(f.type) || r.type !== 'konu');
    const catTopics = f.type === 'kategori' ? counts('konu', base).filter(c => c.n) : [];
    const ft = f.type === 'konu' ? findTopic(f.value) : null;
    // Konu ve kategori sayfasında: bu alıntılardaki ve konuya elle bağlanmış şahsiyetler; şahsiyet sayfasında: bağlı konular
    const people = f.type === 'konu' || f.type === 'kategori' ? (() => {
      const m = new Map();
      for (const h of base) for (const n of valuesOf(h, 'kisi')) { const e = m.get(foldKey(n)) || { name: n, n: 0 }; e.n++; m.set(foldKey(n), e); }
      if (f.type === 'konu') for (const p of allPersons()) if (!m.has(foldKey(p.name)) && p.topics.some(x => x.linked && foldKey(x.t) === foldKey(f.value))) m.set(foldKey(p.name), { name: p.name, n: 0 });
      return [...m.values()].sort((a, b) => b.n - a.n).slice(0, 12);
    })() : [];
    const pTopics = f.type === 'kisi' ? (findPerson(f.value)?.topics || []) : [];
    top = el('div', { class: 'arc-focus' },
      people.length ? el('div', { class: 'arc-rel' }, el('span', { class: 'sg-label' }, 'Şahsiyetler'),
        el('div', { class: 'chips' }, people.map(p => el('button', { type: 'button', class: 'chip-btn chip-sm chip-person', onclick: () => pick('kisi', p.name) }, p.name, p.n ? el('small', {}, ' ' + p.n) : null)))) : null,
      pTopics.length ? el('div', { class: 'arc-rel' }, el('span', { class: 'sg-label' }, 'Bağlı konular'),
        el('div', { class: 'chips' }, pTopics.map(x => el('button', { type: 'button', class: 'chip-btn chip-sm', onclick: () => pick('konu', x.t) }, x.t, x.n ? el('small', {}, ' ' + x.n) : null)))) : null,
      catTopics.length ? el('div', { class: 'arc-rel' }, el('span', { class: 'sg-label' }, 'Konular'),
        el('div', { class: 'chips' }, catTopics.map(c => el('button', { type: 'button', class: 'chip-btn chip-sm', onclick: () => pick('konu', c.name) }, c.name, el('small', {}, ' ' + c.n))))) : null,
      rel.length ? el('div', { class: 'arc-rel' }, el('span', { class: 'sg-label' }, 'İlişkili'),
        el('div', { class: 'chips' }, rel.map(r => el('button', { type: 'button', class: 'chip-btn chip-sm', onclick: () => pick(r.type, r.name) }, (r.type === 'etiket' ? '#' : '') + r.name, el('small', {}, ' ' + r.n))))) : null,
      base.length >= 2 ? aiBox(f, base, canAI) : null);
  } else if (f?.type === 'onay') {
    top = el('div', { class: 'arc-focus' }, el('div', { class: 'arc-focus-head' }, el('h2', {}, 'Onay bekleyen öneriler'),
      el('span', { class: 'muted small' }, 'Tek tek inceleyebilir ya da hepsini bir kerede onaylayabilirsin.'),
      el('div', { class: 'row-actions' },
        base.length ? button(`Hepsini onayla (${base.length})`, { small: true, variant: 'primary', icon: 'check', onClick: async e => {
          const b = e.currentTarget; b.disabled = true; let n = 0;
          for (const h of base) { const sg = getSugg(h.id); if (!sg) continue;
            await applySuggestion(h, { categories: (sg.categories || []).slice(0, 1), topics: sg.topics || [], newTopic: sg.topics?.length ? null : sg.newTopic, tags: sg.tags || [], kind: sg.kind || '', idea: sg.idea || '' }); n++; }
          toast(`${n} alıntının sınıflandırması kaydedildi.`); view.f = null; location.hash = '#/konular';
        } }) : null,
        button('Tümü', { small: true, variant: 'ghost', icon: 'x', onClick: () => { view.f = null; location.hash = '#/konular'; } }))));
  } else {
    // Konular bölümü: yalnızca kategori › konu listesi; ekleme, düzenleme, istatistik ve etiketler başlıktaki ⋯ menüsünde
    top = topicsPanel({ onEditCategories: editCategories, hideActions: true });
  }
  const backTo = f?.type === 'kisi' ? '#/sahsiyetler' : '#/konular';
  return el('section', { class: 'archive' },
    ...(f ? [f.type === 'onay' ? pageHeader('Onay bekleyenler', { back: backTo }) : focusHeader(f, base, backTo)] : quotesHeader('konu', { extra: [iconButton('more', 'Konular: ekle, düzenle, istatistik', konularMenu)] })),
    f ? null : migrationBanner(),
    f ? null : status,
    semOut.childNodes.length ? semOut : null,
    top,
    // Konu/şahsiyet sayfasında arama: yalnızca bu alıntılarda, listenin hemen üstünde (anlamına göre arama "Arşivine sor"da)
    f && f.type !== 'onay' && base.length > 3 ? el('div', { class: 'arc-search arc-search-in' }, search) : null,
    listBox);
}
/** Tek alıntı sayfası (#/alinti/ID): Sefer'deki "Günün satırı" buraya açılır */
export function quoteView({ parts }) {
  const h = state.highlights.find(x => x.id === parts[1]);
  if (!h) return el('section', {}, pageHeader('Alıntı', { back: '#/alintilar' }), emptyState('Bu alıntı bulunamadı; silinmiş olabilir.'));
  const b = bookById(h.bookId), sim = similarTo(h, 8);
  return el('section', { class: 'archive' },
    pageHeader('Alıntı', { back: '#/alintilar', subtitle: [b?.title, b?.author].filter(Boolean).join(' · ') }),
    // Kitap adı başlığın altında yazıyor; kartta tekrar edilmez. Sık işlemler kartın altında simge satırı
    highlightCard(h, { showBook: false, open: true, quick: true, onEdit: x => openHighlightEditor(x).then(r => r && refresh()) }),
    el('a', { class: 'btn btn-ghost btn-small', href: `#/kitap/${encodeURIComponent(h.bookId)}` }, icon('book', { size: 18 }), 'Kitabın sayfasına git'),
    sim.length ? el('div', { class: 'arc-group' }, el('h3', { class: 'arc-group-title' }, 'Benzer alıntılar'), el('div', { class: 'arc-mini-list' }, sim.map(miniQuote))) : null);
}
