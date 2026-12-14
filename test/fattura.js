/* Fatturazione: calcolo del documento, validazioni e conformita' dell'XML
   allo schema ufficiale FatturaPA 1.2 dell'Agenzia delle Entrate.
   Lo schema va indicato in XSD_FATTURAPA; senza, la validazione viene saltata. */
const fs=require('fs'),vm=require('vm'),{execSync}=require('child_process');
const XSD=process.env.XSD_FATTURAPA||'/tmp/xsd/fatturapa.xsd';
const haXsd=fs.existsSync(XSD);
if(!haXsd) console.log('(schema XSD non presente: validazione saltata — imposta XSD_FATTURAPA)');
const h=fs.readFileSync(require('path').join(__dirname,'..','index.html'),'utf8');
const blocks=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const noop=()=>{}; const elStub=()=>({value:'',textContent:'',innerHTML:'',style:{},classList:{add:noop,remove:noop,toggle:noop,contains:()=>false},dataset:{},appendChild:noop,addEventListener:noop,querySelectorAll:()=>[],getBoundingClientRect:()=>({}),remove:noop});
const ctx={btoa,atob,unescape,encodeURIComponent,console,setTimeout,clearInterval,setInterval:()=>0,Date,Math,Number,String,Object,Array,Set,JSON,isNaN,parseInt,parseFloat,
 supabase:{createClient:()=>new Proxy({},{get:()=>()=>new Proxy({},{get:()=>()=>Promise.resolve({data:[],error:null})})})},
 window:{location:{href:''},innerWidth:1200,innerHeight:800},localStorage:{getItem:()=>null,setItem:noop},
 document:{getElementById:elStub,querySelector:elStub,querySelectorAll:()=>[],addEventListener:noop,createElement:elStub,body:elStub(),hidden:false}};
ctx.globalThis=ctx; vm.createContext(ctx);
vm.runInContext(blocks.slice(0,5).join('\n;\n')+'\n;Object.assign(globalThis,{STUDIO,S,xmlFattura,xmlDaDati,datiFattura,calcolaDa,validaFattura,calcolaFattura,impFattura,ibanDi,ibanValido,ibanLeggibile,latin,ascii,causaleSpezzata,spezza,anteprimaCausale,premessaDa,speseDi,speseAperte,speseDaMettere,totSpese,etichettaSpesa,righeFattura,totRighe,byId,pd,iso,addD,esc,feuro,r2,contiDocumento,ripartisci,pdfDefinizione,docProforma,speseNelFile,MODELLI_BASE,compilaTesto,docPreventivo,modelliPreventivo,euroPdf,lettera,totalePreventivo,numeroPreventivo,prossimoPreventivo,numeroSuccessivo,contatoreDi,prossimoNumero,prossimaProforma,dellaSerie,serieFattura,numeroDoppio,emlBozza,TESTO_MAIL_PREVENTIVO,oggettoMailPreventivo,contiScaglione,totAnticipiRighe,eAnticipazione,daIncassareDi,DICITURA_SPESE,intestatarioDiverso,datiFatturaCommessa,cfODefault,pivaSenzaPaese,pdfDefinizione,eEstero,codPaese,rateDaPagamento});',ctx);

let fail=0; const t=(n,c,g)=>{ if(!c){fail++;console.log('  ✗',n,'→',JSON.stringify(g))} else console.log('  ✓',n); };

// dati fiscali di prova
console.log('— DATI DELLO STUDIO CONFIGURATI —');
t('denominazione presente', !!ctx.STUDIO.denominazione, ctx.STUDIO.denominazione);
t('partita IVA di 11 cifre', /^\d{11}$/.test(ctx.STUDIO.piva), ctx.STUDIO.piva);
t('CAP di 5 cifre', /^\d{5}$/.test(ctx.STUDIO.cap), ctx.STUDIO.cap);
t('provincia di 2 lettere', /^[A-Z]{2}$/.test(ctx.STUDIO.provincia), ctx.STUDIO.provincia);
t('nessuna ritenuta configurata (societa di capitali)', ctx.STUDIO.ritenuta===null, ctx.STUDIO.ritenuta);
t('cassa TC04 al 4%', ctx.STUDIO.tipoCassa==='TC04'&&ctx.STUDIO.aliquotaCassa===4, [ctx.STUDIO.tipoCassa,ctx.STUDIO.aliquotaCassa]);
t('REA con stato liquidazione', !!(ctx.STUDIO.rea&&ctx.STUDIO.rea.numero&&ctx.STUDIO.rea.statoLiquidazione), ctx.STUDIO.rea);
console.log('   ', ctx.STUDIO.denominazione, '| P.IVA', ctx.STUDIO.piva, '|', ctx.STUDIO.comune, '('+ctx.STUDIO.provincia+')');
const PIVA=ctx.STUDIO.piva;
ctx.S.projects=[{id:'p1', name:'Recupero Palazzo Vitelli', client:'Immobiliare Vitelli S.r.l.',
  amount:60000, cliente_piva:'02345670541', cliente_indirizzo:'Corso Vannucci 30',
  cliente_cap:'06121', cliente_comune:'Perugia', cliente_prov:'PG', cliente_sdi:'ABCDEF1'}];

console.log('— CALCOLO —');
const c=ctx.calcolaFattura(10000);
t('cassa 4%',c.cassa===400,c.cassa);
t('imponibile IVA include la cassa',c.base===10400,c.base);
t('IVA 22% su 10400',c.iva===2288,c.iva);
t('totale documento',c.totale===12688,c.totale);
t('nessuna ritenuta per una S.r.l.',c.ritenuta===0,c.ritenuta);
t('percentuale su importo commessa',ctx.impFattura({project_id:'p1',percentuale:30})===18000,
  ctx.impFattura({project_id:'p1',percentuale:30}));
t('importo fisso ha la precedenza',ctx.impFattura({project_id:'p1',percentuale:30,imponibile:5000})===5000,null);

console.log('\n— VALIDAZIONI PRIMA DI GENERARE —');
const senzaNum=ctx.xmlFattura({project_id:'p1',descrizione:'Acconto',imponibile:1000,data_fattura:'2026-08-01'});
t('blocca senza numero fattura',!!senzaNum.errori&&/numero/i.test(senzaNum.errori.join()),senzaNum.errori);
ctx.S.projects.push({id:'p2',name:'X',client:'Tizio',amount:1000});
const senzaDati=ctx.xmlFattura({project_id:'p2',descrizione:'A',imponibile:100,numero_fattura:'1',data_fattura:'2026-08-01'});
t('blocca senza dati fiscali del cliente',(senzaDati.errori||[]).length>=3,senzaDati.errori);
const pivaVuota=ctx.STUDIO.piva; ctx.STUDIO.piva='';
const senzaStudio=ctx.xmlFattura({project_id:'p1',descrizione:'A',imponibile:100,numero_fattura:'1',data_fattura:'2026-08-01'});
t('blocca senza partita IVA dello studio',/partita IVA dello studio/.test((senzaStudio.errori||[]).join()),senzaStudio.errori);
ctx.STUDIO.piva=pivaVuota;

console.log('\n— XML —');
const r=ctx.xmlFattura({project_id:'p1',descrizione:'Acconto 30% alla sottoscrizione dell\'incarico',
  percentuale:30, numero_fattura:'2026/014', data_fattura:'2026-08-03'});
t('genera senza errori',!r.errori,r.errori);
if(!r.errori){
  fs.writeFileSync('/tmp/fatt.xml',r.xml);
  t('nome file conforme',new RegExp('^IT'+PIVA+'_[0-9A-Z]{5}\\.xml$').test(r.nome),r.nome);
  t('iscrizione REA presente nel XML',/<IscrizioneREA>/.test(r.xml)&&/<StatoLiquidazione>/.test(r.xml),null);
  t('sede dello studio corretta',/<Comune>Recanati<\/Comune>/.test(r.xml)&&/<CAP>62019<\/CAP>/.test(r.xml),null);
  console.log('   file:',r.nome,'| totale:',r.calcolo.totale,'€');
  let out='';
  try { out=execSync('xmllint --noout --schema '+XSD+' /tmp/fatt.xml 2>&1').toString(); }
  catch(e){ out=(e.stdout||'')+(e.stderr||''); }
  const ok=haXsd?/validates/.test(out):true;
  t('VALIDO secondo lo schema ufficiale FatturaPA 1.2', ok, out.slice(0,600));
  if(ok) console.log('\n   xmllint:',out.trim());
}

// caso con ritenuta e senza cassa
console.log('\n— VARIANTE: ritenuta d\'acconto, nessuna cassa —');
ctx.STUDIO.aliquotaCassa=0; ctx.STUDIO.ritenuta={aliquota:20,causale:'A',tipo:'RT02'};
const r2=ctx.xmlFattura({project_id:'p1',descrizione:'Saldo',imponibile:5000,
  numero_fattura:'2026/015',data_fattura:'2026-08-03'});
t('genera',!r2.errori,r2.errori);
if(!r2.errori){
  fs.writeFileSync('/tmp/fatt2.xml',r2.xml);
  let out=''; try{out=execSync('xmllint --noout --schema '+XSD+' /tmp/fatt2.xml 2>&1').toString();}
  catch(e){out=(e.stdout||'')+(e.stderr||'');}
  t('VALIDO anche con ritenuta',haXsd?/validates/.test(out):true,out.slice(0,500));
  t('ritenuta calcolata',r2.calcolo.ritenuta===1000,r2.calcolo.ritenuta);
  t('netto a pagare al netto della ritenuta',r2.calcolo.netto===5100,r2.calcolo.netto);
}
// caso PEC invece di codice SDI
console.log('\n— VARIANTE: PEC invece del codice SDI —');
ctx.STUDIO.aliquotaCassa=4; ctx.STUDIO.ritenuta=null;
ctx.S.projects[0].cliente_sdi=''; ctx.S.projects[0].cliente_pec='vitelli@pec.it';
const r3=ctx.xmlFattura({project_id:'p1',descrizione:'Acconto',imponibile:2000,numero_fattura:'2026/016',data_fattura:'2026-08-03'});
if(!r3.errori){
  fs.writeFileSync('/tmp/fatt3.xml',r3.xml);
  let out=''; try{out=execSync('xmllint --noout --schema '+XSD+' /tmp/fatt3.xml 2>&1').toString();}
  catch(e){out=(e.stdout||'')+(e.stderr||'');}
  t('VALIDO con destinatario 0000000 e PEC',haXsd?/validates/.test(out):true,out.slice(0,400));
  t('codice destinatario a zeri',/0000000/.test(r3.xml)&&/PECDestinatario/.test(r3.xml),null);
} else t('genera con PEC',false,r3.errori);

console.log('\n— DUE CONTI CORRENTI: ORDINARIO E SISMA —');
const IBO=ctx.STUDIO.pagamento.iban, IBS=ctx.STUDIO.pagamento.ibanSisma;
t('IBAN ordinario configurato e valido',ctx.ibanValido(IBO),IBO);
t('IBAN sisma configurato e valido',ctx.ibanValido(IBS),IBS);
t('i due conti sono diversi',IBO!==IBS,[IBO,IBS]);
t('commessa ordinaria → conto ordinario',ctx.ibanDi({sisma:false})===IBO,ctx.ibanDi({sisma:false}));
t('commessa sisma → conto dedicato',ctx.ibanDi({sisma:true})===IBS,ctx.ibanDi({sisma:true}));
t('senza contrassegno vale l ordinario',ctx.ibanDi({})===IBO&&ctx.ibanDi(null)===IBO,null);
t('una cifra sbagliata viene intercettata',
  !ctx.ibanValido(IBO.slice(0,-1)+(IBO.slice(-1)==='6'?'7':'6')),null);
t('scarta lunghezza e formato errati',
  !ctx.ibanValido('IT31D03069691321000000654')&&!ctx.ibanValido('DE89370400440532013000')
  &&!ctx.ibanValido(''),null);
t('tollera gli spazi di come si scrive a mano',
  ctx.ibanValido('IT31 D030 6969 1321 0000 0006 546'),null);
t('leggibile a blocchi di quattro',ctx.ibanLeggibile(IBO)==='IT31 D030 6969 1321 0000 0006 546',
  ctx.ibanLeggibile(IBO));

/* Lo stesso scaglione su due commesse: cambia solo il conto di accredito */
ctx.S.projects[0].cliente_sdi='ABCDEF1'; ctx.S.projects[0].cliente_pec='';
ctx.S.projects[0].sisma=false;
const fOrd=ctx.xmlFattura({project_id:'p1',descrizione:'Saldo',imponibile:3000,
  numero_fattura:'2026/017',data_fattura:'2026-08-03'});
ctx.S.projects[0].sisma=true;
const fSis=ctx.xmlFattura({project_id:'p1',descrizione:'Saldo',imponibile:3000,
  numero_fattura:'2026/018',data_fattura:'2026-08-03'});
t('XML ordinario porta il conto ordinario',
  !fOrd.errori&&fOrd.xml.includes('<IBAN>'+IBO+'</IBAN>'),fOrd.errori||'IBAN assente');
t('XML sisma porta il conto dedicato',
  !fSis.errori&&fSis.xml.includes('<IBAN>'+IBS+'</IBAN>'),fSis.errori||'IBAN assente');
t('nessuna contaminazione fra i due',
  !fOrd.xml.includes(IBS)&&!fSis.xml.includes(IBO),null);

if(!fSis.errori){
  fs.writeFileSync('/tmp/fatt-sisma.xml',fSis.xml);
  let out=''; try{out=execSync('xmllint --noout --schema '+XSD+' /tmp/fatt-sisma.xml 2>&1').toString();}
  catch(e){out=(e.stdout||'')+(e.stderr||'');}
  t('XML con IBAN valido secondo l XSD ufficiale',haXsd?/validates/.test(out):true,out.slice(0,400));
}

/* Un IBAN sbagliato deve fermare la generazione, non finire allo SdI */
const ibSalvo=ctx.STUDIO.pagamento.ibanSisma;
ctx.STUDIO.pagamento.ibanSisma='IT00X0000000000000000000000';
const rotto=ctx.xmlFattura({project_id:'p1',descrizione:'Saldo',imponibile:3000,
  numero_fattura:'2026/019',data_fattura:'2026-08-03'});
t('blocca la fattura se l IBAN non e valido',
  !!rotto.errori&&/IBAN/.test(rotto.errori.join()),rotto.errori);
t('il messaggio dice quale dei due conti',
  !!rotto.errori&&/sisma/.test(rotto.errori.join()),rotto.errori);
ctx.STUDIO.pagamento.ibanSisma=ibSalvo; ctx.S.projects[0].sisma=false;


console.log('\n— TESTO AMMESSO DALLO SCHEMA —');
t('virgolette curve convertite',ctx.latin('l’incarico “esecutivo”')==="l'incarico \"esecutivo\"",
  ctx.latin('l’incarico “esecutivo”'));
t('trattino lungo e puntini',ctx.latin('A — B…')==='A - B...',ctx.latin('A — B…'));
t('accenti conservati',ctx.latin('città perché più')==='città perché più',ctx.latin('città perché più'));
t('a capo del copia-incolla appiattiti',ctx.latin('riga uno\nriga due\t fine')==='riga uno riga due fine',
  ctx.latin('riga uno\nriga due\t fine'));
t('caratteri fuori Latin-1 rimossi',ctx.latin('ok 中文 fine')==='ok fine',ctx.latin('ok 中文 fine'));
t('spazio non separabile normalizzato',ctx.latin('a b')==='a b',JSON.stringify(ctx.latin('a b')));
t('ascii toglie gli accenti dai codici',ctx.ascii('Z1à2')==='Z12',ctx.ascii('Z1à2'));
t('causale lunga spezzata in piu pezzi',(()=>{const l=ctx.causaleSpezzata('parola '.repeat(80));
  return l.length>1&&l.every(x=>x.length<=200);})(),ctx.causaleSpezzata('parola '.repeat(80)).map(x=>x.length));

console.log('\n— FATTURA ALLA PUBBLICA AMMINISTRAZIONE —');
ctx.S.projects.push({id:'pa1', name:'Consolidamento scuola primaria', client:'Comune di Recanati',
  amount:80000, cliente_cf:'00201180434', cliente_piva:'00201180434',
  cliente_indirizzo:'Piazza Giacomo Leopardi 26', cliente_cap:'62019',
  cliente_comune:'Recanati', cliente_prov:'MC',
  ente_pubblico:true, codice_ufficio:'UFY9MB', split_payment:true,
  cig:'ZAB12CD345', cup:'J51B22000350001',
  rif_incarico:'DET-2026-118', rif_incarico_data:'2026-03-04', rif_incarico_tipo:'ordine',
  oggetto_servizio:'Progettazione esecutiva e coordinamento della sicurezza in fase di progettazione per il consolidamento sismico della scuola primaria “B. Gigli” — CUP J51B22000350001'});

const dPA=ctx.datiFattura({project_id:'pa1',descrizione:'Acconto 30% — consolidamento sismico della scuola primaria “B. Gigli”',imponibile:24000,
  numero_fattura:'2026/020',data_fattura:'2026-08-03'});
t('riconosce la commessa pubblica',dPA.pa===true,dPA.pa);
t('destinatario = codice univoco ufficio',dPA.destinatario==='UFY9MB',dPA.destinatario);
t('CIG e CUP separati',dPA.cig==='ZAB12CD345'&&dPA.cup==='J51B22000350001',[dPA.cig,dPA.cup]);
/* La prima riga e' la descrizione dello scaglione, come la si corregge in
   Fatturazione; la dicitura dell'incarico resta a disposizione in revisione. */
t('oggetto preso dalla descrizione dello scaglione',/^Acconto 30% — consolidamento/.test(dPA.oggetto),dPA.oggetto);
t('dicitura dell incarico a disposizione',/^Progettazione esecutiva/.test(dPA.oggettoIncarico),dPA.oggettoIncarico);
{ const senzaDesc=ctx.datiFattura({project_id:'pa1',descrizione:'',imponibile:100});
  t('scaglione senza descrizione: vale la dicitura dell incarico',/^Progettazione esecutiva/.test(senzaDesc.oggetto),senzaDesc.oggetto); }
t('split payment attivo',dPA.split===true,dPA.split);

const cPA=ctx.calcolaDa(dPA);
t('imponibile',cPA.imponibile===24000,cPA.imponibile);
t('cassa 4%',cPA.cassa===960,cPA.cassa);
t('base imponibile IVA',cPA.base===24960,cPA.base);
t('IVA 22%',cPA.iva===5491.2,cPA.iva);
t('totale documento espone l IVA',cPA.totale===30451.2,cPA.totale);
t('in split payment l ente paga senza IVA',cPA.netto===24960,cPA.netto);

const rPA=ctx.xmlDaDati(dPA);
t('genera senza errori',!rPA.errori,rPA.errori);
if(!rPA.errori){
  t('formato FPA12',/<FormatoTrasmissione>FPA12<\/FormatoTrasmissione>/.test(rPA.xml),null);
  t('versione FPA12 sull elemento radice',/versione="FPA12"/.test(rPA.xml),null);
  t('codice destinatario a 6 caratteri',/<CodiceDestinatario>UFY9MB<\/CodiceDestinatario>/.test(rPA.xml),null);
  t('CIG nel documento correlato',/<CodiceCIG>ZAB12CD345<\/CodiceCIG>/.test(rPA.xml),null);
  t('CUP nel documento correlato',/<CodiceCUP>J51B22000350001<\/CodiceCUP>/.test(rPA.xml),null);
  t('riferimento all atto di affidamento',/<IdDocumento>DET-2026-118<\/IdDocumento>/.test(rPA.xml),null);
  t('esigibilita IVA in scissione',/<EsigibilitaIVA>S<\/EsigibilitaIVA>/.test(rPA.xml),null);
  t('importo pagamento al netto dell IVA',/<ImportoPagamento>24960\.00<\/ImportoPagamento>/.test(rPA.xml),null);
  /* La causale non si riempie piu' da sola: l'oggetto sta nella descrizione
     della riga, dove il committente lo legge, e le note restano vuote finche'
     qualcuno non ci scrive dentro. */
  t('l oggetto sta nella riga, non nelle note',
    /<Descrizione>[^<]*scuola primaria/.test(rPA.xml)&&!/<Causale>/.test(rPA.xml),
    (rPA.xml.match(/<Causale>[^<]*<\/Causale>/g)||[]).join(' | '));
  t('virgolette curve ripulite nell XML',!/[‘’“”—]/.test(rPA.xml),null);
  fs.writeFileSync('/tmp/fatt-pa.xml',rPA.xml);
  let out=''; try{out=execSync('xmllint --noout --schema '+XSD+' /tmp/fatt-pa.xml 2>&1').toString();}
  catch(e){out=(e.stdout||'')+(e.stderr||'');}
  t('VALIDO secondo l XSD ufficiale',haXsd?/validates/.test(out):true,out.slice(0,600));
}

console.log('\n— CONTROLLI SPECIFICI DELLA PA —');
const senza=(patch)=>ctx.validaFattura(Object.assign({},dPA,patch)).join(' | ');
t('blocca senza CIG',/CIG/.test(senza({cig:''})),senza({cig:''}));
t('blocca CIG di lunghezza sbagliata',/10 caratteri/.test(senza({cig:'ABC'})),senza({cig:'ABC'}));
t('blocca CUP di lunghezza sbagliata',/15 caratteri/.test(senza({cup:'XYZ'})),senza({cup:'XYZ'}));
t('blocca senza atto di affidamento',/atto di affidamento/.test(senza({rifDoc:''})),senza({rifDoc:''}));
t('blocca riferimento troppo lungo',/20 caratteri/.test(senza({rifDoc:'DETERMINAZIONE DIRIGENZIALE 118/2026'})),null);
t('blocca codice ufficio a 7 caratteri',/6 caratteri/.test(senza({destinatario:'ABCDEFG'})),senza({destinatario:'ABCDEFG'}));
t('blocca senza oggetto del servizio',/oggetto del servizio/.test(senza({oggetto:''})),senza({oggetto:''}));
t('una commessa privata non pretende il CIG',
  ctx.validaFattura(Object.assign({},dPA,{pa:false,destinatario:'ABCDEF1',cig:'',rifDoc:'',oggetto:'x'})).length===0,
  ctx.validaFattura(Object.assign({},dPA,{pa:false,destinatario:'ABCDEF1',cig:'',rifDoc:'',oggetto:'x'})));

console.log('\n— MODIFICHE FATTE IN REVISIONE —');
const mod=Object.assign({},dPA,{imponibile:10000,aliquotaIva:10,split:false,
  numero:'2026/021',oggetto:'Perizia di variante'});
const cMod=ctx.calcolaDa(mod);
t('i totali seguono le modifiche',cMod.imponibile===10000&&cMod.cassa===400&&cMod.iva===1040,
  [cMod.imponibile,cMod.cassa,cMod.iva]);
t('togliendo lo split l importo torna comprensivo di IVA',cMod.netto===11440,cMod.netto);
const rMod=ctx.xmlDaDati(mod);
t('l XML rispecchia le modifiche',!rMod.errori
  &&/<Numero>2026\/021<\/Numero>/.test(rMod.xml)
  &&/<EsigibilitaIVA>I<\/EsigibilitaIVA>/.test(rMod.xml)
  &&/Perizia di variante/.test(rMod.xml),rMod.errori);
if(!rMod.errori){
  fs.writeFileSync('/tmp/fatt-mod.xml',rMod.xml);
  let out=''; try{out=execSync('xmllint --noout --schema '+XSD+' /tmp/fatt-mod.xml 2>&1').toString();}
  catch(e){out=(e.stdout||'')+(e.stderr||'');}
  t('anche la fattura modificata e VALIDA',haXsd?/validates/.test(out):true,out.slice(0,600));
}


console.log('\n— PIÙ SERVIZI NELLA STESSA FATTURA —');
ctx.S.projects=[{id:'pR',name:'Recupero Palazzo Vitelli',codice:'2026_07',
  client:'Immobiliare Vitelli S.r.l.',amount:60000,cliente_piva:'02345670541',
  cliente_indirizzo:'Corso Vannucci 30',cliente_cap:'06121',cliente_comune:'Perugia',
  cliente_prov:'PG',cliente_sdi:'ABCDEF1'}];
/* imponibile volutamente vecchio: e' il caso reale del momento in cui si
   modificano le righe e il trigger del database non ha ancora scritto la
   somma. Le righe devono vincere comunque, subito. */
const FR={id:'fR',project_id:'pR',descrizione:'Primo acconto',imponibile:999,stato:'pronta',note:null};
ctx.S.fatture=[FR];
ctx.S.fattRighe=[
 {id:'r3',fattura_id:'fR',ordine:2,descrizione:'Deposito sismico',importo:1299.50},
 {id:'r1',fattura_id:'fR',ordine:0,descrizione:'Rilievo e restituzione grafica',importo:1500},
 {id:'r2',fattura_id:'fR',ordine:1,descrizione:'Pratica edilizia (SCIA)',importo:2200.50}];

t('le righe escono nell ordine indicato, non in quello di arrivo',
  ctx.righeFattura('fR').map(r=>r.ordine).join()==='0,1,2',ctx.righeFattura('fR').map(r=>r.ordine));
t('i servizi vincono sull imponibile vecchio dello scaglione',
  ctx.impFattura(FR)===5000,ctx.impFattura(FR));
t('senza righe vale l importo scritto a mano',
  ctx.impFattura({id:'ignota',project_id:'pR',imponibile:800})===800,null);
t('senza righe e senza importo vale la percentuale',
  ctx.impFattura({id:'ignota',project_id:'pR',percentuale:10})===6000,null);

const dR=ctx.datiFattura(FR); dR.numero='2026/030'; dR.data='2026-09-08'; dR.progressivo=7;
const rR=ctx.xmlDaDati(dR);
t('l XML si genera',!rR.errori,rR.errori);
if(!rR.errori){
  const linee=rR.xml.match(/<DettaglioLinee>[\s\S]*?<\/DettaglioLinee>/g)||[];
  /* una premessa senza importo piu' i tre servizi */
  t('una riga per ogni servizio, piu la premessa in testa',linee.length===4,linee.length);
  t('le righe sono numerate da 1 in su',
    linee.map((l,i)=>(l.match(/<NumeroLinea>(\d+)/)||[])[1]===String(i+1)).every(Boolean),
    linee.map(l=>(l.match(/<NumeroLinea>(\d+)/)||[])[1]));
  t('ogni riga porta la sua descrizione',
    /Rilievo e restituzione grafica/.test(rR.xml)&&/Pratica edilizia \(SCIA\)/.test(rR.xml)
    &&/Deposito sismico/.test(rR.xml),null);
  const somma=ctx.r2(linee.map(l=>Number((l.match(/<PrezzoTotale>([\d.]+)/)||[])[1])).reduce((a,b)=>a+b,0));
  t('le righe sommano esattamente l imponibile',somma===5000,somma);
  /* Lo SdI scarta il documento se il riepilogo non torna con le righe:
     ImponibileImporto = somma delle righe + contributo cassa. */
  const riep=Number((rR.xml.match(/<ImponibileImporto>([\d.]+)/)||[])[1]);
  t('il riepilogo IVA torna con le righe più la cassa',riep===ctx.r2(somma*1.04),[riep,somma]);
  fs.writeFileSync('/tmp/fatt-righe.xml',rR.xml);
  let out=''; try{out=execSync('xmllint --noout --schema '+XSD+' /tmp/fatt-righe.xml 2>&1').toString();}
  catch(e){out=(e.stdout||'')+(e.stderr||'');}
  t('la fattura a più righe e VALIDA',haXsd?/validates/.test(out):true,out.slice(0,600));
  let wf=''; try{execSync('xmllint --noout /tmp/fatt-righe.xml 2>&1');}catch(e){wf=(e.stdout||'')+(e.stderr||'');}
  t('ed e XML ben formato',wf==='',wf.slice(0,300));
}


console.log('\n— NELLE NOTE VA SOLO QUELLO CHE SCRIVE UNA PERSONA —');
/* Il gestionale si componeva le note da solo - oggetto dell'incarico piu'
   riferimento alla commessa - e in fattura compariva sempre una nota che
   nessuno aveva scritto e nessuno poteva togliere. Caso reale, commessa
   VIVIANA ZOPPI. */
const PRIMA={projects:ctx.S.projects,fatture:ctx.S.fatture,righe:ctx.S.fattRighe};
const OGG='Art. 1 OGGETTO DEL SERVIZIO DA REALIZZARE SU IMMOBILE SITO IN VIA LA FONTE 22 '
  +'A SIROLO (AN)';
ctx.S.projects=ctx.S.projects.concat([{id:'pZ',name:'VIVIANA ZOPPI',codice:'2026_33',
  client:'Viviana Zoppi',amount:9000,cliente_cf:'ZPPVVN80A41E783Q',
  cliente_indirizzo:'Via La Fonte 22',cliente_cap:'60020',
  cliente_comune:'Sirolo',cliente_prov:'AN',cliente_sdi:'0000000'}]);
const FZ={id:'fZ',project_id:'pZ',descrizione:OGG,imponibile:3000,stato:'pronta',
  note:'promemoria interno',richiesta_note:'chiedi a giorgio'};
ctx.S.fatture=[FZ];
ctx.S.fattRighe=[
 {id:'z1',fattura_id:'fZ',ordine:0,descrizione:'A. Rilievo',importo:1000},
 {id:'z2',fattura_id:'fZ',ordine:1,descrizione:'B. Progetto',importo:2000}];
const dZ=ctx.datiFattura(FZ); dZ.numero='2026/050'; dZ.data='2026-09-09'; dZ.progressivo=60;
const rZ=ctx.xmlDaDati(dZ);
t('l XML si genera',!rZ.errori,rZ.errori);
const cauZ=(rZ.errori?[]:rZ.xml.match(/<Causale>[^<]*<\/Causale>/g))||[];

t('senza note scritte, il documento non ha NOTE',cauZ.length===0,cauZ);
t('l oggetto dell incarico non finisce nelle note',
  !cauZ.some(c=>/Art\. 1 OGGETTO/.test(c)),cauZ);
t('e il riferimento alla commessa nemmeno',
  !/VIVIANA ZOPPI|2026_33/.test(rZ.xml),'riferimento alla commessa trovato');
t('le note interne restano fuori',!/promemoria interno/.test(rZ.xml),null);
t('la nota all amministrazione pure',!/chiedi a giorgio/.test(rZ.xml),null);

/* L'OGGETTO TORNA, MA COME PRIMA RIGA SENZA NUMERI (come la parcella 47) */
const lZ=(rZ.errori?[]:rZ.xml.match(/<DettaglioLinee>[\s\S]*?<\/DettaglioLinee>/g))||[];
const campo=(l,t)=>((l.match(new RegExp('<'+t+'>([^<]*)'))||[])[1]);
t('la premessa e la prima riga del documento',
  lZ.length===3&&/Art\. 1 OGGETTO DEL SERVIZIO/.test(campo(lZ[0],'Descrizione')),
  lZ.map(l=>String(campo(l,'Descrizione')).slice(0,18)));
t('dice su quale immobile',/VIA LA FONTE 22 A SIROLO/.test(campo(lZ[0],'Descrizione')),null);
t('non ha prezzo',campo(lZ[0],'PrezzoTotale')==='0.00'&&campo(lZ[0],'PrezzoUnitario')==='0.00',
  campo(lZ[0],'PrezzoTotale'));
/* LA QUANTITA' A ZERO E' QUELLO CHE LA FA USCIRE NUDA: senza, il documento
   stampa "0,00 EUR 1 22% 0,00 EUR" accanto alla descrizione. */
t('ha QUANTITA ZERO: e questo che la fa uscire senza numeri',
  campo(lZ[0],'Quantita')==='0.00',campo(lZ[0],'Quantita'));
/* Resta sull'aliquota delle altre righe. Provata anche la strada
   dell'aliquota a zero con natura N2.2: i numeri li stampa lo stesso e in
   piu' aggiunge righe di esenzione IVA nei totali. Non rifarla. */
t('resta sull aliquota del documento',campo(lZ[0],'AliquotaIVA')==='22.00',campo(lZ[0],'AliquotaIVA'));
t('e non porta nessuna natura, che sporcherebbe i totali',
  !campo(lZ[0],'Natura'),campo(lZ[0],'Natura'));
t('i servizi hanno invece quantita uno',
  campo(lZ[1],'Quantita')==='1.00'&&campo(lZ[2],'Quantita')==='1.00',
  [campo(lZ[1],'Quantita'),campo(lZ[2],'Quantita')]);
t('i servizi vengono dopo, con i loro importi',
  campo(lZ[1],'PrezzoTotale')==='1000.00'&&campo(lZ[1],'AliquotaIVA')==='22.00'
  &&campo(lZ[2],'PrezzoTotale')==='2000.00',
  lZ.slice(1).map(l=>[campo(l,'PrezzoTotale'),campo(l,'AliquotaIVA')]));
t('la numerazione resta consecutiva da 1',
  lZ.map((l,i)=>campo(l,'NumeroLinea')===String(i+1)).every(Boolean),
  lZ.map(l=>campo(l,'NumeroLinea')));

/* Il riepilogo deve elencare ogni combinazione aliquota+natura usata nelle
   righe: se ne mancasse una lo SdI scarterebbe il documento. */
const riep=(rZ.errori?[]:rZ.xml.match(/<DatiRiepilogo>[\s\S]*?<\/DatiRiepilogo>/g))||[];
t('il riepilogo resta un blocco solo',riep.length===1,riep.length);
t('senza righe di esenzione IVA che sporcano i totali',
  !/Natura/.test(rZ.xml),(rZ.xml.match(/<Natura>[^<]*/g)||[]).join(' '));
t('il totale del documento e quello di sempre',
  (rZ.xml.match(/<ImportoTotaleDocumento>([\d.]+)/)||[])[1]==='3806.40',
  (rZ.xml.match(/<ImportoTotaleDocumento>([\d.]+)/)||[])[1]);
if(!rZ.errori){
  fs.writeFileSync('/tmp/fatt-premessa.xml',rZ.xml);
  let wf=''; try{execSync('xmllint --noout /tmp/fatt-premessa.xml 2>&1');}catch(e){wf=(e.stdout||'')+(e.stderr||'');}
  t('l XML resta ben formato',wf==='',wf.slice(0,300));
  let out=''; try{out=execSync('xmllint --noout --schema '+XSD+' /tmp/fatt-premessa.xml 2>&1').toString();}
  catch(e){out=(e.stdout||'')+(e.stderr||'');}
  t('e VALIDO secondo lo schema',haXsd?/validates/.test(out):true,out.slice(0,400));
}

/* Con la fattura a voce unica la premessa non serve: la descrizione E' la riga */
t('a voce unica non compare nessuna premessa',ctx.premessaDa({righe:[],oggetto:OGG})==='',null);
t('ne quando direbbe la stessa cosa dell unico servizio',
  ctx.premessaDa({righe:[{descrizione:OGG}],oggetto:OGG})==='',null);
t('senza oggetto non si inventa niente',
  ctx.premessaDa({righe:[{descrizione:'a'}],oggetto:'',descrizione:''})==='',null);

/* Quello che si scrive nella casella, invece, ci finisce - e solo quello */
const FN2=Object.assign({},FZ,{note_fattura:'Pagamento a 60 giorni come da disciplinare'});
ctx.S.fatture=[FN2];
const dN2=ctx.datiFattura(FN2); dN2.numero='2026/051'; dN2.data='2026-09-09'; dN2.progressivo=61;
const rN2=ctx.xmlDaDati(dN2);
const cauN2=(rN2.errori?[]:rN2.xml.match(/<Causale>([^<]*)<\/Causale>/g))||[];
t('la casella "Note in fattura" arriva al documento',
  cauN2.some(c=>/Pagamento a 60 giorni/.test(c)),cauN2);
t('e ci arriva SOLO quella',
  cauN2.join(' ').replace(/<\/?Causale>/g,'').trim()==='Pagamento a 60 giorni come da disciplinare',
  cauN2);
t('l anteprima in revisione dice la stessa cosa del file',
  ctx.anteprimaCausale(dN2)==='Pagamento a 60 giorni come da disciplinare',ctx.anteprimaCausale(dN2));
if(!rN2.errori){
  fs.writeFileSync('/tmp/fatt-note.xml',rN2.xml);
  let out=''; try{out=execSync('xmllint --noout --schema '+XSD+' /tmp/fatt-note.xml 2>&1').toString();}
  catch(e){out=(e.stdout||'')+(e.stderr||'');}
  t('la fattura con le note e VALIDA',haXsd?/validates/.test(out):true,out.slice(0,600));
  let wf=''; try{execSync('xmllint --noout /tmp/fatt-note.xml 2>&1');}catch(e){wf=(e.stdout||'')+(e.stderr||'');}
  t('ed e XML ben formato',wf==='',wf.slice(0,300));
}

/* Una nota lunga continua sull elemento successivo, non viene tagliata */
const LUNGA=Array(40).fill('clausola contrattuale di dettaglio numero uno').join(', ');
const pezzi=ctx.causaleSpezzata(LUNGA,20);
t('una nota lunga viene spezzata, non tagliata',
  pezzi.length>1&&pezzi.every(x=>x.length<=200),pezzi.map(x=>x.length));
t('rimettendo insieme i pezzi si rilegge tutto il testo',
  pezzi.join(' ')===ctx.latin(LUNGA),pezzi.join(' ').length+' vs '+ctx.latin(LUNGA).length);
ctx.S.projects=PRIMA.projects; ctx.S.fatture=PRIMA.fatture; ctx.S.fattRighe=PRIMA.righe;

console.log('\n— IN FATTURA NON ESCE NIENTE DI SCRITTO PER USO INTERNO —');
/* Il difetto di partenza era la RIPETIZIONE: con una riga sola, la causale
   riportava la stessa identica frase gia' scritta in <Descrizione>, e la si
   leggeva due volte nello stesso documento. Oggi non puo' piu' succedere in
   nessun caso: le note le scrive una persona, e finche' non lo fa non c'e'
   proprio nessun elemento <Causale> nel file. */
const cau=(rR.errori?[]:rR.xml.match(/<Causale>([^<]*)<\/Causale>/g))||[];
t('senza note scritte a mano non c e nessuna causale',cau.length===0,cau);
t('e la descrizione della riga non compare da nessun altra parte',
  !rR.errori&&(rR.xml.match(/Rilievo e restituzione grafica/g)||[]).length===1,
  (rR.errori?[]:rR.xml.match(/Rilievo e restituzione grafica/g)||[]).length);

/* NIENTE DI QUELLO CHE SI SCRIVE FRA COLLEGHI ESCE IN FATTURA.
   Il caso e' vero: sulla commessa Rinaldelli la nota per l'amministrazione
   ("chiedi a giorgio le spese catastali") e' arrivata dentro il documento. Le
   note dello scaglione e la nota della richiesta di fatturazione servono a
   parlarsi in studio, e in fattura non ci devono andare per conto loro. */
const FN=Object.assign({},FR,{id:'fN',
  note:'ricordarsi il bollo',
  richiesta_note:'chiedi a giorgio le spese catastali'});
ctx.S.fatture=[FN]; ctx.S.fattRighe=ctx.S.fattRighe.map(r=>Object.assign({},r,{fattura_id:'fN'}));
const dN=ctx.datiFattura(FN); dN.numero='2026/031'; dN.data='2026-09-08'; dN.progressivo=8;
const rN=ctx.xmlDaDati(dN);
t('la nota per l amministrazione NON esce in fattura',
  !rN.errori&&!/spese catastali/.test(rN.xml),rN.errori||'trovata nel documento');
t('nemmeno le note interne dello scaglione',
  !rN.errori&&!/ricordarsi il bollo/.test(rN.xml),rN.errori||'trovate nel documento');
t('la causale nasce vuota',ctx.datiFattura(FN).causale==='',ctx.datiFattura(FN).causale);
t('e la descrizione della riga resta fuori dalla causale',
  !rN.errori&&(rN.xml.match(/<Causale>([^<]*)<\/Causale>/g)||[])
    .every(c=>!/Rilievo e restituzione/.test(c)),null);

/* Quello che il committente deve leggere lo si scrive apposta in revisione */
const dC=Object.assign({},dN,{causale:'Prestazioni rese come da disciplinare del 12/03/2026'});
const rC=ctx.xmlDaDati(dC);
t('la causale scritta in revisione ci finisce',
  !rC.errori&&/disciplinare del 12\/03\/2026/.test(rC.xml),rC.errori);
t('e ci finisce da sola, senza il riferimento alla commessa appiccicato',
  !rC.errori&&(rC.xml.match(/<Causale>([^<]*)<\/Causale>/g)||[])
    .every(c=>!/Recupero Palazzo Vitelli|2026_07/.test(c)),
  (rC.errori?[]:rC.xml.match(/<Causale>[^<]*<\/Causale>/g)||[]));
t('e continua a non tirarsi dietro le note interne',
  !rC.errori&&!/spese catastali|ricordarsi il bollo/.test(rC.xml),null);

console.log('\n— UNA FATTURA CHE NON QUADRA NON SI GENERA —');
const rotta=Object.assign({},dR,{righe:[{descrizione:'Voce A',importo:1000},
                                        {descrizione:'Voce B',importo:500}],imponibile:5000});
t('somma delle righe diversa dall imponibile: bloccata',
  ctx.validaFattura(rotta).some(x=>/sommano/.test(x)),ctx.validaFattura(rotta));
const vuota=Object.assign({},dR,{righe:[{descrizione:'',importo:5000}],imponibile:5000});
t('un servizio senza descrizione: bloccato',
  ctx.validaFattura(vuota).some(x=>/senza descrizione/.test(x)),ctx.validaFattura(vuota));
const zero=Object.assign({},dR,{righe:[{descrizione:'Voce',importo:0}],imponibile:0});
t('servizi che sommano zero: bloccati',
  ctx.validaFattura(zero).some(x=>/zero/.test(x)),ctx.validaFattura(zero));
ctx.S.fattRighe=[]; ctx.S.fatture=[];


console.log('\n— LA RIGA DESCRITTIVA, CONFRONTATA CON UNA PARCELLA VERA —');
/* test/riferimenti/parcella_47.xml e' una parcella dello studio scritta dentro
   FatturaElettronica APP, con i dati del committente sostituiti. La sua prima
   riga esce senza numeri; una riga poco piu' sotto ha lo stesso prezzo zero e
   la stessa aliquota ma stampa tutto. La differenza sta li' dentro, e questo
   controllo la tiene ferma: se un domani cambiassimo il modo di scrivere la
   premessa, qui si vedrebbe subito che non somiglia piu' a quella che
   funziona. */
const RIF=fs.readFileSync(require('path').join(__dirname,'riferimenti','parcella_47.xml'),'utf8');
const righeDi=x=>(x.match(/<DettaglioLinee>[\s\S]*?<\/DettaglioLinee>/g)||[]);
const cmp=(l,t)=>((l.match(new RegExp('<'+t+'>([^<]*)'))||[])[1]);
const rif=righeDi(RIF);

t('la parcella di riferimento ha la sua riga descrittiva in testa',
  /^ART\.1/.test(cmp(rif[0],'Descrizione')||''),String(cmp(rif[0],'Descrizione')).slice(0,30));
t('e quella riga ha quantita zero',cmp(rif[0],'Quantita')==='0.00',cmp(rif[0],'Quantita'));
/* la prova che e' la quantita' e non il prezzo: la riga 6 vale zero euro come
   la prima, stessa aliquota, ma ha quantita' 1 e nel documento stampa tutto */
const gratis=rif.find(l=>Number(cmp(l,'PrezzoTotale'))===0&&cmp(l,'Quantita')!=='0.00');
t('mentre un altra riga a prezzo zero, ma quantita uno, non e descrittiva',
  !!gratis&&cmp(gratis,'AliquotaIVA')===cmp(rif[0],'AliquotaIVA'),
  gratis?[cmp(gratis,'Quantita'),cmp(gratis,'AliquotaIVA')]:'non trovata');

/* e ora: la riga che generiamo noi deve essere fatta allo stesso modo */
const nostra=righeDi(rZ.xml)[0];
t('la nostra premessa e scritta come quella della parcella vera',
  cmp(nostra,'Quantita')===cmp(rif[0],'Quantita')
  && cmp(nostra,'PrezzoUnitario')===cmp(rif[0],'PrezzoUnitario')
  && cmp(nostra,'PrezzoTotale')===cmp(rif[0],'PrezzoTotale')
  && cmp(nostra,'AliquotaIVA')===cmp(rif[0],'AliquotaIVA')
  && !cmp(nostra,'Natura') && !cmp(rif[0],'Natura'),
  {nostra:[cmp(nostra,'Quantita'),cmp(nostra,'PrezzoTotale'),cmp(nostra,'AliquotaIVA')],
   rif:[cmp(rif[0],'Quantita'),cmp(rif[0],'PrezzoTotale'),cmp(rif[0],'AliquotaIVA')]});
t('e anche l ordine degli elementi e lo stesso',
  (nostra.match(/<([A-Za-z]+)>/g)||[]).join()===(rif[0].match(/<([A-Za-z]+)>/g)||[]).join(),
  {nostra:(nostra.match(/<([A-Za-z]+)>/g)||[]).join(' '),
   rif:(rif[0].match(/<([A-Za-z]+)>/g)||[]).join(' ')});


console.log('\n— SPESE ANTICIPATE PER IL COMMITTENTE (art. 15) —');
/* Bolli, visure, diritti: soldi che lo studio tira fuori per conto del cliente.
   Non sono un compenso, quindi in fattura vanno fuori dalla base imponibile -
   niente IVA e niente cassa - e si sommano solo al totale. Il modello e' la
   riga 7 della parcella 47, che fa esattamente questo. */
const SALVA={projects:ctx.S.projects,fatture:ctx.S.fatture,righe:ctx.S.fattRighe,spese:ctx.S.spese};
ctx.S.projects=[{id:'pS',name:'Villa con bolli',codice:'2026_60',client:'Bianchi Luca',amount:5000,
  cliente_cf:'BNCLCU80A01H501U',cliente_indirizzo:'Via Prova 1',cliente_cap:'60100',
  cliente_comune:'Ancona',cliente_prov:'AN',cliente_sdi:'0000000'}];
const FS={id:'fS',project_id:'pS',descrizione:'Primo acconto',imponibile:1000,stato:'pronta'};
ctx.S.fatture=[FS]; ctx.S.fattRighe=[];
ctx.S.spese=[
 {id:'sp1',project_id:'pS',tipo:'bolli_genio',importo:32.00,data_spesa:'2026-03-01',fattura_id:null},
 {id:'sp2',project_id:'pS',tipo:'catasto',descrizione:'visura n. 88',importo:15.50,data_spesa:'2026-03-04',fattura_id:null},
 {id:'sp3',project_id:'pS',tipo:'altro',descrizione:'diritti di segreteria',importo:24.50,data_spesa:'2026-03-06',fattura_id:null}];

t('le spese aperte sono tutte e tre',ctx.speseAperte('pS').length===3,ctx.speseAperte('pS').length);
t('e sommano 72,00',ctx.totSpese(ctx.speseAperte('pS'))===72,ctx.totSpese(ctx.speseAperte('pS')));
t('vanno sulla prima fattura che si genera',ctx.speseDaMettere(FS).length===3,null);
t('in fattura portano la dicitura di legge',
  /^Spese anticipate esenti IVA art\. 15 DPR 633\/72 — /.test(ctx.etichettaSpesa(ctx.S.spese[0])),
  ctx.etichettaSpesa(ctx.S.spese[0]));
t('e dicono di che spesa si tratta',
  /Bolli Genio civile/.test(ctx.etichettaSpesa(ctx.S.spese[0]))
  &&/visura n\. 88/.test(ctx.etichettaSpesa(ctx.S.spese[1])),ctx.etichettaSpesa(ctx.S.spese[1]));
t('con «Altro» vale quello che si e scritto, non la parola Altro',
  /diritti di segreteria/.test(ctx.etichettaSpesa(ctx.S.spese[2]))
  &&!/Altro/.test(ctx.etichettaSpesa(ctx.S.spese[2])),ctx.etichettaSpesa(ctx.S.spese[2]));

const dS=ctx.datiFattura(FS); dS.numero='2026/060'; dS.data='2026-09-16'; dS.progressivo=70;
const cS=ctx.calcolaDa(dS);
/* IL PUNTO: le anticipazioni non fanno base per cassa e IVA */
t('la cassa si calcola sul compenso, non sulle spese',cS.cassa===40,cS.cassa);
t('e nemmeno l IVA le tocca',cS.iva===ctx.r2(1040*0.22),cS.iva);
t('ma il totale le comprende',cS.totale===ctx.r2(1040+228.80+72),[cS.totale,cS.anticipazioni]);
t('e chi incassa le riceve',cS.netto===cS.totale,[cS.netto,cS.totale]);

const rS=ctx.xmlDaDati(dS);
t('l XML si genera',!rS.errori,rS.errori);
const lS=(rS.errori?[]:rS.xml.match(/<DettaglioLinee>[\s\S]*?<\/DettaglioLinee>/g))||[];
const cp=(l,x)=>((l.match(new RegExp('<'+x+'>([^<]*)'))||[])[1]);
t('le spese sono righe in fondo, dopo il compenso',
  lS.length===4&&/Spese anticipate/.test(cp(lS[1],'Descrizione')),
  lS.map(l=>String(cp(l,'Descrizione')).slice(0,22)));
t('ognuna fuori campo IVA',lS.slice(1).every(l=>cp(l,'AliquotaIVA')==='0.00'),
  lS.slice(1).map(l=>cp(l,'AliquotaIVA')));
t('con natura N1, escluse ex art. 15',lS.slice(1).every(l=>cp(l,'Natura')==='N1'),
  lS.slice(1).map(l=>cp(l,'Natura')));
t('e quantita uno, che sono importi veri e non descrizioni',
  lS.slice(1).every(l=>cp(l,'Quantita')==='1.00'),lS.slice(1).map(l=>cp(l,'Quantita')));
t('il compenso resta sulla sua aliquota',cp(lS[0],'AliquotaIVA')==='22.00'&&!cp(lS[0],'Natura'),null);

const riS=(rS.errori?[]:rS.xml.match(/<DatiRiepilogo>[\s\S]*?<\/DatiRiepilogo>/g))||[];
t('il riepilogo ha il blocco delle escluse',riS.length===2,riS.length);
t('che vale 72,00 a imposta zero',
  cp(riS[1],'Natura')==='N1'&&cp(riS[1],'ImponibileImporto')==='72.00'&&cp(riS[1],'Imposta')==='0.00',
  [cp(riS[1],'ImponibileImporto'),cp(riS[1],'Imposta')]);
/* la base della cassa deve restare il solo compenso, come nella parcella 47 */
t('la base della cassa e il solo compenso',
  (rS.xml.match(/<ImponibileCassa>([\d.]+)/)||[])[1]==='1000.00',
  (rS.xml.match(/<ImponibileCassa>([\d.]+)/)||[])[1]);
t('il totale del documento comprende le spese',
  (rS.xml.match(/<ImportoTotaleDocumento>([\d.]+)/)||[])[1]==='1340.80',
  (rS.xml.match(/<ImportoTotaleDocumento>([\d.]+)/)||[])[1]);
if(!rS.errori){
  fs.writeFileSync('/tmp/fatt-spese.xml',rS.xml);
  let wf=''; try{execSync('xmllint --noout /tmp/fatt-spese.xml 2>&1');}catch(e){wf=(e.stdout||'')+(e.stderr||'');}
  t('l XML e ben formato',wf==='',wf.slice(0,300));
  let out=''; try{out=execSync('xmllint --noout --schema '+XSD+' /tmp/fatt-spese.xml 2>&1').toString();}
  catch(e){out=(e.stdout||'')+(e.stderr||'');}
  t('e VALIDO secondo lo schema',haXsd?/validates/.test(out):true,out.slice(0,400));
}

/* Scritte come le scrive la parcella 47, che questa riga la fa da anni */
const rifSpesa=righeDi(RIF).find(l=>/SPESE ANTICIPATE/.test(cmp(l,'Descrizione')));
t('la nostra riga di spesa e fatta come quella della parcella vera',
  cmp(rifSpesa,'Quantita')===cp(lS[1],'Quantita')
  && cmp(rifSpesa,'AliquotaIVA')===cp(lS[1],'AliquotaIVA')
  && cmp(rifSpesa,'Natura')===cp(lS[1],'Natura'),
  {nostra:[cp(lS[1],'Quantita'),cp(lS[1],'AliquotaIVA'),cp(lS[1],'Natura')],
   rif:[cmp(rifSpesa,'Quantita'),cmp(rifSpesa,'AliquotaIVA'),cmp(rifSpesa,'Natura')]});

/* UNA SPESA NON PUO' USCIRE DUE VOLTE */
ctx.S.spese=ctx.S.spese.map(x=>Object.assign({},x,{fattura_id:'fS'}));
const FS2={id:'fS2',project_id:'pS',descrizione:'Saldo',imponibile:4000,stato:'pronta'};
ctx.S.fatture=[FS,FS2];
t('gia fatturate, non tornano sulla fattura dopo',ctx.speseDaMettere(FS2).length===0,
  ctx.speseDaMettere(FS2).length);
t('ma restano su quella che le ha prese',ctx.speseDaMettere(FS).length===3,null);
/* IL CASO SEGNALATO: due spese, si genera l'XML, se ne aggiunge una terza e
   si rigenera. Prima la fattura gia' generata non la prendeva piu', e il file
   reimportato usciva senza l'ultima spesa. */
ctx.S.fatture=[Object.assign(FS,{xml_generato_at:'2026-09-01T10:00:00Z',stato:'emessa'}),FS2];
ctx.S.spese=ctx.S.spese.concat([{id:'sp4',project_id:'pS',tipo:'bolli_comune',importo:16,fattura_id:null}]);
t('rigenerando, la fattura prende anche la spesa aggiunta dopo',
  ctx.speseDaMettere(FS).length===4,ctx.speseDaMettere(FS).map(x=>x.id));
const dRig=Object.assign(ctx.datiFattura(FS),{numero:'2026/060',data:'2026-09-16',progressivo:70});
t('e la riconosce come nuova',dRig.spese.filter(x=>x.nuova).map(x=>x.id).join()==='sp4',
  dRig.spese.map(x=>[x.id,x.nuova]));
const rRig=ctx.xmlDaDati(dRig);
const lRig=(rRig.errori?[]:rRig.xml.match(/<DettaglioLinee>[\s\S]*?<\/DettaglioLinee>/g))||[];
t('nel file rigenerato le spese sono quattro',lRig.filter(l=>/<Natura>N1/.test(l)).length===4,lRig.length);
t('la nuova compresa',lRig.some(l=>/Bolli Comune/i.test(l)&&/16\.00/.test(l)),null);
t('il riepilogo N1 vale 88,00',/<Natura>N1<\/Natura><ImponibileImporto>88\.00</.test(rRig.xml),null);
t('e il totale la comprende',(rRig.xml.match(/<ImportoTotaleDocumento>([\d.]+)/)||[])[1]==='1356.80',
  (rRig.xml.match(/<ImportoTotaleDocumento>([\d.]+)/)||[])[1]);
/* togliendo la spunta resta per la prossima fattura */
dRig.spese.find(x=>x.id==='sp4').fuori=true;
const rRig2=ctx.xmlDaDati(dRig);
t('senza spunta la nuova resta fuori dal file',
  (rRig2.xml.match(/<Natura>N1<\/Natura>/g)||[]).length===4  // 3 righe + 1 riepilogo
  &&/<ImponibileImporto>72\.00</.test(rRig2.xml),(rRig2.xml.match(/<Natura>N1<\/Natura>/g)||[]).length);
t('e dal totale',ctx.calcolaDa(dRig).anticipazioni===72,ctx.calcolaDa(dRig).anticipazioni);
t('una fattura incassata non si prende le spese nuove',
  ctx.speseDaMettere(Object.assign({},FS,{stato:'incassata'})).length===3,null);
t('nemmeno una annullata',
  ctx.speseDaMettere(Object.assign({},FS,{stato:'annullata'})).length===3,null);
t('la spesa nuova resta aperta per la prossima',ctx.speseAperte('pS').length===1,ctx.speseAperte('pS').length);

/* PIU' DI DUE SPESE: cinque, tutte nello stesso file, ognuna sulla sua riga */
const FS5={id:'fS5',project_id:'pS',descrizione:'Acconto',imponibile:2000,stato:'pronta'};
ctx.S.fatture=[FS5];
ctx.S.spese=[['bolli_genio',32],['bolli_comune',16],['catasto',15.5],['diritti_comune',51.65],['altro',10.2]]
  .map(([tipo,importo],i)=>({id:'q'+i,project_id:'pS',tipo,importo,descrizione:tipo==='altro'?'marca da bollo':null,
     data_spesa:'2026-03-0'+(i+1),fattura_id:null}));
const d5=Object.assign(ctx.datiFattura(FS5),{numero:'2026/070',data:'2026-09-20',progressivo:80});
const r5=ctx.xmlDaDati(d5);
const l5=(r5.errori?[]:r5.xml.match(/<DettaglioLinee>[\s\S]*?<\/DettaglioLinee>/g))||[];
t('cinque spese: cinque righe N1',l5.filter(l=>/<Natura>N1/.test(l)).length===5,l5.length);
t('numerate di seguito, senza buchi',l5.map(l=>cp(l,'NumeroLinea')).join()===
  l5.map((_,i)=>String(i+1)).join(),l5.map(l=>cp(l,'NumeroLinea')));
t('un solo riepilogo N1 con la somma',(r5.xml.match(/<DatiRiepilogo>/g)||[]).length===2
  &&/<Natura>N1<\/Natura><ImponibileImporto>125\.35</.test(r5.xml),null);
const prezzi5=l5.filter(l=>/N1/.test(l)).reduce((a,l)=>a+Number(cp(l,'PrezzoTotale')),0);
t('le righe sommano il riepilogo',ctx.r2(prezzi5)===125.35,prezzi5);
if(!r5.errori){
  fs.writeFileSync('/tmp/fatt-5spese.xml',r5.xml);
  let wf=''; try{execSync('xmllint --noout /tmp/fatt-5spese.xml 2>&1');}catch(e){wf=(e.stdout||'')+(e.stderr||'');}
  t('l XML con cinque spese e ben formato',wf==='',wf.slice(0,300));
}

/* Senza spese il documento e' identico a prima: un blocco solo, niente N1 */
ctx.S.spese=[];
const rV=ctx.xmlDaDati(Object.assign({},ctx.datiFattura(FS),{numero:'2026/061',data:'2026-09-16',progressivo:71}));
t('senza spese non compare nessun blocco di escluse',
  !rV.errori&&(rV.xml.match(/<DatiRiepilogo>/g)||[]).length===1&&!/N1/.test(rV.xml),
  (rV.errori?[]:rV.xml.match(/<DatiRiepilogo>/g)||[]).length);
ctx.S.projects=SALVA.projects; ctx.S.fatture=SALVA.fatture;
ctx.S.fattRighe=SALVA.righe; ctx.S.spese=SALVA.spese||[];

/* ============================ PROFORMA E PREVENTIVI ============================ */
console.log('— PREVENTIVI E PROFORMA: I CONTI DEVONO TORNARE RIGA PER RIGA —');
/* Il preventivo strutture del vecchio programma: 1.500 + 4.500 + 2.500 + 900 */
const CS=ctx.contiDocumento([{importo:1500,quantita:1},{importo:4500,quantita:1},{importo:2500,quantita:1},{importo:900,quantita:1}]);
t('totale prestazioni 9.400',CS.imponibile===9400,CS.imponibile);
t('cassa 4% 376',CS.cassa===376,CS.cassa);
t('IVA 22% su 9.776 = 2.150,72',CS.iva===2150.72,CS.iva);
t('totale 11.926,72 come il riepilogo di allora',CS.totale===11926.72,CS.totale);
/* L'errore del vecchio programma: accanto alla voce A scriveva 1.830 € (solo IVA) */
t('la voce A porta anche la cassa: 1.500 + 60 + 343,20 = 1.903,20',CS.righe[0].totale===1903.2,CS.righe[0]);
t('e non piu 1.830 come prima',CS.righe[0].totale!==1830,null);
const somma=k=>ctx.r2(CS.righe.reduce((a,r)=>a+r[k],0));
t('i totali di riga sommano il totale dovuto',somma('totale')===CS.totale,[somma('totale'),CS.totale]);
t('le quote di cassa sommano la cassa',somma('cassa')===CS.cassa,somma('cassa'));
t('le quote di IVA sommano l IVA',somma('iva')===CS.iva,somma('iva'));
/* Al centesimo anche con importi scomodi: cento prove a caso */
let storti=0;
for(let k=0;k<100;k++){
  const vv=Array.from({length:1+(k%7)},(_,i)=>({importo:Math.round(Math.random()*500000)/100,quantita:1+((k+i)%3)}));
  const c=ctx.contiDocumento(vv);
  const st=ctx.r2(c.righe.reduce((a,r)=>a+r.totale,0));
  if(st!==c.totale||ctx.r2(c.righe.reduce((a,r)=>a+r.iva,0))!==c.iva||ctx.r2(c.righe.reduce((a,r)=>a+r.cassa,0))!==c.cassa) storti++;
}
t('cento documenti a caso: righe e totali coincidono sempre',storti===0,storti);
t('la quantita moltiplica: 350 x 3 = 1.050',ctx.contiDocumento([{importo:350,quantita:3}]).imponibile===1050,null);
t('ripartisci non perde centesimi',ctx.r2(ctx.ripartisci(0.10,[1,1,1]).reduce((a,x)=>a+x,0))===0.1,ctx.ripartisci(0.10,[1,1,1]));
t('euro con migliaia e virgola',ctx.euroPdf(11926.72)==='11.926,72 €'&&ctx.euroPdf(1903.2)==='1.903,20 €',[ctx.euroPdf(11926.72),ctx.euroPdf(1903.2)]);

/* LA PROFORMA E' LA STESSA FATTURA, IN PDF */
ctx.S.projects=[{id:'pP',name:'Villa',client:'Bianchi Luca',cliente_cf:'BNCLCU80A01H501U',cliente_indirizzo:'Via Prova 1',
  cliente_cap:'60100',cliente_comune:'Ancona',cliente_prov:'AN',cliente_sdi:'0000000'}];
const FP={id:'fP',project_id:'pP',descrizione:'Acconto',imponibile:1000,stato:'pronta'};
ctx.S.fatture=[FP]; ctx.S.fattRighe=[];
ctx.S.spese=[{id:'x1',project_id:'pP',tipo:'bolli_genio',importo:32,fattura_id:null}];
const dP=Object.assign(ctx.datiFattura(FP),{proformaNumero:'2026/001',proformaData:'2026-10-09'});
const docP=ctx.docProforma(dP), cP=ctx.contiDocumento(docP.voci,docP.spese,docP.opz), cX=ctx.calcolaDa(dP);
t('la proforma chiede quello che chiedera la fattura',cP.totale===cX.totale&&cP.netto===cX.netto,[cP.totale,cX.totale]);
t('con le spese anticipate fuori da cassa e IVA',cP.anticipazioni===32&&cP.cassa===40,[cP.anticipazioni,cP.cassa]);
t('scadenza a 30 giorni dalla proforma',docP.scadenza==='2026-11-08',docP.scadenza);
t('dice che non e una fattura',/privo di valore fiscale/.test(docP.avviso),null);
const defP=JSON.stringify(ctx.pdfDefinizione(docP));
t('nel PDF il titolo e il numero',/Fattura proforma 2026\/001/.test(defP),null);
t('e il committente',/Bianchi Luca/.test(defP),null);
ctx.S.fatture=[]; ctx.S.spese=[]; ctx.S.projects=[];

/* I CINQUE MODELLI */
console.log('— I MODELLI DI PREVENTIVO —');
const MM=ctx.MODELLI_BASE;
t('sono cinque',MM.map(m=>m.chiave).join()==='strutture,architettonico,perizie,antincendio,sanatoria',MM.map(m=>m.chiave));
MM.forEach(m=>{
  const testo=JSON.stringify(m.articoli);
  t(m.nome+': gli errori dei vecchi testi sono corretti',
    !/alloggetto|lesecuzione|dellincarico|arti\. 1341|1341 c 1342|6\/9\/2016|legge il 27|Articolo 6 e/.test(testo),null);
  t(m.nome+': la clausola 1341 cita i termini all art. 8',/art\. 8 \(Termini e penali\), art\. 9 \(Foro competente\)/.test(testo),null);
  /* le lettere citate nel pagamento esistono, e ogni voce viene pagata */
  const pag=(m.articoli.find(a=>/PAGAMENTO/.test(a.titolo))||{}).testo||'';
  const citate=[...new Set((pag.match(/1([A-Z])\b/g)||[]).map(x=>x[1]))];
  const lettere=m.voci.map((_,i)=>ctx.lettera(i));
  t(m.nome+': il pagamento cita solo voci che esistono',citate.every(l=>lettere.includes(l)),{citate,lettere});
  t(m.nome+': e le cita tutte',lettere.every(l=>citate.includes(l)),{citate,lettere});
  t(m.nome+': undici articoli e la clausola finale',m.articoli.length===12,m.articoli.length);
  t(m.nome+': l ultimo articolo e ART. 12 APPROVAZIONI SPECIFICHE',/^ART\. 12 APPROVAZIONI SPECIFICHE/.test(m.articoli[11].titolo)
    &&/artt\. 1341 e 1342/.test(m.articoli[11].testo),m.articoli[11].titolo);
});
const pvP={anno:2026,progressivo:3,data:'2026-10-09',titolo:'PREVENTIVO TIPO PERIZIE',cliente_nome:'Rossi',
  immobile:'VIA ROMA 1 A RECANATI',cliente_pec:'',cliente_tel:'333',oggetto:MM[2].oggetto,voci:MM[2].voci,articoli:MM[2].articoli,note:''};
const docV=ctx.docPreventivo(pvP), jV=JSON.stringify(docV);
t('numero nel formato 3/26',docV.numero==='3/26',docV.numero);
t('l immobile va al suo posto',/SITO IN VIA ROMA 1 A RECANATI/.test(docV.oggetto),docV.oggetto);
t('nessun segnaposto resta scritto',!/\{\{/.test(jV),(jV.match(/\{\{\w+\}\}/g)||[]));
t('la polizza c e',/PI-00KS4T2550/.test(jV),null);
t('il telefono del committente noto si scrive, la PEC mancante resta da compilare',
  /PEC\/mail: _{5,}/.test(jV)&&/tel\. 333/.test(jV),null);

/* ====================== NUMERO SUCCESSIVO, NEL FORMATO DELLO STUDIO ====================== */
console.log('— NUMERAZIONE AUTOMATICA —');
const NS=(u,a,st)=>ctx.numeroSuccessivo(u,a,st||'X');
t('2026/014 → 2026/015',NS(['2026/013','2026/014'],2026)==='2026/015',NS(['2026/013','2026/014'],2026));
t('47 → 48',NS(['46','47'],2026)==='48',NS(['46','47'],2026));
t('47/26 → 48/26',NS(['47/26','9/26'],2026)==='48/26',NS(['47/26','9/26'],2026));
t('FPR 12-2026 → FPR 13-2026',NS(['FPR 12-2026'],2026)==='FPR 13-2026',NS(['FPR 12-2026'],2026));
t('gli zeri davanti restano: 009 → 010',NS(['2026/009'],2026)==='2026/010',NS(['2026/009'],2026));
t('vince il piu alto, non l ultimo scritto',NS(['2026/020','2026/003'],2026)==='2026/021',null);
t('26/26 → 27/26 (il contatore e il primo)',NS(['26/26'],2026)==='27/26',NS(['26/26'],2026));
t('nessun numero: il formato di partenza',NS([],2026,'2026/001')==='2026/001',null);
ctx.S.fatture=[
  {id:'a',numero_fattura:'47',data_fattura:'2026-03-01',proforma_numero:'2026/004',proforma_data:'2026-02-01'},
  {id:'b',numero_fattura:'52',data_fattura:'2026-09-01'},
  {id:'c',numero_fattura:'118',data_fattura:'2025-12-20',proforma_numero:'2025/031',proforma_data:'2025-12-01'},
  {id:'d',numero_fattura:null}];
t('fatture 2026: dopo la 52 viene la 53',ctx.prossimoNumero(2026)==='53',ctx.prossimoNumero(2026));
t('fatture 2025: dopo la 118 la 119',ctx.prossimoNumero(2025)==='119',ctx.prossimoNumero(2025));
t('anno nuovo senza fatture: si riparte',ctx.prossimoNumero(2027)==='2027/001',ctx.prossimoNumero(2027));
t('rinumerando la fattura stessa non conta il suo numero',ctx.prossimoNumero(2026,'b')==='48',ctx.prossimoNumero(2026,'b'));
console.log('— DUE SERIE: n/FE AI PRIVATI, n/PA ALLA PA —');
ctx.S.fatture=[
  {id:'f1',numero_fattura:'65/FE',data_fattura:'2026-10-27'},{id:'f2',numero_fattura:'66/FE',data_fattura:'2026-10-28'},
  {id:'p1',numero_fattura:'08/PA',data_fattura:'2026-07-27'},{id:'p2',numero_fattura:'16/PA',data_fattura:'2026-10-29'},
  {id:'p3',numero_fattura:'9/PA',data_fattura:'2026-09-23'},{id:'v',numero_fattura:'118/FE',data_fattura:'2025-12-20'}];
t('privati: dopo 66/FE viene 67/FE (non conta la serie PA)',ctx.prossimoNumero(2026,null,'FE')==='67/FE',ctx.prossimoNumero(2026,null,'FE'));
t('PA: dopo 16/PA viene 17/PA (non conta la serie FE)',ctx.prossimoNumero(2026,null,'PA')==='17/PA',ctx.prossimoNumero(2026,null,'PA'));
t('rinumerando la 16/PA stessa si torna a 10/PA',ctx.prossimoNumero(2026,'p2','PA')==='10/PA',ctx.prossimoNumero(2026,'p2','PA'));
t('anno nuovo (dal 2027 con l anno): ogni serie riparte da 001/../27',ctx.prossimoNumero(2027,null,'FE')==='001/FE/27'&&ctx.prossimoNumero(2027,null,'PA')==='001/PA/27',[ctx.prossimoNumero(2027,null,'FE'),ctx.prossimoNumero(2027,null,'PA')]);
t('la serie con l anno in fondo si riconosce',ctx.dellaSerie('012/FE/27','FE')&&!ctx.dellaSerie('012/PA/27','FE'),null);
t('la serie si riconosce anche scritta minuscola o con spazi',ctx.dellaSerie('12 / pa','PA')&&!ctx.dellaSerie('12/FE','PA'),null);
ctx.S.fatture=[
  {id:'a',numero_fattura:'47',data_fattura:'2026-03-01',proforma_numero:'2026/004',proforma_data:'2026-02-01'},
  {id:'b',numero_fattura:'52',data_fattura:'2026-09-01'},
  {id:'c',numero_fattura:'118',data_fattura:'2025-12-20',proforma_numero:'2025/031',proforma_data:'2025-12-01'},
  {id:'d',numero_fattura:null}];
t('proforma 2026: dopo la 004 la 005',ctx.prossimaProforma(2026)==='2026/005',ctx.prossimaProforma(2026));
t('proforma 2025: 2025/032',ctx.prossimaProforma(2025)==='2025/032',ctx.prossimaProforma(2025));
t('il doppione si riconosce',!!ctx.numeroDoppio('numero_fattura','data_fattura','52',2026,'x'),null);
t('ma non su se stessa ne in un altro anno',!ctx.numeroDoppio('numero_fattura','data_fattura','52',2026,'b')
  &&!ctx.numeroDoppio('numero_fattura','data_fattura','118',2026,'x'),null);
ctx.S.fatture=[];

/* ============================ EMAIL DEL PREVENTIVO ============================ */
console.log('— EMAIL DEL PREVENTIVO —');
const pdfFinto=Buffer.from('%PDF-1.3 prova '+'x'.repeat(300)).toString('base64');
const eml=ctx.emlBozza({a:'mario.rossi@pec.it',oggetto:'Preventivo n. 1/26 - Strutture',testo:ctx.TESTO_MAIL_PREVENTIVO,
  nomeFile:'Preventivo-1_26.pdf',pdfBase64:pdfFinto});
t('la bozza e segnata come non inviata',/^X-Unsent: 1\r\n/.test(eml),eml.slice(0,40));
t('con il destinatario',/\r\nTo: mario\.rossi@pec\.it\r\n/.test(eml),null);
const ogg=(eml.match(/Subject: =\?UTF-8\?B\?([^?]+)\?=/)||[])[1];
t('l oggetto si legge con gli accenti',Buffer.from(ogg||'','base64').toString('utf8')==='Preventivo n. 1/26 - Strutture',null);
const parti=eml.split(/--scs-[a-z0-9]+/);
const corpo=Buffer.from((parti[1]||'').split('\r\n\r\n')[1].replace(/\r\n/g,''),'base64').toString('utf8');
t('il testo e quello dello studio',/migliore offerta/.test(corpo)&&/viewform\?usp=dialog/.test(corpo)&&/troverà/.test(corpo),corpo.slice(0,80));
t('con gli a capo da posta',/\r\n/.test(corpo)&&!/[^\r]\n/.test(corpo),null);
t('il PDF e allegato con il suo nome',/Content-Disposition: attachment; filename="Preventivo-1_26\.pdf"/.test(eml),null);
const all=Buffer.from((parti[2]||'').split('\r\n\r\n')[1].replace(/\r\n/g,''),'base64').toString('latin1');
t('e l allegato e il PDF intero',all.startsWith('%PDF')&&all.length===Buffer.from(pdfFinto,'base64').length,all.slice(0,10));
t('righe da 76 caratteri al massimo',eml.split('\r\n').every(r=>r.length<=200)&&(parti[2]||'').split('\r\n').filter(r=>/^[A-Za-z0-9+/=]+$/.test(r)).every(r=>r.length<=76),null);
t('chiusura del messaggio',/--scs-[a-z0-9]+--\r\n$/.test(eml),eml.slice(-30));
t('oggetto proposto',ctx.oggettoMailPreventivo({anno:2026,progressivo:36,titolo:'PREVENTIVO TIPO ANTINCENDIO'})
  ==='Preventivo n. 36/26 - Tipo antincendio - '+ctx.STUDIO.denominazione,ctx.oggettoMailPreventivo({anno:2026,progressivo:36,titolo:'PREVENTIVO TIPO ANTINCENDIO'}));

console.log('— SCISSIONE DEI PAGAMENTI —');
const cSp=ctx.calcolaFattura(10000,0,true), cNo=ctx.calcolaFattura(10000,0,false);
t('l IVA resta indicata',cSp.iva===2288&&cSp.totale===12688,[cSp.iva,cSp.totale]);
t('ma non si incassa',cSp.netto===10400&&cNo.netto===12688,[cSp.netto,cNo.netto]);

console.log('— PARTITA IVA DEL COMMITTENTE: NIENTE «IT» DAVANTI —');
{
  const comm=x=>(x.match(/<CessionarioCommittente>[\s\S]*?<\/CessionarioCommittente>/)||[''])[0];
  const rPa=ctx.xmlDaDati(Object.assign({},dPA,{numero:'2026/031',data:'2026-09-08',progressivo:8}));
  t('ente pubblico: niente blocco partita IVA (che si legge «IT...»)',!/IdFiscaleIVA/.test(comm(rPa.xml)),comm(rPa.xml));
  t('ente pubblico: il numero sta nel codice fiscale',/<CodiceFiscale>00201180434<\/CodiceFiscale>/.test(comm(rPa.xml)),comm(rPa.xml));
  const soloPiva=ctx.xmlDaDati(Object.assign({},dPA,{clienteCf:'',clientePiva:'IT 00201180434',numero:'2026/032',data:'2026-09-08',progressivo:9}));
  t('ente pubblico con la sola partita IVA (anche scritta con IT): va nel codice fiscale, senza IT',
    /<CodiceFiscale>00201180434<\/CodiceFiscale>/.test(comm(soloPiva.xml))&&!/IdFiscaleIVA/.test(comm(soloPiva.xml))&&!soloPiva.errori,comm(soloPiva.xml));
  const priv=ctx.xmlDaDati(Object.assign({},dR,{clientePiva:'IT01387090416'}));
  t('privato con «IT» scritto in anagrafica: IdCodice senza IT',/<IdCodice>01387090416<\/IdCodice>/.test(comm(priv.xml))&&!/ITIT|>IT0/.test(comm(priv.xml)),comm(priv.xml));
  t('privato: resta il blocco partita IVA con il paese',/<IdFiscaleIVA><IdPaese>IT<\/IdPaese>/.test(comm(priv.xml)),null);
  /* Codice fiscale non compilato: di default la partita IVA, SOLO per gli enti pubblici */
  t('codice fiscale vuoto = partita IVA',ctx.cfODefault('', 'IT 01387090416')==='01387090416'&&ctx.cfODefault('RSSMRA80A01H501U','01387090416')==='RSSMRA80A01H501U',null);
  const privSenzaCf=ctx.xmlDaDati(Object.assign({},dR,{clienteCf:'',clientePiva:'01387090416'}));
  t('privato senza codice fiscale: resta senza (non si inventa)',!/<CodiceFiscale>/.test(comm(privSenzaCf.xml)),comm(privSenzaCf.xml));
  ctx.S.projects.push({id:'cf1',name:'Senza CF',client:'Rossi srl',cliente_piva:'IT02077580435',cliente_cf:''});
  ctx.S.projects.push({id:'cf2',name:'Ente senza CF',client:'Comune',cliente_piva:'00224000430',cliente_cf:'',ente_pubblico:true});
  t('privato: il codice fiscale vuoto resta vuoto',ctx.datiFattura({project_id:'cf1',descrizione:'x',imponibile:1}).clienteCf==='',
    ctx.datiFattura({project_id:'cf1',descrizione:'x',imponibile:1}).clienteCf);
  t('ente pubblico: il codice fiscale vuoto diventa la partita IVA',ctx.datiFattura({project_id:'cf2',descrizione:'x',imponibile:1}).clienteCf==='00224000430',
    ctx.datiFattura({project_id:'cf2',descrizione:'x',imponibile:1}).clienteCf);
}

console.log('— SCAGLIONI DALLE MODALITÀ DI PAGAMENTO DEL PREVENTIVO —');
{
  /* tutti i modelli dello studio: le rate coprono le voci, ognuna per intero */
  for(const m of ctx.MODELLI_BASE){
    const voci=m.voci.map((v,i)=>Object.assign({},v,{importo:1000*(i+1),quantita:1}));
    const r=ctx.rateDaPagamento({voci,articoli:m.articoli,immobile:'X'});
    const tot=voci.reduce((a,v)=>a+v.importo,0), somma=(r||[]).reduce((a,x)=>a+x.righe.reduce((b,y)=>b+y.importo,0),0);
    t('modello '+m.nome+': le rate sommano il totale delle voci',r&&Math.abs(somma-tot)<0.01,[somma,tot]);
    t('modello '+m.nome+': la prima rata è l acconto alla firma',r&&/^Acconto alla firma/.test(r[0].descrizione),r&&r[0].descrizione);
  }
  const pv=x=>({immobile:'X',voci:[{descrizione:'Rilievo',importo:1000},{descrizione:'Progetto',importo:3000},{descrizione:'DL',importo:2000}],
    articoli:[{titolo:'ART. 5 MODALITÀ DI PAGAMENTO:',testo:x}]});
  /* «detratto quanto già pagato»: la percentuale è il totale da raggiungere */
  const a=ctx.rateDaPagamento(pv('- Acconto alla firma pari al 30% dei punti 1A, 1B;\n- Alla consegna, un importo pari al 100% (detratto quanto già pagato) dei punti 1A, 1B;\n- A fine lavori il saldo del punto 1C.'));
  t('acconto 30%: 300 + 900',a[0].righe.map(x=>x.importo).join()==='300,900',a[0].righe);
  t('alla consegna il resto: 700 + 2100',a[1].righe.map(x=>x.importo).join()==='700,2100',a[1].righe);
  t('saldo della DL: 2000',a[2].righe.length===1&&a[2].righe[0].importo===2000&&/saldo/.test(a[2].descrizione),a[2]);
  /* senza «detratto» le percentuali sono quelle della rata */
  const b=ctx.rateDaPagamento(pv('- Acconto alla firma 30%;\n- Alla consegna 70%'));
  t('30% e 70% di tutte le voci',b.length===2&&b[0].righe.reduce((s,x)=>s+x.importo,0)===1800&&b[1].righe.reduce((s,x)=>s+x.importo,0)===4200,b.map(x=>x.righe));
  /* una voce che nessuna riga nomina finisce in un saldo da controllare */
  const c=ctx.rateDaPagamento(pv('- Acconto alla firma pari al 50% dei punti 1A, 1B;\n- Alla consegna il saldo dei punti 1A, 1B.'));
  t('voce non nominata: ultimo saldo segnalato',c.length===3&&c[2].fuori&&c[2].righe[0].descrizione==='DL'&&c[2].righe[0].importo===2000,c[2]);
  /* varianti scritte a mano nei preventivi dello studio */
  const d=ctx.rateDaPagamento(pv('- Acconto alla firma una percentuale pari al 50% della spesa indicata ai punti 1A e 1B;\n- Alla consegna della documentazione il saldo della prestazione detratto quanto già pagato.'));
  t('«1A e 1B» e saldo senza punti = tutte le voci',d.length===2&&d[0].quando==='Acconto alla firma'&&d[0].righe.length===2
    &&d[1].righe.map(x=>x.importo).join()==='500,1500,2000',d.map(x=>[x.quando,x.righe]));
  const e=ctx.rateDaPagamento(pv('- Acconto alla firma pari al 40% della spesa indicata al punto 1A;\n- Al raggiungimento dello stato di avanzamento strutturale pari al 50%, una pari percentuale del punto 1C;\n- Alla consegna della documentazione di fine lavori, il saldo relativo al 100% del punto 1C.'));
  t('SAL al 50% e saldo della stessa voce',e[1].righe[0].importo===1000&&e[2].righe[0].importo===1000&&e[2].righe.length===1,e.map(x=>x.righe));
  t('senza modalità di pagamento: niente proposta',ctx.rateDaPagamento({voci:[{descrizione:'x',importo:1}],articoli:[]})===null,null);
}

console.log('— QUANTITÀ NELLE RIGHE DEI SERVIZI —');
{
  const linee=x=>(x.match(/<DettaglioLinee>[\s\S]*?<\/DettaglioLinee>/g)||[]);
  const dq=Object.assign({},dR,{imponibile:700,righe:[{descrizione:'Dichiarazione ENEA',importo:600,quantita:2},{descrizione:'Sopralluogo',importo:100,quantita:3}]});
  const r=ctx.xmlDaDati(dq);
  t('XML con le quantità generato',!r.errori,r.errori);
  const l=linee(r.xml).filter(x=>!/<Quantita>0\.00/.test(x));
  t('2 × 300,00 = 600,00',/<Quantita>2\.00<\/Quantita><PrezzoUnitario>300\.00<\/PrezzoUnitario><PrezzoTotale>600\.00/.test(l[0]),l[0]);
  t('3 × 33,33333333 = 100,00 (lo SdI lo controlla al centesimo)',/<Quantita>3\.00<\/Quantita><PrezzoUnitario>33\.33333333<\/PrezzoUnitario><PrezzoTotale>100\.00/.test(l[1]),l[1]);
  t('senza quantità resta 1',/<Quantita>1\.00<\/Quantita>/.test(linee(ctx.xmlDaDati(Object.assign({},dR,{righe:[{descrizione:'x',importo:dR.imponibile}]})).xml).filter(x=>!/<Quantita>0\.00/.test(x))[0]||''),null);
  if(haXsd){ fs.writeFileSync('/tmp/fatt-quantita.xml',r.xml);
    let out=''; try{out=execSync('xmllint --noout --schema '+XSD+' /tmp/fatt-quantita.xml 2>&1').toString();}catch(e){out=String(e.stdout||e);}
    t('con le quantità: VALIDO secondo lo schema ufficiale',/validates/.test(out),out); }
}

console.log('— CLIENTE STRANIERO —');
{
  const comm=x=>(x.match(/<CessionarioCommittente>[\s\S]*?<\/CessionarioCommittente>/)||[''])[0];
  const trasm=x=>(x.match(/<DatiTrasmissione>[\s\S]*?<\/DatiTrasmissione>/)||[''])[0];
  /* privato residente nei Paesi Bassi, con un codice fiscale italiano */
  ctx.S.projects.push({id:'est1',name:'Casa',client:'Vlasta Prova',cliente_nazione:'NL',cliente_cf:'PRVVST78C50Z146C',
    cliente_indirizzo:'Henegouwerweg 102a',cliente_cap:'2741 KA',cliente_comune:'Waddinxveen',cliente_prov:'',cliente_sdi:'',cliente_pec:''});
  const dE=Object.assign(ctx.datiFattura({project_id:'est1',descrizione:'Rilievo e pratica edilizia',imponibile:1000}),
    {numero:'2026/090',data:'2026-12-01',progressivo:90});
  t('cliente estero: codice destinatario XXXXXXX',dE.destinatario==='XXXXXXX',dE.destinatario);
  t('cliente estero: per la validazione bastano nome e indirizzo',ctx.validaFattura(dE).length===0,ctx.validaFattura(dE));
  const rE=ctx.xmlDaDati(dE);
  t('cliente estero: XML generato',!rE.errori,rE.errori);
  t('cliente estero: <CodiceDestinatario>XXXXXXX, nessuna PEC',/<CodiceDestinatario>XXXXXXX<\/CodiceDestinatario>/.test(trasm(rE.xml))&&!/PECDestinatario/.test(trasm(rE.xml)),trasm(rE.xml));
  t('cliente estero: IdPaese NL e identificativo',/<IdFiscaleIVA><IdPaese>NL<\/IdPaese><IdCodice>PRVVST78C50Z146C<\/IdCodice><\/IdFiscaleIVA>/.test(comm(rE.xml)),comm(rE.xml));
  t('cliente estero: niente codice fiscale',!/<CodiceFiscale>/.test(comm(rE.xml)),null);
  t('cliente estero: CAP 00000, codice postale davanti al comune, niente provincia, Nazione NL',
    /<CAP>00000<\/CAP><Comune>2741 KA Waddinxveen<\/Comune><Nazione>NL<\/Nazione>/.test(comm(rE.xml))&&!/<Provincia>/.test(comm(rE.xml)),comm(rE.xml));
  t('cliente estero: la sede dello studio resta in Italia',/<CedentePrestatore>[\s\S]*<Nazione>IT<\/Nazione>[\s\S]*<\/CedentePrestatore>/.test(rE.xml),null);
  t('cliente estero: formato dei privati FPR12',/<FormatoTrasmissione>FPR12/.test(rE.xml),null);
  if(haXsd){ fs.writeFileSync("/tmp/fatt-estero.xml",rE.xml);
    let out=''; try{out=execSync('xmllint --noout --schema '+XSD+' /tmp/fatt-estero.xml 2>&1').toString();}catch(e){out=String(e.stdout||e);}
    t('cliente estero: VALIDO secondo lo schema ufficiale',/validates/.test(out),out); }
  /* azienda estera con partita IVA scritta col prefisso del paese */
  const az=ctx.xmlDaDati(Object.assign({},dE,{clientePiva:'NL 8530.43.871 B01',clienteCf:''}));
  t('azienda estera: IdCodice = partita IVA senza prefisso e senza punti',/<IdPaese>NL<\/IdPaese><IdCodice>853043871B01<\/IdCodice>/.test(comm(az.xml)),comm(az.xml));
  const senzaId=ctx.xmlDaDati(Object.assign({},dE,{clientePiva:'',clienteCf:''}));
  t('estero senza nessun identificativo: codice convenzionale',!senzaId.errori&&/<IdCodice>99999999999<\/IdCodice>/.test(comm(senzaId.xml)),senzaId.errori||comm(senzaId.xml));
  /* italiano: invariato */
  const it=ctx.datiFattura({project_id:'cf1',descrizione:'x',imponibile:1});
  t('cliente italiano: nazione IT e niente XXXXXXX',it.clienteNazione==='IT'&&it.destinatario!=='XXXXXXX',[it.clienteNazione,it.destinatario]);
  /* un ente pubblico non diventa estero */
  t('ente pubblico: resta IT',ctx.datiFattura({project_id:'pa1',descrizione:'x',imponibile:1}).clienteNazione==='IT',null);
  /* PDF: il paese nell'indirizzo */
  const def=JSON.stringify(ctx.pdfDefinizione(ctx.docProforma(dE)));
  t('PDF: il paese nell indirizzo del destinatario',/PAESI BASSI/.test(def),null);
}

console.log('— RIFERIMENTO ALLA PROFORMA NELLE NOTE DELLA FATTURA —');
{
  const causale=x=>(x.match(/<Causale>([\s\S]*?)<\/Causale>/g)||[]).map(c=>c.replace(/<\/?Causale>/g,'')).join('');
  const descr=x=>(x.match(/<Descrizione>([\s\S]*?)<\/Descrizione>/g)||[]).join(' ');
  const conPf=Object.assign({},dR,{causale:'',proformaFatta:true,proformaNumero:'2026/012',proformaData:'2026-09-01'});
  const r1=ctx.xmlDaDati(conPf);
  t('con la proforma l XML si genera',!r1.errori,r1.errori);
  t('le note riportano la proforma',causale(r1.xml)==='Rif. proforma n. 2026/012 del 01/09/2026',causale(r1.xml));
  t('le descrizioni delle righe restano com erano',!/proforma/i.test(descr(r1.xml)),null);
  const conNote=Object.assign({},conPf,{causale:'Pagamento a 30 giorni'});
  const r2=ctx.xmlDaDati(conNote);
  t('dopo le note scritte a mano, in fondo',causale(r2.xml)==='Pagamento a 30 giorni - Rif. proforma n. 2026/012 del 01/09/2026',causale(r2.xml));
  const senza=Object.assign({},dR,{causale:'',proformaFatta:false,proformaNumero:'2026/099',proformaData:'2026-09-01'});
  const r3=ctx.xmlDaDati(senza);
  t('senza proforma fatta non si scrive niente (neanche il numero solo proposto)',!/proforma/i.test(r3.xml)&&!/<Causale>/.test(r3.xml),null);
  /* Enti pubblici: si manda una bozza da controllare, la proforma non conta */
  const pa=Object.assign({},dPA,{causale:'',proformaFatta:true,proformaNumero:'2026/240',proformaData:'2026-11-27'});
  const r4=ctx.xmlDaDati(pa);
  t('ente pubblico: nessun riferimento alla proforma, anche se emessa',!r4.errori&&!/proforma/i.test(r4.xml)&&!/<Causale>/.test(r4.xml),r4.errori||causale(r4.xml));
  t('ente pubblico: le note scritte a mano restano, senza proforma',
    causale(ctx.xmlDaDati(Object.assign({},pa,{causale:'Bozza per verifica'})).xml)==='Bozza per verifica',null);
}

console.log('— SPESE ANTICIPATE ART. 15 FRA I SERVIZI: XML E PROFORMA —');
{
  const xsdOk=(nome,xml)=>{ fs.writeFileSync('/tmp/'+nome,xml); let out='';
    try{out=execSync('xmllint --noout --schema '+XSD+' /tmp/'+nome+' 2>&1').toString();}catch(e){out=(e.stdout||'')+(e.stderr||'');}
    return {ok:haXsd?/validates/.test(out):true,out:out.slice(0,700)}; };
  const tag=(x,n)=>(x.match(new RegExp('<'+n+'>([^<]*)</'+n+'>','g'))||[]).map(v=>v.replace(/<[^>]+>/g,''));
  const num=v=>Number(v);
  const SALVA2={projects:ctx.S.projects,fatture:ctx.S.fatture,righe:ctx.S.fattRighe,spese:ctx.S.spese};
  ctx.S.projects=[
    {id:'pX',name:'2026_50_ROSSI MARIO_SCIA',client:'ROSSI MARIO',cliente_cf:'RSSMRA80A01H501U',cliente_indirizzo:'Via Roma 1',
     cliente_cap:'62019',cliente_comune:'Recanati',cliente_prov:'MC',cliente_sdi:'0000000',amount:5000},
    {id:'pY',name:'2026_51_COMUNE DI JESI_DL',client:'COMUNE DI JESI',cliente_piva:'00135880425',cliente_indirizzo:'Piazza Indipendenza 1',
     cliente_cap:'60035',cliente_comune:'Jesi',cliente_prov:'AN',ente_pubblico:true,split_payment:true,codice_ufficio:'UFABCD',
     cig:'Z1234567AB',rif_incarico:'Det. 45',rif_incarico_data:'2026-03-01',rif_incarico_tipo:'contratto',amount:20000}];
  const FX={id:'fX',project_id:'pX',descrizione:'Acconto SCIA',imponibile:1000,stato:'pronta'};
  const FS={id:'fS',project_id:'pX',descrizione:'Rimborso spese',imponibile:0,stato:'pronta'};
  const FY={id:'fY',project_id:'pY',descrizione:'SAL 1',imponibile:5000,stato:'pronta'};
  ctx.S.fatture=[FX,FS,FY];
  ctx.S.fattRighe=[
    {id:'x1',fattura_id:'fX',ordine:0,descrizione:'Progetto e presentazione SCIA',importo:1000},
    {id:'x2',fattura_id:'fX',ordine:1,descrizione:'Spese diritti di segreteria Comune anticipati per vs. conto',importo:80,art15:true},
    {id:'x3',fattura_id:'fX',ordine:2,descrizione:'Marca da bollo deposito sismico',importo:16,art15:true},
    {id:'s1',fattura_id:'fS',ordine:0,descrizione:'Diritti di segreteria',importo:50,art15:true},
    {id:'y1',fattura_id:'fY',ordine:0,descrizione:'Direzione lavori - SAL 1',importo:5000},
    {id:'y2',fattura_id:'fY',ordine:1,descrizione:'Imposta di bollo anticipata',importo:16,art15:true}];
  ctx.S.spese=[{id:'sp1',project_id:'pX',tipo:'catasto',descrizione:'visura',importo:50,data_spesa:'2026-10-01',fattura_id:null}];

  t('la descrizione riconosce le anticipazioni',ctx.eAnticipazione('SPESA MARCA BOLLO ANTICIPATA')&&!ctx.eAnticipazione('C. Aggiornamento catastale DOCFA'),null);
  t('l imponibile dello scaglione e solo il compenso',ctx.impFattura(FX)===1000,ctx.impFattura(FX));

  // A: privato con servizi + spese art. 15 fra i servizi + spesa registrata
  const dX=ctx.datiFattura(FX); dX.numero='70/FE'; dX.data='2026-11-02'; dX.progressivo=70;
  t('servizi in fattura: solo il compenso',dX.righe.length===1,dX.righe.length);
  t('spese in fattura: la registrata e le due dei servizi',dX.spese.length===3,dX.spese.map(x=>x.descrizione));
  t('con la dicitura art. 15',dX.spese.every(x=>x.descrizione.indexOf(ctx.DICITURA_SPESE)===0),dX.spese.map(x=>x.descrizione));
  const rX=ctx.xmlDaDati(dX);
  t('A) l XML si genera',!rX.errori,rX.errori);
  if(!rX.errori){
    const v=xsdOk('fatt-art15.xml',rX.xml); t('A) VALIDO secondo lo schema ufficiale',v.ok,v.out);
    const nat=tag(rX.xml,'Natura'); t('A) le tre spese con natura N1 (righe e riepilogo)',nat.filter(n=>n==='N1').length>=4&&nat.every(n=>n==='N1'),nat);
    t('A) riferimento normativo nel riepilogo N1',/<RiferimentoNormativo>[^<]*15[^<]*633/.test(rX.xml),tag(rX.xml,'RiferimentoNormativo'));
    const tot=num(tag(rX.xml,'ImportoTotaleDocumento')[0]);
    const atteso=ctx.r2(1000+40+(1040*0.22)+146);
    t('A) totale documento = compenso + cassa + IVA + spese esenti',tot===atteso,[tot,atteso]);
    const imp22=tag(rX.xml,'ImponibileImporto').map(num);
    t('A) imponibile IVA 22% senza le spese',imp22.includes(1040)&&imp22.includes(146),imp22);
    t('A) importo da pagare = totale (nessuna ritenuta)',num(tag(rX.xml,'ImportoPagamento')[0])===tot,tag(rX.xml,'ImportoPagamento'));
    const pf=ctx.docProforma(dX), c=ctx.contiDocumento(pf.voci,pf.spese,pf.opz);
    t('A) la proforma dice lo stesso totale della fattura',c.totale===tot,[c.totale,tot]);
    t('A) e lo stesso imponibile e le stesse spese',c.imponibile===1000&&c.anticipazioni===146,[c.imponibile,c.anticipazioni]);
    let pdfOk=true; try{ ctx.pdfDefinizione(pf); }catch(e){ pdfOk=String(e.message); }
    t('A) il PDF della proforma si compone senza errori',pdfOk===true,pdfOk);
    t('A) conti dello scaglione coerenti (senza la spesa registrata)',ctx.contiScaglione(FX).totale===ctx.r2(1000+40+228.8+96),ctx.contiScaglione(FX));
  }

  // B: scaglione di sole spese anticipate
  const dS=ctx.datiFattura(FS); dS.numero='71/FE'; dS.data='2026-11-02'; dS.progressivo=71;
  dS.spese=dS.spese.filter(x=>x.riga);           // la spesa registrata e' gia' andata nella fattura A
  const rS=ctx.xmlDaDati(dS);
  if(rS.errori) t('B) sole spese: o si genera o lo dice chiaramente',rS.errori.every(e=>/compens|importo|spese/i.test(e)),rS.errori);
  else {
    const v=xsdOk('fatt-solespese.xml',rS.xml); t('B) sole spese: VALIDO secondo lo schema',v.ok,v.out);
    t('B) sole spese: nessuna riga di compenso a zero con IVA',!/<AliquotaIVA>22\.00<\/AliquotaIVA>[\s\S]*?<PrezzoTotale>0\.00</.test(rS.xml)
      &&!(tag(rS.xml,'AliquotaIVA').includes('22.00')),tag(rS.xml,'AliquotaIVA'));
    t('B) sole spese: totale = spese',num(tag(rS.xml,'ImportoTotaleDocumento')[0])===50,tag(rS.xml,'ImportoTotaleDocumento'));
    const pS=ctx.docProforma(dS), cS=ctx.contiDocumento(pS.voci,pS.spese,pS.opz);
    let okS=true; try{ ctx.pdfDefinizione(pS); }catch(e){ okS=String(e.message); }
    t('B) sole spese: la proforma si compone, senza voce di compenso a zero',okS===true&&pS.voci.length===0&&cS.totale===50,[okS,pS.voci.length,cS.totale]);
  }

  // C: ente pubblico con scissione e spesa art. 15
  const dY=ctx.datiFattura(FY); dY.numero='12/PA'; dY.data='2026-11-02'; dY.progressivo=72;
  const rY=ctx.xmlDaDati(dY);
  t('C) PA: l XML si genera',!rY.errori,rY.errori);
  if(!rY.errori){
    const v=xsdOk('fatt-pa-art15.xml',rY.xml); t('C) PA: VALIDO secondo lo schema ufficiale',v.ok,v.out);
    t('C) PA: formato FPA12 e codice ufficio',/versione="FPA12"/.test(rY.xml)&&/<CodiceDestinatario>UFABCD</.test(rY.xml),null);
    t('C) PA: scissione dei pagamenti sul 22%',/<EsigibilitaIVA>S</.test(rY.xml),tag(rY.xml,'EsigibilitaIVA'));
    const tot=num(tag(rY.xml,'ImportoTotaleDocumento')[0]), iva=ctx.r2(5200*0.22);
    t('C) PA: totale = compenso + cassa + IVA + bollo',tot===ctx.r2(5200+iva+16),[tot]);
    t('C) PA: da pagare senza l IVA',num(tag(rY.xml,'ImportoPagamento')[0])===ctx.r2(tot-iva),tag(rY.xml,'ImportoPagamento'));
    t('C) PA: CIG nel documento',/<CodiceCIG>Z1234567AB</.test(rY.xml),null);
  }
  // D: privato senza codice SDI ne' PEC: 0000000, area riservata
  const dP=ctx.datiFattura(FX); dP.numero='73/FE'; dP.data='2026-11-02'; dP.progressivo=73; dP.destinatario=''; dP.pec='';
  const rP=ctx.xmlDaDati(dP);
  t('D) privato senza SDI né PEC: si genera',!rP.errori,rP.errori);
  if(!rP.errori){ t('D) con codice destinatario 0000000',/<CodiceDestinatario>0000000</.test(rP.xml),null);
    const v=xsdOk('fatt-privato.xml',rP.xml); t('D) VALIDO secondo lo schema',v.ok,v.out); }
  const dI=Object.assign({},dP,{clientePiva:'02345670541'});
  const rI=ctx.xmlDaDati(dI);
  t('D) con partita IVA il codice o la PEC restano obbligatori',!!rI.errori&&rI.errori.some(e=>/codice destinatario SDI oppure la PEC/.test(e)),rI.errori);
  // E: intestatario diverso dal committente, salvato solo come differenza
  const dE=ctx.datiFattura(FX); dE.cliente='ROSSI ANNA'; dE.clienteCf='RSSNNA82B41H501Z';
  const diff=ctx.intestatarioDiverso(dE,FX);
  t('E) si salvano solo i campi cambiati',JSON.stringify(diff)==='{"cliente":"ROSSI ANNA","clienteCf":"RSSNNA82B41H501Z"}',diff);
  t('E) intestato al committente: niente da salvare',ctx.intestatarioDiverso(ctx.datiFattura(FX),FX)===null,null);
  const FXi=Object.assign({},FX,{intestatario:diff}); ctx.S.fatture=ctx.S.fatture.map(f=>f.id==='fX'?FXi:f);
  const dR2=ctx.datiFattura(FXi);
  t('E) rigenerando, il documento resta intestato a chi paga',dR2.cliente==='ROSSI ANNA'&&dR2.clienteCf==='RSSNNA82B41H501Z'&&dR2.clienteInd==='Via Roma 1',[dR2.cliente,dR2.clienteCf,dR2.clienteInd]);
  t('E) la commessa resta del committente',ctx.datiFatturaCommessa(FXi).cliente==='ROSSI MARIO',ctx.datiFatturaCommessa(FXi).cliente);
  dR2.numero='74/FE'; dR2.data='2026-11-03'; dR2.progressivo=74;
  const rE=ctx.xmlDaDati(dR2);
  t('E) nell XML c e chi paga',!rE.errori&&/ROSSI|ANNA/.test(rE.xml)&&/RSSNNA82B41H501Z/.test(rE.xml)&&!/RSSMRA80A01H501U/.test(rE.xml),rE.errori);
  if(!rE.errori){ const v=xsdOk('fatt-intest.xml',rE.xml); t('E) VALIDO secondo lo schema',v.ok,v.out); }
  ctx.S.projects=SALVA2.projects; ctx.S.fatture=SALVA2.fatture; ctx.S.fattRighe=SALVA2.righe; ctx.S.spese=SALVA2.spese;
}

console.log(fail?'\n'+fail+' FALLITI':'\nTUTTI I CONTROLLI PASSATI');
process.exit(fail?1:0);
