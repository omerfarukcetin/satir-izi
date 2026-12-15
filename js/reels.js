// Reels şablonları: alıntıyı 9:16 dikey, sayfa sayfa ilerleyen bir videoya çevirir (canvas, çevrimdışı çalışır).
// Beş biçim × renk temaları. Tüm yazılar uygulamanın yazı tipiyle (Plus Jakarta Sans).
// Alıntı cümlelere göre sayfalara bölünür; kelimeler okunuş hızıyla (seslendirme varsa sesle aynı anda) belirginleşir.

export const REEL_STYLES = [
  { id: 'r-sinema', label: 'Sinematik', theme: 'koyu' },   // zeminde yazı, toz zerreleri, ilerleme çubuğu
  { id: 'r-kitap', label: 'Sayfa çevir', theme: 'koyu' },  // kitap sayfası, sayfa çevirme, fosforlu kalem
  { id: 'r-kart', label: 'Kaydır', theme: 'zumrut' },      // karusel kartları, sayfa noktaları
  { id: 'r-odak', label: 'Odak', theme: 'gece' },          // tam ekran iri yazı, hikâye çubukları
  { id: 'r-defter', label: 'Defter', theme: 'acik' },      // çizgili defter sayfası, el çizimi alt çizgi
];
export const isReel = id => REEL_STYLES.some(s => s.id === id);

// Renk temaları: bg1/bg2 zemin, onBg zemindeki yazı, acc zemindeki vurgu; surface sayfa/kart, ink yazı, unread okunmamış,
// key vurgulu kelime, mark vurgu kalemi, faint ikincil yazı, sAcc sayfadaki vurgu çizgisi
export const REEL_THEMES = [
  { id: 'koyu', label: 'Koyu', dark: true, bg1: '#3a2e1e', bg2: '#0d0b08', onBg: '#f3ead7', acc: '#d9b35b',
    surface: '#f6efdf', ink: '#28201a', unread: '#bbae9a', key: '#28201a', mark: 'rgba(246,205,70,0.6)', faint: '#8c7e68', sAcc: '#c8a03c' },
  { id: 'acik', label: 'Açık', dark: false, bg1: '#fbf6ec', bg2: '#e9dcc4', onBg: '#2a2218', acc: '#a8741a',
    surface: '#fffdf8', ink: '#2a2218', unread: '#c9bfae', key: '#2a2218', mark: 'rgba(246,205,70,0.55)', faint: '#9a8c74', sAcc: '#b0801f' },
  { id: 'zumrut', label: 'Zümrüt', dark: true, bg1: '#1f4038', bg2: '#08140f', onBg: '#eef5f1', acc: '#7fd3b4',
    surface: '#faf7f0', ink: '#162823', unread: '#acbab4', key: '#0a765e', mark: 'rgba(204,236,223,1)', faint: '#6e807a', sAcc: '#0a765e' },
  { id: 'gece', label: 'Gece', dark: true, bg1: '#22305a', bg2: '#070b16', onBg: '#eef1f8', acc: '#f2b94b',
    surface: '#f7f8fc', ink: '#19213a', unread: '#b4bccf', key: '#2c4a9a', mark: 'rgba(242,185,75,0.45)', faint: '#7480a0', sAcc: '#2c4a9a' },
  { id: 'pudra', label: 'Pudra', dark: false, bg1: '#fcf1f1', bg2: '#efd6d8', onBg: '#3a2328', acc: '#b4475a',
    surface: '#fffafa', ink: '#3a2328', unread: '#d6bfc3', key: '#b4475a', mark: 'rgba(232,150,165,0.35)', faint: '#a07f86', sAcc: '#b4475a' },
  { id: 'nane', label: 'Nane', dark: false, bg1: '#eff7f2', bg2: '#d3e7dc', onBg: '#16302a', acc: '#12806a',
    surface: '#ffffff', ink: '#16302a', unread: '#b7c9c1', key: '#12806a', mark: 'rgba(160,225,200,0.5)', faint: '#6e8a80', sAcc: '#12806a' },
];
/** Şablonun varsayılan teması ya da seçilen tema */
export const reelTheme = (style, id) => REEL_THEMES.find(t => t.id === id) || REEL_THEMES.find(t => t.id === (REEL_STYLES.find(s => s.id === style) || REEL_STYLES[0]).theme);

const W = 1080, H = 1920;
const SANS = (w, s) => `${w} ${s}px "Plus Jakarta Sans", system-ui, sans-serif`;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = p => 1 - Math.pow(1 - clamp(p), 3);
const smooth = p => { p = clamp(p); return p * p * (3 - 2 * p); };
const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (a, b, p) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * p)).join(',')})`; };
const mixHex = (a, b, p) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * p).toString(16).padStart(2, '0')).join(''); };
const lum = h => { const [r, g, b] = hex(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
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
function paginate(words, MAX = 26) {
  const sents = []; let cur = [];
  words.forEach((w, i) => { cur.push(i); if (ends(w.w)) { sents.push(cur); cur = []; } });
  if (cur.length) sents.push(cur);
  const MIN = Math.min(7, Math.round(MAX / 3)), out = [];
  const split = s => {
    if (s.length <= MAX) return out.push(s);
    const mid = s.length / 2, lim = Math.min(6, Math.floor(s.length / 3)); let best = -1, bd = 1e9;
    s.forEach((wi, k) => { if (k >= lim && k <= s.length - lim && /[,;:]["”»']*$/.test(words[wi].w) && Math.abs(k + 1 - mid) < bd) { bd = Math.abs(k + 1 - mid); best = k + 1; } });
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
function spaced(x, text, cx, y, track, align = 'center') {
  const ch = [...text], ws = ch.map(c => x.measureText(c).width), tot = ws.reduce((a, b) => a + b, 0) + track * (ch.length - 1);
  let px = align === 'center' ? cx - tot / 2 : cx; x.textAlign = 'left';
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
function trunc(x, s, maxW) { if (x.measureText(s).width <= maxW) return s; while (s.length > 1 && x.measureText(s + '…').width > maxW) s = s.slice(0, -1); return s + '…'; }
function brandLine(x, brand, y, a, acc, ink, cx = W / 2, align = 'center') {
  if (!brand || a <= 0) return; x.save(); x.globalAlpha *= a; x.font = SANS(600, 27); x.textAlign = 'left';
  const tw = x.measureText(brand).width, x0 = align === 'center' ? cx - (tw + 44) / 2 : cx;
  x.fillStyle = acc; rr(x, x0, y - 22, 30, 5, 2); x.fill(); rr(x, x0, y - 11, 20, 5, 2); x.fill();
  x.fillStyle = ink; x.fillText(brand, x0 + 44, y); x.restore();
}
/** Kapanıştaki sayfa, kitap adı, yazar ve "Kaydet • Paylaş" */
function outroText(x, lt, yb, ink, acc, M, cx = W / 2, titleSize = 54) {
  x.save(); x.textAlign = 'center';
  const a1 = ease((lt - 0.8) / 0.5); x.globalAlpha = a1; x.fillStyle = acc; x.fillRect(cx - 50, yb, 100, 4);
  let y = yb + 70;
  if (M.page) { x.fillStyle = ink; x.font = SANS(500, 42); x.fillText(M.page, cx, y); y += 90; } else y += 20;
  const a2 = ease((lt - 1.2) / 0.5); x.globalAlpha = a2; x.fillStyle = ink;
  const tf = SANS(700, titleSize), tl = wrapPlain(x, M.title, tf, 860).slice(0, 2); x.font = tf; tl.forEach((l, i) => x.fillText(l, cx, y + i * (titleSize + 14))); y += tl.length * (titleSize + 14) + 4;
  x.fillStyle = acc; x.font = SANS(500, 30); x.fillText(M.author, cx, y); y += 80;
  if (M.question) { // yorum getiren kapanış sorusu
    const qa = ease((lt - 1.7) / 0.5), qf = SANS(800, 50), ql = wrapPlain(x, M.question, qf, 840).slice(0, 3);
    x.globalAlpha = qa; x.fillStyle = ink; x.font = qf; ql.forEach((l, i) => x.fillText(l, cx, y + 10 + i * 64 + (1 - qa) * 24)); y += ql.length * 64 + 30;
  }
  const a3 = ease((lt - (M.question ? 2.5 : 1.9)) / 0.5);
  if (a3 > 0) { x.globalAlpha = a3; x.font = SANS(600, 28); const s = 'Kaydet  •  Paylaş', tw = x.measureText(s).width;
    rr(x, cx - tw / 2 - 40, y, tw + 80, 70, 35); x.strokeStyle = acc; x.lineWidth = 3; x.stroke(); x.fillStyle = ink; x.fillText(s, cx, y + 45); }
  x.restore();
}
function radialBg(b, P, cy = 0.45, r = 0.8) {
  const g = b.createRadialGradient(W / 2, H * cy, 60, W / 2, H * cy, H * r); g.addColorStop(0, P.bg1); g.addColorStop(1, P.bg2);
  b.fillStyle = g; b.fillRect(0, 0, W, H);
}

// ---------------- canlı efektler (isteğe bağlı) ----------------
const backOut = p => { p = clamp(p); const c = 1.70158; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); };
// ilk kelime ilk karede yerinde durur, kalanlar hızla çarpar: açılış cümlesinin tamamı ilk saniyede ekranda olur
const hookTimes = n => { const st = Math.min(0.13, 0.75 / Math.max(n - 1, 1)); return Array.from({ length: n }, (_, i) => (i ? 0.08 + (i - 1) * st : -0.3)); };
/** Kanca cümlesi kelime kelime "çarparak" gelir (iri başlar, yerine oturur). y0: ilk satırın taban çizgisi */
function hookSlam(x, lines, font, lh, y0, align, ax, t, colorOf, alphaMul = 1) {
  x.font = font; x.textAlign = 'left'; const sp = x.measureText(' ').width;
  const T = hookTimes(lines.reduce((n, l) => n + l.split(' ').length, 0)); let wi = 0;
  lines.forEach((L, li) => {
    const ws = L.split(' '), wls = ws.map(w => x.measureText(w).width), lw = wls.reduce((a, b) => a + b, 0) + sp * (ws.length - 1);
    let px = align === 'center' ? ax - lw / 2 : ax; const y = y0 + li * lh;
    ws.forEach((w, j) => {
      const p = clamp((t - T[wi]) / 0.24);
      if (p > 0) { const sc = 1 + 1.1 * (1 - backOut(p)), mid = lh * 0.3;
        x.save(); x.globalAlpha *= alphaMul * clamp(p * 3); x.fillStyle = colorOf(li); x.translate(px + wls[j] / 2, y - mid); x.scale(sc, sc); x.fillText(w, -wls[j] / 2, mid); x.restore(); }
      px += wls[j] + sp; wi++;
    });
  });
}
/** Çarpmalardan doğan sarsıntı (px) ve flaş (0-1) */
function slamFx(t, n) {
  const T = hookTimes(n); let sh = 0, fl = 0;
  for (const st of T) { if (st < 0) continue; const d = t - (st + 0.17); if (d > 0) sh += 12 * Math.exp(-d * 16); }
  const d0 = t - (T[Math.min(1, T.length - 1)] + 0.17), dl = t - (T[T.length - 1] + 0.17);
  if (d0 > 0 && T.length > 1) fl = 0.6 * Math.exp(-d0 * 9); if (dl > 0) fl = Math.max(fl, Math.exp(-dl * 7));
  return { sh: Math.min(sh, 16), fl };
}
/** Kinetik kelime: okunduğu an hafifçe büyüyüp yerine oturur; vurgulu kelime daha çok büyür ve kısa bir an parlar */
function kword(x, s, px, y, wl, dt, hl, glow) {
  const p = clamp((dt + 0.12) / 0.38), glowOn = hl && dt > 0 && dt < 0.9;
  if (p <= 0 || (p >= 1 && !glowOn)) { x.fillText(s, px, y); return; }
  const sc = 1 + (hl ? 0.17 : 0.08) * Math.sin(Math.PI * p) * (1 - 0.4 * p);
  x.save(); x.translate(px + wl / 2, y); x.scale(sc, sc);
  if (glowOn) { x.shadowColor = glow; x.shadowBlur = 34 * (1 - dt / 0.9); }
  x.fillText(s, -wl / 2, 0); x.restore();
}

/**
 * Reels animasyonunu hazırlar.
 * o: { style, theme, text, title, author, page, cov (prepCover çıktısı ya da null), brand, hook, highlights: [...],
 *      narr (seslendirme süresi, sn), speakFrac (sesin alıntıya düşen payı; sonda kitap adı okunuyorsa < 1),
 *      fx (canlı efektler: kinetik yazı, kancada çarpma/sarsıntı/flaş, hafif kamera hareketi) }
 * Döner: { w, h, total, lead, outro, pages, draw(ctx, t) }
 */
export function buildReel(o) {
  const style = isReel(o.style) ? o.style : REEL_STYLES[0].id, P = reelTheme(style, o.theme);
  const { t: text, words } = tokenize(o.text);
  markHighlights(text, words, o.highlights);
  const pages = paginate(words, style === 'r-odak' ? 16 : 26), NP = pages.length;
  const hook = String(o.hook || '').trim();
  const len = text.length || 1, pre = o.narr && hook ? clamp(o.narrPre || 0, 0, 0.6) : 0, frac = o.speakFrac || 1;
  // açılış cümlesi de seslendiriliyorsa ses hemen başlar; alıntı sayfası kanca okunup bitince gelir
  const A = pre ? 0.25 : null;
  const lead = pre ? Math.max(1.2, A + o.narr * pre) : hook ? 2.2 : 2.0, audioAt = A ?? lead;
  if (o.narr) words.forEach(w => { w.t = (pre ? audioAt : lead + 0.1) + o.narr * (pre + frac * w.a / len); });
  else { const pageOf = new Map(); pages.forEach((p, k) => p.forEach(i => pageOf.set(i, k))); words.forEach((w, i) => { w.t = lead + 0.35 + w.a / 14 + pageOf.get(i) * 0.9; }); }
  const t0 = pages.map((p, k) => (k === 0 ? lead - 0.3 : words[p[0]].t - 0.5));
  const lastT = words.length ? words[words.length - 1].t : lead;
  const speechEnd = o.narr ? audioAt + o.narr : lastT + 1.2;
  const outro = o.narr && pre + frac < 0.999 ? Math.max(lastT + 0.9, audioAt + o.narr * (pre + frac)) : Math.max(lastT + 1.6, speechEnd - 0.4);
  const question = String(o.question || '').trim();
  const total = Math.max(outro + (question ? 5.6 : 4.4), speechEnd + 1.0);
  const meta = { title: o.title || '', author: o.author || '', page: o.page ? `s. ${o.page}` : '', brand: o.brand || '', cov: o.cov || null, question };
  const fx = !!o.fx, S = { words, pages, NP, hook, lead, t0, outro, total, meta, lastT, P, fx };
  const draw = style === 'r-sinema' ? sinema(S) : style === 'r-odak' ? odak(S) : panels(S, style.slice(2));
  const nHook = hook ? hook.split(/\s+/).length : 0;
  const camera = t => { // açılışta içeri yakınlaşma + sarsıntı, sonra yavaş nefes alan yakınlık
    if (hook && t < lead) { const { sh, fl } = slamFx(t, nHook); return { z: 1.07 - 0.04 * ease(t / lead), dx: sh * Math.sin(t * 97), dy: sh * Math.cos(t * 83), fl }; }
    return { z: 1.03 + 0.01 * Math.sin((t - lead) * 0.6), dx: 0, dy: 0, fl: 0 };
  };
  const frame = (x, t) => {
    if (fx) { const c = camera(t); x.save(); x.translate(W / 2 + c.dx, H / 2 + c.dy); x.scale(c.z, c.z); x.translate(-W / 2, -H / 2); draw(x, t); x.restore();
      if (c.fl > 0.01) { x.globalAlpha = 1; x.fillStyle = P.dark ? `rgba(255,255,255,${0.3 * c.fl})` : rgba(P.acc, 0.16 * c.fl); x.fillRect(0, 0, W, H); } }
    else draw(x, t);
  };
  // döngü: son anlar ilk kareye karışır; video başa sardığında kesinti hissedilmez (tekrar izlenme)
  let first = null;
  return { w: W, h: H, total, lead: audioAt, outro, pages: NP, draw: (x, t) => {
    frame(x, t);
    const ef = smooth((t - (total - 0.8)) / 0.8);
    if (ef > 0) { if (!first) { first = canvas(W, H); frame(first.getContext('2d'), 0); } x.save(); x.globalAlpha = ef; x.drawImage(first, 0, 0); x.restore(); } } };
}

// ---------------- 1) Sinematik ----------------
function sinema(S) {
  const { words, pages, NP, meta, P } = S, INK = P.onBg, ACC = P.acc;
  const bg = canvas(W, H), b = bg.getContext('2d');
  radialBg(b, { bg1: P.dark ? mixHex(P.bg1, P.bg2, 0.25) : P.bg1, bg2: P.bg2 }, 0.42, 0.8);
  if (meta.cov) { b.save(); b.globalAlpha = P.dark ? 0.07 : 0.1; b.filter = 'blur(30px)'; drawCover(b, meta.cov, (W - 900) / 2 + 160, 900, 900, 1, false); b.restore(); }
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const parts = Array.from({ length: 44 }, () => ({ x: rnd() * W, y: rnd() * H, v: 8 + rnd() * 18, r: 1.2 + rnd() * 2.2, a: 0.25 + rnd() * 0.55, ph: rnd() * 6.28 }));
  const thumb = { x: 110, y: 190, w: 104 };
  const x0 = canvas(1, 1).getContext('2d');
  const lay = pages.map(p => fitText(x0, p, words, s => SANS(500, s), [70, 66, 62, 58, 54, 50], 860, 760, 1.45));
  const hookLines = S.hook ? wrapPlain(x0, S.hook, SANS(800, 100), 920) : [];
  const unreadA = P.dark ? 0.36 : 0.32;
  return (x, t) => {
    x.drawImage(bg, 0, 0);
    for (const p of parts) { const y = ((p.y - p.v * t) % H + H) % H, px = p.x + 14 * Math.sin(t * 0.4 + p.ph); x.globalAlpha = p.a * (0.6 + 0.4 * Math.sin(t * 1.3 + p.ph)) * (P.dark ? 1 : 0.5); x.fillStyle = ACC; x.beginPath(); x.arc(px, y, p.r, 0, 7); x.fill(); }
    x.globalAlpha = 1; x.textBaseline = 'alphabetic';
    if (t < S.lead) { // açılış
      const out = 1 - smooth((t - (S.lead - 0.35)) / 0.35);
      if (S.hook) {
        const lh = 128, y0 = 960 - hookLines.length * lh / 2 + 70, accFrom = Math.max(1, Math.ceil(hookLines.length / 2));
        x.font = SANS(800, 100); x.textAlign = 'center';
        if (S.fx) hookSlam(x, hookLines, SANS(800, 100), lh, y0, 'center', W / 2, t, i => (i >= accFrom && hookLines.length > 1 ? ACC : INK), out);
        else hookLines.forEach((L, i) => { const p = ease((t + 0.45 - i * 0.18) / 0.45); x.globalAlpha = p * out; x.fillStyle = i >= accFrom && hookLines.length > 1 ? ACC : INK; x.fillText(L, W / 2, y0 + i * lh + (1 - p) * 60); });
        x.textAlign = 'center';
        const yb = y0 + hookLines.length * lh - 40, lw = 160 * ease((t - 0.9) / 0.5);
        x.globalAlpha = out; x.fillStyle = ACC; x.fillRect(W / 2 - lw / 2, yb, lw, 5);
        x.globalAlpha = ease((t - 1.1) / 0.5) * out * 0.8; x.fillStyle = INK; x.font = SANS(500, 32);
        spaced(x, (meta.title || meta.author).toLocaleUpperCase('tr'), W / 2, yb + 62, 5);
      } else introPlain(x, t, out);
      x.globalAlpha = 1; return;
    }
    const inOut = t >= S.outro, lt = t - S.outro;
    const ha = ease((t - S.lead) / 0.6) * (inOut ? 1 - smooth(lt / 0.4) : 1);
    if (ha > 0) { // üst bant
      const tx = meta.cov ? thumb.x + thumb.w + 34 : 120;
      if (meta.cov && !inOut) drawCover(x, meta.cov, thumb.x, thumb.y, thumb.w, ha);
      x.globalAlpha = ha; x.fillStyle = INK; x.font = SANS(600, 30); x.textAlign = 'left';
      x.fillText(trunc(x, meta.title.toLocaleUpperCase('tr'), 960 - tx - 120), tx, thumb.y + 58);
      x.fillStyle = ACC; x.font = SANS(400, 27); x.fillText(trunc(x, meta.author, 960 - tx - 120), tx, thumb.y + 104);
      const ci = Math.max(1, Math.min(NP, S.t0.filter(v => t >= v).length)), s = `${String(ci).padStart(2, '0')} / ${String(NP).padStart(2, '0')}`;
      x.fillStyle = rgba(INK, 0.55 * ha); x.textAlign = 'right'; x.fillText(s, 960, thumb.y + 104);
      const pr = clamp((t - S.lead) / (S.lastT + 0.4 - S.lead));
      x.fillStyle = rgba(INK, 0.16 * ha); x.fillRect(120, 410, 840, 3); x.fillStyle = ACC; x.fillRect(120, 409, 840 * pr, 5);
      x.globalAlpha = 1;
    }
    pages.forEach((p, k) => {
      const end = k + 1 < NP ? S.t0[k + 1] : S.outro;
      if (t < S.t0[k] || t > end + 0.35) return;
      const ca = ease((t - S.t0[k]) / 0.35) * (1 - smooth((t - end + 0.05) / 0.35)); if (ca <= 0) return;
      const L = lay[k], top = 960 - L.lines.length * L.lh / 2 + (1 - ease((t - S.t0[k]) / 0.35)) * 30;
      x.globalAlpha = 0.5 * ca; x.fillStyle = ACC; x.font = SANS(800, 200); x.textAlign = 'left'; x.fillText('“', 90, top - 10);
      x.font = L.font;
      L.lines.forEach((ln, li) => {
        let px = (W - ln.w) / 2; const y = top + li * L.lh + L.size;
        ln.items.forEach(({ i, wl }, j) => {
          const w = words[i], q = ease((t - w.t + 0.12) / 0.28);
          x.globalAlpha = (unreadA + (1 - unreadA) * q) * ca; x.fillStyle = w.hl ? ACC : INK; S.fx ? kword(x, w.w, px, y - 10 * (1 - q) * (q > 0), wl, t - w.t, w.hl, ACC) : x.fillText(w.w, px, y - 6 * (1 - q) * (q > 0));
          if (w.hl && q > 0) { const nx = ln.items[j + 1], ext = nx && words[nx.i].hl ? L.sp : 0; x.globalAlpha = 0.7 * ca; x.fillRect(px, y + L.size * 0.2, (wl + ext) * ease((t - w.t + 0.05) / 0.4), 4); }
          px += wl + L.sp;
        });
      });
      x.globalAlpha = 1;
    });
    if (!inOut) brandLine(x, meta.brand, 1500, ease((t - S.lead) / 0.6), ACC, rgba(INK, 0.75));
    if (inOut) { // kapanış: küçük kapak ortaya gelir
      const p = smooth((lt - 0.35) / 1.1); let yb = 700;
      if (meta.cov) { const w1 = meta.question ? 320 : 440, w = thumb.w + (w1 * (1 + 0.03 * clamp((lt - 1.1) / 6)) - thumb.w) * p, X = thumb.x + ((W - w) / 2 - thumb.x) * p, Y = thumb.y + (250 - thumb.y) * p;
        drawCover(x, meta.cov, X, Y, w); yb = 250 + coverSize(meta.cov, w1)[1] + 70; }
      outroText(x, lt, yb, INK, ACC, meta);
      brandLine(x, meta.brand, 1500, 1, ACC, rgba(INK, 0.75));
    }
  };
  function introPlain(x, t, out) {
    let y = 560;
    if (meta.cov) { const p = ease(t / 0.6), w = 400; x.save(); x.globalAlpha = p * out; drawCover(x, meta.cov, (W - w) / 2, 380 + (1 - p) * 50, w); x.restore(); y = 380 + coverSize(meta.cov, w)[1] + 110; }
    x.textAlign = 'center'; const p2 = ease((t - 0.4) / 0.5);
    x.globalAlpha = p2 * out; x.fillStyle = INK; const f = SANS(700, 62); x.font = f; const tl = wrapPlain(x, meta.title, f, 900).slice(0, 2); tl.forEach((l, i) => x.fillText(l, W / 2, y + i * 76));
    x.fillStyle = ACC; x.font = SANS(500, 34); x.fillText(meta.author, W / 2, y + tl.length * 76 + 10);
  }
}

// ---------------- 4) Odak: tam ekran iri yazı, hikâye çubukları ----------------
function odak(S) {
  const { words, pages, NP, meta, P } = S, INK = P.onBg, ACC = P.acc;
  const bg = canvas(W, H), b = bg.getContext('2d');
  const lg = b.createLinearGradient(0, 0, W, H); lg.addColorStop(0, P.bg1); lg.addColorStop(1, P.bg2); b.fillStyle = lg; b.fillRect(0, 0, W, H);
  const rg = b.createRadialGradient(W * 0.85, H * 0.12, 0, W * 0.85, H * 0.12, 900); rg.addColorStop(0, rgba(P.acc, P.dark ? 0.22 : 0.18)); rg.addColorStop(1, rgba(P.acc, 0)); b.fillStyle = rg; b.fillRect(0, 0, W, H);
  const LX = 110, MW = 820; // sağda Instagram/YouTube düğmeleri, altta açıklama: yazı güvenli alanda kalır
  const x0 = canvas(1, 1).getContext('2d');
  const lay = pages.map(p => fitText(x0, p, words, s => SANS(700, s), [104, 96, 88, 80, 72, 66, 60], MW, 900, 1.24));
  const hookLines = S.hook ? wrapPlain(x0, S.hook, SANS(800, 112), MW) : [];
  const unreadA = P.dark ? 0.34 : 0.3;
  const end = k => (k + 1 < NP ? S.t0[k + 1] : S.outro);
  const boxInk = lum(ACC) > 0.5 ? P.bg2 : '#ffffff'; // vurgu kutusundaki yazı
  function bars(x, t, a) { // her sayfa için bir çubuk
    const n = NP, gap = 10, w = (MW - gap * (n - 1)) / n;
    for (let k = 0; k < n; k++) { const X = LX + k * (w + gap), f = clamp((t - S.t0[k]) / (end(k) - S.t0[k]));
      x.globalAlpha = a; x.fillStyle = rgba(INK, 0.22); rr(x, X, 130, w, 8, 4); x.fill();
      if (f > 0) { x.fillStyle = INK; rr(x, X, 130, Math.max(8, w * f), 8, 4); x.fill(); } }
    x.globalAlpha = 1;
  }
  return (x, t) => {
    x.drawImage(bg, 0, 0); x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    if (t < S.lead) {
      const out = 1 - smooth((t - (S.lead - 0.35)) / 0.35);
      if (S.hook) {
        const lh = 130, y0 = 940 - hookLines.length * lh / 2 + 100, accFrom = Math.max(1, Math.ceil(hookLines.length / 2));
        x.font = SANS(800, 112);
        if (S.fx) hookSlam(x, hookLines, SANS(800, 112), lh, y0, 'left', LX, t, i => (i >= accFrom && hookLines.length > 1 ? ACC : INK), out);
        else hookLines.forEach((L, i) => { const p = ease((t + 0.4 - i * 0.16) / 0.4); x.globalAlpha = p * out; x.fillStyle = i >= accFrom && hookLines.length > 1 ? ACC : INK; x.fillText(L, LX - (1 - p) * 80, y0 + i * lh); });
        x.textAlign = 'left';
        x.globalAlpha = ease((t - 0.9) / 0.5) * out; x.fillStyle = ACC; x.fillRect(LX, y0 + hookLines.length * lh - 50, 120, 8);
        x.fillStyle = rgba(INK, 0.75); x.font = SANS(600, 30); x.fillText(trunc(x, [meta.author, meta.title].filter(Boolean).join(' · '), MW), LX, y0 + hookLines.length * lh + 20);
      } else {
        let y = 760; if (meta.cov) { const p = ease(t / 0.6); x.globalAlpha = p * out; drawCover(x, meta.cov, LX, 420 - (1 - p) * 40, 300); y = 420 + coverSize(meta.cov, 300)[1] + 120; }
        x.globalAlpha = ease((t - 0.3) / 0.5) * out; x.fillStyle = INK; const f = SANS(800, 84); x.font = f; const tl = wrapPlain(x, meta.title, f, MW).slice(0, 3); tl.forEach((l, i) => x.fillText(l, LX, y + i * 100));
        x.fillStyle = ACC; x.font = SANS(600, 36); x.fillText(meta.author, LX, y + tl.length * 100 + 10);
      }
      x.globalAlpha = 1; return;
    }
    const inOut = t >= S.outro, lt = t - S.outro, ha = ease((t - S.lead) / 0.5) * (inOut ? 1 - smooth(lt / 0.4) : 1);
    if (ha > 0) {
      bars(x, t, ha);
      x.globalAlpha = ha; let tx = LX;
      if (meta.cov) { drawCover(x, meta.cov, LX, 180, 58, ha, false); tx = LX + 78; }
      x.fillStyle = INK; x.font = SANS(700, 28); x.fillText(trunc(x, meta.title, MW - 80), tx, 214);
      x.fillStyle = rgba(INK, 0.6); x.font = SANS(500, 24); x.fillText(trunc(x, meta.author, MW - 80), tx, 250);
      x.globalAlpha = 1;
    }
    pages.forEach((p, k) => {
      const e = end(k); if (t < S.t0[k] || t > e + 0.4) return;
      const pin = k === 0 ? ease((t - S.t0[k]) / 0.4) : ease((t - S.t0[k] - 0.15) / 0.4), pout = k + 1 < NP ? smooth((t - e + 0.15) / 0.3) : smooth((t - e + 0.05) / 0.4), ca = pin * (1 - pout); if (ca <= 0) return;
      const L = lay[k], top = 930 - L.lines.length * L.lh / 2 + (1 - pin) * 120 - pout * 140;
      x.textAlign = 'left'; x.font = L.font;
      L.lines.forEach((ln, li) => { // vurgulu kelimelerin arkasında okunduğu an açılan renkli kutu
        let px = LX; const y = top + li * L.lh + L.size;
        ln.items.forEach(({ i, wl }, j) => { const w = words[i], q = ease((t - w.t + 0.05) / 0.3);
          if (w.hl && q > 0) { const nx = ln.items[j + 1], ext = nx && words[nx.i].hl ? L.sp : 0, pad = L.size * 0.14;
            x.globalAlpha = ca; x.fillStyle = ACC; rr(x, px - pad, y - L.size * 0.86, (wl + ext + 2 * pad) * q, L.size * 1.12, L.size * 0.16); x.fill(); }
          px += wl + L.sp; }); });
      L.lines.forEach((ln, li) => {
        let px = LX; const y = top + li * L.lh + L.size;
        ln.items.forEach(({ i, wl }) => {
          const w = words[i], q = ease((t - w.t + 0.1) / 0.25);
          x.globalAlpha = (unreadA + (1 - unreadA) * q) * ca; x.fillStyle = w.hl && q > 0.5 ? boxInk : INK;
          S.fx ? kword(x, w.w, px, y + 18 * (1 - q) * (q > 0), wl, t - w.t, w.hl, ACC) : x.fillText(w.w, px, y + 14 * (1 - q) * (q > 0)); px += wl + L.sp;
        });
      });
      x.globalAlpha = 1;
    });
    if (!inOut) brandLine(x, meta.brand, 1500, ha, ACC, rgba(INK, 0.7), LX, 'left');
    else {
      let yb = 760; const p = ease((lt - 0.4) / 0.7); // son sayfa çekildikten sonra kapak gelir (üst üste binmez)
      if (meta.cov) { const w = meta.question ? 300 : 400; x.save(); x.globalAlpha = p; drawCover(x, meta.cov, (W - w) / 2, 250 + (1 - p) * 60, w); x.restore(); yb = 250 + coverSize(meta.cov, w)[1] + 70; }
      outroText(x, lt, yb, INK, ACC, meta);
      brandLine(x, meta.brand, 1500, 1, ACC, rgba(INK, 0.7));
    }
  };
}

// ---------------- 2) Sayfa çevir, 3) Kaydır, 5) Defter: panel (sayfa/kart) tabanlı ----------------
function panels(S, kind) {
  const K = kind === 'kitap', D = kind === 'defter', C = kind === 'kart';
  const { words, pages, NP, meta, P } = S;
  const PW = D ? 940 : 900, PH = K ? 1420 : D ? 1460 : 1320, PX = (W - PW) / 2, PY = K ? 170 : D ? 170 : 200, MARG = K ? 92 : 84;
  const DL = 150, DR = 70, DTOP = 300;  // defter: kenar boşluğu çizgisi ve ilk satır
  const x0 = canvas(1, 1).getContext('2d');
  const lay = pages.map(p => D ? fitText(x0, p, words, s => SANS(500, s), [62, 58, 54, 50, 46, 42], PW - DL - DR, PH - DTOP - 200, 1.62)
    : fitText(x0, p, words, s => SANS(500, s), [66, 62, 58, 54, 50, 46], PW - 2 * MARG, PH - 540, K ? 1.5 : 1.45));
  // zemin
  const bg = canvas(W, H), b = bg.getContext('2d');
  radialBg(b, P, 0.47, 0.75);
  if (K) {
    b.save(); b.shadowColor = `rgba(0,0,0,${P.dark ? 0.55 : 0.25})`; b.shadowBlur = 60; b.shadowOffsetY = 30; b.fillStyle = P.surface; b.fillRect(PX + 15, PY + 15, PW, PH); b.restore();
    for (let k = 5; k > 0; k--) { b.fillStyle = mix(P.surface, '#000000', 0.06 + k * 0.035); b.fillRect(PX + k * 3, PY + k * 3, PW, PH); b.strokeStyle = mix(P.surface, '#000000', 0.38); b.lineWidth = 1; b.strokeRect(PX + k * 3 + 0.5, PY + k * 3 + 0.5, PW - 1, PH - 1); }
  } else if (C) {
    for (const [cx, cy, r, a] of [[180, 300, 520, 0.28], [920, 1600, 600, 0.22]]) { const rg = b.createRadialGradient(cx, cy, 0, cx, cy, r); rg.addColorStop(0, rgba(P.acc, a)); rg.addColorStop(1, rgba(P.acc, 0)); b.fillStyle = rg; b.fillRect(0, 0, W, H); }
    b.save(); b.shadowColor = `rgba(0,0,0,${P.dark ? 0.5 : 0.18})`; b.shadowBlur = 70; b.shadowOffsetY = 40; b.fillStyle = P.surface; rr(b, PX + 60, PY + 60, PW - 120, PH, 46); b.fill(); b.restore();
    b.fillStyle = mix(P.surface, P.bg1, P.dark ? 0.55 : 0.5); rr(b, PX + 60, PY + 60, PW - 120, PH, 46); b.fill();
    b.fillStyle = mix(P.surface, P.bg1, P.dark ? 0.25 : 0.25); rr(b, PX + 30, PY + 30, PW - 60, PH, 46); b.fill();
  } else {
    b.save(); b.shadowColor = `rgba(0,0,0,${P.dark ? 0.5 : 0.2})`; b.shadowBlur = 50; b.shadowOffsetY = 24; b.fillStyle = P.surface; rr(b, PX + 8, PY + 10, PW - 16, PH, 22); b.fill(); b.restore();
    b.fillStyle = mix(P.surface, '#000000', 0.12); rr(b, PX + 8, PY + 10, PW - 16, PH, 22); b.fill();
  }
  // kâğıt
  const paper = canvas(PW, PH), pp = paper.getContext('2d');
  pp.fillStyle = P.surface; pp.fillRect(0, 0, PW, PH);
  if (K || D) {
    const id = pp.getImageData(0, 0, PW, PH), d = id.data; let s = 3;
    for (let i = 0; i < d.length; i += 4) { s = (s * 16807) % 2147483647; const n = (s / 2147483647 - 0.5) * (K ? 9 : 5); d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    pp.putImageData(id, 0, 0);
  }
  if (K) {
    const sg = pp.createLinearGradient(0, 0, 120, 0); sg.addColorStop(0, 'rgba(90,70,40,0.16)'); sg.addColorStop(1, 'rgba(90,70,40,0)'); pp.fillStyle = sg; pp.fillRect(0, 0, 120, PH);
    const vg = pp.createRadialGradient(PW / 2, PH / 2, PH * 0.35, PW / 2, PH / 2, PH * 0.75); vg.addColorStop(0, 'rgba(120,90,50,0)'); vg.addColorStop(1, 'rgba(120,90,50,0.12)'); pp.fillStyle = vg; pp.fillRect(0, 0, PW, PH);
  }
  const back = canvas(PW, PH); { const bx = back.getContext('2d'); bx.translate(PW, 0); bx.scale(-1, 1); bx.drawImage(paper, 0, 0); bx.setTransform(1, 0, 0, 1, 0, 0); bx.fillStyle = 'rgba(120,100,70,0.08)'; bx.fillRect(0, 0, PW, PH); }
  const pageCv = canvas(PW, PH), snap = new Map();
  const NPAGE = NP + 2;                        // 0: açılış, 1..NP: alıntı, NP+1: kapanış
  const SW = [null, ...pages.map((p, k) => S.t0[k] + 0.12), S.outro];
  const TR = 0.7, RAD = C ? 46 : D ? 22 : 0;

  function defterLines(x, lh, from = DTOP) {
    x.fillStyle = rgba(P.sAcc, 0.16); for (let y = from + lh; y < PH - 110; y += lh) x.fillRect(40, y, PW - 80, 2);
    x.fillStyle = 'rgba(214,84,84,0.45)'; x.fillRect(DL - 34, 0, 2, PH);
    // spiral delikleri
    for (let X = 70; X < PW - 40; X += 64) { x.fillStyle = mix(P.bg2, P.surface, 0.15); x.beginPath(); x.arc(X, 34, 11, 0, 7); x.fill(); }
  }
  function chrome(x, k, L) {
    x.textBaseline = 'alphabetic';
    if (K) {
      x.fillStyle = P.faint; x.font = SANS(600, 24); spaced(x, trunc(x, meta.title.toLocaleUpperCase('tr'), 640), PW / 2, 88, 5);
      x.fillStyle = mix(P.surface, P.faint, 0.45); x.fillRect(PW / 2 - 40, 116, 80, 2);
      x.font = SANS(500, 28); x.fillStyle = P.faint; x.textAlign = 'center'; if (meta.page) x.fillText(meta.page.replace('s. ', ''), PW / 2, PH - 80);
      x.font = SANS(400, 22); x.textAlign = 'left'; x.fillText(trunc(x, meta.author, 280), MARG, PH - 80);
      x.textAlign = 'right'; x.fillText(`${k} / ${NP}`, PW - MARG, PH - 80);
    } else if (C) {
      let tx = MARG;
      if (meta.cov) { drawCover(x, meta.cov, MARG, 64, 64, 1, false); tx = MARG + 88; }
      x.textAlign = 'left'; x.fillStyle = P.ink; x.font = SANS(600, 27); x.fillText(trunc(x, meta.title, PW - tx - MARG), tx, 102);
      x.fillStyle = P.faint; x.font = SANS(400, 22); x.fillText(trunc(x, meta.author, PW - tx - MARG), tx, 138);
      x.fillStyle = mix(P.surface, P.faint, 0.18); x.fillRect(MARG, 198, PW - 2 * MARG, 2);
      x.fillStyle = mix(P.surface, P.sAcc, 0.18); x.font = SANS(800, 160); x.fillText('“', MARG - 8, 360);
      x.fillStyle = P.faint; x.font = SANS(500, 22); if (meta.page) x.fillText(meta.page, MARG, PH - 86);
      x.textAlign = 'right'; x.fillText(`${String(k).padStart(2, '0')} / ${String(NP).padStart(2, '0')}`, PW - MARG, PH - 86);
    } else {
      defterLines(x, L.lh);
      x.textAlign = 'left'; x.fillStyle = P.sAcc; x.font = SANS(700, 30); x.fillText(trunc(x, meta.title, PW - DL - DR - 140), DL, 150);
      x.fillStyle = P.faint; x.font = SANS(500, 24); x.fillText(trunc(x, meta.author, PW - DL - DR - 140), DL, 190);
      x.textAlign = 'right'; if (meta.page) x.fillText(meta.page, PW - DR, 150);
      x.fillText(`${k} / ${NP}`, PW - DR, PH - 70);
    }
  }
  function wavy(x, X, Y, w) { // el çizimi alt çizgi
    x.beginPath(); x.moveTo(X, Y);
    for (let i = 0; i <= w; i += 6) x.lineTo(X + i, Y + Math.sin((X + i) * 0.09) * 3 + (i / Math.max(w, 1)) * 2);
    x.strokeStyle = P.sAcc; x.lineWidth = 5; x.lineCap = 'round'; x.stroke();
  }
  function quotePage(x, k, t) {
    const L = lay[k], sz = L.size;
    const top = D ? DTOP : (PH - L.lines.length * L.lh) / 2 + (K ? 30 : 70);
    x.font = L.font; x.textAlign = 'left';
    const pos = [];
    L.lines.forEach((ln, li) => { let px = D ? DL : (PW - ln.w) / 2; const y = D ? top + (li + 1) * L.lh - L.lh * 0.22 : top + li * L.lh + sz;
      ln.items.forEach(({ i, wl }, j) => { pos.push({ i, wl, px, y, nxt: ln.items[j + 1] }); px += wl + L.sp; }); });
    for (const p of pos) { const w = words[p.i]; if (!w.hl) continue; const q = ease((t - w.t + 0.05) / 0.35); if (q <= 0) continue;
      const ext = p.nxt && words[p.nxt.i].hl ? L.sp : 0, ww = (p.wl + ext) * q;
      if (K) { x.fillStyle = P.mark; x.fillRect(p.px - 4, p.y - sz * 0.52, ww + 8, sz * 0.66); }
      else if (C) { x.fillStyle = P.mark; rr(x, p.px - 8, p.y - sz * 0.9, ww + 16, sz * 1.18, 12); x.fill(); }
      else wavy(x, p.px, p.y + sz * 0.2, ww); }
    for (const p of pos) { const w = words[p.i], q = ease((t - w.t + 0.12) / 0.3); x.fillStyle = mix(P.unread, w.hl ? P.key : P.ink, q); S.fx ? kword(x, w.w, p.px, p.y, p.wl, t - w.t, w.hl, rgba(P.sAcc, 0.7)) : x.fillText(w.w, p.px, p.y); }
  }
  function introPage(x, t) {
    let y = 150; x.textAlign = 'center';
    if (D) { defterLines(x, 100, 120); y = 170; }
    if (meta.cov) { const cw = S.hook ? 250 : 380; drawCover(x, meta.cov, (PW - cw) / 2, y, cw); y += coverSize(meta.cov, cw)[1] + 110; } else y = 520;
    if (S.hook) {
      const f = SANS(800, 78), lines = wrapPlain(x, S.hook, f, PW - 2 * MARG), lh = 104, hlFrom = Math.max(1, Math.ceil(lines.length / 2));
      const nw = S.hook.split(/\s+/).length, markAt = S.fx ? hookTimes(nw)[nw - 1] + 0.2 : 0.35;
      x.font = f;
      lines.forEach((l, i) => { const yy = y + i * lh, on = i >= hlFrom && lines.length > 1;
        if (on) { const tw = x.measureText(l).width, q = ease((t - markAt - (i - hlFrom) * 0.2) / 0.5);
          if (K) { x.fillStyle = P.mark; x.fillRect((PW - tw) / 2 - 6, yy - 44, (tw + 12) * q, 54); }
          else if (C) { x.fillStyle = P.mark; rr(x, (PW - tw) / 2 - 12, yy - 70, (tw + 24) * q, 92, 16); x.fill(); }
          else if (q > 0) wavy(x, (PW - tw) / 2, yy + 18, tw * q); }
        if (!S.fx) { x.fillStyle = on && !K ? P.key : P.ink; x.font = f; x.textAlign = 'center'; x.fillText(l, PW / 2, yy); } });
      if (S.fx) hookSlam(x, lines, f, lh, y, 'center', PW / 2, t, i => (i >= hlFrom && lines.length > 1 && !K ? P.key : P.ink));
      y += lines.length * lh + 30;
      x.fillStyle = P.faint; x.font = SANS(500, 26); spaced(x, trunc(x, (meta.author || meta.title).toLocaleUpperCase('tr'), 620), PW / 2, y, 5);
    } else {
      const f = SANS(800, 60); x.fillStyle = P.ink; x.font = f; const tl = wrapPlain(x, meta.title, f, PW - 2 * MARG).slice(0, 2); tl.forEach((l, i) => x.fillText(l, PW / 2, y + i * 76));
      x.fillStyle = P.faint; x.font = SANS(500, 30); x.fillText(meta.author, PW / 2, y + tl.length * 76 + 8);
    }
    const a = 0.5 + 0.5 * Math.sin(t * 6); x.globalAlpha = 0.35 + 0.65 * a; x.fillStyle = P.faint; x.font = SANS(500, 24); x.textAlign = 'center';
    x.fillText(K ? 'sayfayı çevirin  »' : D ? 'devamı aşağıda  ↓' : 'kaydırın  »', PW / 2, PH - 86); x.globalAlpha = 1;
  }
  function outroPage(x, t) {
    const lt = t - S.outro; let yb = 640;
    if (D) defterLines(x, 100, 120);
    if (meta.cov) { const cw = meta.question ? 250 : 360; drawCover(x, meta.cov, (PW - cw) / 2, 150, cw); yb = 150 + coverSize(meta.cov, cw)[1] + 60; }
    outroText(x, Math.max(lt, 0), yb, P.ink, P.sAcc, meta, PW / 2, C ? 50 : 54);
    brandLine(x, meta.brand, PH - 84, 1, P.sAcc, P.faint, PW / 2);
  }
  function renderPage(cv, k, t) {
    const x = cv.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
    x.clearRect(0, 0, PW, PH); x.save();
    if (RAD) { rr(x, 0, 0, PW, PH, RAD); x.clip(); }
    x.drawImage(paper, 0, 0);
    if (k === 0) introPage(x, t); else if (k === NPAGE - 1) outroPage(x, t); else { chrome(x, k, lay[k - 1]); quotePage(x, k - 1, t); }
    x.restore();
    return cv;
  }
  function snapshot(k, t) { if (!snap.has(k)) { const c = canvas(PW, PH); renderPage(c, k, t); snap.set(k, c); } return snap.get(k); }

  function dots(x, cur) {
    if (!C) return; const n = NPAGE, y = PY + PH + 110, x0p = W / 2 - (n - 1) * 30 / 2;
    for (let i = 0; i < n; i++) { const px = x0p + i * 30; x.fillStyle = i === cur ? P.onBg : rgba(P.onBg, 0.35);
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
    x.fillStyle = `rgba(0,0,0,${(front ? 0.32 : 0.22) * Math.sin(th)})`; x.fillRect(0, -PH / 2, PW, PH);
    x.restore();
  }
  function slide(x, oldC, newC, p) {
    const q = smooth(p);
    const put = (cv, dx, ang, sc) => { x.save(); x.translate(PX + PW / 2 + dx, PY + PH / 2); x.rotate(ang * Math.PI / 180); x.scale(sc, sc); x.drawImage(cv, -PW / 2, -PH / 2); x.restore(); };
    put(newC, (1 - q) * 1000, 6 * (1 - q), 0.92 + 0.08 * q);
    if (oldC) put(oldC, -q * 1100, -7 * q, 1 - 0.08 * q);
  }
  function lift(x, oldC, newC, p) { // defter: eski yaprak yukarı kalkıp kaybolur, yenisi aşağıdan gelir
    const q = smooth(p);
    x.save(); x.globalAlpha = clamp(q * 1.6); x.drawImage(newC, PX, PY + (1 - q) * 260); x.restore();
    if (oldC) { x.save(); x.globalAlpha = 1 - q; x.translate(PX + PW / 2, PY + PH / 2 - q * 700); x.rotate(-0.05 * q); x.drawImage(oldC, -PW / 2, -PH / 2); x.restore(); }
  }
  return (x, t) => {
    x.globalAlpha = 1; x.drawImage(bg, 0, 0);
    let cur = 0; for (let k = 1; k < NPAGE; k++) if (t >= SW[k] - TR / 2) cur = k;
    const p = cur > 0 ? (t - (SW[cur] - TR / 2)) / TR : 1;
    const nowC = renderPage(pageCv, cur, t);
    if (p < 1) { const oldC = snapshot(cur - 1, SW[cur] - TR / 2); K ? flip(x, oldC, nowC, p) : C ? slide(x, oldC, nowC, p) : lift(x, oldC, nowC, p); }
    else x.drawImage(nowC, PX, PY);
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
