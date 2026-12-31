/* DALLA TAVOLA AI MURI
   Nelle tavole esportate dal CAD i muri sono campiture piene: si uniscono, si
   cercano le facce parallele che si guardano con il pieno in mezzo e da ogni
   coppia nasce un muro (asse e spessore). Dove il muro si interrompe si guarda
   cosa c'e' nel vuoto: linee parallele = finestra, un arco = porta. Le scritte
   danno nomi dei locali, altezze («h = 306 cm») e misure dei fori («1,30/1,47»). */
(function (radice, fab) { if (typeof module === 'object' && module.exports) module.exports = fab(require('./geometria.js'), require('./scale.js')); else radice.BIM_RIC = fab(radice.BIM_GEO, radice.BIM_SCA); })(this, function (G, SC) {
'use strict';
const { sub, som, per, dot, cross, lung, dist, vers } = G;
const lum = c => { const n = parseInt(c.slice(1), 16); return (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255; };
const MM = 25.4 / 72 / 1000;   /* un punto tipografico in metri */
/* colori delle campiture nella zona scelta, dal piu' esteso */
function colori(dis, z) { const c = {};
  dis.campiture.forEach(x => { if (lum(x.c) > 0.93 || !nella(x.p, z)) return; const o = c[x.c] = c[x.c] || { c: x.c, area: 0, n: 0 }; o.area += G.area(x.p); o.n++; });
  return Object.values(c).sort((a, b) => b.area - a.area); }
const nella = (pp, z) => { if (!z) return true; const r = G.riq(pp); return r[0] >= z[0] - 1 && r[1] >= z[1] - 1 && r[2] <= z[2] + 1 && r[3] <= z[3] + 1; };
/* scala scritta sul disegno: la piu' vicina alla zona */
function scalaScritta(dis, z) { const s = dis.testi.map(t => { const m = t.t.match(/\b1\s*[:/]\s*(\d{2,4})\b/); return m && [10, 20, 25, 50, 75, 100, 200, 250, 500].includes(Number(m[1])) ? { n: Number(m[1]), t } : null; }).filter(Boolean);
  if (!s.length) return null; const d = t => !z ? 0 : Math.hypot(Math.max(z[0] - t.x, 0, t.x - z[2]), Math.max(z[1] - t.y, 0, t.y - z[3])); s.sort((a, b) => d(a.t) - d(b.t)); return s[0].n; }
const numero = t => { const m = String(t).trim().match(/^(\d{1,2})[.,](\d{2,3})$/); return m ? Number(m[1] + '.' + m[2]) : null; };
const NOMI = /soggiorn|camera|letto|cucin|bagn|\bw\.?c\b|ingress|disimp|\bdis\b|\brip\b|riposti|studio|corrid|pranzo|salon|cantin|garage|autorim|lavand|\bk\b|loggia|terraz|balcon|aula|uffici|vano|scala|mensa|palestr|negozi|deposit|magazz|spogliat|atrio|archivi|antib|taverna|soffitta|centrale|locale|sala|tinello|veranda|portico|\bstall[ae]\b|fienil|rimess|legnaia|granaio|porcil|pollai/i;

/* I pezzi pieni «come si vedono»: il bianco disegnato sopra toglie */
function pieni(dis, z, col, k) {
  const T = p => [p[0] * k, -p[1] * k]; let acc = [], buf = [], tol = [];
  const metti = () => { if (buf.length) acc = G.unione(acc.concat(buf)); buf = []; }, togli = () => { if (tol.length) acc = G.differenza(acc, G.unione(tol)); tol = []; };
  const M = {}, masc = i => { if (M[i] !== undefined) return M[i]; const c = dis.maschere[i], rr = c.r.map(r => r.map(T)), segni = new Set(rr.map(r => Math.sign(G.areaS(r))));
    let m = c.pd || segni.size > 1 ? G.alterna(rr) : G.unione(rr.map(r => [r])); const su = c.su !== null && c.su !== undefined ? masc(c.su) : null; if (su) m = G.intersezione(m, su); return M[i] = m; };
  const conMasc = (x, p) => { if (x.m === undefined || !dis.maschere) return [[p]]; const m = masc(x.m); return m.length ? G.intersezione([[G.anello(p)]], m) : []; };
  dis.campiture.forEach(x => { if (!nella(x.p, z)) return; const p = x.p.map(T), a = G.area(p);
    if (col.has(x.c)) { if (a < 1e-5) return; if (tol.length) { metti(); togli(); } conMasc(x, p).forEach(q => buf.push(q)); }
    else if (lum(x.c) > 0.93 && a > 0.002) { const r = G.riq(p); if (buf.concat(acc).some(q => { const s = G.riq(q[0]); return s[0] < r[2] && s[2] > r[0] && s[1] < r[3] && s[3] > r[1]; })) { if (buf.length) metti(); tol.push([p]); } } });
  metti(); togli();
  /* briciole: montanti delle finestre, frecce, puntini */
  return acc.filter(p => { const r = G.riq(p[0]); return G.area(p[0]) > 0.012 || Math.max(r[2] - r[0], r[3] - r[1]) > 0.3; }); }

/* facce opposte → tratti di muro */
function tratti(multi, opz) {
  const E = []; multi.forEach(p => p.forEach(r => { r = G.pulisci(r, 0.004); r.forEach((a, i) => { const b = r[(i + 1) % r.length], l = dist(a, b); if (l > 0.03) E.push({ a, b, l, u: vers(sub(b, a)) }); }); }));
  /* il verso: il pieno sta a sinistra del lato */
  E.forEach(e => { const m = per(som(e.a, e.b), 0.5), n = [-e.u[1], e.u[0]]; if (!G.dentroMulti(som(m, per(n, 0.004)), multi)) { [e.a, e.b] = [e.b, e.a]; e.u = per(e.u, -1); } e.n = [-e.u[1], e.u[0]]; });
  const B = [];
  E.forEach((e, i) => { const op = [];
    E.forEach((f, j) => { if (i === j || dot(e.u, f.u) > -1 + opz.ang) return; const d = dot(sub(f.a, e.a), e.n); if (d < opz.min || d > opz.max) return;
      const s = Math.max(0, Math.min(dot(sub(f.a, e.a), e.u), dot(sub(f.b, e.a), e.u))), t = Math.min(e.l, Math.max(dot(sub(f.a, e.a), e.u), dot(sub(f.b, e.a), e.u))); if (t - s > 0.02) op.push({ s, t, d }); });
    if (!op.length) return; const tagli = [...new Set(op.reduce((a, o) => a.concat(o.s, o.t), []))].sort((a, b) => a - b); let cur = null;
    for (let q = 1; q < tagli.length; q++) { const m = (tagli[q - 1] + tagli[q]) / 2; if (tagli[q] - tagli[q - 1] < 1e-6) continue; const o = op.filter(o => o.s <= m && o.t >= m).sort((a, b) => a.d - b.d)[0];
      if (!o || !G.dentroMulti(som(som(e.a, per(e.u, m)), per(e.n, o.d / 2)), multi)) { cur = null; continue; }
      if (cur && Math.abs(cur.d - o.d) < opz.dl / 4) cur.t = tagli[q]; else B.push(cur = { s: tagli[q - 1], t: tagli[q], d: o.d, e }); } });
  /* ogni coppia si vede da tutti e due i lati: se ne tiene una */
  const out = []; B.forEach(b => { const P = x => som(som(b.e.a, per(b.e.u, x)), per(b.e.n, b.d / 2)); let a = P(b.s), c = P(b.t); if (b.e.u[0] < -1e-6 || (Math.abs(b.e.u[0]) <= 1e-6 && b.e.u[1] < 0)) [a, c] = [c, a]; const l = dist(a, c); if (l < 0.03) return;
    if (out.some(o => Math.abs(o.s - b.d) < 0.006 && dist(o.a, a) < 0.02 && dist(o.b, c) < 0.02)) return; out.push({ a, b: c, s: b.d, l, u: vers(sub(c, a)) }); });
  return out; }

/* nomi dei locali e altezze scritte: testi [{t, p:[x,y] in metri}] */
const nomiDa = testi => testi.filter(t => /[a-zà-ù]{2,}/i.test(t.t) && NOMI.test(t.t) && t.t.length < 32).map(t => ({ nome: t.t.replace(/\s+/g, ' ').replace(/^(.)(.*)$/, (m, a, b) => a.toUpperCase() + (b === b.toUpperCase() ? b.toLowerCase() : b)), x: t.p[0], y: t.p[1] }));
const altezzeDa = testi => testi.map(t => { const m = t.t.match(/\bh\.?\s*(?:int\.?|netta|media)?\s*[=:]?\s*(\d{1,3}(?:[.,]\d{1,3})?)\s*(cm|m)?\b/i); if (!m) return null; let v = Number(m[1].replace(',', '.')); if (m[2] === 'cm' || v > 20) v /= 100; return v >= 2 && v <= 12 ? v : null; }).filter(Boolean);
const piuVista = alt => alt.length ? alt.slice().sort((a, b) => alt.filter(x => x === b).length - alt.filter(x => x === a).length)[0] : null;

/* nicchie e sguinci di un muro: si misura, faccia per faccia, quanto bisogna entrare per trovare il pieno.
   Nicchia: rientranza che non passa dall'altra parte. Sguincio: la spalletta della finestra tagliata di
   sbieco, piu' larga verso la stanza. m.ap si completa con {tipo:'nicchia', lato, prof} e con o.sg = {lato, a, b, p} */
function rientranze(m, P, pieno) { const s = m.r.s, h = s / 2, PX = 0.02, r2 = v => Math.round(v * 100) / 100; if (s < 0.2) return; const n = Math.floor((m.x1 - m.x0) / PX); if (n < 8) return;
  const med = L => L.slice().sort((a, b) => a - b)[Math.floor(L.length / 2)], entra = (x, v) => { for (let t = -0.03; t < s; t += 0.01) if (pieno(P(m.r, x, v * (h - t)))) return t; return s; };
  /* fin dove e' vuoto, andando di lato dal centro del vano, a una certa profondita' */
  const fino = (c, y, d) => { let g = 0; while (g < 2.5 && !pieno(P(m.r, c + d * g, y))) g += 0.01; return g; };
  const nuove = []; for (const v of [1, -1]) { const X = [], D = []; for (let i = 0; i <= n; i++) { const x = m.x0 + i * PX; X.push(x); D.push(entra(x, v)); } const base = Math.max(-0.02, Math.min(0.05, med(D.filter(d => d < 0.12).concat([0])))), Q = D.map(d => Math.max(0, d - base));
    for (let i = 0; i <= n;) { if (Q[i] < 0.045) { i++; continue; } let j = i; while (j < n && Q[j + 1] >= 0.045) j++; const a = X[i] - PX / 2, b = X[j] + PX / 2, w = b - a, mx = med(Q.slice(i, j + 1).sort((p, q) => q - p).slice(0, Math.max(1, Math.ceil((j - i + 1) * 0.5)))), resto = s - mx; i = j + 1;
      const sopra = m.ap.filter(o => o.x1 > a + 0.05 && o.x0 < b - 0.05 && !(o.tipo === 'porta' && !o.verso)), finte = m.ap.filter(o => o.tipo === 'porta' && !o.verso && o.x1 > a + 0.05 && o.x0 < b - 0.05); if (sopra.length || w < 0.2 || w > 2.3 || mx < 0.06 || resto < 0.07 || a < m.x0 + 0.04 || b > m.x1 - 0.04) continue;
      /* le due rampe ai lati del fondo */
      const k0 = Math.round((a - m.x0) / PX), k1 = Math.round((b - m.x0) / PX), fondo = []; for (let k = k0; k <= k1; k++) if (Q[k] > 0.88 * mx) fondo.push(X[k]); if (fondo.length < 3) continue; const ra = fondo[0] - a, rb = b - fondo[fondo.length - 1]; if (fondo.length * PX < 0.75 * (w - Math.max(0, ra) - Math.max(0, rb))) continue;
      m.ap = m.ap.filter(o => !finte.includes(o)); if (ra > 0.08 && rb > 0.08 && resto < 0.3) nuove.push({ x0: a + ra, x1: b - rb, tipo: 'finestra', dubbio: true, sg: { lato: v, a: r2(ra), b: r2(rb), p: r2(mx) } }); else nuove.push({ x0: a, x1: b, tipo: 'nicchia', lato: v, prof: r2(mx) }); } }
  /* le spallette dei vani che passano da parte a parte */
  m.ap.forEach(o => { const c = (o.x0 + o.x1) / 2, Y = []; for (let q = 0.06; q < 0.95; q += 0.08) Y.push(-h + q * s); const lar = d => Y.map(y => fino(c, y, d)), A = lar(-1), B = lar(1); if (A.concat(B).some(g => g < 0.05 || g > 2.4)) return; const N = Y.length; let best = null;
    for (const v of [1, -1]) { const F = v > 0 ? [N - 2, N - 1] : [0, 1], T = v > 0 ? [0, 1, 2] : [N - 3, N - 2, N - 1], mm = (L, I) => med(I.map(i => L[i])), fa = mm(A, T), fb = mm(B, T), bordo = [0.015, 0.03].map(t => v * (h - t)), a = Math.max(...F.map(i => A[i]), ...bordo.map(y => fino(c, y, -1)).filter(g => g < 2.4)) - fa, b = Math.max(...F.map(i => B[i]), ...bordo.map(y => fino(c, y, 1)).filter(g => g < 2.4)) - fb; if (Math.max(a, b) < 0.06 || Math.min(a, b) < -0.05) continue;
      let p = 0; for (let t = 0.02; t < s; t += 0.01) { const y = v * (h - t); if (fino(c, y, -1) - fa > 0.02 || fino(c, y, 1) - fb > 0.02) p = t + 0.01; else if (t > 0.05) break; } const x = { v, a: Math.max(0, a), b: Math.max(0, b), p: Math.min(p, s), fa, fb }; if (!best || x.a + x.b > best.a + best.b) best = x; }
    /* spallette dritte: il muro sporge nel vano per un tratto vicino a una faccia sola */
    if (!best && Math.min(o.x1 - o.x0, 9) > 0.5) { const T = []; for (let t = 0.03; t < s - 0.02; t += 0.01) T.push([t, fino(c, h - t, -1), fino(c, h - t, 1)]); let sp = null; if (T.length > 8) for (const v of [1, -1]) { const L = v > 0 ? T : T.slice().reverse(), prof = q => v > 0 ? q[0] : s - q[0], F = L.slice(0, 3), R = L.slice(-Math.max(4, Math.floor(L.length * 0.4))), wa = med(R.map(q => q[1])), wb = med(R.map(q => q[2])), a = wa - med(F.map(q => q[1])), b = wb - med(F.map(q => q[2])); if (wa + wb > 2.6 || Math.max(a, b) < 0.05 || Math.min(a, b) < -0.03 || a + b > 0.6 * (wa + wb) || R.some(q => Math.abs(q[1] - wa) > 0.03 || Math.abs(q[2] - wb) > 0.03)) continue; let p = 0; for (const q of L) { if (wa - q[1] > a / 2 && a > 0.04 || wb - q[2] > b / 2 && b > 0.04) p = prof(q) + 0.005; else break; } if (p > 0.03 && p < 0.6 * s) sp = { v, a: Math.max(0, a), b: Math.max(0, b), p, wa, wb }; }
      if (sp) { o.x0 = c - sp.wa; o.x1 = c + sp.wb; o.sg = { f: 'sp', lato: sp.v, a: r2(sp.a), b: r2(sp.b), p: r2(sp.p) }; return; } }
    if (!best || best.a > 0.9 || best.b > 0.9) return; o.x0 = c - best.fa; o.x1 = c + best.fb; o.sg = { lato: best.v, a: r2(best.a), b: r2(best.b), p: r2(best.p) }; if (o.tipo === 'porta' && !o.verso && Math.min(best.a, best.b) > 0.09) { o.tipo = 'finestra'; o.dubbio = true; } });
  m.ap = m.ap.concat(nuove).sort((a, b) => a.x0 - b.x0); }
function riconosci(dis, opz) {
  opz = Object.assign({ min: 0.045, max: 0.95, ang: 0.0006, dl: 0.018, dy: 0.02 }, dis.segni ? { ang: 0.0025, dl: 0.045, dy: 0.04, vuotoPorta: true } : null, opz); const z = opz.zona, k = MM * (opz.scala || scalaScritta(dis, z) || 100), T = p => [p[0] * k, -p[1] * k];
  const cc = colori(dis, z), col = new Set(opz.colori && opz.colori.length ? opz.colori : cc.filter((c, i) => i === 0).map(c => c.c));
  const multi = pieni(dis, z, col, k), avvisi = [];
  if (!multi.length) return { muri: [], aperture: [], pilastri: [], nomi: [], avvisi: ['Nella zona scelta non ci sono campiture piene: i muri vanno ripassati a mano.'], colori: cc, scala: opz.scala, scale: [], altezza: null, k };
  const tr = tratti(multi, opz), pieno = p => G.dentroMulti(p, multi);
  /* stesso asse e stesso spessore = stesso muro; i tratti corti (spigoli, lesene) non comandano */
  const righe = []; tr.filter(t => t.l > Math.min(0.9 * t.s, 0.22) && t.l > 0.08).sort((a, b) => b.l - a.l).forEach(t => {
    const g = righe.find(r => Math.abs(cross(r.u, t.u)) < (dis.segni ? 0.03 : 0.012) && Math.abs(r.s - t.s) < opz.dl && Math.abs(dot(sub(t.a, r.o), r.n)) < opz.dy && Math.abs(dot(sub(t.b, r.o), r.n)) < opz.dy);
    if (g) g.t.push([dot(sub(t.a, g.o), g.u), dot(sub(t.b, g.o), g.u)].sort((a, b) => a - b)); else righe.push({ o: t.a, u: t.u, n: [-t.u[1], t.u[0]], s: t.s, t: [[0, t.l]] }); });
  const P = (r, x, y) => som(som(r.o, per(r.u, x)), per(r.n, y || 0));
  const linee = dis.linee.filter(l => nella([l.a, l.b], z)).map(l => { const a = T(l.a), b = T(l.b); return { a, b, l: dist(a, b), d: l.d }; }).filter(l => l.l > 0.02);
  const segni = (dis.segni || []).map(s => Object.assign({}, s, { p: T(s.p) }));
  const curve = dis.curve.filter(c => nella(c.p, z)).map(c => c.p.map(T)).filter(c => { const r = G.riq(c), m = Math.max(r[2] - r[0], r[3] - r[1]); return m > 0.3 && m < 2.6; });
  /* un arco fatto di lineette: tratti corti in catena */
  const corte = linee.filter(l => l.l < 0.35 && l.l > 0.02);
  const vuoto = (r, x0, x1) => { const w = x1 - x0; if (w < 0.35 || w > 8) return null;
    const sg = segni.filter(s => { const x = dot(sub(s.p, r.o), r.u), y = Math.abs(dot(sub(s.p, r.o), r.n)); return y < r.s / 2 + 0.12 && x > x0 - 0.05 && x < x1 + 0.05; })[0]; if (sg && sg.tipo !== 'porta') { /* fra la finestra e il muro vicino puo' esserci un pezzetto di muro troppo corto per essere letto: vale la larghezza del segno */
      if (sg.l && w - sg.l > 0.2) { const x = dot(sub(sg.p, r.o), r.u); if (x - sg.l / 2 > x0 - 0.1 && x + sg.l / 2 < x1 + 0.1) return { tipo: sg.tipo, x0: Math.max(x0, x - sg.l / 2), x1: Math.min(x1, x + sg.l / 2) }; } return { tipo: sg.tipo }; } const forse = sg ? { tipo: sg.tipo } : opz.vuotoPorta && w >= 0.55 && w <= 1.7 ? { tipo: 'porta', dubbio: true } : null; if (opz.vuotoPorta && !curve.length && !linee.length) return forse;
    const giu = r.s / 2 + 0.06; let coperto = 0; const seg = [];
    linee.forEach(l => { if (Math.abs(cross(vers(sub(l.b, l.a)), r.u)) > 0.03) return; const ya = dot(sub(l.a, r.o), r.n), yb = dot(sub(l.b, r.o), r.n); if (Math.abs(ya) > giu || Math.abs(yb) > giu) return;
      const s = Math.max(x0, Math.min(dot(sub(l.a, r.o), r.u), dot(sub(l.b, r.o), r.u))), t = Math.min(x1, Math.max(dot(sub(l.a, r.o), r.u), dot(sub(l.b, r.o), r.u))); if (t - s > 0.05) seg.push([s, t, (ya + yb) / 2]); });
    const quote = [...new Set(seg.map(s => Math.round(s[2] * 50)))]; quote.forEach(q => { const c = unisci(seg.filter(s => Math.round(s[2] * 50) === q)).reduce((a, s) => a + s[1] - s[0], 0); if (c > 0.6 * w) coperto++; });
    const ca = [P(r, x0), P(r, x1)], arco = w < 2.6 && (curve.some(c => { const e = [c[0], c[c.length - 1]]; /* una finestra accanto alla porta di un tramezzo: l'arco le arriva vicino, ma e' di un altro vano */ if (coperto >= 3 && e.some(p => { const x = dot(sub(p, r.o), r.u); return x < x0 - 0.3 || x > x1 + 0.3; })) return false; return e.some(p => ca.some(q => dist(p, q) < r.s / 2 + 0.16)) && [1, 2].some(n => { const q = lung(sub(e[0], e[1])) * n / Math.SQRT2 / w; return q > 0.72 && q < 1.3; }) && e.some(p => { const x = dot(sub(p, r.o), r.u), y = Math.abs(dot(sub(p, r.o), r.n)); return y > 0.3 * w || (x > x0 - 0.2 && x < x1 + 0.2 && y > 0.3); }); })
      || corte.filter(l => { const m = per(som(l.a, l.b), 0.5), y = Math.abs(dot(sub(m, r.o), r.n)), x = dot(sub(m, r.o), r.u); if (y < r.s / 2 + 0.02 || y > w + 0.25 || x < x0 - 0.1 || x > x1 + 0.1) return false; const u = vers(sub(l.b, l.a)); return Math.abs(cross(u, r.u)) > 0.09 && Math.abs(dot(u, r.u)) > 0.09 && ca.some(q => Math.abs(dist(m, q) - w) < 0.14 * w); }).length >= 4);
    let verso = null; if (arco) { const pp = curve.filter(c => c.some(p => { const x = dot(sub(p, r.o), r.u); return x > x0 - 0.1 && x < x1 + 0.1 && Math.abs(dot(sub(p, r.o), r.n)) < w + 0.3; })).reduce((a, c) => a.concat(c), []);
      const lato = pp.reduce((a, p) => a + dot(sub(p, r.o), r.n), 0) >= 0 ? 1 : -1, lontano = pp.slice().sort((p, q) => Math.abs(dot(sub(q, r.o), r.n)) - Math.abs(dot(sub(p, r.o), r.n)))[0]; verso = { lato, cerniera: lontano && Math.abs(dot(sub(lontano, r.o), r.u) - x0) > w / 2 ? 'b' : 'a' }; }
    return arco && !(coperto >= 2 && w > 1.7) ? { tipo: 'porta', verso } : coperto >= 2 && !sg ? { tipo: 'finestra' } : forse; };
  const unisci = t => { const o = []; t.slice().sort((a, b) => a[0] - b[0]).forEach(x => { const u = o[o.length - 1]; if (u && x[0] <= u[1] + 0.005) u[1] = Math.max(u[1], x[1]); else o.push([x[0], x[1]]); }); return o; };
  let muri = [], ap = [];
  righe.forEach(r => { const t = unisci(r.t), pienoTra = (a, b) => { const n = Math.max(3, Math.ceil((b - a) / 0.05)); let ok = 0; for (let i = 0; i < n; i++) if (pieno(P(r, a + (b - a) * (i + 0.5) / n))) ok++; return ok / n; };
    /* due spallette alte uguali ai capi di un muro piu' sottile: in mezzo il pieno e' da una parte sola e lungo, non e' un muro grosso (ne' una nicchia) */
    const dueSpalle = (a, b, p, q) => { const g = b - a; if (g < 1.6 || (g < 2.4 && Math.max(p[1] - p[0], q[1] - q[0]) > 1.3 * r.s)) return false; const n = Math.ceil(g / 0.1); return [1, -1].some(v => { let k = 0; for (let i = 0; i < n; i++) if (pieno(P(r, a + g * (i + 0.5) / n, v * 0.4 * r.s))) k++; return k < 0.3 * n; }); };
    let cur = null; const chiudi = () => { if (cur) muri.push(cur); cur = null; };
    t.forEach(x => { if (cur) { const g0 = cur.x1, g1 = x[0];
        if (g1 - g0 < 0.012 || (pienoTra(g0, g1) > 0.93 && !dueSpalle(g0, g1, cur.u, x))) { cur.x1 = x[1]; cur.u = x; return; }
        /* i bordi veri del vuoto, sull'asse (le spallette svasate restano pieno) */
        let a = g0, b = g1; if (pienoTra(g0, g1) > 0.35) { chiudi(); cur = { r, u: x, x0: x[0], x1: x[1], ap: [] }; return; } while (a < g1 && pieno(P(r, a + 0.005))) a += 0.01; while (b > a && pieno(P(r, b - 0.005))) b -= 0.01; const v = vuoto(r, a, b);
        if (v) { cur.ap.push(Object.assign({ x0: a, x1: b }, v)); cur.x1 = x[1]; cur.u = x; return; } chiudi(); }
      cur = { r, u: x, x0: x[0], x1: x[1], ap: [] }; });
    chiudi(); });
  /* un tratto corto gia' dentro un muro piu' lungo (angoli, lesene) non e' un muro */
  const rett = (m, e) => { const h = m.r.s / 2, a = m.x0 - (e || 0), b = m.x1 + (e || 0); return [P(m.r, a, -h), P(m.r, b, -h), P(m.r, b, h), P(m.r, a, h)]; };
  muri.sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0)); const buoni = [];
  muri.forEach(m => { const l = m.x1 - m.x0; if (l < 0.12 && !m.ap.length) return; const n = 9; let den = 0; for (let i = 0; i < n; i++) { const p = P(m.r, m.x0 + l * (i + 0.5) / n); if (buoni.some(b => { const x = dot(sub(p, b.r.o), b.r.u), y = dot(sub(p, b.r.o), b.r.n); return Math.abs(y) < b.r.s / 2 + 0.01 && x > b.x0 - 0.3 && x < b.x1 + 0.3; })) den++; }
    if (!m.ap.length && den / n > 0.6) return; if (l < 1.05 * m.r.s && !m.ap.length) return; buoni.push(m); }); muri = buoni;
  /* le teste libere: si prolunga l'asse fino al primo pieno e si guarda cosa c'e' in mezzo */
  muri.forEach(m => [1, -1].forEach(v => { let x = v > 0 ? m.x1 : m.x0, q = 0; /* il telaio della porta e' pieno anche lui */ const spalla = x => pieno(P(m.r, x, m.r.s / 2 + 0.05)) || pieno(P(m.r, x, -m.r.s / 2 - 0.05));
    while (q < 0.35 && pieno(P(m.r, x + v * 0.005))) { if (spalla(x + v * 0.005) && q > 0.05) return; x += v * 0.01; q += 0.01; } if (q >= 0.35) return; let g = 0.03; while (g < 4 && !pieno(P(m.r, x + v * g))) g += 0.01; if (g >= 4) return;
    const [a, b] = v > 0 ? [x, x + g] : [x - g, x], o = vuoto(m.r, a, b); if (!o) return;
    m.ap.push(Object.assign({ x0: a, x1: b }, o)); if (v > 0) m.x1 = b + 0.01; else m.x0 = a - 0.01; }));
  /* se il prolungamento e' arrivato dentro un altro muro sullo stesso asse, si fondono */
  for (let i = 0; i < muri.length; i++) for (let j = 0; j < muri.length; j++) { const a = muri[i], b = muri[j]; if (i === j || !a || !b || Math.abs(cross(a.r.u, b.r.u)) > 0.015 || Math.abs(a.r.s - b.r.s) > 0.035) continue;
    const q = [P(b.r, b.x0), P(b.r, b.x1)], y = q.map(p => dot(sub(p, a.r.o), a.r.n)), x = q.map(p => dot(sub(p, a.r.o), a.r.u)); if (Math.max(...y.map(Math.abs)) > 0.04) continue; const s = Math.min(...x), t = Math.max(...x); if (s > a.x1 + 0.03 || t < a.x0 - 0.03) continue;
    b.ap.forEach(o => { const p = P(b.r, (o.x0 + o.x1) / 2), c = dot(sub(p, a.r.o), a.r.u), w = (o.x1 - o.x0) / 2; if (!a.ap.some(e => c > e.x0 && c < e.x1)) a.ap.push(Object.assign({}, o, { x0: c - w, x1: c + w })); });
    a.x0 = Math.min(a.x0, s); a.x1 = Math.max(a.x1, t); muri[j] = null; }
  muri = muri.filter(Boolean);
  /* due tratti dello stesso muro separati da una nicchia: in mezzo, a filo di una faccia, il muro continua */
  for (let i = 0; i < muri.length; i++) for (let j = 0; j < muri.length; j++) { const a = muri[i], b = muri[j]; if (i === j || !a || !b || a.r.s < 0.2 || Math.abs(cross(a.r.u, b.r.u)) > 0.03 || Math.abs(a.r.s - b.r.s) > 0.05) continue;
    const q = [P(b.r, b.x0), P(b.r, b.x1)], y = q.map(p => Math.abs(dot(sub(p, a.r.o), a.r.n))), x = q.map(p => dot(sub(p, a.r.o), a.r.u)), s = Math.min(...x), t = Math.max(...x); if (Math.max(...y) > 0.05 || s < a.x1 || s - a.x1 > 2.2 || s - a.x1 < 0.15) continue;
    const da = a.x1 + 0.03, n = Math.ceil((s - 0.03 - da) / 0.03), h = a.r.s / 2; let lato = 0; for (const v of [1, -1]) { let si = true; for (let k = 0; k <= n && si; k++) si = pieno(P(a.r, da + (s - 0.03 - da) * k / n, v * (h - 0.03))) && pieno(P(a.r, da + (s - 0.03 - da) * k / n, v * (h - 0.07))); if (si) lato = v; } if (!lato) continue;
    b.ap.forEach(o => { const c = dot(sub(P(b.r, (o.x0 + o.x1) / 2), a.r.o), a.r.u), w = (o.x1 - o.x0) / 2; a.ap.push(Object.assign({}, o, { x0: c - w, x1: c + w })); }); a.x1 = Math.max(a.x1, t); muri[j] = null; j = -1; }
  muri = muri.filter(Boolean);
  /* dietro una nicchia o una finestra con gli sguinci il muro e' piu' sottile, ma e' lo stesso muro: si riunisce */
  for (let giro = true; giro;) { giro = false; for (const t of muri) { const lt = t.x1 - t.x0; if (lt > 2.2 || t.ap.length) continue;
      const W = muri.filter(w => { if (w === t || w.r.s < 0.2 || t.r.s > 0.78 * w.r.s || Math.abs(cross(w.r.u, t.r.u)) > 0.03) return false; const q = [P(t.r, t.x0), P(t.r, t.x1)], y = Math.max(...q.map(p => Math.abs(dot(sub(p, w.r.o), w.r.n)))), x = q.map(p => dot(sub(p, w.r.o), w.r.u)); if (y + t.r.s / 2 > w.r.s / 2 + 0.05) return false; const a = Math.min(...x), b = Math.max(...x); t.q = t.q || new Map(); t.q.set(w, [a, b]); const di = v => { /* da quella parte il muro grosso deve riprendere: un tramezzo in fila con un muro maestro non e' una nicchia */ let k = 0, uscito = false; for (let x = v > 0 ? w.x1 + 0.05 : w.x0 - 0.05, f = v > 0 ? b + 0.35 : a - 0.35; v * (f - x) > 0; x += v * 0.02) { const tutto = [-0.4, 0, 0.4].every(y => pieno(P(w.r, x, y * w.r.s))); if (!tutto) uscito = true; k = tutto && uscito ? k + 1 : 0; if (k >= 9) return true; } return false; };
        return a > w.x0 - 0.05 && b < w.x1 + 0.05 ? true : b >= w.x1 && a > w.x0 && a < w.x1 + 0.4 ? di(1) : a <= w.x0 && b < w.x1 && b > w.x0 - 0.4 ? di(-1) : false; }).sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0));
      if (!W.length) continue; const w = W[0], [a, b] = t.q.get(w), da = w.x0, fa = w.x1; w.x0 = Math.min(da, a); w.x1 = Math.max(fa, b); muri = muri.filter(m => m !== t);
      /* il tramezzo rientrato a filo di una faccia: li' il muro c'e', non e' un vano */
      if (!dis.segni && t.r.s >= 0.07 && w.r.s / 2 - Math.abs(dot(sub(P(t.r, (t.x0 + t.x1) / 2), w.r.o), w.r.n)) - t.r.s / 2 < 0.03) w.ap = w.ap.filter(o => o.verso || Math.min(o.x1, b) - Math.max(o.x0, a) < 0.8 * (o.x1 - o.x0));
      /* di la' della rientranza c'e' il resto dello stesso muro */
      muri = muri.filter(m => { if (m === w || Math.abs(cross(m.r.u, w.r.u)) > 0.03 || Math.abs(m.r.s - w.r.s) > 0.05) return true; const q = [P(m.r, m.x0), P(m.r, m.x1)], y = Math.max(...q.map(p => Math.abs(dot(sub(p, w.r.o), w.r.n)))), x = q.map(p => dot(sub(p, w.r.o), w.r.u)), s = Math.min(...x), e = Math.max(...x); if (y > 0.05 || s > w.x1 + 0.4 || e < w.x0 - 0.4) return true; m.ap.forEach(o => { const c = dot(sub(P(m.r, (o.x0 + o.x1) / 2), w.r.o), w.r.u), l = (o.x1 - o.x0) / 2; w.ap.push(Object.assign({}, o, { x0: c - l, x1: c + l })); }); w.x0 = Math.min(w.x0, s); w.x1 = Math.max(w.x1, e); return false; }); giro = true; break; } }
  /* due muri quasi sovrapposti (una rientranza, una lesena lunga): resta il piu' lungo */
  muri.sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0)); muri = muri.filter((m, i) => !muri.slice(0, i).some(b => { if (Math.abs(cross(m.r.u, b.r.u)) > 0.02) return false; let n = 0; for (let q = 0; q < 12; q++) { const p = P(m.r, m.x0 + (m.x1 - m.x0) * (q + 0.5) / 12), x = dot(sub(p, b.r.o), b.r.u), y = Math.abs(dot(sub(p, b.r.o), b.r.n)); if (x > b.x0 && x < b.x1 && y < b.r.s / 2 + 0.01) n++; }
    if (n < 6) return false; m.ap.forEach(o => { const c = dot(sub(P(m.r, (o.x0 + o.x1) / 2), b.r.o), b.r.u), w = (o.x1 - o.x0) / 2; if (c - w > b.x0 && c + w < b.x1 && !b.ap.some(e => c + w > e.x0 && c - w < e.x1)) b.ap.push(Object.assign({}, o, { x0: c - w, x1: c + w })); }); return true; }));
  /* angoli e innesti: ogni testa arriva all'asse del muro che incontra */
  const estr = []; muri.forEach((m, i) => [1, -1].forEach(v => { const x = v > 0 ? m.x1 : m.x0; let best = null;
    muri.forEach((n, j) => { if (i === j || Math.abs(cross(m.r.u, n.r.u)) < 0.15) return; const q = G.incrocio(m.r.o, m.r.u, n.r.o, n.r.u); if (!q) return; const xm = dot(sub(q, m.r.o), m.r.u), xn = dot(sub(q, n.r.o), n.r.u), sen = Math.abs(cross(m.r.u, n.r.u)), tol = (n.r.s / 2 + m.r.s) / sen + 0.06;
      if (Math.abs(xm - x) > tol || xn < n.x0 - m.r.s / sen - 0.1 || xn > n.x1 + m.r.s / sen + 0.1) return; if (!best || Math.abs(xm - x) < Math.abs(best - x)) best = xm; });
    if (best !== null) estr.push([m, v, best]); }));
  estr.forEach(([m, v, x]) => { if (v > 0) m.x1 = x; else m.x0 = x; });
  /* una testa ancora staccata di poco si allunga fino al muro che ha davanti */
  muri.forEach(m => [1, -1].forEach(v => { const x = v > 0 ? m.x1 : m.x0, tocca = p => muri.some(n => { if (n === m) return false; const a = dot(sub(p, n.r.o), n.r.u), y = Math.abs(dot(sub(p, n.r.o), n.r.n)); return y < n.r.s / 2 + 0.005 && a > n.x0 - 0.01 && a < n.x1 + 0.01; }); if (tocca(P(m.r, x))) return;
    for (let g = 0.02; g < (dis.segni ? 0.8 : 0.45); g += 0.01) if (tocca(P(m.r, x + v * g))) { if (v > 0) m.x1 = x + g + 0.02; else m.x0 = x - g - 0.02; return; } }));
  /* due teste libere vicine sono un angolo: si incontrano dove si incrociano gli assi */
  { const libera = (m, x) => { const p = P(m.r, x); return !muri.some(n => { if (n === m) return false; const a = dot(sub(p, n.r.o), n.r.u), y = Math.abs(dot(sub(p, n.r.o), n.r.n)); return y < n.r.s / 2 + 0.01 && a > n.x0 - 0.02 && a < n.x1 + 0.02; }); }, T = []; muri.forEach(m => [1, -1].forEach(v => { if (libera(m, v > 0 ? m.x1 : m.x0)) T.push({ m, v }); }));
    const C = []; T.forEach((a, i) => T.forEach((b, j) => { if (j <= i || a.m === b.m || Math.abs(cross(a.m.r.u, b.m.r.u)) < 0.3) return; const q = G.incrocio(a.m.r.o, a.m.r.u, b.m.r.o, b.m.r.u), pa = P(a.m.r, a.v > 0 ? a.m.x1 : a.m.x0), pb = P(b.m.r, b.v > 0 ? b.m.x1 : b.m.x0), d = Math.max(dist(q, pa), dist(q, pb)); if (d < 1.1) C.push({ a, b, q, d }); }));
    C.sort((x, y) => x.d - y.d).forEach(c => { if (c.a.ok || c.b.ok) return; [c.a, c.b].forEach(t => { const x = dot(sub(c.q, t.m.r.o), t.m.r.u); if (t.v > 0) t.m.x1 = x; else t.m.x0 = x; t.ok = 1; }); }); }
  /* pezzi staccati e piccoli (frecce, tratteggi, riquadri) non fanno parte della pianta */
  if (muri.length > 3) { const tocca = (m, n) => [m.x0, m.x1].some(x => { const p = P(m.r, x), a = dot(sub(p, n.r.o), n.r.u), y = Math.abs(dot(sub(p, n.r.o), n.r.n)); return y < n.r.s / 2 + 0.35 && a > n.x0 - 0.35 && a < n.x1 + 0.35; }), gr = muri.map((m, i) => i), tr = i => gr[i] === i ? i : gr[i] = tr(gr[i]);
    muri.forEach((m, i) => muri.forEach((n, j) => { if (j !== i && tocca(m, n)) gr[tr(i)] = tr(j); })); const L = {}; muri.forEach((m, i) => { L[tr(i)] = (L[tr(i)] || 0) + m.x1 - m.x0; }); const mx = Math.max(...Object.values(L)); muri = muri.filter((m, i) => L[tr(i)] > (dis.segni ? 0.3 : 0.12) * mx); }
  /* pilastri: il pieno che nessun muro copre */
  /* quello che il modello coprira' (angoli compresi, come in modello.js) */
  const allung = (m, x) => { const p = P(m.r, x); let e = 0; muri.forEach(n => { const c = Math.abs(cross(m.r.u, n.r.u)); if (n === m || c < 0.2) return; if (Math.min(dist(p, P(n.r, n.x0)), dist(p, P(n.r, n.x1))) < Math.max(0.05, (n.r.s + m.r.s) / 4)) e = Math.max(e, n.r.s / 2 / c); }); return Math.min(e, 0.8); };
  const cop = G.unione(muri.map(m => { const a = allung(m, m.x0), b = allung(m, m.x1), h = m.r.s / 2; return [[P(m.r, m.x0 - a, -h), P(m.r, m.x1 + b, -h), P(m.r, m.x1 + b, h), P(m.r, m.x0 - a, h)]]; })), resto = G.differenza(multi, cop);
  const vicinoMuro = q => muri.some(m => { const x = dot(sub(q, m.r.o), m.r.u), y = Math.abs(dot(sub(q, m.r.o), m.r.n)); return y < m.r.s / 2 + 0.06 && x > m.x0 - 0.06 && x < m.x1 + 0.06; });
  const pilastri = resto.map(p => { const r = G.riqOrientato(p[0]), A = G.areaPoli(p); if (!r || A < 0.012 || r.w < 0.04) return null; const quadro = A > 0.6 * r.a && r.w > 0.09 && r.l < (dis.segni ? 1 : 3); let q = quadro && A > 0.85 * r.a ? r.ang : G.pulisci(p[0], 0.01);
    if (!quadro && (r.l > 2.5 || !G.aper(p[0]).some(vicinoMuro))) return null; return { p: q.map(v => v.map(x => Math.round(x * 1000) / 1000)), tipo: quadro && A > 0.02 ? 'pilastro' : 'raccordo' }; }).filter(Boolean);
  /* scritte */
  const testi = dis.testi.filter(t => !z || (t.x >= z[0] && t.x <= z[2] && t.y >= z[1] && t.y <= z[3])).map(t => Object.assign({}, t, { p: T([t.x, t.y]), h: t.h * k }));
  const quoteF = []; testi.forEach((t, i) => { const a = numero(t.t); if (a === null) return; testi.forEach((u, j) => { if (j === i) return; const b = numero(u.t); if (b === null || Math.abs(t.ang - u.ang) > 0.05) return; const d = sub(u.p, t.p), n = [Math.sin(t.ang), Math.cos(t.ang)], e = [Math.cos(t.ang), -Math.sin(t.ang)];
      /* prima la larghezza, sotto l'altezza */
      const giu = -dot(d, n); if (Math.abs(dot(d, e)) < 0.14 && giu > 0.08 && giu < 0.34) quoteF.push({ l: a, h: b, p: per(som(t.p, u.p), 0.5) }); }); });
  muri.forEach(m => rientranze(m, P, pieno));
  const out = [], aperture = []; let nm = 0, na = 0;
  muri.forEach(m => { const id = 'm' + (++nm), a = P(m.r, m.x0), b = P(m.r, m.x1); out.push({ id, a, b, s: Math.round(m.r.s * 200) / 200 });
    m.ap.forEach(o => { let l = o.x1 - o.x0; const c = P(m.r, (o.x0 + o.x1) / 2); const q = quoteF.filter(q => q.l > 0.5 * l && q.l < 1.7 * l && dist(q.p, c) < 1.6 && Math.abs(dot(sub(q.p, c), m.r.u)) < 0.6).sort((x, y) => dist(x.p, c) - dist(y.p, c))[0];
      const x = { id: 'a' + (++na), muro: id, pos: (o.x0 + o.x1) / 2 - m.x0, l: Math.round(l * 200) / 200, tipo: o.tipo }; if (o.dubbio) x.dubbio = true; if (q) { x.l = q.l; x.h = q.h; x.letta = true; if (q.h < 1.75) x.tipo = 'finestra'; else if (o.tipo === 'finestra' && q.h >= 1.95) x.tipo = 'portafinestra'; }
      if (o.verso) { x.lato = o.verso.lato; x.cerniera = o.verso.cerniera; } if (o.sg) x.sg = o.sg; if (o.tipo === 'nicchia') { x.lato = o.lato; x.prof = o.prof; } aperture.push(x); }); });
  const nomi = nomiDa(testi);
  const alt = altezzeDa(testi);
  let scale = []; if (!dis.segni) try { scale = SC.componi(SC.rampe(linee)); } catch (e) { /* senza scale si va avanti */ }
  return { muri: out, aperture, scale, pilastri, nomi, altezza: piuVista(alt), avvisi, colori: cc, usati: [...col], scala: opz.scala || scalaScritta(dis, z), k, quote: testi.filter(t => numero(t.t) !== null).map(t => ({ v: numero(t.t), p: t.p })), pieni: multi };
}
return { riconosci, nomiDa, altezzeDa, piuVista, colori, scalaScritta, lum, MM };
});
