/* Il disegno dentro una pagina PDF: campiture, linee, curve e scritte, in punti
   tipografici (1/72 di pollice) sulla pagina com'e' vista, con la y verso il
   basso. Serve pdf.js, passato da chi chiama: funziona nel browser e in Node. */
(function (radice, fab) { if (typeof module === 'object' && module.exports) module.exports = fab(); else radice.BIM_PDF = fab(); })(this, function () {
'use strict';
const per = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const hex = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

async function leggiPagina(pagina, pdfjs) {
  const O = pdfjs.OPS, vp = pagina.getViewport({ scale: 1 }), ol = await pagina.getOperatorList();
  let g = { m: vp.transform.slice(), fill: '#000000', stroke: '#000000', lw: 1, dash: false, clip: null }, pila = [], traccia = [], ritaglio = null;
  const out = { w: vp.width, h: vp.height, campiture: [], linee: [], curve: [], testi: [], maschere: [], immagini: 0, img: [] };
  const pt = (x, y) => [g.m[0] * x + g.m[2] * y + g.m[4], g.m[1] * x + g.m[3] * y + g.m[5]];
  const colore = a => typeof a[0] === 'string' ? a[0] : hex(a[0], a[1], a[2]);
  const chiudi = () => { traccia.forEach(t => { const p = t.p; if (p.length > 2 && !t.chiusa) t.p.push(p[0].slice()); }); };
  const riempi = () => traccia.forEach(t => { const p = t.p.slice(); if (p.length > 2) {
    const a = p[0], b = p[p.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01) p.pop();
    if (p.length > 2) out.campiture.push(g.clip === null ? { p, c: g.fill, curva: t.curva } : { p, c: g.fill, curva: t.curva, m: g.clip }); } });
  /* una maschera di ritaglio vale per quello che si disegna dopo; il rettangolo della pagina non conta */
  const maschera = () => { if (!ritaglio) return; const rr = traccia.map(t => t.p).filter(p => p.length > 2); if (rr.length && !(rr.length === 1 && rr[0].length <= 5 && Math.abs(rr[0].reduce((a, q, i) => { const n = rr[0][(i + 1) % rr[0].length]; return a + q[0] * n[1] - n[0] * q[1]; }, 0) / 2) > 0.5 * vp.width * vp.height)) { out.maschere.push({ r: rr, pd: ritaglio === 'eo', su: g.clip }); g.clip = out.maschere.length - 1; } ritaglio = null; };
  const traccia_ = () => { const lw = g.lw * Math.sqrt(Math.abs(g.m[0] * g.m[3] - g.m[1] * g.m[2]));
    traccia.forEach(t => { if (t.curva) out.curve.push({ p: t.p, c: g.stroke, lw });
      for (let i = 1; i < t.p.length; i++) if (!t.seg || !t.seg[i]) out.linee.push({ a: t.p[i - 1], b: t.p[i], c: g.stroke, lw, d: g.dash }); }); };
  for (let i = 0; i < ol.fnArray.length; i++) {
    const f = ol.fnArray[i], a = ol.argsArray[i];
    if (f === O.save) pila.push(Object.assign({}, g, { m: g.m.slice() }));
    else if (f === O.restore) { if (pila.length) g = pila.pop(); }
    else if (f === O.transform) g.m = per(g.m, a);
    else if (f === O.paintFormXObjectBegin) { pila.push(Object.assign({}, g, { m: g.m.slice() })); if (a[0]) g.m = per(g.m, a[0]); }
    else if (f === O.paintFormXObjectEnd) { if (pila.length) g = pila.pop(); }
    else if (f === O.setFillRGBColor) g.fill = colore(a);
    else if (f === O.setStrokeRGBColor) g.stroke = colore(a);
    else if (f === O.setLineWidth) g.lw = a[0];
    else if (f === O.setDash) g.dash = !!(a[0] && a[0].length);
    else if (f === O.paintImageXObject || f === O.paintInlineImageXObject || f === O.paintImageMaskXObject) { out.immagini++; out.img.push([a[1] || (a[0] && a[0].width) || 0, a[2] || (a[0] && a[0].height) || 0]); }
    else if (f === O.constructPath) {
      const ops = a[0], c = a[1]; let k = 0, cur = null;
      for (const op of ops) {
        if (op === O.moveTo) { cur = { p: [pt(c[k], c[k + 1])], curva: false, seg: [] }; traccia.push(cur); k += 2; }
        else if (op === O.lineTo) { if (!cur) { cur = { p: [], curva: false, seg: [] }; traccia.push(cur); } cur.p.push(pt(c[k], c[k + 1])); k += 2; }
        else if (op === O.curveTo || op === O.curveTo2 || op === O.curveTo3) {
          if (!cur) { k += op === O.curveTo ? 6 : 4; continue; }
          const q0 = cur.p[cur.p.length - 1]; let q1, q2, q3;
          if (op === O.curveTo) { q1 = pt(c[k], c[k + 1]); q2 = pt(c[k + 2], c[k + 3]); q3 = pt(c[k + 4], c[k + 5]); k += 6; }
          else if (op === O.curveTo2) { q1 = q0; q2 = pt(c[k], c[k + 1]); q3 = pt(c[k + 2], c[k + 3]); k += 4; }
          else { q1 = pt(c[k], c[k + 1]); q2 = q3 = pt(c[k + 2], c[k + 3]); k += 4; }
          cur.curva = true;
          for (let n = 1; n <= 6; n++) { const t = n / 6, s = 1 - t; cur.seg[cur.p.length] = true;
            cur.p.push([0, 1].map(z => s * s * s * q0[z] + 3 * s * s * t * q1[z] + 3 * s * t * t * q2[z] + t * t * t * q3[z])); }
        }
        else if (op === O.rectangle) { const [x, y, w, h] = c.slice(k, k + 4); k += 4;
          traccia.push({ p: [pt(x, y), pt(x + w, y), pt(x + w, y + h), pt(x, y + h), pt(x, y)], chiusa: true, curva: false, seg: [] }); cur = null; }
        else if (op === O.closePath) { if (cur) { cur.p.push(cur.p[0].slice()); cur.chiusa = true; } }
      }
    }
    else if (f === O.fill || f === O.eoFill) { riempi(); maschera(); traccia = []; }
    else if (f === O.clip) ritaglio = 'nz';
    else if (f === O.eoClip) ritaglio = 'eo';
    else if (f === O.stroke) { traccia_(); traccia = []; }
    else if (f === O.closeStroke) { chiudi(); traccia_(); traccia = []; }
    else if (f === O.fillStroke || f === O.eoFillStroke) { riempi(); traccia_(); traccia = []; }
    else if (f === O.closeFillStroke || f === O.closeEOFillStroke) { chiudi(); riempi(); traccia_(); traccia = []; }
    else if (f === O.endPath) { maschera(); traccia = []; }
  }
  const tc = await pagina.getTextContent();
  tc.items.forEach(t => { if (!String(t.str || '').trim()) return; const m = per(vp.transform, t.transform), h = Math.hypot(m[2], m[3]), l = Math.hypot(m[0], m[1]) || 1;
    const u = [m[0] / l, m[1] / l], n = [m[2] / (h || 1), m[3] / (h || 1)];
    out.testi.push({ t: t.str.trim(), x: m[4] + u[0] * t.width / 2 + n[0] * h * 0.35, y: m[5] + u[1] * t.width / 2 + n[1] * h * 0.35, h, w: t.width, ang: Math.atan2(u[1], u[0]) }); });
  return out;
}
return { leggiPagina };
});
