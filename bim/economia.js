/* CONTI DEI DOCUMENTI ECONOMICI: categorie, incidenze, analisi dei prezzi, quadro economico.
   Solo conti, niente schermate. Tutto sta in M.eco (puo' mancare):
     cat: nomi delle categorie aggiunte a mano     v: {tariffa: {cat, mdo, sic}} correzioni della persona
     np:  analisi dei nuovi prezzi                  qe: quadro economico */
(function (radice, fab) { if (typeof module === 'object' && module.exports) module.exports = fab(); else radice.BIM_ECO = fab(); })(this, function () {
'use strict';
const arr = (v, d) => { const k = Math.pow(10, d === undefined ? 2 : d); return Math.round((Number(v) || 0) * k + (v < 0 ? -1e-7 : 1e-7)) / k; }, num = v => v === null || v === undefined || v === '' || !isFinite(Number(v)) ? null : Number(v);
const med = L => { const a = L.slice().sort((x, y) => x - y); return a.length ? a[Math.floor((a.length - 1) / 2)] : null; };

/* ---- prezzi in lettere ---- */
const U20 = ['zero', 'uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'undici', 'dodici', 'tredici', 'quattordici', 'quindici', 'sedici', 'diciassette', 'diciotto', 'diciannove'], DEC = ['', '', 'venti', 'trenta', 'quaranta', 'cinquanta', 'sessanta', 'settanta', 'ottanta', 'novanta'];
function parole(n) { n = Math.floor(n); if (n < 20) return U20[n]; if (n < 100) { const u = n % 10, d = DEC[Math.floor(n / 10)]; return (u === 1 || u === 8 ? d.slice(0, -1) : d) + (u ? U20[u] : ''); } if (n < 1000) { const c = Math.floor(n / 100), r = n % 100; return (c > 1 ? U20[c] : '') + (r >= 80 && r < 90 ? 'cent' : 'cento') + (r ? parole(r) : ''); } if (n < 1e6) { const m = Math.floor(n / 1000), r = n % 1000; return (m === 1 ? 'mille' : parole(m) + 'mila') + (r ? parole(r) : ''); } const m = Math.floor(n / 1e6), r = n % 1e6; return (m === 1 ? 'unmilione' : parole(m) + 'milioni') + (r ? parole(r) : ''); }
/* il tre in fondo a una parola composta ha l'accento */
const lettere = v => { const c = Math.round(Math.abs(Number(v) || 0) * 100), e = Math.floor(c / 100); let p = parole(e); if (e > 3 && /tre$/.test(p)) p = p.slice(0, -1) + 'é'; return (v < 0 ? 'meno ' : '') + 'euro ' + p + '/' + String(c % 100).padStart(2, '0'); };

/* ---- categorie ---- */
/* [nome, parole nella descrizione, capitoli del prezzario Marche, manodopera tipica % (mediana delle voci dei prezzari)] */
const CAT = [
  ['Opere provvisionali', /ponteggi|trabattell|tubo.?giunto|castello di tiro/i, [], 54],
  ['Trasporti e oneri di discarica', /trasport\w* .{0,60}(discaric|rifiut|macerie|risulta)|discaric|conferiment|oneri .{0,30}(smaltiment|recuper)|smaltimento/i, [], 55],
  ['Demolizioni e rimozioni', /demoli|rimozion|rimoss|smontagg|spicconat|disfaciment|scrostat|raschiat|svellimento|taglio a forza|apertura di van/i, [], 68],
  ['Scavi e rinterri', /^.{0,40}(scav[oi]|sbancament|rinterr|rinfianc|riempiment)/i, [2], 28],
  ['Impianti elettrici', /elettric|punto luce|punto presa|interruttor|citofon|illuminazion|quadro .{0,20}(elettr|comando)|cavo .{0,30}rame|fotovoltaic/i, [15, 16, 29], 15],
  ['Impianti idrico-sanitari e termici', /idric|sanitari|lavabo|lavandino|bidet|vaso .{0,30}(porcellan|sospes|cassett)|doccia|rubinett|miscelator|caldaia|radiator|pompa di calore|termic[oi] .{0,20}impiant|condizionat|scaldacqua|tubazion/i, [13, 14, 18], 20],
  ['Infissi', /infiss|serrament|finestr|portoncin|\bport[ae]\b.{0,40}(intern|legno|blindat|tamburat|scorrevol)|persian|tapparell|avvolgibil|vetrocamera|vetrat|davanzal|soglie/i, [9], 13],
  ['Controsoffitti', /controsoffitt|soffitt[oi] .{0,30}(sospes|cartongess)/i, [], 13],
  ['Impermeabilizzazioni e isolamenti', /impermeabil|guaina|membran|barriera .{0,10}vapore|isolament|isolant|cappotto|coibent|polistiren|lana (di )?(roccia|vetro|minerale)/i, [7], 21],
  ['Coperture e lattonerie', /manto .{0,20}copertura|tegol|\bcoppi\b|gronda|grondai|pluvial|scossalin|lattoneri|colmo|copertur/i, [8], 29],
  ['Intonaci', /intonac|rasatur|rinzaff/i, [], 63],
  ['Tinteggiature', /tinteggiat|pittur|vernici|smalto|imbiancatur/i, [12], 53],
  ['Massetti e sottofondi', /massett|sottofond|vespai|gretonato/i, [], 28],
  ['Pavimenti e rivestimenti', /paviment|rivestiment|piastrell|battiscop|zoccolin|parquet|gres/i, [6], 19],
  ['Strutture', /calcestruzz|conglomerat|cemento armato|acciaio .{0,40}(armatur|struttur|barre)|cassefor|carpenteria|consolidament|cerchiatur|architrav|solai|travi|micropal|fondazion/i, [4, 5, 11, 24], 25],
  ['Murature e tramezzi', /muratur|tramezz|paret[ei]|cartongess|laterizi|blocchi|tamponament/i, [3], 27],
  ['Opere esterne', /stradal|marciapied|cordol|recinzion|cancell|giardin|prato|pozzett|fognatur/i, [17, 19, 20], 29],
  ['Altre opere', null, [], 18]];
const NOMI = CAT.map(c => c[0]), SICUREZZA = 'Costi della sicurezza', capM = t => { const m = String(t || '').match(/^(\d\d)\.\d\d/); return m ? Number(m[1]) : 0; };
/* il titolo di una voce sta nelle prime parole: quello che segue sono gli oneri compresi */
function catDi(v) { const d = String(v.des || ''), a = d.slice(0, 90), b = d.slice(0, 230), k = capM(v.tariffa); for (const t of [a, b]) for (const c of CAT) if (c[1] && c[1].test(t)) return c[0]; const c = CAT.find(x => x[2].includes(k)); return c ? c[0] : 'Altre opere'; }
const eco = M => M.eco || {}, mia = (M, t) => (eco(M).v || {})[t] || {}, categorie = M => NOMI.concat((eco(M).cat || []).filter(c => !NOMI.includes(c)));
const ordine = (M, c) => { const i = categorie(M).indexOf(c); return i < 0 ? 999 : i; };

/* ---- sicurezza compresa nel prezzo ----
   Avvertenze del prezzario Marche: ogni capitolo dice quante spese generali comprende e che parte di
   queste sono oneri di sicurezza dell'impresa. Per gli altri prezzari: 15% e 13,5%. */
const QUOTA = { 1: 12, 2: 13.5, 3: 18, 4: 25, 5: 18, 6: 13.5, 7: 18, 8: 13.5, 9: 13.5, 10: 13.5, 11: 18, 12: 13.5, 13: 15, 14: 15, 15: 15, 16: 15, 17: 15, 18: 20, 19: 22, 20: 13.5, 21: 22, 22: 13.5, 23: 13.5, 24: 25, 25: 18, 27: 13.5, 29: 15, 30: 15 }, SGC = { 19: 16, 24: 17, 30: 17 };
function sicDi(t) { const k = capM(t), sg = (SGC[k] || 15) / 100, q = (/^05\.04/.test(t) ? 20 : QUOTA[k] || 13.5) / 100; return arr(100 * sg * q / ((1 + sg) * 1.1), 2); }

/* ---- manodopera: valore consigliato quando il prezzario non la dice ---- */
const VUOTE = new Set('della delle dello degli dalla dalle nella nelle negli compreso compresa compresi comprese quanto altro occorre opera finita regola arte ogni onere sono inclusi incluso esclusi escluso mediante eseguito eseguita fornitura posa qualsiasi tipo dimensione altezza spessore qualunque'.split(' '));
const parola = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z]+/).filter(w => w.length > 4 && !VUOTE.has(w)).map(w => w.slice(0, 7)), insieme = d => new Set(parola(String(d).slice(0, 260)).slice(0, 22));
const umN = u => { u = String(u || '').toLowerCase().trim().replace('²', '2').replace('³', '3'); return u === 'm2' ? 'mq' : u === 'm3' ? 'mc' : u === 'm' ? 'ml' : /^(n\.?|nr\.?|cadauno|a corpo)$/.test(u) ? 'cad' : u; };
/* PZ: prezzari caricati. Le voci piu' simili che hanno la percentuale; se non ce ne sono, il valore tipico della categoria */
function consiglia(v, PZ) { const A = insieme(v.des), um = umN(v.um), T = []; if (A.size) (PZ || []).forEach(P => { if (!P.ins) P.ins = P.voci.map(x => insieme(x[1])); P.voci.forEach((x, i) => { if (!(x[4] > 0 && x[4] < 100) || umN(x[2]) !== um) return; const B = P.ins[i]; let c = 0; A.forEach(w => { if (B.has(w)) c++; }); const s = c / (A.size + B.size - c || 1); if (s >= 0.34 && c > 1) T.push([s, x[4], x[0], P.nome]); }); });
  T.sort((a, b) => b[0] - a[0]); const L = T.slice(0, 7); if (L.length) return { v: arr(med(L.map(x => x[1])), 1), da: 'da ' + (L.length === 1 ? 'una voce simile' : L.length + ' voci simili') + ' (' + L[0][3] + ', ' + L[0][2] + (L.length > 1 ? '…' : '') + ')', simili: true }; const c = CAT.find(x => x[0] === (v.cat || catDi(v))) || CAT[CAT.length - 1]; return { v: c[3], da: 'valore tipico di «' + c[0] + '»' }; }

/* ---- analisi dei nuovi prezzi ----
   a = {id, cod, des, um, per (unita' analizzate), sg, ut, righe:[{id, t, des, um, q, p, l}]}; l: il prezzo della riga
   comprende gia' spese generali e utile (voce presa finita da un prezzario) e si scorpora */
const TIPI = [['mat', 'Materiali'], ['man', 'Manodopera'], ['nol', 'Noli e attrezzature'], ['tra', 'Trasporti e altro']];
function analisi(a) { const sg = num(a.sg) === null ? 15 : num(a.sg), ut = num(a.ut) === null ? 10 : num(a.ut), k = (1 + sg / 100) * (1 + ut / 100), per = num(a.per) || 1, G = TIPI.map(([t, n]) => { const righe = (a.righe || []).filter(r => r.t === t).map(r => { const p = arr((num(r.p) || 0) / (r.l ? k : 1), 4); return Object.assign({}, r, { netto: p, importo: arr((num(r.q) || 0) * p) }); }); return { t, n, righe, tot: arr(righe.reduce((s, r) => s + r.importo, 0)) }; }); const costo = arr(G.reduce((s, g) => s + g.tot, 0)), spese = arr(costo * sg / 100), utile = arr((costo + spese) * ut / 100), totale = arr(costo + spese + utile), prezzo = arr(totale / per), man = G[1].tot; return { gruppi: G, costo, spese, utile, totale, prezzo, sg, ut, per, mdo: totale ? arr(100 * man / totale, 2) : 0, sic: totale ? arr(100 * spese * 0.135 / totale, 2) : 0 }; }
/* quello che manca perche' un'analisi stia in piedi */
function domande(a) { const D = [], R = t => (a.righe || []).filter(r => r.t === t); if (String(a.des || '').trim().length < 25) D.push('Descrivi la lavorazione per intero: materiale, misure, modo di posa, che cosa è compreso.'); if (!a.um) D.push('Con quale unità si misura (mq, ml, cad…)?'); if (!R('mat').length) D.push('Quali materiali servono, e quanti per ' + (num(a.per) || 1) + ' ' + (a.um || 'unità') + ', con lo sfrido? Il prezzo viene da un preventivo o da un listino: scrivilo nella riga.'); if (!R('man').length) D.push('Chi ci lavora (specializzato, qualificato, comune) e quante ore ciascuno?'); if (!R('nol').length && !a.noNol) D.push('Servono attrezzature o mezzi (trabattello, gru, tagliapiastrelle…)? Per quante ore?'); (a.righe || []).forEach(r => { if (!(num(r.q) > 0) || !(num(r.p) > 0)) D.push('Alla riga «' + (r.des || 'senza nome') + '» manca ' + (num(r.q) > 0 ? 'il prezzo' : 'la quantità') + '.'); }); return D; }
const nuovoCod = M => { const n = Math.max(0, ...(eco(M).np || []).map(a => Number((String(a.cod).match(/^NP\.?(\d+)$/i) || [])[1]) || 0), ...(M.extra || []).map(a => Number((String(a.tariffa).match(/^NP\.?(\d+)$/i) || [])[1]) || 0)); return 'NP.' + String(n + 1).padStart(2, '0'); };

/* una voce del computo: prezzo vivo se viene da un'analisi, categoria, manodopera e sicurezza compresa */
function completa(v, M) { const a = (eco(M).np || []).find(x => x.cod === v.tariffa); if (a) { const r = analisi(a); v.des = a.des; v.um = a.um; v.prezzo = r.prezzo; v.np = a.id; v.mdo = r.mdo; v.sicP = r.sic; } const m = mia(M, v.tariffa); v.cat = v.sic ? SICUREZZA : m.cat || v.cat || catDi(v); const x = num(m.mdo); v.mdoP = x !== null ? x : num(v.mdo) > 0 ? arr(v.mdo, 3) : null; v.mdoDa = x !== null ? 'mano' : v.mdoP !== null ? (a ? 'analisi' : 'prezzario') : ''; const s = num(m.sic); v.sicDa = s !== null ? 'mano' : 'calcolo'; v.sicP = v.sic ? 0 : s !== null ? s : v.sicP === undefined ? sicDi(v.tariffa) : v.sicP; return v; }
/* C: il computo gia' fatto */
function conto(C, M) { const g = []; C.voci.forEach(v => { let x = g.find(y => y.cat === v.cat); if (!x) g.push(x = { cat: v.cat, voci: [], totale: 0, mdo: 0, sic: 0 }); x.voci.push(v); x.totale = arr(x.totale + v.importo); x.mdo = arr(x.mdo + imp(v, 'mdoP')); x.sic = arr(x.sic + imp(v, 'sicP')); }); const s = k => arr(g.reduce((a, x) => a + x[k], 0)); return { gruppi: g, lavori: C.totale, mdo: s('mdo'), sic: s('sic'), psc: C.totSic || 0, senza: C.voci.filter(v => v.mdoP === null) }; }
const imp = (v, k) => arr(v.importo * (v[k] || 0) / 100);

/* ---- quadro economico ----
   righe di B: {id, n, m: 'e' (euro) | 'p' (% dei lavori con la sicurezza), v, iva (aliquota), cassa} */
const QE = pub => [{ id: 'imp', n: 'Imprevisti', m: 'p', v: 5 }, { id: 'tec', n: 'Spese tecniche: progettazione, direzione lavori, contabilità', m: 'e', v: '', cassa: 4, iva: 22 }, { id: 'csp', n: 'Coordinamento della sicurezza', m: 'e', v: '', cassa: 4, iva: 22 }, { id: 'ind', n: 'Rilievi, indagini e accertamenti', m: 'e', v: '', iva: 22 }, { id: 'all', n: 'Allacciamenti ai pubblici servizi', m: 'e', v: '', iva: 22 }].concat(pub ? [{ id: 'inc', n: 'Incentivi per funzioni tecniche (art. 45 D.Lgs. 36/2023)', m: 'p', v: 2 }, { id: 'anac', n: 'Contributo ANAC e pubblicità', m: 'e', v: '' }, { id: 'col', n: 'Collaudi', m: 'e', v: '', cassa: 4, iva: 22 }] : [{ id: 'dir', n: 'Diritti di segreteria, bolli, catasto', m: 'e', v: '' }]);
function quadro(M, K, pub) { const q = eco(M).qe || {}, iva = num(q.iva) === null ? 10 : num(q.iva), A = arr(K.lavori + K.psc), B = (q.b || QE(pub)).map(r => { const v = arr(r.m === 'p' ? A * (num(r.v) || 0) / 100 : num(r.v) || 0), cassa = arr(v * (num(r.cassa) || 0) / 100); return Object.assign({}, r, { imponibile: v, cassa$: cassa, iva$: arr((v + cassa) * (num(r.iva) || 0) / 100) }); }), s = k => arr(B.reduce((a, r) => a + r[k], 0)), ivaL = arr(A * iva / 100), totB = arr(s('imponibile') + s('cassa$') + s('iva$') + ivaL); return { pub, iva, lavori: K.lavori, mdo: K.mdo, sic: K.sic, psc: K.psc, ribasso: pub ? arr(K.lavori - K.mdo) : K.lavori, A, B, cassa: s('cassa$'), ivaB: s('iva$'), ivaL, totB, totale: arr(A + totB), righe: B }; }
/* le righe del quadro come si stampano: {k: sigla, n: testo, v: importo o null, b: grassetto, d: "di cui"} */
function righeQuadro(q) { const R = [], add = (k, n, v, o) => R.push(Object.assign({ k, n, v }, o)); add('A', 'IMPORTO DEI LAVORI', null, { b: true }); add('A.1', 'Lavori', q.lavori); if (q.mdo) add('', 'di cui manodopera (' + pc(q.mdo, q.lavori) + ')', q.mdo, { d: true }); if (q.sic) add('', 'di cui oneri di sicurezza compresi nei prezzi (' + pc(q.sic, q.lavori) + ')', q.sic, { d: true }); add('A.2', 'Costi della sicurezza, non soggetti a ribasso', q.psc); if (q.pub) add('', 'Importo soggetto a ribasso, senza manodopera e sicurezza (art. 41 c. 14 D.Lgs. 36/2023)', q.ribasso, { d: true }); add('', 'Totale A', q.A, { b: true }); add('B', 'SOMME A DISPOSIZIONE', null, { b: true }); let i = 0; q.B.forEach(r => { if (r.imponibile) add('B.' + ++i, r.n + (r.m === 'p' ? ' (' + String(r.v).replace('.', ',') + '% di A)' : ''), r.imponibile); }); if (q.cassa) add('B.' + ++i, 'Contributi previdenziali sulle spese tecniche', q.cassa); if (q.ivaL) add('B.' + ++i, 'IVA sui lavori (' + String(q.iva).replace('.', ',') + '%)', q.ivaL); if (q.ivaB) add('B.' + ++i, 'IVA sulle altre voci', q.ivaB); add('', 'Totale B', q.totB, { b: true }); add('', 'TOTALE GENERALE (A + B)', q.totale, { b: true }); return R; }
const pc = (a, b) => (b ? (100 * a / b).toFixed(2).replace('.', ',') : '0') + '%';
return { righeQuadro, lettere, parole, CAT, NOMI, SICUREZZA, categorie, ordine, catDi, sicDi, consiglia, analisi, domande, nuovoCod, completa, conto, imp, TIPI, QE, quadro, arr, num, umN };
});
