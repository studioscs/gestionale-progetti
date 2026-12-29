/* IL FOGLIO DELLA TAVOLA: come si dispongono i disegni e quanto deve essere grande il foglio.
   Solo conti, tutto in millimetri. Un blocco = {w, h}, gia' con il suo margine e il suo titolo.
   opz: tes = [larghezza, altezza] della testatina nell'angolo in basso a destra, pie = striscia del cartiglio in fondo.
   Foglio «auto» = su misura: altezza di una serie normale (si piega in A4) e larghezza quella che serve. */
(function (radice, fab) { if (typeof module === 'object' && module.exports) module.exports = fab(); else radice.BIM_FOG = fab(); })(this, function () {
'use strict';
const FOGLI = { A4: [210, 297], A3: [297, 420], A2: [420, 594], A1: [594, 841], A0: [841, 1189] }, M = 10, E = 0.01, LUNGO = 1500, ALTI = [297, 420, 594, 841];
const libero = (W, H, o, x, y, w, h) => x + w <= W - M + E && y + h <= H - M - (o.pie || 0) + E && !(o.tes && x + w > W - o.tes[0] + E && y + h > H - o.tes[1] + E);
/* ogni blocco nel primo posto libero, dall'alto e da sinistra. null = uno non ci sta nemmeno da solo */
function posa(X, W, H, o, uno) { const pag = [[]];
  for (const d of X) { const prova = P => { const xs = [M].concat(P.map(q => q.x + q.d.w)), ys = [M].concat(P.map(q => q.y + q.d.h), P.map(q => q.y)); let b = null; ys.forEach(y => { if (b && y > b[1] + E) return; xs.forEach(x => { if (b && !(y < b[1] - E || x < b[0])) return; if (libero(W, H, o, x, y, d.w, d.h) && !P.some(q => x < q.x + q.d.w - E && q.x < x + d.w - E && y < q.y + q.d.h - E && q.y < y + d.h - E)) b = [x, y]; }); }); return b; };
    let q = prova(pag[pag.length - 1]); if (!q) { if (uno) return null; pag.push([]); q = prova([]); if (!q) return null; } pag[pag.length - 1].push({ d, x: q[0], y: q[1] }); } return pag; }
/* l'ordine di lettura, poi i piu' alti prima, i piu' grandi, i piu' larghi */
const ordini = X => { const v = f => X.map((d, i) => [d, i]).sort((a, b) => f(b[0]) - f(a[0]) || a[1] - b[1]).map(x => x[0]), out = [X], k = L => L.map(d => X.indexOf(d)).join(), visti = new Set([k(X)]); [d => d.h, d => d.w * d.h, d => d.w].forEach(f => { const L = v(f); if (!visti.has(k(L))) { visti.add(k(L)); out.push(L); } }); return out; };
/* lo spazio che avanza si divide fra i disegni, senza toccare la testatina */
function respira(P, W, H, o) { const va = (fx, fy) => P.every(q => libero(W, H, o, M + (q.x - M) * fx, M + (q.y - M) * fy, q.d.w, q.d.h)); let fx = 1, fy = 1; for (let k = 0; k < 40; k++) { let m = false; if (fx < 1.6 && va(fx + 0.02, fy)) { fx += 0.02; m = true; } if (fy < 1.6 && va(fx, fy + 0.02)) { fy += 0.02; m = true; } if (!m) break; } const Q = P.map(q => ({ d: q.d, x: M + (q.x - M) * fx, y: M + (q.y - M) * fy })), mu = (dx, dy) => Q.every(q => libero(W, H, o, q.x + dx, q.y + dy, q.d.w, q.d.h)); let dx = 0, dy = 0; const R = W - M - Math.max(...Q.map(q => q.x + q.d.w)), G = H - M - (o.pie || 0) - Math.max(...Q.map(q => q.y + q.d.h)); while (dx + 1 <= R / 2 && mu(dx + 1, 0)) dx++; while (dy + 1 <= G / 2 && mu(dx, dy + 1)) dy++; return Q.map(q => ({ d: q.d, x: q.x + dx, y: q.y + dy })); }
const piace = (W, H) => W * H * (1 + 0.06 * Math.max(0, Math.max(W, H) / Math.min(W, H) - 1.8));
function suMisura(X, o) { const O = ordini(X), T = o.tes || [0, 0], area = X.reduce((a, d) => a + d.w * d.h, 0) + T[0] * T[1], lw = Math.max(...X.map(d => d.w)), lh = Math.max(...X.map(d => d.h)); let best = null;
  const tieni = (W, H, P, i) => { /* un altro ordine solo se fa risparmiare davvero */ const v = piace(W, H) * (i ? 1.04 : 1); if (!best || v < best.v - E) best = { v, W, H, P }; };
  (o.tes ? ALTI : [210].concat(ALTI)).forEach(H => { const u = H - 2 * M - (o.pie || 0); if (lh > u + E) return; const w0 = Math.ceil(Math.max(o.tes ? T[0] : 210, lw + 2 * M, area / (u + (o.tes ? M : 0))) / 10) * 10; O.forEach((L, i) => { for (let W = w0; W <= LUNGO; W += 10) { if (best && piace(W, H) * (i ? 1.04 : 1) >= best.v) return; const P = posa(L, W, H, o, true); if (P) { tieni(W, H, P[0], i); return; } } }); });
  if (!best) return null;
  /* un formato normale, se e' quasi uguale: si stampa piu' facilmente */
  let iso = null; Object.keys(FOGLI).forEach(f => [[1, 0], [0, 1]].forEach(([a, b]) => { const W = FOGLI[f][a], H = FOGLI[f][b]; if (W * H > best.W * best.H * 1.05 || (o.tes && (W < T[0] || H < T[1])) || (iso && iso.W * iso.H <= W * H)) return; for (const L of O) { const P = posa(L, W, H, o, true); if (P) { iso = { W, H, P: P[0] }; return; } } }));
  const r = iso || best; return { W: r.W, H: r.H, pagine: [respira(r.P, r.W, r.H, o)] }; }
function disponi(X, foglio, o) { o = o || {}; if (!X.length) return { stretto: true, X }; if (foglio === 'auto') { const r = suMisura(X, o); if (r) return r; }
  const cand = []; (foglio !== 'auto' ? [foglio] : ['A1', 'A0']).forEach(f => [[1, 0], [0, 1]].forEach(([a, b]) => { const W = FOGLI[f][a], H = FOGLI[f][b]; if (o.tes && (W < o.tes[0] || H < o.tes[1])) return; ordini(X).forEach((L, i) => { const P = posa(L, W, H, o); if (P) cand.push({ W, H, pagine: P, i }); }); }));
  cand.sort((a, b) => a.pagine.length * a.W * a.H - b.pagine.length * b.W * b.H || a.i - b.i); const c = cand[0]; return c ? { W: c.W, H: c.H, pagine: c.pagine.map(P => respira(P, c.W, c.H, o)) } : { stretto: true, X }; }
const nome = (W, H) => { const a = Math.min(W, H), b = Math.max(W, H), f = Object.keys(FOGLI).find(k => FOGLI[k][0] === a && FOGLI[k][1] === b); return (f ? f + ' ' : '') + W + '×' + H + ' mm'; };
/* gli stessi blocchi in un'altra scala, a occhio: quote e scritte non cambiano misura, il disegno si' */
const NOTE = 30, inScala = (X, da, a) => X.map(d => { const f = v => { const n = Math.min(NOTE, v * 0.4); return (v - n) * da / a + n; }; return d.fisso ? d : { w: Math.max(f(d.w - 6) + 6, d.min || 0), h: f(d.h - 14) + 14 }; });
return { FOGLI, posa, disponi, nome, inScala };
});
