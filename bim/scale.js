/* LE SCALE
   Una scala e' il punto di partenza, il verso in cui sale, la larghezza e il numero di
   gradini (alzate). L'altezza di ogni gradino viene dall'interpiano. Qui si calcolano i
   gradini uno per uno e si leggono dal disegno: linee parallele uguali, alla distanza di
   una pedata, sono una rampa e il loro numero e' quello dei gradini. */
(function (radice, fab) { if (typeof module === 'object' && module.exports) module.exports = fab(require('./geometria.js')); else radice.BIM_SCA = fab(radice.BIM_GEO); })(this, function (G) {
'use strict';
const { sub, som, per, dot, cross, dist, vers } = G, rad = Math.PI / 180, med = v => v.slice().sort((a, b) => a - b)[Math.floor(v.length / 2)];
const TIPI = { dritta: 'Dritta', pian: 'Dritta con pianerottolo', L: 'A L (una svolta)', U: 'A U (due rampe)', ch: 'A chiocciola' };
const alzate = s => Math.max(2, Math.round(Number(s.n) || 2)), prima = s => Math.max(1, Math.min(alzate(s) - 1, Math.round(Number(s.n1) || Math.ceil(alzate(s) / 2))));
/* dopo n alzate si e' arrivati: le pedate sono una in meno. k = quante alzate sotto quel piano */
function pezzi(s) { const n = alzate(s), w = Number(s.w) || 0.9, p = Number(s.ped) || 0.28, g = s.giro === -1 ? -1 : 1, u = [Math.cos(s.ang * rad), Math.sin(s.ang * rad)], v = [-u[1], u[0]], P = (x, y) => som(som(s.p, per(u, x)), per(v, y)), R = (x0, x1, y0, y1) => [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], out = [];
  if (s.tipo === 'ch') { const a = p / (w * 2 / 3), r0 = Math.min(0.06, w / 4); for (let i = 1; i < n; i++) { const da = (i - 1) * a * g, f = i * a * g, q = (r, t) => P(r * Math.cos(t), r * Math.sin(t)), m = (da + f) / 2; out.push({ p: [q(r0, da), q(w, da), q(w, m), q(w, f), q(r0, f)], k: i }); } return out; }
  if (s.tipo === 'dritta' || !TIPI[s.tipo]) { for (let i = 1; i < n; i++) out.push({ p: R((i - 1) * p, i * p, -w / 2, w / 2), k: i }); return out; }
  const n1 = prima(s), X = (n1 - 1) * p, pz = Number(s.poz) || 0, pi = Number(s.pian) || w; for (let i = 1; i < n1; i++) out.push({ p: R((i - 1) * p, i * p, -w / 2, w / 2), k: i });
  if (s.tipo === 'pian') { out.push({ p: R(X, X + pi, -w / 2, w / 2), k: n1, pian: 1 }); for (let i = n1 + 1; i < n; i++) { const x = X + pi + (i - n1 - 1) * p; out.push({ p: R(x, x + p, -w / 2, w / 2), k: i }); } }
  else if (s.tipo === 'L') { out.push({ p: R(X, X + w, -w / 2, w / 2), k: n1, pian: 1 }); for (let i = n1 + 1; i < n; i++) { const y = g * (w / 2 + (i - n1 - 1) * p), z = y + g * p; out.push({ p: R(X, X + w, Math.min(y, z), Math.max(y, z)), k: i }); } }
  else { const c = g * (w + pz), y0 = Math.min(-w / 2, c - w / 2), y1 = Math.max(w / 2, c + w / 2); out.push({ p: R(X, X + pi, y0, y1), k: n1, pian: 1 }); for (let i = n1 + 1; i < n; i++) { const x = X - (i - n1 - 1) * p; out.push({ p: R(x - p, x, c - w / 2, c + w / 2), k: i }); } }
  return out; }
/* la linea di chi sale, dal primo gradino all'arrivo */
function cammino(s) { const n = alzate(s), w = Number(s.w) || 0.9, p = Number(s.ped) || 0.28, g = s.giro === -1 ? -1 : 1, u = [Math.cos(s.ang * rad), Math.sin(s.ang * rad)], v = [-u[1], u[0]], P = (x, y) => som(som(s.p, per(u, x)), per(v, y));
  if (s.tipo === 'ch') { const a = p / (w * 2 / 3), o = []; for (let i = 0; i < n; i++) { const t = i * a * g; o.push(P(w * 0.62 * Math.cos(t), w * 0.62 * Math.sin(t))); } return o; }
  if (s.tipo === 'dritta' || !TIPI[s.tipo]) return [P(0, 0), P((n - 1) * p, 0)]; const n1 = prima(s), X = (n1 - 1) * p, pi = Number(s.pian) || w, m = n - n1 - 1, c = g * (w + (Number(s.poz) || 0));
  return s.tipo === 'pian' ? [P(0, 0), P(X + pi + m * p, 0)] : s.tipo === 'L' ? [P(0, 0), P(X + w / 2, 0), P(X + w / 2, g * (w / 2 + m * p))] : [P(0, 0), P(X + pi / 2, 0), P(X + pi / 2, c), P(X - m * p, c)]; }
const impronta = s => G.unione(pezzi(s).map(z => [z.p])).map(q => [G.pulisci(q[0])]);
/* la stessa scala presa dall'arrivo: per quando il verso di salita e' l'altro */
function inverti(s) { const c = cammino(s), f = c[c.length - 1], q = c[c.length - 2], o = Object.assign({}, s); if (s.tipo === 'ch') { o.giro = s.giro === -1 ? 1 : -1; o.ang = Math.atan2(f[1] - s.p[1], f[0] - s.p[0]) / rad; return o; } o.p = f; o.ang = Math.atan2(q[1] - f[1], q[0] - f[0]) / rad; if (s.tipo !== 'dritta') { o.n1 = alzate(s) - prima(s); if (s.tipo !== 'pian') o.giro = s.giro === -1 ? 1 : -1; } return o; }

/* ---- lettura dal disegno (metri, y verso l'alto) ---- */
/* linee: [{a,b}] → rampe {a: centro della prima linea, u: verso, w, ped, m: quante linee} */
function rampe(linee) { const L = []; linee.forEach(l => { const n = dist(l.a, l.b); if (n < 0.55 || n > 3.2) return; let u = vers(sub(l.b, l.a)); if (u[0] < -1e-6 || (Math.abs(u[0]) <= 1e-6 && u[1] < 0)) u = per(u, -1); L.push({ u, l: n, c: per(som(l.a, l.b), 0.5) }); });
  const fasci = []; L.forEach(l => { const f = fasci.find(f => Math.abs(cross(f.u, l.u)) < 0.015); if (f) f.L.push(l); else fasci.push({ u: l.u, L: [l] }); }); const out = [];
  fasci.forEach(f => { if (f.L.length < 4) return; const n = [-f.u[1], f.u[0]]; let V = f.L.map(l => ({ v: dot(l.c, n), x: dot(l.c, f.u), l: l.l })).sort((a, b) => a.v - b.v); V = V.filter((a, i) => { for (let j = i - 1; j >= 0 && a.v - V[j].v < 0.05; j--) if (Math.abs(V[j].x - a.x) < 0.06 && Math.abs(V[j].l - a.l) < 0.1) return false; return true; });
    const usati = new Set(); V.forEach((a, i) => { if (usati.has(i)) return; let best = null; for (let j = i + 1; j < V.length && V[j].v - a.v < 0.4; j++) { const pd = V[j].v - a.v; if (usati.has(j) || pd < 0.2 || pd > 0.38 || Math.abs(V[j].x - a.x) > 0.07 || Math.abs(V[j].l - a.l) > 0.12) continue; const c = [i, j]; for (;;) { const u = V[c[c.length - 1]], pas = (u.v - a.v) / (c.length - 1); let k = -1; for (let q = c[c.length - 1] + 1; q < V.length && V[q].v - u.v < pas + 0.035; q++) if (!usati.has(q) && Math.abs(V[q].v - u.v - pas) < 0.03 && Math.abs(V[q].x - a.x) < 0.07 && Math.abs(V[q].l - a.l) < 0.12) { k = q; break; } if (k < 0) break; c.push(k); } if (!best || c.length > best.length) best = c; }
      if (!best || best.length < 4 || best.length > 32) return; best.forEach(k => usati.add(k)); const q = best.map(k => V[k]), x = q.reduce((s, z) => s + z.x, 0) / q.length; out.push({ a: som(per(f.u, x), per(n, q[0].v)), u: n, w: med(q.map(z => z.l)), ped: (q[q.length - 1].v - q[0].v) / (q.length - 1), m: q.length }); }); });
  return out; }
/* strisce bianche fra un gradino e l'altro (scansioni): [{p, l, s}] in metri */
function rampaDaStrisce(st) { if (st.length < 3) return null; let a = st[0].p, b = a, m = -1; st.forEach(p => st.forEach(q => { const d = dist(p.p, q.p); if (d > m) { m = d; a = p.p; b = q.p; } })); if (m < 0.4) return null; const u = vers(sub(b, a)), x = st.map(s => dot(sub(s.p, a), u)).sort((p, q) => p - q), pas = med(x.slice(1).map((v, i) => v - x[i]).filter(d => d > 0.12)); if (!(pas > 0.17 && pas < 0.42)) return null; const n = Math.round((x[x.length - 1] - x[0]) / pas) + 1; return { a: sub(a, per(u, pas / 2)), u, w: med(st.map(s => s.l)), ped: pas, m: n + 1 }; }
/* il simbolo della scala nelle scansioni: gradini disegnati a trattini (la parte sopra il taglio) o spezzati dalla
   freccia. im = {d,w,h} col nero a 1, q = riquadro in pixel; torna rampe {a, u, w, ped, m} in pixel·mpp, y verso l'alto */
function simboli(im, mpp, q) { const px = m => m / mpp, out = [], X0 = Math.max(0, Math.floor(q[0])), Y0 = Math.max(0, Math.floor(q[1])), X1 = Math.min(im.w, Math.ceil(q[2])), Y1 = Math.min(im.h, Math.ceil(q[3]));
  for (const gira of [0, 1]) { const w = gira ? Y1 - Y0 : X1 - X0, h = gira ? X1 - X0 : Y1 - Y0; if (w < px(0.6) || h < px(0.7)) continue; const on = gira ? (x, y) => im.d[(Y0 + x) * im.w + X0 + y] : (x, y) => im.d[(Y0 + y) * im.w + X0 + x], tm = Math.max(4, px(0.16)), lm = Math.max(4, px(0.09));
    /* solo i tratti sottili per il lungo: le scritte, le campiture e le linee di traverso restano fuori */
    const m = new Uint8Array(w * h); for (let x = 0; x < w; x++) for (let y = 0; y < h;) { if (!on(x, y)) { y++; continue; } let e = y; while (e < h && on(x, e)) e++; if (e - y <= tm) for (let k = y; k < e; k++) m[k * w + x] = 1; y = e; }
    const T = []; for (let y = 0; y < h; y++) for (let x = 0; x < w;) { if (!m[y * w + x]) { x++; continue; } let e = x; while (e < w && m[y * w + e]) e++; if (e - x >= lm) T.push({ y, a: x, b: e, n: 1 }); x = e; }
    /* le righe di pixel di uno stesso trattino diventano una linea sola */
    const D = []; T.forEach(t => { const o = D.find(o => t.y - o.y1 <= 1 && t.a < o.b && t.b > o.a); if (o) { o.y1 = t.y; o.a = Math.min(o.a, t.a); o.b = Math.max(o.b, t.b); } else D.push({ y0: t.y, y1: t.y, a: t.a, b: t.b }); }); D.forEach(o => { o.y = (o.y0 + o.y1) / 2; }); if (D.length > 1500) continue;
    const dy = Math.max(1.5, px(0.035)), copre = (y, a, b, tol) => { const L = D.filter(o => Math.abs(o.y - y) <= tol && o.b > a && o.a < b); if (!L.length) return null; let n = 0; for (let x = Math.ceil(a); x < b; x++) if (L.some(o => x >= o.a && x < o.b)) n++; return { c: n / (b - a), y: L.reduce((s, o) => s + o.y * (o.b - o.a), 0) / L.reduce((s, o) => s + o.b - o.a, 0), a: Math.min(...L.map(o => o.a)), b: Math.max(...L.map(o => o.b)) }; };
    /* righe: trattini in fila, larghe come una rampa */
    const R = []; D.slice().sort((a, b) => a.a - b.a).forEach(o => { const r = R.find(r => Math.abs(r.y - o.y) <= dy && o.a - r.b <= px(0.75) && o.a >= r.b - 2); if (r) { r.b = Math.max(r.b, o.b); r.n++; } else R.push({ y: o.y, a: o.a, b: o.b, n: 1 }); });
    const S = R.filter(r => r.b - r.a >= px(0.6) && r.b - r.a <= px(2.2)).sort((a, b) => a.y - b.y), presi = [];
    S.forEach((r, i) => S.slice(i + 1).forEach(s => { const pas = s.y - r.y; if (pas < px(0.2) || pas > px(0.42)) return; const a = Math.max(r.a, s.a), b = Math.min(r.b, s.b); if (b - a < px(0.6) || Math.max(r.b - r.a, s.b - s.a) - (b - a) > px(0.35)) return;
      const L = [r.y, s.y]; let st = pas; for (const d of [1, -1]) for (;;) { const da = d > 0 ? L[L.length - 1] : L[0], c = copre(da + d * st, a, b, Math.max(dy, st * 0.16)); if (!c || c.c < 0.35 || L.length > 32) break; if (d > 0) L.push(c.y); else L.unshift(c.y); st = (L[L.length - 1] - L[0]) / (L.length - 1); } if (L.length < 4) return;
      /* fra un gradino e l'altro dev'essere vuoto: le campiture e i pavimenti a righe fitte non sono scale */
      let pieni = 0; L.slice(1).forEach((y, k) => { const c = copre((y + L[k]) / 2, a, b, st * 0.22); if (c && c.c > 0.3) pieni++; }); if (pieni) return; presi.push({ a, b, L, st }); }));
    presi.sort((x, y) => y.L.length - x.L.length || (y.b - y.a) - (x.b - x.a)).forEach(z => { const Q = [z.a, z.L[0], z.b, z.L[z.L.length - 1]]; if (out.some(o => o.gira === gira && o.Q[0] < Q[2] && o.Q[2] > Q[0] && o.Q[1] <= Q[3] && o.Q[3] >= Q[1])) return; const xm = (z.a + z.b) / 2, P = gira ? [X0 + Q[3], Y0 + xm] : [X0 + xm, Y0 + Q[3]]; out.push({ gira, Q, a: [P[0] * mpp, -P[1] * mpp], u: gira ? [-1, 0] : [0, 1], w: Math.round((z.b - z.a) * mpp * 100) / 100, ped: z.st * mpp, m: z.L.length }); }); }
  return out; }
/* da che parte si sale: quella dove la scala, con tutti i suoi gradini, non finisce dentro i muri ne' fuori dalla pianta */
function versoGiusto(s, n, muri, riq) { const con = o => Object.assign({}, o, { n }), voto = o => { const I = impronta(con(o)), r = G.riq(I[0][0]), A = G.areaMulti(I), dentro = Math.max(0, Math.min(r[2], riq[2]) - Math.max(r[0], riq[0])) * Math.max(0, Math.min(r[3], riq[3]) - Math.max(r[1], riq[1])) / Math.max(0.01, (r[2] - r[0]) * (r[3] - r[1])); return (muri.length ? G.areaMulti(G.intersezione(I.map(q => [G.anello(q[0])]), muri)) : 0) * 2 + (1 - dentro) * A; }, g = inverti(s); return voto(g) < voto(s) - 0.02 ? g : s; }
/* due rampe affiancate = scala a U, ad angolo = a L, in fila = con pianerottolo */
function componi(R) { const fine = r => som(r.a, per(r.u, (r.m - 1) * r.ped)), gira = r => ({ a: fine(r), u: per(r.u, -1), w: r.w, ped: r.ped, m: r.m }), via = new Set(), out = [], ang = u => Math.round(Math.atan2(u[1], u[0]) / rad * 100) / 100, t = v => Math.round(v * 1000) / 1000, base = (a, n, o) => Object.assign({ p: a.a.map(t), ang: ang(a.u), w: t(a.w), ped: t(a.ped), n, giro: 1, cont: n, dubbio: true }, o);
  R.forEach((r, i) => { if (via.has(i)) return; let best = null; R.forEach((q, j) => { if (j === i || via.has(j) || Math.abs(q.ped - r.ped) > 0.04 || Math.abs(q.w - r.w) > 0.3) return;
      [r, gira(r)].forEach(A => [q, gira(q)].forEach(B => { const e = fine(A), n = [-A.u[1], A.u[0]], c = dot(A.u, B.u), prova = (d, o) => { if (d < 0.3 && (!best || d < best.d)) best = Object.assign({ d, j, A, B }, o); };
        if (c < -0.98) { const v = sub(B.a, e), D = Math.abs(dot(v, n)), w = (A.w + B.w) / 2; if (D > w * 0.93 && D < w + 0.9) prova(Math.abs(dot(v, A.u)) + (A.u[0] + A.u[1] < 0 ? 0.001 : 0), { tipo: 'U', giro: dot(v, n) > 0 ? 1 : -1, poz: t(Math.max(0, D - w)) }); }
        else if (c > 0.98) { const v = sub(B.a, e), x = dot(v, A.u); if (x > 0.6 && x < 3) prova(Math.abs(dot(v, n)) + (A.u[0] + A.u[1] < 0 ? 0.001 : 0), { tipo: 'pian', pian: t(x) }); }
        else if (Math.abs(c) < 0.1) { const S = som(som(e, per(A.u, A.w / 2)), per(B.u, A.w / 2)); prova(dist(S, B.a), { tipo: 'L', giro: cross(A.u, B.u) > 0 ? 1 : -1 }); } })); });
    if (best) { via.add(i); via.add(best.j); const { A, B, d, j, ...o } = best; out.push(base(A, A.m + B.m, Object.assign({ n1: A.m }, o))); } });
  R.forEach((r, i) => { if (!via.has(i)) out.push(base(r, r.m, { tipo: 'dritta' })); }); return out; }
return { TIPI, pezzi, cammino, impronta, inverti, alzate, prima, rampe, rampaDaStrisce, simboli, versoGiusto, componi };
});
