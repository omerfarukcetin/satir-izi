// Kitap story görseli (1080×1920): "Sıradaki kitap…" gibi bir başlık ve estetik duran kapak
import { el, toast, download, slugify } from './utils.js';
import { button } from './ui.js';
import { highlightsOf } from './store.js';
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
  { id: 'dergi', label: 'Dergi' },
  { id: 'minimal', label: 'Minimal' },
  { id: 'calar', label: 'Çalıyor' },
  { id: 'cam', label: 'Buzlu cam' },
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
    leaves(x, R, 60, 140, 1.2, -0.5); leaves(x, R, 1010, 1760, 1.4, 2.4); leaves(x, R, 1060, 820, 0.8, 2.9);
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

const layer = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
/** Katmanlar: zemin, üst etiket, başlık (fırça), kitap, kitap adı. Durağan görselde üst üste konur; hareketli story'de sırayla belirir. */
function makeLayers() { const L = { bg: layer(), head: layer(), phrase: layer(), book: layer(), title: layer() }; const X = {}; for (const k in L) X[k] = L[k].getContext('2d'); return { L, X }; }
const phraseText = o => (o.phrase === 'ozel' ? o.custom : STORY_PHRASES.find(p => p.id === o.phrase)?.text) || 'Sıradaki Kitap…';

// ---- Ayrıntılar: okurken ilerleme, bitince puan, süre ve alıntı; en altta imza
const SERIF = 'Georgia, "Times New Roman", serif';
const isReading = (book, o) => o.phrase === 'okuyorum' || (o.phrase !== 'bitti' && book.status === 'okunuyor');
const isDone = (book, o) => o.phrase === 'bitti' || (o.phrase !== 'okuyorum' && book.status === 'tamamlandi');
function wrapLines(x, text, maxW, maxLines) {
  const words = text.split(/\s+/), out = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; }
  if (cur) out.push(cur);
  if (out.length > maxLines) { out.length = maxLines; out[maxLines - 1] = out[maxLines - 1].replace(/\s*\S*$/, '') + '…'; }
  return out;
}
function infoOf(book, o) {
  if (!o.details) return null;
  if (isReading(book, o)) {
    if (!book.totalPages) return null;
    return { kind: 'prog', h: 104, read: Math.max(0, Math.min(+book.readPages || 0, +book.totalPages)), total: +book.totalPages };
  }
  if (isDone(book, o)) {
    const facts = [];
    if (book.rating) facts.push(`★ ${book.rating}/10`);
    if (book.startDate && book.endDate && book.endDate >= book.startDate) facts.push(`${Math.round((Date.parse(book.endDate) - Date.parse(book.startDate)) / 864e5) + 1} günde`);
    if (book.totalPages) facts.push(`${(+book.totalPages).toLocaleString('tr-TR')} sayfa`);
    const q = (o.quote || '').trim();
    let lines = [];
    if (q) { const m = layer().getContext('2d'); m.font = `italic 400 40px ${SERIF}`; lines = wrapLines(m, q, 820, 4); }
    if (!facts.length && !lines.length) return null;
    return { kind: 'done', facts, lines, h: (facts.length ? 70 : 0) + (lines.length ? lines.length * 54 + 70 : 0) };
  }
  return null;
}
function drawInfo(x, P, info, y, left) {
  const ax = left ? 90 : 540, al = left ? 'left' : 'center';
  if (info.kind === 'prog') {
    const pct = Math.round(info.read / info.total * 100), bw = left ? 640 : 620, bx = left ? 90 : 540 - bw / 2;
    x.textBaseline = 'alphabetic'; x.font = `700 36px ${SANS}`; x.fillStyle = P.ink; x.textAlign = 'left'; x.fillText(`%${pct} okundu`, bx, y + 34);
    x.font = `500 32px ${SANS}`; x.fillStyle = P.soft; x.textAlign = 'right'; x.fillText(`${info.read.toLocaleString('tr-TR')} / ${info.total.toLocaleString('tr-TR')} sayfa`, bx + bw, y + 34);
    rr(x, bx, y + 58, bw, 18, 9); x.fillStyle = P.light ? 'rgba(0,0,0,.1)' : 'rgba(255,255,255,.16)'; x.fill();
    if (pct > 0) { rr(x, bx, y + 58, Math.max(18, bw * pct / 100), 18, 9); x.fillStyle = P.brush; x.fill(); }
    return;
  }
  let yy = y;
  if (info.facts.length) { x.textBaseline = 'alphabetic'; x.textAlign = al; x.font = `700 38px ${SANS}`; x.fillStyle = P.ink; x.fillText(info.facts.join('   ·   '), ax, yy + 40, 940); yy += 70; }
  if (info.lines.length) {
    const bh = info.lines.length * 54 + 50, bx = left ? 70 : 90, bw = left ? 860 : 900;
    rr(x, bx, yy, bw, bh, 24); x.fillStyle = P.light ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.09)'; x.fill();
    x.fillStyle = P.brush; x.font = `700 90px ${SERIF}`; x.textAlign = 'left'; x.fillText('“', bx + 22, yy + 72);
    x.font = `italic 400 40px ${SERIF}`; x.fillStyle = P.ink; x.textAlign = al;
    info.lines.forEach((l, i) => x.fillText(l, left ? bx + 70 : 540, yy + 62 + i * 54, bw - 120));
  }
}
function signature(x, P, o) {
  const t = (o.sign || '').trim(); if (!t) return;
  x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = `600 30px ${SANS}`; x.fillStyle = P.soft; x.fillText(t, 540, H - 64, 900);
}
/** Kitabın altı: ad, yazar, ayrıntılar; gereken yükseklik */
const tailH = (book, o, info) => (o.showTitle ? 120 : 0) + (info ? info.h + 30 : 0) + ((o.sign || '').trim() ? 60 : 0);
function tail(x, P, book, o, info, bottom, { left = false, noTitle = false } = {}) {
  let y = bottom + 70;
  if (o.showTitle && !noTitle) { if (left) leftTitle(x, P, book.title, book.author, y + 40); else titleLines(x, P, book, y + 40); y += 120; }
  if (info) drawInfo(x, P, info, y, left);
  signature(x, P, o);
}

// ---- Modern yerleşimler
function wrapFit(x, text, font, maxW, maxLines, size, min) { // yazıyı satırlara böler, sığmazsa küçültür
  let fs = size, lines;
  for (;;) { x.font = font(fs); lines = wrapLines(x, text, maxW, 99); if (lines.length <= maxLines || fs <= min) break; fs -= 6; }
  if (lines.length > maxLines) { lines = wrapLines(x, text, maxW, maxLines); }
  return { fs, lines };
}
function playIcon(x, kind, cx, cy, s, col) {
  x.save(); x.translate(cx, cy); x.fillStyle = col; x.strokeStyle = col; x.lineWidth = s * 0.12; x.lineCap = 'round'; x.lineJoin = 'round';
  const tri = (dx, dir) => { x.beginPath(); x.moveTo(dx - dir * s * 0.32, -s * 0.36); x.lineTo(dx + dir * s * 0.32, 0); x.lineTo(dx - dir * s * 0.32, s * 0.36); x.closePath(); x.fill(); };
  if (kind === 'next' || kind === 'prev') { const d = kind === 'next' ? 1 : -1; tri(-d * s * 0.08, d); x.fillRect(d > 0 ? s * 0.3 : -s * 0.38, -s * 0.36, s * 0.09, s * 0.72); }
  else if (kind === 'pause') { x.fillRect(-s * 0.28, -s * 0.38, s * 0.2, s * 0.76); x.fillRect(s * 0.08, -s * 0.38, s * 0.2, s * 0.76); }
  else if (kind === 'heart') { x.beginPath(); x.moveTo(0, s * 0.34); x.bezierCurveTo(-s * 0.7, -s * 0.12, -s * 0.28, -s * 0.62, 0, -s * 0.22); x.bezierCurveTo(s * 0.28, -s * 0.62, s * 0.7, -s * 0.12, 0, s * 0.34); x.fill(); }
  else if (kind === 'shuffle') { x.beginPath(); x.moveTo(-s * 0.4, -s * 0.25); x.bezierCurveTo(0, -s * 0.25, 0, s * 0.25, s * 0.38, s * 0.25); x.moveTo(-s * 0.4, s * 0.25); x.bezierCurveTo(0, s * 0.25, 0, -s * 0.25, s * 0.38, -s * 0.25); x.stroke(); }
  else if (kind === 'repeat') { x.beginPath(); x.moveTo(-s * 0.36, s * 0.05); x.lineTo(-s * 0.36, -s * 0.22); x.lineTo(s * 0.3, -s * 0.22); x.moveTo(s * 0.36, -s * 0.05); x.lineTo(s * 0.36, s * 0.22); x.lineTo(-s * 0.3, s * 0.22); x.stroke(); }
  else if (kind === 'down') { x.beginPath(); x.moveTo(-s * 0.3, -s * 0.12); x.lineTo(0, s * 0.16); x.lineTo(s * 0.3, -s * 0.12); x.stroke(); }
  else if (kind === 'dots') { for (const d of [-1, 0, 1]) { x.beginPath(); x.arc(d * s * 0.28, 0, s * 0.07, 0, 7); x.fill(); } }
  x.restore();
}
function coverFlat(x, cov, X, Y, w, h, r, shadow = 0.45) {
  x.save(); x.shadowColor = `rgba(0,0,0,${shadow})`; x.shadowBlur = 70; x.shadowOffsetY = 34; rr(x, X, Y, w, h, r); x.fillStyle = '#111'; x.fill(); x.restore();
  x.save(); rr(x, X, Y, w, h, r); x.clip(); x.drawImage(cov.img, X, Y, w, h); x.restore();
}
const fitBox = (cov, maxW, maxH) => { let w = maxW, h = w / cov.ratio; if (h > maxH) { h = maxH; w = h * cov.ratio; } return { w, h }; };

const MODERN = {
  // Dergi kapağı: dev başlık, önüne geçen kitap, sol altta kapak yazıları
  dergi({ X, P, cov, book, o, text, info }) {
    const d = new Date(), ay = MONTHS[d.getMonth()];
    const hd = X.head; hd.textBaseline = 'alphabetic'; hd.font = `700 30px ${SANS}`; hd.fillStyle = P.soft;
    hd.textAlign = 'left'; hd.fillText(`SAYI ${d.getMonth() + 1}`, 70, 110); hd.textAlign = 'right'; hd.fillText(`${ay.toLocaleUpperCase('tr')} ${d.getFullYear()}`, 1010, 110);
    hd.fillStyle = P.line; hd.fillRect(70, 132, 940, 3);
    hd.font = `800 330px ${SANS}`; hd.textAlign = 'center'; hd.fillStyle = P.ink; let fs = 330; while (hd.measureText('KİTAP').width > 960) { fs -= 10; hd.font = `800 ${fs}px ${SANS}`; }
    hd.fillText('KİTAP', 540, 450);
    const tail = (o.showTitle ? 260 : 120) + (info ? info.h + 40 : 0) + ((o.sign || '').trim() ? 60 : 0) + 120;
    const bt = 390, b = fitBox(cov, 600, H - tail - bt);
    if (cov.free) drawBookObj(X.book, cov, { top: bt, maxBottom: bt + b.h, maxW: 600 }); else coverFlat(X.book, cov, 540 - b.w / 2 + 70, bt, b.w, b.h, 6, 0.55);
    let y = bt + b.h + 70; const ph = X.phrase;
    ph.font = `700 96px ${HAND}`; const tw = Math.min(900, ph.measureText(text).width);
    handText(ph, P, text, 70 + tw / 2, y + 10, 900, 96, -0.03, P.brush); // sol başta el yazısı
    y += 70;
    const t = X.title;
    if (o.showTitle) {
      const { fs: tf, lines } = wrapFit(t, (book.title || '').toLocaleUpperCase('tr'), f => `800 ${f}px ${SANS}`, 940, 2, 96, 56);
      t.textAlign = 'left'; t.fillStyle = P.ink; t.font = `800 ${tf}px ${SANS}`; lines.forEach((l, i) => t.fillText(l, 70, y + tf * 0.85 + i * tf * 0.98));
      y += lines.length * tf * 0.98 + 20;
      if (book.author) { t.font = `500 40px ${SANS}`; t.fillStyle = P.soft; t.fillText(book.author, 70, y + 36); y += 60; }
    }
    if (info) drawInfo(t, P, info, y + 10, true);
    signature(t, P, o);
  },
  // Minimal: bol boşluk, ince serif, ortada sade kapak
  minimal({ X, P, cov, book, o, text, info }) {
    const ph = X.phrase; ph.textAlign = 'center'; ph.textBaseline = 'alphabetic'; ph.fillStyle = P.soft; ph.font = `italic 400 64px ${SERIF}`;
    const tl = wrapLines(ph, text.replace(/…$/, ''), 860, 2); tl.forEach((l, i) => ph.fillText(l, 540, 300 + i * 76));
    ph.fillStyle = P.line; ph.fillRect(510, 300 + tl.length * 76 - 20, 60, 3);
    const tail = (o.showTitle ? 190 : 0) + (info ? info.h + 40 : 0) + ((o.sign || '').trim() ? 70 : 0) + 180;
    const top = 300 + tl.length * 76 + 70, b = fitBox(cov, 560, H - tail - top);
    if (cov.free) drawBookObj(X.book, cov, { top, maxBottom: top + b.h, maxW: 560 }); else coverFlat(X.book, cov, 540 - b.w / 2, top, b.w, b.h, 4, P.light ? 0.25 : 0.5);
    let y = top + b.h + 110; const t = X.title; t.textAlign = 'center';
    if (o.showTitle) { t.fillStyle = P.ink; t.font = `400 60px ${SERIF}`; t.fillText(book.title || '', 540, y, 940); y += 62;
      if (book.author) { t.font = `600 28px ${SANS}`; t.fillStyle = P.soft; spaced(t, book.author.toLocaleUpperCase('tr'), 540, y, 6); } y += 60; }
    if (info) drawInfo(t, P, info, y, false);
    signature(t, P, o);
  },
  // Çalıyor: müzik çalar ekranı gibi; ilerleme çubuğu sayfa
  calar({ X, P, cov, book, o, text }) {
    const hd = X.head; playIcon(hd, 'down', 100, 150, 70, P.ink); playIcon(hd, 'dots', 980, 150, 70, P.ink);
    hd.textAlign = 'center'; hd.textBaseline = 'alphabetic'; hd.fillStyle = P.soft; hd.font = `600 28px ${SANS}`; spaced(hd, 'KİTAPLIĞINDAN', 540, 132, 6);
    hd.fillStyle = P.ink; hd.font = `700 34px ${SANS}`; hd.fillText(text.replace(/…$/, ''), 540, 180, 700);
    const b = fitBox(cov, 900, 980), top = 270 + (980 - b.h) / 2;
    if (cov.free) drawBookObj(X.book, cov, { top: 270, maxBottom: 1250, maxW: 900 }); else coverFlat(X.book, cov, 540 - b.w / 2, top, b.w, b.h, 28, 0.5);
    const t = X.title; let y = 1370;
    t.textAlign = 'left'; t.fillStyle = P.ink; t.font = `800 62px ${SANS}`; t.fillText(book.title || '', 90, y, 780);
    t.font = `500 40px ${SANS}`; t.fillStyle = P.soft; if (book.author) t.fillText(book.author, 90, y + 56, 780);
    playIcon(t, 'heart', 975, y - 18, 64, P.brush);
    const total = +book.totalPages || 0, read = Math.min(+book.readPages || 0, total || 0), pct = isDone(book, o) ? 1 : total ? read / total : 0.02;
    y += 130; rr(t, 90, y, 900, 12, 6); t.fillStyle = P.light ? 'rgba(0,0,0,.14)' : 'rgba(255,255,255,.22)'; t.fill();
    rr(t, 90, y, Math.max(12, 900 * pct), 12, 6); t.fillStyle = P.ink; t.fill(); t.beginPath(); t.arc(90 + 900 * pct, y + 6, 18, 0, 7); t.fill();
    t.font = `600 30px ${SANS}`; t.fillStyle = P.soft; t.textAlign = 'left';
    t.fillText(isDone(book, o) ? `${total || ''}${total ? '. sayfa' : 'Bitti'}` : `${read}. sayfa`, 90, y + 66);
    t.textAlign = 'right'; t.fillText(total ? `${total} sayfa` : '', 990, y + 66);
    y += 190; [['shuffle', 150, 60], ['prev', 345, 80], ['next', 735, 80], ['repeat', 930, 60]].forEach(([k, cx, s]) => playIcon(t, k, cx, y, s, P.ink));
    t.beginPath(); t.arc(540, y, 82, 0, 7); t.fillStyle = P.ink; t.fill(); playIcon(t, isDone(book, o) ? 'next' : 'pause', 540, y, 70, P.light ? '#fff' : '#111');
    signature(t, P, o);
  },
  // Buzlu cam: arka planın bulanık kopyası üstünde yarı saydam kart, kapak kartın üstünden taşar
  cam({ X, P, cov, book, o, text, info }) {
    header(X.head, P);
    const sg = (o.sign || '').trim() ? 70 : 0, rest = 190 + (o.showTitle ? 150 : 0) + (info ? info.h + 40 : 0), b = fitBox(cov, 470, Math.min(700, H - 120 - sg - rest - 300)), cardTop = 300 + b.h * 0.55, cardH = 300 + b.h + rest - cardTop;
    const g = X.phrase; // kartın kendisi (fırça katmanıyla birlikte açılır)
    g.save(); rr(g, 70, cardTop, 940, cardH, 48); g.clip(); g.filter = 'blur(28px) saturate(1.3)'; g.drawImage(X.bg.canvas, -20, -20, W + 40, H + 40); g.filter = 'none';
    g.fillStyle = P.light ? 'rgba(255,255,255,.45)' : 'rgba(255,255,255,.12)'; g.fillRect(70, cardTop, 940, cardH); g.restore();
    rr(g, 70, cardTop, 940, cardH, 48); g.strokeStyle = P.light ? 'rgba(255,255,255,.9)' : 'rgba(255,255,255,.28)'; g.lineWidth = 3; g.stroke();
    if (cov.free) drawBookObj(X.book, cov, { top: 300, maxBottom: 300 + b.h, maxW: 470 }); else coverFlat(X.book, cov, 540 - b.w / 2, 300, b.w, b.h, 10, 0.5);
    let y = 300 + b.h + 120;
    handText(g, P, text, 540, y - 20, 820, 110, -0.02, P.light ? P.ink : P.brush); y += 70;
    const t = X.title;
    if (o.showTitle) { t.textAlign = 'center'; t.fillStyle = P.ink; t.font = `800 54px ${SANS}`; t.fillText(book.title || '', 540, y + 40, 860); if (book.author) { t.fillStyle = P.soft; t.font = `500 36px ${SANS}`; t.fillText(book.author, 540, y + 92, 860); } y += 150; }
    if (info) drawInfo(t, P, info, y, false);
    signature(t, P, o);
  },
};

async function storyLayers(book, o) {
  await loadFonts();
  const { L, X } = makeLayers();
  const R = rng(book.id || book.title || 'kitap');
  const { img, cov: c0 } = await storyCover(book.cover);
  const cov = c0 || placeholderCover(book);
  const P = palette(o.theme, img);
  drawBackground(X.bg, P, R);
  const text = phraseText(o);
  const lay = o.layout || 'klasik';
  const info = infoOf(book, o), res = tailH(book, o, info) + 90;
  if (MODERN[lay]) MODERN[lay]({ X, P, cov, img, book, o, text, info, R });
  else if (lay === 'duz') { // Vitrin: düz duran büyük kapak, altta yansıma; başlık üstte fırçalı
    header(X.head, P);
    const below = brush(X.phrase, P, text, rng(text), 400);
    const b = drawBookObj(X.book, cov, { top: below + 60, maxBottom: H - Math.max(330, res + 150), maxW: 640, tilt: 0, reflect: true, pages: false });
    tail(X.title, P, book, o, info, b.bottom + 90);
  } else if (lay === 'kart') { // Polaroid: kâğıt kart içinde kapak, altında el yazısı
    const x = X.head; x.fillStyle = P.ink; x.font = `600 40px ${SANS}`; x.textBaseline = 'alphabetic'; spaced(x, 'KİTAP OKUMA', 540, 190, 15);
    const y = X.phrase, hw = handText(y, P, text, 540, 330, 900, 150, -0.03);
    y.save(); y.strokeStyle = P.spark; y.lineWidth = 9; y.lineCap = 'round'; y.beginPath(); y.moveTo(540 - hw.tw * 0.36, 330 + hw.fs * 0.55); y.quadraticCurveTo(540, 330 + hw.fs * 0.42, 540 + hw.tw * 0.4, 330 + hw.fs * 0.5); y.stroke(); y.restore();
    const k = X.book, cw = 700, pad = 44, inner = cw - pad * 2; let ih = inner / cov.ratio; if (ih > 980) ih = 980; const iw = Math.min(inner, ih * cov.ratio);
    const capH = o.showTitle ? 190 : 110, cx0 = 540 - cw / 2, cy0 = 520, ex = (info ? info.h + 60 : 0) + ((o.sign || '').trim() ? 60 : 0);
    if (cy0 + pad + ih + capH > H - 120 - ex) { ih = H - 120 - ex - cy0 - pad - capH; }
    const iw2 = Math.min(inner, ih * cov.ratio), ch = pad + ih + capH;
    k.save(); k.translate(540, cy0 + ch / 2); k.rotate(0.03); k.translate(-540, -(cy0 + ch / 2));
    k.save(); k.shadowColor = 'rgba(0,0,0,.4)'; k.shadowBlur = 60; k.shadowOffsetY = 30; k.fillStyle = '#fbf8f2'; k.fillRect(cx0, cy0, cw, ch); k.restore();
    k.drawImage(cov.img, 540 - iw2 / 2, cy0 + pad, iw2, ih);
    k.fillStyle = 'rgba(242,201,76,.75)'; k.save(); k.translate(540, cy0 + 4); k.rotate(-0.06); k.fillRect(-90, -26, 180, 52); k.restore(); // bant
    if (o.showTitle) { handText(k, {}, book.title || '', 540, cy0 + pad + ih + 70, cw - 80, 70, 0, '#1d1813'); if (book.author) handText(k, {}, book.author, 540, cy0 + pad + ih + 135, cw - 80, 48, 0, 'rgba(29,24,19,.62)'); }
    else handText(k, {}, '♡', 540, cy0 + pad + ih + 58, 100, 60, 0, '#c2533b');
    k.restore();
    tail(X.title, P, book, o, info, cy0 + ch - 20, { noTitle: true });
  } else if (lay === 'buyuk') { // Büyük yazı: sola yaslı iri el yazısı, kapak sağ altta
    const x = X.head; x.fillStyle = P.soft; x.font = `600 38px ${SANS}`; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    let px = 90; for (const ch of 'KİTAP OKUMA') { x.fillText(ch, px, 230); px += x.measureText(ch).width + 14; }
    x.fillStyle = P.spark; x.fillRect(90, 262, 120, 8);
    const top = bigText(X.phrase, P, text, 470);
    const b = drawBookObj(X.book, cov, { top, maxBottom: H - Math.max(130, res), cx: 620, maxW: 640, tilt: 0.06 });
    tail(X.title, P, book, o, info, b.bottom, { left: true });
  } else { // Fırça (ilk tasarım)
    header(X.head, P);
    const below = brush(X.phrase, P, text, rng(text));
    const b = drawBookObj(X.book, cov, { top: Math.max(below + 70, 620), maxBottom: H - Math.max(190, res) });
    tail(X.title, P, book, o, info, b.bottom);
  }
  L.cover = img ? 'ok' : book.cover ? 'fail' : 'none';
  return L;
}
function bigText(x, P, text, y0) {
  const words = text.split(/\s+/); const lines = words.length > 1 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [text];
  let fs = 210; x.font = `700 ${fs}px ${HAND}`; while (Math.max(...lines.map(l => x.measureText(l).width)) > 900 && fs > 90) { fs -= 6; x.font = `700 ${fs}px ${HAND}`; }
  x.textBaseline = 'alphabetic';
  lines.forEach((l, i) => { const y = y0 + i * fs * 0.95, tw = x.measureText(l).width;
    x.fillStyle = hexA(P.brush, 0.88); x.save(); x.translate(90, y + fs * 0.12); x.rotate(-0.02); x.fillRect(-12, -fs * 0.18, tw + 24, fs * 0.3); x.restore();
    x.fillStyle = P.ink; x.textAlign = 'left'; x.fillText(l, 90, y); });
  return y0 + lines.length * fs * 0.95 + 40;
}
function leftTitle(x, P, t, sub, y) {
  x.save(); x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = P.ink; x.font = `800 44px ${SANS}`; x.fillText(t || '', 90, y, 900);
  if (sub) { x.fillStyle = P.soft; x.font = `500 32px ${SANS}`; x.fillText(sub, 90, y + 46, 900); } x.restore();
}

// ---- Ayın kitapları: birden çok kapak tek görselde
export const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const monthLabel = ym => { const [y, m] = ym.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };
const LOC = ["Ocak'ta", "Şubat'ta", "Mart'ta", "Nisan'da", "Mayıs'ta", "Haziran'da", "Temmuz'da", "Ağustos'ta", "Eylül'de", "Ekim'de", "Kasım'da", "Aralık'ta"];
export function monthPhrase(ym) { return LOC[+ym.slice(5, 7) - 1] + ' Okuduklarım'; }

async function monthLayers(books, o) {
  await loadFonts();
  const { L, X } = makeLayers();
  const covers = await Promise.all(books.slice(0, 6).map(async b => { const r = await storyCover(b.cover); return r.cov || placeholderCover(b); }));
  const first = books.length ? (await storyCover(books[0].cover)).img : null;
  const P = palette(o.theme, first);
  drawBackground(X.bg, P, rng(o.month || 'ay'));
  const text = (o.phrase === 'ozel' && o.custom) || monthPhrase(o.month);
  const lay = o.layout || 'klasik';
  if (lay === 'calar') { // çalma listesi
    const k = X.book, hd = X.head, t = X.title;
    playIcon(hd, 'down', 100, 150, 70, P.ink); playIcon(hd, 'dots', 980, 150, 70, P.ink);
    hd.textAlign = 'center'; hd.fillStyle = P.soft; hd.font = `600 28px ${SANS}`; spaced(hd, 'OKUMA LİSTESİ', 540, 160, 6);
    const S = 520, sx = 540 - S / 2, sy = 240, q = covers.slice(0, 4);
    k.save(); k.shadowColor = 'rgba(0,0,0,.45)'; k.shadowBlur = 60; k.shadowOffsetY = 30; rr(k, sx, sy, S, S, 24); k.fillStyle = '#111'; k.fill(); k.restore();
    k.save(); rr(k, sx, sy, S, S, 24); k.clip();
    const cell = q.length >= 4 ? S / 2 : S; q.slice(0, q.length >= 4 ? 4 : 1).forEach((cv, i) => { const cx = sx + (i % 2) * cell, cy = sy + Math.floor(i / 2) * cell, s0 = Math.max(cell / cv.img.width, cell / cv.img.height);
      k.save(); k.beginPath(); k.rect(cx, cy, cell, cell); k.clip(); k.drawImage(cv.img, cx + (cell - cv.img.width * s0) / 2, cy + (cell - cv.img.height * s0) / 2, cv.img.width * s0, cv.img.height * s0); k.restore(); });
    k.restore();
    const ph = X.phrase; ph.textAlign = 'center'; ph.fillStyle = P.ink; ph.font = `800 64px ${SANS}`; ph.fillText(text, 540, sy + S + 100, 940);
    const pages = books.reduce((a, b) => a + (+b.totalPages || 0), 0);
    ph.font = `500 34px ${SANS}`; ph.fillStyle = P.soft; ph.fillText(`${books.length} kitap${pages ? ' · ' + pages.toLocaleString('tr-TR') + ' sayfa' : ''}`, 540, sy + S + 156);
    let y = sy + S + 220; const rowH = Math.min(150, (H - 140 - y) / Math.min(6, books.length));
    books.slice(0, 6).forEach((b, i) => { const cv = covers[i], th = rowH - 24, tw = th * Math.min(0.75, cv.ratio);
      t.textAlign = 'right'; t.fillStyle = P.soft; t.font = `600 34px ${SANS}`; t.fillText(String(i + 1), 125, y + rowH / 2 + 12);
      coverFlat(t, cv, 160, y + 12, tw, th, 8, 0.35);
      t.textAlign = 'left'; t.fillStyle = P.ink; t.font = `700 40px ${SANS}`; t.fillText(b.title || '', 190 + tw, y + rowH / 2 - 4, 640 - tw);
      t.fillStyle = P.soft; t.font = `500 30px ${SANS}`; if (b.author) t.fillText(b.author, 190 + tw, y + rowH / 2 + 38, 560 - tw);
      if (b.totalPages) { t.textAlign = 'right'; t.fillText(`${b.totalPages} s.`, 1000, y + rowH / 2 + 12); }
      y += rowH; });
    if (books.length > 6) { t.textAlign = 'center'; t.fillStyle = P.soft; t.font = `600 32px ${SANS}`; t.fillText(`+${books.length - 6} kitap daha`, 540, y + 40); }
    signature(t, P, o); L.cover = 'ok'; return L;
  }
  let top;
  if (lay === 'buyuk') {
    const x = X.head; x.fillStyle = P.soft; x.font = `600 38px ${SANS}`; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    let px = 90; for (const ch of 'KİTAP OKUMA') { x.fillText(ch, px, 230); px += x.measureText(ch).width + 14; } x.fillStyle = P.spark; x.fillRect(90, 262, 120, 8);
    top = bigText(X.phrase, P, text, 470);
  } else if (lay === 'kart') {
    const x = X.head; x.fillStyle = P.ink; x.font = `600 40px ${SANS}`; spaced(x, 'KİTAP OKUMA', 540, 190, 15);
    handText(X.phrase, P, text, 540, 330, 920, 130, -0.03); top = 480;
  } else { header(X.head, P); top = brush(X.phrase, P, text, rng(text)) + 60; }
  const bottom = H - (o.showTitle ? 300 : 170) - ((o.sign || '').trim() ? 50 : 0), n = covers.length, k = X.book;
  if (lay === 'kart') { // polaroid yığını
    const cols = n <= 2 ? n : n <= 4 ? 2 : 3, rows = Math.ceil(n / cols), cellW = 960 / cols, cellH = (bottom - top) / rows;
    covers.forEach((cv, i) => { const r = Math.floor(i / cols), c = i % cols, inRow = Math.min(cols, n - r * cols), ox = (960 - inRow * cellW) / 2;
      const cx = 60 + ox + cellW * (c + 0.5), cy = top + cellH * (r + 0.5), pad = 18, maxW = cellW * 0.82 - pad * 2, maxH = cellH * 0.86 - pad * 2 - 40;
      let w = maxW, h = w / cv.ratio; if (h > maxH) { h = maxH; w = h * cv.ratio; }
      const fw = w + pad * 2, fh = h + pad * 2 + 40; k.save(); k.translate(cx, cy); k.rotate([-0.05, 0.04, -0.02, 0.06, -0.04, 0.03][i]);
      k.save(); k.shadowColor = 'rgba(0,0,0,.4)'; k.shadowBlur = 36; k.shadowOffsetY = 18; k.fillStyle = '#fbf8f2'; k.fillRect(-fw / 2, -fh / 2, fw, fh); k.restore();
      k.drawImage(cv.img, -w / 2, -fh / 2 + pad, w, h); k.restore(); });
  } else if (n <= 3) { // yelpaze
    const maxW = n === 1 ? 560 : n === 2 ? 420 : 380, step = n === 1 ? 0 : n === 2 ? 330 : 260, rot = [-0.09, 0.0, 0.09];
    const order = n === 3 ? [0, 2, 1] : [...Array(n).keys()]; // ortadaki en üstte
    order.forEach(i => { const off = (i - (n - 1) / 2) * step; const hh = Math.min(bottom - top, maxW / covers[i].ratio);
      drawBookObj(k, covers[i], { top: top + (bottom - top - hh) / 2 + Math.abs(off) * 0.12, maxBottom: top + (bottom - top + hh) / 2 + Math.abs(off) * 0.12, cx: 540 + off, maxW, tilt: n === 1 ? -0.04 : n === 2 ? (i ? 0.06 : -0.06) : rot[i] }); });
  } else { // raf: iki sıra
    const rowsN = 2, per = Math.ceil(n / 2), rowH = (bottom - top) / rowsN;
    for (let r = 0; r < rowsN; r++) { const items = covers.slice(r * per, r * per + per), m = items.length, cellW = 960 / per;
      const shelfY = top + rowH * (r + 1) - 30;
      k.save(); k.shadowColor = 'rgba(0,0,0,.45)'; k.shadowBlur = 24; k.shadowOffsetY = 10; k.fillStyle = P.light ? '#d9c8a8' : '#5b3a20'; k.fillRect(70, shelfY, 940, 22); k.restore();
      k.fillStyle = P.light ? 'rgba(255,255,255,.5)' : 'rgba(255,200,140,.25)'; k.fillRect(70, shelfY, 940, 3);
      items.forEach((cv, i) => { const cx = 60 + (960 - m * cellW) / 2 + cellW * (i + 0.5), maxW = cellW * 0.8, maxH = rowH - 80;
        let w = maxW, h = w / cv.ratio; if (h > maxH) { h = maxH; w = h * cv.ratio; }
        drawBookObj(k, cv, { top: shelfY - h - 4, maxBottom: shelfY - 4, cx, maxW: w, tilt: 0, pages: false }); }); }
  }
  if (books.length > 6) { k.fillStyle = P.spark; k.font = `700 64px ${HAND}`; k.textAlign = 'right'; k.fillText(`+${books.length - 6} kitap daha`, 1000, bottom + 60); }
  if (o.showTitle) {
    const sub = `${books.length} kitap · ${books.reduce((a, b) => a + (+b.totalPages || 0), 0).toLocaleString('tr-TR')} sayfa`.replace(' · 0 sayfa', '');
    if (lay === 'buyuk') leftTitle(X.title, P, sub, null, H - 150);
    else { const t = X.title; t.textAlign = 'center'; t.fillStyle = P.ink; t.font = `800 54px ${SANS}`; t.fillText(sub, 540, H - 170, 940); }
  }
  signature(X.title, P, o);
  L.cover = 'ok';
  return L;
}

/** Katmanları tek tuvalde birleştirir */
function compose(L) { const c = layer(), x = c.getContext('2d'); for (const k of ['bg', 'head', 'phrase', 'book', 'title']) x.drawImage(L[k], 0, 0); c.dataset.cover = L.cover; return c; }
export async function drawStory(book, o) { return compose(await storyLayers(book, o)); }
export async function drawMonth(books, o) { return compose(await monthLayers(books, o)); }
export async function storyFrame(book, o, t) { const L = await storyLayers(book, o), c = layer(); frame(c.getContext('2d'), L, t, layer()); return c; }
export async function storyVideo(book, o) { return recordVideo(await storyLayers(book, o)); }

// ---- Hareket: üst etiket iner, fırça soldan sağa açılır, kitap yükselir, ad belirir, kapakta ışık geçer
export const ANIM_SECONDS = 5.5;
const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const easeBack = t => { t = Math.min(1, Math.max(0, t)); const c = 1.4; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const span = (t, a, b) => (t - a) / (b - a);
function frame(x, L, t, tmp) {
  x.clearRect(0, 0, W, H);
  const z = 1.06 - 0.06 * ease(t / ANIM_SECONDS); x.save(); x.translate(W / 2, H / 2); x.scale(z, z); x.drawImage(L.bg, -W / 2, -H / 2); x.restore();
  const h = ease(span(t, 0.15, 0.75)); x.save(); x.globalAlpha = h; x.drawImage(L.head, 0, -30 * (1 - h)); x.restore();
  const p = ease(span(t, 0.5, 1.4)); if (p > 0) { x.save(); x.beginPath(); x.rect(0, 0, W * p, H); x.clip(); x.drawImage(L.phrase, 0, 0); x.restore(); }
  const bt = span(t, 1.15, 2.1), b = easeBack(bt); if (bt > 0) { x.save(); x.globalAlpha = ease(bt * 1.6); x.translate(W / 2, H * 0.6); const s = 0.92 + 0.08 * b; x.scale(s, s); x.translate(-W / 2, -H * 0.6 + 140 * (1 - b)); x.drawImage(L.book, 0, 0); x.restore(); }
  const tt = ease(span(t, 2.0, 2.6)); if (tt > 0) { x.save(); x.globalAlpha = tt; x.drawImage(L.title, 0, 24 * (1 - tt)); x.restore(); }
  const g = span(t, 2.7, 3.6); if (g > 0 && g < 1) { // ışık geçişi yalnızca kitap katmanının üstünde
    const y = tmp.getContext('2d'); y.clearRect(0, 0, W, H); y.globalCompositeOperation = 'source-over'; y.drawImage(L.book, 0, 0); y.globalCompositeOperation = 'source-atop';
    const cx = -400 + g * (W + 800), gr = y.createLinearGradient(cx - 220, 0, cx + 220, 300); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,250,235,.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    y.fillStyle = gr; y.fillRect(0, 0, W, H); y.globalCompositeOperation = 'destination-in'; y.drawImage(L.book, 0, 0); y.globalCompositeOperation = 'source-over';
    x.drawImage(tmp, 0, 0); }
}
/** Önizlemede döngüyle oynatır; durdurma fonksiyonu döner */
export function playPreview(canvas, L) {
  const x = canvas.getContext('2d'), tmp = layer(); let stop = false, t0 = performance.now();
  const loop = now => { if (stop) return; let t = (now - t0) / 1000; if (t > ANIM_SECONDS + 0.8) { t0 = now; t = 0; } frame(x, L, Math.min(t, ANIM_SECONDS), tmp); requestAnimationFrame(loop); };
  requestAnimationFrame(loop); return () => { stop = true; };
}
export function videoType() {
  if (typeof MediaRecorder === 'undefined') return null;
  return ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(t => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } }) || null;
}
/** Animasyonu gerçek zamanda çizip video olarak kaydeder */
export function recordVideo(L, onProgress) {
  return new Promise((resolve, reject) => {
    const type = videoType(); if (!type) return reject(new Error('Bu tarayıcı video kaydını desteklemiyor.'));
    const c = layer(), x = c.getContext('2d'), tmp = layer(); frame(x, L, 0, tmp);
    const stream = c.captureStream(30), rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000 }), parts = [];
    rec.ondataavailable = e => e.data.size && parts.push(e.data);
    rec.onstop = () => { stream.getTracks().forEach(tr => tr.stop()); resolve(new Blob(parts, { type: type.split(';')[0] })); };
    rec.onerror = e => reject(e.error || new Error('Kayıt yapılamadı.'));
    rec.start(250); const t0 = performance.now(), total = ANIM_SECONDS + 0.3;
    const loop = now => { const t = (now - t0) / 1000; frame(x, L, Math.min(t, ANIM_SECONDS), tmp); onProgress?.(Math.min(1, t / total)); if (t < total) requestAnimationFrame(loop); else rec.stop(); };
    requestAnimationFrame(loop);
  });
}

function storyDialog({ heading, st, phrases, build, fileBase: fb, shareTitle, empty }) {
  const fileBase = () => (typeof fb === 'function' ? fb() : fb);
  const preview = el('div', { class: 'share-preview story-preview' });
  const note = el('p', { class: 'muted small share-note', hidden: true });
  const status = el('p', { class: 'muted small story-status', hidden: true });
  let layers = null, still = null, stopAnim = null, seq = 0;
  const canMove = !!videoType();
  const render = async () => {
    const my = ++seq; stopAnim?.(); stopAnim = null;
    if (empty?.()) { preview.replaceChildren(el('p', { class: 'muted', style: 'padding:2rem 1rem;text-align:center' }, empty())); layers = null; return; }
    const L = await build(st); if (my !== seq) return; layers = L;
    const cv = layer(); cv.classList.add('share-canvas', 'story-canvas'); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Story görseli önizlemesi');
    if (st.motion && canMove) stopAnim = playPreview(cv, L); else { cv.getContext('2d').drawImage(compose(L), 0, 0); }
    still = cv; preview.replaceChildren(cv);
    note.hidden = L.cover !== 'fail'; note.textContent = 'Kapak görsele eklenemedi. Kitabı düzenleyip kapağı fotoğraf olarak yüklersen story kapaklı olur.';
    try { localStorage.setItem(PREF, JSON.stringify({ layout: st.layout, theme: st.theme, showTitle: st.showTitle, custom: st.custom, motion: st.motion, details: st.details, sign: st.sign })); } catch { /* */ }
    syncButtons();
  };
  const seg = (items, key, after) => {
    const w = el('div', { class: 'chips seg share-seg', role: 'group' });
    for (const it of items) {
      const b = el('button', { type: 'button', class: 'chip-btn chip-sm', 'aria-pressed': String(st[key] === it.id) }, it.label);
      b.onclick = () => { st[key] = it.id; w.querySelectorAll('button').forEach(z => z.setAttribute('aria-pressed', String(z === b))); after?.(it.id); render(); };
      w.append(b);
    }
    return w;
  };
  const row = (label, control) => el('div', { class: 'share-row' }, el('span', { class: 'field-label' }, label), control);
  const customIn = el('input', { type: 'text', maxlength: '28', value: st.custom, placeholder: 'Kendi başlığını yaz', class: 'input' });
  let tm; customIn.oninput = () => { st.custom = customIn.value; clearTimeout(tm); tm = setTimeout(render, 250); };
  const customRow = row('Yazın', customIn); customRow.hidden = st.phrase !== 'ozel';
  const signIn = el('input', { type: 'text', maxlength: '40', value: st.sign || '', placeholder: 'Örneğin @kullaniciadin', class: 'input' });
  let ts; signIn.oninput = () => { st.sign = signIn.value; clearTimeout(ts); ts = setTimeout(render, 300); };
  const ck = (label, key) => { const i = el('input', { type: 'checkbox' }); i.checked = !!st[key]; i.onchange = () => { st[key] = i.checked; render(); }; return el('label', { class: 'share-check story-check' }, i, ' ' + label); };
  const toBlob = c => new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('Görsel hazırlanamadı.'))), 'image/png'));
  const canShare = !!(navigator.canShare && navigator.share);
  const out = async () => { // hareketliyse video, değilse PNG
    if (!layers) throw new Error('Önce görsel hazırlanmalı.');
    if (st.motion && canMove) {
      stopAnim?.(); status.hidden = false; status.textContent = 'Video hazırlanıyor… %0';
      try { const blob = await recordVideo(layers, p => { status.textContent = `Video hazırlanıyor… %${Math.round(p * 100)}`; });
        return { blob, name: `${fileBase()}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}` }; }
      finally { status.hidden = true; if (st.motion) stopAnim = playPreview(still, layers); }
    }
    return { blob: await toBlob(compose(layers)), name: `${fileBase()}.png` };
  };
  let working = false;
  const act = async share => {
    if (working) return; working = true; syncButtons();
    try { const { blob, name } = await out(), file = new File([blob], name, { type: blob.type });
      if (share && canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: shareTitle() });
      else { download(name, blob); toast(st.motion ? 'Video indirildi.' : 'Görsel indirildi.'); }
    } catch (e) { if (e?.name !== 'AbortError') toast('Paylaşılamadı: ' + (e.message || e), { type: 'error' }); }
    finally { working = false; syncButtons(); }
  };
  const shareBtn = button(canShare ? 'Paylaş' : 'İndir', { variant: 'primary', icon: canShare ? 'share' : 'download', onClick: () => act(true) });
  const dlBtn = canShare ? button('İndir', { icon: 'download', onClick: () => act(false) }) : null;
  const syncButtons = () => { for (const b of [shareBtn, dlBtn]) if (b) b.disabled = working || !layers; };
  const dlg = el('dialog', { class: 'dialog dialog-wide share-dialog story-dialog' },
    el('div', { class: 'share-head' }, el('h2', {}, heading)),
    preview, status, note,
    phrases.extra || null,
    row('Başlık', seg(phrases.items, 'phrase', id => { customRow.hidden = id !== 'ozel'; if (id === 'ozel') customIn.focus(); })), customRow,
    row('Yerleşim', seg(STORY_LAYOUTS, 'layout')),
    row('Tema', seg(STORY_THEMES, 'theme')),
    el('div', { class: 'story-checks' }, ck(phrases.titleLabel, 'showTitle'), phrases.detailsLabel ? ck(phrases.detailsLabel, 'details') : null, canMove ? ck('Hareketli (5 sn video)', 'motion') : null),
    phrases.after || null,
    row('İmza', signIn),
    el('p', { class: 'muted small' }, `Story boyutunda (1080×1920). ${canMove ? 'Hareketli seçilirse video olarak paylaşılır. ' : ''}${canShare ? 'Paylaş menüsünden Instagram ya da WhatsApp durumunu seçebilirsin.' : ''}`),
    el('div', { class: 'row-actions end sticky-actions' }, button('Kapat', { variant: 'ghost', onClick: () => dlg.close() }), dlBtn, shareBtn));
  dlg.addEventListener('close', () => { stopAnim?.(); seq++; dlg.remove(); });
  document.body.append(dlg); dlg.showModal(); render();
  return { render };
}
const loadPref = () => { try { return JSON.parse(localStorage.getItem(PREF) || '{}'); } catch { return {}; } };

export function openStoryDialog(book) {
  const sv = loadPref();
  const st = { layout: sv.layout || 'klasik', theme: sv.theme || 'masa', showTitle: !!sv.showTitle, motion: !!sv.motion, phrase: phraseFor(book.status), custom: sv.custom || '', details: sv.details !== false, sign: sv.sign || '', quote: '' };
  // Alıntı adayları: önce favoriler, sonra kısa olanlar
  const qs = highlightsOf(book.id).map(h => (h.text || '').replace(/\s+/g, ' ').trim()).filter(t => t.length >= 20 && t.length <= 240);
  const favs = new Set(highlightsOf(book.id).filter(h => h.favorite).map(h => (h.text || '').replace(/\s+/g, ' ').trim()));
  const cands = [...qs.filter(t => favs.has(t)), ...qs.filter(t => !favs.has(t)).sort((a, b) => a.length - b.length)];
  let qi = -1; st.quote = '';
  const qBtn = button('Alıntı ekle', { small: true, variant: 'ghost', icon: 'quote', onClick: () => { qi = qi + 1 >= cands.length ? -1 : qi + 1; st.quote = qi < 0 ? '' : cands[qi]; qBtn.lastChild.textContent = qi < 0 ? 'Alıntı ekle' : qi + 1 < cands.length ? 'Başka alıntı' : 'Alıntıyı kaldır'; st.details = true; D.render(); } });
  const after = cands.length ? el('div', { class: 'story-quote-row' }, qBtn, el('span', { class: 'muted small' }, '“Bitirdim” görselinde puanın altında görünür')) : null;
  const D = storyDialog({ heading: 'Story görseli', st, phrases: { items: STORY_PHRASES, titleLabel: 'Altına kitap adı ve yazarı yaz', detailsLabel: 'Ayrıntılar (okurken ilerleme, bitince puan ve süre)', after },
    build: o => storyLayers(book, o), fileBase: `satir-izi-story-${slugify(book.title || 'kitap')}`, shareTitle: () => book.title || 'Kitap' });
}

/** Ayın kitapları: o ay bitirilen kitaplar (kitap seçimi değiştirilebilir) */
export function openMonthStory(allBooks) {
  const done = allBooks.filter(b => b.status === 'tamamlandi' && /^\d{4}-\d{2}/.test(b.endDate || ''));
  const months = [...new Set(done.map(b => b.endDate.slice(0, 7)))].sort().reverse();
  const now = new Date().toISOString().slice(0, 7); if (!months.includes(now)) months.unshift(now);
  const sv = loadPref();
  const st = { layout: sv.layout || 'klasik', theme: sv.theme || 'masa', showTitle: true, motion: !!sv.motion, sign: sv.sign || '', phrase: 'ay', custom: '', month: months.find(m => done.some(b => b.endDate.startsWith(m))) || now, off: new Set() };
  const inMonth = () => done.filter(b => b.endDate.startsWith(st.month)).sort((a, b) => a.endDate.localeCompare(b.endDate));
  const picked = () => inMonth().filter(b => !st.off.has(b.id));
  const monthSel = el('select', { class: 'input' }, ...months.slice(0, 18).map(m => el('option', { value: m, selected: m === st.month }, `${monthLabel(m)} (${done.filter(b => b.endDate.startsWith(m)).length} kitap)`)));
  const list = el('div', { class: 'chips story-books' });
  const drawList = () => list.replaceChildren(...inMonth().map(b => { const on = !st.off.has(b.id); const btn = el('button', { type: 'button', class: 'chip-btn chip-sm', 'aria-pressed': String(on) }, b.title);
    btn.onclick = () => { on ? st.off.add(b.id) : st.off.delete(b.id); drawList(); D.render(); }; return btn; }));
  monthSel.onchange = () => { st.month = monthSel.value; st.off.clear(); drawList(); D.render(); };
  const extra = el('div', {}, el('div', { class: 'share-row' }, el('span', { class: 'field-label' }, 'Ay'), monthSel), el('div', { class: 'share-row' }, el('span', { class: 'field-label' }, 'Kitaplar'), list));
  drawList();
  const D = storyDialog({ heading: 'Ayın kitapları', st,
    phrases: { items: [{ id: 'ay', label: 'Ayın adıyla' }, { id: 'ozel', label: 'Kendi yazım' }], titleLabel: 'Kitap ve sayfa sayısını yaz', extra },
    empty: () => picked().length ? null : 'Bu ay bitirdiğin kitap görünmüyor. Kitabı “Tamamlandı” yapıp bitirme tarihini girince burada çıkar.',
    build: o => monthLayers(picked(), o), fileBase: () => `satir-izi-${st.month}-okuduklarim`, shareTitle: () => monthPhrase(st.month) });
}
