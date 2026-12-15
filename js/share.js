// Alıntı kartı: alıntıyı kitap adı ve yazarla birlikte paylaşılabilir bir görsele çevirir (canvas, çevrimdışı çalışır).
// Seçenekler: biçim, düzen, renk paleti, arka plan türü (degrade/düz/desen/kitap kapağı/kendi fotoğrafın), özel renkler,
// yazı tipi, yazı boyutu, hizalama (sola/ortaya/sağa/iki yana) ve kartta görünecek bilgiler.
import { fixRecordedVideo } from './mp4fix.js';
import { el, toast, download, slugify, appName } from './utils.js';
import { icon } from './icons.js';
import { bookById } from './store.js';
import { button } from './ui.js';
import { igHandle, captionFor, copyCaption, afterShared } from './instagram.js';
import { hasAlpha, cleanCoverEdges } from './scanner.js';
import { speakText, TTS_VOICES, TTS_STYLES, hasApiKey, reelHints } from './gemini.js';
import { REEL_STYLES, REEL_THEMES, reelTheme, isReel, buildReel, playReel } from './reels.js';
import { openPublishDialog } from './publish.js';

export const FORMATS = [
  { id: 'post', label: 'Gönderi 4:5', w: 1080, h: 1350 },
  { id: 'story', label: 'Hikâye 9:16', w: 1080, h: 1920 },
  { id: 'square', label: 'Kare', w: 1080, h: 1080 },
  { id: 'wide', label: 'Yatay 16:9', w: 1600, h: 900 },
];
// Renk paletleri: iki zemin rengi (degrade), yazı, soluk yazı, vurgu
export const THEMES = [
  { id: 'gece', label: 'Gece', bg: '#13294b', bg2: '#1a3561', ink: '#f7f3ea', soft: '#a9b8d3', accent: '#e8b03c' },
  { id: 'gunduz', label: 'Gündüz', bg: '#eef2f8', bg2: '#ffffff', ink: '#15264a', soft: '#5a6a86', accent: '#128a88' },
  { id: 'kagit', label: 'Kâğıt', bg: '#f4ecdd', bg2: '#fbf6ec', ink: '#2b2418', soft: '#7a6a52', accent: '#9a6a45' },
  { id: 'zumrut', label: 'Zümrüt', bg: '#0f2a24', bg2: '#1d4a3f', ink: '#f2efe4', soft: '#a7c0b6', accent: '#e6b84f' },
  { id: 'siyah', label: 'Siyah', bg: '#0b0d10', bg2: '#1c2026', ink: '#eceae4', soft: '#9aa0aa', accent: '#e9b44a' },
  { id: 'kum', label: 'Kum', bg: '#ece4d6', bg2: '#f6f1e7', ink: '#3a2f24', soft: '#7d6d5a', accent: '#a8641e' },
  { id: 'gul', label: 'Gül', bg: '#f7e3e3', bg2: '#f0cdd5', ink: '#4a1f2b', soft: '#8a5a66', accent: '#b3475f' },
  { id: 'lavanta', label: 'Lavanta', bg: '#2a2347', bg2: '#4b3f7a', ink: '#f1ecff', soft: '#bdb3e0', accent: '#f0c46b' },
  { id: 'okyanus', label: 'Okyanus', bg: '#0b3a53', bg2: '#1b6b80', ink: '#effaff', soft: '#a8d3df', accent: '#ffd27a' },
  { id: 'gunbatimi', label: 'Gün batımı', bg: '#f39c5a', bg2: '#b8406a', ink: '#fff8ef', soft: '#ffe3d2', accent: '#fff1b8' },
];
export const LAYOUTS = [
  { id: 'klasik', label: 'Klasik' }, { id: 'ortali', label: 'Ortalı' }, { id: 'kapak', label: 'Kapak üstte' },
  { id: 'minimal', label: 'Sade' }, { id: 'kart', label: 'Kart' },
];
export const BACKGROUNDS = [
  { id: 'renk', label: 'Degrade' }, { id: 'duz', label: 'Düz' }, { id: 'desen', label: 'Desenli' },
  { id: 'kapak', label: 'Kitap kapağı' }, { id: 'foto', label: 'Fotoğrafım' },
];
export const ALIGNS = [
  { id: 'left', label: 'Sola yasla', icon: 'alignLeft' }, { id: 'center', label: 'Ortala', icon: 'alignCenter' },
  { id: 'right', label: 'Sağa yasla', icon: 'alignRight' }, { id: 'justify', label: 'İki yana yasla', icon: 'alignJustify' },
];
const SANS = (w, s) => `${w} ${s}px "Plus Jakarta Sans", system-ui, sans-serif`;
const SERIF = (w, s, it = false) => `${it ? 'italic ' : ''}${w >= 700 ? 700 : 500} ${s}px Georgia, "Noto Serif", "Times New Roman", serif`;
export const FONTS = [
  { id: 'sans', label: 'Modern', css: SANS },
  { id: 'serif', label: 'Klasik', css: (w, s) => SERIF(w, s) },
  { id: 'italic', label: 'İtalik', css: (w, s) => SERIF(w, s, true) },
];
// Hareketli kart: video olarak paylaşılır
export const MOTIONS = [{ id: 'yok', label: 'Görsel' }, { id: 'satir', label: 'Satır satır' }, { id: 'daktilo', label: 'Daktilo' }, { id: 'yavas', label: 'Yavaş belirme' },
  ...REEL_STYLES.map(r => ({ ...r, reel: true }))]; // Reels: 9:16, sayfa sayfa (reels.js)
export const SIZES = [{ id: 's', label: 'Küçük', k: 0.82 }, { id: 'm', label: 'Orta', k: 1 }, { id: 'l', label: 'Büyük', k: 1.2 }];
// Kapak köşesi: genişliğe oranla yarıçap
export const CORNERS = [{ id: 'keskin', label: 'Keskin', k: 0.008 }, { id: 'hafif', label: 'Hafif', k: 0.025 }, { id: 'yuvarlak', label: 'Yuvarlak', k: 0.06 }];
const PREF_KEY = 'satir-izi-card';

// Hazır şablonlar: tek dokunuşla düzen, renk, zemin, yazı tipi ve hizalama
export const PRESETS = [
  { id: 'kagit', label: 'Kâğıt', o: { layout: 'kapak', theme: 'kagit', bg: 'desen', font: 'serif', align: 'center' } },
  { id: 'uyumlu', label: 'Kapakla uyumlu', cover: true, o: { layout: 'kapak', theme: 'kapak-acik', bg: 'renk', font: 'sans', align: 'center' } },
  { id: 'gece', label: 'Gece', o: { layout: 'klasik', theme: 'gece', bg: 'renk', font: 'sans', align: 'left' } },
  { id: 'zumrut', label: 'Zümrüt', o: { layout: 'ortali', theme: 'zumrut', bg: 'desen', font: 'serif', align: 'center' } },
  { id: 'bulanik', label: 'Bulanık kapak', cover: true, o: { layout: 'kart', theme: 'kapak-koyu', bg: 'kapak', font: 'serif', align: 'center' } },
];
/** Kapaksız kitapta kapak gerektiren seçenekler uyarlanır */
const presetFor = (p, hasCover) => ({ ...p.o, ...(hasCover ? {} : { layout: p.o.layout === 'kapak' ? 'ortali' : p.o.layout }) });

export const DEFAULTS = {
  format: 'post', layout: 'kapak', theme: 'kagit', bg: 'desen', align: 'center', font: 'serif', size: 'm', corner: 'hafif',
  motion: 'yok', reelTheme: '', // Reels rengi ('' = şablonun kendi rengi)
  reelHookVoice: true, // Reels: açılış cümlesi de seslendirilir (ses ilk saniyede başlar)
  reelFx: true, // Reels canlı efektleri: kinetik yazı, açılışta çarpma/sarsıntı/flaş
  custom: null, // { bg: '#rrggbb', ink: '#rrggbb' | null } — seçilirse paletin yerine geçer
  show: { title: true, author: true, page: true, cover: true, brand: true },
};

// ---- yardımcılar
const coverCache = new Map();
export function loadCover(src) {
  if (!src) return Promise.resolve(null);
  if (!coverCache.has(src)) {
    coverCache.set(src, new Promise(resolve => {
      const img = new Image();
      // Uzak adres yalnızca site CORS izni verirse çizilebilir (yoksa tuval "kirlenir" ve PNG alınamaz)
      if (!src.startsWith('data:') && !src.startsWith('blob:')) { img.crossOrigin = 'anonymous'; img.referrerPolicy = 'no-referrer'; }
      const t = setTimeout(() => resolve(null), 8000);
      img.onload = () => { clearTimeout(t); resolve(img.naturalWidth > 20 && img.naturalHeight > 20 ? img : null); };
      img.onerror = () => { clearTimeout(t); resolve(null); };
      img.src = src;
    }));
  }
  return coverCache.get(src);
}
const hex2rgb = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return [128, 128, 128]; const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const lum = h => { const [r, g, b] = hex2rgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const shade = (h, f) => { const [r, g, b] = hex2rgb(h); const m = v => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f))); return '#' + [m(r), m(g), m(b)].map(v => v.toString(16).padStart(2, '0')).join(''); };
const alpha = (h, a) => { const [r, g, b] = hex2rgb(h); return `rgba(${r},${g},${b},${a})`; };

// ---- Kapakla uyumlu paletler: kapağın baskın, ikincil ve canlı rengi cihazda çıkarılır
const toHex = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
function rgb2hsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hsl(h, s, l) {
  s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return toHex(f(0) * 255, f(8) * 255, f(4) * 255);
}
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** Rengi, zemine karşı en az `min` kontrast verecek kadar açar/koyulaştırır */
function readable(col, bgs, min, dir) {
  let [h, s, l] = rgb2hsl(...hex2rgb(col));
  for (let i = 0; i < 40 && bgs.some(b => contrast(hsl(h, s, l), b) < min); i++) l += dir * 0.02;
  return hsl(h, s, l);
}
export const COVER_THEMES = [{ id: 'kapak-koyu', label: 'Koyu' }, { id: 'kapak-acik', label: 'Açık' }, { id: 'kapak-canli', label: 'Canlı' }];
const paletteCache = new WeakMap();
export function coverPalettes(img) {
  if (paletteCache.has(img)) return paletteCache.get(img);
  const N = 48, c = document.createElement('canvas'); c.width = N; c.height = N;
  const cx = c.getContext('2d'); drawFit(cx, img, 0, 0, N, N);
  let data;
  try { data = cx.getImageData(0, 0, N, N).data; } catch { return null; } // izin vermeyen uzak görsel
  const buckets = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) continue;
    const k = (data[i] >> 4) << 8 | (data[i + 1] >> 4) << 4 | (data[i + 2] >> 4);
    const b = buckets.get(k) || { n: 0, r: 0, g: 0, b: 0 }; b.n++; b.r += data[i]; b.g += data[i + 1]; b.b += data[i + 2]; buckets.set(k, b);
  }
  const cols = [...buckets.values()].map(b => { const r = b.r / b.n, g = b.g / b.n, bl = b.b / b.n; const [h, s, l] = rgb2hsl(r, g, bl); return { n: b.n, h, s, l, hex: toHex(r, g, bl) }; }).sort((a, b) => b.n - a.n);
  if (!cols.length) return null;
  const dom = cols.find(c => c.l > 0.06 && c.l < 0.94) || cols[0];
  const total = cols.reduce((a, c) => a + c.n, 0);
  // Canlı renk sayılması için kapağın en az %2'sini kaplamalı (JPEG kenar lekeleri sayılmasın)
  const vividRaw = [...cols].filter(c => c.s > 0.3 && c.l > 0.2 && c.l < 0.82 && c.n >= total * 0.02).sort((a, b) => b.n * b.s * b.s - a.n * a.s * a.s)[0];
  const mono = !vividRaw && dom.s < 0.2; // renksiz (siyah-beyaz) kapak
  const vivid = vividRaw || dom;
  const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
  const second = cols.find(c => c !== dom && c.n >= total * 0.02 && (hueGap(c.h, dom.h) > 35 || Math.abs(c.l - dom.l) > 0.3)) || dom;
  const warm = '#e8b03c'; // renksiz kapakta vurgu
  const out = {};
  { // Koyu: baskın rengin koyu tonu, vurgu canlı rengin açık tonu
    const bg = hsl(dom.h, Math.min(dom.s, 0.6), 0.13), bg2 = hsl((dom.h + 12) % 360, Math.min(dom.s, 0.6), 0.23);
    const ink = '#f8f5ee';
    out['kapak-koyu'] = { bg, bg2, ink, soft: alpha(ink, 0.74), accent: mono ? warm : readable(hsl(vivid.h, Math.max(vivid.s, 0.5), 0.62), [bg, bg2], 3, 1) };
  }
  { // Açık: baskın rengin çok açık tonu, yazı aynı rengin koyusu
    const bg = hsl(dom.h, Math.min(dom.s, 0.45) * 0.6, 0.92), bg2 = hsl((dom.h + 12) % 360, Math.min(dom.s, 0.45) * 0.5, 0.97);
    const ink = readable(hsl(dom.h, Math.min(dom.s, 0.5), 0.16), [bg, bg2], 7, -1);
    out['kapak-acik'] = { bg, bg2, ink, soft: alpha(ink, 0.7), accent: mono ? '#9a6a12' : readable(hsl(vivid.h, Math.max(vivid.s, 0.5), 0.4), [bg, bg2], 3, -1) };
  }
  { // Canlı: zemin kapağın en canlı rengi; yazı beyaz ya da koyu (hangisi okunaklıysa). Renksiz kapakta siyah zemin.
    let bg, bg2;
    if (mono) { bg = '#121212'; bg2 = '#2a2a2a'; }
    else {
      bg = hsl(vivid.h, Math.max(vivid.s, 0.45), Math.min(0.46, Math.max(0.3, vivid.l)));
      bg2 = hsl((vivid.h + 18) % 360, Math.max(vivid.s, 0.45), Math.max(0.2, Math.min(0.46, vivid.l) - 0.12));
    }
    const light = '#ffffff', dark = '#14110d';
    const ink = Math.min(contrast(light, bg), contrast(light, bg2)) >= Math.min(contrast(dark, bg), contrast(dark, bg2)) ? light : dark;
    // yazı en az 4.5:1 okunsun diye zemin gerekirse koyulaştırılır/açılır
    bg = readable(bg, [ink], 4.5, ink === light ? -1 : 1); bg2 = readable(bg2, [ink], 4.5, ink === light ? -1 : 1);
    const acc = mono ? warm : ink === light ? readable(hsl(second.h, 0.6, 0.8), [bg, bg2], 3, 1) : readable(hsl(second.h, 0.6, 0.2), [bg, bg2], 3, -1);
    out['kapak-canli'] = { bg, bg2, ink, soft: alpha(ink, 0.78), accent: acc };
  }
  for (const k of Object.keys(out)) out[k] = { id: k, label: COVER_THEMES.find(t => t.id === k).label, ...out[k] };
  paletteCache.set(img, out);
  return out;
}

/** Kullanılacak renkler: palet ya da özel renk (yazı rengi otomatikse zemine göre açık/koyu seçilir) */
function colors(o, coverPal) {
  const P = (coverPal && coverPal[o.theme]) || THEMES.find(t => t.id === o.theme) || THEMES[0];
  if (!o.custom?.bg) return P;
  const dark = lum(o.custom.bg) < 0.3;
  const ink = o.custom.ink || (dark ? '#fbf8f1' : '#1d1a16');
  return { ...P, bg: o.custom.bg, bg2: shade(o.custom.bg, dark ? 0.12 : -0.06), ink, soft: alpha(ink, 0.72), accent: o.custom.ink || (dark ? '#e8b03c' : shade(o.custom.bg, -0.55)) };
}

/** Satırlara böl; her satır { t, last } (iki yana yaslamada paragrafın son satırı açılmaz) */
function wrap(ctx, text, maxW) {
  const lines = [];
  for (const para of String(text).split(/\n+/)) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const test = line ? line + ' ' + word : word;
      if (ctx.measureText(test).width <= maxW || !line) line = test;
      else { lines.push({ t: line, last: false }); line = word; }
    }
    if (line) lines.push({ t: line, last: true });
  }
  return lines;
}

function drawLine(ctx, L, x, y, w, align) {
  ctx.textAlign = 'left';
  if (align === 'justify' && !L.last) {
    const words = L.t.split(' ');
    if (words.length > 1) {
      const ww = words.map(s => ctx.measureText(s).width), gap = (w - ww.reduce((a, b) => a + b, 0)) / (words.length - 1);
      if (gap < ctx.measureText(' ').width * 3.5) { // boşluklar aşırı açılacaksa normal yaz
        let cx = x;
        words.forEach((s, i) => { ctx.fillText(s, cx, y); cx += ww[i] + gap; });
        return;
      }
    }
  }
  const lw = ctx.measureText(L.t).width;
  ctx.fillText(L.t, align === 'center' ? x + (w - lw) / 2 : align === 'right' ? x + w - lw : x, y);
}

function roundRect(x, X, Y, w, h, r) {
  x.beginPath();
  x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r);
  x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath();
}

/** Görseli kutuya kırparak sığdırır */
function drawFit(x, img, X, Y, w, h) {
  const iw0 = img.naturalWidth || img.width, ih0 = img.naturalHeight || img.height;
  const s = Math.max(w / iw0, h / ih0), iw = iw0 * s, ih = ih0 * s;
  x.drawImage(img, X + (w - iw) / 2, Y + (h - ih) / 2, iw, ih);
}

/**
 * Kapağı çizime hazırlar. Saydam (açılı duran kitap fotoğrafı gibi) ya da etrafı düz siyah/beyaz zeminli kapaklar
 * "serbest" çizilir: zemin ayıklanır, kitap kırpılmadan kendi biçimiyle ve gölgesiyle gösterilir.
 */
const prepCache = new WeakMap();
export function prepCover(img) {
  if (!img) return null;
  if (prepCache.has(img)) return prepCache.get(img);
  let out;
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  c.getContext('2d').drawImage(img, 0, 0);
  if (hasAlpha(c)) { // gerçekten saydam görsel (açılı kitap fotoğrafı gibi): kendi biçimiyle
    const cl = cleanCoverEdges(c, 900) || c;
    out = { img: cl, free: true, ratio: cl.width / cl.height };
  } else {
    // Düz zeminli görsel (ör. beyaz zeminde gölgeli kitap tanıtım resmi): kitabın kendisini dikdörtgen olarak kırp;
    // görseldeki eski gölge ve yuvarlak köşe atılır, kapak bizim köşe ve gölgemizle çizilir
    const rc = rectCrop(c);
    out = rc ? { img: rc, free: false, ratio: rc.width / rc.height } : { img, free: false, ratio: img.naturalWidth / img.naturalHeight };
  }
  prepCache.set(img, out);
  return out;
}
/** Düz zeminli görselde kitabın dikdörtgenini bulur ve kırpar; zemin yoksa null */
function rectCrop(c) {
  const w = c.width, h = c.height; if (w < 40 || h < 40) return null;
  let d; try { d = c.getContext('2d').getImageData(0, 0, w, h).data; } catch { return null; }
  const at = (x, y) => { const i = (y * w + x) * 4; return [d[i], d[i + 1], d[i + 2]]; };
  const cs = [at(1, 1), at(w - 2, 1), at(1, h - 2), at(w - 2, h - 2)];
  const bg = [0, 1, 2].map(k => cs.reduce((t, p) => t + p[k], 0) / 4);
  if (cs.some(p => Math.max(...p.map((v, k) => Math.abs(v - bg[k]))) > 18)) return null; // köşeler aynı zemin değil: düz kapak
  // Yalnızca beyaz ya da siyah zemin (tanıtım görseli); krem/renkli kenarlı düz kapaklara dokunma
  const white = Math.min(...bg) >= 240, black = Math.max(...bg) <= 20;
  if (!white && !black) return null;
  // Kitabın kenarı keskin bir geçiştir; gölge ise yumuşak. Orta bölgedeki satır/sütunlarda en keskin geçişi bul.
  const L = (x, y) => { const p = at(x, y); return 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]; };
  const med = a => { const b = a.filter(v => v >= 0).sort((m, n) => m - n); return b.length ? b[b.length >> 1] : -1; };
  // dışarıdan içeri: ilk keskin geçiş (gölge her pikselde azar azar değişir, kitabın kenarı birden)
  const edge = (len, get, from, to) => { const dir = from < to ? 1 : -1, hist = [];
    for (let t = from + 2 * dir; dir > 0 ? t < to : t > to; t += dir) {
      const g = Math.abs(get(t + dir) - get(t - dir)), base = hist.length ? hist.reduce((m, n) => m + n, 0) / hist.length : 0;
      if (g > 6 && g > base * 3 + 2) return t;          // önceki yumuşak değişimden belirgin biçimde keskin
      hist.push(g); if (hist.length > 8) hist.shift();
    } return -1; };
  const rows = [], cols = [];
  for (let k = 0; k < 24; k++) { rows.push(Math.round(h * (0.25 + 0.5 * k / 23))); cols.push(Math.round(w * (0.25 + 0.5 * k / 23))); }
  let x0 = med(rows.map(y => edge(w, x => L(x, y), 0, w >> 1))), x1 = med(rows.map(y => edge(w, x => L(x, y), w - 1, w >> 1)));
  let y0 = med(cols.map(x => edge(h, y => L(x, y), 0, h >> 1))), y1 = med(cols.map(x => edge(h, y => L(x, y), h - 1, h >> 1)));
  if ([x0, x1, y0, y1].some(v => v < 0) || (x1 - x0) * (y1 - y0) < w * h * 0.2) return null;
  // Kenarlar tutarlı olmalı: kitap zeminin içinde, her yandan belirgin boşlukla durmalı
  const m = [x0 / w, (w - 1 - x1) / w, y0 / h, (h - 1 - y1) / h];
  if (m.filter(v => v >= 0.02).length < 3) return null;
  const ix = Math.round((x1 - x0) * 0.03), iy = Math.round((y1 - y0) * 0.022);   // görseldeki yuvarlak köşe ve kenar çizgisi kalmasın
  x0 += ix; x1 -= ix; y0 += iy; y1 -= iy;
  const out = document.createElement('canvas'); out.width = x1 - x0; out.height = y1 - y0;
  out.getContext('2d').drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}
/** Kapak kutusunun en/boy oranı: düz kapaklar 0.6–0.78, serbest görseller kendi oranında (0.5–1.2) */
const coverRatio = cov => (cov.free ? Math.min(1.2, Math.max(0.5, cov.ratio)) : Math.min(0.78, Math.max(0.6, cov.ratio)));

/** Kapağı gölgeli, köşeleri yuvarlatılmış bir "kitap" olarak çizer */
function drawBook(x, cov, X, Y, w, h, T, corner = 0.025) {
  if (cov.free) { // saydam görsel: kırpmadan, kutuya sığdırarak, şekline uyan gölgeyle
    const s = Math.min(w / cov.img.width, h / cov.img.height), iw = cov.img.width * s, ih = cov.img.height * s;
    x.save(); x.shadowColor = 'rgba(0,0,0,0.28)'; x.shadowBlur = w * 0.12; x.shadowOffsetY = w * 0.04;
    x.drawImage(cov.img, X + (w - iw) / 2, Y + (h - ih) / 2, iw, ih); x.restore();
    return;
  }
  const img = cov.img;
  const r = Math.max(1, Math.round(w * corner));
  // iki katmanlı yumuşak gölge: geniş ve hafif + yakın ve belirgin
  x.save(); x.shadowColor = 'rgba(0,0,0,0.22)'; x.shadowBlur = w * 0.16; x.shadowOffsetY = w * 0.06;
  roundRect(x, X, Y, w, h, r); x.fillStyle = T.bg2; x.fill(); x.restore();
  x.save(); x.shadowColor = 'rgba(0,0,0,0.18)'; x.shadowBlur = w * 0.03; x.shadowOffsetY = w * 0.012;
  roundRect(x, X, Y, w, h, r); x.fillStyle = T.bg2; x.fill(); x.restore();
  x.save(); roundRect(x, X, Y, w, h, r); x.clip(); drawFit(x, img, X, Y, w, h); x.restore();
  x.save(); roundRect(x, X + 0.5, Y + 0.5, w - 1, h - 1, r); x.strokeStyle = 'rgba(0,0,0,0.10)'; x.lineWidth = 1.5; x.stroke(); x.restore();
}

/** Zemin: degrade / düz / desen / bulanık kitap kapağı / kullanıcının fotoğrafı */
function drawBackground(x, F, o, T, img) {
  const g = x.createLinearGradient(0, 0, F.w, F.h); g.addColorStop(0, T.bg); g.addColorStop(1, T.bg2);
  x.fillStyle = o.bg === 'duz' ? T.bg : g; x.fillRect(0, 0, F.w, F.h);
  if (o.bg === 'desen') {
    x.fillStyle = alpha(T.accent, 0.16);
    const step = Math.round(F.w / 24), r = Math.max(2, F.w * 0.0032);
    for (let row = 0, yy = step / 2; yy < F.h; yy += step, row++) for (let xx = row % 2 ? step : step / 2; xx < F.w; xx += step) { x.beginPath(); x.arc(xx, yy, r, 0, Math.PI * 2); x.fill(); }
  }
  if ((o.bg === 'kapak' || o.bg === 'foto') && img) {
    if (o.bg === 'kapak') { // küçültüp büyüterek yumuşak bulanıklık (her tarayıcıda çalışır)
      // çok küçültüp iki adımda büyüt: yazılar okunmaz, renkler yumuşak geçer
      const sm = document.createElement('canvas'); sm.width = Math.max(6, Math.round(F.w / 70)); sm.height = Math.max(6, Math.round(F.h / 70));
      drawFit(sm.getContext('2d'), img, 0, 0, sm.width, sm.height);
      const mid = document.createElement('canvas'); mid.width = Math.round(F.w / 10); mid.height = Math.round(F.h / 10);
      const mx = mid.getContext('2d'); mx.imageSmoothingEnabled = true; mx.imageSmoothingQuality = 'high'; mx.drawImage(sm, 0, 0, mid.width, mid.height);
      x.save(); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(mid, 0, 0, F.w, F.h); x.restore();
    } else drawFit(x, img, 0, 0, F.w, F.h);
    x.fillStyle = o.layout === 'kart' ? 'rgba(0,0,0,0.15)' : 'rgba(0,0,0,0.48)'; x.fillRect(0, 0, F.w, F.h);
  }
}

/** Seçenekleri tamamlar (eski { theme, cover } çağrılarıyla uyumlu) */
export function normalize(o = {}) {
  const n = { ...DEFAULTS, ...o, show: { ...DEFAULTS.show, ...(o.show || {}) } };
  if (o.cover === false) n.show.cover = false;
  if (o.cover === true) n.show.cover = true;
  for (const [k, list] of [['format', FORMATS], ['layout', LAYOUTS], ['theme', [...THEMES, ...COVER_THEMES]], ['bg', BACKGROUNDS], ['align', ALIGNS], ['font', FONTS], ['size', SIZES], ['corner', CORNERS], ['motion', MOTIONS]])
    if (!list.some(i => i.id === n[k])) n[k] = DEFAULTS[k];
  if (n.reelTheme && !REEL_THEMES.some(t => t.id === n.reelTheme)) n.reelTheme = '';
  n.reelFx = n.reelFx !== false;
  n.reelHookVoice = n.reelHookVoice !== false;
  if (n.custom && !/^#[0-9a-f]{6}$/i.test(n.custom.bg || '')) n.custom = null;
  return n;
}

/** Kartı çizer ve canvas döner. opts.photo: kullanıcının seçtiği görsel (yalnızca bellekte) */
export async function drawCard(h, opts = {}) {
  const o = normalize(opts);
  const CK = (CORNERS.find(c => c.id === o.corner) || CORNERS[1]).k;
  const F = FORMATS.find(f => f.id === o.format);
  const book = bookById(h.bookId) || {};
  const FONT = FONTS.find(f => f.id === o.font).css, SZ = SIZES.find(s => s.id === o.size).k;
  try { await Promise.all([document.fonts.load(SANS(600, 48)), document.fonts.load(SANS(800, 30))]); } catch { /* sistem yazı tipine düşer */ }
  const coverTheme = o.theme.startsWith('kapak-') && !o.custom?.bg;
  const coverWanted = o.show.cover || o.bg === 'kapak' || o.layout === 'kapak' || coverTheme;
  const coverImg = coverWanted ? await loadCover(book.cover) : null;
  const cov = coverImg ? prepCover(coverImg) : null;
  const coverPal = coverTheme && cov ? coverPalettes(cov.img) : null;
  const photo = o.bg === 'foto' ? o.photo || null : null;
  const c = document.createElement('canvas');
  c.width = F.w; c.height = F.h;
  c.dataset.cover = !coverWanted ? 'off' : coverImg ? 'ok' : (book.cover ? 'fail' : 'none');
  c.dataset.palette = coverTheme ? (coverPal ? 'cover' : 'fallback') : 'preset';
  const x = c.getContext('2d');
  x.textBaseline = 'top';
  const R = opts.anim ? { lines: [], cover: null, credit: null, mark: null, brand: null, bar: null } : null; // hareket için içerik bölgeleri
  let T = colors(o, coverPal);
  const onImage = !!((o.bg === 'kapak' && coverImg) || (o.bg === 'foto' && photo));
  drawBackground(x, F, o, T, o.bg === 'kapak' ? cov?.img : photo);
  const U = Math.min(F.w, F.h * 0.8); // ölçü birimi (yatay biçimde taşmasın)
  const pad = Math.round(Math.min(F.w, F.h) * 0.1);

  let A = { x: pad, y: pad, w: F.w - pad * 2, h: F.h - pad * 2 };
  if (o.layout === 'kart') {
    // İç kart: içerik onun içinde; fotoğraflı zeminde kart yarı saydam paletten
    const inset = Math.round(pad * 0.55), r = Math.round(U * 0.045);
    const K = { x: inset, y: inset, w: F.w - inset * 2, h: F.h - inset * 2 };
    x.save(); x.shadowColor = 'rgba(0,0,0,0.25)'; x.shadowBlur = U * 0.05; x.shadowOffsetY = U * 0.015;
    roundRect(x, K.x, K.y, K.w, K.h, r);
    x.fillStyle = onImage ? alpha(T.bg, 0.88) : (lum(T.bg) < 0.3 ? shade(T.bg2, 0.07) : '#ffffff');
    x.fill(); x.restore();
    x.save(); roundRect(x, K.x, K.y, K.w, K.h, r); x.strokeStyle = alpha(T.accent, 0.35); x.lineWidth = 3; x.stroke(); x.restore();
    const ip = Math.round(pad * 0.75);
    A = { x: K.x + ip, y: K.y + ip, w: K.w - ip * 2, h: K.h - ip * 2 };
  } else if (onImage) {
    T = { ...T, ink: '#ffffff', soft: 'rgba(255,255,255,0.82)' };
  } else {
    x.strokeStyle = alpha(T.accent, 0.3); x.lineWidth = 3;
    x.strokeRect(pad / 2, pad / 2, F.w - pad, F.h - pad);
  }
  if (R) { const b = document.createElement('canvas'); b.width = F.w; b.height = F.h; b.getContext('2d').drawImage(c, 0, 0); R.bg = b; }
  const align = o.align;
  const ax = align === 'center' ? 'center' : align === 'right' ? 'right' : 'left';

  // ---- kaynak (kitap adı, yazar · sayfa)
  const titleSize = Math.round(U * 0.034), metaSize = Math.round(U * 0.028), titleLh = U * 0.044;
  const meta = [o.show.author ? book.author : null, o.show.page && h.page ? `s. ${h.page}` : null].filter(Boolean).join(' · ');
  const creditBlock = maxW => {
    x.font = SANS(800, titleSize);
    const title = o.show.title && book.title ? wrap(x, book.title, maxW).slice(0, 2) : [];
    x.font = SANS(600, metaSize);
    const metaLines = meta ? wrap(x, meta, maxW).slice(0, 2) : [];
    const any = title.length || metaLines.length;
    return { title, metaLines, h: any ? 32 + title.length * titleLh + metaLines.length * metaSize * 1.35 : 0 };
  };
  const drawCredit = (cb, X, Y, W, al) => {
    if (!cb.h) return;
    if (R) R.credit = { x: X - 12, y: Y - 12, w: W + 24, h: cb.h + 24 };
    const bw = U * 0.08;
    x.fillStyle = T.accent;
    x.fillRect(al === 'center' ? X + (W - bw) / 2 : al === 'right' ? X + W - bw : X, Y, bw, 6);
    let ty = Y + 32;
    x.fillStyle = T.ink; x.font = SANS(800, titleSize);
    for (const l of cb.title) { drawLine(x, { t: l.t, last: true }, X, ty, W, al); ty += titleLh; }
    x.fillStyle = T.soft; x.font = SANS(600, metaSize);
    for (const l of cb.metaLines) { drawLine(x, { t: l.t, last: true }, X, ty + 4, W, al); ty += metaSize * 1.35; }
  };
  const brandH = o.show.brand ? U * 0.055 : 0;
  const drawBrand = () => {
    if (!o.show.brand) return;
    if (R) R.brand = { x: A.x - 10, y: A.y + A.h - U * 0.04, w: A.w + 20, h: U * 0.05 };
    // İmza: iki satır simgesi + @hesap (Ayarlar › Instagram), yoksa uygulamanın adı
    const fs = Math.round(U * 0.022);
    x.font = SANS(700, fs); x.fillStyle = T.soft; x.globalAlpha = 0.85; x.textBaseline = 'bottom'; x.textAlign = 'left';
    const hd = igHandle(), t = hd ? '@' + hd : appName(), mw = fs * 1.15, gap = fs * 0.5, tw = x.measureText(t).width + mw + gap;
    const sx = ax === 'right' ? A.x : ax === 'center' ? A.x + (A.w - tw) / 2 : A.x + A.w - tw, by = A.y + A.h;
    const lw = Math.max(2, fs * 0.2), y1 = by - fs * 0.62, y2 = by - fs * 0.22;
    x.lineCap = 'round'; x.lineWidth = lw;
    x.strokeStyle = T.soft; x.beginPath(); x.moveTo(sx + lw / 2, y1); x.lineTo(sx + mw - lw / 2, y1); x.stroke();
    x.strokeStyle = T.accent; x.globalAlpha = 1; x.beginPath(); x.moveTo(sx + lw / 2, y2); x.lineTo(sx + mw * 0.58, y2); x.stroke();
    x.globalAlpha = 0.85; x.fillText(t, sx + mw + gap, by);
    x.globalAlpha = 1; x.textBaseline = 'top'; x.lineCap = 'butt';
  };

  // ---- alıntı metni: verilen alana sığacak en büyük boyut
  const fit = (maxW, maxH, top = 66) => {
    const k = U / 1080, min = Math.round(26 * k);
    let size = Math.round(top * SZ * k), lines, lh;
    for (; size >= min; size -= 2) {
      x.font = FONT(600, size); lh = size * (o.font === 'sans' ? 1.42 : 1.38);
      lines = wrap(x, h.text, maxW);
      if (lines.length * lh <= maxH) break;
    }
    const maxLines = Math.max(1, Math.floor(maxH / lh));
    if (lines.length > maxLines) { lines = lines.slice(0, maxLines); const L = lines[lines.length - 1]; L.t = L.t.replace(/\s+\S*$/, '') + ' …'; L.last = true; }
    return { size, lines, lh, h: lines.length * lh };
  };
  const drawText = (tb, X, Y, W) => { x.fillStyle = T.ink; x.font = FONT(600, tb.size); let y = Y; for (const L of tb.lines) { drawLine(x, L, X, y, W, align); if (R) { const tw = Math.min(W, x.measureText(L.t).width), sx = align === 'center' ? X + (W - tw) / 2 : align === 'right' ? X + W - tw : X; R.lines.push({ x: X - 30, y: y - tb.lh * 0.12, w: W + 60, h: tb.lh, txt: L.t, sx: sx - 8, tw: (align === 'justify' && !L.last ? W : tw) + 24 }); } y += tb.lh; } };
  const quoteMark = (size, Y) => {
    x.fillStyle = T.accent; x.font = (o.font === 'sans' ? SANS : FONTS[1].css)(800, size); x.textAlign = 'left';
    const w = x.measureText('“').width;
    if (R) R.mark = { x: A.x - size * 0.2, y: Y - size * 0.05, w: A.w + size * 0.4, h: size * 0.8 };
    x.fillText('“', ax === 'center' ? A.x + (A.w - w) / 2 : ax === 'right' ? A.x + A.w - w : A.x - size * 0.04, Y);
  };

  const book2 = (cv2, X, Y, w, hh) => { if (R) { const m = w * 0.25; R.cover = { x: X - m, y: Y - m * 0.6, w: w + m * 2, h: hh + m * 1.6, first: Y < F.h * 0.4 }; } drawBook(x, cv2, X, Y, w, hh, T, CK); };
  const L = o.layout === 'kapak' && !coverImg ? 'ortali' : o.layout;
  const gap = U * 0.06;
  if (L === 'klasik' || L === 'kart' || L === 'minimal') {
    const markSize = L === 'klasik' ? U * 0.2 : L === 'kart' ? U * 0.13 : 0;
    if (markSize) quoteMark(markSize, A.y - (L === 'klasik' ? pad * 0.25 : 0));
    const top = A.y + markSize * 0.72;
    // Alt kısım: kaynak (+ küçük kapak)
    const thumb = o.show.cover && coverImg;
    let footerTop, cb, cv = null;
    if (thumb) {
      const ch = Math.round(U * ({ story: 0.32, square: 0.18, wide: 0.2 }[o.format] || 0.22));
      const cw = Math.round(ch * coverRatio(cov));
      cb = creditBlock(A.w - cw - U * 0.05);
      const rowH = Math.max(ch, cb.h);
      footerTop = A.y + A.h - brandH - rowH;
      cv = { w: cw, h: ch, x: ax === 'right' ? A.x + A.w - cw : A.x, y: footerTop + (rowH - ch) / 2 };
    } else {
      cb = creditBlock(A.w);
      footerTop = A.y + A.h - brandH - cb.h;
    }
    const bar = L === 'minimal' && ax !== 'center' ? U * 0.012 : 0, barGap = bar ? U * 0.04 : 0;
    const textW = A.w - bar - barGap;
    const room = footerTop - top - gap;
    const tb = fit(textW, room);
    const ty = top + Math.max(0, (room - tb.h) / (L === 'minimal' ? 2 : 2.4));
    const tx = ax === 'right' ? A.x : A.x + bar + barGap;
    if (bar && R) R.bar = { x: (ax === 'right' ? A.x + A.w - bar : A.x) - 4, y: ty, w: bar + 8, h: tb.h };
    if (bar) { x.fillStyle = T.accent; x.fillRect(ax === 'right' ? A.x + A.w - bar : A.x, ty + tb.lh * 0.12, bar, tb.h - tb.lh * 0.25); }
    drawText(tb, tx, ty, textW);
    if (cv) {
      book2(cov, cv.x, cv.y, cv.w, cv.h);
      const tx2 = ax === 'right' ? A.x : cv.x + cv.w + U * 0.05, tw = A.w - cv.w - U * 0.05;
      drawCredit(cb, tx2, cv.y + Math.max(0, (cv.h - cb.h) / 2), tw, ax === 'center' ? 'left' : ax);
    } else drawCredit(cb, A.x, footerTop, A.w, ax);
  } else if (L === 'ortali') {
    const mark = U * 0.12;
    const cb = creditBlock(A.w);
    const tb = fit(A.w, (A.h - brandH - mark * 0.75 - cb.h - gap) * 0.92, 62);
    const groupH = mark * 0.75 + tb.h + gap + cb.h;
    let y = A.y + Math.max(0, (A.h - brandH - groupH) / 2);
    quoteMark(mark, y - mark * 0.1);
    y += mark * 0.75;
    drawText(tb, A.x, y, A.w); y += tb.h + gap;
    drawCredit(cb, A.x, y, A.w, ax);
  } else { // kapak üstte
    const ch = Math.round(U * ({ story: 0.52, square: 0.3, wide: 0.5 }[o.format] || 0.38));
    const cw = Math.round(ch * coverRatio(cov));
    if (o.format === 'wide') { // yatayda kapak solda, metin sağda
      book2(cov, A.x, A.y + (A.h - brandH - ch) / 2, cw, ch);
      const X = A.x + cw + U * 0.08, W = A.w - cw - U * 0.08;
      const cb = creditBlock(W);
      const tb = fit(W, A.h - brandH - cb.h - gap, 60);
      let y = A.y + Math.max(0, (A.h - brandH - tb.h - gap - cb.h) / 2);
      drawText(tb, X, y, W); y += tb.h + gap;
      drawCredit(cb, X, y, W, ax);
    } else {
      const cb = creditBlock(A.w);
      book2(cov, ax === 'right' ? A.x + A.w - cw : ax === 'center' ? A.x + (A.w - cw) / 2 : A.x, A.y, cw, ch);
      const top = A.y + ch + U * 0.08, room = A.h - brandH - (top - A.y) - cb.h - gap;
      const tb = fit(A.w, room, 58);
      let y = top + Math.max(0, (room - tb.h) / 2.2);
      drawText(tb, A.x, y, A.w); y += tb.h + gap;
      drawCredit(cb, A.x, y, A.w, ax);
    }
  }
  drawBrand();
  if (R) { R.U = U; c._anim = R; }
  return c;
}

// ---- Hareket: kartın son hâli bölge bölge, sırayla ortaya çıkar
function animPlan(R, style, narr = 0) {
  const items = []; let t = 0.35;
  const add = (r, kind, dur, gap = dur) => { if (!r) return; items.push({ r, kind, t0: t, dur }); t += gap; };
  if (style === 'yavas') { // tüm içerik birlikte, yavaşça
    const all = [R.mark, R.cover, R.bar, R.credit, R.brand, ...R.lines].filter(Boolean);
    all.forEach(r => items.push({ r, kind: 'yavas', t0: 0.3, dur: 2.2 })); return { items, total: Math.max(0.3 + 2.2 + 2.8, narr ? NARR_LEAD + narr + 1.5 : 0), lead: NARR_LEAD };
  }
  if (narr) { // seslendirme varsa satırlar sesle aynı hızda akar
    if (R.cover && R.cover.first) items.push({ r: R.cover, kind: 'cover', t0: 0.2, dur: 0.7 });
    if (R.mark) items.push({ r: R.mark, kind: 'fade', t0: 0.35, dur: 0.45 });
    const chars = R.lines.map(L => Math.max(4, (L.txt || '').length)), sum = chars.reduce((a, b) => a + b, 0) || 1; let acc = 0;
    const speakDur = narr * (R.lines.length ? 0.86 : 1); // sonda kitap adı okunuyorsa ona pay kalır
    R.lines.forEach((L, i) => { const t0 = NARR_LEAD + speakDur * acc / sum, d = speakDur * chars[i] / sum; acc += chars[i];
      items.push({ r: L, kind: style === 'daktilo' ? 'wipe' : 'line', t0: style === 'daktilo' ? t0 : Math.max(0.5, t0 - 0.15), dur: style === 'daktilo' ? d : 0.55 }); });
    if (R.bar) items.push({ r: R.bar, kind: 'fade', t0: NARR_LEAD, dur: 0.8 });
    const end = NARR_LEAD + narr;
    if (R.cover && !R.cover.first) items.push({ r: R.cover, kind: 'cover', t0: Math.min(end, NARR_LEAD + speakDur), dur: 0.8 });
    if (R.credit) items.push({ r: R.credit, kind: 'line', t0: NARR_LEAD + speakDur, dur: 0.6 });
    if (R.brand) items.push({ r: R.brand, kind: 'fade', t0: end, dur: 0.5 });
    return { items, total: end + 2, lead: NARR_LEAD };
  }
  if (R.cover && R.cover.first) add(R.cover, 'cover', 0.8, 0.55);
  add(R.mark, 'fade', 0.45, 0.3);
  const typing = style === 'daktilo';
  R.lines.forEach(L => { const d = typing ? Math.min(1.4, 0.18 + (L.txt || '').length * 0.035) : 0.55; add(L, typing ? 'wipe' : 'line', d, typing ? d + 0.05 : 0.3); });
  if (R.bar) items.push({ r: R.bar, kind: 'fade', t0: items.find(i => i.r === R.lines[0])?.t0 || t, dur: Math.max(0.6, t - (items.find(i => i.r === R.lines[0])?.t0 || t)) });
  t += 0.25;
  if (R.cover && !R.cover.first) add(R.cover, 'cover', 0.8, 0.3);
  add(R.credit, 'line', 0.6, 0.35);
  add(R.brand, 'fade', 0.5, 0.3);
  return { items, total: t + 2.6, lead: NARR_LEAD };
}
const NARR_LEAD = 0.9;
const easeOut = p => 1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 3);
function animFrame(x, full, R, plan, t) {
  // Biten bölgeler bir kez ara tuvale işlenir; her karede yalnızca hareket eden bölgeler çizilir (telefonda akıcı kalsın)
  if (!plan.acc || t < (plan.lastT ?? 0)) { plan.acc = document.createElement('canvas'); plan.acc.width = full.width; plan.acc.height = full.height; plan.acc.getContext('2d').drawImage(R.bg, 0, 0); plan.done = new Set(); }
  plan.lastT = t;
  const ax = plan.acc.getContext('2d'), U = R.U, active = [];
  for (const it of plan.items) {
    if (plan.done.has(it)) continue;
    const p = (t - it.t0) / it.dur; if (p <= 0) continue;
    if (p >= 1) { const r = it.r, sx = it.kind === 'wipe' ? r.x : r.x; ax.save(); ax.beginPath(); ax.rect(sx, r.y, r.w, r.h); ax.clip(); ax.drawImage(full, 0, 0); ax.restore(); plan.done.add(it); continue; }
    active.push([it, p]);
  }
  x.clearRect(0, 0, full.width, full.height); x.drawImage(plan.acc, 0, 0);
  for (const [it, p] of active) {
    const e = easeOut(p), r = it.r;
    x.save();
    if (it.kind === 'wipe') { // daktilo: satır soldan sağa yazılıyor gibi
      const sx = r.sx ?? r.x, tw = r.tw ?? r.w; x.beginPath(); x.rect(r.x, r.y, sx - r.x + tw * Math.min(1, p), r.h); x.clip(); x.drawImage(full, 0, 0);
    } else {
      const dy = it.kind === 'line' ? (1 - e) * U * 0.025 : it.kind === 'cover' ? (1 - e) * U * 0.05 : it.kind === 'yavas' ? (1 - e) * U * 0.015 : 0;
      x.globalAlpha = e; x.beginPath(); x.rect(r.x, r.y + dy, r.w, r.h); x.clip(); x.drawImage(full, 0, dy);
    }
    x.restore();
  }
}
export function cardVideoType(audio = false) {
  if (typeof MediaRecorder === 'undefined') return null;
  if (audio) { const t = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus'].find(t => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } }); if (t) return t; }
  return ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(t => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } }) || null;
}
/** Önizlemede döngüyle oynatır; durdurma fonksiyonu döner */
export function playCard(canvas, full, style, audio = null, { once = false, onEnd, mute = false } = {}) {
  const R = full._anim, plan = animPlan(R, style, audio?.duration || 0), x = canvas.getContext('2d'); let stop = false, t0 = performance.now(), src = null, ac = null;
  if (audio && !mute) { ac = audioCtx(); src = ac.createBufferSource(); src.buffer = audio; src.connect(ac.destination); src.start(ac.currentTime + plan.lead); }
  const loop = now => { if (stop) return; let t = (now - t0) / 1000;
    if (t > plan.total + 0.6) { if (once) { animFrame(x, full, R, plan, plan.total); stop = true; onEnd?.(); return; } t0 = now; t = 0; }
    animFrame(x, full, R, plan, Math.min(t, plan.total)); requestAnimationFrame(loop); };
  requestAnimationFrame(loop); return () => { stop = true; try { src?.stop(); } catch { /* */ } };
}
/** Seslendirme: base64 PCM ya da kayıt dosyası → AudioBuffer */
export async function toAudioBuffer(input) {
  const ac = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 24000);
  if (input instanceof Blob) { const ctx = new AudioContext(); try { return cleanVoice(await ctx.decodeAudioData(await input.arrayBuffer()), false); } finally { ctx.close(); } }
  const bin = atob(input.b64), n = bin.length >> 1, buf = ac.createBuffer(1, n, input.rate), ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) { let v = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8); if (v >= 32768) v -= 65536; ch[i] = v / 32768; }
  return limitPeak(await softenVoice(cleanVoice(buf, true)));
}
/** Tepe seviyesi en çok 0,9: kırpılma (cızırtılı bozulma) olmasın */
function limitPeak(buf) {
  const o = buf.getChannelData(0); let mx = 0;
  for (let i = 0; i < o.length; i++) { const a = Math.abs(o[i]); if (a > mx) mx = a; }
  if (mx > 0.9) { const k = 0.9 / mx; for (let i = 0; i < o.length; i++) o[i] *= k; }
  return buf;
}
/** Seslendirmedeki ince cızırtıyı yumuşatır: 8 kHz üstünü hafifçe keser (konuşma anlaşılırlığı korunur) */
async function softenVoice(buf) {
  try {
    const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, oc = new O(1, buf.length, buf.sampleRate);
    const src = oc.createBufferSource(); src.buffer = buf;
    const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(8000, buf.sampleRate / 2 - 500); lp.Q.value = 0.5;
    const hp = oc.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 70; // uğultu ve tık sesleri
    src.connect(hp); hp.connect(lp); lp.connect(oc.destination); src.start();
    return await oc.startRendering();
  } catch { return buf; }
}
/** Sesin sonunu temizler: konuşmadan sonra gelen kısa, kopuk ses parçacıklarını (seslendirme modelinin sondaki bozulmaları)
 *  ve uzun sessizliği keser; başta ve sonda yumuşak geçiş yapar (tık sesi olmasın) */
function cleanVoice(buf, dropBursts) {
  const sr = buf.sampleRate, d = buf.getChannelData(0), win = Math.round(sr * 0.02), nW = Math.floor(d.length / win);
  if (nW < 10) return buf;
  const rms = new Float32Array(nW); let peak = 0;
  for (let w = 0; w < nW; w++) { let sum = 0; for (let i = w * win, e = i + win; i < e; i++) sum += d[i] * d[i]; rms[w] = Math.sqrt(sum / win); if (rms[w] > peak) peak = rms[w]; }
  if (!peak) return buf;
  const th = Math.max(0.008, peak * 0.06), on = w => rms[w] > th;
  // konuşma bölümleri
  const seg = []; let st = -1;
  for (let w = 0; w < nW; w++) { if (on(w) && st < 0) st = w; if (!on(w) && st >= 0) { seg.push([st, w]); st = -1; } }
  if (st >= 0) seg.push([st, nW]);
  if (!seg.length) return buf;
  // 120 ms'den kısa boşlukla ayrılanlar aynı söz sayılır
  const m = [seg[0].slice()]; for (const s2 of seg.slice(1)) { const last = m[m.length - 1]; if ((s2[0] - last[1]) * 0.02 < 0.12) last[1] = s2[1]; else m.push(s2.slice()); }
  // Sonda konuşmaya yapışık cızırtı: sıfır geçiş oranı çok yüksek (hışırtı) pencereler sondan geriye doğru atılır
  if (dropBursts) { const zcr = w => { let z = 0; for (let i = w * win + 1, e = (w + 1) * win; i < e; i++) if ((d[i] >= 0) !== (d[i - 1] >= 0)) z++; return z / win; };
    const last = m[m.length - 1]; let w = last[1] - 1, cut = 0;
    while (w > last[0] && zcr(w) > 0.32) { w--; cut++; }
    if (cut * 0.02 >= 0.2) last[1] = w + 1; }
  // Sonda ani, çok yüksek patlama (seslendirme modelinin bazen sona eklediği gürültü): son 0,8 sn'de konuşmanın
  // olağan en yüksek seviyesini belirgin aşan ya da kırpılan (|x|≈1) pencereden itibaren kesilir
  let cutAt = Infinity; // atılan sondaki gürültünün başladığı örnek: sondaki boşluk payı buraya taşmaz
  if (dropBursts) {
    const sp = []; for (const [a, b] of m) for (let w = a; w < b; w++) sp.push(rms[w]); sp.sort((p, q) => p - q);
    const p95 = sp[Math.floor(sp.length * 0.95)] || peak, last = m[m.length - 1], from = Math.max(last[0], last[1] - 40);
    const clip = w => { let c = 0; for (let i = w * win, e = (w + 1) * win; i < e; i++) if (Math.abs(d[i]) > 0.985) c++; return c; };
    // Doğal biten seslendirmenin sonunda sessizlik olur; son 160 ms hâlâ yüksekse ses bir patlamayla ya da yarıda bitmiştir
    const abrupt = last[1] >= nW - 1 && Math.max(...Array.from(rms.subarray(Math.max(0, nW - 8), nW))) > peak * 0.45;
    for (let w = from; w < last[1]; w++) if (rms[w] > p95 * 1.25 || clip(w) > 3 || (abrupt && w >= nW - 8 && rms[w] > peak * 0.45)) {
      let s = w; while (s > last[0] && rms[s - 1] > th) s--; // patlamaya yapışık kısmı da al: önceki sessizliğe kadar geri git
      if ((w - s) * 0.02 > 0.5) s = w;                      // uzun bir sözse yalnızca patlamadan itibaren kes
      if (s > last[0]) last[1] = s; else m.pop();
      cutAt = s * win; break;
    }
    if (!m.length) return buf;
  }
  if (dropBursts) while (m.length > 1) { const L = m[m.length - 1], P = m[m.length - 2], len = (L[1] - L[0]) * 0.02, gap = (L[0] - P[1]) * 0.02;
    let mx = 0; for (let w = L[0]; w < L[1]; w++) mx = Math.max(mx, rms[w]);
    if ((len < 0.3 && gap > 0.35) || (len < 0.6 && gap > 0.8) || (mx < peak * 0.12 && gap > 0.3)) { cutAt = Math.min(cutAt, L[0] * win); m.pop(); } else break; }
  const endS = Math.min(d.length, cutAt, (m[m.length - 1][1] * win) + Math.round(sr * 0.35)), startS = Math.max(0, m[0][0] * win - Math.round(sr * 0.05));
  const len = endS - startS; if (len < sr * 0.2) return buf;
  const out = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, sr).createBuffer(1, len, sr), o = out.getChannelData(0);
  o.set(d.subarray(startS, endS));
  const fi = Math.min(len, Math.round(sr * 0.01)), fo = Math.min(len, Math.round(sr * 0.12));
  for (let i = 0; i < fi; i++) o[i] *= i / fi;
  for (let i = 0; i < fo; i++) o[len - 1 - i] *= i / fo;
  return out;
}
/** Hareketli kartı gerçek zamanda çizip video olarak kaydeder */
/** Sesin sonuna 1,5 sn sessizlik: kayıt durduğunda sesin son parçası kesilmesin, ses izi görüntüyle birlikte bitsin */
function padded(buf, ac) {
  const extra = Math.round(buf.sampleRate * 1.5), out = ac.createBuffer(buf.numberOfChannels, buf.length + extra, buf.sampleRate);
  for (let c = 0; c < buf.numberOfChannels; c++) out.getChannelData(c).set(buf.getChannelData(c));
  return out;
}
export function recordCard(full, style, onProgress, audio = null, signal = null) {
  const R = full._anim, plan = animPlan(R, style, audio?.duration || 0);
  return recordAnim({ w: full.width, h: full.height, total: plan.total, lead: plan.lead, draw: (x, t) => animFrame(x, full, R, plan, t) }, onProgress, audio, signal);
}
/** Herhangi bir animasyonu ({ w, h, total, lead, draw(ctx, t) }) gerçek zamanda çizip video olarak kaydeder */
export function recordAnim(A, onProgress, audio = null, signal = null) {
  return new Promise((resolve, reject) => {
    if (document.hidden) return reject(Object.assign(new Error('Uygulama arka planda; video kaydı yapılamadı.'), { name: 'Stalled' }));
    const type = cardVideoType(!!audio); if (!type) return reject(new Error('Bu tarayıcı video kaydını desteklemiyor.'));
    const c = document.createElement('canvas'); c.width = A.w; c.height = A.h;
    const x = c.getContext('2d'); A.draw(x, 0);
    const vs = c.captureStream(30); let ac = null, src = null, stream = vs;
    if (audio) { ac = new AudioContext(); ac.resume().catch(() => {}); const dest = ac.createMediaStreamDestination(); src = ac.createBufferSource(); src.buffer = padded(audio, ac); src.connect(dest); stream = new MediaStream([...vs.getVideoTracks(), ...dest.stream.getAudioTracks()]); }
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000, ...(audio ? { audioBitsPerSecond: 128_000 } : {}) }), parts = [];
    rec.ondataavailable = e => e.data.size && parts.push(e.data);
    let stalled = false, aborted = false, last = 0;
    const onVis = () => { if (document.hidden) { stalled = true; stop(); } };
    const onAbort = () => { aborted = true; stop(); };
    const stop = () => { if (rec.state !== 'inactive') rec.stop(); };
    document.addEventListener('visibilitychange', onVis); signal?.addEventListener('abort', onAbort);
    rec.onstop = () => { stream.getTracks().forEach(tr => tr.stop()); vs.getTracks().forEach(tr => tr.stop()); ac?.close(); document.removeEventListener('visibilitychange', onVis); signal?.removeEventListener('abort', onAbort);
      if (aborted) return reject(Object.assign(new Error('İptal edildi.'), { name: 'AbortError' }));
      if (stalled) return reject(Object.assign(new Error('Kayıt sırasında görüntü takıldı.'), { name: 'Stalled' }));
      resolve(fixRecordedVideo(new Blob(parts, { type: type.split(';')[0] }))); };
    rec.onerror = e => reject(e.error || new Error('Kayıt yapılamadı.'));
    rec.start(250); if (src) src.start(ac.currentTime + A.lead); const t0 = performance.now(), total = A.total + 0.2;
    const loop = now => { if (rec.state === 'inactive') return;
      if (last && now - last > 350) { stalled = true; return stop(); } // ekran kapandı ya da telefon yavaşladı: bu kayıt kullanılmaz
      last = now; const t = (now - t0) / 1000; A.draw(x, Math.min(t, A.total)); onProgress?.(Math.min(1, t / total)); if (t < total) requestAnimationFrame(loop); else stop(); };
    requestAnimationFrame(loop);
  });
}

const toBlob = c => new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('Görsel hazırlanamadı.'))), 'image/png'));
function loadPrefs() { try { return normalize(JSON.parse(localStorage.getItem(PREF_KEY) || '{}')); } catch { return normalize(); } }
function savePrefs(o) {
  // Fotoğraf hiçbir yere kaydedilmez; bir sonraki kartta fotoğraf zemini yerine degrade gelir
  try { const { photo, ...rest } = o; localStorage.setItem(PREF_KEY, JSON.stringify({ ...rest, bg: rest.bg === 'foto' ? 'renk' : rest.bg })); } catch { /* özel pencerede yazılamayabilir */ }
}

// Telefonlarda ses yalnızca dokunuş anında açılan ses bağlamıyla çalar: dokunur dokunmaz açılır, sonra kullanılır
let AC = null;
export function audioCtx() { if (!AC || AC.state === 'closed') AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume().catch(() => {}); return AC; }
// ---- Arka planda seslendirme: pencere kapansa da sürer, biten ses saklanır ve haber verilir
const VJOBS = new Map(); // anahtar → { state: 'busy' | 'done' | 'error', promise }
let voiceView = null; // açık pencere: { key(), apply(key, pcm) }
const vHash = t => { let a = 5381, b = 52711; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = (a * 33) ^ c; b = (b * 33) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
const vPath = key => '/ses-alinti/' + vHash(key);
async function vStoreGet(key) { try { const c = await caches.open('satir-izi-sesler-2'); const r = await c.match(vPath(key)); return r ? await r.json() : null; } catch { return null; } }
async function vStorePut(key, pcm) { try { const c = await caches.open('satir-izi-sesler-2'); await c.put(vPath(key), new Response(JSON.stringify(pcm), { headers: { 'Content-Type': 'application/json' } })); } catch { /* */ } }
function startVoiceJob(key, req, h, title) {
  const old = VJOBS.get(key); if (old && old.state !== 'error') return old;
  let msPer = 45; try { msPer = +localStorage.getItem('satir-izi-tts-mspc') || 45; } catch { /* */ }
  const job = { state: 'busy', started: Date.now(), expect: Math.max(4000, 2500 + req.text.length * msPer) };
  job.promise = speakText(req).then(async pcm => {
    job.state = 'done'; try { localStorage.setItem('satir-izi-tts-mspc', String(Math.round(Math.max(10, (Date.now() - job.started - 2500) / Math.max(1, req.text.length))))); } catch { /* */ }
    await vStorePut(key, pcm);
    const here = voiceView && voiceView.key() === key;
    if (here) voiceView.apply(key, pcm);
    else {
      toast(`“${title}” alıntısının sesi hazır.`, { action: () => openShareDialog(h, { voice: true }), actionLabel: 'Aç', duration: 12000 });
      if (document.hidden && 'Notification' in window && Notification.permission === 'granted') navigator.serviceWorker?.ready.then(r => r.showNotification('Ses hazır', { body: `“${title}” alıntısının seslendirmesi tamamlandı.`, tag: 'ses-' + h.id, icon: 'assets/icons/icon-192.png' })).catch(() => {});
    }
    return pcm;
  }, e => { job.state = 'error'; if (!(voiceView && voiceView.key() === key)) toast('Ses oluşturulamadı: ' + (e.message || e), { type: 'error' }); throw e; });
  VJOBS.set(key, job); return job;
}

export function openShareDialog(h, { voice = false } = {}) {
  const book = bookById(h.bookId) || {};
  const st = loadPrefs();
  if (st.bg === 'kapak' && !book.cover) st.bg = 'renk';
  if (st.layout === 'kapak' && !book.cover) st.layout = 'klasik';
  const preview = el('div', { class: 'share-preview' });
  const note = el('p', { class: 'muted small share-note', hidden: true });
  let current = null, queued = false, stopAnim = null, voiceBuf = null, voiceKey = '', reel = null;
  // Reels: açılış cümlesi ve vurgular alıntıya özel saklanır (yalnızca bu cihazda)
  const RH_KEY = 'satir-izi-reel:' + h.id;
  const rh = (() => { try { const v = JSON.parse(localStorage.getItem(RH_KEY) || 'null'); if (v && typeof v === 'object') return { hook: String(v.hook || ''), hooks: Array.isArray(v.hooks) ? v.hooks.map(String) : [], q: String(v.q || ''), hl: Array.isArray(v.hl) ? v.hl.map(String) : [], auto: !!v.auto }; } catch { /* */ } return { hook: '', hooks: [], q: '', hl: [], auto: false }; })();
  const saveRH = () => { try { localStorage.setItem(RH_KEY, JSON.stringify(rh)); } catch { /* */ } };
  let reelCover;
  const makeReel = async (alt = null) => {
    if (reelCover === undefined) { const img = book.cover ? await loadCover(book.cover) : null; reelCover = img ? prepCover(img) : null; }
    await document.fonts.load('800 100px "Plus Jakarta Sans"', 'ŞĞİ şğı').catch(() => null);
    const narr = vs.mode !== 'yok' && voiceBuf ? voiceBuf.duration : 0;
    const all = ttsText().length, qLen = quoteTts().length, pre = narr && vs.mode === 'ai' ? hookTts().length / Math.max(all, 1) : 0;
    const speakFrac = narr && vs.mode === 'ai' ? Math.min(1 - pre, qLen / Math.max(all, 1)) : 1;
    return buildReel({ style: alt ? alt.style : st.motion, theme: alt ? alt.theme : st.reelTheme, fx: st.reelFx, text: h.text, title: st.show.title ? book.title || '' : '', author: st.show.author ? book.author || '' : '', page: st.show.page ? h.page : '',
      cov: st.show.cover ? reelCover : null, brand: st.show.brand ? (igHandle() ? '@' + igHandle() : appName()) : '', hook: rh.hook, highlights: rh.hl, question: rh.q, narr, narrPre: pre, speakFrac });
  };
  const lsGet = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } };
  const vs = { mode: voice || lsGet('satir-izi-voice-mode', 'yok') === 'ai' ? 'ai' : 'yok', voice: lsGet('satir-izi-voice', 'Sulafat'), style: lsGet('satir-izi-voice-style', 'sakin'), speed: lsGet('satir-izi-voice-speed', 'normal'), withTitle: true };
  const canMove = !!cardVideoType();
  if (!canMove) st.motion = 'yok';
  const status = el('p', { class: 'muted small story-status', hidden: true });
  const render = async () => {
    if (queued) return; queued = true;
    await new Promise(r => requestAnimationFrame(r)); queued = false;
    const cv = await drawCard(h, { ...st, anim: st.motion !== 'yok' });
    if (closed) return;
    current = cv; stopAnim?.(); stopAnim = null;
    let shown = cv; reel = null;
    if (isReel(st.motion)) { reel = await makeReel(); shown = document.createElement('canvas'); stopAnim = playReel(shown, reel); }
    else if (st.motion !== 'yok' && cv._anim) { shown = document.createElement('canvas'); shown.width = cv.width; shown.height = cv.height; stopAnim = playCard(shown, cv, st.motion, vs.mode !== 'yok' ? voiceBuf : null, { mute: true }); }
    shownRef = shown; voiceRow.hidden = st.motion === 'yok'; reelBox.hidden = !isReel(st.motion); drawReelSw(); fxCk.checked = st.reelFx; if (isReel(st.motion)) autoHints(); if (dlgRef) syncControls();
    shown.classList.add('share-canvas');
    shown.setAttribute('role', 'img');
    shown.setAttribute('aria-label', 'Alıntı kartı önizlemesi');
    preview.replaceChildren(shown);
    if (shareBtn) updBtns();
    schedulePrep();
    const msgs = [];
    if (cv.dataset.cover === 'fail') msgs.push('Kitabın kapağı karta eklenemiyor: kapak, izin vermeyen bir siteden bağlantı olarak kaydedilmiş. Kitabı düzenleyip kapağı fotoğraf olarak yükleyebilirsin.');
    if (st.bg === 'foto' && !st.photo) msgs.push('Arka plan için “Fotoğraf seç”e dokun.');
    if (cv.dataset.palette === 'fallback' && cv.dataset.cover !== 'fail') msgs.push('Kapağın renkleri okunamadı; Gece paleti kullanıldı.');
    note.hidden = !msgs.length; note.textContent = msgs.join(' ');
    savePrefs(st);
    markPreset?.(); drawThumbs?.();
  };
  const seg = (items, get, set, { iconsOnly = false } = {}) => {
    const wrapEl = el('div', { class: 'chips seg share-seg', role: 'group' });
    for (const it of items) {
      const b = el('button', { type: 'button', class: 'chip-btn chip-sm', 'aria-pressed': String(get() === it.id), title: it.label, 'aria-label': it.label, 'data-id': it.id },
        it.icon ? icon(it.icon, { size: 18 }) : null, iconsOnly ? null : it.label);
      b.onclick = () => { set(it.id); wrapEl.querySelectorAll('button').forEach(z => z.setAttribute('aria-pressed', String(z === b))); render(); };
      wrapEl.append(b);
    }
    wrapEl._sync = () => wrapEl.querySelectorAll('button').forEach(z => z.setAttribute('aria-pressed', String(get() === z.dataset.id)));
    return wrapEl;
  };
  const row = (label, control) => el('div', { class: 'share-row' }, el('span', { class: 'field-label' }, label), control);
  let coverRowWrap; // aşağıda (paletler hazır olunca görünür)

  // Renk örnekleri + özel renk
  const swatches = el('div', { class: 'share-swatches', role: 'group', 'aria-label': 'Renk' });
  const coverRow = el('div', { class: 'share-coverpal', role: 'group', 'aria-label': 'Kapakla uyumlu renkler', hidden: true });
  let coverPal = null;
  const drawSwatches = () => {
    if (coverPal) coverRow.replaceChildren(...COVER_THEMES.map(ct => {
      const t = coverPal[ct.id];
      const b = el('button', { type: 'button', class: 'chip-btn chip-sm share-cp', 'aria-pressed': String(!st.custom && st.theme === ct.id), title: `Kapakla uyumlu: ${ct.label}` }, el('span', { class: 'share-cp-dot', 'aria-hidden': 'true' }), ct.label);
      const dot = b.firstChild; dot.style.background = `linear-gradient(135deg, ${t.bg} 50%, ${t.bg2} 50%)`; dot.style.setProperty('--dot', t.accent);
      b.onclick = () => { st.theme = ct.id; st.custom = null; drawSwatches(); render(); };
      return b;
    }));
    swatches.replaceChildren(...THEMES.map(t => {
      const b = el('button', { type: 'button', class: 'share-sw', title: t.label, 'aria-label': t.label, 'aria-pressed': String(!st.custom && st.theme === t.id) });
      b.style.background = `linear-gradient(135deg, ${t.bg} 50%, ${t.bg2} 50%)`;
      b.style.setProperty('--dot', t.accent);
      b.onclick = () => { st.theme = t.id; st.custom = null; drawSwatches(); render(); };
      return b;
    }));
  };
  coverRowWrap = el('div', { class: 'share-row', hidden: true }, el('span', { class: 'field-label' }, 'Kapakla uyumlu'), coverRow);
  drawSwatches();
  // Kapak yüklenince (izin veren kaynaktansa) kapakla uyumlu paletler hazırlanır
  if (book.cover) loadCover(book.cover).then(img => {
    coverPal = img ? coverPalettes(img) : null;
    if (coverPal) { coverRow.hidden = false; coverRowWrap.hidden = false; drawSwatches(); }
  });
  if (st.theme.startsWith('kapak-') && !book.cover) st.theme = 'gece';
  const bgColor = el('input', { type: 'color', value: st.custom?.bg || '#2b4c7e', 'aria-label': 'Özel arka plan rengi' });
  const inkColor = el('input', { type: 'color', value: st.custom?.ink || '#ffffff', 'aria-label': 'Özel yazı rengi' });
  const inkAuto = el('input', { type: 'checkbox', checked: !st.custom?.ink });
  const applyCustom = () => { st.custom = { bg: bgColor.value, ink: inkAuto.checked ? null : inkColor.value }; inkColor.disabled = inkAuto.checked; drawSwatches(); render(); };
  bgColor.addEventListener('input', applyCustom);
  inkColor.addEventListener('input', () => { inkAuto.checked = false; applyCustom(); });
  inkAuto.addEventListener('change', applyCustom);
  inkColor.disabled = inkAuto.checked;
  const custom = el('div', { class: 'share-custom' },
    el('label', {}, bgColor, el('span', {}, 'Zemin')),
    el('label', {}, inkColor, el('span', {}, 'Yazı')),
    el('label', { class: 'check' }, inkAuto, 'Yazı rengi otomatik'));

  // Fotoğraf: yalnızca bu pencerede bellekte tutulur, hiçbir yere kaydedilmez veya gönderilmez
  const photoIn = el('input', { type: 'file', accept: 'image/*', hidden: true });
  const bgItems = BACKGROUNDS.filter(b => b.id !== 'kapak' || book.cover);
  const bgSeg = seg(bgItems, () => st.bg, v => { st.bg = v; if (v === 'foto' && !st.photo) photoIn.click(); });
  photoIn.addEventListener('change', async () => {
    const f = photoIn.files?.[0]; if (!f) return;
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Görsel açılamadı.')); i.src = URL.createObjectURL(f); });
      if (st.photo?.src?.startsWith('blob:')) URL.revokeObjectURL(st.photo.src);
      st.photo = img; st.bg = 'foto';
      bgSeg.querySelectorAll('button').forEach(z => z.setAttribute('aria-pressed', String(z.dataset.id === 'foto')));
      render();
    } catch (e) { toast(e.message, { type: 'error' }); }
  });
  const photoBtn = button('Fotoğraf seç', { small: true, icon: 'image', onClick: () => photoIn.click() });

  const show = (key, label) => {
    const c = el('input', { type: 'checkbox', checked: st.show[key] });
    c.addEventListener('change', () => { st.show[key] = c.checked; render(); });
    return el('label', { class: 'check' }, c, label);
  };

  // Şablonlar: küçük önizlemelerle; seçili olan o anki ayarlardan anlaşılır
  const presets = PRESETS.filter(p => !p.cover || book.cover);
  const presetBox = el('div', { class: 'share-presets', role: 'group', 'aria-label': 'Şablonlar' });
  const presetBtns = presets.map(p => {
    const b = el('button', { type: 'button', class: 'share-preset', 'aria-pressed': 'false' }, el('span', { class: 'sp-thumb' }), el('span', { class: 'sp-label' }, p.label));
    b.onclick = () => { Object.assign(st, presetFor(p, !!book.cover)); st.custom = null; drawSwatches(); syncControls(); render(); };
    presetBox.append(b); return b;
  });
  const markPreset = () => presets.forEach((p, i) => { const o = presetFor(p, !!book.cover); presetBtns[i].setAttribute('aria-pressed', String(!st.custom && Object.entries(o).every(([k, v]) => st[k] === v))); });
  let thumbsFor = '';
  const drawThumbs = async () => {
    if (thumbsFor === st.format) return; thumbsFor = st.format;
    for (const [i, p] of presets.entries()) {
      const cv = await drawCard(h, { ...st, ...presetFor(p, !!book.cover), custom: null, photo: null, size: st.size });
      const t = presetBtns[i].firstChild; t.style.aspectRatio = `${cv.width} / ${cv.height}`;
      const sm = document.createElement('canvas'); const k = 160 / cv.width; sm.width = 160; sm.height = Math.round(cv.height * k);
      sm.getContext('2d').drawImage(cv, 0, 0, sm.width, sm.height); t.replaceChildren(sm);
    }
  };
  // Şablon seçilince açık kontrollerin de güncellenmesi için: seg düğmeleri yeniden işaretlenir
  const syncControls = () => dlgRef?.querySelectorAll('.share-seg').forEach(g => g._sync?.());
  let dlgRef = null;

  const panels = {
    duzen: el('div', { class: 'share-panel' },
      row('Düzen', seg(LAYOUTS.filter(l => l.id !== 'kapak' || book.cover), () => st.layout, v => { st.layout = v; })),
      row('Hizalama', seg(ALIGNS, () => st.align, v => { st.align = v; }, { iconsOnly: true }))),
    renk: el('div', { class: 'share-panel', hidden: true },
      coverRowWrap,
      row('Renk', swatches),
      row('Arka plan', el('div', { class: 'share-inline' }, bgSeg, photoBtn, photoIn)),
      row('Özel renk', custom)),
    yazi: el('div', { class: 'share-panel', hidden: true },
      row('Yazı tipi', seg(FONTS, () => st.font, v => { st.font = v; })),
      row('Yazı boyutu', seg(SIZES, () => st.size, v => { st.size = v; })),
      book.cover ? row('Kapak köşesi', seg(CORNERS, () => st.corner, v => { st.corner = v; })) : null,
      row('Kartta görünsün', el('div', { class: 'share-checks' },
        show('title', 'Kitap adı'), show('author', 'Yazar'), show('page', 'Sayfa'),
        book.cover ? show('cover', 'Küçük kapak') : null, show('brand', igHandle() ? `@${igHandle()} imzası` : `“${appName()}” imzası`)))),
  };
  const tabs = el('div', { class: 'share-tabs', role: 'tablist' });
  for (const [k, label] of [['duzen', 'Düzen'], ['renk', 'Renk ve zemin'], ['yazi', 'Yazı']]) {
    const t = el('button', { type: 'button', role: 'tab', class: 'share-tab', 'aria-selected': String(k === 'duzen'), 'data-tab': k }, label);
    t.onclick = () => { tabs.querySelectorAll('button').forEach(z => z.setAttribute('aria-selected', String(z === t))); for (const [pk, p] of Object.entries(panels)) p.hidden = pk !== k; };
    tabs.append(t);
  }

  const fileName = () => `satir-izi-${slugify(book.title || 'alinti')}${h.page ? '-s' + h.page : ''}.png`;
  const canShareFiles = !!(navigator.canShare && navigator.share);
  // ---- Video, ayarlar durunca arka planda önceden hazırlanır; Paylaş'a basınca beklemeden gider
  let prep = null, prepT = 0;
  const vName = blob => fileName().replace(/\.png$/, blob.type.includes('mp4') ? '.mp4' : '.webm');
  const cardSig = () => { const { photo, ...o } = st; return JSON.stringify([o, photo ? photo.src : '', vs.mode !== 'yok' ? voiceKey : '', isReel(st.motion) ? rh : '']); };
  const prepFresh = () => prep && prep.sig === cardSig();
  const startPrep = () => {
    if (st.motion === 'yok' || !(isReel(st.motion) ? reel : current?._anim) || closed) return null; if (prepFresh()) return prep;
    prep?.ctrl.abort(); // eski ayarlarla süren kayıt durdurulur
    const my = { sig: cardSig(), p: 0, blob: null, ctrl: new AbortController() };
    const anim = reel, onP = q => { my.p = q; if (prep === my) updBtns(); }, au = vs.mode !== 'yok' ? voiceBuf : null;
    const run = (tries) => (anim ? recordAnim(anim, onP, au, my.ctrl.signal) : recordCard(current, st.motion, onP, au, my.ctrl.signal))
      .catch(e => { if (e?.name === 'Stalled' && tries > 0 && !closed && prep === my) return waitVisible().then(() => { my.p = 0; return run(tries - 1); }); throw e; });
    my.promise = run(3).then(b => { my.blob = b; if (prep === my) updBtns(); return b; }, e => { if (prep === my) prep = null; updBtns(); throw e; });
    my.promise.catch(() => {}); // arka plandaki kayıt iptal edilirse sessizce biter
    prep = my; updBtns(); return my;
  };
  const waitVisible = () => new Promise(r => { if (!document.hidden) return setTimeout(r, 300); const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); setTimeout(r, 400); } }; document.addEventListener('visibilitychange', f); });
  const schedulePrep = () => { clearTimeout(prepT); if (prep && !prepFresh()) { prep.ctrl.abort(); prep = null; } updBtns(); }; // ayar değişince eski video geçersiz; yenisi 'Videoyu oluştur' ile
  const videoReady = () => st.motion !== 'yok' && prepFresh() && !!prep.blob;
  const needCreate = () => st.motion !== 'yok' && !videoReady();
  const baseLabel = () => needCreate() ? 'Videoyu oluştur' : canShareFiles ? (st.motion !== 'yok' ? 'Videoyu paylaş' : 'Paylaş') : (st.motion !== 'yok' ? 'Video indir' : 'PNG indir');
  const updBtns = () => {
    if (!shareBtn) return;
    const busy = st.motion !== 'yok' && prepFresh() && !prep.blob, pct = busy ? Math.round(prep.p * 100) : 0;
    shareBtn.lastChild.textContent = busy ? `Video oluşuyor %${pct}` : baseLabel();
    shareBtn.classList.toggle('btn-progress', busy); shareBtn.style.setProperty('--p', pct + '%'); shareBtn.disabled = busy || working;
    if (dlBtn) { dlBtn.hidden = needCreate(); }
    const waitVoice = st.motion !== 'yok' && vs.mode !== 'yok' && !voiceBuf;
    status.hidden = st.motion === 'yok'; status.textContent = busy ? `Video oluşuyor… %${pct} · Bu sırada ekranı kapatma ya da başka uygulamaya geçme.`
      : videoReady() ? '✓ Video hazır, paylaşabilir ya da indirebilirsin.' : waitVoice ? 'Önce sesi oluştur, sonra “Videoyu oluştur”a bas.' : 'Ayarlar tamamsa “Videoyu oluştur”a bas.';
  };
  const output = async () => { // hareket seçiliyse video, değilse PNG
    if (st.motion !== 'yok' && (isReel(st.motion) ? reel : current?._anim)) { clearTimeout(prepT); const pj = startPrep(); updBtns(); const blob = pj.blob || await pj.promise; return { blob, name: vName(blob) }; }
    return { blob: await toBlob(current), name: fileName() };
  };
  let shownRef = null;
  let working = false;
  // Instagram açıklaması: düzenlenebilir; Paylaş'a dokununca panoya kopyalanır (Instagram paylaşılan metni almaz)
  const capBox = el('textarea', { class: 'share-caption', rows: 5, maxlength: 2200, 'aria-label': 'Instagram açıklaması' }, captionFor(h));
  const capCopy = button('Kopyala', { small: true, icon: 'copy', onClick: async () => toast(await copyCaption(capBox.value) ? 'Açıklama panoya kopyalandı.' : 'Kopyalanamadı.') });
  const capFold = el('details', { class: 'share-more share-cap' }, el('summary', {}, 'Instagram açıklaması'),
    el('p', { class: 'muted small' }, 'Paylaş’a dokununca bu metin panoya kopyalanır; Instagram’da açıklama alanına yapıştır. Etiketleri Ayarlar › Instagram’dan değiştirebilirsin.'),
    capBox, el('div', { class: 'row-actions end' }, capCopy));
  const shareFile = async (file) => navigator.share({ files: [file], title: book.title || 'Alıntı', text: `“${h.text.slice(0, 200)}${h.text.length > 200 ? '…' : ''}” — ${book.author || ''}, ${book.title || ''}` });
  const shareBtn = button(canShareFiles ? 'Paylaş' : 'PNG indir', { variant: 'primary', icon: canShareFiles ? 'share' : 'download', onClick: async () => {
    if (working) return;
    if (needCreate()) { // önce video oluşturulur; bitince düğme "Videoyu paylaş" olur
      if (vs.mode !== 'yok' && !voiceBuf) return toast('Önce sesi oluştur ya da sesi “Sessiz” yap.', { type: 'error' });
      const pj = startPrep(); if (!pj) return; pj.promise.then(() => toast('Video hazır.'), e => { if (e?.name !== 'AbortError') toast('Video oluşturulamadı: ' + (e.message || e), { type: 'error' }); });
      return;
    }
    working = true; shareBtn.disabled = true; updBtns();
    let file = null;
    const copied = canShareFiles ? await copyCaption(capBox.value).catch(() => false) : false;
    try {
      const waited = false;
      const { blob, name } = await output();
      file = new File([blob], name, { type: blob.type });
      if (canShareFiles && navigator.canShare({ files: [file] })) {
        if (waited) { // uzun beklemeden sonra tarayıcı paylaşımı reddedebilir: tek dokunuşla paylaşılır
          working = false; shareBtn.disabled = false; updBtns();
          return toast('Video hazır.', { action: () => shareFile(file).catch(() => {}), actionLabel: 'Şimdi paylaş', duration: 15000 });
        }
        await shareFile(file);
        if (copied) toast('Açıklama panoya kopyalandı; Instagram’da yapıştır.', { duration: 6000 });
        await afterShared(h);
      } else { download(name, blob); toast(st.motion !== 'yok' ? 'Video indirildi.' : 'Kart indirildi.', { action: () => afterShared(h), actionLabel: 'Paylaşıldı say', duration: 10000 }); }
    } catch (e) {
      if (e?.name === 'NotAllowedError' && file) toast('Video hazır.', { action: () => shareFile(file).catch(() => {}), actionLabel: 'Şimdi paylaş', duration: 15000 });
      else if (e?.name !== 'AbortError') toast('Paylaşılamadı: ' + (e.message || e), { type: 'error' });
    }
    finally { working = false; shareBtn.disabled = false; updBtns(); }
  } });
  const dlBtn = canShareFiles ? button('İndir', { icon: 'download', onClick: async () => { if (working || needCreate()) return; working = true; shareBtn.disabled = true; updBtns(); try { const { blob, name } = await output(); download(name, blob); toast(st.motion !== 'yok' ? 'Video indirildi.' : 'Kart indirildi.'); } catch (e) { toast('İndirilemedi: ' + (e.message || e), { type: 'error' }); } finally { working = false; shareBtn.disabled = false; updBtns(); } } }) : null;
  // ---- Seslendirme: yapay zekâ sesi ya da kendi sesin
  const voiceInfo = el('span', { class: 'muted small' });
  // seslendirme: [açılış cümlesi] + alıntı + [yazar, kitap]
  const quoteTts = () => { const t = h.text.trim().replace(/\s+/g, ' '); return /[.!?…"”»]$/.test(t) ? t : t + '.'; };
  const hookTts = () => { if (!isReel(st.motion) || !st.reelHookVoice || !rh.hook) return ''; const k = rh.hook.trim(); return (/[.!?…]$/.test(k) ? k : k + '.') + ' '; };
  const ttsText = () => { const end = hookTts() + quoteTts(); return vs.withTitle && (book.title || book.author) ? `${end} ${[book.author, book.title].filter(Boolean).join(', ')}.` : end; };
  const setBuf = (buf, key, label) => { voiceBuf = buf; voiceKey = key; voiceInfo.textContent = buf ? `${label} hazır (${Math.round(buf.duration)} sn).` : ''; listenBtn.hidden = !buf; render(); };
  const voiceErr = e => { const m = (e?.message || String(e)), hint = e?.hint || ''; voiceInfo.replaceChildren(el('span', { class: 'voice-err' }, m, hint ? el('small', {}, hint) : null)); toast(m, { type: 'error' }); };
  const curKey = () => [h.id, vs.voice, vs.style, vs.speed, ttsText()].join('|');
  let closed = false;
  const waitJob = async (job, key) => {
    genBtn.disabled = true;
    // Ses servisi ilerleme bildirmez: önceki işlerin hızından tahmini yüzde (bitince %100)
    const tick = () => { if (closed || job.state !== 'busy') return; const p = Math.min(95, Math.round((Date.now() - job.started) / job.expect * 100));
      voiceInfo.replaceChildren(el('span', { class: 'vprog' }, el('i', { style: `width:${p}%` })), ` Ses oluşturuluyor… %${p} · Bu ekranı kapatıp gezinebilirsin, hazır olunca haber vereceğim.`); setTimeout(tick, 250); };
    tick();
    try { const pcm = await job.promise; if (!closed && curKey() === key && voiceKey !== key) setBuf(await toAudioBuffer(pcm), key, 'Ses'); }
    catch (e) { if (!closed && curKey() === key) voiceErr(e); }
    finally { if (!closed) genBtn.disabled = false; }
  };
  /** Bu ayarlarla daha önce oluşturulmuş ya da oluşmakta olan ses varsa onu kullanır */
  const tryLoad = async () => {
    if (vs.mode !== 'ai') return; const key = curKey(); if (voiceBuf && voiceKey === key) return;
    const job = VJOBS.get(key); if (job?.state === 'busy') return waitJob(job, key);
    const pcm = await vStoreGet(key); if (pcm && !closed && curKey() === key) setBuf(await toAudioBuffer(pcm), key, 'Ses');
  };
  const makeAI = async () => {
    if (!hasApiKey()) return toast('Seslendirme için Ayarlar’dan Gemini API anahtarını gir.', { type: 'error' });
    const key = curKey(); if (voiceBuf && voiceKey === key) return;
    const stored = await vStoreGet(key); if (stored) return setBuf(await toAudioBuffer(stored), key, 'Ses');
    if ('Notification' in window && Notification.permission === 'default') { try { Notification.requestPermission(); } catch { /* */ } }
    waitJob(startVoiceJob(key, { text: ttsText(), voice: vs.voice, style: vs.style, speed: vs.speed }, h, book.title || 'Alıntı'), key);
  };
  const genBtn = button('Sesi oluştur', { small: true, icon: 'sparkle', onClick: makeAI });
  let micRec = null;
  const recBtn = button('Kaydı başlat', { small: true, icon: 'mic', onClick: async () => {
    if (micRec) { micRec.stop(); return; }
    try {
      const ms = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }), parts = [];
      micRec = new MediaRecorder(ms); micRec.ondataavailable = e => e.data.size && parts.push(e.data);
      micRec.onstop = async () => { ms.getTracks().forEach(t => t.stop()); micRec = null; recBtn.lastChild.textContent = 'Yeniden kaydet'; recBtn.classList.remove('rec-on');
        try { setBuf(await toAudioBuffer(new Blob(parts, { type: parts[0]?.type || 'audio/webm' })), 'mic' + Date.now(), 'Kaydın'); } catch { toast('Kayıt okunamadı.', { type: 'error' }); } };
      micRec.start(); recBtn.lastChild.textContent = 'Kaydı bitir'; recBtn.classList.add('rec-on'); voiceInfo.textContent = 'Kaydediliyor… Alıntıyı oku, bitince “Kaydı bitir”e bas.';
    } catch { toast('Mikrofona erişilemedi. Tarayıcıdan mikrofon izni ver.', { type: 'error' }); }
  } });
  const listenBtn = button('Dinle', { small: true, variant: 'ghost', icon: 'play', onClick: () => {
    if (!voiceBuf || !shownRef) return;
    if (reel) { stopAnim?.(); stopAnim = playReel(shownRef, reel, { audio: voiceBuf, ac: audioCtx(), once: true, onEnd: () => render() }); return; }
    if (!current?._anim) return; stopAnim?.(); stopAnim = playCard(shownRef, current, st.motion, voiceBuf, { once: true, onEnd: () => render() });
  } });
  listenBtn.hidden = true;
  const saveV = () => { try { localStorage.setItem('satir-izi-voice', vs.voice); localStorage.setItem('satir-izi-voice-style', vs.style); localStorage.setItem('satir-izi-voice-speed', vs.speed); } catch { /* */ } if (vs.mode === 'ai') { if (voiceBuf) setBuf(null, '', ''); tryLoad(); } };
  // Ses listesi: her sesin örneği bir kez oluşturulur ve tarayıcıda saklanır; sonra hemen çalar
  const SAMPLE = 'Okumak, insanın kendi içine açılan bir penceredir.';
  const sKey = v => `/ses-ornek/${v}/${vs.style}/${vs.speed}`;
  const sGet = async v => { try { const c = await caches.open('satir-izi-sesler-2'); const r = await c.match(sKey(v)); return r ? await r.json() : null; } catch { return null; } };
  const sPut = async (v, pcm) => { try { const c = await caches.open('satir-izi-sesler-2'); await c.put(sKey(v), new Response(JSON.stringify(pcm), { headers: { 'Content-Type': 'application/json' } })); } catch { /* */ } };
  let sampleSrc = null, playingId = '';
  const stopSample = () => { try { sampleSrc?.stop(); } catch { /* */ } sampleSrc = null; playingId = ''; voiceList.querySelectorAll('.vplay').forEach(b => b.classList.remove('on')); };
  const playSample = async (v, btn) => {
    audioCtx(); // dokunuş anında sesi aç
    if (playingId === v) return stopSample();
    stopSample(); let pcm = await sGet(v);
    if (!pcm) { if (!hasApiKey()) return toast('Örnekler için Ayarlar’dan Gemini API anahtarını gir.', { type: 'error' });
      btn.classList.add('busy'); try { pcm = await speakText({ text: SAMPLE, voice: v, style: vs.style, speed: vs.speed }); await sPut(v, pcm); }
      catch (e) { btn.classList.remove('busy'); voiceErr(e); return; }
      btn.classList.remove('busy'); btn.closest('.vitem')?.classList.add('ready'); }
    const ac = audioCtx(); await ac.resume().catch(() => {});
    const buf = await toAudioBuffer(pcm); sampleSrc = ac.createBufferSource(); sampleSrc.buffer = buf; sampleSrc.connect(ac.destination);
    playingId = v; btn.classList.add('on'); sampleSrc.onended = () => { if (playingId === v) stopSample(); }; sampleSrc.start();
  };
  const voiceList = el('div', { class: 'vlist', role: 'radiogroup', 'aria-label': 'Ses' });
  const drawVoices = async () => {
    const mk = v => { const pick = el('button', { type: 'button', class: 'vpick', role: 'radio', 'aria-checked': String(vs.voice === v.id) }, el('b', {}, v.label), el('small', {}, v.id));
      pick.onclick = () => { vs.voice = v.id; voiceList.querySelectorAll('.vpick').forEach(z => z.setAttribute('aria-checked', String(z === pick))); saveV(); };
      const play = el('button', { type: 'button', class: 'vplay', 'aria-label': `${v.label} sesini dinle`, title: 'Örnek dinle' }, icon('play', { size: 16 }));
      play.onclick = () => playSample(v.id, play);
      return el('div', { class: 'vitem', 'data-v': v.id }, pick, play); };
    voiceList.replaceChildren(el('span', { class: 'vgh' }, 'Kadın sesleri'), ...TTS_VOICES.filter(v => v.g === 'k').map(mk), el('span', { class: 'vgh' }, 'Erkek sesleri'), ...TTS_VOICES.filter(v => v.g === 'e').map(mk));
    for (const v of TTS_VOICES) if (await sGet(v.id)) voiceList.querySelector(`[data-v="${v.id}"]`)?.classList.add('ready');
  };
  drawVoices();
  const miniSeg = (items, key) => { const w = el('div', { class: 'chips seg share-seg', role: 'group' }, ...items.map(([id, l]) => { const b = el('button', { type: 'button', class: 'chip-btn chip-sm', 'aria-pressed': String(vs[key] === id) }, l);
    b.onclick = () => { vs[key] = id; w.querySelectorAll('button').forEach(z => z.setAttribute('aria-pressed', String(z === b))); saveV(); stopSample(); drawVoices(); }; return b; })); return w; };
  const voiceChips = el('div', { class: 'voice-pick' }, el('span', { class: 'field-label' }, 'Ses (▶ ile örneğini dinle)'), voiceList,
    el('small', { class: 'muted' }, 'Her örnek ilk dinleyişte bir kez oluşturulur, sonra telefonunda saklanır. Yeşil noktalı seslerin örneği hazır.'),
    el('span', { class: 'field-label' }, 'Okuma tarzı'), miniSeg(TTS_STYLES.map(x => [x.id, x.label]), 'style'),
    el('span', { class: 'field-label' }, 'Hız'), miniSeg([['yavas', 'Yavaş'], ['normal', 'Normal'], ['hizli', 'Biraz hızlı']], 'speed'));
  const titleCk = el('input', { type: 'checkbox', checked: true }); titleCk.onchange = () => { vs.withTitle = titleCk.checked; if (vs.mode === 'ai') { setBuf(null, '', ''); tryLoad(); } };
  const aiBox = el('div', { class: 'voice-box', hidden: vs.mode !== 'ai' }, voiceChips, el('label', { class: 'check' }, titleCk, 'Sonunda yazarı ve kitap adını da oku'), el('div', { class: 'share-inline' }, genBtn));
  const micBox = el('div', { class: 'voice-box', hidden: true }, el('p', { class: 'muted small' }, 'Kendi sesinle oku; yazı, kaydının uzunluğuna göre akar.'), el('div', { class: 'share-inline' }, recBtn));
  const modeSeg = el('div', { class: 'chips seg share-seg', role: 'group' }, ...[['yok', 'Sessiz'], ['ai', 'Yapay zekâ sesi'], ['mic', 'Kendi sesim']].map(([id, l]) => {
    const b = el('button', { type: 'button', class: 'chip-btn chip-sm', 'aria-pressed': String(vs.mode === id) }, l);
    b.onclick = () => { vs.mode = id; try { localStorage.setItem('satir-izi-voice-mode', id === 'ai' ? 'ai' : 'yok'); } catch { /* */ } modeSeg.querySelectorAll('button').forEach(z => z.setAttribute('aria-pressed', String(z === b))); aiBox.hidden = id !== 'ai'; micBox.hidden = id !== 'mic'; setBuf(null, '', ''); tryLoad(); }; return b; }));
  const voiceRow = el('div', { class: 'share-row voice-row', hidden: st.motion === 'yok' }, el('span', { class: 'field-label' }, 'Ses'), el('div', {}, modeSeg, aiBox, micBox, el('div', { class: 'share-inline voice-status' }, voiceInfo, listenBtn)));
  // ---- Reels ayarları: açılış cümlesi + vurgulanacak ifadeler (elle ya da yapay zekâ önerisiyle)
  let rhT = 0;
  const rhChanged = () => { saveRH(); clearTimeout(rhT); rhT = setTimeout(render, 500); };
  const hookIn = el('input', { type: 'text', class: 'input', maxlength: 90, placeholder: 'Örn. Bu satırlar sana ne düşündürüyor?', value: rh.hook, 'aria-label': 'Açılış cümlesi' });
  hookIn.addEventListener('input', () => { rh.hook = hookIn.value.trim(); rhChanged(); });
  const hlIn = el('textarea', { class: 'input', rows: 2, placeholder: 'Her satıra bir ifade (alıntıda geçtiği gibi)', 'aria-label': 'Vurgulanacak ifadeler' }, rh.hl.join('\n'));
  hlIn.addEventListener('input', () => { rh.hl = hlIn.value.split(/\n|;/).map(v => v.trim()).filter(Boolean); rhChanged(); });
  // açılış cümlesi alternatifleri: dokununca seçilir
  const hookChips = el('div', { class: 'chips reel-hooks' });
  function drawHookChips() {
    const list = rh.hooks.filter(Boolean);
    hookChips.hidden = list.length < 2;
    hookChips.replaceChildren(...list.map(t => { const b = el('button', { type: 'button', class: 'chip-btn chip-sm', 'aria-pressed': String(t === rh.hook) }, t);
      b.onclick = () => { rh.hook = t; hookIn.value = t; drawHookChips(); rhChanged(); }; return b; }));
  }
  drawHookChips();
  hookIn.addEventListener('input', () => hookChips.querySelectorAll('button').forEach(z => z.setAttribute('aria-pressed', String(z.textContent === rh.hook))));
  // alternatifler: aynı alıntı, farklı şablon ve renklerle; açılış anından küçük önizlemeler
  const ALTS = [['r-odak', 'gece'], ['r-sinema', 'koyu'], ['r-kart', 'zumrut'], ['r-kitap', 'koyu'], ['r-defter', 'acik'], ['r-odak', 'koyu'], ['r-sinema', 'gece'], ['r-kart', 'pudra'], ['r-odak', 'zumrut']];
  const altGrid = el('div', { class: 'reel-alts', hidden: true });
  let altBusy = false;
  async function drawAlts() {
    if (altBusy) return; altBusy = true;
    try {
      const cur = `${st.motion}|${reelTheme(st.motion, st.reelTheme).id}`;
      const items = [];
      for (const [style, theme] of ALTS) {
        const R = await makeReel({ style, theme }), big = document.createElement('canvas'); big.width = R.w; big.height = R.h;
        R.draw(big.getContext('2d'), rh.hook ? 1.2 : Math.min(R.total - 1, 4));
        const c = document.createElement('canvas'); c.width = 216; c.height = 384; c.getContext('2d').drawImage(big, 0, 0, 216, 384);
        const label = `${REEL_STYLES.find(z => z.id === style).label} · ${REEL_THEMES.find(z => z.id === theme).label}`;
        const b = el('button', { type: 'button', class: 'reel-alt', 'aria-pressed': String(cur === `${style}|${theme}`), 'aria-label': label }, c, el('span', {}, label));
        b.onclick = () => { st.motion = style; st.reelTheme = theme; altGrid.querySelectorAll('.reel-alt').forEach(z => z.setAttribute('aria-pressed', String(z === b))); render(); };
        items.push(b); await new Promise(r => setTimeout(r, 0));
      }
      altGrid.replaceChildren(...items);
    } finally { altBusy = false; }
  }
  const altBtn = button('Alternatifleri gör', { small: true, icon: 'image', onClick: async () => {
    if (!altGrid.hidden) { altGrid.hidden = true; altBtn.lastChild.textContent = 'Alternatifleri gör'; return; }
    altGrid.hidden = false; altBtn.lastChild.textContent = 'Alternatifleri gizle'; altGrid.replaceChildren(el('p', { class: 'muted small' }, 'Hazırlanıyor…')); await drawAlts();
  } });
  const qIn = el('input', { type: 'text', class: 'input', maxlength: 90, placeholder: 'Örn. Sence bu zafer neyin başlangıcıydı?', value: rh.q, 'aria-label': 'Kapanış sorusu' });
  qIn.addEventListener('input', () => { rh.q = qIn.value.trim(); rhChanged(); });
  const aiHintBtn = button('Yapay zekâyla öner', { small: true, icon: 'sparkle', onClick: async () => {
    if (!hasApiKey()) return toast('Öneri için Ayarlar’dan Gemini API anahtarını gir.', { type: 'error' });
    aiHintBtn.disabled = true; aiHintBtn.lastChild.textContent = 'Öneriliyor…';
    try { const r = await reelHints({ text: h.text, title: book.title, author: book.author });
      if (r.hook) { rh.hook = r.hook; hookIn.value = r.hook; } rh.hooks = r.hooks || []; drawHookChips(); if (r.question) { rh.q = r.question; qIn.value = r.question; } rh.hl = r.highlights; hlIn.value = r.highlights.join('\n'); saveRH(); render();
      if (!r.highlights.length) toast('Vurgu bulunamadı; istersen elle yazabilirsin.'); }
    catch (e) { toast('Öneri alınamadı: ' + (e.message || e), { type: 'error' }); }
    finally { aiHintBtn.disabled = false; aiHintBtn.lastChild.textContent = 'Yapay zekâyla öner'; }
  } });
  // Reels rengi: her şablonun koyu ve açık tonları (seçilmezse şablonun kendi rengi)
  const reelSw = el('div', { class: 'share-swatches', role: 'group', 'aria-label': 'Reels rengi' });
  function drawReelSw() {
    const cur = isReel(st.motion) ? reelTheme(st.motion, st.reelTheme).id : st.reelTheme;
    reelSw.replaceChildren(...REEL_THEMES.map(t => {
      const b = el('button', { type: 'button', class: 'share-sw', title: t.label, 'aria-label': t.label, 'aria-pressed': String(cur === t.id) });
      b.style.background = `linear-gradient(135deg, ${t.bg1} 50%, ${t.surface} 50%)`;
      b.style.setProperty('--dot', t.acc);
      b.onclick = () => { st.reelTheme = t.id; drawReelSw(); render(); };
      return b;
    }));
  }
  const fxCk = el('input', { type: 'checkbox', checked: st.reelFx });
  fxCk.addEventListener('change', () => { st.reelFx = fxCk.checked; render(); });
  const fxCheck = el('label', { class: 'check' }, fxCk, 'Canlı efektler (kelimeler zıplar, açılış cümlesi çarparak gelir)');
  const hvCk = el('input', { type: 'checkbox', checked: st.reelHookVoice });
  hvCk.addEventListener('change', () => { st.reelHookVoice = hvCk.checked; render(); });
  const hvCheck = el('label', { class: 'check' }, hvCk, 'Seslendirmede açılış cümlesini de oku (ses ilk saniyede başlar)');
  // açılış cümlesi yoksa Reels ilk açıldığında bir kez kendiliğinden önerilir
  const autoHints = () => { if (rh.auto || (rh.hook && rh.q) || !hasApiKey() || closed) return; rh.auto = true; saveRH(); aiHintBtn.click(); };
  const reelBox = el('div', { class: 'share-row reel-row', hidden: !isReel(st.motion) }, el('span', { class: 'field-label' }, 'Reels ayarları'),
    el('div', { class: 'reel-box' },
      el('div', { class: 'share-inline' }, altBtn), altGrid,
      el('label', { class: 'field-label small' }, 'Renk'), reelSw, fxCheck,
      el('label', { class: 'field-label small' }, 'Açılış cümlesi (ilk saniyede ekranda)'), hookIn, hookChips, hvCheck,
      el('label', { class: 'field-label small' }, 'Vurgulanacak ifadeler'), hlIn,
      el('label', { class: 'field-label small' }, 'Kapanış sorusu (yorum getirir)'), qIn,
      el('div', { class: 'share-inline' }, aiHintBtn, button('Başlık, açıklama ve kapak', { small: true, icon: 'image', onClick: () => openPublishDialog({ h, book, hook: rh.hook, highlights: rh.hl }) })),
      el('small', { class: 'muted' }, 'Reels videoları dikey (9:16) hazırlanır; alıntı cümlelere göre sayfalara bölünür. Seslendirme seçersen kelimeler sesle birlikte ilerler.')));
  const resetBtn = button('Varsayılana dön', { variant: 'ghost', small: true, icon: 'rotateRight', onClick: () => {
    try { localStorage.removeItem(PREF_KEY); } catch { /* */ }
    dlg.close(); openShareDialog(h);
  } });
  const dlg = el('dialog', { class: 'dialog dialog-wide share-dialog' },
    el('div', { class: 'share-head' }, el('h2', {}, 'Alıntı kartı'), resetBtn),
    preview, status, note,
    el('div', { class: 'share-quick' }, presetBox, row('Biçim', seg(FORMATS, () => st.format, v => { st.format = v; })), canMove ? row('Hareket', seg(MOTIONS.filter(m => !m.reel), () => st.motion, v => { st.motion = v; })) : null,
      canMove ? row('Reels', seg(MOTIONS.filter(m => m.reel), () => st.motion, v => { st.motion = v; })) : null, canMove ? reelBox : null, canMove ? voiceRow : null),
    el('details', { class: 'share-more' }, el('summary', {}, 'Özelleştir'), tabs, panels.duzen, panels.renk, panels.yazi),
    capFold,
    el('p', { class: 'muted small' }, canShareFiles ? 'Paylaş menüsünden WhatsApp, Instagram veya başka bir uygulamayı seçebilirsin. Seçimlerin bir sonraki kart için hatırlanır.' : 'Bu tarayıcı doğrudan paylaşımı desteklemiyor; kartı indirip istediğin yerde paylaşabilirsin. Seçimlerin bir sonraki kart için hatırlanır.'),
    el('div', { class: 'row-actions end sticky-actions' }, button('Kapat', { variant: 'ghost', onClick: () => dlg.close() }), dlBtn, shareBtn));
  dlg.addEventListener('close', () => { closed = true; clearTimeout(prepT); prep?.ctrl.abort(); prep = null; if (voiceView === myView) voiceView = null; stopAnim?.(); stopSample(); if (st.photo?.src?.startsWith('blob:')) URL.revokeObjectURL(st.photo.src); dlg.remove(); });
  const myView = { key: curKey, apply: async (key, pcm) => { if (!closed && curKey() === key) setBuf(await toAudioBuffer(pcm), key, 'Ses'); } };
  voiceView = myView;
  if (voice && st.motion === 'yok') st.motion = 'satir';
  dlgRef = dlg;
  document.body.append(dlg);
  dlg.showModal();
  render();
  tryLoad();
}
// test ve hata ayıklama için: belirli bir andaki kare
export function __frame(x, full, style, t) { animFrame(x, full, full._anim, animPlan(full._anim, style), t); }
