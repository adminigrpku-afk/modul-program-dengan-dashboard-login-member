// Logika halaman Dashboard Monitoring (admin)
const $ = (id) => document.getElementById(id);
let token = sessionStorage.getItem('adminToken');

/* ---------- Login / logout ---------- */
function tampilDashboard() {
  $('viewLogin').classList.add('hidden');
  $('viewDash').classList.remove('hidden');
  muatSemua();
}
$('formAdmin').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const d = await apiFetch('/api/admin/login', { method: 'POST', body: { pin: $('pin').value } });
    token = d.token;
    sessionStorage.setItem('adminToken', token);
    tampilDashboard();
  } catch (err) { showAlert($('pesanLogin'), err.message); }
});
$('btnLogout').addEventListener('click', () => { sessionStorage.removeItem('adminToken'); location.reload(); });
$('btnCetak').addEventListener('click', () => window.print());

async function adminGet(url) {
  try { return await apiFetch(url, { token }); }
  catch (err) {
    if (err.status === 401) { sessionStorage.removeItem('adminToken'); location.reload(); }
    throw err;
  }
}

/* ---------- Tab ---------- */
document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('active', x === b));
  ['tabRingkasan', 'tabData', 'tabMember', 'tabImport'].forEach((t) => $(t).classList.toggle('hidden', t !== b.dataset.tab));
  document.querySelector('.filter').classList.toggle('hidden', ['tabMember', 'tabImport'].includes(b.dataset.tab));
}));

/* ---------- Filter periode ---------- */
const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
$('fPreset').addEventListener('change', () => {
  const now = new Date(), v = $('fPreset').value;
  let dari = '', sampai = '';
  if (v === 'bulan') { dari = iso(new Date(now.getFullYear(), now.getMonth(), 1)); sampai = iso(now); }
  if (v === 'bulanlalu') { dari = iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)); sampai = iso(new Date(now.getFullYear(), now.getMonth(), 0)); }
  if (v === '30') { dari = iso(new Date(now - 29 * 864e5)); sampai = iso(now); }
  if (v === 'tahun') { dari = iso(new Date(now.getFullYear(), 0, 1)); sampai = iso(now); }
  $('fDari').value = dari; $('fSampai').value = sampai;
  muatSemua();
});
$('btnTerapkan').addEventListener('click', () => { $('fPreset').value = ''; muatSemua(); });
const qs = () => `?from=${$('fDari').value}&to=${$('fSampai').value}`;

$('btnExport').addEventListener('click', async (e) => {
  e.preventDefault();
  const res = await fetch('/api/admin/export.csv' + qs(), { headers: { Authorization: 'Bearer ' + token } });
  if (!res.ok) return alert('Gagal export data.');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await res.blob());
  a.download = `rekap-keluhan-${$('fDari').value || 'awal'}_sd_${$('fSampai').value || 'akhir'}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
});

/* ---------- Muat data ---------- */
async function muatSemua() {
  await Promise.all([muatRekap(), muatData(), muatMember(), muatImport()]);
}

async function muatRekap() {
  const r = await adminGet('/api/admin/rekap' + qs());
  $('kResponden').textContent = r.totalResponden;
  $('kKeluhan').textContent = r.totalKeluhan;
  $('kKeluhanKet').textContent = r.totalResponden ? `rata-rata ${(r.totalKeluhan / r.totalResponden).toFixed(2)} keluhan / responden` : '-';
  const top = r.pareto[0];
  $('kTop').textContent = top && top.jumlah ? top.label : '-';
  $('kTopKet').textContent = top && top.jumlah ? `${top.jumlah} keluhan (${top.persen.toFixed(0)}% dari total)` : 'belum ada keluhan';
  $('kPuas').textContent = r.kepuasan.n ? r.kepuasan.persenPuas.toFixed(0) + '%' : '-';
  $('kPuasKet').textContent = r.kepuasan.n ? `puas/sangat puas · rata-rata ${r.kepuasan.rataRata.toFixed(2)} dari 5` : 'belum ada penilaian';

  // Tabel rekap (format seperti "Hasil yang diharapkan")
  $('tblRekap').innerHTML = r.pareto.map((p) => `<tr>
      <td><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${WARNA_KATEGORI[p.key]};margin-right:.4rem"></i>${esc(p.label)}</td>
      <td class="num"><b>${p.jumlah}</b></td><td class="num">${p.persen.toFixed(1)}%</td><td class="num">${p.kumulatif.toFixed(1)}%</td></tr>`).join('');
  $('tblTotal').textContent = r.totalKeluhan;
  const rs = r.rusakSumber;
  $('infoRusak').textContent = rs.Klik + rs.IGR ? `Barang rusak: ${rs.IGR} dari toko (IGR), ${rs.Klik} dari Klik Indogrosir.` : '';

  renderPareto($('chartPareto'), r.pareto);
  renderTren($('chartTren'), $('legendTren'), r.tren, r.kategori);
  renderKepuasan($('chartPuas'), r.kepuasan);

  $('topItems').innerHTML = r.kategori.map((k) => `<div>
      <h3>${esc(k.label)}</h3>
      ${r.topItems[k.key].length ? '<ol>' + r.topItems[k.key].map((x) => `<li>${esc(x.nama)} <span class="muted">(${x.jumlah})</span></li>`).join('') + '</ol>' : '<p class="muted">-</p>'}
    </div>`).join('');
}

const LABEL_SINGKAT = { harga_berbeda: 'Harga beda', barang_kosong: 'Barkos', barang_rusak: 'Rusak', promo_tidak_sesuai: 'Promo', pelayanan_toko: 'Pelayanan' };
async function muatData() {
  const rows = await adminGet('/api/admin/responses' + qs());
  $('jmlData').textContent = rows.length;
  $('tblData').innerHTML = rows.length ? rows.map((r) => {
    const kel = Object.entries(r.keluhan).filter(([, v]) => v.ada)
      .map(([k, v]) => `<div><span class="tag">${LABEL_SINGKAT[k]}${v.sumber ? ' · ' + v.sumber : ''}</span>${esc(v.barang)}</div>`).join('') || '<span class="muted">Tidak ada</span>';
    return `<tr><td>${fmtTanggal(r.waktu_isi, true)}</td><td>${esc(r.kode)}</td><td>${esc(r.nama)}</td>
      <td>${fmtTanggal(r.terakhir_belanja)}</td><td>${kel}</td><td class="num">${r.kepuasan}/5</td><td>${esc(r.saran) || '<span class="muted">-</span>'}</td></tr>`;
  }).join('') : '<tr><td colspan="7" class="muted">Belum ada data pada periode ini.</td></tr>';
}

/* ---------- Member ---------- */
let timerCari;
async function muatMember() {
  const q = $('cariMember').value.trim();
  const r = await adminGet('/api/admin/members?limit=100&q=' + encodeURIComponent(q));
  $('jmlMember').textContent = r.total.toLocaleString('id-ID');
  $('infoCari').textContent = `${r.aktif.toLocaleString('id-ID')} aktif · ` +
    (q ? `${r.ditemukan.toLocaleString('id-ID')} cocok dengan "${q}"` : 'ketik kode / nama untuk mencari') +
    (r.ditemukan > r.items.length ? ` · menampilkan ${r.items.length} pertama` : '');
  $('tblMember').innerHTML = r.items.map((m) => {
    const link = `${location.origin}/?kode=${encodeURIComponent(m.kode)}`;
    return `<tr><td><button class="link-kode" data-riwayat="${esc(m.kode)}">${esc(m.kode)}</button></td><td>${esc(m.nama)}</td>
      <td>${esc(m.kategori || '')}</td>
      <td><span class="status ${m.aktif === false ? 'off' : ''}">${m.aktif === false ? 'Nonaktif' : 'Aktif'}</span></td>
      <td><button class="btn small" data-salin="${esc(link)}">Salin link</button></td>
      <td><button class="btn small danger" data-hapus="${esc(m.kode)}">Hapus</button></td></tr>`;
  }).join('') || '<tr><td colspan="6" class="muted">Tidak ada member.</td></tr>';
}
$('cariMember').addEventListener('input', () => { clearTimeout(timerCari); timerCari = setTimeout(muatMember, 300); });
$('tblMember').addEventListener('click', async (e) => {
  const salin = e.target.dataset.salin, hapus = e.target.dataset.hapus, rw = e.target.dataset.riwayat;
  if (rw) return bukaRiwayat(rw);
  if (salin) {
    await navigator.clipboard.writeText(salin).catch(() => prompt('Salin link berikut:', salin));
    e.target.textContent = 'Tersalin ✓';
    setTimeout(() => (e.target.textContent = 'Salin link'), 1500);
  }
  if (hapus && confirm(`Hapus member ${hapus} dari daftar login?`)) {
    await apiFetch('/api/admin/members/' + encodeURIComponent(hapus), { method: 'DELETE', token });
    muatMember();
  }
});

/* ---------- Riwayat satu member ---------- */
const JENIS = { baru: 'Pertama kali tercatat (import)', ubah: 'Data berubah', nonaktif: 'Tidak ada di data import → nonaktif', 'aktif-kembali': 'Muncul lagi di data import → aktif' };
const LABEL_KEL = { harga_berbeda: 'Harga beda', barang_kosong: 'Barkos', barang_rusak: 'Rusak', promo_tidak_sesuai: 'Promo', pelayanan_toko: 'Pelayanan' };
async function bukaRiwayat(kode) {
  const panel = $('panelRiwayat');
  panel.classList.remove('hidden');
  $('rwJudul').textContent = 'Riwayat Member ' + kode;
  $('rwInfo').textContent = 'Memuat…'; $('rwTimeline').innerHTML = ''; $('rwProfil').innerHTML = ''; $('rwKuis').innerHTML = '';
  panel.scrollIntoView({ behavior: 'smooth' });
  try {
    const r = await adminGet('/api/admin/member-riwayat/' + encodeURIComponent(kode));
    const nama = r.login?.nama || (r.profil.find(([k]) => k === 'NAMA MEMBER') || [])[1] || '';
    $('rwJudul').textContent = `Riwayat Member ${r.kode}${nama ? ' — ' + nama : ''}`;
    $('rwInfo').innerHTML = r.pertama
      ? `Status: <span class="status ${r.aktif ? '' : 'off'}">${r.aktif ? 'Aktif' : 'Nonaktif'}</span> · pertama tercatat ${fmtTanggal(r.pertama, true)} · terakhir ada di import ${fmtTanggal(r.terakhir, true)}`
      : 'Member ini ditambahkan manual (belum pernah ada di file import).';
    $('rwTimeline').innerHTML = r.riwayat.map((x) => `<li><div class="tgl">${x.waktu ? fmtTanggal(x.waktu, true) : '-'}</div>
        <div>${JENIS[x.jenis] || x.jenis} <span class="muted">${esc(x.file)}</span></div>
        ${x.ubah ? '<div class="ubah">' + Object.entries(x.ubah).map(([k, [a, b]]) => `<div><b>${esc(k)}</b>: <del>${esc(a) || '(kosong)'}</del> → <ins>${esc(b) || '(kosong)'}</ins></div>`).join('') + '</div>' : ''}
      </li>`).join('') || '<li class="muted">Belum ada riwayat.</li>';
    $('rwProfil').innerHTML = r.profil.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v) || '<span class="muted">-</span>'}</td></tr>`).join('') ||
      '<tr><td class="muted">Belum ada data dari import.</td></tr>';
    $('rwKuis').innerHTML = r.kuisioner.length
      ? '<ul style="margin:0;padding-left:1.1rem;font-size:.9rem">' + r.kuisioner.reverse().map((k) => `<li>${fmtTanggal(k.waktu_isi, true)} · kepuasan ${k.kepuasan}/5 · ${k.keluhan.map((x) => `<span class="tag">${LABEL_KEL[x]}</span>`).join('') || 'tanpa keluhan'}</li>`).join('') + '</ul>'
      : '<p class="muted">Belum pernah mengisi kuisioner.</p>';
  } catch (err) { $('rwInfo').textContent = err.message; }
}
$('rwTutup').addEventListener('click', () => $('panelRiwayat').classList.add('hidden'));

/* ---------- Import member dari Excel ---------- */
let fileDipilih = null;
const fmtUkuran = (b) => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.ceil(b / 1024) + ' KB';
function pilihFile(f) {
  fileDipilih = f || null;
  $('namaFile').textContent = f ? `${f.name} (${fmtUkuran(f.size)})` : 'Belum ada file dipilih';
  $('btnUpload').disabled = !f;
}
$('fileImport').addEventListener('change', (e) => pilihFile(e.target.files[0]));
const dz = $('dropZone');
['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('drag'); }));
['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('drag'); }));
dz.addEventListener('drop', (e) => pilihFile(e.dataTransfer.files[0]));
document.querySelectorAll('input[name=modeImport]').forEach((r) => r.addEventListener('change', () => {
  $('ketMode').innerHTML = r.value === 'ganti'
    ? '⚠️ Pakai hanya jika file berisi <b>SELURUH</b> member. Member yang sebelumnya pernah diimport tetapi tidak ada di file ini akan <b>dinonaktifkan</b> (tidak bisa mengisi kuisioner). Datanya tidak dihapus.'
    : 'Member baru ditambahkan, member yang sudah ada diperbarui. Member yang tidak ada di file <b>tidak</b> diubah. Aman untuk file sebagian (per outlet / per wilayah).';
}));

$('btnUpload').addEventListener('click', async () => {
  if (!fileDipilih) return;
  const mode = document.querySelector('input[name=modeImport]:checked').value;
  if (mode === 'ganti' && !confirm('Mode "Data lengkap" akan menonaktifkan member yang tidak ada di file ini. Lanjutkan?')) return;
  const btn = $('btnUpload'); btn.disabled = true;
  $('hasilImport').innerHTML = '';
  try {
    let body = fileDipilih, headers = { Authorization: 'Bearer ' + token };
    // Kompres dulu di browser (file 60 MB → ± 5 MB) supaya upload lewat HP / internet lebih cepat
    if (window.CompressionStream) {
      showAlert($('pesanImport'), 'Menyiapkan file…', 'ok');
      body = await new Response(fileDipilih.stream().pipeThrough(new CompressionStream('gzip'))).blob();
      headers['X-Gzip'] = '1';
    }
    showAlert($('pesanImport'), `Mengupload ${fmtUkuran(body.size)} & memproses data… (bisa ± 1 menit untuk file besar)`, 'ok');
    const res = await fetch(`/api/admin/import-member?mode=${mode}&file=${encodeURIComponent(fileDipilih.name)}`, { method: 'POST', headers, body });
    const r = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(r.error || 'Import gagal (' + res.status + ').');
    showAlert($('pesanImport'), `Import berhasil: ${r.member.toLocaleString('id-ID')} member diproses dari "${r.file}".`, 'ok');
    const n = (v) => Number(v).toLocaleString('id-ID');
    $('hasilImport').innerHTML = `<div class="ringkas">
        <div><b>${n(r.member)}</b>member di file</div><div><b>${n(r.baru)}</b>member baru</div>
        <div><b>${n(r.berubah)}</b>data berubah</div><div><b>${n(r.sama)}</b>tidak berubah</div>
        ${r.nonaktif ? `<div><b>${n(r.nonaktif)}</b>dinonaktifkan</div>` : ''}${r.aktifKembali ? `<div><b>${n(r.aktifKembali)}</b>aktif kembali</div>` : ''}
        <div><b>${n(r.totalMember)}</b>total member terdaftar</div></div>
      ${r.duplikat ? `<p class="muted">⚠️ ${r.duplikat} kode member muncul lebih dari sekali di file (dipakai baris terakhir).</p>` : ''}
      ${r.tanpaKode ? `<p class="muted">⚠️ ${r.tanpaKode} baris tanpa kode member dilewati.</p>` : ''}
      ${r.kolomBerubah.length ? '<p class="muted">Kolom yang paling sering berubah: ' + r.kolomBerubah.map(([k, v]) => `${esc(k)} (${n(v)})`).join(', ') + '</p>' : ''}`;
    pilihFile(null); $('fileImport').value = '';
    muatImport(); muatMember();
  } catch (err) {
    showAlert($('pesanImport'), err.message);
  } finally { btn.disabled = !fileDipilih; }
});

async function unduh(url, namaDefault) {
  const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
  if (!res.ok) return alert('Gagal mengunduh file.');
  const cd = res.headers.get('Content-Disposition') || '';
  const nama = decodeURIComponent((cd.match(/filename="([^"]+)"/) || [])[1] || namaDefault);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await res.blob()); a.download = nama; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function muatImport() {
  const r = await adminGet('/api/admin/import-member');
  $('infoPenyimpanan').textContent = `${r.imports.length} kali import · ${r.jumlahMaster.toLocaleString('id-ID')} member tercatat di riwayat · penyimpanan backup ${fmtUkuran(r.ukuran)}`;
  $('tblImport').innerHTML = r.imports.map((x) => `<tr>
      <td>${fmtTanggal(x.waktu, true)}</td><td>${esc(x.file)}<div class="muted">${x.mode === 'ganti' ? 'Data lengkap' : 'Tambah & perbarui'} · ${fmtUkuran(x.ukuranFile)}</div></td>
      <td class="num">${x.member.toLocaleString('id-ID')}</td><td class="num">${x.baru.toLocaleString('id-ID')}</td>
      <td class="num">${x.berubah.toLocaleString('id-ID')}</td><td class="num">${x.nonaktif.toLocaleString('id-ID')}</td>
      <td style="white-space:nowrap"><button class="btn small" data-file="${x.id}">File asli</button> <button class="btn small" data-ubah="${x.id}">Perubahan</button></td>
      <td><button class="btn small danger" data-hapusimport="${x.id}" title="Hapus file backup import ini">Hapus</button></td></tr>`).join('')
    || '<tr><td colspan="8" class="muted">Belum pernah import.</td></tr>';
}
$('tblImport').addEventListener('click', async (e) => {
  const d = e.target.dataset;
  if (d.file) unduh(`/api/admin/import-member/${d.file}/file`, 'backup.xls');
  if (d.ubah) unduh(`/api/admin/import-member/${d.ubah}/perubahan.csv`, 'perubahan.csv');
  if (d.hapusimport && confirm('Hapus file backup & daftar perubahan import ini? Data member terbaru dan riwayat per member tetap tersimpan.')) {
    await apiFetch('/api/admin/import-member/' + d.hapusimport, { method: 'DELETE', token });
    muatImport();
  }
});
$('btnBackupMaster').addEventListener('click', (e) => { e.preventDefault(); unduh('/api/admin/member-master.csv', 'backup-data-member.csv'); });

$('btnImpor').addEventListener('click', async () => {
  const members = $('impor').value.split(/\r?\n/).map((l) => l.split(/[,;\t]/)).filter((c) => c[0] && c[0].trim())
    .map(([kode, ...nama]) => ({ kode, nama: nama.join(' ').trim() }));
  if (!members.length) return showAlert($('pesanMember'), 'Isi data member terlebih dahulu.');
  try {
    const r = await apiFetch('/api/admin/members', { method: 'POST', token, body: { members } });
    showAlert($('pesanMember'), `Berhasil: ${r.tambah} member baru, ${r.ubah} diperbarui. Total ${r.total} member.`, 'ok');
    $('impor').value = '';
    muatMember();
  } catch (err) { showAlert($('pesanMember'), err.message); }
});

if (token) tampilDashboard();
