// Etiketler: girişi (çip + öneri), etiket listesi ekranı.
import { el, normalizeText, compareTr, toast, confirmDialog, choiceDialog, isOnline } from './utils.js';
import { icon } from './icons.js';
import { state, bookById, saveHighlights, saveNote, newHighlightListeners } from './store.js';
import { inlineTags } from './links.js';
import { pageHeader, emptyState, button, iconButton } from './ui.js';
import { refresh } from './router.js';
import { suggestTags, hasApiKey, DEFAULT_TAXONOMY, KINDS, splitTag } from './gemini.js';
import { getSetting, setSetting } from './database.js';
import { setSugg, hasSugg } from './tagsugg.js';

// Konu sözlüğü: önerilerin seçildiği iki seviyeli başlık listesi (Etiketler sayfasından düzenlenir)
let TAX = null;
export async function loadTaxonomy() { const t = await getSetting('tagTaxonomy', null); TAX = Array.isArray(t) && t.length ? [...new Set(t.flatMap(splitTag))] : DEFAULT_TAXONOMY; return TAX; }
export const taxonomy = () => TAX || DEFAULT_TAXONOMY;
loadTaxonomy().catch(() => {});


// Etiket karşılaştırma anahtarı: büyük/küçük harf, tire, alt çizgi ve boşluk farkı yok sayılır (#zihin-dünyası = zihin dünyası)
// Kademeli etiket: "felsefe/stoacılık" → üst etiket "felsefe" (eğik çizgi çevresindeki boşluk yok sayılır)
export const tagKey = t => normalizeText(String(t || '').replace(/^#/, '').replace(/[-_]+/g, ' ').replace(/\s*\/\s*/g, '/'));
const cleanTag = t => String(t || '').replace(/^#/, '').replace(/\s+/g, ' ').replace(/\s*\/\s*/g, '/').replace(/\/{2,}/g, '/').replace(/^\/+|\/+$/g, '').trim().slice(0, 60);
/** "a/b/c" → ["a", "a/b"] */
export const tagParents = name => { const p = cleanTag(name).split('/'); return p.slice(0, -1).map((_, i) => p.slice(0, i + 1).join('/')); };

/** Bütün etiketler ve kullanım sayıları (alıntı + not, metin içi #etiketler dahil) */
export function tagCounts({ withParents = false } = {}) {
  const map = new Map(); // anahtar: normalize → { name, count }
  const add = (t, id) => {
    const name = cleanTag(t); if (!name) return;
    const k = tagKey(name);
    const e = map.get(k) || { name, ids: new Set() };
    e.ids.add(id); map.set(k, e);
    // Üst etiketler alt etiketlerin kayıtlarını da sayar (yazılmamış üst etiket "sanal" olarak eklenir)
    if (withParents) for (const pn of tagParents(name)) {
      const pk = tagKey(pn);
      const pe = map.get(pk) || { name: pn, ids: new Set(), virtual: true };
      pe.ids.add(id); map.set(pk, pe);
    }
  };
  for (const h of state.highlights) { (h.tags || []).forEach(t => add(t, h.id)); inlineTags(h.comment).forEach(t => add(t, h.id)); }
  for (const n of state.notes) { (n.tags || []).forEach(t => add(t, n.id)); inlineTags(n.text).forEach(t => add(t, n.id)); }
  return [...map.values()].map(e => ({ name: e.name, count: e.ids.size, ...(withParents ? { virtual: !!e.virtual, ids: e.ids } : {}) })).sort((a, b) => b.count - a.count || compareTr(a.name, b.name));
}

/** Kayıt bu etikete sahip mi (alan veya metin içi) */
export function hasTag(item, tag, textField) {
  const k = tagKey(cleanTag(tag));
  const m = t => { const x = tagKey(t); return x === k || x.startsWith(k + '/'); }; // alt etiketler de dahil
  return (item.tags || []).some(m) || inlineTags(item[textField]).some(m);
}

/** Çipli etiket girişi. { root, get() } */
export function tagInput(initial = []) {
  let tags = [...new Set(initial.map(cleanTag).filter(Boolean))];
  const chips = el('div', { class: 'tag-chips' });
  const input = el('input', { placeholder: 'Etiket yaz, Enter’a bas', 'aria-label': 'Etiket ekle', list: 'tag-suggest' });
  const used = tagCounts().sort((a, b) => b.count - a.count).map(t => t.name);
  const all = [...new Set([...used, ...taxonomy(), ...KINDS.map(k => 'tür/' + k)])];
  const datalist = el('datalist', { id: 'tag-suggest' }, all.map(t => el('option', { value: t })));
  const sugg = el('div', { class: 'tag-suggest' });
  const has = t => tags.some(x => tagKey(x) === tagKey(t));
  const add = t => { const c = cleanTag(t); if (c && !has(c) && tags.length < 20) tags.push(c); input.value = ''; draw(); };
  const draw = () => {
    chips.replaceChildren(...tags.map((t, i) => el('span', { class: 'tag tag-edit' }, '#' + t,
      el('button', { type: 'button', 'aria-label': `${t} etiketini kaldır`, onclick: () => { tags.splice(i, 1); draw(); } }, icon('x', { size: 12 })))), input);
    // Hızlı seçim: en çok kullandığın etiketler (genel hazır liste yerine); yazınca sözlükten tamamlanır
    sugg.replaceChildren(...used.filter(t => !has(t)).slice(0, 10).map(t => el('button', { type: 'button', class: 'chip-btn chip-sm', onclick: () => add(t) }, '+ ' + t)));
  };
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(input.value); }
    else if (e.key === 'Backspace' && !input.value && tags.length) { tags.pop(); draw(); }
  });
  input.addEventListener('change', () => { if (input.value.trim()) add(input.value); });
  draw();
  return { root: el('div', { class: 'tag-input' }, chips, datalist, sugg), add, has, get: () => { if (input.value.trim()) add(input.value); return [...tags]; } };
}

// ---------- Etiket yönetimi ----------
const TAG_RE = /(^|[\s(])#([\p{L}\p{N}_-]{2,40})/gu;
/** Metindeki #eski etiketlerini değiştirir (newName null ise # işaretini kaldırır, kelime kalır). */
function replaceInline(text, oldName, newName) {
  const k = tagKey(oldName);
  return String(text || '').replace(TAG_RE, (m, pre, name) => {
    if (tagKey(name) !== k) return m;
    return pre + (newName === null ? name.replace(/[-_]+/g, ' ') : '#' + newName.replace(/\s+/g, '-'));
  });
}
function retag(list, oldName, newName) {
  const k = tagKey(oldName);
  const out = [];
  for (const t of list || []) {
    const v = tagKey(t) === k ? newName : t;
    if (v && !out.some(x => tagKey(x) === tagKey(v))) out.push(v);
  }
  return out;
}

/** Etiketi her yerde yeniden adlandırır / birleştirir (newName) veya siler (null). Değişen kayıt sayısını döner. */
export async function changeTag(oldName, newName) {
  const hl = [], nt = [];
  for (const h of state.highlights) {
    const tags = retag(h.tags, oldName, newName), comment = replaceInline(h.comment, oldName, newName);
    if (JSON.stringify(tags) !== JSON.stringify(h.tags || []) || comment !== (h.comment || '')) hl.push({ ...h, tags, comment });
  }
  for (const n of state.notes) {
    const tags = retag(n.tags, oldName, newName), text = replaceInline(n.text, oldName, newName);
    if (JSON.stringify(tags) !== JSON.stringify(n.tags || []) || text !== n.text) nt.push({ ...n, tags, text });
  }
  if (hl.length) await saveHighlights(hl);
  for (const n of nt) await saveNote(n);
  return hl.length + nt.length;
}

function askName(title, value, hint) {
  return new Promise(resolve => {
    let result = null;
    const inp = el('input', { value, maxlength: 40, 'aria-label': 'Etiket adı' });
    const dlg = el('dialog', { class: 'dialog' }, el('h2', {}, title), hint ? el('p', { class: 'muted' }, hint) : null, inp,
      el('div', { class: 'row-actions end' },
        button('Vazgeç', { onClick: () => dlg.close() }),
        button('Kaydet', { variant: 'primary', onClick: () => { result = inp.value.replace(/^#/, '').replace(/\s+/g, ' ').trim(); dlg.close(); } })));
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { result = inp.value.replace(/^#/, '').trim(); dlg.close(); } });
    dlg.addEventListener('close', () => { dlg.remove(); resolve(result || null); });
    document.body.append(dlg); dlg.showModal(); inp.select();
  });
}

async function renameFlow(t) {
  const name = await askName('Etiketi yeniden adlandır', t.name, `#${t.name} etiketi ${t.count} kayıtta kullanılıyor. Notların içindeki #${t.name} yazıları da değişir.`);
  if (!name || name === t.name) return;
  const n = await changeTag(t.name, name);
  toast(`${n} kayıtta #${t.name} → #${name} yapıldı.`); refresh();
}
async function mergeFlow(t, all) {
  const others = all.filter(x => x.name !== t.name);
  if (!others.length) { toast('Birleştirilecek başka etiket yok.'); return; }
  const target = await choiceDialog({ title: `#${t.name} hangi etiketle birleşsin?`, message: `${t.count} kayıttaki #${t.name}, seçtiğin etikete dönüşür.`,
    options: others.slice(0, 40).map(o => ({ value: o.name, label: '#' + o.name, description: `${o.count} kayıt` })) });
  if (!target) return;
  const n = await changeTag(t.name, target);
  toast(`#${t.name}, #${target} ile birleştirildi (${n} kayıt).`); refresh();
}
async function deleteFlow(t) {
  if (!await confirmDialog({ title: `#${t.name} silinsin mi?`, message: `Etiket ${t.count} kayıttan kaldırılır. Alıntılar ve notlar silinmez; metin içindeki #${t.name} yazısı düz kelimeye döner.`, confirmLabel: 'Etiketi sil', danger: true })) return;
  const n = await changeTag(t.name, null);
  toast(`#${t.name} ${n} kayıttan kaldırıldı.`); refresh();
}

// ---------- Yapay zekâ ile toplu etiketleme ----------
const isUntagged = h => !(h.tags || []).length && !inlineTags(h.comment).length;
const CHUNK = 20;

/** Tek alıntı için öneri (düzenleme penceresinde). */
export async function suggestForOne({ text, comment, bookTitle, author }) {
  const res = await suggestTags({ items: [{ id: 'x', text, comment, book: bookTitle, author }], existing: tagCounts().map(t => t.name), taxonomy: taxonomy() });
  const r = res.get('x'); return Object.assign(r?.tags || [], { idea: r?.idea || '', fresh: r?.fresh || [] });
}

export function tagsView() {
  // Kademeli sıralama: üst etiket, hemen altında alt etiketleri
  const flat = tagCounts({ withParents: true });
  const roots = flat.filter(t => !tagParents(t.name).length);
  const list = [];
  const walk = (t, depth) => {
    list.push({ ...t, depth });
    const k = tagKey(t.name);
    flat.filter(c => tagParents(c.name).slice(-1)[0] && tagKey(tagParents(c.name).slice(-1)[0]) === k)
      .sort((a, b) => b.count - a.count || compareTr(a.name, b.name)).forEach(c => walk(c, depth + 1));
  };
  roots.forEach(r => walk(r, 0));
  for (const t of flat) if (!list.some(x => x.name === t.name)) list.push({ ...t, depth: 0 }); // güvenlik
  const untagged = state.highlights.filter(isUntagged).length;
  const canAI = hasApiKey() && isOnline();
  // Etiket önerisi: tek anahtar
  const autoBox = el('input', { type: 'checkbox', checked: true });
  autoTagOn().then(v => { autoBox.checked = v; });
  autoBox.onchange = async () => { await setSetting('autoTag', autoBox.checked); toast(autoBox.checked ? 'Etiket önerileri açık.' : 'Etiket önerileri kapalı.'); };
  const ai = el('div', { class: 'callout callout-soft auto-tag' }, icon('scan'),
    el('div', {},
      el('label', { class: 'check' }, autoBox, el('span', {}, el('strong', {}, 'Etiket öner'))),
      el('p', { class: 'small' }, canAI ? 'Yeni alıntıların altında ana fikir, kategori, konu, 3-5 kavram, tür ve geçen kişiler önerilir. İstediğine dokunup eklersin; yeni etiketler “yeni” diye işaretlenir. Kendi etiketini düzenle ekranından yazabilirsin.' : 'Etiket önerisi için internet ve Ayarlar’da Gemini anahtarı gerekli.'),
      untagged && canAI ? button(`Etiketsiz ${untagged} alıntı için öneri al`, { small: true, variant: 'primary', icon: 'scan', onClick: () => {
        queueAutoTag(state.highlights.filter(h => !(h.tags || []).length).slice(0, 100).map(h => h.id)); toast('Öneriler hazırlanıyor; bitince haber vereceğim.'); } }) : null));
  const menu = async t => {
    const v = await choiceDialog({ title: '#' + t.name, options: [
      { value: 'open', label: 'Alıntıları gör', description: `${t.count} kayıt` },
      { value: 'rename', label: 'Yeniden adlandır' },
      { value: 'merge', label: 'Başka etiketle birleştir' },
      { value: 'delete', label: 'Etiketi sil', description: 'Alıntılar silinmez, yalnızca bu etiket kaldırılır', danger: true },
    ] });
    if (v === 'open') location.hash = `#/alintilar?etiket=${encodeURIComponent(t.name)}`;
    else if (v === 'rename') renameFlow(t);
    else if (v === 'merge') mergeFlow(t, list);
    else if (v === 'delete') deleteFlow(t);
  };
  return el('section', {},
    pageHeader('Etiketler', { back: '#/alintilar', subtitle: 'Alt etiket için eğik çizgi: ahlak/sabır', actions: [button('Harita', { icon: 'graph', small: true, href: '#/harita' })] }),
    ai,
    // taxonomyEditor(),  — konu sözlüğü düzenleyicisi şimdilik gizli (sözlük arka planda kullanılmaya devam eder)
    list.length
      ? el('div', { class: 'tag-list' }, list.map(t => el('div', { class: 'tag-line', 'data-depth': String(Math.min(t.depth, 3)) },
        el('a', { class: 'tag-line-link', href: `#/alintilar?etiket=${encodeURIComponent(t.name)}`, title: t.virtual ? 'Alt etiketlerin toplamı' : null },
          t.depth ? el('span', { class: 'tag-line-branch', 'aria-hidden': 'true' }, '↳') : null,
          el('span', { class: 'tag-line-name' }, '#' + (t.depth ? t.name.split('/').pop() : t.name)),
          el('span', { class: 'tag-line-count' }, String(t.count))),
        t.virtual ? el('span', { class: 'tag-line-note' }, 'toplam') : iconButton('more', `#${t.name} için işlemler`, () => menu(t)))))
      : emptyState('Henüz etiket yok. Bir alıntıyı düzenleyip etiket ekleyebilir ya da notuna #etiket yazabilirsin.'));
}

/** Konu sözlüğü düzenleyici: her satıra bir "ana/alt" başlık */
function taxonomyEditor() {
  const ta = el('textarea', { rows: 12, 'aria-label': 'Konu sözlüğü', spellcheck: 'false' });
  ta.value = taxonomy().join('\n');
  const save = button('Kaydet', { small: true, variant: 'primary', onClick: async () => {
    const list = [...new Set(ta.value.split('\n').map(cleanTag).filter(Boolean))];
    if (!list.length) { toast('En az bir başlık yaz.'); return; }
    await setSetting('tagTaxonomy', list); await loadTaxonomy(); toast(`Konu sözlüğü kaydedildi (${list.length} başlık).`);
  } });
  const reset = button('Varsayılana dön', { small: true, variant: 'ghost', onClick: async () => { await setSetting('tagTaxonomy', null); await loadTaxonomy(); ta.value = taxonomy().join('\n'); toast('Varsayılan sözlük geri geldi.'); } });
  return el('details', { class: 'card tax-fold' },
    el('summary', {}, el('strong', {}, 'Konu sözlüğü'), el('span', { class: 'muted small' }, ` · ${taxonomy().length} başlık`)),
    el('p', { class: 'muted small' }, 'Yapay zekâ önce bu listeden seçer. Her satıra bir başlık yaz; alt başlık için eğik çizgi kullan (ör. ahlak/sabır).'),
    ta, el('div', { class: 'row-actions' }, save, reset));
}

// ---- Etiket önerisi: yeni alıntılar kaydedilince arka planda öneri hazırlanır; kullanıcı kartta dokunarak ekler ----
// Konu (sözlükten), tür ve alıntıda geçen kişiler eklenir. İstemediğin etiketi alıntıyı düzenleyip silebilirsin.
export const autoTagOn = async () => (await getSetting('autoTag', true)) !== false;
const autoQueue = new Set(); let autoTimer = null, autoBusy = false, autoErrShown = false;
async function runAutoTag() {
  if (autoBusy || !autoQueue.size) return;
  if (!hasApiKey() || !isOnline() || !(await autoTagOn())) { autoQueue.clear(); return; }
  autoBusy = true;
  let tagged = 0;
  try {
    while (autoQueue.size) {
      const ids = [...autoQueue].slice(0, CHUNK); ids.forEach(id => autoQueue.delete(id));
      const items = ids.map(id => state.highlights.find(h => h.id === id)).filter(h => h && !(h.tags || []).length && !hasSugg(h.id));
      if (!items.length) continue;
      const res = await suggestTags({ items: items.map(h => ({ id: h.id, text: h.text, comment: h.comment, book: bookById(h.bookId)?.title, author: bookById(h.bookId)?.author })),
        existing: tagCounts().map(t => t.name), taxonomy: taxonomy() });
      for (const h of items) { const r = res.get(h.id); if (r?.tags?.length) { setSugg(h.id, { tags: r.tags, idea: r.idea, fresh: r.fresh }); tagged++; } }
    }
  } catch (e) { console.warn('Otomatik etiketleme', e); if (!autoErrShown) { autoErrShown = true; toast('Etiket önerisi alınamadı: ' + (e.message || e)); } }
  finally { autoBusy = false; }
  if (tagged) { toast(tagged === 1 ? 'Alıntı için etiket önerisi hazır.' : `${tagged} alıntı için etiket önerisi hazır.`); refresh(); }
}
export function queueAutoTag(ids) { ids.forEach(id => autoQueue.add(id)); clearTimeout(autoTimer); autoTimer = setTimeout(runAutoTag, 1500); }
newHighlightListeners.add(recs => queueAutoTag(recs.map(r => r.id)));
/** Açılışta: önceden etiketsiz kalmış alıntılar (her açılışta en fazla 40) */
/** Birleşik etiketleri ("adalet ve hukuk") bir kez ayırır */
async function splitOldTags() {
  if (await getSetting('tagSplit1', false)) return;
  const fix = tags => { const n = [...new Set((tags || []).flatMap(splitTag))]; return JSON.stringify(n) !== JSON.stringify(tags || []) ? n : null; };
  const hl = state.highlights.map(h => { const t = fix(h.tags); return t ? { ...h, tags: t } : null; }).filter(Boolean);
  if (hl.length) await saveHighlights(hl);
  for (const n of state.notes) { const t = fix(n.tags); if (t) await saveNote({ ...n, tags: t }); }
  await setSetting('tagSplit1', true);
}
export function autoTagBacklog() {
  splitOldTags().catch(e => console.warn('Etiket ayırma', e));
  const ids = state.highlights.filter(h => !(h.tags || []).length && !inlineTags(h.comment || '').length && !hasSugg(h.id)).slice(0, 40).map(h => h.id);
  if (ids.length) queueAutoTag(ids);
}
