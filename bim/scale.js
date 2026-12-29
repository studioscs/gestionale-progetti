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
/* due rampe affiancate = scala a U, ad angolo = a L, in fila = con pianerottolo */
function componi(R) { const fine = r => som(r.a, per(r.u, (r.m - 1) * r.ped)), gira = r => ({ a: fine(r), u: per(r.u, -1), w: r.w, ped: r.ped, m: r.m }), via = new Set(), out = [], ang = u => Math.round(Math.atan2(u[1], u[0]) / rad * 100) / 100, t = v => Math.round(v * 1000) / 1000, base = (a, n, o) => Object.assign({ p: a.a.map(t), ang: ang(a.u), w: t(a.w), ped: t(a.ped), n, giro: 1, cont: n, dubbio: true }, o);
  R.forEach((r, i) => { if (via.has(i)) return; let best = null; R.forEach((q, j) => { if (j === i || via.has(j) || Math.abs(q.ped - r.ped) > 0.04 || Math.abs(q.w - r.w) > 0.3) return;
      [r, gira(r)].forEach(A => [q, gira(q)].forEach(B => { const e = fine(A), n = [-A.u[1], A.u[0]], c = dot(A.u, B.u), prova = (d, o) => { if (d < 0.3 && (!best || d < best.d)) best = Object.assign({ d, j, A, B }, o); };
        if (c < -0.98) { const v = sub(B.a, e), D = Math.abs(dot(v, n)), w = (A.w + B.w) / 2; if (D > w * 0.93 && D < w + 0.9) prova(Math.abs(dot(v, A.u)) + (A.u[0] + A.u[1] < 0 ? 0.001 : 0), { tipo: 'U', giro: dot(v, n) > 0 ? 1 : -1, poz: t(Math.max(0, D - w)) }); }
        else if (c > 0.98) { const v = sub(B.a, e), x = dot(v, A.u); if (x > 0.6 && x < 3) prova(Math.abs(dot(v, n)) + (A.u[0] + A.u[1] < 0 ? 0.001 : 0), { tipo: 'pian', pian: t(x) }); }
        else if (Math.abs(c) < 0.1) { const S = som(som(e, per(A.u, A.w / 2)), per(B.u, A.w / 2)); prova(dist(S, B.a), { tipo: 'L', giro: cross(A.u, B.u) > 0 ? 1 : -1 }); } })); });
    if (best) { via.add(i); via.add(best.j); const { A, B, d, j, ...o } = best; out.push(base(A, A.m + B.m, Object.assign({ n1: A.m }, o))); } });
  R.forEach((r, i) => { if (!via.has(i)) out.push(base(r, r.m, { tipo: 'dritta' })); }); return out; }
return { TIPI, pezzi, cammino, impronta, inverti, alzate, prima, rampe, rampaDaStrisce, componi };
});
