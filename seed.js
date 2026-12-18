// Isi data contoh (member + jawaban kuisioner) untuk uji coba / presentasi.
// Jalankan: npm run seed   (data lama di folder data/ akan ditimpa)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const DATA = path.join(__dirname, 'data');
fs.mkdirSync(DATA, { recursive: true });

const namaToko = ['Toko Berkah', 'UD Sinar Jaya', 'Warung Bu Ani', 'Toko Sumber Rezeki', 'Kedai Pak Udin', 'Toko Makmur',
  'Minimarket Amanah', 'Toko Cahaya', 'UD Maju Bersama', 'Warung Sederhana', 'Toko Barokah', 'Kios Melati',
  'Toko Harapan', 'UD Sejahtera', 'Warung Mak Ijah', 'Toko Lancar', 'Grosir Mandiri', 'Toko Abadi', 'Kedai Rindu', 'Toko Sentosa'];
const members = namaToko.map((nama, i) => ({ kode: 'IGR' + String(i + 1).padStart(4, '0'), nama, aktif: true }));

const barang = {
  harga_berbeda: ['Minyak Goreng 2L', 'Gula Pasir 1kg', 'Kopi Sachet Renceng'],
  barang_kosong: ['Beras 5kg', 'Telur Ayam 1 Tray', 'Mie Instan Goreng Dus', 'Susu Kental Manis', 'Air Mineral 600ml Dus'],
  barang_rusak: ['Mie Instan Dus (penyok)', 'Telur Ayam (pecah)', 'Sabun Cair Refill (bocor)'],
  promo_tidak_sesuai: ['Promo Beli 2 Gratis 1 Sabun', 'Diskon Minyak Goreng'],
  pelayanan_toko: ['Susah ambil barang di rak atas', 'Antrian kasir panjang', 'Troli kurang'],
};
// Target jumlah sesuai slide "Hasil yang diharapkan": 3, 10, 5, 2, 6
const target = { harga_berbeda: 3, barang_kosong: 10, barang_rusak: 5, promo_tidak_sesuai: 2, pelayanan_toko: 6 };

const N = 24;
const now = new Date();
const responses = Array.from({ length: N }, (_, i) => {
  const m = members[i % members.length];
  const waktu = new Date(now.getFullYear(), now.getMonth() - (i % 3), 1 + ((i * 7) % 27), 9 + (i % 9), (i * 13) % 60);
  const belanja = new Date(waktu.getTime() - ((i % 6) + 1) * 864e5);
  const keluhan = Object.fromEntries(Object.keys(target).map((k) => [k, { ada: false, barang: '', ...(k === 'barang_rusak' ? { sumber: '' } : {}) }]));
  return {
    id: crypto.randomUUID(), kode: m.kode, nama: m.nama,
    waktu_isi: waktu.toISOString(), terakhir_belanja: belanja.toISOString().slice(0, 10),
    keluhan, kepuasan: [5, 4, 4, 3, 5, 2, 4, 3, 4, 5, 1, 4][i % 12],
    saran: i % 5 === 0 ? 'Mohon stok barang kebutuhan pokok diperbanyak.' : '',
  };
});
// Bagikan keluhan ke responden secara bergiliran
let idx = 0;
for (const [k, n] of Object.entries(target)) {
  for (let j = 0; j < n; j++) {
    const r = responses[(idx++ * 5) % N];
    r.keluhan[k] = { ada: true, barang: barang[k][j % barang[k].length], ...(k === 'barang_rusak' ? { sumber: j % 2 ? 'Klik' : 'IGR' } : {}) };
  }
}
fs.writeFileSync(path.join(DATA, 'members.json'), JSON.stringify(members, null, 2));
fs.writeFileSync(path.join(DATA, 'responses.json'), JSON.stringify(responses, null, 2));
console.log(`Data contoh dibuat: ${members.length} member, ${responses.length} kuisioner.`);
