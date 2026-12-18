// Grafik SVG sederhana tanpa library (bisa jalan offline di komputer toko)
const WARNA_KATEGORI = {
  harga_berbeda: '#1565c0',
  barang_kosong: '#0e3a66',
  barang_rusak: '#d32f2f',
  promo_tidak_sesuai: '#ffb800',
  pelayanan_toko: '#2a9d8f',
};

function niceMax(v) {
  if (v <= 5) return 5;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 1.5, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return v;
}
function wrapLabel(t, max = 14) {
  const words = t.split(' '); const lines = [''];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    if ((cur + ' ' + w).trim().length > max && cur) lines.push(w); else lines[lines.length - 1] = (cur + ' ' + w).trim();
  }
  return lines.slice(0, 2);
}
const kosong = (msg = 'Belum ada data pada periode ini.') =>
  `<p class="muted" style="padding:2rem 0;text-align:center">${msg}</p>`;

/** Diagram Pareto: batang (menurun) + garis % kumulatif + garis batas 80% */
function renderPareto(el, pareto) {
  const total = pareto.reduce((s, p) => s + p.jumlah, 0);
  if (!total) return (el.innerHTML = kosong());
  const W = 640, H = 340, L = 44, R = 46, T = 20, B = 58;
  const cw = W - L - R, ch = H - T - B;
  const ymax = niceMax(Math.max(...pareto.map((p) => p.jumlah)));
  const bw = cw / pareto.length;
  const y = (v) => T + ch - (v / ymax) * ch;
  const yp = (pct) => T + ch - (pct / 100) * ch;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Diagram Pareto keluhan">`;
  for (let i = 0; i <= 5; i++) {
    const v = (ymax / 5) * i, yy = y(v);
    s += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" stroke="#e2e6eb"/>`;
    s += `<text x="${L - 8}" y="${yy + 4}" font-size="11" text-anchor="end" fill="#6b7785">${+v.toFixed(1)}</text>`;
    s += `<text x="${W - R + 8}" y="${yp(i * 20) + 4}" font-size="11" fill="#6b7785">${i * 20}%</text>`;
  }
  s += `<line x1="${L}" x2="${W - R}" y1="${yp(80)}" y2="${yp(80)}" stroke="#ffb800" stroke-width="2" stroke-dasharray="6 4"/>`;
  pareto.forEach((p, i) => {
    const x = L + i * bw + bw * 0.15, w = bw * 0.7, yy = y(p.jumlah);
    s += `<rect x="${x}" y="${yy}" width="${w}" height="${T + ch - yy}" rx="6" fill="#1565c0"><title>${esc(p.label)}: ${p.jumlah} keluhan (${p.persen.toFixed(1)}%)</title></rect>`;
    s += `<text x="${x + w / 2}" y="${yy - 6}" font-size="12" font-weight="700" text-anchor="middle" fill="#0e3a66">${p.jumlah}</text>`;
    wrapLabel(p.label).forEach((ln, j) => {
      s += `<text x="${x + w / 2}" y="${T + ch + 18 + j * 14}" font-size="11" text-anchor="middle" fill="#1d2b3a">${esc(ln)}</text>`;
    });
  });
  const pts = pareto.map((p, i) => `${L + i * bw + bw / 2},${yp(p.kumulatif)}`).join(' ');
  s += `<polyline points="${pts}" fill="none" stroke="#d32f2f" stroke-width="2.5"/>`;
  pareto.forEach((p, i) => {
    const cx = L + i * bw + bw / 2, cy = yp(p.kumulatif);
    s += `<circle cx="${cx}" cy="${cy}" r="4" fill="#fff" stroke="#d32f2f" stroke-width="2"><title>Kumulatif ${p.kumulatif.toFixed(1)}%</title></circle>`;
  });
  el.innerHTML = s + '</svg>';
}

/** Tren per bulan: batang bertumpuk per kategori */
function renderTren(el, legendEl, tren, kategori) {
  legendEl.innerHTML = kategori.map((k) => `<span><i style="background:${WARNA_KATEGORI[k.key]}"></i>${esc(k.label)}</span>`).join('');
  if (!tren.length) return (el.innerHTML = kosong());
  const W = 640, H = 300, L = 40, R = 16, T = 16, B = 40;
  const cw = W - L - R, ch = H - T - B;
  const ymax = niceMax(Math.max(1, ...tren.map((t) => t.keluhan)));
  const bw = cw / Math.max(tren.length, 4);
  const y = (v) => T + ch - (v / ymax) * ch;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Tren keluhan per bulan">`;
  for (let i = 0; i <= 5; i++) {
    const v = (ymax / 5) * i;
    s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#e2e6eb"/>`;
    s += `<text x="${L - 8}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#6b7785">${+v.toFixed(1)}</text>`;
  }
  tren.forEach((t, i) => {
    const x = L + i * bw + bw * 0.2, w = bw * 0.6;
    let acc = 0;
    for (const k of kategori) {
      const v = t[k.key]; if (!v) continue;
      const y1 = y(acc + v), y0 = y(acc);
      s += `<rect x="${x}" y="${y1}" width="${w}" height="${y0 - y1}" fill="${WARNA_KATEGORI[k.key]}"><title>${fmtBulan(t.bulan)} — ${esc(k.label)}: ${v}</title></rect>`;
      acc += v;
    }
    s += `<text x="${x + w / 2}" y="${y(acc) - 6}" font-size="12" font-weight="700" text-anchor="middle" fill="#0e3a66">${acc}</text>`;
    s += `<text x="${x + w / 2}" y="${T + ch + 18}" font-size="11" text-anchor="middle" fill="#1d2b3a">${fmtBulan(t.bulan)}</text>`;
    s += `<text x="${x + w / 2}" y="${T + ch + 32}" font-size="10" text-anchor="middle" fill="#6b7785">${t.responden} resp.</text>`;
  });
  el.innerHTML = s + '</svg>';
}

/** Distribusi kepuasan: batang horizontal 1-5 */
function renderKepuasan(el, kep) {
  if (!kep.n) return (el.innerHTML = kosong());
  const label = ['Sangat tidak puas', 'Tidak puas', 'Cukup', 'Puas', 'Sangat puas'];
  const warna = ['#d32f2f', '#ef6c00', '#9e9e9e', '#42a5f5', '#1565c0'];
  const W = 420, rowH = 40, L = 130, R = 60, H = rowH * 5 + 10;
  const max = Math.max(...kep.distribusi);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Distribusi kepuasan">`;
  for (let i = 4; i >= 0; i--) {
    const yy = (4 - i) * rowH + 8, v = kep.distribusi[i];
    const w = max ? ((W - L - R) * v) / max : 0;
    s += `<text x="${L - 10}" y="${yy + 19}" font-size="12" text-anchor="end" fill="#1d2b3a">${i + 1} · ${label[i]}</text>`;
    s += `<rect x="${L}" y="${yy + 4}" width="${W - L - R}" height="22" rx="5" fill="#f1f3f6"/>`;
    s += `<rect x="${L}" y="${yy + 4}" width="${w}" height="22" rx="5" fill="${warna[i]}"/>`;
    s += `<text x="${L + w + 6}" y="${yy + 20}" font-size="12" font-weight="700" fill="#0e3a66">${v} (${((v / kep.n) * 100).toFixed(0)}%)</text>`;
  }
  el.innerHTML = s + '</svg>';
}
