// Instagram ile çalışma: kart imzası (@hesap), hazır açıklama metni, "paylaşıldı" işareti ve paylaşım listesi.
// Paylaşımı kişi kendisi yapar (telefonun Paylaş menüsü → Instagram); uygulama Instagram'a kendiliğinden bir şey göndermez.
import { el, toast, copyText } from './utils.js';
import { icon } from './icons.js';
import { getSetting, setSetting } from './database.js';
import { state, bookById, patchHighlight } from './store.js';
import { button, emptyState, pageHeader } from './ui.js';
import { refresh } from './router.js';

const LS = { handle: 'satir-izi-ig-handle', tags: 'satir-izi-ig-tags' };
export const DEFAULT_TAGS = '#kitap #alıntı #okuma #kitapalıntıları';
const lsGet = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const lsSet = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* */ } };

/** "@birikisatircom", "instagram.com/birikisatircom/" → "birikisatircom" */
export const cleanHandle = v => String(v || '').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[/?#].*$/, '').replace(/^@+/, '').replace(/[^A-Za-z0-9._]/g, '').slice(0, 30);
export const igHandle = () => cleanHandle(lsGet(LS.handle));
export const igTags = () => { const v = lsGet(LS.tags); return v === '-' ? '' : (v || DEFAULT_TAGS); };

export async function saveIgSettings({ handle, tags }) {
  const h = cleanHandle(handle), t = String(tags ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
  lsSet(LS.handle, h); lsSet(LS.tags, t === DEFAULT_TAGS ? '' : (t || '-'));
  await setSetting('igHandle', h);
  await setSetting('igTags', t === DEFAULT_TAGS ? '' : (t || '-'));
}
/** Eşitlenen ayarları açılışta yerel önbelleğe alır (kart çizimi eşzamanlı okur) */
export async function loadIgSettings() {
  const [h, t] = await Promise.all([getSetting('igHandle', null), getSetting('igTags', null)]).catch(() => [null, null]);
  if (typeof h === 'string') lsSet(LS.handle, cleanHandle(h));
  if (typeof t === 'string') lsSet(LS.tags, t);
}

/** Konu adından etiket: "Osmanlı Devleti" → "#osmanlıdevleti" */
const tagOf = s => { const t = String(s || '').toLocaleLowerCase('tr').replace(/[^a-zçğıöşüâîû0-9]/g, ''); return t.length >= 3 && t.length <= 40 ? '#' + t : ''; };

/** Instagram açıklaması: alıntı, kaynak, konu etiketleri ve sabit etiketler (en çok 2200 karakter, 30 etiket) */
export function captionFor(h) {
  const b = bookById(h.bookId) || {};
  const src = [b.author, b.title].filter(Boolean).join(', ') + (h.page ? ` (s. ${h.page})` : '');
  const persons = (h.tags || []).filter(t => /^ki[şs]i\//i.test(t)).map(t => t.replace(/^ki[şs]i\//i, ''));
  const tags = [...new Set([...(h.topics || []), ...persons, b.author].map(tagOf).filter(Boolean).concat(igTags().split(/\s+/).filter(t => /^#\S+$/.test(t))))].slice(0, 30);
  const head = `“${h.text.trim()}”`, tail = [src ? `— ${src}` : '', tags.join(' ')].filter(Boolean).join('\n\n');
  const room = 2200 - tail.length - 4;
  return (head.length > room ? head.slice(0, Math.max(0, room - 2)) + '…”' : head) + (tail ? '\n\n' + tail : '');
}
export const copyCaption = async text => copyText(text);

// ---- paylaşıldı işareti ve paylaşım listesi
export const isShared = h => !!h.sharedAt;
export const isQueued = h => !!h.queuedAt;
export const queue = () => state.highlights.filter(isQueued).sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));

export async function setShared(id, on = true) {
  const h = state.highlights.find(x => x.id === id); if (!h) return null;
  return patchHighlight(id, { sharedAt: on ? new Date().toISOString() : '', queuedAt: on ? '' : h.queuedAt });
}
export async function setQueued(id, on = true) {
  return patchHighlight(id, { queuedAt: on ? new Date().toISOString() : '' });
}
/** Kart paylaşıldıktan sonra: işaretle, listeden çıkar; geri alınabilir */
export async function afterShared(h) {
  const prev = { sharedAt: h.sharedAt || '', queuedAt: h.queuedAt || '' };
  await setShared(h.id, true);
  toast('Paylaşıldı olarak işaretlendi.', { action: async () => { await patchHighlight(h.id, prev); refresh(); }, actionLabel: 'Geri al', duration: 8000 });
  refresh();
}

/** Paylaşım listesi sayfası (#/paylasim) */
export function shareQueueView() {
  const q = queue();
  const shared = state.highlights.filter(isShared).sort((a, b) => b.sharedAt.localeCompare(a.sharedAt));
  const open = async h => { const { openShareDialog } = await import('./share.js'); openShareDialog(h); };
  const row = (h, i) => {
    const b = bookById(h.bookId);
    return el('li', { class: 'sq-item' },
      el('span', { class: 'sq-n' }, String(i + 1)),
      el('div', { class: 'sq-body' },
        el('p', { class: 'sq-text' }, h.text.length > 220 ? h.text.slice(0, 220) + '…' : h.text),
        el('span', { class: 'muted small' }, [b?.title, b?.author].filter(Boolean).join(' · '))),
      el('div', { class: 'sq-acts' },
        button('Hazırla', { small: true, variant: i ? 'ghost' : 'primary', icon: 'share', onClick: () => open(h) }),
        el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Listeden çıkar', title: 'Listeden çıkar', onclick: async () => { await setQueued(h.id, false); toast('Listeden çıkarıldı.'); refresh(); } }, icon('x', { size: 18 }))));
  };
  const handle = igHandle();
  return el('section', { class: 'share-queue' },
    pageHeader('Paylaşım listesi', { back: '#/alintilar', subtitle: handle ? `@${handle} için sıradaki alıntılar` : 'Instagram’da paylaşacağın alıntılar' }),
    q.length
      ? el('div', { class: 'card sq-next' },
        el('p', { class: 'muted small' }, 'Sıradaki alıntıyı hazırla: kartı seç, Paylaş’a dokun, Instagram’ı seç. Açıklama panoya kopyalanır; Instagram’da açıklama alanına yapıştır. Paylaşınca alıntı listeden çıkar ve “paylaşıldı” olarak işaretlenir.'),
        el('ol', { class: 'sq-list' }, ...q.map(row)))
      : emptyState('Paylaşım listen boş. Bir alıntının ⋯ menüsünden “Paylaşım listesine ekle”yi seç; sıraya girer.', button('Alıntılara git', { href: '#/alintilar', variant: 'primary' })),
    shared.length ? el('details', { class: 'card sq-done' },
      el('summary', {}, `Paylaşılanlar (${shared.length})`),
      el('ul', { class: 'sq-list' }, ...shared.slice(0, 50).map(h => el('li', { class: 'sq-item' },
        el('div', { class: 'sq-body' }, el('p', { class: 'sq-text' }, h.text.length > 140 ? h.text.slice(0, 140) + '…' : h.text),
          el('span', { class: 'muted small' }, new Date(h.sharedAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }))),
        el('div', { class: 'sq-acts' }, button('İşareti kaldır', { small: true, variant: 'ghost', onClick: async () => { await setShared(h.id, false); refresh(); } })))))) : null);
}
