// Uygulama girişi: kabuk, navigasyon, yönlendirme, Service Worker ve başlatma.
import { addArticle } from './articles.js';
import { shareQueueView, loadIgSettings } from './instagram.js';
import { $, el, toast, choiceDialog, appName, setAppNameLocal, DEFAULT_APP_NAME } from './utils.js';
import { icon } from './icons.js';
import { openDB, onUpgradeBlocked, requestPersistence, getSetting, setSetting, notifyLocalChange } from './database.js';
import { loadState, state } from './store.js';
import * as router from './router.js';
import { homeView } from './home.js';
import { booksView, bookDetailView, openBookForm, addBooksMenu } from './books.js';
import { highlightsView, openHighlightEditor } from './highlights.js';
import { reviewView } from './review.js';
import { batchView } from './batch.js';
import { statsView } from './stats.js';
import { tagsView, personsView } from './tags.js';
import { analyzeBacklog, loadCategories } from './classify.js';
import { archiveView, quoteView } from './archive.js';
import { askView } from './ask.js';
import { graphView } from './graph.js';
import { digestsView, digestView, autoDigests } from './digest.js';
import { recoverJobs } from './batch-runner.js';
import { scanView } from './scan.js';
import { settingsView, applyAppearance } from './settings.js';
import { initSync, onSyncChange, onRemoteApplied, syncNow } from './sync.js';
import { printView } from './print.js';
import { watchView } from './watch.js';
import { wireSync } from './account.js';

// Sefer içinde (iframe) açıldıysa gömülü düzen
export const EMBEDDED = new URLSearchParams(location.search).get('embed') === 'sefer' || window.top !== window.self;
if (EMBEDDED) document.documentElement.classList.add('embedded');
// Sefer kendi menüsünde Satır İzi bölümlerini gösteriyorsa (nav=sefer) buradaki menü gizlenir; etkin bölüm Sefer'e bildirilir
export const SEFER_NAV = EMBEDDED && new URLSearchParams(location.search).get('nav') === 'sefer';
if (SEFER_NAV) document.documentElement.classList.add('sefer-nav');
// Sefer içinde "Okuyorum" kitabına dokununca sayfa girişi Sefer'in kitap ekranında açılır (tek yerden giriş)
if (SEFER_NAV) document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#/kitap/"]'); if (!a) return;
  const id = decodeURIComponent(a.getAttribute('href').slice(8));
  const b = (state.books || []).find(x => x.id === id);
  if (!b || b.status !== 'okunuyor' || b.type === 'makale') return;
  e.preventDefault(); e.stopPropagation();
  try { window.parent.postMessage({ type: 'si-openbook', id }, location.origin); } catch { location.hash = `#/kitap/${encodeURIComponent(id)}`; }
}, true);

// Görünen ad eşitlenen ayardan alınır (başka cihazda değiştirildiyse burada da değişir)
async function syncAppName() {
  await loadIgSettings();
  const v = await getSetting('appName', null).catch(() => null);
  if (typeof v === 'string') setAppNameLocal(v || DEFAULT_APP_NAME); else document.title = appName();
  document.querySelectorAll('.nav-brand-name').forEach(e => { e.textContent = appName(); });
}

const NAV = [
  { key: 'home', href: '#/', label: 'Ana Sayfa', short: 'Ana', icon: 'home' },
  { key: 'books', href: '#/kitaplar', label: 'Kitaplarım', short: 'Kitaplar', icon: 'books' },
  { key: 'highlights', href: '#/alintilar', label: 'Alıntılar', icon: 'quote' },
  { key: 'watch', href: '#/izlediklerim', label: 'İzlediklerim', short: 'İzlenen', icon: 'film' },
  { key: 'settings', href: '#/ayarlar', label: 'Ayarlar', icon: 'settings' },
];

// Tek "Ekle" düğmesi (Tara sekmesinin yerine): fotoğraftan, elle, toplu, yeni kitap
const FAB_HIDE = new Set(['tara', 'toplu', 'onay', 'yazdir', 'ayarlar', 'sor', 'harita', 'izlediklerim']);
async function pickBook(title) {
  const order = { okunuyor: 0, okunacak: 1, yarim: 2, tamamlandi: 3 };
  const books = [...state.books].sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || String(b.updatedAt).localeCompare(String(a.updatedAt)));
  const v = await choiceDialog({ title, options: [
    ...books.slice(0, 30).map(b => ({ value: b.id, label: b.title, description: [b.author, b.status === 'okunuyor' ? 'Okuyorum' : ''].filter(Boolean).join(' · ') })),
    { value: '__new', label: '+ Yeni kitap ekle' },
  ] });
  if (v === '__new') { const b = await openBookForm(); return b?.id || null; }
  return v || null;
}
async function addMenu() {
  const v = await choiceDialog({ title: 'Ekle', options: [
    { value: 'scan', label: 'Fotoğraftan alıntı', description: 'Altını çizdiğin sayfanın fotoğrafını çek' },
    { value: 'manual', label: 'Elle alıntı yaz', description: 'Metni kendin yaz' },
    { value: 'batch', label: 'Toplu tara', description: 'Birden çok sayfanın fotoğrafı' },
    { value: 'book', label: 'Kitap ekle', description: 'Yeni, daha önce okunmuş ya da toplu' },
    { value: 'article', label: 'Makale ekle', description: 'Okuduğun bir makale ya da yazı; alıntılarını yapıştırırsın' },
  ] });
  if (!v) return;
  if (v === 'scan') { location.hash = '#/tara'; return; }
  if (v === 'book') { await addBooksMenu(); return; }
  if (v === 'article') { await addArticle(); return; }
  const id = await pickBook(v === 'batch' ? 'Hangi kitap için toplu tarama?' : 'Hangi kitaptan?');
  if (!id) return;
  if (v === 'batch') location.hash = `#/toplu?kitap=${encodeURIComponent(id)}`;
  else { const r = await openHighlightEditor({ bookId: id }); if (r) router.refresh(); }
}
// Sefer menüsündeki "Ekle" bu menüyü açar (Sefer içindeyken yüzen + düğmesi yok)
addEventListener('message', e => { if (e.origin !== location.origin) return; if (e.data?.type === 'si-add') addMenu(); if (e.data?.type === 'si-sync') syncNow().catch(() => {}); });
function buildFab() {
  if (SEFER_NAV) return;
  const b = el('button', { type: 'button', class: 'fab', 'aria-label': 'Ekle', title: 'Ekle', onclick: addMenu }, icon('plus', { size: 26 }));
  document.body.append(b);
  const sync = () => { const r = (location.hash.replace(/^#\/?/, '').split(/[/?]/)[0]) || ''; b.hidden = FAB_HIDE.has(r) || !!document.querySelector('dialog[open]'); };
  addEventListener('hashchange', sync); sync();
}

function buildNav() {
  const links = NAV.map(n => el('a', { class: `nav-link${n.primary ? ' nav-primary' : ''}`, href: n.href, dataset: { key: n.key } },
    el('span', { class: 'nav-icon' }, icon(n.icon, { size: 22 })), el('span', { class: 'nav-label' }, EMBEDDED && n.short ? n.short : n.label)));
  $('#nav').replaceChildren(...[
    el('a', { class: 'nav-brand', href: '#/' }, el('img', { src: 'assets/icons/icon-192.png', alt: '', width: 36, height: 36 }), el('span', { class: 'nav-brand-name' }, appName())),
    el('div', { class: 'nav-links' }, links),
    EMBEDDED ? null : el('a', { class: 'nav-extra', href: '../sefer/', title: 'Sefer — günlük takip' }, el('span', { class: 'nav-icon' }, icon('chevron', { size: 18 })), el('span', {}, 'Sefer’e geç')),
  ].filter(Boolean));
}

function markNav(key) {
  for (const a of document.querySelectorAll('.nav-link')) {
    if (a.dataset.key === key) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  if (SEFER_NAV) { try { window.parent.postMessage({ type: 'si-nav', key }, location.origin); } catch { /* yok */ } }
}

function updateOnline() {
  document.body.classList.toggle('offline', !navigator.onLine);
  $('#offline-banner').hidden = navigator.onLine;
}

// ---- Service Worker ve güncelleme bildirimi ----
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  // Yalnızca kullanıcı "Güncelle" dediğinde yenile (ilk kurulumdaki controllerchange sayfayı yenilememeli)
  let updateRequested = false, reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (updateRequested && !reloading) { reloading = true; location.reload(); }
  });
  navigator.serviceWorker.register('./sw.js').then(reg => {
    const prompt = worker => toast('Uygulamanın yeni sürümü hazır.', {
      actionLabel: 'Güncelle', duration: 0,
      action: () => { updateRequested = true; worker.postMessage({ type: 'SKIP_WAITING' }); },
    });
    if (reg.waiting && navigator.serviceWorker.controller) prompt(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) prompt(w);
      });
    });
    // Uygulama uzun süre açık kalırsa güncellemeyi ara sıra kontrol et
    setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
  }).catch(err => console.warn('Service Worker kaydedilemedi:', err));
}

async function init() {
  buildNav();
  buildFab();
  updateOnline();
  window.addEventListener('online', () => { updateOnline(); router.refresh(); });
  window.addEventListener('offline', () => { updateOnline(); router.refresh(); });

  onUpgradeBlocked(() => toast('Güncelleme için uygulamanın açık olan diğer sekmelerini kapatın.', { duration: 0 }));

  try {
    await openDB();
    await applyAppearance();
    await loadState();
    await syncAppName();
  } catch (e) {
    console.error(e);
    $('#view').replaceChildren(el('div', { class: 'callout callout-error' }, icon('alert'),
      el('div', {}, el('strong', {}, 'Veritabanı açılamadı.'),
        el('p', {}, 'Tarayıcın gizli modda olabilir veya depolama izni kapalı olabilir. Verilerin silinmedi; normal pencerede tekrar dene.'),
        el('p', { class: 'muted small' }, String(e?.message || e)))));
    return;
  }

  const migrated = await getSetting('migratedFromV1Count', null);
  if (migrated && !(await getSetting('migrationNoticeShown', false))) {
    await setSetting('migrationNoticeShown', true);
    toast(`Uygulama güncellendi. ${migrated.books} kitap ve ${migrated.highlights} alıntın yeni yapıya taşındı.`, { duration: 9000 });
  }

  // Sefer içinde Özet yok: Kütüphane doğrudan Kitaplarım ile açılır (Özet, Kitaplarım ile aynı bilgileri gösteriyordu)
  router.register('', SEFER_NAV ? booksView : homeView, SEFER_NAV ? 'books' : 'home');
  router.register('kitaplar', booksView, 'books');
  router.register('kitap', bookDetailView, 'books');
  router.register('tara', scanView, 'books');
  router.register('onay', reviewView, 'books');
  router.register('toplu', batchView, 'books');
  router.register('istatistik', statsView, 'books');
  router.register('etiketler', tagsView, 'highlights');
  router.register('arsiv', archiveView, 'highlights');
  router.register('konular', archiveView, 'highlights');
  router.register('sahsiyetler', personsView, 'highlights');
  router.register('alinti', quoteView, 'highlights');
  router.register('sor', askView, 'highlights');
  router.register('harita', graphView, 'highlights');
  router.register('yazdir', printView, 'highlights');
  router.register('ozetler', digestsView, 'home');
  router.register('ozet', digestView, 'home');
  router.register('alintilar', highlightsView, 'highlights');
  router.register('paylasim', shareQueueView, 'highlights');
  router.register('izlediklerim', watchView, 'watch');
  router.register('ayarlar', settingsView, 'settings');
  router.setup($('#view'), markNav);
  await router.refresh({ keepScroll: false });
  // Sefer'e: ilk ekran hazır (iskelet görünüm kalkar)
  if (SEFER_NAV) requestAnimationFrame(() => { try { window.parent.postMessage({ type: 'si-ready' }, location.origin); } catch { /* yok */ } });
  // İlk ekran çizildikten sonra: yarım kalan tarama işlerini toparla (açılışı bekletmez)
  setTimeout(() => recoverJobs().catch(e => console.warn(e)), 400);

  // Hesap ve eşitleme (giriş yapılmamışsa yalnızca yerel çalışır)
  wireSync();
  onRemoteApplied(async () => { await syncAppName(); await applyAppearance(); await loadCategories().catch(() => {}); router.refresh(); });
  let lastSyncState = '';
  onSyncChange(st => {
    const route = router.parse().parts[0] || '';
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
    const relevant = route === 'ayarlar' || (route === '' && st.state !== lastSyncState && st.state !== 'syncing');
    lastSyncState = st.state;
    if (relevant && !typing && !document.querySelector('dialog[open]')) router.refresh();
  });
  // Eşitleme ilk ekrandan sonra başlar; Sefer içindeyken biraz daha geç (Sefer'in ekranı takılmasın)
  const idle = fn => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 2500 }) : setTimeout(fn, 600));
  setTimeout(() => idle(() => initSync().catch(e => console.warn('Eşitleme başlatılamadı', e))), EMBEDDED ? 1200 : 200);
  // Hafta/ay bittiyse özeti hazırla (açılıştan biraz sonra; ekranı bekletmez)
  setTimeout(() => autoDigests().catch(e => console.warn('Özet', e)), 6000);
  // Etiketsiz kalmış alıntılar arka planda etiketlenir (açılışı bekletmez)
  setTimeout(() => { try { analyzeBacklog(); } catch (e) { console.warn(e); } }, 9000);

  // Sefer köprüsü veritabanına yazdığında (ör. sayfa ilerlemesi) yeniden yükle ve eşitle
  window.addEventListener('storage', async e => {
    if (e.key !== 'satir-izi-external-change') return;
    await loadState();
    notifyLocalChange();
    if (!document.querySelector('dialog[open]')) router.refresh();
  });

  // Veri yazıldıktan sonra kalıcı depolama iste (Chrome kurulu PWA'da sessizce verir)
  requestPersistence();
  registerSW();
}

init();
