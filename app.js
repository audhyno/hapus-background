import {siapkanAI, segmentasi, infoAI, MODEL} from './ai.js';
import {siapkan, hitungAlpha, hitungLatar, buatPotongan, batasObjek, hitungBingkai, ukuranKeluaran, buatKabur, susun, warnaRata} from './olah.js';
import {buatZip} from './zip.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];

// ---------- pengaturan (diingat di browser) ----------
const KUNCI = 'hapus-background';
const BAWAAN = {
  latar: 'transparan', warna: '#ffffff', warna2: '#c7d2fe', arah: 'vertikal', blur: 45,
  bayangan: 'tidak', bayKuat: 45, stiker: false, stikerTebal: 3, stikerWarna: '#ffffff',
  bingkai: 'asli', jarak: 8, rasio: 'asli', posisi: 'tengah', ukuran: 0,
  format: 'png', kualitas: 90, kuasUkuran: 40, kuasKeras: 60, tampilTerhapus: true, bersihkan: true,
};
let P;
try { P = {...BAWAAN, ...JSON.parse(localStorage.getItem(KUNCI) || '{}')}; } catch { P = {...BAWAAN}; }
const simpan = () => { try { localStorage.setItem(KUNCI, JSON.stringify(P)); } catch { /* abaikan */ } };

const WARNA = ['#ffffff', '#f3f4f6', '#111827', '#d1121b', '#1f5fbf', '#fde68a', '#bbf7d0', '#fbcfe8', '#c7d2fe', '#fed7aa'];
const GRADASI = [['#e0e7ff', '#a5b4fc'], ['#fef3c7', '#fca5a5'], ['#d1fae5', '#60a5fa'], ['#fce7f3', '#c084fc'], ['#f8fafc', '#cbd5e1'], ['#1e293b', '#0f172a']];
const PRESET = {
  marketplace: {bingkai: 'objek', jarak: 10, rasio: '1:1', posisi: 'tengah', ukuran: 1000, latar: 'warna', warna: '#ffffff', bayangan: 'lantai', bayKuat: 40, stiker: false, format: 'jpg', kualitas: 90},
  stiker: {bingkai: 'objek', jarak: 6, rasio: '1:1', posisi: 'tengah', ukuran: 512, latar: 'transparan', stiker: true, stikerTebal: 3, stikerWarna: '#ffffff', bayangan: 'tidak', format: 'webp', kualitas: 80},
  profil: {bingkai: 'objek', jarak: 14, rasio: '1:1', posisi: 'bawah', ukuran: 1080, latar: 'gradasi', warna: '#e0e7ff', warna2: '#a5b4fc', arah: 'vertikal', bayangan: 'tidak', stiker: false, format: 'jpg', kualitas: 92},
  story: {bingkai: 'objek', jarak: 18, rasio: '9:16', posisi: 'bawah', ukuran: 1920, bayangan: 'tidak', stiker: false, format: 'jpg', kualitas: 90},
  asli: {bingkai: 'asli', rasio: 'asli', ukuran: 0, latar: 'transparan', bayangan: 'tidak', stiker: false, format: 'png'},
};
const NAMA_PRESET = {marketplace: 'Marketplace', stiker: 'Stiker WA', profil: 'Foto profil', story: 'Story'};

// resolusi kerja: HP dengan memori kecil memakai ukuran lebih hemat
const MAKS_SISI = (navigator.deviceMemory && navigator.deviceMemory <= 4) ? 1600 : 2048;
const MAKS_FOTO = 50;
const TEPI_BAWAAN = {geser: 0, lembut: 0.3};

// ---------- status ----------
const S = {
  foto: [], aktif: null, idBaru: 1,
  D: null, alpha: null, potongan: null, cvFoto: null, cvPotongan: null, bbox: null, kabur: null, rata: '#888',
  tab: 'rapikan', alat: 'geser', lihat: {z: 1, x: 0, y: 0}, banding: false,
  gambarLatar: null, jalan: false, waktuAI: [], aiGagal: null, unduhAI: null,
};

// ---------- utilitas ----------
let tToast;
function toast(t, ms = 2600) {
  const el = $('#toast'); el.textContent = t; el.classList.add('tampil');
  clearTimeout(tToast); tToast = setTimeout(() => el.classList.remove('tampil'), ms);
}
function proses(judul, ket = '') { $('#proses').hidden = false; $('#prosesJudul').textContent = judul; $('#prosesKet').textContent = ket; }
const selesaiProses = () => { $('#proses').hidden = true; };
const tunggu = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
function kanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
const mb = b => (b / 1048576).toLocaleString('id-ID', {maximumFractionDigits: 1});
function ukuranFile(b) { return b < 1024 * 1024 ? Math.round(b / 1024) + ' KB' : mb(b) + ' MB'; }
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
function unduhBlob(blob, nama) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nama;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 8000);
}
const dasarNama = n => (n.replace(/\.[^.]+$/, '').replace(/[^\w\-]+/g, '-').replace(/^-+|-+$/g, '') || 'foto').slice(0, 60);

// ---------- baca foto ----------
async function dekode(file) {
  try { return await createImageBitmap(file, {imageOrientation: 'from-image'}); } catch { /* coba cara lain */ }
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = url; await im.decode(); return im;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 2000); }
}
async function fotoKerja(it) {
  const bmp = await dekode(it.file);
  const ow = bmp.width || bmp.naturalWidth, oh = bmp.height || bmp.naturalHeight;
  if (!ow || !oh) throw new Error('Foto tidak bisa dibaca.');
  const s = Math.min(1, MAKS_SISI / Math.max(ow, oh));
  const w = Math.max(1, Math.round(ow * s)), h = Math.max(1, Math.round(oh * s));
  const c = kanvas(w, h), x = c.getContext('2d', {willReadFrequently: true});
  x.imageSmoothingQuality = 'high';
  x.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  Object.assign(it, {w, h, asliW: ow, asliH: oh});
  return c;
}

function tambahFoto(files) {
  const gambar = [...files].filter(f => f && (f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(f.name || '')));
  if (!gambar.length) { toast('Pilih file gambar (JPG, PNG, WebP).'); return; }
  const sisa = MAKS_FOTO - S.foto.length;
  if (sisa <= 0) { toast(`Maksimal ${MAKS_FOTO} foto sekaligus. Hapus sebagian dulu.`); return; }
  if (gambar.length > sisa) toast(`Hanya ${sisa} foto pertama yang ditambahkan (maks. ${MAKS_FOTO}).`, 3500);
  const baru = gambar.slice(0, sisa).map(file => ({
    id: S.idBaru++, nama: file.name || 'tempelan.png', file, w: 0, h: 0, masker: null, kuas: null,
    tepi: {...TEPI_BAWAAN}, status: 'antri', galat: '', thumb: '', riwayat: [], maju: [],
  }));
  S.foto.push(...baru);
  tampilEditor();
  if (!S.aktif || S.aktif.status === 'gagal') pilihFoto(baru[0]);
  renderStrip();
  buatThumbAsli(baru);
  jalankanAntrian();
}

async function buatThumbAsli(list) {
  for (const it of list) {
    if (it.thumb) continue;
    try {
      const bmp = await dekode(it.file);
      const ow = bmp.width || bmp.naturalWidth, oh = bmp.height || bmp.naturalHeight, s = 136 / Math.max(ow, oh);
      const c = kanvas(ow * s, oh * s); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
      if (!it.thumb) it.thumb = c.toDataURL('image/jpeg', 0.8);
      renderStrip();
    } catch { /* biarkan tanpa gambar kecil */ }
  }
}
function buatThumbHasil(it, cv) {
  const s = 136 / Math.max(it.w, it.h), tw = Math.max(1, Math.round(it.w * s)), th = Math.max(1, Math.round(it.h * s));
  const c = kanvas(tw, th), x = c.getContext('2d');
  x.drawImage(cv, 0, 0, tw, th);
  const id = x.getImageData(0, 0, tw, th), d = id.data;
  for (let y = 0; y < th; y++) for (let xx = 0; xx < tw; xx++) {
    const sx = Math.min(it.w - 1, Math.floor((xx + 0.5) / s)), sy = Math.min(it.h - 1, Math.floor((y + 0.5) / s));
    d[(y * tw + xx) * 4 + 3] = it.masker[sy * it.w + sx];
  }
  x.putImageData(id, 0, 0);
  it.thumb = c.toDataURL('image/png');
}

// ---------- AI & antrian ----------
async function pastikanAI() {
  if (infoAI().siap) return;
  S.unduhAI = {rasio: 0, byte: 0, total: MODEL.byte, tahap: 'unduh'};
  renderStatus();
  try {
    await siapkanAI((rasio, byte, total, tahap) => {
      S.unduhAI = {rasio, byte, total, tahap: tahap || 'unduh'};
      renderStatus();
    });
  } finally { S.unduhAI = null; }
}

async function jalankanAntrian() {
  if (S.jalan) return;
  S.jalan = true; S.aiGagal = null;
  try {
    await pastikanAI();
    for (;;) {
      const it = S.foto.find(f => f.status === 'antri');
      if (!it) break;
      it.status = 'proses'; it.mulai = performance.now();
      renderStrip(); renderStatus();
      try {
        const cv = await fotoKerja(it);
        it.masker = await segmentasi(cv, it.w, it.h);
        S.waktuAI.push(performance.now() - it.mulai);
        buatThumbHasil(it, cv);
        it.status = 'siap';
        if (S.aktif === it) await bukaEditor(it, cv);
      } catch (e) {
        console.error(e);
        it.status = 'gagal'; it.galat = e?.message || String(e);
        if (S.aktif === it) renderStatus();
      }
      renderStrip();
    }
  } catch (e) {
    console.error(e);
    S.aiGagal = e?.message || String(e);
    renderStatus();
  } finally {
    S.jalan = false;
    renderStrip(); renderUnduh();
  }
}

// ---------- editor ----------
async function pilihFoto(it) {
  if (S.aktif === it && S.D) return;
  S.aktif = it; S.D = null; S.cvFoto = null; S.kabur = null; S.lihat = {z: 1, x: 0, y: 0};
  renderStrip(); renderPanelFoto();
  if (it.status === 'siap') await bukaEditor(it);
  else {
    renderStatus(); render();
    try { if (S.aktif === it && it.status !== 'gagal') { S.cvFoto = await fotoKerja(it); render(); } } catch { /* ditampilkan oleh status */ }
  }
}

async function bukaEditor(it, cv) {
  cv ||= await fotoKerja(it);
  if (S.aktif !== it) return;
  S.cvFoto = cv;
  const img = cv.getContext('2d', {willReadFrequently: true}).getImageData(0, 0, it.w, it.h);
  S.D = siapkan(img, it.masker);
  S.alpha = new Float32Array(it.w * it.h);
  S.potongan = null; S.kabur = null; S.rata = warnaRata(cv);
  hitungUlang();
  renderStatus(); renderPanelFoto(); render();
}

function hitungUlang() {
  const it = S.aktif, D = S.D;
  if (!D) return;
  hitungAlpha(D, it.tepi.geser, it.tepi.lembut, it.kuas, S.alpha);
  hitungLatar(D, S.alpha);
  if (!S.potongan || S.potongan.width !== D.w || S.potongan.height !== D.h) S.potongan = new ImageData(D.w, D.h);
  buatPotongan(D, S.alpha, P.bersihkan, S.potongan);
  if (!S.cvPotongan || S.cvPotongan.width !== D.w || S.cvPotongan.height !== D.h) S.cvPotongan = kanvas(D.w, D.h);
  S.cvPotongan.getContext('2d').putImageData(S.potongan, 0, 0);
  S.bbox = batasObjek(S.alpha, D.w, D.h);
}
const hitungUlangNanti = debounce(() => { hitungUlang(); render(); }, 70);

function sumberAktif() {
  const it = S.aktif;
  let kabur = null;
  if (P.latar === 'blur') {
    if (!S.kabur || S.kabur.kuat !== P.blur) S.kabur = {kuat: P.blur, cv: buatKabur(S.cvFoto, it.w, it.h, P.blur)};
    kabur = S.kabur.cv;
  }
  return {w: it.w, h: it.h, foto: S.cvFoto, potongan: S.cvPotongan, bbox: S.bbox, kabur, rata: S.rata};
}

// ---------- gambar panggung ----------
const cv = $('#cv'), panggung = $('#panggung');
let pola = null, kursor = null;
function polaCatur(ctx) {
  if (pola) return pola;
  const t = Math.round(9 * (devicePixelRatio || 1)), c = kanvas(t * 2, t * 2), x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, t * 2, t * 2);
  x.fillStyle = '#e6e8f0'; x.fillRect(0, 0, t, t); x.fillRect(t, t, t, t);
  return (pola = ctx.createPattern(c, 'repeat'));
}
function ukurPanggung() {
  const r = panggung.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1);
  const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  return {W, H, dpr};
}
// transformasi tampilan mode rapikan: koordinat kerja -> piksel kanvas
function transform() {
  const {W, H, dpr} = ukurPanggung(), it = S.aktif;
  const f = Math.min(W / it.w, H / it.h) * 0.94, s = f * S.lihat.z;
  return {s, tx: (W - it.w * s) / 2 + S.lihat.x * dpr, ty: (H - it.h * s) / 2 + S.lihat.y * dpr, dpr, W, H};
}

let antriRender = false;
function render() {
  if (antriRender) return;
  antriRender = true;
  requestAnimationFrame(() => { antriRender = false; gambar(); });
}
function gambar() {
  if ($('#vEditor').hidden) return;
  const {W, H} = ukurPanggung(), ctx = cv.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#dfe2ec'; ctx.fillRect(0, 0, W, H);
  const it = S.aktif;
  $('#labelInfo').hidden = true; $('#labelZoom').hidden = true;
  if (!it || !S.cvFoto) return;
  const modeRapikan = S.tab === 'rapikan' || !S.D;
  if (modeRapikan) {
    const T = transform();
    ctx.save();
    ctx.imageSmoothingQuality = 'high';
    const x = T.tx, y = T.ty, w = it.w * T.s, h = it.h * T.s;
    ctx.fillStyle = polaCatur(ctx); ctx.fillRect(x, y, w, h);
    if (!S.D || S.banding) ctx.drawImage(S.cvFoto, x, y, w, h);
    else {
      if (P.tampilTerhapus) { ctx.globalAlpha = 0.22; ctx.drawImage(S.cvFoto, x, y, w, h); ctx.globalAlpha = 1; }
      ctx.drawImage(S.cvPotongan, x, y, w, h);
    }
    if (!S.D) { ctx.fillStyle = 'rgba(223,226,236,.35)'; ctx.fillRect(x, y, w, h); }
    ctx.restore();
    if (S.D && kursor && S.alat !== 'geser' && !S.banding) {
      const r = P.kuasUkuran / 2 * T.dpr;
      ctx.save();
      ctx.lineWidth = 1.5 * T.dpr;
      ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.beginPath(); ctx.arc(kursor.x, kursor.y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = S.alat === 'hapus' ? '#ff5a5a' : '#3ddc84'; ctx.setLineDash([4 * T.dpr, 4 * T.dpr]);
      ctx.beginPath(); ctx.arc(kursor.x, kursor.y, r - 1.5 * T.dpr, 0, Math.PI * 2); ctx.stroke();
      if (P.kuasKeras < 100) {
        ctx.setLineDash([]); ctx.strokeStyle = 'rgba(255,255,255,.55)';
        ctx.beginPath(); ctx.arc(kursor.x, kursor.y, Math.max(1, r * P.kuasKeras / 100), 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }
    if (S.D) {
      $('#labelZoom').hidden = false; $('#labelZoom').textContent = Math.round(T.s / T.dpr * 100 * (it.asliW ? it.w / it.asliW : 1)) + '%';
    }
    return;
  }
  // mode hasil: susunan akhir sesuai pengaturan
  const B = hitungBingkai(it.w, it.h, S.bbox, P), {W: oW, H: oH} = ukuranKeluaran(B, P);
  const k = Math.min(W * 0.94 / oW, H * 0.94 / oH), pw = Math.max(1, Math.round(oW * k)), ph = Math.max(1, Math.round(oH * k));
  const px = Math.round((W - pw) / 2), py = Math.round((H - ph) / 2);
  const tmp = kanvasPratinjau(pw, ph), tx = tmp.getContext('2d');
  if (S.banding) {
    const s = pw / B.fw;
    tx.clearRect(0, 0, pw, ph); tx.fillStyle = S.rata; tx.fillRect(0, 0, pw, ph);
    tx.drawImage(S.cvFoto, -B.fx * s, -B.fy * s, it.w * s, it.h * s);
  } else susun(tx, pw, ph, sumberAktif(), P, B, S.gambarLatar, {latarWajib: P.format === 'jpg'});
  ctx.save();
  ctx.shadowColor = 'rgba(21,26,53,.25)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
  ctx.fillStyle = polaCatur(ctx); ctx.fillRect(px, py, pw, ph);
  ctx.restore();
  ctx.drawImage(tmp, px, py);
  $('#labelInfo').hidden = false;
  $('#labelInfo').textContent = `${oW} × ${oH} px · ${P.format.toUpperCase()}`;
}
let cvPra = null;
function kanvasPratinjau(w, h) {
  if (!cvPra) cvPra = kanvas(w, h);
  if (cvPra.width !== w || cvPra.height !== h) { cvPra.width = w; cvPra.height = h; }
  return cvPra;
}
new ResizeObserver(() => render()).observe(panggung);

// ---------- status di panggung ----------
function renderStatus() {
  const el = $('#statusAI'), it = S.aktif, bar = $('#saBar'), aksi = $('#saAksi');
  let judul = '', ket = '', rasio = null, tampil = true;
  aksi.hidden = true; aksi.innerHTML = '';
  if (S.aiGagal && (!it || it.status === 'antri' || it.status === 'proses')) {
    judul = 'Model AI gagal dimuat';
    ket = /fetch|network|Failed/i.test(S.aiGagal) ? 'Periksa koneksi internet, lalu coba lagi. Setelah berhasil sekali, berikutnya bisa offline.' : S.aiGagal;
    aksi.hidden = false;
    const b = document.createElement('button'); b.className = 'btn kecil utama'; b.type = 'button'; b.textContent = 'Coba lagi';
    b.onclick = () => { S.aiGagal = null; jalankanAntrian(); };
    aksi.append(b);
  } else if (S.unduhAI && it && it.status !== 'siap') {
    const u = S.unduhAI;
    if (u.tahap === 'memuat') { judul = 'Menyiapkan AI…'; ket = 'Sebentar lagi selesai.'; }
    else {
      judul = `Mengunduh model AI… ${Math.round(u.rasio * 100)}%`;
      ket = `${mb(u.byte)} / ${mb(u.total)} MB · hanya sekali, berikutnya langsung dari penyimpanan browser`;
      rasio = u.rasio;
    }
  } else if (it && it.status === 'proses') {
    const rata = S.waktuAI.length ? S.waktuAI.slice(-5).reduce((a, b) => a + b, 0) / Math.min(5, S.waktuAI.length) : 0;
    judul = 'Memisahkan objek dari latar…';
    ket = rata ? `Biasanya ±${Math.max(1, Math.round(rata / 1000))} detik per foto di perangkat ini.` : 'Foto pertama sedikit lebih lama.';
  } else if (it && it.status === 'antri') {
    judul = 'Menunggu giliran…';
    const urut = S.foto.filter(f => f.status === 'antri').indexOf(it) + 1;
    ket = urut > 0 ? `Antrean ke-${urut}.` : '';
  } else if (it && it.status === 'gagal') {
    judul = 'Foto ini gagal diproses';
    ket = it.galat || 'Format foto mungkin tidak didukung browser ini.';
    aksi.hidden = false;
    const b = document.createElement('button'); b.className = 'btn kecil'; b.type = 'button'; b.textContent = 'Coba proses lagi';
    b.onclick = () => { it.status = 'antri'; it.galat = ''; renderStrip(); renderStatus(); jalankanAntrian(); };
    aksi.append(b);
  } else tampil = false;
  el.hidden = !tampil;
  if (!tampil) return;
  $('#saJudul').textContent = judul; $('#saKet').textContent = ket;
  bar.hidden = !!aksi.innerHTML;
  bar.classList.toggle('muter', rasio === null);
  bar.querySelector('i').style.width = rasio === null ? '' : Math.round(rasio * 100) + '%';
}
setInterval(() => { if (S.aktif?.status === 'proses') renderStatus(); }, 1000);

// ---------- strip foto ----------
function renderStrip() {
  const el = $('#strip');
  el.textContent = '';
  for (const it of S.foto) {
    const b = document.createElement('div');
    b.className = 't'; b.tabIndex = 0; b.setAttribute('role', 'button');
    b.setAttribute('aria-current', String(it === S.aktif));
    b.setAttribute('aria-label', `${it.nama}, ${{antri: 'menunggu', proses: 'diproses', siap: 'selesai', gagal: 'gagal'}[it.status]}`);
    if (it.thumb) { const im = document.createElement('img'); im.src = it.thumb; im.alt = ''; b.append(im); }
    if (it.status !== 'siap') {
      const st = document.createElement('span');
      st.className = 'st' + (it.status === 'gagal' ? ' gagal' : '');
      st.textContent = {antri: 'antre', proses: 'proses…', gagal: 'gagal'}[it.status];
      b.append(st);
    }
    const x = document.createElement('button');
    x.className = 'x'; x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'Hapus foto ' + it.nama);
    x.onclick = e => { e.stopPropagation(); hapusFoto(it); };
    b.append(x);
    b.onclick = () => pilihFoto(it);
    b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pilihFoto(it); } };
    el.append(b);
  }
  const t = document.createElement('button');
  t.className = 'tambah'; t.type = 'button'; t.setAttribute('aria-label', 'Tambah foto'); t.title = 'Tambah foto';
  t.innerHTML = '<svg class="i" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
  t.onclick = () => $('#inFile').click();
  el.append(t);
  const siap = S.foto.filter(f => f.status === 'siap').length, gagal = S.foto.filter(f => f.status === 'gagal').length;
  $('#ringkasAntrian').textContent = S.foto.length > 1 || siap < S.foto.length
    ? `${siap} dari ${S.foto.length} foto selesai${gagal ? ` · ${gagal} gagal` : ''}` : '';
  renderUnduh();
}

function hapusFoto(it) {
  if (it.status === 'proses') { toast('Tunggu foto ini selesai diproses dulu.'); return; }
  if (it.riwayat.length && !confirm(`Hapus "${it.nama}" beserta hasil rapikannya?`)) return;
  const i = S.foto.indexOf(it);
  S.foto.splice(i, 1);
  if (!S.foto.length) { mulaiBaru(true); return; }
  if (S.aktif === it) { S.aktif = null; pilihFoto(S.foto[Math.min(i, S.foto.length - 1)]); }
  renderStrip();
}

function mulaiBaru(tanpaTanya = false) {
  if (!tanpaTanya && S.foto.some(f => f.riwayat.length) && !confirm('Mulai baru? Semua foto dan hasil rapikan akan dihapus dari halaman ini.')) return;
  if (S.foto.some(f => f.status === 'proses')) {
    // foto yang sedang diproses dibiarkan selesai, tapi tidak dipakai lagi
    S.foto.forEach(f => { if (f.status === 'antri') f.status = 'batal'; });
  }
  S.foto = []; S.aktif = null; S.D = null; S.cvFoto = null; S.cvPotongan = null; S.potongan = null;
  $('#vEditor').hidden = true; $('#vAwal').hidden = false; $('#bMulaiBaru').hidden = true;
  scrollTo(0, 0);
}

function tampilEditor() {
  if (!$('#vEditor').hidden) return;
  $('#vAwal').hidden = true; $('#vEditor').hidden = false; $('#bMulaiBaru').hidden = false;
  scrollTo(0, 0);
  render();
}

// ---------- tab & panel ----------
function pilihTab(t) {
  S.tab = t;
  for (const b of $$('.tab button')) b.setAttribute('aria-selected', String(b.dataset.tab === t));
  for (const p of $$('[data-panel]')) p.hidden = p.dataset.panel !== t;
  $('#alatRapikan').hidden = t !== 'rapikan';
  for (const id of ['#bZoomKeluar', '#bZoomMasuk', '#bPas']) $(id).hidden = t !== 'rapikan';
  aturKursorPanggung();
  renderPetunjuk();
  if (t === 'unduh') renderUnduh();
  render();
}
function renderPetunjuk() {
  const sentuh = matchMedia('(pointer:coarse)').matches;
  $('#petunjuk').textContent = S.tab !== 'rapikan'
    ? 'Pratinjau hasil akhir. Tahan "asli" untuk membandingkan.'
    : S.alat === 'geser'
      ? (sentuh ? 'Geser dengan 1 jari · cubit untuk zoom' : 'Seret untuk menggeser · scroll untuk zoom · E = hapus, R = kembalikan')
      : (sentuh ? 'Usap untuk ' + (S.alat === 'hapus' ? 'menghapus' : 'mengembalikan') + ' · 2 jari untuk geser/zoom' : 'Usap untuk ' + (S.alat === 'hapus' ? 'menghapus' : 'mengembalikan') + ' · [ ] ubah besar kuas · tahan Spasi untuk geser');
}
function pilihAlat(a) {
  S.alat = a;
  for (const b of $$('[data-alat]')) b.setAttribute('aria-pressed', String(b.dataset.alat === a));
  aturKursorPanggung(); renderPetunjuk(); render();
}
function aturKursorPanggung() {
  const kuas = S.tab === 'rapikan' && S.alat !== 'geser' && !spasi;
  panggung.classList.toggle('kuas', kuas);
  panggung.classList.toggle('geser', S.tab === 'rapikan' && !kuas);
}

function setPressed(sel, v) { for (const b of $$(sel + ' [data-v]')) b.setAttribute('aria-pressed', String(b.dataset.v === String(v))); }
function setSlider(id, v, teks) { $('#s' + id).value = v; $('#o' + id).textContent = teks ?? v; }

function renderPanel() {
  // rapikan (global)
  setSlider('Kuas', P.kuasUkuran, P.kuasUkuran + ' px');
  setSlider('Keras', P.kuasKeras, P.kuasKeras + '%');
  $('#cTerhapus').checked = P.tampilTerhapus;
  $('#cBersih').checked = P.bersihkan;
  // latar
  setPressed('#pilihLatar', P.latar);
  $('#opsiWarna').hidden = P.latar !== 'warna';
  $('#opsiGradasi').hidden = P.latar !== 'gradasi';
  $('#opsiBlur').hidden = P.latar !== 'blur';
  $('#opsiGambar').hidden = P.latar !== 'gambar';
  for (const b of $$('#paletWarna .sw')) b.setAttribute('aria-pressed', String(b.dataset.w === P.warna.toLowerCase()));
  for (const b of $$('#paletGradasi .sw')) b.setAttribute('aria-pressed', String(b.dataset.g === (P.warna + ',' + P.warna2).toLowerCase()));
  $('#inWarna').value = P.warna; $('#inG1').value = P.warna; $('#inG2').value = P.warna2;
  setPressed('#pilihArah', P.arah);
  setSlider('Blur', P.blur);
  $('#namaGambar').textContent = S.gambarLatar ? S.gambarLatar.nama : (P.latar === 'gambar' ? 'Belum ada gambar (sementara memakai warna).' : '');
  setPressed('#pilihBayangan', P.bayangan);
  $('#barisBay').hidden = P.bayangan === 'tidak';
  setSlider('Bay', P.bayKuat, P.bayKuat + '%');
  $('#cStiker').checked = P.stiker; $('#opsiStiker').hidden = !P.stiker;
  setSlider('Stiker', P.stikerTebal); $('#inStiker').value = P.stikerWarna;
  // ukuran
  setPressed('#pilihBingkai', P.bingkai);
  $('#barisJarak').hidden = P.bingkai !== 'objek';
  setSlider('Jarak', P.jarak, P.jarak + '%');
  setPressed('#pilihRasio', P.rasio);
  $('#barisPosisi').hidden = !(P.bingkai === 'objek' && P.rasio !== 'asli');
  setPressed('#pilihPosisi', P.posisi);
  $('#pilihUkuran').value = String(P.ukuran);
  // unduh
  setPressed('#pilihFormat', P.format);
  $('#barisKualitas').hidden = P.format === 'png';
  setSlider('Kualitas', P.kualitas, P.kualitas + '%');
  const ket = $('#ketFormat');
  ket.hidden = !(P.format === 'jpg' && (P.latar === 'transparan'));
  ket.textContent = 'JPG tidak mendukung transparan, jadi latarnya diisi putih. Pakai PNG/WebP untuk latar transparan.';
  renderInfoUkuran();
}
function renderPanelFoto() {
  const it = S.aktif;
  const t = it ? it.tepi : TEPI_BAWAAN;
  setSlider('Geser', t.geser, (t.geser > 0 ? '+' : '') + Math.round(t.geser * 100));
  setSlider('Lembut', t.lembut, Math.round(t.lembut * 100) + '%');
  const ada = !!(it && S.D);
  for (const id of ['#sGeser', '#sLembut', '#bResetFoto']) $(id).disabled = !ada;
  $('#bUndo').disabled = !(it && it.riwayat.length);
  $('#bRedo').disabled = !(it && it.maju.length);
}
function renderInfoUkuran() {
  const it = S.aktif, el = $('#infoUkuran');
  if (!it || !S.D) { el.textContent = ''; return; }
  const B = hitungBingkai(it.w, it.h, S.bbox, P), {W, H} = ukuranKeluaran(B, P);
  const asli = it.asliW > it.w ? ` Foto asli ${it.asliW} × ${it.asliH} px diproses pada ${it.w} × ${it.h} px.` : '';
  const besar = ukuranKeluaran(B, {...P, ukuran: 0});
  const naik = P.ukuran && Math.max(W, H) > Math.max(besar.W, besar.H) * 1.05 ? ' Diperbesar dari resolusi kerja, bisa sedikit kurang tajam.' : '';
  el.textContent = `Hasil foto ini: ${W} × ${H} px.${asli}${naik}`;
}
function renderUnduh() {
  const siap = S.foto.filter(f => f.status === 'siap').length, total = S.foto.length;
  $('#bUnduh').disabled = !(S.aktif && S.D);
  $('#bSalin').disabled = !(S.aktif && S.D);
  $('#bBagikan').hidden = !navigator.canShare;
  $('#bBagikan').disabled = !(S.aktif && S.D);
  $('#bUnduhSemua').hidden = total < 2;
  $('#bUnduhSemua').disabled = siap < 1;
  $('#tUnduhSemua').textContent = siap < total ? `Unduh ${siap} yang selesai (ZIP)` : `Unduh semua ${total} foto (ZIP)`;
  $('#infoUnduh').textContent = total > 1 ? 'Pengaturan latar, ukuran, dan format berlaku untuk semua foto. Hasil kuas dan tepi mengikuti masing-masing foto.' : '';
}

function ubah(perubahan, opsi = {}) {
  Object.assign(P, perubahan);
  simpan(); renderPanel();
  if (opsi.hitung) hitungUlangNanti(); else render();
}

// ---------- kuas ----------
const G = {aktif: false, base: null, f: null, rect: null, akhir: null, target: 0};
function mulaiGores(p) {
  const it = S.aktif, n = it.w * it.h;
  it.kuas ||= new Int8Array(n);
  G.aktif = true;
  G.base = it.kuas.slice();
  if (!G.f || G.f.length !== n) G.f = new Uint8Array(n); else G.f.fill(0);
  G.rect = [it.w, it.h, 0, 0];
  G.target = S.alat === 'hapus' ? -127 : 127;
  G.akhir = p;
  cap(p.x, p.y);
}
function lanjutGores(p) {
  const T = transform(), r = P.kuasUkuran / 2 * T.dpr / T.s;
  const dx = p.x - G.akhir.x, dy = p.y - G.akhir.y, jarak = Math.hypot(dx, dy), lang = Math.max(0.6, r * 0.25);
  const n = Math.max(1, Math.ceil(jarak / lang));
  for (let i = 1; i <= n; i++) cap(G.akhir.x + dx * i / n, G.akhir.y + dy * i / n, true);
  G.akhir = p;
  perbaruiArea();
}
let areaKotor = null;
function cap(cx, cy, tunda = false) {
  const it = S.aktif, T = transform(), r = P.kuasUkuran / 2 * T.dpr / T.s, keras = P.kuasKeras / 100;
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(it.w, Math.ceil(cx + r + 1));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(it.h, Math.ceil(cy + r + 1));
  if (x0 >= x1 || y0 >= y1) return;
  const dalam = r * keras, lebar = Math.max(0.5, r - dalam), kuas = it.kuas, base = G.base, F = G.f, tg = G.target;
  for (let y = y0; y < y1; y++) {
    for (let x = x0, i = y * it.w + x0; x < x1; x++, i++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d > r) continue;
      let f = d <= dalam ? 1 : 1 - (d - dalam) / lebar;
      f = f * f * (3 - 2 * f);
      const v = Math.round(f * 255);
      if (v <= F[i]) continue;
      F[i] = v;
      kuas[i] = Math.round(base[i] + (tg - base[i]) * v / 255);
    }
  }
  const R = G.rect;
  R[0] = Math.min(R[0], x0); R[1] = Math.min(R[1], y0); R[2] = Math.max(R[2], x1); R[3] = Math.max(R[3], y1);
  areaKotor = areaKotor ? [Math.min(areaKotor[0], x0), Math.min(areaKotor[1], y0), Math.max(areaKotor[2], x1), Math.max(areaKotor[3], y1)] : [x0, y0, x1, y1];
  if (!tunda) perbaruiArea();
}
function perbaruiArea() {
  if (!areaKotor) return;
  const it = S.aktif, [x0, y0, x1, y1] = areaKotor;
  areaKotor = null;
  hitungAlpha(S.D, it.tepi.geser, it.tepi.lembut, it.kuas, S.alpha, [x0, y0, x1, y1]);
  buatPotongan(S.D, S.alpha, P.bersihkan, S.potongan, [x0, y0, x1, y1]);
  S.cvPotongan.getContext('2d').putImageData(S.potongan, 0, 0, x0, y0, x1 - x0, y1 - y0);
  render();
}
function akhiriGores(batal = false) {
  if (!G.aktif) return;
  G.aktif = false;
  const it = S.aktif, [x0, y0, x1, y1] = G.rect;
  if (batal || x1 <= x0) {
    it.kuas.set(G.base); G.base = null; hitungUlang(); render(); return;
  }
  const potong = src => { const w = x1 - x0, out = new Int8Array(w * (y1 - y0)); for (let y = y0; y < y1; y++) out.set(src.subarray(y * it.w + x0, y * it.w + x1), (y - y0) * w); return out; };
  it.riwayat.push({rect: [x0, y0, x1, y1], sebelum: potong(G.base), sesudah: potong(it.kuas)});
  if (it.riwayat.length > 40) it.riwayat.shift();
  it.maju = [];
  G.base = null;
  renderPanelFoto();
  setTimeout(() => { if (S.aktif === it && S.D) { hitungUlang(); render(); } }, 30);
}
function terapkanRiwayat(e, arah) {
  const it = S.aktif, [x0, y0, x1, y1] = e.rect, w = x1 - x0, data = arah < 0 ? e.sebelum : e.sesudah;
  for (let y = y0; y < y1; y++) it.kuas.set(data.subarray((y - y0) * w, (y - y0 + 1) * w), y * it.w + x0);
}
function undo() {
  const it = S.aktif;
  if (!it || !it.riwayat.length || !S.D) return;
  const e = it.riwayat.pop(); terapkanRiwayat(e, -1); it.maju.push(e);
  hitungUlang(); renderPanelFoto(); render();
}
function redo() {
  const it = S.aktif;
  if (!it || !it.maju.length || !S.D) return;
  const e = it.maju.pop(); terapkanRiwayat(e, 1); it.riwayat.push(e);
  hitungUlang(); renderPanelFoto(); render();
}

// ---------- interaksi panggung ----------
const jari = new Map();
let geserAwal = null, cubitAwal = null, spasi = false;
function keKerja(e) {
  const r = cv.getBoundingClientRect(), T = transform();
  return {x: ((e.clientX - r.left) * T.dpr - T.tx) / T.s, y: ((e.clientY - r.top) * T.dpr - T.ty) / T.s};
}
function zoomDi(faktor, clientX, clientY) {
  const r = cv.getBoundingClientRect(), T = transform();
  const z0 = S.lihat.z, z1 = Math.min(24, Math.max(0.3, z0 * faktor));
  // titik di bawah kursor tetap di tempat
  const mx = (clientX - r.left), my = (clientY - r.top);
  const cx = r.width / 2 + S.lihat.x, cy = r.height / 2 + S.lihat.y;
  S.lihat.x += (mx - cx) * (1 - z1 / z0);
  S.lihat.y += (my - cy) * (1 - z1 / z0);
  S.lihat.z = z1;
  void T;
  render();
}
panggung.addEventListener('pointerdown', e => {
  if (S.tab !== 'rapikan' || !S.aktif || !S.cvFoto) return;
  try { panggung.setPointerCapture(e.pointerId); } catch { /* pointer sintetis */ }
  jari.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (jari.size === 2) {
    if (G.aktif) akhiriGores(true);
    const [a, b] = [...jari.values()];
    cubitAwal = {jarak: Math.hypot(a.x - b.x, a.y - b.y), z: S.lihat.z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, lx: S.lihat.x, ly: S.lihat.y};
    geserAwal = null;
    return;
  }
  if (jari.size > 2) return;
  const kuas = S.alat !== 'geser' && !spasi && e.button === 0 && S.D;
  if (kuas) mulaiGores(keKerja(e));
  else { geserAwal = {x: e.clientX, y: e.clientY, lx: S.lihat.x, ly: S.lihat.y}; panggung.classList.add('tarik'); }
});
panggung.addEventListener('pointermove', e => {
  if (S.tab !== 'rapikan') return;
  const r = cv.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1);
  if (e.pointerType !== 'touch') { kursor = {x: (e.clientX - r.left) * dpr, y: (e.clientY - r.top) * dpr}; render(); }
  if (!jari.has(e.pointerId)) return;
  jari.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (cubitAwal && jari.size >= 2) {
    const [a, b] = [...jari.values()];
    const jarak = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const z1 = Math.min(24, Math.max(0.3, cubitAwal.z * jarak / Math.max(1, cubitAwal.jarak)));
    const k = z1 / cubitAwal.z, cx = r.width / 2, cy = r.height / 2;
    // titik tengah cubitan mengikuti jari
    S.lihat.z = z1;
    S.lihat.x = mx - r.left - cx - (cubitAwal.mx - r.left - cx - cubitAwal.lx) * k;
    S.lihat.y = my - r.top - cy - (cubitAwal.my - r.top - cy - cubitAwal.ly) * k;
    render();
    return;
  }
  if (G.aktif) { if (e.pointerType === 'touch') kursor = {x: (e.clientX - r.left) * dpr, y: (e.clientY - r.top) * dpr}; lanjutGores(keKerja(e)); return; }
  if (geserAwal) { S.lihat.x = geserAwal.lx + e.clientX - geserAwal.x; S.lihat.y = geserAwal.ly + e.clientY - geserAwal.y; render(); }
});
function lepas(e) {
  jari.delete(e.pointerId);
  if (jari.size < 2) cubitAwal = null;
  if (!jari.size) {
    if (G.aktif) akhiriGores();
    geserAwal = null; panggung.classList.remove('tarik');
    if (e.pointerType === 'touch') { kursor = null; render(); }
  }
}
panggung.addEventListener('pointerup', lepas);
panggung.addEventListener('pointercancel', e => { if (G.aktif) akhiriGores(true); lepas(e); });
panggung.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') { kursor = null; render(); } });
panggung.addEventListener('wheel', e => {
  if (S.tab !== 'rapikan' || !S.cvFoto) return;
  e.preventDefault();
  if (e.ctrlKey || !e.shiftKey) zoomDi(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX, e.clientY);
}, {passive: false});

// ---------- unduh ----------
async function sumberUntuk(it) {
  if (it === S.aktif && S.D) return sumberAktif();
  const c = await fotoKerja(it);
  const img = c.getContext('2d', {willReadFrequently: true}).getImageData(0, 0, it.w, it.h);
  const D = siapkan(img, it.masker);
  const alpha = hitungAlpha(D, it.tepi.geser, it.tepi.lembut, it.kuas);
  hitungLatar(D, alpha);
  const pot = buatPotongan(D, alpha, P.bersihkan), cp = kanvas(it.w, it.h);
  cp.getContext('2d').putImageData(pot, 0, 0);
  return {w: it.w, h: it.h, foto: c, potongan: cp, bbox: batasObjek(alpha, it.w, it.h),
    kabur: P.latar === 'blur' ? buatKabur(c, it.w, it.h, P.blur) : null, rata: warnaRata(c)};
}
async function hasilBlob(it) {
  const src = await sumberUntuk(it);
  const B = hitungBingkai(src.w, src.h, src.bbox, P), {W, H} = ukuranKeluaran(B, P);
  const c = kanvas(W, H);
  susun(c.getContext('2d'), W, H, src, P, B, S.gambarLatar, {latarWajib: P.format === 'jpg'});
  const tipe = {png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp'}[P.format];
  const blob = await new Promise((ok, gagal) => c.toBlob(b => b ? ok(b) : gagal(new Error('Gagal membuat file gambar.')), tipe, P.kualitas / 100));
  const ext = {'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp'}[blob.type] || 'png';
  c.width = c.height = 1;
  return {blob, nama: `${dasarNama(it.nama)}-tanpa-latar.${ext}`, W, H, beda: blob.type !== tipe};
}
async function unduhIni() {
  const it = S.aktif;
  if (!it || !S.D) return;
  proses('Menyiapkan file…');
  try {
    await tunggu();
    const r = await hasilBlob(it);
    unduhBlob(r.blob, r.nama);
    toast(r.beda ? `Browser ini tidak bisa membuat ${P.format.toUpperCase()}, jadi disimpan sebagai PNG.` : `Tersimpan: ${r.nama} (${ukuranFile(r.blob.size)})`, 3500);
  } catch (e) { console.error(e); toast('Gagal menyimpan: ' + e.message, 4000); } finally { selesaiProses(); }
}
async function unduhSemua() {
  const list = S.foto.filter(f => f.status === 'siap');
  if (!list.length) return;
  const isi = [], nama = new Set();
  try {
    for (let i = 0; i < list.length; i++) {
      proses(`Menyiapkan foto ${i + 1} dari ${list.length}…`, 'Jangan tutup halaman ini.');
      await tunggu();
      const r = await hasilBlob(list[i]);
      let n = r.nama, k = 2;
      while (nama.has(n)) n = r.nama.replace(/(\.\w+)$/, `-${k++}$1`);
      nama.add(n); isi.push({nama: n, blob: r.blob});
    }
    proses('Membuat ZIP…');
    await tunggu();
    const zip = await buatZip(isi);
    unduhBlob(zip, `hapus-background-${list.length}-foto.zip`);
    toast(`ZIP berisi ${list.length} foto (${ukuranFile(zip.size)}) tersimpan.`, 3500);
  } catch (e) { console.error(e); toast('Gagal membuat ZIP: ' + e.message, 4000); } finally { selesaiProses(); }
}
async function salin() {
  const it = S.aktif;
  if (!it || !S.D) return;
  try {
    if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') throw new Error('tidak didukung');
    // clipboard hanya menerima PNG
    const lama = P.format; P.format = 'png';
    const janji = hasilBlob(it).then(r => r.blob).finally(() => { P.format = lama; });
    await navigator.clipboard.write([new ClipboardItem({'image/png': janji})]);
    toast('Gambar disalin. Tempel (Ctrl+V) di chat atau aplikasi desain.');
  } catch (e) {
    console.error(e);
    toast('Browser ini tidak mengizinkan menyalin gambar. Pakai tombol Unduh.', 3500);
  }
}
async function bagikan() {
  const it = S.aktif;
  if (!it || !S.D) return;
  try {
    proses('Menyiapkan…'); await tunggu();
    const r = await hasilBlob(it); selesaiProses();
    const file = new File([r.blob], r.nama, {type: r.blob.type});
    if (!navigator.canShare?.({files: [file]})) { unduhBlob(r.blob, r.nama); toast('Perangkat ini tidak bisa membagikan file, jadi diunduh.'); return; }
    await navigator.share({files: [file], title: 'Hapus Background'});
  } catch (e) { selesaiProses(); if (e.name !== 'AbortError') toast('Gagal membagikan: ' + e.message, 3500); }
}

// ---------- pemasangan kontrol ----------
function pasang() {
  // masukan foto
  $('#bPilih').onclick = () => $('#inFile').click();
  $('#inFile').onchange = e => { tambahFoto(e.target.files); e.target.value = ''; };
  const drop = $('#drop');
  let seretN = 0;
  addEventListener('dragenter', e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { seretN++; document.body.classList.add('seret'); } });
  addEventListener('dragleave', () => { seretN = Math.max(0, seretN - 1); if (!seretN) document.body.classList.remove('seret'); });
  addEventListener('dragover', e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); });
  addEventListener('drop', e => {
    seretN = 0; document.body.classList.remove('seret');
    if (!e.dataTransfer?.files?.length) return;
    e.preventDefault(); tambahFoto(e.dataTransfer.files);
  });
  drop.addEventListener('click', e => { if (e.target === drop || e.target.tagName === 'P') $('#inFile').click(); });
  addEventListener('paste', e => {
    const files = [...(e.clipboardData?.items || [])].filter(i => i.kind === 'file' && i.type.startsWith('image/')).map(i => i.getAsFile()).filter(Boolean);
    if (files.length) { e.preventDefault(); tambahFoto(files); }
  });
  for (const b of $$('[data-contoh]')) b.onclick = async () => {
    try {
      const r = await fetch(b.dataset.contoh), blob = await r.blob();
      tambahFoto([new File([blob], b.dataset.contoh.split('/').pop(), {type: blob.type || 'image/jpeg'})]);
    } catch { toast('Contoh gagal dimuat.'); }
  };
  $('#bMulaiBaru').onclick = () => mulaiBaru();

  // tab & alat
  for (const b of $$('.tab button')) b.onclick = () => pilihTab(b.dataset.tab);
  for (const b of $$('[data-alat]')) b.onclick = () => pilihAlat(b.dataset.alat);
  $('#bUndo').onclick = undo; $('#bRedo').onclick = redo;
  const tengah = () => { const r = cv.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  $('#bZoomMasuk').onclick = () => zoomDi(1.4, ...tengah());
  $('#bZoomKeluar').onclick = () => zoomDi(1 / 1.4, ...tengah());
  $('#bPas').onclick = () => { S.lihat = {z: 1, x: 0, y: 0}; render(); };
  const banding = $('#bBanding');
  const mulaiBanding = e => { e.preventDefault(); S.banding = true; render(); };
  const akhirBanding = () => { if (S.banding) { S.banding = false; render(); } };
  banding.addEventListener('pointerdown', mulaiBanding);
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) banding.addEventListener(ev, akhirBanding);
  banding.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') mulaiBanding(e); });
  banding.addEventListener('keyup', akhirBanding);

  // rapikan
  $('#sKuas').oninput = e => { P.kuasUkuran = +e.target.value; simpan(); setSlider('Kuas', P.kuasUkuran, P.kuasUkuran + ' px'); render(); };
  $('#sKeras').oninput = e => { P.kuasKeras = +e.target.value; simpan(); setSlider('Keras', P.kuasKeras, P.kuasKeras + '%'); render(); };
  $('#cTerhapus').onchange = e => ubah({tampilTerhapus: e.target.checked});
  $('#cBersih').onchange = e => ubah({bersihkan: e.target.checked}, {hitung: true});
  $('#sGeser').oninput = e => { if (!S.aktif) return; S.aktif.tepi.geser = +e.target.value; renderPanelFoto(); hitungUlangNanti(); };
  $('#sLembut').oninput = e => { if (!S.aktif) return; S.aktif.tepi.lembut = +e.target.value; renderPanelFoto(); hitungUlangNanti(); };
  $('#bResetFoto').onclick = () => {
    const it = S.aktif;
    if (!it || !S.D) return;
    if (it.kuas && it.kuas.some(v => v)) {
      const sebelum = it.kuas.slice();
      it.riwayat.push({rect: [0, 0, it.w, it.h], sebelum, sesudah: new Int8Array(it.w * it.h)});
      it.maju = [];
      it.kuas.fill(0);
    }
    it.tepi = {...TEPI_BAWAAN};
    hitungUlang(); renderPanelFoto(); render();
    toast('Dikembalikan ke hasil AI. Bisa di-undo.');
  };

  // latar
  const palet = $('#paletWarna');
  for (const w of WARNA) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'sw'; b.dataset.w = w; b.style.background = w; b.setAttribute('aria-label', 'Warna ' + w);
    b.onclick = () => ubah({warna: w, latar: 'warna'});
    palet.append(b);
  }
  const pg = $('#paletGradasi');
  for (const [a, c] of GRADASI) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'sw'; b.dataset.g = a + ',' + c; b.style.background = `linear-gradient(${a},${c})`; b.setAttribute('aria-label', `Gradasi ${a} ke ${c}`);
    b.onclick = () => ubah({warna: a, warna2: c, latar: 'gradasi'});
    pg.append(b);
  }
  for (const b of $$('#pilihLatar [data-v]')) b.onclick = () => {
    ubah({latar: b.dataset.v});
    if (b.dataset.v === 'gambar' && !S.gambarLatar) $('#inGambar').click();
    if (S.tab === 'rapikan') pilihTab('latar');
  };
  $('#inWarna').oninput = e => ubah({warna: e.target.value, latar: 'warna'});
  $('#inG1').oninput = e => ubah({warna: e.target.value});
  $('#inG2').oninput = e => ubah({warna2: e.target.value});
  for (const b of $$('#pilihArah [data-v]')) b.onclick = () => ubah({arah: b.dataset.v});
  $('#sBlur').oninput = e => ubah({blur: +e.target.value});
  $('#bGambarLatar').onclick = () => $('#inGambar').click();
  $('#inGambar').onchange = async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      const bmp = await dekode(f), ow = bmp.width || bmp.naturalWidth, oh = bmp.height || bmp.naturalHeight, s = Math.min(1, 3000 / Math.max(ow, oh));
      const c = kanvas(ow * s, oh * s); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
      c.nama = f.name; S.gambarLatar = c;
      ubah({latar: 'gambar'});
    } catch { toast('Gambar latar tidak bisa dibaca.'); }
  };
  for (const b of $$('#pilihBayangan [data-v]')) b.onclick = () => ubah({bayangan: b.dataset.v});
  $('#sBay').oninput = e => ubah({bayKuat: +e.target.value});
  $('#cStiker').onchange = e => ubah({stiker: e.target.checked});
  $('#sStiker').oninput = e => ubah({stikerTebal: +e.target.value});
  $('#inStiker').oninput = e => ubah({stikerWarna: e.target.value});

  // ukuran
  for (const b of $$('#pilihPreset [data-p]')) b.onclick = () => { ubah(PRESET[b.dataset.p]); toast(`Preset ${NAMA_PRESET[b.dataset.p]} dipakai.`); };
  $('#bPresetAsli').onclick = () => ubah(PRESET.asli);
  for (const b of $$('#pilihBingkai [data-v]')) b.onclick = () => ubah({bingkai: b.dataset.v});
  $('#sJarak').oninput = e => ubah({jarak: +e.target.value});
  for (const b of $$('#pilihRasio [data-v]')) b.onclick = () => ubah({rasio: b.dataset.v});
  for (const b of $$('#pilihPosisi [data-v]')) b.onclick = () => ubah({posisi: b.dataset.v});
  $('#pilihUkuran').onchange = e => ubah({ukuran: +e.target.value});

  // unduh
  for (const b of $$('#pilihFormat [data-v]')) b.onclick = () => ubah({format: b.dataset.v});
  $('#sKualitas').oninput = e => ubah({kualitas: +e.target.value});
  $('#bUnduh').onclick = unduhIni;
  $('#bUnduhSemua').onclick = unduhSemua;
  $('#bSalin').onclick = salin;
  $('#bBagikan').onclick = bagikan;

  // papan ketik
  addEventListener('keydown', e => {
    if ($('#vEditor').hidden || e.target.closest?.('input, select, textarea')) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return; }
    if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); redo(); return; }
    if (mod || e.altKey) return;
    if (S.tab !== 'rapikan') return;
    const k = e.key.toLowerCase();
    if (k === 'e') pilihAlat('hapus');
    else if (k === 'r') pilihAlat('balik');
    else if (k === 'v' || k === 'h') pilihAlat('geser');
    else if (k === '[' || k === ']') {
      P.kuasUkuran = Math.min(160, Math.max(6, Math.round(P.kuasUkuran * (k === ']' ? 1.2 : 1 / 1.2))));
      simpan(); setSlider('Kuas', P.kuasUkuran, P.kuasUkuran + ' px'); render();
    } else if (k === ' ' && !spasi && e.target === document.body) { e.preventDefault(); spasi = true; aturKursorPanggung(); }
    else if (k === '0') { S.lihat = {z: 1, x: 0, y: 0}; render(); }
  });
  addEventListener('keyup', e => { if (e.key === ' ' && spasi) { spasi = false; aturKursorPanggung(); } });
}

pasang();
renderPanel(); renderPanelFoto(); pilihTab('rapikan');
const th = infoAI().thread;
$('#infoThread').textContent = th > 1 ? `AI: ${th} thread` : '';

// siapkan AI lebih awal saat browser senggang, supaya foto pertama lebih cepat
if ('requestIdleCallback' in window) requestIdleCallback(() => { (window.caches?.has('hapus-bg-model-v1') || Promise.resolve(false)).then(ada => { if (ada) siapkanAI().catch(() => {}); }).catch(() => {}); }, {timeout: 4000});

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

// untuk pengujian
window.__hb = {S, P, tambahFoto, pilihTab, pilihAlat, undo, redo, hasilBlob, ubah, keKerja, transform, PRESET};
