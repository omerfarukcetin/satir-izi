// Bellekteki uygulama durumu + IndexedDB'ye yazan değişiklik fonksiyonları.
import * as db from './database.js';
import { nowISO, normalizeText } from './utils.js';

export const state = {
  books: [],
  highlights: [],
  notes: [],
  drafts: [],
  jobs: [], // toplu tarama iş kayıtları (fotoğraflar ayrıca, gerektiğinde okunur)
};

export async function loadState() {
  const [books, highlights, notes, drafts, jobs] = await Promise.all([
    db.getAll('books'), db.getAll('highlights'), db.getAll('notes'), db.getAll('scanDrafts'), getJobRecords(),
  ]);
  const old = books.filter(b => b && b.r10 !== true);
  if (old.length) {
    for (let i = 0; i < books.length; i++) if (books[i] && books[i].r10 !== true) books[i] = { ...books[i], rating: Math.min(10, Math.min(5, Math.max(0, Math.round(Number(books[i].rating) || 0))) * 2), r10: true };
    try { await db.runTx(['books'], 'readwrite', tx => { const st = tx.objectStore('books'); for (const b of books) if (old.some(o => o.id === b.id)) st.put(b); }); } catch { /* bir dahaki açılışta yeniden denenir */ }
  }
  Object.assign(state, { books, highlights, notes, drafts, jobs });
  return state;
}

export const bookById = id => state.books.find(b => b.id === id) || null;
/** Makaleler kitaplarla aynı kayıtta tutulur (type: 'makale'); kitap sayıları ve istatistikleri onları saymaz */
export const isArticle = b => b?.type === 'makale';
export const realBooks = () => state.books.filter(b => b.type !== 'makale');
export const articles = () => state.books.filter(b => b.type === 'makale');
export const highlightsOf = bookId => state.highlights.filter(h => h.bookId === bookId);
export const notesOf = bookId => state.notes.filter(n => n.bookId === bookId);

function upsert(list, item) {
  const i = list.findIndex(x => x.id === item.id);
  if (i >= 0) list[i] = item; else list.push(item);
}

// ---- Kitaplar ----
const changed = () => db.notifyLocalChange();

export async function saveBook(input) {
  const existing = input.id ? bookById(input.id) : null;
  const book = db.makeBook({ ...existing, ...input, r10: true, createdAt: existing?.createdAt, updatedAt: nowISO() });
  if (!book.title || (!book.author && book.type !== 'makale')) throw new Error(book.type === 'makale' ? 'Makale başlığı zorunludur.' : 'Kitap adı ve yazar zorunludur.');
  await db.put('books', book);
  upsert(state.books, book);
  changed();
  return book;
}

/** Kitabı, alıntılarını, notlarını ve taslaklarını tek işlemde siler. */
export async function deleteBook(bookId) {
  const hIds = state.highlights.filter(h => h.bookId === bookId).map(h => h.id);
  const nIds = state.notes.filter(n => n.bookId === bookId).map(n => n.id);
  const dIds = state.drafts.filter(d => d.bookId === bookId).map(d => d.id);
  await db.runTx(['books', 'highlights', 'notes', 'scanDrafts', 'scanJobs'], 'readwrite', tx => {
    tx.objectStore('books').delete(bookId);
    const jobs = tx.objectStore('scanJobs');
    jobs.index('bookId').getAllKeys(bookId).onsuccess = e => e.target.result.forEach(k => jobs.delete(k));
    hIds.forEach(id => tx.objectStore('highlights').delete(id));
    nIds.forEach(id => tx.objectStore('notes').delete(id));
    dIds.forEach(id => tx.objectStore('scanDrafts').delete(id));
  });
  state.books = state.books.filter(b => b.id !== bookId);
  state.highlights = state.highlights.filter(h => h.bookId !== bookId);
  state.notes = state.notes.filter(n => n.bookId !== bookId);
  state.drafts = state.drafts.filter(d => d.bookId !== bookId);
  state.jobs = state.jobs.filter(j => j.bookId !== bookId);
  await db.addTombstones([bookId, ...hIds, ...nIds]);
  changed();
}

function touchBook(bookId, tx) {
  const b = bookById(bookId);
  if (!b) return;
  const updated = { ...b, updatedAt: nowISO() };
  tx.objectStore('books').put(updated);
  upsert(state.books, updated);
}

// ---- Alıntılar ----
/** Aynı kitapta aynı metin (Türkçe büyük/küçük harf ve boşluk farkı yok sayılarak) var mı? */
export function findDuplicate(bookId, text, exceptId = null) {
  const key = normalizeText(text);
  if (!key) return null;
  return state.highlights.find(h => h.bookId === bookId && h.id !== exceptId && normalizeText(h.text) === key) || null;
}

/** Bir veya daha fazla alıntıyı tek işlemde kaydeder (yeni veya güncelleme). */
export async function saveHighlights(items) {
  const now = nowISO();
  const records = items.map(it => {
    const existing = it.id ? state.highlights.find(h => h.id === it.id) : null;
    return db.makeHighlight({ ...existing, ...it, createdAt: existing?.createdAt || it.createdAt || now, updatedAt: now }, now);
  }).filter(h => h.text && h.bookId);
  if (!records.length) return [];
  const bookIds = [...new Set(records.map(r => r.bookId))];
  await db.runTx(['highlights', 'books'], 'readwrite', tx => {
    records.forEach(r => tx.objectStore('highlights').put(r));
    bookIds.forEach(id => touchBook(id, tx));
  });
  const fresh = records.filter(r => !items.find(it => it.id === r.id && state.highlights.some(h => h.id === r.id)) && !(r.tags || []).length);
  records.forEach(r => upsert(state.highlights, r));
  changed();
  if (fresh.length) newHighlightListeners.forEach(fn => { try { fn(fresh); } catch (e) { console.warn(e); } });
  return records;
}
/** Yeni (etiketsiz) alıntılar kaydedildiğinde çağrılır: otomatik etiketleme bunu dinler */
export const newHighlightListeners = new Set();

export async function deleteHighlight(id) {
  await db.del('highlights', id);
  state.highlights = state.highlights.filter(h => h.id !== id);
  await db.addTombstones([id]);
  changed();
}

/** Alıntının birkaç alanını değiştirir (paylaşıldı işareti, paylaşım listesi…) */
export async function patchHighlight(id, patch) {
  const h = state.highlights.find(x => x.id === id);
  if (!h) return null;
  const updated = db.makeHighlight({ ...h, ...patch, updatedAt: nowISO() });
  await db.put('highlights', updated);
  upsert(state.highlights, updated);
  changed();
  return updated;
}

export async function toggleFavorite(id) {
  const h = state.highlights.find(x => x.id === id);
  if (!h) return null;
  const updated = { ...h, favorite: !h.favorite, updatedAt: nowISO() };
  await db.put('highlights', updated);
  upsert(state.highlights, updated);
  changed();
  return updated;
}

// ---- Kişisel notlar (kitap düzeyinde) ----
export async function saveNote(input) {
  const existing = input.id ? state.notes.find(n => n.id === input.id) : null;
  const note = db.makeNote({ ...existing, ...input, createdAt: existing?.createdAt, updatedAt: nowISO() });
  if (!note.text.trim()) throw new Error('Not boş olamaz.');
  await db.put('notes', note);
  upsert(state.notes, note);
  changed();
  return note;
}
export async function deleteNote(id) {
  await db.del('notes', id);
  state.notes = state.notes.filter(n => n.id !== id);
  await db.addTombstones([id]);
  changed();
}

// ---- Tarama taslakları ----
export async function saveDraft(draft) {
  const d = { ...draft, updatedAt: nowISO() };
  await db.put('scanDrafts', d);
  upsert(state.drafts, d);
  return d;
}
export async function deleteDraft(id) {
  await db.del('scanDrafts', id);
  state.drafts = state.drafts.filter(d => d.id !== id);
}

// ---- Toplu tarama ----
// scanJobs deposunda iki tür kayıt vardır:
//   { kind: 'job', id, bookId, status, order: [photoId…], delaySec, pauseReason, createdAt, updatedAt }
//   { kind: 'photo', id, jobId, bookId, blob, status: pending|processing|done|failed, error, result, page, attempts }
// İş durumları: draft (hazırlanıyor) | running | paused | done
async function getJobRecords() {
  const db0 = await db.openDB();
  // Yalnızca iş kayıtlarını oku; fotoğraf Blob'larını belleğe almak için imleç kullan
  return new Promise((res, rej) => {
    const out = [];
    const req = db0.transaction('scanJobs').objectStore('scanJobs').openCursor();
    req.onsuccess = () => {
      const c = req.result;
      if (!c) { res(out); return; }
      if (c.value.kind === 'job') out.push(c.value);
      c.continue();
    };
    req.onerror = () => rej(req.error);
  });
}

export const jobById = id => state.jobs.find(j => j.id === id) || null;

export async function saveJob(job) {
  const j = { ...job, kind: 'job', updatedAt: nowISO() };
  await db.put('scanJobs', j);
  upsert(state.jobs, j);
  return j;
}

export async function getJobPhotos(jobId) {
  const job = jobById(jobId);
  const photos = await db.getByIndex('scanJobs', 'jobId', jobId);
  const order = job?.order || [];
  return photos.filter(p => p.kind === 'photo').sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

export const savePhoto = photo => db.put('scanJobs', { ...photo, kind: 'photo', updatedAt: nowISO() });

/** Fotoğrafı sil ve iş sırasından çıkar (tek işlem). */
export async function deletePhotos(jobId, photoIds) {
  const job = jobById(jobId);
  const ids = new Set(photoIds);
  const updated = job ? { ...job, order: job.order.filter(id => !ids.has(id)), updatedAt: nowISO() } : null;
  await db.runTx(['scanJobs'], 'readwrite', tx => {
    const st = tx.objectStore('scanJobs');
    ids.forEach(id => st.delete(id));
    if (updated) st.put(updated);
  });
  if (updated) upsert(state.jobs, updated);
  return updated;
}

/** İşi ve bütün fotoğraflarını siler. */
export async function deleteJob(jobId) {
  await db.runTx(['scanJobs'], 'readwrite', tx => {
    const st = tx.objectStore('scanJobs');
    st.delete(jobId);
    st.index('jobId').getAllKeys(jobId).onsuccess = e => e.target.result.forEach(k => st.delete(k));
  });
  state.jobs = state.jobs.filter(j => j.id !== jobId);
}
