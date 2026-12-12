// PDF / yazdırma görünümü: bir kitabın ya da bir konunun, şahsiyetin, kategorinin, etiketin alıntıları
// sade, baskıya uygun bir sayfada. PDF, tarayıcının "PDF olarak kaydet" özelliğiyle alınır (ek servis yok).
// Adres: #/yazdir?kitap=<id> | konu=<ad> | kisi=<ad> | kategori=<ad> | etiket=<ad>
import { el, toast, appName } from './utils.js';
import { state } from './store.js';
import { pageHeader, button, emptyState } from './ui.js';
import { foldKey } from './gemini.js';
import { hasTag } from './tags.js';
import { personsOf, findTopic } from './classify.js';
import { periodDigest, hasApiKey } from './gemini.js';
import { inlineTags } from './links.js';

const KEY = 'si-print-opts';
const DEF = { notes: true, idea: false, meta: true, sort: 'sayfa', sum: true, rel: true };
const loadOpts = () => { try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEF }; } };
// Yapay zekâ özetleri kapsam başına saklanır (alıntılar değişince "güncel değil" uyarısı)
const SUM_KEY = 'si-print-sum';
const sums = () => { try { return JSON.parse(localStorage.getItem(SUM_KEY) || '{}'); } catch { return {}; } };
const sigOf = items => items.map(h => h.id + ':' + (h.updatedAt || '')).sort().join('|').length + ':' + items.length;
const STATUS = { okunuyor: 'Okuyorum', okunacak: 'Okuyacağım', tamamlandi: 'Okudum', yarim: 'Yarım' };

/** Kütüphanedeki ilgili kitaplar (yapay zekâsız): ortak konu (2), şahsiyet (2), kategori (1) puanı */
function relatedBooks(scope) {
  const k = foldKey, inScope = new Set(scope.items.map(h => h.bookId));
  const topics = new Map(), persons = new Map(), cats = new Map();
  const bump = (m, v) => v && m.set(k(v), { v, n: (m.get(k(v))?.n || 0) + 1 });
  for (const h of scope.items) { (h.topics || []).forEach(t => bump(topics, t)); personsOf(h).forEach(p => bump(persons, p)); bump(cats, h.categories?.[0]); }
  if (scope.kind === 'Konu') topics.delete(k(scope.title));
  if (scope.kind === 'Şahsiyet') persons.delete(k(scope.title));
  const score = new Map();
  for (const h of state.highlights) {
    if (scope.book ? h.bookId === scope.book.id : inScope.has(h.bookId)) continue;
    const e = score.get(h.bookId) || { s: 0, t: new Set(), p: new Set() };
    for (const t of h.topics || []) if (topics.has(k(t)) || (scope.kind === 'Konu' && k(t) === k(scope.title))) { e.s += 2; e.t.add(t); }
    for (const p of personsOf(h)) if (persons.has(k(p)) || (scope.kind === 'Şahsiyet' && k(p) === k(scope.title))) { e.s += 2; e.p.add(p); }
    if (cats.has(k(h.categories?.[0]))) e.s += 1;
    score.set(h.bookId, e);
  }
  const books = [...score].filter(([, e]) => e.s >= 2).map(([id, e]) => ({ b: state.books.find(x => x.id === id), ...e })).filter(x => x.b)
    .sort((a, b) => b.s - a.s).slice(0, 6);
  // Konu/şahsiyet PDF'inde ilgili konular da (aynı alıntılarda geçenler)
  const relTopics = scope.book ? [] : [...topics.values()].sort((a, b) => b.n - a.n).slice(0, 8).map(x => x.v);
  const relPersons = scope.book ? [] : [...persons.values()].sort((a, b) => b.n - a.n).slice(0, 8).map(x => x.v);
  return { books, relTopics, relPersons };
}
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
  if (!scope) return el('section', {}, pageHeader('PDF', { back: '#/konular' }), emptyState('Yazdırılacak kitap ya da konu bulunamadı.'));

  const o = loadOpts();
  const scopeKey = [...(params || new URLSearchParams())].filter(([k]) => k !== 'oto').map(([k, v]) => k + '=' + v).join('&');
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
    // Özet: kitap raporu varsa ondan; yoksa bu PDF için oluşturulan (yalnızca alıntılarından) özet
    const rep = b?.report?.data, mine = sums()[scopeKey];
    const summary = !o.sum ? null : rep?.summary ? el('section', { class: 'pd-sum' }, el('h2', {}, 'Özet'),
        ...rep.summary.split(/\n+/).filter(Boolean).map(t => el('p', {}, t)),
        rep.themes?.length ? el('div', { class: 'pd-themes' }, el('b', {}, 'Temalar: '), rep.themes.map(t => t.title).join(' · ')) : null,
        el('p', { class: 'pd-note' }, 'Kitap raporundan; alıntılarına ve notlarına dayanır.'))
      : mine ? el('section', { class: 'pd-sum' }, el('h2', {}, 'Özet'),
        ...mine.overview.map(t => el('p', {}, t)),
        ...(mine.books || []).filter(x => !b).map(x => el('p', {}, el('b', {}, (books.get(x.bookId)?.title || '') + ': '), x.text)),
        mine.themes?.length ? el('div', { class: 'pd-themes' }, el('b', {}, 'Temalar: '), mine.themes.join(' · ')) : null,
        el('p', { class: 'pd-note' }, 'Yalnızca bu alıntılardan, yapay zekâyla hazırlandı' + (mine.sig !== sigOf(scope.items) ? ' (alıntılar o zamandan beri değişti).' : '.')))
      : null;
    const rel = o.rel ? relatedBooks(scope) : null;
    const related = rel && (rel.books.length || rel.relTopics.length || rel.relPersons.length) ? el('section', { class: 'pd-rel' },
      el('h2', {}, scope.book ? 'Kütüphanendeki ilgili kitaplar' : 'İlgili'),
      rel.books.length ? el('ul', {}, rel.books.map(x => el('li', {}, el('b', {}, x.b.title), x.b.author ? ' · ' + x.b.author : '',
        el('span', { class: 'pd-st' }, ` (${STATUS[x.b.status] || ''})`),
        el('br'), el('small', {}, [x.t.size ? 'Ortak konular: ' + [...x.t].slice(0, 3).join(', ') : '', x.p.size ? 'Şahsiyetler: ' + [...x.p].slice(0, 3).join(', ') : ''].filter(Boolean).join(' · ') || 'Aynı kategoride')))) : null,
      !scope.book && rel.books.length ? el('p', { class: 'pd-note' }, 'Üstteki kitaplar bu kapsamda alıntısı olmayan, ama ortak konu ya da şahsiyeti olan kitaplarındır.') : null,
      rel.relTopics.length ? el('p', {}, el('b', {}, 'İlgili konular: '), rel.relTopics.join(' · ')) : null,
      rel.relPersons.length ? el('p', {}, el('b', {}, 'İlgili şahsiyetler: '), rel.relPersons.join(' · ')) : null) : null;
    doc.replaceChildren(...[
      el('header', { class: 'pd-head' + (b?.cover ? ' has-cover' : '') },
        b?.cover ? el('img', { class: 'pd-cover', src: b.cover, alt: '', referrerpolicy: 'no-referrer', onerror: e => e.target.remove() }) : null,
        el('div', {},
          el('p', { class: 'pd-kind' }, scope.kind + (scope.sub && !b ? ' · ' + scope.sub : '')),
          el('h1', {}, scope.title),
          b?.author ? el('p', { class: 'pd-sub' }, b.author) : null,
          el('p', { class: 'pd-info' }, `${scope.items.length} alıntı` + (b ? '' : ` · ${new Set(scope.items.map(h => h.bookId)).size} kitap`) + ` · ${fmtDate(Date.now())}`))),
      summary,
      ...(body.length ? body : [el('p', {}, 'Alıntı yok.')]),
      related,
      el('footer', { class: 'pd-foot' }, appName())].filter(Boolean)); // boş bölümler "null" yazısı olmasın
  };
  draw();

  const chk = (key, label) => { const i = el('input', { type: 'checkbox', checked: !!o[key] }); i.onchange = () => { o[key] = i.checked; saveOpts(o); draw(); }; return el('label', { class: 'check' }, i, el('span', {}, label)); };
  const sortSel = el('select', { 'aria-label': 'Sıralama' }, el('option', { value: 'sayfa' }, scope.book ? 'Sayfa sırası' : 'Kitap ve sayfa sırası'), el('option', { value: 'tarih' }, 'Eklenme tarihi'));
  sortSel.value = o.sort; sortSel.onchange = () => { o.sort = sortSel.value; saveOpts(o); draw(); };
  const print = () => {
    if (embedded) { openPrint(params.toString().replace(/&?oto=1/, '')); return; }
    try { window.print(); } catch { toast('Yazdırma açılamadı. Tarayıcı menüsünden “Paylaş › Yazdır”ı kullanabilirsin.'); }
  };
  // Özet yoksa (kitap raporu da yoksa) isteğe bağlı oluşturma; kendiliğinden yapay zekâ çağrısı yapılmaz
  const sumBox = el('div', { class: 'print-sum' });
  const drawSumBox = () => {
    const has = scope.book?.report?.data?.summary, mine = sums()[scopeKey];
    if (has) { sumBox.replaceChildren(); return; }
    if (scope.items.length < 2) { sumBox.replaceChildren(el('p', { class: 'muted small' }, 'Özet için en az 2 alıntı gerekir.')); return; }
    const go = button(mine ? 'Özeti yenile' : 'Özet oluştur (yapay zekâ)', { small: true, variant: mine ? 'ghost' : 'secondary', icon: 'scan', onClick: async () => {
      if (!hasApiKey()) { toast('Özet için Ayarlar’da Gemini anahtarı gerekli.'); return; }
      go.disabled = true; go.textContent = 'Özet hazırlanıyor…';
      try {
        const items = scope.items.map(h => ({ id: h.id, kind: 'highlight', bookId: h.bookId, page: h.page, text: h.text, note: h.comment || '', tags: [...(h.topics || []), ...inlineTags(h.comment)] }));
        const bks = [...new Set(scope.items.map(h => h.bookId))].map(id => books.get(id)).filter(Boolean).map(x => ({ id: x.id, title: x.title, author: x.author || '' }));
        const r = await periodDigest({ label: `${scope.kind}: ${scope.title}`, type: 'kapsam', items, books: bks });
        if (!r.overview.length) throw new Error('Doğrulanabilir bir özet gelmedi.');
        const all = sums(); all[scopeKey] = { at: Date.now(), sig: sigOf(scope.items), overview: r.overview.map(x => x.text), books: r.books.map(x => ({ bookId: x.bookId, text: x.text })), themes: r.themes.map(t => t.title) };
        try { localStorage.setItem(SUM_KEY, JSON.stringify(all)); } catch { /* yer yok */ }
        o.sum = true; saveOpts(o); draw(); drawSumBox();
      } catch (e) { go.disabled = false; go.textContent = 'Yeniden dene'; toast('Özet hazırlanamadı: ' + (e.full || e.message)); }
    } });
    sumBox.replaceChildren(go, el('p', { class: 'muted small' }, scope.book ? 'Kitabın raporu yok. Yalnızca bu alıntılardan kısa, tarafsız bir özet hazırlanır.' : 'Yalnızca bu alıntılardan kısa, tarafsız bir özet hazırlanır.'));
  };
  drawSumBox();
  const back = scope.book ? `#/kitap/${encodeURIComponent(scope.book.id)}` : '#/konular';
  if (params?.get('oto') === '1' && !embedded) setTimeout(print, 700); // Sefer'den yeni sekmede açıldıysa doğrudan

  return el('section', { class: 'print-page' },
    el('div', { class: 'print-tools' },
      // Sefer'den ayrı sekmede açıldıysa: Geri yerine Kapat (sekmeyi kapatır, Sefer'e dönülür)
      params?.get('oto') === '1' && !embedded
        ? pageHeader('PDF olarak al', { subtitle: `${scope.kind}: ${scope.title}`, actions: [button('Kapat', { small: true, variant: 'ghost', icon: 'x', onClick: () => { window.close(); setTimeout(() => { location.hash = back; }, 300); } })] })
        : pageHeader('PDF olarak al', { back, subtitle: `${scope.kind}: ${scope.title}` }),
      el('div', { class: 'card print-opts' },
        el('div', { class: 'print-checks' }, chk('sum', 'Özet'), chk('rel', 'İlgili kitaplar'), chk('notes', 'Notlarım'), chk('idea', 'Ana fikir'), chk('meta', 'Konu ve şahsiyet')),
        sumBox,
        sortSel,
        button('PDF olarak kaydet / Yazdır', { variant: 'primary', icon: 'download', onClick: print }),
        el('p', { class: 'muted small' }, 'Açılan pencerede yazıcı olarak “PDF olarak kaydet”i seç.'))),
    doc);
}
