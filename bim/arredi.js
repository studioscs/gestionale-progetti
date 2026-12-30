/* ARREDI E SANITARI messi in pianta (M.dis['p' + piano], tipo «arredo»): dove stanno e quanti sono. Solo conti.
   Servono all'abaco degli arredi e alle quantita' di sanitari e attacchi delle lavorazioni SCELTE (opere.js):
   un arredo disegnato, da solo, non aggiunge mai voci al computo. */
(function (radice, fab) { if (typeof module === 'object' && module.exports) module.exports = fab(); else radice.BIM_ARR = fab(); })(this, function () {
'use strict';
const BAGNO = /bagn|w\.?\s?c\b|docc|lavand|serviz/i, CUCINA = /cucin|cottura/i;
/* che cosa vale ogni pezzo: att = attacco acqua e scarico, mis = miscelatore, gru = gruppo doccia o vasca */
const CONTA = { wc: { wc: 1, att: 1 }, bidet: { bidet: 1, mis: 1, att: 1 }, lavabo: { lavabo: 1, mis: 1, att: 1 }, lavabo2: { lavabo: 1, mis: 2, att: 2 }, lavamano: { lavabo: 1, mis: 1, att: 1 }, mobileB: { lavabo: 1, mis: 1, att: 1 }, doccia: { doccia: 1, gru: 1, att: 1 }, box: { doccia: 1, box: 1, gru: 1, att: 1 }, boxR: { doccia: 1, box: 1, gru: 1, att: 1 }, boxN: { doccia: 1, box: 1, gru: 1, att: 1 }, vasca: { vasca: 1, gru: 1, att: 1 }, vascaA: { vasca: 1, gru: 1, att: 1 }, lavello: { lavello: 1, mis: 1, att: 1 }, lavello1: { lavello: 1, mis: 1, att: 1 }, cucinaL: { lavello: 1, mis: 1, att: 1 }, cucinaA: { lavello: 1, mis: 1, att: 1 }, clima: {}, isola: {}, lavasto: { att: 1 }, lavatrice: { att: 1 }, asciuga: { att: 1 }, lavatoio: { lavatoio: 1, mis: 1, att: 1 }, wcD: { dis: 1, att: 1 }, lavaboD: { dis: 1, att: 1 }, docciaD: { doccia: 1, gru: 1, att: 1 }, termoB: { termoB: 1 }, boiler: { boiler: 1, att: 1 }, orinatoio: { att: 1 }, stufa: { stufa: 1 }, camino: { stufa: 1 } };
const SANITARI = ['wc', 'lavabo', 'bidet', 'doccia', 'vasca', 'dis'];
/* senza disegno: quanti se ne contano in un bagno e in una cucina */
const BASE = { bagno: () => [1, 0], cucina: () => [0, 1], att: () => [4, 2], mis: () => [2, 1] };
const dentro = (q, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
/* il punto che decide il locale e' il centro del pezzo, non quello appoggiato al muro */
const centro = (e, d) => { const a = (e.ang || 0) * Math.PI / 180; return [e.p[0] - Math.sin(a) * d / 2, e.p[1] + Math.cos(a) * d / 2]; };
/* tutti gli arredi: mis(e) -> {w, d} delle misure. locali = quelli di MD.misure */
function leggi(M, locali, mis) { const out = [], D = M.dis || {}; (M.piani || []).forEach((p, ip) => (D['p' + p.id] || []).forEach(e => { if (e.t !== 'arredo' || !e.p) return; const m = mis ? mis(e) : { d: Number(e.d) || 0.5 }, q = centro(e, m.d); out.push({ e, k: e.k, piano: p, ip, st: e.st, w: m.w, d: m.d, locale: (locali || []).find(l => l.ip === ip && l.l && l.l.poli && dentro(q, l.l.poli[0]) && !l.l.poli.slice(1).some(r => dentro(q, r))) || null }); })); return out; }
/* quelli che ci sono in uno stato; nuovi = solo quelli da fare: se nessuno e' segnato nuovo, tutti */
const visti = (A, s) => (A || []).filter(x => x.st !== (s === 'fatto' ? 'N' : 'D')), nuovi = A => { const v = visti(A, 'progetto'), n = v.filter(x => x.st === 'N'); return n.length ? n : v; };
const vale = (k, q) => (CONTA[k] || {})[q] || 0;
/* righe di misura: quanti «q» ci sono. Dove un bagno o una cucina non ha niente di disegnato vale il numero di partenza (base) */
function pezzi(C, q, base) { const A = nuovi(C.P.arr), v = C.P.arr || [], libero = !C.scelti, rif = C.P.locali.some(l => l.d && l.d.rif), out = [], nome = l => l.piano.nome + ' - ' + l.nome;
  const loc = C.P.locali.filter(l => C.dentro(l)); loc.forEach(l => { const n = A.filter(x => x.locale === l).reduce((a, x) => a + vale(x.k, q), 0); if (n) out.push([nome(l), n, null, null, null]); if (n || !base) return; const cu = CUCINA.test(l.nome), ba = !cu && (C.scelti || BAGNO.test(l.nome)); if (!cu && !ba) return; /* un locale gia' arredato vale per quello che c'e' */ const su = v.some(x => x.locale === l && x.st !== 'D' && Object.keys(CONTA[x.k] || {}).length); if (su) return; const z = BASE[base]()[cu ? 1 : 0]; if (z) out.push([nome(l) + ' (non arredato: numero di partenza)', z, null, null, null]); });
  if (libero && !rif) { const f = A.filter(x => !x.locale).reduce((a, x) => a + vale(x.k, q), 0); if (f) out.push(['Fuori dai locali', f, null, null, null]); } return out; }
/* i sanitari disegnati «da demolire»: [locale, quanti] */
const tolti = C => { const o = {}; (C.F.arr || []).filter(x => x.st === 'D' && SANITARI.some(s => vale(x.k, s))).forEach(x => { const n = x.locale ? x.locale.piano.nome + ' - ' + x.locale.nome : x.piano.nome; o[n] = (o[n] || 0) + 1; }); return Object.keys(o).map(n => [n, o[n], null, null, null]); };
/* l'abaco: un gruppo per tipo e misure, con quanti per locale */
function abaco(A, nomi) { const G = {}; A.forEach(x => { const N = nomi(x.k); if (!N) return; const w = Math.round(x.w * 100), d = Math.round(x.d * 100), k = [x.k, w, d].join('|'), g = G[k] = G[k] || { k, tipo: x.k, n: 0, w, d, nome: N.n, g: N.g, dove: {}, ordine: N.i }; const l = x.piano.nome + (x.locale ? ' - ' + x.locale.nome : ''); g.n++; g.dove[l] = (g.dove[l] || 0) + 1; }); return Object.values(G).sort((a, b) => a.ordine - b.ordine || a.w - b.w || a.d - b.d); }
return { CONTA, leggi, visti, nuovi, pezzi, tolti, abaco, vale };
});
