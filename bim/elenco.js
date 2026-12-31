/* L'ELENCO DEGLI ELABORATI E IL MODELLO (solo conti)
   Nella commessa c'e' un elenco solo, quello di «Elenco elaborati e testatine»: le righe nate dal modello
   (tavole, relazione, abachi, computo, PSC…) portano mod = '<id modello>:<chiave>' e pro = i valori proposti
   l'ultima volta. Finche' la persona non cambia un numero o un nome la riga segue il modello; quello che ha
   scritto lei resta. Le righe scritte a mano e i file caricati non si toccano mai.
   d = dati della testatina: elaborati[], tolti[] (mod levati dalla persona: non tornano da soli). */
(function (radice, fab) { if (typeof module === 'object' && module.exports) module.exports = fab(); else radice.BIM_ELE = fab(); })(this, function () {
'use strict';
const CAMPI = [['numero', 'n'], ['categoria', 'c'], ['titolo', 't']], txt = v => String(v === undefined || v === null ? '' : v);
/* «T.01», «t 1» e «T1» sono lo stesso numero */
const norma = s => txt(s).toUpperCase().replace(/[^A-Z0-9]+/g, '.').replace(/([A-Z])(\d)/g, '$1.$2').replace(/(^|\.)0+(?=\d)/g, '$1').replace(/^\.|\.$/g, '');
const doc = x => x.mod && !/:al-/.test(x.mod), delModello = (x, id) => doc(x) && x.mod.slice(0, x.mod.indexOf(':')) === String(id), chiave = x => x.mod.slice(x.mod.indexOf(':') + 1);
/* il primo numero libero: T.1 occupato -> T.2, T.3… */
function libero(n, usati) { if (!norma(n) || !usati.has(norma(n))) return n; const m = txt(n).match(/^(.*?)(\d+)(\D*)$/); if (!m) return n; for (let k = Number(m[2]) + 1; k < 1000; k++) { const x = m[1] + k + m[3]; if (!usati.has(norma(x))) return x; } return n; }
/* L = gli elaborati del modello id: [{k, numero, categoria, titolo, scala, no, L}]. o.aggiungi = mettili tutti adesso;
   o.solo = chiave da rimettere anche se era stata tolta; o.forza = {k, c} campo appena scritto nel modello.
   Torna {cambiato, nuovi, tolti, attesa}: attesa = quanti si potrebbero aggiungere e aspettano la persona */
function allinea(d, id, L, o) {
  o = o || {}; const prima = JSON.stringify([d.elaborati, d.tolti]); let E = (d.elaborati || []).slice(), tolti = (d.tolti || []).slice(); const mia = x => delModello(x, id), usati = x0 => new Set(E.filter(x => x !== x0).map(x => norma(x.numero)));
  /* il primo giro in un elenco scritto a mano aspetta la persona: due elenchi mescolati da soli farebbero confusione */
  const auto = !!o.aggiungi || E.some(mia) || !E.some(x => txt(x.numero).trim() || txt(x.titolo).trim() || x.file) , R = { nuovi: 0, tolti: 0, attesa: 0 };
  if (o.solo) tolti = tolti.filter(m => m !== id + ':' + o.solo); if (o.aggiungi) tolti = tolti.filter(m => m.slice(0, m.indexOf(':')) !== String(id));
  const toccata = x => !x.pro || CAMPI.some(([c, k]) => txt(x[c]) !== txt(x.pro[k]) && !(k === 'n' && txt(x[c]) === x.pro.g)), per = new Map(L.map(e => [e.k, e]));
  E = E.filter(x => { if (!mia(x) || x.file) return true; const e = per.get(chiave(x)); if (e ? !e.no : toccata(x)) return true; R.tolti++; return false; });
  let dopo = -1; L.forEach(e => { if (e.no) return; const mod = id + ':' + e.k, i = E.findIndex(x => x.mod === mod), val = { n: txt(e.numero), c: txt(e.categoria), t: txt(e.titolo) };
    if (i >= 0) { const x = E[i] = Object.assign({}, E[i]), p = x.pro || val; CAMPI.forEach(([c, k]) => { const vuole = o.forza && o.forza.k === e.k && o.forza.c === k; if (vuole || (txt(x[c]) === txt(p[k]) && txt(p[k]) !== val[k] && !(k === 'n' && usati(E[i]).has(norma(val.n))))) x[c] = val[k]; }); x.pro = p.g ? Object.assign(val, { g: p.g }) : val; if ((e.L || e.scala) && !x.file) x.scala = txt(e.scala); dopo = i; return; }
    if (tolti.includes(mod)) return; if (!auto && o.solo !== e.k) { R.attesa++; return; }
    const x = { numero: libero(val.n, usati(null)), categoria: val.c, titolo: val.t, scala: txt(e.scala), mod, pro: val }; if (x.numero !== val.n) val.g = x.numero; if (dopo < 0) { const j = E.map(mia).indexOf(true); dopo = j >= 0 ? j - 1 : E.length - 1; } E.splice(++dopo, 0, x); R.nuovi++; });
  /* le righe vuote lasciate li' non servono piu' quando arriva l'elenco vero */
  if (R.nuovi) E = E.filter(x => x.mod || x.file || txt(x.numero).trim() || txt(x.titolo).trim());
  d.elaborati = E; if (tolti.length) d.tolti = tolti; else delete d.tolti; R.cambiato = JSON.stringify([d.elaborati, d.tolti]) !== prima; return R; }
/* la persona toglie la riga i: se viene dal modello non deve tornare da sola */
function togli(d, i) { const x = d.elaborati[i]; if (!x) return; d.elaborati.splice(i, 1); if (doc(x)) d.tolti = (d.tolti || []).filter(m => m !== x.mod).concat([x.mod]); }
/* numeri usati due volte: indici delle righe */
function doppi(E) { const g = {}; (E || []).forEach((x, i) => { const n = norma(x.numero); if (n) (g[n] = g[n] || []).push(i); }); return new Set([].concat(...Object.values(g).filter(L => L.length > 1))); }
/* le righe di un modello, come le vuole U.elaborati: chiave -> {n, c, t} */
const scritti = (d, id) => { const o = {}; ((d && d.elaborati) || []).forEach(x => { if (delModello(x, id)) o[chiave(x)] = { n: txt(x.numero), c: txt(x.categoria), t: txt(x.titolo) }; }); return o; };
/* in quale parte del modello sta un elaborato: [vista, sottopagina] */
const DOVE = { inq: ['inq'], rel: ['relazione'], abI: ['abachi', 'inf'], abM: ['abachi', 'mur'], abS: ['abachi', 'sol'], abR: ['abachi', 'arr'], psc: ['sicurezza', 'tes'], ris: ['sicurezza', 'lav'], fas: ['sicurezza', 'fas'], sic: ['sicurezza', 'cos'], cro: ['computo', 'cro'], mdo: ['computo', 'inc'], app: ['computo', 'app'], np: ['computo', 'np'], qe: ['computo', 'qe'], foto: ['foto'] };
const dove = mod => { const k = mod.slice(mod.indexOf(':') + 1); return DOVE[k] || (/^tav/.test(k) ? ['tavole'] : ['computo']); };
return { allinea, togli, doppi, scritti, libero, norma, dove, doc, delModello, chiave };
});
