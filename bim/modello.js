/* IL MODELLO
   Piani, muri, aperture, locali, pacchetti. Da qui escono tutte le misure (con le
   regole di misurazione dei prezzari Marche e Cratere), il computo, i solidi per il
   3D e per l'IFC. Metri; ogni piano ha la sua quota di pavimento finito. */
(function (radice, fab) { if (typeof module === 'object' && module.exports) module.exports = fab(require('./geometria.js')); else radice.BIM_MOD = fab(radice.BIM_GEO); })(this, function (G) {
'use strict';
const { sub, som, per, dot, cross, dist, vers } = G, arr = (v, n) => { const k = Math.pow(10, n === undefined ? 2 : n); return Math.round((v + Number.EPSILON) * k) / k; };
let cont = 0; const nid = p => p + Date.now().toString(36).slice(-5) + (++cont).toString(36) + Math.random().toString(36).slice(2, 4);
const TIPI_AP = { porta: { n: 'Porta', l: 0.8, h: 2.1, d: 0 }, finestra: { n: 'Finestra', l: 1.2, h: 1.4, d: 0.9 }, portafinestra: { n: 'Portafinestra', l: 1.2, h: 2.4, d: 0 }, varco: { n: 'Varco', l: 0.9, h: 2.1, d: 0 } };
const CAT = { parete: 'Pareti', solaio: 'Solai e pavimenti a terra', copertura: 'Coperture', pavimento: 'Finitura pavimenti', pareti_fin: 'Finitura pareti', soffitto: 'Finitura soffitti', rivestimento: 'Rivestimenti' };
const vuoto = () => ({ v: 1, piani: [], pacchetti: [], infissi: [], tetto: { tipo: 'piana', pend: 30, unita: 'perc', aggetto: 0.5, giro: 0, sotto: true, pacSotto: null }, prezzario: null, sezioni: [], foto: [], extra: [] });
const pianoNuovo = (nome, i) => ({ id: nid('p'), nome: nome || ['Piano terra', 'Piano primo', 'Piano secondo', 'Piano terzo'][i || 0] || 'Piano ' + i, h: 2.7, solaio: null, muri: [], aperture: [], pilastri: [], locali: [], sfondo: null });
const pac = (M, id) => id ? M.pacchetti.find(p => p.id === id) || null : null, inf = (M, id) => id ? M.infissi.find(p => p.id === id) || null : null;
const spess = p => p ? (p.strati || []).reduce((a, s) => a + (Number(s.s) || 0), 0) / 1000 : 0;
/* trasmittanza come nella Legge 10: resistenze superficiali secondo il verso del calore */
function trasmittanza(p) { if (!p || !(p.strati || []).length) return null; if (p.u) return p.u; const R = p.strati.reduce((a, s) => a + (s.r ? Number(s.r) : s.c ? s.s / 1000 / s.c : 0), 0); if (!R) return null; const v = p.cat === 'copertura' ? 0.14 : p.cat === 'solaio' ? (p.verso === 'su' ? 0.2 : 0.21) : p.interna ? 0.26 : 0.17; return 1 / (R + v); }
const massa = p => (p.strati || []).reduce((a, s) => a + (s.d ? s.s / 1000 * s.d : 0), 0);
/* spessore del solaio che sta SOTTO il pavimento del piano */
const spSolaio = (M, p) => spess(pac(M, p.solaio)) || 0.3;
function quote(M) { let q = 0; return M.piani.map((p, i) => { if (i) q += M.piani[i - 1].h + spSolaio(M, p); else q = Number(p.q0) || 0; return q; }); }
/* il solaio di sottotetto, fra l'ultimo piano e le falde (la copertura piana e' gia' solaio) */
const spSotto = M => { const T = M.tetto; return !T || !T.sotto || T.tipo === 'nessuno' || T.tipo === 'piana' ? 0 : spess(pac(M, T.pacSotto)) || 0.25; };
const hMuro = (p, m) => Number(m.h) || p.h, spMuro = m => m.virt ? 0.01 : m.s;
const asse = m => { const u = vers(sub(m.b, m.a)); return { u, n: [-u[1], u[0]], l: dist(m.a, m.b) }; };

/* ---- geometria di un piano (si ricalcola solo se cambia) ---- */
const memo = new WeakMap();
function geo(p) { const k = JSON.stringify([p.muri, p.pilastri, p.locali.map(l => [l.x, l.y, l.nome]), p.aperture]); const c = memo.get(p); if (c && c.k === k) return c.g; const g = calcola(p); memo.set(p, { k, g }); return g; }
function calcola(p) {
  const M = p.muri.filter(m => dist(m.a, m.b) > 0.02), A = M.map(asse);
  /* all'angolo di due muri manca il quadratino: la testa si allunga di mezzo spessore dell'altro */
  const est = M.map((m, i) => ['a', 'b'].map(t => { let e = 0; M.forEach((n, j) => { if (i === j || n.virt || Math.abs(cross(A[i].u, A[j].u)) < 0.2) return; if (Math.min(dist(m[t], n.a), dist(m[t], n.b)) < Math.max(0.05, (n.s + m.s) / 4)) e = Math.max(e, n.s / 2 / Math.abs(cross(A[i].u, A[j].u))); }); return m.virt ? 0 : Math.min(e, 0.8); }));
  const ret = M.map((m, i) => { const h = spMuro(m) / 2, a = sub(m.a, per(A[i].u, est[i][0])), b = som(m.b, per(A[i].u, est[i][1])), n = per(A[i].n, h); return [sub(a, n), sub(b, n), som(b, n), som(a, n)]; });
  /* l'incrocio di due muri si conta una volta sola, nel piu' grosso */
  const ord = M.map((m, i) => i).filter(i => !M[i].virt).sort((i, j) => M[j].s - M[i].s || A[j].l - A[i].l), corpo = {}; let fatti = [];
  const riqs = ret.map(G.riq), tocca = (i, j) => { const a = riqs[i], b = riqs[j]; return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1]; };
  ord.forEach(i => { const sopra = fatti.filter(j => tocca(i, j)).map(j => [ret[j]]); corpo[i] = sopra.length ? G.differenza([[G.anello(ret[i])]], G.unione(sopra)) : [[G.anello(ret[i])]]; fatti.push(i); });
  const pil = p.pilastri.map(q => [q.p]), veri = G.unione(ord.map(i => [ret[i]]).concat(pil)), tutti = M.some(m => m.virt) ? G.unione(ret.map(r => [r]).concat(pil)) : veri;
  /* fessure di un paio di centimetri fra un pezzo e l'altro non aprono la stanza: per cercare i locali i muri si gonfiano appena */
  const FES = 0.025, gonfia = r => { const o = G.areaS(r) > 0 ? 1 : -1, n = r.length; return r.map((q, i) => { const a = r[(i + n - 1) % n], b = r[(i + 1) % n], u = vers(sub(q, a)), w = vers(sub(b, q)), k = 1 + dot(u, w); const d = per(som([u[1], -u[0]], [w[1], -w[0]]), o * FES / Math.max(k, 0.35)); return som(q, d); }); }, gonfi = tutti.length ? G.unione(ret.map(r => [gonfia(r)]).concat(p.pilastri.map(q => [gonfia(G.aper(q.p))])).concat(tutti)) : [];
  let locali = [], fuori = [];
  if (tutti.length) { const pp = tutti.reduce((a, q) => a.concat(q[0]), []), r = G.riq(pp), o = 1, box = [[[[r[0] - o, r[1] - o], [r[2] + o, r[1] - o], [r[2] + o, r[3] + o], [r[0] - o, r[3] + o], [r[0] - o, r[1] - o]]]], d = G.differenza(box, gonfi);
    d.forEach(q => { if (G.riq(q[0])[0] < r[0] - o / 2) fuori.push(q); else if (G.areaPoli(q) > 0.3) { /* si torna ai muri veri */ const bande = []; q.forEach(b => { b = G.aper(b); b.forEach((x, i) => { const y = b[(i + 1) % b.length], u = per(vers(sub(y, x)), FES * 1.05), n = [-u[1], u[0]]; if (dist(x, y) > 1e-4) bande.push([[sub(sub(x, u), n), sub(som(y, u), n), som(som(y, u), n), som(sub(x, u), n)]]); }); });
        const z = G.differenza(G.unione([q].concat(bande)), tutti).sort((a, b) => G.areaPoli(b) - G.areaPoli(a))[0]; if (!z) return; const v = [G.pulisci(z[0], 0.004), ...z.slice(1).filter(b => G.area(b) > 1e-3).map(b => G.pulisci(b, 0.004))], a = G.areaPoli(v); if (a > 0.35) locali.push({ poli: v, area: a, perimetro: v.reduce((x, b) => x + G.perim(b), 0) }); } }); }
  /* sagoma: tutto cio' che sta dentro il contorno esterno */
  const sagoma = (locali.length ? G.unione(tutti.concat(locali.map(l => l.poli.map(G.anello)))) : tutti).map(q => [G.pulisci(q[0])]);
  /* a ogni locale il suo nome (il punto scritto sulla pianta sta dentro) */
  const usati = new Set(); locali.forEach(l => { l.c = G.centro(l.poli); const d = p.locali.find(x => !usati.has(x.id) && G.dentroPoli([x.x, x.y], l.poli)); if (d) { usati.add(d.id); l.d = d; } });
  locali.sort((a, b) => b.c[1] - a.c[1] || a.c[0] - b.c[0]); locali.forEach((l, i) => { l.i = i; l.nome = l.d && l.d.nome || 'Locale ' + (i + 1); });
  const chi = q => { const i = locali.findIndex(l => G.dentroPoli(q, l.poli)); if (i >= 0) return i; return fuori.some(f => G.dentroPoli(q, f)) || !tutti.length ? -1 : null; };   /* -1 fuori, null dentro un muro */
  /* le due facce di ogni muro, a pezzetti: quale locale vedono */
  const mm = M.map((m, i) => { const { u, n, l } = A[i], h = spMuro(m) / 2 + 0.03, N = Math.max(2, Math.ceil(l / 0.1)), facce = [1, -1].map(v => { const c = {}; let vis = 0; for (let k = 0; k < N; k++) { const w = chi(som(som(m.a, per(u, (k + 0.5) / N * l)), per(n, v * h))); if (w !== null) { c[w] = (c[w] || 0) + l / N; vis += l / N; } } return { c, vis }; });
    const est1 = facce[0].c[-1] || 0, est2 = facce[1].c[-1] || 0, area = m.virt ? 0 : (corpo[i] || []).reduce((a, q) => a + G.areaPoli(q), 0);
    return { m, asse: A[i], ret: ret[i], est: est[i], corpo: corpo[i] || [], area, lungh: m.virt ? 0 : area / m.s, facce, esterno: m.est === undefined || m.est === null ? !m.virt && Math.max(est1, est2) > 0.5 * Math.min(l, facce[est1 >= est2 ? 0 : 1].vis || l) : !!m.est, latoEst: est1 >= est2 ? 1 : -1 }; });
  const ap = p.aperture.map(o => { const g = mm.find(x => x.m.id === o.muro); if (!g) return null; const { u, n } = g.asse, c = som(g.m.a, per(u, o.pos)), k = [1, -1].map(v => { for (const e of [0.05, 0.15, 0.3]) { const w = chi(som(c, per(n, v * (spMuro(g.m) / 2 + e)))); if (w !== null) return w; } return null; }); return { o, g, c, verso: k, esterna: k.includes(-1) }; }).filter(Boolean);
  return { M: mm, veri, tutti, locali, fuori, sagoma, ap, chi, per: id => mm.find(x => x.m.id === id) }; }
const areaAp = o => o.l * o.h;

/* ---- misure ---- */
function misure(M) { const qq = quote(M), R = { piani: [], muri: [], aperture: [], locali: [], solai: [], tetto: null };
  const tetti = tetto(M);
  M.piani.forEach((p, ip) => { const g = geo(p), sopra = M.piani[ip + 1];
    g.M.forEach((x, i) => { const m = x.m; if (m.virt) return; const h = hMuro(p, m), ap = g.ap.filter(a => a.g === x), v = f => ap.reduce((s, a) => s + (f(areaAp(a.o)) ? areaAp(a.o) : 0), 0), lorda = x.lungh * h, sottile = m.s < 0.15;
      const vani = v(() => true), v1 = v(a => a > 1), faccia = (w, est) => { let L = 0; x.facce.forEach(f => Object.entries(f.c).forEach(([k, l]) => { if (est ? Number(k) === -1 : Number(k) >= 0) L += l; })); return L; };
      const fe = faccia(0, true), fi = faccia(0, false), dedF = L => ap.reduce((s, a) => s + (areaAp(a.o) > (sottile ? 0 : 4) ? areaAp(a.o) : 0) * L, 0), nInt = a => a.verso.filter(k => k !== null && k >= 0).length, nEst = a => a.verso.filter(k => k === -1).length;
      const intI = Math.max(0, fi * h - ap.reduce((s, a) => s + (areaAp(a.o) > (sottile ? 0 : 4) ? areaAp(a.o) * nInt(a) : 0), 0)), intE = Math.max(0, fe * h - ap.reduce((s, a) => s + (areaAp(a.o) > (sottile ? 0 : 4) ? areaAp(a.o) * nEst(a) : 0), 0));
      R.muri.push({ x, m, piano: p, ip, nome: 'M' + (ip ? (ip + 1) + '.' : '') + (i + 1), lungh: x.lungh, asse: x.asse.l, h, s: m.s, lorda, vani, vani1: v1, netta: Math.max(0, lorda - v1), volume: Math.max(0, lorda - v1) * m.s, facciaEst: intE, facciaInt: intI, lEst: fe, lInt: fi, esterno: x.esterno, pac: pac(M, m.pac) }); });
    g.ap.forEach((a, i) => R.aperture.push({ a, o: a.o, piano: p, ip, esterna: a.esterna, nome: (a.o.tipo === 'porta' ? 'P' : a.o.tipo === 'varco' ? 'V' : 'F') + (ip ? (ip + 1) + '.' : '') + (i + 1), area: areaAp(a.o), s: a.g.m.s, muro: R.muri.find(m => m.m === a.g.m), locali: a.verso.filter(k => k >= 0 && k !== null).map(k => g.locali[k].nome), inf: inf(M, a.o.inf) }));
    g.locali.forEach((l, i) => { const h = l.d && l.d.h || p.h, ap = g.ap.filter(a => a.verso.includes(i)); let porte = 0, det = 0, luce = 0; ap.forEach(a => { const s = a.g.m.s, A1 = areaAp(a.o); if ((a.o.dav === undefined ? TIPI_AP[a.o.tipo].d : a.o.dav) < 0.1) porte += a.o.l; if (A1 > (s < 0.15 ? 0 : 4)) det += A1 * a.verso.filter(k => k === i).length; if (a.esterna && a.o.tipo !== 'porta') luce += A1; });
      /* i lati verso un divisorio virtuale non sono muro */
      let virt = 0; g.M.forEach(x => { if (x.m.virt) x.facce.forEach(f => { virt += f.c[i] || 0; }); }); const per1 = Math.max(0, l.perimetro - virt);
      R.locali.push({ l, d: l.d, piano: p, ip, i, nome: l.nome, area: l.area, perimetro: per1, h, volume: l.area * h, pareti: Math.max(0, per1 * h - det), battiscopa: Math.max(0, per1 - porte), rai: l.area ? luce / l.area : 0, luce, detratto: det }); });
    /* solaio sotto il piano: dentro i muri perimetrali, meno i vuoti oltre 1 mq */
    const sag = g.sagoma.reduce((a, q) => a + G.area(q[0]), 0), estM = R.muri.filter(m => m.piano === p && m.esterno).reduce((a, m) => a + m.x.area, 0), buchi = g.locali.filter(l => l.d && l.d.vuoto && l.area > 1).reduce((a, l) => a + l.area, 0), netto = Math.max(0, sag - estM - buchi);
    R.solai.push({ piano: p, ip, area: netto, lorda: sag, buchi, s: spSolaio(M, p), pac: pac(M, p.solaio), volume: netto * spSolaio(M, p), perimetro: g.sagoma.reduce((a, q) => a + G.perim(q[0]), 0) });
    if (!sopra && spSotto(M) && netto) R.solai.push({ piano: p, ip, sotto: true, area: netto, lorda: sag, buchi: 0, s: spSotto(M), pac: pac(M, M.tetto.pacSotto), volume: netto * spSotto(M), perimetro: g.sagoma.reduce((a, q) => a + G.perim(q[0]), 0) });
    const loc = R.locali.filter(l => l.piano === p); R.piani.push({ p, ip, q: qq[ip], utile: loc.filter(l => !(l.d && l.d.vuoto)).reduce((a, l) => a + l.area, 0), lorda: sag, volume: sag * (p.h + (sopra ? spSolaio(M, sopra) : 0)), locali: loc.length }); });
  if (tetti) R.tetto = { t: tetti, area: tetti.falde.reduce((a, f) => a + f.area, 0), pianta: tetti.falde.reduce((a, f) => a + f.pianta, 0), gronda: tetti.gronda, colmo: tetti.colmo, timpani: tetti.timpani.reduce((a, t) => a + t.area, 0), pac: pac(M, M.tetto.pac) };
  return R; }

/* ---- tetto ---- */
function tetto(M) { const ult = M.piani[M.piani.length - 1]; if (!ult || !M.tetto || M.tetto.tipo === 'nessuno') return null; const g = geo(ult), T = M.tetto; if (!g.sagoma.length) return null;
  const qq = quote(M), z0 = qq[qq.length - 1] + ult.h + spSotto(M), pts = g.sagoma.reduce((a, q) => a.concat(q[0]), []), sag = g.sagoma.map(q => [G.anello(q[0])]), e = T.tipo === 'piana' ? (Number(T.aggetto) || 0) : Number(T.aggetto) || 0;
  const sp = spess(pac(M, T.pac)) || 0.25; let larga = sag; if (e > 0.01) { const bordi = []; g.sagoma.forEach(q => { const r = q[0]; r.forEach((a, i) => { const b = r[(i + 1) % r.length], u = vers(sub(b, a)), n = [-u[1] * e, u[0] * e], t = per(u, e); bordi.push([[sub(sub(a, t), n), sub(som(b, t), n), som(som(b, t), n), som(sub(a, t), n)]]); }); }); larga = G.unione(sag.concat(bordi)).map(q => [G.anello(G.pulisci(q[0]))]); }
  const gr = larga.reduce((a, q) => a + G.perim(q[0]), 0);
  if (T.tipo === 'piana') return { tipo: 'piana', z0, sp, falde: larga.map(q => ({ poli: q, z: () => z0, area: G.areaPoli(q), pianta: G.areaPoli(q), pend: 0 })), gronda: gr, colmo: 0, timpani: [], larga };
  const o0 = G.riqOrientato(pts), giro = Number(T.giro) % 2 ? 1 : 0; let u = giro ? o0.v : o0.u, v = giro ? per(o0.u, -1) : o0.v; const R = G.riq(pts.map(p => [dot(p, u), dot(p, v)])), B = [R[0] - e - 1, R[1] - e - 1, R[2] + e + 1, R[3] + e + 1], pt = (x, y) => som(per(u, x), per(v, y)), tg = Math.tan((Number(T.pend) || 30) * Math.PI / 180 * 1), pct = T.unita === 'perc' ? (Number(T.pend) || 30) / 100 : tg;
  const k = pct, cy = (R[1] + R[3]) / 2, hw = (R[3] - R[1]) / 2, reg = [], xy = p => [dot(p, u), dot(p, v)];
  if (T.tipo === 'mono') { const giu = Number(T.giro) >= 2; reg.push({ r: [pt(B[0], B[1]), pt(B[2], B[1]), pt(B[2], B[3]), pt(B[0], B[3])], z: p => z0 + (giu ? R[3] - xy(p)[1] : xy(p)[1] - R[1]) * k }); }
  else if (T.tipo === 'due') { reg.push({ r: [pt(B[0], B[1]), pt(B[2], B[1]), pt(B[2], cy), pt(B[0], cy)], z: p => z0 + (xy(p)[1] - R[1]) * k }, { r: [pt(B[0], cy), pt(B[2], cy), pt(B[2], B[3]), pt(B[0], B[3])], z: p => z0 + (R[3] - xy(p)[1]) * k }); }
  else { /* padiglione: ogni punto guarda il lato piu' vicino */ const L = R[2] - R[0], W = R[3] - R[1], d = Math.min(L, W) / 2, cx0 = R[0] + d, cx1 = R[2] - d, cy0 = R[1] + d, cy1 = R[3] - d, q = 1 + e, a = pt(R[0] - q, R[1] - q), b = pt(R[2] + q, R[1] - q), c = pt(R[2] + q, R[3] + q), f = pt(R[0] - q, R[3] + q), s1 = L >= W ? pt(cx0, cy) : pt((R[0] + R[2]) / 2, cy0), s2 = L >= W ? pt(cx1, cy) : pt((R[0] + R[2]) / 2, cy1);
    if (L >= W) reg.push({ r: [a, b, s2, s1], z: p => z0 + (xy(p)[1] - R[1]) * k }, { r: [b, c, s2], z: p => z0 + (R[2] - xy(p)[0]) * k }, { r: [c, f, s1, s2], z: p => z0 + (R[3] - xy(p)[1]) * k }, { r: [f, a, s1], z: p => z0 + (xy(p)[0] - R[0]) * k });
    else reg.push({ r: [a, b, s1], z: p => z0 + (xy(p)[1] - R[1]) * k }, { r: [b, c, s2, s1], z: p => z0 + (R[2] - xy(p)[0]) * k }, { r: [c, f, s2], z: p => z0 + (R[3] - xy(p)[1]) * k }, { r: [f, a, s1, s2], z: p => z0 + (xy(p)[0] - R[0]) * k }); }
  const cosA = 1 / Math.sqrt(1 + k * k), falde = [], timpani = [], bordo = (a, b) => g.sagoma.some(q => q[0].some((c, i) => { const d = q[0][(i + 1) % q[0].length]; return G.distSeg(a, c, d) < 0.004 && G.distSeg(b, c, d) < 0.004; }));
  let sommita = 0; reg.forEach(r => { G.intersezione(larga, [[G.anello(r.r)]]).forEach(q => { const P = q.map(x => G.anello(G.pulisci(x))), A = G.areaPoli(P); if (A > 0.01) falde.push({ poli: P, z: r.z, pianta: A, area: A / cosA, pend: k }); });
    G.intersezione(sag, [[G.anello(r.r)]]).forEach(q => { const a = G.pulisci(q[0]); a.forEach((p, i) => { const b = a[(i + 1) % a.length], za = r.z(p) - z0, zb = r.z(b) - z0; if (dist(p, b) > 0.05 && Math.max(za, zb) > 0.03 && bordo(p, b)) timpani.push({ a: p, b, za: Math.max(0, za), zb: Math.max(0, zb), area: dist(p, b) * (Math.max(0, za) + Math.max(0, zb)) / 2 }); }); }); });
  falde.forEach(f => f.poli[0].forEach(p => { sommita = Math.max(sommita, f.z(p)); })); let colmo = 0; falde.forEach(f => { const r = G.aper(f.poli[0]); r.forEach((p, i) => { const b = r[(i + 1) % r.length]; if (Math.abs(f.z(p) - sommita) < 0.02 && Math.abs(f.z(b) - sommita) < 0.02) colmo += dist(p, b); }); });
  return { tipo: T.tipo, z0, sp, falde, gronda: gr, colmo: colmo / (T.tipo === 'mono' ? 1 : 2), timpani, sommita, larga }; }

/* ---- solidi: servono al 3D, alle sezioni, all'IFC ---- */
function solidi(M) { const qq = quote(M), S = [];
  M.piani.forEach((p, ip) => { const g = geo(p), q = qq[ip], sp = spSolaio(M, p);
    g.M.forEach(x => { if (x.m.virt) return; const m = x.m, H = hMuro(p, m), { u, n } = x.asse, h = m.s / 2, a0 = -x.est[0], b0 = x.asse.l + x.est[1], box = (a, b, z0, z1, parte) => { if (b - a < 0.002 || z1 - z0 < 0.002) return; const P = (t, y) => som(som(m.a, per(u, t)), per(n, y)); S.push({ tipo: 'muro', id: m.id, piano: p.id, ip, esterno: x.esterno, pac: m.pac, parte, poli: [[P(a, -h), P(b, -h), P(b, h), P(a, h)]], z0: q + z0, z1: q + z1 }); };
      const ap = p.aperture.filter(o => o.muro === m.id).map(o => { const d = o.dav === undefined ? TIPI_AP[o.tipo].d : Number(o.dav); return { o, a: o.pos - o.l / 2, b: o.pos + o.l / 2, d, t: Math.min(H, d + o.h) }; }).sort((c, d) => c.a - d.a); let t = a0;
      ap.forEach(o => { box(t, Math.max(t, o.a), 0, H); box(Math.max(t, o.a), o.b, 0, o.d, 'sotto'); box(Math.max(t, o.a), o.b, o.t, H, 'sopra'); t = Math.max(t, o.b); const P = (k, y) => som(som(m.a, per(u, k)), per(n, y)); if (o.o.tipo !== 'varco') S.push({ tipo: 'infisso', sotto: o.o.tipo, id: o.o.id, muro: m.id, piano: p.id, ip, inf: o.o.inf, poli: [[P(o.a, -0.035), P(o.b, -0.035), P(o.b, 0.035), P(o.a, 0.035)]], z0: q + o.d, z1: q + o.t }); });
      box(t, b0, 0, H); });
    p.pilastri.forEach(c => S.push({ tipo: 'pilastro', id: c.id, piano: p.id, ip, poli: [c.p], z0: q, z1: q + p.h }));
    const buchi = g.locali.filter(l => l.d && l.d.vuoto).map(l => [G.anello(l.poli[0])]); let sag = g.sagoma.map(s => [G.anello(s[0])]); if (buchi.length) sag = G.differenza(sag, buchi); sag.forEach((s, i) => S.push({ tipo: 'solaio', id: 's' + p.id + i, piano: p.id, ip, pac: p.solaio, poli: s.map(G.aper), z0: q - sp, z1: q }));
    g.locali.forEach((l, i) => S.push({ tipo: 'locale', id: 'l' + p.id + i, piano: p.id, ip, nome: l.nome, poli: l.poli, z0: q, z1: q + (l.d && l.d.h || p.h) })); });
  const t = tetto(M); if (t && spSotto(M)) { const ult = M.piani[M.piani.length - 1]; geo(ult).sagoma.forEach((s, i) => S.push({ tipo: 'solaio', sotto: true, id: 'st' + i, piano: ult.id, ip: M.piani.length - 1, pac: M.tetto.pacSotto, poli: [s[0]], z0: t.z0 - spSotto(M), z1: t.z0 })); }
  if (t) { t.falde.forEach((f, i) => S.push({ tipo: 'tetto', id: 't' + i, ip: M.piani.length - 1, piano: M.piani[M.piani.length - 1].id, pac: M.tetto.pac, poli: f.poli.map(G.aper), z: f.z, sp: t.sp, z0: t.z0, z1: t.z0 })); const ult = M.piani[M.piani.length - 1], g = geo(ult), se = g.M.filter(x => x.esterno).map(x => x.m.s).sort((a, b) => a - b), s = se[Math.floor(se.length / 2)] || 0.3;
    t.timpani.forEach((k, i) => S.push({ tipo: 'timpano', id: 'k' + i, ip: M.piani.length - 1, piano: ult.id, a: k.a, b: k.b, za: k.za, zb: k.zb, s, z0: t.z0 })); }
  return S; }

/* ---- voci di computo ----
   Ogni pacchetto, infisso o finitura ha le sue voci di prezzario; la misura dice
   quale quantita' prendere, con le detrazioni del prezzario. */
const MISURE = {
  parete: { netta: ['Superficie del muro (vuoti > 1 mq detratti)', 'mq'], volume: ['Volume del muro', 'mc'], int: ['Intonaco / tinta faccia interna', 'mq'], est: ['Intonaco / tinta faccia esterna', 'mq'], due: ['Tutte e due le facce', 'mq'], lungh: ['Lunghezza', 'ml'] },
  solaio: { area: ['Superficie', 'mq'], volume: ['Volume', 'mc'], perim: ['Perimetro', 'ml'] },
  copertura: { area: ['Superficie delle falde', 'mq'], pianta: ['Superficie in pianta', 'mq'], volume: ['Volume', 'mc'], gronda: ['Gronda', 'ml'], colmo: ['Colmo', 'ml'] },
  pavimento: { area: ['Superficie del pavimento', 'mq'], batt: ['Battiscopa', 'ml'] },
  soffitto: { area: ['Superficie del soffitto', 'mq'] }, pareti_fin: { pareti: ['Superficie delle pareti', 'mq'] }, rivestimento: { riv: ['Superficie rivestita', 'mq'] },
  infisso: { cad: ['Numero', 'cad'], mq: ['Superficie', 'mq'], ml: ['Perimetro', 'ml'], dav: ['Davanzale / soglia', 'ml'] } };
const misuraPer = (cat, um) => { const m = MISURE[cat] || {}, u = String(um || '').toLowerCase().replace(/[.\s]/g, '').replace(/m[²2]/, 'mq').replace(/m[³3]/, 'mc'), k = Object.keys(m).find(k => m[k][1] === u || (u === 'm' && m[k][1] === 'ml') || (['n', 'nr', 'cadauno'].includes(u) && m[k][1] === 'cad')); return k || Object.keys(m)[0]; };
function computo(M) { const R = misure(M), voci = {}, ord = [], add = (v, riga) => { if (!v || !v.tariffa) return; const k = v.tariffa; if (!voci[k]) { voci[k] = { tariffa: v.tariffa, des: v.des, um: v.um, prezzo: Number(v.prezzo) || 0, mdo: v.mdo, righe: [] }; ord.push(k); } if (Math.abs(riga.q) > 0.0005) voci[k].righe.push(riga); };
  const riga = (des, par, l, a, h) => { const q = [par, l, a, h].filter(x => x !== null && x !== undefined && x !== '').reduce((x, y) => x * y, 1); return { des, par: par === undefined ? null : par, l: l === undefined ? null : arr(l, 3), a: a === undefined ? null : arr(a, 3), h: h === undefined ? null : arr(h, 3), q }; };
  const f = v => Number(v.f) || 1, rr = (v, des, par, l, a, h) => { const x = riga(des, par === undefined ? 1 : par, l === null ? undefined : l, a === null ? undefined : a, h === null ? undefined : h); x.l = x.l === null ? null : x.l; ['par', 'l', 'a', 'h'].forEach(k => { if (x[k] === undefined) x[k] = null; }); const q = [x.par, x.l, x.a, x.h].filter(y => y !== null).reduce((c, d) => c * d, 1) * f(v); x.q = arr(q, 3); if (f(v) !== 1) x.des += ' (× ' + String(f(v)).replace('.', ',') + ')'; add(v, x); };
  R.muri.forEach(m => { const P = m.pac; if (!P) return; (P.voci || []).forEach(v => { const nome = m.piano.nome + ' - muro ' + m.nome, u = v.mis || misuraPer('parete', v.um), ap = R.aperture.filter(a => a.muro === m);
      if (u === 'lungh') return rr(v, nome, 1, m.lungh); if (u === 'volume') { rr(v, nome, 1, m.lungh, m.s, m.h); ap.filter(a => a.area > 1).forEach(a => rr(v, 'a detrarre ' + a.nome, -1, a.o.l, m.s, a.o.h)); return; }
      if (u === 'netta') { rr(v, nome, 1, m.lungh, null, m.h); ap.filter(a => a.area > 1).forEach(a => rr(v, 'a detrarre ' + a.nome, -1, a.o.l, null, a.o.h)); return; }
      const lati = u === 'int' ? [['faccia interna', m.lInt, 1]] : u === 'est' ? [['faccia esterna', m.lEst, -1]] : [['faccia interna', m.lInt, 1], ['faccia esterna', m.lEst, -1]]; lati.forEach(([t, l, w]) => { if (l < 0.01) return; rr(v, nome + ', ' + t, 1, l, null, m.h); ap.forEach(a => { const n = a.a.verso.filter(k => k !== null && (w > 0 ? k >= 0 : k === -1)).length; if (n && a.area > (m.s < 0.15 ? 0 : 4)) rr(v, 'a detrarre ' + a.nome, -n, a.o.l, null, a.o.h); }); }); }); });
  R.solai.forEach(s => ((s.pac || {}).voci || []).forEach(v => { const u = v.mis || misuraPer('solaio', v.um), n = s.sotto ? 'Solaio di sottotetto' : 'Solaio ' + s.piano.nome.toLowerCase(); rr(v, n, 1, u === 'perim' ? s.perimetro : s.area, null, u === 'volume' ? s.s : null); }));
  if (R.tetto && R.tetto.pac) (R.tetto.pac.voci || []).forEach(v => { const u = v.mis || misuraPer('copertura', v.um), T = R.tetto; if (u === 'gronda') return rr(v, 'Gronda', 1, T.gronda); if (u === 'colmo') return rr(v, 'Colmo', 1, T.colmo); if (u === 'pianta') return rr(v, 'Copertura in pianta', 1, T.pianta); T.t.falde.forEach((x, i) => rr(v, T.t.falde.length > 1 ? 'Falda ' + (i + 1) : 'Copertura', 1, x.area, null, u === 'volume' ? T.t.sp : null)); });
  R.aperture.forEach(a => ((a.inf || {}).voci || []).forEach(v => { const u = v.mis || misuraPer('infisso', v.um), n = a.piano.nome + ' - ' + a.nome; if (u === 'cad') rr(v, n, 1); else if (u === 'mq') rr(v, n, 1, a.o.l, null, a.o.h); else if (u === 'dav') rr(v, n, 1, a.o.l); else rr(v, n, 1, 2 * (a.o.l + a.o.h)); }));
  R.locali.forEach(l => { const d = l.d || {}, n = l.piano.nome + ' - ' + l.nome; if (d.vuoto) return; ((pac(M, d.pav) || {}).voci || []).forEach(v => rr(v, n, 1, (v.mis || misuraPer('pavimento', v.um)) === 'batt' ? l.battiscopa : l.area)); ((pac(M, d.sof) || {}).voci || []).forEach(v => rr(v, n, 1, l.area));
    ((pac(M, d.fin) || {}).voci || []).forEach(v => { rr(v, n, 1, l.perimetro, null, l.h); if (l.detratto) rr(v, 'a detrarre vuoti', -1, l.detratto); }); ((pac(M, d.riv) || {}).voci || []).forEach(v => { const hr = Number(d.hRiv) || 2; rr(v, n, 1, l.battiscopa, null, hr); }); });
  (M.extra || []).forEach(e => add(e, Object.assign(riga(e.nota || 'Voce aggiunta', e.par === undefined ? 1 : Number(e.par), e.l ? Number(e.l) : undefined, e.a ? Number(e.a) : undefined, e.h ? Number(e.h) : undefined))));
  let tot = 0; const out = ord.map((k, i) => { const v = voci[k]; v.n = i + 1; v.q = arr(v.righe.reduce((a, r) => a + r.q, 0), 2); v.importo = arr(v.q * v.prezzo, 2); tot += v.importo; return v; }).filter(v => v.righe.length); out.forEach((v, i) => v.n = i + 1);
  return { voci: out, totale: arr(tot, 2), misure: R }; }

/* ---- modifiche ---- */
function taglia(p, id, t) { const m = p.muri.find(x => x.id === id), { u, l } = asse(m); if (t < 0.05 || t > l - 0.05) return null; const c = som(m.a, per(u, t)), n = Object.assign({}, m, { id: nid('m'), a: c, b: m.b }); m.b = c; p.muri.push(n); p.aperture.forEach(o => { if (o.muro === id && o.pos > t) { o.muro = n.id; o.pos -= t; } }); return n; }
/* sposta una testa: i muri attaccati la seguono, le aperture restano dove sono */
function spostaTesta(p, id, t, q, solo) { const m = p.muri.find(x => x.id === id), da = m[t].slice(), segui = [[m, t]]; if (!solo) p.muri.forEach(n => { if (n !== m) ['a', 'b'].forEach(k => { if (dist(n[k], da) < 0.02) segui.push([n, k]); }); }); segui.forEach(([n, k]) => { const vecchi = p.aperture.filter(o => o.muro === n.id).map(o => { const x = asse(n); return [o, som(n.a, per(x.u, o.pos))]; }); n[k] = q.slice(); const x = asse(n); vecchi.forEach(([o, c]) => { o.pos = Math.max(o.l / 2, Math.min(x.l - o.l / 2, dot(sub(c, n.a), x.u))); }); }); }
const togli = (p, id) => { p.muri = p.muri.filter(m => m.id !== id); p.aperture = p.aperture.filter(a => a.muro !== id && a.id !== id); p.pilastri = p.pilastri.filter(a => a.id !== id); };
function muovi(p, d) { p.muri.forEach(m => { m.a = som(m.a, d); m.b = som(m.b, d); }); p.pilastri.forEach(c => { c.p = c.p.map(q => som(q, d)); }); p.locali.forEach(l => { l.x += d[0]; l.y += d[1]; }); if (p.sfondo) { p.sfondo.x += d[0]; p.sfondo.y += d[1]; } }
function scala(p, k, o) { o = o || [0, 0]; const f = q => som(o, per(sub(q, o), k)); p.muri.forEach(m => { m.a = f(m.a); m.b = f(m.b); m.s = arr(m.s * k, 3); }); p.aperture.forEach(a => { a.pos *= k; if (!a.letta) a.l = arr(a.l * k, 2); }); p.pilastri.forEach(c => { c.p = c.p.map(f); }); p.locali.forEach(l => { [l.x, l.y] = f([l.x, l.y]); }); if (p.sfondo) { [p.sfondo.x, p.sfondo.y] = f([p.sfondo.x, p.sfondo.y]); p.sfondo.k *= k; } }
/* mette un piano sopra l'altro: vota gli spostamenti che fanno combaciare i muri paralleli */
function sovrapponi(sotto, sopra) { const mu = p => p.muri.filter(m => !m.virt && dist(m.a, m.b) > 0.8), A = mu(sotto), B = mu(sopra); if (!A.length || !B.length) return [0, 0]; const H = {}; A.concat(B).forEach(m => { let a = Math.round(Math.atan2(m.b[1] - m.a[1], m.b[0] - m.a[0]) * 180 / Math.PI); a = ((a % 90) + 90) % 90; H[a] = (H[a] || 0) + dist(m.a, m.b); }); const an = Number(Object.keys(H).sort((x, y) => H[y] - H[x])[0]) * Math.PI / 180, ax = [[Math.cos(an), Math.sin(an)], [-Math.sin(an), Math.cos(an)]];
  const D = ax.map((u, i) => { const w = ax[1 - i], f = L => L.filter(m => Math.abs(dot(asse(m).u, w)) > 0.985).map(m => ({ x: dot(per(som(m.a, m.b), 0.5), u), l: dist(m.a, m.b), s: m.s })), a = f(A), b = f(B), voti = []; a.forEach(p => b.forEach(q => voti.push({ d: p.x - q.x, w: Math.min(p.l, q.l) * (Math.abs(p.s - q.s) < 0.04 ? 1.5 : 1) * (Math.max(p.s, q.s) > 0.2 ? 2 : 1) }))); if (!voti.length) return 0; let best = 0, bw = -1; voti.forEach(v => { let s = 0, sd = 0; voti.forEach(z => { if (Math.abs(z.d - v.d) < 0.06) { s += z.w; sd += z.w * z.d; } }); if (s > bw) { bw = s; best = sd / s; } }); return best; }); return som(per(ax[0], D[0]), per(ax[1], D[1])); }
/* dal riconoscimento a un piano del modello */
function daRiconoscimento(r, nome, i) { const p = pianoNuovo(nome, i); if (r.altezza) p.h = r.altezza; p.muri = r.muri.map(m => ({ id: m.id, a: m.a, b: m.b, s: m.s, pac: null })); p.aperture = r.aperture.map(a => { const t = TIPI_AP[a.tipo], h = a.h || t.h; return { id: a.id, muro: a.muro, pos: a.pos, l: a.l || t.l, h, dav: a.tipo === 'finestra' ? Math.max(0, arr(Math.min(t.d, 2.1 - 0) && (a.h ? Math.max(0.1, Math.min(1.1, 2.3 - h)) : t.d), 2)) : 0, tipo: a.tipo, lato: a.lato || 1, cerniera: a.cerniera || 'a', letta: a.letta, dubbio: a.dubbio }; }); p.pilastri = r.pilastri.map(c => ({ id: nid('c'), p: c.p, tipo: c.tipo })); p.locali = r.nomi.map(n => ({ id: nid('l'), nome: n.nome, x: n.x, y: n.y }));
  /* id nuovi, cosi' due piani non si confondono */ const mappa = {}; p.muri.forEach(m => { const x = nid('m'); mappa[m.id] = x; m.id = x; }); p.aperture.forEach(a => { a.id = nid('a'); a.muro = mappa[a.muro]; }); return p; }
function duplica(p, nome) { const c = JSON.parse(JSON.stringify(p)), mappa = {}; c.id = nid('p'); c.nome = nome || p.nome + ' (copia)'; c.sfondo = null; c.muri.forEach(m => { const x = nid('m'); mappa[m.id] = x; m.id = x; }); c.aperture.forEach(a => { a.id = nid('a'); a.muro = mappa[a.muro]; }); c.locali.forEach(l => l.id = nid('l')); c.pilastri.forEach(l => l.id = nid('c')); return c; }
return { arr, nid, TIPI_AP, CAT, MISURE, misuraPer, vuoto, pianoNuovo, pac, inf, spess, spSolaio, spSotto, trasmittanza, massa, quote, hMuro, asse, geo, misure, tetto, solidi, computo, taglia, spostaTesta, togli, muovi, scala, sovrapponi, daRiconoscimento, duplica };
});
