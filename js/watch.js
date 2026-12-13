// İzlediklerim: dizi ve filmler. Kitaplardan ayrı tutulur (kitap sayılarına ve istatistiklerine karışmaz),
// hesapla eşitlenir (sync.js: snapshot.watch). Dizide sezon ve bölüm takibi vardır.
import { el, toast, uid, confirmDialog } from './utils.js';
import { button, iconButton, pageHeader, emptyState } from './ui.js';
import * as db from './database.js';
import { icon } from './icons.js';

export const W_STATUS = [
  { value: 'izleniyor', label: 'İzliyorum' },
  { value: 'izlenecek', label: 'İzleyeceğim' },
  { value: 'izlendi', label: 'İzledim' },
  { value: 'yarim', label: 'Yarım bıraktım' },
];
const KINDS = [{ value: 'dizi', label: 'Dizi' }, { value: 'film', label: 'Film' }];
const nowISO = () => new Date().toISOString();
const today = () => new Date().toISOString().slice(0, 10);
const str = (v, n) => (typeof v === 'string' ? v : '').slice(0, n);
const num = v => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? n : null; };
const day = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : '');

/** Kaydı doğrular ve biçimler (uzak veriden gelenler de buradan geçer) */
export function makeWatch(p = {}) {
  const status = W_STATUS.some(s => s.value === p.status) ? p.status : 'izlenecek';
  return {
    id: typeof p.id === 'string' && p.id ? p.id : uid(),
    kind: p.kind === 'film' ? 'film' : 'dizi',
    title: str(p.title, 200).trim(),
    year: num(p.year) && num(p.year) > 1880 && num(p.year) < 2200 ? num(p.year) : null,
    platform: str(p.platform, 60).trim(),
    status,
    rating: Math.min(10, Math.max(0, Math.round(Number(p.rating) || 0))),
    note: str(p.note, 20000),
    poster: typeof p.poster === 'string' && p.poster.startsWith('data:image/') && p.poster.length < 400000 ? p.poster : '',
    season: num(p.season) || (p.kind === 'film' ? null : 1),
    episode: Math.max(0, Math.round(Number(p.episode) || 0)),
    seasons: num(p.seasons),
    startDate: day(p.startDate), endDate: day(p.endDate),
    createdAt: day(p.createdAt) ? p.createdAt : nowISO(),
    updatedAt: typeof p.updatedAt === 'string' && !isNaN(Date.parse(p.updatedAt)) ? p.updatedAt : nowISO(),
  };
}

// ---- Depolama: yerelde ayar kaydı olarak tutulur, değişiklik eşitlemeyi tetikler
let cache = null;
export async function loadWatch() { if (!cache) cache = ((await db.getSetting('watch', [])) || []).map(makeWatch).filter(w => w.title); return cache; }
export function watchCache() { return cache || []; }
export async function setWatchFromSync(list) { cache = list.map(makeWatch).filter(w => w.title); await db.put('settings', { key: 'watch', value: cache }); }
async function persist() { await db.put('settings', { key: 'watch', value: cache }); db.notifyLocalChange(); }
export async function saveWatch(input) {
  await loadWatch();
  const old = cache.find(w => w.id === input.id);
  const w = makeWatch({ ...old, ...input, createdAt: old?.createdAt, updatedAt: nowISO() });
  if (!w.title) throw new Error('Ad yazılmalı.');
  if (w.kind === 'film') { w.season = null; w.episode = 0; w.seasons = null; }
  if (w.status === 'izleniyor' && !w.startDate) w.startDate = today();
  if (w.status === 'izlendi' && !w.endDate) w.endDate = today();
  cache = old ? cache.map(x => (x.id === w.id ? w : x)) : [w, ...cache];
  await persist(); return w;
}
export async function deleteWatch(id) { await loadWatch(); cache = cache.filter(w => w.id !== id); await db.addTombstones([id]); await persist(); }

// ---- Görünüm
const sState = { kind: 'hepsi', status: 'izleniyor' };
const statusLabel = s => W_STATUS.find(x => x.value === s)?.label || '';
const epText = w => w.kind === 'dizi' && (w.season || w.episode) ? `${w.season || 1}. sezon${w.episode ? ` · ${w.episode}. bölüm` : ''}${w.seasons ? ` / ${w.seasons} sezon` : ''}` : '';
function poster(w, size = 'sm') {
  if (w.poster) return el('img', { class: `wposter wposter-${size}`, src: w.poster, alt: '' });
  let h = 0; for (const c of w.title) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return el('div', { class: `wposter wposter-${size} wposter-ph tone-${h % 6}`, 'aria-hidden': 'true' }, icon(w.kind === 'film' ? 'film' : 'tv', { size: size === 'sm' ? 22 : 34 }), size !== 'sm' ? el('span', {}, w.title) : null);
}
const starsTxt = r => r ? `★ ${r}/10` : '';

function row(w, refresh) {
  const meta = [w.kind === 'film' ? 'Film' : 'Dizi', w.year, w.platform, w.status === 'izleniyor' ? epText(w) : w.status === 'izlendi' ? starsTxt(w.rating) : statusLabel(w.status)].filter(Boolean).join(' · ');
  const plus = w.kind === 'dizi' && w.status === 'izleniyor'
    ? el('button', { class: 'wplus', type: 'button', title: 'Bir bölüm daha izledim', 'aria-label': `${w.title}: bir bölüm daha izledim`, onclick: async e => { e.stopPropagation(); await saveWatch({ ...w, episode: (w.episode || 0) + 1 }); toast(`${w.title}: ${w.season || 1}. sezon ${(w.episode || 0) + 1}. bölüm`); refresh(); } }, '+1 bölüm')
    : null;
  return el('div', { class: 'wrow', role: 'button', tabindex: 0, onclick: () => openWatchForm(w).then(ok => ok && refresh()), onkeydown: e => { if (e.key === 'Enter') e.currentTarget.click(); } },
    poster(w), el('span', { class: 'wbody' }, el('strong', {}, w.title), el('span', { class: 'muted small' }, meta)), plus);
}

export async function watchView() {
  await loadWatch();
  const root = el('section', { class: 'watch-page' });
  const refresh = () => draw();
  const seg = (items, key) => el('div', { class: 'chips seg wseg', role: 'group', 'aria-label': key === 'kind' ? 'Tür' : 'Durum' }, ...items.map(([v, l, n]) => el('button', {
    type: 'button', class: 'chip-btn chip-sm', 'aria-pressed': String(sState[key] === v), onclick: () => { sState[key] = v; draw(); } }, l, n ? el('span', { class: 'wseg-n' }, String(n)) : null)));
  const draw = () => {
    const all = watchCache(), byKind = all.filter(w => sState.kind === 'hepsi' || w.kind === sState.kind);
    const list = byKind.filter(w => w.status === sState.status).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    const cnt = s => byKind.filter(w => w.status === s).length;
    const yr = String(new Date().getFullYear()), doneYr = all.filter(w => w.status === 'izlendi' && (w.endDate || '').startsWith(yr));
    root.replaceChildren(
      pageHeader('İzlediklerim', { actions: [button('Ekle', { small: true, variant: 'primary', icon: 'plus', onClick: () => openWatchForm(null).then(ok => ok && refresh()) })] }),
      all.length ? el('p', { class: 'muted small wsum' }, `${yr}: ${doneYr.filter(w => w.kind === 'film').length} film, ${doneYr.filter(w => w.kind === 'dizi').length} dizi bitirdin · ${all.filter(w => w.status === 'izleniyor').length} yapım izleniyor`) : null,
      seg([['hepsi', 'Hepsi'], ['dizi', 'Diziler'], ['film', 'Filmler']], 'kind'),
      seg(W_STATUS.map(s => [s.value, s.label, cnt(s.value)]), 'status'),
      list.length ? el('div', { class: 'wlist' }, ...list.map(w => row(w, refresh)))
        : emptyState(all.length ? 'Bu bölümde kayıt yok.' : 'İzlediğin ya da izlemek istediğin dizi ve filmleri ekle; dizide kaldığın bölümü takip et.',
          button('Dizi ya da film ekle', { icon: 'plus', variant: 'primary', onClick: () => openWatchForm(null).then(ok => ok && refresh()) })));
  };
  draw();
  return root;
}

// ---- Ekleme ve düzenleme
async function shrinkImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const sc = Math.min(1, 360 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * sc); c.height = Math.round(im.naturalHeight * sc); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } finally { URL.revokeObjectURL(url); }
}
export function openWatchForm(w) {
  return new Promise(resolve => {
    const d = w ? { ...w } : makeWatch({ kind: sState.kind === 'film' ? 'film' : 'dizi', status: sState.status === 'izlendi' ? 'izlendi' : 'izleniyor' });
    let saved = false;
    const f = (name, attrs = {}) => el('input', { name, class: 'input', ...attrs });
    const title = f('title', { value: d.title, placeholder: 'Örneğin Diriliş', required: true, maxlength: 200 });
    const year = f('year', { type: 'number', inputmode: 'numeric', min: 1880, max: 2200, value: d.year || '', placeholder: 'Yıl' });
    const platform = f('platform', { value: d.platform, placeholder: 'Netflix, TRT, sinema…', maxlength: 60 });
    const season = f('season', { type: 'number', inputmode: 'numeric', min: 1, value: d.season || 1 });
    const episode = f('episode', { type: 'number', inputmode: 'numeric', min: 0, value: d.episode || 0 });
    const seasons = f('seasons', { type: 'number', inputmode: 'numeric', min: 1, value: d.seasons || '', placeholder: '—' });
    const note = el('textarea', { name: 'note', class: 'input', rows: 3, placeholder: 'Düşüncelerin (isteğe bağlı)' }, d.note);
    const segBox = (items, key, after) => { const w2 = el('div', { class: 'chips seg', role: 'group' });
      for (const it of items) { const b = el('button', { type: 'button', class: 'chip-btn chip-sm', 'aria-pressed': String(d[key] === it.value) }, it.label);
        b.onclick = () => { d[key] = it.value; w2.querySelectorAll('button').forEach(z => z.setAttribute('aria-pressed', String(z === b))); after?.(); }; w2.append(b); }
      return w2; };
    const lab = (t, c) => el('label', { class: 'wfield' }, el('span', { class: 'field-label' }, t), c);
    // Puan: 1-10, dokununca seçilir, aynı yere dokununca silinir
    const rate = el('div', { class: 'wrate', role: 'radiogroup', 'aria-label': 'Puan' });
    const drawRate = () => rate.replaceChildren(...Array.from({ length: 10 }, (_, i) => el('button', { type: 'button', class: 'wr', 'aria-pressed': String(d.rating === i + 1), 'aria-label': `${i + 1} puan`,
      onclick: () => { d.rating = d.rating === i + 1 ? 0 : i + 1; drawRate(); } }, String(i + 1))));
    drawRate();
    const epBox = el('div', { class: 'wgrid3' }, lab('Sezon', season), lab('Bölüm', episode), lab('Toplam sezon', seasons));
    const rateBox = lab('Puanın', rate);
    const sync = () => { epBox.hidden = d.kind !== 'dizi'; rateBox.hidden = d.status !== 'izlendi' && d.status !== 'yarim'; if (!posterData && typeof drawPoster === 'function') drawPoster(); };
    let posterData = d.poster;
    const posterPrev = el('div', { class: 'wposter-edit' });
    const drawPoster = () => posterPrev.replaceChildren(poster({ ...d, title: title.value || '', poster: posterData }, 'md'),
      el('div', { class: 'wposter-actions' }, button(posterData ? 'Afişi değiştir' : 'Afiş ekle', { small: true, icon: 'camera', onClick: () => file.click() }), posterData ? button('Kaldır', { small: true, variant: 'ghost', onClick: () => { posterData = ''; drawPoster(); } }) : null));
    const file = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => { const fl = file.files?.[0]; if (!fl) return; try { posterData = await shrinkImage(fl); drawPoster(); } catch { toast('Görsel açılamadı.', { type: 'error' }); } } });
    drawPoster(); title.addEventListener('input', () => { if (!posterData) drawPoster(); });
    const save = button('Kaydet', { variant: 'primary', onClick: async () => {
      try {
        await saveWatch({ ...d, title: title.value, year: year.value, platform: platform.value, season: season.value, episode: episode.value, seasons: seasons.value, note: note.value, poster: posterData });
        saved = true; toast(w ? 'Güncellendi.' : 'Eklendi.'); dlg.close();
      } catch (e) { toast(e.message || String(e), { type: 'error' }); title.focus(); }
    } });
    const del = w ? button('Sil', { variant: 'ghost', icon: 'trash', onClick: async () => {
      if (!(await confirmDialog({ title: 'Silinsin mi?', message: `“${w.title}” İzlediklerim’den silinecek.`, confirmLabel: 'Sil', danger: true }))) return;
      await deleteWatch(w.id); saved = true; toast('Silindi.'); dlg.close();
    } }) : null;
    const dlg = el('dialog', { class: 'dialog dialog-wide watch-dialog' },
      el('h2', {}, w ? 'Düzenle' : 'Dizi ya da film ekle'),
      segBox(KINDS, 'kind', sync),
      lab('Ad', title),
      el('div', { class: 'wgrid2' }, lab('Yıl', year), lab('Nerede izliyorsun', platform)),
      lab('Durum', segBox(W_STATUS, 'status', sync)),
      epBox, rateBox, posterPrev, file,
      lab('Not', note),
      el('div', { class: 'row-actions end sticky-actions' }, del, button('Vazgeç', { variant: 'ghost', onClick: () => dlg.close() }), save));
    sync();
    dlg.addEventListener('close', () => { dlg.remove(); resolve(saved); });
    document.body.append(dlg); dlg.showModal(); if (!w) title.focus();
  });
}
