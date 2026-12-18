// Fungsi bantu yang dipakai semua halaman
async function apiFetch(url, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Terjadi kesalahan (' + res.status + ').');
    err.status = res.status;
    throw err;
  }
  return data;
}

function showAlert(el, msg, type = 'err') {
  el.className = 'alert ' + type + ' show';
  el.textContent = msg;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
function fmtTanggal(iso, jam = false) {
  if (!iso) return '-';
  const d = new Date(iso.length === 10 ? iso + 'T00:00:00' : iso);
  let s = d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear();
  if (jam) s += ', ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  return s;
}
function fmtBulan(ym) {
  const [y, m] = ym.split('-');
  return BULAN[Number(m) - 1] + ' ' + y;
}
