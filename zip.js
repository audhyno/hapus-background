// ZIP sederhana tanpa kompresi (gambar sudah terkompresi).
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(u8) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

/** isi: [{nama, blob}] → Blob zip */
export async function buatZip(isi) {
  const enc = new TextEncoder(), bagian = [], pusat = [];
  const d = new Date();
  const jam = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const tgl = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  let offset = 0;
  for (const e of isi) {
    const data = new Uint8Array(await e.blob.arrayBuffer()), nama = enc.encode(e.nama), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint16(10, jam, true); h.setUint16(12, tgl, true); h.setUint32(14, crc, true);
    h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nama.length, true); h.setUint16(28, 0, true);
    bagian.push(h, nama, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
    c.setUint16(12, jam, true); c.setUint16(14, tgl, true); c.setUint32(16, crc, true);
    c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nama.length, true);
    c.setUint16(30, 0, true); c.setUint16(32, 0, true); c.setUint16(34, 0, true); c.setUint16(36, 0, true); c.setUint32(38, 0, true); c.setUint32(42, offset, true);
    pusat.push(c, nama);
    offset += 30 + nama.length + data.length;
  }
  const besarPusat = pusat.reduce((a, p) => a + p.byteLength, 0);
  const akhir = new DataView(new ArrayBuffer(22));
  akhir.setUint32(0, 0x06054b50, true); akhir.setUint16(4, 0, true); akhir.setUint16(6, 0, true);
  akhir.setUint16(8, isi.length, true); akhir.setUint16(10, isi.length, true);
  akhir.setUint32(12, besarPusat, true); akhir.setUint32(16, offset, true); akhir.setUint16(20, 0, true);
  return new Blob([...bagian, ...pusat, akhir], {type: 'application/zip'});
}
