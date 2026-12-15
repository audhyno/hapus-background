// Pengolahan gambar: perhalus masker AI, hitung alpha + kuas, bersihkan warna tepi,
// lalu susun hasil akhir (latar, bayangan, stiker, bingkai). Tanpa dependensi.

// ---------- filter kotak (rata-rata jendela) O(n) ----------
function kotakBaris(src, dst, w, h, r) {
  const k = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const o = y * w;
    let s = 0;
    for (let i = -r - 1; i < r; i++) s += src[o + Math.min(w - 1, Math.max(0, i))];
    for (let x = 0; x < w; x++) {
      s += src[o + Math.min(w - 1, x + r)] - src[o + Math.max(0, x - r - 1)];
      dst[o + x] = s / k;
    }
  }
}
function kotakKolom(src, dst, w, h, r) {
  const k = 2 * r + 1;
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let i = -r - 1; i < r; i++) s += src[Math.min(h - 1, Math.max(0, i)) * w + x];
    for (let y = 0; y < h; y++) {
      s += src[Math.min(h - 1, y + r) * w + x] - src[Math.max(0, y - r - 1) * w + x];
      dst[y * w + x] = s / k;
    }
  }
}
export function kotak(src, w, h, r, tmp = new Float32Array(w * h), out = new Float32Array(w * h)) {
  kotakBaris(src, tmp, w, h, r);
  kotakKolom(tmp, out, w, h, r);
  return out;
}

// ---------- guided filter (He dkk.): tepi masker mengikuti tepi foto ----------
export function guidedFilter(I, p, w, h, r, eps) {
  const n = w * h, tmp = new Float32Array(n);
  const mI = kotak(I, w, h, r, tmp), mp = kotak(p, w, h, r, tmp);
  const Ip = new Float32Array(n), II = new Float32Array(n);
  for (let i = 0; i < n; i++) { Ip[i] = I[i] * p[i]; II[i] = I[i] * I[i]; }
  const mIp = kotak(Ip, w, h, r, tmp), mII = kotak(II, w, h, r, tmp);
  const a = Ip, b = II; // pakai ulang memori
  for (let i = 0; i < n; i++) {
    const v = mII[i] - mI[i] * mI[i], c = mIp[i] - mI[i] * mp[i];
    a[i] = c / (v + eps);
    b[i] = mp[i] - a[i] * mI[i];
  }
  const ma = kotak(a, w, h, r, tmp), mb = kotak(b, w, h, r, tmp);
  const q = new Float32Array(n);
  for (let i = 0; i < n; i++) q[i] = Math.min(1, Math.max(0, ma[i] * I[i] + mb[i]));
  return q;
}

/**
 * Siapkan data dasar dari foto (ImageData) dan masker AI (Uint8, 0..255, ukuran sama).
 * Alpha asli foto (PNG transparan) ikut dihormati.
 */
export function siapkan(img, masker) {
  const {width: w, height: h, data} = img, n = w * h;
  const abu = new Float32Array(n), p = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    abu[i] = (data[j] * 0.299 + data[j + 1] * 0.587 + data[j + 2] * 0.114) / 255;
    p[i] = masker[i] / 255 * (data[j + 3] / 255);
  }
  const r = Math.max(2, Math.round(Math.max(w, h) * 0.006));
  const halus = guidedFilter(abu, p, w, h, r, 0.0015);
  // jaga bagian yang jelas transparan di foto asli
  for (let i = 0, j = 3; i < n; i++, j += 4) if (data[j] < 255) halus[i] *= data[j] / 255;
  return {w, h, img, halus, latar: null};
}

const smooth = (lo, hi, x) => { const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo))); return t * t * (3 - 2 * t); };

/**
 * Alpha akhir = masker halus (digeser/diperlembut) + koreksi kuas.
 * geser: -1..1 (positif = objek lebih tebal), lembut: 0..1, kuas: Int8Array|null (-127 hapus .. 127 kembalikan)
 */
export function hitungAlpha(D, geser, lembut, kuas, alpha = new Float32Array(D.w * D.h), rect = null) {
  const pusat = 0.5 - geser * 0.35, lebar = 0.04 + lembut * 0.32;
  const lo = pusat - lebar, hi = pusat + lebar;
  const {w} = D;
  const [x0, y0, x1, y1] = rect || [0, 0, D.w, D.h];
  for (let y = y0; y < y1; y++) {
    for (let x = x0, i = y * w + x0; x < x1; x++, i++) {
      let a = smooth(lo, hi, D.halus[i]);
      const k = kuas ? kuas[i] : 0;
      if (k) a = k > 0 ? a + (1 - a) * (k / 127) : a * (1 + k / 127);
      alpha[i] = a;
    }
  }
  return alpha;
}

// Perkiraan warna latar lama di sekitar tiap piksel, untuk membersihkan "rembesan" warna di tepi.
export function hitungLatar(D, alpha) {
  const {w, h, img} = D, n = w * h, d = img.data;
  const R = Math.max(4, Math.round(Math.max(w, h) * 0.025));
  const wb = new Float32Array(n);
  for (let i = 0; i < n; i++) { const b = 1 - alpha[i]; wb[i] = b * b; }
  const tmp = new Float32Array(n), bw = kotak(wb, w, h, R, tmp);
  const lat = new Uint8ClampedArray(n * 3), ch = new Float32Array(n), m = new Float32Array(n);
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < n; i++) ch[i] = d[i * 4 + c] * wb[i];
    kotak(ch, w, h, R, tmp, m);
    for (let i = 0; i < n; i++) lat[i * 3 + c] = bw[i] > 1e-4 ? m[i] / bw[i] : d[i * 4 + c];
  }
  D.latar = lat;
}

/** Potongan RGBA (latar transparan) dengan warna tepi dibersihkan. */
export function buatPotongan(D, alpha, bersihkan = true, out = null, rect = null) {
  const {w, h, img, latar} = D, d = img.data;
  out ||= new ImageData(w, h);
  const o = out.data;
  const [x0, y0, x1, y1] = rect || [0, 0, w, h];
  for (let y = y0; y < y1; y++) {
    for (let x = x0, i = y * w + x0; x < x1; x++, i++) {
      const a = alpha[i], j = i * 4;
      let r = d[j], g = d[j + 1], b = d[j + 2];
      if (bersihkan && latar && a < 0.995 && a > 0.004) {
        const ia = 1 - a, k = 1 / Math.max(a, 0.2), l = i * 3;
        r = (r - ia * latar[l]) * k; g = (g - ia * latar[l + 1]) * k; b = (b - ia * latar[l + 2]) * k;
      }
      o[j] = r; o[j + 1] = g; o[j + 2] = b; o[j + 3] = a * 255;
    }
  }
  return out;
}

// Kotak pembatas objek (alpha > ambang). Hasil dalam piksel kerja, atau null kalau kosong.
export function batasObjek(alpha, w, h, ambang = 0.4) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    const o = y * w;
    for (let x = 0; x < w; x++) {
      if (alpha[o + x] > ambang) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        y1 = y;
      }
    }
  }
  return x1 >= x0 ? {x0, y0, x1: x1 + 1, y1: y1 + 1} : null;
}

// ---------- penyusunan hasil akhir ----------
export const RASIO = {'asli': null, '1:1': 1, '4:5': 4 / 5, '3:4': 3 / 4, '2:3': 2 / 3, '9:16': 9 / 16, '4:3': 4 / 3, '16:9': 16 / 9};

/** Area foto (koordinat kerja) yang jadi hasil akhir. Bisa melebihi batas foto (diisi latar). */
export function hitungBingkai(w, h, bbox, P) {
  let fx, fy, fw, fh;
  if (P.bingkai === 'objek' && bbox) {
    const bw = bbox.x1 - bbox.x0, bh = bbox.y1 - bbox.y0, pad = Math.max(bw, bh) * P.jarak / 100;
    fx = bbox.x0 - pad; fy = bbox.y0 - pad; fw = bw + 2 * pad; fh = bh + 2 * pad;
  } else {
    fx = 0; fy = 0; fw = w; fh = h;
  }
  const r = RASIO[P.rasio];
  if (r) {
    if (fw / fh > r) { const nh = fw / r; fy -= (nh - fh) / 2; fh = nh; } else { const nw = fh * r; fx -= (nw - fw) / 2; fw = nw; }
    // objek di bawah (produk berdiri): geser ke bawah sebisanya tanpa memotong
    if (P.bingkai === 'objek' && bbox && P.posisi === 'bawah') {
      const pad = Math.max(bbox.x1 - bbox.x0, bbox.y1 - bbox.y0) * P.jarak / 100;
      fy = bbox.y1 + pad - fh;
    }
  }
  return {fx, fy, fw, fh};
}

export function ukuranKeluaran(B, P) {
  const panjang = Math.max(B.fw, B.fh);
  const target = +P.ukuran || 0;
  const s = target ? target / panjang : 1;
  return {W: Math.max(1, Math.round(B.fw * s)), H: Math.max(1, Math.round(B.fh * s)), s};
}

function kanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

/** Foto dikaburkan (untuk latar blur). Dibuat kecil lalu diperbesar: murah dan halus. */
export function buatKabur(sumber, w, h, kuat) {
  const panjang = 320, s = Math.min(1, panjang / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * s)), ch = Math.max(1, Math.round(h * s));
  const c = kanvas(cw, ch), x = c.getContext('2d', {willReadFrequently: true});
  x.drawImage(sumber, 0, 0, cw, ch);
  const r = Math.max(1, Math.round(kuat / 100 * 0.06 * Math.max(cw, ch)));
  const id = x.getImageData(0, 0, cw, ch), d = id.data, n = cw * ch;
  const kan = new Float32Array(n), tmp = new Float32Array(n), out = new Float32Array(n);
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < n; i++) kan[i] = d[i * 4 + k];
    // tiga kali filter kotak ~ blur Gauss
    kotak(kan, cw, ch, r, tmp, out); kotak(out, cw, ch, r, tmp, kan); kotak(kan, cw, ch, r, tmp, out);
    for (let i = 0; i < n; i++) d[i * 4 + k] = out[i];
  }
  for (let i = 3; i < d.length; i += 4) d[i] = 255;
  x.putImageData(id, 0, 0);
  return c;
}

/**
 * Susun hasil akhir ke ctx berukuran W×H.
 * src: {w, h, foto (canvas foto kerja), potongan (canvas RGBA), bbox, kabur (canvas|null), rata (warna rata-rata)}
 * opsi: {latarWajib: isi putih kalau transparan (untuk JPG)}
 */
export function susun(ctx, W, H, src, P, B, gambarLatar = null, opsi = {}) {
  const s = W / B.fw;
  const ox = -B.fx * s, oy = -B.fy * s, dw = src.w * s, dh = src.h * s;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  // 1. latar
  let latar = P.latar;
  if (latar === 'gambar' && !gambarLatar) latar = 'warna';
  if (latar === 'warna') { ctx.fillStyle = P.warna; ctx.fillRect(0, 0, W, H); }
  else if (latar === 'gradasi') {
    const g = P.arah === 'radial'
      ? ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2)
      : ctx.createLinearGradient(0, 0, P.arah === 'mendatar' ? W : 0, P.arah === 'mendatar' ? 0 : H);
    g.addColorStop(0, P.warna); g.addColorStop(1, P.warna2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  } else if (latar === 'blur' && src.kabur) {
    ctx.fillStyle = src.rata || '#888'; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(src.kabur, ox, oy, dw, dh);
  } else if (latar === 'gambar') {
    const gw = gambarLatar.width, gh = gambarLatar.height, k = Math.max(W / gw, H / gh);
    ctx.drawImage(gambarLatar, (W - gw * k) / 2, (H - gh * k) / 2, gw * k, gh * k);
  } else if (latar === 'asli') {
    ctx.fillStyle = src.rata || '#888'; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(src.foto, ox, oy, dw, dh);
  } else if (opsi.latarWajib) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); }

  // 2. bayangan lantai (elips lembut di bawah objek)
  if (P.bayangan === 'lantai' && src.bbox) {
    const bx0 = ox + src.bbox.x0 * s, bx1 = ox + src.bbox.x1 * s, by1 = oy + src.bbox.y1 * s;
    const rx = (bx1 - bx0) * 0.48, ry = Math.max(3, rx * 0.12), cx = (bx0 + bx1) / 2;
    ctx.save();
    ctx.translate(cx, by1 - ry * 0.25); ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    const k = P.bayKuat / 100;
    g.addColorStop(0, `rgba(0,0,0,${0.55 * k})`); g.addColorStop(0.55, `rgba(0,0,0,${0.22 * k})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // 3. lapisan objek (+ garis tepi stiker)
  let objek = src.potongan, lx = ox, ly = oy, lw = dw, lh = dh;
  if (P.stiker && P.stikerTebal > 0) {
    const t = Math.max(1, P.stikerTebal / 100 * Math.max(W, H) * 0.6);
    const lap = kanvas(W, H), x = lap.getContext('2d');
    const sil = kanvas(W, H), xs = sil.getContext('2d');
    xs.drawImage(src.potongan, ox, oy, dw, dh);
    xs.globalCompositeOperation = 'source-in'; xs.fillStyle = P.stikerWarna; xs.fillRect(0, 0, W, H);
    const n = Math.min(48, Math.max(16, Math.round(t * 1.2)));
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; x.drawImage(sil, Math.cos(a) * t, Math.sin(a) * t); }
    for (let i = 0; i < n / 2; i++) { const a = i / (n / 2) * Math.PI * 2; x.drawImage(sil, Math.cos(a) * t * 0.5, Math.sin(a) * t * 0.5); }
    x.drawImage(src.potongan, ox, oy, dw, dh);
    objek = lap; lx = 0; ly = 0; lw = W; lh = H;
  }
  if (P.bayangan === 'jatuh') {
    const k = P.bayKuat / 100, m = Math.max(W, H);
    ctx.shadowColor = `rgba(0,0,0,${0.15 + 0.5 * k})`;
    ctx.shadowBlur = m * (0.01 + 0.03 * k);
    ctx.shadowOffsetX = m * 0.006 * (0.5 + k);
    ctx.shadowOffsetY = m * 0.012 * (0.5 + k);
  }
  ctx.drawImage(objek, lx, ly, lw, lh);
  ctx.restore();
}

// warna rata-rata foto (untuk mengisi bingkai di luar batas foto)
export function warnaRata(sumber) {
  const c = kanvas(8, 8), x = c.getContext('2d', {willReadFrequently: true});
  x.drawImage(sumber, 0, 0, 8, 8);
  const d = x.getImageData(0, 0, 8, 8).data; let r = 0, g = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
  const hx = v => Math.round(v / 64).toString(16).padStart(2, '0');
  return '#' + hx(r) + hx(g) + hx(b);
}
