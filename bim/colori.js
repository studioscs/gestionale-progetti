/* I COLORI DEI DISEGNI (solo conti). M.sti (puo' mancare) = { t: {…}, d: { chiave del disegno: {…} } }:
   t vale per tutti i disegni, d per uno solo e vince. Dentro: muri = riempimento dei muri, e per gli altri
   strati un colore di linea o di riempimento. Cambia solo il colore dei segni gia' fatti: ne' forme, ne' misure.
   Nel raffronto il giallo e il rosso di demolito e nuovo restano sempre. */
(function (radice, fab) { if (typeof module === 'object' && module.exports) module.exports = fab(require('./disegna.js')); else radice.BIM_COL = fab(radice.BIM_DIS); })(this, function (DI) {
'use strict';
const L = DI.L, MURI = [['#000000', 'Nero'], ['#b9b9b9', 'Grigio'], ['#c62828', 'Rosso']];
/* chiave, nome, strati, che cosa si colora: f = riempimento, s = linea */
const PARTI = [['muri', 'Muri', [L.muri], 'f'], ['pil', 'Pilastri', [L.muri], 'f'], ['solai', 'Solai (sezioni)', [L.solai], 'f'], ['tetto', 'Copertura', [L.tetto], 'f'], ['inf', 'Porte e finestre', [L.infissi], 's'], ['scale', 'Scale', [L.scale], 's'], ['quote', 'Quote', [L.quote], 's'], ['testi', 'Nomi dei locali e scritte', [L.locali, L.testi], 's'], ['arredi', 'Arredi', [L.arredi], 's'], ['vista', 'Balconi e linee in vista', [L.vista], 's']];
/* i riempimenti che il disegno automatico da' a muri e pilastri tagliati */
const MURO = ['#b9b9b9'], PIL = ['#555', '#555555'];
const stile = (M, b) => { const S = M.sti || {}; return Object.assign({}, S.t, (S.d || {})[b]); };
function applica(D, S, tipo) { if (!S || !Object.keys(S).length) return D; const di = {}; PARTI.forEach(([k, , str, c]) => { if (!S[k] || k === 'pil') return; str.forEach(l => { di[l] = { k, c, v: S[k] }; }); }); return D.map(d => { if (d.l === L.muri && d.t === 'p') { if (tipo === 'prospetto') return d; const v = PIL.includes(d.f) ? S.pil || (S.muri && S.muri !== MURO[0] ? S.muri : null) : MURO.includes(d.f) ? S.muri : null; return v ? Object.assign({}, d, { f: v }) : d; } const r = di[d.l]; if (!r || r.k === 'muri') return d; if (r.c === 'f') return d.t === 'p' && d.f && d.f !== 'none' ? Object.assign({}, d, { f: r.v }) : d; if (d.t === 'p') return Object.assign({}, d, { u: 1 }, d.s ? { s: r.v } : {}, d.f && d.f === d.s ? { f: r.v } : {}); return Object.assign({}, d, { u: 1 }, d.t === 'a' ? { col: r.v } : { c: r.v }); }); }
/* cambia il colore di una parte: b = solo quel disegno, senza b = tutti (e i disegni che ne avevano uno loro tornano uguali) */
function dai(M, k, v, b) { const S = M.sti = M.sti || {}; if (b) { S.d = S.d || {}; const d = S.d[b] = S.d[b] || {}; if (v) d[k] = v; else delete d[k]; if (!Object.keys(d).length) delete S.d[b]; if (!Object.keys(S.d).length) delete S.d; } else { S.t = S.t || {}; if (v) S.t[k] = v; else delete S.t[k]; if (!Object.keys(S.t).length) delete S.t; Object.keys(S.d || {}).forEach(x => { delete S.d[x][k]; if (!Object.keys(S.d[x]).length) delete S.d[x]; }); if (S.d && !Object.keys(S.d).length) delete S.d; } if (!Object.keys(S).length) delete M.sti; }
/* la tavolozza: colori da disegno, poi quelli usati per ultimi */
const TAVOLA = ['#000000', '#555555', '#8f8f8f', '#b9b9b9', '#e6e6e6', '#ffffff', '#c62828', '#e57373', '#e65100', '#f7b267', '#8a5a2b', '#d9b99b', '#f9c80e', '#f7ecc6', '#2e7d32', '#a5d6a7', '#00838f', '#1f5fa8', '#90caf9', '#6a1b9a'];
/* il colore dei CAD piu' vicino (il DXF ha 255 colori numerati) */
const FISSI = { 1: [255, 0, 0], 2: [255, 255, 0], 3: [0, 255, 0], 4: [0, 255, 255], 5: [0, 0, 255], 6: [255, 0, 255], 7: [0, 0, 0], 8: [128, 128, 128], 9: [192, 192, 192], 251: [80, 80, 80], 252: [105, 105, 105], 253: [130, 130, 130], 254: [190, 190, 190] };
for (let i = 10; i < 250; i++) { const h = Math.floor(i / 10 - 1) * 15 / 60, v = [1, 0.65, 0.5, 0.3, 0.15][(i % 10) >> 1] * 255, s = i % 2 ? 0.5 : 1, f = n => { const k = (n + h) % 6; return Math.round(v - v * s * Math.max(0, Math.min(k, 4 - k, 1))); }; FISSI[i] = [f(5), f(3), f(1)]; }
function aci(c) { let h = String(c || '').replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); if (!/^[0-9a-f]{6}$/i.test(h)) return null; const n = parseInt(h, 16), q = [n >> 16, n >> 8 & 255, n & 255]; let b = 7, d = Infinity; Object.entries(FISSI).forEach(([k, r]) => { const e = r.reduce((a, x, i) => a + (x - q[i]) * (x - q[i]), 0); if (e < d) { d = e; b = Number(k); } }); return b; }
return { MURI, PARTI, TAVOLA, stile, applica, dai, aci };
});
