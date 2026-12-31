/* DALLA SCANSIONE AI MURI (planimetrie catastali)
   La planimetria catastale e' un'immagine in bianco e nero e i muri sono
   disegnati a due linee, vuoti dentro. Si guarda il BIANCO: un locale e' una
   macchia larga, il corpo di un muro e' una macchia stretta chiusa fra due
   linee. Le strisce strette affiancate in mezzo a un muro sono una finestra,
   un rettangolino solo fra due muri e' la soglia di una porta, tante strisce
   uguali in fila sono i gradini di una scala. I tramezzi disegnati con un solo
   tratto grosso si tengono come pieni. Il risultato ha la stessa forma di
   quello del PDF vettoriale: da li' in poi il riconoscitore e' lo stesso. */
(function (radice, fab) { if (typeof module === 'object' && module.exports) module.exports = fab(require('./geometria.js'), require('./scale.js')); else radice.BIM_RAS = fab(radice.BIM_GEO, radice.BIM_SCA); })(this, function (G, SC) {
'use strict';
/* componenti connesse (4 vicini) dei punti uguali a v */
function componenti(img, w, h, v) { const otto = v === 1;   /* il nero si tocca anche in diagonale, il bianco no */ const lab = new Int32Array(w * h), st = new Int32Array(w * h), out = [null]; let n = 0;
  for (let i = 0; i < w * h; i++) { if (lab[i] || img[i] !== v) continue; n++; let t = 0; st[t++] = i; lab[i] = n; const o = { id: n, n: 0, x0: w, y0: h, x1: 0, y1: 0, bordo: false };
    while (t) { const p = st[--t], x = p % w, y = (p - x) / w; o.n++; if (x < o.x0) o.x0 = x; if (x > o.x1) o.x1 = x; if (y < o.y0) o.y0 = y; if (y > o.y1) o.y1 = y;
      if (!x || !y || x === w - 1 || y === h - 1) o.bordo = true;
      if (x && !lab[p - 1] && img[p - 1] === v) { lab[p - 1] = n; st[t++] = p - 1; } if (x < w - 1 && !lab[p + 1] && img[p + 1] === v) { lab[p + 1] = n; st[t++] = p + 1; }
      if (y && !lab[p - w] && img[p - w] === v) { lab[p - w] = n; st[t++] = p - w; } if (y < h - 1 && !lab[p + w] && img[p + w] === v) { lab[p + w] = n; st[t++] = p + w; }
      if (otto) for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const X = x + dx, Y = y + dy, q = Y * w + X; if (X >= 0 && Y >= 0 && X < w && Y < h && !lab[q] && img[q] === v) { lab[q] = n; st[t++] = q; } } }
    out.push(o); }
  return { lab, c: out }; }
/* distanza dal punto piu' vicino di valore diverso (chamfer 3-4, in pixel) */
function distanza(img, w, h, v) { const d = new Float32Array(w * h), I = 1e6; for (let i = 0; i < w * h; i++) d[i] = img[i] === v ? I : 0; const a = 1, b = 1.36;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let m = d[i]; if (!m) continue; if (x) m = Math.min(m, d[i - 1] + a); if (y) { m = Math.min(m, d[i - w] + a); if (x) m = Math.min(m, d[i - w - 1] + b); if (x < w - 1) m = Math.min(m, d[i - w + 1] + b); } d[i] = m; }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; let m = d[i]; if (!m) continue; if (x < w - 1) m = Math.min(m, d[i + 1] + a); if (y < h - 1) { m = Math.min(m, d[i + w] + a); if (x) m = Math.min(m, d[i + w - 1] + b); if (x < w - 1) m = Math.min(m, d[i + w + 1] + b); } d[i] = m; }
  return d; }
function dilata(m, w, h, r) { let a = m; for (let k = 0; k < r; k++) { const b = new Uint8Array(a); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (a[i]) continue; if ((x && a[i - 1]) || (x < w - 1 && a[i + 1]) || (y && a[i - w]) || (y < h - 1 && a[i + w]) || (k % 2 && ((x && y && a[i - w - 1]) || (x < w - 1 && y && a[i - w + 1]) || (x && y < h - 1 && a[i + w - 1]) || (x < w - 1 && y < h - 1 && a[i + w + 1])))) b[i] = 1; } a = b; } return a; }
/* contorni di una maschera, sugli spigoli dei pixel */
function contorni(m, w, h) { const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x] ? 1 : 0, visti = new Uint8Array((w + 1) * (h + 1) * 4), out = [];
  const D = [[1, 0], [0, 1], [-1, 0], [0, -1]];   /* il pieno resta a destra del verso (y in giu') */
  const lato = (x, y, d) => d === 0 ? on(x, y) && !on(x, y - 1) : d === 1 ? on(x - 1, y) && !on(x, y) : d === 2 ? on(x - 1, y - 1) && !on(x - 1, y) : on(x, y - 1) && !on(x - 1, y - 1);
  for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) { if (!lato(x, y, 0) || visti[(y * (w + 1) + x) * 4]) continue; let cx = x, cy = y, d = 0; const p = [];
    for (let g = 0; g < 4e6; g++) { const k = (cy * (w + 1) + cx) * 4 + d; if (visti[k]) break; visti[k] = 1; p.push([cx, cy]); cx += D[d][0]; cy += D[d][1]; const s = (d + 3) % 4, r = (d + 1) % 4; if (lato(cx, cy, r)) d = r; else if (lato(cx, cy, d)) { /* dritto */ } else d = s; }
    if (p.length > 3) out.push(p); }
  return out; }
/* da catena di pixel a poligono di lati dritti: Douglas-Peucker, poi ogni lato si
   ricalcola sui suoi punti (minimi quadrati) e gli spigoli sono gli incroci */
function raddrizza(c, tol) { const n = c.length; let a = 0, b = 0, m = -1; for (let i = 0; i < n; i++) { const d = G.dist(c[0], c[i]); if (d > m) { m = d; b = i; } } m = -1; for (let i = 0; i < n; i++) { const d = G.dist(c[b], c[i]); if (d > m) { m = d; a = i; } }
  if (m < 3) return null; const P = i => c[((i % n) + n) % n], keep = [];
  const dp = (i, j) => { let mx = 0, q = -1; const A = P(i), B = P(j); for (let k = i + 1; k < j; k++) { const d = G.distSeg(P(k), A, B); if (d > mx) { mx = d; q = k; } } if (mx > tol) { dp(i, q); keep.push(q); dp(q, j); } };
  if (a > b) [a, b] = [b, a]; keep.push(a); dp(a, b); keep.push(b); dp(b, a + n); const L = [];
  for (let i = 0; i < keep.length; i++) { const s = keep[i], e = i + 1 < keep.length ? keep[i + 1] : keep[0] + n, len = e - s; const t = Math.min(Math.floor(len * 0.12), 4); let sx = 0, sy = 0, q = 0; for (let k = s + t; k <= e - t; k++) { const p = P(k); sx += p[0]; sy += p[1]; q++; } const mx = sx / q, my = sy / q; let xx = 0, xy = 0, yy = 0; for (let k = s + t; k <= e - t; k++) { const p = P(k), x = p[0] - mx, y = p[1] - my; xx += x * x; xy += x * y; yy += y * y; }
    const an = 0.5 * Math.atan2(2 * xy, xx - yy); let u = q > 2 ? [Math.cos(an), Math.sin(an)] : G.vers(G.sub(P(e), P(s))); if (G.dot(u, G.sub(P(e), P(s))) < 0) u = [-u[0], -u[1]]; L.push({ o: [mx, my], u, l: G.dist(P(s), P(e)), v: P(s) }); }
  return L; }
/* direzioni dominanti: i lati quasi paralleli diventano paralleli davvero */
function allinea(tutti, soglia) { const lati = tutti.reduce((a, l) => a.concat(l), []), A = u => { let a = Math.atan2(u[1], u[0]) * 180 / Math.PI; while (a < 0) a += 90; while (a >= 90) a -= 90; return a; }, H = new Float64Array(180);
  lati.forEach(l => { H[Math.floor(A(l.u) * 2) % 180] += l.l; }); const picchi = [], tot = H.reduce((a, b) => a + b, 0) || 1; const G2 = H.map((v, i) => H[(i + 179) % 180] + v + H[(i + 1) % 180]);
  for (let k = 0; k < 6; k++) { let b = -1; for (let i = 0; i < 180; i++) if ((b < 0 || G2[i] > G2[b]) && !picchi.some(p => Math.min(Math.abs(p.i - i), 180 - Math.abs(p.i - i)) < 6)) b = i; if (b < 0 || G2[b] < 0.03 * tot) break;
    let s = 0, w = 0; lati.forEach(l => { let d = A(l.u) - (b / 2 + 0.25); if (d > 45) d -= 90; if (d < -45) d += 90; if (Math.abs(d) < 2) { s += d * l.l * l.l; w += l.l * l.l; } }); picchi.push({ i: b, a: b / 2 + 0.25 + (w ? s / w : 0) }); }
  lati.forEach(l => { const a = A(l.u); let best = null; picchi.forEach(p => { let d = p.a - a; if (d > 45) d -= 90; if (d < -45) d += 90; if (Math.abs(d) < soglia + 60 / Math.max(l.l, 8) && (best === null || Math.abs(d) < Math.abs(best))) best = d; }); if (best !== null) { const r = best * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); l.u = [l.u[0] * c - l.u[1] * s, l.u[0] * s + l.u[1] * c]; } });
  return picchi.map(p => p.a); }
function spigoli(L) { const n = L.length, p = []; for (let i = 0; i < n; i++) { const a = L[(i + n - 1) % n], b = L[i]; const q = Math.abs(G.cross(a.u, b.u)) > 0.12 ? G.incrocio(a.o, a.u, b.o, b.u) : null; if (q && G.dist(q, b.v) < 6) p.push(q); else { p.push(G.proiez(b.v, a.o, G.som(a.o, a.u)).q, G.proiez(b.v, b.o, G.som(b.o, b.u)).q); } } return G.pulisci(p, 0.35); }

/* img: {w,h,d} con d=1 dove e' nero; mpp: metri per pixel; f: punti pagina per pixel */
function leggi(img, mpp, f, zona, opz) {
  opz = Object.assign({ maxMuro: 0.74 }, opz);
  let { w, h, d } = img, ox = 0, oy = 0; const px = m => m / mpp;
  if (zona) { ox = Math.max(0, Math.floor(zona[0] / f)); oy = Math.max(0, Math.floor(zona[1] / f)); const x1 = Math.min(w, Math.ceil(zona[2] / f)), y1 = Math.min(h, Math.ceil(zona[3] / f)), W = x1 - ox, H = y1 - oy, e = new Uint8Array(W * H); for (let y = 0; y < H; y++) e.set(d.subarray((y + oy) * w + ox, (y + oy) * w + ox + W), y * W); d = e; w = W; h = H; }
  /* puntini della scansione */
  const neri = componenti(d, w, h, 1); d = new Uint8Array(d); for (let i = 0; i < d.length; i++) if (d[i] && neri.c[neri.lab[i]].n < 4) d[i] = 0;
  /* lettere: macchie nere piccole. Si tolgono, ma si ricorda dove sono */
  /* una scritta: macchia allungata che la riga di mezzo taglia tante volte (le lettere); un muro solo alle teste */
  const tagli = o => { const oriz = o.x1 - o.x0 >= o.y1 - o.y0; let t = 0; [0.3, 0.5, 0.7].forEach(q => { let prima = 0; if (oriz) { const y = Math.round(o.y0 + q * (o.y1 - o.y0)); for (let x = o.x0; x <= o.x1; x++) { const v = neri.lab[y * w + x] === o.id ? 1 : 0; if (v && !prima) t++; prima = v; } } else { const x = Math.round(o.x0 + q * (o.x1 - o.x0)); for (let y = o.y0; y <= o.y1; y++) { const v = neri.lab[y * w + x] === o.id ? 1 : 0; if (v && !prima) t++; prima = v; } } }); return t / 3; };
  const picc = neri.c.map(o => { if (!o || o.n < 4) return false; const M = Math.max(o.x1 - o.x0, o.y1 - o.y0) + 1, m = Math.min(o.x1 - o.x0, o.y1 - o.y0) + 1; return M < px(0.62) || (M < px(3.2) && m < px(0.75) && tagli(o) >= Math.max(3, 2.2 * M * mpp)); }); const senza = new Uint8Array(d); for (let i = 0; i < d.length; i++) if (senza[i] && picc[neri.lab[i]]) senza[i] = 0;
  /* bave della scansione dentro i tratti doppi: forellini bianchi da chiudere */
  { const fb = componenti(senza, w, h, 0); for (let i = 0; i < d.length; i++) if (!senza[i]) { const o = fb.c[fb.lab[i]]; if (o.n * mpp * mpp < 0.02 && Math.max(o.x1 - o.x0, o.y1 - o.y0) < px(0.35)) senza[i] = 1; } }
  /* dove il bianco e' largo e' un locale: li' si mette una barriera, e quello che resta sono strisce,
     anche se la linea del muro era aperta */
  const dt0 = distanza(senza, w, h, 0), R = px(opz.maxMuro / 2), cuore = new Uint8Array(w * h); for (let i = 0; i < d.length; i++) if (dt0[i] > R) cuore[i] = 1;
  const dc = distanza(cuore, w, h, 0), largo0 = new Uint8Array(senza); const coda = new Int32Array(w * h); let ct = 0; for (let i = 0; i < d.length; i++) if (cuore[i]) { largo0[i] = 2; coda[ct++] = i; }
  while (ct) { const i = coda[--ct], x = i % w; for (const q of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (q >= 0 && q < d.length && !largo0[q] && dc[q] <= R + 1.5) { largo0[q] = 2; coda[ct++] = q; } }   /* senza scavalcare le linee */
  const b = componenti(largo0, w, h, 0), dt = distanza(largo0, w, h, 0), mx = new Float32Array(b.c.length); for (let i = 0; i < d.length; i++) if (b.lab[i] && dt[i] > mx[b.lab[i]]) mx[b.lab[i]] = dt[i];
  const reg = b.c.map((o, i) => { if (!o || o.bordo) return null; const s = (2 * mx[i] - 1) * mpp; const l = o.n * mpp * mpp / Math.max(s, mpp); return s > opz.maxMuro + 0.06 || o.n * mpp * mpp < 0.008 || l < 1.0 * s ? null : { id: i, s, l, o }; });
  /* striscia vera: chiusa da linee lunghe (non da lettere) e poco aperta verso il largo (non un angolo di stanza) */
  { const nero = componenti(senza, w, h, 1), max = new Float32Array(b.c.length), ap = new Float32Array(b.c.length), tot = new Float32Array(b.c.length), dim = o => Math.max(o.x1 - o.x0, o.y1 - o.y0) * mpp;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, a = b.lab[i]; if (!a || !reg[a]) continue; for (const q of [i - 1, i + 1, i - w, i + w]) { if (senza[q]) { tot[a]++; const g = dim(nero.c[nero.lab[q]]); if (g > max[a]) max[a] = g; } else if (largo0[q] === 2) ap[a]++; } }
    reg.forEach((r, i) => { if (r && (max[i] < 1.3 || ap[i] > 0.3 * tot[i])) reg[i] = null; }); }
  /* tramezzi a un tratto grosso: neri che resistono a un'erosione */
  const dn = distanza(senza, w, h, 1), sottile = lineaTipica(dn, senza), grosso = new Uint8Array(w * h); { const min = Math.max(sottile + 0.9, px(0.045)); for (let i = 0; i < d.length; i++) if (senza[i] && dn[i] >= min) grosso[i] = 1; const g = dilata(grosso, w, h, Math.ceil(min)); for (let i = 0; i < d.length; i++) grosso[i] = g[i] && senza[i] ? 1 : 0; const cg = componenti(grosso, w, h, 1); for (let i = 0; i < d.length; i++) if (grosso[i]) { const o = cg.c[cg.lab[i]]; if (Math.max(o.x1 - o.x0, o.y1 - o.y0) < px(0.5)) grosso[i] = 0; } const ng = componenti(senza, w, h, 1); for (let i = 0; i < d.length; i++) if (grosso[i]) { const o = ng.c[ng.lab[i]]; if (Math.max(o.x1 - o.x0, o.y1 - o.y0) < px(1.3)) grosso[i] = 0; } }
  /* vicinanze fra strisce: chi sta di la' della linea, e se per lungo o di testa */
  const vicini = {}; const salto = Math.ceil(2 * sottile + 2); const vic = (i, j, asse) => { const A = b.lab[i], B = b.lab[j]; if (!A || !B || A === B || !reg[A] || !reg[B]) return; const k = A < B ? A + '-' + B : B + '-' + A, o = vicini[k] = vicini[k] || { a: Math.min(A, B), b: Math.max(A, B), n: 0 }; o.n++; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (senza[i] || !reg[b.lab[i]]) continue; if (x < w - 1 && senza[i + 1]) for (let q = 2; q <= salto && x + q < w; q++) if (!senza[i + q]) { vic(i, i + q); break; } if (y < h - 1 && senza[i + w]) for (let q = 2; q <= salto && y + q < h; q++) if (!senza[i + q * w]) { vic(i, i + q * w); break; } }
  const V = Object.values(vicini), per = r => V.filter(v => v.a === r.id || v.b === r.id).map(v => ({ r: reg[v.a === r.id ? v.b : v.a], n: v.n * mpp })).filter(v => v.r);
  /* affiancate per lungo (la linea in comune e' lunga quasi quanto la striscia) */
  reg.forEach(r => { if (!r) return; r.vic = per(r); r.fianco = r.vic.filter(v => v.n > 0.55 * Math.min(r.l, v.r.l) && Math.max(r.l, v.r.l) < 1.9 * Math.min(r.l, v.r.l)); });
  const fatto = {}; const gruppi = []; reg.forEach(r => { if (!r || fatto[r.id] || !r.fianco.length) return; const g = [], st = [r]; fatto[r.id] = 1; while (st.length) { const x = st.pop(); g.push(x); x.fianco.forEach(v => { if (!fatto[v.r.id]) { fatto[v.r.id] = 1; st.push(v.r); } }); } if (g.length > 1) gruppi.push(g); });
  const segni = [], via = {}, baric = {}; const med = g => { let sx = 0, sy = 0, n = 0; const ids = new Set(g.map(r => r.id)); const o = g.reduce((a, r) => ({ x0: Math.min(a.x0, r.o.x0), y0: Math.min(a.y0, r.o.y0), x1: Math.max(a.x1, r.o.x1), y1: Math.max(a.y1, r.o.y1) }), { x0: w, y0: h, x1: 0, y1: 0 }); for (let y = o.y0; y <= o.y1; y++) for (let x = o.x0; x <= o.x1; x++) if (ids.has(b.lab[y * w + x])) { sx += x; sy += y; n++; } return [(sx / n + ox + 0.5) * f, (sy / n + oy + 0.5) * f]; };
  const scale = [];
  gruppi.forEach(g => { const largo = g.reduce((a, r) => a + r.s, 0); const lm = Math.max(...g.map(r => r.l));
    if (g.length >= 4 && g.filter(r => r.s > 0.17 && r.s < 0.42).length >= 4) { g.forEach(r => via[r.id] = 1); scale.push(g.filter(r => r.s > 0.17 && r.s < 0.42).map(r => ({ p: med([r]), l: r.l, s: r.s }))); return; }
    if (g.length <= 5 && largo < 0.95 && lm > 0.35 && lm < 5) { g.forEach(r => via[r.id] = 1); segni.push({ tipo: 'finestra', p: med(g), l: lm }); } });
  reg.forEach(r => { if (!r || via[r.id]) return; const alt = r.vic.filter(v => !via[v.r.id] && v.n < 1.7 * r.s + 0.05 && v.r.l > r.l * 0.8); if (r.l > 0.5 && r.l < 1.7 && r.s > 0.05 && alt.length >= 2 && r.l * r.s > 0.72 * (r.o.x1 - r.o.x0) * (r.o.y1 - r.o.y0) * mpp * mpp * 0.6) { r.porta = 1; } });
  reg.forEach(r => { if (r && r.porta && !r.vic.some(v => v.r.porta)) { via[r.id] = 1; segni.push({ tipo: 'porta', p: med([r]), l: r.l }); } });
  /* maschera dei muri: strisce buone allargate fino a coprire la loro linea */
  const m = new Uint8Array(w * h); for (let i = 0; i < d.length; i++) if (b.lab[i] && reg[b.lab[i]] && !via[b.lab[i]] && reg[b.lab[i]].s > 0.03) m[i] = 1; const all = dilata(m, w, h, Math.max(1, Math.round(2 * sottile))); for (let i = 0; i < d.length; i++) m[i] = m[i] || (all[i] && senza[i]) || grosso[i] ? 1 : 0;
  const cm = componenti(m, w, h, 1); for (let i = 0; i < d.length; i++) if (m[i] && cm.c[cm.lab[i]].n * mpp * mpp < 0.02) m[i] = 0;
  const L = contorni(m, w, h).map(c => raddrizza(c, 1.35)).filter(Boolean), dir = allinea(L, 2), poli = L.map(spigoli).filter(p => p.length > 2 && G.area(p) > px(0.1) * px(0.1));
  /* contorni esterni e buchi */
  const est = poli.filter(p => G.areaS(p) > 0), buc = poli.filter(p => G.areaS(p) < 0), camp = est.map(p => ({ p: p.map(q => [(q[0] + ox) * f, (q[1] + oy) * f]), c: '#000000' })), bianchi = buc.map(p => ({ p: p.map(q => [(q[0] + ox) * f, (q[1] + oy) * f]), c: '#ffffff' }));
  return { campiture: camp.concat(bianchi), linee: [], curve: [], testi: [], segni, scale, dir, maschera: { m, w, h, ox, oy } };
}
/* La larghezza che separa un muro da un corridoio cambia da casa a casa: si prova con piu'
   misure e si tiene quella che chiude meglio la pianta (piu' muri, piu' locali) */
function riconosci(img, mpp, f, zona, opz, RIC) { let best = null; (opz && opz.maxMuro ? [opz.maxMuro] : [0.3, 0.42, 0.55, 0.66, 0.78]).forEach(mm => { const q = Object.assign(leggi(img, mpp, f, zona, { maxMuro: mm }), opz && opz.vettori), r = RIC.riconosci(q, Object.assign({}, opz, { zona, colori: ['#000000'], max: mm + 0.1 }));
    const rr = r.muri.map(m => { const u = G.vers(G.sub(m.b, m.a)), n = G.per([-u[1], u[0]], m.s / 2), e = G.per(u, m.s / 2), a = G.sub(m.a, e), b = G.som(m.b, e); return [G.som(a, n), G.som(b, n), G.sub(b, n), G.sub(a, n)]; }), un = G.unione(rr); let loc = 0; un.forEach(p => p.slice(1).forEach(b => { const o = G.riqOrientato(b); if (o && G.area(b) > 1 && o.w > 0.85) loc++; }));
    const lm = r.muri.reduce((a, m) => a + G.dist(m.a, m.b), 0), dub = r.aperture.filter(a => a.dubbio).length, punti = lm + 5 * loc - 1.2 * dub; if (!best || punti > best.punti) best = { punti, maxMuro: mm, r, q, loc }; });
  /* la faccia del muro e' la mezzeria della linea, non il suo bordo esterno: senza, i locali verrebbero piu' piccoli del vero */
  const t = tratto(img) * mpp, doppi = new Set(best.r.muri.filter(m => m.s > 3 * t).map(m => m.id)); best.r.muri.forEach(m => { if (doppi.has(m.id)) m.s = Math.round((m.s - t) * 1000) / 1000; });
  /* lo stesso per i vani: anche la spalletta e' la mezzeria della sua linea */ best.r.aperture.forEach(o => { if (!o.letta && doppi.has(o.muro)) o.l = Math.round((o.l + t) * 200) / 200; });
  /* una soglia (un gradino disegnato fra due righe da spalletta a spalletta) non e' il fondo di una nicchia: li' si passa */
  { const nero = (q, u) => { for (let e = -3; e <= 3; e++) { const x = Math.round(q[0] / mpp + u[0] * e), y = Math.round(-q[1] / mpp - u[1] * e); if (x >= 0 && y >= 0 && x < img.w && y < img.h && img.d[y * img.w + x]) return true; } return false; };
    best.r.aperture.forEach(o => { if (o.tipo !== 'nicchia') return; const m = best.r.muri.find(w => w.id === o.muro), u = G.vers(G.sub(m.b, m.a)), n = [-u[1], u[0]], c = G.som(m.a, G.per(u, o.pos)), riga = x => { let k = 0; for (let i = 0; i < 10; i++) { const y = -m.s / 2 + (m.s - o.prof) * (i + 0.5) / 10; if (nero(G.som(G.som(c, G.per(u, x)), G.per(n, y * o.lato)), u)) k++; } return k; }; if (riga(-o.l / 2) >= 8 && riga(o.l / 2) >= 8) { o.tipo = 'porta'; o.dubbio = true; delete o.prof; delete o.lato; } }); }
  best.r.maxMuro = best.maxMuro; best.r.locali = best.loc; const kk = mpp / f; best.r.scale = SC.componi(best.q.scale.map(g => SC.rampaDaStrisce(g.map(s => ({ p: [s.p[0] * kk, -s.p[1] * kk], l: s.l, s: s.s })))).filter(Boolean)); return best.r; }
/* larghezza del tratto in pixel: la mediana dei passaggi neri brevi di una riga */
function tratto(img) { const c = new Array(12).fill(0); let n = 0; for (let y = 0; y < img.h; y += 2) { let r = 0; for (let x = 0; x <= img.w; x++) { if (x < img.w && img.d[y * img.w + x]) r++; else { if (r && r < 12) { c[r]++; n++; } r = 0; } } } let s = 0; for (let k = 1; k < 12; k++) { s += c[k]; if (s >= n / 2) return k; } return 1; }
/* spessore del tratto normale: la meta' piu' frequente */
function lineaTipica(dn, d) { const c = {}; for (let i = 0; i < d.length; i++) if (d[i] && dn[i] >= 1) { const k = Math.round(dn[i]); c[k] = (c[k] || 0) + 1; } let s = 0, t = Object.values(c).reduce((a, b) => a + b, 0); for (const k of Object.keys(c).map(Number).sort((a, b) => a - b)) { s += c[k]; if (s > 0.8 * t) return k; } return 1; }
/* binarizza una tela: scuro e non colorato (la cornice blu della visura non conta) */
function binaria(id) { const n = id.width * id.height, d = new Uint8Array(n), p = id.data; for (let i = 0, j = 0; i < n; i++, j += 4) { const r = p[j], g = p[j + 1], b = p[j + 2]; if (p[j + 3] > 128 && 0.3 * r + 0.59 * g + 0.11 * b < 140 && Math.max(r, g, b) - Math.min(r, g, b) < 70) d[i] = 1; } return { w: id.width, h: id.height, d }; }
/* la cornice blu delle visure ha una tacca ogni 10 metri: da' la scala vera */
function scalaCornice(dis) { if (!dis.testi.some(t => /10\s*metri/i.test(t.t))) return null; const blu = dis.linee.filter(l => /^#0000[c-f]/i.test(l.c)), xs = [...new Set(blu.filter(l => Math.abs(l.a[0] - l.b[0]) < 0.1 && Math.abs(l.a[1] - l.b[1]) < 10).map(l => Math.round(l.a[0] * 10) / 10))].sort((a, b) => a - b), dd = xs.slice(1).map((x, i) => x - xs[i]).filter(x => x > 20).sort((a, b) => a - b); if (!dd.length) return null; const m = dd[Math.floor(dd.length / 2)]; return 10 / m / (25.4 / 72 / 1000); }
/* contorni di una maschera, coi lati diritti (in pixel) */
function poligoni(m, w, h) { const L = contorni(m, w, h).map(c => raddrizza(c, 1.35)).filter(Boolean); allinea(L, 2); return L.map(spigoli).filter(p => p.length > 2); }
return { distanza, poligoni, leggi, riconosci, binaria, scalaCornice, componenti, contorni, raddrizza };
});
