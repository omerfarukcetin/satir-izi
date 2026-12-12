// IndexedDB katmanı, sürüm yönetimi ve v1 → v2 veri migrasyonu.
//
// v1 (ilk sürüm): tek bir "data" deposu; "books" anahtarında alıntıları gömülü kitap dizisi,
//                 "model" anahtarında model kimliği vardı.
// v2: books / highlights / notes / scanJobs / scanDrafts / settings depoları.
// v3: scanJobs deposuna jobId dizini (toplu tarama: iş kaydı + fotoğraf kayıtları aynı depoda).
//     Eski "data" deposu silinmez; güvenlik için olduğu gibi bırakılır.

import { uid, nowISO } from './utils.js';

export const DB_NAME = 'satir-izi';
export const DB_VERSION = 3;
export const OLD_DEFAULT_MODEL = 'gemini-2.5-flash-lite';
export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

export const BOOK_STATUSES = [
  { value: 'okunacak', label: 'Okunacak' },
  { value: 'okunuyor', label: 'Okunuyor' },
  { value: 'tamamlandi', label: 'Tamamlandı' },
  { value: 'yarim', label: 'Yarım bırakıldı' },
];

export const MARK_TYPES = [
  { value: 'alt_cizgi', label: 'Altı çizili' },
  { value: 'fosforlu', label: 'Fosforlu kalem' },
  { value: 'kenar_cizgisi', label: 'Kenar çizgisi' },
  { value: 'parantez', label: 'Parantez' },
  { value: 'yildiz', label: 'Yıldız' },
  { value: 'diger', label: 'Diğer işaret' },
  { value: 'manuel', label: 'Elle eklendi' },
];
export const markLabel = v => MARK_TYPES.find(m => m.value === v)?.label || 'Diğer işaret';
export const statusLabel = v => BOOK_STATUSES.find(s => s.value === v)?.label || 'Okunacak';

const str = (v, max = 100000) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, max);
const numOrNull = v => {
  if (v === '' || v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
};
const isoOr = (v, fallback) => (typeof v === 'string' && !isNaN(Date.parse(v)) ? v : fallback);
const dateOnly = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
const strList = v => (Array.isArray(v) ? v.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().slice(0, 60)) : []);

// ---- Kayıt fabrikaları: her kaynaktan gelen veriyi güvenli tiplere indirger ----
export function makeBook(p = {}, now = nowISO()) {
  const status = BOOK_STATUSES.some(s => s.value === p.status) ? p.status : 'okunacak';
  // Puan 1-10 arası. "r10" işareti olmayan eski kayıtlar 1-5 yıldızdır: bir kez iki katına çıkarılır
  const raw = Math.max(0, Math.round(Number(p.rating) || 0));
  const rating = Math.min(10, p.r10 === true ? raw : Math.min(5, raw) * 2);
  // Kapak: cihazda saklanan görsel (data:image) veya kopyalanamayan uzak görselin https adresi
  const cover = typeof p.cover === 'string' && (p.cover.startsWith('data:image/') || /^https:\/\/[^\s"'<>]{8,1000}$/.test(p.cover)) ? p.cover : '';
  return {
    id: typeof p.id === 'string' && p.id ? p.id : uid(),
    // Kayıt türü: '' kitap, 'makale' makale/yazı. Makalede bağlantı (yalnızca http/https) ve yayın/site adı
    type: p.type === 'makale' ? 'makale' : '',
    url: typeof p.url === 'string' && /^https?:\/\/[^\s"'<>]{3,1500}$/i.test(p.url.trim()) ? p.url.trim() : '',
    source: str(p.source, 160).trim(),
    title: str(p.title, 300).trim(),
    author: str(p.author, 200).trim(),
    publisher: str(p.publisher, 200).trim(),
    isbn: str(p.isbn, 20).replace(/[^0-9Xx-]/g, ''),
    category: str(p.category, 80).trim(),
    cover,
    totalPages: numOrNull(p.totalPages),
    readPages: numOrNull(p.readPages),
    startDate: dateOnly(p.startDate),
    endDate: dateOnly(p.endDate),
    status,
    review: str(p.review, 50000),
    rating,
    r10: true,
    // Sefer bağlantısı (Sefer yazar; ilerlemenin kaynağı Sefer'dir)
    sefer: p.sefer && typeof p.sefer === 'object' && p.sefer.task ? {
      task: str(p.sefer.task, 120), goal: numOrNull(p.sefer.goal) || 0,
      due: dateOnly(p.sefer.due), streak: numOrNull(p.sefer.streak) || 0, at: isoOr(p.sefer.at, now),
    } : null,
    // Yapay zekâ kitap raporu (yalnızca kitabın kendi alıntı ve notlarından)
    report: sanitizeReport(p.report),
    createdAt: isoOr(p.createdAt, now),
    updatedAt: isoOr(p.updatedAt, now),
  };
}

function sanitizeReport(r) {
  if (!r || typeof r !== 'object' || !r.data || typeof r.data !== 'object') return null;
  const d = r.data, arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
  return {
    createdAt: isoOr(r.createdAt, nowISO()),
    model: str(r.model, 80),
    basedOn: { highlights: numOrNull(r.basedOn?.highlights) || 0, notes: numOrNull(r.basedOn?.notes) || 0, sig: str(r.basedOn?.sig, 80) },
    data: {
      summary: str(d.summary, 3000),
      themes: arr(d.themes, 8).map(t => ({ title: str(t?.title, 120), text: str(t?.text, 1200), pages: strList(t?.pages).slice(0, 12) })).filter(t => t.title),
      quotes: arr(d.quotes, 6).map(q => ({ text: str(q?.text, 2000), page: str(q?.page, 30), why: str(q?.why, 600) })).filter(q => q.text),
      thoughts: arr(d.thoughts, 8).map(x => str(x, 800)).filter(Boolean),
      questions: arr(d.questions, 5).map(x => str(x, 400)).filter(Boolean),
    },
  };
}

export function makeHighlight(p = {}, now = nowISO()) {
  return {
    id: typeof p.id === 'string' && p.id ? p.id : uid(),
    bookId: str(p.bookId, 100),
    text: str(p.text, 20000).trim(),
    page: str(p.page, 30).trim(),
    markType: MARK_TYPES.some(m => m.value === p.markType) ? p.markType : 'diger',
    comment: str(p.comment, 20000),
    idea: str(p.idea, 600).trim(), // ana fikir (yapay zekâ önerisi, kullanıcı onayıyla)
    tags: strList(p.tags),
    categories: strList(p.categories).slice(0, 3),   // [ana kategori, ...ilişkili (en fazla 2)]
    topics: strList(p.topics).slice(0, 4),            // konular
    kind: str(p.kind, 30).trim(),                      // alıntı türü: öğüt, tespit, ...
    aiv: str(p.aiv, 20),                               // analiz edilen metnin özeti (tekrar analiz olmasın)
    autoCls: p.autoCls === true,                       // sınıflandırma yapay zekâ tarafından onaysız uygulandı
    links: strList(p.links).slice(0, 50), // ilgili alıntı/not kimlikleri (Obsidian tarzı bağlantı)
    favorite: p.favorite === true,
    sharedAt: isoOr(p.sharedAt, ''),   // Instagram'da (ya da başka yerde) paylaşıldığı an
    queuedAt: isoOr(p.queuedAt, ''),   // paylaşım listesine eklendiği an (sıra)
    source: ['tarama', 'manuel', 'eski', 'yedek'].includes(p.source) ? p.source : 'manuel',
    createdAt: isoOr(p.createdAt, now),
    updatedAt: isoOr(p.updatedAt, isoOr(p.createdAt, now)),
  };
}

export function makeNote(p = {}, now = nowISO()) {
  return {
    id: typeof p.id === 'string' && p.id ? p.id : uid(),
    bookId: str(p.bookId, 100),
    text: str(p.text, 50000),
    tags: strList(p.tags),
    links: strList(p.links).slice(0, 50),
    createdAt: isoOr(p.createdAt, now),
    updatedAt: isoOr(p.updatedAt, isoOr(p.createdAt, now)),
  };
}

/** v1 formatındaki kitap dizisini (alıntılar gömülü) v2 kayıtlarına dönüştürür. */
export function convertLegacyBooks(legacyBooks, { keepIds = true } = {}) {
  const books = [], highlights = [];
  const now = nowISO();
  for (const lb of Array.isArray(legacyBooks) ? legacyBooks : []) {
    if (!lb || typeof lb.title !== 'string') continue;
    const notes = Array.isArray(lb.notes) ? lb.notes : [];
    const created = notes.map(n => n?.created).filter(c => typeof c === 'string').sort();
    const book = makeBook({
      id: keepIds ? lb.id : undefined,
      title: lb.title,
      author: lb.author,
      status: 'okunuyor',
      createdAt: created[0] || now,
      updatedAt: created[created.length - 1] || now,
    }, now);
    if (!book.title) continue;
    books.push(book);
    for (const n of notes) {
      if (!n || typeof n.text !== 'string' || !n.text.trim()) continue;
      highlights.push(makeHighlight({
        id: keepIds ? n.id : undefined,
        bookId: book.id,
        text: n.text,
        page: n.page,
        markType: 'diger',
        source: 'eski',
        createdAt: n.created,
        updatedAt: n.created,
      }, now));
    }
  }
  return { books, highlights };
}

// ---- Bağlantı ----
let dbPromise = null;
let blockedHandler = () => {};
export function onUpgradeBlocked(fn) { blockedHandler = fn; }

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) { reject(new Error('Bu tarayıcı IndexedDB desteklemiyor.')); return; }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = e => upgrade(req.result, req.transaction, e.oldVersion);
    req.onblocked = () => blockedHandler();
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
        alert('Uygulama başka bir sekmede güncellendi. Sayfa yenilenecek.');
        location.reload();
      };
      resolve(db);
    };
    req.onerror = () => { dbPromise = null; reject(req.error); };
  });
  return dbPromise;
}

function upgrade(db, tx, oldVersion) {
  const ensure = (name, opts, indexes = []) => {
    const store = db.objectStoreNames.contains(name) ? tx.objectStore(name) : db.createObjectStore(name, opts);
    for (const [idx, path] of indexes) if (!store.indexNames.contains(idx)) store.createIndex(idx, path);
    return store;
  };
  ensure('books', { keyPath: 'id' }, [['status', 'status'], ['updatedAt', 'updatedAt']]);
  ensure('highlights', { keyPath: 'id' }, [['bookId', 'bookId'], ['createdAt', 'createdAt']]);
  ensure('notes', { keyPath: 'id' }, [['bookId', 'bookId']]);
  ensure('scanJobs', { keyPath: 'id' }, [['bookId', 'bookId'], ['jobId', 'jobId']]);
  ensure('scanDrafts', { keyPath: 'id' }, [['bookId', 'bookId']]);
  const settings = ensure('settings', { keyPath: 'key' });

  if (oldVersion >= 1 && oldVersion < 2 && db.objectStoreNames.contains('data')) {
    // v1 verisini aynı yükseltme işlemi içinde taşı. Eski depo silinmez.
    const legacy = tx.objectStore('data');
    const booksReq = legacy.get('books');
    const modelReq = legacy.get('model');
    booksReq.onsuccess = () => {
      const { books, highlights } = convertLegacyBooks(booksReq.result || []);
      for (const b of books) tx.objectStore('books').put(b);
      for (const h of highlights) tx.objectStore('highlights').put(h);
      settings.put({ key: 'migratedFromV1At', value: nowISO() });
      settings.put({ key: 'migratedFromV1Count', value: { books: books.length, highlights: highlights.length } });
    };
    modelReq.onsuccess = () => {
      const old = modelReq.result;
      // Eski varsayılanı kullanan kullanıcıyı yeni varsayılana taşı; özel seçimi koru.
      const model = typeof old === 'string' && old && old !== OLD_DEFAULT_MODEL ? old : DEFAULT_MODEL;
      settings.put({ key: 'model', value: model });
    };
  }
}

// ---- Genel işlemler ----
function promisify(req) {
  return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
}

/** Birden fazla depoda tek işlem (atomik). fn(tx) senkron olarak istek kuyruğa almalı. */
export async function runTx(storeNames, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, mode);
    let value;
    try { value = fn(tx); } catch (e) { try { tx.abort(); } catch { /* zaten bitti */ } reject(e); return; }
    tx.oncomplete = () => resolve(value);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Veritabanı işlemi iptal edildi.'));
  });
}

export async function getAll(store) {
  const db = await openDB();
  return promisify(db.transaction(store).objectStore(store).getAll());
}
export async function get(store, key) {
  const db = await openDB();
  return promisify(db.transaction(store).objectStore(store).get(key));
}
export async function getByIndex(store, index, value) {
  const db = await openDB();
  return promisify(db.transaction(store).objectStore(store).index(index).getAll(value));
}
export async function count(store) {
  const db = await openDB();
  return promisify(db.transaction(store).objectStore(store).count());
}
export const put = (store, value) => runTx([store], 'readwrite', tx => { tx.objectStore(store).put(value); return value; });
export const del = (store, key) => runTx([store], 'readwrite', tx => { tx.objectStore(store).delete(key); });

// ---- Ayarlar ----
export async function getSetting(key, fallback = null) {
  const row = await get('settings', key);
  return row === undefined ? fallback : row.value;
}
// Hesap eşitlemesine giren ayarlar ve yerel değişiklik bildirimi (sync.js dinler)
export const SYNCED_SETTINGS = ['model', 'theme', 'fontSize', 'fontScale', 'followSefer', 'scanQuality', 'batchDelaySec', 'autoDigest', 'tagTaxonomy', 'categories', 'autoTag', 'topicTree', 'personLinks', 'autoApply', 'appName', 'igHandle', 'igTags'];
const changeListeners = new Set();
export const onLocalChange = fn => { changeListeners.add(fn); return () => changeListeners.delete(fn); };
export const notifyLocalChange = () => changeListeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });

export async function setSetting(key, value) {
  if (!SYNCED_SETTINGS.includes(key)) return put('settings', { key, value });
  await runTx(['settings'], 'readwrite', tx => {
    tx.objectStore('settings').put({ key, value });
    tx.objectStore('settings').put({ key: 'settingsUpdatedAt', value: Date.now() });
  });
  notifyLocalChange();
}

/** Silinen kayıtların izini tut (diğer cihazlar da silsin). */
export async function addTombstones(ids) {
  if (!ids.length) return;
  const t = (await getSetting('tombstones', {})) || {};
  const now = nowISO();
  ids.forEach(id => { t[id] = now; });
  await put('settings', { key: 'tombstones', value: t });
}

/** Kalıcı depolama izni iste (tarayıcının veriyi kendiliğinden silmesini zorlaştırır). */
export async function requestPersistence() {
  try {
    if (!navigator.storage?.persist) return null;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch { return null; }
}

/** Bütün kullanıcı verisini siler (ayarlar dahil, eski v1 deposu dahil). */
export function wipeAll() {
  return openDB().then(db => {
    const names = [...db.objectStoreNames];
    return runTx(names, 'readwrite', tx => { for (const n of names) tx.objectStore(n).clear(); });
  });
}
