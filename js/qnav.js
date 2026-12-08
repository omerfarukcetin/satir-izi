// Alıntılar sekmesinin ortak başlığı ve bölüm çubuğu: Liste · Konular · Şahsiyetler · Harita.
// Alıntılarla ilgili her şey bu dört bölümden açılır; ayrı "Bilgi Arşivim" ve "Konular" sayfaları yoktur.
import { el } from './utils.js';
import { state } from './store.js';
import { pageHeader, button } from './ui.js';

const SEGS = [['liste', '#/alintilar', 'Liste'], ['konu', '#/konular', 'Konular'], ['kisi', '#/sahsiyetler', 'Şahsiyetler'], ['harita', '#/harita', 'Harita']];

export function quotesHeader(active, { extra = [] } = {}) {
  // Dört bölümde birebir aynı başlık ve çubuk: aynı alt başlık, aynı kalıp (sayfa aralıkları etkilemesin diye tek blok)
  const n = state.highlights.length, b = new Set(state.highlights.map(h => h.bookId)).size;
  return [el('div', { class: 'q-head' },
    pageHeader('Alıntılar', { subtitle: n ? `${n} alıntı · ${b} kitap` : 'Henüz alıntı yok', actions: [button('Arşivine sor', { small: true, icon: 'send', href: '#/sor?kapsam=tum' }), ...extra] }),
    el('nav', { class: 'q-seg', 'aria-label': 'Alıntılar bölümleri' }, SEGS.map(([k, href, label]) =>
      el('a', { href, class: 'q-seg-btn', 'aria-current': k === active ? 'page' : null }, label))))];
}
