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

## 5b. Import Data Member dari Excel (backup & riwayat)
Menu **Dashboard → tab Import Member**:
1. Pilih / tarik file **Pemetaan** (.xls hasil export sistem) atau file **.csv** → **Import Sekarang**.
   File besar (±60 MB / 70 ribu member) dikompres otomatis di browser sebelum diupload, diproses ± 5 detik.
2. Pilih mode:
   - **Tambah & perbarui** (bawaan): member baru ditambahkan, yang sudah ada diperbarui, member lain tidak disentuh.
     Aman untuk file sebagian (per outlet/wilayah).
   - **Data lengkap**: seperti di atas, ditambah member hasil import sebelumnya yang tidak ada di file → **dinonaktifkan**
     (tidak bisa login kuisioner, datanya tetap disimpan).
3. Hasil tiap import tersimpan sebagai:
   - **File asli** (backup utuh, bisa diunduh kembali persis sama),
   - **Perubahan** (CSV: member baru, kolom apa berubah dari nilai apa ke apa, member nonaktif),
   - **Riwayat per member**: klik kode member di tab Data Member → linimasa perubahan profil
     (segmentasi, kategori, alamat, no HP, dst.), data terbaru, dan kuisioner yang pernah diisi.
     Kolom aktivitas harian (SALES, KUNJ, KUNJ TERAKHIR, JARAK, KUNJ DARI GO, LIMIT) tidak dicatat di linimasa
     agar tidak penuh, tetapi tetap ada di file Perubahan & file asli.
   - **Backup semua data member (CSV)**: data terbaru seluruh member dalam satu file Excel/CSV.
4. Data pribadi (KTP, NPWP, no HP, email, tanggal lahir, koordinat) **disamarkan** saat tampil di layar;
   versi lengkapnya hanya ada di file unduhan (khusus admin).
5. Data import disimpan di `DATA_DIR/riwayat-member/` (Volume Railway), **tidak** masuk ke GitHub.
   Perkiraan ruang: ± 5 MB per import file 60 MB. Import lama bisa dihapus dari tabel Riwayat Import
   (data terbaru & riwayat per member tetap ada).

> **Supaya bisa dibuka dari HP / dibagikan ke grup: lihat `PANDUAN-ONLINE.md`.**

## 6. Struktur File
```
dashboard-keluhan-igr/
├─ server.js            # server HTTP + API (login member, simpan kuisioner, rekap Pareto, export CSV, member)
├─ seed.js              # pembuat data contoh
├─ lib/member-import.js # baca file Excel Pemetaan, backup, riwayat perubahan member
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
| POST | `/api/admin/import-member?mode=&file=` | upload file Pemetaan (body = isi file, header `X-Gzip: 1` jika dikompres) |
| GET | `/api/admin/import-member` | daftar import |
| GET | `/api/admin/import-member/:id/file` · `/perubahan.csv` | unduh file asli / daftar perubahan |
| DELETE | `/api/admin/import-member/:id` | hapus backup import lama |
| GET | `/api/admin/member-master.csv` | backup seluruh data member terbaru |
| GET | `/api/admin/member-riwayat/:kode` | profil + riwayat satu member |

## 8. Catatan Pengembangan Lanjut
- Data disimpan di file JSON (cukup untuk ratusan–ribuan responden). Untuk skala besar, pindahkan ke MySQL/PostgreSQL.
- Sesi disimpan di memori: jika server di-restart, member/admin perlu login ulang.
- Integrasi data keluhan yang masuk lewat RKM MR bisa ditambahkan sebagai sumber data berikutnya.
