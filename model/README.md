# Model AI

`isnet-u8.onnx` adalah model **IS-Net** (*Highly Accurate Dichotomous Image Segmentation*, Qin dkk., ECCV 2022) dari https://github.com/xuebinqin/DIS, lisensi Apache-2.0 (lihat `LICENSE-Apache-2.0.txt`).

Berkas ONNX asalnya (`isnet-general-use.onnx`) diambil dari rilis https://github.com/danielgatis/rembg. Perubahan yang dibuat di sini:

- hanya output utama yang dipertahankan (output sampingan dibuang);
- bobot Conv disimpan sebagai uint8 per-kanal (`DequantizeLinear`), sehingga ukuran turun dari 170 MB menjadi 44 MB. Perbedaan hasil dibanding model asli rata-rata < 0,1% per piksel.
