/* Smart Analisa Baguyo — Mesin OMR + template cetak LJK F4 (v3.6).
   SATU sumber kebenaran: layout (buildLayout) dipakai untuk MENCETAK dan MEMBACA, sehingga geometri kertas
   yang dicetak selalu sama dengan yang dibaca pemindai. Kertas F4/Folio 215×330 mm.
   Isi LJK: identitas (Nama, Kelas, No. Urut 2 digit) • I. Pilihan Ganda (5 baris × 6 kolom) • II. Isian Singkat (garis, 2 kolom)
   • PG Kompleks • Benar/Salah • Menjodohkan (bulatan, dibaca mesin) • Isian Singkat • Uraian. Yang DIBACA mesin: No. Urut + semua bulatan jawaban.
   Skor isian/uraian diinput guru di aplikasi. */
const TPL = { W: 215, H: 330, PX: 4, R: 1.75,
  mk: [{ x: 15, y: 15, s: 12 }, { x: 200, y: 15, s: 7 }, { x: 200, y: 315, s: 7 }, { x: 15, y: 315, s: 7 }], // TL lebih besar = penanda orientasi
  L: 20, Rt: 195, top: 57, bot: 306,
  idX: 135, idDx: 6, idY: [33.5, 39.5],
  pgPitch: 29, pgOx: 7.5, pgDx: 4.6, pgDy: 6.4, pgRows: 5, pgBand: 30, pgBub: [158, 165, 172, 179], pgBubY: 14.5, gp: 58.3 };
const OPT = ['A', 'B', 'C', 'D', 'E'], MARK = 0.30, WEAK = 0.15, ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'], LXO = 'ABCDEFGHIJ';
const noLabel = n => n > 500 ? 'J' + (n - 500) : n > 400 ? 'BS' + (n - 400) : n > 300 ? 'K' + (n - 300) : n > 200 ? 'U' + (n - 200) : n > 100 ? 'I' + (n - 100) : String(n);
const idXY = (r, d) => [TPL.idX + d * TPL.idDx, TPL.idY[r]];

/* ═════════ TATA LETAK ═════════ */
function normSpec(s) { // hanya jumlah butir yang menentukan bentuk LJK (skor maks tidak tercetak)
  s = s || {}; const cnt = a => Array.isArray(a) ? a.length : Math.max(0, Math.round(+a || 0));
  const arr = (a, mx, f) => (Array.isArray(a) ? a : []).slice(0, mx).map(f), cl = (v, lo, hi, d) => Math.max(lo, Math.min(hi, Math.round(+v) || d));
  return { pg: Math.max(0, Math.min(60, Math.round(+s.pg || 0))), isi: Array(Math.min(20, cnt(s.isi))).fill(1), ura: Array(Math.min(10, cnt(s.ura))).fill(1),
    pgk: arr(s.pgk, 20, v => cl(v, 3, 6, 5)), bs: arr(s.bs, 20, v => cl(v, 1, 8, 1)), jd: arr(s.jd, 10, v => [cl(v[0], 2, 8, 2), cl(v[1], 2, 10, 4)]) };
}
function pgXY(band, k, j) { const T = TPL, c = Math.floor(k / T.pgRows), r = k % T.pgRows; return [T.L + c * T.pgPitch + T.pgOx + j * T.pgDx, band.y + band.head + 7.5 + r * T.pgDy]; }
/** Koordinat bulatan kelompok: PGK (gk: opsi j), Benar/Salah (gb: pernyataan p, B=0/S=1), Menjodohkan (gj: premis p, pilihan j). */
function gXY(el, p, j) {
  const T = TPL;
  if (el.t === 'gk') return [T.L + el.col * T.gp + 10 + j * T.pgDx, el.y];
  if (el.t === 'gb') return [T.L + 14 + p * 15 + 5 + j * T.pgDx, el.y];
  return [T.L + el.col * T.gp + 10 + j * T.pgDx, el.y + 4.2 + 2.8 + p * 5.6];
}
const gPts = el => { const o = []; if (el.t === 'gk') for (let j = 0; j < el.m; j++) o.push(gXY(el, 0, j)); else if (el.t === 'gb') for (let p = 0; p < el.ns; p++) for (let j = 0; j < 2; j++) o.push(gXY(el, p, j)); else for (let p = 0; p < el.np; p++) for (let j = 0; j < el.m; j++) o.push(gXY(el, p, j)); return o; };
function buildLayout(spec, hb) {
  const T = TPL, pages = [{ els: [] }]; let y = T.top;
  const cur = () => pages[pages.length - 1], room = h => y + h <= T.bot, nxt = () => { pages.push({ els: [] }); y = T.top; };
  const kinds = []; if (spec.pg) kinds.push('PG'); if (spec.pgk.length) kinds.push('PGK'); if (spec.bs.length) kinds.push('BS'); if (spec.jd.length) kinds.push('Jodoh'); if (spec.isi.length) kinds.push('Isian'); if (spec.ura.length) kinds.push('Uraian');
  const roman = {}; kinds.forEach((k, i) => roman[k] = ROMAN[i]);
  if (spec.pg) {
    for (let b = 0; b * T.pgBand < spec.pg; b++) {
      const cnt = Math.min(T.pgBand, spec.pg - b * T.pgBand), rows = Math.min(T.pgRows, cnt), head = b === 0 ? 5.5 : 0, h = head + 7.5 + (rows - 1) * T.pgDy + 5;
      if (!room(h)) nxt(); cur().els.push({ t: 'pg', y: y, head: head, base: b * T.pgBand, cnt: cnt, first: b === 0, total: spec.pg, rom: roman.PG }); y += h;
    }
    y += 2.5;
  }
  if (spec.pgk.length) {   // PG Kompleks: 3 butir per baris, huruf opsi di bawah judul bagian
    const n = spec.pgk.length, mx = Math.max.apply(null, spec.pgk); let head = null, placed = 0;
    for (let r = 0; r * 3 < n; r++) {
      if (!room((head ? 0 : 9.35) + 6.4)) { nxt(); head = null; }
      if (!head) { head = { t: 'sh', kind: 'PGK', y: y, cont: placed > 0, rom: roman.PGK, items: [], total: n, mx: mx, cols: Math.min(3, n) }; cur().els.push(head); y += 9.35; }
      for (let c = 0; c < 3; c++) { const i = r * 3 + c; if (i < n) { head.items.push(i + 1); cur().els.push({ t: 'gk', no: 301 + i, n: i + 1, col: c, m: spec.pgk[i], y: y + 3.2 }); } }
      y += 6.4; placed += 3;
    }
    y += 2;
  }
  if (spec.bs.length) {   // Benar/Salah: satu butir per baris, tiap pernyataan = pasangan bulatan B / S
    let head = null, placed = 0;
    for (let i = 0; i < spec.bs.length; i++) {
      if (!room((head ? 0 : 5.75) + 8.4)) { nxt(); head = null; }
      if (!head) { head = { t: 'sh', kind: 'BS', y: y, cont: placed > 0, rom: roman.BS, items: [], total: spec.bs.length }; cur().els.push(head); y += 5.75; }
      head.items.push(i + 1); cur().els.push({ t: 'gb', no: 401 + i, n: i + 1, ns: spec.bs[i], y: y + 5.4 }); y += 8.4; placed++;
    }
    y += 2;
  }
  if (spec.jd.length) {   // Menjodohkan: blok per butir (premis ke bawah, pilihan huruf ke samping), 3 blok per pita
    let head = null, placed = 0; const n = spec.jd.length;
    for (let r = 0; r * 3 < n; r++) {
      const grp = spec.jd.slice(r * 3, r * 3 + 3), bh = 4.2 + Math.max.apply(null, grp.map(g => g[0])) * 5.6 + 1.5;
      if (!room((head ? 0 : 5.75) + bh)) { nxt(); head = null; }
      if (!head) { head = { t: 'sh', kind: 'Jodoh', y: y, cont: placed > 0, rom: roman.Jodoh, items: [], total: n }; cur().els.push(head); y += 5.75; }
      grp.forEach((g, c) => { const i = r * 3 + c; head.items.push(i + 1); cur().els.push({ t: 'gj', no: 501 + i, n: i + 1, col: c, np: g[0], m: g[1], y: y }); });
      y += bh; placed += grp.length;
    }
    y += 2;
  }
  if (spec.isi.length) {
    const n = spec.isi.length; let head = null, placed = 0;
    for (let r = 0; r * 2 < n; r++) {
      if (!room((head ? 0 : 8.5) + 8.5)) { nxt(); head = null; }
      if (!head) { head = { t: 'sh', kind: 'Isian', y: y, cont: placed > 0, rom: roman.Isian, items: [] }; cur().els.push(head); y += 8.5; }
      [0, 1].forEach(c => { const i = r * 2 + c; if (i < n) { head.items.push(i + 1); cur().els.push({ t: 'i', no: 101 + i, n: i + 1, col: c, y: y + 4.25 }); } });
      y += 8.5; placed += 2;
    }
    y += 2;
  }
  if (spec.ura.length) {
    let head = null, placed = 0;
    for (let i = 0; i < spec.ura.length; i++) {
      if (!room((head ? 0 : 5.75) + hb)) { nxt(); head = null; }
      if (!head) { head = { t: 'sh', kind: 'Uraian', y: y, cont: placed > 0, rom: roman.Uraian, items: [] }; cur().els.push(head); y += 5.75; }
      head.items.push(i + 1); cur().els.push({ t: 'u', no: 201 + i, n: i + 1, y: y, hb: hb }); y += hb + 3; placed++;
    }
  }
  return { pages: pages };
}
const _LC = {};
/** Layout dengan halaman paling sedikit; kotak uraian sebesar mungkin (maks 18,5 mm seperti contoh) yang masih muat. */
function ljkLayout(spec) {
  const s = normSpec(spec), key = JSON.stringify([s.pg, s.isi.length, s.ura.length, s.pgk, s.bs, s.jd]); if (_LC[key]) return _LC[key];
  if (!s.pg && !s.isi.length && !s.ura.length && !s.pgk.length && !s.bs.length && !s.jd.length) throw new Error('Ujian belum memiliki butir soal.');
  let best = null; for (let tg = 1; tg <= 4 && !best; tg++) [18.5, 14, 10, 8].forEach(h => { if (best) return; const L = buildLayout(s, h); if (L.pages.length <= tg) best = L; });
  if (!best) throw new Error('Butir terlalu banyak untuk 4 halaman LJK. Kurangi jumlah soal.');
  best.spec = s; return (_LC[key] = best);
}
const ljkPages = spec => ljkLayout(spec).pages.length;

function toGray(im) { const s = im.data, n = im.width * im.height, d = new Uint8ClampedArray(n); for (let i = 0, j = 0; i < n; i++, j += 4) d[i] = (s[j] * 77 + s[j + 1] * 150 + s[j + 2] * 29) >> 8; return { w: im.width, h: im.height, d: d }; }
function shrink(g, nw) {
  if (g.w <= nw) return { g: g, f: 1 };
  const f = g.w / nw, nh = Math.round(g.h / f), d = new Uint8ClampedArray(nw * nh);
  for (let y = 0; y < nh; y++) { const y0 = Math.floor(y * f), y1 = Math.min(g.h, Math.max(y0 + 1, Math.floor((y + 1) * f)));
    for (let x = 0; x < nw; x++) { const x0 = Math.floor(x * f), x1 = Math.min(g.w, Math.max(x0 + 1, Math.floor((x + 1) * f))); let s = 0, c = 0;
      for (let yy = y0; yy < y1; yy++) { const o = yy * g.w; for (let xx = x0; xx < x1; xx++) { s += g.d[o + xx]; c++; } } d[y * nw + x] = s / c; } }
  return { g: { w: nw, h: nh, d: d }, f: f };
}
function binarize(g, win) { // ambang adaptif (tahan bayangan/cahaya tak merata) lewat integral image
  const w = g.w, h = g.h, d = g.d, W1 = w + 1, I = new Float64Array(W1 * (h + 1));
  for (let y = 0; y < h; y++) { let r = 0; for (let x = 0; x < w; x++) { r += d[y * w + x]; I[(y + 1) * W1 + x + 1] = I[y * W1 + x + 1] + r; } }
  const hf = win >> 1, b = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { const y0 = Math.max(0, y - hf), y1 = Math.min(h, y + hf + 1);
    for (let x = 0; x < w; x++) { const x0 = Math.max(0, x - hf), x1 = Math.min(w, x + hf + 1);
      const m = (I[y1 * W1 + x1] - I[y0 * W1 + x1] - I[y1 * W1 + x0] + I[y0 * W1 + x0]) / ((x1 - x0) * (y1 - y0)), v = d[y * w + x];
      if (v < m * 0.78 && v < 150) b[y * w + x] = 1; } }
  return b;
}
function blobs(b, w, h) {
  const seen = new Uint8Array(w * h), st = new Int32Array(w * h), out = [];
  for (let s = 0; s < w * h; s++) { if (!b[s] || seen[s]) continue;
    let sp = 0, a = 0, sx = 0, sy = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; st[sp++] = s; seen[s] = 1;
    while (sp) { const p = st[--sp], x = p % w, y = (p / w) | 0; a++; sx += x; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && b[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; st[sp++] = p - 1; } if (x < w - 1 && b[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; st[sp++] = p + 1; }
      if (y > 0 && b[p - w] && !seen[p - w]) { seen[p - w] = 1; st[sp++] = p - w; } if (y < h - 1 && b[p + w] && !seen[p + w]) { seen[p + w] = 1; st[sp++] = p + w; } }
    out.push({ a: a, cx: sx / a, cy: sy / a, bw: x1 - x0 + 1, bh: y1 - y0 + 1 }); }
  return out;
}
/** Cari 4 penanda sudut. Kembalikan titik TL,TR,BR,BL (koordinat gambar asli) atau null. */
function findMarkers(g0, nw) {
  const sh = shrink(g0, nw), g = sh.g, f = sh.f, w = g.w, h = g.h, win = Math.round(w / 6) | 1, maxW = w * 0.14;
  const c = blobs(binarize(g, win), w, h).filter(o => o.bw >= 5 && o.bh >= 5 && o.bw <= maxW && o.bh <= maxW && o.bw / o.bh > 0.6 && o.bw / o.bh < 1.67 && o.a / (o.bw * o.bh) > 0.66);
  if (c.length < 4) return null;
  c.sort((p, q) => q.a - p.a); const top = c.slice(0, 12), good = top.filter(o => o.a >= top[0].a * 0.2);
  const Q = [[0, 0], [w, 0], [w, h], [0, h]], pick = Q.map((q, i) => { let best = null, bd = 1e18;
    good.forEach(o => { if ((i === 0 || i === 3 ? o.cx < w / 2 : o.cx >= w / 2) && (i < 2 ? o.cy < h / 2 : o.cy >= h / 2)) { const dd = (o.cx - q[0]) ** 2 + (o.cy - q[1]) ** 2; if (dd < bd) { bd = dd; best = o; } } }); return best; });
  if (pick.some(p => !p)) return null;
  const mx = pick.reduce((a, o) => a + o.cx, 0) / 4, my = pick.reduce((a, o) => a + o.cy, 0) / 4;
  const pts = pick.map(o => ({ x: o.cx * f, y: o.cy * f, a: o.a, ang: Math.atan2(o.cy - my, o.cx - mx) })).sort((p, q) => p.ang - q.ang);
  let k = 0; pts.forEach((p, i) => { if (p.a > pts[k].a) k = i; });
  const o = [0, 1, 2, 3].map(i => pts[(k + i) % 4]), dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const others = (o[1].a + o[2].a + o[3].a) / 3; if (o[0].a < others * 1.35) return null; // penanda orientasi harus jelas lebih besar
  const rt = dist(o[0], o[1]) / dist(o[0], o[3]); if (rt < 0.45 || rt > 0.95) return null;
  let ar = 0; for (let i = 0; i < 4; i++) { const p = o[i], q = o[(i + 1) % 4]; ar += p.x * q.y - q.x * p.y; } ar = Math.abs(ar) / 2;
  if (ar < 0.10 * g0.w * g0.h) return null;
  return { pts: o.map(p => ({ x: p.x, y: p.y })), frac: ar / (g0.w * g0.h) };
}
function solve8(A, b) {
  const n = 8; for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let r = i + 1; r < n; r++) { const m = A[r][i] / A[i][i]; for (let c = i; c < n; c++) A[r][c] -= m * A[i][c]; b[r] -= m * b[i]; } }
  const x = new Array(n); for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = s / A[i][i]; } return x;
}
function homog(src, dst) { // 4 pasang titik src→dst
  const A = [], b = []; for (let i = 0; i < 4; i++) { const X = src[i].x, Y = src[i].y, x = dst[i].x, y = dst[i].y;
    A.push([X, Y, 1, 0, 0, 0, -x * X, -x * Y]); b.push(x); A.push([0, 0, 0, X, Y, 1, -y * X, -y * Y]); b.push(y); }
  return solve8(A, b);
}
function warp(g, H) { // lembar kanonik: tiap piksel = 1/PX mm
  const P = TPL.PX, cw = TPL.W * P, ch = TPL.H * P, d = new Uint8ClampedArray(cw * ch);
  for (let v = 0; v < ch; v++) { const Y = (v + 0.5) / P; for (let u = 0; u < cw; u++) { const X = (u + 0.5) / P, w = H[6] * X + H[7] * Y + 1,
      x = (H[0] * X + H[1] * Y + H[2]) / w - 0.5, y = (H[3] * X + H[4] * Y + H[5]) / w - 0.5, x0 = Math.floor(x), y0 = Math.floor(y);
    if (x0 < 0 || y0 < 0 || x0 >= g.w - 1 || y0 >= g.h - 1) { d[v * cw + u] = 255; continue; }
    const fx = x - x0, fy = y - y0, o = y0 * g.w + x0, a = g.d[o], b = g.d[o + 1], c = g.d[o + g.w], e = g.d[o + g.w + 1];
    d[v * cw + u] = a + (b - a) * fx + (c - a) * fy + (a - b - c + e) * fx * fy; } }
  return { w: cw, h: ch, d: d };
}
function disc(g, cx, cy, r) {
  let s = 0, c = 0; const x0 = Math.floor(cx - r), x1 = Math.ceil(cx + r), y0 = Math.floor(cy - r), y1 = Math.ceil(cy + r);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r && x >= 0 && y >= 0 && x < g.w && y < g.h) { s += g.d[y * g.w + x]; c++; }
  return c ? s / c : 255;
}
const median = a => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };
function decide(f) { // f = tingkat hitam 5 opsi (0..1) → {a, st, f}
  const ix = f.map((v, i) => i).sort((p, q) => f[q] - f[p]), t = f[ix[0]], s2 = f[ix[1]], L = OPT[ix[0]];
  if (t < WEAK) return { a: null, st: 'kosong', f: f };
  if (s2 >= MARK && s2 > 0.6 * t) return { a: null, st: 'ganda', f: f };
  if (t >= MARK) return { a: L, st: (s2 > WEAK && s2 > 0.45 * t) ? 'ragu' : 'ok', f: f };
  return { a: L, st: 'ragu', f: f };
}

/* ═════════ PEMBACA LEMBAR ═════════ */
function readSheet(wg, spec) {
  const T = TPL, P = T.PX, L = ljkLayout(spec), C = p => [p[0] * P - 0.5, p[1] * P - 0.5], rs = T.R * 0.58 * P;
  const ink = T.mk.map(m => { const c = C([m.x, m.y]); return disc(wg, c[0], c[1], Math.min(m.s / 2 - 1.2, 2.5) * P); }).reduce((a, b) => a + b, 0) / 4;
  const smp = []; for (let i = 0; i < wg.d.length; i += 37) smp.push(wg.d[i]); smp.sort((a, b) => a - b);
  const paper = smp[Math.floor(smp.length * 0.6)], range = Math.max(40, paper - ink);
  const fill = pts => { const s = pts.map(p => disc(wg, C(p)[0], C(p)[1], rs)), base = median(s); return s.map(v => Math.max(0, (base - v) / range)); };
  const res = { ok: true, pages: L.pages.length, page: 1, q: {}, s: {}, noUrut: null, paper: paper, ink: ink, lowContrast: paper - ink < 60 };
  if (L.pages.length > 1) { // bulatan nomor halaman dicetak hitam: yang tergelap = halaman ini
    const raw = L.pages.map((_, i) => disc(wg, C([T.pgBub[i], T.pgBubY])[0], C([T.pgBub[i], T.pgBubY])[1], rs)), mn = Math.min.apply(null, raw), mx = Math.max.apply(null, raw);
    if ((mx - mn) / range < MARK) return { ok: false, why: 'Nomor halaman LJK tidak terbaca. Foto ulang dengan seluruh kertas terlihat.' }; res.page = raw.indexOf(mn) + 1; }
  const dg = []; for (let r = 0; r < 2; r++) { const f = fill([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => idXY(r, d))), ix = f.map((v, i) => i).sort((p, q) => f[q] - f[p]);
    dg.push(f[ix[0]] >= MARK && f[ix[1]] < 0.5 * f[ix[0]] ? ix[0] : null); }
  res.noUrut = dg.every(v => v !== null) ? dg[0] * 10 + dg[1] : null;
  L.pages[res.page - 1].els.forEach(el => { if (el.t === 'pg') for (let k = 0; k < el.cnt; k++) res.q[el.base + k + 1] = decide(fill(OPT.map((_, j) => pgXY(el, k, j)))); });
  const G = L.pages[res.page - 1].els.filter(e => e.t === 'gk' || e.t === 'gb' || e.t === 'gj');
  if (G.length) {   // bulatan kelompok: acuan 'kertas' = persentil 75 seluruh bulatan kelompok di halaman (sebagian besar kosong)
    const vals = G.map(el => gPts(el).map(p => disc(wg, C(p)[0], C(p)[1], rs))), pool = [].concat.apply([], vals).sort((a, b) => a - b), base = pool[Math.min(pool.length - 1, Math.floor(pool.length * 0.75))];
    const worst = ss => ss.indexOf('ganda') >= 0 ? 'ganda' : ss.indexOf('ragu') >= 0 ? 'ragu' : 'ok';
    G.forEach((el, gi) => {
      const f = vals[gi].map(v => Math.max(0, (base - v) / range)), pts = gPts(el), mk = [], note = (i, fv) => { if (fv >= WEAK) mk.push(pts[i]); };
      f.forEach((v, i) => note(i, v));
      if (el.t === 'gk') {
        const on = f.map((v, i) => v >= MARK ? i : -1).filter(i => i >= 0), mx = Math.max.apply(null, f), weak = f.some(v => v >= WEAK && v < MARK);
        res.q[el.no] = on.length ? { a: on.map(i => LXO[i]).join(''), st: weak ? 'ragu' : 'ok', pt: mk } : { a: null, st: mx < WEAK ? 'kosong' : 'ragu', pt: mk };
      } else {
        const per = el.t === 'gb' ? 2 : el.m, n = el.t === 'gb' ? el.ns : el.np, st = [], ch = [];
        for (let p = 0; p < n; p++) { const d = dec1(f.slice(p * per, p * per + per)); ch.push(d.i === null ? '_' : (el.t === 'gb' ? 'BS' : LXO).charAt(d.i)); st.push(d.st); }
        const any = ch.some(c => c !== '_'), bad = st.indexOf('ganda') >= 0 ? 'ganda' : st.indexOf('ragu') >= 0 ? 'ragu' : 'ok';
        res.q[el.no] = any ? { a: ch.join(''), st: bad, pt: mk } : { a: null, st: bad === 'ok' ? 'kosong' : bad, pt: mk };
      }
    });
  }
  return res;
}
const dec1 = f => { const ix = f.map((v, i) => i).sort((p, q) => f[q] - f[p]), t = f[ix[0]], s2 = f.length > 1 ? f[ix[1]] : 0; if (t < WEAK) return { i: null, st: 'kosong' }; if (s2 >= MARK && s2 > 0.6 * t) return { i: null, st: 'ganda' }; return { i: ix[0], st: (t >= MARK && !(s2 > WEAK && s2 > 0.45 * t)) ? 'ok' : 'ragu' }; };
/** Satu panggilan: gambar abu-abu → hasil baca halaman itu. */
function scanGray(g, spec) {
  const det = findMarkers(g, 900); if (!det) return { ok: false, why: 'LJK tidak terdeteksi. Pastikan 4 kotak hitam di sudut kertas terlihat jelas dan foto tidak terpotong.' };
  const H = homog(TPL.mk.map(m => ({ x: m.x, y: m.y })), det.pts), wg = warp(g, H), r = readSheet(wg, spec); r.wg = wg; return r;
}

/* ═════════ TEMPLATE CETAK LJK (F4 215×330 mm) ═════════ */
const xmlEsc_ = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
/** o: {judul, mapel, kelas, spec, id, nama, no (1–99), page (1..n)} → SVG satu halaman */
function ljkSvg(o) {
  const T = TPL, L = ljkLayout(o.spec), np = L.pages.length, pi = Math.max(0, Math.min(np - 1, (+o.page || 1) - 1)), P = L.pages[pi], r = T.R, X = xmlEsc_, cx0 = T.W / 2;
  const cir = (x, y, f) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f ? '#000' : '#fff'}" stroke="#000" stroke-width=".3"/>`;
  const fit = (t, size, max) => String(t).length * size * 0.56 > max ? ` textLength="${max}" lengthAdjust="spacingAndGlyphs"` : '';
  const tx = (x, y, t, sz, extra) => `<text x="${x}" y="${y}" font-size="${sz}"${extra || ''}>${X(t)}</text>`;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${T.W} ${T.H}" preserveAspectRatio="xMidYMid meet" style="width:100%;height:100%;display:block" font-family="Arial,Helvetica,sans-serif" fill="#000"><rect width="${T.W}" height="${T.H}" fill="#fff"/>`;
  T.mk.forEach(m => s += `<rect x="${m.x - m.s / 2}" y="${m.y - m.s / 2}" width="${m.s}" height="${m.s}"/>`);
  const sub = (o.judul || '') + (o.mapel ? ' • ' + o.mapel : '');
  s += tx(cx0, 14.5, 'LEMBAR JAWAB', 5.2, ' text-anchor="middle" font-weight="700"') + tx(cx0, 19.2, sub, 2.9, ' text-anchor="middle"' + fit(sub, 2.9, 120));
  if (np > 1) { s += tx(T.pgBub[0] - 4, T.pgBubY + 1, 'Hal', 2.4, ' text-anchor="end"'); for (let i = 0; i < np; i++) s += cir(T.pgBub[i], T.pgBubY, i === pi) + tx(T.pgBub[i], T.pgBubY + 5, i + 1, 2.1, ' text-anchor="middle"'); }
  // identitas
  s += tx(T.L, 33.2, 'Nama', 3.4) + `<line x1="33" y1="34" x2="117" y2="34" stroke="#000" stroke-width=".25"/>` + tx(T.L, 43.2, 'Kelas', 3.4) + `<line x1="33" y1="44" x2="72" y2="44" stroke="#000" stroke-width=".25"/>`;
  if (o.nama) s += tx(34, 33.2, o.nama, 3.9, fit(o.nama, 3.9, 80)); if (o.kelas) s += tx(34, 43.2, o.kelas, 3.9, fit(o.kelas, 3.9, 36));
  s += tx(idXY(0, 4.5)[0], 25.6, 'No. Urut', 3, ' text-anchor="middle" font-weight="700"');
  for (let d = 0; d < 10; d++) s += tx(idXY(0, d)[0], 29.8, d, 2.2, ' text-anchor="middle"');
  const pad = o.no != null && +o.no >= 0 && +o.no <= 99 ? String(Math.round(+o.no)).padStart(2, '0') : null;
  ['puluhan', 'satuan'].forEach((t, c) => { s += tx(T.idX - 3.6, T.idY[c] + 0.7, t, 2, ' text-anchor="end"'); for (let d = 0; d < 10; d++) s += cir(idXY(c, d)[0], T.idY[c], pad !== null && +pad[c] === d); });
  s += tx(cx0, 50.4, 'Hitamkan bulatan sampai penuh (pensil 2B / bolpoin hitam). Jangan menutup 4 kotak hitam di sudut kertas.', 2.2, ' text-anchor="middle"') + `<line x1="${T.L}" y1="54" x2="${T.Rt}" y2="54" stroke="#000" stroke-width=".3"/>`;
  const ttl = { PG: 'PILIHAN GANDA', PGK: 'PILIHAN GANDA KOMPLEKS', BS: 'BENAR / SALAH', Jodoh: 'MENJODOHKAN', Isian: 'ISIAN SINGKAT', Uraian: 'URAIAN' }, hint = { PGK: 'bulatan semua jawaban benar', BS: 'bulatan B (Benar) atau S (Salah) tiap pernyataan', Jodoh: 'bulatan huruf pasangan tiap nomor' };
  P.els.forEach(el => {
    if (el.t === 'pg') {
      if (el.first) s += tx(T.L, el.y + 2.2, el.rom + '. ' + ttl.PG, 3.4, ' font-weight="700"') + tx(T.Rt, el.y + 2.2, el.total + ' soal', 2.6, ' text-anchor="end"');
      const cols = Math.ceil(el.cnt / T.pgRows);
      for (let c = 0; c < cols; c++) OPT.forEach((l, j) => s += tx(T.L + c * T.pgPitch + T.pgOx + j * T.pgDx, el.y + el.head + 2.6, l, 2.6, ' text-anchor="middle" font-weight="700"'));
      for (let k = 0; k < el.cnt; k++) { const p = pgXY(el, k, 0), x0 = T.L + Math.floor(k / T.pgRows) * T.pgPitch;
        s += tx(x0 + 4.6, p[1] + 1.05, el.base + k + 1, 3, ' text-anchor="end"'); for (let j = 0; j < 5; j++) s += cir(pgXY(el, k, j)[0], p[1], false); }
    } else if (el.t === 'sh') {
      s += tx(T.L, el.y + 2.2, el.rom + '. ' + ttl[el.kind] + (el.cont ? ' (lanjutan)' : ''), 3.4, ' font-weight="700"');
      if (el.kind === 'Uraian') { const a = el.items[0], z = el.items[el.items.length - 1]; s += tx(T.Rt, el.y + 2.2, 'No. ' + (a === z ? a : a + '–' + z), 2.6, ' text-anchor="end"'); }
      else if (hint[el.kind]) s += tx(T.Rt, el.y + 2.2, hint[el.kind] + ' • ' + el.total + ' soal', 2.4, ' text-anchor="end"');
      if (el.kind === 'PGK') for (let c = 0; c < el.cols; c++) for (let j = 0; j < el.mx; j++) s += tx(T.L + c * T.gp + 10 + j * T.pgDx, el.y + 5.75 + 2.6, LXO.charAt(j), 2.6, ' text-anchor="middle" font-weight="700"');
    } else if (el.t === 'gk') {
      s += tx(T.L + el.col * T.gp + 8, el.y + 1.05, 'K' + el.n, 3, ' text-anchor="end"'); for (let j = 0; j < el.m; j++) { const q = gXY(el, 0, j); s += cir(q[0], q[1], false); }
    } else if (el.t === 'gb') {
      s += tx(T.L + 11, el.y + 1.05, 'BS' + el.n, 3, ' text-anchor="end"');
      for (let p = 0; p < el.ns; p++) { const a = gXY(el, p, 0), b = gXY(el, p, 1); s += tx(a[0] - 4.2, a[1] + 0.8, p + 1, 2.3, ' text-anchor="middle"') + tx(a[0], a[1] - 2.7, 'B', 2.2, ' text-anchor="middle" font-weight="700"') + tx(b[0], b[1] - 2.7, 'S', 2.2, ' text-anchor="middle" font-weight="700"') + cir(a[0], a[1], false) + cir(b[0], b[1], false); }
    } else if (el.t === 'gj') {
      const x0 = T.L + el.col * T.gp; s += tx(x0, el.y + 2.7, 'J' + el.n, 3, ' font-weight="700"');
      for (let j = 0; j < el.m; j++) s += tx(gXY(el, 0, j)[0], el.y + 2.7, LXO.charAt(j), 2.4, ' text-anchor="middle" font-weight="700"');
      for (let p = 0; p < el.np; p++) { const q = gXY(el, p, 0); s += tx(x0 + 7, q[1] + 0.9, p + 1, 2.6, ' text-anchor="end"'); for (let j = 0; j < el.m; j++) { const z = gXY(el, p, j); s += cir(z[0], z[1], false); } }
    } else if (el.t === 'i') {
      const x0 = el.col ? 112 : T.L, a = el.col ? 119 : 27, b = el.col ? 192 : 100; s += tx(x0, el.y - 0.9, el.n + '.', 3.4) + `<line x1="${a}" y1="${el.y}" x2="${b}" y2="${el.y}" stroke="#000" stroke-width=".25"/>`;
    } else if (el.t === 'u') s += `<rect x="${T.L}" y="${el.y}" width="${T.Rt - T.L}" height="${el.hb}" rx="2" fill="none" stroke="#000" stroke-width=".3"/>` + tx(T.L + 2, el.y + 4.1, 'No. ' + el.n, 3.2, ' font-weight="700"');
  });
  return s + tx(cx0, 309.8, 'Smart Analisa Baguyo • ' + (o.id || '') + ' • Hal ' + (pi + 1) + '/' + np, 2.3, ' text-anchor="middle" fill="#333"') + '</svg>';
}
/** Pewarnaan hasil baca di atas lembar kanonik: hijau = jelas, kuning = ragu, merah = ganda. */
function paintRead(cx, spec, r) {
  const L = ljkLayout(spec), P = TPL.PX, R = TPL.R * P; cx.lineWidth = 3; cx.font = 'bold 22px sans-serif';
  const dot = (x, y, col) => { cx.fillStyle = col; cx.beginPath(); cx.arc(x * P, y * P, R, 0, 7); cx.fill(); };
  L.pages[r.page - 1].els.forEach(el => { if (el.t === 'gk' || el.t === 'gb' || el.t === 'gj') { const q = r.q[el.no]; if (q) (q.pt || []).forEach(p => dot(p[0], p[1], q.st === 'ok' ? 'rgba(52,179,138,.55)' : q.st === 'ganda' ? 'rgba(186,26,26,.45)' : 'rgba(245,185,78,.7)')); return; } if (el.t !== 'pg') return;
    for (let k = 0; k < el.cnt; k++) { const q = r.q[el.base + k + 1]; if (!q) continue;
      OPT.forEach((l, j) => { const p = pgXY(el, k, j); if (q.a === l) dot(p[0], p[1], q.st === 'ok' ? 'rgba(52,179,138,.55)' : 'rgba(245,185,78,.7)');
        if (q.st === 'ganda' && q.f[j] >= MARK) { cx.strokeStyle = '#ba1a1a'; cx.beginPath(); cx.arc(p[0] * P, p[1] * P, R + 2, 0, 7); cx.stroke(); } });
      if (q.st !== 'ok') { const e = pgXY(el, k, 4); cx.fillStyle = q.st === 'kosong' ? '#7A5C54' : q.st === 'ragu' ? '#C77700' : '#ba1a1a'; cx.fillText(q.st === 'kosong' ? '∅' : '!', (e[0] + 3.2) * P, e[1] * P + 8); } } });
}
