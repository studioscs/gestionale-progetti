/* RITOCCHI AI DISEGNI AUTOMATICI: togliere, spostare o cambiare quello che esce dal modello. Solo conti.
   M.rit[chiave del disegno] = [{id, g: impronta, o: posto fra quelli uguali, via | dv, x, h, c, w, f, pt: {punto: [dx, dy]}}]; puo' mancare.
   Il disegno resta quello del modello: il ritocco si riattacca al pezzo riconoscendolo. Se il pezzo e' cambiato non si applica,
   cosi' una correzione vecchia non nasconde mai una misura nuova. */
(function (radice, fab) { if (typeof module === 'object' && module.exports) module.exports = fab(require('./geometria.js'), require('./disegna.js')); else radice.BIM_RIT = fab(radice.BIM_GEO, radice.BIM_DIS); })(this, function (G, DI) {
'use strict';
const { som, sub, dist } = G, L = DI.L, r2 = v => Math.round(v * 200) / 200 + 0, P = p => r2(p[0]) + ',' + r2(p[1]);
/* queste stanno a una distanza che dipende dalla scala: si riconoscono dal testo e dal posto, non dalle misure */
const CARTA = new Set([L.quote, L.locali, L.testi, L.assi, L.note, L.foto]);
const punti = d => d.t === 'p' ? [].concat(...d.r) : d.t === 'm' ? [].concat(...d.s) : d.t === 'l' ? [d.a, d.b] : d.t === 'a' ? [d.c] : [d.p];
const impronta = d => d.t + '|' + d.l + '|' + (d.t === 't' ? d.x + '|' : '') + (d.t === 'a' ? r2(d.r) + '|' : '') + (punti(d).length > 40 ? G.riq(punti(d)).map(r2).join() + '|' + punti(d).length : punti(d).map(P).join(' '));
const gruppo = d => d.t + '|' + d.l + '|' + (d.t === 't' ? d.x : '');
/* ogni segno con la sua impronta e il suo numero d'ordine fra quelli dello stesso tipo */
function segna(D) { const n = {}, tot = {}; D.forEach(d => { const k = gruppo(d); tot[k] = (tot[k] || 0) + 1; }); return D.map(d => { const k = gruppo(d); n[k] = (n[k] || 0) + 1; return { g: impronta(d), o: k + '|' + n[k] + '/' + tot[k] }; }); }
function trova(D, R, F) { F = F || segna(D); const m = new Map(), per = {}; F.forEach((f, i) => { (per[f.g] = per[f.g] || []).push(i); }); R.forEach(r => { let i = (per[r.g] || []).find(i => !m.has(i) && F[i].o === r.o); if (i === undefined) i = (per[r.g] || []).find(i => !m.has(i)); if (i === undefined && CARTA.has(r.o.split('|')[1])) { i = F.findIndex((f, j) => f.o === r.o && !m.has(j)); if (i < 0) i = undefined; } if (i !== undefined) m.set(i, r); }); return m; }
function cambia(d, r) { const v = r.dv || [0, 0], q = Object.assign({}, d); let n = 0; const mu = p => { const x = r.pt && r.pt[n]; n++; return som(som(p, v), x || [0, 0]); };
  if (d.t === 'p') q.r = d.r.map(a => a.map(mu)); else if (d.t === 'm') q.s = d.s.map(a => a.map(mu)); else if (d.t === 'l') { q.a = mu(d.a); q.b = mu(d.b); } else if (d.t === 'a') q.c = mu(d.c); else { q.p = mu(d.p); if (r.x !== undefined) q.x = r.x; if (r.h) q.h = r.h; }
  if (r.c) { if (d.t === 'p') q.s = r.c; else if (d.t === 'a') q.col = r.c; else q.c = r.c; } if (r.w) { if (d.t === 'p' && !q.s) q.s = '#000'; if (d.t !== 't') q.w = r.w; } if (r.f && d.t === 'p') q.f = r.f === 'no' ? null : r.f; return q; }
function applica(D, R) { if (!R || !R.length) return D; const m = trova(D, R); if (!m.size) return D; const out = []; D.forEach((d, i) => { const r = m.get(i); if (!r) out.push(d); else if (!r.via) out.push(cambia(d, r)); }); return out; }
/* quello che si vede davvero, col suo numero nel disegno di partenza */
function visti(D, R) { const m = trova(D, R || []); return D.map((d, i) => { const r = m.get(i); return { i, r, d: r && !r.via ? cambia(d, r) : d }; }).filter(x => !(x.r && x.r.via)); }
/* quelli che non trovano piu' il loro pezzo in nessuno dei disegni dati (uno per stato) */
const persi = (DD, R) => { const ok = new Set(); DD.forEach(D => trova(D, R).forEach(r => ok.add(r))); return R.filter(r => !ok.has(r)); };
/* il segno piu' vicino a q entro rag: prima i testi, poi le linee, poi l'interno delle campiture */
function sotto(D, q, rag, k) { let b = null; const prova = (i, v) => { if (!b || v < b.v) b = { i, v }; }; D.forEach((d, i) => { if (d.t === 't') { const w = Math.max(1, String(d.x).length) * d.h * k * 0.3 + rag * 0.3, h = d.h * k * 0.6 + rag * 0.3, a = -(d.ang || 0) * Math.PI / 180, z = sub(q, d.p), x = z[0] * Math.cos(a) - z[1] * Math.sin(a) - (d.al === 'l' ? w : d.al === 'r' ? -w : 0), y = z[0] * Math.sin(a) + z[1] * Math.cos(a) - (d.base ? h * 0.5 : 0); if (Math.abs(x) < w && Math.abs(y) < h) prova(i, -1); return; }
    const S = d.t === 'l' ? [[d.a, d.b]] : d.t === 'm' ? d.s : d.t === 'p' ? [].concat(...d.r.map(r => r.map((p, j) => [p, r[(j + 1) % r.length]]))) : null; if (d.t === 'a') { const e = Math.abs(dist(q, d.c) - d.r); if (e < rag) prova(i, e / rag); return; } if (d.t !== 'p' || d.s) S.forEach(s => { const e = G.distSeg(q, s[0], s[1]); if (e < rag) prova(i, e / rag - i * 1e-6); }); if (d.t === 'p' && d.f && G.dentroPoli(q, d.r)) prova(i, 2 + Math.min(1, G.area(d.r[0]) * 1e-4) - i * 1e-6); }); return b ? b.i : -1; }
return { visti, segna, applica, persi, sotto, punti, trova, cambia };
});
