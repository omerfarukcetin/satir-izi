// Yapay zekâ ile sınıflandırma ("ikinci beyin"): ana kategori, ilişkili kategoriler, konular, etiketler, ana fikir, tür.
// - Yeni alıntılar kaydedilince arka planda analiz edilir; sonuç ÖNERİ olarak kartta görünür, kullanıcı onaylar/değiştirir.
// - Analiz hatası kaydı asla engellemez. Aynı metin bir kez analiz edilir (aiv = metin özeti).
import { toast, isOnline } from './utils.js';
import { state, bookById, saveHighlights, newHighlightListeners } from './store.js';
import { refresh } from './router.js';
import { classifyQuotes, hasApiKey, CATEGORIES, KINDS, foldKey, fixYarat } from './gemini.js';
import { getSetting, setSetting } from './database.js';
import { getSugg, setSugg, hasSugg } from './tagsugg.js';

/** Metin özeti (kısa, kararlı): metin değişince yeniden analiz edilir */
export function textHash(t) {
  let h = 5381; const s = String(t || '').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

// Kategoriler kullanıcıya ait: Bilgi Arşivim'den eklenir, yeniden adlandırılır, silinir (ayar: categories, eşitlenir)
let cats = null;
export async function loadCategories() {
  const v = await getSetting('categories', null);
  cats = Array.isArray(v) && v.length ? v.filter(x => typeof x === 'string' && x.trim()) : [...CATEGORIES];
  await loadTree();   // başka cihazdan gelen konu sözlüğü de
  await loadPersons();
  return cats;
}
loadCategories().catch(() => {});
export const allCategories = () => (tree ? tree.map(g => g.c) : cats || CATEGORIES);

// ---- Konu sözlüğü (arşivin temeli): kategori → konular. Ayar 'topicTree' (eşitlenir): [{ c, t: [...] }]
// Yapay zekâ konuyu yalnızca buradan seçer; uymuyorsa "yeni konu" önerir, kullanıcı onaylarsa sözlüğe eklenir.
// Başlangıç: kullanıcının eski konu listesi + mevcut kategoriler (çakışanlar birleştirilmiş) + alıntılarda geçen konular.
export const SEED_GROUPS = [
  { c: 'Din ve Ahlak', t: ['Cihad', 'İslam Hukuku', 'Nefs Terbiyesi'] },
  { c: 'Zihin ve Beyin', t: ['Bilinç ve Bilinçdışı'] },
  { c: 'Dijital Yaşam ve Davranış', t: ['Dijital Minimalizm', 'Dikkat Ekonomisi', 'Dopamin ve Bağımlılık', 'Stres ve Kortizol'] },
  { c: 'Dil ve Kültür', t: ['Dil Reformu', 'Türkçe'] },
  { c: 'Tarih ve Medeniyet', t: ['Bosna ve Boşnaklar', 'İttihat ve Terakki', 'Malazgirt Zaferi', 'Osmanlı Devleti', 'Türk Cihan Hakimiyeti', 'Türk Dünyası', 'Türk Kimliği', 'Türk Tarihi', 'Türk-İslam Tarihi'] },
];
// Eski kategoriler → birleşik ad
const CAT_MERGE = new Map([['din ve maneviyat', 'Din ve Ahlak'], ['ahlak ve degerler', 'Din ve Ahlak'], ['psikoloji', 'Zihin ve Beyin']]);
export const mapCategory = c => CAT_MERGE.get(foldKey(c)) || c;
/** Konu adını sözlükteki gibi yazar: "nefs terbiyesi" → "Nefs Terbiyesi" (ve, ile, ya da küçük kalır) */
export const titleTopic = t => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 50).split(' ')
  .map((w, i) => (i && /^(ve|ile|veya|ya|da|de|ki)$/i.test(w) ? w.toLocaleLowerCase('tr') : w.charAt(0).toLocaleUpperCase('tr') + w.slice(1))).join(' ');

let tree = null;
const validTree = v => Array.isArray(v) && v.length && v.every(g => g && typeof g.c === 'string' && Array.isArray(g.t));
export async function loadTree() { const v = await getSetting('topicTree', null); tree = validTree(v) ? v : null; return tree; }
loadTree().catch(() => {});
export const hasTree = () => !!tree;
/** Kayıtlı sözlük; yoksa (dönüşüm öncesi) önerilen başlangıç sözlüğü */
export const topicTree = () => tree || seedTree();
export function seedTree() {
  const groups = new Map();
  const add = (c, ts = []) => {
    const k = foldKey(c); if (!k) return;
    const g = groups.get(k) || groups.set(k, { c, t: [] }).get(k);
    for (const t of ts) { const n = titleTopic(t); if (n && !g.t.some(x => foldKey(x) === foldKey(n))) g.t.push(n); }
  };
  for (const g of SEED_GROUPS) add(g.c, g.t);
  for (const c of (cats || CATEGORIES)) add(mapCategory(c));
  // Alıntılarda geçen konular, alıntının (birleşik) kategorisi altına; zaten sözlükte olanlar tekrar eklenmez
  const known = new Set([...groups.values()].flatMap(g => g.t.map(foldKey)));
  for (const h of state.highlights) {
    const c = h.categories?.[0] ? mapCategory(h.categories[0]) : null;
    for (const t of h.topics || []) { const n = titleTopic(t); if (!n || known.has(foldKey(n)) || !c) continue; known.add(foldKey(n)); add(c, [n]); }
  }
  return [...groups.values()].map(g => ({ c: g.c, t: [...g.t].sort((a, b) => a.localeCompare(b, 'tr')) }));
}
/** Sözlükteki konu → { c, t } (yazım farkı yok sayılır) */
export function findTopic(name) {
  const k = foldKey(name);
  for (const g of topicTree()) for (const t of g.t) if (foldKey(t) === k) return { c: g.c, t };
  return null;
}
export async function saveTree(next) {
  tree = next.map(g => ({ c: clean(g.c), t: [...new Set(g.t.map(titleTopic).filter(Boolean))] })).filter(g => g.c);
  cats = tree.map(g => g.c);
  await setSetting('topicTree', tree);
  await setSetting('categories', cats);
}
/** Sözlüğe konu ekler (kategori yoksa oluşturur) */
export async function addTopicToTree(cat, name) {
  const t = titleTopic(name); if (!t || findTopic(t)) return false;
  const base = topicTree().map(g => ({ ...g, t: [...g.t] }));
  const g = base.find(x => foldKey(x.c) === foldKey(cat)) || (base.push({ c: clean(cat) || 'Diğer', t: [] }), base[base.length - 1]);
  g.t.push(t); g.t.sort((a, b) => a.localeCompare(b, 'tr'));
  await saveTree(base); return true;
}
/** Konuyu yeniden adlandırır, başka konuyla birleştirir (rename = mevcut konu), taşır ya da siler; alıntılar da güncellenir.
 *  Döner: güncellenen alıntı sayısı */
export async function editTopic(name, { rename, moveTo, remove } = {}) {
  const k = foldKey(name), cur = findTopic(name);
  const exist = rename ? findTopic(rename) : null;
  const to = rename ? (exist?.t || titleTopic(rename)) : null;
  const base = topicTree().map(g => ({ ...g, t: g.t.filter(t => foldKey(t) !== k) }));
  if (!remove && !(exist && foldKey(exist.t) !== k)) {
    const g = base.find(x => foldKey(x.c) === foldKey(moveTo || cur?.c || ''));
    if (g) { g.t.push(to || cur?.t || titleTopic(name)); g.t.sort((a, b) => a.localeCompare(b, 'tr')); }
  }
  await saveTree(base);
  if (!remove && !to) return 0;
  const ups = state.highlights.filter(h => (h.topics || []).some(t => foldKey(t) === k)).map(h => ({
    ...h, topics: [...new Set((h.topics || []).flatMap(t => (foldKey(t) === k ? (to ? [to] : []) : [t])))].slice(0, 2),
  }));
  if (ups.length) await saveHighlights(ups);
  return ups.length;
}

// ---- Yeni konu düzenine geçiş (bir kez, önizlemeli): kategoriler birleşir, konular sözlük yazımına gelir,
// konuyla çakışan ve diğer etiketler silinir (kişiler kalır)
const isPerson = t => /^ki[şs]i\//i.test(t);
export function migrationPlan() {
  const tr = seedTree();
  const ups = []; let catN = 0, tagN = 0, tagQ = 0, noTopic = 0;
  for (const h of state.highlights) {
    const categories = [...new Set((h.categories || []).map(mapCategory))].slice(0, 1);
    const topics = [...new Set((h.topics || []).map(t => findTopicIn(tr, t) || titleTopic(t)))].slice(0, 2);
    const tags = (h.tags || []).filter(isPerson);
    const drop = (h.tags || []).length - tags.length;
    if (JSON.stringify(categories) !== JSON.stringify((h.categories || []).slice(0, 1))) catN++;
    if (drop) { tagN += drop; tagQ++; }
    if (!topics.length) noTopic++;
    if (JSON.stringify([categories, topics, tags]) !== JSON.stringify([h.categories || [], h.topics || [], h.tags || []])) ups.push({ ...h, categories, topics, tags });
  }
  const seedKeys = new Set(SEED_GROUPS.flatMap(g => g.t.map(foldKey)));
  return { tree: tr, ups, catN, tagN, tagQ, noTopic, fromQuotes: tr.flatMap(g => g.t.filter(t => !seedKeys.has(foldKey(t)))).length };
}
function findTopicIn(tr, name) { const k = foldKey(name); for (const g of tr) for (const t of g.t) if (foldKey(t) === k) return t; return null; }
export async function runMigration(plan = migrationPlan()) {
  await saveTree(plan.tree);
  if (plan.ups.length) await saveHighlights(plan.ups);
  await setSetting('topicMigrated1', true);
  return plan.ups.length;
}
/** Konusu olmayan alıntılar (dönüşümden sonra sözlüğe göre analiz edilebilir) */
export const withoutTopic = () => state.highlights.filter(h => !(h.topics || []).length);
/** Kategorinin renk tonu (0-7): listedeki sırasına göre sabit */
export function catTone(name) {
  const i = allCategories().findIndex(c => foldKey(c) === foldKey(name));
  if (i >= 0) return i % 8;
  let h = 0; for (const c of String(name || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 8;
}
const clean = n => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 40);
export async function addCategory(name) {
  const n = clean(name);
  if (!n || allCategories().some(c => foldKey(c) === foldKey(n))) return false;
  cats = [...allCategories(), n]; await setSetting('categories', cats); return true;
}
/** Kategori listesini kaydeder; renames: [[eski, yeni]], removed: [ad] → alıntılar da güncellenir */
export async function saveCategories(list, renames = [], removed = []) {
  cats = [...new Set(list.map(clean).filter(Boolean))];
  await setSetting('categories', cats);
  const rn = new Map(renames.filter(([a, b]) => a && b && a !== b).map(([a, b]) => [foldKey(a), b]));
  const rm = new Set(removed.map(foldKey));
  if (tree) { // konu sözlüğü de: sıra, ad değişikliği; silinen kategorinin konuları sözlükten çıkar (alıntılarda kalır)
    const old = new Map(tree.map(g => [foldKey(g.c), g.t]));
    const back = new Map([...rn].map(([a, b]) => [foldKey(b), a]));
    await saveTree(cats.map(c => ({ c, t: old.get(back.get(foldKey(c)) || foldKey(c)) || [] })));
  }
  if (!rn.size && !rm.size) return 0;
  const ups = [];
  for (const h of state.highlights) {
    if (!h.categories?.length) continue;
    const next = [...new Set(h.categories.flatMap(c => rm.has(foldKey(c)) ? [] : [rn.get(foldKey(c)) || c]))];
    if (JSON.stringify(next) !== JSON.stringify(h.categories)) ups.push({ ...h, categories: next });
  }
  if (ups.length) await saveHighlights(ups);
  return ups.length;
}

const isMeta = t => /^(t[üu]r|ki[şs]i)\//i.test(t);
/** Arşivdeki konu/etiket/kişi sözlüğü (sayıya göre sıralı) */
export function vocabulary() {
  const count = (get) => {
    const m = new Map();
    for (const h of state.highlights) for (const x of get(h)) { const k = foldKey(x); const e = m.get(k) || { name: x, n: 0 }; e.n++; m.set(k, e); }
    return [...m.values()].sort((a, b) => b.n - a.n).map(e => e.name);
  };
  return {
    categories: allCategories(),
    tree: topicTree(),
    topics: [...new Set([...topicTree().flatMap(g => g.t), ...count(h => h.topics || [])])],
    tags: count(h => (h.tags || []).filter(t => !isMeta(t))),
    persons: [...new Set([...count(h => (h.tags || []).filter(t => /^ki[şs]i\//i.test(t)).map(t => t.replace(/^ki[şs]i\//i, ''))), ...plinks.map(p => p.n)])],
  };
}

export const autoTagOn = async () => (await getSetting('autoTag', true)) !== false;
/** Önerileri onaysız uygula: listedeki konuyla gelen öneri kendiliğinden yazılır; yeni konu önerisi yine onay bekler */
export const autoApplyOn = async () => (await getSetting('autoApply', false)) === true;
export const isClassified = h => !!(h.categories?.length || h.topics?.length);
const needs = h => !isClassified(h) && h.aiv !== textHash(h.text) && !(hasSugg(h.id) && getSugg(h.id).hash === textHash(h.text));

const CHUNK = 10;
const queue = new Set(), forced = new Set(); let timer = null, busy = null, errShown = false;
/** Kuyruğu işler. Döner: { done, failed, error } */
async function run({ manual = false, onProgress, force = false } = {}) {
  if (busy) { await busy; if (!queue.size) return { done: 0, viaBackground: true }; }
  if (!queue.size) return { done: 0 };
  if (!hasApiKey() || !isOnline()) { queue.clear(); if (manual) toast('Analiz için internet ve Ayarlar’da Gemini anahtarı gerekli.'); return { done: 0 }; }
  if (!manual && !(await autoTagOn())) { queue.clear(); return { done: 0 }; }
  let release; busy = new Promise(r => { release = r; });
  let done = 0, empty = 0, error = null, applied = 0;
  const auto = !force && await autoApplyOn(); // elle "analiz et" denince öneri yine gösterilir
  try {
    while (queue.size) {
      const ids = [...queue].slice(0, CHUNK); ids.forEach(id => queue.delete(id));
      // Elle istenen (forced) alıntı, arka planda süren bir analiz tarafından alınsa da atlanmaz
      const items = ids.map(id => state.highlights.find(h => h.id === id)).filter(h => h && (force || forced.has(h.id) || needs(h)));
      ids.forEach(id => forced.delete(id));
      if (!items.length) continue;
      const res = await classifyQuotes({ items: items.map(h => ({ id: h.id, text: h.text, comment: h.comment, book: bookById(h.bookId)?.title, author: bookById(h.bookId)?.author })), known: vocabulary() });
      for (const h of items) {
        const r = res.get(h.id);
        if (!(r && (r.categories.length || r.tags.length || r.topics.length || r.newTopic))) { empty++; continue; }
        if (auto && r.topics.length) {
          const cur = state.highlights.find(x => x.id === h.id) || h;
          await applySuggestion(cur, { categories: r.categories, topics: r.topics, tags: r.tags, kind: r.kind, idea: r.idea, auto: true }); applied++;
        } else { setSugg(h.id, { ...r, hash: textHash(h.text) }); done++; }
      }
      onProgress?.(done + applied);
      if (done || applied) refresh();
    }
  } catch (e) {
    error = e; queue.clear(); console.warn('Sınıflandırma', e);
    if (!errShown || manual) { errShown = true; toast('Yapay zekâ analizi yapılamadı: ' + (e.full || e.message || e)); }
  } finally { busy = null; release(); }
  if (applied || done) toast([applied ? `${applied} alıntı sınıflandırıldı` : '', done ? (done === 1 ? '1 öneri onayını bekliyor' : `${done} öneri onayını bekliyor`) : ''].filter(Boolean).join('; ') + '.');
  else if (manual && !error) toast(empty ? 'Yapay zekâdan kullanılabilir bir sonuç gelmedi; biraz sonra yeniden dene.' : 'Analiz edilecek alıntı yok.');
  if (done || applied) refresh();
  return { done: done + applied, applied, empty, error };
}
export function queueAnalysis(ids, opts) { ids.forEach(id => queue.add(id)); clearTimeout(timer); timer = setTimeout(() => run(opts), 1200); }
/** Hemen çalıştır ve sonucu bekle (düğmeler için) */
export function analyzeNow(ids, opts = {}) { ids.forEach(id => queue.add(id)); clearTimeout(timer); return run({ manual: true, ...opts }); }
newHighlightListeners.add(recs => queueAnalysis(recs.map(r => r.id)));
export const pendingCount = () => state.highlights.filter(needs).length;
/** Açılışta: analiz edilmemiş alıntılar (her açılışta en fazla 40) */
export function analyzeBacklog() {
  // Bir kerelik düzeltmeler sırayla: aynı anda kaydedip birbirinin değişikliğini ezmesinler
  (async () => {
    for (const [fn, label] of [[migrateKinds, 'Tür taşıma'], [flattenOld, 'Etiket düzleştirme'], [fixIdeas, 'Ana fikir dil düzeltmesi']]) {
      try { await fn(); } catch (e) { console.warn(label, e); }
    }
  })();
  const ids = state.highlights.filter(needs).slice(0, 40).map(h => h.id);
  if (ids.length) queueAnalysis(ids);
}
/** Toplu analiz (düğme): analiz edilmemiş hepsi */
export function analyzeAll(onProgress) { return analyzeNow(state.highlights.filter(needs).map(h => h.id), { onProgress }); }
/** Tek alıntı (kart menüsü): önceki öneri/ret yok sayılır */
export async function reanalyze(h) {
  setSugg(h.id, null); forced.add(h.id);
  const r = await analyzeNow([h.id], { force: true });
  if (r.viaBackground) { // arka plandaki analiz bu alıntıyı da işledi: sonucu bildir
    if (getSugg(h.id)) toast('Alıntı analiz edildi; öneriyi kartta onaylayabilirsin.'); else toast('Yapay zekâdan sonuç gelmedi; biraz sonra yeniden dene.');
    refresh();
  }
  return r;
}
/** Tek alıntıyı yeniden analiz et (öneri baştan) */
export async function analyzeOne({ id, text, comment, bookId }) {
  const res = await classifyQuotes({ items: [{ id: id || 'x', text, comment, book: bookById(bookId)?.title, author: bookById(bookId)?.author }], known: vocabulary() });
  return res.get(id || 'x') || null;
}

/** Öneriyi (seçilen parçalarıyla) alıntıya uygular. sel.newTopic: { c, t } onaylanırsa sözlüğe eklenir */
export async function applySuggestion(h, sel) {
  setSugg(h.id, null);
  const chosen = (sel.categories || []).slice(0, 1);
  let picked = [...(sel.topics || [])];
  if (sel.newTopic?.t) {
    const ex = findTopic(sel.newTopic.t);
    if (!ex) await addTopicToTree(sel.newTopic.c || chosen[0] || h.categories?.[0] || 'Diğer', sel.newTopic.t);
    picked = [ex?.t || titleTopic(sel.newTopic.t), ...picked];
  }
  // Sözlükte olmayan konu (eski öneriler) onayla birlikte sözlüğe girer; yazım sözlüktekine uyar
  const cat = chosen[0] || h.categories?.[0] || 'Diğer';
  for (const [i, t] of picked.entries()) { const f = findTopic(t); if (!f) await addTopicToTree(cat, t); picked[i] = f?.t || titleTopic(t); }
  await saveHighlights([{
    ...h,
    categories: chosen.length ? chosen : (h.categories || []),
    topics: [...new Set(picked.length ? picked : (h.topics || []))].slice(0, 2),
    tags: [...new Set([...(h.tags || []), ...(sel.tags || [])])],
    kind: sel.kind || h.kind || '',
    idea: h.idea || sel.idea || '',
    autoCls: !!sel.auto,          // onaysız uygulandıysa kartta küçük işaret; elle düzenleyince kalkar
    aiv: textHash(h.text),
  }]);
}
/** Öneriyi reddet: bu metin bir daha otomatik analiz edilmez */
export async function dismissSuggestion(h) { setSugg(h.id, null); await saveHighlights([{ ...h, aiv: textHash(h.text) }]); }

// Eski "tür/…" etiketlerini tür alanına taşır (bir kez)
const OLD_KIND = { nasihat: 'öğüt', 'öğüt': 'öğüt', kıssa: 'anlatı', 'anlatı': 'anlatı', tespit: 'tespit', tanım: 'tanım', soru: 'sorgulama', sorgulama: 'sorgulama', bilgi: 'bilgi', eleştiri: 'eleştiri', deneyim: 'deneyim' };
async function migrateKinds() {
  if (await getSetting('kindMigrated1', false)) return;
  const ups = [];
  for (const h of state.highlights) {
    const kt = (h.tags || []).find(t => /^t[üu]r\//i.test(t));
    if (!kt) continue;
    const k = OLD_KIND[kt.split('/')[1]?.toLocaleLowerCase('tr')];
    if (!k) continue;
    ups.push({ ...h, kind: h.kind || k, tags: h.tags.filter(t => t !== kt) });
  }
  if (ups.length) await saveHighlights(ups);
  await setSetting('kindMigrated1', true);
}
/** Eski iki seviyeli etiket/konuları düzleştirir (bir kez): "siyaset/adalet" → "adalet"; kişi/ etiketleri kalır */
async function flattenOld() {
  if (await getSetting('flatTags1', false)) return;
  const leaf = t => (/^ki[şs]i\//i.test(t) ? t : t.split('/').map(x => x.trim()).filter(Boolean).pop() || t);
  const ups = [];
  for (const h of state.highlights) {
    const tags = [...new Set((h.tags || []).filter(t => !/^t[üu]r\//i.test(t)).map(leaf))];
    const topics = [...new Set((h.topics || []).map(leaf))];
    const tk = new Set(topics.map(foldKey));
    const tags2 = tags.filter(t => !tk.has(foldKey(t)));
    if (JSON.stringify(tags2) !== JSON.stringify(h.tags || []) || JSON.stringify(topics) !== JSON.stringify(h.topics || [])) ups.push({ ...h, tags: tags2, topics });
  }
  if (ups.length) await saveHighlights(ups);
  await setSetting('flatTags1', true);
}
/** Kayıtlı ana fikirlerde Allah'tan başkası için kullanılmış "yarat-" ifadelerini düzeltir (bir kez) */
async function fixIdeas() {
  if (await getSetting('ideaYarat1', false)) return;
  const ups = state.highlights.filter(h => h.idea && fixYarat(h.idea) !== h.idea).map(h => ({ ...h, idea: fixYarat(h.idea) }));
  if (ups.length) await saveHighlights(ups);
  await setSetting('ideaYarat1', true);
}
export { KINDS };

// ---- Şahsiyetler: alıntılarda "kişi/Ad" olarak durur (geriye uyumlu). Ayrıca bir şahsiyet konulara bağlanabilir.
// Ayar 'personLinks' (eşitlenir): [{ n: ad, t: [konu, ...] }]. Bağlı konular = elle bağlananlar ∪ alıntılarında geçen konular.
const P_RE = /^ki[şs]i\//i;
export const personsOf = h => (h.tags || []).filter(t => P_RE.test(t)).map(t => t.replace(P_RE, '').trim()).filter(Boolean);
export const cleanPerson = n => String(n || '').replace(/^#/, '').replace(P_RE, '').replace(/[/#]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 50);
let plinks = [];
export async function loadPersons() { const v = await getSetting('personLinks', []); plinks = Array.isArray(v) ? v.filter(x => x && typeof x.n === 'string') : []; return plinks; }
loadPersons().catch(() => {});
async function savePersonLinks(list) { plinks = list.filter(x => x.n); await setSetting('personLinks', plinks); }
/** Bütün şahsiyetler: [{ name, n, c, topics: [{ t, n, linked }] }] — çoktan aza */
export function allPersons() {
  const m = new Map();
  const get = name => { const k = foldKey(name); return m.get(k) || m.set(k, { name, n: 0, cats: new Map(), tc: new Map(), linked: [] }).get(k); };
  for (const p of plinks) get(p.n).linked = [...(p.t || [])];
  for (const h of state.highlights) for (const name of personsOf(h)) {
    const e = get(name); e.n++;
    const c = h.categories?.[0]; if (c) e.cats.set(c, (e.cats.get(c) || 0) + 1);
    for (const t of h.topics || []) e.tc.set(t, (e.tc.get(t) || 0) + 1);
  }
  return [...m.values()].map(e => {
    const topics = new Map();
    for (const t of e.linked) topics.set(foldKey(t), { t: findTopic(t)?.t || t, n: 0, linked: true });
    for (const [t, n] of e.tc) { const k = foldKey(t); const x = topics.get(k) || { t, n: 0, linked: false }; x.n += n; topics.set(k, x); }
    const ts = [...topics.values()].sort((a, b) => (b.linked - a.linked) || b.n - a.n);
    const topCat = [...e.cats].sort((a, b) => b[1] - a[1])[0]?.[0];
    const c = topCat || (ts[0] && findTopic(ts[0].t)?.c) || 'Diğer';
    return { name: e.name, n: e.n, c, topics: ts };
  }).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'tr'));
}
export const findPerson = name => allPersons().find(p => foldKey(p.name) === foldKey(name)) || null;
/** Elle bağlı konuları ayarlar (şahsiyet yoksa listeye eklenir) */
export async function setPersonTopics(name, topics) {
  const n = cleanPerson(name); if (!n) return;
  const rest = plinks.filter(p => foldKey(p.n) !== foldKey(n));
  const prev = plinks.find(p => foldKey(p.n) === foldKey(n));
  await savePersonLinks([...rest, { n: prev?.n || n, t: [...new Set(topics)] }]);
}
export async function addPerson(name, topics = []) {
  const n = cleanPerson(name); if (!n || findPerson(n)) return false;
  await savePersonLinks([...plinks, { n, t: topics }]); return true;
}
/** Yeniden adlandır / başka şahsiyetle birleştir (to) ya da sil (to = null). Döner: güncellenen alıntı sayısı */
export async function editPerson(name, to) {
  const k = foldKey(name), nt = to ? (findPerson(to)?.name || cleanPerson(to)) : null;
  const ups = state.highlights.filter(h => personsOf(h).some(p => foldKey(p) === k)).map(h => ({
    ...h, tags: [...new Set((h.tags || []).flatMap(t => (P_RE.test(t) && foldKey(t.replace(P_RE, '')) === k ? (nt ? [`kişi/${nt}`] : []) : [t])))],
  }));
  if (ups.length) await saveHighlights(ups);
  const mine = plinks.find(p => foldKey(p.n) === k);
  let list = plinks.filter(p => foldKey(p.n) !== k);
  if (nt && mine) {
    const tgt = list.find(p => foldKey(p.n) === foldKey(nt));
    if (tgt) tgt.t = [...new Set([...(tgt.t || []), ...(mine.t || [])])]; else list.push({ n: nt, t: mine.t || [] });
  }
  await savePersonLinks(list);
  return ups.length;
}
