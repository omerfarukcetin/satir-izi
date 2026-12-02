// Etiket önerileri: yapay zekâ arka planda önerir, kullanıcı alıntı kartında dokunarak ekler.
// Yalnızca bu cihazda tutulur (öneri; kalıcı veri değil).
const KEY = 'si-tag-sugg';
let map = null;
const load = () => { if (!map) { try { map = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { map = {}; } } return map; };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(map)); } catch { /* yer yoksa önemsiz */ } };
export const getSugg = id => load()[id] || null;
export const hasSugg = id => !!load()[id];
export function setSugg(id, tags) { load(); if (tags?.length) map[id] = tags; else delete map[id]; save(); }
export function dropSugg(id, tag) {
  load(); if (!map[id]) return;
  map[id] = tag ? map[id].filter(t => t !== tag) : [];
  if (!map[id].length) delete map[id];
  save();
}
