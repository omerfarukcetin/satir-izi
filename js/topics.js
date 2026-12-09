// Konular: arşivin temeli. Konu sözlüğü düzenleyicisi (kategori → konular) ve
// eski etiket düzeninden konu düzenine bir kerelik geçiş (önizlemeli, onaylı).
import { el, toast, choiceDialog, confirmDialog, compareTr } from './utils.js';
import { icon } from './icons.js';
import { state } from './store.js';
import { refresh } from './router.js';
import { button, iconButton } from './ui.js';
import { foldKey } from './gemini.js';
import { topicTree, hasTree, migrationPlan, runMigration, editTopic, addTopicToTree, saveCategories, allCategories, catTone, titleTopic, allPersons, setPersonTopics, addPerson, editPerson, cleanPerson } from './classify.js';
import { downloadBackup } from './backup.js';
import { askName } from './tags.js';

const wide = () => { try { return matchMedia('(min-width: 900px)').matches; } catch { return false; } };
const countMap = () => {
  const m = new Map();
  for (const h of state.highlights) for (const t of h.topics || []) m.set(foldKey(t), (m.get(foldKey(t)) || 0) + 1);
  return m;
};
const catCount = c => state.highlights.filter(h => foldKey(h.categories?.[0]) === foldKey(c)).length;

/** Geçiş yapılmamışsa ve alıntı varsa: üstte bilgi kartı */
export function migrationBanner() {
  if (hasTree() || !state.highlights.length) return null;
  return el('div', { class: 'card topic-mig' },
    el('div', {}, el('strong', {}, 'Konu düzenine geç'),
      el('p', { class: 'muted small' }, 'Alıntıların kategori › konu başlıklarıyla düzenlenir; etiketler isteğe bağlı kalır. Önce ne değişeceğini gösteririm, onaylarsan uygularım.')),
    button('Önizle', { small: true, variant: 'primary', icon: 'scan', onClick: migrationDialog }));
}

/** Önizleme + yedek + onay */
export async function migrationDialog() {
  const p = migrationPlan();
  const kc = countMap();
  const treeBox = el('div', { class: 'mig-tree' }, p.tree.map(g => el('details', { class: 'mig-cat' },
    el('summary', {}, el('span', { class: `cat-dot cat-${catTone(g.c)}` }), g.c, el('small', { class: 'muted' }, ` · ${g.t.length} konu`)),
    g.t.length ? el('ul', {}, g.t.map(t => el('li', {}, t, kc.get(foldKey(t)) ? el('small', { class: 'muted' }, ` (${kc.get(foldKey(t))})`) : null))) : el('p', { class: 'muted small' }, 'Henüz konu yok.'))));
  let backed = false;
  const backupBtn = button('Önce yedek indir', { small: true, icon: 'download', onClick: async () => { await downloadBackup('satir-izi-konu-oncesi'); backed = true; toast('Yedek indirildi.'); } });
  const go = button('Dönüştür', { variant: 'primary', icon: 'check', onClick: async () => {
    if (!backed && !await confirmDialog({ title: 'Yedek almadan devam edilsin mi?', message: 'Etiketler silinecek. Geri dönmek istersen yedek gerekir.', confirmLabel: 'Devam et' })) return;
    go.disabled = true;
    try {
      const n = await runMigration(p);
      dlg.close(); toast(`Konu düzeni kuruldu; ${n} alıntı güncellendi.`); location.hash = '#/konular'; refresh();
    } catch (e) { go.disabled = false; toast('Dönüştürülemedi: ' + e.message); }
  } });
  const li = (n, text) => el('li', {}, el('strong', {}, String(n)), ' ' + text);
  const dlg = el('dialog', { class: 'dialog dialog-wide' },
    el('h2', {}, 'Konu düzenine geçiş'),
    el('ul', { class: 'mig-sum' },
      li(p.tree.length, 'kategori; “Din ve Maneviyat” ile “Ahlak ve Değerler” → Din ve Ahlak, “Psikoloji” → Zihin ve Beyin'),
      li(p.tree.reduce((a, g) => a + g.t.length, 0), 'konu başlığı' + (p.fromQuotes ? ` (${p.fromQuotes} tanesi alıntılarındaki mevcut konulardan)` : '')),
      li(p.catN, 'alıntının kategorisi birleşik ada geçer'),
      li(p.tagN, `etiket ${p.tagQ} alıntıdan silinir (kişiler ve notlarındaki #etiketler kalır)`),
      p.noTopic ? li(p.noTopic, 'alıntının konusu yok; geçişten sonra yapay zekâ sözlükten konu önerebilir') : null),
    el('p', { class: 'muted small' }, 'Konu listesi (dokunarak aç). Geçişten sonra Konular sayfasından ekleyip düzenleyebilirsin.'),
    treeBox,
    el('div', { class: 'row-actions end' }, button('Vazgeç', { onClick: () => dlg.close() }), backupBtn, go));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg); dlg.showModal();
}

/** Konu sözlüğü düzenleyicisi: kategoriler açılır, konular sayılarıyla; ⋯ ile düzenle */
export function topicsPanel({ onEditCategories, hideActions = false } = {}) {
  const tree = topicTree(), kc = countMap();
  const known = new Set(tree.flatMap(g => g.t.map(foldKey)));
  // Alıntılarda olup sözlükte olmayan konular (ör. başka cihazdan / elle yazılmış)
  const orphan = new Map();
  for (const h of state.highlights) for (const t of h.topics || []) if (!known.has(foldKey(t))) orphan.set(foldKey(t), { t, c: h.categories?.[0] });

  const topicMenu = (g, t) => async () => {
    const n = kc.get(foldKey(t)) || 0;
    const v = await choiceDialog({ title: t, message: `${g.c} · ${n} alıntı`, options: [
      { value: 'open', label: 'Alıntıları gör' },
      { value: 'rename', label: 'Yeniden adlandır' },
      { value: 'merge', label: 'Başka konuyla birleştir', description: 'Alıntılar seçtiğin konuya geçer' },
      { value: 'move', label: 'Başka kategoriye taşı' },
      { value: 'delete', label: 'Konuyu sil', description: 'Alıntılar silinmez, yalnızca bu konu kaldırılır', danger: true },
    ] });
    if (!v) return;
    if (v === 'open') { location.hash = `#/arsiv?konu=${encodeURIComponent(t)}`; return; }
    let r = 0;
    if (v === 'rename') {
      const to = await askName('Konuyu yeniden adlandır', t, ''); if (!to?.trim() || to.trim() === t) return;
      r = await editTopic(t, { rename: to });
    } else if (v === 'merge') {
      const others = tree.flatMap(x => x.t.filter(y => y !== t).map(y => ({ value: y, label: y, description: x.c })));
      const to = await choiceDialog({ title: `“${t}” hangi konuya katılsın?`, options: others.sort((a, b) => compareTr(a.label, b.label)) });
      if (!to) return; r = await editTopic(t, { rename: to });
    } else if (v === 'move') {
      const to = await choiceDialog({ title: `“${t}” hangi kategoriye taşınsın?`, options: tree.filter(x => x.c !== g.c).map(x => ({ value: x.c, label: x.c })) });
      if (!to) return; await editTopic(t, { moveTo: to });
    } else if (v === 'delete') {
      if (!await confirmDialog({ title: `“${t}” silinsin mi?`, message: n ? `${n} alıntıdan bu konu kaldırılır.` : 'Konu listeden kaldırılır.', confirmLabel: 'Sil', danger: true })) return;
      r = await editTopic(t, { remove: true });
    }
    toast(r ? `Kaydedildi; ${r} alıntı güncellendi.` : 'Kaydedildi.'); refresh();
  };
  const addTopic = g => async () => {
    const name = await askName(`${g.c}: yeni konu`, '', 'Kısa ve tekrar kullanılabilir bir başlık yaz (ör. Sabır, Osmanlı Devleti).');
    if (!name?.trim()) return;
    if (!await addTopicToTree(g.c, name)) { toast('Bu konu zaten listede.'); return; }
    toast(`“${titleTopic(name)}” eklendi.`); refresh();
  };

  const catBox = g => {
      const n = catCount(g.c);
      return el('details', { class: `topic-cat cat-${catTone(g.c)}`, open: wide() },
        el('summary', {}, el('span', { class: 'cat-dot' }), el('span', { class: 'topic-cat-name' }, g.c),
          el('span', { class: 'muted small' }, `${g.t.length} konu · ${n} alıntı`)),
        el('div', { class: 'topic-lines' },
          // En çok alıntısı olan konular önde, sonra alfabetik
          [...g.t].sort((a, b) => (kc.get(foldKey(b)) || 0) - (kc.get(foldKey(a)) || 0) || a.localeCompare(b, 'tr')).map(t => el('div', { class: 'topic-line' },
            el('a', { href: `#/arsiv?konu=${encodeURIComponent(t)}` }, t),
            el('span', { class: 'tag-line-count' }, String(kc.get(foldKey(t)) || 0)),
            iconButton('more', `${t} için işlemler`, topicMenu(g, t)))),
          el('button', { type: 'button', class: 'topic-add', onclick: addTopic(g) }, icon('plus', { size: 16 }), 'Konu ekle')));
  };
  // Alıntısı olan kategoriler önce; boş kategoriler en altta tek satırda toplanır
  const full = tree.filter(g => catCount(g.c) || g.t.some(t => kc.get(foldKey(t)))), empty = tree.filter(g => !full.includes(g));
  return el('div', { class: 'topic-tree' },
    migrationBanner(),
    full.map(catBox),
    empty.length ? el('details', { class: 'topic-cat topic-empty' },
      el('summary', {}, el('span', { class: 'topic-cat-name muted' }, 'Henüz alıntısı olmayan kategoriler'), el('span', { class: 'muted small' }, String(empty.length))),
      el('div', { class: 'topic-sub' }, empty.map(catBox))) : null,
    orphan.size ? el('details', { class: 'topic-cat' }, el('summary', {}, el('span', { class: 'topic-cat-name' }, 'Listede olmayan konular'), el('span', { class: 'muted small' }, `${orphan.size}`)),
      el('div', { class: 'topic-lines' }, [...orphan.values()].map(o => el('div', { class: 'topic-line' },
        el('a', { href: `#/arsiv?konu=${encodeURIComponent(o.t)}` }, o.t),
        el('span', { class: 'tag-line-count' }, String(kc.get(foldKey(o.t)) || 0)),
        button('Listeye ekle', { small: true, variant: 'ghost', onClick: async () => {
          const c = o.c && allCategories().some(x => foldKey(x) === foldKey(o.c)) ? o.c
            : await choiceDialog({ title: `“${o.t}” hangi kategoriye?`, options: tree.map(x => ({ value: x.c, label: x.c })) });
          if (!c) return; await addTopicToTree(c, o.t);
          if (titleTopic(o.t) !== o.t) await editTopic(titleTopic(o.t), { rename: titleTopic(o.t) }).catch(() => {});
          refresh();
        } }))))) : null,
    hideActions ? null : el('div', { class: 'row-actions' },
      button('Kategori ekle', { small: true, variant: 'ghost', icon: 'plus', onClick: addCategory }),
      onEditCategories ? button('Kategorileri düzenle', { small: true, variant: 'ghost', icon: 'edit', onClick: onEditCategories }) : null));
}

export async function addCategory() {
  const name = await askName('Yeni kategori', '', ''); if (!name?.trim()) return;
  if (allCategories().some(c => foldKey(c) === foldKey(name))) { toast('Bu kategori zaten var.'); return; }
  await saveCategories([...allCategories(), name.trim()]); refresh();
}

/** Şahsiyetler: bağlı oldukları kategoriye göre gruplu; her birinin bağlı konuları; ⋯ ile düzenle */
export function personsPanel() {
  const list = allPersons();
  const order = topicTree().map(g => g.c);
  const groups = new Map();
  for (const p of list) (groups.get(p.c) || groups.set(p.c, []).get(p.c)).push(p);
  const cats = [...groups.keys()].sort((a, b) => ((order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99)) || compareTr(a, b));
  const linkTopics = async p => {
    const cur = new Set(p.topics.filter(x => x.linked).map(x => foldKey(x.t)));
    const boxes = [];
    const body = el('div', { class: 'mig-tree' }, topicTree().filter(g => g.t.length).map(g => el('details', { class: 'mig-cat', open: g.t.some(t => cur.has(foldKey(t))) || foldKey(g.c) === foldKey(p.c) },
      el('summary', {}, el('span', { class: `cat-dot cat-${catTone(g.c)}` }), g.c),
      el('div', { class: 'person-topics' }, g.t.map(t => { const b = el('input', { type: 'checkbox', checked: cur.has(foldKey(t)) }); boxes.push([t, b]); return el('label', { class: 'check' }, b, el('span', {}, t)); })))));
    const dlg = el('dialog', { class: 'dialog dialog-wide' }, el('h2', {}, `${p.name}: bağlı konular`),
      el('p', { class: 'muted small' }, 'Alıntılarında geçen konular kendiliğinden bağlanır; burada bunlara ek olarak bağlamak istediklerini seç.'),
      body,
      el('div', { class: 'row-actions end' }, button('Vazgeç', { onClick: () => dlg.close() }),
        button('Kaydet', { variant: 'primary', icon: 'check', onClick: async () => { await setPersonTopics(p.name, boxes.filter(([, b]) => b.checked).map(([t]) => t)); dlg.close(); toast('Kaydedildi.'); refresh(); } })));
    dlg.addEventListener('close', () => dlg.remove()); document.body.append(dlg); dlg.showModal();
  };
  const menu = p => async () => {
    const v = await choiceDialog({ title: p.name, message: `${p.n} alıntı`, options: [
      { value: 'open', label: 'Şahsiyet sayfası', description: 'Alıntıları ve bağlı konuları' },
      { value: 'link', label: 'Konulara bağla' },
      { value: 'rename', label: 'Yeniden adlandır' },
      { value: 'merge', label: 'Başka şahsiyetle birleştir', description: 'Aynı kişinin farklı yazımları için' },
      { value: 'delete', label: 'Şahsiyeti kaldır', description: 'Alıntılar silinmez', danger: true },
    ] });
    if (!v) return;
    if (v === 'open') { location.hash = `#/arsiv?kisi=${encodeURIComponent(p.name)}`; return; }
    if (v === 'link') return linkTopics(p);
    let to = null;
    if (v === 'rename') { to = await askName('Yeniden adlandır', p.name, ''); if (!to?.trim() || to.trim() === p.name) return; }
    else if (v === 'merge') { to = await choiceDialog({ title: `“${p.name}” kime katılsın?`, options: list.filter(x => x !== p).map(x => ({ value: x.name, label: x.name, description: `${x.n} alıntı` })) }); if (!to) return; }
    else if (!await confirmDialog({ title: `“${p.name}” kaldırılsın mı?`, message: 'Şahsiyet alıntılardan ve listeden kaldırılır.', confirmLabel: 'Kaldır', danger: true })) return;
    const n = await editPerson(p.name, to);
    toast(n ? `${n} alıntı güncellendi.` : 'Kaydedildi.'); refresh();
  };
  const add = async () => {
    const name = await askName('Şahsiyet ekle', '', 'Ör. II. Abdülhamid, Fatih Sultan Mehmed, İmam Gazâlî');
    if (!name?.trim()) return;
    if (!await addPerson(name)) { toast('Bu şahsiyet zaten listede.'); return; }
    const p = allPersons().find(x => foldKey(x.name) === foldKey(cleanPerson(name)));
    if (p) linkTopics(p); else refresh();
  };
  return el('div', { class: 'topic-tree persons-tree' },
    list.length ? cats.map(c => el('details', { class: `topic-cat cat-${catTone(c)}`, open: true },
      el('summary', {}, el('span', { class: 'cat-dot' }), el('span', { class: 'topic-cat-name' }, c), el('span', { class: 'muted small' }, `${groups.get(c).length} şahsiyet`)),
      el('div', { class: 'topic-lines' }, groups.get(c).map(p => el('div', { class: 'topic-line person-line' },
        el('span', { class: 'p-avatar', 'aria-hidden': 'true' }, initials(p.name)),
        el('a', { href: `#/arsiv?kisi=${encodeURIComponent(p.name)}` }, el('span', { class: 'p-name' }, p.name),
          p.topics.length ? el('small', { class: 'muted person-sub' }, p.topics.slice(0, 3).map(x => x.t).join(' · ')) : null),
        el('span', { class: 'tag-line-count' }, String(p.n)),
        iconButton('more', `${p.name} için işlemler`, menu(p)))))))
      : el('p', { class: 'muted small' }, 'Henüz şahsiyet yok. Alıntı düzenlerken Şahsiyetler alanına yazabilir ya da buradan ekleyebilirsin.'),
    el('div', { class: 'row-actions' }, button('Şahsiyet ekle', { small: true, variant: 'ghost', icon: 'plus', onClick: add })));
}

/** Şahsiyet kartı için baş harfler: "II. Abdülhamid" → "A", "Hz. Bilal" → "B", "Adnan Menderes" → "AM" */
function initials(name) {
  const w = String(name).split(/\s+/).filter(x => !/^(hz|ii?i?|iv|vi*|[0-9]+)\.?$/i.test(x) && !/^[IVX]+\.$/.test(x));
  return (w.slice(0, 2).map(x => x.charAt(0).toLocaleUpperCase('tr')).join('') || '?');
}
