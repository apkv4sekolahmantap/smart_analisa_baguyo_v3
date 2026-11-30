/* Penulis berkas .xlsx minimal tanpa pustaka luar (zip tanpa kompresi + OOXML).
   Mendukung: satu lembar, sel angka/teks/rumus (dengan nilai cache), gaya (font, isi, border, rata, format angka),
   gabung sel, lebar kolom, tinggi baris, panel beku, orientasi cetak. Dipakai untuk ekspor Analisis Soal. */
const XLSX_ = (function () {
  const enc = new TextEncoder();
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const colName = n => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const ref = (r, c) => colName(c) + r;
  let CRC = null;
  function crc32(b) { if (!CRC) { CRC = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } } let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) { // tanpa kompresi (method 0)
    const parts = [], cd = []; let off = 0; const u16 = n => [n & 255, (n >> 8) & 255], u32 = n => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
    files.forEach(f => { const nm = enc.encode(f.name), d = f.data, crc = crc32(d);
      const h = new Uint8Array([0x50, 0x4b, 3, 4, 20, 0, 0, 8, 0, 0, 0, 0, 0x21, 0, ...u32(crc), ...u32(d.length), ...u32(d.length), ...u16(nm.length), 0, 0]); // bit 11 = nama UTF-8
      parts.push(h, nm, d);
      cd.push(new Uint8Array([0x50, 0x4b, 1, 2, 20, 0, 20, 0, 0, 8, 0, 0, 0, 0, 0x21, 0, ...u32(crc), ...u32(d.length), ...u32(d.length), ...u16(nm.length), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...u32(off)]), nm);
      off += h.length + nm.length + d.length; });
    let cs = 0; cd.forEach(x => cs += x.length);
    const end = new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u16(files.length), ...u16(files.length), ...u32(cs), ...u32(off), 0, 0]);
    return new Blob(parts.concat(cd, [end]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  /** Daftar gaya: st({b,i,u,sz,font,color,fill,bd,h,v,wrap,fmt}) → indeks xf */
  function Styles() {
    const fonts = [], fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'], borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'], xfs = [], map = {};
    const idx = (arr, x) => { let i = arr.indexOf(x); if (i < 0) { arr.push(x); i = arr.length - 1; } return i; };
    const side = (n, w) => w ? `<${n} style="${w}"><color rgb="FF000000"/></${n}>` : `<${n}/>`;
    const get = o => {
      o = o || {}; const key = JSON.stringify(o); if (map[key] !== undefined) return map[key];
      const f = idx(fonts, `<font>${o.b ? '<b/>' : ''}${o.i ? '<i/>' : ''}${o.u ? '<u/>' : ''}<sz val="${o.sz || 11}"/><color rgb="FF${o.color || '000000'}"/><name val="${o.font || 'Cambria'}"/></font>`);
      const fl = o.fill ? idx(fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${o.fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
      const bd = o.bd ? idx(borders, `<border>${side('left', o.bd)}${side('right', o.bd)}${side('top', o.bd)}${side('bottom', o.bd)}<diagonal/></border>`) : 0;
      const al = (o.h || o.v || o.wrap) ? `<alignment${o.h ? ` horizontal="${o.h}"` : ''} vertical="${o.v || 'center'}"${o.wrap ? ' wrapText="1"' : ''}/>` : '';
      xfs.push(`<xf numFmtId="${o.fmt || 0}" fontId="${f}" fillId="${fl}" borderId="${bd}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${al ? ' applyAlignment="1">' + al + '</xf>' : '/>'}`);
      return (map[key] = xfs.length - 1);
    };
    get({});   // xf 0 = baku
    const xml = () => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="${borders.length}">${borders.join('')}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    return { get: get, xml: xml };
  }
  /** sheet = { name, cols:{n:width}, rows:{r:height}, cells:[{r,c,v,f,s}], merges:['A1:B2'], freeze:{r,c}, landscape } */
  function build(sheet, st) {
    const byRow = {}; sheet.cells.forEach(x => (byRow[x.r] = byRow[x.r] || []).push(x));
    let maxC = 1, maxR = 1; sheet.cells.forEach(x => { if (x.c > maxC) maxC = x.c; if (x.r > maxR) maxR = x.r; });
    const rowsXml = Object.keys(byRow).map(Number).sort((a, b) => a - b).map(r => {
      const h = sheet.rows && sheet.rows[r], cs = byRow[r].sort((a, b) => a.c - b.c).map(x => {
        const s = x.s ? ` s="${x.s}"` : '', a = ref(x.r, x.c);
        if (x.f !== undefined) { const isS = typeof x.v === 'string'; return `<c r="${a}"${s}${isS ? ' t="str"' : ''}><f>${esc(x.f)}</f>${x.v === undefined || x.v === null ? '' : `<v>${isS ? esc(x.v) : x.v}</v>`}</c>`; }
        if (x.v === undefined || x.v === null || x.v === '') return `<c r="${a}"${s}/>`;
        if (typeof x.v === 'number' && isFinite(x.v)) return `<c r="${a}"${s}><v>${x.v}</v></c>`;
        return `<c r="${a}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(x.v)}</t></is></c>`;
      }).join('');
      return `<row r="${r}"${h ? ` ht="${h}" customHeight="1"` : ''}>${cs}</row>`; }).join('');
    const colsXml = sheet.cols ? '<cols>' + Object.keys(sheet.cols).map(Number).sort((a, b) => a - b).map(n => `<col min="${n}" max="${n}" width="${sheet.cols[n]}" customWidth="1"/>`).join('') + '</cols>' : '';
    const fz = sheet.freeze ? `<pane xSplit="${sheet.freeze.c - 1}" ySplit="${sheet.freeze.r - 1}" topLeftCell="${ref(sheet.freeze.r, sheet.freeze.c)}" activePane="bottomRight" state="frozen"/>` : '';
    const mg = sheet.merges && sheet.merges.length ? `<mergeCells count="${sheet.merges.length}">${sheet.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${ref(maxR, maxC)}"/><sheetViews><sheetView workbookViewId="0" showGridLines="0">${fz}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>${colsXml}<sheetData>${rowsXml}</sheetData>${mg}<printOptions horizontalCentered="1"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${sheet.landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="${sheet.fitH ? 1 : 0}"/></worksheet>`;
  }
  function file(sheet, st) {
    const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', nm = esc(sheet.name || 'Sheet1').slice(0, 31);
    const f = [
      ['[Content_Types].xml', X + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
      ['_rels/.rels', X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', X + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${nm}" sheetId="1" r:id="rId1"/></sheets><calcPr fullCalcOnLoad="1"/></workbook>`],
      ['xl/_rels/workbook.xml.rels', X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', st.xml()],
      ['xl/worksheets/sheet1.xml', build(sheet, st)]
    ];
    return zip(f.map(x => ({ name: x[0], data: enc.encode(x[1]) })));
  }
  return { Styles: Styles, file: file, ref: ref, colName: colName };
})();
