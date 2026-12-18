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
  ['tabRingkasan', 'tabData', 'tabMember'].forEach((t) => $(t).classList.toggle('hidden', t !== b.dataset.tab));
  document.querySelector('.filter').classList.toggle('hidden', b.dataset.tab === 'tabMember');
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
  await Promise.all([muatRekap(), muatData(), muatMember()]);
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
let daftarMember = [];
async function muatMember() {
  daftarMember = await adminGet('/api/admin/members');
  tampilMember();
}
function tampilMember() {
  const q = $('cariMember').value.trim().toUpperCase();
  const list = daftarMember.filter((m) => !q || m.kode.includes(q) || (m.nama || '').toUpperCase().includes(q));
  $('jmlMember').textContent = daftarMember.length;
  $('tblMember').innerHTML = list.map((m) => {
    const link = `${location.origin}/?kode=${encodeURIComponent(m.kode)}`;
    return `<tr><td><b>${esc(m.kode)}</b></td><td>${esc(m.nama)}</td>
      <td><button class="btn small" data-salin="${esc(link)}">Salin link</button></td>
      <td><button class="btn small danger" data-hapus="${esc(m.kode)}">Hapus</button></td></tr>`;
  }).join('') || '<tr><td colspan="4" class="muted">Belum ada member.</td></tr>';
}
$('cariMember').addEventListener('input', tampilMember);
$('tblMember').addEventListener('click', async (e) => {
  const salin = e.target.dataset.salin, hapus = e.target.dataset.hapus;
  if (salin) {
    await navigator.clipboard.writeText(salin).catch(() => prompt('Salin link berikut:', salin));
    e.target.textContent = 'Tersalin ✓';
    setTimeout(() => (e.target.textContent = 'Salin link'), 1500);
  }
  if (hapus && confirm(`Hapus member ${hapus}?`)) {
    await apiFetch('/api/admin/members/' + encodeURIComponent(hapus), { method: 'DELETE', token });
    muatMember();
  }
});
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
