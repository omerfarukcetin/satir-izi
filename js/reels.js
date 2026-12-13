// Reels şablonları: alıntıyı 9:16 dikey, sayfa sayfa ilerleyen bir videoya çevirir (canvas, çevrimdışı çalışır).
// Üç biçim: Sinematik (koyu zemin, altın vurgular), Sayfa çevir (kitap sayfası, fosforlu kalem), Kaydır (karusel kartları).
// Alıntı cümlelere göre sayfalara bölünür; kelimeler okunuş hızıyla (seslendirme varsa sesle aynı anda) belirginleşir.

export const REEL_STYLES = [
  { id: 'r-sinema', label: 'Sinematik' },
  { id: 'r-kitap', label: 'Sayfa çevir' },
  { id: 'r-kart', label: 'Kaydır' },
];
export const isReel = id => REEL_STYLES.some(s => s.id === id);

const W = 1080, H = 1920;
const SANS = (w, s) => `${w} ${s}px "Plus Jakarta Sans", system-ui, sans-serif`;
const SERIF = (w, s) => `${w >= 700 ? 700 : 500} ${s}px Georgia, "Noto Serif", "Times New Roman", serif`;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = p => 1 - Math.pow(1 - clamp(p), 3);
const smooth = p => { p = clamp(p); return p * p * (3 - 2 * p); };
const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (a, b, p) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * p)).join(',')})`; };
const rgba = (h, a) => `rgba(${hex(h).join(',')},${a})`;
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const lower = s => s.toLocaleLowerCase('tr');

// ---------------- metin: kelimeler, sayfalar, zamanlama ----------------
function tokenize(text) {
  const t = String(text || '').trim().replace(/\s+/g, ' ');
  const words = []; let pos = 0;
  for (const w of t.split(' ')) { if (!w) continue; const i = t.indexOf(w, pos); words.push({ w, a: i, b: i + w.length }); pos = i + w.length; }
  return { t, words };
}
const ends = w => /[.!?…]["”»'’)]*$/.test(w);
function paginate(words) {
  const sents = []; let cur = [];
  words.forEach((w, i) => { cur.push(i); if (ends(w.w)) { sents.push(cur); cur = []; } });
  if (cur.length) sents.push(cur);
  const MAX = 26, MIN = 7, out = [];
  const split = s => {
    if (s.length <= MAX) return out.push(s);
    const mid = s.length / 2; let best = -1, bd = 1e9;
    s.forEach((wi, k) => { if (k >= 6 && k <= s.length - 6 && /[,;:]["”»']*$/.test(words[wi].w) && Math.abs(k + 1 - mid) < bd) { bd = Math.abs(k + 1 - mid); best = k + 1; } });
    if (best < 0) best = Math.round(mid);
    split(s.slice(0, best)); split(s.slice(best));
  };
  sents.forEach(split);
  for (let i = 0; i < out.length; i++) { // çok kısa sayfalar komşusuyla birleşir
    if (out[i].length < MIN && out.length > 1) {
      const j = i + 1 < out.length && (i === 0 || out[i + 1].length <= out[i - 1].length) ? i + 1 : i - 1;
      if (out[i].length + out[j].length <= MAX + 4) { const m = j > i ? [...out[i], ...out[j]] : [...out[j], ...out[i]]; out.splice(Math.min(i, j), 2, m); i = -1; }
    }
  }
  return out;
}
function markHighlights(t, words, phrases) {
  const L = lower(t), ranges = [];
  for (const p of phrases || []) { const q = lower(String(p).trim()); if (q.length < 2) continue; let i = L.indexOf(q); while (i >= 0) { ranges.push([i, i + q.length]); i = L.indexOf(q, i + q.length); } }
  for (const w of words) w.hl = ranges.some(([a, b]) => w.a < b && w.b > a);
}

/** Satırlara böler */
function wrap(x, idxs, words, font, maxW) {
  x.font = font; const sp = x.measureText(' ').width, lines = []; let cur = [], cw = 0;
  for (const i of idxs) { const wl = x.measureText(words[i].w).width;
    if (cur.length && cw + sp + wl > maxW) { lines.push({ items: cur, w: cw }); cur = []; cw = 0; }
    cw += (cur.length ? sp : 0) + wl; cur.push({ i, wl }); }
  if (cur.length) lines.push({ items: cur, w: cw });
  return { lines, sp };
}
function fitText(x, idxs, words, fontFn, sizes, maxW, maxH, lhK) {
  for (const s of sizes) { const r = wrap(x, idxs, words, fontFn(s), maxW), lh = Math.round(s * lhK); if (r.lines.length * lh <= maxH || s === sizes[sizes.length - 1]) return { ...r, size: s, lh, font: fontFn(s) }; }
}
function spaced(x, text, cx, y, track) {
  const ch = [...text], ws = ch.map(c => x.measureText(c).width), tot = ws.reduce((a, b) => a + b, 0) + track * (ch.length - 1);
  let px = cx - tot / 2; x.textAlign = 'left';
  ch.forEach((c, k) => { x.fillText(c, px, y); px += ws[k] + track; });
}
function wrapPlain(x, text, font, maxW) {
  x.font = font; const out = []; let cur = '';
  for (const w of text.split(/\s+/)) { const t = cur ? cur + ' ' + w : w; if (cur && x.measureText(t).width > maxW) { out.push(cur); cur = w; } else cur = t; }
  if (cur) out.push(cur); return out;
}
function rr(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
function coverSize(cov, w) { const r = cov.free ? clamp(cov.ratio, 0.5, 1.2) : clamp(cov.ratio, 0.6, 0.78); return [w, Math.round(w / r)]; }
function drawCover(x, cov, X, Y, w, alpha = 1, shadow = true) {
  const [, h] = coverSize(cov, w); x.save(); x.globalAlpha *= alpha;
  if (cov.free) { if (shadow) { x.shadowColor = 'rgba(0,0,0,0.35)'; x.shadowBlur = w * 0.12; x.shadowOffsetY = w * 0.05; }
    const s = Math.min(w / cov.img.width, h / cov.img.height); x.drawImage(cov.img, X + (w - cov.img.width * s) / 2, Y + (h - cov.img.height * s) / 2, cov.img.width * s, cov.img.height * s); x.restore(); return h; }
  const r = Math.max(2, w * 0.04);
  if (shadow) { x.save(); x.shadowColor = 'rgba(0,0,0,0.38)'; x.shadowBlur = w * 0.16; x.shadowOffsetY = w * 0.06; rr(x, X, Y, w, h, r); x.fillStyle = '#ddd'; x.fill(); x.restore(); }
  rr(x, X, Y, w, h, r); x.clip();
  const img = cov.img, iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, s = Math.max(w / iw, h / ih);
  x.drawImage(img, X + (w - iw * s) / 2, Y + (h - ih * s) / 2, iw * s, ih * s); x.restore();
  return h;
}

/**
 * Reels animasyonunu hazırlar.
 * o: { style, text, title, author, page, cov (prepCover çıktısı ya da null), brand, hook, highlights: [...],
 *      narr (seslendirme süresi, sn), speakFrac (sesin alıntıya düşen payı; sonda kitap adı okunuyorsa < 1) }
 * Döner: { w, h, total, lead, draw(ctx, t) }
 */
export function buildReel(o) {
  const style = o.style, { t: text, words } = tokenize(o.text);
  markHighlights(text, words, o.highlights);
  const pages = paginate(words), NP = pages.length;
  const hook = String(o.hook || '').trim();
  const INTRO = hook ? 2.6 : 2.0, lead = INTRO;
  const len = text.length || 1;
  if (o.narr) { const speak = o.narr * (o.speakFrac || 1); words.forEach(w => { w.t = lead + 0.1 + speak * w.a / len; }); }
  else { const pageOf = new Map(); pages.forEach((p, k) => p.forEach(i => pageOf.set(i, k))); words.forEach((w, i) => { w.t = lead + 0.35 + w.a / 14 + pageOf.get(i) * 0.9; }); }
  const t0 = pages.map((p, k) => (k === 0 ? lead - 0.3 : words[p[0]].t - 0.5));
  const lastT = words.length ? words[words.length - 1].t : lead;
  const speechEnd = o.narr ? lead + o.narr : lastT + 1.2;
  const outro = o.narr && (o.speakFrac || 1) < 0.999 ? Math.max(lastT + 0.9, lead + o.narr * o.speakFrac) : Math.max(lastT + 1.6, speechEnd - 0.4);
  const total = Math.max(outro + 4.4, speechEnd + 1.0);
  const meta = { title: o.title || '', author: o.author || '', page: o.page ? `s. ${o.page}` : '', brand: o.brand || '', cov: o.cov || null };
  const S = { words, pages, NP, hook, lead, t0, outro, total, meta, lastT };
  const draw = style === 'r-sinema' ? sinema(S) : style === 'r-kart' ? panels(S, 'kart') : panels(S, 'kitap');
  return { w: W, h: H, total, lead, outro, pages: NP, draw: (x, t) => { draw(x, t); const ef = smooth((t - (total - 0.7)) / 0.7); if (ef > 0) { x.fillStyle = `rgba(0,0,0,${ef})`; x.fillRect(0, 0, W, H); } } };
}

// ---------------- 1) Sinematik ----------------
function sinema(S) {
  const CREAM = '#f3ead7', GOLD = '#d9b35b', { words, pages, NP, meta } = S;
  const bg = canvas(W, H), b = bg.getContext('2d');
  const g = b.createRadialGradient(W / 2, H * 0.42, 50, W / 2, H * 0.42, H * 0.8); g.addColorStop(0, '#2b2316'); g.addColorStop(1, '#0d0b08');
  b.fillStyle = g; b.fillRect(0, 0, W, H);
  if (meta.cov) { b.save(); b.globalAlpha = 0.07; b.filter = 'blur(30px)'; const cw = 900; drawCover(b, meta.cov, (W - cw) / 2 + 160, 900, cw, 1, false); b.restore(); }
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const parts = Array.from({ length: 44 }, () => ({ x: rnd() * W, y: rnd() * H, v: 8 + rnd() * 18, r: 1.2 + rnd() * 2.2, a: 0.25 + rnd() * 0.55, ph: rnd() * 6.28 }));
  const thumb = { x: 110, y: 190, w: 104 };
  const x0 = canvas(1, 1).getContext('2d');
  const lay = pages.map(p => fitText(x0, p, words, s => SERIF(500, s), [76, 72, 68, 64, 60, 56], 860, 760, 1.42));
  const hookLines = S.hook ? wrapPlain(x0, S.hook, SANS(800, 100), 920) : [];
  return (x, t) => {
    x.drawImage(bg, 0, 0);
    for (const p of parts) { const y = ((p.y - p.v * t) % H + H) % H, px = p.x + 14 * Math.sin(t * 0.4 + p.ph); x.globalAlpha = p.a * (0.6 + 0.4 * Math.sin(t * 1.3 + p.ph)); x.fillStyle = GOLD; x.beginPath(); x.arc(px, y, p.r, 0, 7); x.fill(); }
    x.globalAlpha = 1; x.textBaseline = 'alphabetic';
    if (t < S.lead) { // açılış
      const out = 1 - smooth((t - (S.lead - 0.35)) / 0.35);
      if (S.hook) {
        const lh = 128, y0 = 960 - hookLines.length * lh / 2 + 70, goldFrom = Math.max(1, Math.ceil(hookLines.length / 2));
        x.font = SANS(800, 100); x.textAlign = 'center';
        hookLines.forEach((L, i) => { const p = ease((t + 0.2 - i * 0.18) / 0.45); x.globalAlpha = p * out; x.fillStyle = i >= goldFrom && hookLines.length > 1 ? GOLD : CREAM; x.fillText(L, W / 2, y0 + i * lh + (1 - p) * 60); });
        const yb = y0 + hookLines.length * lh - 40, lw = 160 * ease((t - 0.9) / 0.5);
        x.globalAlpha = out; x.fillStyle = GOLD; x.fillRect(W / 2 - lw / 2, yb, lw, 5);
        x.globalAlpha = ease((t - 1.1) / 0.5) * out * 0.8; x.fillStyle = CREAM; x.font = SANS(500, 32);
        spaced(x, (meta.title || meta.author).toLocaleUpperCase('tr'), W / 2, yb + 62, 5);
      } else introPlain(x, t, out, CREAM, GOLD);
      x.globalAlpha = 1; return;
    }
    const inOut = t >= S.outro, lt = t - S.outro;
    // üst bant
    const ha = ease((t - S.lead) / 0.6) * (inOut ? 1 - smooth(lt / 0.4) : 1);
    if (ha > 0) {
      const tx = meta.cov ? thumb.x + thumb.w + 34 : 120;
      if (meta.cov && !inOut) drawCover(x, meta.cov, thumb.x, thumb.y, thumb.w, ha);
      x.globalAlpha = ha; x.fillStyle = CREAM; x.font = SANS(600, 30); x.textAlign = 'left';
      x.fillText(trunc(x, meta.title.toLocaleUpperCase('tr'), 960 - tx - 120), tx, thumb.y + 58);
      x.fillStyle = GOLD; x.font = SANS(400, 27); x.fillText(trunc(x, meta.author, 960 - tx - 120), tx, thumb.y + 104);
      const ci = Math.max(1, Math.min(NP, S.t0.filter(v => t >= v).length)), s = `${String(ci).padStart(2, '0')} / ${String(NP).padStart(2, '0')}`;
      x.fillStyle = rgba(CREAM, 0.55 * ha); x.textAlign = 'right'; x.fillText(s, 960, thumb.y + 104);
      const pr = clamp((t - S.lead) / (S.lastT + 0.4 - S.lead));
      x.fillStyle = rgba(CREAM, 0.16 * ha); x.fillRect(120, 410, 840, 3); x.fillStyle = GOLD; x.fillRect(120, 409, 840 * pr, 5);
      x.globalAlpha = 1;
    }
    // sayfalar
    pages.forEach((p, k) => {
      const end = k + 1 < NP ? S.t0[k + 1] : S.outro + 0.4;
      if (t < S.t0[k] || t > end + 0.35) return;
      const ca = ease((t - S.t0[k]) / 0.35) * (1 - smooth((t - end + 0.05) / 0.35)); if (ca <= 0) return;
      const L = lay[k], top = 1000 - L.lines.length * L.lh / 2 + (1 - ease((t - S.t0[k]) / 0.35)) * 30;
      x.globalAlpha = 0.5 * ca; x.fillStyle = GOLD; x.font = SERIF(700, 220); x.textAlign = 'left'; x.fillText('“', 90, top - 20);
      x.font = L.font;
      L.lines.forEach((ln, li) => {
        let px = (W - ln.w) / 2; const y = top + li * L.lh + L.size;
        ln.items.forEach(({ i, wl }, j) => {
          const w = words[i], q = ease((t - w.t + 0.12) / 0.28);
          x.globalAlpha = (0.24 + 0.76 * q) * ca; x.fillStyle = w.hl ? GOLD : CREAM; x.fillText(w.w, px, y - 6 * (1 - q) * (q > 0));
          if (w.hl && q > 0) { const nx = ln.items[j + 1], ext = nx && words[nx.i].hl ? L.sp : 0; x.globalAlpha = 0.7 * ca; x.fillRect(px, y + L.size * 0.2, (wl + ext) * ease((t - w.t + 0.05) / 0.4), 4); }
          px += wl + L.sp;
        });
      });
      x.globalAlpha = 1;
    });
    // imza
    if (!inOut) brandLine(x, meta.brand, 1500, ease((t - S.lead) / 0.6), GOLD, rgba(CREAM, 0.75));
    if (inOut) { // kapanış: küçük kapak ortaya gelir
      const p = smooth(lt / 1.1);
      let yb;
      if (meta.cov) { const w1 = 440, w = thumb.w + (w1 * (1 + 0.03 * clamp((lt - 1.1) / 6)) - thumb.w) * p, X = thumb.x + ((W - w) / 2 - thumb.x) * p, Y = thumb.y + (250 - thumb.y) * p;
        const h = drawCover(x, meta.cov, X, Y, w); yb = 250 + coverSize(meta.cov, w1)[1] + 70; void h; }
      else yb = 700;
      outroText(x, lt, yb, CREAM, GOLD, CREAM, SERIF(700, 58), W / 2, meta);
      brandLine(x, meta.brand, 1500, 1, GOLD, rgba(CREAM, 0.75));
    }
  };
  function introPlain(x, t, out, ink, acc) {
    let y = 560;
    if (meta.cov) { const p = ease(t / 0.6), w = 400; x.save(); x.globalAlpha = p * out; drawCover(x, meta.cov, (W - w) / 2, 380 + (1 - p) * 50, w); x.restore(); y = 380 + coverSize(meta.cov, w)[1] + 110; }
    x.textAlign = 'center'; const p2 = ease((t - 0.4) / 0.5);
    x.globalAlpha = p2 * out; x.fillStyle = ink; x.font = SERIF(700, 64); wrapPlain(x, meta.title, SERIF(700, 64), 900).slice(0, 2).forEach((l, i) => x.fillText(l, W / 2, y + i * 78));
    x.fillStyle = acc; x.font = SANS(500, 34); x.fillText(meta.author, W / 2, y + (meta.title.length > 26 ? 160 : 82) + 6);
  }
}
function trunc(x, s, maxW) { if (x.measureText(s).width <= maxW) return s; while (s.length > 1 && x.measureText(s + '…').width > maxW) s = s.slice(0, -1); return s + '…'; }
function brandLine(x, brand, y, a, acc, ink, cx = W / 2) {
  if (!brand || a <= 0) return; x.save(); x.globalAlpha = a; x.font = SANS(600, 27); x.textAlign = 'left';
  const tw = x.measureText(brand).width, x0 = cx - (tw + 44) / 2;
  x.fillStyle = acc; rr(x, x0, y - 22, 30, 5, 2); x.fill(); rr(x, x0, y - 11, 20, 5, 2); x.fill();
  x.fillStyle = ink; x.fillText(brand, x0 + 44, y); x.restore();
}
/** Kapanıştaki sayfa, kitap adı, yazar ve "Kaydet • Paylaş" */
function outroText(x, lt, yb, ink, acc, faint, titleFont, cx = W / 2, M = null) {
  const m = M || { page: '', title: '', author: '' };
  x.save(); x.textAlign = 'center';
  const a1 = ease((lt - 0.8) / 0.5); x.globalAlpha = a1; x.fillStyle = acc; x.fillRect(cx - 50, yb, 100, 4);
  let y = yb + 70;
  if (m.page) { x.fillStyle = ink; x.font = SERIF(500, 44); x.fillText(m.page, cx, y); y += 90; } else y += 20;
  const a2 = ease((lt - 1.2) / 0.5); x.globalAlpha = a2; x.fillStyle = ink;
  const tl = wrapPlain(x, m.title, titleFont, 860).slice(0, 2); x.font = titleFont; tl.forEach((l, i) => x.fillText(l, cx, y + i * 70)); y += tl.length * 70 + 4;
  x.fillStyle = acc; x.font = SANS(500, 30); x.fillText(m.author, cx, y); y += 80;
  const a3 = ease((lt - 1.9) / 0.5);
  if (a3 > 0) { x.globalAlpha = a3; x.font = SANS(600, 28); const s = 'Kaydet  •  Paylaş', tw = x.measureText(s).width;
    rr(x, cx - tw / 2 - 40, y, tw + 80, 70, 35); x.strokeStyle = acc; x.lineWidth = 3; x.stroke(); x.fillStyle = faint; x.fillText(s, cx, y + 45); }
  x.restore();
}

// ---------------- 2) Sayfa çevir & 3) Kaydır: panel (sayfa/kart) tabanlı ----------------
function panels(S, kind) {
  const K = kind === 'kitap';
  const PW = 900, PH = K ? 1420 : 1320, PX = (W - PW) / 2, PY = K ? 170 : 200, MARG = K ? 92 : 84;
  const C = K ? { ink: '#28201a', unread: '#bbae9a', key: '#28201a', mark: 'rgba(246,205,70,0.6)', faint: '#8c7e68', acc: '#c8a03c', paper: '#f6efdf' }
    : { ink: '#162823', unread: '#acbab4', key: '#0a765e', mark: 'rgba(204,236,223,1)', faint: '#6e807a', acc: '#0a765e', paper: '#faf7f0' };
  const { words, pages, NP, meta } = S;
  const qFont = s => (K ? SERIF(500, s) : SANS(600, s));
  const x0 = canvas(1, 1).getContext('2d');
  const lay = pages.map(p => fitText(x0, p, words, qFont, K ? [78, 72, 66, 60, 56, 52] : [68, 62, 56, 52, 48, 44], PW - 2 * MARG, PH - 540, K ? 1.5 : 1.45));
  // zemin
  const bg = canvas(W, H), b = bg.getContext('2d');
  if (K) {
    const g = b.createRadialGradient(W / 2, H * 0.47, 60, W / 2, H * 0.47, H * 0.75); g.addColorStop(0, '#463626'); g.addColorStop(1, '#1b140e');
    b.fillStyle = g; b.fillRect(0, 0, W, H);
    b.save(); b.shadowColor = 'rgba(0,0,0,0.55)'; b.shadowBlur = 60; b.shadowOffsetY = 30; b.fillStyle = '#000'; b.fillRect(PX + 10, PY + 20, PW + 20, PH + 20); b.restore();
    for (let k = 5; k > 0; k--) { const c = 222 - k * 9; b.fillStyle = `rgb(${c},${c - 7},${c - 20})`; b.fillRect(PX + k * 3, PY + k * 3, PW, PH); b.strokeStyle = 'rgb(150,138,118)'; b.lineWidth = 1; b.strokeRect(PX + k * 3 + 0.5, PY + k * 3 + 0.5, PW - 1, PH - 1); }
  } else {
    const g = b.createRadialGradient(W / 2, H * 0.45, 60, W / 2, H * 0.45, H * 0.8); g.addColorStop(0, '#1f4038'); g.addColorStop(1, '#08140f');
    b.fillStyle = g; b.fillRect(0, 0, W, H);
    for (const [cx, cy, r, c] of [[180, 300, 520, 'rgba(30,120,95,0.35)'], [920, 1600, 600, 'rgba(60,110,80,0.3)']]) { const rg = b.createRadialGradient(cx, cy, 0, cx, cy, r); rg.addColorStop(0, c); rg.addColorStop(1, 'rgba(0,0,0,0)'); b.fillStyle = rg; b.fillRect(0, 0, W, H); }
    b.save(); b.shadowColor = 'rgba(0,0,0,0.5)'; b.shadowBlur = 70; b.shadowOffsetY = 40; b.fillStyle = '#000'; rr(b, PX + 10, PY + 40, PW - 20, PH + 10, 46); b.fill(); b.restore();
    b.fillStyle = '#aac4ba'; rr(b, PX + 60, PY + 60, PW - 120, PH, 46); b.fill();
    b.fillStyle = '#d6e4dd'; rr(b, PX + 30, PY + 30, PW - 60, PH, 46); b.fill();
  }
  // kâğıt
  const paper = canvas(PW, PH), pp = paper.getContext('2d');
  pp.fillStyle = C.paper; pp.fillRect(0, 0, PW, PH);
  if (K) {
    const id = pp.getImageData(0, 0, PW, PH), d = id.data; let s = 3;
    for (let i = 0; i < d.length; i += 4) { s = (s * 16807) % 2147483647; const n = (s / 2147483647 - 0.5) * 9; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    pp.putImageData(id, 0, 0);
    const sg = pp.createLinearGradient(0, 0, 120, 0); sg.addColorStop(0, 'rgba(90,70,40,0.16)'); sg.addColorStop(1, 'rgba(90,70,40,0)'); pp.fillStyle = sg; pp.fillRect(0, 0, 120, PH);
    const vg = pp.createRadialGradient(PW / 2, PH / 2, PH * 0.35, PW / 2, PH / 2, PH * 0.75); vg.addColorStop(0, 'rgba(120,90,50,0)'); vg.addColorStop(1, 'rgba(120,90,50,0.12)'); pp.fillStyle = vg; pp.fillRect(0, 0, PW, PH);
  }
  const back = canvas(PW, PH); { const bx = back.getContext('2d'); bx.translate(PW, 0); bx.scale(-1, 1); bx.drawImage(paper, 0, 0); bx.setTransform(1, 0, 0, 1, 0, 0); bx.fillStyle = 'rgba(120,100,70,0.08)'; bx.fillRect(0, 0, PW, PH); }
  const pageCv = [canvas(PW, PH), canvas(PW, PH)], snap = new Map();
  const NPAGE = NP + 2;                        // 0: açılış, 1..NP: alıntı, NP+1: kapanış
  const SW = [null, ...pages.map((p, k) => S.t0[k] + 0.12), S.outro];
  const TR = 0.7;

  function chrome(x, k) {
    x.textBaseline = 'alphabetic';
    if (K) {
      x.fillStyle = '#8c7e68'; x.font = SANS(600, 24); spaced(x, trunc(x, meta.title.toLocaleUpperCase('tr'), 640), PW / 2, 88, 5);
      x.fillStyle = '#c4b69c'; x.fillRect(PW / 2 - 40, 116, 80, 2);
      x.font = SERIF(500, 30); x.fillStyle = '#786a56'; x.textAlign = 'center'; if (meta.page) x.fillText(meta.page.replace('s. ', ''), PW / 2, PH - 80);
      x.font = SANS(400, 22); x.fillStyle = '#a0927c'; x.textAlign = 'left'; x.fillText(trunc(x, meta.author, 280), MARG, PH - 80);
      x.textAlign = 'right'; x.fillText(`${k} / ${NP}`, PW - MARG, PH - 80);
    } else {
      let tx = MARG;
      if (meta.cov) { drawCover(x, meta.cov, MARG, 64, 64, 1, false); tx = MARG + 88; }
      x.textAlign = 'left'; x.fillStyle = C.ink; x.font = SANS(600, 27); x.fillText(trunc(x, meta.title, PW - tx - MARG), tx, 102);
      x.fillStyle = C.faint; x.font = SANS(400, 22); x.fillText(trunc(x, meta.author, PW - tx - MARG), tx, 138);
      x.fillStyle = '#e2e6e0'; x.fillRect(MARG, 198, PW - 2 * MARG, 2);
      x.fillStyle = '#d2e6de'; x.font = SANS(800, 160); x.fillText('“', MARG - 8, 360);
      x.fillStyle = '#82928c'; x.font = SANS(500, 22); if (meta.page) x.fillText(meta.page, MARG, PH - 86);
      x.textAlign = 'right'; x.fillText(`${String(k).padStart(2, '0')} / ${String(NP).padStart(2, '0')}`, PW - MARG, PH - 86);
    }
  }
  function quotePage(x, k, t) {
    const L = lay[k], top = (PH - L.lines.length * L.lh) / 2 + (K ? 30 : 70), sz = L.size;
    x.font = L.font; x.textAlign = 'left';
    const pos = [];
    L.lines.forEach((ln, li) => { let px = (PW - ln.w) / 2; const y = top + li * L.lh + sz;
      ln.items.forEach(({ i, wl }, j) => { pos.push({ i, wl, px, y, nxt: ln.items[j + 1] }); px += wl + L.sp; }); });
    for (const p of pos) { const w = words[p.i]; if (!w.hl) continue; const q = ease((t - w.t + 0.05) / 0.35); if (q <= 0) continue;
      const ext = p.nxt && words[p.nxt.i].hl ? L.sp : 0, ww = (p.wl + ext) * q; x.fillStyle = C.mark;
      if (K) x.fillRect(p.px - 4, p.y - sz * 0.52, ww + 8, sz * 0.66); else { rr(x, p.px - 8, p.y - sz * 0.9, ww + 16, sz * 1.18, 12); x.fill(); } }
    for (const p of pos) { const w = words[p.i], q = ease((t - w.t + 0.12) / 0.3); x.fillStyle = mix(C.unread, w.hl ? C.key : C.ink, q); x.fillText(w.w, p.px, p.y); }
  }
  function introPage(x, t) {
    let y = 150; x.textAlign = 'center';
    if (meta.cov) { const cw = S.hook ? 250 : 380; drawCover(x, meta.cov, (PW - cw) / 2, y, cw); y += coverSize(meta.cov, cw)[1] + 110; } else y = 520;
    if (S.hook) {
      const f = K ? SERIF(700, 76) : SANS(800, 80), lines = wrapPlain(x, S.hook, f, PW - 2 * MARG), lh = K ? 102 : 104, hlFrom = Math.max(1, Math.ceil(lines.length / 2));
      x.font = f;
      lines.forEach((l, i) => { const yy = y + i * lh;
        if (i >= hlFrom && lines.length > 1) { const tw = x.measureText(l).width, q = ease((t - 0.35 - (i - hlFrom) * 0.2) / 0.5); x.fillStyle = C.mark;
          if (K) x.fillRect((PW - tw) / 2 - 6, yy - 44, (tw + 12) * q, 54); else { rr(x, (PW - tw) / 2 - 12, yy - 70, (tw + 24) * q, 92, 16); x.fill(); } }
        x.fillStyle = i >= hlFrom && lines.length > 1 && !K ? C.key : C.ink; x.fillText(l, PW / 2, yy); });
      y += lines.length * lh + 30;
      x.fillStyle = C.faint; x.font = SANS(500, 26); spaced(x, trunc(x, (meta.author || meta.title).toLocaleUpperCase('tr'), 620), PW / 2, y, 5);
    } else {
      x.fillStyle = C.ink; x.font = K ? SERIF(700, 62) : SANS(800, 60); wrapPlain(x, meta.title, x.font, PW - 2 * MARG).slice(0, 2).forEach((l, i) => { x.fillText(l, PW / 2, y + i * 76); });
      x.fillStyle = C.faint; x.font = SANS(500, 30); x.fillText(meta.author, PW / 2, y + (meta.title.length > 22 ? 160 : 84));
    }
    const a = 0.5 + 0.5 * Math.sin(t * 6); x.globalAlpha = 0.35 + 0.65 * a; x.fillStyle = C.faint; x.font = SANS(500, 24);
    x.fillText(K ? 'sayfayı çevirin  »' : 'kaydırın  »', PW / 2, PH - 86); x.globalAlpha = 1;
  }
  function outroPage(x, t) {
    const lt = t - S.outro; let yb = 640;
    if (meta.cov) { const cw = 360; drawCover(x, meta.cov, (PW - cw) / 2, 150, cw); yb = 150 + coverSize(meta.cov, cw)[1] + 60; }
    outroText(x, Math.max(lt, 0), yb, C.ink, C.acc, C.ink, K ? SERIF(700, 56) : SANS(800, 50), PW / 2, meta);
    brandLine(x, meta.brand, PH - 84, 1, K ? '#c8a03c' : C.acc, C.faint, PW / 2);
  }
  function renderPage(cv, k, t) {
    const x = cv.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
    if (K) x.drawImage(paper, 0, 0); else { x.clearRect(0, 0, PW, PH); x.save(); rr(x, 0, 0, PW, PH, 46); x.clip(); x.drawImage(paper, 0, 0); }
    if (k === 0) introPage(x, t); else if (k === NPAGE - 1) outroPage(x, t); else { chrome(x, k); quotePage(x, k - 1, t); }
    if (!K) x.restore();
    return cv;
  }
  function snapshot(k, t) { if (!snap.has(k)) { const c = canvas(PW, PH); renderPage(c, k, t); snap.set(k, c); } return snap.get(k); }

  function dots(x, cur) {
    if (K) return; const n = NPAGE, y = PY + PH + 110, x0p = W / 2 - (n - 1) * 30 / 2;
    for (let i = 0; i < n; i++) { const px = x0p + i * 30; x.fillStyle = i === cur ? '#f0ece2' : 'rgba(240,236,226,0.35)';
      if (i === cur) { rr(x, px - 18, y - 7, 36, 14, 7); x.fill(); } else { x.beginPath(); x.arc(px, y, 6, 0, 7); x.fill(); } }
  }
  function flip(x, oldC, newC, p) {
    const th = Math.PI * smooth(p);
    x.drawImage(newC, PX, PY);
    if (th < Math.PI / 2) { // kalkan sayfanın alttakine düşen gölgesi
      const ex = PX + PW * Math.cos(th), gw = 180, g = x.createLinearGradient(ex, 0, ex + gw, 0);
      g.addColorStop(0, `rgba(0,0,0,${0.35 * Math.sin(th)})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(ex, PY, gw, PH);
    }
    const c = Math.cos(th), lift = 1 + 0.07 * Math.sin(th), front = th < Math.PI / 2, src = front ? oldC : back;
    const fade = th < Math.PI * 0.75 ? 1 : 1 - (th - Math.PI * 0.75) / (Math.PI * 0.25);
    x.save(); x.globalAlpha = fade; x.translate(PX, PY + PH / 2); x.transform(c, -0.05 * Math.sin(th) * Math.sign(c || 1), 0, lift, 0, 0);
    x.drawImage(src, 0, -PH / 2);
    x.fillStyle = front ? `rgba(0,0,0,${0.32 * Math.sin(th)})` : `rgba(0,0,0,${0.22 * Math.sin(th)})`; x.fillRect(0, -PH / 2, PW, PH);
    x.restore();
  }
  function slide(x, oldC, newC, p) {
    const q = smooth(p);
    const put = (cv, dx, ang, sc) => { x.save(); x.translate(PX + PW / 2 + dx, PY + PH / 2); x.rotate(ang * Math.PI / 180); x.scale(sc, sc); x.drawImage(cv, -PW / 2, -PH / 2); x.restore(); };
    put(newC, (1 - q) * 1000, 6 * (1 - q), 0.92 + 0.08 * q);
    if (oldC) put(oldC, -q * 1100, -7 * q, 1 - 0.08 * q);
  }
  return (x, t) => {
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.drawImage(bg, 0, 0);
    let cur = 0; for (let k = 1; k < NPAGE; k++) if (t >= SW[k] - TR / 2) cur = k;
    const p = cur > 0 ? (t - (SW[cur] - TR / 2)) / TR : 1;
    const nowC = renderPage(pageCv[0], cur, t);
    if (p < 1) { const oldC = snapshot(cur - 1, SW[cur] - TR / 2); K ? flip(x, oldC, nowC, p) : slide(x, oldC, nowC, p); }
    else if (K) x.drawImage(nowC, PX, PY); else slide(x, null, nowC, 1);
    dots(x, cur);
  };
}

/** Önizlemede döngüyle oynatır; durdurma fonksiyonu döner */
export function playReel(cv, reel, { audio = null, ac = null, once = false, onEnd } = {}) {
  cv.width = reel.w; cv.height = reel.h; const x = cv.getContext('2d'); let stop = false, t0 = performance.now(), src = null;
  if (audio && ac) { src = ac.createBufferSource(); src.buffer = audio; src.connect(ac.destination); src.start(ac.currentTime + reel.lead); }
  const loop = now => { if (stop) return; let t = (now - t0) / 1000;
    if (t > reel.total + 0.4) { if (once) { reel.draw(x, reel.total - 0.8); stop = true; onEnd?.(); return; } t0 = now; t = 0; }
    reel.draw(x, Math.min(t, reel.total)); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  return () => { stop = true; try { src?.stop(); } catch { /* */ } };
}
