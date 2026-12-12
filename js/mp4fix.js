// Tarayıcının kaydettiği parçalı MP4'ü (MediaRecorder: moov'da süre 0, örnekler moof/mdat parçalarında)
// tek parça, süresi yazılı sıradan MP4'e çevirir. Böylece galeri süreyi gösterir, Instagram videoyu kabul eder.
// Görüntü ve ses yeniden kodlanmaz; yalnızca kutular yeniden dizilir. Bir şey ters giderse dosya olduğu gibi döner.

const u32 = (d, o) => d.getUint32(o);
const u64 = (d, o) => d.getUint32(o) * 2 ** 32 + d.getUint32(o + 4);
const typeAt = (b, o) => String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7]);

function* boxes(b, d, start, end) {
  let o = start;
  while (o + 8 <= end) {
    let size = u32(d, o), hdr = 8;
    if (size === 1) { size = u64(d, o + 8); hdr = 16; } else if (size === 0) size = end - o;
    if (size < hdr || o + size > end) return;
    yield { type: typeAt(b, o), start: o, body: o + hdr, end: o + size };
    o += size;
  }
}
const child = (b, d, box, type) => { for (const c of boxes(b, d, box.body, box.end)) if (c.type === type) return c; return null; };
const children = (b, d, box, type) => [...boxes(b, d, box.body, box.end)].filter(c => c.type === type);

// ---- yazma yardımcıları
function box(type, ...parts) {
  const len = 8 + parts.reduce((n, p) => n + p.length, 0), out = new Uint8Array(len), dv = new DataView(out.buffer);
  dv.setUint32(0, len); for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  let o = 8; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
function u32s(...vals) { const a = new Uint8Array(vals.length * 4), dv = new DataView(a.buffer); vals.forEach((v, i) => dv.setUint32(i * 4, v >>> 0)); return a; }
const full = (type, version, flags, ...parts) => box(type, u32s(((version & 255) << 24) | (flags & 0xffffff)), ...parts);

/** Kutunun kopyası; süre alanı yeni değerle (mvhd/tkhd/mdhd, sürüm 0 ya da 1) */
function patchedDuration(b, bx, duration) {
  const c = b.slice(bx.start, bx.end), dv = new DataView(c.buffer), hdr = bx.body - bx.start, v = c[hdr];
  const off = bx.type === 'tkhd' ? (v === 1 ? hdr + 4 + 24 : hdr + 4 + 16) : (v === 1 ? hdr + 4 + 20 : hdr + 4 + 12);
  if (v === 1) { dv.setUint32(off, Math.floor(duration / 2 ** 32)); dv.setUint32(off + 4, duration >>> 0); } else dv.setUint32(off, Math.min(0xffffffff, duration));
  return c;
}

export function isFragmentedMp4(buf) {
  const b = new Uint8Array(buf), d = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let moov = false, moof = false;
  for (const bx of boxes(b, d, 0, b.length)) { if (bx.type === 'moov') moov = true; if (bx.type === 'moof') { moof = true; break; } }
  return moov && moof;
}

export function defragmentMp4(buf) {
  const b = new Uint8Array(buf), d = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const top = [...boxes(b, d, 0, b.length)];
  const moov = top.find(x => x.type === 'moov'); if (!moov) throw new Error('moov yok');
  const mvhd = child(b, d, moov, 'mvhd'), movieTs = u32(d, mvhd.body + (b[mvhd.body] === 1 ? 20 : 12));
  const trex = new Map(); const mvex = child(b, d, moov, 'mvex');
  if (mvex) for (const t of children(b, d, mvex, 'trex')) trex.set(u32(d, t.body + 4), { dur: u32(d, t.body + 12), size: u32(d, t.body + 16), flags: u32(d, t.body + 20) });
  const tracks = new Map();
  for (const trak of children(b, d, moov, 'trak')) {
    const tkhd = child(b, d, trak, 'tkhd'), id = u32(d, tkhd.body + (b[tkhd.body] === 1 ? 20 : 12));
    const mdia = child(b, d, trak, 'mdia'), mdhd = child(b, d, mdia, 'mdhd'), hdlr = child(b, d, mdia, 'hdlr'), minf = child(b, d, mdia, 'minf');
    const stbl = child(b, d, minf, 'stbl'), stsd = child(b, d, stbl, 'stsd');
    const ts = u32(d, mdhd.body + (b[mdhd.body] === 1 ? 20 : 12)), handler = typeAt(b, hdlr.body + 4);
    tracks.set(id, { id, tkhd, mdhd, hdlr, minf, stsd, ts, handler, samples: [], chunks: [] });
  }
  // örnekleri parçalardan topla (dosyadaki sırayla; her trun bir "chunk")
  for (const moof of top.filter(x => x.type === 'moof')) {
    for (const traf of children(b, d, moof, 'traf')) {
      const tfhd = child(b, d, traf, 'tfhd'), fl = u32(d, tfhd.body) & 0xffffff, id = u32(d, tfhd.body + 4);
      const T = tracks.get(id), X = trex.get(id) || { dur: 0, size: 0, flags: 0 }; if (!T) continue;
      let p = tfhd.body + 8, base = moof.start;
      if (fl & 0x1) { base = u64(d, p); p += 8; }
      if (fl & 0x2) p += 4;
      const defDur = fl & 0x8 ? (u32(d, p), u32(d, (p += 4) - 4)) : X.dur;
      const defSize = fl & 0x10 ? (p += 4, u32(d, p - 4)) : X.size;
      const defFlags = fl & 0x20 ? (p += 4, u32(d, p - 4)) : X.flags;
      let pos = null;
      for (const trun of children(b, d, traf, 'trun')) {
        const v = b[trun.body], tf = u32(d, trun.body) & 0xffffff, n = u32(d, trun.body + 4);
        let q = trun.body + 8;
        if (tf & 0x1) { pos = base + d.getInt32(q); q += 4; } else if (pos === null) pos = base;
        let first = null; if (tf & 0x4) { first = u32(d, q); q += 4; }
        const chunk = { offset: pos, count: n, samples: [] };
        for (let i = 0; i < n; i++) {
          const dur = tf & 0x100 ? u32(d, q) : defDur; if (tf & 0x100) q += 4;
          const size = tf & 0x200 ? u32(d, q) : defSize; if (tf & 0x200) q += 4;
          let flags = tf & 0x400 ? u32(d, q) : (i === 0 && first !== null ? first : defFlags); if (tf & 0x400) q += 4;
          const cts = tf & 0x800 ? (v === 1 ? d.getInt32(q) : u32(d, q)) : 0; if (tf & 0x800) q += 4;
          const s = { dur, size, sync: !(flags & 0x10000), cts, pos };
          T.samples.push(s); chunk.samples.push(s); pos += size;
        }
        T.chunks.push(chunk);
      }
    }
  }
  const list = [...tracks.values()].filter(t => t.samples.length);
  if (!list.length) throw new Error('örnek yok');

  // mdat: chunk'lar dosyadaki sırayla
  const allChunks = list.flatMap(t => t.chunks.map(c => ({ t, c }))).sort((x, y) => x.c.offset - y.c.offset);
  let dataLen = 0; for (const { c } of allChunks) { c.size = c.samples.reduce((n, s) => n + s.size, 0); c.rel = dataLen; dataLen += c.size; }

  const runs = (vals) => { const out = []; for (const v of vals) { const l = out[out.length - 1]; if (l && l[1] === v) l[0]++; else out.push([1, v]); } return out; };
  const buildMoov = (mdatDataStart) => {
    const traks = list.map(t => {
      const durMedia = t.samples.reduce((n, s) => n + s.dur, 0), durMovie = Math.round(durMedia * movieTs / t.ts);
      const stts = runs(t.samples.map(s => s.dur));
      const hasCts = t.samples.some(s => s.cts);
      const ctts = hasCts ? runs(t.samples.map(s => s.cts)) : null;
      const syncIdx = t.samples.map((s, i) => (s.sync ? i + 1 : 0)).filter(Boolean);
      const allSync = syncIdx.length === t.samples.length;
      const stscRuns = []; t.chunks.forEach((c, i) => { const l = stscRuns[stscRuns.length - 1]; if (!l || l[1] !== c.count) stscRuns.push([i + 1, c.count]); });
      const big = mdatDataStart + dataLen > 0xffffffff;
      const offs = t.chunks.map(c => mdatDataStart + c.rel);
      const stbl = box('stbl',
        b.slice(t.stsd.start, t.stsd.end),
        full('stts', 0, 0, u32s(stts.length), ...stts.map(([n, v]) => u32s(n, v))),
        ctts ? full('ctts', 1, 0, u32s(ctts.length), ...ctts.map(([n, v]) => u32s(n, v))) : new Uint8Array(0),
        t.handler === 'vide' && !allSync ? full('stss', 0, 0, u32s(syncIdx.length, ...syncIdx)) : new Uint8Array(0),
        full('stsc', 0, 0, u32s(stscRuns.length), ...stscRuns.map(([fc, n]) => u32s(fc, n, 1))),
        full('stsz', 0, 0, u32s(0, t.samples.length), u32s(...t.samples.map(s => s.size))),
        big ? full('co64', 0, 0, u32s(offs.length), ...offs.map(o => u32s(Math.floor(o / 2 ** 32), o >>> 0)))
          : full('stco', 0, 0, u32s(offs.length, ...offs)));
      const minfKids = [...boxes(b, d, t.minf.body, t.minf.end)].filter(x => x.type !== 'stbl').map(x => b.slice(x.start, x.end));
      return { durMovie, bytes: box('trak', patchedDuration(b, t.tkhd, durMovie),
        box('mdia', patchedDuration(b, t.mdhd, durMedia), b.slice(t.hdlr.start, t.hdlr.end), box('minf', ...minfKids, stbl))) };
    });
    const movieDur = Math.max(...traks.map(x => x.durMovie));
    return box('moov', patchedDuration(b, mvhd, movieDur), ...traks.map(x => x.bytes));
  };
  const ftyp = box('ftyp', new TextEncoder().encode('isom'), u32s(512), new TextEncoder().encode('isomiso2avc1mp41'));
  // moov önde (hızlı başlangıç): boyutu ofsetlere bağlı değil, önce ölçülür
  const probe = buildMoov(0);
  const mdatHdr = dataLen + 8 > 0xffffffff ? 16 : 8;
  const moovBytes = buildMoov(ftyp.length + probe.length + mdatHdr);
  const out = new Uint8Array(ftyp.length + moovBytes.length + mdatHdr + dataLen), dv = new DataView(out.buffer);
  out.set(ftyp, 0); out.set(moovBytes, ftyp.length);
  let o = ftyp.length + moovBytes.length;
  if (mdatHdr === 16) { dv.setUint32(o, 1); out.set([109, 100, 97, 116], o + 4); dv.setUint32(o + 8, Math.floor((dataLen + 16) / 2 ** 32)); dv.setUint32(o + 12, (dataLen + 16) >>> 0); }
  else { dv.setUint32(o, dataLen + 8); out.set([109, 100, 97, 116], o + 4); }
  o += mdatHdr;
  for (const { c } of allChunks) { out.set(b.subarray(c.offset, c.offset + c.size), o); o += c.size; }
  return out;
}

/** Kaydedilen videoyu düzeltir: parçalı MP4 ise tek parçaya çevirir; değilse ya da hata olursa aynısını döndürür */
export async function fixRecordedVideo(blob) {
  try {
    if (!blob || !/mp4/i.test(blob.type || '')) return blob;
    const buf = await blob.arrayBuffer();
    if (!isFragmentedMp4(buf)) return blob;
    return new Blob([defragmentMp4(buf)], { type: 'video/mp4' });
  } catch (e) { console.warn('Video düzeltilemedi; olduğu gibi kullanılıyor.', e); return blob; }
}
