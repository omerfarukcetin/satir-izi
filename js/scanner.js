// Görsel hazırlama: açma (EXIF yönü dahil), döndürme, kırpma ve API için optimize etme.
import { el } from './utils.js';

const EDIT_MAX_EDGE = 3200; // düzenleme sırasında bellekte tutulan en büyük kenar

export async function fileToCanvas(file) {
  if (!file) throw new Error('Dosya seçilmedi.');
  if (file.type && !file.type.startsWith('image/')) throw new Error('Lütfen bir görsel dosyası seçin.');
  if (file.size > 40 * 1024 * 1024) throw new Error('Görsel çok büyük (40 MB üstü).');
  let source, w, h;
  try {
    source = await createImageBitmap(file, { imageOrientation: 'from-image' });
    w = source.width; h = source.height;
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      source = img; w = img.naturalWidth; h = img.naturalHeight;
    } catch {
      throw new Error('Bu görsel açılamadı. iPhone HEIC fotoğraflarını JPEG olarak paylaşmayı veya ekran görüntüsü almayı deneyin.');
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 0);
    }
  }
  const scale = Math.min(1, EDIT_MAX_EDGE / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * scale));
  c.height = Math.max(1, Math.round(h * scale));
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, c.width, c.height);
  source.close?.();
  return c;
}

export function rotateCanvas(src, dir) {
  const c = document.createElement('canvas');
  c.width = src.height; c.height = src.width;
  const ctx = c.getContext('2d');
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate(dir > 0 ? Math.PI / 2 : -Math.PI / 2);
  ctx.drawImage(src, -src.width / 2, -src.height / 2);
  return c;
}

export function cropCanvas(src, r) {
  const x = Math.max(0, Math.round(r.x)), y = Math.max(0, Math.round(r.y));
  const w = Math.min(src.width - x, Math.round(r.w)), h = Math.min(src.height - y, Math.round(r.h));
  if (w < 40 || h < 40) return src;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(src, x, y, w, h, 0, 0, w, h);
  return c;
}

/** API'ye gönderilecek JPEG. Okunabilirliği koruyacak çözünürlükte küçültür. */
export async function canvasToJpeg(src, maxEdge = 2048, quality = 0.85) {
  const scale = Math.min(1, maxEdge / Math.max(src.width, src.height));
  // JPEG saydamlık taşımaz: saydam alanlar siyaha dönmesin diye önce beyaz zemine çizilir
  const c = document.createElement('canvas');
  c.width = Math.round(src.width * scale);
  c.height = Math.round(src.height * scale);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, c.width, c.height);
  const blob = await new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('Görsel hazırlanamadı.'))), 'image/jpeg', quality));
  const dataUrl = await blobToDataUrl(blob);
  return { blob, dataUrl, base64: dataUrl.slice(dataUrl.indexOf(',') + 1), mimeType: 'image/jpeg', bytes: blob.size, width: c.width, height: c.height };
}

const blobToDataUrl = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });

/** Görselde saydam piksel var mı (örnekleyerek) */
export function hasAlpha(c) {
  try {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const step = Math.max(4, Math.floor(d.length / 4 / 20000)) * 4;
    for (let i = 3; i < d.length; i += step) if (d[i] < 245) return true;
  } catch { /* okunamayan görsel */ }
  return false;
}

/** Saydam kenarları kırpar (görünen kısmın sınırlarına) */
function trimAlpha(c) {
  const ctx = c.getContext('2d'), { width: w, height: h } = c, d = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 16) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0 || (x0 === 0 && y0 === 0 && x1 === w - 1 && y1 === h - 1)) return c;
  const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
  o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  return o;
}

/**
 * Kapak görseli: saydamlık varsa (ör. açılı duran kitap fotoğrafı) korunur ve saydam kenarlar kırpılır (WebP,
 * desteklenmezse PNG); yoksa JPEG. En uzun kenar maxEdge.
 */
export async function canvasToCover(src, maxEdge = 480, quality = 0.82) {
  if (!hasAlpha(src)) return (await canvasToJpeg(src, maxEdge, quality)).dataUrl;
  const t = trimAlpha(src);
  const scale = Math.min(1, maxEdge / Math.max(t.width, t.height));
  const c = document.createElement('canvas'); c.width = Math.round(t.width * scale); c.height = Math.round(t.height * scale);
  const ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(t, 0, 0, c.width, c.height);
  const blob = await new Promise(res => c.toBlob(b => res(b), 'image/webp', quality));
  return blobToDataUrl(blob && blob.type === 'image/webp' ? blob : await new Promise(res => c.toBlob(res, 'image/png')));
}

/**
 * Kapağın etrafındaki düz siyah/beyaz zemini (kenarlardan başlayarak) saydam yapar.
 * Önceki sürümlerde saydam kapaklar JPEG'e çevrilirken siyahlaşıyordu; bunu geri almak için.
 * Güvenlik: köşelerin en az üçü aynı renkte olmalı ve temizlenen alan görselin %3–%65'i arasında kalmalı;
 * aksi hâlde (ör. kapağın kendisi siyahsa) null döner ve hiçbir şey değişmez.
 */
export function cleanCoverEdges(img, maxEdge = 480) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const k = Math.min(1, maxEdge / Math.max(iw, ih));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(iw * k)); c.height = Math.max(1, Math.round(ih * k));
  const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, c.width, c.height);
  let id; try { id = ctx.getImageData(0, 0, c.width, c.height); } catch { return null; }
  const d = id.data, w = c.width, h = c.height;
  const px = (x, y) => (y * w + x) * 4;
  const kind = i => { if (d[i + 3] < 16) return 'a'; const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); return mx <= 24 ? 'k' : mn >= 236 ? 'w' : null; };
  const corners = [px(0, 0), px(w - 1, 0), px(0, h - 1), px(w - 1, h - 1)].map(kind);
  const pick = ['k', 'w'].find(t => corners.filter(x => x === t).length >= 3);
  if (!pick) return null;
  const match = i => kind(i) === pick || d[i + 3] < 16;
  const seen = new Uint8Array(w * h), stack = [];
  for (let x = 0; x < w; x++) { stack.push(x, 0, x, h - 1); }
  for (let y = 0; y < h; y++) { stack.push(0, y, w - 1, y); }
  let n = 0;
  while (stack.length) {
    const y = stack.pop(), x = stack.pop(), j = y * w + x;
    if (seen[j]) continue; seen[j] = 1;
    if (!match(j * 4)) continue;
    d[j * 4 + 3] = 0; n++;
    if (x > 0) stack.push(x - 1, y); if (x < w - 1) stack.push(x + 1, y); if (y > 0) stack.push(x, y - 1); if (y < h - 1) stack.push(x, y + 1);
  }
  const frac = n / (w * h);
  if (frac < 0.03 || frac > 0.65) return null;
  ctx.putImageData(id, 0, 0);
  return trimAlpha(c);
}

/** Küçük kapak görseli (kitap kapağı için). */
export function blobToBase64(blob) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
}

/** Görsel dosyasını API'ye uygun JPEG Blob'a dönüştürür (isteğe bağlı döndürme ile). */
export async function prepareBlob(file, maxEdge, rotate = 0) {
  let c = await fileToCanvas(file);
  if (rotate) c = rotateCanvas(c, rotate);
  return (await canvasToJpeg(c, maxEdge)).blob;
}

export async function fileToCover(file) {
  const c = await fileToCanvas(file);
  return canvasToCover(c, 480, 0.8);
}

/**
 * Önizleme + döndürme + kırpma düzenleyicisi.
 * editor.root DOM'a eklenir; editor.load(file), editor.export(maxEdge)
 */
export function createImageEditor({ onChange } = {}) {
  let original = null, current = null, cropMode = false, sel = null, start = null;
  const canvasHolder = el('div', { class: 'editor-canvas' });
  const selection = el('div', { class: 'crop-selection', hidden: true });
  const stage = el('div', { class: 'editor-stage' }, canvasHolder, selection);

  const show = () => {
    canvasHolder.replaceChildren(current);
    current.setAttribute('role', 'img');
    current.setAttribute('aria-label', 'Taranacak sayfanın önizlemesi');
    onChange?.();
  };
  const toCanvasPoint = e => {
    const r = current.getBoundingClientRect();
    return {
      x: Math.min(Math.max(0, e.clientX - r.left), r.width) / r.width * current.width,
      y: Math.min(Math.max(0, e.clientY - r.top), r.height) / r.height * current.height,
    };
  };
  const drawSelection = () => {
    if (!sel) { selection.hidden = true; return; }
    const r = current.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    const k = r.width / current.width;
    Object.assign(selection.style, {
      left: `${r.left - sr.left + sel.x * k}px`, top: `${r.top - sr.top + sel.y * k}px`,
      width: `${sel.w * k}px`, height: `${sel.h * k}px`,
    });
    selection.hidden = false;
  };

  stage.addEventListener('pointerdown', e => {
    if (!cropMode || !current) return;
    e.preventDefault();
    stage.setPointerCapture(e.pointerId);
    start = toCanvasPoint(e);
    sel = { x: start.x, y: start.y, w: 0, h: 0 };
    drawSelection();
  });
  stage.addEventListener('pointermove', e => {
    if (!cropMode || !start) return;
    const p = toCanvasPoint(e);
    sel = { x: Math.min(start.x, p.x), y: Math.min(start.y, p.y), w: Math.abs(p.x - start.x), h: Math.abs(p.y - start.y) };
    drawSelection();
  });
  const end = () => { start = null; onChange?.(); };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
  window.addEventListener('resize', () => cropMode && drawSelection());

  return {
    root: stage,
    get hasImage() { return !!current; },
    get cropMode() { return cropMode; },
    get hasSelection() { return !!sel && sel.w > 40 && sel.h > 40; },
    async load(file) {
      const c = await fileToCanvas(file);
      original = c; current = c; sel = null; cropMode = false;
      stage.classList.remove('cropping');
      show();
    },
    rotate(dir) { if (!current) return; current = rotateCanvas(current, dir); sel = null; drawSelection(); show(); },
    setCropMode(on) {
      cropMode = !!on && !!current; sel = null; drawSelection();
      stage.classList.toggle('cropping', cropMode);
      onChange?.();
    },
    applyCrop() {
      if (!current || !this.hasSelection) return false;
      current = cropCanvas(current, sel);
      sel = null; cropMode = false; stage.classList.remove('cropping'); drawSelection(); show();
      return true;
    },
    reset() { if (!original) return; current = original; sel = null; cropMode = false; stage.classList.remove('cropping'); drawSelection(); show(); },
    clear() { original = current = sel = null; cropMode = false; canvasHolder.replaceChildren(); selection.hidden = true; onChange?.(); },
    export(maxEdge) { if (!current) throw new Error('Önce bir fotoğraf seçin.'); return canvasToJpeg(current, maxEdge); },
  };
}
