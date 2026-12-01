/** Smart Analisa Baguyo — Frontend. Semua halaman ada di DOM: navigasi 0 ms, URL tidak pernah berubah. */
const $ = i => document.getElementById(i), LET = ['A', 'B', 'C', 'D', 'E'], LS_C = 'sab:v3:c';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const S = { t: null, user: null, ujian: [], siswa: [], kunci: [], jaw: {}, an: {}, cur: null, sid: null, draft: {}, kd: [], foto: null, page: 'dashboard', q: '', fs: '', st: {}, scanFor: null, pending: false, auto: true, ovUrl: '', bootT: 0, h: '', pw: 0 };
const NAV = [['dashboard', 'Dashboard', 'dashboard'], ['ujian', 'Ujian & Soal', 'key'], ['scan', 'Input & Scan', 'document_scanner'], ['rekap', 'Rekap Nilai', 'format_list_numbered'], ['analisis', 'Analisis Soal', 'analytics'], ['siswa', 'Data Siswa', 'groups'], ['laporan', 'Laporan', 'print'], ['pengguna', 'Pengguna', 'admin_panel_settings']];
const ROLE = { Operator: ['dashboard', 'rekap', 'analisis', 'laporan'], Guru: ['dashboard', 'ujian', 'scan', 'rekap', 'analisis', 'siswa', 'laporan'] };   // Admin & Superadmin: semua menu
let tm, stream;

// ── Util ──
function toast(m, e) { const t = $('toast'); t.textContent = m; t.className = 'on' + (e ? ' err' : ''); clearTimeout(tm); tm = setTimeout(() => t.className = '', 2600); }
// ── Pemanggilan API (fetch → GAS REST). Aksi tulis: reqId idempoten otomatis, tidak dobel saat diulang ──
function run(action, data, ok, fail) {
  const w = !READ_RE.test(action); if (w) S.pw++;
  api(action, data).then(r => {
    if (w) S.pw--;
    try {
      if (r.success) return ok && ok(r.data);
      if (r.code === 'AUTH') return logout(true);
      toast(r.message || 'Gagal memproses.', 1); fail && fail(r);
    } catch (e) { toast('Galat tampilan: ' + e.message, 1); }
  });
}
function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h + ':' + s.length; }
function setTok(t) { S.t = t || null; Auth.token = t || ''; try { if (t) localStorage.setItem('sab_t', t); else localStorage.removeItem('sab_t'); } catch (e) {} }
function persist() { try { localStorage.setItem(LS_C, JSON.stringify({ h: S.h, user: S.user, ujian: S.ujian, siswa: S.siswa, kunci: S.kunci, jaw: S.jaw, an: S.an, cur: S.cur })); } catch (e) {} }
function show(v) { ['landing', 'login', 'reg', 'app'].forEach(x => $('v-' + x).hidden = x !== v); scrollTo(0, 0); }
function theme() { const h = document.documentElement, n = h.dataset.theme === 'dark' ? 'light' : 'dark'; h.dataset.theme = n; try { localStorage.setItem('sab_th', n); } catch (e) {} }
const empty = m => `<div class="card empty"><span class="ms">inbox</span><p>${m}</p></div>`;

// ── Data helpers (semua lokal → instan) ──
const U = id => S.ujian.find(x => x.ID === id);
const KA = id => S.kunci.filter(k => k.IDUjian === id).sort((a, b) => a.No - b.No);
const KS = id => KA(id).filter(k => k.Tipe === 'PG');
const SIS = id => { const u = U(id); return S.siswa.filter(s => u && s.Kelas === u.Kelas && s.Status === 'Aktif'); };
const specOf = id => { const o = { pg: 0, isi: [], ura: [], pgk: [], bs: [], jd: [] }; KA(id).slice().sort((x, y) => x.No - y.No).forEach(k => { const n = String(k.Kunci).length; if (k.Tipe === 'PG') o.pg++; else if (k.Tipe === 'Isian') o.isi.push(+k.Bobot); else if (k.Tipe === 'Uraian') o.ura.push(+k.Bobot); else if (k.Tipe === 'PGK') o.pgk.push(+k.Rubrik || 5); else if (k.Tipe === 'BS') o.bs.push(n); else if (k.Tipe === 'Jodoh') o.jd.push([n, +k.Rubrik || n]); }); return o; };
const r2 = x => Math.round(x * 100) / 100;
// Jenis soal: PG, PGK (PG kompleks), BS (benar/salah), Jodoh (menjodohkan) dinilai otomatis dari jawaban; Isian & Uraian diberi skor oleh guru.
const LX = 'ABCDEFGHIJ', OTO = { PG: 1, PGK: 1, BS: 1, Jodoh: 1 };
const TYP = [['PG', 'Pilihan Ganda', 60, 'pg'], ['PGK', 'PG Kompleks', 20, 'pgk'], ['BS', 'Benar/Salah', 20, 'bs'], ['Jodoh', 'Menjodohkan', 10, 'jd'], ['Isian', 'Isian', 20, 'is'], ['Uraian', 'Uraian', 10, 'ur']];
/** Kepemilikan: hanya pembuat (atau Superadmin) yang boleh mengubah/menghapus; data lama tanpa pembuat: Admin. Sama dengan server. */
const canEd = o => { const u = S.user || {}; return u.peran === 'Superadmin' || (!o ? u.peran === 'Admin' : String(o) === u.id); };
const canUj = id => { const u = U(id); return !!u && canEd(u.IDGuru); };
/** Skor satu butir (sama persis dengan server): PG/PGK/BS/Jodoh dihitung dari jawaban; Isian/Uraian = skor guru (0..skor maks). */
function sk(k, v) {
  if (v === undefined || v === '' || v === null) return 0;
  const t = k.Tipe, mx = +k.Bobot, kc = String(k.Kunci), a = String(v);
  if (t === 'PG') return a === kc ? mx : 0;
  if (t === 'PGK') {   // semua kunci terpilih & tak ada pilihan salah; skor sebagian: (benar − salah) ÷ jumlah kunci
    const ky = kc.split('').filter((c, i, z) => z.indexOf(c) === i), as = a.split('').filter((c, i, z) => z.indexOf(c) === i), hit = as.filter(c => ky.indexOf(c) >= 0).length, bad = as.length - hit;
    if (k.Alternatif === 'P') return Math.round(mx * Math.max(0, hit - bad) / (ky.length || 1) * 100) / 100;
    return hit === ky.length && bad === 0 ? mx : 0;
  }
  if (t === 'BS' || t === 'Jodoh') { let ok = 0; for (let i = 0; i < kc.length; i++) if (a.charAt(i) === kc.charAt(i)) ok++; if (k.Alternatif === 'P') return Math.round(mx * ok / (kc.length || 1) * 100) / 100; return ok === kc.length ? mx : 0; }
  const x = +v; return isNaN(x) ? 0 : Math.max(0, Math.min(mx, x));
}
function nilai(id, sid) {
  const a = (S.jaw[id] || {})[sid]; if (!a) return null; let v = 0, b = 0, t = 0, mx = 0; const ks = KA(id);
  ks.forEach(k => { const x = a[k.No]; mx += +k.Bobot; if (x !== undefined && x !== '') t++; const q = sk(k, x); v += q; if (k.Tipe === 'PG' && q > 0) b++; });
  return { b: b, skor: r2(v), n: Math.round(v / (mx || 1) * 1000) / 10, t: t, total: ks.length, mx: r2(mx) };
}
function rows(id) { const kkm = +(U(id) || {}).KKM || 75; return SIS(id).map(s => { const r = nilai(id, s.ID); return { s: s, r: r, ok: !!r && r.n >= kkm }; }); }
const nmS = id => (S.siswa.find(s => s.ID === id) || {}).Nama || id;

// ── Auth & bootstrap (stale-while-revalidate) ──
function doLogin(e) {
  e.preventDefault(); const b = $('bLogin'); b.disabled = true; b.textContent = 'Memproses…';
  run('login', { username: $('un').value.trim(), password: $('pin').value }, d => {
    setTok(d.token); $('pin').value = ''; $('pwWrap').hidden = true; b.disabled = false; b.textContent = 'Masuk';
    ingest(d.boot); S.bootT = Date.now(); S.h = hashStr(JSON.stringify(d.boot)); if (!U(S.cur)) S.cur = S.ujian[0] && S.ujian[0].ID; persist(); boot(true, true);
  }, r => { b.disabled = false; b.textContent = 'Masuk'; if (r && r.data && r.data.needPw) { $('pwWrap').hidden = false; $('pin').focus(); } });   // hanya muncul bila admin mengaktifkan mode password
  return false;
}
function logout(force) {
  setTok(null); try { localStorage.removeItem(LS_C); } catch (e) {}
  S.cur = null; S.scanFor = null; S.h = ''; S.bootT = 0; stopCam(); show(force ? 'login' : 'landing'); if (force) toast('Sesi berakhir, silakan masuk lagi.', 1);
}
function ingest(d) {
  S.user = d.user; S.ujian = d.ujian; S.siswa = d.siswa; S.kunci = d.kunci; S.an = d.an; S.jaw = {};
  (d.jaw || []).forEach(j => { ((S.jaw[j[0]] = S.jaw[j[0]] || {})[j[1]] = S.jaw[j[0]][j[1]] || {})[j[2]] = j[3]; });
}
function boot(cached, fresh) {
  if (!S.user) S.user = { nama: '…', peran: 'Guru' };
  show('app'); buildNav(); fillSel(); go(S.page === 'scan' && !cached ? 'dashboard' : S.page, true);
  if (!fresh) refresh(true);
}
/** Segarkan data dari server di latar. Layar tidak dibangun ulang bila data tidak berubah. */
function refresh(force) {
  if (!S.t || S.pw > 0) return;
  if (!force && Date.now() - S.bootT < 30000) return;
  run('bootstrap', {}, d => {
    S.bootT = Date.now(); const h = hashStr(JSON.stringify(d)); if (h === S.h) return;
    S.h = h; ingest(d); if (!U(S.cur)) S.cur = S.ujian[0] && S.ujian[0].ID; persist(); buildNav(); fillSel(); renderPage();
  });
}
function buildNav() {
  const ok = ROLE[S.user && S.user.peran] || NAV.map(n => n[0]), items = NAV.filter(n => ok.includes(n[0]));
  const h = items.map(n => `<button class="nl" data-p="${n[0]}" onclick="go('${n[0]}')"><span class="ms">${n[2]}</span>${n[1]}</button>`).join('');
  $('navS').innerHTML = h; $('navB').innerHTML = items.filter(n => n[0] !== 'laporan').map(n => `<button class="nl" data-p="${n[0]}" onclick="go('${n[0]}')"><span class="ms">${n[2]}</span>${n[1].split(' ')[0]}</button>`).join('');
  $('uName').textContent = S.user ? S.user.nama + ' • ' + S.user.peran : '';
}
function fillSel() { $('selUj').innerHTML = S.ujian.map(u => `<option value="${esc(u.ID)}"${u.ID === S.cur ? ' selected' : ''}>${esc(u.Nama)}</option>`).join('') || '<option>Belum ada ujian</option>'; }
function setCur(id) { S.cur = id; S.sid = null; persist(); renderPage(); }

// ── Router SPA: tampil/sembunyi section (tanpa server, tanpa ubah URL) ──
function go(p, nopush) {
  if (ROLE[S.user && S.user.peran] && !ROLE[S.user.peran].includes(p)) p = 'dashboard';
  if (p !== 'scan') stopCam(); S.page = p;
  document.querySelectorAll('.pg').forEach(s => s.classList.toggle('on', s.id === 'p-' + p));
  document.querySelectorAll('.nl[data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === p));
  renderPage(); scrollTo(0, 0);
  if (!nopush && location.hash !== '#/' + p) history.pushState(null, '', '#/' + p);
}
window.addEventListener('popstate', () => { const p = (location.hash.match(/^#\/(\w+)/) || [])[1]; if (S.user && S.t && p && NAV.some(n => n[0] === p)) go(p, true); });
function renderPage() { ({ siswa: rSiswa, pengguna: rPengguna, dashboard: rDash, ujian: rUjian, scan: rScan, rekap: rRekap, analisis: rAnalisis, laporan: rLaporan })[S.page](); }

// ── Dashboard ──
function rDash() {
  const el = $('p-dashboard'), id = S.cur; if (!id) return el.innerHTML = empty('Belum ada ujian. Buat di menu Ujian & Kunci.');
  const R = rows(id), d = R.filter(x => x.r), avg = d.length ? d.reduce((a, x) => a + x.r.n, 0) / d.length : 0, tun = d.filter(x => x.ok).length, pct = d.length ? tun / d.length * 100 : 0;
  const bk = [0, 0, 0, 0, 0]; d.forEach(x => bk[x.r.n >= 60 ? Math.min(4, Math.floor(x.r.n / 10) - 5) : 0]++);
  const mx = Math.max(1, ...bk), lb = ['Di bawah 60', '60-69', '70-79', '80-89', '90+'], an = S.an[id], ins = [];
  if (an && an.items.length && an.n) { const h = an.items.slice().sort((a, b) => a.p - b.p)[0]; ins.push(`Soal tersulit: butir ${noLabel(h.no)} (p = ${h.p}).`); ins.push(`${an.items.filter(i => i.kat !== 'Diterima').length} soal perlu revisi atau ditolak.`); }
  if (d.length) ins.push(`${d.length - tun} siswa perlu remedial.`);
  el.innerHTML = `<h2>Selamat datang, ${esc(S.user.nama)}</h2>
  <div class="kpis"><div class="card kpi"><span class="mu">Total Ujian</span><b>${S.ujian.length}</b></div><div class="card kpi"><span class="mu">Siswa Terkoreksi</span><b>${d.length}/${R.length}</b></div>
  <div class="card kpi"><span class="mu">Rata-rata Nilai</span><b>${avg.toFixed(1)}</b></div><div class="card kpi"><span class="mu">Ketuntasan</span><b>${pct.toFixed(0)}%</b></div></div>
  <div class="two"><div class="card"><h3>Sebaran Nilai Siswa</h3><div class="bars">${bk.map((v, i) => `<div class="bar"><b>${v}</b><i style="height:${v / mx * 100}%"></i><span>${lb[i]}</span></div>`).join('')}</div></div>
  <div class="card"><h3>Ketuntasan (KKM ${esc((U(id) || {}).KKM)})</h3><div class="donut" style="background:conic-gradient(var(--gr) ${pct}%,var(--tint) 0)"><b>${pct.toFixed(0)}%</b></div>
  <p class="mu">${ins.map(esc).join('<br>') || 'Belum ada data jawaban.'}</p></div></div>
  <h3>Daftar Ujian</h3><div class="tw"><table><tr><th>Ujian</th><th>Kelas</th><th>Tanggal</th><th>Progres</th></tr>${S.ujian.map(u => { const r = rows(u.ID), n = r.filter(x => x.r).length, p = r.length ? n / r.length * 100 : 0;
    return `<tr class="cl" onclick="setCur('${esc(u.ID)}');fillSel()"><td>${esc(u.Nama)}</td><td>${esc(u.Kelas)}</td><td>${esc(u.Tanggal)}</td><td><div class="prog"><i style="width:${p}%"></i></div>${n}/${r.length}</td></tr>`; }).join('')}</table></div>`;
}

// ── Ujian & Soal (PG, PG Kompleks, Benar/Salah, Menjodohkan, Isian, Uraian) ──
const DFL = { PG: ['A', 1, ''], PGK: ['AB', 2, 5], BS: ['B', 1, ''], Jodoh: ['AB', 4, 4], Isian: ['', 2, ''], Uraian: ['', 5, ''] };
const dfl = t => ({ tipe: t, kunci: DFL[t][0], alt: t === 'Jodoh' ? 'P' : '', bobot: DFL[t][1], rubrik: DFL[t][2], materi: '' });
const cntIn = (pre, f) => TYP.map(t => `<label class="ct">${t[1]}<input id="${pre}_${t[3]}" type="number" min="0" max="${t[2]}" value="${f(t[0])}"></label>`).join('');
function rUjian() {
  const el = $('p-ujian'), id = S.cur, nb = u => { const k = KA(u.ID), c = t => k.filter(x => x.Tipe === t).length; return TYP.filter(t => c(t[0])).map(t => c(t[0]) + ' ' + t[1]).join(' • ') || '–'; };
  let h = `<h2>Ujian &amp; Soal</h2><div class="card"><h3>Buat Ujian Baru</h3><div class="row"><input id="nu_n" placeholder="Nama ujian" maxlength="80"><input id="nu_m" placeholder="Mapel"><input id="nu_k" placeholder="Kelas (mis. VIII-A)"></div>
  <div class="row" style="margin-top:8px">${cntIn('nu', t => t === 'PG' ? 20 : 0)}<button class="btn pri" onclick="buatUjian()">Buat</button></div></div>`;
  if (S.ujian.length) h += `<div class="card"><h3>Daftar Ujian</h3><div class="tw"><table><tr><th>Ujian</th><th>Kelas</th><th>Soal</th><th style="width:96px">Aksi</th></tr>${S.ujian.map(u => { const mine = canEd(u.IDGuru); return `<tr${u.ID === id ? ' style="background:var(--tint)"' : ''}><td>${esc(u.Nama)}${mine ? '' : ' <span class="tg" title="Dibuat pengguna lain">hanya lihat</span>'}</td><td>${esc(u.Kelas)}</td><td><small class="mu">${nb(u)}</small></td><td><button class="btn gh" style="min-height:36px;padding:0 10px" onclick="setCur('${esc(u.ID)}');fillSel()" aria-label="Pilih ${esc(u.Nama)}"><span class="ms">${mine ? 'edit' : 'visibility'}</span></button> ${mine ? `<button class="btn gh" style="min-height:36px;padding:0 10px" onclick="askDelUjian('${esc(u.ID)}')" aria-label="Hapus ${esc(u.Nama)}"><span class="ms">delete</span></button>` : ''}</td></tr>`; }).join('')}</table></div></div>`;
  if (id && !canUj(id)) h += `<div class="card"><h3>Soal &amp; Kunci — ${esc((U(id) || {}).Nama)}</h3><p class="mu">Ujian ini dibuat pengguna lain, jadi hanya dapat dilihat. Soal, kunci, nilai, dan ujian ini hanya dapat diubah atau dihapus oleh pembuatnya.</p>
    <div class="row" style="margin-top:8px"><button class="btn gh" style="border:1px solid var(--bd)" onclick="ljkDlg()"><span class="ms">print</span>Cetak LJK</button></div></div>`;
  else if (id) {
    if (S.itemsFor !== id || !S.itemsDirty) { S.items = KA(id).map(k => ({ tipe: k.Tipe, kunci: k.Kunci || (k.Tipe === 'PG' ? 'A' : ''), alt: k.Alternatif || '', bobot: +k.Bobot, rubrik: k.Rubrik || '', materi: k.Materi || '' })); S.itemsFor = id; S.itemsDirty = false; }
    const c = t => S.items.filter(x => x.tipe === t).length;
    h += `<div class="card"><h3>Soal &amp; Kunci — ${esc((U(id) || {}).Nama)}</h3><div class="row"><label for="kkm" class="ct">KKM<input id="kkm" type="number" min="0" max="100" value="${esc((U(id) || {}).KKM)}" oninput="S.itemsDirty=true"></label></div>
    <div class="row" style="margin-top:8px">${cntIn('ct', c)}<button class="btn gh" style="border:1px solid var(--bd)" onclick="setCounts()">Terapkan jumlah</button></div>
    <small class="mu">Mengurangi jumlah soal menghapus jawaban/skor butir yang dihapus. Nilai akhir = skor diperoleh ÷ total skor maksimal × 100. PG Kompleks, Benar/Salah, dan Menjodohkan dinilai otomatis dari jawaban siswa (input di menu Input &amp; Scan).</small>
    <div class="row" style="margin-top:8px"><input id="qk" placeholder="Input cepat kunci PG, mis. BACDEABCDA" style="text-transform:uppercase"><button class="btn gh" onclick="quick()">Terapkan</button></div><div id="kg"></div><p id="kTot" class="mu" style="margin-top:8px"></p>
    <div class="row" style="margin-top:12px"><button class="btn pri" onclick="simpanSoal()">Simpan Soal</button><button class="btn gh" style="border:1px solid var(--bd)" onclick="ljkDlg()"><span class="ms">print</span>Cetak LJK</button></div></div>`;
  }
  el.innerHTML = h; if (id && canUj(id)) drawSoal();
}
const bobotIn = i => `<label class="sk">skor maks<input type="number" inputmode="decimal" min="0.5" max="99" step="0.5" value="${S.items[i].bobot}" oninput="setIt(${i},'bobot',this.value)"></label>`;
const txtIn = (i, f, ph, v) => `<input placeholder="${ph}" value="${esc(v)}" maxlength="${f === 'rubrik' ? 400 : 120}" oninput="setIt(${i},'${f}',this.value)" aria-label="${ph}">`;
const parIn = i => `<label class="pr"><input type="checkbox" ${S.items[i].alt === 'P' ? 'checked' : ''} onchange="setPar(${i},this.checked)"> skor sebagian</label>`;
const optSel = (i, lo, hi, v, fn, lb) => `<label class="sk">${lb}<select onchange="${fn}(${i},this.value)" style="min-height:36px">${Array.from({ length: hi - lo + 1 }, (_, k) => lo + k).map(x => `<option${x === v ? ' selected' : ''}>${x}</option>`).join('')}</select></label>`;
function drawSoal() {
  const T = {}; TYP.forEach(t => T[t[0]] = []); S.items.forEach((it, i) => T[it.tipe].push(i));
  let h = '';
  if (T.PG.length) h += '<h4>Pilihan Ganda</h4>' + T.PG.map((i, n) => `<div class="krow"><b>${n + 1}</b><div class="bub">${LET.map(l => `<button class="b${l === S.items[i].kunci ? ' on' : ''}" onclick="setK(${i},'${l}',this)" aria-label="No ${n + 1} ${l}">${l}</button>`).join('')}</div>${bobotIn(i)}</div>`).join('');
  if (T.PGK.length) h += '<h4>Pilihan Ganda Kompleks <small class="mu">(lebih dari satu jawaban benar — pilih semua kunci)</small></h4>' + T.PGK.map((i, n) => { const it = S.items[i], m = +it.rubrik || 5;
    return `<div class="krow"><b>K${n + 1}</b><div class="bub">${LX.slice(0, m).split('').map(l => `<button class="b${it.kunci.indexOf(l) >= 0 ? ' on' : ''}" onclick="togK(${i},'${l}')" aria-label="K${n + 1} ${l}">${l}</button>`).join('')}</div>${optSel(i, 3, 6, m, 'setOpsi', 'opsi')}${parIn(i)}${bobotIn(i)}</div>`; }).join('');
  if (T.BS.length) h += '<h4>Benar / Salah <small class="mu">(satu soal dapat berisi beberapa pernyataan)</small></h4>' + T.BS.map((i, n) => { const it = S.items[i], key = String(it.kunci || 'B');
    return `<div class="krow"><b>BS${n + 1}</b><div class="bs">${key.split('').map((c, p) => `<span class="bsr"><small>${p + 1}</small><button class="b${c === 'B' ? ' on' : ''}" onclick="setBS(${i},${p},'B')" aria-label="BS${n + 1} pernyataan ${p + 1} Benar">B</button><button class="b${c === 'S' ? ' on' : ''}" onclick="setBS(${i},${p},'S')" aria-label="BS${n + 1} pernyataan ${p + 1} Salah">S</button></span>`).join('')}</div>
      <button class="btn gh sm" onclick="bsN(${i},1)" ${key.length >= 8 ? 'disabled' : ''}>+ pernyataan</button><button class="btn gh sm" onclick="bsN(${i},-1)" ${key.length <= 1 ? 'disabled' : ''}>− pernyataan</button>${parIn(i)}${bobotIn(i)}</div>`; }).join('');
  if (T.Jodoh.length) h += '<h4>Menjodohkan <small class="mu">(pilih pasangan jawaban tiap premis)</small></h4>' + T.Jodoh.map((i, n) => { const it = S.items[i], key = String(it.kunci || 'AB'), m = Math.max(2, Math.min(10, +it.rubrik || key.length));
    return `<div class="krow"><b>J${n + 1}</b><div class="bs">${key.split('').map((c, p) => `<span class="bsr"><small>${p + 1}→</small><select onchange="setJd(${i},${p},this.value)" aria-label="J${n + 1} premis ${p + 1}">${LX.slice(0, m).split('').map(l => `<option${l === c ? ' selected' : ''}>${l}</option>`).join('')}</select></span>`).join('')}</div>
      <button class="btn gh sm" onclick="jdN(${i},1)" ${key.length >= 8 ? 'disabled' : ''}>+ premis</button><button class="btn gh sm" onclick="jdN(${i},-1)" ${key.length <= 2 ? 'disabled' : ''}>− premis</button>${optSel(i, 2, 10, m, 'setOpsi', 'pilihan')}${parIn(i)}${bobotIn(i)}</div>`; }).join('');
  if (T.Isian.length) h += '<h4>Isian Singkat</h4>' + T.Isian.map((i, n) => `<div class="krow"><b>I${n + 1}</b>${txtIn(i, 'kunci', 'Kunci jawaban', S.items[i].kunci)}${txtIn(i, 'alt', 'Jawaban lain yang benar (opsional)', S.items[i].alt)}${bobotIn(i)}</div>`).join('');
  if (T.Uraian.length) h += '<h4>Uraian</h4>' + T.Uraian.map((i, n) => `<div class="krow"><b>U${n + 1}</b>${txtIn(i, 'rubrik', 'Pedoman penskoran / rubrik (opsional)', S.items[i].rubrik)}${bobotIn(i)}</div>`).join('');
  $('kg').innerHTML = h || '<p class="mu">Belum ada butir soal.</p>'; totSoal();
}
function totSoal() { const t = S.items.reduce((a, x) => a + (+x.bobot || 0), 0); const e = $('kTot'); if (e) e.textContent = `${S.items.length} butir • total skor maksimal ${r2(t)}`; }
function setIt(i, f, v) { S.items[i][f] = f === 'bobot' ? v : v; S.itemsDirty = true; if (f === 'bobot') totSoal(); }
function setK(i, l, b) { S.items[i].kunci = l; S.itemsDirty = true; b.parentNode.querySelectorAll('.b').forEach(x => x.classList.toggle('on', x === b)); }
// penyunting jenis baru: ubah state lalu gambar ulang daftar soal (nilai input lain tidak hilang karena tersimpan di S.items)
const dirty = () => { S.itemsDirty = true; drawSoal(); };
function togK(i, l) { const it = S.items[i], a = it.kunci.split('').filter(Boolean), x = a.indexOf(l); if (x >= 0) { if (a.length > 1) a.splice(x, 1); else return toast('Minimal satu kunci.', 1); } else a.push(l); it.kunci = a.sort().join(''); dirty(); }
function setOpsi(i, v) {
  const it = S.items[i], m = +v; it.rubrik = m;
  if (it.tipe === 'PGK') { it.kunci = it.kunci.split('').filter(c => LX.indexOf(c) < m).join('') || 'A'; }
  else it.kunci = it.kunci.split('').map(c => LX.indexOf(c) < m ? c : 'A').join('');
  dirty();
}
function setPar(i, c) { S.items[i].alt = c ? 'P' : ''; S.itemsDirty = true; }
function setBS(i, p, v) { const a = String(S.items[i].kunci || 'B').split(''); a[p] = v; S.items[i].kunci = a.join(''); dirty(); }
function bsN(i, d) { let k = String(S.items[i].kunci || 'B'); if (d > 0 && k.length < 8) k += 'B'; else if (d < 0 && k.length > 1) k = k.slice(0, -1); S.items[i].kunci = k; dirty(); }
function setJd(i, p, l) { const a = String(S.items[i].kunci).split(''); a[p] = l; S.items[i].kunci = a.join(''); S.itemsDirty = true; }
function jdN(i, d) { let k = String(S.items[i].kunci || 'AB'); if (d > 0 && k.length < 8) k += 'A'; else if (d < 0 && k.length > 2) k = k.slice(0, -1); S.items[i].kunci = k; dirty(); }
function quick() { const q = $('qk').value.toUpperCase().replace(/[^A-E]/g, ''); let n = 0; S.items.forEach(it => { if (it.tipe === 'PG') { if (q[n]) it.kunci = q[n]; n++; } }); S.itemsDirty = true; drawSoal(); toast('Input cepat diterapkan (belum disimpan).'); }
function setCounts() {
  const want = {}, old = {}; TYP.forEach(t => { want[t[0]] = Math.max(0, Math.min(t[2], Math.round(+$('ct_' + t[3]).value) || 0)); old[t[0]] = []; });
  S.items.forEach(x => old[x.tipe].push(x)); const out = [];
  TYP.forEach(t => { for (let i = 0; i < want[t[0]]; i++) out.push(old[t[0]][i] || dfl(t[0])); });
  if (!out.length) return toast('Minimal 1 butir soal.', 1); S.items = out; S.itemsDirty = true; drawSoal(); toast('Jumlah soal diterapkan (belum disimpan).');
}
function simpanSoal() {
  const id = S.cur, kkm = Math.min(100, Math.max(0, +$('kkm').value || 75)); if (!canUj(id)) return toast('Hanya pembuat ujian yang dapat mengubah soal.', 1);
  for (const it of S.items) { const b = +it.bobot; if (!(b > 0 && b <= 99)) return toast('Skor maksimal tiap butir harus 0,5 – 99.', 1); }
  const items = S.items.map(x => ({ tipe: x.tipe, kunci: x.kunci, alt: x.alt, bobot: +x.bobot, rubrik: x.rubrik, materi: x.materi }));
  run('saveSoal', { ujian: id, kkm: kkm, items: items }, d => {
    S.kunci = S.kunci.filter(k => k.IDUjian !== id).concat(d.kunci); const i = S.ujian.findIndex(u => u.ID === id); if (i >= 0) S.ujian[i] = d.ujian; S.an[id] = d.analisis;
    const ok = {}; d.kunci.forEach(k => ok[k.No] = 1); Object.keys(S.jaw[id] || {}).forEach(sid => Object.keys(S.jaw[id][sid]).forEach(n => { if (!ok[n]) delete S.jaw[id][sid][n]; }));
    S.itemsDirty = false; S.scanFor = null; persist(); renderPage(); toast('Soal tersimpan.');
  }, () => toast('Belum tersimpan di server. Coba simpan lagi.', 1));
}
function buatUjian() {
  const o = { nama: $('nu_n').value.trim(), mapel: $('nu_m').value.trim(), kelas: $('nu_k').value.trim() }; let tot = 0;
  TYP.forEach(t => { const n = Math.max(0, Math.min(t[2], Math.round(+$('nu_' + t[3]).value) || 0)); tot += n; o[{ PG: 'pg', PGK: 'pgk', BS: 'bs', Jodoh: 'jodoh', Isian: 'isian', Uraian: 'uraian' }[t[0]]] = n; });
  if (!o.nama || !o.kelas) return toast('Isi nama ujian dan kelas.', 1);
  if (tot < 1) return toast('Minimal 1 butir soal.', 1);
  run('createUjian', o, d => { S.ujian.push(d.ujian); S.kunci = S.kunci.concat(d.kunci); S.cur = d.ujian.ID; S.an[d.ujian.ID] = { items: [], rel: 0, n: 0 }; S.itemsFor = null; persist(); fillSel(); renderPage(); toast('Ujian dibuat. Atur kunci & skor di bawah.'); });
}
function askDelUjian(id) {
  const u = U(id); if (!u) return; const n = Object.keys(S.jaw[id] || {}).length;
  openModal('Hapus ujian?', `<p>Hapus ujian <b>${esc(u.Nama)}</b> (${esc(u.Kelas)})?</p><p class="wc" style="margin-top:8px">Kunci soal, ${n} siswa yang sudah dikoreksi beserta jawaban, skor, nilai, dan hasil analisisnya ikut terhapus permanen. Foto LJK di Drive dipindah ke tempat sampah. Tindakan ini tidak dapat dibatalkan.</p>
  <div class="row" style="margin-top:12px"><button class="btn pri" id="bDelU" onclick="doDelUjian('${esc(id)}')"><span class="ms">delete</span>Ya, hapus ujian</button><button class="btn gh" onclick="closeModal()">Batal</button></div>`);
}
function doDelUjian(id) {
  const b = $('bDelU'); b.disabled = true;
  run('deleteUjian', { ujian: id }, () => {
    stopCam(); S.ujian = S.ujian.filter(u => u.ID !== id); S.kunci = S.kunci.filter(k => k.IDUjian !== id); delete S.jaw[id]; delete S.an[id];
    if (S.cur === id) { S.cur = S.ujian[0] ? S.ujian[0].ID : null; S.sid = null; } S.scanFor = null; S.itemsFor = null; S.itemsDirty = false; persist(); closeModal(); fillSel(); renderPage(); toast('Ujian dihapus.');
  }, () => { b.disabled = false; });
}


// ── Input & Scan (OMR otomatis) ──
let loopT = 0, okN = 0, lastC = null, busy = false, cool = 0, lc = null;
function loadDraft() { const J = S.jaw[S.cur] || {}; S.draft = Object.assign({}, J[S.sid] || {}); S.st = {}; S.foto = null; S.pending = false; const sr = $('sr'); if (sr) sr.hidden = true; }
function rScan() {
  const el = $('p-scan'), id = S.cur; if (!id) { stopCam(); S.scanFor = null; return el.innerHTML = empty('Pilih atau buat ujian terlebih dahulu.'); }
  const ss = SIS(id); if (!ss.length) { stopCam(); S.scanFor = null; return el.innerHTML = empty('Belum ada siswa di kelas ' + esc((U(id) || {}).Kelas) + '.'); }
  let fresh = false;
  if (S.scanFor !== id || !$('scanRoot')) { stopCam(); S.scanFor = id; buildScan(); fresh = true; }
  if (!ss.find(s => s.ID === S.sid)) { S.sid = (ss.find(s => !(S.jaw[id] || {})[s.ID]) || ss[0]).ID; fresh = true; }
  if (fresh) loadDraft(); refreshScan();
}
function buildScan() {
  $('p-scan').innerHTML = `<div id="scanRoot"><h2>Input &amp; Scan Jawaban</h2>
  <div class="card"><div class="row"><b id="scCnt"></b></div><div class="prog" style="margin:8px 0 12px"><i id="scBar"></i></div>
    <label for="selSis">Siswa</label><select id="selSis" onchange="pickSis(this.value)" style="width:100%"></select></div>
  <div class="cam"><div class="row" style="margin-bottom:8px">
    <button class="btn am" onclick="camToggle()"><span class="ms">photo_camera</span><span id="bCamT">Buka Kamera</span></button>
    <label class="btn gh camup"><span class="ms">upload</span>Unggah Foto<input type="file" accept="image/*" capture="environment" hidden onchange="pickFile(this)"></label>
    <button class="btn gh camup" onclick="ljkDlg()"><span class="ms">print</span>Cetak LJK</button></div>
    <div class="vw" id="vw" hidden><video id="vid" playsinline muted></video><canvas id="ov"></canvas></div>
    <div class="row camctl" id="camCtl" hidden><span id="camSt" class="camst">Arahkan kamera ke LJK</span><button class="btn pri" onclick="capture()"><span class="ms">camera</span>Ambil</button></div>
    <div id="scLink"></div>
    <label class="chk"><input type="checkbox" id="auto" ${S.auto ? 'checked' : ''} onchange="S.auto=this.checked"> Ambil otomatis saat LJK terdeteksi &amp; stabil</label>
    <small class="camtip">Tips: LJK rata di meja, cahaya cukup, 4 kotak hitam di sudut harus masuk bingkai. Gunakan LJK hasil menu <b>Cetak LJK</b>.</small></div>
  <div class="card" id="sr" hidden></div><div class="card" id="cc"></div></div>`;
}
function scanLink() { if (!canUj(S.cur)) return ''; return `<a class="btn am" style="margin-top:10px" href="scanner.html#u=${encodeURIComponent(S.cur)}"><span class="ms">qr_code_scanner</span>Scan Kamera Penuh</a>`; }
function refreshScan() {
  const lk = $('scLink'); if (lk && !lk.firstChild) lk.innerHTML = scanLink();
  const id = S.cur, ss = SIS(id), J = S.jaw[id] || {}, done = ss.filter(s => J[s.ID]).length;
  $('scCnt').textContent = `Terkoreksi ${done}/${ss.length}`; $('scBar').style.width = done / ss.length * 100 + '%';
  $('selSis').innerHTML = ss.map((s, i) => `<option value="${esc(s.ID)}"${s.ID === S.sid ? ' selected' : ''}>${J[s.ID] ? '✓ ' : ''}${i + 1}. ${esc(s.Nama)} (${esc(s.NIS)})</option>`).join(''); drawCorr();
}
function pickSis(v) { S.sid = v; loadDraft(); refreshScan(); }
function akRow(k) {   // baris jawaban siswa untuk PG Kompleks / Benar-Salah / Menjodohkan
  const s = S.st[k.No] || '', no = k.No, v = String(S.draft[no] || ''), kc = String(k.Kunci), n = kc.length, m = Math.min(10, Math.max(2, +k.Rubrik || n)), lb = noLabel(no);
  const kn = `<small class="mu" style="flex:1 1 100%">Kunci: ${esc(kc.split('').join(k.Tipe === 'PGK' ? ' + ' : ' '))}${k.Alternatif === 'P' ? ' • skor sebagian' : ' • harus benar semua'} • skor maks ${+k.Bobot}</small>`;
  let inp = '';
  if (k.Tipe === 'PGK') inp = `<div class="bub">${LX.slice(0, Math.min(6, +k.Rubrik || 5)).split('').map(l => `<button class="b${v.indexOf(l) >= 0 ? ' on' : ''}" onclick="setM(${no},'${l}',this)" aria-label="${lb} ${l}">${l}</button>`).join('')}</div>`;
  else if (k.Tipe === 'BS') { const a = (v + '________').slice(0, n); inp = `<div class="bs">${a.split('').map((c, p) => `<span class="bsr"><small>${p + 1}</small><button class="b${c === 'B' ? ' on' : ''}" onclick="setBSa(${no},${p},'B',this)" aria-label="${lb} pernyataan ${p + 1} Benar">B</button><button class="b${c === 'S' ? ' on' : ''}" onclick="setBSa(${no},${p},'S',this)" aria-label="${lb} pernyataan ${p + 1} Salah">S</button></span>`).join('')}</div>`; }
  else { const a = (v + '________').slice(0, n); inp = `<div class="bs">${a.split('').map((c, p) => `<span class="bsr"><small>${p + 1}→</small><select onchange="setJa(${no},${p},this.value)" aria-label="${lb} premis ${p + 1}"><option value="">–</option>${LX.slice(0, m).split('').map(l => `<option${l === c ? ' selected' : ''}>${l}</option>`).join('')}</select></span>`).join('')}</div>`; }
  return `<div class="krow ${s}" id="kr${no}"><b>${lb}</b>${inp}${kn}</div>`;
}
function ownAk(no, f) {   // ubah draft jawaban string per butir; hapus bila kosong semua
  const k = KA(S.cur).find(x => x.No === no), n = String(k.Kunci).length; let a = (String(S.draft[no] || '') + '_'.repeat(n)).slice(0, n).split(''); f(a, k);
  return a;
}
function setM(no, l, b) { let a = String(S.draft[no] || '').split('').filter(Boolean); const i = a.indexOf(l); if (i >= 0) a.splice(i, 1); else a.push(l); a.sort(); if (a.length) S.draft[no] = a.join(''); else delete S.draft[no]; b.classList.toggle('on'); clrSt(no); }
function setBSa(no, p, v, b) { const a = ownAk(no, x => { x[p] = x[p] === v ? '_' : v; }), t = a.join(''); if (/^_+$/.test(t)) delete S.draft[no]; else S.draft[no] = t; b.parentNode.querySelectorAll('.b').forEach(x => x.classList.toggle('on', x === b && a[p] === v)); clrSt(no); }
function setJa(no, p, l) { const a = ownAk(no, x => { x[p] = l || '_'; }), t = a.join(''); if (/^_+$/.test(t)) delete S.draft[no]; else S.draft[no] = t; clrSt(no); }
function drawCorr() {
  const id = S.cur, ks = KA(id), pg = ks.filter(k => k.Tipe === 'PG'), ot = ks.filter(k => k.Tipe === 'Isian' || k.Tipe === 'Uraian'), ak = ks.filter(k => k.Tipe === 'PGK' || k.Tipe === 'BS' || k.Tipe === 'Jodoh'), bad = ks.filter(k => S.st[k.No] === 'ragu' || S.st[k.No] === 'ganda').length, kos = pg.filter(k => S.st[k.No] === 'kosong').length;
  const lbl = { ragu: 'ragu-ragu', ganda: 'terisi ganda', kosong: 'kosong' }, mine = canUj(id);
  let h = `<h3>Koreksi Jawaban &amp; Skor</h3>${mine ? '' : '<p class="wc" style="margin-bottom:8px">Ujian ini dibuat pengguna lain: nilai hanya dapat dilihat, tidak dapat disimpan.</p>'}<p class="mu" style="margin-bottom:8px">Ketuk huruf untuk mengubah (ketuk lagi untuk menghapus); isi kotak skor untuk butir isian/uraian.${bad ? ` <b class="wc">${bad} butir perlu dicek (ditandai).</b>` : ''}${kos ? ` ${kos} nomor PG kosong.` : ''}</p>`;
  h += pg.map(k => { const s = S.st[k.No] || '', lb = lbl[s];
    return `<div class="krow ${s}" id="kr${k.No}"><b>${k.No}</b><div class="bub">${LET.map(l => `<button class="b${S.draft[k.No] === l ? ' on' : ''}" onclick="setA(${k.No},'${l}',this)" aria-label="No ${k.No} ${l}">${l}</button>`).join('')}</div>${lb ? `<small class="fl">${lb}</small>` : ''}</div>`; }).join('');
  if (ak.length) h += '<h4>PG Kompleks, Benar/Salah &amp; Menjodohkan — jawaban siswa (dinilai otomatis)</h4>' + ak.map(akRow).join('');
  if (ot.length) h += '<h4>Isian &amp; Uraian — skor tiap butir</h4>' + ot.map(k => { const s = S.st[k.No] || '', lb = lbl[s], v = S.draft[k.No];
    const hint = k.Tipe === 'Isian' ? (k.Kunci ? `Kunci: ${esc(k.Kunci)}${k.Alternatif ? ' / ' + esc(k.Alternatif) : ''}` : '') : esc(k.Rubrik || '');
    return `<div class="krow ${s}" id="kr${k.No}"><b>${noLabel(k.No)}</b><label class="sk" style="margin:0"><input type="number" inputmode="decimal" min="0" max="${+k.Bobot}" step="0.5" value="${v === undefined ? '' : v}" oninput="setS(${k.No},this.value)" aria-label="Skor ${noLabel(k.No)}"> / ${+k.Bobot}</label>${hint ? `<small class="mu" style="flex:1 1 100%">${hint}</small>` : ''}${lb ? `<small class="fl">${lb}</small>` : ''}</div>`; }).join('');
  $('cc').innerHTML = h + (mine ? `<div class="row" style="margin-top:12px"><button class="btn pri lg" onclick="simpan()">Simpan &amp; Lanjut <span class="ms">arrow_forward</span></button></div>` : '');
}
function clrSt(no) { delete S.st[no]; const r = $('kr' + no); if (r) { r.className = 'krow'; const f = r.querySelector('.fl'); if (f) f.remove(); } }
function setA(no, l, b) {
  if (S.draft[no] === l) { delete S.draft[no]; b.classList.remove('on'); } else { S.draft[no] = l; b.parentNode.querySelectorAll('.b').forEach(x => x.classList.toggle('on', x === b)); }
  clrSt(no);
}
function setS(no, v) {
  const k = KA(S.cur).find(x => x.No === no); if (v === '') delete S.draft[no]; else { let x = Math.round(+v * 100) / 100; if (isNaN(x) || x < 0) return; if (x > +k.Bobot) { x = +k.Bobot; toast('Skor maksimal butir ini ' + x + '.', 1); } S.draft[no] = x; }
  clrSt(no);
}
function simpan() {
  const id = S.cur, sid = S.sid, dr = Object.assign({}, S.draft), ks = KA(id); if (!canUj(id)) return toast('Ujian ini dibuat pengguna lain; hanya pembuatnya yang dapat menyimpan nilai.', 1); if (!Object.keys(dr).length) return toast('Isi minimal satu jawaban atau skor.', 1);
  const ans = {}, skor = {}, jwb = {}; ks.forEach(k => { if (k.Tipe === 'PG') { if (dr[k.No]) ans[k.No] = dr[k.No]; } else if (OTO[k.Tipe]) jwb[k.No] = dr[k.No] === undefined ? null : dr[k.No]; else skor[k.No] = dr[k.No] === undefined ? null : dr[k.No]; });
  (S.jaw[id] = S.jaw[id] || {})[sid] = dr; const foto = S.foto; persist(); toast('Tersimpan: ' + nmS(sid));   // UI instan
  run('saveJawaban', { ujian: id, sid: sid, ans: ans, skor: skor, jwb: jwb, sumber: foto ? 'Scan' : 'Manual' }, d => { S.an[id] = d.analisis; persist(); }, () => toast('Belum tersinkron untuk ' + nmS(sid) + '. Simpan ulang siswa ini.', 1));
  if (foto) run('uploadFoto', { ujian: id, sid: sid, b64: foto.split(',')[1] });
  const nx = SIS(id).find(s => !S.jaw[id][s.ID]); S.sid = nx ? nx.ID : sid; loadDraft(); refreshScan(); cool = Date.now() + 2500; okN = 0; scrollTo(0, 0);
}

// ── Kamera: pratinjau hidup + deteksi 4 penanda + ambil otomatis ──
function camToggle() { if (stream) return stopCam(); camOn(); }
async function camOn() {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    try { await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch (e) {}
    const v = $('vid'); v.srcObject = stream; $('vw').hidden = false; $('camCtl').hidden = false; $('bCamT').textContent = 'Tutup Kamera'; await v.play(); okN = 0; camLoop();
  } catch (e) { stream = null; toast('Kamera tidak bisa diakses. Gunakan Unggah Foto.', 1); }
}
function stopCam() {
  clearTimeout(loopT); if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
  const a = $('vw'), b = $('camCtl'), c = $('bCamT'); if (a) a.hidden = true; if (b) b.hidden = true; if (c) c.textContent = 'Buka Kamera'; okN = 0;
}
const camSt = (m, c) => { const e = $('camSt'); if (e) { e.textContent = m; e.dataset.k = c || ''; } };
function camLoop() {
  if (!stream) return; const v = $('vid');
  if (v.videoWidth && !busy) {
    const w = 480, h = Math.round(w * v.videoHeight / v.videoWidth); lc = lc || document.createElement('canvas'); lc.width = w; lc.height = h;
    const cx = lc.getContext('2d', { willReadFrequently: true }); cx.drawImage(v, 0, 0, w, h);
    let det = null; try { det = findMarkers(toGray(cx.getImageData(0, 0, w, h)), w); } catch (e) {}
    guide(det, w, h);
    if (!det) { okN = 0; lastC = null; camSt('Arahkan ke LJK — 4 kotak hitam sudut harus terlihat'); }
    else if (det.frac < 0.28) { okN = 0; camSt('Dekatkan kamera sampai LJK memenuhi layar', 'w'); }
    else {
      const c = det.pts.reduce((a, p) => ({ x: a.x + p.x / 4, y: a.y + p.y / 4 }), { x: 0, y: 0 }); okN = lastC && Math.hypot(c.x - lastC.x, c.y - lastC.y) < w * 0.02 ? okN + 1 : 1; lastC = c;
      if (S.pending) camSt('Hasil sudah dibaca — periksa & simpan, atau ketuk Ambil untuk ulang', 'o');
      else if (okN >= 5 && S.auto && Date.now() > cool) { camSt('Membaca…', 'o'); return capture(); }
      else camSt(S.auto ? 'LJK terdeteksi — tahan stabil…' : 'LJK terdeteksi — ketuk Ambil', 'o');
    }
  }
  loopT = setTimeout(camLoop, 250);
}
function guide(det, w, h) {
  const o = $('ov'); if (!o) return; o.width = w; o.height = h; const c = o.getContext('2d'); c.clearRect(0, 0, w, h); c.lineWidth = 3;
  if (det) { c.strokeStyle = '#34B38A'; c.fillStyle = 'rgba(52,179,138,.18)'; c.beginPath(); det.pts.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.closePath(); c.fill(); c.stroke(); }
  else { const mw = w * 0.7, mh = mw * 1.535 > h * 0.92 ? h * 0.92 : mw * 1.535, bw = mh / 1.535; c.strokeStyle = 'rgba(255,255,255,.7)'; c.setLineDash([10, 8]); c.strokeRect((w - bw) / 2, (h - mh) / 2, bw, mh); }
}
function capture() {
  if (busy) return; const v = $('vid'); if (!stream || !v.videoWidth) return toast('Kamera belum siap.', 1);
  const r = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * r); c.height = Math.round(v.videoHeight * r); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); proses(c);
}
function pickFile(i) {
  const f = i.files[0]; if (!f) return; const im = new Image();
  im.onload = () => { const r = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * r); c.height = Math.round(im.height * r); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(im.src); i.value = ''; proses(c); };
  im.onerror = () => toast('Foto tidak bisa dibuka.', 1); im.src = URL.createObjectURL(f);
}

// ── Proses satu foto → jawaban & skor ──
function proses(c) {
  if (busy) return; busy = true; camSt('Membaca LJK…', 'o'); toast('Membaca LJK…');
  setTimeout(() => {
    try {
      const sp = specOf(S.cur), r = scanGray(toGray(c.getContext('2d').getImageData(0, 0, c.width, c.height)), sp);
      if (!r.ok) { toast(r.why, 1); camSt('Gagal membaca — coba lagi', 'w'); } else applyScan(r, sp);
    } catch (e) { toast('Gagal memproses foto: ' + e.message, 1); }
    finally { busy = false; }
  }, 30);
}
function applyScan(r, sp) {
  if (!Object.keys(r.q).length) { toast('Halaman ' + r.page + ' tidak berisi soal berbulatan, jadi tidak ada yang dibaca. Pindai halaman 1.', 1); camSt('Halaman tanpa soal berbulatan', 'w'); return; }
  const id = S.cur, ss = SIS(id), J = S.jaw[id] || {}; let who = '';
  if (r.noUrut !== null && r.noUrut >= 1 && r.noUrut <= ss.length) { S.sid = ss[r.noUrut - 1].ID; who = `No. Urut ${r.noUrut} → <b>${esc(ss[r.noUrut - 1].Nama)}</b>`; }
  else if (r.noUrut !== null) who = `<span class="wc">No. Urut ${r.noUrut} tidak ada di kelas ini — memakai siswa yang dipilih.</span>`;
  else who = 'No. Urut tidak terisi — memakai siswa yang dipilih: <b>' + esc(nmS(S.sid)) + '</b>';
  // gabungkan ke data tersimpan: halaman lain / butir yang tidak terbaca tetap utuh
  S.draft = Object.assign({}, J[S.sid] || {}); S.st = {};
  Object.keys(r.q).forEach(n => { const q = r.q[n]; if (q.a) S.draft[n] = q.a; else delete S.draft[n]; S.st[n] = q.st; });
  Object.keys(r.s).forEach(n => { const q = r.s[n]; if (q.v !== null) S.draft[n] = q.v; S.st[n] = q.st; });
  const all = Object.keys(r.q).map(n => r.q[n]).concat(Object.keys(r.s).map(n => r.s[n])), cnt = k => all.filter(q => q.st === k).length, ok = cnt('ok'), ragu = cnt('ragu'), gd = cnt('ganda'), ks = cnt('kosong');
  const wg = r.wg, cv = document.createElement('canvas'); cv.width = wg.w; cv.height = wg.h; const cx = cv.getContext('2d'), im = cx.createImageData(wg.w, wg.h);
  for (let i = 0, j = 0; i < wg.d.length; i++, j += 4) { im.data[j] = im.data[j + 1] = im.data[j + 2] = wg.d[i]; im.data[j + 3] = 255; }
  cx.putImageData(im, 0, 0); S.foto = cv.toDataURL('image/jpeg', 0.55);   // arsip: lembar yang sudah diluruskan
  paintRead(cx, sp, r); const url = cv.toDataURL('image/jpeg', 0.7);
  const sr = $('sr'); sr.hidden = false; S.pending = true;
  sr.innerHTML = `<h3>Hasil Pembacaan${r.pages > 1 ? ` — halaman ${r.page} dari ${r.pages}` : ''}</h3><p>${who}</p>${r.pages > 1 ? '<p class="mu">LJK ini berhalaman banyak: pindai tiap halaman, hasilnya digabung untuk siswa yang sama.</p>' : ''}${J[S.sid] ? '<p class="wc">Siswa ini sudah punya data tersimpan — hasil halaman ini akan menimpa butir yang sama.</p>' : ''}
    <div class="row" style="margin:8px 0"><span class="tg ok">${ok} terbaca</span><span class="tg wr">${ragu + gd} perlu dicek</span><span class="tg">${ks} kosong</span></div>
    ${r.lowContrast ? '<p class="wc">Foto kurang kontras/terlalu gelap — periksa hasil dengan teliti atau foto ulang dengan cahaya lebih terang.</p>' : ''}
    <img src="${url}" alt="Hasil bacaan LJK" class="ovimg" onclick="zoomOv()"><small class="mu">Ketuk gambar untuk memperbesar. Hijau = terbaca jelas, kuning = ragu, merah = ganda.</small>`;
  S.ovUrl = url; refreshScan(); sr.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  toast(ragu + gd ? `Terbaca. ${ragu + gd} butir perlu dicek.` : 'Terbaca semua. Periksa lalu Simpan.');
}
function zoomOv() { openModal('Hasil Bacaan LJK', `<img src="${S.ovUrl}" alt="Hasil bacaan LJK" style="width:100%;border-radius:8px"><div class="row" style="margin-top:12px"><a class="btn pri" download="hasil-scan-${esc(S.sid)}.jpg" href="${S.ovUrl}"><span class="ms">download</span>Unduh</a><button class="btn gh" onclick="closeModal()">Tutup</button></div>`); }
function openModal(t, h) { $('mT').textContent = t; $('mB').innerHTML = h; $('mdl').hidden = false; }
function closeModal() { $('mdl').hidden = true; $('mB').innerHTML = ''; }


// ── Cetak LJK ──
function ljkDlg() {
  const id = S.cur, u = U(id); if (!u) return toast('Pilih ujian dulu.', 1); const sp = specOf(id), ns = SIS(id).length; let np;
  try { np = ljkPages(sp); } catch (e) { return toast(e.message, 1); }
  openModal('Cetak LJK', `<p class="mu">LJK memuat Nama, Kelas, <b>No. Urut</b> (2 digit), ${sp.pg} soal pilihan ganda${sp.pgk.length?`, ${sp.pgk.length} PG kompleks`:''}${sp.bs.length?`, ${sp.bs.length} benar/salah`:''}${sp.jd.length?`, ${sp.jd.length} menjodohkan`:''} (semuanya dibaca otomatis), ${sp.isi.length} isian singkat, dan ${sp.ura.length} uraian. <b>Skor isian &amp; uraian diinput guru</b> di menu Input &amp; Scan. Ukuran: <b>${np} halaman per siswa</b>${np > 1 ? ' (butir terlalu banyak untuk 1 halaman; halaman lanjutan dibuat otomatis)' : ' — semua jenis soal muat 1 lembar'}.</p>
  <label for="pj_m">Jenis cetak</label><select id="pj_m" style="width:100%"><option value="siswa">Per siswa — nama &amp; No. Urut tercetak (${ns} siswa × ${np} hlm = ${ns * np} lembar) — disarankan</option><option value="blank">Kosong — siswa menghitamkan No. Urut sendiri (${np} lembar)</option></select>
  <p class="mu" style="margin-top:8px">Kertas <b>F4/Folio (215×330 mm)</b>, skala 100%, hitam-putih, tanpa header/footer. Bila printer tidak punya F4, cetak di A4 dengan pilihan <i>Fit to page</i> — tetap terbaca karena pemindai memakai 4 kotak sudut. Boleh difotokopi. LJK versi lama tidak bisa dibaca — cetak ulang.</p><div class="row" style="margin-top:12px"><button class="btn pri" onclick="printLjk()"><span class="ms">print</span>Cetak / Simpan PDF</button><button class="btn gh" onclick="closeModal()">Batal</button></div>`);
}
function printLjk() {
  const id = S.cur, u = U(id), sp = specOf(id), per = $('pj_m').value === 'siswa'; if (per && SIS(id).length > 99) return toast('No. Urut LJK hanya 2 digit (maks. 99 siswa per kelas). Pilih cetak kosong atau pecah kelas.', 1); const base = { judul: u.Nama, mapel: u.Mapel, kelas: u.Kelas, spec: sp, id: id }; let np, pages = [];
  try { np = ljkPages(sp); (per ? SIS(id) : [null]).forEach((s, i) => { for (let p = 1; p <= np; p++) pages.push(ljkSvg(Object.assign({}, base, s ? { nama: s.Nama, no: i + 1 } : {}, { page: p }))); }); } catch (e) { return toast(e.message, 1); }
  $('ljkPrint').innerHTML = pages.map(p => `<div class="sheet">${p}</div>`).join(''); document.body.classList.add('pj'); closeModal();
  const ps = document.createElement('style'); ps.id = 'pjStyle'; ps.textContent = '@page{size:215mm 330mm;margin:0}'; document.head.appendChild(ps);   // F4/Folio tanpa margin hanya saat cetak LJK
  window.onafterprint = () => { document.body.classList.remove('pj'); $('ljkPrint').innerHTML = ''; const x = $('pjStyle'); if (x) x.remove(); window.onafterprint = null; };
  setTimeout(() => print(), 150);
}
function acctDlg() {
  openModal('Akun', `<p><b>${esc(S.user.nama)}</b><br><span class="mu">${esc(S.user.peran)}</span></p><p class="mu" style="margin-top:8px">Masuk cukup dengan username. Anda hanya dapat mengubah atau menghapus data yang Anda input sendiri.</p>
  <div class="row" style="margin-top:12px"><button class="btn gh" onclick="theme()"><span class="ms">dark_mode</span>Mode Gelap</button><button class="btn gh" onclick="closeModal();logout()"><span class="ms">logout</span>Keluar</button></div>`);
}

// ── Pendaftaran, Data Siswa (impor massal), Pengguna ──
function doReg(e) {
  e.preventDefault(); const g = i => $(i).value.trim(), b = $('bReg'); b.disabled = true;
  run('register', { nama: g('rg_n'), username: g('rg_u'), email: g('rg_e'), sekolah: g('rg_s'), peran: $('rg_p').value },
    () => { b.disabled = false; show('login'); toast('Pendaftaran terkirim. Tunggu persetujuan admin.'); }, () => b.disabled = false);
  return false;
}
let imp = [], selS = {};
function rSiswa() {
  const ks = [...new Set(S.siswa.map(s => s.Kelas))].sort();
  $('p-siswa').innerHTML = `<h2>Data Siswa</h2><div class="card"><h3>Tambah Siswa Manual</h3><div class="row"><input id="as_n" placeholder="NIS" maxlength="20" inputmode="numeric" autocomplete="off"><input id="as_m" placeholder="Nama lengkap" maxlength="80" autocomplete="off"><input id="as_k" placeholder="Kelas (mis. VIII-A)" maxlength="20" list="as_kl" autocomplete="off"><datalist id="as_kl">${ks.map(k => `<option value="${esc(k)}">`).join('')}</datalist><button class="btn pri" id="as_b" onclick="addSis()"><span class="ms">person_add</span>Tambah</button></div></div>
  <div class="card"><h3>Impor Massal</h3><p class="mu">Tempel dari Excel atau unggah CSV. Kolom: NIS, Nama, Kelas (kelas boleh kosong jika diisi sebagai kelas bawaan). Maks 500 baris per impor.</p>
  <div class="row" style="margin:8px 0"><input id="im_k" placeholder="Kelas bawaan (mis. VIII-A)" oninput="preSis()"><label class="btn gh" style="margin:0;border:1px solid var(--bd)"><span class="ms">upload_file</span>Unggah CSV<input type="file" accept=".csv,.txt" hidden onchange="fileSis(this)"></label><button class="btn gh" onclick="tplSis()"><span class="ms">download</span>Template</button></div>
  <textarea id="im_t" rows="6" aria-label="Data siswa" placeholder="2024001 [tab] Andi Pratama [tab] VIII-A" style="width:100%;border:1px solid var(--bd);border-radius:8px;padding:8px;background:var(--card)" oninput="preSis()"></textarea><div id="im_p"></div></div>
  <div class="row" style="margin-bottom:8px"><input id="sq" placeholder="Cari nama / NIS…" oninput="drawSis()"><select id="sk" onchange="drawSis()" aria-label="Filter kelas"><option value="">Semua kelas</option>${ks.map(k => `<option>${esc(k)}</option>`).join('')}</select><button class="btn gh" id="bDelSel" onclick="askDel(Object.keys(selS))" style="border:1px solid var(--bd)"><span class="ms">delete</span><span id="nSel">Hapus terpilih</span></button></div>
  <div class="tw"><table><thead><tr><th style="width:44px"><input type="checkbox" style="min-height:20px;width:20px" aria-label="Pilih semua" onchange="selAllSis(this)"></th><th>NIS</th><th>Nama</th><th>Kelas</th><th style="width:56px">Aksi</th></tr></thead><tbody id="sbd"></tbody></table></div><p id="scnt" class="mu"></p>`; drawSis();
}
function drawSis() {
  const q = $('sq').value.toLowerCase(), k = $('sk').value, r = S.siswa.filter(s => (!k || s.Kelas === k) && (String(s.Nama).toLowerCase().includes(q) || String(s.NIS).includes(q)));
  $('sbd').innerHTML = r.slice(0, 200).map(s => `<tr><td>${canEd(s.Pembuat) ? `<input type="checkbox" style="min-height:20px;width:20px" ${selS[s.ID] ? 'checked' : ''} onchange="selSis(this,'${esc(s.ID)}')" aria-label="Pilih ${esc(s.Nama)}">` : '<span class="ms mu" title="Input pengguna lain: tidak dapat diubah/dihapus" style="font-size:18px">lock</span>'}</td><td>${esc(s.NIS)}</td><td>${esc(s.Nama)}</td><td>${esc(s.Kelas)}</td><td>${canEd(s.Pembuat) ? `<button class="btn gh" style="min-height:36px;padding:0 10px" onclick="askDel(['${esc(s.ID)}'])" aria-label="Hapus ${esc(s.Nama)}"><span class="ms">delete</span></button>` : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Belum ada siswa.</td></tr>';
  $('scnt').textContent = r.length > 200 ? 'Menampilkan 200 dari ' + r.length + ' siswa.' : r.length + ' siswa.'; cntSel();
}
function cntSel() { const n = Object.keys(selS).length; $('nSel').textContent = n ? 'Hapus terpilih (' + n + ')' : 'Hapus terpilih'; $('bDelSel').disabled = !n; }
function selSis(c, id) { if (c.checked) selS[id] = 1; else delete selS[id]; cntSel(); }
function selAllSis(c) { const q = $('sq').value.toLowerCase(), k = $('sk').value; S.siswa.filter(s => (!k || s.Kelas === k) && (String(s.Nama).toLowerCase().includes(q) || String(s.NIS).includes(q))).slice(0, 200).forEach(s => { if (!canEd(s.Pembuat)) return; if (c.checked) selS[s.ID] = 1; else delete selS[s.ID]; }); drawSis(); }
function addSis() {
  const g = i => $(i).value.trim(), o = { nis: g('as_n'), nama: g('as_m'), kelas: g('as_k') };
  if (!o.nis || o.nama.length < 2 || !o.kelas) return toast('Isi NIS, nama, dan kelas.', 1);
  if (S.siswa.some(s => String(s.NIS) === o.nis)) return toast('NIS ' + o.nis + ' sudah terdaftar.', 1);
  const b = $('as_b'); b.disabled = true;
  run('addSiswa', o, d => { S.siswa.push(d.siswa); persist(); rSiswa(); $('as_k').value = o.kelas; $('as_n').focus(); toast('Siswa ditambahkan: ' + o.nama); }, () => { b.disabled = false; });
}
let delIds = [];
function askDel(ids) {
  delIds = ids.filter(id => S.siswa.some(s => s.ID === id && canEd(s.Pembuat))); if (!delIds.length) return toast('Pilih siswa yang Anda input sendiri.', 1);
  const nm = delIds.slice(0, 5).map(id => esc(nmS(id))).join(', ') + (delIds.length > 5 ? ' dan ' + (delIds.length - 5) + ' lainnya' : ''), nj = delIds.filter(id => Object.keys(S.jaw).some(e => S.jaw[e][id])).length;
  openModal('Hapus siswa?', `<p>Hapus <b>${delIds.length} siswa</b>: ${nm}.</p>${nj ? `<p class="wc" style="margin-top:8px">${nj} siswa sudah punya jawaban — jawaban &amp; nilainya ikut terhapus permanen.</p>` : ''}<p class="mu" style="margin-top:8px">No. Urut siswa lain di kelas bisa bergeser; cetak ulang LJK bila perlu. Tindakan ini tidak dapat dibatalkan.</p>
  <div class="row" style="margin-top:12px"><button class="btn pri" id="bDel" onclick="doDel()"><span class="ms">delete</span>Ya, hapus</button><button class="btn gh" onclick="closeModal()">Batal</button></div>`);
}
function doDel() {
  const ids = delIds.slice(), b = $('bDel'); b.disabled = true;
  run('deleteSiswa', { ids: ids }, d => {
    const gone = d.ids || ids, set = {}; gone.forEach(i => set[i] = 1); S.siswa = S.siswa.filter(s => !set[s.ID]); Object.keys(S.jaw).forEach(e => gone.forEach(i => delete S.jaw[e][i])); selS = {};
    persist(); closeModal(); if (S.page === 'siswa') rSiswa(); toast(d.deleted + ' siswa dihapus' + (d.skipped ? ', ' + d.skipped + ' dilewati (bukan input Anda).' : '.')); refresh(true);   // segarkan analisis dari server
  }, () => { b.disabled = false; });
}
function parseSis(txt, kd) { const NL = String.fromCharCode(10), CR = String.fromCharCode(13), Q = String.fromCharCode(34), sp = new RegExp('[' + String.fromCharCode(9) + ';,]'); return txt.split(NL).map(l => l.split(CR).join('').trim()).filter(Boolean).map(l => { const c = l.split(sp).map(x => { x = x.trim(); return x.charAt(0) === Q && x.charAt(x.length - 1) === Q ? x.slice(1, -1) : x; }); return { nis: c[0], nama: c[1], kelas: c[2] || kd }; }).filter(r => String(r.nis).toLowerCase() !== 'nis'); }
function preSis() {
  const seen = {}; S.siswa.forEach(s => seen[String(s.NIS)] = 1);
  imp = parseSis($('im_t').value, $('im_k').value.trim()).map(r => { let m = ''; if (!r.nis || !r.nama || !r.kelas) m = 'Data kurang'; else if (seen[r.nis]) m = 'NIS ganda'; else seen[r.nis] = 1; r.m = m; return r; });
  const ok = imp.filter(r => !r.m).length;
  $('im_p').innerHTML = imp.length ? `<p><b>${ok}</b> siap diimpor, <b>${imp.length - ok}</b> dilewati.</p><div class="tw" style="max-height:220px;overflow:auto"><table>${imp.slice(0, 100).map(r => `<tr><td>${esc(r.nis)}</td><td>${esc(r.nama)}</td><td>${esc(r.kelas)}</td><td><span class="tg ${r.m ? 'wr' : 'ok'}">${r.m || 'OK'}</span></td></tr>`).join('')}</table></div><button class="btn pri" style="margin-top:8px" ${ok ? '' : 'disabled'} onclick="doImp()">Impor ${Math.min(ok, 500)} siswa</button>` : '';
}
function doImp() {
  const rows = imp.filter(r => !r.m).slice(0, 500).map(r => ({ nis: r.nis, nama: r.nama, kelas: r.kelas }));
  run('importSiswa', { rows: rows }, d => { S.siswa = S.siswa.concat(d.added); persist(); rSiswa(); toast(d.added.length + ' siswa diimpor' + (d.skipped.length ? ', ' + d.skipped.length + ' dilewati.' : '.')); });
}
function fileSis(i) { const f = i.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { $('im_t').value = r.result; preSis(); i.value = ''; }; r.readAsText(f); }
function tplSis() { dl('template-siswa.csv', [['NIS', 'Nama', 'Kelas'], ['2024001', 'Andi Pratama', 'VIII-A']]); }
function rPengguna() {
  $('p-pengguna').innerHTML = '<h2>Pengguna</h2><div id="ul" class="card empty">Memuat…</div>';
  run('listUsers', {}, d => { S.users = d; drawU(); });
}
const canEditU = u => { const me = S.user; return u.id === me.id || (u.peran !== 'Superadmin' && (me.peran === 'Superadmin' || u.peran !== 'Admin')); };
const canDelU = u => u.id !== S.user.id && u.peran !== 'Superadmin' && (S.user.peran === 'Superadmin' || u.peran !== 'Admin');
function drawU() {
  const sa = S.user.peran === 'Superadmin', ops = sa ? ['Guru', 'Operator', 'Admin'] : ['Guru', 'Operator'], o = { Menunggu: 0, Aktif: 1, Nonaktif: 2, Ditolak: 3 };
  const btn = (id, s, t, c) => `<button class="btn ${c}" style="min-height:36px;padding:0 14px" onclick="setU('${id}','${s}')">${t}</button>`, ib = (fn, ic, lb) => `<button class="btn gh" style="min-height:36px;padding:0 10px" onclick="${fn}" aria-label="${lb}" title="${lb}"><span class="ms">${ic}</span></button>`;
  $('ul').className = 'card'; $('ul').innerHTML = `<div class="tw"><table><tr><th>Pengguna</th><th>Peran</th><th>Status</th><th>Aksi</th></tr>${S.users.slice().sort((a, b) => o[a.status] - o[b.status]).map(u => {
    const lock = u.peran === 'Superadmin' || (!sa && u.peran === 'Admin'), self = u.id === S.user.id;
    return `<tr><td><b>${esc(u.nama)}</b>${self ? ' <span class="tg">Anda</span>' : ''}<br><small class="mu">@${esc(u.username)} • ${esc(u.sekolah || '-')}</small></td><td>${lock ? esc(u.peran) : `<select id="pr_${esc(u.id)}" aria-label="Peran">${ops.map(p => `<option${p === u.peran ? ' selected' : ''}>${p}</option>`).join('')}</select>`}</td>
    <td><span class="tg ${u.status === 'Aktif' ? 'ok' : u.status === 'Menunggu' ? 'wr' : ''}">${esc(u.status)}</span></td><td>${lock || self ? '' : u.status === 'Menunggu' ? btn(u.id, 'Aktif', 'Setujui', 'pri') + ' ' + btn(u.id, 'Ditolak', 'Tolak', 'gh') : u.status === 'Aktif' ? btn(u.id, 'Nonaktif', 'Nonaktifkan', 'gh') : btn(u.id, 'Aktif', 'Aktifkan', 'pri')} ${canEditU(u) ? ib(`editU('${esc(u.id)}')`, 'edit', 'Ubah ' + esc(u.nama)) : ''} ${canDelU(u) ? ib(`askDelU('${esc(u.id)}')`, 'delete', 'Hapus ' + esc(u.nama)) : ''}</td></tr>`; }).join('')}</table></div>`;
}
function setU(id, status) {
  const p = $('pr_' + id); run('setUser', { id: id, status: status, peran: p ? p.value : '' }, () => { const x = S.users.find(y => y.id === id); x.status = status; if (p) x.peran = p.value; drawU(); toast('Akun diperbarui.'); });
}
function editU(id) {
  const u = S.users.find(x => x.id === id); if (!u) return; const sa = S.user.peran === 'Superadmin', self = u.id === S.user.id, fixed = u.peran === 'Superadmin', ops = sa ? ['Guru', 'Operator', 'Admin'] : ['Guru', 'Operator'];
  const f = (i, lb, v, extra) => `<label for="${i}">${lb}</label><input id="${i}" value="${esc(v)}" style="width:100%;margin-bottom:8px" autocomplete="off" ${extra || ''}>`;
  openModal('Ubah pengguna', f('eu_n', 'Nama lengkap', u.nama, 'maxlength="80"') + f('eu_u', 'Username', u.username, fixed ? 'disabled' : 'maxlength="20"') + f('eu_e', 'Email', u.email || '', 'maxlength="80"') + f('eu_s', 'Sekolah', u.sekolah || '', 'maxlength="80"')
    + `<div class="row"><div style="flex:1 1 140px"><label for="eu_p">Peran</label><select id="eu_p" style="width:100%" ${self || fixed ? 'disabled' : ''}>${(fixed ? ['Superadmin'] : ops).map(p => `<option${p === u.peran ? ' selected' : ''}>${p}</option>`).join('')}</select></div>
    <div style="flex:1 1 140px"><label for="eu_t">Status</label><select id="eu_t" style="width:100%" ${self || fixed ? 'disabled' : ''}>${['Aktif', 'Menunggu', 'Nonaktif', 'Ditolak'].map(p => `<option${p === u.status ? ' selected' : ''}>${p}</option>`).join('')}</select></div></div>
    <div class="row" style="margin-top:12px"><button class="btn pri" id="bEu" onclick="saveU('${esc(id)}')">Simpan</button><button class="btn gh" onclick="closeModal()">Batal</button></div>`);
}
function saveU(id) {
  const u = S.users.find(x => x.id === id), g = i => $(i).value.trim(), o = { id: id, nama: g('eu_n'), email: g('eu_e'), sekolah: g('eu_s') };
  if (o.nama.length < 3) return toast('Isi nama lengkap (min. 3 huruf).', 1);
  if (!$('eu_u').disabled) o.username = g('eu_u').toLowerCase(); if (!$('eu_p').disabled) { o.peran = $('eu_p').value; o.status = $('eu_t').value; }
  const b = $('bEu'); b.disabled = true;
  run('updateUser', o, d => {
    Object.assign(u, d.user); if (d.token) setTok(d.token); if (u.id === S.user.id) { S.user.nama = u.nama; persist(); buildNav(); }
    closeModal(); drawU(); toast('Pengguna diperbarui.');
  }, () => { b.disabled = false; });
}
function askDelU(id) {
  const u = S.users.find(x => x.id === id); if (!u) return;
  openModal('Hapus pengguna?', `<p>Hapus akun <b>${esc(u.nama)}</b> (@${esc(u.username)}, ${esc(u.peran)})?</p><p class="wc" style="margin-top:8px">Akun dihapus permanen dan tidak bisa masuk lagi. Bila pengguna ini memiliki ujian, ujiannya dialihkan menjadi milik Anda. Bila hanya ingin menghentikan akses, gunakan <b>Nonaktifkan</b>.</p>
  <div class="row" style="margin-top:12px"><button class="btn pri" id="bDelP" onclick="doDelU('${esc(id)}')"><span class="ms">delete</span>Ya, hapus</button><button class="btn gh" onclick="closeModal()">Batal</button></div>`);
}
function doDelU(id) {
  const b = $('bDelP'); b.disabled = true;
  run('deleteUser', { id: id }, d => { S.users = S.users.filter(x => x.id !== id); closeModal(); drawU(); toast(d.dialihkan ? 'Pengguna dihapus; ' + d.dialihkan + ' ujiannya dialihkan ke Anda.' : 'Pengguna dihapus.'); if (d.dialihkan) refresh(true); }, () => { b.disabled = false; });
}

// ── Rekap Nilai ──
function rRekap() {
  const el = $('p-rekap'); if (!S.cur) return el.innerHTML = empty('Belum ada ujian.');
  el.innerHTML = `<h2>Rekap Nilai</h2><div class="row" style="margin-bottom:12px"><input id="rq" placeholder="Cari nama siswa…" value="${esc(S.q)}" oninput="deb(this.value)" aria-label="Cari siswa"><select id="rf" onchange="S.fs=this.value;drawRekap()" aria-label="Filter status"><option value="">Semua status</option><option value="T">Tuntas</option><option value="R">Remedial</option><option value="B">Belum</option></select></div>
  <div class="tw"><table><thead><tr><th>Siswa</th><th>PG benar</th><th>Skor</th><th>Nilai</th><th>Status</th></tr></thead><tbody id="rb"></tbody></table></div><p class="mu" style="margin-top:6px">Ketuk nama siswa untuk melihat skor tiap butir.</p>`;
  $('rf').value = S.fs; drawRekap();
}
let dt; function deb(v) { clearTimeout(dt); dt = setTimeout(() => { S.q = v; drawRekap(); }, 200); }
function drawRekap() {
  const q = S.q.toLowerCase(), f = S.fs, r = rows(S.cur).filter(x => x.s.Nama.toLowerCase().includes(q) && (!f || (f === 'B' ? !x.r : f === 'T' ? x.ok : x.r && !x.ok))).sort((a, b) => (b.r ? b.r.n : -1) - (a.r ? a.r.n : -1));
  $('rb').innerHTML = r.map(x => `<tr class="cl" onclick="detSiswa('${esc(x.s.ID)}')"><td>${esc(x.s.Nama)}<br><small class="mu">${esc(x.s.NIS)}</small></td><td>${x.r ? x.r.b : '–'}</td><td>${x.r ? x.r.skor + '<small class="mu">/' + x.r.mx + '</small>' : '–'}</td><td><b>${x.r ? x.r.n : '–'}</b></td><td><span class="tg ${x.r ? (x.ok ? 'ok' : 'wr') : ''}">${x.r ? (x.ok ? 'Tuntas' : 'Remedial') : 'Belum'}</span>${x.r && x.r.t < x.r.total ? `<br><small class="wc">${x.r.total - x.r.t} butir belum terisi</small>` : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Tidak ada data.</td></tr>';
}
function detSiswa(sid) {
  const id = S.cur, a = (S.jaw[id] || {})[sid], r = nilai(id, sid); if (!a || !r) return toast('Belum ada data untuk siswa ini.', 1);
  const body = KA(id).map(k => { const x = a[k.No], none = x === undefined || x === '', q = sk(k, x);
    const jb = OTO[k.Tipe] ? (none ? '–' : esc(String(x).split('').join(k.Tipe === 'PGK' ? '+' : ' ')) + (q < +k.Bobot ? ` <small class="mu">(kunci ${esc(String(k.Kunci).split('').join(k.Tipe === 'PGK' ? '+' : ' '))})</small>` : '')) : (none ? '<small class="wc">belum dinilai</small>' : '');
    return `<tr><td>${noLabel(k.No)}</td><td>${k.Tipe}</td><td>${jb}</td><td><b>${r2(q)}</b> / ${+k.Bobot}</td></tr>`; }).join('');
  openModal(nmS(sid), `<p>Skor <b>${r.skor}</b> dari ${r.mx} → nilai <b>${r.n}</b></p><div class="tw" style="margin-top:8px"><table><tr><th>Butir</th><th>Jenis</th><th>Jawaban</th><th>Skor</th></tr>${body}</table></div>`);
}

// ── Analisis Butir Soal (semua jenis) ──
const KATC = k => k === 'Diterima' ? 'ok' : k === 'Direvisi' ? 'wr' : '';
function rAnalisis() {
  const el = $('p-analisis'), a = S.an[S.cur]; if (!a || !a.n) return el.innerHTML = '<h2>Analisis Butir Soal</h2>' + empty('Belum ada jawaban siswa untuk dianalisis.');
  const c = k => a.items.filter(i => i.kat === k).length, tk = {};
  el.innerHTML = `<h2>Analisis Butir Soal</h2><div class="kpis"><div class="card kpi"><span class="mu">Diterima</span><b>${c('Diterima')}</b></div><div class="card kpi"><span class="mu">Direvisi</span><b>${c('Direvisi')}</b></div><div class="card kpi"><span class="mu">Ditolak</span><b>${c('Ditolak')}</b></div><div class="card kpi"><span class="mu">Reliabilitas (Alpha)</span><b>${a.rel}</b></div></div>
  <div class="row" style="margin-bottom:8px"><select id="af" onchange="S.af=this.value;drawAn()" aria-label="Jenis soal"><option value="">Semua jenis</option><option>PG</option><option>PGK</option><option>BS</option><option>Jodoh</option><option>Isian</option><option>Uraian</option></select><button class="btn pri" onclick="xlsxDlg()"><span class="ms">table_view</span>Unduh Excel</button><small class="mu">p = tingkat kesukaran (rata-rata skor ÷ skor maks), D = daya pembeda (kelompok atas − bawah 27%).</small></div>
  <div class="two"><div class="tw"><table><thead><tr><th>Butir</th><th>Jenis</th><th>Kunci</th><th>Rata-rata</th><th>p</th><th>D</th><th>Status</th></tr></thead><tbody id="ab"></tbody></table></div>
  <div class="card" id="det"><h3>Detail Butir</h3><p class="mu">Ketuk satu baris soal.</p></div></div>`; $('af').value = S.af || ''; drawAn();
}
function drawAn() {
  const a = S.an[S.cur], f = S.af || '';
  $('ab').innerHTML = a.items.filter(i => !f || i.tipe === f).map(i => `<tr class="cl" onclick="detail(${i.no})"><td><b>${noLabel(i.no)}</b></td><td>${i.tipe}</td><td>${OTO[i.tipe] ? '<b>' + esc(i.kunci) + '</b>' : '–'}</td><td>${i.rata}<small class="mu">/${i.max}</small></td><td>${i.p} <small class="mu">${i.p < .3 ? 'Sukar' : i.p > .7 ? 'Mudah' : 'Sedang'}</small></td><td>${i.d}</td><td><span class="tg ${KATC(i.kat)}">${i.kat}</span></td></tr>`).join('') || '<tr><td colspan="7" class="empty">Tidak ada butir.</td></tr>';
}
function detail(no) {
  const a = S.an[S.cur], i = a.items.find(x => x.no === no), tot = Math.max(1, a.n), note = `<p class="mu" style="margin-top:8px">${i.kat === 'Diterima' ? 'Butir baik.' : i.d < .2 ? 'Daya pembeda rendah: periksa kunci/rubrik atau redaksi soal.' : 'Tingkat kesukaran ekstrem: pertimbangkan revisi.'}</p>`;
  if (i.tipe === 'PG') $('det').innerHTML = `<h3>Soal ${noLabel(no)} — kunci ${esc(i.kunci)}</h3><p class="mu" style="margin-bottom:6px">Sebaran Pengecoh</p>` + LET.map(l => `<div class="pp"><span>${l}</span><div><i class="${l === i.kunci ? 'k' : ''}" style="width:${i.cnt[l] / tot * 100}%"></i></div><small>${i.cnt[l]}</small></div>`).join('') + note;
  else if (i.tipe === 'PGK') { const m = Math.min(6, +(KA(S.cur).find(k => k.No === no) || {}).Rubrik || 5); $('det').innerHTML = `<h3>PG Kompleks ${noLabel(no)} — kunci ${esc(i.kunci.split('').join(' + '))}</h3><p class="mu" style="margin-bottom:6px">Berapa siswa yang memilih tiap opsi (hijau = kunci)</p>` + LX.slice(0, m).split('').map(l => `<div class="pp"><span>${l}</span><div><i class="${i.kunci.indexOf(l) >= 0 ? 'k' : ''}" style="width:${(i.cnt[l] || 0) / tot * 100}%"></i></div><small>${i.cnt[l] || 0}</small></div>`).join('') + `<p class="mu" style="margin-top:6px">Rata-rata skor ${i.rata} / ${i.max}</p>` + note; }
  else $('det').innerHTML = `<h3>${i.tipe === 'Jodoh' ? 'Menjodohkan' : i.tipe === 'BS' ? 'Benar/Salah' : i.tipe} ${noLabel(no)}${OTO[i.tipe] ? ' — kunci ' + esc(i.kunci.split('').join(' ')) : ''}</h3><div class="pp"><span>Rata-rata skor</span><div><i class="k" style="width:${i.p * 100}%"></i></div><small>${i.rata} / ${i.max}</small></div><p class="mu" style="margin-top:6px">${i.kosong ? i.kosong + ' dari ' + a.n + ' siswa belum ' + (OTO[i.tipe] ? 'menjawab' : 'dinilai') + ' pada butir ini (dihitung 0).' : 'Semua siswa sudah ' + (OTO[i.tipe] ? 'menjawab' : 'dinilai') + ' pada butir ini.'}</p>` + note;
}

// ── Laporan ──
function rLaporan() {
  $('p-laporan').innerHTML = `<h2>Laporan</h2><div class="card"><div class="row"><button class="btn pri" onclick="csvRekap()"><span class="ms">download</span>Rekap Nilai (CSV/Excel)</button><button class="btn pri" onclick="xlsxDlg()"><span class="ms">table_view</span>Analisis Soal (Excel .xlsx)</button><button class="btn" onclick="csvAn()"><span class="ms">download</span>Analisis Soal (CSV/Excel)</button><button class="btn am" onclick="print()"><span class="ms">picture_as_pdf</span>Cetak / Simpan PDF</button></div></div>
  <h3>Pratinjau Rekap</h3><div class="tw"><table><tr><th>Siswa</th><th>Skor</th><th>Nilai</th><th>Status</th></tr>${rows(S.cur).map(x => `<tr><td>${esc(x.s.Nama)}</td><td>${x.r ? x.r.skor : '–'}</td><td>${x.r ? x.r.n : '–'}</td><td>${x.r ? (x.ok ? 'Tuntas' : 'Remedial') : 'Belum'}</td></tr>`).join('')}</table></div>`;
}
function dl(n, r) { const Q = String.fromCharCode(34), NL = String.fromCharCode(10), b = new Blob([String.fromCharCode(65279) + r.map(x => x.map(c => Q + String(c).split(Q).join(Q + Q) + Q).join(',')).join(NL)], { type: 'text/csv' }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = n; document.body.appendChild(a); a.click(); a.remove(); }
function csvRekap() {
  const id = S.cur, ks = KA(id);
  dl('rekap-nilai.csv', [['NIS', 'Nama', 'PG Benar', 'Skor', 'Skor Maks', 'Nilai', 'Status'].concat(ks.map(k => 'Skor ' + noLabel(k.No) + ' (maks ' + (+k.Bobot) + ')'))].concat(rows(id).map(x => { const a = (S.jaw[id] || {})[x.s.ID] || {};
    return [x.s.NIS, x.s.Nama, x.r ? x.r.b : '', x.r ? x.r.skor : '', x.r ? x.r.mx : '', x.r ? x.r.n : '', x.r ? (x.ok ? 'Tuntas' : 'Remedial') : 'Belum'].concat(ks.map(k => x.r ? r2(sk(k, a[k.No])) : '')); })));
}
function csvAn() { const a = S.an[S.cur]; if (!a || !a.n) return toast('Belum ada data analisis.', 1); dl('analisis-butir.csv', [['Butir', 'Jenis', 'Kunci', 'Skor Maks', 'Rata-rata', 'P', 'D', 'Status']].concat(a.items.map(i => [noLabel(i.no), i.tipe, i.kunci, i.max, i.rata, i.p, i.d, i.kat]))); }
function pingSys() {
  const b = $('sysBar'); if (!API_OK) { b.textContent = 'API_URL belum diisi: edit js/config.js dengan URL Web App (/exec) dari Apps Script.'; b.hidden = false; return; }
  warmUp().then(d => { if (d && d.ready === false) { b.textContent = d.pesan; b.hidden = false; } });   // sekaligus memanaskan server
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.t) refresh(false); });   // segarkan setelah kembali dari scanner / tab lain
// ── Init: tema → sesi tersimpan → tampil langsung dari cache lokal ──
(function () {
  try { document.documentElement.dataset.theme = localStorage.getItem('sab_th') || 'light'; S.t = localStorage.getItem('sab_t') || null; Auth.token = S.t || ''; } catch (e) {}
  const hp = (location.hash.match(/^#\/(\w+)/) || [])[1]; if (hp && NAV.some(n => n[0] === hp)) S.page = hp;
  const c = (() => { try { return JSON.parse(localStorage.getItem(LS_C)); } catch (e) { return null; } })();
  if (S.t && c && c.user) { Object.assign(S, { h: c.h || '', user: c.user, ujian: c.ujian, siswa: c.siswa, kunci: c.kunci, jaw: c.jaw, an: c.an, cur: c.cur }); boot(true); }
  else if (S.t) { S.user = { nama: '…', peran: 'Guru' }; boot(false); }
})();
pingSys();

// ── Ekspor Excel: Analisis Soal (matriks skor per siswa per butir + analisis + tanda tangan) ──
const TTD_K = 'sab_ttd';
function ttdGet() { try { return JSON.parse(localStorage.getItem(TTD_K)) || {}; } catch (e) { return {}; } }
function xlsxDlg() {
  const id = S.cur, u = U(id); if (!u) return toast('Pilih ujian dulu.', 1);
  if (!rows(id).some(x => x.r)) return toast('Belum ada data nilai siswa untuk diekspor.', 1);
  const t = ttdGet(), sis = SIS(id)[0] || {}, jenis = t.jenis || 'SAS II', th = t.th || sis.TahunAjaran || '';
  const f = (i, l, v, ph) => `<label for="${i}">${l}</label><input id="${i}" value="${esc(v || '')}" placeholder="${ph || ''}" maxlength="80" style="width:100%">`;
  openModal('Unduh Analisis Soal (.xlsx)', `<p class="mu" style="margin-bottom:8px">Data nilai diambil dari hasil input/scan. Isi data tanda tangan (tersimpan di perangkat ini).</p>`
    + f('x_j', 'Judul penilaian', jenis, 'SAS I / SAS II / PTS / UH') + f('x_t', 'Tahun pelajaran', th, '2025/2026') + f('x_s', 'Nama sekolah', t.sekolah || (S.user || {}).sekolah, 'SDN …')
    + f('x_k', 'Kota / tempat', t.kota, 'Samarinda') + f('x_d', 'Tanggal (teks)', t.tgl || new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }))
    + f('x_kn', 'Nama Kepala Sekolah', t.kepsek, 'Nama lengkap + gelar') + f('x_kp', 'NIP Kepala Sekolah', t.kepsekNip, '')
    + f('x_wn', 'Nama Wali/Guru Kelas', t.wali || (S.user || {}).nama, 'Nama lengkap + gelar') + f('x_wp', 'NIP Wali/Guru Kelas', t.waliNip, '')
    + `<div class="row" style="margin-top:12px"><button class="btn pri" onclick="xlsxGo()"><span class="ms">download</span>Unduh Excel</button><button class="btn" onclick="closeModal()">Batal</button></div>`);
}
function xlsxGo() {
  const g = i => ($(i).value || '').trim(), m = { jenis: g('x_j'), th: g('x_t'), sekolah: g('x_s'), kota: g('x_k'), tgl: g('x_d'), kepsek: g('x_kn'), kepsekNip: g('x_kp'), wali: g('x_wn'), waliNip: g('x_wp') };
  try { localStorage.setItem(TTD_K, JSON.stringify(m)); } catch (e) {}
  try { buildAnalisisXlsx(S.cur, m); closeModal(); toast('File Excel diunduh.'); } catch (e) { toast('Gagal membuat Excel: ' + e.message, 1); }
}
function buildAnalisisXlsx(id, m) {
  const u = U(id), ks = KA(id), a = S.an[id], st = XLSX_.Styles(), R = XLSX_.ref, CN = XLSX_.colName;
  const rs = rows(id).slice().sort((x, y) => String(x.s.Nama).localeCompare(String(y.s.Nama), 'id'));
  const nK = ks.length, c0 = 3, cT = c0 + nK, cells = [], merges = [], put = (r, c, v, s, f) => cells.push({ r: r, c: c, v: v, s: s, f: f });
  const B = 'thin', base = { bd: B }, ctr = { bd: B, h: 'center' };
  const sT = st.get({ b: 1, sz: 14, h: 'center' }), sTx = st.get({ b: 1, sz: 11 }), sH = st.get({ b: 1, bd: B, h: 'center', fill: 'D9D9D9', wrap: 1 }), sY = st.get({ b: 1, bd: B, h: 'center', fill: 'FFFF00' }),
    sN = st.get(ctr), sNm = st.get(base), sTot = st.get({ b: 1, bd: B, h: 'center' }), sTotY = st.get({ b: 1, bd: B, h: 'center', fill: 'FFFF00' }),
    sSum = st.get({ b: 1, bd: B, h: 'center', fill: 'EDEDED' }), sSumL = st.get({ b: 1, bd: B, fill: 'EDEDED' }), sTx0 = st.get({}), sU = st.get({ b: 1, u: 1 }), sC = st.get({ h: 'center' });
  const sheet = { name: 'Analisis Soal', cols: { 1: 5, 2: 32 }, rows: { 8: 30 }, cells: cells, merges: merges, landscape: true, fitH: rs.length <= 40 };
  for (let c = c0; c < cT; c++) sheet.cols[c] = 5.5; sheet.cols[cT] = 12;
  const last = cT, span = (r, txt, s) => { put(r, 1, txt, s); for (let c = 2; c <= last; c++) put(r, c, '', s); merges.push('A' + r + ':' + CN(last) + r); };
  span(1, 'ANALISIS SOAL ' + (m.jenis || '').toUpperCase(), sT); span(2, (m.sekolah || '').toUpperCase(), sT); span(3, 'TAHUN PELAJARAN ' + (m.th || ''), sT);
  put(5, 1, 'Kelas', sTx); put(5, 2, ': ' + u.Kelas, sTx); put(6, 1, 'Mapel', sTx); put(6, 2, ': ' + u.Mapel + (u.Nama ? ' (' + u.Nama + ')' : ''), sTx);
  // header
  const hr = 8, yr = 9, d0 = 10;
  put(hr, 1, 'NO', sH); put(hr, 2, 'NAMA SISWA', sH); put(yr, 1, '', sY); put(yr, 2, 'SKOR SOAL', sY); put(hr + 0, cT, 'TOTAL NILAI', sH); put(yr, cT, 100, sY);
  ks.forEach((k, i) => { put(hr, c0 + i, noLabel(k.No), sH); put(yr, c0 + i, +k.Bobot, sY); });
  const skr = '$' + CN(c0) + '$' + yr + ':$' + CN(cT - 1) + '$' + yr;
  rs.forEach((x, i) => {
    const r = d0 + i, ans = (S.jaw[id] || {})[x.s.ID];
    put(r, 1, i + 1, sN); put(r, 2, x.s.Nama, sNm);
    ks.forEach((k, j) => put(r, c0 + j, x.r ? r2(sk(k, ans[k.No])) : '', sN));
    put(r, cT, x.r ? x.r.n : '', sTot, 'IF(COUNT(' + R(r, c0) + ':' + R(r, cT - 1) + ')=0,"",ROUND(SUM(' + R(r, c0) + ':' + R(r, cT - 1) + ')/SUM(' + skr + ')*100,1))');
  });
  const e = d0 + rs.length - 1, rng = j => CN(c0 + j) + d0 + ':' + CN(c0 + j) + e;
  const sr = e + 1, ok = rs.filter(x => x.r);
  const sum = (r, lbl, fn, cv, fmtS) => { put(r, 1, '', sSumL); put(r, 2, lbl, sSumL); ks.forEach((k, j) => { const v = cv(k, j); put(r, c0 + j, v, sSum, fn(j)); }); };
  const colv = j => ok.map(x => sk(ks[j], ((S.jaw[id] || {})[x.s.ID] || {})[ks[j].No]));
  const sumV = j => r2(colv(j).reduce((p, q) => p + q, 0)), avgV = j => ok.length ? r2(sumV(j) / ok.length) : '';
  sum(sr, 'JUMLAH SKOR', j => 'SUM(' + rng(j) + ')', (k, j) => sumV(j)); put(sr, cT, '', sSumL);
  sum(sr + 1, 'RATA-RATA SKOR', j => 'IF(COUNT(' + rng(j) + ')=0,"",ROUND(AVERAGE(' + rng(j) + '),2))', (k, j) => avgV(j));
  put(sr + 1, cT, ok.length ? r2(ok.reduce((p, x) => p + x.r.n, 0) / ok.length) : '', sSum, 'IF(COUNT(' + CN(cT) + d0 + ':' + CN(cT) + e + ')=0,"",ROUND(AVERAGE(' + CN(cT) + d0 + ':' + CN(cT) + e + '),1))');
  const pv = (k, j) => avgV(j) === '' ? '' : r2(avgV(j) / (+k.Bobot || 1));
  sum(sr + 2, 'TINGKAT KESUKARAN (P)', j => 'IF(COUNT(' + rng(j) + ')=0,"",ROUND(AVERAGE(' + rng(j) + ')/' + CN(c0 + j) + yr + ',2))', pv); put(sr + 2, cT, '', sSumL);
  const ai = {}; if (a && a.items) a.items.forEach(i => ai[i.no] = i);
  put(sr + 3, 1, '', sSumL); put(sr + 3, 2, 'DAYA PEMBEDA (D)', sSumL); ks.forEach((k, j) => put(sr + 3, c0 + j, ai[k.No] ? ai[k.No].d : '', sSum)); put(sr + 3, cT, '', sSumL);
  put(sr + 4, 1, '', sSumL); put(sr + 4, 2, 'KESIMPULAN BUTIR', sSumL); const sKat = st.get({ b: 1, bd: B, h: 'center', fill: 'EDEDED', sz: 10 });
  ks.forEach((k, j) => put(sr + 4, c0 + j, ai[k.No] ? ({ Diterima: '✓', Direvisi: 'R', Ditolak: 'X' }[ai[k.No].kat] || '') : '', sKat)); put(sr + 4, cT, '', sSumL);
  put(sr + 5, 2, 'Keterangan: ✓ = Diterima, R = Direvisi, X = Ditolak. Nilai = jumlah skor ÷ skor maksimal × 100. Sel kosong = belum ada data siswa.', st.get({ i: 1, sz: 9 }));
  // tanda tangan
  const t0 = sr + 7, rc = Math.max(c0 + 1, cT - 8), lc = 2;
  put(t0, lc, 'Mengetahui,', sTx0); put(t0, rc, (m.kota ? m.kota + ', ' : '') + (m.tgl || ''), sTx0); merges.push(CN(rc) + t0 + ':' + CN(cT) + t0);
  put(t0 + 1, lc, 'Kepala Sekolah', sTx0); put(t0 + 1, rc, 'Wali / Guru Kelas ' + u.Kelas, sTx0); merges.push(CN(rc) + (t0 + 1) + ':' + CN(cT) + (t0 + 1));
  put(t0 + 5, lc, m.kepsek || '(……………………………)', sU); put(t0 + 5, rc, m.wali || '(……………………………)', sU); merges.push(CN(rc) + (t0 + 5) + ':' + CN(cT) + (t0 + 5));
  put(t0 + 6, lc, 'NIP. ' + (m.kepsekNip || '-'), sTx0); put(t0 + 6, rc, 'NIP. ' + (m.waliNip || '-'), sTx0); merges.push(CN(rc) + (t0 + 6) + ':' + CN(cT) + (t0 + 6));
  sheet.freeze = { r: d0, c: c0 };
  const blob = XLSX_.file(sheet, st), A = document.createElement('a'), nm = ('analisis-soal-' + u.Kelas + '-' + u.Mapel + '.xlsx').replace(/[^\w.\-]+/g, '_');
  A.href = URL.createObjectURL(blob); A.download = nm; document.body.appendChild(A); A.click(); A.remove(); setTimeout(() => URL.revokeObjectURL(A.href), 4000);
  return blob;
}
