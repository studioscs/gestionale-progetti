/* TRAVI E CORDOLI, solo conti sulla sezione: materiali, profilati, misure.
   piano.travi = [{id, t: 'trave'|'cordolo', mat: 'ca'|'acc'|'lam'|'mas', s, h (m), prof, n (profili affiancati),
   pos: 'sol' (nello spessore del solaio) | 'sotto' (sotto il soffitto) | 'q' (a quota zi, e zi2 all'altro capo) | 'fal' (sotto la falda),
   a, b (assi, m) oppure muro (cordolo: segue il suo muro) oppure ap (architrave: segue il suo vano, app = appoggio), arm (kg di ferro al mc), pac, st}]. Puo' mancare.
   Le dimensioni di partenza non sono un calcolo: le decide lo strutturista. */
(function (radice, fab) { if (typeof module === 'object' && module.exports) module.exports = fab(); else radice.BIM_STR = fab(); })(this, function () {
'use strict';
const MAT = { ca: { n: 'Cemento armato', b: 'c.a.', c: '#8f8f8f', s: 0.3, h: 0.5, t: 2.5 }, acc: { n: 'Acciaio', b: 'acciaio', c: '#4d5a68', prof: 'HEA 200', s: 0.2, h: 0.19, t: 7.85 }, lam: { n: 'Legno lamellare', b: 'lamellare', c: '#d3a86a', s: 0.16, h: 0.32, t: 0.5 }, mas: { n: 'Legno massiccio', b: 'legno', c: '#b98a52', s: 0.2, h: 0.2, t: 0.6 } };
/* profilati a caldo, dimensioni di norma: altezza, base, anima, ala (mm), kg al metro */
const TAB = { IPE: '80 80 46 3.8 5.2 6;100 100 55 4.1 5.7 8.1;120 120 64 4.4 6.3 10.4;140 140 73 4.7 6.9 12.9;160 160 82 5 7.4 15.8;180 180 91 5.3 8 18.8;200 200 100 5.6 8.5 22.4;220 220 110 5.9 9.2 26.2;240 240 120 6.2 9.8 30.7;270 270 135 6.6 10.2 36.1;300 300 150 7.1 10.7 42.2;330 330 160 7.5 11.5 49.1;360 360 170 8 12.7 57.1;400 400 180 8.6 13.5 66.3;450 450 190 9.4 14.6 77.6;500 500 200 10.2 16 90.7;550 550 210 11.1 17.2 106;600 600 220 12 19 122',
  HEA: '100 96 100 5 8 16.7;120 114 120 5 8 19.9;140 133 140 5.5 8.5 24.7;160 152 160 6 9 30.4;180 171 180 6 9.5 35.5;200 190 200 6.5 10 42.3;220 210 220 7 11 50.5;240 230 240 7.5 12 60.3;260 250 260 7.5 12.5 68.2;280 270 280 8 13 76.4;300 290 300 8.5 14 88.3;320 310 300 9 15.5 97.6;340 330 300 9.5 16.5 105;360 350 300 10 17.5 112;400 390 300 11 19 125',
  HEB: '100 100 100 6 10 20.4;120 120 120 6.5 11 26.7;140 140 140 7 12 33.7;160 160 160 8 13 42.6;180 180 180 8.5 14 51.2;200 200 200 9 15 61.3;220 220 220 9.5 16 71.5;240 240 240 10 17 83.2;260 260 260 10 17.5 93;280 280 280 10.5 18 103;300 300 300 11 19 117;320 320 300 11.5 20.5 127;340 340 300 12 21.5 134;360 360 300 12.5 22.5 142;400 400 300 13.5 24 155',
  UPN: '80 80 45 6 8 8.64;100 100 50 6 8.5 10.6;120 120 55 7 9 13.4;140 140 60 7 10 16;160 160 65 7.5 10.5 18.8;180 180 70 8 11 22;200 200 75 8.5 11.5 25.3;220 220 80 9 12.5 29.4;240 240 85 9.5 13 33.2;260 260 90 10 14 37.9;280 280 95 10 15 41.8;300 300 100 10 16 46.2' }, PROF = {};
Object.entries(TAB).forEach(([f, r]) => r.split(';').forEach(x => { const [n, h, b, tw, tf, kg] = x.split(' ').map(Number); PROF[f + ' ' + n] = { f, h: h / 1000, b: b / 1000, tw: tw / 1000, tf: tf / 1000, kg }; }));
const POS = { sol: 'Nello spessore del solaio', sotto: 'Sotto il soffitto', q: 'A una quota scelta', fal: 'Sotto la copertura, inclinata' };
const cm = v => String(Math.round(v * 1000) / 10).replace('.', ','), quanti = t => Math.max(1, Math.min(6, Math.round(Number(t.n)) || 1)), mat = t => MAT[t.mat] ? t.mat : 'ca';
/* la sezione: base e altezza di tutto, area piena, kg al metro, descrizione. s0 = base presa dal muro, se non e' scritta */
function sezione(t, s0) { const m = mat(t), n = quanti(t), P = m === 'acc' && PROF[t.prof || (Number(t.s) ? '' : MAT.acc.prof)]; if (P) return { m, n, P, b: P.b * n, h: P.h, area: n * P.kg / 7850, kg: n * P.kg, txt: (n > 1 ? n + ' ' : '') + (t.prof || MAT.acc.prof) }; const b = Number(t.s) || s0 || MAT[m].s, h = Number(t.h) || MAT[m].h; return { m, n: 1, P: null, b, h, area: b * h, kg: m === 'acc' ? Number(t.kgm) || 0 : 0, txt: MAT[m].b + ' ' + cm(b) + '×' + cm(h) }; }
/* i rettangoli della sezione: [y0, y1, z0, z1] dal centro e dal basso */
function parti(z) { if (!z.P) return [[-z.b / 2, z.b / 2, 0, z.h]]; const { b, h, tw, tf, f } = z.P, o = []; for (let i = 0; i < z.n; i++) { const y = -z.b / 2 + i * b, c = f === 'UPN' ? (i % 2 ? y : y + b - tw) : y + (b - tw) / 2; o.push([y, y + b, 0, tf], [c, c + tw, tf, h - tf], [y, y + b, h - tf, h]); } return o; }
/* dentro un muro a strati, la trave sta sullo strato che porta: [distanza dal centro del muro verso fuori, spessore] */
const PORTA = /lateri|matton|blocc|pietra|calcestruzzo|cemento armato|c\.a\.|tufo|poroton|muratura/i, LEGGERO = /massetto|intonaco|malta|rasat|isol|lana|poli|cartongesso/i;
function portante(p, s) { const L = (p && p.strati || []).map(x => ({ n: x.n || '', s: Number(x.s) / 1000 || 0 })), tot = L.reduce((a, x) => a + x.s, 0); let best = null, z = 0; L.forEach(x => { if (PORTA.test(x.n) && !LEGGERO.test(x.n) && x.s >= 0.1 && (!best || x.s > best.s)) best = { s: x.s, c: z + x.s / 2 }; z += x.s; }); if (!best || !(tot > 0)) return [0, s]; const k = s / tot; return [(best.c - tot / 2) * k, Math.min(s, best.s * k)]; }
return { MAT, PROF, POS, sezione, parti, portante, mat, cm };
});
