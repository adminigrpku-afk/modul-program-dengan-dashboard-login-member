/**
 * Dashboard Monitoring Keluhan & Kepuasan Pelanggan
 * Member Service Indogrosir Pekanbaru
 *
 * Server tanpa dependensi (hanya Node.js bawaan). Jalankan:  node server.js
 * Lalu buka http://localhost:3000
 *
 * Alur:
 *   1. Halaman awal (/)            : member memasukkan KODE MEMBER
 *   2. Halaman kuisioner (/kuisioner.html) : hanya bisa dibuka setelah kode valid
 *   3. Dashboard admin (/admin.html): rekap keluhan (Pareto), tren, kepuasan
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { RiwayatMember } = require('./lib/member-import');

const PORT = process.env.PORT || 3000;
const ADMIN_PIN = process.env.ADMIN_PIN || 'admin123';
// Folder data bisa dipindah lewat env DATA_DIR (mis. ke volume/disk permanen di hosting)
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, 'data');
const PUBLIC_DIR = path.join(__dirname, 'public');
const FILE_MEMBERS = path.join(DATA_DIR, 'members.json');
const FILE_RESPONSES = path.join(DATA_DIR, 'responses.json');

// Kategori keluhan (hasil analisis diagram Pareto)
const KATEGORI = [
  { key: 'harga_berbeda', label: 'Harga Berbeda' },
  { key: 'barang_kosong', label: 'Barang Kosong (Barkos)' },
  { key: 'barang_rusak', label: 'Barang Rusak' },
  { key: 'promo_tidak_sesuai', label: 'Promo Tidak Sesuai' },
  { key: 'pelayanan_toko', label: 'Pelayanan Toko' },
];

/* ---------------- Penyimpanan (file JSON) ---------------- */
function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { return fallback; }
}
function writeJson(file, data) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(FILE_MEMBERS)) writeJson(FILE_MEMBERS, []);
if (!fs.existsSync(FILE_RESPONSES)) writeJson(FILE_RESPONSES, []);

const normKode = (k) => String(k || '').trim().toUpperCase();

/* ---------------- Data member (cache di memori, bisa puluhan ribu baris) ---------------- */
let memberCache = null; // { list, idx: Map(kode -> index) }
function members() {
  if (!memberCache) {
    const list = readJson(FILE_MEMBERS, []);
    memberCache = { list, idx: new Map(list.map((x, i) => [normKode(x.kode), i])) };
  }
  return memberCache;
}
function cariMember(kode) {
  const c = members(); const i = c.idx.get(normKode(kode));
  return i === undefined ? null : c.list[i];
}
function simpanMembers(list) {
  fs.writeFileSync(FILE_MEMBERS + '.tmp', JSON.stringify(list));
  fs.renameSync(FILE_MEMBERS + '.tmp', FILE_MEMBERS);
  memberCache = null;
}
const riwayatMember = new RiwayatMember(DATA_DIR);

/* ---------------- Sesi sederhana (token di memori) ---------------- */
const sessions = new Map(); // token -> { role, kode, exp }
const SESSION_MS = 2 * 60 * 60 * 1000;
const gagalLogin = new Map(); // ip -> { n, until }
function createSession(role, kode) {
  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, { role, kode, exp: Date.now() + SESSION_MS });
  return token;
}
function getSession(req, role) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const s = sessions.get(token);
  if (!s || s.exp < Date.now() || s.role !== role) return null;
  return s;
}

/* ---------------- Utilitas HTTP ---------------- */
function send(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 2e6) req.destroy(); });
    req.on('end', () => { try { resolve(body ? JSON.parse(body) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
function serveStatic(req, res, pathname) {
  if (pathname === '/') pathname = '/index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, pathname));
  if (!file.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Halaman tidak ditemukan'); }
    res.writeHead(200, { 'Content-Type': (MIME[path.extname(file)] || 'application/octet-stream') + '; charset=utf-8' });
    res.end(buf);
  });
}
function readRaw(req, max) {
  return new Promise((resolve, reject) => {
    const parts = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > max) { reject(new Error('File terlalu besar.')); req.destroy(); } else parts.push(c); });
    req.on('end', () => resolve(Buffer.concat(parts)));
    req.on('error', reject);
  });
}
const clean = (v, max = 300) => String(v ?? '').trim().slice(0, max);

/* ---------------- Rekap untuk dashboard ---------------- */
function inRange(r, from, to) {
  const d = r.waktu_isi.slice(0, 10);
  return (!from || d >= from) && (!to || d <= to);
}
function rekap(responses) {
  const counts = Object.fromEntries(KATEGORI.map((k) => [k.key, 0]));
  const items = Object.fromEntries(KATEGORI.map((k) => [k.key, {}]));
  const rusakSumber = { Klik: 0, IGR: 0 };
  const perBulan = {};
  const rating = [0, 0, 0, 0, 0];
  let totalKeluhan = 0;

  for (const r of responses) {
    const bulan = r.waktu_isi.slice(0, 7);
    perBulan[bulan] ??= { responden: 0, keluhan: 0, ...Object.fromEntries(KATEGORI.map((k) => [k.key, 0])) };
    perBulan[bulan].responden++;
    for (const k of KATEGORI) {
      const ans = r.keluhan[k.key];
      if (!ans || !ans.ada) continue;
      counts[k.key]++; totalKeluhan++;
      perBulan[bulan].keluhan++; perBulan[bulan][k.key]++;
      const nama = (ans.barang || '').trim().toUpperCase();
      if (nama) items[k.key][nama] = (items[k.key][nama] || 0) + 1;
      if (k.key === 'barang_rusak' && rusakSumber[ans.sumber] !== undefined) rusakSumber[ans.sumber]++;
    }
    if (r.kepuasan >= 1 && r.kepuasan <= 5) rating[r.kepuasan - 1]++;
  }

  // Pareto: urutkan menurun + persentase kumulatif
  const sorted = KATEGORI.map((k) => ({ key: k.key, label: k.label, jumlah: counts[k.key] }))
    .sort((a, b) => b.jumlah - a.jumlah);
  let cum = 0;
  const pareto = sorted.map((s) => {
    cum += s.jumlah;
    return { ...s, persen: totalKeluhan ? (s.jumlah / totalKeluhan) * 100 : 0, kumulatif: totalKeluhan ? (cum / totalKeluhan) * 100 : 0 };
  });

  const topItems = Object.fromEntries(KATEGORI.map((k) => [k.key,
    Object.entries(items[k.key]).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([nama, jumlah]) => ({ nama, jumlah }))]));

  const nRating = rating.reduce((a, b) => a + b, 0);
  const avg = nRating ? rating.reduce((s, c, i) => s + c * (i + 1), 0) / nRating : 0;
  const puas = nRating ? ((rating[3] + rating[4]) / nRating) * 100 : 0;

  return {
    kategori: KATEGORI,
    totalResponden: responses.length,
    totalKeluhan,
    pareto,
    topItems,
    rusakSumber,
    tren: Object.keys(perBulan).sort().map((b) => ({ bulan: b, ...perBulan[b] })),
    kepuasan: { distribusi: rating, rataRata: avg, persenPuas: puas, n: nRating },
  };
}

/* ---------------- Routing API ---------------- */
async function api(req, res, url) {
  const p = url.pathname;
  const m = req.method;

  // 1) Login member dengan kode member
  if (p === '/api/member/login' && m === 'POST') {
    const { kode } = await readBody(req);
    const k = normKode(kode);
    if (!k) return send(res, 400, { error: 'Kode member wajib diisi.' });
    const member = cariMember(k);
    if (!member) return send(res, 404, { error: 'Kode member tidak terdaftar. Silakan hubungi Member Service.' });
    if (member.aktif === false) return send(res, 403, { error: 'Kode member tidak aktif.' });
    const last = readJson(FILE_RESPONSES, []).filter((r) => r.kode === k).pop();
    return send(res, 200, { token: createSession('member', k), member: { kode: k, nama: member.nama }, terakhirIsi: last ? last.waktu_isi : null });
  }

  // 2) Kirim kuisioner
  if (p === '/api/member/kuisioner' && m === 'POST') {
    const s = getSession(req, 'member');
    if (!s) return send(res, 401, { error: 'Sesi berakhir. Silakan masukkan kode member kembali.' });
    const b = await readBody(req);
    const tgl = clean(b.terakhir_belanja, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) return send(res, 400, { error: 'Tanggal terakhir belanja wajib diisi.' });
    const kepuasan = Number(b.kepuasan);
    if (!(kepuasan >= 1 && kepuasan <= 5)) return send(res, 400, { error: 'Pilih tingkat kepuasan (1-5).' });

    const keluhan = {};
    for (const k of KATEGORI) {
      const a = (b.keluhan || {})[k.key] || {};
      const ada = a.ada === true;
      keluhan[k.key] = { ada, barang: ada ? clean(a.barang) : '' };
      if (k.key === 'barang_rusak') keluhan[k.key].sumber = ada && ['Klik', 'IGR'].includes(a.sumber) ? a.sumber : '';
      if (ada && !keluhan[k.key].barang) return send(res, 400, { error: `Mohon isi keterangan untuk "${k.label}".` });
    }
    const member = cariMember(s.kode) || {};
    const all = readJson(FILE_RESPONSES, []);
    const rec = {
      id: crypto.randomUUID(),
      kode: s.kode,
      nama: member.nama || '',
      waktu_isi: new Date().toISOString(),
      terakhir_belanja: tgl,
      keluhan,
      kepuasan,
      saran: clean(b.saran, 1000),
    };
    all.push(rec);
    writeJson(FILE_RESPONSES, all);
    sessions.delete((req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
    return send(res, 201, { ok: true, id: rec.id });
  }

  // 3) Login admin
  if (p === '/api/admin/login' && m === 'POST') {
    // Batasi tebak PIN: 5x salah -> diblokir 15 menit per alamat IP
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const f = gagalLogin.get(ip) || { n: 0, until: 0 };
    if (f.until > Date.now()) return send(res, 429, { error: 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.' });
    const { pin } = await readBody(req);
    if (String(pin) !== ADMIN_PIN) {
      f.n++; if (f.n >= 5) { f.n = 0; f.until = Date.now() + 15 * 60 * 1000; }
      gagalLogin.set(ip, f);
      return send(res, 401, { error: 'PIN admin salah.' });
    }
    gagalLogin.delete(ip);
    return send(res, 200, { token: createSession('admin', 'ADMIN') });
  }

  // --- endpoint admin di bawah ini butuh token admin ---
  if (p.startsWith('/api/admin/')) {
    if (!getSession(req, 'admin')) return send(res, 401, { error: 'Silakan login admin.' });
    const from = url.searchParams.get('from') || '';
    const to = url.searchParams.get('to') || '';
    const responses = readJson(FILE_RESPONSES, []).filter((r) => inRange(r, from, to));

    if (p === '/api/admin/rekap' && m === 'GET') return send(res, 200, rekap(responses));

    if (p === '/api/admin/responses' && m === 'GET') return send(res, 200, responses.slice().reverse());

    if (p === '/api/admin/export.csv' && m === 'GET') {
      const head = ['waktu_isi', 'kode', 'nama', 'terakhir_belanja',
        ...KATEGORI.flatMap((k) => k.key === 'barang_rusak' ? [k.key, k.key + '_barang', k.key + '_sumber'] : [k.key, k.key + '_barang']),
        'kepuasan', 'saran'];
      const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
      const rows = responses.map((r) => [r.waktu_isi, r.kode, r.nama, r.terakhir_belanja,
        ...KATEGORI.flatMap((k) => {
          const a = r.keluhan[k.key] || {};
          const base = [a.ada ? 'YA' : 'TIDAK', a.barang];
          return k.key === 'barang_rusak' ? [...base, a.sumber] : base;
        }), r.kepuasan, r.saran].map(esc).join(','));
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="rekap-keluhan.csv"' });
      return res.end('\ufeff' + [head.join(','), ...rows].join('\n'));
    }

    // Daftar member dengan pencarian (dibatasi agar ringan walau puluhan ribu member)
    if (p === '/api/admin/members' && m === 'GET') {
      const q = normKode(url.searchParams.get('q'));
      const limit = Math.min(Number(url.searchParams.get('limit')) || 100, 500);
      const { list } = members();
      const cocok = q ? list.filter((x) => x.kode.includes(q) || String(x.nama || '').toUpperCase().includes(q)) : list;
      return send(res, 200, { total: list.length, aktif: list.filter((x) => x.aktif !== false).length, ditemukan: cocok.length, items: cocok.slice(0, limit) });
    }

    /* ----- Import data member dari Excel (Pemetaan) + riwayat ----- */
    if (p === '/api/admin/import-member' && m === 'POST') {
      let buf = await readRaw(req, 400 * 1024 * 1024);
      if (req.headers['x-gzip'] === '1') buf = zlib.gunzipSync(buf);
      const namaFile = clean(url.searchParams.get('file') || 'import.xls', 200);
      const mode = url.searchParams.get('mode') === 'ganti' ? 'ganti' : 'perbarui';
      let hasil;
      try { hasil = riwayatMember.importFile(buf, namaFile, mode); }
      catch (e) { return send(res, 400, { error: e.message }); }
      // Perbarui daftar login member (member yang ditambah manual tetap ada)
      const list = members().list.slice();
      const idx = new Map(list.map((x, i) => [normKode(x.kode), i]));
      for (const x of hasil.memberLogin) {
        if (idx.has(x.kode)) list[idx.get(x.kode)] = { ...list[idx.get(x.kode)], ...x };
        else { idx.set(x.kode, list.length); list.push(x); }
      }
      for (const k of hasil.nonaktifKode) if (idx.has(k)) list[idx.get(k)].aktif = false;
      simpanMembers(list);
      return send(res, 200, { ...hasil.ringkasan, totalMember: list.length });
    }
    if (p === '/api/admin/import-member' && m === 'GET') {
      return send(res, 200, { imports: riwayatMember.daftarImport().reverse(), ukuran: riwayatMember.ukuranPenyimpanan(), jumlahMaster: Object.keys(riwayatMember.master().member).length });
    }
    let mm;
    if ((mm = p.match(/^\/api\/admin\/import-member\/([\w-]+)\/(file|perubahan\.csv)$/)) && m === 'GET') {
      if (mm[2] === 'file') {
        const f = riwayatMember.fileAsli(mm[1]);
        if (!f) return send(res, 404, { error: 'File backup tidak ditemukan.' });
        res.writeHead(200, { 'Content-Type': 'application/vnd.ms-excel', 'Content-Disposition': `attachment; filename="${encodeURIComponent(f.nama)}"` });
        return res.end(f.buf);
      }
      const csv = riwayatMember.perubahanCsv(mm[1]);
      if (!csv) return send(res, 404, { error: 'Data perubahan tidak ditemukan.' });
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="perubahan-member-${mm[1]}.csv"` });
      return res.end(csv);
    }
    if ((mm = p.match(/^\/api\/admin\/import-member\/([\w-]+)$/)) && m === 'DELETE') {
      return riwayatMember.hapusImport(mm[1]) ? send(res, 200, { ok: true }) : send(res, 404, { error: 'Import tidak ditemukan.' });
    }
    if (p === '/api/admin/member-master.csv' && m === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="backup-data-member-${new Date().toISOString().slice(0, 10)}.csv"` });
      return res.end(riwayatMember.masterCsv());
    }
    if ((mm = p.match(/^\/api\/admin\/member-riwayat\/(.+)$/)) && m === 'GET') {
      const kode = normKode(decodeURIComponent(mm[1]));
      const r = riwayatMember.riwayat(kode);
      const login = cariMember(kode);
      if (!r && !login) return send(res, 404, { error: `Member ${kode} tidak ditemukan.` });
      const responden = readJson(FILE_RESPONSES, []).filter((x) => x.kode === kode).map((x) => ({ waktu_isi: x.waktu_isi, kepuasan: x.kepuasan, keluhan: Object.keys(x.keluhan).filter((k) => x.keluhan[k].ada) }));
      return send(res, 200, { kode, login, ...(r || { profil: [], riwayat: [] }), kuisioner: responden });
    }

    // Tambah / impor member. Body: { members: [{kode, nama}] }
    if (p === '/api/admin/members' && m === 'POST') {
      const { members } = await readBody(req);
      if (!Array.isArray(members)) return send(res, 400, { error: 'Format data salah.' });
      const list = members().list.slice();
      const idx = new Map(list.map((x, i) => [normKode(x.kode), i]));
      let tambah = 0, ubah = 0;
      for (const x of members) {
        const k = normKode(x.kode);
        if (!k) continue;
        const rec = { kode: k, nama: clean(x.nama, 100), aktif: true };
        if (idx.has(k)) { list[idx.get(k)] = { ...list[idx.get(k)], ...rec }; ubah++; } else { idx.set(k, list.length); list.push(rec); tambah++; }
      }
      simpanMembers(list);
      return send(res, 200, { tambah, ubah, total: list.length });
    }

    if (p.startsWith('/api/admin/members/') && m === 'DELETE') {
      const k = normKode(decodeURIComponent(p.split('/').pop()));
      const list = members().list.filter((x) => normKode(x.kode) !== k);
      simpanMembers(list);
      return send(res, 200, { total: list.length });
    }
  }

  return send(res, 404, { error: 'Endpoint tidak ditemukan.' });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    serveStatic(req, res, decodeURIComponent(url.pathname));
  } catch (e) {
    console.error(e);
    send(res, 500, { error: 'Terjadi kesalahan pada server.' });
  }
}).listen(PORT, () => {
  console.log(`Dashboard Keluhan berjalan di http://localhost:${PORT}`);
  console.log(`Folder data: ${DATA_DIR}`);
  console.log(`Admin: http://localhost:${PORT}/admin.html  (PIN: ${ADMIN_PIN === 'admin123' ? 'admin123 — ganti lewat ADMIN_PIN' : 'sesuai ADMIN_PIN'})`);
});
