// Etiket önerileri: yapay zekâ arka planda önerir, kullanıcı alıntı kartında dokunarak ekler.
// Yalnızca bu cihazda tutulur (öneri; kalıcı veri değil). Kayıt: { tags: [...], idea: '', fresh: [...] }
const KEY = 'si-tag-sugg';
let map = null;
const load = () => { if (!map) { try { map = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { map = {}; } } return map; };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(map)); } catch { /* yer yoksa önemsiz */ } };
const norm = v => (Array.isArray(v) ? { tags: v, idea: '', fresh: [] } : v);
export const getSugg = id => { const v = load()[id]; return v ? norm(v) : null; };
export const hasSugg = id => !!load()[id];
export function setSugg(id, s) { load(); if (s?.tags?.length) map[id] = s; else delete map[id]; save(); }
export function dropSugg(id, tag) {
  load(); const v = map[id] && norm(map[id]); if (!v) return;
  const tags = tag ? v.tags.filter(t => t !== tag) : [];
  if (tags.length) map[id] = { ...v, tags }; else delete map[id];
  save();
}
