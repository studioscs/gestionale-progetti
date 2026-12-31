/* MURI UNO SOPRA L'ALTRO: solo conti
   Un muro del piano di sopra si mette in linea con quello che ha sotto (o viceversa): sul filo
   esterno, sul filo interno o sull'asse. Si sposta solo di traverso: lunghezze, spessori e
   aperture restano, e gli angoli si richiudono da soli. */
(function (radice, fab) { if (typeof module === 'object' && module.exports) module.exports = fab(require('./geometria.js'), require('./modello.js')); else radice.BIM_PIL = fab(radice.BIM_GEO, radice.BIM_MOD); })(this, function (G, MD) {
'use strict';
const { sub, som, per, dot, cross, dist } = G, r4 = v => Math.round(v * 10000) / 10000;
const MODI = { est: 'filo esterno', int: 'filo interno', asse: 'asse centrale' };
/* il verso che va fuori: dal contorno dell'edificio, e per i muri interni dal centro verso l'esterno */
function fuori(g, x) { const { n } = x.asse, c = per(som(x.m.a, x.m.b), 0.5), dentro = k => G.dentroMulti(som(c, per(n, k * (x.m.s / 2 + 0.08))), g.sagoma); if (x.esterno && g.sagoma.length) { const a = dentro(1), b = dentro(-1); if (a !== b) return a ? per(n, -1) : n; } const P = [].concat(...g.M.filter(y => !y.m.virt).map(y => [y.m.a, y.m.b])), q = G.riq(P), k = dot(sub(c, [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2]), n); return k < 0 ? per(n, -1) : n; }
/* il muro dell'altro piano che gli sta sotto o sopra: parallelo, vicino, e per un buon tratto uno sull'altro */
function compagno(x, g2, tol) { const { u, n, l } = x.asse; let b = null; g2.M.forEach(y => { if (y.m.virt || Math.abs(cross(u, y.asse.u)) > 0.035) return; const d = Math.abs(dot(sub(per(som(y.m.a, y.m.b), 0.5), x.m.a), n)); if (d > tol + Math.abs(x.m.s - y.m.s) / 2) return; const t = [y.m.a, y.m.b].map(q => dot(sub(q, x.m.a), u)), so = Math.min(l, Math.max(...t)) - Math.max(0, Math.min(...t)); if (so < 0.3 * Math.min(l, y.asse.l) || so < 0.15) return; const v = d - so * 0.02; if (!b || v < b.v) b = { v, y }; }); return b && b.y; }
/* ip = piano da muovere, rif = piano che resta fermo. o.ids = solo questi muri; o.tutti = conta anche quelli da demolire e nuovi;
   o.interni = come trattare i muri interni; torna quanti si sono mossi, quanti erano gia' a posto e quanti non hanno un compagno */
function allinea(M, ip, rif, modo, o) { o = o || {}; const p = M.piani[ip], p2 = M.piani[rif], R = { mossi: 0, posto: 0, senza: 0, max: 0 }; if (!p || !p2) return R; const g = MD.geo(p), g2 = MD.geo(p2), ids = o.ids && new Set(o.ids), D = new Map(), tol = o.tol || 1;
  g.M.forEach(x => { if (x.m.virt || (ids && !ids.has(x.m.id)) || (!ids && x.m.st)) return; const y = compagno(x, g2, x.esterno || ids ? tol : o.tolInt || tol); if (!y) { R.senza++; return; } const f = fuori(g, x), md = x.esterno || ids || !o.interni ? modo : o.interni, k = md === 'est' ? 0.5 : md === 'int' ? -0.5 : 0, c2 = per(som(y.m.a, y.m.b), 0.5), c = per(som(x.m.a, x.m.b), 0.5), d = dot(sub(c2, c), f) + k * (y.m.s - x.m.s); if (Math.abs(d) < 0.0008) { R.posto++; D.set(x.m.id, { f, d: 0 }); return; } R.mossi++; R.max = Math.max(R.max, Math.abs(d)); D.set(x.m.id, { f, d }); });
  if (!R.mossi) return R;
  /* un muro diviso in pezzi: quelli in fila senza compagno seguono il vicino */
  const vivi = g.M.filter(x => !x.m.virt || !x.m.pro), tocca = (a, b) => ['a', 'b'].some(k => ['a', 'b'].some(j => dist(a.m[k], b.m[j]) < 0.03)); for (let giro = 0, si = true; si && giro < 20; giro++) { si = false; vivi.forEach(x => { if (D.has(x.m.id)) return; const v = vivi.find(y => D.has(y.m.id) && Math.abs(cross(x.asse.u, y.asse.u)) < 0.02 && Math.abs(dot(sub(y.m.a, x.m.a), x.asse.n)) < 0.03 && tocca(x, y)); if (v) { D.set(x.m.id, D.get(v.m.id)); si = true; } }); }
  const spinta = x => D.get(x.m.id) || { f: x.asse.n, d: 0 }, nuovi = vivi.map(x => { const s = spinta(x), { u } = x.asse, capo = k => { const q = x.m[k], z = som(q, per(s.f, s.d)); /* il muro che incrocia questo capo dice di quanto allungarsi */ let c = null; vivi.forEach(y => { if (y === x || Math.abs(cross(u, y.asse.u)) < 0.2) return; const t = dot(sub(q, y.m.a), y.asse.u), d = Math.abs(dot(sub(q, y.m.a), y.asse.n)); if (t < -0.03 || t > y.asse.l + 0.03 || d > y.m.s / 2 + 0.03) return; if (!c || d < c.d) c = { d, y }; }); if (!c) return z; const w = spinta(c.y), e = dot(u, w.f); return Math.abs(e) < 0.1 ? z : som(z, per(u, (w.d - s.d * dot(s.f, w.f)) / e)); }; return [x, capo('a'), capo('b')]; });
  const vani = p.aperture.map(a => { const x = g.per(a.muro); return x ? [a, som(x.m.a, per(x.asse.u, a.pos))] : null; }).filter(Boolean);
  /* il balcone resta attaccato al suo muro */
  if (p.docfa && p.docfa.est) p.docfa.est.forEach(e => { if (!e.p) return; e.p = e.p.map(q => { let z = q; vivi.forEach(x => { const s = D.get(x.m.id); if (!s || !s.d || !x.esterno) return; const r = sub(q, x.m.a), t = dot(r, x.asse.u), y = dot(r, s.f); if (t > -0.6 && t < x.asse.l + 0.6 && Math.abs(y - x.m.s / 2) < 0.05) z = som(z, per(s.f, s.d)); }); return z === q ? q : z.map(r4); }); });
  nuovi.forEach(([x, a, b]) => { if (dot(sub(b, a), x.asse.u) < 0.05) return; x.m.a = a.map(r4); x.m.b = b.map(r4); }); vani.forEach(([a, c]) => { const m = p.muri.find(z => z.id === a.muro), x = MD.asse(m); a.pos = r4(Math.max(Math.min(a.l / 2, x.l / 2), Math.min(x.l - Math.min(a.l / 2, x.l / 2), dot(sub(c, m.a), x.u)))); });
  return R; }
/* tutto l'edificio, dal piano terra in su: gli scarti piccoli del disegno si tolgono, i muri arretrati davvero restano dove sono */
const PIANO = { tol: 0.3, tolInt: 0.15, interni: 'asse' };
/* i muri di un piano che non sono in linea con quelli di sotto, senza toccare niente: quanti e di quanto */
function verifica(M, ip, modo) { if (!M.piani[ip - 1] || !M.piani[ip]) return { mossi: 0, max: 0 }; const c = p => Object.assign({}, p, { muri: p.muri.map(m => Object.assign({}, m)), aperture: p.aperture.map(a => Object.assign({}, a)), docfa: p.docfa && Object.assign({}, p.docfa, { est: (p.docfa.est || []).map(e => Object.assign({}, e)) }) }); return allinea({ piani: [M.piani[ip - 1], c(M.piani[ip])] }, 1, 0, modo, PIANO); }
/* da = il primo piano da muovere: quelli prima li ha gia' sistemati la persona */
function tutti(M, modo, da) { const R = { mossi: 0, senza: 0, max: 0 }; for (let i = Math.max(1, da || 1); i < M.piani.length; i++) { const r = allinea(M, i, i - 1, modo, PIANO); R.mossi += r.mossi; R.senza += r.senza; R.max = Math.max(R.max, r.max); } return R; }
return { MODI, PIANO, verifica, allinea, tutti, compagno, fuori };
});
