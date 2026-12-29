const fs=require('fs'),vm=require('vm');
const h=fs.readFileSync(require('path').join(__dirname,'..','index.html'),'utf8');
const blocks=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);

// stub minimo di DOM/Supabase: ci interessa solo la logica pura
const noop=()=>{}; const elStub=()=>({value:'',textContent:'',innerHTML:'',style:{},classList:{add:noop,remove:noop,toggle:noop,contains:()=>false},dataset:{},appendChild:noop,addEventListener:noop,querySelectorAll:()=>[],getBoundingClientRect:()=>({}),remove:noop,onclick:null});
const ctx={console,setTimeout,clearInterval,setInterval:()=>0,Date,Math,Number,String,Object,Array,Set,JSON,isNaN,parseInt,parseFloat,prompt:()=>null,confirm:()=>true,
  supabase:{createClient:()=>new Proxy({},{get:()=>()=>new Proxy({},{get:()=>()=>Promise.resolve({data:[],error:null})})})},
  window:{location:{href:''},innerWidth:1200,innerHeight:800},
  document:{getElementById:elStub,querySelector:elStub,querySelectorAll:()=>[],addEventListener:noop,createElement:elStub,body:elStub(),hidden:false}};
ctx.globalThis=ctx;
vm.createContext(ctx);
try{vm.runInContext(blocks.slice(0,4).join('\n;\n')+'\n;Object.assign(globalThis,{pd,iso,today,todayISO,addD,diffD,fdate,isLate,isSoon,dueLabel,esc,ini,pianifica,statoDerivato,scadenze,praticaLate,praticaOpen,progressOf,costoDi,costoAttuale,costoCommessa,eEsterna,nomiEsterni,r2,ISA_TIPI,isaBreve,isaCompleto,isaVoci,isaRiepilogo,percentualiA100,isaAnniConDati,CATEGORIE_COSTO,nomeCategoria,annoCosto,costiAnno,totCosti,riepilogoCosti,anniCosti,esterniDi,esterniTutti,daPagare,giaPagate,totEsterni,daFare,inCarico,titolare,allineaFineCommessa,scadenzaViva,scadenzaSospesa,riguarda,migrazioneDi,feriale,ferialiTra,sociTecnici,contributiTask,cmpCodice,prossimoCodice,codiceOccupato,periodoFase,partecipantiFase,impegnoStimato,impegnoPerFase,oreFase,scordaImpegno,STUDIO,S,TEMPLATES,CONDIZIONI,PRATICHE_CAT,catalogoPratiche,voceCatalogo,praticaCoperta,COND_LAVORI_PUBBLICI,IMPIANTI_GENERICHE,DISCIPLINE,discDaChiave,indovinaDisciplina,titoloVoce,dividiRata});',ctx)}catch(e){console.log('LOAD ERR',e.message)}

let fail=0;
const r2b=n=>Math.round(n*100)/100;
const t=(name,cond,got)=>{ if(!cond){fail++;console.log('  ✗',name,'→',JSON.stringify(got));} else console.log('  ✓',name); };

console.log('\n— DATE —');
t('pd/iso round-trip','2026-03-09'===ctx.iso(ctx.pd('2026-03-09')),ctx.iso(ctx.pd('2026-03-09')));
t('fdate italiano',ctx.fdate('2026-03-09')==='09/03/2026',ctx.fdate('2026-03-09'));
t('oggi NON è scaduto',ctx.isLate(ctx.todayISO())===false,ctx.isLate(ctx.todayISO()));
t('ieri è scaduto',ctx.isLate(ctx.iso(ctx.addD(ctx.today(),-1)))===true,null);
t('domani non è scaduto',ctx.isLate(ctx.iso(ctx.addD(ctx.today(),1)))===false,null);
t('dueLabel oggi',ctx.dueLabel(ctx.todayISO())==='oggi',ctx.dueLabel(ctx.todayISO()));
t('dueLabel domani',ctx.dueLabel(ctx.iso(ctx.addD(ctx.today(),1)))==='domani',null);
t('null safe',ctx.fdate(null)==='-'&&ctx.isLate(null)===false,null);
t('esc apostrofo',ctx.esc(`a'<b>`)==='a&#39;&lt;b&gt;',ctx.esc(`a'<b>`));
t('esc numero 0',ctx.esc(0)==='0',ctx.esc(0));
t('ini due iniziali',ctx.ini('Mario Rossi Bianchi')==='MR',ctx.ini('Mario Rossi Bianchi'));

console.log('\n— TEMPLATE —');
const tk=Object.keys(ctx.TEMPLATES);
t('9 template',tk.length===9,tk);
let tot=0,fasiTot=0;
tk.forEach(k=>{const T=ctx.TEMPLATES[k];fasiTot+=T.fasi.length;T.fasi.forEach(f=>tot+=f.att.length);});
console.log('   fasi totali:',fasiTot,'| attività totali:',tot);
t('ogni attività ha titolo',tk.every(k=>ctx.TEMPLATES[k].fasi.every(f=>f.att.every(a=>a.t&&a.t.length>3))),null);
t('cond usate esistono',(()=>{const ok=ctx.CONDIZIONI.map(c=>c.k);
  return tk.every(k=>ctx.TEMPLATES[k].fasi.every(f=>(!f.cond||ok.includes(f.cond))&&f.att.every(a=>!a.cond||ok.includes(a.cond))));})(),null);
t('pratiche: cond valide',ctx.PRATICHE_CAT.every(p=>!p.cond||ctx.CONDIZIONI.map(c=>c.k).includes(p.cond)),
  ctx.PRATICHE_CAT.filter(p=>p.cond&&!ctx.CONDIZIONI.map(c=>c.k).includes(p.cond)).map(p=>p.cond));

console.log('\n— DISCIPLINE —');
{ const V=ctx.TEMPLATES.pubblico, N=ctx.TEMPLATES.lavori_pubblici, tit=T=>T.fasi.flatMap(f=>f.att.map(a=>a.t));
  const nuovi=tit(N), persi=tit(V).filter(x=>!nuovi.includes(x)&&!ctx.IMPIANTI_GENERICHE.includes(x));
  t('il percorso per discipline contiene tutte le attività dell opera pubblica',!persi.length,persi);
  const kk=ctx.DISCIPLINE.map(d=>d.k);
  t('ogni fase ha una disciplina esistente o è generale',N.fasi.every(f=>!f.disc||kk.includes(f.disc)),N.fasi.filter(f=>!kk.includes(f.disc)).map(f=>f.k));
  t('ogni disciplina ha almeno una fase (verifica e perizie no: non sono fasi di lavori pubblici)',kk.every(k=>k==='perizie'||k==='verifica'||N.fasi.some(f=>f.disc===k)),kk.filter(k=>!N.fasi.some(f=>f.disc===k)));
  t('chiavi delle fasi senza doppioni',new Set(N.fasi.map(f=>f.k)).size===N.fasi.length,null);
  const senza=Object.keys(ctx.TEMPLATES).filter(k=>k!=='vuoto'&&k!=='lavori_pubblici').flatMap(k=>ctx.TEMPLATES[k].fasi.filter(f=>!ctx.discDaChiave(f.k)).map(f=>k+':'+f.k));
  t('sono generali solo incarico, firme, pareri, titoli, gara e chiusura',senza.every(x=>/:(avvio|firme|titolo|chiusura|pareri|presentazione|enti|cds|verifica|gara|collaudo|istanze|pratica_edilizia)$/.test(x)),senza);
  t('anche la fase importata',ctx.discDaChiave('avvio_interno')===''&&ctx.discDaChiave('progetto_interno')==='architettonica'&&ctx.discDaChiave('dl_lavori_pubblici')==='dl_sicurezza'&&ctx.discDaChiave('generale')==='',ctx.discDaChiave('avvio_interno'));
  const p=ctx.pianifica('lavori_pubblici',ctx.COND_LAVORI_PUBBLICI,'2026-01-07'), ini=k=>p.fasi.find(f=>f.fase_key===k).data_inizio;
  t('le discipline dell esecutivo partono insieme',ini('esecutivo')===ini('es_strutture')&&ini('esecutivo')===ini('es_coerenza'),null);
  const cat=p.fasi.find(f=>f.fase_key==='accatastamento'), col=p.fasi.find(f=>f.fase_key==='collaudo');
  t('accatastamento: una fase sua, prima del collaudo, con le pratiche catastali',cat&&cat.ordine<col.ordine&&cat.att.some(a=>/Pregeo/.test(a.title))&&!col.att.some(a=>/catast|Pregeo/i.test(a.title)),[cat&&cat.att.map(a=>a.title),col.att.map(a=>a.title)]);
  t('nessuna fase nasce senza attività da fare',p.fasi.every(f=>f.att.some(a=>!a.opzionale)),p.fasi.filter(f=>!f.att.some(a=>!a.opzionale)).map(f=>f.fase_key));
  t('la verifica comincia dopo l esecutivo',ini('verifica')>ini('esecutivo'),null);
  [['Progetto degli impianti elettrici','elettrici'],['Pratica antincendio VVF','antincendio'],['Calcolo strutturale','strutture'],['Rilievo','preliminari'],
   ['Relazione legge 10','meccanici'],['Progetto architettonico','architettonica'],['Aggiornamento catastale','catasto'],['Accesso e acquisizione documentale presso il SUE e gli uffici catastali','preliminari'],['Agibilità','architettonica'],['Relazione su verifica carichi pannelli fotovoltaici su copertura','strutture'],['Verifica statica e resistenza alla spinta su parete di cartongesso','strutture'],['Verifica della portata della soletta (comprese indagini)','strutture'],['Impianto fotovoltaico','elettrici'],['Redazione perizia immobiliare secondo metodi di stima - Perizia giurata.','perizie'],['Stima immobiliare e relazione peritale','perizie'],['Consulenza strutturale','strutture'],['Consulenza tecnica','perizie'],['Relazione di conformità edilizia con stima dei costi','architettonica'],['Perizia di variante: progetto','architettonica'],['Accesso agli atti al Genio civile','preliminari'],['Pratica genio civile in sanatoria','strutture'],['Qualcosa','']].forEach(x=>t('disciplina di «'+x[0]+'»',ctx.indovinaDisciplina(x[0])===x[1],ctx.indovinaDisciplina(x[0])));
  const rr=ctx.dividiRata({descrizione:'Acconto — 50% dei punti 1A, 1B',righe:[{voce:'A',importo:1,disciplina:'strutture'},{voce:'B',importo:2,disciplina:'preliminari'}]});
  t('la rata si divide, una disciplina per scaglione',rr.length===2&&rr[0].disciplina==='preliminari'&&rr[0].righe.length===1,rr);
}
console.log('\n— PIANIFICAZIONE —');
const full=ctx.CONDIZIONI.map(c=>c.k);
const p1=ctx.pianifica('privato',full,'2026-01-07');
t('privato completo: 13 fasi',p1.fasi.length===13,p1.fasi.length);
console.log('   attività generate:',p1.fasi.reduce((a,f)=>a+f.att.length,0),'| pratiche:',p1.pratiche.length);
t('tutte le attività hanno scadenza',p1.fasi.every(f=>f.att.every(a=>a.due_date)),null);
t('scadenze crescenti nella fase',p1.fasi.every(f=>{const d=f.att.filter(a=>!a.is_milestone).map(a=>a.due_date);return d.every((x,i)=>i===0||x>=d[i-1]);}),null);
t('fasi ordinate',p1.fasi.every((f,i)=>f.ordine===i),null);
t('inizio = data richiesta',p1.fasi[0].data_inizio==='2026-01-07',p1.fasi[0].data_inizio);

const p2=ctx.pianifica('privato',['strutture','impianti'],'2026-01-07');
t('senza vincoli: meno fasi',p2.fasi.length<p1.fasi.length,[p2.fasi.length,p1.fasi.length]);
t('senza paesaggistico: nessuna ISTANZA paesaggistica',
  !p2.fasi.some(f=>f.att.some(a=>/^(Istanza|Relazione|Rendering).*paesagg/i.test(a.title))),
  p2.fasi.flatMap(f=>f.att.filter(a=>/^(Istanza|Relazione|Rendering).*paesagg/i.test(a.title)).map(a=>a.title)));
t('con paesaggistico: documentazione presente',
  p1.fasi.some(f=>f.att.some(a=>/^Relazione paesaggistica/.test(a.title))),null);
t('verifica vincoli sempre presente (base)',
  p2.fasi.some(f=>f.att.some(a=>/^Verifica dei vincoli/.test(a.title))),null);
t('senza sismica_aut: no art.94, si art.93',
  !p2.fasi.some(f=>f.att.some(a=>/\b94 DPR/.test(a.rif_normativo||''))) &&
   p2.fasi.some(f=>f.att.some(a=>/\b93\b/.test(a.rif_normativo||''))),null);
t('milestone scadono a fine fase',
  p1.fasi.every(f=>f.att.filter(a=>a.is_milestone).every(a=>a.due_date===f.data_fine_prevista)),null);
t('senza vvf: nessuna pratica VVF',!p2.pratiche.some(x=>/Vigili/.test(x.ente)),null);
/* Come per le opere pubbliche: ogni elaborato deve dire che cosa contiene,
   altrimenti la checklist e' un elenco di titoli e non aiuta chi la esegue. */
t('nel privato ogni attività dice cosa deve contenere',
  (()=>{const a=p1.fasi.reduce((x,f)=>x.concat(f.att),[]);
        return a.filter(x=>x.contenuto&&x.contenuto.length>40).length===a.length;})(),
  p1.fasi.reduce((x,f)=>x.concat(f.att),[]).filter(x=>!x.contenuto).map(x=>x.title));
const p3=ctx.pianifica('vuoto',[],null);
t('template vuoto: 1 fase 0 attività',p3.fasi.length===1&&p3.fasi[0].att.length===0,p3.fasi.length);
const p4=ctx.pianifica('pubblico',full,'2026-02-02');
t('pubblico: 9 fasi',p4.fasi.length===9,p4.fasi.length);
const p5=ctx.pianifica('strutture',full,null);
t('strutture: 7 fasi',p5.fasi.length===7,p5.fasi.length);
const p6=ctx.pianifica('vincolo',full,null);
t('vincolo: 6 fasi',p6.fasi.length===6,p6.fasi.length);

console.log('\n— VIOLAZIONI ALLE NORME SISMICHE —');
const sisTot=ctx.pianifica('sismica',full,'2026-03-02');
t('con tutti i casi attivi ci sono 10 fasi',sisTot.fasi.length===10,sisTot.fasi.length);
console.log('   sismica → '+sisTot.fasi.length+' fasi · '
  +sisTot.fasi.reduce((a,f)=>a+f.att.length,0)+' attivita · '+sisTot.pratiche.length+' pratiche');
const tutteAtt=p=>p.fasi.reduce((a,f)=>a.concat(f.att),[]);

/* il bivio: ogni caso porta con se' i suoi atti e lascia fuori gli altri */
const soloToll=ctx.pianifica('sismica',['viol_tolleranze'],'2026-03-02');
const soloParz=ctx.pianifica('sismica',['viol_parziale'],'2026-03-02');
const soloTot =ctx.pianifica('sismica',['viol_totale'],'2026-03-02');
t('le tolleranze portano la dichiarazione asseverata',
  tutteAtt(soloToll).some(a=>/tolleranza costruttiva/.test(a.title)),null);
t('e non l accertamento di conformita',
  !tutteAtt(soloToll).some(a=>/accertamento di conformit/i.test(a.title)),
  tutteAtt(soloToll).filter(a=>/accertamento/i.test(a.title)).map(a=>a.title));
t('la parziale difformita porta l autorizzazione sismica postuma',
  tutteAtt(soloParz).some(a=>/autorizzazione sismica postuma/i.test(a.title)),null);
t('la totale difformita porta l istanza in assenza di titolo',
  tutteAtt(soloTot).some(a=>/in assenza di titolo/i.test(a.title)),null);
t('e avverte che il titolo sismico postumo va verificato',
  tutteAtt(soloTot).some(a=>/ammissibilit/i.test(a.title)),null);
t('ogni caso genera la propria pratica',
  soloToll.pratiche.some(x=>x.k==='tolleranze_sis')
  &&soloParz.pratiche.some(x=>x.k==='san_36bis')
  &&soloTot.pratiche.some(x=>x.k==='san_36'),
  [soloToll.pratiche.map(x=>x.k),soloParz.pratiche.map(x=>x.k),soloTot.pratiche.map(x=>x.k)]);
t('l accesso agli atti sismici c e sempre',
  [sisTot,soloToll,soloParz,soloTot].every(x=>x.pratiche.some(y=>y.k==='atti_sismici')),null);
t('non si porta dietro pratiche estranee',
  sisTot.pratiche.length<=10&&!sisTot.pratiche.some(x=>/Vigili|paesagg|allacc/i.test(x.ente+x.tipo)),
  sisTot.pratiche.map(x=>x.k));
t('la ricostruzione documentale precede il rilievo e la qualificazione',
  sisTot.fasi.findIndex(f=>f.fase_key==='ricostruzione')
    <sisTot.fasi.findIndex(f=>f.fase_key==='rilievo'),null);
t('le indagini precedono le verifiche',
  sisTot.fasi.findIndex(f=>f.fase_key==='conoscenza')
    <sisTot.fasi.findIndex(f=>f.fase_key==='verifiche'),null);
t('la pratica sismica precede quella edilizia',
  sisTot.fasi.findIndex(f=>f.fase_key==='pratica_sismica')
    <sisTot.fasi.findIndex(f=>f.fase_key==='pratica_edilizia'),null);
t('la data di realizzazione si accerta prima delle verifiche',
  sisTot.fasi.findIndex(f=>f.att.some(a=>/data di realizzazione/i.test(a.title)))
    <sisTot.fasi.findIndex(f=>f.fase_key==='verifiche'),null);
t('le norme dell epoca sono richiamate esplicitamente',
  tutteAtt(sisTot).some(a=>/all.epoca/i.test(a.contenuto||'')),null);

console.log('\n— AVANZAMENTO —');
ctx.S.tasks=[{id:'a',commessa_fase_id:'F',status:'da_fare',opzionale:false},
             {id:'b',commessa_fase_id:'F',status:'da_fare',opzionale:false},
             {id:'c',commessa_fase_id:'F',status:'da_fare',opzionale:true}];
t('nessuna chiusa → non_avviata',ctx.statoDerivato('F')==='non_avviata',ctx.statoDerivato('F'));
ctx.S.tasks[0].status='completato';
t('una chiusa → in_corso',ctx.statoDerivato('F')==='in_corso',ctx.statoDerivato('F'));
ctx.S.tasks[1].status='completato';
t('opzionale ignorata → completata',ctx.statoDerivato('F')==='completata',ctx.statoDerivato('F'));
ctx.S.tasks[1].status='in_corso';
t('in corso → in_corso',ctx.statoDerivato('F')==='in_corso',ctx.statoDerivato('F'));
t('fase senza attività → null',ctx.statoDerivato('X')===null,ctx.statoDerivato('X'));

console.log('\n— SCADENZE —');
ctx.S.tasks=[{id:'1',status:'da_fare',due_date:ctx.iso(ctx.addD(ctx.today(),-3)),title:'vecchio',project_id:'P',assignee_id:'U'},
             {id:'2',status:'completato',due_date:ctx.iso(ctx.addD(ctx.today(),-9)),title:'chiuso',project_id:'P',assignee_id:'U'},
             {id:'3',status:'da_fare',due_date:ctx.iso(ctx.addD(ctx.today(),5)),title:'futuro',project_id:'P',assignee_id:'Z'}];
ctx.S.pratiche=[{id:'p1',stato:'inviata',data_scadenza:ctx.iso(ctx.addD(ctx.today(),-1)),ente:'VVF',tipo:'SCIA',project_id:'P',responsabile_id:'U'},
                {id:'p2',stato:'rilasciata',data_scadenza:ctx.iso(ctx.addD(ctx.today(),-30)),ente:'X',tipo:'Y',project_id:'P',responsabile_id:'U'}];
const sc=ctx.scadenze(null);
t('esclude task completati',!sc.some(s=>s.id==='2'),sc.map(s=>s.id));
t('esclude pratiche rilasciate',!sc.some(s=>s.id==='p2'),null);
t('ordinate per data',sc.map(s=>s.date).every((d,i)=>i===0||d>=sc[i-1].date),sc.map(s=>s.date));
t('filtro per utente',ctx.scadenze('U').length===2,ctx.scadenze('U').length);
t('pratica scaduta rilevata',ctx.praticaLate(ctx.S.pratiche[0])===true,null);
t('pratica chiusa non scaduta',ctx.praticaLate(ctx.S.pratiche[1])===false,null);


console.log('\n— PRATICA SNELLA (interno) —');
const pi=ctx.pianifica('interno',full,'2026-09-01');
t('interno: 6 fasi',pi.fasi.length===6,pi.fasi.length);
const nAttI=pi.fasi.reduce((a,f)=>a+f.att.length,0);
console.log('   attività:',nAttI,'| pratiche:',pi.pratiche.length);
t('interno resta snella anche con tutte le condizioni', nAttI<60, nAttI);
t('interno genera pochissime pratiche', pi.pratiche.length<=3, pi.pratiche.map(x=>x.k));
t('interno genera la CILA', pi.pratiche.some(x=>x.k==='cila'), pi.pratiche.map(x=>x.k));
t('privato genera il titolo edilizio', ctx.pianifica('privato',full,null).pratiche.some(x=>x.k==='titolo_edilizio'), null);
t('interno non genera pareri di enti terzi',
  !pi.fasi.some(f=>f.att.some(a=>/Soprintendenza|Vigili del Fuoco|paesagg/i.test((a.ente||'')+a.title))),
  pi.fasi.flatMap(f=>f.att.filter(a=>/Soprintendenza|Vigili|paesagg/i.test((a.ente||'')+a.title)).map(a=>a.title)));

console.log('\n— FIRME ANTICIPATE —');
['interno','privato','strutture','vincolo'].forEach(k=>{
  const pl=ctx.pianifica(k,full,'2026-09-01');
  const idx=pl.fasi.findIndex(f=>f.fase_key==='firme');
  t(k+': ha la fase firme',idx>=0,idx);
  if(idx<0) return;
  t(k+': firme nella prima metà del percorso',idx<pl.fasi.length/2,idx+'/'+pl.fasi.length);
  const firme=pl.fasi[idx].att.filter(a=>a.categoria==='firma_cliente');
  t(k+': la fase firme contiene documenti da firmare',firme.length>=2,firme.length);
  // nessun documento da firmare deve stare DOPO la presentazione delle pratiche
  const ultimaFirma=Math.max(...pl.fasi.map((f,i)=>f.att.some(a=>a.categoria==='firma_cliente')?i:-1));
  t(k+': nessuna firma isolata a fine percorso',ultimaFirma<pl.fasi.length-1||k==='privato',ultimaFirma);
});
const pp=ctx.pianifica('privato',full,'2026-09-01');
t('privato: firme prima dei pareri agli enti',
  pp.fasi.findIndex(f=>f.fase_key==='firme') < pp.fasi.findIndex(f=>f.fase_key==='pareri'),
  pp.fasi.map(f=>f.fase_key));
t('privato: firme dopo che il progetto e impostato',
  pp.fasi.findIndex(f=>f.fase_key==='preliminare') < pp.fasi.findIndex(f=>f.fase_key==='firme'),null);
t('privato: una procura per ogni pratica telematica',(()=>{
  const nProc=pp.pratiche.filter(x=>x.proc).length;
  return nProc>=5;})(), pp.pratiche.filter(x=>x.proc).length);

console.log('\n— OPERE PUBBLICHE: DOCUMENTAZIONE PRIMA DEI PARERI —');
const pu=ctx.pianifica('pubblico',full,'2026-09-01');
const iEnti=pu.fasi.findIndex(f=>f.fase_key==='enti');
const iPfte=pu.fasi.findIndex(f=>f.fase_key==='pfte');
const iCds =pu.fasi.findIndex(f=>f.fase_key==='cds');
t('documentazione enti prima del PFTE',iEnti<iPfte,[iEnti,iPfte]);
t('PFTE prima della conferenza di servizi',iPfte<iCds,[iPfte,iCds]);
t('stralcio archeologico nella fase enti, non nel PFTE',
  pu.fasi[iEnti].att.some(a=>/stralcio.*archeolog/i.test(a.title)),null);
t('prerequisiti dei pareri marcati',
  pu.fasi[iEnti].att.filter(a=>a.categoria==='prereq_parere').length>=5,
  pu.fasi[iEnti].att.filter(a=>a.categoria==='prereq_parere').length);
/* Il PFTE ha assorbito il vecchio definitivo: quella fase non deve piu' esistere
   in nessuna configurazione del template pubblico. */
t('il progetto definitivo non esiste piu nel pubblico',
  ctx.TEMPLATES.pubblico.fasi.every(f=>f.k!=='definitivo'),
  ctx.TEMPLATES.pubblico.fasi.map(f=>f.k));
t('nessuna condizione "definitivo" residua',
  !ctx.CONDIZIONI.some(c=>c.k==='definitivo'),ctx.CONDIZIONI.map(c=>c.k));
t('generando non compare la fase definitivo',
  ctx.pianifica('pubblico',['strutture','dl','definitivo'],null).fasi.every(f=>f.fase_key!=='definitivo'),null);

console.log('\n— PFTE SECONDO L ALLEGATO I.7 —');
const pfte=ctx.TEMPLATES.pubblico.fasi.find(f=>f.k==='pfte');
t('la fase PFTE esiste',!!pfte,null);
const tit=pfte.att.map(a=>a.t);
/* Le lettere dell'art. 6 c. 7: se una sparisce dal template, l'elaborato non
   viene generato e il collaboratore non sa che deve produrlo. */
['a) Relazione generale','b) Relazione tecnica','c) Relazione di verifica preventiva',
 'd) Studio di impatto ambientale','e) Relazione di sostenibilità','f) Rilievi plano-altimetrici',
 'g) Modelli informativi','h) Elaborati grafici','i) Computo estimativo',
 'l) Quadro economico','m) Piano economico e finanziario','n) Cronoprogramma',
 'o) Piano di sicurezza'].forEach(x=>
  t('elaborato presente: '+x, tit.some(y=>y.indexOf(x)===0), tit.filter(y=>y[0]===x[0])));
t('piano particellare di esproprio previsto',
  tit.some(y=>/particellare di esproprio/i.test(y)),null);
t('verifica di completezza sull Allegato I.7',
  tit.some(y=>/completezza rispetto all/i.test(y)),null);
t('ogni elaborato richiama la norma',
  pfte.att.filter(a=>/^[a-o]\)/.test(a.t)).every(a=>/All\. I\.7/.test(a.rif||'')),
  pfte.att.filter(a=>/^[a-o]\)/.test(a.t)&&!/All\. I\.7/.test(a.rif||'')).map(a=>a.t));
t('ogni elaborato dice cosa deve contenere',
  pfte.att.filter(a=>/^[a-o]\)/.test(a.t)).every(a=>(a.cont||'').length>80),
  pfte.att.filter(a=>/^[a-o]\)/.test(a.t)&&(a.cont||'').length<=80).map(a=>a.t));
t('gli elaborati condizionati restano tali',
  pfte.att.find(a=>/^d\)/.test(a.t)).cond==='via'
  && pfte.att.find(a=>/^c\)/.test(a.t)).cond==='archeologico',null);
t('esproprio e una condizione selezionabile',
  ctx.CONDIZIONI.some(c=>c.k==='esproprio'),null);
t('senza esproprio il piano particellare non viene generato',
  ctx.pianifica('pubblico',['strutture'],null).fasi
    .find(f=>f.fase_key==='pfte').att.every(a=>!/particellare/i.test(a.title)),null);

console.log('\n— PROGETTO ESECUTIVO SECONDO L ALLEGATO I.7 —');
const ese=ctx.TEMPLATES.pubblico.fasi.find(f=>f.k==='esecutivo');
t('la fase esecutivo esiste',!!ese,null);
const tEs=ese.att.map(a=>a.t);
/* Le lettere dell'art. 22 c. 1: se una manca, l'elaborato non viene generato */
[['a','Relazione generale'],['b','Relazioni specialistiche'],['c','Elaborati grafici'],
 ['d','Calcoli esecutivi'],['e','Piano di manutenzione'],['f','Aggiornamento del piano di sicurezza'],
 ['g','Quadro di incidenza della manodopera'],['h','Cronoprogramma'],
 ['i','Elenco dei prezzi unitari'],['l','Computo metrico'],['m','Schema di contratto']
].forEach(([L,x])=>
  t('lettera '+L+') presente: '+x, tEs.some(y=>y.indexOf(L+') '+x)===0), tEs.filter(y=>y.indexOf(L+')')===0)));
t('anche il capitolato speciale, sempre lettera m)',
  tEs.some(y=>/^m\) Capitolato speciale/.test(y)),null);
t('anche il quadro economico, sempre lettera l)',
  tEs.some(y=>/^l\) Quadro economico/.test(y)),null);
t('tutte le lettere da a) a m) coperte',(()=>{
  const L=new Set(tEs.map(y=>(y.match(/^([a-m])\)/)||[])[1]).filter(Boolean));
  return ['a','b','c','d','e','f','g','h','i','l','m'].every(x=>L.has(x));})(),
  [...new Set(tEs.map(y=>(y.match(/^([a-m])\)/)||[])[1]).filter(Boolean))]);
t('ogni elaborato richiama l Allegato I.7',
  ese.att.filter(a=>/^[a-m]\)/.test(a.t)).every(a=>/All\. I\.7/.test(a.rif||'')),
  ese.att.filter(a=>/^[a-m]\)/.test(a.t)&&!/All\. I\.7/.test(a.rif||'')).map(a=>a.t));
t('ogni elaborato dice cosa deve contenere',
  ese.att.filter(a=>/^[a-m]\)/.test(a.t)).every(a=>(a.cont||'').length>80),
  ese.att.filter(a=>/^[a-m]\)/.test(a.t)&&(a.cont||'').length<=80).map(a=>a.t));
/* Il piano di manutenzione ha tre parti e vanno nominate: e' l'errore piu'
   frequente, consegnarne solo una. */
t('il piano di manutenzione nomina i suoi tre documenti',(()=>{
  const c=ese.att.find(a=>/^e\)/.test(a.t)).cont;
  return /MANUALE D.USO/i.test(c)&&/MANUALE DI MANUTENZIONE/i.test(c)&&/PROGRAMMA DI MANUTENZIONE/i.test(c);})(),
  ese.att.find(a=>/^e\)/.test(a.t)).cont);
t('i calcoli esecutivi chiedono il giudizio di accettabilita',
  /accettabilit/i.test(ese.att.find(a=>/^d\) Calcoli esecutivi delle strutture/.test(a.t)).cont),null);
t('strutture e impianti restano condizionati',
  ese.att.find(a=>/^d\) Calcoli esecutivi delle strutture/.test(a.t)).cond==='strutture'
  && ese.att.find(a=>/^d\) Calcoli esecutivi degli impianti/.test(a.t)).cond==='impianti',null);
t('verifica di completezza sull Allegato I.7',
  tEs.some(y=>/completezza rispetto all/i.test(y)),null);
/* Il fascicolo dell'opera accompagna l'esecutivo ma non e' una delle lettere
   dell'art. 22: nasce dal D.Lgs 81/2008 e va richiamato per quello. */
t('il fascicolo non e spacciato per una lettera dell art. 22',
  tEs.some(y=>y==='Fascicolo con le caratteristiche dell’opera'),
  tEs.filter(y=>/Fascicolo/.test(y)));
t('senza strutture non si generano i calcoli strutturali',
  ctx.pianifica('pubblico',['impianti'],null).fasi.find(f=>f.fase_key==='esecutivo')
    .att.every(a=>!/^d\) Calcoli esecutivi delle strutture/.test(a.title)),null);

console.log('\n— TEMPLATE SOLA DIREZIONE LAVORI —');
const dl=ctx.TEMPLATES.dl_cse;
t('il template esiste',!!dl,null);
t('nessuna fase di progettazione',
  dl.fasi.every(f=>['pfte','esecutivo','definitivo','progetto','cds','gara'].indexOf(f.k)<0),
  dl.fasi.map(f=>f.k));
t('parte dall affidamento dell incarico',dl.fasi[0].k==='incarico',dl.fasi[0].k);
t('ha la fase di contabilita e SAL',dl.fasi.some(f=>f.k==='contabilita'),null);
t('ha la fase delle varianti',dl.fasi.some(f=>f.k==='varianti'),null);
t('ha il coordinamento sicurezza in esecuzione',dl.fasi.some(f=>f.k==='sicurezza_ese'),null);
t('chiede di registrare importo lavori e compenso DL',
  dl.fasi[0].att.some(a=>/importo contrattuale.*compenso/i.test(a.t)),null);
const genDl=ctx.pianifica('dl_cse',['sicurezza','dl'],'2026-03-01');
t('genera fasi e attivita',genDl.fasi.length>=6&&genDl.fasi.reduce((a,f)=>a+f.att.length,0)>=40,
  [genDl.fasi.length,genDl.fasi.reduce((a,f)=>a+f.att.length,0)]);
t('non genera pratiche di progetto',
  genDl.pratiche.every(x=>x.k==='notifica81'),genDl.pratiche.map(x=>x.k));

console.log('\n— PROCURE PER PRATICA —');
t('le pratiche telematiche sono marcate proc',
  ctx.PRATICHE_CAT.filter(x=>x.proc).length>=15, ctx.PRATICHE_CAT.filter(x=>x.proc).length);
t('catasto e notifiche non richiedono procura speciale',
  !ctx.PRATICHE_CAT.find(x=>x.k==='docfa').proc && !ctx.PRATICHE_CAT.find(x=>x.k==='notifica81').proc, null);

console.log('\n— COSTO DEL PERSONALE —');
/* Due periodi per la stessa persona: 25 €/h fino al 31/03, 30 €/h dal 01/04 */
ctx.S.costi=[
  {id:'c1',profile_id:'u1',costo_orario_lordo:25,costo_orario_netto:15,valido_dal:'2026-01-01',valido_al:'2026-03-31'},
  {id:'c2',profile_id:'u1',costo_orario_lordo:30,costo_orario_netto:18,valido_dal:'2026-04-01',valido_al:null},
  {id:'c3',profile_id:'u2',costo_orario_lordo:40,costo_orario_netto:24,valido_dal:'2026-01-01',valido_al:null}];
ctx.S.projects=[{id:'p1',name:'Commessa test',amount:10000}];
ctx.S.time=[
  {project_id:'p1',operator_id:'u1',entry_date:'2026-02-10',hours:10},
  {project_id:'p1',operator_id:'u1',entry_date:'2026-05-10',hours:10},
  {project_id:'p1',operator_id:'u2',entry_date:'2026-05-10',hours:5},
  {project_id:'p1',operator_id:'u3',entry_date:'2026-05-10',hours:3}];

t('costo di febbraio alla tariffa vecchia',ctx.costoDi('u1','2026-02-10').costo_orario_lordo===25,
  ctx.costoDi('u1','2026-02-10'));
t('costo di maggio alla tariffa nuova',ctx.costoDi('u1','2026-05-10').costo_orario_lordo===30,null);
t('ultimo giorno del vecchio periodo',ctx.costoDi('u1','2026-03-31').costo_orario_lordo===25,null);
t('primo giorno del nuovo periodo',ctx.costoDi('u1','2026-04-01').costo_orario_lordo===30,null);
t('prima di ogni periodo: nessun costo',ctx.costoDi('u1','2025-12-31')===null,ctx.costoDi('u1','2025-12-31'));
t('chi non ha tariffa non ha costo',ctx.costoDi('u3','2026-05-10')===null,null);
t('periodo aperto = costo attuale',ctx.costoAttuale('u1').costo_orario_lordo===30,null);

const cc=ctx.costoCommessa('p1');
t('ore totali',cc.ore===28,cc.ore);
t('costo lordo alle tariffe del giorno',cc.lordo===750,cc.lordo); // 250+300+200+0
t('costo netto',cc.netto===450,cc.netto);                        // 150+180+120+0
t('costo orario medio sul totale ore',cc.medio===26.79,cc.medio); // 750/28
t('persone coinvolte',cc.persone===3,cc.persone);
t('durata dalla prima all ultima ora',cc.giorni===90,cc.giorni);  // 10/02 -> 10/05
t('margine sull importo di commessa',cc.margine===9250,cc.margine);
t('segnala chi lavora senza tariffa',cc.perPersona.u3.senzaCosto===true&&cc.perPersona.u1.senzaCosto===false,null);
t('commessa senza ore: nessun costo',(()=>{const v=ctx.costoCommessa('mai');
  return v.ore===0&&v.lordo===0&&v.giorni===0&&v.medio===0;})(),ctx.costoCommessa('mai'));

console.log('\n— DIAGNOSI DI DATABASE NON AGGIORNATO —');
/* Il messaggio deve nominare la migrazione giusta: mandare a eseguire la 001
   quando manca una colonna della 010 fa perdere tempo a chi lo legge. */
t('sisma → migrazione 010',ctx.migrazioneDi('sisma')==='sql/010_lavori_sisma.sql',ctx.migrazioneDi('sisma'));
t('ente_pubblico → migrazione 011',ctx.migrazioneDi('ente_pubblico')==='sql/011_fatturazione_pa.sql',
  ctx.migrazioneDi('ente_pubblico'));
t('cup → migrazione 011',ctx.migrazioneDi('cup')==='sql/011_fatturazione_pa.sql',ctx.migrazioneDi('cup'));
t('profili_costi → migrazione 009',ctx.migrazioneDi('profili_costi')==='sql/009_costi_personale.sql',null);
t('enti_pa → migrazione 011',ctx.migrazioneDi('enti_pa')==='sql/011_fatturazione_pa.sql',null);
t('clienti → migrazione 008',ctx.migrazioneDi('clienti')==='sql/008_anagrafica_clienti.sql',null);
t('referente_tec → migrazione 007',ctx.migrazioneDi('referente_tec')==='sql/007_referente_tecnico.sql',null);
t('cliente_sdi → migrazione 005',ctx.migrazioneDi('cliente_sdi')==='sql/005_fatturazione.sql',null);
t('colonna sconosciuta non inventa un file',ctx.migrazioneDi('pippo')===null,ctx.migrazioneDi('pippo'));
/* Il messaggio reale di PostgREST, quello visto dall'utente */
const msg="Could not find the 'sisma' column of 'projects' in the schema cache";
const nome=(msg.match(/'([a-z_]+)' column/i)||[])[1];
t('estrae il nome dal messaggio di PostgREST',nome==='sisma',nome);
t('e ne ricava la migrazione',ctx.migrazioneDi(nome)==='sql/010_lavori_sisma.sql',null);

console.log('\n— EDILIZIA PRIVATA: PERCORSO ASCIUTTO —');
const pv=ctx.TEMPLATES.privato;
const nAtt=pv.fasi.reduce((a,f)=>a+f.att.length,0);
console.log('   privato →',pv.fasi.length,'fasi ·',nAtt,'attivita nel modello');
/* Per il privato meno burocrazia: poche voci che dicono cosa comprendono.
   Le parti specialistiche compaiono solo con la loro condizione. */
/* Si conta il percorso: le pratiche entrate nelle fasi (a.pratica) dipendono
   dalle condizioni scelte e hanno i loro test piu' sotto. */
const nGen=(k,c)=>ctx.pianifica(k,c,'2026-01-07').fasi.reduce((a,f)=>a+f.att.filter(x=>!x.pratica).length,0);
const tipico=['strutture','catasto','energetico','impianti','dl','sicurezza','agibilita'];
t('privato senza condizioni: al massimo 20 attivita',nGen('privato',[])<=20,nGen('privato',[]));
t('privato tipico (strutture, impianti, energetica, DL...): al massimo 40',nGen('privato',tipico)<=40,nGen('privato',tipico));
t('privato senza condizioni: al massimo 7 fasi',ctx.pianifica('privato',[],null).fasi.length<=7,ctx.pianifica('privato',[],null).fasi.length);
t('CILA: al massimo 20 attivita anche con tutte le condizioni',nGen('interno',full)<=20,nGen('interno',full));
t('strutturale: al massimo 15 attivita',nGen('strutture',full)<=15,nGen('strutture',full));
t('vincolo: al massimo 20 attivita',nGen('vincolo',full)<=20,nGen('vincolo',full));
t('violazioni sismiche: al massimo 35 attivita',nGen('sismica',full)<=35,nGen('sismica',full));
t('l opera pubblica resta articolata',nGen('pubblico',[])>=60,nGen('pubblico',[]));
t('anche la DL in appalto pubblico',nGen('dl_cse',[])>=30,nGen('dl_cse',[]));
['interno','privato','strutture','vincolo','sismica'].forEach(k=>{
  const aa=ctx.pianifica(k,full,null).fasi.reduce((x,f)=>x.concat(f.att),[]);
  t(k+': ogni voce dice cosa comprende',aa.every(a=>a.contenuto&&a.contenuto.length>40),
    aa.filter(a=>!a.contenuto||a.contenuto.length<=40).map(a=>a.title));
});

/* La sequenza delle fasi e' essa stessa un'informazione: lo stato legittimo
   prima del progetto, i pareri prima del titolo, il titolo prima del cantiere. */
const kf=pv.fasi.map(f=>f.k);
const pos=k=>kf.indexOf(k);
const faseDi=re=>pv.fasi.findIndex(f=>f.att.some(a=>re.test(a.t)));
t('stato legittimo prima del progetto',faseDi(/stato legittimo/i)>=0&&faseDi(/stato legittimo/i)<pos('preliminare'),kf);
t('indagini prima del progetto architettonico',faseDi(/relazione geologica/i)>=0&&faseDi(/relazione geologica/i)<pos('architettonico'),kf);
t('pareri prima della presentazione del titolo',pos('pareri')<pos('presentazione'),kf);
t('architettonico prima di strutture e impianti',
  pos('architettonico')<pos('strutture')&&pos('architettonico')<pos('impianti'),kf);
t('titolo prima dell avvio del cantiere',pos('presentazione')<pos('avvio'),kf);
t('cantiere prima della chiusura',pos('avvio')>=0&&pos('avvio')<pos('chiusura'),kf);
t('la direzione lavori sta nel cantiere',pv.fasi[pos('avvio')].att.some(a=>/Direzione lavori/.test(a.t)&&a.cond==='dl'),null);

/* Le discipline che il committente si aspetta di trovare tutte */
[['incarico','incarico e stato legittimo'],['architettonico','architettonico'],['strutture','strutturale'],
 ['impianti','impianti'],['energetica','energetica'],['acustica','acustica'],
 ['sicurezza','sicurezza'],['chiusura','agibilità']].forEach(([k,l])=>
  t('c e la fase '+l, kf.includes(k), kf));

const attPv=[];pv.fasi.forEach(f=>f.att.forEach(a=>attPv.push(a)));
const titoli=attPv.map(a=>a.t).join(' | ');
[['Salva Casa','stato legittimo','art. 9-bis'],
 ['tolleranze','tolleranze costruttive','34-bis'],
 ['barriere','barriere architettoniche','L. 13/1989'],
 ['rinnovabili','fonti rinnovabili','199/2021'],
 ['acustica passiva','requisiti acustici passivi','DPCM 5/12/1997'],
 ['collaudo statico','collaudo statico','art. 67'],
 ['catasto','DOCFA',''],
 ['gialli e rossi','gialli e rossi','']].forEach(([et,frase])=>
  t('previsto: '+et, new RegExp(frase.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i').test(titoli), null));

t('i riferimenti normativi ci sono',attPv.filter(a=>a.rif).length>=20,
  attPv.filter(a=>a.rif).length);
t('gli elaborati chiave dicono cosa contenere',attPv.filter(a=>a.cont).length>=25,
  attPv.filter(a=>a.cont).length);

console.log('\n— PRATICHE IN ORDINE DI ESECUZIONE —');
t('ogni pratica ha un ordine',ctx.PRATICHE_CAT.every(p=>typeof p.ord==='number'),
  ctx.PRATICHE_CAT.filter(p=>typeof p.ord!=='number').map(p=>p.k));
const o=k=>ctx.PRATICHE_CAT.find(x=>x.k===k).ord;
t('accesso agli atti e il primo passo',o('accesso_atti')<o('cdu')&&o('cdu')<o('titolo_edilizio'),null);
t('la sanatoria precede il nuovo titolo',o('sanatoria')<o('titolo_edilizio'),null);
t('i pareri vincolanti precedono il titolo',
  o('paes_ord')<o('titolo_edilizio')&&o('sopr_art21')<o('titolo_edilizio')
  &&o('vvf_prog')<o('titolo_edilizio')&&o('idrogeo')<o('titolo_edilizio'),null);
t('il sismico segue il titolo e precede il cantiere',
  o('sismica_dep')>o('titolo_edilizio')&&o('sismica_dep')<o('notifica81'),null);
t('la notifica preliminare sta prima degli allacci',o('notifica81')<o('enel'),null);
t('catasto e APE precedono l agibilita',
  o('docfa')<o('agibilita')&&o('ape')<o('agibilita'),null);
t('il collaudo statico precede l agibilita',o('collaudo_statico')<o('agibilita'),null);
t('agibilita in fondo',ctx.PRATICHE_CAT.filter(p=>p.k!=='altro').every(p=>p.ord<=o('agibilita')),
  ctx.PRATICHE_CAT.filter(p=>p.k!=='altro'&&p.ord>o('agibilita')).map(p=>p.k));

const gen=ctx.pianifica('privato',ctx.CONDIZIONI.map(c=>c.k),'2026-01-07');
t('genera le pratiche gia ordinate',
  gen.pratiche.every((x,i,arr)=>i===0||arr[i-1].ord<=x.ord),
  gen.pratiche.map(x=>x.ord));
t('genera un numero realistico di pratiche',gen.pratiche.length>=30,gen.pratiche.length);
console.log('   pratiche generate:',gen.pratiche.length,'| prima:',gen.pratiche[0].k,
            '| ultima:',gen.pratiche[gen.pratiche.length-1].k);
t('senza condizioni restano solo le pratiche di base',
  ctx.pianifica('privato',[],'2026-01-07').pratiche.map(x=>x.k).sort().join(',')
    ==='accesso_atti,cdu,titolo_edilizio',
  ctx.pianifica('privato',[],'2026-01-07').pratiche.map(x=>x.k));

console.log('\n— LE PRATICHE SONO ATTIVITA\' DELLE FASI —');
const attDi=pl=>pl.fasi.reduce((x,f)=>x.concat(f.att.map(a=>Object.assign({fase:f.fase_key},a))),[]);
const gAtt=attDi(gen);
/* ogni pratica prevista o e' gia' un'attivita' del percorso o ci entra */
t('ogni pratica prevista sta in una fase',
  gen.pratiche.every(p=>ctx.praticaCoperta(gen.fasi,p)),
  gen.pratiche.filter(p=>!ctx.praticaCoperta(gen.fasi,p)).map(p=>p.k));
const comePratica=gAtt.filter(a=>a.pratica&&a.categoria!=='firma_cliente');
t('entrano come pietre miliari con ente e riferimento',
  comePratica.length>=8&&comePratica.every(a=>a.is_milestone&&a.contenuto&&a.contenuto.length>40),
  comePratica.length);
t('con i termini nel contenuto',
  comePratica.filter(a=>{const c=ctx.PRATICHE_CAT.find(p=>p.k===a.pratica);return c&&c.gg;})
    .every(a=>/Termine indicativo: \d+ giorni/.test(a.contenuto)),null);
t('la telematica e\' marcata piattaforma',
  comePratica.filter(a=>(ctx.PRATICHE_CAT.find(p=>p.k===a.pratica)||{}).proc).every(a=>a.categoria==='piattaforma'),null);
const procure=gAtt.filter(a=>/^Procura speciale/.test(a.title));
t('una procura per pratica telematica, nella fase delle firme',
  procure.length>=5&&procure.every(a=>a.fase==='firme'&&a.categoria==='firma_cliente'&&a.rif_normativo==='art. 1392 c.c.'),
  procure.map(a=>a.fase));
t('nessuna pratica finisce nella fase delle firme',!comePratica.some(a=>a.fase==='firme'),null);
t('niente doppioni: una pratica gia\' nel percorso non si ripete',
  (()=>{const tt=gAtt.map(a=>a.title);return tt.length===new Set(tt).size;})(),
  gAtt.map(a=>a.title).filter((x,i,a)=>a.indexOf(x)!==i));
/* la stessa pratica con l'ente gia' presente in una fase va in quella fase */
const vvf=comePratica.find(a=>/Vigili/.test(a.ente||''));
t('la pratica va dove si parla gia\' con lo stesso ente',
  !vvf||gen.fasi.find(f=>f.fase_key===vvf.fase).att.some(a=>!a.pratica&&/vigili|antincend|vvf/i.test((a.ente||'')+' '+a.title)),
  vvf&&vvf.fase);
t('senza condizioni: solo le pratiche di base nelle fasi',
  attDi(ctx.pianifica('privato',[],'2026-01-07')).filter(a=>a.pratica).every(a=>['accesso_atti','cdu','titolo_edilizio'].indexOf(a.pratica)>=0),null);

console.log('\n— ORE DELLO STUDIO E PARCELLE DEGLI ESTERNI —');
ctx.S.costi=[{id:'c1',profile_id:'u1',costo_orario_lordo:50,costo_orario_netto:30,
              valido_dal:'2026-01-01',valido_al:null}];
ctx.S.projects=[{id:'pE',name:'E',amount:10000}];
ctx.S.fasi=[]; ctx.S.tasks=[];
ctx.S.time=[
  {id:'t1',project_id:'pE',operator_id:'u1',entry_date:'2026-05-04',hours:10},
  {id:'t2',project_id:'pE',entry_date:'2026-05-10',hours:0,esterno:'Geol. Rossi',costo_totale:1800},
  {id:'t3',project_id:'pE',entry_date:'2026-05-20',hours:0,esterno:'Geol. Rossi',costo_totale:200},
  {id:'t4',project_id:'pE',entry_date:'2026-05-22',hours:0,esterno:'Acustico Bianchi',costo_totale:600}
];
const cE=ctx.costoCommessa('pE');
t('le ore dello studio restano ore',cE.ore===10,cE.ore);
t('gli esterni non aggiungono ore',cE.ore===10,cE.ore);
t('il costo comprende ore e parcelle',cE.lordo===r2b(10*50+1800+200+600),cE.lordo);
t('gli esterni sono contati a parte',cE.costoEsterni===2600,cE.costoEsterni);
t('e raggruppati per nome',cE.esterni.length===2,cE.esterni.map(x=>x.nome));
t('sommando le loro prestazioni',
  cE.esterni.find(x=>x.nome==='Geol. Rossi').costo===2000,cE.esterni);
t('con il numero di prestazioni',
  cE.esterni.find(x=>x.nome==='Geol. Rossi').righe===2,cE.esterni);
t('un esterno non compare fra le persone dello studio',
  !Object.keys(cE.perPersona).some(k=>/Rossi|Bianchi/.test(k)),Object.keys(cE.perPersona));
t('il margine sottrae anche le parcelle',cE.margine===r2b(10000-500-2600),cE.margine);
t('riconosce una riga esterna',ctx.eEsterna(ctx.S.time[1])===true,null);
t('e una interna no',ctx.eEsterna(ctx.S.time[0])===false,null);
t('i nomi già usati si possono riproporre',
  ctx.nomiEsterni().join(',')==='Acustico Bianchi,Geol. Rossi',ctx.nomiEsterni());
ctx.S.time=[]; ctx.S.projects=[]; ctx.S.costi=[];

console.log('\n— CODICE COMMESSA —');
const ord=a=>a.slice().sort(ctx.cmpCodice);
t('i numeri si confrontano da numeri, non da testo',
  ord(['2026_10','2026_9','2026_06']).join(',')==='2026_06,2026_9,2026_10',
  ord(['2026_10','2026_9','2026_06']));
t('lo zero davanti non cambia il posto',
  ord(['2026_6','2026_05','2026_07']).join(',')==='2026_05,2026_6,2026_07',
  ord(['2026_6','2026_05','2026_07']));
t('gli anni si ordinano prima del progressivo',
  ord(['2026_01','2025_32','2026_02']).join(',')==='2025_32,2026_01,2026_02',
  ord(['2026_01','2025_32','2026_02']));
t('chi non ha codice finisce in fondo',
  ord(['2026_02','','2026_01']).join(',')==='2026_01,2026_02,',
  ord(['2026_02','','2026_01']));
t('due codici uguali non si scambiano',ctx.cmpCodice('2026_06','2026_06')===0,null);

ctx.S.projects=[{id:'a',codice:'2026_01'},{id:'b',codice:'2026_07'},{id:'c',codice:'2025_32'}];
t('propone il primo progressivo libero dell anno',
  ctx.prossimoCodice()===String(ctx.today().getFullYear())+'_08'
  ||ctx.prossimoCodice()===String(ctx.today().getFullYear())+'_01',
  ctx.prossimoCodice());
t('riconosce un codice gia in uso',!!ctx.codiceOccupato('2026_07',null),null);
t('non se stessa',!ctx.codiceOccupato('2026_07','b'),null);
t('gli spazi e le maiuscole non fanno un codice diverso',
  !!ctx.codiceOccupato('  2026_07 ',null),null);
t('un codice libero resta libero',!ctx.codiceOccupato('2026_99',null),null);
ctx.S.projects=[];

console.log('\n— GIORNI FERIALI —');
/* 2026-06-01 è un lunedì; 06 e 07 sono sabato e domenica */
t('lunedì è feriale',ctx.feriale('2026-06-01')===true,null);
t('venerdì è feriale',ctx.feriale('2026-06-05')===true,null);
t('sabato non conta',ctx.feriale('2026-06-06')===false,null);
t('domenica non conta',ctx.feriale('2026-06-07')===false,null);
t('lun→ven sono 5 giorni',ctx.ferialiTra('2026-06-01','2026-06-05')===5,
  ctx.ferialiTra('2026-06-01','2026-06-05'));
t('il fine settimana non allunga la settimana',ctx.ferialiTra('2026-06-01','2026-06-07')===5,
  ctx.ferialiTra('2026-06-01','2026-06-07'));
t('due settimane sono 10 giorni',ctx.ferialiTra('2026-06-01','2026-06-12')===10,
  ctx.ferialiTra('2026-06-01','2026-06-12'));
t('un solo sabato è zero',ctx.ferialiTra('2026-06-06','2026-06-07')===0,
  ctx.ferialiTra('2026-06-06','2026-06-07'));
t('un giorno solo è un giorno',ctx.ferialiTra('2026-06-03','2026-06-03')===1,null);
t('date invertite non contano',ctx.ferialiTra('2026-06-05','2026-06-01')===0,null);

console.log('\n— PERIODO DI LAVORO DELLA FASE —');
const FASE=(o)=>Object.assign({id:'f1',project_id:'pA',nome:'Fase',ordine:0,
  stato:'completata',data_inizio:'2026-06-01',data_completamento:'2026-06-05'},o);
ctx.S.tasks=[];
t('una fase mai avviata non ha periodo',
  ctx.periodoFase(FASE({stato:'non_avviata'}))===null,null);
t('e nemmeno una non applicabile',
  ctx.periodoFase(FASE({stato:'non_applicabile'}))===null,null);
t('una fase conclusa va da inizio a chiusura',
  (()=>{const p=ctx.periodoFase(FASE({}));return p&&p.inizio==='2026-06-01'&&p.fine==='2026-06-05'&&p.giorni===5;})(),
  ctx.periodoFase(FASE({})));
t('senza data di inizio si parte dalla prima spunta',(()=>{
  ctx.S.tasks=[{id:'t0',project_id:'pA',commessa_fase_id:'f1',status:'completato',
    completed_at:'2026-06-02T09:00:00Z'}];
  const p=ctx.periodoFase(FASE({data_inizio:null}));
  ctx.S.tasks=[];
  return p&&p.inizio==='2026-06-02';})(),null);
t('una fase che parte in futuro non conta ancora',
  ctx.periodoFase(FASE({data_inizio:'2099-01-01',data_completamento:null,stato:'in_corso'}))===null,null);

console.log('\n— ORE RICAVATE DAL PERIODO DELLA FASE —');
ctx.S.costi=[{id:'c1',profile_id:'u1',costo_orario_lordo:50,costo_orario_netto:30,
              valido_dal:'2026-01-01',valido_al:null},
             {id:'c2',profile_id:'u2',costo_orario_lordo:100,costo_orario_netto:60,
              valido_dal:'2026-01-01',valido_al:null}];
ctx.S.projects=[{id:'pA',name:'A',amount:20000},{id:'pB',name:'B',amount:9000}];
ctx.S.time=[];
/* lun 1 → ven 5 giugno: una settimana piena, una persona sola */
ctx.S.fasi=[FASE({})];
ctx.S.tasks=[{id:'t1',project_id:'pA',commessa_fase_id:'f1',status:'completato',
  completed_at:'2026-06-05T10:00:00Z',assignee_id:'u1'}];
const iA=ctx.impegnoStimato('pA');
t('la persona compare nella stima',!!iA.u1,Object.keys(iA));
t('cinque giorni feriali',iA.u1.giorni===5,iA.u1.giorni);
t('quaranta ore',iA.u1.ore===40,iA.u1.ore);
t('costo = ore per tariffa',iA.u1.costo===2000,iA.u1.costo);
t('il dettaglio è per fase',!!iA.u1.perFase.f1,Object.keys(iA.u1.perFase));

console.log('\n— NESSUNO LAVORA PIÙ DI UNA GIORNATA AL GIORNO —');
/* la stessa settimana su due commesse: la giornata si divide */
ctx.S.fasi=[FASE({}),FASE({id:'f2',project_id:'pB'})];
ctx.S.tasks=[{id:'t1',project_id:'pA',commessa_fase_id:'f1',status:'completato',
                completed_at:'2026-06-05T10:00:00Z',assignee_id:'u1'},
             {id:'t2',project_id:'pB',commessa_fase_id:'f2',status:'da_fare',assignee_id:'u1'}];
const dA=ctx.impegnoStimato('pA'), dB=ctx.impegnoStimato('pB');
t('metà settimana sulla prima commessa',dA.u1.giorni===2.5,dA.u1.giorni);
t('metà sulla seconda',dB.u1.giorni===2.5,dB.u1.giorni);
t('la settimana resta di cinque giorni',r2b(dA.u1.giorni+dB.u1.giorni)===5,
  dA.u1.giorni+dB.u1.giorni);
t('conta anche chi ha attività ancora aperte',!!dB.u1,Object.keys(dB));

console.log('\n— CHI LAVORA E CHI VERIFICA: 70/30 —');
ctx.S.fasi=[FASE({})];
ctx.S.tasks=[{id:'t1',project_id:'pA',commessa_fase_id:'f1',status:'completato',
  completed_at:'2026-06-05T10:00:00Z',completed_by:'u2',
  assignee_id:'u1',responsabile_id:'u2'}];
const iC=ctx.impegnoStimato('pA');
t('chi svolge prende il 70%',iC.u1&&iC.u1.giorni===3.5,iC.u1&&iC.u1.giorni);
t('chi verifica prende il 30%',iC.u2&&iC.u2.giorni===1.5,iC.u2&&iC.u2.giorni);
t('le due quote fanno la settimana',r2b(iC.u1.giorni+iC.u2.giorni)===5,
  iC.u1.giorni+iC.u2.giorni);
t('il costo usa la tariffa di ciascuno',iC.u1.costo===1400&&iC.u2.costo===1200,
  [iC.u1.costo,iC.u2.costo]);

console.log('\n— IL LAVORO NON ASSEGNATO E DEI SOCI TECNICI —');
/* Quattro soci tecnici, più chi tiene l'amministrazione, che ne resta fuori */
ctx.S.profs=[{id:'s1',full_name:'Socio 1',role:'admin',attivo:true,ripartisce:true},
             {id:'s2',full_name:'Socio 2',role:'admin',attivo:true,ripartisce:true},
             {id:'s3',full_name:'Socio 3',role:'admin',attivo:true,ripartisce:true},
             {id:'s4',full_name:'Socio 4',role:'admin',attivo:true,ripartisce:true},
             {id:'amm',full_name:'Amministrazione',role:'admin',attivo:true,
              vede_tutto:true,ripartisce:false},
             {id:'col',full_name:'Collaboratore',role:'collaboratore',attivo:true}];
t('i soci tecnici sono quelli contrassegnati',
  ctx.sociTecnici().sort().join(',')==='s1,s2,s3,s4',ctx.sociTecnici());
t('l amministrazione ne resta fuori',ctx.sociTecnici().indexOf('amm')<0,null);

const contr=(t2,f2)=>ctx.contributiTask(t2,f2||null);
const somma=a=>r2b(a.reduce((x,y)=>x+y.peso,0));

let c1=contr({id:'x',project_id:'p',status:'completato',completed_by:'s1'});
t('un attività di nessuno si divide fra i quattro',c1.length===4,c1);
t('in parti uguali',c1.every(x=>x.peso===0.25),c1.map(x=>x.peso));
t('e vale comunque una giornata sola',somma(c1)===1,somma(c1));
t('non finisce su chi ha messo la spunta',
  c1.filter(x=>x.chi==='s1').length===1&&c1.find(x=>x.chi==='s1').peso===0.25,null);

let c2=contr({id:'x',project_id:'p',status:'completato',completed_by:'s1',responsabile_id:'col'});
t('con un verificatore il 70% si divide fra i soci',
  c2.filter(x=>x.chi!=='col').every(x=>x.peso===0.18)
  ||r2b(c2.filter(x=>x.chi!=='col').reduce((a,x)=>a+x.peso,0))===0.7,
  c2.map(x=>x.chi+':'+x.peso));
t('e il verificatore tiene il suo 30%',
  c2.find(x=>x.chi==='col').peso===0.3,c2);

let c3=contr({id:'x',project_id:'p',status:'completato',assignee_id:'col',completed_by:'s1'});
t('se qualcuno è assegnato la ripartizione non entra',
  c3.length===1&&c3[0].chi==='col'&&c3[0].peso===1,c3);

let c4=contr({id:'x',project_id:'p',status:'completato',completed_by:'s1'},
             {id:'f',responsabile_id:'col'});
t('il responsabile di fase batte la ripartizione',
  c4.length===1&&c4[0].chi==='col',c4);

let c5=contr({id:'x',project_id:'p',status:'completato',completed_by:'s1',responsabile_id:'s2'});
t('chi verifica non prende anche la quota di chi lavora',
  c5.filter(x=>x.chi==='s2').length===1,c5.map(x=>x.chi));
t('e i soci che lavorano diventano tre',c5.length===4,c5.length);

ctx.S.profs=[];
let c6=contr({id:'x',project_id:'p',status:'completato',completed_by:'s1'});
t('senza soci contrassegnati resta chi ha spuntato',
  c6.length===1&&c6[0].chi==='s1',c6);

console.log('\n— IL COSTO NON FINISCE TUTTO SU CHI SPUNTA —');
/* Il caso vero: attività non assegnate, spuntate dall'amministratore.
   Senza il ripiego sul responsabile di fase il costo era tutto suo. */
ctx.S.fasi=[FASE({responsabile_id:'u1'})];
ctx.S.tasks=[{id:'t1',project_id:'pA',commessa_fase_id:'f1',status:'completato',
  completed_at:'2026-06-05T10:00:00Z',completed_by:'u2'}];
const iD=ctx.impegnoStimato('pA');
t('il lavoro è di chi ha in carico la fase',!!iD.u1&&iD.u1.giorni===5,iD.u1&&iD.u1.giorni);
t('e non di chi ha passato la checklist',!iD.u2,Object.keys(iD));
/* senza responsabile di fase resta l'unica traccia: chi ha spuntato */
ctx.S.fasi=[FASE({responsabile_id:null})];
t('senza responsabile resta chi ha spuntato',(()=>{const x=ctx.impegnoStimato('pA');
  return !!x.u2&&!x.u1;})(),Object.keys(ctx.impegnoStimato('pA')));
/* fase senza attività: la segue il suo responsabile */
ctx.S.fasi=[FASE({responsabile_id:'u2'})]; ctx.S.tasks=[];
t('una fase senza attività è di chi la segue',(()=>{const x=ctx.impegnoStimato('pA');
  return !!x.u2&&x.u2.giorni===5;})(),ctx.impegnoStimato('pA'));

console.log('\n— ORE EFFETTIVE SCRITTE A MANO —');
ctx.S.fasi=[FASE({ore_effettive:10})];
ctx.S.tasks=[{id:'t1',project_id:'pA',commessa_fase_id:'f1',status:'completato',
  completed_at:'2026-06-05T10:00:00Z',assignee_id:'u1',responsabile_id:'u2'}];
const iE=ctx.impegnoStimato('pA');
t('valgono le ore scritte, non i giorni della fase',
  r2b(iE.u1.ore+iE.u2.ore)===10,[iE.u1.ore,iE.u2.ore]);
t('si dividono 70/30 come il lavoro',iE.u1.ore===7&&iE.u2.ore===3,[iE.u1.ore,iE.u2.ore]);
t('sono marcate come forzate',iE.u1.forzato===true,iE.u1.forzato);
t('il costo segue le ore forzate',iE.u1.costo===350&&iE.u2.costo===300,[iE.u1.costo,iE.u2.costo]);
t('le ore forzate valgono anche a fase non avviata',(()=>{
  ctx.S.fasi=[FASE({ore_effettive:8,stato:'non_avviata',data_completamento:null})];
  const x=ctx.impegnoStimato('pA');
  return !!x.u1&&r2b(x.u1.ore+x.u2.ore)===8;})(),null);
t('uno zero equivale a nessuna forzatura',(()=>{
  ctx.S.fasi=[FASE({ore_effettive:0})];
  return ctx.impegnoStimato('pA').u1.giorni===3.5;})(),null);
t('le ore stimate non entrano nel costo',(()=>{
  ctx.S.fasi=[FASE({ore_stimate:999})];
  return ctx.impegnoStimato('pA').u1.giorni===3.5;})(),null);

console.log('\n— RIEPILOGO DELLA FASE —');
ctx.S.fasi=[FASE({ore_stimate:20})];
const of_=ctx.oreFase(ctx.S.fasi[0]);
t('riporta le ore previste',of_.stimate===20,of_.stimate);
t('riporta il periodo',of_.periodo&&of_.periodo.giorni===5,of_.periodo);
t('riporta chi ci ha lavorato',Object.keys(of_.chi).sort().join(',')==='u1,u2',Object.keys(of_.chi));
t('le ore della fase sono la giornata intera',of_.ore===40,of_.ore);

console.log('\n— PERCHE\' DUE GIORNI NON FANNO SEDICI ORE —');
/* Il caso segnalato: una fase di due giorni che non vale 16 h. Non e' un errore
   di conto: quelle giornate erano divise con un'altra fase aperta. */
ctx.S.projects=[{id:'pA',name:'A',amount:20000},{id:'pB',name:'B',amount:9000}];
ctx.S.fasi=[{id:'f1',project_id:'pA',nome:'Corta',ordine:0,stato:'completata',
             data_inizio:'2026-06-01',data_completamento:'2026-06-02'},
            {id:'f2',project_id:'pB',nome:'Lunga',ordine:0,stato:'completata',
             data_inizio:'2026-06-01',data_completamento:'2026-06-05'}];
ctx.S.tasks=[{id:'t1',project_id:'pA',commessa_fase_id:'f1',status:'da_fare',assignee_id:'u1'},
             {id:'t2',project_id:'pB',commessa_fase_id:'f2',status:'da_fare',assignee_id:'u1'}];
const corta=ctx.oreFase(ctx.S.fasi[0]);
t('il periodo resta di due giorni',corta.periodo.giorni===2,corta.periodo.giorni);
t('da sola varrebbe sedici ore',corta.piene===16,corta.piene);
t('divisa con l altra fase ne vale otto',corta.ore===8,corta.ore);
t('e lo dichiara: una fase concorrente',corta.altre===1,corta.altre);
t('senza concorrenza le ore piene si ottengono davvero',(()=>{
  ctx.S.fasi=[ctx.S.fasi[0]]; ctx.S.tasks=[ctx.S.tasks[0]];
  const x=ctx.oreFase(ctx.S.fasi[0]);
  return x.ore===16&&x.piene===16&&x.altre===0;})(),null);

console.log('\n— UNA COMMESSA FERMA NON MATURA PIU\' GIORNATE —');
/* Una fase dimenticata aperta su una commessa chiusa continuava a mangiarsi le
   giornate di chi ci figurava, sottraendole alle commesse vive. */
const apertaDaSempre={id:'f9',project_id:'pZ',nome:'Dimenticata',ordine:0,
  stato:'in_corso',data_inizio:'2026-01-05'};
ctx.S.fasi=[apertaDaSempre];
ctx.S.tasks=[{id:'t9',project_id:'pZ',commessa_fase_id:'f9',status:'da_fare',assignee_id:'u1'}];
ctx.S.projects=[{id:'pZ',name:'Z',amount:1000,status:'attivo',end_date:'2026-02-27'}];
const viva=ctx.periodoFase(apertaDaSempre);
t('su una commessa attiva la fase aperta arriva a oggi',viva.fine===ctx.todayISO(),viva.fine);
ctx.S.projects=[{id:'pZ',name:'Z',amount:1000,status:'completato',end_date:'2026-02-27'}];
ctx.S.fasi=[apertaDaSempre];
const chiusa=ctx.periodoFase(apertaDaSempre);
t('su una commessa completata si ferma alla fine della commessa',
  chiusa&&chiusa.fine==='2026-02-27',chiusa);
ctx.S.projects=[{id:'pZ',name:'Z',amount:1000,status:'attivo',archiviato:true,end_date:'2026-02-27'}];
ctx.S.fasi=[apertaDaSempre];
t('su una commessa archiviata si ferma anche lei',
  (()=>{const p=ctx.periodoFase(apertaDaSempre);return p&&p.fine==='2026-02-27';})(),null);
ctx.S.projects=[{id:'pZ',name:'Z',amount:1000,status:'completato'}];
ctx.S.fasi=[apertaDaSempre];
t('senza una data a cui fermarsi non matura niente',
  ctx.periodoFase(apertaDaSempre)===null,ctx.periodoFase(apertaDaSempre));
ctx.S.projects=[{id:'pA',name:'A',amount:20000},{id:'pB',name:'B',amount:9000}];

console.log('\n— IL COSTO COMPARE ANCHE SENZA ORE REGISTRATE —');
ctx.S.fasi=[FASE({})];
ctx.S.tasks=[{id:'t1',project_id:'pA',commessa_fase_id:'f1',status:'completato',
  completed_at:'2026-06-05T10:00:00Z',assignee_id:'u1'}];
const stimA=ctx.costoCommessa('pA');
t('la commessa non risulta più a costo zero',stimA.lordo===2000,stimA.lordo);
t('è dichiarato come stima',stimA.haStime===true,stimA.haStime);
t('la persona è marcata stimata',stimA.perPersona.u1.stimato===true,null);
t('il margine tiene conto del costo stimato',stimA.margine===18000,stimA.margine);
t('il periodo di lavoro non è più vuoto',stimA.prima==='2026-06-01'&&stimA.ultima==='2026-06-05',
  [stimA.prima,stimA.ultima]);

/* Le ore registrate restano il dato buono e non si sommano alla stima */
ctx.S.time=[{project_id:'pA',operator_id:'u1',entry_date:'2026-06-01',hours:3}];
const veroA=ctx.costoCommessa('pA');
t('le ore registrate vincono sulla stima',veroA.ore===3&&veroA.lordo===150,[veroA.ore,veroA.lordo]);
t('e non vengono marcate come stimate',veroA.perPersona.u1.stimato===false,null);
ctx.S.time=[]; ctx.S.tasks=[]; ctx.S.fasi=[]; ctx.S.projects=[]; ctx.S.costi=[];


console.log('\n— UNA SCADENZA SI SEGNALA SOLO SE È DI QUALCUNO —');
/* Generare una commessa produce centinaia di attività con una data presa dal
   template e nessun nome sopra: quelle non devono comparire da nessuna parte. */
const IERI='2020-01-01';
ctx.S.projects=[{id:'pS',name:'S'}];
ctx.S.profs=[{id:'u1',full_name:'Anna',attivo:true},{id:'u2',full_name:'Bruno',attivo:true}];
ctx.S.pratiche=[];
const fLibera={id:'fL',project_id:'pS',fase_key:'a',nome:'Fase libera',stato:'non_avviata'};
const fAnna  ={id:'fA',project_id:'pS',fase_key:'b',nome:'Fase di Anna',stato:'non_avviata',responsabile_id:'u1'};
ctx.S.fasi=[fLibera,fAnna]; ctx.scordaImpegno();

const nuda   ={id:'x1',project_id:'pS',commessa_fase_id:'fL',status:'da_fare',due_date:IERI};
const assegn ={id:'x2',project_id:'pS',commessa_fase_id:'fL',status:'da_fare',due_date:IERI,assignee_id:'u2'};
const verific={id:'x3',project_id:'pS',commessa_fase_id:'fL',status:'da_fare',due_date:IERI,responsabile_id:'u2'};
const perFase={id:'x4',project_id:'pS',commessa_fase_id:'fA',status:'da_fare',due_date:IERI};
const senzaD ={id:'x5',project_id:'pS',commessa_fase_id:'fA',status:'da_fare'};
ctx.S.tasks=[nuda,assegn,verific,perFase,senzaD];

t('un attività senza nessuno non è in carico',ctx.inCarico(nuda)===false,null);
t('assegnarla la mette in carico',ctx.inCarico(assegn)===true,null);
t('anche solo chi la verifica la mette in carico',ctx.inCarico(verific)===true,null);
t('assegnare la FASE mette in carico ciò che contiene',ctx.inCarico(perFase)===true,null);
t('il nome viene dalla fase, ed è dichiarato',
  (()=>{const c=ctx.titolare(perFase);return c&&c.id==='u1'&&c.viaFase===true;})(),null);
t('assegnata a mano, il nome non viene dalla fase',
  ctx.titolare(assegn).viaFase===false,null);

t('una data senza nessuno non è una scadenza',ctx.scadenzaViva(nuda)===false,null);
t('ma resta contata fra quelle sospese',ctx.scadenzaSospesa(nuda)===true,null);
t('senza data non è né una cosa né l altra',
  ctx.scadenzaViva(senzaD)===false&&ctx.scadenzaSospesa(senzaD)===false,null);

const viste=ctx.scadenze(null);
t('lo scadenzario mostra solo le tre di qualcuno',viste.length===3,viste.map(v=>v.id));
t('e quella nuda non c è',viste.every(v=>v.id!=='x1'),null);

/* Filtrando per persona esce anche il lavoro che le tocca perché è sua la fase */
t('il filtro per Anna trova quella della sua fase',
  ctx.scadenze('u1').map(v=>v.id).join()==='x4',ctx.scadenze('u1').map(v=>v.id));
t('il filtro per Bruno trova le sue due',
  ctx.scadenze('u2').length===2,ctx.scadenze('u2').map(v=>v.id));

/* Chiudendo la fase, quello che contiene smette di essere una scadenza */
fAnna.stato='completata'; ctx.scordaImpegno(); ctx._MAPFASI=null;
t('chiusa la fase, la sua attività sparisce dallo scadenzario',
  ctx.scadenze(null).every(v=>v.id!=='x4'),ctx.scadenze(null).map(v=>v.id));
fAnna.stato='non_avviata';
ctx.S.tasks=[]; ctx.S.fasi=[]; ctx.S.projects=[]; ctx.S.profs=[];


console.log('\n— LA FINE DELLA COMMESSA SEGUE LE SUE FASI —');
/* Caso vero: commessa PIERUCCI, fine prevista 04/09 segnata in rosso come
   scaduta, mentre la fase era già stata riportata all'11/09. */
const PIE={id:'pPie',name:'PIERUCCI - APE E VISURA',codice:'2026_25',
  status:'attivo',start_date:'2026-08-26',end_date:'2026-09-04'};
ctx.S.projects=[PIE];
ctx.S.fasi=[{id:'fPie',project_id:'pPie',fase_key:'att',nome:'Attività',ordine:0,
  data_inizio:'2026-08-26',data_fine_prevista:'2026-09-11',stato:'non_avviata'}];
ctx.scordaImpegno();
t('la commessa finiva prima della sua fase',PIE.end_date<'2026-09-11',PIE.end_date);
t('e viene portata alla fine della fase',
  ctx.allineaFineCommessa('pPie')===true&&PIE.end_date==='2026-09-11',PIE.end_date);
t('e da lì non risulta più scaduta il 05/09',
  !(PIE.end_date<'2026-09-05'),PIE.end_date);
t('rifarlo non cambia più niente',ctx.allineaFineCommessa('pPie')===false,PIE.end_date);

/* Solo in avanti: il margine dopo l'ultima fase è una scelta, non un errore */
PIE.end_date='2026-12-31';
t('se le fasi finiscono prima non si accorcia niente',
  ctx.allineaFineCommessa('pPie')===false&&PIE.end_date==='2026-12-31',PIE.end_date);

/* Vince la fase più lontana, non l'ultima inserita */
ctx.S.fasi=ctx.S.fasi.concat([
  {id:'f2',project_id:'pPie',fase_key:'b',nome:'B',ordine:1,data_fine_prevista:'2027-03-01'},
  {id:'f3',project_id:'pPie',fase_key:'c',nome:'C',ordine:2,data_fine_prevista:'2027-01-15'}]);
ctx.scordaImpegno();
t('vince la fase più lontana, non l ultima aggiunta',
  ctx.allineaFineCommessa('pPie')===true&&PIE.end_date==='2027-03-01',PIE.end_date);

/* Le fasi senza data non spostano niente */
ctx.S.projects=[{id:'pX',name:'X',status:'attivo',end_date:'2026-05-05'}];
ctx.S.fasi=[{id:'fx',project_id:'pX',fase_key:'a',nome:'A',ordine:0,data_fine_prevista:null}];
ctx.scordaImpegno();
t('una fase senza fine prevista non sposta la commessa',
  ctx.allineaFineCommessa('pX')===false&&ctx.S.projects[0].end_date==='2026-05-05',null);

/* Una commessa senza fine prevista la prende dalle fasi */
ctx.S.projects=[{id:'pY',name:'Y',status:'attivo',end_date:null}];
ctx.S.fasi=[{id:'fy',project_id:'pY',fase_key:'a',nome:'A',ordine:0,data_fine_prevista:'2026-07-07'}];
ctx.scordaImpegno();
t('una commessa senza fine prevista la prende dalle fasi',
  ctx.allineaFineCommessa('pY')===true&&ctx.S.projects[0].end_date==='2026-07-07',null);

/* Le commesse chiuse sono storia: non si riscrivono */
ctx.S.projects=[{id:'pZ',name:'Z',status:'completato',end_date:'2025-12-31'}];
ctx.S.fasi=[{id:'fz',project_id:'pZ',fase_key:'a',nome:'A',ordine:0,data_fine_prevista:'2026-12-31'}];
ctx.scordaImpegno();
t('una commessa completata non si tocca',
  ctx.allineaFineCommessa('pZ')===false&&ctx.S.projects[0].end_date==='2025-12-31',null);
ctx.S.projects=[{id:'pW',name:'W',status:'attivo',archiviato:true,end_date:'2025-06-30'}];
ctx.S.fasi=[{id:'fw',project_id:'pW',fase_key:'a',nome:'A',ordine:0,data_fine_prevista:'2026-12-31'}];
ctx.scordaImpegno();
t('nemmeno una archiviata',
  ctx.allineaFineCommessa('pW')===false&&ctx.S.projects[0].end_date==='2025-06-30',null);
ctx.S.projects=[]; ctx.S.fasi=[]; ctx.scordaImpegno();


console.log('\n— COLLABORATORI ESTERNI: PAGATI E DA PAGARE —');
/* Il geologo, il collaudatore, l'acustico mandano una parcella. Il costo pesa
   sulla commessa dal momento in cui lo registri; quello che cambia con il
   pagamento e' solo se e' gia' uscito dalla cassa. */
ctx.S.projects=[{id:'pA',name:'Villa',amount:20000},{id:'pB',name:'Capannone',amount:9000}];
ctx.S.time=[
  {id:'e1',project_id:'pA',esterno:'Geologo Rossi',costo_totale:1200,entry_date:'2026-04-01',hours:0,pagato:true,data_pagamento:'2026-05-02'},
  {id:'e2',project_id:'pA',esterno:'Collaudatore Bianchi',costo_totale:800,entry_date:'2026-04-08',hours:0,pagato:false},
  {id:'e3',project_id:'pB',esterno:'Acustico Verdi',costo_totale:450,entry_date:'2026-04-10',hours:0,pagato:false},
  {id:'o1',project_id:'pA',operator_id:'u1',hours:8,entry_date:'2026-04-02'}];

t('le ore di chi lavora in studio non sono prestazioni esterne',
  ctx.esterniDi('pA').length===2,ctx.esterniDi('pA').length);
t('su tutto lo studio sono tre',ctx.esterniTutti().length===3,ctx.esterniTutti().length);
t('totale affidato agli esterni',ctx.totEsterni(ctx.esterniTutti())===2450,ctx.totEsterni(ctx.esterniTutti()));
t('gia pagato',ctx.totEsterni(ctx.giaPagate(ctx.esterniTutti()))===1200,null);
t('ancora da pagare',ctx.totEsterni(ctx.daPagare(ctx.esterniTutti()))===1250,null);
t('e le due parti fanno il totale',
  ctx.totEsterni(ctx.giaPagate(ctx.esterniTutti()))+ctx.totEsterni(ctx.daPagare(ctx.esterniTutti()))
  ===ctx.totEsterni(ctx.esterniTutti()),null);
t('commessa per commessa: sulla Villa restano 800',
  ctx.totEsterni(ctx.daPagare(ctx.esterniDi('pA')))===800,null);

/* IL PUNTO: il costo pesa sulla redditivita' che sia pagato o no. Chi aspettasse
   il pagamento per contarlo vedrebbe una commessa piu' redditizia di quello che
   e', e se ne accorgerebbe solo al bonifico. */
const conTutte=ctx.costoCommessa('pA');
ctx.S.time=ctx.S.time.map(e=>e.id==='e2'?Object.assign({},e,{pagato:true,data_pagamento:'2026-06-01'}):e);
const tuttePagate=ctx.costoCommessa('pA');
t('pagare una parcella non cambia il costo della commessa',
  conTutte.lordo===tuttePagate.lordo,[conTutte.lordo,tuttePagate.lordo]);
t('e nemmeno il margine',conTutte.margine===tuttePagate.margine,null);
ctx.S.time=[]; ctx.S.projects=[];


console.log('\n— ISA: IL QUADRO C SI COMPILA DA SÉ —');
t('il catalogo ha tutte e 29 le caselle',ctx.ISA_TIPI.length===29,ctx.ISA_TIPI.length);
t('sono C01..C29 in ordine',
  ctx.ISA_TIPI.every((x,i)=>x[0]==='C'+String(i+1).padStart(2,'0')),
  ctx.ISA_TIPI.map(x=>x[0]).join(',').slice(0,40));
t('ognuna ha la dicitura breve e quella intera',
  ctx.ISA_TIPI.every(x=>x[1]&&x[2]&&x[2].length>=x[1].length),null);
/* le tre soglie di importo sono il punto in cui si sbaglia casella */
t('le soglie delle opere private sono quelle del modello',
  /fino a euro 51\.646,00/.test(ctx.isaCompleto('C03'))
  &&/oltre euro 51\.646,00 e fino a euro 258\.228,00/.test(ctx.isaCompleto('C04'))
  &&/oltre euro 258\.228,00/.test(ctx.isaCompleto('C05')),null);
t('C15 è la sicurezza col suo decreto',/D\.lgs\. 81\/2008/.test(ctx.isaCompleto('C15')),null);

/* LE PERCENTUALI DEVONO FARE ESATTAMENTE 100 */
const isaP3=ctx.percentualiA100([1,1,1]);
t('tre quote uguali fanno 100 e non 99,99',
  ctx.r2(isaP3.reduce((a,b)=>a+b,0))===100,[isaP3,isaP3.reduce((a,b)=>a+b,0)]);
const isaP7=ctx.percentualiA100([1,1,1,1,1,1,1]);
t('e nemmeno sette',ctx.r2(isaP7.reduce((a,b)=>a+b,0))===100,isaP7.reduce((a,b)=>a+b,0));
t('lo scarto non supera un centesimo per voce',
  isaP3.every(x=>Math.abs(x-100/3)<=0.01),isaP3);
const isaPd=ctx.percentualiA100([5234,115,390]);
t('quote diverse fanno 100',ctx.r2(isaPd.reduce((a,b)=>a+b,0))===100,isaPd);
t('e restano nell ordine di grandezza giusto',isaPd[0]>90&&isaPd[1]<3,isaPd);
t('a zero non si divide per zero',ctx.percentualiA100([0,0]).join()==='0,0',null);

/* IL RIEPILOGO, SU DATI VERI */
ctx.S.projects=[{id:'p1',name:'Villa'},{id:'p2',name:'Capannone'},{id:'p3',name:'Scuola'}];
ctx.S.fatture=[
  /* con i servizi elencati: due caselle diverse nello stesso acconto */
  {id:'f1',project_id:'p1',descrizione:'Acconto',imponibile:3000,stato:'emessa'},
  /* a voce unica: valgono tipo e anno dello scaglione */
  {id:'f2',project_id:'p2',descrizione:'Saldo',imponibile:2000,stato:'emessa',
   isa_tipo:'C02',anno_competenza:2026},
  /* anno diverso: non deve entrare nel 2026 */
  {id:'f3',project_id:'p3',descrizione:'Vecchia',imponibile:9000,stato:'incassata',
   isa_tipo:'C02',anno_competenza:2025},
  /* annullata: fuori dal conto in ogni caso */
  {id:'f4',project_id:'p3',descrizione:'Annullata',imponibile:5000,stato:'annullata',
   isa_tipo:'C02',anno_competenza:2026},
  /* senza tipologia: va contata a parte, non ignorata */
  {id:'f5',project_id:'p1',descrizione:'Da classificare',imponibile:500,stato:'incassata',
   anno_competenza:2026},
  /* non ancora fatturato: non e' un compenso dell'anno, si dice a parte */
  {id:'f6',project_id:'p2',descrizione:'Saldo futuro',imponibile:7000,stato:'pronta',
   isa_tipo:'C02',anno_competenza:2026},
  {id:'f7',project_id:'p2',descrizione:'Rata da emettere',imponibile:800,stato:'da_emettere',
   isa_tipo:'C06',anno_competenza:2026}];
ctx.S.fattRighe=[
  {id:'r1',fattura_id:'f1',ordine:0,descrizione:'Progetto',importo:2000,isa_tipo:'C06',anno_competenza:2026},
  {id:'r2',fattura_id:'f1',ordine:1,descrizione:'Direzione lavori',importo:1000,isa_tipo:'C12',anno_competenza:2026}];

const R=ctx.isaRiepilogo(2026);
t('le righe di una fattura contano una per una',
  R.righe.length===3,R.righe.map(g=>g.tipo));
t('C02 vale 2000 (la fattura a voce unica)',
  (R.righe.find(g=>g.tipo==='C02')||{}).importo===2000,null);
t('C06 vale 2000 e C12 vale 1000',
  (R.righe.find(g=>g.tipo==='C06')||{}).importo===2000
  &&(R.righe.find(g=>g.tipo==='C12')||{}).importo===1000,null);
t('l anno diverso resta fuori',!R.righe.some(g=>g.importo===9000),null);
t('la fattura annullata pure',R.totale===5000,R.totale);
t('gli scaglioni non ancora fatturati non contano',!R.righe.some(g=>g.importo>=7000)&&R.totale===5000,R.righe.map(g=>[g.tipo,g.importo]));
t('ma si dice quanto vale il non fatturato',R.nonFatturato===7800&&R.nonFatturatoN===2,[R.nonFatturato,R.nonFatturatoN]);
t('le percentuali fanno 100',
  ctx.r2(R.righe.reduce((a,g)=>a+g.perc,0))===100,R.righe.map(g=>g.perc));
t('C06 e il 40% di 5000',(R.righe.find(g=>g.tipo==='C06')||{}).perc===40,null);
t('le caselle escono in ordine di modello',
  R.righe.map(g=>g.tipo).join()==='C02,C06,C12',R.righe.map(g=>g.tipo).join());

/* INCARICHI: quante commesse diverse toccano quella casella */
t('C02 e di una commessa sola',(R.righe.find(g=>g.tipo==='C02')||{}).incarichi===1,null);
t('le commesse classificate nell anno sono due',R.incarichiTotali===2,R.incarichiTotali);

/* QUELLO CHE NON E CLASSIFICATO SI DICE */
t('la voce senza tipologia e contata a parte',R.senzaTipo.length===1,R.senzaTipo.length);
t('con il suo importo',R.importoSenzaTipo===500,R.importoSenzaTipo);
t('e NON entra nel totale su cui si fanno le percentuali',R.totale===5000,R.totale);

/* La stessa commessa che tocca due caselle conta in tutte e due */
ctx.S.fattRighe=ctx.S.fattRighe.concat([
  {id:'r3',fattura_id:'f1',ordine:2,descrizione:'Altro progetto',importo:1000,isa_tipo:'C02',anno_competenza:2026}]);
const R2=ctx.isaRiepilogo(2026);
t('una commessa che tocca due caselle conta in tutte e due',
  (R2.righe.find(g=>g.tipo==='C02')||{}).incarichi===2,
  (R2.righe.find(g=>g.tipo==='C02')||{}).incarichi);
t('ma nel totale incarichi conta una volta sola',R2.incarichiTotali===2,R2.incarichiTotali);

/* L'ANNO DELLA RIGA VINCE SU QUELLO DELLO SCAGLIONE
   E' il caso per cui il campo esiste: un contratto firmato nel 2026 con un
   acconto di competenza 2025, o viceversa. Lo scaglione dice una cosa, la
   singola riga ne dice un'altra, e deve valere la riga. */
ctx.S.projects=[{id:'pX',name:'A cavallo d anno'}];
ctx.S.fatture=[{id:'fX',project_id:'pX',descrizione:'Acconto',imponibile:3000,stato:'emessa',
  isa_tipo:'C02',anno_competenza:2026}];
ctx.S.fattRighe=[
  /* segue lo scaglione: niente scritto sulla riga */
  {id:'x1',fattura_id:'fX',ordine:0,descrizione:'Progetto 2026',importo:1000},
  /* dice la sua, ed e' un altro anno */
  {id:'x2',fattura_id:'fX',ordine:1,descrizione:'Progetto 2025',importo:2000,anno_competenza:2025}];

t('la riga senza anno segue lo scaglione',
  ctx.isaVoci(2026).some(v=>v.importo===1000),ctx.isaVoci(2026).map(v=>[v.anno,v.importo]));
t('ma la riga con un anno suo vince',
  ctx.isaVoci(2025).length===1&&ctx.isaVoci(2025)[0].importo===2000,
  ctx.isaVoci(2025).map(v=>[v.anno,v.importo]));
t('e nel 2026 quei 2000 non ci sono',
  !ctx.isaVoci(2026).some(v=>v.importo===2000),ctx.isaVoci(2026).map(v=>v.importo));
t('cosi il 2025 vale 2000 e il 2026 vale 1000',
  ctx.isaRiepilogo(2025).totale===2000&&ctx.isaRiepilogo(2026).totale===1000,
  [ctx.isaRiepilogo(2025).totale,ctx.isaRiepilogo(2026).totale]);
/* la tipologia si comporta allo stesso modo: quella della riga vince */
ctx.S.fattRighe[1].isa_tipo='C12';
t('e la stessa cosa vale per la tipologia',
  ctx.isaRiepilogo(2025).righe[0].tipo==='C12'
  &&ctx.isaRiepilogo(2026).righe[0].tipo==='C02',
  [ctx.isaRiepilogo(2025).righe[0].tipo,ctx.isaRiepilogo(2026).righe[0].tipo]);
ctx.S.fatture=[]; ctx.S.fattRighe=[]; ctx.S.projects=[
  {id:'p1',name:'Villa'},{id:'p2',name:'Capannone'},{id:'p3',name:'Scuola'}];
ctx.S.fatture=[
  {id:'f1',project_id:'p1',descrizione:'Acconto',imponibile:3000,stato:'pronta'},
  {id:'f2',project_id:'p2',descrizione:'Saldo',imponibile:2000,stato:'emessa',
   isa_tipo:'C02',anno_competenza:2026},
  {id:'f3',project_id:'p3',descrizione:'Vecchia',imponibile:9000,stato:'incassata',
   isa_tipo:'C02',anno_competenza:2025}];
ctx.S.fattRighe=[
  {id:'r1',fattura_id:'f1',ordine:0,descrizione:'Progetto',importo:2000,isa_tipo:'C06',anno_competenza:2026},
  {id:'r2',fattura_id:'f1',ordine:1,descrizione:'Direzione lavori',importo:1000,isa_tipo:'C12',anno_competenza:2026}];

/* Le fatture di prima, senza anno di competenza: vale l'anno della fattura */
ctx.S.fatture=ctx.S.fatture.concat([{id:'fV',project_id:'p3',descrizione:'Vecchia senza anno',imponibile:1500,
  stato:'incassata',isa_tipo:'C02',data_fattura:'2024-06-10'}]);
t('senza anno di competenza vale l anno della fattura',ctx.isaRiepilogo(2024).totale===1500,ctx.isaRiepilogo(2024).totale);
ctx.S.fatture=ctx.S.fatture.filter(f=>f.id!=='fV');
/* Gli anni proposti sono quelli su cui c e davvero qualcosa */
t('gli anni con dati sono 2026 e 2025',
  ctx.isaAnniConDati().join()==='2026,2025',ctx.isaAnniConDati().join());
ctx.S.fatture=[]; ctx.S.fattRighe=[]; ctx.S.projects=[];

/* ------------------------- COSTI GENERALI DELLO STUDIO ------------------------- */
console.log('\n# Costi generali (fuori dalle commesse)');
ctx.S.costiGen=[
  {id:'c1',categoria:'qualita',descrizione:'Consulenza ISO 9001',importo:1800,data_spesa:'2026-03-10',pagato:true,data_pagamento:'2026-03-20'},
  {id:'c2',categoria:'utenze',descrizione:'Bolletta luce',importo:240.5,data_spesa:'2026-05-02',pagato:false},
  {id:'c3',categoria:'utenze',descrizione:'Bolletta gas',importo:119.5,data_spesa:'2026-06-02',pagato:true},
  {id:'c4',categoria:'software',descrizione:'Canone CAD',importo:2400,data_spesa:'2026-01-15',pagato:false},
  /* dicembre 2025 pagata a gennaio: l'anno scritto vince sulla data */
  {id:'c5',categoria:'utenze',descrizione:'Bolletta dicembre',importo:300,data_spesa:'2026-01-10',anno_competenza:2025,pagato:true},
  {id:'c6',categoria:null,descrizione:'Senza categoria',importo:50,data_spesa:'2024-07-01',pagato:false}];
t('l anno scritto vince sulla data',ctx.annoCosto(ctx.S.costiGen[4])===2025,ctx.annoCosto(ctx.S.costiGen[4]));
t('senza anno scritto vale quello della data',ctx.annoCosto(ctx.S.costiGen[0])===2026);
const C26=ctx.riepilogoCosti(2026);
t('2026: quattro voci (la bolletta di dicembre no)',C26.voci.length===4,C26.voci.map(v=>v.id));
t('2026: totale 4560',C26.totale===4560,C26.totale);
t('2026: pagato 1919,5',C26.pagato===1919.5,C26.pagato);
t('2026: da pagare 2640,5',C26.daPagare===2640.5,C26.daPagare);
t('pagato + da pagare = totale',ctx.r2(C26.pagato+C26.daPagare)===C26.totale);
t('categorie dalla piu pesante',C26.categorie.map(c=>c.k).join()==='software,qualita,utenze',C26.categorie.map(c=>c.k).join());
const ut=C26.categorie.find(c=>c.k==='utenze');
t('utenze 2026: due voci, 360, 240,5 da pagare',ut.voci===2&&ut.totale===360&&ut.daPagare===240.5,ut);
t('nome leggibile della categoria',ut.nome==='Utenze e bollette',ut.nome);
t('2025: solo la bolletta di dicembre',ctx.riepilogoCosti(2025).totale===300);
t('senza categoria finisce in Altro',ctx.riepilogoCosti(2024).categorie[0].k==='altro'
  &&ctx.riepilogoCosti(2024).categorie[0].nome==='Altro');
t('anni con costi, dal piu recente',ctx.anniCosti().join()==='2026,2025,2024',ctx.anniCosti().join());
t('anno vuoto: tutto a zero',(r=>r.totale===0&&r.voci.length===0&&r.categorie.length===0)(ctx.riepilogoCosti(2030)));
t('le categorie sono quelle che accetta il database',ctx.CATEGORIE_COSTO.map(c=>c[0]).join()===
  'qualita,consulenze,utenze,affitto,software,hardware,assicurazioni,formazione,ordini_professionali,veicoli,cancelleria,banca,altro');
ctx.S.costiGen=[];

/* ------------------------- CATALOGO DELLE PRATICHE ------------------------- */
console.log('\n# Catalogo delle pratiche');
ctx.S.pratCat=[];
t('senza modifiche il catalogo e quello di base',ctx.catalogoPratiche().length===ctx.PRATICHE_CAT.length,null);
ctx.S.pratCat=[
  {id:'r1',chiave:'docfa',tipo:'Accatastamento DOCFA',ente:'Catasto',giorni:15,ordine:90,procura:false,attivo:true},
  {id:'r2',chiave:'cila',tipo:'CILA',ente:'Comune / SUE',ordine:65,procura:true,attivo:false},
  {id:'r3',chiave:'cat_x',tipo:'Nulla osta Consorzio',ente:'Consorzio di bonifica',giorni:45,ordine:59,procura:false,condizione:'catasto',attivo:true}];
const cat=ctx.catalogoPratiche();
t('la voce modificata vince su quella di base',ctx.voceCatalogo('docfa').gg===15&&ctx.voceCatalogo('docfa').modificata,ctx.voceCatalogo('docfa'));
t('la voce tolta non si propone',!cat.some(c=>c.k==='cila'),null);
t('ma resta nel catalogo completo',ctx.catalogoPratiche(true).some(c=>c.k==='cila'),null);
t('la voce dello studio si aggiunge',cat.some(c=>c.k==='cat_x'&&!c.base),null);
const pc=ctx.pianifica('interno',['catasto'],'2026-03-02');
t('e il percorso la propone con la sua condizione',pc.pratiche.some(x=>x.k==='cat_x'),pc.pratiche.map(x=>x.k));
t('in ordine di sequenza',pc.pratiche.every((x,i,a)=>!i||(a[i-1].ord||50)<=(x.ord||50)),pc.pratiche.map(x=>x.ord));
ctx.S.pratCat=[];

/* Copia di sicurezza e ripristino devono seguire lo schema del gestionale:
   una tabella nuova che l'app usa ma che la copia non scarica, o che il
   ripristino non sa rimettere, si perderebbe proprio il giorno che serve. */
console.log('\n— COPIA DI SICUREZZA E RIPRISTINO —');
{
  const elenco=nome=>{ const m=h.match(new RegExp('const '+nome+' = \\[([\\s\\S]*?)\\];'));
    return m?[...m[1].matchAll(/'([a-z_]+)'/g)].map(x=>x[1]):[]; };
  const copia=elenco('TABELLE_COPIA'), ordine=elenco('ORDINE_RIPRISTINO');
  const nomi=(()=>{ const m=h.match(/const NOMI_TABELLE = \{([\s\S]*?)\};/); return m?[...m[1].matchAll(/([a-z_]+):'/g)].map(x=>x[1]):[]; })();
  const usate=[...new Set([...h.matchAll(/\bSB\.from\('([a-z_]+)'\)/g)].map(x=>x[1]))].filter(n=>!/^v_/.test(n));
  const NON_RIPRISTINATE=['profiles','notifiche'];
  const sqlDir=require('path').join(__dirname,'..','sql');
  const conFunzione=fs.readdirSync(sqlDir).filter(f=>/^\d{3}_.*\.sql$/.test(f)&&!/^99/.test(f)).sort()
    .filter(f=>/function public\.ripristina_righe/.test(fs.readFileSync(require('path').join(sqlDir,f),'utf8')));
  const ultima=conFunzione[conFunzione.length-1];
  const consentite=ultima?(()=>{ const s=fs.readFileSync(require('path').join(sqlDir,ultima),'utf8');
    const m=s.match(/consentite constant text\[\] := array\[([\s\S]*?)\];/); return m?[...m[1].matchAll(/'([a-z_]+)'/g)].map(x=>x[1]):[]; })():[];
  t('ogni tabella che l’app usa è nella copia (TABELLE_COPIA)',usate.every(n=>copia.includes(n)),usate.filter(n=>!copia.includes(n)));
  t('ogni tabella della copia si ripristina (ORDINE_RIPRISTINO), salvo utenti e notifiche',
    copia.filter(n=>!NON_RIPRISTINATE.includes(n)).every(n=>ordine.includes(n)),copia.filter(n=>!NON_RIPRISTINATE.includes(n)&&!ordine.includes(n)));
  t('ogni tabella del ripristino ha il suo nome leggibile (NOMI_TABELLE)',ordine.every(n=>nomi.includes(n)),ordine.filter(n=>!nomi.includes(n)));
  t('la funzione del database ('+ultima+') accetta le stesse tabelle del ripristino',
    ordine.length&&ordine.every(n=>consentite.includes(n))&&consentite.every(n=>ordine.includes(n)),
    {manca_nel_db:ordine.filter(n=>!consentite.includes(n)),manca_nell_app:consentite.filter(n=>!ordine.includes(n))});
}

console.log(fail?'\n'+fail+' TEST FALLITI':'\nTUTTI I TEST PASSATI');
process.exit(fail?1:0);
