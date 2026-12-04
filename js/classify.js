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
  return cats;
}
loadCategories().catch(() => {});
export const allCategories = () => cats || CATEGORIES;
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
    topics: count(h => h.topics || []),
    tags: count(h => (h.tags || []).filter(t => !isMeta(t))),
    persons: count(h => (h.tags || []).filter(t => /^ki[şs]i\//i.test(t)).map(t => t.replace(/^ki[şs]i\//i, ''))),
  };
}

export const autoTagOn = async () => (await getSetting('autoTag', true)) !== false;
export const isClassified = h => !!(h.categories?.length || h.topics?.length);
const needs = h => !isClassified(h) && h.aiv !== textHash(h.text) && !(hasSugg(h.id) && getSugg(h.id).hash === textHash(h.text));

const CHUNK = 10;
const queue = new Set(); let timer = null, busy = null, errShown = false;
/** Kuyruğu işler. Döner: { done, failed, error } */
async function run({ manual = false, onProgress, force = false } = {}) {
  if (busy) { await busy; if (!queue.size) return { done: 0 }; }
  if (!queue.size) return { done: 0 };
  if (!hasApiKey() || !isOnline()) { queue.clear(); if (manual) toast('Analiz için internet ve Ayarlar’da Gemini anahtarı gerekli.'); return { done: 0 }; }
  if (!manual && !(await autoTagOn())) { queue.clear(); return { done: 0 }; }
  let release; busy = new Promise(r => { release = r; });
  let done = 0, empty = 0, error = null;
  try {
    while (queue.size) {
      const ids = [...queue].slice(0, CHUNK); ids.forEach(id => queue.delete(id));
      const items = ids.map(id => state.highlights.find(h => h.id === id)).filter(h => h && (force || needs(h)));
      if (!items.length) continue;
      const res = await classifyQuotes({ items: items.map(h => ({ id: h.id, text: h.text, comment: h.comment, book: bookById(h.bookId)?.title, author: bookById(h.bookId)?.author })), known: vocabulary() });
      for (const h of items) {
        const r = res.get(h.id);
        if (r && (r.categories.length || r.tags.length || r.topics.length)) { setSugg(h.id, { ...r, hash: textHash(h.text) }); done++; } else empty++;
      }
      onProgress?.(done);
      if (done) refresh();
    }
  } catch (e) {
    error = e; queue.clear(); console.warn('Sınıflandırma', e);
    if (!errShown || manual) { errShown = true; toast('Yapay zekâ analizi yapılamadı: ' + (e.full || e.message || e)); }
  } finally { busy = null; release(); }
  if (done) toast(done === 1 ? 'Alıntı analiz edildi; öneriyi kartta onaylayabilirsin.' : `${done} alıntı analiz edildi; öneriler onayını bekliyor.`);
  else if (manual && !error) toast(empty ? 'Yapay zekâdan kullanılabilir bir sonuç gelmedi; biraz sonra yeniden dene.' : 'Analiz edilecek alıntı yok.');
  if (done) refresh();
  return { done, empty, error };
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
export async function reanalyze(h) { setSugg(h.id, null); return analyzeNow([h.id], { force: true }); }
/** Tek alıntıyı yeniden analiz et (öneri baştan) */
export async function analyzeOne({ id, text, comment, bookId }) {
  const res = await classifyQuotes({ items: [{ id: id || 'x', text, comment, book: bookById(bookId)?.title, author: bookById(bookId)?.author }], known: vocabulary() });
  return res.get(id || 'x') || null;
}

/** Öneriyi (seçilen parçalarıyla) alıntıya uygular */
export async function applySuggestion(h, sel) {
  setSugg(h.id, null);
  const chosen = (sel.categories || []).slice(0, 1);
  await saveHighlights([{
    ...h,
    categories: chosen.length ? chosen : (h.categories || []),
    topics: [...new Set([...(h.topics || []), ...(sel.topics || [])])].slice(0, 4),
    tags: [...new Set([...(h.tags || []), ...(sel.tags || [])])],
    kind: sel.kind || h.kind || '',
    idea: h.idea || sel.idea || '',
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
