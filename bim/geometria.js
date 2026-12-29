/* Geometria del modello: niente pagina, niente database. Metri, y verso l'alto. */
(function (radice, fab) { if (typeof module === 'object' && module.exports) module.exports = fab(); else radice.BIM_GEO = fab(); })(this, function () {
'use strict';
let PC = null;                       /* polygon-clipping, dato da chi chiama */
const usaClip = x => { PC = x; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], som = (a, b) => [a[0] + b[0], a[1] + b[1]], per = (a, k) => [a[0] * k, a[1] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0], lung = a => Math.hypot(a[0], a[1]);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), vers = a => { const l = lung(a) || 1; return [a[0] / l, a[1] / l]; };
const aper = r => { const n = r.length; return n > 1 && dist(r[0], r[n - 1]) < 1e-9 ? r.slice(0, -1) : r; };
const areaS = r => { let a = 0; for (let i = 0, n = r.length; i < n; i++) { const p = r[i], q = r[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const area = r => Math.abs(areaS(r));
const perim = r => { r = aper(r); let a = 0; for (let i = 0; i < r.length; i++) a += dist(r[i], r[(i + 1) % r.length]); return a; };
const dentro = (p, r) => { let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j];
  if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) d = !d; } return d; };
const dentroPoli = (p, poli) => dentro(p, poli[0]) && !poli.slice(1).some(b => dentro(p, b));
const dentroMulti = (p, m) => m.some(x => dentroPoli(p, x));
const riq = pp => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; pp.forEach(p => { if (p[0] < a) a = p[0]; if (p[1] < b) b = p[1]; if (p[0] > c) c = p[0]; if (p[1] > d) d = p[1]; }); return [a, b, c, d]; };
const proiez = (p, a, b) => { const u = sub(b, a), l2 = dot(u, u) || 1e-12, t = dot(sub(p, a), u) / l2; return { t, d: dist(p, som(a, per(u, t))), q: som(a, per(u, t)) }; };
const distSeg = (p, a, b) => { const x = proiez(p, a, b), t = Math.max(0, Math.min(1, x.t)); return dist(p, som(a, per(sub(b, a), t))); };
const incrocio = (a, u, b, v) => { const k = cross(u, v); return Math.abs(k) < 1e-9 ? null : som(a, per(u, cross(sub(b, a), v) / k)); };
const areaPoli = p => area(p[0]) - p.slice(1).reduce((s, b) => s + area(b), 0);
const areaMulti = m => m.reduce((s, p) => s + areaPoli(p), 0);
const tondo = (r, k) => r.map(p => [Math.round(p[0] * k) / k, Math.round(p[1] * k) / k]);
const anello = r => { r = aper(r); return r.concat([r[0]]); };
/* unione e differenza: se la libreria inciampa su punti quasi uguali si riprova arrotondando un po' di piu' */
function clip(op, multi) {
  for (const k of [1e5, 1e4, 1e3, 200]) {
    try { const m = multi.map(mp => mp.map(p => p.map(r => tondo(r, k))).filter(p => p[0].length > 3 && area(p[0]) > 1e-7)).filter(m => m.length);
      if (!m.length) return []; return PC[op](...(op === 'union' ? [m.reduce((a, x) => a.concat(x), [])] : m)); } catch (e) { /* si riprova */ }
  }
  /* lati che passano esattamente per un vertice: si sposta il secondo di mezzo millimetro */
  if (op !== 'union') for (const e of [3e-4, -4e-4, 9e-4]) { try { const s = (mp, d) => mp.map(p => p.map(r => tondo(r.map(q => [q[0] + d, q[1] + d * 0.7]), 1e5))); return PC[op](s(multi[0], 0), ...multi.slice(1).map(m => s(m, e))); } catch (x) { /* si riprova */ } }
  return op === 'union' ? multi.reduce((a, x) => a.concat(x), []) : multi[0];
}
const unione = poli => { if (!poli.length) return [];   /* a gruppi, che e' piu' veloce e piu' solido */
  let g = poli.map(p => [Array.isArray(p[0][0]) ? p.map(anello) : [anello(p)]]);
  while (g.length > 1) { const h = []; for (let i = 0; i < g.length; i += 24) h.push(clip('union', g.slice(i, i + 24))); if (h.length === g.length) break; g = h; }
  return g[0] || []; };
const differenza = (a, b) => a.length && b.length ? clip('difference', [a, b]) : a;
const alterna = rr => { let m = []; rr.forEach(r => { const x = [[anello(r)]]; m = m.length ? clip('xor', [m, x]) : clip('union', [x]); }); return m; };
const intersezione = (a, b) => a.length && b.length ? clip('intersection', [a, b]) : [];
/* la parte (o le parti) di un segmento che sta dentro a un insieme di poligoni */
function dentroSeg(a, b, multi) { const d = sub(b, a), T = [0, 1], out = []; multi.forEach(p => p.forEach(r => { r = aper(r); r.forEach((c, i) => { const e = r[(i + 1) % r.length], f = sub(e, c), k = cross(d, f); if (Math.abs(k) < 1e-12) return; const t = cross(sub(c, a), f) / k, s = cross(sub(c, a), d) / k; if (t > 0 && t < 1 && s >= -1e-9 && s <= 1 + 1e-9) T.push(t); }); })); T.sort((x, y) => x - y);
  for (let i = 1; i < T.length; i++) { if (T[i] - T[i - 1] < 1e-7) continue; if (!dentroMulti(som(a, per(d, (T[i] + T[i - 1]) / 2)), multi)) continue; const u = out[out.length - 1]; if (u && Math.abs(u[1] - T[i - 1]) < 1e-7) u[1] = T[i]; else out.push([T[i - 1], T[i]]); } return out.map(q => [som(a, per(d, q[0])), som(a, per(d, q[1]))]); }
/* toglie i punti allineati */
function pulisci(r, tol) { r = aper(r); tol = tol || 0.002; let cambia = true;
  while (cambia && r.length > 3) { cambia = false; for (let i = 0; i < r.length; i++) { const a = r[(i + r.length - 1) % r.length], b = r[i], c = r[(i + 1) % r.length];
    if (dist(a, b) < tol || distSeg(b, a, c) < tol) { r = r.filter((x, j) => j !== i); cambia = true; break; } } }
  return r; }
/* un punto ben dentro il poligono, dove mettere l'etichetta */
function centro(poli) { const [a, b, c, d] = riq(poli[0]), pas = Math.max(c - a, d - b) / 24 || 1; let best = null, bd = -1; const segm = []; poli.forEach(r => { r = aper(r); r.forEach((p, i) => segm.push([p, r[(i + 1) % r.length]])); });
  const prova = (x, y) => { const p = [x, y]; if (!dentroPoli(p, poli)) return; let m = Infinity; for (const s of segm) { const q = distSeg(p, s[0], s[1]); if (q < m) m = q; if (m <= bd) return; } bd = m; best = p; };
  for (let x = a + pas / 2; x < c; x += pas) for (let y = b + pas / 2; y < d; y += pas) prova(x, y);
  if (best) { const [x0, y0] = best; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) prova(x0 + i * pas / 5, y0 + j * pas / 5); }
  return best || poli[0][0]; }
/* il rettangolo orientato piu' piccolo che contiene i punti */
function riqOrientato(pp) { pp = aper(pp); let best = null;
  pp.forEach((p, i) => { const q = pp[(i + 1) % pp.length]; if (dist(p, q) < 0.01) return; const u = vers(sub(q, p)), v = [-u[1], u[0]], r = riq(pp.map(z => [dot(z, u), dot(z, v)])), a = (r[2] - r[0]) * (r[3] - r[1]);
    if (!best || a < best.a - 1e-6) best = { a, u, v, r, l: r[2] - r[0], w: r[3] - r[1] }; });
  if (best && best.w > best.l) { const b = best, r = riq(pp.map(z => [dot(z, b.v), -dot(z, b.u)])); best = { a: b.a, u: b.v, v: [-b.u[0], -b.u[1]], r, l: r[2] - r[0], w: r[3] - r[1] }; }
  if (best) { best.pt = (x, y) => som(per(best.u, x), per(best.v, y)); best.ang = [[0, 1], [2, 1], [2, 3], [0, 3]].map(([i, j]) => best.pt(best.r[i], best.r[j])); }
  return best; }
return { usaClip, dentroSeg, sub, som, per, dot, cross, lung, dist, vers, aper, anello, area, areaS, perim, dentro, dentroPoli, dentroMulti, riq, proiez, distSeg, incrocio,
  areaPoli, areaMulti, unione, alterna, differenza, intersezione, pulisci, centro, riqOrientato };
});
