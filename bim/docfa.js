/* PLANIMETRIA CATASTALE PER IL DOCFA
   Dal modello (stato di progetto) a un disegno spoglio, come lo vuole il Vademecum
   Docfa (par. 3.2): muri delimitati da linee continue e mai riempiti, porte, finestre,
   scale, balconi, nome di cucina e accessori, piano, altezza, nord; niente quote, arredi,
   retini, nominativi. Tutto in metri, sullo strato 0, dentro il foglio della scheda.
   Le scelte stanno nel modello: M.docfa (scala, foglio, nord) e, per ogni piano, p.docfa
   { titolo, h, no, nomi:[{id,t,x,y}], est:[{id,p}], linee:[{id,a,b,tr}], altri:[{x,y,k}], ing:{} } */
(function (radice, fab) { if (typeof module === 'object' && module.exports) module.exports = fab(require('./geometria.js'), require('./modello.js'), require('./scale.js'), require('./raster.js')); else radice.BIM_DOC = fab(radice.BIM_GEO, radice.BIM_MOD, radice.BIM_SCA, radice.BIM_RAS); })(this, function (G, MD, SC, RAS) {
'use strict';
const { sub, som, per, dot, dist, vers } = G;
/* la parte utile della scheda, in metri di carta: A4 come la stampa il Docfa */
const FOGLI = { A4: [0.195, 0.235], A3: [0.405, 0.235] }, SCALE = [50, 100, 200, 500];
const FUORI = /balcon|terraz|loggia|portic|tettoia|giardin|cort[ei]\b|lastric|patio/i, CUCINA = /cucin|cottura|^k$/i, PRINCIPALI = /soggiorn|salott|salon|\bsala\b|pranzo|tinello|camera|letto|studio|cameretta|living/i;
const TR = { '': 'Linea continua', tt: 'Tratteggiata: altezza 1,50 m', tp: 'Tratto e punto: confine' };
const it = v => Number(v).toFixed(2).replace('.', ',');
/* «Camera 14,20 mq h=2,70» → «CAMERA» */
const pulito = t => String(t || '').replace(/\bh\s*[.=:].*$/i, '').replace(/\(?\s*(\b(mq|m²|m2)\s*[\d.,]+|\d[\d.,]*\s*(mq\b|m²|m2\b)|\s\d+[.,]\d+\s*$)\s*\)?/gi, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
const finto = t => /^LOCALE( \d+)?$/i.test(String(t || '').trim());
const dentro = (q, m) => m.some(x => G.dentroPoli(q, x));

/* ---- un piano ---- */
/* tipo di ogni locale: '' dell'unita', 'comune' (vano scala, si disegna), 'altra' (altra unita', non si disegna) */
function locali(p) { const g = MD.geo(p), D = p.docfa || {}; return g.locali.map(l => { const a = (D.altri || []).find(q => G.dentroPoli([q.x, q.y], l.poli)); return { l, i: l.i, k: a ? a.k : /comun|condomin/i.test(l.nome) ? 'comune' : '' }; }); }
/* i nomi come sono sul progetto: quelli dei locali al centro, quelli dei balconi nel balcone */
function nomiProgetto(p) { const g = MD.geo(p), D = p.docfa || {}, L = locali(p), est = D.est || [], out = [], dati = new Set();
  L.forEach(({ l, k }) => { if (l.d) dati.add(l.d.id); if (k === 'altra') return; const qui = p.locali.filter(x => G.dentroPoli([x.x, x.y], l.poli)), hl = MD.altezzaLocale(p, l), h = Math.abs(hl - p.h) > 0.004 ? 'H = ' + it(hl) + ' m' : '';
    const uno = qui.length < 2; if (!qui.length || finto(l.nome) && uno) { if (h) out.push({ id: 'h' + (l.d ? l.d.id : 'z' + l.i), t: h, x: l.c[0], y: l.c[1] }); return; }
    qui.forEach(x => { dati.add(x.id); const t = pulito(x.nome); if (!t || finto(t)) return; out.push({ id: 'n' + x.id, t: t + (h && uno ? '\n' + h : ''), x: uno ? l.c[0] : x.x, y: uno ? l.c[1] : x.y }); }); });
  est.forEach(e => { const x = p.locali.find(q => G.dentro([q.x, q.y], e.p)), c = G.centro([e.p]); if (x) dati.add(x.id); out.push({ id: 'e' + e.id, t: x && pulito(x.nome) || 'BALCONE', x: c[0], y: c[1] }); });
  p.locali.forEach(x => { if (!dati.has(x.id) && FUORI.test(x.nome) && !g.locali.some(l => G.dentroPoli([x.x, x.y], l.poli)) && !dentro([x.x, x.y], g.veri)) out.push({ id: 'n' + x.id, t: pulito(x.nome), x: x.x, y: x.y }); });
  const alt = L.filter(z => z.k === 'altra').sort((a, b) => b.l.area - a.l.area)[0]; if (alt) out.push({ id: 'altra', t: 'ALTRA U.I.U.', x: alt.l.c[0], y: alt.l.c[1] });
  return out; }
const nomi = p => (p.docfa && p.docfa.nomi) || nomiProgetto(p);
/* le aperture e che cosa hanno dai due lati. L'ingresso, se non lo dice una persona, e' una
   porta sola per piano: meglio se da' sulla scala comune o sul locale «ingresso» */
function aperture(p) { const g = MD.geo(p), L = locali(p), ing = (p.docfa || {}).ing || {}, lato = i => i === null ? 'muro' : i < 0 ? 'fuori' : L[i].k || 'mia'; const out = g.ap.map(a => { const { u, n } = a.g.asse, A = lato(a.verso[0]), B = lato(a.verso[1]), si = A === 'mia' || B === 'mia', altro = A === 'mia' ? B : A, dentro = a.verso[A === 'mia' ? 0 : 1], puo = si && altro !== 'mia', x = { a, u, n, s: a.g.m.s, si, vede: si || A === 'comune' || B === 'comune', verso: A === 'mia' ? 1 : -1, puo, ingresso: puo && !!ing[a.o.id] };
    x.voto = !puo || altro === 'muro' || a.o.tipo !== 'porta' || ing[a.o.id] === false ? -1 : (altro === 'comune' ? 4 : 0) + (/ingress|atrio/i.test(L[dentro].l.nome) ? 3 : 0) + (a.g.esterno ? 1 : 0) + Math.min(1, a.g.m.s) + (a.o.l > 0.85 ? 0.5 : 0); return x; });
  if (!out.some(x => x.ingresso)) { const m = out.reduce((b, x) => x.voto >= 0 && (!b || x.voto > b.voto) ? x : b, null); if (m) m.ingresso = true; } return out; }
/* il poligono allargato di d */
function gonfia(poli, d) { const r = [poli[0]]; G.aper(poli[0]).forEach((a, i, R) => { const b = R[(i + 1) % R.length], l = dist(a, b); if (l < 1e-4) return; const u = per(vers(sub(b, a)), d), n = [-u[1], u[0]]; r.push([sub(sub(a, u), n), sub(som(b, u), n), som(som(b, u), n), som(sub(a, u), n)]); }); return G.unione(r.map(x => [x])); }
/* la pianta di un piano, nelle sue coordinate. Linee {t:'l',a,b,tr}, scritte {t:'t',p,x,h}, frecce comprese */
function pianta(M, ip, k) { const V = MD.vista(M, 'progetto'), p = V.piani[ip], g = MD.geo(p), D = p.docfa || {}, L = locali(p), out = [], l = (a, b, tr) => { if (dist(a, b) > 0.002) out.push(tr ? { t: 'l', a, b, tr } : { t: 'l', a, b }); }, anello = (r, tr) => r.forEach((a, i) => l(a, r[(i + 1) % r.length], tr));
  const AP = aperture(p), mie = L.filter(x => x.k !== 'altra'), altri = mie.length && mie.length < L.length;
  let muri = g.veri; if (altri && muri.length) { const d = Math.min(0.7, Math.max(...p.muri.filter(m => !m.virt).map(m => m.s), 0.1) + 0.03); muri = G.intersezione(muri, G.unione(mie.map(x => gonfia(x.l.poli, d)).reduce((a, m) => a.concat(m), []))); }
  const cassa = a => { const h = a.s / 2 + 0.004, w = a.a.o.l / 2, P = (x, y) => som(som(a.a.c, per(a.u, x)), per(a.n, y)); return MD.sgu(a.a.o, a.s) ? MD.vano(a.a) : [P(-w, -h), P(w, -h), P(w, h), P(-w, h)]; }, buchi = AP.filter(a => a.vede || !altri);
  if ((buchi.length || g.nic.length) && muri.length) muri = G.differenza(muri, G.unione(buchi.map(a => [cassa(a)]).concat(g.nic.map(a => [MD.vano(a)]))));
  muri.forEach(q => q.forEach(r => anello(G.pulisci(r))));
  buchi.forEach(x => { const w = x.a.o.l / 2, P = (a, b) => som(som(x.a.c, per(x.u, a)), per(x.n, b)), h = x.s / 2, T = x.a.o.tipo, sg = MD.sgu(x.a.o, x.s), yi = MD.yInf(x.a.o, x.s); [-1, 1].forEach(v => { const s = sg && sg.lato === v; l(P(-w - (s ? sg.a : 0), v * h), P(w + (s ? sg.b : 0), v * h)); });
    if ((T === 'finestra' || T === 'portafinestra') && x.s > 0.12) { const m = Math.min(0.025, x.s / 8); l(P(-w, yi - m), P(w, yi - m)); l(P(-w, yi + m), P(w, yi + m)); }
    if (x.ingresso) { const v = -x.verso, a = h + 0.65, f = 0.24; l(P(0, v * a), P(0, -v * a)); l(P(0, v * h), P(f, v * (h + 0.4))); l(P(f, v * (h + 0.4)), P(-f, v * (h + 0.4))); l(P(-f, v * (h + 0.4)), P(0, v * h)); }
    else if (T === 'portafinestra') l(P(0, h + 0.3), P(0, -h - 0.3)); });
  /* scale: i gradini una volta sola e la linea di chi sale */
  const sc = (p.scale || []).concat(ip ? (V.piani[ip - 1].scale || []).filter(s => s.foro !== false && !(p.scale || []).some(z => dist(z.p, s.p) < 0.6)) : []), vista = new Set(); sc.forEach(s => { if (altri && !mie.some(x => G.dentroPoli(G.centro(SC.impronta(s)[0]), x.l.poli))) return; SC.pezzi(s).forEach(z => { const r = G.aper(z.p); r.forEach((a, i) => { const b = r[(i + 1) % r.length], c = [a, b].map(q => q.map(v => Math.round(v * 200)).join()).sort().join('|'); if (vista.has(c)) return; vista.add(c); l(a, b); }); });
    const c = SC.cammino(s); c.forEach((q, i) => { if (i) l(c[i - 1], q); }); if (c.length > 1) { const f = c[c.length - 1], u = vers(sub(f, c[c.length - 2])), n = [-u[1], u[0]]; [1, -1].forEach(v => l(f, som(sub(f, per(u, 0.2)), per(n, v * 0.1)))); } });
  /* balconi, logge, corti: il bordo che non e' gia' un muro */
  (D.est || []).forEach(e => { const m = g.sagoma.length ? G.differenza([[G.anello(e.p)]], g.sagoma) : [[e.p]]; m.forEach(q => { if (G.area(q[0]) < 0.05) return; const r = G.pulisci(q[0], 0.004); r.forEach((a, i) => { const b = r[(i + 1) % r.length], c = per(som(a, b), 0.5); if (!g.sagoma.some(s => s.some(z => { z = G.aper(z); return z.some((x, j) => G.distSeg(c, x, z[(j + 1) % z.length]) < 0.012); }))) l(a, b); }); }); });
  (D.linee || []).forEach(x => { l(x.a, x.b, x.tr || ''); if (x.tr === 'tt') out.push({ t: 't', p: som(per(som(x.a, x.b), 0.5), [0, 0.3 * k]), x: 'h = m 1,50', h: 0.2 * k }); });
  nomi(p).forEach(n => { const R = String(n.t || '').split('\n').filter(x => x.trim()); let righe = R; const z = R.length === 1 && g.locali.find(q => G.dentroPoli([n.x, n.y], q.poli)); if (z && / /.test(R[0])) { const largo = spazio([n.x, n.y], z.poli); if (R[0].length * 0.17 * k > largo * 0.95) righe = aCapo(R[0]); } righe.forEach((x, i) => out.push({ t: 't', p: [n.x, n.y + ((righe.length - 1) / 2 - i) * 0.34 * k], x: x.trim(), h: 0.2 * k, nome: n.id })); });
  return { D: out, p, titolo: titolo(p), h: altezza(p) }; }
function spazio(q, poli) { let a = Infinity, b = Infinity; poli.forEach(r => { r = G.aper(r); r.forEach((x, i) => { const y = r[(i + 1) % r.length]; if ((x[1] > q[1]) === (y[1] > q[1])) return; const v = x[0] + (y[0] - x[0]) * (q[1] - x[1]) / (y[1] - x[1]) - q[0]; if (v > 0) a = Math.min(a, v); else b = Math.min(b, -v); }); }); return a + b; }
function aCapo(t) { const w = t.split(' '); let b = null; for (let i = 1; i < w.length; i++) { const x = [w.slice(0, i).join(' '), w.slice(i).join(' ')], m = Math.max(x[0].length, x[1].length); if (!b || m < b.m) b = { m, x }; } return b.x; }
const titolo = p => { const D = p.docfa || {}; return D.titolo !== undefined ? D.titolo : String(p.nome || '').toUpperCase(); }, altezza = p => { const D = p.docfa || {}; return D.h !== undefined ? D.h : 'H = ' + it(p.h) + ' m'; };
/* il nord del disegno: cerchio, ago e la lettera. a = gradi in senso orario dall'alto del foglio */
function nord(c, k, a) { const t = -(a || 0) * Math.PI / 180, P = (x, y) => som(c, [(x * Math.cos(t) - y * Math.sin(t)) * k, (x * Math.sin(t) + y * Math.cos(t)) * k]), l = (a, b) => ({ t: 'l', a, b, nord: 1 }), A = P(0, 2), B = P(0.77, -1.62), C = P(-0.77, -1.2), O = P(0, 0); return [{ t: 'c', c, r: 0.94 * k, nord: 1 }, l(A, B), l(B, O), l(O, C), l(C, A), l(A, O), l(O, P(0, -2)), { t: 't', p: P(0, 2.7), x: 'N', h: 0.9 * k, nord: 1 }]; }
const ingombro = D => { const q = []; D.forEach(d => { if (d.t === 'l') q.push(d.a, d.b); else if (d.t === 'c') q.push(sub(d.c, [d.r, d.r]), som(d.c, [d.r, d.r])); else { const w = d.x.length * d.h * 0.42; q.push([d.p[0] - w, d.p[1] - d.h / 2], [d.p[0] + w, d.p[1] + d.h / 2]); } }); return q.length ? G.riq(q) : [0, 0, 1, 1]; };
const sposta = (D, v) => D.map(d => d.t === 'l' ? Object.assign({}, d, { a: som(d.a, v), b: som(d.b, v) }) : d.t === 'c' ? Object.assign({}, d, { c: som(d.c, v) }) : Object.assign({}, d, { p: som(d.p, v) }));

/* ---- il foglio ---- */
/* mette le piante sul foglio, in fila o in colonna, col nord in un angolo libero */
function impagina(P, W, H, k, gradi) { const m = 1.2 * k, tit = 4.4 * k, vuoto = 2.2 * k, T = P.map(x => { const r = x.r; return { x, w: Math.max(r[2] - r[0], x.titolo.length * 0.55 * k), h: r[3] - r[1] + tit }; }), angoli = [[W - 3.9 * k, 3.6 * k], [3.9 * k, 3.6 * k], [W - 3.9 * k, H - 3.9 * k], [3.9 * k, H - 3.9 * k]]; let ultimo = null;
  for (let c = 1; c <= P.length; c++) { const righe = []; for (let i = 0; i < T.length; i += c) righe.push(T.slice(i, i + c)); const w = Math.max(...righe.map(r => r.reduce((a, t) => a + t.w, 0) + vuoto * (r.length - 1))), h = righe.reduce((a, r) => a + Math.max(...r.map(t => t.h)), 0) + vuoto * (righe.length - 1);
    for (const giu of [6.8 * k, m]) { const Y = H - m - giu, sta = w <= W - 2 * m && h <= Y; let y = giu + (Y + h) / 2; const pos = []; righe.forEach(r => { const hr = Math.max(...r.map(t => t.h)), wr = r.reduce((a, t) => a + t.w, 0) + vuoto * (r.length - 1); let x = (W - wr) / 2; r.forEach(t => { pos.push({ x: t.x, v: [x + t.w / 2 - (t.x.r[0] + t.x.r[2]) / 2, y - t.h - t.x.r[1]], box: [x, y - t.h, x + t.w, y] }); x += t.w + vuoto; }); y -= hr + vuoto; });
      const a = angoli.find(a => !pos.some(p => p.box[0] < a[0] + 3.1 * k && p.box[2] > a[0] - 3.1 * k && p.box[1] < a[1] + 3.1 * k && p.box[3] > a[1] - 3.1 * k)), o = { pos, sta: sta && !!a, nord: a || angoli[0] }; if (o.sta) return o; if (!ultimo || (sta && !ultimo.dentro)) ultimo = Object.assign(o, { dentro: sta }); } }
  return ultimo; }
/* tutte le schede: una con tutti i piani, o una per piano */
function schede(M) { const O = M.docfa || {}, si = M.piani.map((p, i) => i).filter(i => !(M.piani[i].docfa || {}).no && (M.piani[i].muri.length || (M.piani[i].docfa || {}).est)), gruppi = O.per === 'piano' ? si.map(i => [i]) : si.length ? [si] : [], scale = O.scala ? [Number(O.scala)] : [200, 500], fogli = O.foglio ? [O.foglio] : ['A4', 'A3'];
  return gruppi.map(ii => { let r = null; for (const s of scale) for (const f of fogli) { if (r && r.sta) break; const k = s / 200, W = FOGLI[f][0] * s, H = FOGLI[f][1] * s, P = ii.map(i => { const x = pianta(M, i, k); x.i = i; x.r = ingombro(x.D); return x; }), g = impagina(P, W, H, k, O.nord); if (!r || g.sta) { const D = []; g.pos.forEach(({ x, v, box }) => { const c = (box[0] + box[2]) / 2, y = x.r[3] + v[1]; D.push(...sposta(x.D, v).map(d => Object.assign(d, { ip: x.i }))); if (x.titolo) D.push({ t: 't', p: [c, y + 3.4 * k], x: x.titolo, h: 0.6 * k, ip: x.i }); if (x.h) D.push({ t: 't', p: [c, y + 1.9 * k], x: x.h, h: 0.6 * k, ip: x.i }); }); D.push(...nord(g.nord, k, O.nord)); r = { D, W, H, k, scala: s, foglio: f, sta: g.sta, piani: g.pos.map(q => ({ i: q.x.i, v: q.v })), nome: ii.length === 1 ? P[0].titolo : 'PLANIMETRIA' }; } }
    return r; }); }

/* ---- controlli del Vademecum ---- */
function controlli(M) { const V = MD.vista(M, 'progetto'), O = M.docfa || {}, out = [], S = schede(M), P = V.piani.filter(p => !(p.docfa || {}).no && p.muri.length), tutti = P.reduce((a, p) => a.concat(nomi(p)), []);
  if (!P.length) return [{ g: 1, t: 'Nessun piano da disegnare.' }];
  if (O.nord === undefined) out.push({ g: 1, t: 'Indica il nord: adesso punta verso l’alto del foglio, ma nessuno l’ha confermato.' });
  if (S.some(s => !s.sta)) out.push({ g: 1, t: 'Il disegno non sta nel foglio: scegli una scheda per piano, un foglio più grande o un’altra scala.' });
  if (!tutti.some(n => CUCINA.test(n.t))) out.push({ g: 0, t: 'Non c’è scritto dov’è la cucina: se è un’abitazione il nome «CUCINA» (o «K») è obbligatorio.' });
  P.forEach(p => { const n = titolo(p), dove = p.nome || 'Piano'; const senza = locali(p).filter(x => !x.k && !nomi(p).some(q => q.t.trim() && !/^H =/.test(q.t) && G.dentroPoli([q.x, q.y], x.l.poli))).length; if (senza) out.push({ g: 0, t: dove + ': ' + (senza === 1 ? 'un locale è senza nome' : senza + ' locali sono senza nome') + '. Va bene per camere e soggiorno; ingresso, corridoio, bagni, ripostigli e gli altri accessori il nome lo devono avere.' });
    if (!n.trim()) out.push({ g: 1, t: dove + ': manca l’indicazione del piano.' }); else if (/sottotett|rialzat|ammezzat/i.test(n) && !/interrat|terra|prim|second|terz|quart|quint|sest|settim|ottav|nono|decimo/i.test(n)) out.push({ g: 1, t: '«' + n + '» da solo non è ammesso: scrivi anche il piano, per esempio «PIANO SECONDO (SOTTOTETTO)».' });
    if (!altezza(p).trim()) out.push({ g: 0, t: dove + ': manca l’altezza dei locali.' }); });
  if (!P.some(p => aperture(p).some(a => a.ingresso)) && P.some(p => aperture(p).length)) out.push({ g: 0, t: 'Non è segnata la porta d’ingresso: clicca la porta sul disegno e spunta «Ingresso».' });
  return out; }

/* ---- DXF R12 in metri, tutto sullo strato 0 come nell'esempio dello studio ---- */
function dxf(s) { const o = [], w = (...a) => o.push(...a), f = v => (Math.round(v * 1e5) / 1e5).toString(), tr = { tt: 'TRATTEGGIO', tp: 'TRATTOPUNTO' }, k = s.k;
  w(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$DWGCODEPAGE', 3, 'ANSI_1252', 9, '$INSUNITS', 70, 6, 9, '$EXTMIN', 10, 0, 20, 0, 30, 0, 9, '$EXTMAX', 10, f(s.W), 20, f(s.H), 30, 0, 9, '$LIMMIN', 10, 0, 20, 0, 9, '$LIMMAX', 10, f(s.W), 20, f(s.H), 0, 'ENDSEC');
  w(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LTYPE', 70, 3, 0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, 0, 0, 'LTYPE', 2, tr.tt, 70, 0, 3, '__ __ __', 72, 65, 73, 2, 40, f(0.45 * k), 49, f(0.3 * k), 49, f(-0.15 * k), 0, 'LTYPE', 2, tr.tp, 70, 0, 3, '__ . __ .', 72, 65, 73, 4, 40, f(0.9 * k), 49, f(0.6 * k), 49, f(-0.15 * k), 49, 0, 49, f(-0.15 * k), 0, 'ENDTAB');
  w(0, 'TABLE', 2, 'LAYER', 70, 1, 0, 'LAYER', 2, '0', 70, 0, 62, 7, 6, 'CONTINUOUS', 0, 'ENDTAB', 0, 'TABLE', 2, 'STYLE', 70, 1, 0, 'STYLE', 2, 'STANDARD', 70, 0, 40, 0, 41, 1, 50, 0, 71, 0, 42, 0.2, 3, 'arial.ttf', 4, '', 0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
  s.D.forEach(d => { if (d.t === 'l') { w(0, 'LINE', 8, '0'); if (d.tr) w(6, tr[d.tr]); w(10, f(d.a[0]), 20, f(d.a[1]), 30, 0, 11, f(d.b[0]), 21, f(d.b[1]), 31, 0); } else if (d.t === 'c') w(0, 'CIRCLE', 8, '0', 10, f(d.c[0]), 20, f(d.c[1]), 30, 0, 40, f(d.r)); else w(0, 'TEXT', 8, '0', 10, f(d.p[0]), 20, f(d.p[1]), 30, 0, 40, f(d.h), 1, d.x, 7, 'STANDARD', 72, 1, 11, f(d.p[0]), 21, f(d.p[1]), 31, 0, 73, 2); });
  w(0, 'ENDSEC', 0, 'EOF'); const t = (o.join('\r\n') + '\r\n').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-'), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); b[i] = c < 256 ? c : 63; } return b; }

/* ---- balconi e logge letti dal disegno ----
   id = {w,h,d} (1 = segno scuro), t = {ox,oy,mpp}. Si parte da dove c'e' scritto «balcone» e
   da fuori di ogni portafinestra e si allaga fin dove il disegno e i muri lo fermano. */
function esterni(id, t, p) { const { w, h } = id, g = MD.geo(p), X = q => [Math.round((q[0] - t.ox) / t.mpp), Math.round((t.oy - q[1]) / t.mpp)], b = new Uint8Array(w * h), out = [], preso = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (id.d[y * w + x]) { b[y * w + x] = 1; if (x + 1 < w) b[y * w + x + 1] = 1; if (y + 1 < h) b[(y + 1) * w + x] = 1; }
  g.M.forEach(m => { if (m.m.virt) return; const r = m.ret.map(X), q = G.riq(r); for (let y = Math.max(0, q[1]); y <= Math.min(h - 1, q[3]); y++) for (let x = Math.max(0, q[0]); x <= Math.min(w - 1, q[2]); x++) if (G.dentro([x + 0.01, y + 0.01], r)) b[y * w + x] = 1; });
  const semi = p.locali.filter(l => FUORI.test(l.nome)).map(l => [l.x, l.y]); g.ap.forEach(a => { if (!['portafinestra', 'finestra'].includes(a.o.tipo) || !a.g.esterno) return; semi.push(Object.assign(som(a.c, per(a.g.asse.n, a.g.latoEst * (a.g.m.s / 2 + 0.35))), { fin: a.o.tipo === 'finestra', u: a.g.asse.u })); });
  /* davanti a una finestra il balcone va solo se e' un rettangolo poco profondo; un triangolo e' il segno a croce di un vuoto */
  const buono = (c, fin) => { const o = G.riqOrientato(c), A = G.area(c), pieno = A / (o.l * o.w || 1); return pieno > (fin ? 0.85 : 0.6) && (!fin || (o.w < 2.6 && o.w > 0.7 && A > 1.2 && A < 30)); }; semi.sort((a, b) => (a.fin ? 1 : 0) - (b.fin ? 1 : 0));
  /* riempie da un punto fino alle linee; -1 se scappa fuori dal foglio */
  const max = 200 / (t.mpp * t.mpp), allaga = (i0, m) => { const st = [i0]; m[i0] = 1; let n = 0; while (st.length) { const i = st.pop(), x = i % w, y = (i - x) / w; n++; if (x < 1 || y < 1 || x > w - 2 || y > h - 2 || n > max) return -1; for (const j of [i - 1, i + 1, i - w, i + w]) if (!m[j] && !b[j]) { m[j] = 1; st.push(j); } } return n; };
  semi.forEach(q => { if (g.locali.some(l => G.dentroPoli(q, l.poli))) return; const [x0, y0] = X(q); let i0 = -1; for (let r = 0; r < 8 && i0 < 0; r++) for (const [a, c] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r]]) { const x = x0 + a, y = y0 + c; if (x > 0 && y > 0 && x < w - 1 && y < h - 1 && !b[y * w + x]) { i0 = y * w + x; break; } } if (i0 < 0 || preso[i0]) return;
    const m = new Uint8Array(w * h), n = allaga(i0, m); if (n < 0) return; let tot = n;
    /* le piastrelle disegnate lo dividono in strisce: si riuniscono quelle accanto con la stessa profondita' */
    if (q.u) { const N = [-q.u[1], q.u[0]], mis = k => { let a = 1e9, z = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < k.length; i++) if (k[i]) { const x = i % w, y = -(i - x) / w, u = x * q.u[0] + y * q.u[1], v = x * N[0] + y * N[1]; if (u < a) a = u; if (u > z) z = u; if (v < c) c = v; if (v > d) d = v; } return [a, z, c, d]; }; let E = mis(m), quante = 0; const cm = c => c / 100 / t.mpp, stretta = (E[1] - E[0]) * (E[3] - E[2]) * 0.8 < n && n * t.mpp * t.mpp < 3;
      for (let fatto = stretta; fatto && quante < 60;) { fatto = false; for (const v of [0, 1]) for (const p of [0.5, 0.25, 0.75, 0.12, 0.88]) { let preso1 = false; for (const o of [3, 5, 8, 11]) { const U = v ? E[1] + o : E[0] - o, V = E[2] + (E[3] - E[2]) * p, x = Math.round(U * q.u[0] + V * N[0]), y = Math.round(-(U * q.u[1] + V * N[1])), i = y * w + x; if (x < 1 || y < 1 || x > w - 2 || y > h - 2 || b[i] || m[i]) continue; const k = new Uint8Array(w * h), a = allaga(i, k); if (a < 0) break; const e = mis(k); if (Math.abs(e[2] - E[2]) > cm(12) || Math.abs(e[3] - E[3]) > cm(12) || a < (e[1] - e[0]) * (e[3] - e[2]) * 0.6) break; for (let z = 0; z < k.length; z++) if (k[z]) m[z] = 1; tot += a; E = [Math.min(E[0], e[0]), Math.max(E[1], e[1]), Math.min(E[2], e[2]), Math.max(E[3], e[3])]; quante++; fatto = preso1 = true; break; } if (preso1) break; } }
      if (quante) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const u = x * q.u[0] - y * q.u[1], v = x * N[0] - y * N[1]; if (u >= E[0] && u <= E[1] && v >= E[2] && v <= E[3]) m[y * w + x] = 1; } }
    if (tot * t.mpp * t.mpp < 0.6) return; for (let i = 0; i < m.length; i++) if (m[i]) preso[i] = 1;
    const c = RAS.poligoni(m, w, h).filter(r => G.areaS(r) > 0).sort((a, d) => G.area(d) - G.area(a))[0]; if (!c) return; const r = c.map(q => [t.ox + q[0] * t.mpp, t.oy - q[1] * t.mpp]), z = gonfia([r], 1.6 * t.mpp)[0]; if (z && buono(G.aper(z[0]), q.fin)) out.push({ p: G.pulisci(z[0], 0.01).map(q => q.map(v => Math.round(v * 1000) / 1000)) }); });
  return out; }
return { FOGLI, SCALE, TR, FUORI, PRINCIPALI, CUCINA, pulito, locali, nomi, nomiProgetto, aperture, pianta, schede, controlli, dxf, nord, ingombro, titolo, altezza, esterni, it };
});
