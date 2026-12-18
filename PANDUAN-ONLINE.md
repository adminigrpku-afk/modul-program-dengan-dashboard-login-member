# Panduan: Membuat Aplikasi Bisa Dibuka dari HP (Internet)

Saat ini aplikasi hanya jalan di komputer sendiri (`http://localhost:3000`).
Supaya member bisa membuka link dari HP lewat grup WhatsApp, aplikasi harus **di-online-kan**.
Ada 2 cara:

| | **Cara A — Uji coba dari komputer kantor** | **Cara B — Hosting online permanen (disarankan)** |
|---|---|---|
| Biaya | Gratis | ± US$5 / bulan (Railway) |
| Link | Berubah setiap kali dijalankan ulang | Tetap, contoh `https://survei-igr.up.railway.app` |
| Syarat | Komputer harus **menyala terus** + jendela tidak ditutup | Tidak perlu komputer menyala |
| Cocok untuk | Presentasi / uji coba 1–2 hari | Blast ke grup member sungguhan |

---

## Cara A — Uji coba dari komputer kantor (gratis, ±10 menit)

1. **Pasang Node.js**: buka https://nodejs.org → unduh versi **LTS** → install (Next sampai selesai).
2. **Unduh cloudflared** (alat untuk membuat link internet):
   buka https://github.com/cloudflare/cloudflared/releases/latest → unduh
   `cloudflared-windows-amd64.exe` → **ganti namanya menjadi `cloudflared.exe`** → taruh di folder `dashboard-keluhan-igr`.
3. **Klik dua kali `jalankan-online.bat`** di folder `dashboard-keluhan-igr`.
   - Isi PIN admin baru saat diminta (jangan `admin123`).
   - Tunggu sampai muncul tulisan seperti:
     ```
     Your quick Tunnel has been created! Visit it at:
     https://kata-kata-acak.trycloudflare.com
     ```
4. **Itulah link-nya.** Coba buka di HP → muncul halaman input kode member.
5. Buka `https://kata-kata-acak.trycloudflare.com/admin.html` untuk dashboard admin.

⚠️ Selama link dipakai: komputer **jangan dimatikan / sleep**, dan **kedua jendela hitam jangan ditutup**.
Kalau ditutup lalu dijalankan lagi, **link-nya berubah** dan harus dibagikan ulang.

---

## Cara B — Hosting permanen di Railway (disarankan untuk blast ke grup)

### 1. Kode sudah ada di GitHub
Repo: https://github.com/adminigrpku-afk/modul-program-dengan-dashboard-login-member (publik).
Karena publik, **jangan** simpan PIN atau data member asli di repo — isi lewat Railway & dashboard.

### 2. Online-kan di Railway
1. Buka https://railway.com → **Login with GitHub**.
2. **New Project** → **Deploy from GitHub repo** → pilih `modul-program-dengan-dashboard-login-member`
   (jika tidak muncul, klik **Configure GitHub App** dan izinkan Railway mengakses repo ini).
   Railway otomatis mendeteksi Node.js dan menjalankan `npm start`.
3. Buka service → tab **Variables** → tambahkan:
   | Nama | Nilai |
   |---|---|
   | `ADMIN_PIN` | PIN rahasia Anda (jangan `admin123`) |
   | `DATA_DIR` | `/data` |
4. **Supaya data tidak hilang** saat server restart: klik kanan service / menu **+ New → Volume**,
   hubungkan ke service tersebut dengan **Mount path `/data`**.
5. Tab **Settings → Networking → Generate Domain** → muncul link seperti
   `https://modul-program-xxxx.up.railway.app`.
6. Selesai. Link ini **tetap** dan bisa dibuka dari HP kapan saja.

> Catatan: tampilan menu Railway bisa sedikit berbeda dari panduan ini, tapi istilahnya sama
> (Variables, Volume, Generate Domain).

### 3. Isi data member (wajib sekali di awal)
Karena folder data di hosting masih kosong, member belum bisa masuk sampai datanya diisi:
1. Buka `https://link-anda/admin.html` → masukkan PIN.
2. Tab **Data Member** → tempel daftar member dari Excel (kolom **Kode** dan **Nama**) → **Simpan Member**.

---

## Cara membagikan ke grup member

**Pilihan 1 — satu link untuk semua** (paling mudah):
```
Halo Bapak/Ibu Member Indogrosir 🙏
Mohon bantuannya mengisi survei keluhan & kepuasan (± 2 menit).
Masukkan KODE MEMBER Anda di link berikut:
https://link-anda
Terima kasih.
```

**Pilihan 2 — link pribadi per member** (kode langsung terisi):
di Dashboard → tab **Data Member** → tombol **Salin link** → kirim ke member tersebut.
Contoh: `https://link-anda/?kode=IGR0001`

---

## Pengecekan sebelum di-blast
- [ ] Link bisa dibuka dari HP memakai **data seluler** (bukan WiFi kantor).
- [ ] Coba masukkan 1 kode member → isi kuisioner → kirim → muncul di dashboard.
- [ ] PIN admin **sudah diganti** dari `admin123`.
- [ ] Data contoh sudah dihapus (di Cara A: isi `data/responses.json` dengan `[]` dan ganti `data/members.json`
      dengan member asli, atau impor lewat tab Data Member).
- [ ] Link dashboard (`/admin.html`) **tidak** ikut dibagikan ke grup.
