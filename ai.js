// Pemanggil model AI IS-Net (pemisah objek dari latar) lewat ONNX Runtime Web.
// Model & runtime ada di folder sendiri: tidak ada foto yang dikirim ke server.
import * as ort from './vendor/ort/ort.wasm.min.mjs';

const DASAR = new URL('./', import.meta.url).href;
const UKURAN = 1024;
export const MODEL = {url: 'model/isnet-u8.onnx', byte: 46533265};
const CACHE = 'hapus-bg-model-v1';

ort.env.wasm.wasmPaths = DASAR + 'vendor/ort/';
// multi-thread hanya bisa kalau halaman "cross-origin isolated" (diatur lewat header COOP/COEP)
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(4, navigator.hardwareConcurrency || 2)) : 1;
// jalankan di Web Worker supaya tampilan tetap lancar selama AI bekerja
ort.env.wasm.proxy = true;

let sesi = null, janji = null;

export const infoAI = () => ({thread: ort.env.wasm.numThreads, siap: !!sesi});

async function dariCache() {
  try {
    const c = await caches.open(CACHE);
    const r = await c.match(MODEL.url);
    return r ? new Uint8Array(await r.arrayBuffer()) : null;
  } catch { return null; }
}

async function unduh(onProgres) {
  const res = await fetch(MODEL.url);
  if (!res.ok) throw new Error(`Gagal mengunduh model AI (HTTP ${res.status}).`);
  const total = +res.headers.get('content-length') || MODEL.byte;
  const bagian = [];
  let n = 0;
  if (res.body?.getReader) {
    const reader = res.body.getReader();
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      bagian.push(value); n += value.length;
      onProgres?.(Math.min(0.99, n / total), n, total);
    }
  } else {
    const b = new Uint8Array(await res.arrayBuffer()); bagian.push(b); n = b.length;
  }
  const buf = new Uint8Array(n);
  let o = 0;
  for (const b of bagian) { buf.set(b, o); o += b.length; }
  try {
    const c = await caches.open(CACHE);
    await c.put(MODEL.url, new Response(buf.slice(), {headers: {'content-type': 'application/octet-stream'}}));
    for (const k of await caches.keys()) if (k.startsWith('hapus-bg-model-') && k !== CACHE) await caches.delete(k);
  } catch { /* penyimpanan penuh / mode privat: tetap jalan, hanya tidak tersimpan */ }
  return buf;
}

/** Muat model sekali. onProgres(rasio, byte, total) dipanggil selama unduh. */
export function siapkanAI(onProgres) {
  janji ||= (async () => {
    let buf = await dariCache();
    const dariSimpanan = !!buf;
    if (!buf) buf = await unduh(onProgres);
    onProgres?.(1, buf.length, buf.length, 'memuat');
    sesi = await ort.InferenceSession.create(buf, {executionProviders: ['wasm'], graphOptimizationLevel: 'all'});
    return {dariSimpanan};
  })().catch(e => { janji = null; throw e; });
  return janji;
}

/**
 * Hitung masker objek. sumber: canvas/gambar ukuran w×h. Hasil Uint8Array w*h (0..255).
 */
export async function segmentasi(sumber, w, h) {
  await siapkanAI();
  const S = UKURAN, c = document.createElement('canvas');
  c.width = S; c.height = S;
  const x = c.getContext('2d', {willReadFrequently: true});
  x.fillStyle = '#fff'; x.fillRect(0, 0, S, S); // bagian transparan dianggap putih
  x.imageSmoothingQuality = 'high';
  x.drawImage(sumber, 0, 0, S, S);
  const d = x.getImageData(0, 0, S, S).data, n = S * S;
  let mx = 1;
  for (let i = 0; i < d.length; i += 4) { if (d[i] > mx) mx = d[i]; if (d[i + 1] > mx) mx = d[i + 1]; if (d[i + 2] > mx) mx = d[i + 2]; }
  const t = new Float32Array(3 * n);
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    t[i] = d[j] / mx - 0.5; t[n + i] = d[j + 1] / mx - 0.5; t[2 * n + i] = d[j + 2] / mx - 0.5;
  }
  const keluar = await sesi.run({input_image: new ort.Tensor('float32', t, [1, 3, S, S])});
  const y = keluar.output_image.data;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { const v = y[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
  const k = 255 / Math.max(1e-6, hi - lo);
  const id = x.createImageData(S, S), o = id.data;
  for (let i = 0, j = 0; i < n; i++, j += 4) { const v = (y[i] - lo) * k; o[j] = o[j + 1] = o[j + 2] = v; o[j + 3] = 255; }
  x.putImageData(id, 0, 0);
  // perbesar ke ukuran kerja (bilinear oleh browser)
  const c2 = document.createElement('canvas');
  c2.width = w; c2.height = h;
  const x2 = c2.getContext('2d', {willReadFrequently: true});
  x2.imageSmoothingQuality = 'high';
  x2.drawImage(c, 0, 0, w, h);
  const d2 = x2.getImageData(0, 0, w, h).data, m = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < m.length; i++, j += 4) m[i] = d2[j];
  return m;
}
