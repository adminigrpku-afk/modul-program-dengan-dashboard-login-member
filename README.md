# Modul Program — Dashboard Monitoring Keluhan & Kepuasan Pelanggan
**Member Service Indogrosir Pekanbaru**

Aplikasi web untuk mengumpulkan keluhan & kepuasan member lewat kuisioner (blast link ke grup),
lalu menampilkannya sebagai Dashboard Monitoring (diagram Pareto, tren, kepuasan) untuk manajemen.

## 1. Alur Program
```
[Halaman Awal]  -- input KODE MEMBER -->  [Validasi kode di server]
                                               | tidak terdaftar -> pesan error
                                               v
                                        [Halaman Kuisioner]  -- kirim -->  [Terima kasih]
                                                                              |
                                        data/responses.json  <----------------+
                                               |
[Admin / Manajemen] -- PIN --> [Dashboard Monitoring: Pareto, rekap, tren, kepuasan, export CSV]
```

## 2. Halaman
| Halaman | URL | Fungsi |
|---|---|---|
| Halaman awal (kode member) | `/` | Member memasukkan kode member. Halaman kuisioner tidak bisa dibuka tanpa kode yang valid. Link bisa membawa kode: `/?kode=IGR0001` |
| Kuisioner | `/kuisioner.html` | 6 indikator pertanyaan + tingkat kepuasan + saran |
| Dashboard Monitoring | `/admin.html` | Login PIN admin. Tab Ringkasan, Data Kuisioner, Data Member |

## 3. Indikator Pertanyaan (sesuai rancangan)
1. Terakhir belanja (tanggal)
2. Nama barang yang harga berbeda
3. Nama barang yang kosong (Barkos)
4. Nama barang yang rusak (Klik / IGR)
5. Promo tidak sesuai
6. Pelayanan toko (kesusahan ambil barang apa)
7. Tingkat kepuasan 1–5 (untuk indikator *kepuasan pelanggan*)
8. Kritik & saran (opsional)

Setiap jawaban "Ya" pada no. 2–6 dihitung sebagai 1 keluhan pada kategori tersebut.

## 4. Isi Dashboard
- **KPI**: total responden, total keluhan, kategori keluhan terbanyak, % pelanggan puas.
- **Diagram Pareto**: batang jumlah keluhan (diurutkan terbesar) + garis % kumulatif + batas 80%.
- **Tabel Deskripsi / Jumlah Keluhan** (format "Hasil yang diharapkan") lengkap dengan % dan kumulatif.
- **Tren keluhan per bulan** per kategori → menjawab "jumlah keluhan setiap periode".
- **Distribusi kepuasan** dan **barang paling sering dikeluhkan** per kategori.
- Filter periode (tanggal / bulan ini / bulan lalu / 30 hari / tahun ini), **Export CSV** (bisa dibuka di Excel), Cetak.
- **Data Member**: tambah/impor member (`KODE,NAMA` per baris, bisa tempel dari Excel), salin link kuisioner per member.

## 5. Cara Menjalankan
Butuh **Node.js 18+** (tanpa install library tambahan, grafik juga tanpa internet).
```bash
cd dashboard-keluhan-igr
npm run seed     # (opsional) isi data contoh: 20 member IGR0001–IGR0020 + 24 kuisioner
npm start        # buka http://localhost:3000
```
- PIN admin default: `admin123`. Ganti saat menjalankan: `ADMIN_PIN=pinrahasia npm start`
  (Windows PowerShell: `$env:ADMIN_PIN="pinrahasia"; npm start`).
- Port lain: `PORT=8080 npm start`.
- Agar link bisa di-blast ke grup member, jalankan di server/komputer yang bisa diakses dari internet
  (mis. VPS / hosting Node.js) lalu bagikan alamatnya, contoh `https://alamat-server/?kode=IGR0001`.
- **Hapus data contoh** sebelum dipakai sungguhan: kosongkan `data/responses.json` menjadi `[]`
  dan ganti `data/members.json` dengan data member asli (atau impor dari tab Data Member).

> **Supaya bisa dibuka dari HP / dibagikan ke grup: lihat `PANDUAN-ONLINE.md`.**

## 6. Struktur File
```
dashboard-keluhan-igr/
├─ server.js            # server HTTP + API (login member, simpan kuisioner, rekap Pareto, export CSV, member)
├─ seed.js              # pembuat data contoh
├─ data/
│  ├─ members.json      # master kode member
│  └─ responses.json    # jawaban kuisioner
└─ public/
   ├─ index.html        # halaman awal: input kode member
   ├─ kuisioner.html    # halaman kuisioner
   ├─ admin.html        # dashboard monitoring
   ├─ css/style.css
   └─ js/common.js, charts.js (grafik SVG), admin.js
```

## 7. API
| Method | Endpoint | Keterangan |
|---|---|---|
| POST | `/api/member/login` | `{kode}` → token sesi member |
| POST | `/api/member/kuisioner` | simpan jawaban (butuh token member) |
| POST | `/api/admin/login` | `{pin}` → token admin |
| GET | `/api/admin/rekap?from=&to=` | data Pareto, tren, kepuasan |
| GET | `/api/admin/responses?from=&to=` | daftar jawaban |
| GET | `/api/admin/export.csv?from=&to=` | unduh CSV |
| GET/POST | `/api/admin/members` | lihat / tambah-impor member |
| DELETE | `/api/admin/members/:kode` | hapus member |

## 8. Catatan Pengembangan Lanjut
- Data disimpan di file JSON (cukup untuk ratusan–ribuan responden). Untuk skala besar, pindahkan ke MySQL/PostgreSQL.
- Sesi disimpan di memori: jika server di-restart, member/admin perlu login ulang.
- Integrasi data keluhan yang masuk lewat RKM MR bisa ditambahkan sebagai sumber data berikutnya.
