// Alıntılar sekmesinin ortak başlığı ve bölüm çubuğu: Liste · Konular · Şahsiyetler · Harita.
// Alıntılarla ilgili her şey bu dört bölümden açılır; ayrı "Bilgi Arşivim" ve "Konular" sayfaları yoktur.
import { el } from './utils.js';
import { state } from './store.js';
import { pageHeader, button } from './ui.js';

const SEGS = [['liste', '#/alintilar', 'Liste'], ['konu', '#/konular', 'Konular'], ['kisi', '#/sahsiyetler', 'Şahsiyetler'], ['harita', '#/harita', 'Harita']];

export function quotesHeader(active, { subtitle } = {}) {
  const n = state.highlights.length, b = new Set(state.highlights.map(h => h.bookId)).size;
  return [
    pageHeader('Alıntılar', { subtitle: subtitle ?? (n ? `${n} alıntı · ${b} kitap` : ''), actions: [button('Arşivine sor', { small: true, icon: 'send', href: '#/sor' })] }),
    el('nav', { class: 'q-seg', 'aria-label': 'Alıntılar bölümleri' }, SEGS.map(([k, href, label]) =>
      el('a', { href, class: 'q-seg-btn', 'aria-current': k === active ? 'page' : null }, label))),
  ];
}
