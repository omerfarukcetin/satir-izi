// Etiketler: girişi (çip + öneri), etiket listesi ekranı.
import { el, normalizeText, compareTr, toast, confirmDialog, choiceDialog } from './utils.js';
import { icon } from './icons.js';
import { state, saveHighlights, saveNote } from './store.js';
import { inlineTags } from './links.js';
import { pageHeader, emptyState, button, iconButton } from './ui.js';
import { refresh } from './router.js';
import { suggestTagMerges, hasApiKey, foldKey } from './gemini.js';
import { isOnline } from './utils.js';
import { topicsPanel, personsPanel } from './topics.js';
const tagTab = { v: 'konu' };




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
export function tagInput(initial = [], { pool = null, listId = 'tag-suggest', placeholder = 'Etiket yaz, Enter’a bas', label = 'Etiket ekle', max = 20, quick = 10, mark = '#' } = {}) {
  let tags = [...new Set(initial.map(cleanTag).filter(Boolean))];
  const chips = el('div', { class: 'tag-chips' });
  const input = el('input', { placeholder, 'aria-label': label, list: listId });
  const used = pool || tagCounts().sort((a, b) => b.count - a.count).map(t => t.name);
  const datalist = el('datalist', { id: listId }, used.map(t => el('option', { value: t })));
  const sugg = el('div', { class: 'tag-suggest' });
  const has = t => tags.some(x => tagKey(x) === tagKey(t));
  const add = t => { const c = cleanTag(t); if (c && !has(c) && tags.length < max) tags.push(c); input.value = ''; draw(); };
  const draw = () => {
    chips.replaceChildren(...tags.map((t, i) => el('span', { class: 'tag tag-edit' + (mark ? '' : ' tag-person') }, mark + t,
      el('button', { type: 'button', 'aria-label': `${t} etiketini kaldır`, onclick: () => { tags.splice(i, 1); draw(); } }, icon('x', { size: 12 })))), input);
    // Hızlı seçim: en çok kullandığın etiketler (genel hazır liste yerine); yazınca sözlükten tamamlanır
    sugg.replaceChildren(...used.filter(t => !has(t)).slice(0, quick).map(t => el('button', { type: 'button', class: 'chip-btn chip-sm', onclick: () => add(t) }, '+ ' + t)));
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

export function askName(title, value, hint) {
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

// ---- Etiket bakımı: aynı kavramı anlatan etiketleri birleştir ----
async function findMerges() {
  const tags = tagCounts().filter(t => !/^ki[şs]i\//i.test(t.name) && !/^t[üu]r\//i.test(t.name)).sort((a, b) => b.count - a.count);
  const groups = [];
  // 1) Yazım farkları (ahlâk / ahlak, büyük-küçük harf): yapay zekâsız
  const byFold = new Map();
  for (const t of tags) { const k = foldKey(t.name); (byFold.get(k) || byFold.set(k, []).get(k)).push(t); }
  const used = new Set();
  for (const list of byFold.values()) if (list.length > 1) { const [target, ...rest] = list; groups.push({ target: target.name, merge: rest.map(r => r.name), reason: 'Yazım farkı' }); list.forEach(x => used.add(x.name)); }
  // 2) Anlamca aynı olanlar: yapay zekâ
  if (hasApiKey() && isOnline() && tags.length > 1) {
    const ai = await suggestTagMerges({ tags: tags.filter(t => !used.has(t.name)).slice(0, 400).map(t => ({ name: t.name, count: t.count })) });
    groups.push(...ai);
  }
  return { groups, counts: new Map(tags.map(t => [t.name, t.count])) };
}
async function maintainTags(btn) {
  btn.disabled = true; const old = btn.lastChild.textContent; btn.lastChild.textContent = 'Etiketler inceleniyor…';
  let res;
  try { res = await findMerges(); } catch (e) { toast('İnceleme yapılamadı: ' + (e.full || e.message)); return; }
  finally { btn.disabled = false; btn.lastChild.textContent = old; }
  if (!res.groups.length) { toast('Birleştirilecek benzer etiket bulunamadı. Etiketlerin düzenli görünüyor.'); return; }
  const n = name => res.counts.has(name) ? `${name} (${res.counts.get(name)})` : `${name} (yeni ad)`;
  const rows = res.groups.map(g => {
    const box = el('input', { type: 'checkbox', checked: true });
    const target = el('select', { 'aria-label': 'Kalacak etiket' }, [g.target, ...g.merge].map(x => el('option', { value: x }, n(x))));
    return { g, box, target, node: el('label', { class: 'merge-row' }, box,
      el('span', { class: 'merge-body' },
        el('span', { class: 'merge-from' }, [...g.merge, ...(res.counts.has(g.target) ? [g.target] : [])].map(x => '#' + x).join(', ') + ' → #' + g.target),
        el('span', { class: 'merge-to' }, 'Kalacak: ', target),
        g.reason ? el('small', { class: 'muted' }, g.reason) : null)) };
  });
  const dlg = el('dialog', { class: 'dialog' },
    el('h2', {}, 'Benzer etiketler'),
    el('p', { class: 'muted small' }, 'Her grup tek etikette birleşir; alıntılar silinmez. İstemediğin grubun işaretini kaldır.'),
    el('div', { class: 'merge-list' }, rows.map(r => r.node)),
    el('div', { class: 'row-actions end' },
      button('Vazgeç', { onClick: () => dlg.close() }),
      button('Seçilenleri birleştir', { variant: 'primary', icon: 'merge', onClick: async () => {
        let changed = 0, groups = 0;
        for (const r of rows) if (r.box.checked) {
          const to = r.target.value; groups++;
          for (const from of [r.g.target, ...r.g.merge]) if (from !== to) changed += await changeTag(from, to);
        }
        dlg.close(); toast(groups ? `${groups} grup birleştirildi; ${changed} kayıt güncellendi.` : 'Hiçbir grup seçilmedi.'); refresh();
      } })));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg); dlg.showModal();
}

export function tagsView({ params } = {}) {
  // İki sekme: Konular (esas) ve Etiketler (isteğe bağlı)
  if (params?.has('sekme')) tagTab.v = ['etiket', 'sahsiyet'].includes(params.get('sekme')) ? params.get('sekme') : 'konu';
  const tabs = el('div', { class: 'arc-tabs', role: 'tablist' }, [['konu', 'Konular'], ['sahsiyet', 'Şahsiyetler'], ['etiket', 'Etiketler']].map(([k, label]) =>
    el('button', { type: 'button', class: 'chip-btn', role: 'tab', 'aria-pressed': String(tagTab.v === k), onclick: () => { tagTab.v = k; refresh(); } }, label)));
  if (tagTab.v === 'sahsiyet') return el('section', {},
    pageHeader('Konular', { back: '#/arsiv', subtitle: 'Şahsiyetler ve bağlı oldukları konular' }),
    tabs, personsPanel());
  if (tagTab.v === 'konu') return el('section', {},
    pageHeader('Konular', { back: '#/arsiv', subtitle: 'Arşivinin temeli: kategori › konu', actions: [button('Harita', { icon: 'graph', small: true, href: '#/harita' })] }),
    tabs,
    topicsPanel({ onEditCategories: () => import('./archive.js').then(m => m.editCategories()) }));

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
    pageHeader('Konular', { back: '#/arsiv', subtitle: 'Etiketler isteğe bağlıdır; konuların karşılamadığı özel kavramlar için', actions: [button('Harita', { icon: 'graph', small: true, href: '#/harita' })] }),
    tabs,
    list.length > 1 ? el('div', { class: 'card tag-maint' },
      el('div', {}, el('strong', {}, 'Etiket bakımı'), el('p', { class: 'muted small' }, 'Aynı kavramı anlatan etiketleri (sabretmek, sabırlılık → sabır) bulur; onaylarsan birleştirir.')),
      button('Benzer etiketleri bul', { small: true, variant: 'primary', icon: 'merge', onClick: e => maintainTags(e.currentTarget) })) : null,
    list.length
      ? el('div', { class: 'tag-list' }, list.map(t => el('div', { class: 'tag-line', 'data-depth': String(Math.min(t.depth, 3)) },
        el('a', { class: 'tag-line-link', href: `#/alintilar?etiket=${encodeURIComponent(t.name)}`, title: t.virtual ? 'Alt etiketlerin toplamı' : null },
          t.depth ? el('span', { class: 'tag-line-branch', 'aria-hidden': 'true' }, '↳') : null,
          el('span', { class: 'tag-line-name' }, '#' + (t.depth ? t.name.split('/').pop() : t.name)),
          el('span', { class: 'tag-line-count' }, String(t.count))),
        t.virtual ? el('span', { class: 'tag-line-note' }, 'toplam') : iconButton('more', `#${t.name} için işlemler`, () => menu(t)))))
      : emptyState('Henüz etiket yok. Bir alıntıyı düzenleyip etiket ekleyebilir ya da notuna #etiket yazabilirsin.'));
}
