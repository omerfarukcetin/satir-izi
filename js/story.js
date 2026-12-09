// Kitap story görseli (1080×1920): "Sıradaki kitap…" gibi bir başlık ve estetik duran kapak
import { el, toast, download, slugify } from './utils.js';
import { button } from './ui.js';
import { loadCover, coverPalettes } from './share.js';
import { hasAlpha, cleanCoverEdges } from './scanner.js';

const W = 1080, H = 1920;
const SANS = '"Plus Jakarta Sans", system-ui, sans-serif';
const HAND = '"Satir Hand", "Segoe Print", cursive';

export const STORY_PHRASES = [
  { id: 'sirada', label: 'Sıradaki kitap', text: 'Sıradaki Kitap…' },
  { id: 'okuyorum', label: 'Şu an okuyorum', text: 'Şu An Okuyorum…' },
  { id: 'bitti', label: 'Bitirdim', text: 'Bitirdim!' },
  { id: 'ozel', label: 'Kendi yazım', text: '' },
];
export const STORY_THEMES = [
  { id: 'masa', label: 'Gece masası' },
  { id: 'kapak', label: 'Kapak renkleri' },
  { id: 'bulanik', label: 'Bulanık kapak' },
  { id: 'yesil', label: 'Yeşil köşe' },
  { id: 'acik', label: 'Krem kâğıt' },
  { id: 'pastel', label: 'Pastel' },
];
export const STORY_LAYOUTS = [
  { id: 'klasik', label: 'Fırça' },
  { id: 'duz', label: 'Vitrin' },
  { id: 'kart', label: 'Polaroid' },
  { id: 'buyuk', label: 'Büyük yazı' },
];
const PREF = 'satir-izi-story';
const phraseFor = status => status === 'okunuyor' ? 'okuyorum' : status === 'tamamlandi' ? 'bitti' : 'sirada';

let fontsReady = null;
function loadFonts() {
  if (fontsReady) return fontsReady;
  const faces = [
    new FontFace('Satir Hand', 'url(fonts/caveat-latin-ext-700.woff2) format("woff2")', { weight: '700', unicodeRange: 'U+0100-02BA,U+02BD-02C5,U+1E00-1EFF,U+20A0-20C0' }),
    new FontFace('Satir Hand', 'url(fonts/caveat-latin-700.woff2) format("woff2")', { weight: '700', unicodeRange: 'U+0000-00FF,U+0131,U+0152-0153,U+2000-206F' }),
  ];
  fontsReady = Promise.all(faces.map(f => f.load().then(ff => document.fonts.add(ff)).catch(() => null)))
    .then(() => Promise.all([document.fonts.load(`700 40px ${HAND}`, 'Sıradaki Kitap…'), document.fonts.load(`600 40px ${SANS}`, 'KİTAP')]).catch(() => null));
  return fontsReady;
}

// Tekrarlanabilir rastgelelik: aynı kitap her seferinde aynı fırça izini alır
function rng(seed) { let s = 0; for (const ch of String(seed)) s = (s * 31 + ch.charCodeAt(0)) >>> 0; s = s || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function rr(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }

function palette(theme, img) {
  const base = { brush: '#f2c94c', brushInk: '#17120c', spark: '#ffd23f' };
  if (theme === 'acik') return { ...base, kind: 'acik', light: true, ink: '#1d1813', soft: 'rgba(29,24,19,.62)', line: 'rgba(29,24,19,.35)', spark: '#e0a400' };
  if (theme === 'pastel') return { ...base, kind: 'pastel', light: true, ink: '#2b2140', soft: 'rgba(43,33,64,.62)', line: 'rgba(43,33,64,.32)', brush: '#ffd6e0', brushInk: '#2b2140', spark: '#e87a9a' };
  if (theme === 'yesil') return { ...base, kind: 'yesil', ink: '#eef3e6', soft: 'rgba(238,243,230,.72)', line: 'rgba(238,243,230,.45)', brush: '#f2d36b' };
  if (theme === 'bulanik' && img) return { ...base, kind: 'bulanik', img, ink: '#ffffff', soft: 'rgba(255,255,255,.78)', line: 'rgba(255,255,255,.5)' };
  if (theme === 'kapak' || theme === 'bulanik') {
    const p = img && coverPalettes(img);
    const k = p && p['kapak-koyu'];
    if (k) return { ...base, kind: 'kapak', bg: k.bg, bg2: k.bg2, glow: k.accent, ink: '#f8f5ee', soft: 'rgba(248,245,238,.72)', line: 'rgba(248,245,238,.45)' };
  }
  return { ...base, kind: 'masa', ink: '#f6efe2', soft: 'rgba(246,239,226,.72)', line: 'rgba(246,239,226,.5)' };
}

function drawBackground(x, P, R) {
  if (P.kind === 'acik') {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#f6f0e6'); g.addColorStop(1, '#e8dcc8'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    const l = x.createRadialGradient(180, 260, 0, 180, 260, 1100); l.addColorStop(0, 'rgba(255,214,150,.55)'); l.addColorStop(1, 'rgba(255,214,150,0)'); x.fillStyle = l; x.fillRect(0, 0, W, H);
    // kağıt dokusu
    for (let i = 0; i < 2200; i++) { x.fillStyle = `rgba(90,70,40,${R() * 0.05})`; x.fillRect(R() * W, R() * H, 2, 2); }
    return;
  }
  if (P.kind === 'pastel') {
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#f6e3f0'); g.addColorStop(0.55, '#ece6fb'); g.addColorStop(1, '#fde8dc'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.save(); x.filter = 'blur(60px)'; [['#ffc8dd', 180, 380, 260], ['#cdb4ff', 900, 900, 300], ['#ffd8b5', 300, 1600, 280]].forEach(([c, cx, cy, r]) => { x.fillStyle = hexA(c, 0.7); x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill(); }); x.restore();
    return;
  }
  if (P.kind === 'yesil') {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#13241c'); g.addColorStop(1, '#0a140f'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    const l = x.createRadialGradient(900, 260, 0, 900, 260, 1000); l.addColorStop(0, 'rgba(255,214,140,.32)'); l.addColorStop(1, 'rgba(255,214,140,0)'); x.fillStyle = l; x.fillRect(0, 0, W, H);
    leaves(x, R, 60, 140, 1.2, -0.5); leaves(x, R, 1010, 1760, 1.4, 2.4); leaves(x, R, 40, 1500, 0.9, 0.3);
    vignette(x, 0.5);
    return;
  }
  if (P.kind === 'bulanik') {
    const im = P.img, s0 = Math.max(W / im.width, H / im.height) * 1.25;
    x.save(); x.filter = 'blur(46px) saturate(1.25)'; x.drawImage(im, (W - im.width * s0) / 2, (H - im.height * s0) / 2, im.width * s0, im.height * s0); x.restore();
    x.fillStyle = 'rgba(0,0,0,.42)'; x.fillRect(0, 0, W, H);
    vignette(x, 0.45);
    return;
  }
  if (P.kind === 'kapak') {
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, P.bg2); g.addColorStop(1, P.bg); x.fillStyle = g; x.fillRect(0, 0, W, H);
    const l = x.createRadialGradient(540, 1150, 0, 540, 1150, 900); l.addColorStop(0, hexA(P.glow, 0.32)); l.addColorStop(1, hexA(P.glow, 0)); x.fillStyle = l; x.fillRect(0, 0, W, H);
    bokeh(x, R, P.glow, 0.07);
    vignette(x, 0.55);
    return;
  }
  // Gece masası: koyu duvar, sıcak lamba ışığı, ahşap masa
  const wall = x.createLinearGradient(0, 0, 0, 1080); wall.addColorStop(0, '#16120f'); wall.addColorStop(1, '#0d0b09'); x.fillStyle = wall; x.fillRect(0, 0, W, H);
  // raf izlenimi: sağda soluk kitap sırtları
  for (let row = 0; row < 3; row++) {
    let bx = 700; const by = 120 + row * 300;
    x.fillStyle = 'rgba(60,42,28,.35)'; x.fillRect(660, by + 250, 420, 12);
    while (bx < W) { const bw = 22 + R() * 26, bh = 170 + R() * 80; const hue = [18, 28, 200, 350, 40][Math.floor(R() * 5)];
      x.fillStyle = `hsla(${hue},${25 + R() * 25}%,${10 + R() * 10}%,.55)`; x.fillRect(bx, by + 250 - bh, bw, bh); bx += bw + 3; }
  }
  const desk = 1020;
  const wood = x.createLinearGradient(0, desk, 0, H); wood.addColorStop(0, '#2b1a0e'); wood.addColorStop(0.35, '#5a361b'); wood.addColorStop(1, '#24150a'); x.fillStyle = wood; x.fillRect(0, desk, W, H - desk);
  x.save(); x.beginPath(); x.rect(0, desk, W, H - desk); x.clip();
  for (let i = 0; i < 90; i++) { // ahşap damarları
    const y0 = desk + R() * (H - desk), a = 0.04 + R() * 0.08; x.strokeStyle = R() > 0.5 ? `rgba(20,10,4,${a})` : `rgba(160,100,55,${a * 0.6})`; x.lineWidth = 1 + R() * 3;
    x.beginPath(); x.moveTo(-20, y0); x.bezierCurveTo(W * 0.3, y0 + (R() - 0.5) * 40, W * 0.7, y0 + (R() - 0.5) * 40, W + 20, y0 + (R() - 0.5) * 30); x.stroke(); }
  x.restore();
  const edge = x.createLinearGradient(0, desk - 6, 0, desk + 10); edge.addColorStop(0, 'rgba(0,0,0,0)'); edge.addColorStop(1, 'rgba(255,190,120,.18)'); x.fillStyle = edge; x.fillRect(0, desk - 6, W, 16);
  // lamba ışığı
  const lamp = x.createRadialGradient(150, 300, 0, 150, 300, 1150); lamp.addColorStop(0, 'rgba(255,176,92,.55)'); lamp.addColorStop(0.35, 'rgba(255,150,70,.18)'); lamp.addColorStop(1, 'rgba(255,150,70,0)');
  x.globalCompositeOperation = 'lighter'; x.fillStyle = lamp; x.fillRect(0, 0, W, H);
  const pool = x.createRadialGradient(470, 1300, 0, 470, 1300, 700); pool.addColorStop(0, 'rgba(255,170,90,.22)'); pool.addColorStop(1, 'rgba(255,170,90,0)'); x.fillStyle = pool; x.fillRect(0, 0, W, H);
  x.globalCompositeOperation = 'source-over';
  bokeh(x, R, '#ffb766', 0.06);
  vignette(x, 0.62);
}
function hexA(h, a) { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); const n = m ? parseInt(m[1], 16) : 0xe8b03c; return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
function bokeh(x, R, col, a) { x.save(); x.filter = 'blur(18px)'; for (let i = 0; i < 9; i++) { x.fillStyle = hexA(col, a * (0.5 + R())); x.beginPath(); x.arc(R() * W, R() * 900, 20 + R() * 50, 0, Math.PI * 2); x.fill(); } x.restore(); }
function leaves(x, R, cx, cy, sc, rot) { // sade yaprak dalı
  x.save(); x.translate(cx, cy); x.rotate(rot); x.scale(sc, sc);
  x.strokeStyle = 'rgba(120,170,100,.55)'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(120, 60, 260, 40); x.stroke();
  for (let i = 0; i < 6; i++) { const t = 30 + i * 40, side = i % 2 ? 1 : -1; x.save(); x.translate(t, 20 + t * 0.1); x.rotate(side * 0.9 + 0.3);
    const g = x.createLinearGradient(0, 0, 70, 0); g.addColorStop(0, 'rgba(90,150,80,.85)'); g.addColorStop(1, 'rgba(150,200,110,.85)'); x.fillStyle = g;
    x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(35, -28, 75 + R() * 15, 0); x.quadraticCurveTo(35, 28, 0, 0); x.fill(); x.restore(); }
  x.restore();
}
function vignette(x, a) { const v = x.createRadialGradient(W / 2, H * 0.48, H * 0.3, W / 2, H * 0.5, H * 0.78); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,0,0,${a})`); x.fillStyle = v; x.fillRect(0, 0, W, H); }

function spaced(x, text, cx, y, sp) {
  const chars = [...text], ws = chars.map(c => x.measureText(c).width), tot = ws.reduce((a, b) => a + b, 0) + sp * (chars.length - 1);
  let px = cx - tot / 2; x.textAlign = 'left'; chars.forEach((c, i) => { x.fillText(c, px, y); px += ws[i] + sp; }); return tot;
}
function header(x, P) {
  const cy = 190; x.save(); x.strokeStyle = P.ink; x.lineWidth = 4; x.lineJoin = 'round'; x.lineCap = 'round';
  // açık kitap simgesi
  const s = 1.6; x.translate(540, cy - 30); x.beginPath();
  x.moveTo(0, -14 * s); x.quadraticCurveTo(-14 * s, -22 * s, -30 * s, -18 * s); x.lineTo(-30 * s, 14 * s); x.quadraticCurveTo(-14 * s, 10 * s, 0, 18 * s);
  x.quadraticCurveTo(14 * s, 10 * s, 30 * s, 14 * s); x.lineTo(30 * s, -18 * s); x.quadraticCurveTo(14 * s, -22 * s, 0, -14 * s); x.lineTo(0, 18 * s); x.stroke(); x.restore();
  x.save(); x.strokeStyle = P.line; x.lineWidth = 3; x.beginPath(); x.moveTo(270, cy - 30); x.lineTo(430, cy - 30); x.moveTo(650, cy - 30); x.lineTo(810, cy - 30); x.stroke(); x.restore();
  x.fillStyle = P.ink; x.font = `600 40px ${SANS}`; x.textBaseline = 'alphabetic'; spaced(x, 'KİTAP OKUMA', 540, cy + 70, 15);
}
function brush(x, P, text, R, cy = 420) {
  let fs = 132; x.font = `700 ${fs}px ${HAND}`; let tw = x.measureText(text).width;
  while (tw > 800 && fs > 70) { fs -= 4; x.font = `700 ${fs}px ${HAND}`; tw = x.measureText(text).width; }
  const bw = tw + 150, bh = fs * 1.08, X = 540 - bw / 2, Y = cy - bh / 2;
  x.save(); x.translate(540, cy); x.rotate(-0.045); x.translate(-540, -cy);
  // fırça: ana leke + kuru fırça çizgileri + yırtık kenarlar
  x.fillStyle = P.brush; x.beginPath();
  const pts = 14; x.moveTo(X + 20, Y + 10);
  for (let i = 1; i <= pts; i++) x.lineTo(X + 20 + (bw - 40) * i / pts, Y + 6 + R() * 14);
  x.lineTo(X + bw + 6, Y + bh * 0.45); x.lineTo(X + bw - 10, Y + bh - 4);
  for (let i = pts; i >= 0; i--) x.lineTo(X + 10 + (bw - 30) * i / pts, Y + bh - 12 + R() * 16);
  x.lineTo(X - 8, Y + bh * 0.55); x.closePath(); x.fill();
  for (let i = 0; i < 22; i++) { const yy = Y + 8 + R() * (bh - 16), x0 = X - 4 - R() * 22, x1 = X + bw + R() * 26; x.fillStyle = hexA(P.brush, 0.25 + R() * 0.45); x.beginPath(); x.ellipse((x0 + x1) / 2, yy, (x1 - x0) / 2, 1 + R() * 2.5, 0, 0, Math.PI * 2); x.fill(); }
  x.globalCompositeOperation = 'destination-out'; // fırça içindeki kuru boşluklar
  for (let i = 0; i < 18; i++) { x.fillStyle = `rgba(0,0,0,${0.15 + R() * 0.35})`; const yy = Y + R() * bh; x.fillRect(X + R() * bw * 0.9, yy, 30 + R() * 120, 1.5 + R() * 2); }
  x.globalCompositeOperation = 'source-over';
  x.fillStyle = P.brushInk; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 ${fs}px ${HAND}`; x.fillText(text, 540, cy + fs * 0.04);
  // alt kıvrım ve kıvılcımlar
  x.strokeStyle = P.spark; x.lineCap = 'round'; x.lineWidth = 9; x.beginPath(); x.moveTo(X + bw * 0.22, Y + bh + 34); x.quadraticCurveTo(540, Y + bh + 6, X + bw * 0.78, Y + bh + 22); x.stroke();
  x.lineWidth = 10; const sx = X + bw - 20, sy = Y - 26;
  [[0, -46, 4, -96], [34, -24, 68, -62], [50, 10, 98, -6]].forEach(([a, b, c, d]) => { x.beginPath(); x.moveTo(sx + a, sy + b); x.lineTo(sx + c, sy + d); x.stroke(); });
  x.restore();
  return Y + bh + 40;
}
function placeholderCover(book) {
  const c = document.createElement('canvas'); c.width = 600; c.height = 900; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 600, 900); g.addColorStop(0, '#24324a'); g.addColorStop(1, '#141c2b'); x.fillStyle = g; x.fillRect(0, 0, 600, 900);
  x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = 3; x.strokeRect(36, 36, 528, 828);
  x.fillStyle = '#f2c94c'; x.font = `600 34px ${SANS}`; x.textAlign = 'center'; x.fillText((book.author || '').toLocaleUpperCase('tr'), 300, 300, 500);
  x.fillStyle = '#f6efe2'; x.font = `800 58px ${SANS}`;
  const words = (book.title || 'Kitap').split(/\s+/); const lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > 480 && cur) { lines.push(cur); cur = w; } else cur = t; } lines.push(cur);
  lines.slice(0, 5).forEach((l, i) => x.fillText(l, 300, 390 + i * 70, 500));
  return { img: c, free: false, ratio: 600 / 900 };
}
function drawBookObj(x, cov, { top, maxBottom, cx = 540, maxW = 600, tilt = -0.04, reflect = false, pages = true }) {
  const maxH = maxBottom - top;
  let w = maxW, h = w / cov.ratio; if (h > maxH) { h = maxH; w = h * cov.ratio; }
  const X = cx - w / 2, Y = top;
  if (cov.free) { // saydam (açılı) kitap fotoğrafı: olduğu gibi, yumuşak gölgeyle
    x.save(); x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 70; x.shadowOffsetY = 40; x.drawImage(cov.img, X, Y, w, h); x.restore(); return { bottom: Y + h, X, w };
  }
  const d = pages ? Math.max(10, w * 0.028) : 0;
  if (reflect) { // vitrin: altta silik yansıma (ayrı tuvalde solduruluyor)
    const rh = Math.round(h * 0.4), r = document.createElement('canvas'); r.width = Math.round(w); r.height = rh; const rx = r.getContext('2d');
    rx.translate(0, h); rx.scale(1, -1); rx.drawImage(cov.img, 0, 0, w, h); rx.setTransform(1, 0, 0, 1, 0, 0);
    const f = rx.createLinearGradient(0, 0, 0, rh); f.addColorStop(0, 'rgba(0,0,0,.7)'); f.addColorStop(1, 'rgba(0,0,0,1)');
    rx.globalCompositeOperation = 'destination-out'; rx.fillStyle = f; rx.fillRect(0, 0, w, rh);
    x.drawImage(r, X, Y + h + 8);
  }
  x.save(); x.translate(cx, Y + h / 2); x.rotate(tilt); x.translate(-cx, -(Y + h / 2));
  if (!reflect) { x.save(); x.filter = 'blur(38px)'; x.fillStyle = 'rgba(0,0,0,.6)'; x.beginPath(); x.ellipse(cx + 40, Y + h + 6, w * 0.58, 46, 0, 0, Math.PI * 2); x.fill(); x.restore(); }
  if (pages) {
    x.save(); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 60; x.shadowOffsetX = 24; x.shadowOffsetY = 32;
    rr(x, X + d * 0.4, Y + d * 0.6, w + d * 0.6, h + d * 0.4, 6); x.fillStyle = '#ece4d4'; x.fill(); x.restore();
    x.save(); rr(x, X + d * 0.4, Y + d * 0.6, w + d * 0.6, h + d * 0.4, 6); x.clip();
    for (let i = 0; i < 14; i++) { x.strokeStyle = `rgba(120,100,70,${0.12 + (i % 3) * 0.05})`; x.lineWidth = 1; const o = (i + 1) * d / 15; x.beginPath(); x.moveTo(X + w + o * 0.6, Y + d); x.lineTo(X + w + o * 0.6, Y + h + d * 0.9); x.moveTo(X + d, Y + h + o * 0.4); x.lineTo(X + w + d, Y + h + o * 0.4); x.stroke(); }
    x.restore();
  } else { x.save(); x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 30; x.shadowOffsetY = 14; rr(x, X, Y, w, h, 5); x.fillStyle = '#fff'; x.fill(); x.restore(); }
  // kapak: görselin tamamı, kırpmadan (kutu görselin kendi oranında)
  x.save(); rr(x, X, Y, w, h, 5); x.clip(); x.drawImage(cov.img, X, Y, w, h);
  const spine = x.createLinearGradient(X, 0, X + w * 0.07, 0); spine.addColorStop(0, 'rgba(0,0,0,.34)'); spine.addColorStop(0.45, 'rgba(255,255,255,.10)'); spine.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = spine; x.fillRect(X, Y, w * 0.07, h);
  const gloss = x.createLinearGradient(X, Y, X + w, Y + h); gloss.addColorStop(0, 'rgba(255,240,215,.13)'); gloss.addColorStop(0.45, 'rgba(255,255,255,0)'); gloss.addColorStop(1, 'rgba(0,0,0,.12)'); x.fillStyle = gloss; x.fillRect(X, Y, w, h);
  x.restore();
  x.restore();
  return { bottom: Y + h + d, X, w, h, Y };
}

/** Kapak: önce doğrudan, izin vermezse görsel aracısı üzerinden; görsel kırpılmaz */
async function storyCover(src) {
  let img = await loadCover(src);
  if (!img && /^https?:\/\//.test(src || '')) img = await loadCover('https://wsrv.nl/?url=' + encodeURIComponent(src.replace(/^https?:\/\//, '')) + '&w=900&output=png');
  if (!img) return { img: null };
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0);
  let alpha = false; try { alpha = hasAlpha(c); } catch { /* */ }
  if (alpha) { const cl = cleanCoverEdges(c, 900) || c; return { img, cov: { img: cl, free: true, ratio: cl.width / cl.height } }; }
  return { img, cov: { img: c, free: false, ratio: c.width / c.height } };
}

function titleLines(x, P, book, y, { align = 'center', X = 540, size = 54 } = {}) {
  x.textAlign = align; x.textBaseline = 'alphabetic'; x.fillStyle = P.ink; x.font = `800 ${size}px ${SANS}`;
  x.fillText(book.title || '', X, y, 940);
  if (book.author) { x.fillStyle = P.soft; x.font = `500 ${Math.round(size * 0.7)}px ${SANS}`; x.fillText(book.author, X, y + size * 1.05, 940); }
}
function handText(x, P, text, cx, cy, max, size, rot = -0.03, ink = P.ink) {
  let fs = size; x.font = `700 ${fs}px ${HAND}`; while (x.measureText(text).width > max && fs > 60) { fs -= 4; x.font = `700 ${fs}px ${HAND}`; }
  x.save(); x.translate(cx, cy); x.rotate(rot); x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 0, 0); const tw = x.measureText(text).width; x.restore(); return { fs, tw };
}

export async function drawStory(book, o) {
  await loadFonts();
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const R = rng(book.id || book.title || 'kitap');
  const { img, cov: c0 } = await storyCover(book.cover);
  const cov = c0 || placeholderCover(book);
  const P = palette(o.theme, img);
  drawBackground(x, P, R);
  const ph = STORY_PHRASES.find(p => p.id === o.phrase);
  const text = (o.phrase === 'ozel' ? o.custom : ph?.text) || 'Sıradaki Kitap…';
  const L = o.layout || 'klasik';
  if (L === 'duz') { // Vitrin: düz duran büyük kapak, altta yansıma; başlık üstte fırçalı
    header(x, P);
    const below = brush(x, P, text, rng(text), 400);
    const b = drawBookObj(x, cov, { top: below + 60, maxBottom: H - (o.showTitle ? 420 : 330), maxW: 640, tilt: 0, reflect: true, pages: false });
    if (o.showTitle) titleLines(x, P, book, Math.min(H - 150, b.bottom + 200));
  } else if (L === 'kart') { // Polaroid: kâğıt kart içinde kapak, altında el yazısı
    x.fillStyle = P.ink; x.font = `600 40px ${SANS}`; x.textBaseline = 'alphabetic'; spaced(x, 'KİTAP OKUMA', 540, 190, 15);
    const hw = handText(x, P, text, 540, 330, 900, 150, -0.03);
    x.save(); x.strokeStyle = P.spark; x.lineWidth = 9; x.lineCap = 'round'; x.beginPath(); x.moveTo(540 - hw.tw * 0.36, 330 + hw.fs * 0.55); x.quadraticCurveTo(540, 330 + hw.fs * 0.42, 540 + hw.tw * 0.4, 330 + hw.fs * 0.5); x.stroke(); x.restore();
    const cw = 700, pad = 44, inner = cw - pad * 2; let ih = inner / cov.ratio; if (ih > 980) ih = 980; const iw = Math.min(inner, ih * cov.ratio);
    const capH = o.showTitle ? 190 : 110, ch = pad + ih + capH, cx0 = 540 - cw / 2, cy0 = 520;
    x.save(); x.translate(540, cy0 + ch / 2); x.rotate(0.03); x.translate(-540, -(cy0 + ch / 2));
    x.save(); x.shadowColor = 'rgba(0,0,0,.4)'; x.shadowBlur = 60; x.shadowOffsetY = 30; x.fillStyle = '#fbf8f2'; x.fillRect(cx0, cy0, cw, ch); x.restore();
    x.drawImage(cov.img, 540 - iw / 2, cy0 + pad, iw, ih);
    x.fillStyle = 'rgba(242,201,76,.75)'; x.save(); x.translate(540, cy0 + 4); x.rotate(-0.06); x.fillRect(-90, -26, 180, 52); x.restore(); // bant
    if (o.showTitle) { handText(x, { ink: '#1d1813' }, book.title || '', 540, cy0 + pad + ih + 70, cw - 80, 70, 0, '#1d1813'); if (book.author) handText(x, {}, book.author, 540, cy0 + pad + ih + 135, cw - 80, 48, 0, 'rgba(29,24,19,.62)'); }
    else handText(x, {}, '♡', 540, cy0 + pad + ih + 58, 100, 60, 0, '#c2533b');
    x.restore();
  } else if (L === 'buyuk') { // Büyük yazı: sola yaslı iri el yazısı, kapak sağ altta
    x.fillStyle = P.soft; x.font = `600 38px ${SANS}`; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    const sp = 14; let px = 90; for (const ch of 'KİTAP OKUMA') { x.fillText(ch, px, 230); px += x.measureText(ch).width + sp; }
    x.fillStyle = P.spark; x.fillRect(90, 262, 120, 8);
    const words = text.split(/\s+/); const lines = words.length > 1 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [text];
    let fs = 210; x.font = `700 ${fs}px ${HAND}`; while (Math.max(...lines.map(l => x.measureText(l).width)) > 900 && fs > 90) { fs -= 6; x.font = `700 ${fs}px ${HAND}`; }
    lines.forEach((l, i) => { const y = 470 + i * fs * 0.95, tw = x.measureText(l).width;
      x.fillStyle = hexA(P.brush, P.light ? 0.85 : 0.9); x.save(); x.translate(90, y + fs * 0.12); x.rotate(-0.02); x.fillRect(-12, -fs * 0.18, tw + 24, fs * 0.3); x.restore();
      x.fillStyle = P.ink; x.textAlign = 'left'; x.fillText(l, 90, y); });
    const top = 470 + lines.length * fs * 0.95 + 40;
    const b = drawBookObj(x, cov, { top, maxBottom: H - (o.showTitle ? 290 : 130), cx: 620, maxW: 640, tilt: 0.06 });
    if (o.showTitle) { x.save(); x.textAlign = 'left'; x.fillStyle = P.ink; x.font = `800 44px ${SANS}`; x.translate(90, Math.min(H - 120, b.bottom + 110)); x.fillText(book.title || '', 0, 0, 900); if (book.author) { x.fillStyle = P.soft; x.font = `500 32px ${SANS}`; x.fillText(book.author, 0, 46, 900); } x.restore(); }
  } else { // Fırça (ilk tasarım)
    header(x, P);
    const below = brush(x, P, text, rng(text));
    const b = drawBookObj(x, cov, { top: Math.max(below + 70, 620), maxBottom: H - (o.showTitle ? 300 : 190) });
    if (o.showTitle) titleLines(x, P, book, Math.min(H - 170, b.bottom + 110));
  }
  c.dataset.cover = img ? 'ok' : book.cover ? 'fail' : 'none';
  return c;
}

export function openStoryDialog(book) {
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(PREF) || '{}'); } catch { /* */ }
  const st = { layout: saved.layout || 'klasik', theme: saved.theme || 'masa', showTitle: !!saved.showTitle, phrase: phraseFor(book.status), custom: saved.custom || '' };
  const preview = el('div', { class: 'share-preview story-preview' });
  const note = el('p', { class: 'muted small share-note', hidden: true });
  let current = null, busy = false, again = false;
  const render = async () => {
    if (busy) { again = true; return; } busy = true;
    try { current = await drawStory(book, st); } finally { busy = false; }
    current.classList.add('share-canvas', 'story-canvas'); current.setAttribute('role', 'img'); current.setAttribute('aria-label', 'Story görseli önizlemesi');
    preview.replaceChildren(current);
    note.hidden = current.dataset.cover !== 'fail'; note.textContent = 'Kapak görsele eklenemedi. Kitabı düzenleyip kapağı fotoğraf olarak yüklersen story kapaklı olur.';
    try { localStorage.setItem(PREF, JSON.stringify({ layout: st.layout, theme: st.theme, showTitle: st.showTitle, custom: st.custom })); } catch { /* */ }
    if (again) { again = false; render(); }
  };
  const seg = (items, key) => {
    const w = el('div', { class: 'chips seg share-seg', role: 'group' });
    for (const it of items) {
      const b = el('button', { type: 'button', class: 'chip-btn chip-sm', 'aria-pressed': String(st[key] === it.id) }, it.label);
      b.onclick = () => { st[key] = it.id; w.querySelectorAll('button').forEach(z => z.setAttribute('aria-pressed', String(z === b))); customRow.hidden = st.phrase !== 'ozel'; if (key === 'phrase' && it.id === 'ozel') customIn.focus(); render(); };
      w.append(b);
    }
    return w;
  };
  const row = (label, control) => el('div', { class: 'share-row' }, el('span', { class: 'field-label' }, label), control);
  const customIn = el('input', { type: 'text', maxlength: '28', value: st.custom, placeholder: 'Örneğin Bu ay okuduğum…', class: 'input' });
  let t; customIn.oninput = () => { st.custom = customIn.value; clearTimeout(t); t = setTimeout(render, 250); };
  const customRow = row('Yazın', customIn); customRow.hidden = st.phrase !== 'ozel';
  const titleCk = el('input', { type: 'checkbox' }); titleCk.checked = st.showTitle; titleCk.onchange = () => { st.showTitle = titleCk.checked; render(); };
  const fileName = () => `satir-izi-story-${slugify(book.title || 'kitap')}.png`;
  const toBlob = () => new Promise((res, rej) => current.toBlob(b => (b ? res(b) : rej(new Error('Görsel hazırlanamadı.'))), 'image/png'));
  const canShare = !!(navigator.canShare && navigator.share);
  const shareBtn = button(canShare ? 'Paylaş' : 'PNG indir', { variant: 'primary', icon: canShare ? 'share' : 'download', onClick: async () => {
    try { const blob = await toBlob(), file = new File([blob], fileName(), { type: 'image/png' });
      if (canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: book.title || 'Kitap' });
      else { download(fileName(), blob); toast('Görsel indirildi.'); }
    } catch (e) { if (e?.name !== 'AbortError') toast('Paylaşılamadı: ' + (e.message || e), { type: 'error' }); }
  } });
  const dlBtn = canShare ? button('İndir', { icon: 'download', onClick: async () => { download(fileName(), await toBlob()); toast('Görsel indirildi.'); } }) : null;
  const dlg = el('dialog', { class: 'dialog dialog-wide share-dialog story-dialog' },
    el('div', { class: 'share-head' }, el('h2', {}, 'Story görseli')),
    preview, note,
    row('Başlık', seg(STORY_PHRASES, 'phrase')), customRow,
    row('Yerleşim', seg(STORY_LAYOUTS, 'layout')),
    row('Tema', seg(STORY_THEMES, 'theme')),
    el('label', { class: 'share-check story-check' }, titleCk, ' Altına kitap adı ve yazarı yaz'),
    el('p', { class: 'muted small' }, canShare ? 'Paylaş menüsünden Instagram ya da WhatsApp durumunu seçebilirsin. Görsel 1080×1920, story boyutunda.' : 'Görsel 1080×1920, story boyutunda. İndirip istediğin yerde paylaşabilirsin.'),
    el('div', { class: 'row-actions end sticky-actions' }, button('Kapat', { variant: 'ghost', onClick: () => dlg.close() }), dlBtn, shareBtn));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg); dlg.showModal(); render();
}
