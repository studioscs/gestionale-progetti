/* ALTEZZE DIVERSE NELLO STESSO PIANO: quale scritta «H=…» vale per quale locale.
   Solo conti, niente schermate. Se il locale non si chiude (muri tratteggiati, linee
   interrotte) la zona si cerca sul disegno, allargandosi dalla scritta fino alle linee. */
(function (f) { if (typeof module === 'object') module.exports = f(require('./geometria.js'), require('./modello.js'), require('./raster.js'), require('./aperte.js')); else window.BIM_ALT = f(window.BIM_GEO, window.BIM_MOD, window.BIM_RAS, window.BIM_APE); })(function (G, MD, RAS, APE) {
'use strict';
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
/* scritte {t, p, w, h}: l'altezza, dove sta e quanto e' grande la scritta (metri) */
const leggi = T => (T || []).map(x => { const h = APE.altezze([x])[0]; return h ? { v: r2(h.v), k: h.k, p: x.p, w: x.w || 0, h: x.h || 0 } : null; }).filter(Boolean)
  /* la stessa scritta letta due volte (dritta e girata) */ .filter((a, i, L) => !L.slice(0, i).some(b => G.dist(a.p, b.p) < 0.6 && (Math.abs(a.v - b.v) < 0.005 || b.w)));
/* il disegno senza scritte: restano muri, linee e trattini, che sono sottili e lunghi */
function pulito(b, mpp) { const px = m => m / mpp, c = RAS.componenti(b.d, b.w, b.h, 1), via = new Uint8Array(c.c.length); c.c.forEach((o, i) => { if (!o) return; const l = o.x1 - o.x0 + 1, h = o.y1 - o.y0 + 1, M = Math.max(l, h), m = Math.min(l, h); if (M < px(0.75) && !(m <= Math.max(3, px(0.06)) && M > m * 2.2)) via[i] = 1; }); const d = new Uint8Array(b.d); for (let i = 0; i < d.length; i++) if (d[i] && via[c.lab[i]]) d[i] = 0; return { d, w: b.w, h: b.h }; }
/* il rettangolo attorno a un punto (pixel), fino alle linee; lim = dove finisce la pianta. null = non si chiude */
function riquadro(P, da, lim, mpp) { const { d, w, h } = P, q = da.map(Math.round), fermo = [0, 0, 0, 0], K = 2, nero = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[y * w + x];
  /* quanta parte del lato e' disegnata: una linea piena o tratteggiata, anche storta di un paio di pixel */
  const pieno = s => { const v = s % 2 === 0, a = v ? q[1] : q[0], b = v ? q[3] : q[2], c = q[s], verso = s < 2 ? -1 : 1; let n = 0; for (let t = a; t <= b; t++) { for (let j = 0; j <= K; j++) if (v ? nero(c + verso * j, t) : nero(t, c + verso * j)) { n++; break; } } return n / Math.max(1, b - a + 1); };
  const tetto = Math.max(w, h) * 2; let orlo = 0; for (let giro = 0; giro < tetto; giro++) { let mosso = false; for (let s = 0; s < 4; s++) { if (fermo[s] === 2) continue; if (pieno(s) > 0.42) { fermo[s] = 1; continue; } fermo[s] = 0; const n = q[s] + (s < 2 ? -1 : 1); if (s < 2 ? n <= lim[s] : n >= lim[s]) { fermo[s] = 2; orlo++; continue; } q[s] = n; mosso = true; } if (!mosso) break; }
  const L = (q[2] - q[0]) * mpp, H = (q[3] - q[1]) * mpp; return orlo > 1 || Math.min(L, H) < 0.5 || L * H < 0.8 ? null : { q, orlo }; }
/* p = il piano riconosciuto, A = altezze lette; cerca(a) = il contorno trovato sul disegno, o null.
   Torna le zone: { h, i } un locale intero, { h, p } un contorno, { h: null, i } un locale senza altezza scritta */
function zone(p, A, cerca) { const g = MD.geo(p), out = [], usate = new Set(), buone = A.filter(a => !a.k);
  g.locali.forEach((l, i) => { const qui = buone.filter(a => G.dentroPoli(a.p, l.poli)), v = [...new Set(qui.map(a => a.v))]; if (A.some(a => a.k && G.dentroPoli(a.p, l.poli))) { qui.forEach(a => usate.add(a)); return; } if (v.length === 1) { qui.forEach(a => usate.add(a)); out.push({ h: v[0], i, letta: true }); } else if (!v.length) out.push({ h: null, i }); else { const Z = qui.map(a => ({ a, c: cerca && cerca(a) })); if (Z.every(z => z.c)) Z.forEach(z => { usate.add(z.a); out.push({ h: z.a.v, p: z.c.p, letta: true, dub: true }); }); else { /* non si separano: vale la piu' bassa, da controllare */ qui.forEach(a => usate.add(a)); out.push({ h: Math.min(...v), i, letta: true, dub: true }); } } });
  buone.filter(a => !usate.has(a)).forEach(a => { const c = cerca && cerca(a); if (!c) { out.push({ h: a.v, persa: true, x: a.p[0], y: a.p[1] }); return; } if (!out.some(z => z.p && G.dentro(a.p, z.p) && z.h === a.v)) out.push({ h: a.v, p: c.p, letta: true, dub: c.orlo > 0 }); });
  return out; }
/* una zona segnata a mano che copre quasi tutto un locale e' quel locale */
function qualeLocale(p, r) { const g = MD.geo(p), A = G.area(r); let b = null; g.locali.forEach((l, i) => { const x = G.areaMulti(G.intersezione([[G.anello(r)]], [l.poli.map(G.anello)])); if (x > l.area * 0.8 && x > A * 0.55 && (!b || x > b.x)) b = { i, x }; }); return b ? b.i : null; }
/* le mette sul piano: p.h diventa la piu' alta, gli altri solai scendono. base = quella dove non c'e' scritto altro */
function applica(p, Z, base) { const L = Z.filter(z => z.h && !z.persa), g = MD.geo(p); p.h = r3(Math.max(base || 0, ...L.map(z => z.h)) || p.h); const sol = L.filter(z => p.h - z.h > 0.004 || z.p), libere = Z.filter(z => !z.h && z.i !== undefined && base && p.h - base > 0.004).map(z => ({ i: z.i, h: base })); const S = sol.concat(libere).map(z => { const o = { id: MD.nid('z'), h: r3(z.h) }; if (z.p) o.p = z.p.map(q => q.map(r3)); else { const l = g.locali[z.i]; if (!l) return null; const c = MD.dentroP(l); o.x = c[0]; o.y = c[1]; } return o; }).filter(Boolean); if (S.length) p.sol = S; else delete p.sol; return p; }
return { leggi, pulito, riquadro, zone, qualeLocale, applica }; });
