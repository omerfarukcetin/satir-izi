// PDF / yazdırma görünümü: bir kitabın ya da bir konunun, şahsiyetin, kategorinin, etiketin alıntıları
// sade, baskıya uygun bir sayfada. PDF, tarayıcının "PDF olarak kaydet" özelliğiyle alınır (ek servis yok).
// Adres: #/yazdir?kitap=<id> | konu=<ad> | kisi=<ad> | kategori=<ad> | etiket=<ad>
import { el, toast } from './utils.js';
import { state } from './store.js';
import { pageHeader, button, emptyState } from './ui.js';
import { foldKey } from './gemini.js';
import { hasTag } from './tags.js';
import { personsOf, findTopic } from './classify.js';

const KEY = 'si-print-opts';
const loadOpts = () => { try { return { notes: true, idea: false, meta: true, sort: 'sayfa', ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { notes: true, idea: false, meta: true, sort: 'sayfa' }; } };
const saveOpts = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* yok say */ } };
const embedded = (() => { try { return window.top !== window; } catch { return true; } })();
const pageNum = p => { const m = String(p || '').match(/\d+/); return m ? +m[0] : Infinity; };
const fmtDate = d => new Date(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });

/** Kapsam → { kind, title, sub, book?, items } */
function collect(params) {
  const H = state.highlights, k = v => foldKey(v);
  if (params.get('kitap')) {
    const book = state.books.find(b => b.id === params.get('kitap'));
    if (!book) return null;
    return { kind: 'Kitap', title: book.title, sub: book.author || '', book, items: H.filter(h => h.bookId === book.id) };
  }
  const [type, v] = ['konu', 'kisi', 'kategori', 'etiket'].map(t => [t, params.get(t)]).find(([, x]) => x) || [];
  if (!type) return null;
  const items = H.filter(h =>
    type === 'konu' ? (h.topics || []).some(t => k(t) === k(v))
    : type === 'kisi' ? personsOf(h).some(p => k(p) === k(v))
    : type === 'kategori' ? k(h.categories?.[0]) === k(v)
    : hasTag(h, v, 'comment'));
  const ft = type === 'konu' ? findTopic(v) : null;
  return { kind: { konu: 'Konu', kisi: 'Şahsiyet', kategori: 'Kategori', etiket: 'Etiket' }[type], title: type === 'etiket' ? '#' + v : (ft?.t || v), sub: ft ? ft.c : '', items };
}

/** Başka sayfalardan: PDF görünümüne git (Sefer içindeyse yeni sekmede; orada yazdırma yalnızca bu sayfayı alır) */
export function openPrint(query) {
  const hash = '#/yazdir?' + query;
  if (embedded) {
    const w = window.open(location.pathname.replace(/[^/]*$/, '') + hash + '&oto=1', '_blank');
    if (w) return;
  }
  location.hash = hash;
}

export function printView({ params } = {}) {
  const scope = collect(params || new URLSearchParams());
  document.body.classList.add('print-mode');
  const off = () => { if (!location.hash.startsWith('#/yazdir')) { document.body.classList.remove('print-mode'); removeEventListener('hashchange', off); } };
  addEventListener('hashchange', off);
  if (!scope) return el('section', {}, pageHeader('PDF', { back: '#/arsiv' }), emptyState('Yazdırılacak kitap ya da konu bulunamadı.'));

  const o = loadOpts();
  const doc = el('article', { class: 'print-doc' });
  const books = new Map(state.books.map(b => [b.id, b]));
  const draw = () => {
    const sorted = [...scope.items].sort(o.sort === 'tarih'
      ? (a, b) => String(a.createdAt).localeCompare(String(b.createdAt))
      : (a, b) => (scope.book ? 0 : (books.get(a.bookId)?.title || '').localeCompare(books.get(b.bookId)?.title || '', 'tr')) || pageNum(a.page) - pageNum(b.page) || String(a.createdAt).localeCompare(String(b.createdAt)));
    const quote = h => el('div', { class: 'pq' },
      el('blockquote', {}, h.text),
      el('div', { class: 'pq-meta' },
        h.page ? el('span', {}, `s. ${h.page}`) : null,
        !scope.book && o.sort === 'tarih' ? el('span', {}, books.get(h.bookId)?.title || '') : null,
        o.meta ? (() => { // konu PDF'inde başlıktaki konu her alıntıda tekrar edilmez; yalnızca yan konu görünür
          const ts = (h.topics || []).filter(t => scope.kind !== 'Konu' || foldKey(t) !== foldKey(scope.title));
          const cat = scope.kind === 'Konu' || (scope.kind === 'Kategori' && foldKey(h.categories?.[0]) === foldKey(scope.title)) ? '' : h.categories?.[0];
          const txt = [cat, ts.join(' · ')].filter(Boolean).join(' › ');
          return txt ? el('span', {}, txt) : null;
        })() : null,
        o.meta && personsOf(h).length ? el('span', {}, personsOf(h).join(', ')) : null),
      o.idea && h.idea ? el('p', { class: 'pq-idea' }, el('b', {}, 'Ana fikir: '), h.idea) : null,
      o.notes && h.comment ? el('p', { class: 'pq-note' }, el('b', {}, 'Notum: '), h.comment) : null);
    // Konu/şahsiyet PDF'inde sayfa sırasında alıntılar kitaplara göre gruplanır
    const body = [];
    if (!scope.book && o.sort !== 'tarih') {
      let last = null;
      for (const h of sorted) {
        if (h.bookId !== last) { last = h.bookId; const b = books.get(h.bookId); body.push(el('h2', { class: 'pd-book' }, b?.title || 'Kitap', b?.author ? el('small', {}, ' · ' + b.author) : null)); }
        body.push(quote(h));
      }
    } else body.push(...sorted.map(quote));
    const b = scope.book;
    doc.replaceChildren(
      el('header', { class: 'pd-head' + (b?.cover ? ' has-cover' : '') },
        b?.cover ? el('img', { class: 'pd-cover', src: b.cover, alt: '', referrerpolicy: 'no-referrer', onerror: e => e.target.remove() }) : null,
        el('div', {},
          el('p', { class: 'pd-kind' }, scope.kind + (scope.sub && !b ? ' · ' + scope.sub : '')),
          el('h1', {}, scope.title),
          b?.author ? el('p', { class: 'pd-sub' }, b.author) : null,
          el('p', { class: 'pd-info' }, `${scope.items.length} alıntı` + (b ? '' : ` · ${new Set(scope.items.map(h => h.bookId)).size} kitap`) + ` · ${fmtDate(Date.now())}`))),
      ...(body.length ? body : [el('p', {}, 'Alıntı yok.')]),
      el('footer', { class: 'pd-foot' }, 'Satır İzi'));
  };
  draw();

  const chk = (key, label) => { const i = el('input', { type: 'checkbox', checked: !!o[key] }); i.onchange = () => { o[key] = i.checked; saveOpts(o); draw(); }; return el('label', { class: 'check' }, i, el('span', {}, label)); };
  const sortSel = el('select', { 'aria-label': 'Sıralama' }, el('option', { value: 'sayfa' }, scope.book ? 'Sayfa sırası' : 'Kitap ve sayfa sırası'), el('option', { value: 'tarih' }, 'Eklenme tarihi'));
  sortSel.value = o.sort; sortSel.onchange = () => { o.sort = sortSel.value; saveOpts(o); draw(); };
  const print = () => {
    if (embedded) { openPrint(params.toString().replace(/&?oto=1/, '')); return; }
    try { window.print(); } catch { toast('Yazdırma açılamadı. Tarayıcı menüsünden “Paylaş › Yazdır”ı kullanabilirsin.'); }
  };
  const back = scope.book ? `#/kitap/${encodeURIComponent(scope.book.id)}` : '#/arsiv';
  if (params?.get('oto') === '1' && !embedded) setTimeout(print, 700); // Sefer'den yeni sekmede açıldıysa doğrudan

  return el('section', { class: 'print-page' },
    el('div', { class: 'print-tools' },
      pageHeader('PDF olarak al', { back, subtitle: `${scope.kind}: ${scope.title}` }),
      el('div', { class: 'card print-opts' },
        el('div', { class: 'print-checks' }, chk('notes', 'Notlarım'), chk('idea', 'Ana fikir'), chk('meta', 'Konu ve şahsiyet')),
        sortSel,
        button('PDF olarak kaydet / Yazdır', { variant: 'primary', icon: 'download', onClick: print }),
        el('p', { class: 'muted small' }, 'Açılan pencerede yazıcı olarak “PDF olarak kaydet”i seç.'))),
    doc);
}
