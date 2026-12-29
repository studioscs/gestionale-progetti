/* INQUADRAMENTO, solo conti: estratto di mappa, foto aerea, PRG, legenda e norme su una tavola fatta apposta.
   M.inq = {foglio, r: [{id, k: tipo, file, w, h (pixel), t titolo, nota, f metri per pixel, s scala di stampa,
   dpi, larg (mm, se non e' in scala), cr: [x0,y0,x1,y1] ritaglio in pixel, lotto: [[x,y]…] in pixel,
   ed: {x, y, ang} fabbricato del modello, nord: gradi o null}]}. Puo' mancare.
   Le immagini le carica sempre la persona. Senza scala misurata si scrive «fuori scala», mai una scala inventata. */
(function (radice, fab) { if (typeof module === 'object' && module.exports) module.exports = fab(require('./geometria.js'), require('./modello.js')); else radice.BIM_INQ = fab(radice.BIM_GEO, radice.BIM_MOD); })(this, function (G, MD) {
'use strict';
/* c = carta: ha scala, nord, lotto. lg = larghezza di partenza in mm */
const TIPI = { mappa: { n: 'Estratto di mappa catastale', b: 'estratto di mappa', i: '🗺️', c: 1, lg: 170, s: 2000 }, aerea: { n: 'Foto aerea', b: 'foto aerea', i: '🛰️', c: 1, lg: 170, s: 2000 }, prg: { n: 'Estratto del PRG', b: 'PRG', i: '🧭', c: 1, lg: 170, s: 2000 }, legenda: { n: 'Legenda del PRG', b: 'legenda', i: '☰', lg: 100 }, nta: { n: 'Norme tecniche di attuazione', b: 'norme tecniche di attuazione', i: '§', lg: 170 }, altro: { n: 'Altra immagine', b: 'altre immagini', i: '🖼️', c: 1, lg: 150, s: 2000 } }, ORDINE = Object.keys(TIPI), SCALE = [200, 500, 1000, 2000, 4000, 5000, 10000, 25000];
const tipo = r => TIPI[r.k] || TIPI.altro, n2 = (v, d) => v.toFixed(d === undefined ? 2 : d).replace('.', ','), esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ritaglio = r => { const c = r.cr; if (!c) return [0, 0, r.w, r.h]; const q = [Math.max(0, Math.min(c[0], c[2])), Math.max(0, Math.min(c[1], c[3])), Math.min(r.w, Math.max(c[0], c[2])), Math.min(r.h, Math.max(c[1], c[3]))]; return q[2] - q[0] > 5 && q[3] - q[1] > 5 ? q : [0, 0, r.w, r.h]; };
const inScala = r => !!(tipo(r).c && r.f > 0), scala = r => Number(r.s) > 0 ? Number(r.s) : tipo(r).s;
/* millimetri di carta per ogni pixel */
const mmPx = r => { const c = ritaglio(r); if (inScala(r)) return r.f * 1000 / scala(r); return larg(r) / (c[2] - c[0]); }, larg = r => { if (Number(r.larg) > 0) return Number(r.larg); const c = ritaglio(r), t = tipo(r); return t.c ? t.lg : Math.max(60, Math.min(t.lg, (c[2] - c[0]) * 25.4 / 130)); };
const mis = r => { const c = ritaglio(r), m = mmPx(r); return [(c[2] - c[0]) * m, (c[3] - c[1]) * m]; };
const titolo = r => (r.t || tipo(r).n) + (tipo(r).c ? inScala(r) ? ' - scala 1:' + scala(r) : ' - fuori scala' : '');
const ordina = R => R.map((r, i) => [r, i]).sort((a, b) => ORDINE.indexOf(a[0].k) - ORDINE.indexOf(b[0].k) || a[1] - b[1]).map(x => x[0]);
const riassunto = R => { const v = ORDINE.filter(k => R.some(r => r.k === k)).map(k => TIPI[k].b); return v.length > 1 ? v.slice(0, -1).join(', ') + ' e ' + v[v.length - 1] : v[0] || ''; }, scale = R => [...new Set(R.filter(inScala).map(scala))].sort((a, b) => a - b);

/* ---- il fabbricato del modello, visto dall'alto ---- */
function impronta(M) { const V = MD.haStati(M) ? MD.vista(M, 'progetto') : M, S = [].concat(...V.piani.map(p => MD.geo(p).sagoma.map(q => [G.anello(q[0])]))); return S.length ? G.unione(S).map(q => G.pulisci(q[0])) : []; }
/* in pixel dell'immagine: x, y = centro; ang = gradi, in senso antiorario */
function suImmagine(I, r) { if (!r.ed || !(r.f > 0) || !I.length) return []; const b = G.riq([].concat(...I)), c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], a = (Number(r.ed.ang) || 0) * Math.PI / 180; return I.map(q => q.map(p => { const x = p[0] - c[0], y = p[1] - c[1]; return [r.ed.x + (x * Math.cos(a) - y * Math.sin(a)) / r.f, r.ed.y - (x * Math.sin(a) + y * Math.cos(a)) / r.f]; })); }
const areaLotto = r => r.f > 0 && (r.lotto || []).length > 2 ? G.area(r.lotto) * r.f * r.f : null;
/* il lotto disegnato su una carta portato su un'altra: stessa forma e grandezza, al centro; poi si trascina */
function portaLotto(da, a) { if (!(da.f > 0 && a.f > 0) || (da.lotto || []).length < 3) return null; const b = G.riq(da.lotto), c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], q = ritaglio(a), z = [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2], k = da.f / a.f; return da.lotto.map(p => [z[0] + (p[0] - c[0]) * k, z[1] + (p[1] - c[1]) * k]); }
/* cosa manca prima di stampare */
function avvisi(R) { const o = []; R.forEach(r => { const n = '«' + (r.t || tipo(r).n) + '»'; if (tipo(r).c && r.k !== 'altro' && !(r.f > 0)) o.push(n + ' non ha la scala: esce con scritto «fuori scala».'); if (r.k === 'mappa' && !String(r.nota || '').trim()) o.push(n + ': scrivi foglio e particella.'); if (r.k === 'mappa' && !(r.lotto || []).length) o.push(n + ': il lotto non è evidenziato.'); const m = mis(r); if (Math.max(...m) > 400) o.push(n + ' occupa ' + n2(m[0], 0) + ' × ' + n2(m[1], 0) + ' mm: ritaglia la zona che serve.'); }); return o; }

/* ---- sul foglio: ogni immagine e' un blocco con titolo e nota sotto ---- */
const RIGA = 3.6, aCapo = (s, w) => { const n = Math.max(12, Math.floor(w / 1.45)), o = []; String(s || '').split('\n').forEach(z => { let c = ''; z.split(/\s+/).forEach(p => { if (c && (c + ' ' + p).length > n) { o.push(c); c = p; } else c = c ? c + ' ' + p : p; }); if (c) o.push(c); }); return o; };
const voci = (r, I) => [(r.lotto || []).length > 2 && ['lotto', 'Lotto'], suImmagine(I, r).length && ['ed', 'Fabbricato']].filter(Boolean);
const blocchi = (R, I) => ordina(R).map(r => { const m = mis(r), tt = aCapo(titolo(r), m[0] * 0.72), nn = aCapo(r.nota, m[0]); return { r, iw: m[0], ih: m[1], tt, nn, vv: voci(r, I), w: Math.max(m[0], 50) + 8, h: m[1] + 9 + tt.length * 4.6 + nn.length * RIGA + (voci(r, I).length ? 5 : 0) }; });
const via = (p, o, m, c) => p.map((q, i) => (i ? 'L' : 'M') + (o[0] + (q[0] - c[0]) * m).toFixed(2) + ' ' + (o[1] + (q[1] - c[1]) * m).toFixed(2)).join('') + 'Z';
/* taglia i contorni sul bordo dell'immagine */
const dentro = (p, c) => p.length > 2 ? G.intersezione([[G.anello(p)]], [[G.anello([[c[0], c[1]], [c[2], c[1]], [c[2], c[3]], [c[0], c[3]]])]]).map(q => G.aper(q[0])) : [];
const ST = { lotto: 'fill="#e53935" fill-opacity="0.22" stroke="#c00000" stroke-width="0.6"', ed: 'fill="#1f3864" fill-opacity="0.6" stroke="#1f3864" stroke-width="0.3"' };
/* sopra l'immagine: lotto, fabbricato, nord, scala grafica; e' disegnato in millimetri dal punto o */
function sopra(b, o, I, font) { const r = b.r, m = mmPx(r), c = ritaglio(r), F = font || 'Roboto', t = (x, y, s, h, a) => '<text x="' + x.toFixed(2) + '" y="' + y.toFixed(2) + '" font-family="' + F + '" font-size="' + h + '"' + (a || '') + '>' + esc(s) + '</text>'; let s = '';
  if ((r.lotto || []).length > 2) s += dentro(r.lotto, c).map(q => '<path d="' + via(q, o, m, c) + '" ' + ST.lotto + '/>').join(''); suImmagine(I, r).forEach(p => { s += dentro(p, c).map(q => '<path d="' + via(q, o, m, c) + '" ' + ST.ed + '/>').join(''); });
  if (tipo(r).c && r.nord !== null) { const a = (Number(r.nord) || 0) * Math.PI / 180, z = [o[0] + b.iw - 9, o[1] + 10], g = (x, y) => (z[0] + x * Math.cos(a) - y * Math.sin(a)).toFixed(2) + ' ' + (z[1] + x * Math.sin(a) + y * Math.cos(a)).toFixed(2), l = [z[0] + 6.4 * Math.sin(a), z[1] - 6.4 * Math.cos(a)]; s += '<path d="M' + (z[0] + 8) + ' ' + z[1] + 'A8 8 0 1 1 ' + (z[0] - 8) + ' ' + z[1] + 'A8 8 0 1 1 ' + (z[0] + 8) + ' ' + z[1] + 'Z" fill="#fff" fill-opacity="0.85"/><path d="M' + g(0, -4.6) + 'L' + g(2.4, 5) + 'L' + g(0, 3) + 'Z" fill="#000" stroke="#000" stroke-width="0.2"/><path d="M' + g(0, -4.6) + 'L' + g(-2.4, 5) + 'L' + g(0, 3) + 'Z" fill="#fff" stroke="#000" stroke-width="0.2"/>' + t(l[0], l[1] + 0.9, 'N', 2.6, ' font-weight="bold" text-anchor="middle"'); }
  if (inScala(r)) { const sc = scala(r), T = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].filter(v => v * 2000 / sc <= Math.min(60, b.iw * 0.45)).pop(); if (T) { const u = T * 1000 / sc, x = o[0] + 4, y = o[1] + b.ih - 4; s += '<path d="M' + (x - 2) + ' ' + (y - 6) + 'H' + (x + 2 * u + 9) + 'V' + (y + 2) + 'H' + (x - 2) + 'Z" fill="#fff" fill-opacity="0.85"/><path d="M' + x + ' ' + (y - 1.2) + 'h' + u + 'v1.2h-' + u + 'z" fill="#000" stroke="#000" stroke-width="0.15"/><path d="M' + (x + u) + ' ' + (y - 1.2) + 'h' + u + 'v1.2h-' + u + 'z" fill="#fff" stroke="#000" stroke-width="0.15"/>' + t(x, y - 2, '0', 2.2) + t(x + u, y - 2, String(T), 2.2, ' text-anchor="middle"') + t(x + 2 * u, y - 2, 2 * T + ' m', 2.2, ' text-anchor="middle"'); } }
  s += '<path d="M' + o[0] + ' ' + o[1] + 'h' + b.iw.toFixed(2) + 'v' + b.ih.toFixed(2) + 'h-' + b.iw.toFixed(2) + 'z" fill="none" stroke="#000" stroke-width="0.25"/>'; let y = o[1] + b.ih + 5; b.tt.forEach(z => { s += t(o[0], y, z, 3.6, ' font-weight="bold"'); y += 4.6; }); b.nn.forEach(z => { s += t(o[0], y - 0.4, z, 2.8); y += RIGA; });
  let x = o[0]; b.vv.forEach(([k, n]) => { s += '<path d="M' + x + ' ' + (y - 2.4) + 'h6v3h-6z" ' + ST[k] + '/>' + t(x + 7.5, y, n, 2.8); x += 12 + n.length * 1.7; }); return s; }
return { TIPI, ORDINE, SCALE, tipo, ritaglio, inScala, scala, mmPx, larg, mis, titolo, ordina, riassunto, scale, impronta, suImmagine, areaLotto, portaLotto, avvisi, blocchi, sopra, ST };
});
