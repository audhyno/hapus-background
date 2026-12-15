# Hapus Background

Hapus background foto produk, orang, hewan, atau benda apa saja secara otomatis, langsung di browser. Latarnya bisa diganti putih, warna, gradasi, blur, atau gambar sendiri. Bisa juga bikin stiker WhatsApp atau foto marketplace, dan memproses banyak foto sekaligus.

**Demo:** https://hapus-background-sandy.vercel.app (Vercel)

Foto **tidak diunggah ke server mana pun**. Model AI berjalan di perangkatmu lewat WebAssembly.

## Fitur

- **Masukkan foto**: pilih file (bisa banyak), seret ke halaman, atau tempel dari clipboard (Ctrl+V). Ada 3 foto contoh.
- **Hapus latar otomatis** dengan model IS-Net.
  - Tepi dihaluskan mengikuti tepi foto (*guided filter*).
  - Sisa warna latar lama di pinggir objek dibersihkan.
  - Bagian transparan di PNG asli tetap dihormati.
- **Rapikan**:
  - Kuas hapus dan kuas kembalikan, dengan besar dan ketajaman kuas yang bisa diatur.
  - Undo/redo.
  - Zoom dan geser: scroll, cubit 2 jari, atau tahan Spasi.
  - Bagian yang terhapus bisa ditampilkan samar.
  - Slider tebal dan kelembutan tepi per foto.
  - Tombol "kembalikan ke hasil AI".
  - Tahan tombol "asli" untuk membandingkan dengan foto sebelum diproses.
- **Latar**:
  - Transparan, 10 warna siap pakai atau warna bebas.
  - Gradasi (6 preset, arah vertikal/mendatar/radial).
  - Blur dari foto asli, atau gambar sendiri.
- **Bayangan**: lembut di belakang objek, atau bayangan lantai untuk foto produk.
- **Garis tepi stiker**: tebal dan warna bisa diatur.
- **Ukuran**:
  - Seluruh foto, atau pas objek dengan jarak tepi.
  - Rasio 1:1, 4:5, 3:4, 2:3, 9:16, 4:3, 16:9.
  - Objek di tengah atau menapak bawah.
  - Ukuran hasil 512–3000 px.
- **Preset**:
  - Marketplace: 1:1, latar putih, bayangan lantai, 1000 px.
  - Stiker WA: 512 px WebP, garis tepi putih.
  - Foto profil.
  - Story 9:16.
- **Unduh**:
  - PNG, JPG, atau WebP dengan pengaturan kualitas.
  - Salin ke clipboard.
  - Bagikan (di HP).
  - Unduh semua sebagai satu ZIP.
- **Banyak foto**: diproses berurutan. Pengaturan latar/ukuran/format berlaku untuk semua, sedangkan kuas dan tepi mengikuti masing-masing foto.
- **PWA**: bisa dipasang ke layar utama. Setelah model terunduh sekali, jalan tanpa internet. Pengaturan terakhir diingat.

## AI yang dipakai

- **Model**: [IS-Net](https://github.com/xuebinqin/DIS) (*Highly Accurate Dichotomous Image Segmentation*, ECCV 2022), lisensi Apache-2.0. Berkas ONNX asalnya dari rilis [rembg](https://github.com/danielgatis/rembg).
- **Kompresi**: bobotnya dikompres ke uint8 per-kanal, dari 170 MB jadi **44 MB**. Selisih hasilnya dibanding model asli rata-rata < 0,1% per piksel (diuji di 8 foto).
- **Runtime**: [ONNX Runtime Web](https://onnxruntime.ai) 1.31 (MIT), WebAssembly dengan SIMD dan multi-thread. Berjalan di Web Worker supaya tampilan tetap lancar.
- **Kecepatan**: sekitar 5–6 detik per foto di laptop 4 core. Di HP bisa lebih lama.

Semua berkas model dan runtime ada di repo ini. Tidak ada panggilan ke CDN atau API, dan tidak butuh API key. Content-Security-Policy `connect-src 'self'` memastikan halaman tidak bisa mengirim data ke situs lain. Font juga di-host sendiri, jadi tidak ada permintaan ke luar sama sekali.

## Struktur

```
index.html            tampilan + CSS
app.js                alur aplikasi: antrean, editor, kuas, latar, ukuran, unduh
ai.js                 ONNX Runtime + IS-Net: unduh & simpan model, segmentasi
olah.js               guided filter, alpha + kuas, pembersih warna tepi, penyusun hasil akhir
zip.js                pembuat ZIP sederhana
sw.js, manifest.webmanifest, ikon/   PWA
model/                isnet-u8.onnx + lisensi
vendor/ort/           ONNX Runtime Web (wasm)
font/, contoh/        font Manrope (OFL) & foto contoh (domain publik / CC0, dari scikit-image)
vercel.json           header COOP/COEP (wajib untuk multi-thread) & cache
```

## Menjalankan

Situs statis, tanpa build. Supaya AI bisa multi-thread, server harus mengirim header:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Di Vercel sudah diatur lewat `vercel.json`. Tanpa header itu aplikasi tetap jalan, hanya lebih lambat (1 thread).

## Batasan

- Pembukaan pertama mengunduh sekitar 60 MB (model 44 MB + runtime 15 MB). Setelah itu tersimpan di browser.
- Foto diproses maksimal 2048 px di sisi terpanjang (1600 px di HP bermemori kecil). Foto yang lebih besar diperkecil dulu.
- AI menebak objek utama. Kalau ada beberapa benda, kadang semuanya ikut dipertahankan atau ada bagian yang hilang: rapikan dengan kuas.
- Rambut halus dan benda transparan (gelas, kain tipis) belum bisa sesempurna aplikasi berbayar.
- Format HEIC hanya bisa dibuka di Safari. Di browser lain, ubah dulu ke JPG.

## Lisensi pihak ketiga

- IS-Net: Apache-2.0, lihat `model/LICENSE-Apache-2.0.txt` dan `model/README.md`.
- ONNX Runtime Web: MIT, lihat `vendor/ort/LICENSE`.
- Font Manrope: SIL Open Font License 1.1.
- Foto contoh: astronaut (NASA, domain publik), kopi dan kucing (CC0), dari paket data scikit-image.
