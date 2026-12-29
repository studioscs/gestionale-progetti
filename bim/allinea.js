/* ASSI, FILI E GRIGLIA
   Le linee a cui ci si allinea disegnando a mano: l'asse e i due fili di ogni muro e
   pilastro, gli assi fissi messi da una persona, la griglia. Qui solo i conti: dato un
   punto dice dove si aggancia e a quali linee, cosi' si possono far vedere. */
(function (radice, fab) { if (typeof module === 'object' && module.exports) module.exports = fab(require('./geometria.js')); else radice.BIM_ALL = fab(radice.BIM_GEO); })(this, function (G) {
'use strict';
const { sub, som, per, dot, cross, dist, vers } = G, norm = u => [-u[1], u[0]];
/* un pilastro di quattro lati: centro, verso del lato lungo e mezze misure */
function lati(poli) { const r = G.aper(poli); let u = [1, 0], l = 0; r.forEach((a, i) => { const b = r[(i + 1) % r.length], d = dist(a, b); if (d > l + 1e-6) { l = d; u = vers(sub(b, a)); } }); const n = norm(u), e = v => { const t = r.map(q => dot(q, v)); return [Math.min(...t), Math.max(...t)]; }, x = e(u), y = e(n); return { c: som(per(u, (x[0] + x[1]) / 2), per(n, (y[0] + y[1]) / 2)), u, n, a: (x[1] - x[0]) / 2, b: (y[1] - y[0]) / 2 }; }
/* le linee di un muro o di un pilastro: {p, u, l (mezza lunghezza dell'elemento), n (nome), k: asse|filo} */
function delMuro(m) { const u = vers(sub(m.b, m.a)), n = norm(u), c = per(som(m.a, m.b), 0.5), l = dist(m.a, m.b) / 2, L = [{ p: c, u, l, k: 'asse', n: 'asse del muro', id: m.id }]; if (!m.virt) [1, -1].forEach(v => L.push({ p: som(c, per(n, v * m.s / 2)), u, l, k: 'filo', n: 'filo del muro', id: m.id })); return L; }
function delPilastro(c) { const q = lati(c.p), L = []; [[q.u, q.n, q.a, q.b], [q.n, q.u, q.b, q.a]].forEach(([u, n, l, h]) => { L.push({ p: q.c, u, l, k: 'asse', n: 'asse del pilastro', id: c.id }); [1, -1].forEach(v => L.push({ p: som(q.c, per(n, v * h)), u, l, k: 'filo', n: 'filo del pilastro', id: c.id })); }); return L; }
/* tutte le linee di un piano. o: {assi, fili, senza: id da non guardare, aperture: true} */
function linee(p, o) { const L = []; p.muri.forEach(m => { if (m.id !== o.senza && dist(m.a, m.b) > 0.01) L.push(...delMuro(m)); }); p.pilastri.forEach(c => { if (c.id !== o.senza && c.tipo !== 'raccordo') L.push(...delPilastro(c)); });
  if (o.aperture) p.aperture.forEach(a => { const m = p.muri.find(x => x.id === a.muro); if (!m || a.id === o.senza || a.tipo === 'nicchia') return; const u = vers(sub(m.b, m.a)); L.push({ p: som(m.a, per(u, a.pos)), u: norm(u), l: m.s / 2, k: 'asse', n: 'asse dell’apertura', id: a.id }); });
  return L.filter(x => x.k === 'asse' ? o.assi : o.fili).concat((p.assi || []).map(a => ({ p: per(som(a.a, a.b), 0.5), u: vers(sub(a.b, a.a)), l: dist(a.a, a.b) / 2, k: 'fisso', n: 'asse', id: a.id }))); }
/* il verso dei muri: quello del piu' lungo */
function verso(p) { let u = [1, 0], l = 0; p.muri.forEach(m => { const d = dist(m.a, m.b); if (!m.virt && d > l) { l = d; u = vers(sub(m.b, m.a)); } }); return u; }
/* la griglia {o, b, passo}: le due linee piu' vicine a un punto */
function vicine(gr, q) { if (!gr) return []; const u = vers(sub(gr.b, gr.o)), n = norm(u), v = sub(q, gr.o), S = gr.passo; return [[u, n], [n, u]].map(([a, b]) => ({ p: som(gr.o, per(b, Math.round(dot(v, b) / S) * S)), u: a, l: 0, k: 'griglia', n: 'griglia' })); }
/* di quello che si mette, il centro va sugli assi e i lati sui fili; un asse fisso vale per tutti e due */
const dove = (l, h) => !h ? [0] : l.k === 'asse' ? [0] : l.k === 'filo' ? [h, -h] : [0, h, -h];
/* aggancia un punto a una linea, o all'incrocio di due. mezzo(n) = mezza larghezza di quello che si
   sta mettendo, in quella direzione: si allinea al centro oppure di lato. r = raggio */
function scatto(q, L, r, o) { o = o || {}; const C = [], prova = (l, peso, rr) => { const n = norm(l.u), d0 = dot(sub(l.p, q), n), h = o.mezzo && !peso ? o.mezzo(n) : 0; dove(l, h).forEach(x => { const d = d0 + x; if (Math.abs(d) <= rr) C.push({ l, n, d, x, peso }); }); };
  L.forEach(l => prova(l, 0, r)); vicine(o.griglia, q).forEach(l => prova(l, 1, o.griglia.passo / 2 + 1e-6)); C.sort((a, b) => a.peso - b.peso || Math.abs(a.d) - Math.abs(b.d)); if (!C.length) return { q, g: [] };
  const a = C[0], uno = som(q, per(a.n, a.d)); let due = null; for (const b of C) { const k = cross(a.n, b.n); if (Math.abs(k) < 0.5) continue; const m = [(a.d * b.n[1] - b.d * a.n[1]) / k, (b.d * a.n[0] - a.d * b.n[0]) / k]; if (!b.peso && G.lung(m) > 2.5 * r) continue; due = { q: som(q, m), b }; break; }
  const seg = (c, z) => Object.assign({ verso: som(z, per(c.n, -c.x)) }, c.l); return due ? { q: due.q, g: [seg(a, due.q), seg(due.b, due.q)] } : { q: uno, g: [seg(a, uno)] }; }
/* lungo una direzione gia' scelta (da + u*x): il primo incrocio vicino. mezzo: come sopra, ma lungo u */
function raggio(da, u, x, L, r, o) { o = o || {}; let best = null; const prova = (l, rr, mm) => { const k = cross(u, l.u); if (Math.abs(k) < 0.3) return false; const t = cross(sub(l.p, da), l.u) / k; mm.forEach(h => { const d = Math.abs(t + h - x); if (d <= rr && (!best || d < best.d - 1e-9)) best = { d, x: t + h, g: [Object.assign({ verso: som(da, per(u, t)) }, l)] }; }); };
  L.forEach(l => prova(l, r, dove(l, o.mezzo))); if (!best && o.griglia) vicine(o.griglia, som(da, per(u, x))).forEach(l => prova(l, o.griglia.passo / 2 + 1e-6, [0])); return best || { x, g: [] }; }
/* spostando un muro di traverso: quanto, perche' l'asse o un filo cada su una linea parallela */
function traverso(m, d, L, r, gr) { const u = vers(sub(m.b, m.a)), n = norm(u), c = per(som(m.a, m.b), 0.5), h = m.virt ? 0 : m.s / 2; let best = null; const prova = (l, rr, mm) => { if (Math.abs(cross(u, l.u)) > 0.02) return; const t = dot(sub(l.p, c), n); mm.forEach(x => { const e = Math.abs(t + x - d); if (e <= rr && (!best || e < best.e - 1e-9)) best = { e, d: t + x, g: [Object.assign({ verso: som(c, per(n, t)) }, l)] }; }); };
  L.forEach(l => prova(l, r, dove(l, h))); if (!best && gr) vicine(gr, som(c, per(n, d))).forEach(l => prova(l, gr.passo / 2 + 1e-6, [0])); return best || { d, g: [] }; }
/* muri disegnati sul filo: f = 1 il filo di sinistra di chi disegna, -1 quello di destra. L'asse va dall'altra
   parte di mezzo spessore; allo spigolo i due assi si incontrano */
const spostato = (a, b, s, f) => { const d = per(norm(vers(sub(b, a))), -f * s / 2); return [som(a, d), som(b, d)]; };
function spigolo(prima, dopo) { const u = vers(sub(prima.b, prima.a)), v = vers(sub(dopo.b, dopo.a)); if (Math.abs(cross(u, v)) < 0.15) return null; return G.incrocio(prima.a, u, dopo.a, v); }
/* la griglia messa su un elemento: al centro, o a filo (ogni volta il filo dopo) */
function grigliaSu(m, c, filo, ora) { const arr = q => q.map(v => Math.round(v * 1e4) / 1e4), P = []; if (m) { const u = vers(sub(m.b, m.a)), n = norm(u); (filo ? [1, -1] : [0]).forEach(v => { const o = som(m.a, per(n, v * m.s / 2)); P.push({ o: arr(o), b: arr(som(o, u)) }); }); } else { const q = lati(c.p); (filo ? [[-1, -1], [1, -1], [1, 1], [-1, 1]] : [[0, 0]]).forEach(([x, y]) => { const o = som(q.c, som(per(q.u, x * q.a), per(q.n, y * q.b))); P.push({ o: arr(o), b: arr(som(o, q.u)) }); }); } const i = ora ? P.findIndex(x => dist(x.o, ora.o) < 0.002) : -1; return P[(i + 1) % P.length]; }
return { lati, delMuro, delPilastro, linee, verso, vicine, scatto, raggio, traverso, spostato, spigolo, grigliaSu };
});
