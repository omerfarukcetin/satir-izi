// Yayın paketi: Reels / Shorts videosu için başlık, açıklama, etiket, Instagram metni, sabit yorum ve dikkat çeken kapak
import { el, toast, download, slugify, appName } from './utils.js';
import { button } from './ui.js';
import { hasApiKey, publishPack } from './gemini.js';
import { loadCover, prepCover, coverPalettes } from './share.js';
import { igHandle } from './instagram.js';

const W = 1080, H = 1920;
const F = (w, s) => `${w} ${s}px "Plus Jakarta Sans", system-ui, sans-serif`;
const COVER_STYLES = [{ id: 'vurgu', label: 'Koyu vurgu' }, { id: 'kitap', label: 'Kitap önde' }, { id: 'sade', label: 'Büyük yazı' }];
const key = id => 'satir-izi-pub:' + id;
const load = id => { try { return JSON.parse(localStorage.getItem(key(id)) || 'null'); } catch { return null; } };
const store = (id, v) => { try { localStorage.setItem(key(id), JSON.stringify(v)); } catch { /* */ } };

function rr(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
/** Yazıyı en fazla `max` satıra sığacak en büyük boyutla böler */
function fit(x, text, weight, maxW, maxLines, big, small) {
  const words = text.split(/\s+/).filter(Boolean);
  for (let fs = big; fs >= small; fs -= 6) {
    x.font = F(weight, fs); const lines = []; let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
    if (cur) lines.push(cur);
    if (lines.length <= maxLines && lines.every(l => x.measureText(l).width <= maxW)) return { fs, lines };
  }
  x.font = F(weight, small); return { fs: small, lines: [text] };
}
/** Vurgulanacak kelime: kullanıcının vurgularından ya da en uzun kelime */
function accentWord(text, hl = []) {
  const low = text.toLocaleLowerCase('tr');
  for (const h of hl) { const w = h.split(/\s+/).find(p => p.length > 3 && low.includes(p.toLocaleLowerCase('tr'))); if (w) return w.toLocaleLowerCase('tr').replace(/[.,!?…:;]+$/, ''); }
  return text.split(/\s+/).reduce((a, b) => (b.replace(/\W/g, '').length > a.replace(/\W/g, '').length ? b : a), '').toLocaleLowerCase('tr').replace(/[.,!?…:;]+$/, '');
}
/** Satırları çizer; vurgulu kelimenin arkasına renkli kutu koyar */
function drawLines(x, lines, fs, cx, y0, lh, ink, acc, accInk, aw, align = 'center') {
  x.textBaseline = 'alphabetic';
  lines.forEach((ln, i) => {
    const y = y0 + i * lh, words = ln.split(' '), sp = x.measureText(' ').width, ws = words.map(w => x.measureText(w).width);
    const isHit = w => aw && w.toLocaleLowerCase('tr').replace(/[.,!?…:;"”]+$/, '') === aw, gap = j => sp + (isHit(words[j]) || isHit(words[j + 1] || '') ? fs * 0.22 : 0);
    const tot = ws.reduce((a, b) => a + b, 0) + words.slice(0, -1).reduce((a, _, j) => a + gap(j), 0);
    let px = align === 'center' ? cx - tot / 2 : cx;
    words.forEach((w, j) => {
      const hit = isHit(w);
      if (hit) { x.save(); x.translate(px + ws[j] / 2, y - fs * 0.33); x.rotate(-0.025); rr(x, -ws[j] / 2 - fs * 0.16, -fs * 0.52, ws[j] + fs * 0.32, fs * 1.02, fs * 0.16); x.fillStyle = acc; x.fill(); x.restore(); }
      x.fillStyle = hit ? accInk : ink; x.textAlign = 'left'; x.fillText(w, px, y); px += ws[j] + gap(j);
    });
  });
}
function wrapTitle(x, t, maxW) { const out = []; let cur = ''; for (const w of t.split(/\s+/)) { const n = cur ? cur + ' ' + w : w; if (cur && x.measureText(n).width > maxW) { out.push(cur); cur = w; } else cur = n; } if (cur) out.push(cur); return out.slice(0, 2); }
function coverOn(x, cov, X, Y, w, tilt = 0) {
  const h = w / cov.ratio;
  x.save(); x.translate(X + w / 2, Y + h / 2); x.rotate(tilt);
  x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 60; x.shadowOffsetY = 30;
  if (cov.free) x.drawImage(cov.img, -w / 2, -h / 2, w, h);
  else { rr(x, -w / 2, -h / 2, w, h, 10); x.fillStyle = '#111'; x.fill(); x.shadowColor = 'transparent'; x.save(); rr(x, -w / 2, -h / 2, w, h, 10); x.clip(); x.drawImage(cov.img, -w / 2, -h / 2, w, h); x.restore(); }
  x.restore(); return h;
}

/** Kapak görseli (1080×1920). Önemli içerik ortadaki 3:4 alana yerleşir: Instagram profil ızgarasında da okunur */
export function drawPubCover({ style, text, title, author, cov, img, highlights, brand }) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const pal = img ? coverPalettes(img)?.['kapak-koyu'] : null;
  const bg1 = pal?.bg || '#101826', bg2 = pal?.bg2 || '#1c2a44', acc = '#ffd23f', aw = accentWord(text, highlights);
  if (style === 'sade') {
    x.fillStyle = acc; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.035})`; x.fillRect(Math.random() * W, Math.random() * H, 3, 3); }
    const { fs, lines } = fit(x, text.toLocaleUpperCase('tr'), 800, 900, 4, 190, 96);
    const lh = fs * 1.14, y0 = H / 2 - (lines.length * lh) / 2 + fs * 0.75;
    drawLines(x, lines, fs, W / 2, y0, lh, '#111', '#111', acc, aw.toLocaleUpperCase('tr'));
    x.fillStyle = '#111'; x.fillRect(W / 2 - 60, y0 + lines.length * lh - fs * 0.35, 120, 10);
    x.font = F(700, 44); x.textAlign = 'center'; if (title) x.fillText(title, W / 2, y0 + lines.length * lh + 70, 900);
    x.font = F(500, 36); x.fillStyle = 'rgba(17,17,17,.7)'; if (author) x.fillText(author, W / 2, y0 + lines.length * lh + 122, 900);
  } else {
    // koyu zemin: kapağın renkleri, bulanık kapak ve köşelerde koyulaşma
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, bg2); g.addColorStop(1, bg1); x.fillStyle = g; x.fillRect(0, 0, W, H);
    if (cov && style === 'vurgu') { x.save(); x.filter = 'blur(40px) saturate(1.3)'; x.globalAlpha = 0.55; const s = Math.max(W / cov.img.width, H / cov.img.height) * 1.2; x.drawImage(cov.img, (W - cov.img.width * s) / 2, (H - cov.img.height * s) / 2, cov.img.width * s, cov.img.height * s); x.restore(); }
    const v = x.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.75); v.addColorStop(0, 'rgba(0,0,0,.15)'); v.addColorStop(1, 'rgba(0,0,0,.75)'); x.fillStyle = v; x.fillRect(0, 0, W, H);
    // dikey yığın: yazı → kitap → kitap adı ve yazar; hepsi profilde görünen 3:4 alana (y 240-1680) sığar, üst üste binmez
    const K = style === 'kitap', TOP = 250, BOT = 1680;
    const { fs, lines } = K ? fit(x, text, 800, 900, 3, 118, 66) : fit(x, text, 800, 940, 4, 138, 76);
    const lh = fs * (K ? 1.08 : 1.1), textH = lines.length * lh + (K ? fs * 0.7 : 0);
    x.font = F(700, 42); const tl = title ? wrapTitle(x, title, 900) : [];
    const metaH = (tl.length ? tl.length * 52 : 0) + (author ? 48 : 0), gap1 = 70, gap2 = 56;
    let cw = 0, ch = 0;
    if (cov) { const room = BOT - TOP - textH - gap1 - gap2 - metaH - 40; ch = Math.max(260, Math.min(K ? 700 : 600, room)); cw = Math.min(K ? 520 : 440, ch * cov.ratio); ch = cw / cov.ratio; }
    const total = textH + (cov ? gap1 + ch : 0) + (metaH ? gap2 + metaH : 0);
    let y = TOP + Math.max(0, (BOT - TOP - total) / 2);
    x.font = F(800, fs);
    if (K) {
      x.save(); x.translate(W / 2, y + textH / 2); x.rotate(-0.02); rr(x, -490, -textH / 2, 980, textH, 28); x.fillStyle = acc; x.fill(); x.restore();
      drawLines(x, lines, fs, W / 2, y + fs * 1.05, lh, '#111', '#111', acc, '');
    } else {
      x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 24;
      drawLines(x, lines, fs, W / 2, y + fs * 0.88, lh, '#ffffff', acc, '#111', aw);
      x.shadowColor = 'transparent';
    }
    y += textH;
    if (cov) { y += gap1; coverOn(x, cov, W / 2 - cw / 2, y, cw, K ? 0.03 : -0.03); y += ch; }
    if (metaH) {
      y += gap2; x.textAlign = 'center'; x.fillStyle = 'rgba(255,255,255,.92)'; x.font = F(700, 42);
      tl.forEach((l, i) => x.fillText(l, W / 2, y + 40 + i * 52)); y += tl.length * 52;
      x.fillStyle = 'rgba(255,255,255,.68)'; x.font = F(500, 34); if (author) x.fillText(author, W / 2, y + 40, 920);
    }
  }
  if (brand) { x.textAlign = 'center'; x.font = F(600, 30); x.fillStyle = style === 'sade' ? 'rgba(17,17,17,.55)' : 'rgba(255,255,255,.55)'; x.fillText(brand, W / 2, H - 90); }
  return c;
}

export async function openPublishDialog({ h, book, hook = '', highlights = [] }) {
  const saved = load(h.id) || {};
  let pack = saved.pack || null;
  const st = { style: saved.style || 'vurgu', text: saved.text || hook || '', grid: false };
  let cov = null, img = null;
  if (book.cover) { img = await loadCover(book.cover); cov = img ? prepCover(img) : null; }
  await document.fonts.load('800 100px "Plus Jakarta Sans"', 'ŞĞİ şğı').catch(() => null);
  const brand = igHandle() ? '@' + igHandle() : appName();
  const save = () => store(h.id, { pack, style: st.style, text: st.text });

  // ---- Kapak
  const prev = el('div', { class: 'pub-prev' });
  let canvas = null;
  const drawCover = () => {
    const text = st.text || pack?.cover?.[0] || hook || h.text.split(/\s+/).slice(0, 5).join(' ') + '…';
    canvas = drawPubCover({ style: st.style, text, title: book.title, author: book.author, cov, img, highlights, brand });
    canvas.classList.add('pub-canvas');
    prev.replaceChildren(...[canvas, st.grid ? el('div', { class: 'pub-grid', 'aria-hidden': 'true' }) : null].filter(Boolean));
  };
  const styleSeg = el('div', { class: 'chips seg share-seg', role: 'group' }, ...COVER_STYLES.map(s => { const b = el('button', { type: 'button', class: 'chip-btn chip-sm', 'aria-pressed': String(st.style === s.id) }, s.label);
    b.onclick = () => { st.style = s.id; styleSeg.querySelectorAll('button').forEach(z => z.setAttribute('aria-pressed', String(z === b))); save(); drawCover(); }; return b; }));
  const textIn = el('input', { class: 'input', maxlength: 60, value: st.text, placeholder: 'Kapak yazısı (2-5 kelime)', 'aria-label': 'Kapak yazısı' });
  textIn.addEventListener('input', () => { st.text = textIn.value.trim(); save(); drawCover(); });
  const textChips = el('div', { class: 'chips pub-chips' });
  const gridCk = el('input', { type: 'checkbox' }); gridCk.onchange = () => { st.grid = gridCk.checked; drawCover(); };
  const toBlob = () => new Promise((res, rej) => canvas.toBlob(b => (b ? res(b) : rej(new Error('Görsel hazırlanamadı.'))), 'image/png'));
  const fname = () => `kapak-${slugify(book.title || 'alinti')}.png`;
  const canShare = !!(navigator.canShare && navigator.share);
  const coverBtns = el('div', { class: 'share-inline' },
    canShare ? button('Kapağı paylaş', { small: true, variant: 'primary', icon: 'share', onClick: async () => { try { const f = new File([await toBlob()], fname(), { type: 'image/png' }); await navigator.share({ files: [f] }); } catch (e) { if (e?.name !== 'AbortError') toast('Paylaşılamadı: ' + (e.message || e), { type: 'error' }); } } }) : null,
    button('Kapağı indir', { small: true, icon: 'download', onClick: async () => { download(fname(), await toBlob()); toast('Kapak indirildi.'); } }));

  // ---- Metinler
  const copy = async (t, what) => { try { await navigator.clipboard.writeText(t); toast(`${what} kopyalandı.`); } catch { toast('Kopyalanamadı; metni basılı tutup kopyalayabilirsin.', { type: 'error' }); } };
  const copyBtn = (get, what) => button('Kopyala', { small: true, variant: 'ghost', icon: 'copy', onClick: () => copy(get(), what) });
  const texts = el('div', { class: 'pub-texts' });
  const area = (val, rows, onIn) => { const t = el('textarea', { class: 'input', rows }, val); t.addEventListener('input', () => { onIn(t.value); save(); }); return t; };
  const drawTexts = () => {
    textChips.replaceChildren(...(pack?.cover || []).map(t => { const b = el('button', { type: 'button', class: 'chip-btn chip-sm', 'aria-pressed': String(st.text === t) }, t);
      b.onclick = () => { st.text = t; textIn.value = t; textChips.querySelectorAll('button').forEach(z => z.setAttribute('aria-pressed', String(z === b))); save(); drawCover(); }; return b; }));
    if (!pack) { texts.replaceChildren(el('p', { class: 'muted small' }, 'Başlık, açıklama ve etiketler için “Metinleri öner”e bas.')); return; }
    const sec = (title, body, get, what) => el('div', { class: 'pub-sec' }, el('div', { class: 'pub-sec-h' }, el('b', {}, title), get ? copyBtn(get, what) : null), body);
    texts.replaceChildren(
      sec('Başlık (YouTube Shorts)', el('div', { class: 'pub-titles' }, ...pack.titles.map(t => el('div', { class: 'pub-title' }, el('span', {}, t, el('small', { class: t.length > 60 ? 'warn' : '' }, ` ${t.length}`)), copyBtn(() => t, 'Başlık')))), null),
      sec('Açıklama', area(pack.description, 4, v => { pack.description = v; }), () => `${pack.description}\n\n${pack.tags.join(' ')}`, 'Açıklama ve etiketler'),
      sec('Etiketler', el('p', { class: 'pub-tags' }, pack.tags.join(' ')), () => pack.tags.join(' '), 'Etiketler'),
      sec('Instagram açıklaması', area(pack.instagram, 6, v => { pack.instagram = v; }), () => `${pack.instagram}\n\n${pack.tags.filter(t => t.toLocaleLowerCase('tr') !== '#shorts').concat('#reels').join(' ')}`, 'Instagram metni'),
      pack.comment ? sec('Sabit yorum', el('p', {}, pack.comment), () => pack.comment, 'Yorum') : null);
  };
  const genBtn = button(pack ? 'Yeniden öner' : 'Metinleri öner', { variant: 'primary', icon: 'sparkle', onClick: async () => {
    if (!hasApiKey()) return toast('Öneri için Ayarlar’dan Gemini API anahtarını gir.', { type: 'error' });
    genBtn.disabled = true; genBtn.lastChild.textContent = 'Hazırlanıyor…';
    try {
      pack = await publishPack({ text: h.text, title: book.title, author: book.author, hook });
      if (!st.text && pack.cover[0]) { st.text = pack.cover[0]; textIn.value = st.text; }
      save(); drawTexts(); drawCover();
    } catch (e) { toast('Öneri alınamadı: ' + (e.message || e) + (e.hint ? ' ' + e.hint : ''), { type: 'error' }); }
    finally { genBtn.disabled = false; genBtn.lastChild.textContent = pack ? 'Yeniden öner' : 'Metinleri öner'; }
  } });

  const dlg = el('dialog', { class: 'dialog dialog-wide pub-dialog' },
    el('h2', {}, 'Yayın paketi'),
    el('p', { class: 'muted small' }, 'Videoyu paylaşırken kullanacağın başlık, açıklama, etiketler ve kapak.'),
    el('div', { class: 'share-inline' }, genBtn),
    el('h3', { class: 'pub-h3' }, 'Kapak'),
    el('div', { class: 'pub-cover' }, prev, el('div', { class: 'pub-cover-ctl' },
      el('span', { class: 'field-label' }, 'Görünüm'), styleSeg,
      el('span', { class: 'field-label' }, 'Kapak yazısı'), textIn, textChips,
      el('label', { class: 'check' }, gridCk, 'Instagram profilinde görünen alanı göster'),
      coverBtns,
      el('small', { class: 'muted' }, 'Instagram’da “Kapağı düzenle → Galeriden ekle” ile bu görseli seçebilirsin. YouTube Shorts’ta kapak, yüklerken “Kapak” bölümünden belirlenir.'))),
    el('h3', { class: 'pub-h3' }, 'Metinler'), texts,
    el('div', { class: 'row-actions end sticky-actions' }, button('Kapat', { variant: 'ghost', onClick: () => dlg.close() })));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg); dlg.showModal();
  drawTexts(); drawCover();
}
