/**
 * Import & riwayat (history) data member dari file Excel "Pemetaan".
 *
 * Format yang didukung:
 *  - .xls hasil export sistem (sebenarnya tabel HTML: <th> header, <tr><td>… baris)
 *  - .csv (pemisah koma / titik koma / tab, baris pertama = header)
 *
 * Penyimpanan (semua di DATA_DIR/riwayat-member/, tidak masuk ke GitHub):
 *  - imports.json                 : daftar import (waktu, file, ringkasan)
 *  - file-<id>.gz                 : file asli yang diimport (backup utuh, dikompres)
 *  - perubahan-<id>.json.gz       : semua perubahan pada import tsb (termasuk sales/kunjungan)
 *  - master.json.gz               : data terbaru tiap member + riwayat perubahan profilnya
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const KOLOM_KODE = ['MEMBER', 'KODE MEMBER', 'KODE', 'KODEMEMBER', 'NO MEMBER'];
const KOLOM_NAMA = ['NAMA MEMBER', 'NAMA', 'NAMA_MEMBER'];
// Kolom aktivitas: berubah hampir setiap hari, jadi tidak dicatat di riwayat profil member
// (tetap tersimpan di file perubahan & backup file asli tiap import).
const KOLOM_AKTIVITAS = new Set(['NO', 'SALES', 'KUNJ', 'JARAK', 'KUNJ DARI GO', 'KUNJ TERAKHIR', 'LIMIT']);
// Kolom pribadi: disamarkan saat ditampilkan di layar.
const KOLOM_PRIBADI = new Set(['NO_KTP', 'NO KTP', 'NPWP', 'NO HP', 'CRM_EMAIL', 'TGL LAHIR', 'KOORDINAT']);
// Kolom yang ikut disimpan ke daftar login member (data ringan, tanpa data pribadi)
const KOLOM_RINGKAS = { OUTLET: 'outlet', 'SUB OUTLET': 'sub_outlet', KATEGORI: 'kategori', 'SUB KATEGORI': 'sub_kategori', KOTA: 'kota', SEGMENTASI: 'segmentasi', REGISTRASI: 'registrasi' };

const ENTITAS = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ' };
function bersih(v) {
  return String(v)
    .replace(/<[^>]*>/g, '')
    .replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e) => {
      if (ENTITAS[e.toLowerCase()] !== undefined) return ENTITAS[e.toLowerCase()];
      if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
      return m;
    })
    .replace(/\s+/g, ' ')
    .trim();
}
const normHeader = (h) => bersih(h).toUpperCase();

/* ---------------- Pembaca file ---------------- */
function parseHtmlTable(teks) {
  const header = [...teks.matchAll(/<th(?:\s[^>]*)?>([\s\S]*?)<\/th>/gi)].map((m) => normHeader(m[1]));
  const rows = [];
  for (const bagian of teks.split(/<tr(?:\s[^>]*)?>/i).slice(1)) {
    const sel = [...bagian.matchAll(/<td(?:\s[^>]*)?>([\s\S]*?)<\/td>/gi)].map((m) => bersih(m[1]));
    if (sel.length) rows.push(sel);
  }
  return { header, rows };
}
function parseCsv(teks) {
  teks = teks.replace(/^\ufeff/, '');
  const barisPertama = teks.slice(0, teks.indexOf('\n') >>> 0);
  const sep = [',', ';', '\t'].sort((a, b) => barisPertama.split(b).length - barisPertama.split(a).length)[0];
  const out = []; let row = [], cell = '', q = false;
  for (let i = 0; i < teks.length; i++) {
    const c = teks[i];
    if (q) {
      if (c === '"') { if (teks[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); out.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); out.push(row); }
  const rows = out.filter((r) => r.some((x) => x.trim()));
  return { header: (rows.shift() || []).map(normHeader), rows: rows.map((r) => r.map((x) => x.trim())) };
}
function parseFile(buf, namaFile) {
  if (buf[0] === 0x50 && buf[1] === 0x4b) throw new Error('File .xlsx asli belum didukung. Gunakan file .xls dari sistem Pemetaan, atau di Excel pilih Save As → CSV.');
  if (buf[0] === 0xd0 && buf[1] === 0xcf) throw new Error('File Excel format lama (biner) belum didukung. Di Excel pilih Save As → CSV lalu import file CSV-nya.');
  const teks = buf.toString('utf8');
  const hasil = /<table[\s>]/i.test(teks.slice(0, 200000)) || /<tr[\s>]/i.test(teks.slice(0, 500000)) ? parseHtmlTable(teks) : parseCsv(teks);
  if (!hasil.header.length || !hasil.rows.length) throw new Error(`Tidak ada data yang terbaca dari file "${namaFile}".`);
  return hasil;
}

/* ---------------- Penyimpanan ---------------- */
class RiwayatMember {
  constructor(dataDir) {
    this.dir = path.join(dataDir, 'riwayat-member');
    fs.mkdirSync(this.dir, { recursive: true });
    this.fImports = path.join(this.dir, 'imports.json');
    this.fMaster = path.join(this.dir, 'master.json.gz');
    this._master = null;
  }
  daftarImport() {
    try { return JSON.parse(fs.readFileSync(this.fImports, 'utf8')); } catch { return []; }
  }
  master() {
    if (!this._master) {
      try { this._master = JSON.parse(zlib.gunzipSync(fs.readFileSync(this.fMaster))); }
      catch { this._master = { kolom: [], member: {} }; }
    }
    return this._master;
  }
  _tulis(file, buf) {
    fs.writeFileSync(file + '.tmp', buf);
    fs.renameSync(file + '.tmp', file);
  }
  _simpanMaster() {
    this._tulis(this.fMaster, zlib.gzipSync(JSON.stringify(this._master), { level: 6 }));
  }

  /**
   * Proses satu file import.
   * mode 'perbarui' : tambah member baru & perbarui yang berubah (member lain tidak disentuh)
   * mode 'ganti'    : seperti perbarui, dan member hasil import sebelumnya yang TIDAK ada di file dinonaktifkan
   * Mengembalikan { ringkasan, memberLogin } — memberLogin dipakai untuk memperbarui daftar login.
   */
  importFile(buf, namaFile, mode = 'perbarui') {
    const { header, rows } = parseFile(buf, namaFile);
    const iKode = header.findIndex((h) => KOLOM_KODE.includes(h));
    if (iKode < 0) throw new Error('Kolom kode member (MEMBER) tidak ditemukan di file. Kolom yang terbaca: ' + header.slice(0, 10).join(', '));
    const iNama = header.findIndex((h) => KOLOM_NAMA.includes(h));

    const waktu = new Date();
    let id = waktu.toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');
    if (this.daftarImport().some((x) => x.id === id)) id += '-' + waktu.getMilliseconds();
    const m = this.master();
    m.kolom = [...new Set([...m.kolom, ...header.filter((h) => h !== 'NO')])];

    const sudah = new Set();
    let baru = 0, berubah = 0, sama = 0, duplikat = 0, tanpaKode = 0, aktifKembali = 0;
    const perubahan = { baru: [], berubah: {}, nonaktif: [] };
    const hitungKolom = {};

    for (const r of rows) {
      const kode = (r[iKode] || '').toUpperCase().trim();
      if (!kode) { tanpaKode++; continue; }
      const data = {};
      header.forEach((h, i) => { if (h !== 'NO') data[h] = r[i] ?? ''; });
      if (sudah.has(kode)) {
        // Kode ganda di file yang sama: pakai baris terakhir, tidak dihitung sebagai perubahan
        duplikat++;
        m.member[kode].data = { ...m.member[kode].data, ...data };
        continue;
      }
      sudah.add(kode);

      const lama = m.member[kode];
      if (!lama) {
        m.member[kode] = { data, pertama: id, terakhir: id, aktif: true, riwayat: [{ id, jenis: 'baru' }] };
        perubahan.baru.push(kode); baru++;
        continue;
      }
      const beda = {}, bedaProfil = {};
      for (const h of Object.keys(data)) {
        const sebelum = lama.data[h] ?? '';
        if (sebelum !== data[h]) {
          beda[h] = [sebelum, data[h]];
          hitungKolom[h] = (hitungKolom[h] || 0) + 1;
          if (!KOLOM_AKTIVITAS.has(h)) bedaProfil[h] = [sebelum, data[h]];
        }
      }
      if (lama.aktif === false) { lama.riwayat.push({ id, jenis: 'aktif-kembali' }); aktifKembali++; }
      if (Object.keys(beda).length) { perubahan.berubah[kode] = beda; berubah++; } else sama++;
      if (Object.keys(bedaProfil).length) lama.riwayat.push({ id, jenis: 'ubah', ubah: bedaProfil });
      lama.data = { ...lama.data, ...data };
      lama.terakhir = id; lama.aktif = true;
    }

    let nonaktif = 0;
    if (mode === 'ganti') {
      for (const [kode, x] of Object.entries(m.member)) {
        if (!sudah.has(kode) && x.aktif !== false) {
          x.aktif = false; x.riwayat.push({ id, jenis: 'nonaktif' });
          perubahan.nonaktif.push(kode); nonaktif++;
        }
      }
    }

    // Simpan: file asli (backup), perubahan, master, daftar import
    this._tulis(path.join(this.dir, `file-${id}.gz`), zlib.gzipSync(buf, { level: 6 }));
    this._tulis(path.join(this.dir, `perubahan-${id}.json.gz`), zlib.gzipSync(JSON.stringify(perubahan)));
    this._simpanMaster();
    const ringkasan = {
      id, waktu: waktu.toISOString(), file: namaFile, mode,
      baris: rows.length, member: sudah.size, baru, berubah, sama, aktifKembali, nonaktif, duplikat, tanpaKode,
      kolomBerubah: Object.entries(hitungKolom).sort((a, b) => b[1] - a[1]).slice(0, 12),
      ukuranFile: buf.length,
    };
    const list = this.daftarImport(); list.push(ringkasan);
    this._tulis(this.fImports, JSON.stringify(list, null, 2));

    const memberLogin = [...sudah].map((kode) => {
      const d = m.member[kode].data;
      const x = { kode, nama: iNama >= 0 ? d[header[iNama]] : '', aktif: true, sumber: 'import' };
      for (const [k, v] of Object.entries(KOLOM_RINGKAS)) if (d[k] !== undefined) x[v] = d[k];
      return x;
    });
    return { ringkasan, memberLogin, nonaktifKode: perubahan.nonaktif };
  }

  fileAsli(id) {
    const imp = this.daftarImport().find((x) => x.id === id);
    const f = path.join(this.dir, `file-${id}.gz`);
    if (!imp || !fs.existsSync(f)) return null;
    return { nama: imp.file, buf: zlib.gunzipSync(fs.readFileSync(f)) };
  }

  perubahanCsv(id) {
    const f = path.join(this.dir, `perubahan-${id}.json.gz`);
    if (!fs.existsSync(f)) return null;
    const p = JSON.parse(zlib.gunzipSync(fs.readFileSync(f)));
    const m = this.master().member;
    const nama = (k) => (m[k] && (m[k].data['NAMA MEMBER'] ?? m[k].data.NAMA)) || '';
    const baris = [['KODE', 'NAMA', 'JENIS', 'KOLOM', 'SEBELUM', 'SESUDAH']];
    for (const k of p.baru) baris.push([k, nama(k), 'BARU', '', '', '']);
    for (const [k, ub] of Object.entries(p.berubah)) for (const [h, [a, b]] of Object.entries(ub)) baris.push([k, nama(k), 'BERUBAH', h, a, b]);
    for (const k of p.nonaktif) baris.push([k, nama(k), 'NONAKTIF', '', '', '']);
    return keCsv(baris);
  }

  masterCsv() {
    const m = this.master();
    const baris = [[...m.kolom, 'STATUS', 'PERTAMA DIIMPORT', 'TERAKHIR DIIMPORT']];
    for (const x of Object.values(m.member)) baris.push([...m.kolom.map((h) => x.data[h] ?? ''), x.aktif === false ? 'NONAKTIF' : 'AKTIF', x.pertama, x.terakhir]);
    return keCsv(baris);
  }

  /** Profil terbaru (data pribadi disamarkan) + riwayat perubahan satu member */
  riwayat(kode) {
    const x = this.master().member[kode];
    if (!x) return null;
    const waktuImport = Object.fromEntries(this.daftarImport().map((i) => [i.id, { waktu: i.waktu, file: i.file }]));
    const profil = Object.entries(x.data).map(([k, v]) => [k, KOLOM_PRIBADI.has(k) ? samarkan(v) : v]);
    const riwayat = x.riwayat.map((r) => ({
      ...r, waktu: waktuImport[r.id]?.waktu || null, file: waktuImport[r.id]?.file || '',
      ubah: r.ubah && Object.fromEntries(Object.entries(r.ubah).map(([k, [a, b]]) => [k, KOLOM_PRIBADI.has(k) ? [samarkan(a), samarkan(b)] : [a, b]])),
    })).reverse();
    return { kode, aktif: x.aktif !== false, pertama: waktuImport[x.pertama]?.waktu, terakhir: waktuImport[x.terakhir]?.waktu, profil, riwayat };
  }

  /** Hapus satu import lama (file backup & perubahan); data master tidak berubah */
  hapusImport(id) {
    const list = this.daftarImport();
    if (!list.some((x) => x.id === id)) return false;
    for (const f of [`file-${id}.gz`, `perubahan-${id}.json.gz`]) fs.rmSync(path.join(this.dir, f), { force: true });
    this._tulis(this.fImports, JSON.stringify(list.filter((x) => x.id !== id), null, 2));
    return true;
  }

  ukuranPenyimpanan() {
    return fs.readdirSync(this.dir).reduce((s, f) => s + fs.statSync(path.join(this.dir, f)).size, 0);
  }
}

function samarkan(v) {
  v = String(v ?? '');
  if (v.length <= 4 || v === '-') return v;
  return v.slice(0, 2) + '•'.repeat(Math.min(v.length - 4, 10)) + v.slice(-2);
}
function keCsv(baris) {
  // Angka panjang (KTP, NPWP, HP) diberi awalan tab agar Excel tidak mengubahnya jadi 1,23E+15
  const esc = (v) => {
    v = String(v ?? '');
    if (/^\d{11,}$/.test(v)) v = '\t' + v;
    return /[",\n\r;\t]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  };
  return '\ufeff' + baris.map((r) => r.map(esc).join(',')).join('\r\n');
}

module.exports = { RiwayatMember, parseFile };
