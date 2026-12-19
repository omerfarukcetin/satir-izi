// Satır İzi ↔ Sefer köprüsü.
// Sefer aynı alan adında (omerfarukcetin.github.io) çalıştığı için bu modülü doğrudan içe aktarır:
//   const si = await import('../satir-izi/js/bridge.js');
// Bilerek bağımsızdır (başka modül içe aktarmaz) ve veritabanını SÜRÜM BELİRTMEDEN açar;
// böylece Satır İzi'nin şema yükseltmelerini asla tetiklemez veya engellemez. Her işlemden sonra bağlantıyı kapatır.
//
// Sayfa ilerlemesinin kaynağı Sefer'in günlük kayıtlarıdır:
//   Sefer → setProgress(...) ile bağlı kitabın "okunan sayfa"sını mutlak değer olarak yazar.
//   Satır İzi → queuePages(...) ile "bugün N sayfa okudum" kaydını Sefer'in gelen kutusuna bırakır.

export const BRIDGE_VERSION = 4;
const DB = 'satir-izi';
export const INBOX_KEY = 'satir-izi-sefer-inbox';
export const CHANGE_KEY = 'satir-izi-external-change';

async function openDb() {
  if (!('indexedDB' in self)) return null;
  try {
    if (indexedDB.databases) {
      const list = await indexedDB.databases();
      if (!list.some(d => d.name === DB)) return null; // Satır İzi bu cihazda hiç açılmamış
    }
  } catch { /* databases() desteklenmiyor olabilir */ }
  return new Promise(resolve => {
    const req = indexedDB.open(DB);
    req.onupgradeneeded = () => { try { req.transaction.abort(); } catch { /* yok */ } }; // boş veritabanı oluşturma
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      if (!db.objectStoreNames.contains('books') || !db.objectStoreNames.contains('highlights')) { db.close(); resolve(null); return; }
      resolve(db);
    };
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
  });
}

async function withDb(fn, fallback) {
  const db = await openDb();
  if (!db) return fallback;
  try { return await fn(db); } finally { db.close(); }
}
const reqP = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

/** Satır İzi bu cihazda kurulu mu (en az bir kez açılmış mı)? */
export const available = () => withDb(() => true, false);

const bookInfo = b => ({
  id: b.id, title: b.title, author: b.author, status: b.status, type: b.type || 'kitap',
  totalPages: b.totalPages ?? null, readPages: b.readPages ?? null, linked: !!b.sefer?.task,
  createdAt: b.createdAt || '', updatedAt: b.updatedAt || '', startDate: b.startDate || '', endDate: b.endDate || '', hasCover: !!b.cover,
});

/** Kapaklar: { id: kapak } (yalnızca istenen kitaplar) */
export const covers = ids => withDb(async db => {
  const st = db.transaction('books').objectStore('books'), out = {};
  for (const id of ids || []) { const b = await reqP(st.get(id)); if (b?.cover) out[id] = b.cover; }
  return out;
}, {});

/** Sefer'de okumaya başlanan kitap: durumu "Okunuyor" yapar ve bağlantıyı yazar */
export const startReading = (bookId, link) => withDb(async db => {
  const tx = db.transaction('books', 'readwrite'), st = tx.objectStore('books');
  const b = await reqP(st.get(bookId)); if (!b) return false;
  const now = new Date().toISOString();
  st.put({ ...b, status: 'okunuyor', startDate: b.status === 'okunuyor' && b.startDate ? b.startDate : now.slice(0, 10),
    sefer: { task: String(link?.task || '').slice(0, 120), goal: Math.max(0, Math.round(Number(link?.goal) || 0)), due: '', streak: 0, at: now }, updatedAt: now });
  await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
  try { localStorage.setItem(CHANGE_KEY, String(Date.now())); } catch { /* yok */ }
  return true;
}, false);

export const listBooks = (all = false) => withDb(async db => {   // all: makaleler de
  const books = await reqP(db.transaction('books').objectStore('books').getAll());
  const order = { okunuyor: 0, okunacak: 1, yarim: 2, tamamlandi: 3 };
  return books.filter(b => all || b.type !== 'makale').map(bookInfo).sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || a.title.localeCompare(b.title, 'tr'));
}, []);

export const getBook = id => withDb(async db => {
  const b = await reqP(db.transaction('books').objectStore('books').get(id));
  if (!b) return null;
  const hl = await reqP(db.transaction('highlights').objectStore('highlights').index('bookId').count(id));
  return { ...bookInfo(b), highlights: hl };
}, null);

/**
 * Sefer'deki ilerlemeyi Satır İzi kitabına yazar (mutlak değerler).
 * p: { readPages, totalPages, finished, link: { task, goal, due, streak } }
 */
export const setProgress = (bookId, p) => withDb(async db => {
  const tx = db.transaction('books', 'readwrite');
  const st = tx.objectStore('books');
  const b = await reqP(st.get(bookId));
  if (!b) return false;
  const now = new Date().toISOString(), today = now.slice(0, 10);
  const next = { ...b };
  const total = Number(p.totalPages) > 0 ? Math.round(p.totalPages) : null;
  if (total && !b.totalPages) next.totalPages = total;
  if (Number.isFinite(p.readPages) && p.readPages >= 0) next.readPages = Math.round(Math.min(p.readPages, next.totalPages || p.readPages));
  if (p.finished) {
    next.status = 'tamamlandi';
    if (!next.endDate) next.endDate = /^\d{4}-\d{2}-\d{2}$/.test(p.endDate || '') ? p.endDate : today;
    if (next.totalPages) next.readPages = next.totalPages;
  } else if (next.readPages > 0 && (b.status === 'okunacak' || !b.status)) {
    next.status = 'okunuyor';
    if (!next.startDate) next.startDate = today;
  }
  next.sefer = p.link === null ? null : {
    task: String(p.link?.task || b.sefer?.task || '').slice(0, 120),
    goal: Math.max(0, Math.round(Number(p.link?.goal) || 0)),
    due: /^\d{4}-\d{2}-\d{2}$/.test(p.link?.due || '') ? p.link.due : '',
    streak: Math.max(0, Math.round(Number(p.link?.streak) || 0)),
    at: now,
  };
  const same = ['readPages', 'totalPages', 'status', 'endDate', 'startDate'].every(k => next[k] === b[k])
    && JSON.stringify({ ...next.sefer, at: 0 }) === JSON.stringify({ ...(b.sefer || {}), at: 0 });
  if (same) return true;
  next.updatedAt = now;
  st.put(next);
  await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
  try { localStorage.setItem(CHANGE_KEY, String(Date.now())); } catch { /* yok */ }
  return true;
}, false);

/** Sefer'de kitap bitince verilen puan ve not: puanı yazar, notu mevcut değerlendirmenin sonuna ekler */
export const rate = (bookId, p) => withDb(async db => {
  const tx = db.transaction('books', 'readwrite'), st = tx.objectStore('books');
  const b = await reqP(st.get(bookId)); if (!b) return false;
  const now = new Date().toISOString(), rating = Math.min(10, Math.max(0, Math.round(Number(p?.rating) || 0)) * (p?.scale === 10 ? 1 : 2)), note = String(p?.review || '').trim().slice(0, 5000);
  const next = { ...b, updatedAt: now, r10: true };
  if (b.r10 !== true) next.rating = Math.min(10, Math.min(5, Math.round(Number(b.rating) || 0)) * 2);
  if (rating) next.rating = rating;
  if (note) next.review = b.review ? `${b.review}\n\n${note}` : note;
  if (b.status !== 'tamamlandi') { next.status = 'tamamlandi'; next.endDate = next.endDate || now.slice(0, 10); if (next.totalPages) next.readPages = next.totalPages; }
  st.put(next);
  await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
  try { localStorage.setItem(CHANGE_KEY, String(Date.now())); } catch { /* yok */ }
  return true;
}, false);

/** Sefer'deki bağlantı kaldırıldığında */
export const unlink = bookId => setProgress(bookId, { link: null });

/**
 * Arşivden hatırlatma ("Günün satırı"): aynı anahtar (gün|vakit) hep aynı alıntıyı döner.
 * Seçim ağırlıklı: son 30 günde okuduğun konu/etiketlerle bağlantılı, uzun süredir karşına çıkmamış,
 * favori alıntılar öne çıkar; son 14 günde gösterilenler ve son 5 günde eklenenler mümkünse atlanır.
 */
const RS_KEY = 'satir-izi-resurface';
const fold = t => String(t || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').trim();
const conceptsOf = h => [...(h.topics || []), ...(h.tags || []).filter(t => !/^(t[üu]r)\//i.test(t))];
/** Sefer'in "Günün satırı" konu seçimi için: kategori › konular (alıntı sayılarıyla) */
export const topicList = () => withDb(async db => {
  const hl = await reqP(db.transaction('highlights').objectStore('highlights').getAll());
  const g = new Map();
  for (const h of hl) { const t = h.topics?.[0]; if (!t) continue; const c = h.categories?.[0] || 'Diğer';
    const m = g.get(c) || g.set(c, new Map()).get(c); m.set(t, (m.get(t) || 0) + 1); }
  return [...g].map(([c, m]) => ({ c, t: [...m].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n })) })).sort((a, b) => a.c.localeCompare(b.c, 'tr'));
}, []);

/** topics: seçili konu adları (boşsa tüm arşiv). Seçili konularda alıntı yoksa tüm arşivden seçilir. */
export const quoteOfDay = (key = new Date().toISOString().slice(0, 10), topics = []) => withDb(async db => {
  const all = await reqP(db.transaction('highlights').objectStore('highlights').getAll());
  const want = new Set((Array.isArray(topics) ? topics : []).map(fold));
  const inTopics = want.size ? all.filter(h => (h.topics || []).some(t => want.has(fold(t)))) : [];
  const hl = inTopics.length ? inTopics : all;
  if (!hl.length) return null;
  let log = {};
  try { log = JSON.parse(localStorage.getItem(RS_KEY) || '{}') || {}; } catch { log = {}; }
  log.seen = log.seen || {}; log.picks = log.picks || {};
  const book = async id => reqP(db.transaction('books').objectStore('books').get(id));
  const out = async (q, reason) => { const b = await book(q.bookId);
    return { id: q.id, text: q.text, page: q.page || '', bookId: q.bookId, title: b?.title || '', author: b?.author || '', idea: q.idea || '', topic: q.topics?.[0] || '', reason }; };
  // Aynı anahtar için önceki seçim (sayfa yenilense de değişmesin)
  const prev = log.picks[key] && hl.find(h => h.id === log.picks[key].id);
  if (prev) return out(prev, log.picks[key].reason || '');

  const now = Date.now(), DAY = 864e5;
  const recent = new Map();                                     // son 30 günde eklenenlerin kavramları
  for (const h of hl) if (now - Date.parse(h.createdAt || 0) < 30 * DAY) for (const c of conceptsOf(h)) recent.set(fold(c), { name: c, n: (recent.get(fold(c))?.n || 0) + 1 });
  let seed = 0; for (const c of key) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const pool0 = hl.filter(h => { const last = log.seen[h.id] ? Date.parse(log.seen[h.id]) : 0; return now - last > 14 * DAY && now - Date.parse(h.createdAt || 0) > 5 * DAY; });
  const pool = pool0.length ? pool0 : hl;
  let total = 0;
  const scored = pool.map(h => {
    const hits = conceptsOf(h).map(c => recent.get(fold(c))).filter(Boolean);
    const last = log.seen[h.id] ? Date.parse(log.seen[h.id]) : 0;
    const days = last ? (now - last) / DAY : 90;
    const w = 1 + Math.min(hits.length, 3) * 2.5 + (h.favorite ? 1.5 : 0) + Math.min(days, 90) / 30;
    total += w;
    return { h, w, hit: hits.sort((a, b) => b.n - a.n)[0], days, last };
  });
  let r = rnd() * total, pick = scored[0];
  for (const x of scored) { r -= x.w; if (r <= 0) { pick = x; break; } }
  const reason = pick.hit ? `Son okuduklarındaki “${pick.hit.name}” konusuyla bağlantılı`
    : !pick.last ? 'Kaydettiğinden beri karşına çıkmadı'
    : pick.days > 45 ? 'Uzun süredir karşına çıkmadı' : '';
  log.seen[pick.h.id] = new Date().toISOString();
  log.picks[key] = { id: pick.h.id, reason };
  const keys = Object.keys(log.picks); if (keys.length > 40) for (const k of keys.slice(0, keys.length - 40)) delete log.picks[k];
  try { localStorage.setItem(RS_KEY, JSON.stringify(log)); } catch { /* yer yoksa önemsiz */ }
  return out(pick.h, reason);
}, null);

// ---- Satır İzi → Sefer gelen kutusu (aynı cihaz) ----
export function queuePages(bookId, pages) {
  const n = Math.round(Number(pages));
  if (!bookId || !(n > 0)) return false;
  let box = [];
  try { box = JSON.parse(localStorage.getItem(INBOX_KEY) || '[]') || []; } catch { box = []; }
  box.push({ id: Math.random().toString(36).slice(2), bookId, pages: Math.min(n, 2000), at: new Date().toISOString() });
  localStorage.setItem(INBOX_KEY, JSON.stringify(box.slice(-50)));
  return true;
}
/** Sefer çağırır: bekleyen kayıtları alır ve kutuyu boşaltır. */
export function takeInbox() {
  let box = [];
  try { box = JSON.parse(localStorage.getItem(INBOX_KEY) || '[]') || []; localStorage.removeItem(INBOX_KEY); } catch { box = []; }
  return Array.isArray(box) ? box.filter(x => x && typeof x.bookId === 'string' && Number(x.pages) > 0) : [];
}
export function pendingInbox(bookId) {
  try { return (JSON.parse(localStorage.getItem(INBOX_KEY) || '[]') || []).filter(x => x.bookId === bookId).reduce((t, x) => t + (Number(x.pages) || 0), 0); } catch { return 0; }
}
