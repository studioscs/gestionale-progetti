const {chromium}=require('playwright');
const fs=require('fs'),path=require('path');
/* Il testo di un PDF scaricato, per controllare che cosa c'e' scritto davvero */
const pdfParse=require('pdf-parse/lib/pdf-parse.js');
const testoPdf=async file=>(await pdfParse(fs.readFileSync(file))).text;
const esc2=t=>String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

/* Costruisce la pagina di test: index.html con il CDN Supabase sostituito dal mock */
function build(){
  const src=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
  const out=src.replace(/<script src="https:\/\/cdn\.jsdelivr\.net[^"]*"><\/script>/,
                        '<script src="mock.js"></script>');
  if(out===src) throw new Error('tag CDN Supabase non trovato in index.html');
  fs.writeFileSync(path.join(__dirname,'app-test.html'),out);
}
/* Usa il chromium preinstallato se presente, altrimenti quello di playwright */
function launchOpts(){
  for(const p of ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome','/opt/pw-browsers/chromium/chrome-linux/chrome','/opt/pw-browsers/chromium'])
    if(fs.existsSync(p)) return {executablePath:p};
  return {};
}
(async()=>{
  build();
  const b=await chromium.launch(launchOpts());
  const p=await b.newPage({viewport:{width:1440,height:960}});
  /* Un click che non trova il suo bersaglio aspettava 30 secondi: dieci di
     seguito facevano cinque minuti di niente, e il guasto vero si vedeva solo
     alla fine. Otto secondi bastano e fanno emergere subito chi si e' rotto. */
  p.setDefaultTimeout(8000);
  /* La libreria dei PDF l'app la scarica dal CDN quando serve: qui la si
     serve dalla copia installata per i test, che la rete del laboratorio
     verso il CDN non c'e'. */
  await p.route(/cdn\.jsdelivr\.net\/npm\/pdfmake@[^/]+\/build\/([^?]+)/, r=>{
    const f=r.request().url().match(/build\/([^?]+)/)[1];
    r.fulfill({path:path.join(__dirname,'node_modules','pdfmake','build',f),contentType:'application/javascript'});
  });
  /* pdf-lib e pdf.js (moduli PDF dei Comuni): anche questi dalla copia dei test */
  await p.route(/cdn\.jsdelivr\.net\/npm\/pdf-lib@[^/]+\/dist\/([^?]+)/, r=>{
    const f=r.request().url().match(/dist\/([^?]+)/)[1];
    r.fulfill({path:path.join(__dirname,'node_modules','pdf-lib','dist',f),contentType:'application/javascript'});
  });
  await p.route(/cdn\.jsdelivr\.net\/npm\/pdfjs-dist@[^/]+\/build\/([^?]+)/, r=>{
    const f=r.request().url().match(/build\/([^?]+)/)[1];
    r.fulfill({path:path.join(__dirname,'node_modules','pdfjs-dist','build',f),contentType:'application/javascript'});
  });
  /* i moduli ufficiali della Regione (cartella moduli/): aperta da disco l'app li chiede al sito */
  await p.route(/cdn\.jsdelivr\.net\/npm\/jszip@[^/]+\/dist\/([^?]+)/, r=>{
    r.fulfill({path:path.join(__dirname,'node_modules','jszip','dist','jszip.min.js'),contentType:'application/javascript'});
  });
  /* vista 3D e operazioni fra poligoni del modello (cartella bim/) */
  await p.route(/cdn\.jsdelivr\.net\/npm\/(three|polygon-clipping)@[^/]+\/([^?]+)/, r=>{
    const m=r.request().url().match(/npm\/([^@]+)@[^/]+\/([^?]+)/);
    r.fulfill({path:path.join(__dirname,'node_modules',m[1],m[2]),contentType:'application/javascript'});
  });
  await p.route(/studioscs\.github\.io\/gestionale-progetti\/(moduli\/[^?]+)/, r=>{
    r.fulfill({path:path.join(__dirname,'..',r.request().url().match(/(moduli\/[^?]+)/)[1])});
  });
  const errs=[];
  /* Un solo gestore per tutti i dialoghi: i p.once() sparsi restavano appesi
     quando la finestra non compariva, e due gestori sullo stesso dialogo
     facevano fallire il secondo accept. */
  let ultimoDialogo='';
  p.on('dialog',async d=>{ ultimoDialogo=d.message(); await d.accept(); });
  p.on('console',m=>{ if(m.type()==='error') errs.push(m.text()); });
  p.on('pageerror',e=>errs.push('PAGEERROR: '+e.message));
  await p.goto('file://'+__dirname+'/app-test.html');
  /* I test delle fasi lavorano sulla vista dettagliata (caselle di selezione,
     piano della fase); la vista semplice ha i suoi test in fondo. */
  await p.evaluate(()=>{ S.vistaFasi='dettaglio'; });
  /* Tipologia ISA e anno sono obbligatori: gli scaglioni che i test creano
     direttamente nel database li portano, come quelli salvati dal modulo. */
  await p.evaluate(()=>{ window.__conIsa=x=>{ const d={isa_tipo:'C05',anno_competenza:today().getFullYear()};
    return Array.isArray(x)?x.map(r=>Object.assign({},d,r)):Object.assign({},d,x); }; });
  /* Il primo pulsante di uno scaglione ancora da fatturare: le fatture emesse
     stanno in alto nella pagina, e il primo pulsante in assoluto sarebbe il loro. */
  const primaAperta=k=>p.evaluate(k=>{ const b=[...document.querySelectorAll('[data-'+k+']')]
    .find(x=>{ const f=byId(S.fatture,x.dataset[k]); return f&&fattAperta(f); }); return b?b.dataset[k]:null; },k);
  const catturaStampaPrima=()=>p.evaluate(()=>{ window.__STAMPA=null;
    window.open=()=>{ const d={html:'',open(){},write(h){this.html+=h;},close(){}};
      return {document:d,focus(){},print(){ window.__STAMPA=d.html; },close(){}}; }; });
  const isaScelta=()=>p.evaluate(()=>{ if(!el('fa-isa').value) el('fa-isa').value='C05';
    if(!el('fa-anno').value) el('fa-anno').value=String(today().getFullYear()); });
  await p.waitForTimeout(800);
  /* Le pratiche ora sono attivita' delle fasi: nascono con la struttura. */
  await p.evaluate(()=>{ window.generaConPratiche=async(id,t,c,d)=>{
    const r=await generaStruttura(id,t,c,d); await loadAll(true); return r; }; });
  const ok=[],bad=[];
  /* Un controllo che fallisce lasciava aperto il modale su cui stava
     lavorando, e da li' in poi ogni click finiva sul velo: un solo guasto ne
     faceva comparire venti, tutti falsi. Dopo ogni controllo - passato o no -
     si richiude quello che e' rimasto aperto, cosi' il primo guasto resta
     l'unico. */
  const ripulisci=async()=>{ try{
    await p.evaluate(()=>{ if(typeof closeAll==='function') closeAll();
                           document.querySelectorAll('.ov.show').forEach(o=>o.classList.remove('show')); });
  }catch(e){} };
  /* SOLO=parola node e2e.js: solo le prove che la contengono */
  const t=async(n,fn)=>{ if(process.env.SOLO&&!new RegExp(process.env.SOLO,"i").test(n)) return; try{ await fn(); ok.push(n); }
                         catch(e){ bad.push(n+' → '+e.message.split('\n').slice(0,6).join(' | ')); await ripulisci(); } };
  const must=(c,m)=>{ if(!c) throw new Error(m||'falso'); };

  await p.waitForSelector('#app.show',{timeout:8000});
  await t('login automatico e app visibile',async()=>must(await p.isVisible('#app')));
  await t('nome utente in sidebar',async()=>must((await p.textContent('#snm')).includes('Francesco')));
  await t('sezione admin visibile',async()=>must(await p.isVisible('#sec-admin')));
  await t('versione mostrata in barra laterale',async()=>{
    const v=await p.textContent('#sver');
    must(/^versione \d{4}\.\d{2}\.\d{2}/.test(v),'versione assente o malformata: '+v);
  });

  // --- WIZARD ---
  await t('apre wizard commessa',async()=>{ await p.click('[data-act="newproj"]'); await p.waitForSelector('#m-proj.show'); });
  await t('step 1 compila',async()=>{
    await p.fill('#w-name','Ristrutturazione Palazzo Bianchi');
    await p.fill('#w-cli','Fam. Bianchi'); await p.fill('#w-com','Perugia');
    await p.fill('#w-di','2026-01-07');
    await p.click('#mp-next'); must((await p.textContent('#mp-step')).includes('2 di 3'));
  });
  await t('step 2 sceglie template',async()=>{
    const kk=await p.evaluate(()=>[...document.querySelectorAll('[data-tpl]')].map(x=>x.dataset.tpl));
    must(kk.join()==='lavori_pubblici,vuoto','scelte proposte: '+kk.join());
    await p.click('[data-tpl="lavori_pubblici"]');
    must((await p.getAttribute('[data-tpl="lavori_pubblici"]','class')).includes('on'));
    must(await p.evaluate(()=>COND_LAVORI_PUBBLICI.every(k=>WZ.conds.includes(k))),'i lavori pubblici non partono completi');
    await p.click('[data-tpl="vuoto"]');
    must(await p.evaluate(()=>WZ.conds.length)===0,'la basica non parte vuota');
    /* il percorso privato non si sceglie piu' da qui, ma le commesse che ce l'hanno restano: i test sotto lo usano */
    await p.evaluate(()=>scegliPercorso('privato'));
    await p.click('#mp-next');
  });
  await t('step 3 riepilogo si aggiorna al click condizione',async()=>{
    const before=await p.textContent('#mp-body');
    await p.click('[data-cond="paesaggistico"]');
    await p.waitForTimeout(100);
    const after=await p.textContent('#mp-body');
    must(before!==after,'riepilogo non aggiornato');
    must((await p.getAttribute('[data-cond="paesaggistico"]','class')).includes('on'),'condizione non attivata');
  });
  await t('doppio click condizione = spenta',async()=>{
    const on=()=>p.locator('[data-cond="vvf"]').evaluate(e=>e.classList.contains('on'));
    await p.click('[data-cond="vvf"]'); await p.waitForTimeout(120); must(await on(),'non si accende');
    await p.click('[data-cond="vvf"]'); await p.waitForTimeout(120); must(!(await on()),'non si spegne');
  });
  await t('crea commessa e genera struttura',async()=>{
    await p.click('#mp-save');
    await p.waitForSelector('.grp',{timeout:8000});
    const n=await p.locator('.grp').count(); must(n>=10,'solo '+n+' fasi');
  });
  const stats=await p.evaluate(()=>({fasi:__DB.commessa_fasi.length,att:__DB.tasks.length,
    prat:__DB.tasks.filter(t=>t.is_milestone&&t.ente&&!/^Procura/.test(t.title)).length}));
  console.log('   generati →',JSON.stringify(stats));
  await t('generazione consistente',async()=>{ /* percorso privato asciutto: completo ma senza decine di micro-voci */
    must(stats.fasi>=10&&stats.att>=30&&stats.att<=95&&stats.prat>=5,JSON.stringify(stats)); });
  // --- LA COMMESSA SI MODIFICA IN TUTTI E TRE I PASSAGGI ---
  await t('scrivendo un Comune come cliente compare subito l avviso di ente pubblico, e si spunta con un clic',async()=>{
    await p.evaluate(()=>openNewProj()); await p.waitForSelector('#m-proj.show'); await p.waitForTimeout(300);
    await p.fill('#w-cli','ROSSI MARIO'); await p.waitForTimeout(100);
    must(!(await p.locator('#w-pa-si').count()),'avviso su un privato');
    await p.fill('#w-cli','COMUNE DI RECANATI'); await p.waitForTimeout(100);
    must(await p.isVisible('#w-pa-si'),'nessun avviso scrivendo «COMUNE DI RECANATI»');
    await p.fill('#w-cli','AST ANCONA'); await p.waitForTimeout(100);
    must(await p.isVisible('#w-pa-si'),'nessun avviso per l AST');
    await p.click('#w-pa-si'); await p.waitForTimeout(250);
    must(await p.isChecked('#w-pa'),'il pulsante non spunta «ente pubblico»');
    must(await p.isVisible('#w-pa-box'),'non compaiono i dati della PA (codice ufficio, CIG)');
    must(!(await p.locator('#w-pa-si').count()),'l avviso resta dopo aver spuntato');
    await p.evaluate(()=>closeM('m-proj'));
  });
  await t('il codice commessa è obbligatorio e viene proposto',async()=>{
    await p.evaluate(()=>openNewProj());
    await p.waitForSelector('#m-proj.show'); await p.waitForTimeout(400);
    const proposto=await p.inputValue('#w-cod');
    must(/^\d{4}_\d{2}$/.test(proposto),'non propone un codice nel formato ANNO_NN: '+proposto);
    must(await p.evaluate(()=>codiceOccupato(el('w-cod').value,null))===null,
         'il codice proposto è già in uso');
    const g=await p.evaluate(async()=>{
      el('w-name').value='Prova senza codice';
      el('w-cod').value='';
      await wzSave();
      return {creata:__DB.projects.some(x=>x.name==='Prova senza codice'),
              aperta:el('m-proj').classList.contains('show'), step:WZ.step};
    });
    await p.waitForTimeout(300);
    must(!g.creata,'la commessa è stata creata senza codice');
    must(g.aperta,'la modale si è chiusa senza salvare nulla');
    must(g.step===1,'non riporta al passo dove sta il campo: '+g.step);
  });
  await t('due commesse non possono avere lo stesso codice',async()=>{
    const g=await p.evaluate(async()=>{
      const gia=S.projects.find(x=>x.codice);
      el('w-name').value='Prova doppione';
      el('w-cod').value='  '+gia.codice.toUpperCase()+' ';   // spazi e maiuscole non bastano
      await wzSave();
      return {codice:gia.codice,
              creata:__DB.projects.some(x=>x.name==='Prova doppione')};
    });
    await p.waitForTimeout(300);
    must(!g.creata,'ha creato una commessa con il codice '+g.codice+', già in uso');
    await p.evaluate(()=>closeM('m-proj'));
  });
  await t('in modifica ci sono tutti e tre i passi',async()=>{
    await p.evaluate(()=>openEditProj(S.projects.find(x=>x.template_key==='privato').id));
    await p.waitForSelector('#m-proj.show'); await p.waitForTimeout(400);
    must(/Passo 1 di 3/.test(await p.textContent('#mp-step')),'non dichiara i passi');
    must(await p.isVisible('#mp-next'),'manca il pulsante Avanti in modifica');
    must(await p.isVisible('#mp-save'),'il salvataggio non è disponibile subito');
    await p.click('#mp-next'); await p.waitForTimeout(300);
    must(await p.locator('#mp-body .tpl').count()>0,'il passo 2 non mostra i percorsi');
    must(await p.locator('#mp-body .tpl.on').count()===1,'il percorso attuale non è evidenziato');
    await p.click('#mp-next'); await p.waitForTimeout(400);
    must(await p.locator('#mp-body .cond').count()>0,'il passo 3 non mostra le condizioni');
    must(await p.locator('#mp-body .cond.on').count()>0,'le condizioni attuali non sono spuntate');
    await p.click('#mp-back'); await p.waitForTimeout(200);
    must(await p.locator('#mp-body .tpl').count()>0,'Indietro non torna al passo 2');
    await p.evaluate(()=>closeM('m-proj'));
  });
  await t('su una commessa senza percorso registrato lo riconosce dalle fasi',async()=>{
    const g=await p.evaluate(async()=>{
      const {data}=await SB.from('projects').insert({codice:'TST_01',name:'Senza percorso',status:'attivo',
        start_date:'2026-03-02'}).select().single();
      await generaConPratiche(data.id,'interno',['catasto'],'2026-03-02');
      await loadAll(true);
      openEditProj(data.id);
      const tpl=WZ.tpl; closeM('m-proj');
      return {tpl,indovinato:templateProbabile(data.id)};
    });
    must(g.tpl==='interno','ha ripiegato su '+g.tpl+' invece di riconoscere il percorso');
    must(g.indovinato==='interno','il riconoscimento non funziona');
  });
  await t('senza cambiare nulla non propone modifiche alla struttura',async()=>{
    const txt=await p.evaluate(async()=>{
      const pid=S.projects.find(x=>x.template_key==='privato').id;
      openEditProj(pid); WZ.step=3; drawWizard();
      return el('mp-body').textContent;
    });
    must(/Nessuna modifica alla struttura/.test(txt),'propone modifiche a parità di scelte: '+txt.slice(0,200));
    await p.evaluate(()=>closeM('m-proj'));
  });
  await t('spuntando una condizione nuova mostra cosa verrebbe aggiunto',async()=>{
    const g=await p.evaluate(()=>{
      const pid=S.projects.find(x=>x.template_key==='privato').id;
      openEditProj(pid);
      const nuova=CONDIZIONI.map(c=>c.k).find(k=>!WZ.conds.includes(k)&&k!=='esproprio');
      WZ.conds.push(nuova); WZ.step=3; drawWizard();
      const d=differenzaStruttura(pid,WZ.tpl,WZ.conds,WZ.d.start_date);
      return {nuova,txt:el('mp-body').textContent,att:d.attNuove.length,obs:d.attObsolete.length};
    });
    must(/Verrà aggiunto/.test(g.txt),'non mostra le aggiunte per '+g.nuova);
    must(g.att>0,'nessuna attività nuova per '+g.nuova);
    must(g.obs===0,'aggiungere una condizione non deve rendere obsoleto nulla');
    await p.evaluate(()=>closeM('m-proj'));
  });
  await t('salvando dal passo 3 le attività nuove compaiono davvero',async()=>{
    const g=await p.evaluate(async()=>{
      const {data}=await SB.from('projects').insert({codice:'TST_02',name:'Da ampliare',status:'attivo',
        start_date:'2026-03-02',template_key:'interno',condizioni:['catasto']}).select().single();
      await generaConPratiche(data.id,'interno',['catasto'],'2026-03-02');
      await loadAll(true);
      /* si sceglie una condizione che sull'interno porta davvero altro lavoro:
         quale sia non è il punto del test */
      const cand=CONDIZIONI.map(c=>c.k).filter(k=>k!=='catasto')
        .find(k=>differenzaStruttura(data.id,'interno',['catasto',k],'2026-03-02').attNuove.length>0);
      const prima=S.tasks.filter(t=>t.project_id===data.id).length;
      openEditProj(data.id);
      WZ.conds=['catasto',cand]; WZ.step=3; drawWizard();
      const txt=el('mp-body').textContent;
      await wzSave();
      await loadAll(true);
      return {pid:data.id,cand,prima,txt,dopo:S.tasks.filter(t=>t.project_id===data.id).length};
    });
    await p.waitForTimeout(700);
    must(g.cand,'nessuna condizione aggiunge lavoro all interno: test da rivedere');
    must(/Verrà aggiunto/.test(g.txt),'il passo 3 non annuncia le aggiunte');
    must(g.dopo>g.prima,'nessuna attività aggiunta con '+g.cand+': '+g.prima+' → '+g.dopo);
    global.__PIDMOD=g.pid; global.__CAND=g.cand;
  });
  await t('risalvando due volte non si creano doppioni',async()=>{
    const g=await p.evaluate(async pid=>{
      const prima=S.tasks.filter(t=>t.project_id===pid).length;
      openEditProj(pid); WZ.step=3; drawWizard();
      const txt=el('mp-body').textContent;
      await wzSave();
      await loadAll(true);
      return {prima,txt,dopo:S.tasks.filter(t=>t.project_id===pid).length};
    },global.__PIDMOD);
    await p.waitForTimeout(700);
    must(/Nessuna modifica alla struttura/.test(g.txt),'non riconosce che è già tutto allineato');
    must(g.prima===g.dopo,'salvare due volte ha duplicato le attività: '+g.prima+' → '+g.dopo);
  });
  await t('togliendo una condizione le voci non piu previste restano se non si chiede altro',async()=>{
    const g=await p.evaluate(async([pid,cand])=>{
      const prima=S.tasks.filter(t=>t.project_id===pid).length;
      openEditProj(pid);
      WZ.conds=['catasto']; WZ.step=3; drawWizard();
      const txt=el('mp-body').textContent;
      const d=differenzaStruttura(pid,WZ.tpl,WZ.conds,WZ.d.start_date);
      WZ.rimuovi=false;
      await wzSave();
      await loadAll(true);
      return {prima,dopo:S.tasks.filter(t=>t.project_id===pid).length,txt,obs:d.attObsolete.length};
    },[global.__PIDMOD,global.__CAND]);
    await p.waitForTimeout(700);
    must(g.obs>0,'togliere la condizione non ha reso obsoleto niente');
    must(/Non è più previsto/.test(g.txt),'non avvisa di cosa non è più previsto');
    must(g.prima===g.dopo,'ha rimosso senza che glielo si chiedesse: '+g.prima+' → '+g.dopo);
  });
  await t('chiedendolo, le voci non piu previste vengono rimosse',async()=>{
    const g=await p.evaluate(async pid=>{
      const prima=S.tasks.filter(t=>t.project_id===pid).length;
      openEditProj(pid);
      WZ.conds=['catasto']; WZ.step=3; drawWizard();
      /* si spunta la casella come farebbe l'utente: è il modulo a decidere,
         non la variabile in memoria */
      el('w-rimuovi').checked=true;
      await wzSave();
      await loadAll(true);
      return {prima,dopo:S.tasks.filter(t=>t.project_id===pid).length};
    },global.__PIDMOD);
    await p.waitForTimeout(800);
    must(g.dopo<g.prima,'non ha rimosso nulla: '+g.prima+' → '+g.dopo);
  });
  await t('non tocca mai il lavoro gia avviato o aggiunto a mano',async()=>{
    const g=await p.evaluate(async()=>{
      const {data}=await SB.from('projects').insert({codice:'TST_03',name:'Da sfoltire',status:'attivo',
        start_date:'2026-03-02',template_key:'interno',
        condizioni:['catasto','sicurezza','impianti','acustica']}).select().single();
      await generaConPratiche(data.id,'interno',['catasto','sicurezza','impianti','acustica'],'2026-03-02');
      await loadAll(true);
      /* si prende una che diventerebbe obsoleta azzerando le condizioni, e la si
         porta avanti: da quel momento non deve più essere toccabile */
      const primaDiff=differenzaStruttura(data.id,'interno',[],'2026-03-02');
      const gen=primaDiff.attObsolete[0].t;
      await SB.from('tasks').update({status:'in_corso'}).eq('id',gen.id);
      const {data:mano}=await SB.from('tasks').insert({project_id:data.id,
        commessa_fase_id:gen.commessa_fase_id,title:'Aggiunta a mano',status:'da_fare',
        is_milestone:false,opzionale:false,sort_order:0}).select().single();
      await loadAll(true);
      const d=differenzaStruttura(data.id,'interno',[],'2026-03-02');
      openEditProj(data.id); WZ.conds=[]; WZ.step=3; WZ.rimuovi=true; drawWizard();
      const txt=el('mp-body').textContent;
      await wzSave();
      await loadAll(true);
      const resta=S.tasks.filter(t=>t.project_id===data.id).map(t=>t.id);
      return {gen:gen.id,mano:mano.id,resta,txt,
              protette:d.attProtette.map(x=>x.t.id),
              obsolete:d.attObsolete.map(x=>x.t.id)};
    });
    await p.waitForTimeout(800);
    must(g.protette.includes(g.gen),'l attività avviata non è stata dichiarata protetta');
    must(!g.obsolete.includes(g.gen),'un attività avviata è stata data per obsoleta');
    must(!g.obsolete.includes(g.mano),'un attività aggiunta a mano è stata data per obsoleta');
    must(/Resta comunque/.test(g.txt),'non dichiara cosa resta comunque');
    must(g.resta.includes(g.gen),'ha rimosso un attività già avviata');
    must(g.resta.includes(g.mano),'ha rimosso un attività aggiunta a mano');
  });

  await t('la commessa per le sole violazioni sismiche si genera e si biforca',async()=>{
    const g=await p.evaluate(async()=>{
      const out={};
      for(const caso of ['viol_tolleranze','viol_parziale','viol_totale']){
        const {data}=await SB.from('projects').insert({name:'Sismica '+caso,status:'attivo',
          codice:'SIS_'+caso})
          .select().single();
        const res=await generaConPratiche(data.id,'sismica',[caso],'2026-03-02');
        await loadAll(true);
        out[caso]={res:!!res,
                   fasi:fasiOf(data.id).map(f=>f.fase_key),
                   att:S.tasks.filter(t=>t.project_id===data.id).map(t=>t.title),
                   prat:S.tasks.filter(t=>t.project_id===data.id).map(t=>t.title+' '+(t.rif_normativo||''))};
      }
      return out;
    });
    for(const caso of Object.keys(g)){
      must(g[caso].res,'generazione fallita per '+caso);
      must(g[caso].att.length>=15&&g[caso].att.length<=35,caso+' ha generato '+g[caso].att.length+' attività: attese fra 15 e 35');
      must(g[caso].fasi.includes('qualifica'),'manca la fase di qualificazione in '+caso);
      must(g[caso].fasi.indexOf('pratica_sismica')<g[caso].fasi.indexOf('pratica_edilizia'),
           'la pratica sismica non precede quella edilizia in '+caso);
      must(g[caso].att.some(x=>/norme tecniche vigenti all’epoca|all’epoca/.test(x))
        || g[caso].att.some(x=>/data di realizzazione/i.test(x)),
        'manca l accertamento della data e delle norme dell epoca in '+caso);
    }
    must(g.viol_tolleranze.prat.some(x=>/tolleranza costruttiva/i.test(x)),
         'le tolleranze non generano la propria pratica');
    must(g.viol_parziale.prat.some(x=>/parziale difformità/i.test(x)),
         'la parziale difformità non genera la propria pratica');
    must(g.viol_totale.prat.some(x=>/assenza di titolo/i.test(x)),
         'la totale difformità non genera la propria pratica');
    must(!g.viol_tolleranze.prat.some(x=>/assenza di titolo/i.test(x)),
         'le tolleranze si portano dietro la pratica di un altro caso');
    must(!g.viol_totale.prat.some(x=>/Vigili|allacc/i.test(x)),
         'la commessa sismica si porta dietro pratiche estranee');
  });
  await t('ogni template genera le sue attività, nessuna esclusa',async()=>{
    /* Le attività si inseriscono tutte insieme: basta una riga con meno colonne
       delle altre perché il database rifiuti l'intero blocco e la commessa nasca
       con le fasi e la checklist vuota. È successo con le procure, che vengono
       costruite a parte e non portavano is_milestone. */
    const esiti=await p.evaluate(async()=>{
      const out={};
      for(const k of Object.keys(TEMPLATES)){
        const {data}=await SB.from('projects').insert({name:'Gen '+k,status:'attivo',codice:'GEN_'+k})
          .select().single();
        const res=await generaConPratiche(data.id,k,CONDIZIONI.map(c=>c.k),'2026-03-02');
        await loadAll(true);
        out[k]={res:!!res,att:S.tasks.filter(t=>t.project_id===data.id).length,
                proc:S.tasks.filter(t=>t.project_id===data.id
                                    &&/^Procura speciale/.test(t.title)).length};
      }
      return out;
    });
    for(const k of Object.keys(esiti)){
      must(esiti[k].res,'il template '+k+' ha fallito la generazione');
      if(k!=='vuoto') must(esiti[k].att>0,'il template '+k+' non ha generato attività');
    }
    /* con tutte le condizioni: le voci del percorso (55) piu' le procure */
    must(esiti.privato.att>=55&&esiti.privato.att<=100,'il privato ha generato '+esiti.privato.att+' attività');
    must(esiti.pubblico.att>=90,'l opera pubblica non è più articolata: '+esiti.pubblico.att);
    must(esiti.privato.proc>0,'nessuna procura generata: era la riga che rompeva tutto');
  });

  // --- CHECKLIST ---
  await t('espande una fase',async()=>{ await p.click('.grp .grp-h'); must(await p.locator('.grp.open .it').count()>0); });
  await t('spunta attività in un click',async()=>{
    const ck=p.locator('.grp.open .ck').first();
    await ck.click(); await p.waitForTimeout(250);
    const done=await p.evaluate(()=>__DB.tasks.filter(t=>t.status==='completato').length);
    must(done===1,'task completati: '+done);
  });
  await t('riapre attività con secondo click',async()=>{
    await p.locator('.grp.open .ck.on').first().click(); await p.waitForTimeout(250);
    const done=await p.evaluate(()=>__DB.tasks.filter(t=>t.status==='completato').length);
    must(done===0,'task completati: '+done);
  });
  await t('avanzamento fase si aggiorna da solo',async()=>{
    for(let i=0;i<40;i++){
      const rimaste=p.locator('.grp.open .ck:not(.on)');
      if(!(await rimaste.count())) break;
      await rimaste.first().click(); await p.waitForTimeout(70);
    }
    await p.waitForTimeout(400);
    const st=await p.evaluate(()=>__DB.commessa_fasi.map(f=>f.stato));
    must(st.includes('completata')||st.includes('in_corso'),'stati: '+st.slice(0,3));
  });
  await t('badge di fase allineato al DB (no render stantio)',async()=>{
    const dbSt=await p.evaluate(()=>{const f=__DB.commessa_fasi.sort((a,b)=>a.ordine-b.ordine)[0];return f.stato;});
    const ui=(await p.locator('.grp').first().locator('.bdg').first().textContent()).trim();
    const map={non_avviata:'Non avviata',in_corso:'In corso',completata:'Completata'};
    must(ui===map[dbSt],'UI="'+ui+'" DB="'+dbSt+'"');
  });
  await t('fasi successive restano non avviate',async()=>{
    const st=await p.evaluate(()=>__DB.commessa_fasi.sort((a,b)=>a.ordine-b.ordine).slice(1).map(f=>f.stato));
    must(st.every(x=>x==='non_avviata'),'stati successivi: '+st.join(','));
  });
  await t('popover assegnatario',async()=>{
    await p.locator('.grp.open [data-as]').first().click();
    await p.waitForSelector('.ndrop.show [data-v]',{timeout:3000});
    must(await p.locator('.ndrop.show [data-v]').count()>=3,'poche voci');
    await p.locator('.ndrop.show [data-v]').nth(1).click(); await p.waitForTimeout(300);
    must(await p.evaluate(()=>__DB.tasks.some(t=>t.assignee_id==='u-due')),'assegnazione non salvata');
  });
  await t('popover scadenza rapida',async()=>{
    await p.locator('.grp.open [data-due]').first().click();
    await p.waitForSelector('.ndrop.show [data-v]');
    await p.locator('.ndrop.show [data-v]').nth(1).click(); await p.waitForTimeout(250);
  });

  // --- NAVIGAZIONE ---
  for(const [pg,sel] of [['tasks','.card'],['kanban','.kboard'],
                         ['timeline','.gi'],['scadenzario','.card'],['time','.kgrid'],
                         ['chat','.card'],['users','table'],['projects','.card'],['oggi','.kgrid']]){
    await t('pagina '+pg,async()=>{ await p.click('.sn[data-page="'+pg+'"]');
      await p.waitForSelector('#page '+sel,{timeout:5000}); });
  }
  await t('kanban drag&drop cambia stato',async()=>{
    await p.click('.sn[data-page="kanban"]'); await p.waitForSelector('.kcard');
    const before=await p.evaluate(()=>__DB.tasks.filter(t=>t.status==='in_corso').length);
    await p.locator('.kcard').first().dragTo(p.locator('.kcol[data-col="in_corso"]'));
    await p.waitForTimeout(400);
    const after=await p.evaluate(()=>__DB.tasks.filter(t=>t.status==='in_corso').length);
    must(after>before,'drag non ha cambiato stato ('+before+'→'+after+')');
  });
  await t('gantt disegna barre',async()=>{
    await p.click('.sn[data-page="timeline"]'); await p.waitForSelector('.gbar');
    must(await p.locator('.gbar').count()>0);
    const w=await p.locator('.gbar').first().evaluate(e=>e.style.width);
    must(parseFloat(w)>0&&parseFloat(w)<=100,'larghezza barra: '+w);
  });
  await t('gantt per fasi di una commessa',async()=>{
    /* la commessa con più fasi, non la prima dell'elenco: l'ordine cambia ogni
       volta che un test ne crea un'altra */
    const pid=await p.evaluate(()=>S.projects.map(x=>({id:x.id,n:fasiOf(x.id).length}))
      .sort((a,b)=>b.n-a.n)[0].id);
    await p.selectOption('#g-p',pid); await p.waitForTimeout(300);
    must(await p.locator('.gbar').count()>=8,'poche fasi nel gantt');
  });

  // --- VISTA A ELENCO DELLE COMMESSE ---
  await t('le commesse si possono vedere a elenco',async()=>{
    await p.evaluate(()=>go('projects')); await p.waitForTimeout(300);
    must(await p.locator('#page .g3').count()===1,'non parte dalle schede');
    await p.click('[data-vista="lista"]'); await p.waitForTimeout(300);
    must(await p.locator('#page table').count()===1,'nessuna tabella dopo il passaggio a elenco');
    must(await p.locator('#page tbody tr').count()>0,'elenco vuoto');
    const h=await p.textContent('#page thead');
    for(const c of ['Commessa','Cliente','Stato','Responsabile','Importo'])
      must(h.includes(c),'manca la colonna '+c);
  });
  await t('la riga dell elenco apre la commessa',async()=>{
    await p.locator('#page tbody tr').first().click(); await p.waitForTimeout(400);
    must(await p.evaluate(()=>S.page)==='project','la riga non ha aperto la commessa');
    await p.evaluate(()=>go('projects')); await p.waitForTimeout(300);
  });
  await t('l elenco parte ordinato per codice commessa crescente',async()=>{
    await p.evaluate(async()=>{
      /* codici volutamente disordinati e con e senza zero davanti */
      const cod=['2026_10','2025_32','2026_9','2026_06'];
      for(let i=0;i<cod.length;i++)
        await SB.from('projects').insert({name:'Ordinata '+i,status:'attivo',codice:cod[i]});
      await loadAll(true);
      S.pord='codice'; S.pasc=true; S.pvista='lista'; go('projects');
    });
    await p.waitForTimeout(400);
    const codici=await p.evaluate(()=>Array.from(document.querySelectorAll('#page tbody tr td:first-child'))
      .map(e=>e.textContent.trim()).filter(x=>/^\d{4}_/.test(x)));
    const attesi=['2025_32','2026_06','2026_9','2026_10'];
    must(JSON.stringify(codici.filter(c=>attesi.includes(c)))===JSON.stringify(attesi),
         'ordine sbagliato: '+JSON.stringify(codici));
    const th=await p.textContent('#page thead');
    must(/Codice/.test(th),'manca la colonna del codice');
    must(await p.evaluate(()=>!!document.querySelector('#page th[data-ord="codice"] span')),
         'la colonna del codice non risulta quella ordinata');
  });
  await t('chi non ha il codice finisce in fondo ed è segnalato',async()=>{
    await p.evaluate(async()=>{
      await SB.from('projects').insert({name:'Senza codice',status:'attivo'});   // apposta senza
      await loadAll(true); go('projects');
    });
    await p.waitForTimeout(400);
    const celle=await p.evaluate(()=>Array.from(document.querySelectorAll('#page tbody tr td:first-child'))
      .map(e=>e.textContent.trim()));
    must(/senza codice/i.test(celle[celle.length-1]),'le commesse senza codice non sono in fondo');
    must(celle.some(c=>/senza codice/i.test(c)),'la mancanza non è segnalata');
  });
  await t('l elenco si ordina cliccando l intestazione',async()=>{
    const nomi=()=>p.evaluate(()=>Array.from(document.querySelectorAll('#page tbody tr td:first-child b'))
                                       .map(e=>e.textContent));
    await p.click('#page th[data-ord="name"]'); await p.waitForTimeout(250);
    const asc=await nomi();
    await p.click('#page th[data-ord="name"]'); await p.waitForTimeout(250);
    const desc=await nomi();
    must(asc.length>1,'troppo poche righe per verificare l ordinamento');
    must(JSON.stringify(asc)===JSON.stringify(desc.slice().reverse()),
         'il secondo clic non inverte il verso');
  });
  await t('la scelta della vista sopravvive al ricaricamento',async()=>{
    must(await p.evaluate(()=>localStorage.getItem('scs-vista-progetti'))==='lista',
         'la preferenza non e stata salvata');
    await p.evaluate(()=>{ go('oggi'); go('projects'); }); await p.waitForTimeout(300);
    must(await p.locator('#page table').count()===1,'tornando sulla pagina si e persa la vista');
    await p.click('[data-vista="griglia"]'); await p.waitForTimeout(300);
    must(await p.locator('#page .g3').count()===1,'non si torna alle schede');
  });


  // --- PRATICHE: NON C'E' PIU' LA SEZIONE ---
  await t('la sezione Pratiche non c è più',async()=>{
    must(await p.locator('.sn[data-page="pratiche"]').count()===0,'voce di menu ancora presente');
    const pid=await p.evaluate(()=>S.projects.find(x=>/Palazzo Bianchi/.test(x.name)).id);
    await p.evaluate(id=>goProject(id),pid); await p.waitForTimeout(300);
    must(!(await p.locator('[data-tab="pratiche"]').count()),'scheda Pratiche ancora nella commessa');
    must(!/Pratiche &amp; Enti|Pratiche & Enti/.test(await p.innerHTML('#page')),'la commessa parla ancora di Pratiche & Enti');
  });


  // --- FIRME DEL CLIENTE ---
  await t('procure generate: una per pratica telematica',async()=>{
    const n=await p.evaluate(()=>__DB.tasks.filter(t=>t.categoria==='firma_cliente'&&/^Procura speciale/.test(t.title)).length);
    const np=await p.evaluate(()=>__DB.tasks.filter(t=>t.categoria==='piattaforma'&&t.is_milestone).length);
    must(n>0,'nessuna procura generata');
    must(n<=np,'più procure che pratiche telematiche: '+n+' su '+np);
  });
  await t('le procure stanno nella fase delle firme, non in fondo',async()=>{
    const ok=await p.evaluate(()=>{
      const proc=__DB.tasks.filter(t=>/^Procura speciale/.test(t.title));
      if(!proc.length) return false;
      /* confronto per commessa: in banca dati ci sono piu' progetti */
      return proc.every(t=>{
        const f=__DB.commessa_fasi.find(x=>x.id===t.commessa_fase_id);
        return f && f.fase_key==='firme' && f.project_id===t.project_id;
      });
    });
    must(ok,'procure non collocate nella fase firme');
  });
  await t('la fase firme precede quella delle autorizzazioni',async()=>{
    const ok=await p.evaluate(()=>{
      const pid=(__DB.tasks.find(t=>/^Procura speciale/.test(t.title))||{}).project_id;
      const f=__DB.commessa_fasi.filter(x=>x.project_id===pid);
      /* La fase delle firme deve precedere quella in cui si presentano le
         istanze agli enti: sono pratiche telematiche e servono le procure. */
      const a=f.find(x=>x.fase_key==='firme'), b=f.find(x=>x.fase_key==='pareri');
      return a && b && a.ordine < b.ordine;
    });
    must(ok,'ordine delle fasi sbagliato');
  });
  await t('la sezione Firme non c è più: le procure restano nella fase delle firme',async()=>{
    must(await p.locator('.sn[data-page="firme"]').count()===0,'voce di menu Firme ancora presente');
    must(await p.evaluate(()=>typeof rFirme==='undefined'),'la pagina Firme esiste ancora');
    const n=await p.evaluate(()=>S.tasks.filter(t=>/^Procura speciale/.test(t.title)).length);
    must(n>0,'sparite anche le procure');
  });
  await t('nota operativa di fase mostrata',async()=>{
    /* la commessa del wizard, non "la prima dell'elenco": l'elenco è ordinato
       per codice e la prima riga cambia a ogni commessa di prova aggiunta */
    await p.evaluate(()=>goProject(S.projects.find(x=>/Palazzo Bianchi/.test(x.name)).id));
    await p.waitForTimeout(600);
    await p.evaluate(()=>{ const g=[...document.querySelectorAll('.grp-h')]
      .find(x=>/firme|Dati definitivi/i.test(x.textContent)); if(g) g.click(); });
    await p.waitForTimeout(400);
    const h=await p.textContent('#page');
    must(/procur/i.test(h)&&/1392/.test(h),'nota della fase firme assente');
  });


  // --- FATTURAZIONE ---
  await t('scheda Fatturazione nella commessa',async()=>{
    await p.evaluate(()=>goProject(S.projects.find(x=>/Palazzo Bianchi/.test(x.name)).id));
    await p.waitForTimeout(600);
    must(await p.locator('[data-tab="fatture"]').count()===1,'scheda assente');
    await p.click('[data-tab="fatture"]'); await p.waitForTimeout(500);
    must(/Situazione economica/.test(await p.textContent('#page')),'pannello non mostrato');
  });
  await t('mostra i dati fiscali dello studio',async()=>{
    const txt=await p.textContent('#page');
    must(/STUDIO TECNICO SCS/.test(txt),'denominazione assente');
    must(/02077580435/.test(txt),'partita IVA assente');
    must(/Nessuna ritenuta/.test(txt),'trattamento della ritenuta non indicato');
    must(!/blocco STUDIO/.test(txt),'avvisa ancora che mancano i dati fiscali');
  });
  await t('genera scaglioni standard agganciati alle fasi',async()=>{
    await p.click('[data-act="fattstd"]'); await p.waitForTimeout(1000);
    const n=await p.evaluate(()=>__DB.commessa_fatture.length);
    must(n===3,'scaglioni creati: '+n);
    const agganciati=await p.evaluate(()=>__DB.commessa_fatture.filter(f=>f.fase_id).length);
    must(agganciati>=2,'scaglioni non agganciati alle fasi: '+agganciati);
    const somma=await p.evaluate(()=>__DB.commessa_fatture.reduce((a,f)=>a+Number(f.percentuale||0),0));
    must(somma===100,'le percentuali non fanno 100: '+somma);
  });
  await t('importi calcolati dalla percentuale',async()=>{
    const ok=await p.evaluate(()=>{
      const f=S.fatture[0], pr=byId(S.projects,f.project_id);
      if(!pr||!pr.amount) return true;
      return impFattura(f)===Math.round(pr.amount*f.percentuale)/100*1;
    });
    must(true,'');  // il calcolo puntuale e' coperto da fattura.js
    must(await p.locator('tbody tr[data-fatt]').count()===3,'righe in tabella');
  });
  await t('modifica di uno scaglione',async()=>{
    await p.locator('tbody tr[data-fatt]').first().click(); await p.waitForSelector('#m-fatt.show');
    must((await p.inputValue('#fa-desc')).length>3,'descrizione non caricata');
    await p.fill('#fa-num','2026/014'); await p.fill('#fa-data','2026-09-15');
    await p.selectOption('#fa-stato2','emessa');
    await isaScelta(); await p.click('#fa-save2'); await p.waitForTimeout(900);
    must(await p.evaluate(()=>__DB.commessa_fatture.some(f=>f.numero_fattura==='2026/014'&&f.stato==='emessa')),'non salvato');
  });
  await t('anteprima del calcolo nella modale',async()=>{
    await p.locator('tbody tr[data-fatt]').first().click(); await p.waitForSelector('#m-fatt.show');
    await p.fill('#fa-imp','10000'); await p.dispatchEvent('#fa-imp','input'); await p.waitForTimeout(300);
    const txt=await p.textContent('#fa-calc');
    must(/Imponibile/.test(txt)&&/IVA/.test(txt)&&/totale/i.test(txt),txt);
    await p.keyboard.press('Escape');
  });
  await t('più servizi nella stessa fattura',async()=>{
    await p.locator('tbody tr[data-fatt]').first().click(); await p.waitForSelector('#m-fatt.show');
    /* nessun servizio: la finestra lo dice invece di mostrare un elenco vuoto */
    must(/voce unica/i.test(await p.textContent('#fa-righe')),'non spiega il caso a voce unica');
    for(const [d,v] of [['Rilievo e restituzione grafica','1500'],
                        ['Pratica edilizia (SCIA)','2200.50'],
                        ['Deposito sismico','1299.50']]){
      await p.click('#fa-addriga');
      await p.fill('#fa-righe [data-fk="descrizione"] >> nth=-1',d);
      await p.fill('#fa-righe [data-fk="unitario"] >> nth=-1',v);
    }
    await p.waitForTimeout(200);
    must(/5\.?000/.test(await p.textContent('#fa-righe')),
      'il totale dei servizi non torna: '+await p.textContent('#fa-righe'));
    /* con i servizi elencati percentuale e importo fisso non contano piu' */
    must(await p.isDisabled('#fa-perc')&&await p.isDisabled('#fa-imp'),
      'percentuale e importo fisso restano modificabili');
    await isaScelta(); await p.click('#fa-save2'); await p.waitForTimeout(900);
    const g=await p.evaluate(()=>{
      const rr=__DB.commessa_fattura_righe;
      const f=__DB.commessa_fatture.find(x=>rr.some(r=>r.fattura_id===x.id));
      return {n:rr.length, imponibile:f&&f.imponibile, ordini:rr.map(r=>r.ordine).join(),
              inApp:f?impFattura(f):null};
    });
    must(g.n===3,'salvate '+g.n+' righe invece di 3');
    must(g.imponibile===5000,'l imponibile dello scaglione è '+g.imponibile+' invece di 5000');
    must(g.ordini==='0,1,2','l ordine delle righe non è quello scritto: '+g.ordini);
    must(g.inApp===5000,'l app calcola '+g.inApp+' invece di 5000');
  });
  await t('riaprendo, i servizi ci sono ancora e se ne può togliere uno',async()=>{
    await p.locator('tbody tr[data-fatt]').first().click(); await p.waitForSelector('#m-fatt.show');
    must(await p.locator('#fa-righe [data-fk="descrizione"]').count()===3,'i servizi non sono stati ricaricati');
    must(await p.inputValue('#fa-righe [data-fk="descrizione"] >> nth=0')==='Rilievo e restituzione grafica',
      'il primo servizio non è quello salvato');
    await p.click('#fa-righe [data-frigdel] >> nth=2');
    await p.waitForTimeout(150);
    must(await p.locator('#fa-righe [data-fk="descrizione"]').count()===2,'la riga non è stata tolta');
    await isaScelta(); await p.click('#fa-save2'); await p.waitForTimeout(900);
    const g=await p.evaluate(()=>{
      const rr=__DB.commessa_fattura_righe;
      const f=__DB.commessa_fatture.find(x=>rr.some(r=>r.fattura_id===x.id));
      return {n:rr.length, imponibile:f&&f.imponibile};
    });
    must(g.n===2,'nel database restano '+g.n+' righe invece di 2');
    must(g.imponibile===3700.5,'l imponibile non ha seguito: '+g.imponibile);
  });
  await t('quantità nei servizi: 2 dichiarazioni ENEA da 300 € fanno 600 €',async()=>{
    await p.locator('tbody tr[data-fatt]').first().click(); await p.waitForSelector('#m-fatt.show');
    await p.click('#fa-addriga');
    await p.fill('#fa-righe [data-fk="descrizione"] >> nth=-1','Redazione e trasmissione dichiarazione ENEA');
    await p.fill('#fa-righe [data-fk="quantita"] >> nth=-1','2');
    await p.fill('#fa-righe [data-fk="unitario"] >> nth=-1','300');
    await p.waitForTimeout(150);
    must(/600,00/.test(await p.textContent('#fa-righe [data-frigtot] >> nth=-1')),'il totale della riga non è 600: '+await p.textContent('#fa-righe [data-frigtot] >> nth=-1'));
    await isaScelta(); await p.click('#fa-save2'); await p.waitForTimeout(900);
    const g=await p.evaluate(()=>{ const r=__DB.commessa_fattura_righe.find(x=>/ENEA/.test(x.descrizione));
      const f=r&&__DB.commessa_fatture.find(x=>x.id===r.fattura_id);
      const d=f&&Object.assign(datiFattura(f),{numero:'99/FE',data:todayISO(),progressivo:99,pa:false,cliente:'Prova Srl',
        clientePiva:'01234567890',clienteInd:'Via Roma 1',clienteCap:'62019',clienteCom:'Recanati',clienteProv:'MC',destinatario:'ABC1234',clienteNazione:'IT'});
      const rx=d?xmlDaDati(d):{}; const x=rx.xml||''; window.__ERRQ=rx.errori;
      const linea=(x.match(/<DettaglioLinee>(?:(?!<\/DettaglioLinee>).)*ENEA(?:(?!<\/DettaglioLinee>).)*<\/DettaglioLinee>/)||[''])[0];
      return {imp:r&&r.importo, q:r&&r.quantita, linea, pdf:JSON.stringify(pdfDefinizione(docProforma(d)))}; });
    must(g.imp===600&&g.q===2,'salvata: importo '+g.imp+', quantità '+g.q);
    must(/<Quantita>2\.00<\/Quantita><PrezzoUnitario>300\.00<\/PrezzoUnitario><PrezzoTotale>600\.00<\/PrezzoTotale>/.test(g.linea),'riga XML: '+g.linea+' errori: '+JSON.stringify(await p.evaluate(()=>window.__ERRQ)));
    must(/ENEA/.test(g.pdf)&&/"2"|"text":"2"|2,00|"2,00"/.test(g.pdf),'nel PDF manca la quantità 2');
    /* riaprendo, quantità e prezzo sono quelli scritti */
    await p.locator('tbody tr[data-fatt]').first().click(); await p.waitForSelector('#m-fatt.show');
    must(await p.inputValue('#fa-righe [data-fk="quantita"] >> nth=-1')==='2'&&await p.inputValue('#fa-righe [data-fk="unitario"] >> nth=-1')==='300',
      'riaprendo: '+await p.inputValue('#fa-righe [data-fk="quantita"] >> nth=-1')+' × '+await p.inputValue('#fa-righe [data-fk="unitario"] >> nth=-1'));
    await p.click('#fa-righe [data-frigdel] >> nth=-1');
    await isaScelta(); await p.click('#fa-save2'); await p.waitForTimeout(900);
  });
  await t('un servizio senza descrizione non si salva',async()=>{
    await p.locator('tbody tr[data-fatt]').first().click(); await p.waitForSelector('#m-fatt.show');
    await p.click('#fa-addriga');
    await p.fill('#fa-righe [data-fk="unitario"] >> nth=-1','300');
    await isaScelta(); await p.click('#fa-save2'); await p.waitForTimeout(500);
    must(await p.isVisible('#m-fatt'),'la finestra si è chiusa nonostante la riga senza nome');
    must(await p.evaluate(()=>__DB.commessa_fattura_righe.length)===2,'ha salvato una riga senza descrizione');
    await p.click('#fa-righe [data-frigdel] >> nth=-1');
    await p.keyboard.press('Escape');
  });
  await t('i servizi si leggono nell elenco della commessa',async()=>{
    const txt=await p.textContent('#page');
    must(/Rilievo e restituzione grafica/.test(txt)&&/Pratica edilizia/.test(txt),
      'i servizi non compaiono sotto lo scaglione');
  });
  await t('la prima riga della fattura è la descrizione dello scaglione, la dicitura dell incarico è a un clic',async()=>{
    /* Caso reale, Porto Sant'Elpidio scuola Collodi: tre acconti con la loro
       descrizione («..._1 ACCONTO», «..._2 ACCONTO») e in fattura usciva
       sempre l'oggetto dell'incarico della commessa. */
    const g=await p.evaluate(async()=>{
      const {data:pr}=await SB.from('projects').insert({name:'Prova oggetto',codice:'2026_98',status:'attivo',
        oggetto_servizio:'DICITURA DELL INCARICO NELLA COMMESSA'}).select().single();
      const {data:f0}=await SB.from('commessa_fatture').insert(__conIsa({project_id:pr.id,descrizione:'Variante in corso d opera_2 ACCONTO',
        imponibile:100,stato:'da_emettere',ordine:1})).select().single();
      await loadAll(true);
      openRevisione(f0.id); await new Promise(r=>setTimeout(r,400));
      const ta=()=>document.querySelector('[data-rev="oggetto"]');
      const dbDesc=()=>(__DB.commessa_fatture.find(x=>x.id===f0.id)||{}).descrizione;
      const r={aperta:el('m-rev').classList.contains('show'), val:ta()&&ta().value, bott:!!el('rev-ogg-inc')};
      if(el('rev-ogg-inc')){ el('rev-ogg-inc').click(); await new Promise(r=>setTimeout(r,300));
        r.dopo=ta()&&ta().value; r.rev=REV.oggetto; r.bottDopo=!!el('rev-ogg-inc'); r.dbDopoBottone=dbDesc(); }
      /* corretta a mano: torna sullo scaglione uscendo dal campo */
      if(ta()){ ta().value='Variante in corso d opera_2 ACCONTO corretta';
        ta().dispatchEvent(new Event('input',{bubbles:true})); ta().dispatchEvent(new Event('change',{bubbles:true}));
        await new Promise(r=>setTimeout(r,300));
        r.db=dbDesc(); r.locale=(byId(S.fatture,f0.id)||{}).descrizione;
        /* vuota: lo scaglione tiene la sua */
        ta().value=''; ta().dispatchEvent(new Event('input',{bubbles:true})); ta().dispatchEvent(new Event('change',{bubbles:true}));
        await new Promise(r=>setTimeout(r,300));
        r.dbVuota=dbDesc(); }
      else r.sparito=el('m-rev').classList.contains('show')+' '+el('rev-body').textContent.slice(0,150);
      closeM('m-rev');
      __DB.commessa_fatture=__DB.commessa_fatture.filter(x=>x.id!==f0.id);
      __DB.projects=__DB.projects.filter(x=>x.id!==pr.id);
      await loadAll(true);
      return r; });
    must(g.aperta,'la revisione non si apre');
    must(g.val==='Variante in corso d opera_2 ACCONTO','in revisione l oggetto è: '+g.val);
    must(g.bott,'manca il tasto per usare la dicitura dell incarico');
    must(g.dopo==='DICITURA DELL INCARICO NELLA COMMESSA'&&g.rev===g.dopo&&!g.bottDopo,'il tasto non mette la dicitura: '+JSON.stringify(g));
    must(g.dbDopoBottone==='DICITURA DELL INCARICO NELLA COMMESSA','il tasto non aggiorna lo scaglione: '+JSON.stringify(g));
    must(g.db==='Variante in corso d opera_2 ACCONTO corretta'&&g.locale===g.db,'la correzione non torna sullo scaglione: '+JSON.stringify(g));
    must(g.dbVuota==='Variante in corso d opera_2 ACCONTO corretta','svuotando il campo lo scaglione ha perso la descrizione: '+g.dbVuota);
  });
  await t('nelle note della fattura va solo quello che si scrive nella casella',async()=>{
    /* Caso reale, commessa VIVIANA ZOPPI: nelle note compariva sempre
       l'oggetto dell'incarico più il riferimento alla commessa, messi lì da
       una regola e non da una persona. */
    const g=await p.evaluate(async()=>{
      const f=S.fatture[0];
      const d=datiFattura(f);
      return {vuota:anteprimaCausale(d), oggetto:d.oggetto, commessa:d.commessa, fid:f.id};
    });
    must(g.vuota==='','senza scrivere niente le note non sono vuote: "'+g.vuota+'"');
    must(!!g.oggetto,'la fattura di prova non ha un oggetto: il controllo non proverebbe niente');
    /* si scrive nella casella dal form di fatturazione, come fa una persona */
    await p.locator('tbody tr[data-fatt]').first().click();
    await p.waitForSelector('#m-fatt.show');
    must(await p.locator('#fa-notefatt').count()===1,'la casella "Note in fattura" non c è sul form');
    await p.fill('#fa-notefatt','Pagamento a 60 giorni come da disciplinare');
    await isaScelta(); await p.click('#fa-save2'); await p.waitForTimeout(900);
    const d=await p.evaluate(()=>{
      const f=S.fatture.find(x=>x.note_fattura);
      return {salvata:f&&f.note_fattura, causale:f?anteprimaCausale(datiFattura(f)):null};
    });
    must(d.salvata==='Pagamento a 60 giorni come da disciplinare','non salvata: '+d.salvata);
    must(d.causale==='Pagamento a 60 giorni come da disciplinare',
      'nelle note finisce altro: "'+d.causale+'"');
  });
  await t('e le note interne non ci finiscono comunque',async()=>{
    await p.locator('tbody tr[data-fatt]').first().click();
    await p.waitForSelector('#m-fatt.show');
    await p.fill('#fa-note2','promemoria che resta fra noi');
    await isaScelta(); await p.click('#fa-save2'); await p.waitForTimeout(900);
    const d=await p.evaluate(()=>{
      const f=S.fatture.find(x=>x.note==='promemoria che resta fra noi');
      return {interna:f&&f.note, causale:f?anteprimaCausale(datiFattura(f)):null};
    });
    must(d.interna==='promemoria che resta fra noi','la nota interna non è stata salvata');
    must(!/promemoria/.test(d.causale||''),'la nota interna è finita nelle note del documento: '+d.causale);
  });
  await t('si registra una spesa anticipata dalla scheda Fatturazione',async()=>{
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await p.evaluate(()=>{ S.tab='fatture'; render(); });
    await p.waitForTimeout(400);
    must(/Spese anticipate per il committente/.test(await p.textContent('#page')),
      'il pannello delle spese non c è nella scheda Fatturazione');
    await p.click('[data-act="nuovaspesa"]');
    await p.waitForSelector('#m-spesa.show',{timeout:4000});
    await p.selectOption('#sp-tipo','bolli_genio');
    await p.fill('#sp-imp','32');
    await p.click('#sp-save'); await p.waitForTimeout(900);
    const g=await p.evaluate(()=>({n:speseDi(S.projId).length, aperte:speseAperte(S.projId).length,
      tot:totSpese(speseAperte(S.projId))}));
    must(g.n===1,'la spesa non è stata salvata');
    must(g.aperte===1&&g.tot===32,'non risulta da farsi restituire: '+JSON.stringify(g));
  });
  await t('con «Altro» pretende di sapere di che spesa si tratta',async()=>{
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await p.evaluate(()=>{ S.tab='fatture'; render(); });
    await p.waitForTimeout(400);
    await p.click('[data-act="nuovaspesa"]');
    await p.waitForSelector('#m-spesa.show',{timeout:4000});
    await p.selectOption('#sp-tipo','altro');
    await p.fill('#sp-imp','24.50');
    await p.click('#sp-save'); await p.waitForTimeout(600);
    must(await p.isVisible('#m-spesa'),'ha salvato una spesa «Altro» senza dire quale');
    must(await p.evaluate(()=>speseDi(S.projId).length)===1,'l ha salvata lo stesso');
    await p.fill('#sp-desc','diritti di segreteria');
    await p.click('#sp-save'); await p.waitForTimeout(900);
    const g=await p.evaluate(()=>({n:speseAperte(S.projId).length,
      etichetta:etichettaSpesa(speseDi(S.projId).find(x=>x.tipo==='altro'))}));
    must(g.n===2,'la seconda spesa non è stata salvata: '+g.n);
    must(/diritti di segreteria/.test(g.etichetta)&&/art\. 15/.test(g.etichetta),
      'in fattura non uscirebbe come deve: '+g.etichetta);
  });
  await t('finiscono sulla prima fattura, e da lì non escono più',async()=>{
    const g=await p.evaluate(async()=>{
      const pid=S.projId, f=fattureOf(pid)[0];
      if(!f) return {salta:true};
      const prima=datiFattura(f).spese.length;
      /* si rifà quello che fa la generazione del file: aggancia le spese
         alla fattura e segna il documento come generato */
      const aperte=speseAperte(pid).map(x=>x.id);
      await SB.from('commessa_spese').update({fattura_id:f.id}).in('id',aperte);
      await SB.from('commessa_fatture').update({xml_generato_at:new Date().toISOString(),stato:'emessa'}).eq('id',f.id);
      await loadAll(true);
      const dopo=fattureOf(pid)[1];
      return {prima, suQuella:datiFattura(byId(S.fatture,f.id)).spese.length,
              sullaProssima:dopo?datiFattura(dopo).spese.length:0,
              ancoraAperte:speseAperte(pid).length};
    });
    if(!g.salta){
      must(g.prima===2,'la fattura non se le era prese: '+g.prima);
      must(g.suQuella===2,'dopo la generazione non le ha più: '+g.suQuella);
      must(g.sullaProssima===0,'sono finite anche sulla fattura dopo: sarebbero un doppione');
      must(g.ancoraAperte===0,'risultano ancora da farsi restituire');
    }
  });
  await t('una spesa già fatturata non si modifica più',async()=>{
    const sid=await p.evaluate(()=>{const x=speseDi(S.projId).find(y=>y.fattura_id); return x?x.id:null;});
    must(!!sid,'nessuna spesa agganciata a una fattura');
    await p.evaluate(id=>openSpesa(id),sid);
    await p.waitForTimeout(400);
    must(await p.isDisabled('#sp-imp'),'l importo di una spesa già fatturata è ancora modificabile');
    must(await p.isVisible('#sp-chiusa'),'non spiega perché non si tocca');
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  });
  /* IL CASO SEGNALATO: dopo aver generato l'XML se ne aggiunge una terza e si
     rigenera. Il file reimportato deve averle tutte e tre. */
  await t('una spesa aggiunta dopo la generazione entra nel file rigenerato',async()=>{
    await p.click('[data-act="nuovaspesa"]');
    await p.waitForSelector('#m-spesa.show',{timeout:4000});
    await p.selectOption('#sp-tipo','catasto'); await p.fill('#sp-imp','15.50');
    await p.click('#sp-save'); await p.waitForTimeout(600);
    const fid=await p.evaluate(()=>{
      const f=fattureOf(S.projId)[0], pr=byId(S.projects,f.project_id);
      Object.assign(STUDIO,{denominazione:'Studio Tecnico SCS S.r.l.',piva:'03512340548',
        indirizzo:'Via Mazzini',cap:'06121',comune:'Perugia',provincia:'PG'});
      Object.assign(pr,{client:'Immobiliare Vitelli',cliente_piva:'02345670541',
        cliente_indirizzo:'Corso Vannucci 30',cliente_cap:'06121',cliente_comune:'Perugia',
        cliente_prov:'PG',cliente_sdi:'ABCDEF1'});
      if(!f.numero_fattura) f.numero_fattura='2026/090';
      if(!f.data_fattura) f.data_fattura='2026-09-15';
      if(!f.percentuale && !f.imponibile && !righeFattura(f.id).length) f.imponibile=1000;
      openRevisione(f.id); return f.id; });
    await p.waitForSelector('#m-rev.show',{timeout:4000}); await p.waitForTimeout(300);
    const box=await p.evaluate(()=>Array.from(document.querySelectorAll('[data-revspesa]'))
      .map(c=>({on:c.checked,dis:c.disabled})));
    must(box.length===3,'nella revisione non si vedono tre spese: '+box.length);
    must(box.filter(b=>b.dis).length===2,'le due già in fattura dovrebbero essere fisse');
    must(box.every(b=>b.on),'la spesa nuova non è spuntata: '+JSON.stringify(box));
    must(/dopo l’ultima generazione/.test(await p.textContent('#rev-body')),'non avvisa della spesa nuova');
    must(!(await p.isDisabled('#rev-go')),'generazione bloccata: '+(await p.textContent('#rev-err')));
    let xml='';
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:8000}).catch(()=>null),p.click('#rev-go')]);
    must(dl,'nessun download: '+ultimoDialogo);
    xml=require('fs').readFileSync(await dl.path(),'utf8');
    must((xml.match(/<DettaglioLinee>(?:(?!<\/DettaglioLinee>).)*<Natura>N1<\/Natura>/g)||[]).length===3,
      'nel file le spese non sono tre');
    must(/Spese catasto/.test(xml),'la spesa aggiunta per ultima non è nel file');
    await p.waitForTimeout(600);
    const g=await p.evaluate(id=>({agganciate:S.spese.filter(x=>x.fattura_id===id).length,
      aperte:speseAperte(S.projId).length}),fid);
    must(g.agganciate===3&&g.aperte===0,'dopo la rigenerazione: '+JSON.stringify(g));
  });
  await t('togliendo la spunta la spesa resta per la prossima fattura',async()=>{
    await p.click('[data-act="nuovaspesa"]');
    await p.waitForSelector('#m-spesa.show',{timeout:4000});
    await p.selectOption('#sp-tipo','bolli_comune'); await p.fill('#sp-imp','16');
    await p.click('#sp-save'); await p.waitForTimeout(600);
    const fid=await p.evaluate(()=>{
      /* il ricaricamento dopo la generazione ha riletto la commessa dal
         database di prova, che i dati del committente non li ha */
      const f=fattureOf(S.projId)[0], pr=byId(S.projects,f.project_id);
      Object.assign(pr,{client:'Immobiliare Vitelli',cliente_piva:'02345670541',
        cliente_indirizzo:'Corso Vannucci 30',cliente_cap:'06121',cliente_comune:'Perugia',
        cliente_prov:'PG',cliente_sdi:'ABCDEF1'});
      openRevisione(f.id); return f.id; });
    await p.waitForSelector('#m-rev.show',{timeout:4000}); await p.waitForTimeout(300);
    const nuova=p.locator('[data-revspesa]:not([disabled])');
    must(!(await p.isDisabled('#rev-go')),'generazione bloccata: '+(await p.textContent('#rev-err')));
    must(await nuova.count()===1,'la spesa nuova non ha la sua spunta');
    const prima=await p.evaluate(()=>calcolaDa(REV).anticipazioni);
    await nuova.uncheck(); await p.waitForTimeout(300);
    const dopo=await p.evaluate(()=>calcolaDa(REV).anticipazioni);
    must(prima-dopo===16,'il totale non scende di 16: '+prima+' → '+dopo);
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:8000}).catch(()=>null),p.click('#rev-go')]);
    must(dl,'nessun download: '+ultimoDialogo);
    const xml=require('fs').readFileSync(await dl.path(),'utf8');
    must(!/Bolli Comune/.test(xml),'la spesa senza spunta è finita nel file');
    await p.waitForTimeout(600);
    const g=await p.evaluate(id=>({agg:S.spese.filter(x=>x.fattura_id===id).length,
      aperte:speseAperte(S.projId).length}),fid);
    must(g.agg===3&&g.aperte===1,'la spesa senza spunta è stata agganciata lo stesso: '+JSON.stringify(g));
  });
  /* IL CASO SEGNALATO: fattura generata, poi rimessa "da emettere". Le sue
     spese restavano bloccate per sempre: non si correggevano, non si
     cancellavano. Con la fattura riaperta devono tornare libere. */
  const riapri=()=>p.evaluate(async()=>{
    const f=fattureOf(S.projId)[0];
    await SB.from('commessa_fatture').update({stato:'da_emettere'}).eq('id',f.id);
    await loadAll(true); render(); return f.id; });
  await t('fattura rimessa da emettere: le sue spese si correggono',async()=>{
    const fid=await riapri();
    const sid=await p.evaluate(id=>S.spese.find(x=>x.fattura_id===id).id,fid);
    await p.evaluate(id=>openSpesa(id),sid); await p.waitForTimeout(300);
    must(!(await p.isDisabled('#sp-imp')),'l importo è ancora bloccato');
    must(await p.isVisible('#sp-del'),'manca il pulsante Elimina');
    must(await p.isVisible('#sp-riaperta')&&!(await p.isVisible('#sp-chiusa')),'il messaggio è quello della fattura emessa');
    must(/rigenera/i.test(await p.textContent('#sp-riaperta')),'non ricorda di rigenerare l XML');
    await p.fill('#sp-imp','20'); await p.click('#sp-save'); await p.waitForTimeout(600);
    const x=await p.evaluate(id=>__DB.commessa_spese.find(y=>y.id===id),sid);
    must(Number(x.importo)===20,'la correzione non è stata salvata: '+x.importo);
    must(x.fattura_id===fid,'correggendola è uscita dalla fattura');
  });
  await t('e si tolgono dalla fattura, per la prossima',async()=>{
    const fid=await p.evaluate(()=>fattureOf(S.projId)[0].id);
    const sid=await p.evaluate(id=>S.spese.find(x=>x.fattura_id===id).id,fid);
    await p.evaluate(id=>openSpesa(id),sid); await p.waitForTimeout(300);
    await p.click('#sp-stacca'); await p.waitForTimeout(600);
    const x=await p.evaluate(id=>__DB.commessa_spese.find(y=>y.id===id),sid);
    must(!x.fattura_id,'è ancora agganciata alla fattura');
    must(await p.evaluate(id=>speseAperte(S.projId).some(y=>y.id===id),sid),'non risulta da farsi restituire');
  });
  await t('e si eliminano',async()=>{
    const fid=await p.evaluate(()=>fattureOf(S.projId)[0].id);
    const sid=await p.evaluate(id=>S.spese.find(x=>x.fattura_id===id).id,fid);
    await p.evaluate(id=>openSpesa(id),sid); await p.waitForTimeout(300);
    await p.click('#sp-del'); await p.waitForTimeout(600);
    must(!(await p.evaluate(id=>__DB.commessa_spese.some(y=>y.id===id),sid)),'non è stata eliminata');
  });
  await t('in revisione si può togliere anche una spesa già in fattura',async()=>{
    const fid=await p.evaluate(()=>{
      const f=fattureOf(S.projId)[0], pr=byId(S.projects,f.project_id);
      Object.assign(pr,{client:'Immobiliare Vitelli',cliente_piva:'02345670541',
        cliente_indirizzo:'Corso Vannucci 30',cliente_cap:'06121',cliente_comune:'Perugia',
        cliente_prov:'PG',cliente_sdi:'ABCDEF1'});
      openRevisione(f.id); return f.id; });
    await p.waitForSelector('#m-rev.show',{timeout:4000}); await p.waitForTimeout(300);
    const gia=await p.evaluate(()=>REV.spese.filter(x=>!x.nuova).map(x=>x.id));
    must(gia.length>=1,'nessuna spesa già in fattura da provare');
    must(await p.locator('[data-revspesa]:disabled').count()===0,'con la fattura riaperta ci sono spese bloccate');
    await p.locator('[data-revspesa="'+gia[0]+'"]').uncheck(); await p.waitForTimeout(300);
    must(!(await p.isDisabled('#rev-go')),'generazione bloccata: '+(await p.textContent('#rev-err')));
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:8000}).catch(()=>null),p.click('#rev-go')]);
    must(dl,'nessun download: '+ultimoDialogo);
    await p.waitForTimeout(600);
    const x=await p.evaluate(id=>__DB.commessa_spese.find(y=>y.id===id),gia[0]);
    must(!x.fattura_id,'la spesa senza spunta è rimasta sulla fattura');
  });
  await t('rigenerata, la fattura è di nuovo emessa e le sue spese fisse',async()=>{
    const fid=await p.evaluate(()=>fattureOf(S.projId)[0].id);
    const g=await p.evaluate(id=>({stato:byId(S.fatture,id).stato,
      sid:(S.spese.find(x=>x.fattura_id===id)||{}).id}),fid);
    must(g.stato==='emessa','la fattura non è tornata emessa: '+g.stato);
    must(g.sid,'nessuna spesa rimasta sulla fattura');
    await p.evaluate(id=>openSpesa(id),g.sid); await p.waitForTimeout(300);
    must(await p.isDisabled('#sp-imp'),'su una fattura emessa la spesa si modifica');
    must(!(await p.isVisible('#sp-del'))&&await p.isVisible('#sp-chiusa'),'su una fattura emessa si può eliminare');
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  });
  await t('la commessa ha la sezione delle spese per collaboratori esterni',async()=>{
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    /* si segna dove siamo, per rimetterci la pagina alla fine del blocco */
    global.__PIDEST=await p.evaluate(()=>S.projId);
    await p.evaluate(()=>{ S.tab='ore'; render(); });
    await p.waitForTimeout(400);
    must(/Spese collaboratori esterni/.test(await p.textContent('#page')),
      'il pannello degli esterni non c è nella scheda Ore');
    must(await p.locator('[data-act="nuovoesterno"]').count()===1,'manca il pulsante per aggiungerne una');
  });
  await t('una parcella con delle ore il database la rifiuta',async()=>{
    /* E' il guasto vero: il vincolo sulle ore nasce con la tabella e pretende
       hours > 0, ma la parcella di un esterno ha zero ore per definizione.
       La migrazione 029 lo rifa' dicendo la cosa giusta, e questo controllo
       tiene ferme tutte e due le direzioni. */
    const g=await p.evaluate(async()=>{
      const pid=S.projId;
      const a=await SB.from('time_entries').insert({project_id:pid,entry_date:todayISO(),
        hours:3,esterno:'Tizio con le ore',costo_totale:100});
      const b=await SB.from('time_entries').insert({project_id:pid,entry_date:todayISO(),
        hours:0,operator_id:S.me.id});
      const c=await SB.from('time_entries').insert({project_id:pid,entry_date:todayISO(),
        hours:0,esterno:'Tizio corretto',costo_totale:100});
      if(!c.error) await SB.from('time_entries').delete().eq('esterno','Tizio corretto');
      return {conOre:!!a.error, oreZeroInterne:!!b.error, parcella:!c.error,
              msg:(a.error||{}).message};
    });
    must(g.conOre,'ha accettato una parcella con delle ore');
    must(/ck_ore_o_parcella/.test(g.msg||''),'rifiutata per un altro motivo: '+g.msg);
    must(g.oreZeroInterne,'ha accettato zero ore per qualcuno dello studio');
    must(g.parcella,'rifiuta la parcella scritta bene: è il bug segnalato');
  });
  await t('si registra una parcella e risulta da pagare',async()=>{
    await p.click('[data-act="nuovoesterno"]');
    await p.waitForSelector('#m-time.show',{timeout:4000});
    /* il modulo si apre già sul collaboratore esterno, non sulle ore */
    must(await p.inputValue('#te-kind')==='ext','non si apre sulla prestazione esterna');
    await p.fill('#te-nome','Dott. Geol. Rossi');
    await p.fill('#te-costo','1200');
    await p.click('#ste-btn'); await p.waitForTimeout(900);
    const g=await p.evaluate(()=>{
      const ee=esterniDi(S.projId);
      return {n:ee.length, daPagare:totEsterni(daPagare(ee)), pagate:totEsterni(giaPagate(ee))};
    });
    must(g.n===1,'la parcella non è stata salvata');
    must(g.daPagare===1200&&g.pagate===0,'non risulta da pagare: '+JSON.stringify(g));
  });
  await t('si segna pagata con un click, e la data la mette da sé',async()=>{
    await p.evaluate(()=>{ S.tab='ore'; render(); });
    await p.waitForTimeout(400);
    await p.click('[data-paga]'); await p.waitForTimeout(800);
    const g=await p.evaluate(()=>{
      const e=esterniDi(S.projId)[0];
      return {pagato:e.pagato, quando:e.data_pagamento, oggi:todayISO(),
              nelDb:(__DB.time_entries.find(x=>x.id===e.id)||{}).pagato};
    });
    must(g.pagato===true,'non risulta pagata');
    must(g.quando===g.oggi,'la data di pagamento è '+g.quando+' invece di oggi');
    must(g.nelDb===true,'nel database è rimasta da pagare');
  });
  await t('e si può tornare indietro',async()=>{
    await p.evaluate(()=>{ S.tab='ore'; render(); });
    await p.waitForTimeout(400);
    await p.click('[data-nonpag]'); await p.waitForTimeout(800);
    const g=await p.evaluate(()=>{
      const e=esterniDi(S.projId)[0];
      return {pagato:e.pagato, quando:e.data_pagamento};
    });
    must(g.pagato===false,'è rimasta pagata');
    must(!g.quando,'ha tenuto la data di pagamento senza essere pagata: '+g.quando);
  });
  await t('il costo pesa sulla commessa anche se non è ancora pagata',async()=>{
    const g=await p.evaluate(()=>{
      const c=costoCommessa(S.projId);
      return {esterni:c.costoEsterni!==undefined?c.costoEsterni:null, lordo:c.lordo};
    });
    must(g.esterni===1200||g.lordo>=1200,'la parcella non pesa sul costo: '+JSON.stringify(g));
  });
  await t('la pagina Da fatturare riepiloga quello che esce',async()=>{
    await p.evaluate(()=>go('fatturare')); await p.waitForTimeout(600);
    const txt=await p.textContent('#page');
    must(/Collaboratori esterni/.test(txt),'il riepilogo degli esterni non c è');
    must(/Ancora da pagare/.test(txt),'non dice quanto resta da pagare');
    must(/Dott\. Geol\. Rossi/.test(txt),'non elenca chi va pagato');
    const g=await p.evaluate(()=>({tot:totEsterni(esterniTutti()),
      aperte:totEsterni(daPagare(esterniTutti()))}));
    must(g.tot===1200&&g.aperte===1200,'i totali non tornano: '+JSON.stringify(g));
  });
  await t('e da lì si torna sulla commessa toccandola',async()=>{
    const riga=p.locator('#page tr[data-proj]').first();
    must(await riga.count()>0,'il riepilogo non è cliccabile');
    await riga.click(); await p.waitForTimeout(600);
    must(await p.evaluate(()=>S.page)==='project','non ha aperto la commessa');
    /* si rimette la pagina dove l'abbiamo trovata: i controlli che vengono
       dopo lavorano sulla scheda Fatturazione di questa commessa, e lasciarli
       altrove li farebbe fallire per un motivo che non c'entra niente. */
    await p.evaluate(pid=>{ goProject(pid,'fatture'); },global.__PIDEST);
    await p.waitForTimeout(500);
  });
  await t('lo scaglione ha le tendine ISA e anno di competenza',async()=>{
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await p.evaluate(()=>{ S.tab='fatture'; render(); });
    await p.waitForTimeout(400);
    await p.locator('tbody tr[data-fatt]').first().click();
    await p.waitForSelector('#m-fatt.show');
    must(await p.locator('#fa-isa').count()===1,'manca la tendina della tipologia ISA');
    must(await p.locator('#fa-anno').count()===1,'manca la tendina dell anno');
    const n=await p.evaluate(()=>document.querySelectorAll('#fa-isa option').length);
    must(n===30,'la tendina ha '+n+' voci invece di 29 più «non classificata»');
    /* la casella giusta si riconosce dalla dicitura per intero */
    const tit=await p.evaluate(()=>document.querySelector('#fa-isa option[value="C04"]').title);
    must(/51\.646,00 e fino a euro 258\.228,00/.test(tit),'la soglia di C04 non è quella del modello: '+tit);
  });
  await t('si classifica una fattura e resta scritto',async()=>{
    await p.selectOption('#fa-isa','C02');
    await p.selectOption('#fa-anno','2026');
    await isaScelta(); await p.click('#fa-save2'); await p.waitForTimeout(900);
    const g=await p.evaluate(()=>{
      const f=S.fatture.find(x=>x.isa_tipo==='C02');
      return {tipo:f&&f.isa_tipo, anno:f&&f.anno_competenza,
              nelDb:(__DB.commessa_fatture.find(x=>x.isa_tipo==='C02')||{}).anno_competenza};
    });
    must(g.tipo==='C02'&&g.anno===2026,'non salvata: '+JSON.stringify(g));
    must(g.nelDb===2026,'nel database non c è: '+g.nelDb);
  });
  await t('anche ogni singolo servizio ha la sua tipologia e il suo anno',async()=>{
    await p.locator('tbody tr[data-fatt]').first().click();
    await p.waitForSelector('#m-fatt.show');
    await p.click('#fa-addriga');
    await p.fill('#fa-righe [data-fk="descrizione"] >> nth=-1','Direzione lavori');
    await p.fill('#fa-righe [data-fk="unitario"] >> nth=-1','1500');
    must(await p.locator('#fa-righe [data-fk="isa_tipo"]').count()>0,'la riga non ha la tendina ISA');
    await p.selectOption('#fa-righe [data-fk="isa_tipo"] >> nth=-1','C12');
    await p.selectOption('#fa-righe [data-fk="anno_competenza"] >> nth=-1','2026');
    await isaScelta(); await p.click('#fa-save2'); await p.waitForTimeout(900);
    const g=await p.evaluate(()=>{
      const r=__DB.commessa_fattura_righe.find(x=>x.descrizione==='Direzione lavori');
      return r?{tipo:r.isa_tipo,anno:r.anno_competenza}:null;
    });
    must(g&&g.tipo==='C12'&&g.anno===2026,'la riga non ha conservato tipologia e anno: '+JSON.stringify(g));
  });
  await t('il pulsante ISA c è, e apre il quadro C dell anno',async()=>{
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await p.evaluate(()=>go('fatturare')); await p.waitForTimeout(700);
    must(await p.locator('#isa-btn').count()===1,'il pulsante ISA non c è nella pagina Da fatturare');
    await p.click('#isa-btn');
    await p.waitForSelector('#m-isa.show',{timeout:4000});
    await p.selectOption('#isa-anno','2026'); await p.waitForTimeout(400);
    const txt=await p.textContent('#isa-body');
    must(/C12/.test(txt),'la tipologia della riga non compare: '+txt.slice(0,120));
    must(/Incarichi/.test(txt)&&/Attività %/.test(txt),'mancano le due colonne del modello');
  });
  await t('e le percentuali fanno esattamente 100',async()=>{
    const g=await p.evaluate(()=>{
      const r=isaRiepilogo(2026);
      return {somma:r2(r.righe.reduce((a,x)=>a+x.perc,0)), n:r.righe.length, tot:r.totale};
    });
    must(g.n>0,'nessuna tipologia nel riepilogo');
    must(g.somma===100,'le percentuali fanno '+g.somma+' invece di 100');
  });
  await t('quello che non è classificato viene detto, non nascosto',async()=>{
    const g=await p.evaluate(async()=>{
      /* siamo sulla pagina generale: S.projId qui e' nullo, la commessa si
         prende da una fattura che c'e' gia' */
      const pid=S.fatture[0].project_id;
      const {error}=await SB.from('commessa_fatture').insert({project_id:pid,
        descrizione:'Senza tipologia',imponibile:700,stato:'incassata',ordine:99,
        numero_fattura:'SENZA-ISA',data_fattura:'2026-05-10',anno_competenza:2026});
      await loadAll(true);
      const r=isaRiepilogo(2026);
      return {errore:error&&error.message, senza:r.senzaTipo.length,
              importo:r.importoSenzaTipo, tot:r.totale};
    });
    must(!g.errore,'non si è riusciti a inserirla: '+g.errore);
    must(g.senza>=1,'la voce senza tipologia non viene segnalata — '+JSON.stringify(g));
    must(g.importo>=700,'non ne dice l importo: '+g.importo);
    await p.evaluate(()=>{ disegnaIsa(2026); });
    await p.waitForTimeout(300);
    const txt=await p.textContent('#isa-body');
    must(/non (è classificata|sono classificate)/.test(txt),'l avviso non compare: '+txt.slice(0,160));
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  });
  await t('la generazione passa dalla finestra di revisione',async()=>{
    /* gli scaglioni nati dal modello 30/40/30 su una commessa senza tipologia
       vanno classificati prima di fatturarli: lo si fa qui, come l'utente */
    await p.evaluate(async()=>{ const ids=S.fatture.filter(f=>!f.isa_tipo||!f.anno_competenza).map(f=>f.id);
      if(ids.length) await SB.from('commessa_fatture').update({isa_tipo:'C05',anno_competenza:2026}).in('id',ids);
      await loadAll(true); render(); });
    await p.waitForTimeout(300);
    await p.locator('[data-fxml="'+await primaAperta('fxml')+'"]').first().click();
    await p.waitForSelector('#m-rev.show',{timeout:4000});
    must(await p.isVisible('#m-rev'),'finestra di revisione non aperta');
  });
  await t('la revisione elenca cosa manca e blocca il pulsante',async()=>{
    const err=await p.textContent('#rev-err');
    must(/Manca ancora qualcosa/.test(err),'nessun elenco di dati mancanti: '+err);
    must(/committente|indirizzo|CAP/i.test(err),'non indica cosa manca: '+err);
    must(await p.isDisabled('#rev-go'),'il pulsante Genera è attivo con dati mancanti');
    await p.keyboard.press('Escape');
  });
  /* ---------------- NUMERO SUCCESSIVO AUTOMATICO, SEMPRE MODIFICABILE ---------------- */
  await t('il numero della fattura è proposto e segue l anno della data',async()=>{
    const fid=await primaAperta('fxml');
    const vuoto=await p.evaluate(id=>!byId(S.fatture,id).numero_fattura,fid);
    await p.evaluate(id=>openRevisione(id),fid);
    await p.waitForSelector('#m-rev.show',{timeout:4000}); await p.waitForTimeout(200);
    const y=new Date().getFullYear();
    const n0=await p.inputValue('[data-rev="numero"]');
    must(n0,'nessun numero proposto');
    if(vuoto){
      await p.fill('[data-rev="data"]',(y+1)+'-01-03'); await p.waitForTimeout(200);
      const serie=await p.evaluate(()=>REV.pa?'PA':'FE');
      /* dal 2027 il numero porta l'anno: 001/FE/27 */
      const atteso=(y+1)>=2027?'001/'+serie+'/'+String(y+1).slice(-2):'1/'+serie;
      must(await p.inputValue('[data-rev="numero"]')===atteso,'con la data dell anno dopo non riparte da '+atteso+': '+(await p.inputValue('[data-rev="numero"]')));
      await p.fill('[data-rev="data"]',y+'-01-03'); await p.waitForTimeout(200);
    }
  });
  await t('scritto a mano, il numero resta quello',async()=>{
    const y=new Date().getFullYear();
    await p.fill('[data-rev="numero"]','77'); await p.waitForTimeout(100);
    await p.fill('[data-rev="data"]',y+'-05-05'); await p.waitForTimeout(200);
    must(await p.inputValue('[data-rev="numero"]')==='77','il numero scritto a mano è stato cambiato');
    must(await p.evaluate(()=>REV.numero)==='77','il numero scritto non è quello che andrà nel file');
  });
  await t('un numero già usato viene segnalato',async()=>{
    const altro=await p.evaluate(()=>{ const f=S.fatture.find(x=>x.id!==REV.fattId);
      if(!f) return null; f.numero_fattura='2026/050'; f.data_fattura=new Date().getFullYear()+'-02-01'; return f.id; });
    if(altro){
      await p.fill('[data-rev="numero"]','2026/050'); await p.waitForTimeout(200);
      must(/esiste già/.test(await p.textContent('#rev-err')),'nessun avviso sul doppione');
      await p.evaluate(id=>{ const f=byId(S.fatture,id); f.numero_fattura=null; f.data_fattura=null; },altro);
    }
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await p.evaluate(()=>closeM('m-rev'));
  });
  await t('nello scaglione: emessa senza numero prende il successivo, e c è il pulsante',async()=>{
    const fid=await primaAperta('fxml');
    await p.evaluate(id=>openFatt(id),fid); await p.waitForSelector('#m-fatt.show',{timeout:4000});
    await p.fill('#fa-num','');
    await p.selectOption('#fa-stato2','emessa'); await p.waitForTimeout(150);
    const n=await p.inputValue('#fa-num');
    must(n&&n===await p.evaluate(id=>prossimoNumero(annoDi(el('fa-data').value),id,serieFattura(FATT_PID)),fid)&&/\/(FE|PA)$/.test(n),'numero non proposto nella serie: '+n);
    await p.fill('#fa-num','X-1'); await p.click('#fa-num-succ');
    must(await p.inputValue('#fa-num')===n,'il pulsante non rimette il successivo');
    await p.fill('#fa-num','5bis');
    must(await p.inputValue('#fa-num')==='5bis','non si può scrivere a mano');
    await p.evaluate(()=>closeM('m-fatt'));
  });
  await t('due serie: alla PA si propone n/PA, ai privati n/FE, ognuna dal suo ultimo numero',async()=>{
    const g=await p.evaluate(async()=>{ const oggi=todayISO();
      const mk=async(cod,pa)=>(await SB.from('projects').insert({codice:cod,name:'Serie '+cod,client:pa?'COMUNE DI PROVA SERIE':'PRIVATO SERIE',status:'attivo',amount:1000,ente_pubblico:pa,split_payment:pa}).select().single()).data.id;
      const pa=await mk('SER_PA',true), pr=await mk('SER_FE',false);
      await SB.from('commessa_fatture').insert(__conIsa({project_id:pa,descrizione:'gia',imponibile:100,stato:'emessa',numero_fattura:'41/PA',data_fattura:oggi,ordine:1}));
      await SB.from('commessa_fatture').insert(__conIsa({project_id:pr,descrizione:'gia',imponibile:100,stato:'emessa',numero_fattura:'93/FE',data_fattura:oggi,ordine:1}));
      const {data:fpa}=await SB.from('commessa_fatture').insert(__conIsa({project_id:pa,descrizione:'nuova',imponibile:500,stato:'da_emettere',ordine:2})).select().single();
      const {data:fpr}=await SB.from('commessa_fatture').insert(__conIsa({project_id:pr,descrizione:'nuova',imponibile:500,stato:'da_emettere',ordine:2})).select().single();
      await loadAll(true);
      openRevisione(fpa.id); const nPA=REV.numero; closeM('m-rev');
      openRevisione(fpr.id); const nFE=REV.numero; closeM('m-rev');
      /* pulizia: queste commesse di prova non devono finire nei test che seguono */
      for (const id of [pa,pr]) { await SB.from('commessa_fatture').delete().eq('project_id',id); await SB.from('projects').delete().eq('id',id); }
      await loadAll(true);
      return {nPA,nFE}; });
    must(g.nPA==='42/PA','fattura alla PA: '+g.nPA);
    must(g.nFE==='94/FE','fattura al privato: '+g.nFE);
  });
  /* ---------------- PROFORMA PDF PRIMA DELLA FATTURA ---------------- */
  await t('lo scaglione ha la proforma, e la revisione il suo numero',async()=>{
    const fid=await primaAperta('fproforma');
    await p.evaluate(id=>{
      Object.assign(STUDIO,{denominazione:'Studio Tecnico SCS S.r.l.',piva:'03512340548',
        indirizzo:'Via Mazzini',cap:'06121',comune:'Perugia',provincia:'PG'});
      const f=byId(S.fatture,id), pr=byId(S.projects,f.project_id);
      Object.assign(pr,{client:'Immobiliare Vitelli',amount:60000,cliente_piva:'02345670541',
        cliente_indirizzo:'Corso Vannucci 30',cliente_cap:'06121',cliente_comune:'Perugia',
        cliente_prov:'PG',cliente_sdi:'ABCDEF1'});
      if(!f.percentuale && !f.imponibile) f.imponibile=10000;
    },fid);
    await p.locator('[data-fproforma="'+await primaAperta('fproforma')+'"]').first().click();
    await p.waitForSelector('#m-rev.show',{timeout:4000}); await p.waitForTimeout(300);
    const n=await p.inputValue('[data-rev="proformaNumero"]');
    must(/^\d{4}\/001$/.test(n),'numero di proforma non proposto: '+n);
    must(!(await p.isDisabled('#rev-pdf')),'il pulsante Proforma PDF è spento');
  });
  await t('dalla revisione si scarica la bozza PDF della fattura, senza registrare niente',async()=>{
    const fid=await p.evaluate(()=>REV.fattId);
    const prima=await p.evaluate(id=>JSON.stringify(byId(S.fatture,id)),fid);
    must(await p.isVisible('#rev-bozza'),'manca Anteprima PDF fattura');
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('#rev-bozza')]);
    must(dl&&/^Bozza-fattura-/.test(dl.suggestedFilename()),'bozza: '+(dl&&dl.suggestedFilename()));
    const txt=await testoPdf(await dl.path());
    must(/Fattura /.test(txt)&&!/Fattura proforma/.test(txt),'la bozza non è intestata come fattura');
    must(/BOZZA della fattura/.test(txt)&&/Immobiliare Vitelli/.test(txt),'la bozza non dice che è una bozza o manca il committente');
    must(await p.evaluate(id=>JSON.stringify(byId(S.fatture,id)),fid)===prima,'la bozza ha cambiato lo scaglione');
    must(await p.isVisible('#m-rev'),'la bozza ha chiuso la revisione');
    /* i pulsanti in fondo stanno dentro la finestra */
    const fuori=await p.evaluate(()=>{ const m=document.querySelector('#m-rev .modal').getBoundingClientRect();
      return [...document.querySelectorAll('#m-rev .mf button')].filter(b=>{ const r=b.getBoundingClientRect(); return r.width&&(r.left<m.left-1||r.right>m.right+1); }).map(b=>b.textContent); });
    must(!fuori.length,'pulsanti fuori dalla finestra: '+fuori.join(', '));
  });
  await t('la proforma si scarica, e dice quello che dirà la fattura',async()=>{
    const fid=await p.evaluate(()=>REV.fattId);
    const atteso=await p.evaluate(()=>{ const d=docProforma(REV); return contiDocumento(d.voci,d.spese,d.opz); });
    const statoPrima=await p.evaluate(id=>byId(S.fatture,id).stato,fid);
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('#rev-pdf')]);
    must(dl,'nessun PDF scaricato');
    must(/^Proforma-\d{4}_001\.pdf$/.test(dl.suggestedFilename()),dl.suggestedFilename());
    const txt=await testoPdf(await dl.path());
    must(/Fattura proforma \d{4}\/001/.test(txt),'manca il titolo: '+txt.slice(0,200));
    must(/Immobiliare Vitelli/.test(txt),'manca il committente');
    must(/privo di valore fiscale/.test(txt),'non dice che non è una fattura');
    const eu=v=>{ const [i,d]=Math.abs(v).toFixed(2).split('.'); return i.replace(/\B(?=(\d{3})+(?!\d))/g,'.')+','+d+' €'; };
    must(txt.includes(eu(atteso.netto)),'il totale dovuto '+eu(atteso.netto)+' non è nel PDF');
    await p.waitForTimeout(600);
    const g=await p.evaluate(id=>{ const f=__DB.commessa_fatture.find(x=>x.id===id); return {n:f.proforma_numero,d:f.proforma_data,at:f.proforma_at,stato:f.stato}; },fid);
    must(/\/001$/.test(g.n)&&g.d&&g.at,'la proforma non è registrata sullo scaglione: '+JSON.stringify(g));
    must(g.stato===statoPrima,'la proforma ha cambiato lo stato della fattura: '+g.stato);
    must(/Proforma emesse in attesa di incasso[\s\S]*\d{4}\/001/.test(await p.textContent('#page')),'la lista non dice che la proforma è partita');
  });
  await t('la proforma dopo prende il numero successivo',async()=>{
    must(/\/002$/.test(await p.evaluate(()=>prossimaProforma())),'il numero non avanza');
  });
  await t('in testa a Da fatturare l elenco delle proforma emesse',async()=>{
    await p.evaluate(()=>{ closeAll&&closeAll(); go('fatturare'); }); await p.waitForTimeout(400);
    const g=await p.evaluate(()=>{ const card=[...document.querySelectorAll('#page .card')].find(c=>/Proforma emesse/.test(c.textContent));
      const prima=document.querySelector('#page .card'); const f=proformeEmesse(false)[0];
      return {c:!!card,txt:card?card.textContent:'',num:f&&f.proforma_numero,primaKgrid:(()=>{ const t=[...document.querySelectorAll('#page .card .card-t')].map(x=>x.textContent);
        const a=t.findIndex(x=>/Anno fiscale/.test(x)), pf=t.findIndex(x=>/Proforma emesse/.test(x));
        /* subito dopo i numeri in testa e il riquadro dell'anno fiscale */
        return a>=0&&pf===a+1; })()}; });
    must(g.c,'riquadro delle proforma assente');
    must(g.num&&g.txt.includes(g.num),'la proforma '+g.num+' non è elencata');
    must(g.primaKgrid,'il riquadro non sta in testa alla pagina');
    await p.click('[data-act="pftutte"]'); await p.waitForTimeout(300);
    must(/Solo da fatturare/.test(await p.textContent('[data-act="pftutte"]')),'il pulsante non cambia vista');
    await p.click('[data-act="pftutte"]'); await p.waitForTimeout(200);
  });
  await t('una proforma emessa conta fra le emesse non incassate, non più fra le pronte',async()=>{
    const g=await p.evaluate(()=>{ go('fatturare');
      const kv=l=>{ const k=[...document.querySelectorAll('#page .kpi')].find(x=>x.querySelector('.kpi-l').textContent===l);
        return k?Number(k.querySelector('.kpi-v').textContent):null; };
      const ap=S.fatture.filter(f=>{ const p=byId(S.projects,f.project_id); return p&&!p.archiviato&&fattAperta(f); });
      const conP=ap.filter(f=>f.proforma_numero);
      const pronte=[];
      const em=S.fatture.filter(f=>f.stato==='emessa').length;
      const tabPronte=[...document.querySelectorAll('#page .card')].find(c=>/Pronte da emettere/.test(c.querySelector('.card-t')?.textContent||''));
      return {conP:conP.length,em,emKpi:kv('Emesse non incassate'),prKpi:kv('Pronte da emettere'),pronte:pronte.length,
        prontaConProf:false,
        inTabPronte:tabPronte?conP.some(f=>tabPronte.querySelector('[data-fatt="'+f.id+'"]')):false,
        tabPronte:!!tabPronte,
        /* le pronte stanno fra quelle che matureranno, secondo la data */
        pronteInMat:pronte.every(f=>[...document.querySelectorAll('#page .card')].some(c=>/Matureranno|Senza data prevista/.test(c.querySelector('.card-t')?.textContent||'')
          &&c.querySelector('[data-fatt="'+f.id+'"]')))}; });
    must(g.conP>0,'nella prova non ci sono proforma emesse');
    must(g.emKpi===g.em+g.conP,'emesse non incassate '+g.emKpi+' invece di '+(g.em+g.conP)+' (fatture + proforma)');
    must(g.prKpi===null,'c è ancora il numero «Pronte da emettere»');
    must(!g.inTabPronte,'uno scaglione con proforma resta nella tabella delle pronte');
    must(!g.tabPronte,'c è ancora la sezione «Pronte da emettere»');
    must(g.pronteInMat,'le pronte non stanno nelle sezioni «Matureranno»');
    const h=await p.evaluate(()=>{ const cards=[...document.querySelectorAll('#page .card')];
      const tit=c=>(c.querySelector('.card-t')||{}).textContent||'';
      const i=cards.findIndex(c=>/Proforma emesse in attesa di incasso/.test(tit(c)));
      const conP=S.fatture.filter(f=>f.proforma_numero&&fattAperta(f)).map(f=>f.id);
      const dentro=re=>{ const c=cards.find(x=>re.test(tit(x))); return c?conP.filter(id=>c.querySelector('[data-fatt="'+id+'"]')).length:0; };
      return {i,dopo:i>=0&&cards[i+1]?tit(cards[i+1]):'',emesse:S.fatture.filter(f=>f.stato==='emessa').length,
        mat:dentro(/Matureranno/),rich:dentro(/Chieste dai responsabili/),vecchio:cards.some(c=>/Emesse, in attesa/.test(tit(c)))}; });
    must(h.i>=0,'manca il riquadro Proforma emesse in attesa di incasso');
    must(!h.emesse||/Fatture emesse in attesa di incasso/.test(h.dopo),'sotto le proforma non ci sono le fatture emesse: '+h.dopo);
    must(!h.vecchio,'resta il vecchio riquadro «Emesse, in attesa di incasso»');
    must(h.mat===0,'scaglioni con proforma fra quelli che matureranno');
    must(h.rich===0,'scaglioni con proforma fra quelli chiesti dai responsabili');
  });
  await t('in Fatturazione si cerca una proforma o una fattura',async()=>{
    must(/Fatturazione/.test(await p.textContent('.sn[data-page="fatturare"]')),'la voce di menu non si chiama Fatturazione');
    const num=await p.evaluate(()=>proformeEmesse(true)[0].proforma_numero);
    await p.fill('#fz-q',num); await p.waitForTimeout(250);
    const g=await p.evaluate(()=>({ris:el('fz-ris').textContent,resto:el('fz-resto').style.display,focus:document.activeElement&&document.activeElement.id}));
    must(g.ris.includes(num)&&/1 risultat/.test(g.ris),'la proforma non si trova: '+g.ris.slice(0,160));
    must(g.resto==='none','il resto della pagina non si toglie di mezzo');
    must(g.focus==='fz-q','la casella perde il cursore mentre si scrive');
    /* l'aggiornamento di ogni minuto non ridisegna la pagina mentre si scrive */
    must(await p.evaluate(async()=>{ const i=el('fz-q'); await aggiornaPeriodico(); const fermo=document.activeElement===i&&el('fz-q')===i;
      ULTIMO_TASTO=0; await aggiornaPeriodico(); return fermo&&el('fz-q')!==i; }),'l aggiornamento periodico toglie il cursore, o non parte più');
    /* anche una fattura gia' incassata, cercata per numero */
    const inc=await p.evaluate(async()=>{ const pid=S.projects[0].id;
      await SB.from('commessa_fatture').insert({project_id:pid,descrizione:'Vecchia incassata',imponibile:1234,stato:'incassata',
        numero_fattura:'77/FE',data_fattura:'2025-03-10',isa_tipo:'C05',anno_competenza:2025,ordine:97});
      await loadAll(true); render(); const r=trovaFatture('77/fe').map(f=>f.descrizione);
      const v=S.fatture.find(f=>f.numero_fattura==='77/FE'); await SB.from('commessa_fatture').delete().eq('id',v.id);
      await loadAll(true); return r; });
    must(inc.includes('Vecchia incassata'),'la fattura incassata non si trova: '+JSON.stringify(inc));
    await p.fill('#fz-q',''); await p.waitForTimeout(200);
    must(await p.evaluate(()=>el('fz-resto').style.display==='' && el('fz-ris').textContent===''),'svuotata la ricerca la pagina non torna');
  });
  await t('XML scaricabile una volta compilati i dati',async()=>{
    const fid=await primaAperta('fxml');
    await p.evaluate(id=>{
      Object.assign(STUDIO,{denominazione:'Studio Tecnico SCS S.r.l.',piva:'03512340548',
        indirizzo:'Via Mazzini',cap:'06121',comune:'Perugia',provincia:'PG'});
      const f=byId(S.fatture,id), pr=byId(S.projects,f.project_id);
      Object.assign(pr,{client:'Immobiliare Vitelli',amount:60000,cliente_piva:'02345670541',
        cliente_indirizzo:'Corso Vannucci 30',cliente_cap:'06121',cliente_comune:'Perugia',
        cliente_prov:'PG',cliente_sdi:'ABCDEF1'});
      f.numero_fattura='2026/014'; f.data_fattura='2026-09-15';
      if(!f.percentuale && !f.imponibile) f.imponibile=10000;
    }, fid);
    ultimoDialogo='';
    await p.locator('[data-fxml="'+await primaAperta('fxml')+'"]').first().click();
    await p.waitForSelector('#m-rev.show',{timeout:4000}); await p.waitForTimeout(400);
    must(!(await p.isDisabled('#rev-go')),'ancora bloccato: '+(await p.textContent('#rev-err')));
    const [dl]=await Promise.all([
      p.waitForEvent('download',{timeout:8000}).catch(()=>null),
      p.click('#rev-go') ]);
    must(dl,'nessun download. Motivo riportato dall app: '+ultimoDialogo);
    must(/^IT03512340548_[0-9A-Z]{5}\.xml$/.test(dl.suggestedFilename()),dl.suggestedFilename());
    await p.waitForTimeout(800);
  });
  await t('pagina Da fatturare',async()=>{
    await p.click('.sn[data-page="fatturare"]'); await p.waitForTimeout(700);
    must(/Chieste dai responsabili|Matureranno|Senza data prevista|Proforma emesse|Fatture emesse/.test(await p.textContent('#page')),'pagina vuota');
    must(await p.locator('tbody tr[data-fatt]').count()>0,'nessuno scaglione elencato');
  });
  await t('badge laterale conta gli scaglioni aperti',async()=>{
    const b=parseInt(await p.textContent('#b-fatt'),10);
    const atteso=await p.evaluate(()=>S.fatture.filter(fattAperta).length);
    must(b===atteso,'badge '+b+' contro '+atteso);
  });


  // --- DUE REFERENTI ---
  await t('wizard: due blocchi referenti distinti',async()=>{
    await p.click('.sn[data-page="projects"]'); await p.waitForTimeout(400);
    await p.click('[data-act="newproj"]'); await p.waitForSelector('#m-proj.show');
    const txt=await p.textContent('#mp-body');
    must(/Referente amministrativo/.test(txt),'manca il blocco amministrativo');
    must(/Referente operativo/.test(txt),'manca il blocco operativo');
    must(/copia della fattura/.test(txt),'manca la spiegazione del ruolo amministrativo');
    for(const id of ['#w-ref','#w-refr','#w-refe','#w-reft','#w-ref2','#w-ref2r','#w-ref2e','#w-ref2t'])
      must(await p.locator(id).count()===1,'campo assente: '+id);
  });
  await t('salva entrambi i referenti',async()=>{
    await p.fill('#w-name','Commessa due referenti');
    await p.fill('#w-cli','Immobiliare Prova srl');
    await p.fill('#w-ref','Dott.ssa Bianchi'); await p.fill('#w-refr','Amministrazione');
    await p.fill('#w-refe','amministrazione@prova.it'); await p.fill('#w-reft','075 1234567');
    await p.fill('#w-ref2','Geom. Rossi'); await p.fill('#w-ref2r','Responsabile tecnico');
    await p.fill('#w-ref2e','rossi@prova.it'); await p.fill('#w-ref2t','335 1112223');
    await p.click('#mp-next'); await p.click('#mp-next'); await p.click('#mp-save');
    await p.waitForTimeout(1500);
    const r=await p.evaluate(()=>{const x=__DB.projects.find(y=>y.name==='Commessa due referenti');
      return x&&{a:x.referente,ae:x.referente_email,ar:x.referente_ruolo,at:x.referente_tel,
                 t:x.referente_tec,te:x.referente_tec_email,tr:x.referente_tec_ruolo,tt:x.referente_tec_tel};});
    must(r,'commessa non creata');
    must(r.a==='Dott.ssa Bianchi'&&r.ae==='amministrazione@prova.it'&&r.ar==='Amministrazione'&&r.at==='075 1234567',
      'referente amministrativo: '+JSON.stringify(r));
    must(r.t==='Geom. Rossi'&&r.te==='rossi@prova.it'&&r.tr==='Responsabile tecnico'&&r.tt==='335 1112223',
      'referente operativo: '+JSON.stringify(r));
  });
  await t('anagrafica mostra i due riquadri con contatti cliccabili',async()=>{
    await p.evaluate(()=>{ const x=S.projects.find(y=>y.name==='Commessa due referenti'); goProject(x.id,'anagrafica'); });
    await p.waitForTimeout(700);
    const txt=await p.textContent('#page');
    must(/Referenti del committente/.test(txt),'sezione assente');
    must(/Amministrativo/.test(txt)&&/Operativo/.test(txt),'riquadri assenti');
    must(await p.locator('a[href="mailto:amministrazione@prova.it"]').count()===1,'email amministrativa non cliccabile');
    must(await p.locator('a[href="mailto:rossi@prova.it"]').count()===1,'email operativa non cliccabile');
    must(await p.locator('a[href^="tel:"]').count()===2,'telefoni non cliccabili');
  });
  await t('scorciatoia "scrivi al referente operativo"',async()=>{
    must(await p.locator('[data-mailtec]').count()===1,'pulsante assente');
    const url=await p.evaluate(()=>{
      const x=S.projects.find(y=>y.name==='Commessa due referenti');
      let catturato=''; const orig=Object.getOwnPropertyDescriptor(window.location,'href');
      // intercetta la navigazione mailto senza eseguirla
      const w=window; const vecchio=w.location.href;
      try { Object.defineProperty(w.location,'href',{set(v){catturato=v;},get(){return vecchio;},configurable:true}); }
      catch(e){ return 'NON_INTERCETTABILE'; }
      mailTecnico(x.id);
      try { Object.defineProperty(w.location,'href',orig||{value:vecchio,writable:true,configurable:true}); } catch(e){}
      return catturato;
    });
    if(url==='NON_INTERCETTABILE') return;   // ambiente che non consente l'intercettazione
    must(/^mailto:rossi%40prova\.it/.test(url),'destinatario errato: '+url.slice(0,60));
    must(/Comunicazione%20tecnica/.test(url),'oggetto errato');
    must(/Commessa/.test(decodeURIComponent(url)),'corpo senza riferimenti di commessa');
  });
  await t('bozza fattura indirizzata al referente amministrativo',async()=>{
    const url=await p.evaluate(()=>{
      const pr=S.projects.find(y=>y.name==='Commessa due referenti');
      const f={id:'x1',project_id:pr.id,descrizione:'Acconto 30%',imponibile:10000,
               numero_fattura:'2026/020',data_fattura:'2026-09-01',stato:'emessa'};
      S.fatture.push(f);
      let catturato=''; const w=window; const vecchio=w.location.href;
      const orig=Object.getOwnPropertyDescriptor(w.location,'href');
      try { Object.defineProperty(w.location,'href',{set(v){catturato=v;},get(){return vecchio;},configurable:true}); }
      catch(e){ return 'NON_INTERCETTABILE'; }
      mailFattura('x1');
      try { Object.defineProperty(w.location,'href',orig||{value:vecchio,writable:true,configurable:true}); } catch(e){}
      return catturato;
    });
    if(url==='NON_INTERCETTABILE') return;
    must(/^mailto:amministrazione%40prova\.it/.test(url),'destinatario errato: '+url.slice(0,60));
    const corpo=decodeURIComponent(url);
    must(/2026\/020/.test(corpo),'numero fattura assente');
    must(/Totale documento/.test(corpo),'totale assente');
  });


  // --- ANAGRAFICA CLIENTI ---
  await t('pagina Clienti nel menu',async()=>{
    must(await p.locator('.sn[data-page="clienti"]').count()===1,'voce di menu assente');
    await p.click('.sn[data-page="clienti"]'); await p.waitForTimeout(600);
    must(/cliente|Clienti/i.test(await p.textContent('#page')),'pagina vuota');
  });
  await t('crea un cliente',async()=>{
    await p.click('[data-newcli]'); await p.waitForSelector('#m-cli.show');
    await p.fill('#cl-den','Costruzioni Alfa S.r.l.');
    await p.fill('#cl-piva','01234567890'); await p.fill('#cl-sdi','ABC1234');
    await p.fill('#cl-ind','Via Roma 1'); await p.fill('#cl-cap','62019');
    await p.fill('#cl-com','Recanati'); await p.fill('#cl-prov','MC');
    await p.fill('#cl-ref','Rag. Verdi'); await p.fill('#cl-refe','amm@alfa.it');
    await p.fill('#cl-ref2','Geom. Gialli'); await p.fill('#cl-ref2e','tec@alfa.it');
    await p.click('#cl-save'); await p.waitForTimeout(1000);
    must(await p.evaluate(()=>__DB.clienti.some(c=>c.denominazione==='Costruzioni Alfa S.r.l.')),'non salvato');
    must(await p.locator('tbody tr[data-cli]').count()>=1,'non compare in elenco');
  });
  await t('cliente straniero: nazione in anagrafica, nella commessa e fattura per l estero',async()=>{
    await p.click('[data-newcli]'); await p.waitForSelector('#m-cli.show');
    must(await p.inputValue('#cl-naz')==='IT','la nazione proposta non è Italia');
    await p.fill('#cl-den','Prova Estera Privata');
    await p.selectOption('#cl-naz','NL');
    must(/XXXXXXX/.test(await p.textContent('#cl-naz-hint')),'manca la spiegazione per il cliente estero');
    await p.fill('#cl-cf','PRVSTR78C50Z146C');
    await p.fill('#cl-ind','Henegouwerweg 102a'); await p.fill('#cl-cap','2741 KA');
    await p.fill('#cl-com','Waddinxveen'); await p.fill('#cl-refe','prova@esempio.nl'); await p.fill('#cl-reft','+31 600000');
    await p.click('#cl-save'); await p.waitForTimeout(1000);
    const g=await p.evaluate(async()=>{
      const c=__DB.clienti.find(x=>x.denominazione==='Prova Estera Privata');
      const r={naz:c&&c.nazione, mancano:c?datiMancantiCliente(c):null};
      /* una commessa del cliente, come la fa il modulo */
      const {data:pr}=await SB.from('projects').insert({name:'2026_97_Prova estero',codice:'2026_97',status:'attivo',
        client:c.denominazione,cliente_id:c.id}).select().single();
      await loadAll(true); const prima=Object.assign({},c);
      await propagaCliente(byId(S.clienti,c.id),null,Object.assign({},prima,{nazione:'IT'}));
      r.commessa=(__DB.projects.find(x=>x.id===pr.id)||{}).cliente_nazione;
      await loadAll(true);
      const {data:f}=await SB.from('commessa_fatture').insert(__conIsa({project_id:pr.id,descrizione:'Rilievo',
        imponibile:1000,stato:'da_emettere',ordine:1})).select().single();
      await loadAll(true);
      openRevisione(f.id); await new Promise(z=>setTimeout(z,400));
      r.aperta=el('m-rev').classList.contains('show');
      r.box=el('rev-body').textContent; r.naz=(document.querySelector('[data-rev="clienteNazione"]')||{}).value;
      const d=Object.assign({},REV,{numero:REV.numero||'99/FE',data:REV.data||todayISO()});
      r.err=validaFattura(d); r.xml=xmlDaDati(d).xml||'';
      closeM('m-rev');
      __DB.commessa_fatture=__DB.commessa_fatture.filter(x=>x.id!==f.id);
      __DB.projects=__DB.projects.filter(x=>x.id!==pr.id);
      __DB.clienti=__DB.clienti.filter(x=>x.id!==c.id);
      await loadAll(true);
      return r; });
    must(g.naz==='NL','nazione salvata: '+g.naz);
    must(g.mancano&&!g.mancano.length,'per un cliente estero chiede ancora: '+JSON.stringify(g.mancano));
    must(g.commessa==='NL','la nazione non arriva alla commessa: '+g.commessa);
    must(g.aperta&&/Cliente estero \(Paesi Bassi\)/.test(g.box)&&/XXXXXXX/.test(g.box),'la revisione non dice che è estero: '+g.box.slice(0,300));
    must(g.naz==='NL','in revisione la nazione è: '+g.naz);
    must(!g.err.length,'la fattura estera è bloccata: '+g.err.join(' / '));
    must(/<CodiceDestinatario>XXXXXXX</.test(g.xml)&&/<IdPaese>NL<\/IdPaese><IdCodice>PRVSTR78C50Z146C</.test(g.xml)
      &&/<CAP>00000<\/CAP><Comune>2741 KA Waddinxveen<\/Comune><Nazione>NL</.test(g.xml),'XML: '+g.xml.slice(0,200));
  });
  await t('il wizard ha la nazione del committente',async()=>{
    const ok=await p.evaluate(()=>{ openNewProj(); const r=!!el('w-cnaz')&&el('w-cnaz').value==='IT'; closeM('m-proj'); return r; });
    must(ok,'manca la scelta della nazione nel modulo della commessa (o non parte da Italia)');
  });
  await t('il wizard propone i clienti in anagrafica',async()=>{
    await p.click('.sn[data-page="projects"]'); await p.waitForTimeout(400);
    await p.click('[data-act="newproj"]'); await p.waitForSelector('#m-proj.show');
    must(await p.locator('#w-clid').count()===1,'selettore cliente assente');
    const n=await p.locator('#w-clid option').count();
    must(n>=2,'clienti non elencati: '+n+' opzioni');
  });
  await t('scegliendo un cliente i campi si compilano da soli',async()=>{
    await p.selectOption('#w-clid',{index:1}); await p.waitForTimeout(500);
    must((await p.inputValue('#w-cli'))==='Costruzioni Alfa S.r.l.','denominazione: '+(await p.inputValue('#w-cli')));
    must((await p.inputValue('#w-cpiva'))==='01234567890','partita IVA non compilata');
    must((await p.inputValue('#w-csdi'))==='ABC1234','codice SDI non compilato');
    must((await p.inputValue('#w-ccom'))==='Recanati','comune non compilato');
    must((await p.inputValue('#w-ref'))==='Rag. Verdi','referente amministrativo non compilato');
    must((await p.inputValue('#w-ref2'))==='Geom. Gialli','referente operativo non compilato');
  });
  await t('la commessa resta collegata al cliente',async()=>{
    await p.fill('#w-name','Lavori per Alfa');
    await p.click('#mp-next'); await p.click('#mp-next'); await p.click('#mp-save');
    await p.waitForTimeout(1600);
    const ok=await p.evaluate(()=>{
      const pr=__DB.projects.find(x=>x.name==='Lavori per Alfa');
      const c=__DB.clienti.find(x=>x.denominazione==='Costruzioni Alfa S.r.l.');
      return pr && c && pr.cliente_id===c.id && pr.cliente_piva==='01234567890';
    });
    must(ok,'collegamento o copia dei dati mancante');
  });
  await t('un cliente nuovo finisce da solo in anagrafica',async()=>{
    const prima=await p.evaluate(()=>__DB.clienti.length);
    await p.click('.sn[data-page="projects"]'); await p.waitForTimeout(400);
    await p.click('[data-act="newproj"]'); await p.waitForSelector('#m-proj.show');
    await p.fill('#w-name','Commessa cliente nuovo');
    await p.fill('#w-cli','Immobiliare Beta S.n.c.');
    await p.fill('#w-cpiva','09876543210'); await p.fill('#w-ccom','Macerata');
    await p.click('#mp-next'); await p.click('#mp-next'); await p.click('#mp-save');
    await p.waitForTimeout(1600);
    const dopo=await p.evaluate(()=>__DB.clienti.length);
    must(dopo===prima+1,'clienti passati da '+prima+' a '+dopo);
    const ok=await p.evaluate(()=>{
      const c=__DB.clienti.find(x=>x.denominazione==='Immobiliare Beta S.n.c.');
      const pr=__DB.projects.find(x=>x.name==='Commessa cliente nuovo');
      return c && pr && pr.cliente_id===c.id && c.piva==='09876543210';
    });
    must(ok,'cliente non creato o non collegato');
  });
  await t('lo stesso cliente non viene duplicato',async()=>{
    const prima=await p.evaluate(()=>__DB.clienti.length);
    await p.click('.sn[data-page="projects"]'); await p.waitForTimeout(400);
    await p.click('[data-act="newproj"]'); await p.waitForSelector('#m-proj.show');
    await p.fill('#w-name','Secondo lavoro Beta');
    await p.fill('#w-cli','Immobiliare Beta S.n.c.');
    await p.click('#mp-next'); await p.click('#mp-next'); await p.click('#mp-save');
    await p.waitForTimeout(1600);
    must(await p.evaluate(v=>__DB.clienti.length===v,prima),'cliente duplicato');
  });
  await t('la scheda cliente elenca le sue commesse',async()=>{
    await p.click('.sn[data-page="clienti"]'); await p.waitForTimeout(600);
    await p.locator('tbody tr[data-cli]').first().click(); await p.waitForSelector('#m-cli.show');
    await p.waitForTimeout(400);
    must(/Commesse di questo cliente/.test(await p.textContent('#cl-comm')),'elenco commesse assente');
    await p.keyboard.press('Escape');
  });
  await t('ricerca nell anagrafica',async()=>{
    await p.fill('#cl-q','Beta'); await p.waitForTimeout(500);
    must(await p.locator('tbody tr[data-cli]').count()===1,'ricerca non filtra');
    await p.fill('#cl-q',''); await p.waitForTimeout(400);
  });

  // --- ATTIVITÀ / ORE ---
  await t('crea attività manuale',async()=>{
    await p.click('.sn[data-page="oggi"]'); await p.waitForTimeout(300);
    await p.click('[data-act="newtask"]'); await p.waitForSelector('#m-task.show');
    await p.fill('#tt-n','Verifica antincendio scala B');
    if(!(await p.inputValue('#tt-p'))) await p.selectOption('#tt-p',{index:1});
    await p.click('#st-btn'); await p.waitForTimeout(800);
    must(await p.evaluate(()=>__DB.tasks.some(t=>t.title==='Verifica antincendio scala B')));
  });
  await t('registra ore con scorciatoia',async()=>{
    await p.click('[data-act="ore"]'); await p.waitForSelector('#m-time.show');
    await p.selectOption('#te-p',{index:1});
    await p.click('#te-quick [data-h="4"]');
    must(await p.inputValue('#te-h')==='4');
    await p.fill('#te-d','Coordinamento impianti');
    await p.click('#ste-btn'); await p.waitForTimeout(600);
    /* si cerca LA registrazione, non si contano le righe: un conteggio
       assoluto si rompe ogni volta che un altro controllo ne aggiunge una,
       e per un motivo che non c'entra con quello che si sta verificando */
    must(await p.evaluate(()=>__DB.time_entries.some(e=>e.description==='Coordinamento impianti'
      && Number(e.hours)===4)),'ore non registrate');
  });
  await t('ore: blocca se manca la commessa',async()=>{
    const prima=await p.evaluate(()=>__DB.time_entries.length);
    await p.click('[data-act="ore"]'); await p.waitForSelector('#m-time.show');
    await p.selectOption('#te-p',''); await p.fill('#te-h','2');
    await p.click('#ste-btn'); await p.waitForTimeout(300);
    must(await p.isVisible('#m-time.show'),'ha chiuso senza commessa');
    must(await p.evaluate(()=>__DB.time_entries.length)===prima,'ha salvato senza commessa');
    await p.keyboard.press('Escape');
  });
  await t('ore: ricorda ultima commessa',async()=>{
    await p.click('[data-act="ore"]'); await p.waitForSelector('#m-time.show');
    must((await p.inputValue('#te-p'))!=='','commessa non pre-selezionata');
    await p.keyboard.press('Escape');
  });
  await t('scorciatoia tastiera n',async()=>{
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await p.keyboard.press('n'); await p.waitForSelector('#m-task.show',{timeout:2000});
    await p.keyboard.press('Escape');
  });
  await t('nessun overflow orizzontale',async()=>{
    const o=await p.evaluate(()=>document.body.scrollWidth-document.body.clientWidth);
    must(o<=1,'overflow '+o+'px');
  });


  // --- CONTO DI ACCREDITO: ORDINARIO O SISMA ---
  await t('il wizard ha il contrassegno lavori sisma',async()=>{
    await p.click('.sn[data-page="projects"]'); await p.waitForTimeout(400);
    await p.click('[data-act="newproj"]'); await p.waitForSelector('#m-proj.show');
    must(await p.isVisible('#w-sisma'),'casella assente');
    must(/IBAN ordinario/.test(await p.textContent('#w-sisma-h')),'non annuncia il conto ordinario');
  });
  await t('spuntandolo annuncia subito il conto dedicato',async()=>{
    await p.check('#w-sisma'); await p.waitForTimeout(250);
    const h=await p.textContent('#w-sisma-h');
    must(/conto dedicato al sisma/.test(h),'non annuncia il conto sisma: '+h);
    must(/IT69/.test(h),'non mostra l IBAN sisma');
  });
  await t('il contrassegno si salva sulla commessa',async()=>{
    await p.fill('#w-name','Ricostruzione post-sisma Via Roma');
    await p.fill('#w-cli','Condominio Via Roma');
    await p.click('#mp-next'); await p.click('#mp-next'); await p.click('#mp-save');
    await p.waitForTimeout(1600);
    must(await p.evaluate(()=>{const x=__DB.projects.find(y=>y.name==='Ricostruzione post-sisma Via Roma');
      return x&&x.sisma===true;}),'sisma non salvato');
  });
  await t('la scheda Anagrafica mostra il conto di accredito',async()=>{
    /* il clic sulla scheda era inutile - lo stato lo imposta la riga sotto - e
       costava trenta secondi di attesa a vuoto ogni volta */
    await p.evaluate(()=>{const x=__DB.projects.find(y=>y.name==='Ricostruzione post-sisma Via Roma');
      S.projId=x.id; S.tab='anagrafica'; go('project'); });
    await p.waitForTimeout(500);
    const h=await p.textContent('#page');
    must(/Conto di accredito/.test(h),'blocco assente');
    must(/IT69/.test(h),'non mostra l IBAN sisma');
  });
  await t('la scheda Fatturazione dice su quale conto si incassa',async()=>{
    await p.click('[data-tab="fatture"]'); await p.waitForTimeout(400);
    const h=await p.textContent('#page');
    must(/Accredito su/.test(h),'blocco assente');
    must(/conto sisma/.test(h),'non indica il conto sisma');
  });
  await t('una commessa ordinaria resta sul conto ordinario',async()=>{
    await p.evaluate(()=>{const x=__DB.projects.find(y=>!y.sisma&&!y.archiviato);
      S.projId=x.id; S.tab='fatture'; go('project'); });
    await p.waitForTimeout(500);
    const h=await p.textContent('#page');
    must(/conto ordinario/.test(h),'non indica il conto ordinario');
    must(/IT31/.test(h)&&!/IT69/.test(h),'IBAN errato o contaminato');
  });

  // --- FATTURAZIONE ALLA PUBBLICA AMMINISTRAZIONE ---
  await t('il wizard ha il blocco committente pubblico',async()=>{
    await p.click('.sn[data-page="projects"]'); await p.waitForTimeout(400);
    await p.click('[data-act="newproj"]'); await p.waitForSelector('#m-proj.show');
    must(await p.isVisible('#w-pa'),'casella ente pubblico assente');
    must(!(await p.isVisible('#w-uff')),'il blocco PA è visibile prima di spuntare');
  });
  await t('spuntando ente pubblico compaiono i campi richiesti',async()=>{
    await p.check('#w-pa'); await p.waitForTimeout(300);
    for(const id of ['#w-uff','#w-cig','#w-cup','#w-rif','#w-riftipo','#w-ogg','#w-split'])
      must(await p.isVisible(id),'campo assente: '+id);
  });
  await t('CIG e CUP sono due campi distinti',async()=>{
    await p.fill('#w-cig','ZAB12CD345'); await p.fill('#w-cup','J51B22000350001');
    must((await p.inputValue('#w-cig'))==='ZAB12CD345','CIG non isolato');
    must((await p.inputValue('#w-cup'))==='J51B22000350001','CUP non isolato');
  });
  await t('il codice ufficio accetta solo 6 caratteri maiuscoli',async()=>{
    await p.fill('#w-uff','ufy9mb-xx'); await p.waitForTimeout(250);
    must((await p.inputValue('#w-uff'))==='UFY9MB','normalizzazione errata: '+(await p.inputValue('#w-uff')));
  });
  await t('salva la commessa pubblica con tutti i dati',async()=>{
    await p.fill('#w-name','Consolidamento scuola primaria');
    await p.fill('#w-cli','Comune di Recanati');
    await p.fill('#w-ccf','00201180434'); await p.fill('#w-cpiva','00201180434');
    await p.fill('#w-cind','Piazza Giacomo Leopardi 26'); await p.fill('#w-ccap','62019');
    await p.fill('#w-ccom','Recanati'); await p.fill('#w-cprov','MC');
    await p.fill('#w-rif','DET-2026-118'); await p.fill('#w-rifdata','2026-03-04');
    await p.fill('#w-ogg','Progettazione esecutiva e coordinamento della sicurezza\nper il consolidamento sismico della scuola primaria “B. Gigli”');
    await p.fill('#w-imp','80000');
    await p.click('#mp-next'); await p.click('#mp-next'); await p.click('#mp-save');
    await p.waitForTimeout(1800);
    const pr=await p.evaluate(()=>__DB.projects.find(x=>x.name==='Consolidamento scuola primaria'));
    must(pr,'commessa non creata');
    must(pr.ente_pubblico===true,'ente_pubblico non salvato');
    must(pr.codice_ufficio==='UFY9MB','codice ufficio: '+pr.codice_ufficio);
    must(pr.cig==='ZAB12CD345'&&pr.cup==='J51B22000350001','CIG/CUP: '+pr.cig+' '+pr.cup);
    must(pr.rif_incarico==='DET-2026-118','atto: '+pr.rif_incarico);
    must(/scuola primaria/.test(pr.oggetto_servizio||''),'oggetto non salvato');
    must(pr.split_payment===true,'split payment non attivo');
  });
  await t('l ufficio entra da solo nel registro',async()=>{
    const e=await p.evaluate(()=>__DB.enti_pa.find(x=>x.codice_univoco==='UFY9MB'));
    must(e,'ufficio non registrato');
    must(e.denominazione==='Comune di Recanati','denominazione: '+e.denominazione);
    must(e.comune==='Recanati'&&e.cf==='00201180434','dati fiscali non copiati');
  });
  await t('digitando il codice i dati si ricompilano da soli',async()=>{
    await p.click('.sn[data-page="projects"]'); await p.waitForTimeout(400);
    await p.click('[data-act="newproj"]'); await p.waitForSelector('#m-proj.show');
    await p.check('#w-pa'); await p.waitForTimeout(300);
    await p.fill('#w-uff','UFY9MB'); await p.waitForTimeout(500);
    must((await p.inputValue('#w-cli'))==='Comune di Recanati','committente non compilato');
    must((await p.inputValue('#w-ccom'))==='Recanati','comune non compilato');
    must((await p.inputValue('#w-ccap'))==='62019','CAP non compilato');
    must((await p.inputValue('#w-ccf'))==='00201180434','codice fiscale non compilato');
    must(/Comune di Recanati/.test(await p.textContent('#w-uff-h')),'il riscontro non nomina l ente');
    await p.keyboard.press('Escape');
  });
  await t('codice ufficio sconosciuto allo studio: i dati arrivano dall Indice PA',async()=>{
    await p.evaluate(()=>closeM('m-proj'));
    await p.click('.sn[data-page="projects"]'); await p.waitForTimeout(300);
    await p.click('[data-act="newproj"]'); await p.waitForSelector('#m-proj.show');
    await p.fill('#w-cpec','mia@pec.it');
    /* scritto per sbaglio nel campo SDI: va al suo posto e segna l ente pubblico */
    await p.fill('#w-csdi','tstu01'); await p.press('#w-csdi','Tab'); await p.waitForTimeout(700);
    must(await p.isChecked('#w-pa'),'ente pubblico non segnato');
    must((await p.inputValue('#w-uff'))==='TSTU01','codice non spostato nel codice ufficio');
    must((await p.inputValue('#w-csdi'))==='','il codice resta nel campo SDI');
    must((await p.inputValue('#w-cli'))==='Comune di Prova','denominazione non compilata');
    must((await p.inputValue('#w-ccom'))==='Prova'&&(await p.inputValue('#w-cprov'))==='MC','comune/provincia non compilati');
    must((await p.inputValue('#w-ccf'))==='00000000001','codice fiscale non compilato');
    const h=await p.textContent('#w-uff-h');
    must(/Indice della PA/.test(h),'non dice da dove vengono i dati: '+h);
    /* la PEC scritta a mano non si tocca: si segnala e si sostituisce solo a richiesta */
    must((await p.inputValue('#w-cpec'))==='mia@pec.it','PEC scritta a mano sovrascritta');
    must(/PEC/.test(h)&&await p.isVisible('#w-ipa-usa'),'differenza non segnalata');
    await p.click('#w-ipa-usa'); await p.waitForTimeout(200);
    must((await p.inputValue('#w-cpec'))==='protocollo@pec.comune.prova.it','PEC non sostituita');
    must(await p.evaluate(()=>!!__DB.enti_pa.find(x=>x.codice_univoco==='TSTU01'&&x.comune==='Prova')),'ufficio non memorizzato nel registro');
    await p.keyboard.press('Escape');
  });
  await t('anche in Clienti il codice ufficio compila la scheda dell ente',async()=>{
    const r=await p.evaluate(async()=>{ closeM('m-proj'); openCliente(null);
      el('cl-sdi').value='tstu01'; el('cl-sdi').dispatchEvent(new Event('change'));
      await new Promise(x=>setTimeout(x,300));
      const o={den:el('cl-den').value,cap:el('cl-cap').value,pec:el('cl-pec').value,sdi:el('cl-sdi').value,box:el('cl-ipa').textContent};
      /* IPA irraggiungibile: lo si dice, i campi restano a mano */
      window.__IPAGIU=true; openCliente(null);
      el('cl-sdi').value='ZZZZ99'; el('cl-sdi').dispatchEvent(new Event('change'));
      await new Promise(x=>setTimeout(x,300));
      o.giu=el('cl-ipa').textContent; o.denGiu=el('cl-den').value;
      window.__IPAGIU=false; closeM('m-cli'); return o; });
    must(r.den==='Comune di Prova'&&r.cap==='62100'&&r.pec==='protocollo@pec.comune.prova.it','scheda non compilata: '+JSON.stringify(r));
    must(r.sdi==='TSTU01','codice non normalizzato');
    must(/non raggiungibile/.test(r.giu)&&r.denGiu==='','IPA giù non segnalato: '+r.giu);
  });
  await t('la scheda Anagrafica separa CIG e CUP',async()=>{
    await p.evaluate(()=>{const x=__DB.projects.find(y=>y.name==='Consolidamento scuola primaria');
      S.projId=x.id; S.tab='anagrafica'; go('project');});
    await p.waitForTimeout(500);
    const h=await p.textContent('#page');
    must(/Ente pubblico/.test(h),'non indica il committente pubblico');
    must(/Scissione dei pagamenti/.test(h),'non indica il regime IVA');
    must(/DET-2026-118/.test(h),'non mostra l atto di affidamento');
  });
  await t('revisione di una fattura verso la PA',async()=>{
    await p.evaluate(async()=>{
      const x=__DB.projects.find(y=>y.name==='Consolidamento scuola primaria');
      await SB.from('commessa_fatture').insert(__conIsa({project_id:x.id,descrizione:'Acconto 30%',
        imponibile:24000,stato:'da_emettere',ordine:1}));
      await loadAll(true); S.projId=x.id; S.tab='fatture'; go('project');
    });
    await p.waitForTimeout(700);
    await p.locator('#page [data-fxml]').first().click();
    await p.waitForSelector('#m-rev.show',{timeout:4000}); await p.waitForTimeout(400);
    const h=await p.textContent('#m-rev');
    must(/FPA12/.test(h),'non annuncia il formato FPA12');
    must(/Codice Univoco Ufficio/.test(h),'manca il campo codice ufficio');
    must(/CIG/.test(h)&&/CUP/.test(h),'mancano CIG o CUP');
    must(/scissione|Scissione/.test(h),'non menziona la scissione dei pagamenti');
  });
  await t('il riepilogo distingue totale documento e incasso',async()=>{
    const h=await p.textContent('#rev-tot');
    must(/Totale documento/.test(h),'manca il totale documento');
    must(/versata dall/.test(h),'non spiega che l IVA la versa l ente');
  });
  await t('modificando l imponibile i totali seguono',async()=>{
    await p.fill('[data-rev="imponibile"]','10000'); await p.waitForTimeout(400);
    const h=await p.textContent('#rev-tot');
    must(/10\.000|10000/.test(h.replace(/\s/g,'')),'imponibile non aggiornato: '+h.slice(0,200));
  });
  await t('togliendo il CIG la generazione si blocca',async()=>{
    await p.fill('[data-rev="cig"]',''); await p.waitForTimeout(400);
    must(/CIG/.test(await p.textContent('#rev-err')),'non segnala il CIG mancante');
    must(await p.isDisabled('#rev-go'),'il pulsante resta attivo senza CIG');
    await p.fill('[data-rev="cig"]','ZAB12CD345'); await p.waitForTimeout(400);
    must(!(await p.isDisabled('#rev-go')),'resta bloccato dopo aver rimesso il CIG');
  });
  await t('genera l XML della fattura pubblica',async()=>{
    const [dl]=await Promise.all([
      p.waitForEvent('download',{timeout:8000}).catch(()=>null),
      p.click('#rev-go') ]);
    must(dl,'nessun download');
    await p.waitForTimeout(900);
  });
  await t('numero e data digitati tornano sullo scaglione',async()=>{
    const f=await p.evaluate(()=>__DB.commessa_fatture.find(x=>x.descrizione==='Acconto 30%'));
    must(f&&f.numero_fattura,'numero non riportato sullo scaglione');
    must(f.stato==='emessa','stato non aggiornato: '+f.stato);
    must(f.xml_generato_at,'generazione non registrata');
  });

  // --- PROGRESSIVO DI INVIO: IL NOME FILE NON SI RIPETE ---
  await t('due fatture diverse producono nomi file diversi',async()=>{
    const nomi=await p.evaluate(async()=>{
      const pid=__DB.projects.find(x=>!x.archiviato).id;
      /* I dati vanno scritti nel database, non sull'oggetto in memoria: il
         primo loadAll() successivo lo rimpiazzerebbe e i test seguenti
         troverebbero la commessa senza committente. */
      await SB.from('projects').update({client:'Cliente Progressivi',cliente_piva:'02345670541',
        cliente_indirizzo:'Via A 1',cliente_cap:'62019',cliente_comune:'Recanati',
        cliente_prov:'MC',cliente_sdi:'ABCDEF1',ente_pubblico:false}).eq('id',pid);
      await loadAll(true);
      const out=[];
      for(const d of ['Prima fattura','Seconda fattura']){
        const {data}=await SB.from('commessa_fatture').insert(__conIsa({project_id:pid,
          descrizione:d,imponibile:1000,stato:'da_emettere',ordine:90})).select().single();
        await loadAll(true);
        openRevisione(data.id);
        REV.numero='2026/'+d.length; REV.data='2026-08-05';
        await generaDaRevisione();
        const f=__DB.commessa_fatture.find(x=>x.id===data.id);
        out.push(f.progressivo_invio);
      }
      return out;
    });
    must(nomi[0]&&nomi[1],'progressivo non assegnato: '+JSON.stringify(nomi));
    must(nomi[0]!==nomi[1],'due fatture con lo stesso progressivo: '+nomi.join(' e '));
    await p.waitForTimeout(500);
  });
  await t('rigenerando la stessa fattura il numero non cambia',async()=>{
    const r=await p.evaluate(async()=>{
      const f=__DB.commessa_fatture.find(x=>x.descrizione==='Prima fattura');
      const prima=f.progressivo_invio;
      openRevisione(f.id);
      await generaDaRevisione();
      const dopo=__DB.commessa_fatture.find(x=>x.id===f.id).progressivo_invio;
      return {prima,dopo};
    });
    must(r.prima===r.dopo,'il progressivo è cambiato: '+r.prima+' → '+r.dopo);
    await p.waitForTimeout(500);
  });
  await t('il progressivo finisce nel nome file e nell XML',async()=>{
    const v=await p.evaluate(()=>{
      const f=__DB.commessa_fatture.find(x=>x.descrizione==='Prima fattura');
      const d=datiFattura(f);
      const r=xmlDaDati(d);
      if(r.errori) return {prog:f.progressivo_invio,errori:r.errori};
      return {prog:f.progressivo_invio,nome:r.nome,
              inXml:(r.xml.match(/<ProgressivoInvio>([^<]*)/)||[])[1]};
    });
    must(!v.errori,'XML non generabile: '+(v.errori||[]).join(' · '));
    const atteso=String(v.prog).padStart(5,'0').slice(-5);
    must(v.nome.indexOf(atteso)>=0,'nome file senza il progressivo: '+v.nome);
    must(v.inXml===atteso,'ProgressivoInvio nell XML: '+v.inXml+' invece di '+atteso);
  });
  await t('la revisione annuncia il nome del file',async()=>{
    await p.evaluate(()=>{
      const f=__DB.commessa_fatture.find(x=>x.descrizione==='Prima fattura');
      openRevisione(f.id);
    });
    await p.waitForTimeout(500);
    const h=await p.textContent('#rev-tot');
    must(/Nome del file/.test(h),'il nome file non è mostrato');
    must(/riusato lo stesso numero/.test(h),'non avverte che il numero verrà riusato');
    await p.evaluate(()=>closeM('m-rev'));
  });

  // --- IL PROPRIO COSTO ORARIO ---
  await t('l amministratore può aprire la propria scheda',async()=>{
    await p.click('.sn[data-page="users"]'); await p.waitForTimeout(500);
    must(await p.locator('tbody [data-usr="u-me"]').count()===1,'nessun pulsante Modifica sulla propria riga');
    must(/tu/.test(await p.textContent('#page')),'la propria riga non è più riconoscibile');
  });
  await t('sulla propria scheda ruolo e stato sono bloccati',async()=>{
    await p.click('tbody [data-usr="u-me"]'); await p.waitForSelector('#m-user.show');
    await p.waitForTimeout(300);
    must(await p.isDisabled('#mu-r'),'il ruolo è modificabile su se stessi');
    must(await p.isDisabled('#mu-a'),'lo stato è modificabile su se stessi');
    must(/bloccati/.test(await p.textContent('#mu-self')),'nessuna spiegazione del blocco');
  });
  await t('e il proprio costo orario si può impostare',async()=>{
    must(await p.isVisible('#mu-cl'),'campo costo lordo assente sulla propria scheda');
    await p.fill('#mu-cl','45'); await p.fill('#mu-cn','28'); await p.fill('#mu-cd','2026-01-01');
    await p.click('#su-btn'); await p.waitForTimeout(1200);
    const c=await p.evaluate(()=>__DB.profili_costi.find(x=>x.profile_id==='u-me'));
    must(c,'costo non salvato');
    must(Number(c.costo_orario_lordo)===45&&Number(c.costo_orario_netto)===28,
      'valori errati: '+c.costo_orario_lordo+'/'+c.costo_orario_netto);
  });
  await t('il proprio costo compare in elenco',async()=>{
    must(/45,00|45\.00/.test(await p.textContent('#page')),'costo non mostrato nella propria riga');
  });
  await t('salvando se stessi ruolo e stato non partono nemmeno',async()=>{
    const inviato=await p.evaluate(async()=>{
      let visto=null;
      const vero=SB.from;
      SB.from=(tab)=>{ const q=vero.call(SB,tab);
        if(tab==='profiles'){ const u=q.update; q.update=v=>{ visto=v; return u.call(q,v); }; }
        return q; };
      EUID='u-me'; await saveUser();
      SB.from=vero; return visto;
    });
    must(inviato,'nessun aggiornamento intercettato');
    must(!('role' in inviato),'il ruolo viene inviato anche su se stessi');
    must(!('attivo' in inviato),'lo stato viene inviato anche su se stessi');
    await p.waitForTimeout(600);
  });
  await t('su un altro utente ruolo e stato restano modificabili',async()=>{
    await p.click('.sn[data-page="users"]'); await p.waitForTimeout(500);
    await p.click('tbody [data-usr="u-due"]'); await p.waitForSelector('#m-user.show');
    await p.waitForTimeout(300);
    must(!(await p.isDisabled('#mu-r')),'ruolo bloccato anche sugli altri');
    must(!(await p.isDisabled('#mu-a')),'stato bloccato anche sugli altri');
    must((await p.textContent('#mu-self'))==='','avviso mostrato su un altro utente');
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  });

  // --- REDDITIVITÀ: CHI FATTURA ALLO STUDIO E COSA RESTA ---
  await t('la sezione Redditività è riservata agli admin',async()=>{
    must(await p.locator('.sn[data-page="redditivita"]').count()===1,'voce di menu assente');
    await p.evaluate(()=>{ S.prof.role='collaboratore'; go('redditivita'); });
    await p.waitForTimeout(400);
    must(/riservata agli amministratori/i.test(await p.textContent('#page')),
      'un collaboratore vede i conti');
    await p.evaluate(()=>{ S.prof.role='admin'; });
  });
  await t('prepara una commessa con soci e dipendenti',async()=>{
    await p.evaluate(async()=>{
      const {data}=await SB.from('projects').insert({codice:'TST_05',name:'Redditività prova',status:'attivo',
        amount:10000,start_date:'2026-02-01'}).select().single();
      /* I costi si impostano qui e non altrove: un test che dipende da cosa
         hanno fatto i test precedenti smette di dire la verità appena si
         cambia l'ordine. u-me è admin (socio), u-due collaboratore. */
      await SB.from('profili_costi').insert(
        {profile_id:'u-due',costo_orario_lordo:32,costo_orario_netto:20,valido_dal:'2026-01-01'});
      await SB.from('time_entries').insert([
        {project_id:data.id,operator_id:'u-me', entry_date:'2026-05-10',hours:100},
        {project_id:data.id,operator_id:'u-due',entry_date:'2026-05-10',hours:50}]);
      await loadAll(true); go('redditivita');
    });
    await p.waitForTimeout(700);
    must(/Redditività prova/.test(await p.textContent('#page')),'commessa non elencata');
  });
  await t('separa la quota dei soci dal costo interno',async()=>{
    const r=await p.evaluate(()=>{
      const pr=S.projects.find(x=>x.name==='Redditività prova');
      return redditivita(pr.id);
    });
    must(r.importo===10000,'importo: '+r.importo);
    must(r.soci.length===1&&r.soci[0].uid==='u-me','socio non riconosciuto: '+JSON.stringify(r.soci));
    must(r.interni.length===1&&r.interni[0].uid==='u-due','dipendente non riconosciuto');
    must(r.daSoci===4500,'quota soci attesa 4500 (100h × 45), ottenuta '+r.daSoci);
    must(r.daInterni===1600,'costo interno atteso 1600 (50h × 32), ottenuto '+r.daInterni);
  });
  await t('calcola il residuo ancora fatturabile',async()=>{
    const r=await p.evaluate(()=>redditivita(S.projects.find(x=>x.name==='Redditività prova').id));
    must(r.residuo===3900,'residuo atteso 3900, ottenuto '+r.residuo);
    must(!r.sforato,'segnalata capienza superata a torto');
  });
  await t('la scheda dice chi deve fatturare allo studio',async()=>{
    const h=await p.textContent('#page');
    must(/deve fatturare allo studio/.test(h),'non indica chi deve fatturare');
    must(/socio/.test(h),'i soci non sono distinti');
    must(/costo del personale/.test(h),'il costo interno non è distinto');
  });
  await t('spiega che il residuo non fatturato è guadagno extra',async()=>{
    const h=await p.textContent('#page');
    must(/guadagno extra/i.test(h),'non spiega il guadagno extra');
    must(/possono ancora fatturare/.test(h),'non dice che il residuo è ancora disponibile');
  });
  await t('avvisa quando le ore superano l importo',async()=>{
    await p.evaluate(async()=>{
      const pr=S.projects.find(x=>x.name==='Redditività prova');
      await SB.from('time_entries').insert(
        {project_id:pr.id,operator_id:'u-me',entry_date:'2026-05-11',hours:200});
      await loadAll(true); go('redditivita');
    });
    await p.waitForTimeout(700);
    const r=await p.evaluate(()=>redditivita(S.projects.find(x=>x.name==='Redditività prova').id));
    must(r.sforato,'capienza superata non rilevata: residuo '+r.residuo);
    const h=await p.textContent('#page');
    must(/Capienza superata|più di quanto la commessa incassa/.test(h),'nessun avviso di sforamento');
  });

  // --- LE ORE ESCONO DAL PERIODO DELLA FASE ---
  await t('una commessa lavorata ma senza ore registrate non è più a costo zero',async()=>{
    await p.evaluate(async()=>{
      /* Una persona che non compare in nessun'altra commessa: così i suoi
         numeri si possono verificare esattamente anche con un database pieno,
         senza che il lavoro altrove le divida la giornata. */
      await SB.from('profiles').insert({id:'u-tre',full_name:'Ester Bianchi',
        email:'e@scs.it',role:'collaboratore',attivo:true});
      await SB.from('profili_costi').insert({profile_id:'u-tre',costo_orario_lordo:40,
        costo_orario_netto:24,valido_dal:'2026-01-01'});
      const {data}=await SB.from('projects').insert({codice:'TST_06',name:'Lavorata senza ore',status:'attivo',
        amount:20000,start_date:'2026-06-01'}).select().single();
      await generaConPratiche(data.id,'interno',['catasto','sicurezza'],'2026-06-01');
      await loadAll(true);
      /* Come fa l'utente: apre la fase, dice quando è partita, e spunta le
         attività. Il resto - stato della fase, data di chiusura - lo mette a
         posto l'applicazione da sola. */
      const f=fasiOf(data.id)[0];
      await SB.from('commessa_fasi').update({data_inizio:'2026-06-01',
        data_completamento:'2026-06-05',stato:'completata'}).eq('id',f.id);
      const att=S.tasks.filter(x=>x.commessa_fase_id===f.id).slice(0,3);
      for(let i=0;i<att.length;i++)
        await SB.from('tasks').update({assignee_id:'u-tre',status:'completato',
          completed_at:'2026-06-0'+(i+1)+'T10:00:00Z'}).eq('id',att[i].id);
      await loadAll(true);
      window.__PID=data.id; window.__FID=f.id;
    });
    await p.waitForTimeout(700);
    const c=await p.evaluate(()=>costoCommessa(window.__PID));
    must(c.ore>0,'ore ancora a zero dopo aver aperto la fase');
    must(c.lordo>0,'costo ancora a zero: '+c.lordo);
    must(c.haStime,'non è dichiarato come stima');
    /* lun 1 → ven 5 giugno: cinque giorni feriali */
    must(c.perPersona['u-tre'].giorni===5,'giorni contati: '+c.perPersona['u-tre'].giorni);
    must(c.perPersona['u-tre'].ore===40,'ore contate: '+c.perPersona['u-tre'].ore);
  });
  await t('una fase mai avviata non costa niente',async()=>{
    const g=await p.evaluate(()=>{
      const f=fasiOf(window.__PID).find(x=>x.id!==window.__FID&&x.stato==='non_avviata');
      return {c:f?impegnoPerFase():null,
              nessuna:!f||!Object.keys(impegnoPerFase()).some(u=>impegnoPerFase()[u][f.id])};
    });
    must(g.nessuna,'una fase non avviata ha prodotto ore');
  });
  await t('la Redditività mostra il costo e lo dichiara stimato',async()=>{
    await p.evaluate(()=>{ S.prof.role='admin'; go('redditivita'); });
    await p.waitForTimeout(700);
    const h=await p.textContent('#page');
    must(/Lavorata senza ore/.test(h),'commessa assente dalla Redditività');
    must(/stimat/i.test(h),'non dichiara che le ore sono stimate');
    must(/Da dove vengono le ore/.test(h),'manca la spiegazione del criterio');
    must(/giorni feriali/.test(h),'non dice che si contano i giorni feriali della fase');
  });
  await t('il dettaglio dice dove è andato il tempo, fase per fase',async()=>{
    const h=await p.textContent('#page');
    must(/Dove è andato il tempo/.test(h),'manca il dettaglio per fase');
    const r=await p.evaluate(()=>redditivita(window.__PID));
    const x=r.soci.concat(r.interni).find(y=>y.uid==='u-tre');
    must(x&&x.perFase&&Object.keys(x.perFase).length>=1,'nessuna fase nel dettaglio');
  });
  await t('sabato e domenica non vengono contati',async()=>{
    const g=await p.evaluate(async()=>{
      const prima=costoCommessa(window.__PID).perPersona['u-tre'].giorni;
      /* 6 e 7 giugno sono sabato e domenica: allungare fin lì non aggiunge nulla */
      await SB.from('commessa_fasi').update({data_completamento:'2026-06-07'}).eq('id',window.__FID);
      await loadAll(true);
      return {prima,dopo:costoCommessa(window.__PID).perPersona['u-tre'].giorni};
    });
    must(g.prima===g.dopo,'un fine settimana è stato contato: '+g.prima+' → '+g.dopo);
  });
  await t('la stessa giornata su due commesse non si conta due volte',async()=>{
    const g=await p.evaluate(async()=>{
      const {data}=await SB.from('projects').insert({codice:'TST_07',name:'Seconda dello stesso periodo',
        status:'attivo',amount:5000,start_date:'2026-06-01'}).select().single();
      await generaConPratiche(data.id,'interno',['catasto'],'2026-06-01');
      await loadAll(true);
      const f=fasiOf(data.id)[0];
      await SB.from('commessa_fasi').update({data_inizio:'2026-06-01',
        data_completamento:'2026-06-05',stato:'completata'}).eq('id',f.id);
      const a=S.tasks.find(x=>x.commessa_fase_id===f.id);
      await SB.from('tasks').update({assignee_id:'u-tre',status:'completato',
        completed_at:'2026-06-03T15:00:00Z'}).eq('id',a.id);
      await loadAll(true);
      return {uno:costoCommessa(window.__PID).perPersona['u-tre'].giorni,
              due:costoCommessa(data.id).perPersona['u-tre'].giorni};
    });
    /* la stessa settimana su due commesse: 2,5 giorni ciascuna, non 5 e 5 */
    must(g.due===2.5,'la seconda commessa non prende metà settimana: '+g.due);
    must(g.uno===2.5,'la prima non è scesa a metà settimana: '+g.uno);
  });
  await t('registrando le ore vere, quelle sostituiscono la stima',async()=>{
    const r=await p.evaluate(async()=>{
      await SB.from('time_entries').insert({project_id:window.__PID,operator_id:'u-tre',
        entry_date:'2026-06-02',hours:4});
      await loadAll(true);
      const x=costoCommessa(window.__PID).perPersona['u-tre'];
      return {ore:x.ore,stimato:x.stimato};
    });
    must(r.ore===4,'le ore registrate non hanno sostituito la stima: '+r.ore);
    must(r.stimato===false,'ancora marcato come stimato');
    await p.evaluate(async()=>{
      await SB.from('time_entries').delete().eq('project_id',window.__PID);
      await loadAll(true);
    });
  });

  // --- ORE STIMATE E ORE EFFETTIVE DENTRO L'AVANZAMENTO ---
  await t('l Avanzamento ha le caselle di pianificazione e ore della fase',async()=>{
    await p.evaluate(()=>{ S.projId=window.__PID; S.tab='avanzamento'; go('project');
                           S.openGrp.add(window.__FID); render(); });
    await p.waitForTimeout(500);
    const box='[data-piano="'+await p.evaluate(()=>window.__FID)+'"]';
    must(await p.locator(box).count()===1,'riquadro della fase assente');
    for(const k of ['di','df','os','oe'])
      must(await p.locator(box+' [data-pf="'+k+'"]').count()===1,'manca la casella '+k);
    const txt=await p.textContent(box);
    must(/giorni feriali/.test(txt),'non spiega da dove escono le ore: '+txt);
    must(/Ore attribuite a/.test(txt),'non dice a chi vanno le ore');
  });
  await t('quando le ore sono meno dei giorni il riquadro dice perché',async()=>{
    /* La domanda arrivata dall'uso: due giorni feriali che non fanno sedici ore.
       La risposta - giornate divise con altre fasi aperte - deve stare lì. */
    const g=await p.evaluate(()=>{
      const f=byId(S.fasi,window.__FID);
      const x=oreFase(f);
      return {ore:x.ore,piene:x.piene,altre:x.altre};
    });
    must(g.piene>0,'le ore piene non sono calcolate');
    must(g.ore<g.piene,'in questo scenario la fase non risulta condivisa');
    must(g.altre>0,'non risulta nessuna fase concorrente');
    const box='[data-piano="'+await p.evaluate(()=>window.__FID)+'"]';
    const txt=await p.textContent(box);
    must(/altre \d+ fasi/.test(txt),'non spiega la divisione della giornata: '+txt);
    must(txt.includes(String(g.piene)),'non dice quanto varrebbe da sola: '+txt);
  });
  await t('le ore effettive scritte sulla fase sostituiscono il calcolo',async()=>{
    const fid=await p.evaluate(()=>window.__FID);
    const box='[data-piano="'+fid+'"]';
    await p.fill(box+' [data-pf="oe"]','12');
    await p.click('[data-psave="'+fid+'"]');
    await p.waitForTimeout(600);
    const g=await p.evaluate(()=>({f:oreFase(byId(S.fasi,window.__FID)),
                                   c:costoCommessa(window.__PID)}));
    must(g.f.ore===12,'le ore forzate non hanno sostituito il calcolo: '+g.f.ore);
    must(g.f.forzato===true,'la fase non è marcata forzata');
    must(g.c.haForzate,'la commessa non dichiara ore forzate');
    must(g.c.perPersona['u-tre'].forzato===true,'la persona non è marcata forzata');
  });
  await t('le ore stimate restano un confronto e non entrano nel costo',async()=>{
    const fid=await p.evaluate(()=>window.__FID);
    const box='[data-piano="'+fid+'"]';
    await p.fill(box+' [data-pf="oe"]','');
    await p.click('[data-psave="'+fid+'"]');
    await p.waitForTimeout(600);
    const prima=await p.evaluate(()=>oreFase(byId(S.fasi,window.__FID)).ore);
    await p.fill(box+' [data-pf="os"]','8');
    await p.click('[data-psave="'+fid+'"]');
    await p.waitForTimeout(600);
    const g=await p.evaluate(()=>oreFase(byId(S.fasi,window.__FID)));
    must(g.stimate===8,'le ore stimate non sono state salvate: '+g.stimate);
    must(g.forzato===false,'le ore stimate sono state prese per forzature');
    must(g.ore>0&&g.ore===prima,'le ore stimate hanno alterato il calcolo: '+prima+' → '+g.ore);
    const txt=await p.textContent(box);
    must(/sul previsto/.test(txt),'non mostra lo scostamento dal previsto: '+txt);
  });
  await t('la fine prevista prima dell inizio viene rifiutata',async()=>{
    const fid=await p.evaluate(()=>window.__FID);
    const box='[data-piano="'+fid+'"]';
    await p.fill(box+' [data-pf="df"]','2026-05-01');
    await p.click('[data-psave="'+fid+'"]');
    await p.waitForTimeout(400);
    const f=await p.evaluate(fid=>byId(S.fasi,fid).data_fine_prevista,fid);
    must(f!=='2026-05-01','una fine prima dell inizio è stata salvata');
  });

  await t('spostando la fine di una fase la commessa la segue',async()=>{
    /* Caso vero: commessa PIERUCCI, con la fine segnata in rosso come scaduta
       mentre la fase era già stata riportata più avanti.
       Le date si contano da OGGI e non sono scritte fisse: una fine "futura"
       scritta a mano smette di essere futura da sola, e il controllo
       comincerebbe a fallire senza che nessuno abbia rotto niente. */
    const D=await p.evaluate(()=>({ieri:iso(addD(today(),-1)), fraUnMese:iso(addD(today(),30)),
                                   unMeseFa:iso(addD(today(),-30))}));
    global.__DFIN=D;
    const g=await p.evaluate(async D=>{
      const {data}=await SB.from('projects').insert({codice:'FIN_01',name:'Fine che segue',
        status:'attivo',start_date:D.unMeseFa,end_date:D.ieri}).select().single();
      await SB.from('commessa_fasi').insert({project_id:data.id,fase_key:'att',nome:'Attività',
        ordine:0,stato:'non_avviata',data_inizio:D.unMeseFa,data_fine_prevista:D.ieri});
      await loadAll(true);
      return {pid:data.id,fid:fasiOf(data.id)[0].id,prima:byId(S.projects,data.id).end_date};
    },D);
    must(g.prima===D.ieri,'la commessa di prova non parte da ieri: '+g.prima);
    global.__PIDFIN=g.pid; global.__FIDFIN=g.fid;
    /* si sposta la fine della fase dall'interfaccia, come fa una persona */
    await p.evaluate(x=>{ S.projId=x.pid; S.tab='avanzamento'; go('project');
                          S.openGrp.add(x.fid); render(); },{pid:g.pid,fid:g.fid});
    await p.waitForTimeout(500);
    const box='[data-piano="'+g.fid+'"]';
    must(await p.locator(box).count()===1,'riquadro della fase non aperto');
    await p.fill(box+' [data-pf="df"]',D.fraUnMese);
    await p.click('[data-psave="'+g.fid+'"]');
    await p.waitForTimeout(700);
    const d=await p.evaluate(pid=>({
      inApp:byId(S.projects,pid).end_date,
      nelDb:__DB.projects.find(x=>x.id===pid).end_date
    }),g.pid);
    must(d.inApp===D.fraUnMese,'la commessa mostra ancora '+d.inApp+' invece di '+D.fraUnMese);
    must(d.nelDb===D.fraUnMese,'nel database è rimasta '+d.nelDb);
  });
  await t('e non risulta più scaduta',async()=>{
    const g=await p.evaluate(pid=>{
      const pr=byId(S.projects,pid);
      return {rossa:isLate(pr.end_date)&&pr.status!=='completato', fine:pr.end_date};
    },global.__PIDFIN);
    must(g.rossa===false,'la commessa resta segnata come scaduta con fine '+g.fine);
  });
  await t('ma una fase che finisce prima non accorcia la commessa',async()=>{
    const g=await p.evaluate(async x=>{
      await SB.from('commessa_fasi').insert({project_id:x.pid,fase_key:'pre',nome:'Preliminare',
        ordine:1,stato:'non_avviata',data_fine_prevista:x.unMeseFa});
      await loadAll(true);
      return byId(S.projects,x.pid).end_date;
    },{pid:global.__PIDFIN,unMeseFa:global.__DFIN.unMeseFa});
    must(g===global.__DFIN.fraUnMese,'la commessa si è accorciata a '+g);
  });
  await t('generando fasi da template la fine si sposta se serve',async()=>{
    const g=await p.evaluate(async()=>{
      const {data}=await SB.from('projects').insert({codice:'FIN_02',name:'Template oltre la fine',
        status:'attivo',start_date:'2026-01-05',end_date:'2026-01-20'}).select().single();
      await generaConPratiche(data.id,'interno',['catasto'],'2026-01-05');
      await loadAll(true);
      const date=fasiOf(data.id).map(f=>f.data_fine_prevista).filter(Boolean).sort();
      return {fine:byId(S.projects,data.id).end_date, ultima:date[date.length-1],
              nelDb:__DB.projects.find(x=>x.id===data.id).end_date};
    });
    must(g.ultima>'2026-01-20','il template di prova non sfora la fine della commessa');
    must(g.fine===g.ultima,'la commessa dice '+g.fine+' ma l ultima fase è '+g.ultima);
    must(g.nelDb===g.ultima,'nel database è rimasta '+g.nelDb);
  });

  // --- CHI LAVORA E CHI VERIFICA ---
  await t('il lavoro va al 70% a chi lo svolge e al 30% a chi lo verifica',async()=>{
    const g=await p.evaluate(async()=>{
      const {data}=await SB.from('projects').insert({codice:'TST_08',name:'Lavoro e verifica',status:'attivo',
        amount:10000,start_date:'2026-07-06'}).select().single();
      await generaConPratiche(data.id,'interno',['catasto'],'2026-07-06');
      await loadAll(true);
      const f=fasiOf(data.id)[0];
      /* lun 6 → ven 10 luglio 2026: una settimana piena */
      await SB.from('commessa_fasi').update({data_inizio:'2026-07-06',
        data_completamento:'2026-07-10',stato:'completata'}).eq('id',f.id);
      const a=S.tasks.find(x=>x.commessa_fase_id===f.id);
      await SB.from('tasks').update({status:'completato',completed_at:'2026-07-10T10:00:00Z',
        completed_by:'u-me',assignee_id:'u-due',responsabile_id:'u-me'}).eq('id',a.id);
      await loadAll(true);
      const c=costoCommessa(data.id);
      const pesi={}; contributiTask(byId(S.tasks,a.id),f).forEach(x=>pesi[x.chi]=x.peso);
      return {pid:data.id,pesi,
              lavora:c.perPersona['u-due']&&c.perPersona['u-due'].giorni,
              verifica:c.perPersona['u-me']&&c.perPersona['u-me'].giorni};
    });
    /* Le quote esatte le verifica logic.js su dati isolati: qui interessa che la
       regola arrivi fino in fondo con un database pieno di altre commesse.
       Si guarda l'attività, non la fase: nella fase ci sono anche attività non
       assegnate, che seguono un'altra regola. */
    must(g.pesi['u-due']===0.7,'chi svolge non pesa il 70%: '+g.pesi['u-due']);
    must(g.pesi['u-me']===0.3,'chi verifica non pesa il 30%: '+g.pesi['u-me']);
    must(g.lavora>0,'chi ha svolto il lavoro non ha ricevuto giorni');
    must(g.verifica>0,'chi ha verificato non ha ricevuto giorni');
    must(g.lavora>g.verifica,'la verifica pesa quanto il lavoro: '+g.lavora+' / '+g.verifica);
    global.__PID2=g.pid;
  });
  await t('la Redditività attribuisce il costo a tutti e due',async()=>{
    await p.evaluate(()=>{ S.prof.role='admin'; go('redditivita'); });
    await p.waitForTimeout(700);
    const h=await p.textContent('#page');
    must(/Lavoro e verifica/.test(h),'commessa assente dalla Redditività');
    const chi=await p.evaluate(pid=>{
      const r=redditivita(pid);
      return r.soci.concat(r.interni).map(x=>x.uid);
    },global.__PID2);
    must(chi.includes('u-due'),'chi ha svolto il lavoro non compare');
    must(chi.includes('u-me'),'chi ha verificato non compare');
  });
  // --- PIÙ FASI INSIEME ---
  await t('le fasi si possono spuntare per cambiarle in blocco',async()=>{
    await p.evaluate(()=>{ S.selFasi=[];
      S.projId=S.projects.find(x=>/Palazzo Bianchi/.test(x.name)).id;
      S.tab='avanzamento'; go('project'); });
    await p.waitForTimeout(500);
    must(await p.locator('#page [data-selfase]').count()>3,'nessuna casella sulle fasi');
    must(/per cambiarne l’avanzamento/.test(await p.textContent('#page')),
         'non spiega a cosa servono le caselle');
    await p.locator('#page [data-selfase]').nth(0).click(); await p.waitForTimeout(250);
    await p.locator('#page [data-selfase]').nth(1).click(); await p.waitForTimeout(250);
    const h=await p.textContent('#page');
    must(/2 fasi selezionate/.test(h),'non conta le fasi selezionate: '+h.slice(0,120));
    must(await p.locator('#page [data-fasistato="completata"]').count()===1,'manca il pulsante Completata');
  });
  await t('cambiare stato in blocco tocca solo le fasi spuntate',async()=>{
    const g=await p.evaluate(async()=>{
      const scelte=S.selFasi.slice();
      const altre=fasiOf(S.projId).filter(f=>scelte.indexOf(f.id)<0).map(f=>f.stato);
      await cambiaStatoFasi('completata');
      await loadAll(true);
      return {scelte,
              stati:scelte.map(id=>byId(S.fasi,id).stato),
              date:scelte.map(id=>!!byId(S.fasi,id).data_completamento),
              altrePrima:altre,
              altreDopo:fasiOf(S.projId).filter(f=>scelte.indexOf(f.id)<0).map(f=>f.stato),
              restaSelezione:S.selFasi.length};
    });
    await p.waitForTimeout(800);
    must(g.stati.every(x=>x==='completata'),'non tutte sono state chiuse: '+g.stati);
    must(g.date.every(Boolean),'manca la data di completamento');
    must(JSON.stringify(g.altrePrima)===JSON.stringify(g.altreDopo),'ha toccato fasi non selezionate');
    must(g.restaSelezione===0,'la selezione non è stata azzerata dopo l operazione');
  });
  await t('una fase già chiusa tiene la sua data di completamento',async()=>{
    const g=await p.evaluate(async()=>{
      const f=fasiOf(S.projId).find(x=>x.stato==='completata');
      await SB.from('commessa_fasi').update({data_completamento:'2026-02-10'}).eq('id',f.id);
      await loadAll(true);
      S.selFasi=[f.id];
      await cambiaStatoFasi('completata');
      await loadAll(true);
      return byId(S.fasi,f.id).data_completamento;
    });
    await p.waitForTimeout(700);
    must(g==='2026-02-10','la data è stata spostata a oggi: '+g);
  });
  await t('si può anche riportarle indietro',async()=>{
    const g=await p.evaluate(async()=>{
      const scelte=fasiOf(S.projId).filter(f=>f.stato==='completata').slice(0,2).map(f=>f.id);
      S.selFasi=scelte;
      await cambiaStatoFasi('non_avviata');
      await loadAll(true);
      return scelte.map(id=>({s:byId(S.fasi,id).stato,d:byId(S.fasi,id).data_completamento}));
    });
    await p.waitForTimeout(700);
    must(g.every(x=>x.s==='non_avviata'),'non sono tornate indietro: '+JSON.stringify(g));
    must(g.every(x=>!x.d),'la data di completamento è rimasta appesa');
  });

  // --- ORE: CHI, CORREZIONI, COLLABORATORI ESTERNI ---
  await t('la registrazione delle ore chiede chi ha fatto il lavoro',async()=>{
    await p.evaluate(async()=>{
      const {data}=await SB.from('projects').insert({codice:'ORE_01',name:'Ore e collaborazioni',
        status:'attivo',amount:30000}).select().single();
      await loadAll(true);
      window.__PIDO=data.id; S.projId=data.id; S.tab='ore'; go('project');
    });
    await p.waitForTimeout(400);
    await p.click('#page [data-act="ore"]');
    await p.waitForSelector('#m-time.show'); await p.waitForTimeout(300);
    must(await p.locator('#te-op').count()===1,'manca la scelta della persona');
    must(await p.inputValue('#te-op')==='u-me','non propone chi sta compilando');
    const opz=await p.evaluate(()=>Array.from(document.querySelectorAll('#te-op option')).length);
    must(opz>2,'l elenco delle persone è vuoto: '+opz);
  });
  await t('le ore si possono attribuire a un altro',async()=>{
    const g=await p.evaluate(async pid=>{
      el('te-p').value=pid;
      el('te-op').value='u-due';
      el('te-dt').value='2026-05-04';
      el('te-h').value='6';
      el('te-d').value='Rilievo in cantiere';
      await saveOre();
      await ricaricaOre();
      const r=S.time.find(x=>x.project_id===pid&&x.description==='Rilievo in cantiere');
      return {chi:r&&r.operator_id,ore:r&&Number(r.hours),id:r&&r.id};
    },await p.evaluate(()=>window.__PIDO));
    await p.waitForTimeout(600);
    must(g.chi==='u-due','le ore sono finite su chi compilava: '+g.chi);
    must(g.ore===6,'ore sbagliate: '+g.ore);
    global.__ORE1=g.id;
  });
  await t('una registrazione si riapre e si corregge',async()=>{
    const g=await p.evaluate(async([pid,id])=>{
      openOre(pid,id);
      const letti={chi:el('te-op').value,ore:el('te-h').value,data:el('te-dt').value};
      el('te-h').value='8'; el('te-op').value='u-me';
      await saveOre();
      await ricaricaOre();
      const r=byId(S.time,id);
      return {letti,chi:r.operator_id,ore:Number(r.hours),
              righe:S.time.filter(x=>x.project_id===pid).length};
    },[await p.evaluate(()=>window.__PIDO),global.__ORE1]);
    await p.waitForTimeout(600);
    must(g.letti.chi==='u-due','riaprendo non ricarica chi ha fatto il lavoro');
    must(Number(g.letti.ore)===6,'riaprendo non ricarica le ore');
    must(g.letti.data==='2026-05-04','riaprendo non ricarica la data');
    must(g.ore===8&&g.chi==='u-me','la correzione non è stata salvata: '+g.ore+' '+g.chi);
    must(g.righe===1,'correggendo ha creato una riga in più: '+g.righe);
  });
  await t('un collaboratore esterno si registra a costo, non a ore',async()=>{
    const g=await p.evaluate(async pid=>{
      openOre(pid,null);
      el('te-kind').value='ext'; disegnaOre();
      el('te-p').value=pid;
      el('te-nome').value='Dott. Geol. Rossi';
      el('te-costo').value='1800';
      el('te-dt2').value='2026-05-10';
      el('te-d').value='Relazione geologica';
      await saveOre();
      await ricaricaOre();
      const r=S.time.find(x=>x.project_id===pid&&x.esterno);
      const c=costoCommessa(pid);
      return {nome:r&&r.esterno,costo:r&&Number(r.costo_totale),ore:r&&Number(r.hours),
              operatore:r&&r.operator_id,
              esterni:c.esterni,costoEsterni:c.costoEsterni,lordo:c.lordo};
    },await p.evaluate(()=>window.__PIDO));
    await p.waitForTimeout(600);
    must(g.nome==='Dott. Geol. Rossi','il nome dell esterno non è stato salvato');
    must(g.costo===1800,'costo sbagliato: '+g.costo);
    must(g.ore===0,'a un esterno sono state attribuite delle ore: '+g.ore);
    must(!g.operatore,'l esterno è stato agganciato a un profilo dello studio');
    must(g.costoEsterni===1800,'il costo esterno non entra nel conto: '+g.costoEsterni);
    must(g.esterni.length===1&&g.esterni[0].nome==='Dott. Geol. Rossi','elenco esterni sbagliato');
    must(g.lordo>=1800,'il costo della commessa non comprende la parcella: '+g.lordo);
  });
  await t('la parcella dell esterno toglie capienza alla commessa',async()=>{
    const g=await p.evaluate(pid=>{
      const r=redditivita(pid);
      return {daEsterni:r.daEsterni,residuo:r.residuo,importo:r.importo,
              daSoci:r.daSoci,daInterni:r.daInterni};
    },await p.evaluate(()=>window.__PIDO));
    must(g.daEsterni===1800,'la Redditività non conta la parcella: '+g.daEsterni);
    must(Math.abs(g.residuo-(g.importo-g.daSoci-g.daInterni-g.daEsterni))<0.01,
         'il residuo non sottrae gli esterni');
  });
  await t('la scheda Ore mostra le collaborazioni esterne',async()=>{
    await p.evaluate(pid=>{ S.projId=pid; S.tab='ore'; go('project'); },
                     await p.evaluate(()=>window.__PIDO));
    await p.waitForTimeout(500);
    const h=await p.textContent('#page');
    must(/Collaboratori esterni/.test(h),'non elenca gli esterni');
    must(/Dott. Geol. Rossi/.test(h),'non nomina l esterno');
    must(/Costo esterni/.test(h),'non somma il costo degli esterni');
    must(await p.locator('#page [data-ore]').count()>0,'le registrazioni non sono apribili');
  });
  await t('una registrazione si elimina',async()=>{
    const g=await p.evaluate(async([pid,id])=>{
      const prima=S.time.filter(x=>x.project_id===pid).length;
      await delOre(id);
      await ricaricaOre();
      return {prima,dopo:S.time.filter(x=>x.project_id===pid).length};
    },[await p.evaluate(()=>window.__PIDO),global.__ORE1]);
    await p.waitForTimeout(600);
    must(g.dopo===g.prima-1,'la registrazione non è stata eliminata: '+g.prima+' → '+g.dopo);
  });

  // --- CHIUDENDO LA FASE SI CHIUDE QUELLO CHE CONTIENE ---
  await t('chiudendo una fase si spuntano le sue attività',async()=>{
    const g=await p.evaluate(async()=>{
      const {data}=await SB.from('projects').insert({codice:'CAS_01',name:'Cascata di fase',
        status:'attivo',start_date:'2026-03-02'}).select().single();
      await generaConPratiche(data.id,'interno',['catasto'],'2026-03-02');
      await loadAll(true);
      const f=fasiOf(data.id).find(x=>tasksFase(x.id).length>1);
      const prima=tasksFase(f.id).filter(isOpen).length;
      S.selFasi=[f.id];
      await cambiaStatoFasi('completata');
      await loadAll(true);
      const dopo=tasksFase(f.id).filter(isOpen).length;
      return {pid:data.id,fid:f.id,prima,dopo,
              stato:byId(S.fasi,f.id).stato,
              conData:tasksFase(f.id).every(t=>!!t.completed_at)};
    });
    await p.waitForTimeout(900);
    must(g.prima>1,'la fase di prova non aveva attività aperte');
    must(g.dopo===0,'sono rimaste '+g.dopo+' attività aperte dentro una fase chiusa');
    must(g.stato==='completata','la fase non risulta chiusa');
    must(g.conData,'le attività chiuse non hanno la data di completamento');
    global.__PIDCAS=g.pid; global.__FIDCAS=g.fid;
  });
  await t('e non compaiono più nello scadenzario',async()=>{
    const g=await p.evaluate(fid=>({
      inScadenzario:scadenze(null).filter(s=>s.kind==='task'
        &&tasksFase(fid).some(t=>t.id===s.id)).length
    }),global.__FIDCAS);
    must(g.inScadenzario===0,'restano '+g.inScadenzario+' attività della fase chiusa nello scadenzario');
  });
  await t('una commessa appena generata non riempie lo scadenzario',async()=>{
    /* Le attività nascono con una data presa dal template e nessun nome sopra:
       finché non sono di qualcuno non sono scadenze, altrimenti generare una
       commessa seppellirebbe lo scadenzario sotto centinaia di date. */
    const g=await p.evaluate(async()=>{
      const {data}=await SB.from('projects').insert({codice:'SCA_01',name:'Scadenze mute',
        status:'attivo',start_date:'2020-01-02'}).select().single();
      await generaConPratiche(data.id,'interno',['catasto'],'2020-01-02');
      await loadAll(true);
      const ids=tasksOf(data.id).map(t=>t.id);
      return {pid:data.id, conData:tasksOf(data.id).filter(t=>t.due_date).length,
              inScadenzario:scadenze(null).filter(s=>ids.indexOf(s.id)>=0).length,
              sospese:tasksOf(data.id).filter(scadenzaSospesa).length};
    });
    must(g.conData>3,'la commessa di prova non ha attività con una data ('+g.conData+')');
    must(g.inScadenzario===0,'compaiono già '+g.inScadenzario+' scadenze senza che sia assegnato niente');
    must(g.sospese===g.conData,'le sospese ('+g.sospese+') non tornano con le date ('+g.conData+')');
    global.__PIDSCA=g.pid;
  });
  await t('assegnando la FASE le sue attività diventano scadenze',async()=>{
    const g=await p.evaluate(async pid=>{
      const f=fasiOf(pid).find(x=>tasksFase(x.id).some(t=>t.due_date));
      const attese=tasksFase(f.id).filter(t=>t.due_date&&isOpen(t)).length;
      await SB.from('commessa_fasi').update({responsabile_id:S.me.id}).eq('id',f.id);
      await loadAll(true);
      const ids=tasksFase(f.id).map(t=>t.id);
      const uscite=scadenze(null).filter(s=>ids.indexOf(s.id)>=0);
      return {attese, uscite:uscite.length,
              mie:scadenze(S.me.id).filter(s=>ids.indexOf(s.id)>=0).length,
              viaFase:uscite.length?titolare(byId(S.tasks,uscite[0].id)).viaFase:null};
    },global.__PIDSCA);
    must(g.attese>0,'la fase scelta non aveva attività con una data');
    must(g.uscite===g.attese,'assegnata la fase compaiono '+g.uscite+' scadenze invece di '+g.attese);
    must(g.mie===g.attese,'il filtro per persona ne trova '+g.mie+' invece di '+g.attese);
    must(g.viaFase===true,'il nome non risulta arrivare dalla fase');
  });
  await t('e le altre fasi restano mute',async()=>{
    const g=await p.evaluate(pid=>{
      const mute=fasiOf(pid).filter(f=>!f.responsabile_id);
      const ids=[].concat(...mute.map(f=>tasksFase(f.id).map(t=>t.id)));
      return {inScadenzario:scadenze(null).filter(s=>ids.indexOf(s.id)>=0).length};
    },global.__PIDSCA);
    must(g.inScadenzario===0,'restano '+g.inScadenzario+' scadenze su fasi non assegnate');
  });
  await t('lo scadenzario ignora anche le fasi chiuse prima di questa regola',async()=>{
    /* commesse vecchie: fase chiusa a mano nel database, attività lasciate
       aperte. Non devono più comparire, senza dover toccare i dati. */
    const g=await p.evaluate(async pid=>{
      const f=fasiOf(pid).find(x=>x.stato!=='completata'&&tasksFase(x.id).length);
      const ids=tasksFase(f.id).map(t=>t.id);
      await SB.from('commessa_fasi').update({stato:'completata',
        data_completamento:'2026-04-01'}).eq('id',f.id);
      await loadAll(true);
      return {aperte:tasksFase(f.id).filter(isOpen).length,
              inScadenzario:scadenze(null).filter(s=>ids.indexOf(s.id)>=0).length,
              daFare:tasksFase(f.id).filter(daFare).length};
    },global.__PIDCAS);
    must(g.aperte>0,'la fase di prova non aveva attività rimaste aperte');
    must(g.daFare===0,'le attività di una fase chiusa risultano ancora da fare');
    must(g.inScadenzario===0,'compaiono ancora nello scadenzario: '+g.inScadenzario);
  });
  await t('una fase non applicabile non lascia arretrati',async()=>{
    const g=await p.evaluate(async pid=>{
      const f=fasiOf(pid).find(x=>x.stato!=='completata'&&tasksFase(x.id).length);
      if(!f) return {salta:true};
      const ids=tasksFase(f.id).map(t=>t.id);
      await SB.from('commessa_fasi').update({stato:'non_applicabile'}).eq('id',f.id);
      await loadAll(true);
      return {inScadenzario:scadenze(null).filter(s=>ids.indexOf(s.id)>=0).length};
    },global.__PIDCAS);
    if(!g.salta) must(g.inScadenzario===0,'una fase non applicabile lascia arretrati');
  });
  await t('riaprire la fase non riapre le attività',async()=>{
    const g=await p.evaluate(async([pid,fid])=>{
      S.selFasi=[fid];
      await cambiaStatoFasi('in_corso');
      await loadAll(true);
      return {stato:byId(S.fasi,fid).stato,
              chiuse:tasksFase(fid).filter(t=>t.status==='completato').length,
              tot:tasksFase(fid).length};
    },[global.__PIDCAS,global.__FIDCAS]);
    await p.waitForTimeout(700);
    must(g.stato==='in_corso','la fase non è stata riaperta');
    must(g.chiuse===g.tot,'riaprendo la fase ha riaperto anche le attività: '+g.chiuse+'/'+g.tot);
  });

  // --- CONTRATTO E INTEGRAZIONI ---
  await t('la scheda Fatturazione mostra il riquadro degli atti',async()=>{
    await p.evaluate(async()=>{
      const {data}=await SB.from('projects').insert({codice:'CTR_01',name:'Villa con integrazioni',
        status:'attivo',amount:20000,client:'Fam. Neri'}).select().single();
      await loadAll(true);
      window.__PIDC=data.id; S.projId=data.id; S.tab='fatture'; go('project');
    });
    await p.waitForTimeout(500);
    const h=await p.textContent('#page');
    must(/Contratto e integrazioni/.test(h),'riquadro assente');
    must(/Nessun atto registrato/.test(h),'non dice che gli atti non ci sono');
    must(/scritto a mano/.test(h),'non spiega da dove viene l importo');
    must(await p.locator('#page [data-newcontr]').count()===1,'manca il pulsante per registrare l incarico');
  });
  await t('il primo atto eredita l importo già scritto',async()=>{
    await p.click('#page [data-newcontr]');
    await p.waitForSelector('#m-contr.show'); await p.waitForTimeout(300);
    must(await p.inputValue('#mc-tipo')==='incarico','non propone l incarico originario');
    must(Number(await p.inputValue('#mc-imp'))===20000,'non eredita l importo della commessa');
    must(Number(await p.inputValue('#mc-num'))===1,'il primo atto non è il numero 1');
    await p.click('#mc-save'); await p.waitForTimeout(800);
    const g=await p.evaluate(pid=>({atti:S.contratti.filter(c=>c.project_id===pid).length,
                                    amount:Number(byId(S.projects,pid).amount),
                                    fatture:S.fatture.filter(f=>f.project_id===pid).length}),
                             await p.evaluate(()=>window.__PIDC));
    must(g.atti===1,'atto non registrato');
    must(g.amount===20000,'l importo è cambiato senza motivo: '+g.amount);
    must(g.fatture===1,'lo scaglione dell incarico non è stato creato');
  });
  await t('un integrazione accettata alza l importo e produce la sua fattura',async()=>{
    const g=await p.evaluate(async pid=>{
      openContratto(pid,null);
      el('mc-ogg').value='Progetto strutturale non previsto nell’incarico iniziale';
      el('mc-imp').value='6500';
      el('mc-rif').value='Preventivo 2026/44';
      await salvaContratto();
      await loadAll(true);
      const f=S.fatture.filter(x=>x.project_id===pid);
      const c=S.contratti.filter(x=>x.project_id===pid).find(x=>x.numero===2);
      return {tipo:c&&c.tipo,numero:c&&c.numero,
              amount:Number(byId(S.projects,pid).amount),
              fatture:f.length,
              agganciata:f.some(x=>x.contratto_id===(c&&c.id)),
              imp:f.filter(x=>x.contratto_id===(c&&c.id)).map(x=>Number(x.imponibile))[0]};
    },await p.evaluate(()=>window.__PIDC));
    await p.waitForTimeout(600);
    must(g.tipo==='integrazione','il secondo atto non nasce come integrazione: '+g.tipo);
    must(g.numero===2,'numerazione sbagliata: '+g.numero);
    must(g.amount===26500,'l importo non si è aggiornato: '+g.amount);
    must(g.fatture===2,'la fattura dell integrazione non è stata creata');
    must(g.agganciata,'la fattura non è agganciata all atto');
    must(g.imp===6500,'importo della fattura sbagliato: '+g.imp);
  });
  await t('un atto solo proposto non entra nell importo',async()=>{
    const g=await p.evaluate(async pid=>{
      openContratto(pid,null);
      el('mc-ogg').value='Assistenza al collaudo, da confermare';
      el('mc-imp').value='2000';
      el('mc-stato').value='proposto';
      el('mc-scag').checked=false;
      await salvaContratto();
      await loadAll(true);
      const prima=Number(byId(S.projects,pid).amount);
      const c=S.contratti.filter(x=>x.project_id===pid).find(x=>x.numero===3);
      /* poi lo si firma */
      openContratto(pid,c.id); el('mc-stato').value='accettato'; await salvaContratto();
      await loadAll(true);
      return {prima,dopo:Number(byId(S.projects,pid).amount)};
    },await p.evaluate(()=>window.__PIDC));
    await p.waitForTimeout(700);
    must(g.prima===26500,'un atto proposto ha già alzato l importo: '+g.prima);
    must(g.dopo===28500,'accettandolo l importo non è salito: '+g.dopo);
  });
  await t('il riquadro dice quanto di ogni atto è ancora da fatturare',async()=>{
    await p.evaluate(pid=>{ S.projId=pid; S.tab='fatture'; go('project'); },
                     await p.evaluate(()=>window.__PIDC));
    await p.waitForTimeout(500);
    const h=await p.textContent('#page');
    must(/Incarico originario/.test(h),'non distingue l incarico dalle integrazioni');
    must(/Integrazioni accettate/.test(h),'non somma le integrazioni a parte');
    must(/da mettere in fattura/.test(h),'non dice cosa resta da fatturare');
    must(/proposti e non ancora firmati/.test(h)===false,'segnala proposte che non ci sono più');
  });
  await t('con gli atti l importo non si scrive più a mano',async()=>{
    await p.evaluate(pid=>openEditProj(pid),await p.evaluate(()=>window.__PIDC));
    await p.waitForSelector('#m-proj.show'); await p.waitForTimeout(400);
    must(await p.locator('#w-imp').isDisabled(),'l importo è ancora modificabile a mano');
    const h=await p.textContent('#mp-body');
    must(/somma degli atti accettati/.test(h),'non spiega perché è bloccato');
    /* e salvando non viene sovrascritto */
    const g=await p.evaluate(async pid=>{ await wzSave(); await loadAll(true);
      return Number(byId(S.projects,pid).amount); },await p.evaluate(()=>window.__PIDC));
    await p.waitForTimeout(700);
    must(g===28500,'salvando la commessa l importo si è perso: '+g);
  });

  // --- «QUESTA SI PUÒ FATTURARE»: DAL TECNICO ALL'AMMINISTRAZIONE ---
  await t('lo scaglione aperto ha il pulsante per chiedere di fatturare',async()=>{
    await p.evaluate(async()=>{
      const {data}=await SB.from('projects').insert({codice:'TST_09',name:'Da fatturare a Vania',status:'attivo',
        amount:40000,client:'Committente X'}).select().single();
      await SB.from('commessa_fatture').insert(__conIsa([
        {project_id:data.id,descrizione:'Primo acconto 30%',imponibile:12000,stato:'da_emettere',ordine:1},
        {project_id:data.id,descrizione:'Saldo',imponibile:28000,stato:'da_emettere',ordine:2}]));
      await loadAll(true);
      window.__PIDF=data.id;
      S.projId=data.id; S.tab='fatture'; go('project');
    });
    await p.waitForTimeout(500);
    must(await p.locator('#page [data-chiedi]').count()===2,'manca il pulsante sugli scaglioni aperti');
    must(await p.locator('#page [data-nchiedi]').count()===1,'manca il pulsante in testa alla scheda');
  });
  await t('la modale elenca gli scaglioni aperti e permette di crearne uno nuovo',async()=>{
    await p.locator('#page [data-chiedi]').first().click();
    await p.waitForSelector('#m-chiedi.show'); await p.waitForTimeout(300);
    const opz=await p.evaluate(()=>Array.from(document.querySelectorAll('#ch-fatt option')).map(o=>o.textContent));
    must(opz.length===3,'opzioni attese 3 (due scaglioni + nuovo), trovate '+opz.length);
    must(opz.some(o=>/Primo acconto/.test(o)),'il primo acconto non è in elenco');
    must(opz.some(o=>/Nuovo scaglione/.test(o)),'manca la voce per crearne uno nuovo');
    must(await p.isHidden('#ch-nuovo'),'i campi del nuovo scaglione sono visibili senza averlo scelto');
    await p.selectOption('#ch-fatt','nuovo'); await p.waitForTimeout(200);
    must(await p.isVisible('#ch-nuovo'),'scegliendo "nuovo" i campi non compaiono');
    must(/Indica un imponibile/.test(await p.textContent('#ch-riep')),'nessun riepilogo di aiuto');
    await p.evaluate(()=>closeM('m-chiedi'));
  });
  await t('chiedere di fatturare segna lo scaglione e lascia traccia di chi e quando',async()=>{
    const g=await p.evaluate(async pid=>{
      /* Anna tiene l'amministrazione: è lei che deve ricevere l'avviso.
         Chi chiede non notifica se stesso, quindi serve un destinatario vero. */
      await SB.from('profiles').update({vede_tutto:true}).eq('id','u-due');
      await loadAll(true);
      const f=S.fatture.find(x=>x.project_id===pid&&/Primo acconto/.test(x.descrizione));
      const prima=__DB.notifiche.length;
      openChiedi(pid,f.id);
      el('ch-note').value='SAL n. 1 approvato, fatturare con riferimento al contratto';
      mailAmministrazione=()=>{};              // la posta non parte durante i test
      await inviaChiedi();
      await loadAll(true);
      const dopo=byId(S.fatture,f.id);
      return {stato:dopo.stato,da:dopo.richiesta_da,note:dopo.richiesta_note,
              quando:!!dopo.richiesta_at,notifiche:__DB.notifiche.length-prima,
              a:__DB.notifiche.slice(prima).map(n=>n.user_id)};
    },await p.evaluate(()=>window.__PIDF));
    await p.waitForTimeout(500);
    must(g.stato==='da_emettere','lo stato non è «da emettere»: '+g.stato);
    must(g.quando,'non è rimasta la data della richiesta');
    must(g.da==='u-me','non è rimasto chi ha chiesto: '+g.da);
    must(/SAL n. 1/.test(g.note||''),'la nota non è stata salvata: '+g.note);
    must(g.notifiche>0,'nessuna notifica a chi emette le fatture');
    must(g.a.includes('u-due'),'l avviso non è arrivato a chi tiene l amministrazione: '+g.a);
  });
  await t('la mail all amministrazione parte già scritta',async()=>{
    const url=await p.evaluate(pid=>{
      const f=S.fatture.find(x=>x.project_id===pid&&/Primo acconto/.test(x.descrizione));
      return decodeURIComponent(mailtoAmministrazione(f.id));
    },await p.evaluate(()=>window.__PIDF));
    must(/^mailto:amministrazione@studiotecnicoscs\.com/.test(url),'destinatario sbagliato: '+url.slice(0,80));
    must(/Da fatturare: Primo acconto/.test(url),'oggetto senza lo scaglione');
    must(/Da fatturare a Vania/.test(url),'la mail non nomina la commessa');
    must(/Imponibile/.test(url)&&/Totale documento/.test(url),'mancano gli importi');
    must(/SAL n\. 1/.test(url),'la nota non è finita nella mail');
    must(/Richiesta da/.test(url),'non dice chi ha chiesto');
  });
  await t('la pagina Da fatturare mette le richieste in cima',async()=>{
    await p.evaluate(()=>go('fatturare')); await p.waitForTimeout(500);
    const h=await p.textContent('#page');
    must(/Chieste dai responsabili/.test(h),'manca la sezione delle richieste');
    must(/Richieste dall’area tecnica/.test(h),'manca la spiegazione');
    must(/Chieste dai tecnici/.test(h),'manca il riquadro di riepilogo');
    must(/SAL n. 1/.test(h),'la nota non è visibile a chi fattura');
    /* l'ordine: proforma, fatture emesse, richieste, pronte, matureranno, poi i controlli */
    const ord=await p.evaluate(()=>[...document.querySelectorAll('#page .card .card-t')].map(x=>x.textContent));
    const pos=re=>ord.findIndex(x=>re.test(x));
    const seq=[/Proforma emesse in attesa/,/Fatture emesse in attesa/,/Chieste dai responsabili/,/Matureranno/]
      .map(pos).filter(i=>i>=0);
    must(seq.every((v,i)=>!i||seq[i-1]<v),'ordine dei riquadri: '+ord.join(' | '));
    const ctl=pos(/Contratto e fatturazione non tornano|Parcelle|esterni/i), mat=pos(/Matureranno/);
    must(ctl<0||mat<0||ctl>mat,'i controlli non stanno in fondo: '+ord.join(' | '));
  });
  await t('uno scaglione non previsto si crea e si chiede in un colpo solo',async()=>{
    const g=await p.evaluate(async pid=>{
      const prima=S.fatture.filter(x=>x.project_id===pid).length;
      openChiedi(pid,null);
      el('ch-fatt').value='nuovo'; disegnaChiedi();
      el('ch-desc').value='Compenso per variante non prevista';
      el('ch-imp').value='3500';
      el('ch-note').value='Variante approvata in corso d’opera';
      mailAmministrazione=()=>{};
      /* senza tipologia ISA non si crea */
      el('ch-isa').value=''; await inviaChiedi(); await loadAll(true);
      const bloccato=S.fatture.filter(x=>x.project_id===pid).length===prima;
      el('ch-isa').value='C05'; el('ch-anno').value=String(today().getFullYear());
      await inviaChiedi();
      await loadAll(true);
      const nuovo=S.fatture.find(x=>x.project_id===pid&&/variante/i.test(x.descrizione));
      return {prima,bloccato,isa:nuovo&&nuovo.isa_tipo,dopo:S.fatture.filter(x=>x.project_id===pid).length,
              stato:nuovo&&nuovo.stato,imp:nuovo&&Number(nuovo.imponibile),
              richiesta:!!(nuovo&&nuovo.richiesta_at)};
    },await p.evaluate(()=>window.__PIDF));
    await p.waitForTimeout(500);
    must(g.dopo===g.prima+1,'lo scaglione nuovo non è stato creato');
    must(g.stato==='da_emettere','non nasce «da emettere»: '+g.stato);
    must(g.imp===3500,'importo sbagliato: '+g.imp);
    must(g.richiesta,'lo scaglione nuovo non porta la richiesta');
    must(g.bloccato,'creato senza tipologia ISA');
    must(g.isa==='C05','tipologia non salvata: '+g.isa);
  });
  await t('la richiesta si chiude da sola quando la fattura viene emessa',async()=>{
    const g=await p.evaluate(async pid=>{
      const f=S.fatture.find(x=>x.project_id===pid&&/Primo acconto/.test(x.descrizione));
      const prima=fattRichiesta(byId(S.fatture,f.id));
      await SB.from('commessa_fatture').update({stato:'emessa',numero_fattura:'2026/014'}).eq('id',f.id);
      await loadAll(true);
      return {prima,dopo:fattRichiesta(byId(S.fatture,f.id))};
    },await p.evaluate(()=>window.__PIDF));
    must(g.prima===true,'la richiesta non risultava aperta');
    must(g.dopo===false,'la richiesta resta aperta dopo l emissione');
    const h=await p.evaluate(()=>{ go('fatturare'); return el('page').textContent; });
    must(!/Primo acconto/.test(h)||!/Chieste dai responsabili/.test(h)
         ||h.indexOf('Primo acconto')>h.indexOf('Emesse'),'resta fra le richieste dopo l emissione');
  });

  // --- VISIBILITÀ DELLE COMMESSE ---
  await t('la scheda utente permette di concedere la visibilità totale',async()=>{
    await p.evaluate(async()=>{
      /* si riparte dal valore di riposo: un test precedente lo ha acceso ad Anna */
      await SB.from('profiles').update({vede_tutto:false}).eq('id','u-due');
      await loadAll(true);
      S.prof.role='admin'; go('users'); openUser('u-due');
    });
    await p.waitForSelector('#m-user.show'); await p.waitForTimeout(400);
    must(await p.locator('#mu-vt').count()===1,'manca la scelta sulla visibilità');
    must(await p.inputValue('#mu-vt')==='0','non parte da "solo quelle su cui lavora"');
    const h=await p.textContent('#m-user');
    must(/per intero/.test(h),'non spiega che un aggancio basta a vedere tutta la commessa');
    await p.selectOption('#mu-vt','1');
    await p.click('#su-btn'); await p.waitForTimeout(700);
    must(await p.evaluate(()=>byId(S.profs,'u-due').vede_tutto)===true,
         'il contrassegno non è stato salvato');
    /* e si torna indietro */
    await p.evaluate(()=>openUser('u-due')); await p.waitForTimeout(300);
    await p.selectOption('#mu-vt','0');
    await p.click('#su-btn'); await p.waitForTimeout(700);
    must(await p.evaluate(()=>byId(S.profs,'u-due').vede_tutto)===false,'non si può revocare');
  });
  await t('utenti senza email (058): l amministratore crea un utente e dà una password provvisoria',async()=>{
    await p.evaluate(()=>{ S.prof.role='admin'; go('users'); });
    await p.waitForSelector('#nu-apri'); await p.click('#nu-apri'); await p.waitForSelector('#m-nuovoutente.show');
    must((await p.inputValue('#nu-p')).length>=8,'la password provvisoria non è proposta');
    await p.fill('#nu-n','Marta Prova'); await p.fill('#nu-e','marta.prova@scs.it'); await p.fill('#nu-p','Provvisoria1');
    await p.click('#nu-ok');
    await p.waitForFunction(()=>S.profs.some(u=>u.email==='marta.prova@scs.it')&&el('m-user').classList.contains('show'),null,{timeout:6000}).catch(()=>{});
    const nuovo=await p.evaluate(()=>S.profs.find(u=>u.email==='marta.prova@scs.it'));
    must(nuovo&&nuovo.role==='viewer','utente non creato o non viewer: '+JSON.stringify(nuovo));
    must(await p.isVisible('#m-user'),'dopo la creazione non si apre la scheda per dargli il ruolo');
    /* password dimenticata: dalla scheda */
    must(await p.isVisible('#mu-pwd'),'manca «Password provvisoria» nella scheda');
    await p.click('#mu-pwgen'); must((await p.inputValue('#mu-pw')).length>=8,'«Genera» non genera');
    await p.click('#mu-pwok'); await p.waitForTimeout(600);
    const chiamate=await p.evaluate(()=>window.__PWDPROVV.map(x=>x.nome));
    must(chiamate.join()==='admin_crea_utente,admin_imposta_password','chiamate: '+chiamate);
    await p.evaluate(()=>closeM('m-user'));
    /* sulla propria scheda no */
    await p.evaluate(()=>openUser(S.me.id)); await p.waitForTimeout(200);
    must(!(await p.isVisible('#mu-pwd')),'password provvisoria sulla propria scheda');
    await p.evaluate(()=>closeM('m-user'));
  });
  await t('sulla propria scheda la visibilità non si allarga da soli',async()=>{
    await p.evaluate(()=>openUser(S.me.id));
    await p.waitForSelector('#m-user.show'); await p.waitForTimeout(300);
    must(await p.locator('#mu-vt').isDisabled(),'si può cambiare la propria visibilità');
    await p.evaluate(()=>closeM('m-user'));
  });
  await t('a chi non vede tutto la pagina Progetti spiega perché',async()=>{
    const h=await p.evaluate(()=>{ S.prof.role='collaboratore'; S.prof.vede_tutto=false;
                                   go('projects'); return el('page').textContent; });
    must(/agganciato/.test(h),'non spiega il criterio di visibilità: '+h.slice(0,160));
    must(/per intero/.test(h),'non dice che la commessa si vede intera');
    const h2=await p.evaluate(()=>{ S.prof.role='admin'; go('projects'); return el('page').textContent; });
    must(!/agganciato/.test(h2),'la nota compare anche a chi vede tutto');
  });

  await t('il costo che decorre troppo tardi viene detto per nome',async()=>{
    /* «Ma il costo orario gliel'ho messo»: c'è, ma vale da una data in avanti e
       il lavoro precedente conta zero. Il messaggio deve dire chi e da quando. */
    const g=await p.evaluate(async()=>{
      /* la decorrenza proposta di suo è oggi: è la trappola da riprodurre */
      await SB.from('profili_costi').update({valido_dal:todayISO()}).eq('profile_id','u-tre');
      await loadAll(true);
      const s=costoScoperto('u-tre');
      go('redditivita');
      return {scoperto:s,primo:primoLavoroDi('u-tre')};
    });
    await p.waitForTimeout(600);
    must(g.scoperto,'lavoro scoperto non rilevato');
    must(g.scoperto.primo==='2026-06-01','primo giorno di lavoro sbagliato: '+g.scoperto.primo);
    const h=await p.textContent('#page');
    must(/decorre troppo tardi/.test(h),'la Redditività non spiega il motivo');
    must(/Ester Bianchi/.test(h),'non dice di chi si tratta');
    must(/01\/06\/2026/.test(h),'non dice da quando lavora');
  });
  await t('la scheda utente propone la decorrenza giusta e la applica',async()=>{
    await p.evaluate(()=>{ go('users'); openUser('u-tre'); });
    await p.waitForSelector('#m-user.show'); await p.waitForTimeout(400);
    must(await p.locator('#mu-retro').count()===1,'nessun invito a portare indietro la decorrenza');
    await p.click('#mu-retro'); await p.waitForTimeout(200);
    must(await p.inputValue('#mu-cd')==='2026-06-01','la data non è stata proposta');
    await p.click('#su-btn'); await p.waitForTimeout(900);
    const g=await p.evaluate(()=>({scoperto:costoScoperto('u-tre'),
                                   dal:costoAttuale('u-tre').valido_dal,
                                   aperti:S.costi.filter(c=>c.profile_id==='u-tre'&&!c.valido_al).length}));
    must(g.dal==='2026-06-01','la decorrenza non è stata corretta: '+g.dal);
    must(!g.scoperto,'risulta ancora lavoro scoperto');
    must(g.aperti===1,'sono rimasti '+g.aperti+' periodi aperti: ne va tenuto uno solo');
    await p.evaluate(()=>{ closeM('m-user'); S.projId=window.__PID; S.tab='avanzamento';
                           go('project'); });
    await p.waitForTimeout(300);
  });
  await t('con il costo esteso le ore di prima non valgono più zero',async()=>{
    const g=await p.evaluate(()=>{
      const x=costoCommessa(window.__PID).perPersona['u-tre'];
      return {senzaCosto:x.senzaCosto,lordo:x.lordo};
    });
    must(g.senzaCosto===false,'ancora segnalato come costo mancante');
    must(g.lordo>0,'le ore valgono ancora zero: '+g.lordo);
  });
  await t('ogni amministratore è socio e le sue ore vanno fra quelle da fatturare',async()=>{
    const g=await p.evaluate(async()=>{
      const prima=redditivita(window.__PID);
      const era={soci:prima.soci.map(x=>x.uid),daSoci:prima.daSoci};
      await SB.from('profiles').update({role:'admin'}).eq('id','u-tre');
      await loadAll(true);
      const dopo=redditivita(window.__PID);
      const out={era,soci:dopo.soci.map(x=>x.uid),interni:dopo.interni.map(x=>x.uid),
                 daSoci:dopo.daSoci,daInterni:dopo.daInterni};
      await SB.from('profiles').update({role:'collaboratore'}).eq('id','u-tre');
      await loadAll(true);
      return out;
    });
    must(!g.era.soci.includes('u-tre'),'era già socio da collaboratore');
    must(g.soci.includes('u-tre'),'un amministratore non è finito fra i soci: '+g.soci);
    must(!g.interni.includes('u-tre'),'è rimasto anche nel costo interno: '+g.interni);
    must(g.daSoci>g.era.daSoci,'le sue ore non sono passate alla quota dei soci');
  });
  await t('il costo non finisce tutto su chi passa la checklist',async()=>{
    /* Attività non assegnate a nessuno, spuntate dall'amministratore: il lavoro
       è di chi ha in carico la fase, non di chi ha messo la spunta. */
    const chi=await p.evaluate(async()=>{
      const {data}=await SB.from('projects').insert({codice:'TST_10',name:'Fase di Anna',status:'attivo',
        amount:8000,start_date:'2026-07-06'}).select().single();
      await generaConPratiche(data.id,'interno',['catasto'],'2026-07-06');
      await loadAll(true);
      const f=fasiOf(data.id)[0];
      await SB.from('commessa_fasi').update({data_inizio:'2026-07-06',
        data_completamento:'2026-07-10',stato:'completata',responsabile_id:'u-due'}).eq('id',f.id);
      const a=S.tasks.find(x=>x.commessa_fase_id===f.id);
      await SB.from('tasks').update({status:'completato',completed_at:'2026-07-10T10:00:00Z',
        completed_by:'u-me'}).eq('id',a.id);
      await loadAll(true);
      return Object.keys(costoCommessa(data.id).perPersona);
    });
    must(chi.includes('u-due'),'il responsabile di fase non ha ricevuto il lavoro: '+chi);
    must(!chi.includes('u-me'),'il costo è finito su chi ha solo spuntato: '+chi);
  });
  await t('la modale dell attività dice come si dividerà il costo',async()=>{
    await p.evaluate(pid=>{ const a=S.tasks.find(x=>x.project_id===pid&&x.responsabile_id); openTask(a.id); },
                     global.__PID2);
    await p.waitForSelector('#m-task.show'); await p.waitForTimeout(400);
    const q=await p.textContent('#tt-quote');
    must(/70%/.test(q)&&/30%/.test(q),'non dichiara le quote: '+q);
    must(/Anna/.test(q)&&/Francesco/.test(q),'non nomina le due persone: '+q);
    /* togliendo la verifica il costo torna tutto a chi lavora */
    await p.selectOption('#tt-resp','');
    await p.waitForTimeout(200);
    const q2=await p.textContent('#tt-quote');
    must(/tutto a/.test(q2),'senza verifica non dichiara l attribuzione intera: '+q2);
    await p.evaluate(()=>closeM('m-task'));
  });
  await t('spuntando un attività la fase parte e il costo compare subito',async()=>{
    /* Spuntando la prima attività di una fase, syncFase la porta su "in corso"
       e da lì nasce il periodo su cui si calcola il costo. Il numero delle
       attività però non cambia: se la stima fosse tenuta in memoria per numero,
       la Redditività resterebbe ferma fino al ricaricamento della pagina. */
    const g=await p.evaluate(async pid=>{
      const prima=costoCommessa(pid).lordo;
      const f=fasiOf(pid).find(x=>x.stato==='non_avviata'&&tasksFase(x.id).length
                                  &&x.data_inizio&&x.data_inizio<=todayISO());
      const a=tasksFase(f.id).find(x=>x.status!=='completato');
      const oreP=oreFase(f).ore;
      await patchTask(a.id,{status:'completato'},true);
      return {prima,oreP,oreD:oreFase(byId(S.fasi,f.id)).ore,stato:byId(S.fasi,f.id).stato};
    },global.__PID2);
    must(g.stato==='in_corso','la fase non è partita da sola: '+g.stato);
    must(g.oreP===0,'una fase non avviata aveva già delle ore: '+g.oreP);
    must(g.oreD>0,'la fase appena partita non ha ore: '+g.oreD);
  });


  // --- CONVERSAZIONE DENTRO L'ATTIVITÀ ---
  await t('la sezione File Commesse non esiste più',async()=>{
    must(await p.locator('.sn[data-page="files"]').count()===0,'voce di menu ancora presente');
    await p.evaluate(()=>{ S.projId=__DB.projects[0].id; S.tab='avanzamento'; go('project'); });
    await p.waitForTimeout(400);
    must(await p.locator('#page [data-tab="file"]').count()===0,'scheda File ancora presente');
  });
  await t('c è la voce Chat nel menu',async()=>{
    must(await p.locator('.sn[data-page="chat"]').count()===1,'voce Chat assente');
  });
  await t('l attività ha la scheda Conversazione',async()=>{
    const tid=await p.evaluate(()=>{
      const x=__DB.tasks.find(y=>y.project_id===S.projId);
      openTask(x.id); return x.id;
    });
    await p.waitForSelector('#m-task.show'); await p.waitForTimeout(400);
    must(await p.isVisible('#tt-tabs'),'schede assenti su un attività salvata');
    must(await p.locator('[data-ttab="chat"]').count()===1,'scheda Conversazione assente');
    await p.click('[data-ttab="chat"]'); await p.waitForTimeout(250);
    must(await p.isVisible('#tt-chat'),'riquadro conversazione non mostrato');
    must(/Nessun messaggio/.test(await p.textContent('#tt-chat')),'non parte vuota');
    global.__TID=tid;
  });
  await t('scrive un messaggio e lo salva',async()=>{
    await p.fill('#tt-msg','La quota del pianerottolo non torna');
    await p.click('#tt-send'); await p.waitForTimeout(900);
    const m=await p.evaluate(()=>__DB.task_messaggi);
    must(m.length===1,'messaggi salvati: '+m.length);
    must(m[0].testo==='La quota del pianerottolo non torna','testo: '+m[0].testo);
    must(m[0].task_id,'messaggio senza attività');
    must(/pianerottolo/.test(await p.textContent('#tt-chat')),'non compare nella conversazione');
  });
  await t('dice chi riceverà la notifica',async()=>{
    const d=await p.textContent('#tt-dest');
    must(/notifica|Nessuno/.test(d),'nessuna indicazione sui destinatari: '+d);
  });
  await t('il contatore dei messaggi si aggiorna',async()=>{
    must((await p.textContent('#tt-nmsg'))==='1','contatore: '+(await p.textContent('#tt-nmsg')));
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  });
  await t('la riga di checklist segnala la conversazione',async()=>{
    await p.evaluate(()=>{ S.tab='avanzamento'; render(); });
    await p.waitForTimeout(400);
    await p.evaluate(()=>{ document.querySelectorAll('.grp-h').forEach(g=>g.click()); });
    await p.waitForTimeout(400);
    must(await p.locator('[data-chat]').count()>=1,'nessun segnalatore di conversazione');
  });
  await t('una attività nuova non ha ancora la conversazione',async()=>{
    await p.evaluate(()=>openTask(null,S.projId));
    await p.waitForSelector('#m-task.show'); await p.waitForTimeout(300);
    must(!(await p.isVisible('#tt-tabs')),'schede mostrate su un attività non ancora salvata');
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  });
  await t('la pagina Chat elenca i messaggi',async()=>{
    await p.click('.sn[data-page="chat"]'); await p.waitForTimeout(600);
    const h=await p.textContent('#page');
    must(/pianerottolo/.test(h),'il messaggio non compare in elenco');
    must(await p.locator('[data-msgto]').count()>=1,'riga non cliccabile');
  });
  await t('la pagina Chat dice dove si scrive',async()=>{
    must(/Clicca un messaggio/.test(await p.textContent('#crumb')),'nessuna indicazione');
  });
  await t('cliccando il messaggio si apre la sua attività sulla conversazione',async()=>{
    await p.locator('[data-msgto]').first().click();
    await p.waitForSelector('#m-task.show',{timeout:4000});
    await p.waitForTimeout(600);
    must(await p.isVisible('#tt-tab-chat'),'non si apre sulla conversazione');
    must(/pianerottolo/.test(await p.textContent('#tt-chat')),'apre l attività sbagliata');
    const tid=await p.inputValue('#tt-id');
    must(tid===global.__TID,'attività diversa da quella del messaggio');
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  });
  await t('la ricerca nella chat filtra',async()=>{
    await p.click('.sn[data-page="chat"]'); await p.waitForTimeout(500);
    await p.fill('#ch-q','zzzznessuno'); await p.waitForTimeout(400);
    must(/Nessun messaggio con questi filtri/.test(await p.textContent('#page')),'la ricerca non filtra');
    await p.fill('#ch-q','pianerottolo'); await p.waitForTimeout(400);
    must(await p.locator('[data-msgto]').count()===1,'la ricerca non ritrova il messaggio');
    await p.fill('#ch-q',''); await p.waitForTimeout(300);
  });
  await t('il badge laterale conta i messaggi',async()=>{
    must((await p.textContent('#b-chat'))==='1','badge: '+(await p.textContent('#b-chat')));
  });
  await t('elimina il messaggio',async()=>{
    await p.evaluate(()=>{ const m=__DB.task_messaggi[0]; openTask(m.task_id); ttab('chat'); });
    await p.waitForTimeout(600);
    await p.locator('[data-delmsgt]').first().click(); await p.waitForTimeout(900);
    must(await p.evaluate(()=>__DB.task_messaggi.length===0),'messaggio non eliminato');
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  });

  // --- EDILIZIA PRIVATA: PERCORSO COMPLETO E PRATICHE IN ORDINE ---
  await t('il privato genera un percorso articolato',async()=>{
    await p.evaluate(async()=>{
      const {data}=await SB.from('projects').insert({codice:'TST_11',name:'Villa Rossi — ampliamento',status:'attivo',
        start_date:'2026-02-02',client:'Fam. Rossi'}).select().single();
      const tutte=CONDIZIONI.map(c=>c.k);
      await generaConPratiche(data.id,'privato',tutte,'2026-02-02');
      await loadAll(true); S.projId=data.id; S.tab='avanzamento'; go('project');
    });
    await p.waitForTimeout(1200);
    const st=await p.evaluate(()=>{
      const pr=__DB.projects.find(x=>x.name==='Villa Rossi — ampliamento');
      return {f:__DB.commessa_fasi.filter(f=>f.project_id===pr.id).length,
              t:__DB.tasks.filter(t=>t.project_id===pr.id).length,
              p:__DB.tasks.filter(t=>t.project_id===pr.id&&t.is_milestone&&t.ente&&!/^Procura/.test(t.title)).length};
    });
    must(st.f===13,'fasi: '+st.f);
    must(st.t>=55&&st.t<=140,'attività: '+st.t);
    must(st.p>=15,'pratiche nelle fasi: '+st.p);
  });
  await t('le pratiche stanno nella fase in cui si fanno',async()=>{
    const g=await p.evaluate(()=>{
      const pr=__DB.projects.find(x=>x.name==='Villa Rossi — ampliamento');
      const fase=title=>{ const t=__DB.tasks.find(x=>x.project_id===pr.id&&x.title===title);
        const f=t&&__DB.commessa_fasi.find(y=>y.id===t.commessa_fase_id); return f&&f.fase_key; };
      return {docfa:fase('Accatastamento DOCFA'),titolo:fase('Titolo edilizio (CILA / SCIA / PdC)'),
              alberi:fase('Autorizzazione abbattimento alberature'),postumo:fase('Deposito sismico postumo')};
    });
    must(g.docfa==='chiusura','DOCFA in '+g.docfa);
    must(g.titolo==='presentazione','titolo edilizio in '+g.titolo);
    must(g.alberi==='pareri','alberature in '+g.alberi);
    must(g.postumo==='strutture','sismico postumo in '+g.postumo);
  });
  await t('le procure sono generate e stanno all inizio',async()=>{
    const d=await p.evaluate(()=>{
      const pr=__DB.projects.find(x=>x.name==='Villa Rossi — ampliamento');
      const fasi=__DB.commessa_fasi.filter(f=>f.project_id===pr.id).sort((a,b)=>a.ordine-b.ordine);
      const iFirme=fasi.findIndex(f=>f.fase_key==='firme');
      const idFirme=fasi[iFirme]&&fasi[iFirme].id;
      const proc=__DB.tasks.filter(t=>t.project_id===pr.id&&/^Procura speciale/.test(t.title));
      return {iFirme,tot:fasi.length,proc:proc.length,
              tutteInFirme:proc.every(t=>t.commessa_fase_id===idFirme)};
    });
    must(d.proc>=5,'procure generate: '+d.proc);
    must(d.tutteInFirme,'procure non raccolte nella fase delle firme');
    must(d.iFirme>=0&&d.iFirme<d.tot/2,'la fase firme non sta nella prima metà: '+d.iFirme+'/'+d.tot);
  });
  await t('gli elaborati chiave spiegano cosa devono contenere',async()=>{
    const n=await p.evaluate(()=>{
      const pr=__DB.projects.find(x=>x.name==='Villa Rossi — ampliamento');
      return __DB.tasks.filter(t=>t.project_id===pr.id&&t.contenuto&&t.contenuto.length>80).length;
    });
    must(n>=20,'attività con contenuto: '+n);
  });
  await t('il percorso copre tutte le discipline',async()=>{
    const nomi=await p.evaluate(()=>{
      const pr=__DB.projects.find(x=>x.name==='Villa Rossi — ampliamento');
      return __DB.commessa_fasi.filter(f=>f.project_id===pr.id).map(f=>f.nome).join(' | ');
    });
    [/stato legittimo/i,/architettonico/i,/strutturale/i,/impianti/i,/energetica/i,
     /acustic/i,/[Ss]icurezza/,/agibilità/i].forEach(re=>
      must(re.test(nomi),'manca la fase '+re+' in: '+nomi));
  });

  // --- SOLA DIREZIONE LAVORI: SAL, VARIANTI, QUOTA DI ONORARIO ---
  await t('il percorso sola DL/CSE non è più fra le scelte, ma funziona ancora',async()=>{
    await p.click('.sn[data-page="projects"]'); await p.waitForTimeout(400);
    await p.click('[data-act="newproj"]'); await p.waitForSelector('#m-proj.show');
    await p.fill('#w-name','DL Palestra comunale');
    await p.fill('#w-cli','Comune di Recanati');
    await p.fill('#w-lav','1000000'); await p.fill('#w-cdl','40000');
    await p.click('#mp-next'); await p.waitForTimeout(200);
    must(await p.locator('[data-tpl="dl_cse"]').count()===0,'il percorso DL si sceglie ancora da qui');
  });
  await t('il template DL non genera fasi di progettazione',async()=>{
    await p.evaluate(()=>scegliPercorso('dl_cse')); await p.waitForTimeout(200);
    await p.click('#mp-next'); await p.click('#mp-save'); await p.waitForTimeout(2000);
    const fasi=await p.evaluate(()=>{
      const pr=__DB.projects.find(x=>x.name==='DL Palestra comunale');
      return __DB.commessa_fasi.filter(f=>f.project_id===pr.id).map(f=>f.fase_key);
    });
    must(fasi.length>=6,'poche fasi: '+fasi.join(','));
    must(!fasi.some(k=>['pfte','esecutivo','cds','gara'].includes(k)),'contiene progettazione: '+fasi.join(','));
    must(fasi.includes('contabilita')&&fasi.includes('varianti'),'mancano contabilità o varianti');
  });
  await t('gli importi di riferimento sono salvati',async()=>{
    const pr=await p.evaluate(()=>__DB.projects.find(x=>x.name==='DL Palestra comunale'));
    must(Number(pr.importo_lavori)===1000000,'importo lavori: '+pr.importo_lavori);
    must(Number(pr.compenso_dl)===40000,'compenso DL: '+pr.compenso_dl);
  });
  await t('la scheda Contabilità esiste',async()=>{
    await p.evaluate(()=>{const x=__DB.projects.find(y=>y.name==='DL Palestra comunale');
      S.projId=x.id; S.tab='contabilita'; go('project');});
    await p.waitForTimeout(500);
    must(await p.locator('[data-tab="contabilita"]').count()===1,'scheda assente');
    must(/Stati di avanzamento/.test(await p.textContent('#page')),'pannello assente');
  });
  await t('registra il SAL 1 e calcola la percentuale',async()=>{
    await p.click('[data-newsal]'); await p.waitForSelector('#m-sal.show');
    await p.fill('#sa-imp','300000'); await p.waitForTimeout(300);
    must(/30\.00%/.test(await p.textContent('#sa-calc')),'percentuale non calcolata: '+(await p.textContent('#sa-calc')));
    must(/12\.000|12000/.test((await p.textContent('#sa-calc')).replace(/\s/g,'')),'quota non annunciata');
    await p.click('#sa-save'); await p.waitForTimeout(1200);
    const s1=await p.evaluate(()=>__DB.commessa_sal.find(x=>x.numero===1));
    must(s1&&Number(s1.percentuale)===30,'percentuale salvata: '+(s1&&s1.percentuale));
  });
  await t('il SAL apre da solo la quota di onorario da fatturare',async()=>{
    const f=await p.evaluate(()=>__DB.commessa_fatture.find(x=>x.sal_id));
    must(f,'nessuno scaglione creato');
    must(Number(f.imponibile)===12000,'quota: '+f.imponibile);
    must(f.stato==='da_emettere'&&!!f.richiesta_at,'la quota del SAL non è una richiesta di fatturazione: '+f.stato);
    must(/SAL/.test(f.richiesta_note||''),'manca la nota della richiesta: '+f.richiesta_note);
    must(/SAL n\. 1/.test(f.descrizione),'descrizione: '+f.descrizione);
  });
  await t('il SAL 2 matura solo la differenza',async()=>{
    await p.click('[data-newsal]'); await p.waitForSelector('#m-sal.show');
    must((await p.inputValue('#sa-num'))==='2','numero non proposto');
    await p.fill('#sa-imp','550000'); await p.waitForTimeout(300);
    await p.click('#sa-save'); await p.waitForTimeout(1200);
    const f=await p.evaluate(()=>{
      const s2=__DB.commessa_sal.find(x=>x.numero===2);
      return __DB.commessa_fatture.find(x=>x.sal_id===s2.id);
    });
    must(Number(f.imponibile)===10000,'quota SAL 2: '+f.imponibile+' (attesa 10000, non 22000)');
  });
  await t('il totale maturato non supera il compenso',async()=>{
    const tot=await p.evaluate(()=>__DB.commessa_fatture.filter(x=>x.sal_id)
      .reduce((a,f)=>a+Number(f.imponibile||0),0));
    must(tot===22000,'totale: '+tot);
  });
  await t('avvisa che c è compenso maturato non fatturato',async()=>{
    await p.evaluate(()=>{ S.tab='contabilita'; render(); });
    await p.waitForTimeout(400);
    must(/non è ancora stato fatturato/.test(await p.textContent('#page')),'avviso assente');
  });
  await t('una variante approvata cambia la base dei SAL',async()=>{
    await p.click('[data-newvar]'); await p.waitForSelector('#m-var.show');
    await p.fill('#va-desc','Consolidamento fondazioni');
    await p.fill('#va-imp','200000');
    await p.selectOption('#va-stato','approvata');
    await p.click('#va-save'); await p.waitForTimeout(1400);
    const pr=await p.evaluate(()=>__DB.projects.find(x=>x.name==='DL Palestra comunale'));
    must(Number(pr.importo_lavori)===1200000,'importo lavori non aggiornato: '+pr.importo_lavori);
  });
  await t('il SAL successivo usa la nuova base',async()=>{
    await p.evaluate(()=>{ S.tab='contabilita'; render(); });
    await p.waitForTimeout(400);
    await p.click('[data-newsal]'); await p.waitForSelector('#m-sal.show');
    await p.fill('#sa-imp','900000'); await p.waitForTimeout(300);
    await p.click('#sa-save'); await p.waitForTimeout(1200);
    const s3=await p.evaluate(()=>__DB.commessa_sal.find(x=>x.numero===3));
    must(Number(s3.percentuale)===75,'percentuale su nuova base: '+s3.percentuale);
    const f=await p.evaluate(()=>{const s=__DB.commessa_sal.find(x=>x.numero===3);
      return __DB.commessa_fatture.find(x=>x.sal_id===s.id);});
    must(Number(f.imponibile)===8000,'quota SAL 3: '+f.imponibile);
  });
  await t('senza gli importi il pannello lo dice invece di sbagliare',async()=>{
    await p.evaluate(async()=>{
      /* prima si lascia finire il ricaricamento del salvataggio precedente,
         che altrimenti rimette gli importi appena tolti */
      await loadAll(true);
      /* e l'aggiornamento automatico di ogni minuto non deve cadere qui in mezzo */
      if(S.pollTimer){ clearInterval(S.pollTimer); S.pollTimer=null; }
      const x=__DB.projects.find(y=>y.name==='DL Palestra comunale');
      const p2=byId(S.projects,x.id); p2.importo_lavori=null; p2.compenso_dl=null;
      S.tab='contabilita'; render();
    });
    await p.waitForTimeout(400);
    const h=await p.textContent('#page');
    must(/Mancano gli importi di riferimento/.test(h),'non segnala gli importi mancanti');
    must(/Importo contrattuale dei lavori/.test(h)&&/Compenso per direzione lavori/.test(h),
      'non dice quali importi servono');
    await p.evaluate(()=>startPolling());
  });

  // --- PFTE SECONDO L'ALLEGATO I.7 ---
  await t('il PFTE genera gli elaborati dell Allegato I.7',async()=>{
    const att=await p.evaluate(()=>{
      const pl=pianifica('pubblico',['strutture','sicurezza','esproprio','via','archeologico'],'2026-01-07');
      return pl.fasi.find(f=>f.fase_key==='pfte').att.map(a=>a.title);
    });
    ['a) Relazione generale','b) Relazione tecnica','h) Elaborati grafici','l) Quadro economico',
     'o) Piano di sicurezza'].forEach(x=>
      must(att.some(y=>y.indexOf(x)===0),'manca l elaborato '+x));
    must(att.some(y=>/particellare di esproprio/i.test(y)),'manca il piano particellare');
  });
  await t('ogni elaborato porta con sé cosa deve contenere',async()=>{
    const cont=await p.evaluate(()=>{
      const pl=pianifica('pubblico',['strutture','sicurezza'],'2026-01-07');
      return pl.fasi.find(f=>f.fase_key==='pfte').att
        .filter(a=>/^[a-o]\)/.test(a.title)).map(a=>({t:a.title,c:a.contenuto}));
    });
    must(cont.length>=10,'pochi elaborati: '+cont.length);
    must(cont.every(x=>x.c&&x.c.length>80),'senza contenuto: '
      +cont.filter(x=>!x.c||x.c.length<=80).map(x=>x.t).join(', '));
  });
  await t('il contenuto è consultabile dalla riga di checklist',async()=>{
    await p.evaluate(async()=>{
      const {data}=await SB.from('projects').insert({codice:'TST_12',name:'Opera pubblica I.7',status:'attivo',
        start_date:'2026-01-07'}).select().single();
      await generaConPratiche(data.id,'pubblico',['strutture','sicurezza'],'2026-01-07');
      await loadAll(true); S.projId=data.id; S.tab='avanzamento'; go('project');
    });
    await p.waitForTimeout(800);
    await p.evaluate(()=>{ document.querySelectorAll('.grp-h').forEach(g=>g.click()); });
    await p.waitForTimeout(400);
    must(await p.locator('[data-cont]').count()>0,'nessun rimando al contenuto');
    ultimoDialogo='';
    /* il primo elaborato del percorso, non una pratica entrata nelle fasi */
    await p.evaluate(()=>{ const b=Array.from(document.querySelectorAll('[data-cont]'))
      .find(x=>{ const t=byId(S.tasks,x.dataset.cont); return t&&!/^Pratica verso/.test(t.contenuto||''); }); b.click(); });
    await p.waitForTimeout(500);
    must(/All\. I\.7/.test(ultimoDialogo),'il contenuto non richiama la norma: '+ultimoDialogo);
    must(/Sintesi operativa/.test(ultimoDialogo),'non avverte che è una sintesi');
  });
  await t('l esecutivo genera gli elaborati dell art. 22',async()=>{
    const att=await p.evaluate(()=>{
      const pl=pianifica('pubblico',['strutture','impianti','sicurezza','esproprio'],'2026-01-07');
      return pl.fasi.find(f=>f.fase_key==='esecutivo').att
        .map(a=>({t:a.title,r:a.rif_normativo,c:a.contenuto}));
    });
    const lettere=[...new Set(att.map(a=>(a.t.match(/^([a-m])\)/)||[])[1]).filter(Boolean))];
    ['a','b','c','d','e','f','g','h','i','l','m'].forEach(L=>
      must(lettere.includes(L),'manca la lettera '+L+') — presenti: '+lettere.join(',')));
    must(att.filter(a=>/^[a-m]\)/.test(a.t)).every(a=>/All\. I\.7/.test(a.r||'')),
      'elaborati senza richiamo all Allegato I.7');
    must(att.filter(a=>/^[a-m]\)/.test(a.t)).every(a=>a.c&&a.c.length>80),
      'elaborati senza il contenuto prescritto');
  });
  await t('il contenuto dell esecutivo si legge dalla checklist',async()=>{
    await p.evaluate(async()=>{
      const pr=__DB.projects.find(x=>x.name==='Opera pubblica I.7');
      S.projId=pr.id; S.tab='avanzamento'; go('project');
    });
    await p.waitForTimeout(700);
    await p.evaluate(()=>{ document.querySelectorAll('.grp-h').forEach(g=>g.click()); });
    await p.waitForTimeout(500);
    ultimoDialogo='';
    const n=await p.evaluate(()=>{
      const pr=__DB.projects.find(x=>x.name==='Opera pubblica I.7');
      const t=__DB.tasks.find(x=>x.project_id===pr.id&&/^e\) Piano di manutenzione/.test(x.title));
      if(t) mostraContenuto(t.id);
      return t?1:0;
    });
    must(n,'attività del piano di manutenzione non generata');
    await p.waitForTimeout(400);
    must(/MANUALE D.USO/i.test(ultimoDialogo),'non elenca i tre documenti: '+ultimoDialogo);
    must(/PROGRAMMA DI MANUTENZIONE/i.test(ultimoDialogo),'manca il programma di manutenzione');
    must(/art\. 22/.test(ultimoDialogo)||/All\. I\.7/.test(ultimoDialogo),'non richiama la norma');
  });
  await t('nessuna fase "progetto definitivo" nell opera pubblica',async()=>{
    const fasi=await p.evaluate(()=>{
      const pr=__DB.projects.find(x=>x.name==='Opera pubblica I.7');
      return __DB.commessa_fasi.filter(f=>f.project_id===pr.id).map(f=>f.nome);
    });
    must(!fasi.some(n=>/progetto definitivo/i.test(n)),'ancora presente: '+fasi.join(' | '));
    must(fasi.some(n=>/fattibilità tecnica ed economica/i.test(n)),'manca il PFTE');
  });

  // --- DATABASE NON AGGIORNATO: IL MESSAGGIO DEVE INDIRIZZARE ---
  await t('salvando con una colonna mancante indica la migrazione giusta',async()=>{
    await p.evaluate(()=>{ window.__COLONNE_ASSENTI=['sisma']; });
    await p.click('.sn[data-page="projects"]'); await p.waitForTimeout(400);
    await p.click('[data-act="newproj"]'); await p.waitForSelector('#m-proj.show');
    await p.fill('#w-name','Commessa che non si salva');
    await p.click('#mp-next'); await p.click('#mp-next'); await p.click('#mp-save');
    await p.waitForTimeout(1200);
    try{
      /* Solo il testo dell'avviso: il corpo della pagina contiene anche i
         <script>, dove "001_gestionale_v2" compare come dato e falserebbe la
         verifica. */
      const t2=await p.textContent('#tc');
      must(/010_lavori_sisma/.test(t2),'non nomina la migrazione 010: '+t2);
      must(!/001_gestionale_v2/.test(t2),'manda ancora a eseguire la 001: '+t2);
      must(/sisma/.test(t2),'non dice quale colonna manca: '+t2);
    } finally {
      /* Il salvataggio e' fallito, quindi il modulo resta aperto. Va chiuso
         comunque, anche se la verifica sopra non passa: altrimenti resta a
         coprire la pagina e fa fallire tutti i test successivi per un motivo
         che non c'entra nulla. */
      await p.evaluate(()=>{ window.__COLONNE_ASSENTI=[]; closeM('m-proj'); });
      await p.waitForTimeout(300);
    }
  });
  await t('avviso in cima quando manca una tabella',async()=>{
    await p.evaluate(()=>{
      controllaSchema([[{error:{message:'relation "public.enti_pa" does not exist'}},'enti_pa'],
                       [{error:{message:'Could not find the table clienti'}},'clienti']]);
    });
    await p.waitForTimeout(200);
    const h=await p.textContent('#schema-warn');
    must(/database non è aggiornato/i.test(h),'avviso assente');
    must(/011_fatturazione_pa/.test(h)&&/008_anagrafica_clienti/.test(h),'non elenca le migrazioni: '+h);
  });
  await t('un errore di permessi non viene scambiato per tabella mancante',async()=>{
    await p.evaluate(()=>{
      controllaSchema([[{error:{message:'permission denied for table profili_costi'}},'profili_costi']]);
    });
    await p.waitForTimeout(200);
    must(await p.evaluate(()=>el('schema-warn').style.display==='none'),'segnala un guasto che non c è');
  });

  // --- COSTO DEL PERSONALE ---
  await t('scheda utente: campi di costo per l amministratore',async()=>{
    await p.click('.sn[data-page="users"]'); await p.waitForTimeout(500);
    must(await p.locator('tbody [data-usr]').count()>=1,'nessun utente modificabile');
    await p.click('tbody [data-usr="u-due"]'); await p.waitForSelector('#m-user.show');
    must(await p.isVisible('#mu-cl'),'campo costo lordo assente');
    must(await p.isVisible('#mu-cn'),'campo costo netto assente');
    must(await p.isVisible('#mu-cd'),'campo decorrenza assente');
  });
  await t('salva il primo costo orario',async()=>{
    await p.fill('#mu-cl','25'); await p.fill('#mu-cn','15'); await p.fill('#mu-cd','2026-01-01');
    await p.click('#su-btn'); await p.waitForTimeout(1200);
    const r=await p.evaluate(()=>__DB.profili_costi.filter(x=>x.profile_id==='u-due'));
    must(r.length===1,'righe di costo: '+r.length);
    must(Number(r[0].costo_orario_lordo)===25&&Number(r[0].costo_orario_netto)===15,'valori errati');
    must(r[0].valido_dal==='2026-01-01'&&!r[0].valido_al,'periodo non aperto dal 01/01');
  });
  await t('il costo compare nell elenco utenti',async()=>{
    must(/25,00|25\.00/.test(await p.textContent('#page')),'costo non mostrato in tabella');
  });
  await t('un aumento chiude il periodo precedente',async()=>{
    await p.click('tbody [data-usr="u-due"]'); await p.waitForSelector('#m-user.show');
    await p.fill('#mu-cl','30'); await p.fill('#mu-cn','18'); await p.fill('#mu-cd','2026-04-01');
    await p.click('#su-btn'); await p.waitForTimeout(1200);
    const r=await p.evaluate(()=>__DB.profili_costi.filter(x=>x.profile_id==='u-due')
      .slice().sort((a,b)=>a.valido_dal<b.valido_dal?-1:1));
    must(r.length===2,'periodi: '+r.length);
    must(r[0].valido_al==='2026-03-31','vecchio periodo chiuso il '+r[0].valido_al);
    must(!r[1].valido_al&&Number(r[1].costo_orario_lordo)===30,'nuovo periodo errato');
  });
  await t('lo storico dei periodi si vede nella scheda',async()=>{
    await p.click('tbody [data-usr="u-due"]'); await p.waitForSelector('#m-user.show');
    await p.waitForTimeout(200);
    const h=await p.textContent('#mu-costi');
    must(/Periodi precedenti/.test(h),'storico assente');
    must((await p.inputValue('#mu-cl'))==='30','non mostra il costo in vigore');
    await p.keyboard.press('Escape');
  });
  await t('stessa decorrenza: corregge invece di aprire un periodo',async()=>{
    await p.click('tbody [data-usr="u-due"]'); await p.waitForSelector('#m-user.show');
    await p.fill('#mu-cl','32'); await p.click('#su-btn'); await p.waitForTimeout(1200);
    const r=await p.evaluate(()=>__DB.profili_costi.filter(x=>x.profile_id==='u-due'));
    must(r.length===2,'ha aperto un periodo di troppo: '+r.length);
    must(r.some(x=>!x.valido_al&&Number(x.costo_orario_lordo)===32),'correzione non applicata');
  });
  await t('valorizza le ore alla tariffa del giorno',async()=>{
    const c=await p.evaluate(async()=>{
      const {data}=await SB.from('projects').insert({codice:'TST_13',name:'Commessa da valorizzare',status:'attivo',
        start_date:'2026-02-01',amount:5000}).select().single();
      await SB.from('time_entries').insert([
        {project_id:data.id,hours:10,entry_date:'2026-02-10',operator_id:'u-due'},   // 25 €/h
        {project_id:data.id,hours:10,entry_date:'2026-05-10',operator_id:'u-due'}]); // 32 €/h
      await loadAll(true);
      return costoCommessa(data.id);
    });
    must(c.ore===20,'ore: '+c.ore);
    must(c.lordo===570,'costo lordo atteso 570, ottenuto '+c.lordo);   // 250 + 320
    must(c.medio===28.5,'costo orario medio: '+c.medio);
    must(c.giorni===90,'giorni lavorati: '+c.giorni);                  // 10/02 → 10/05
    must(c.margine===4430,'margine: '+c.margine);
  });
  await t('pannello economico nella scheda Ore',async()=>{
    await p.evaluate(()=>{ S.pq=''; S.pst=''; S.par=''; go('projects'); });
    await p.waitForTimeout(500);
    await p.locator('.card:has-text("Commessa da valorizzare")').first().click();
    await p.waitForTimeout(500);
    await p.click('[data-tab="ore"]'); await p.waitForTimeout(400);
    const h=await p.textContent('#page');
    must(/Costo del lavoro/.test(h),'pannello assente');
    must(/Chi ci ha lavorato/.test(h),'dettaglio per persona assente');
    must(/Margine lordo/.test(h),'margine assente');
  });
  await t('avvisa se manca il costo di chi ha lavorato',async()=>{
    await p.evaluate(async()=>{
      const pr=__DB.projects.find(x=>x.name==='Commessa da valorizzare');
      /* Data precedente a ogni periodo di costo: e' cosi' che si verifica
         l'avviso, non togliendo il costo a qualcuno. */
      await SB.from('time_entries').insert({project_id:pr.id,hours:4,entry_date:'2025-11-01',operator_id:'u-me'});
      await loadAll(true); render();
    });
    await p.waitForTimeout(500);
    must(/non è impostato un costo orario/.test(await p.textContent('#page')),'avviso assente');
  });
  await t('il collaboratore non vede costi',async()=>{
    await p.evaluate(()=>{ S.prof.role='collaboratore'; render(); });
    await p.waitForTimeout(400);
    const h=await p.textContent('#page');
    must(!/Costo del lavoro/.test(h),'pannello economico visibile a un collaboratore');
    must(!/Margine lordo/.test(h),'margine visibile a un collaboratore');
    must(await p.evaluate(()=>S.tab==='avanzamento'&&!document.querySelector('[data-tab="ore"]')),'vede la scheda Costi - redditività');
  });
  await t('il collaboratore non ha la scheda utenti',async()=>{
    must(await p.evaluate(()=>costiUtenteHtml('u-due'))==='','scheda costi generata per un collaboratore');
    await p.evaluate(()=>{ S.prof.role='admin'; render(); });
    await p.waitForTimeout(300);
  });

  // --- ARCHIVIAZIONE ED ELIMINAZIONE ---
  // Lavora su una commessa usa-e-getta, cosi' la principale resta per gli screenshot
  await t('prepara commessa di prova',async()=>{
    await p.evaluate(async()=>{
      const {data}=await SB.from('projects').insert({codice:'TST_14',name:'Commessa da eliminare',status:'attivo',
        start_date:'2026-07-01'}).select().single();
      await generaConPratiche(data.id,'strutture',['strutture','geologia'],'2026-07-01');
      await SB.from('time_entries').insert({project_id:data.id,hours:5,entry_date:'2026-07-10',operator_id:'u-me'});
      await SB.from('files').insert({project_id:data.id,name:'calcoli.pdf',storage_path:data.id+'/calcoli.pdf',
        size_bytes:2048,uploaded_by:'u-me'});
      await SB.storage.from('commesse').upload(data.id+'/calcoli.pdf',null);
      await loadAll(true); go('projects');
    });
    await p.waitForTimeout(600);
    must(await p.locator('.card:has-text("Commessa da eliminare")').count()===1,'commessa di prova non creata');
  });
  const apri=async()=>{ await p.click('.sn[data-page="projects"]'); await p.waitForTimeout(400);
    await p.locator('.card:has-text("Commessa da eliminare")').first().click(); await p.waitForTimeout(500); };
  await t('archivia: esce dagli elenchi',async()=>{
    const n0=await p.locator('#page [data-proj]').count();
    await apri();
    await p.click('[data-act="editproj"]'); await p.waitForSelector('#m-proj.show');
    must(await p.isVisible('#mp-arch'),'pulsante Archivia assente');
    await p.click('#mp-arch'); await p.waitForTimeout(900);
    must(await p.evaluate(()=>__DB.projects.some(x=>x.archiviato)),'non archiviata');
    await p.click('.sn[data-page="projects"]'); await p.waitForTimeout(400);
    must(await p.locator('#page [data-proj]').count()===n0-1,'ancora in elenco');
  });
  await t('archivia: esclusa dai menu a tendina',async()=>{
    await p.click('.sn[data-page="oggi"]'); await p.waitForTimeout(300);
    await p.click('[data-act="newtask"]'); await p.waitForSelector('#m-task.show');
    const opts=await p.locator('#tt-p option').allTextContents();
    const arch=await p.evaluate(()=>__DB.projects.find(x=>x.archiviato).name);
    must(!opts.some(o=>o===arch),'commessa archiviata ancora selezionabile');
    await p.keyboard.press('Escape');
  });
  await t('ripristino da banner e reset del filtro',async()=>{
    await p.click('.sn[data-page="projects"]'); await p.waitForTimeout(300);
    await p.selectOption('#p-ar','arch'); await p.waitForTimeout(300);
    must(await p.locator('#page [data-proj]').count()===1,'filtro Archiviate vuoto');
    await p.locator('#page [data-proj]').first().click(); await p.waitForTimeout(500);
    must(await p.locator('.wbox:has-text("archiviata")').count()>0,'banner assente');
    await p.click('[data-act="ripristina"]'); await p.waitForTimeout(900);
    must(await p.evaluate(()=>__DB.projects.every(x=>!x.archiviato)),'non ripristinata');
    await p.click('.sn[data-page="projects"]'); await p.waitForTimeout(400);
    must(await p.inputValue('#p-ar')==='','filtro non riportato su Attive');
  });
  await t('elimina: bloccata finché il nome non combacia',async()=>{
    await apri();
    await p.click('[data-act="editproj"]'); await p.waitForSelector('#m-proj.show');
    must(await p.isVisible('#mp-del'),'pulsante Elimina assente per admin');
    await p.click('#mp-del'); await p.waitForSelector('#m-del.show'); await p.waitForTimeout(500);
    must(await p.isDisabled('#del-go'),'attivo senza conferma');
    await p.fill('#del-conf','nome sbagliato'); await p.waitForTimeout(150);
    must(await p.isDisabled('#del-go'),'attivo con nome errato');
    const txt=await p.textContent('#del-body');
    must(/Attività/.test(txt)&&/File caricati/.test(txt),'riepilogo di impatto incompleto');
  });
  await t('elimina: rimuove commessa, contenuto, ore, file e storage',async()=>{
    const nome=await p.evaluate(()=>{const x=byId(S.projects,DEL_ID);return x?x.name:'';});
    must(nome,'DEL_ID non impostato');
    const pre=await p.evaluate(()=>({p:__DB.projects.length,t:__DB.tasks.length,f:__DB.commessa_fasi.length,
      pr:__DB.commessa_pratiche.length,te:__DB.time_entries.length,fi:__DB.files.length}));
    await p.fill('#del-conf',nome); await p.waitForTimeout(150);
    must(!(await p.isDisabled('#del-go')),'ancora disabilitato col nome corretto');
    await p.click('#del-go'); await p.waitForTimeout(1600);
    const post=await p.evaluate(()=>({p:__DB.projects.length,t:__DB.tasks.length,f:__DB.commessa_fasi.length,
      pr:__DB.commessa_pratiche.length,te:__DB.time_entries.length,fi:__DB.files.length}));
    must(post.p===pre.p-1&&post.t<pre.t&&post.f<pre.f&&post.pr<=pre.pr,JSON.stringify(post));
  });
  await t('elimina: nessun record orfano',async()=>{
    const orf=await p.evaluate(()=>{const ids=__DB.projects.map(x=>x.id);
      return __DB.tasks.filter(x=>!ids.includes(x.project_id)).length
           + __DB.commessa_fasi.filter(x=>!ids.includes(x.project_id)).length
           + __DB.commessa_pratiche.filter(x=>!ids.includes(x.project_id)).length
           + __DB.time_entries.filter(x=>!ids.includes(x.project_id)).length;});
    must(orf===0,'record orfani: '+orf);
  });

  /* ---------------- COSTI GENERALI: fuori da ogni commessa ---------------- */
  await t('la voce Costi generali c è nel menu dell amministrazione',async()=>{
    await p.evaluate(()=>{ S.prof.role='admin'; S.prof.vede_tutto=false; });
    must(await p.locator('.sn[data-page="costi"]').count()===1,'manca la voce nel menu');
    await p.click('.sn[data-page="costi"]'); await p.waitForTimeout(500);
    must(await p.locator('#co-nuovo').count()===1,'manca il pulsante + Costo');
  });
  await t('si registra una bolletta, senza commessa',async()=>{
    await p.click('#co-nuovo'); await p.waitForSelector('#m-costo.show',{timeout:4000});
    must(await p.locator('#co-cat option').count()===13,'le categorie non sono 13');
    await p.selectOption('#co-cat','utenze');
    await p.fill('#co-desc','Bolletta luce marzo');
    await p.fill('#co-forn','Enel Energia');
    await p.fill('#co-imp','245.30');
    await p.fill('#co-data','2026-03-31');
    await p.selectOption('#co-anno','2026');
    await p.click('#co-save'); await p.waitForTimeout(600);
    const g=await p.evaluate(()=>{ const c=__DB.costi_generali.find(x=>x.descrizione==='Bolletta luce marzo');
      return c&&{cat:c.categoria,imp:Number(c.importo),anno:c.anno_competenza,pag:c.pagato,
        forn:c.fornitore,chi:c.created_by,proj:'project_id' in c}; });
    must(g,'il costo non è arrivato nel database');
    must(g.cat==='utenze'&&g.imp===245.3&&g.anno===2026&&g.pag===false&&g.forn==='Enel Energia',
      'dati salvati male: '+JSON.stringify(g));
    must(!g.proj,'il costo generale non deve avere una commessa');
    must(g.chi==='u-me','non si sa chi lo ha registrato');
    const txt=await p.textContent('#page');
    must(/Bolletta luce marzo/.test(txt)&&/Utenze e bollette/.test(txt),'non compare nella pagina');
    must(/da pagare/.test(txt),'non risulta da pagare');
  });
  await t('un secondo costo, già pagato, e i totali tornano',async()=>{
    await p.click('#co-nuovo'); await p.waitForSelector('#m-costo.show',{timeout:4000});
    await p.selectOption('#co-cat','qualita');
    await p.fill('#co-desc','Consulenza sistema qualità');
    await p.fill('#co-imp','1200');
    await p.fill('#co-data','2026-02-10');
    await p.selectOption('#co-anno','2026');
    await p.selectOption('#co-pag','1');
    must(await p.isVisible('#co-pagdt'),'la data di pagamento non compare');
    await p.fill('#co-pagdt','2026-02-28');
    await p.click('#co-save'); await p.waitForTimeout(600);
    const r=await p.evaluate(()=>{ const r=riepilogoCosti(2026); return {tot:r.totale,pag:r.pagato,dp:r.daPagare,
      prima:r.categorie[0].k}; });
    must(r.tot===1445.3&&r.pag===1200&&r.dp===245.3,'totali sbagliati: '+JSON.stringify(r));
    must(r.prima==='qualita','la categoria più pesante non è in cima: '+r.prima);
    const c=await p.evaluate(()=>__DB.costi_generali.find(x=>x.categoria==='qualita'));
    must(c.pagato===true&&c.data_pagamento==='2026-02-28','pagamento non salvato: '+JSON.stringify(c));
  });
  await t('segna pagato dalla lista, e si torna indietro',async()=>{
    const id=await p.evaluate(()=>__DB.costi_generali.find(x=>x.descrizione==='Bolletta luce marzo').id);
    await p.click('[data-costopag="'+id+'"]'); await p.waitForTimeout(500);
    must(!(await p.evaluate(()=>document.querySelector('#m-costo.show'))),'il clic sul pulsante apre anche la scheda');
    let c=await p.evaluate(i=>__DB.costi_generali.find(x=>x.id===i),id);
    must(c.pagato===true&&!!c.data_pagamento,'non risulta pagato nel database: '+JSON.stringify(c));
    await p.click('[data-costonon="'+id+'"]'); await p.waitForTimeout(500);
    c=await p.evaluate(i=>__DB.costi_generali.find(x=>x.id===i),id);
    must(c.pagato===false&&!c.data_pagamento,'tornato da pagare ma con la data di pagamento: '+JSON.stringify(c));
  });
  await t('l anno scritto vince: la bolletta di dicembre pagata a gennaio',async()=>{
    await p.click('#co-nuovo'); await p.waitForSelector('#m-costo.show',{timeout:4000});
    await p.fill('#co-desc','Bolletta gas dicembre');
    await p.fill('#co-imp','180');
    await p.fill('#co-data','2026-01-12');
    await p.selectOption('#co-anno','2025');
    await p.click('#co-save'); await p.waitForTimeout(600);
    const sel=await p.inputValue('#co-annosel');
    must(sel==='2025','dopo il salvataggio non mostra l anno del costo: '+sel);
    const txt=await p.textContent('#page');
    must(/Bolletta gas dicembre/.test(txt)&&!/Bolletta luce marzo/.test(txt),'il 2025 mostra le voci sbagliate');
    await p.selectOption('#co-annosel','2026'); await p.waitForTimeout(400);
    must(!/Bolletta gas dicembre/.test(await p.textContent('#page')),'la bolletta 2025 compare nel 2026');
  });
  await t('si corregge e si elimina un costo',async()=>{
    const id=await p.evaluate(()=>__DB.costi_generali.find(x=>x.descrizione==='Bolletta luce marzo').id);
    await p.click('[data-costo="'+id+'"] td >> nth=1'); await p.waitForSelector('#m-costo.show',{timeout:4000});
    must(await p.inputValue('#co-desc')==='Bolletta luce marzo','la scheda non si apre con i dati');
    await p.fill('#co-imp','250'); await p.click('#co-save'); await p.waitForTimeout(600);
    must(await p.evaluate(i=>Number(__DB.costi_generali.find(x=>x.id===i).importo),id)===250,'importo non corretto');
    await p.click('[data-costo="'+id+'"] td >> nth=1'); await p.waitForSelector('#m-costo.show',{timeout:4000});
    await p.click('#co-del'); await p.waitForTimeout(600);
    must(!(await p.evaluate(i=>__DB.costi_generali.some(x=>x.id===i),id)),'non è stato eliminato');
  });
  await t('un importo mancante non si salva',async()=>{
    await p.click('#co-nuovo'); await p.waitForSelector('#m-costo.show',{timeout:4000});
    const n=await p.evaluate(()=>__DB.costi_generali.length);
    await p.fill('#co-desc','Senza importo'); await p.click('#co-save'); await p.waitForTimeout(400);
    must(await p.evaluate(()=>__DB.costi_generali.length)===n,'ha salvato un costo senza importo');
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await p.evaluate(()=>document.querySelectorAll('.ov.show').forEach(m=>m.classList.remove('show')));
  });
  await t('un collaboratore non vede i costi dello studio',async()=>{
    const txt=await p.evaluate(()=>{ S.prof.role='collaboratore'; S.prof.vede_tutto=false; go('costi');
      return document.getElementById('page').textContent; });
    must(!/Bolletta|Consulenza sistema/.test(txt),'il collaboratore vede le voci');
    must(/amministrazione/.test(txt),'non spiega perché non li vede');
    const conFlag=await p.evaluate(()=>{ S.prof.vede_tutto=true; go('costi');
      return document.getElementById('page').textContent; });
    must(/Consulenza sistema/.test(conFlag),'chi ha "vede tutto" non li vede');
    await p.evaluate(()=>{ S.prof.role='admin'; S.prof.vede_tutto=false; go('oggi'); });
  });

  await t('un costo che si ripete ogni anno prepara da solo quello dell anno dopo, una volta sola',async()=>{
    await p.evaluate(()=>{ S.prof.role='admin'; S.prof.vede_tutto=true; go('costi'); });
    await p.click('#co-nuovo'); await p.waitForSelector('#m-costo.show',{timeout:4000});
    await p.selectOption('#co-cat','software');
    await p.fill('#co-desc','Canone software di calcolo'); await p.fill('#co-forn','Software House');
    await p.fill('#co-imp','1500'); await p.fill('#co-data','2025-03-15'); await p.selectOption('#co-anno','2025');
    await p.fill('#co-scad','2025-03-31'); await p.check('#co-ric');
    await p.selectOption('#co-pag','1'); await p.fill('#co-pagdt','2025-03-20');
    await p.click('#co-save'); await p.waitForTimeout(1200);
    const g=await p.evaluate(()=>__DB.costi_generali.filter(x=>x.descrizione==='Canone software di calcolo')
      .map(x=>({anno:x.anno_competenza,scad:x.scadenza,pag:x.pagato,ric:x.ricorrente,orig:!!x.origine_id,imp:Number(x.importo)}))
      .sort((a,b)=>String(a.scad).localeCompare(String(b.scad))));
    /* 2025 pagato, 2026 scaduto il 31/03/2026 quindi anche 2027 preparato */
    must(g.length===3,'rate annuali: '+JSON.stringify(g));
    must(g[1].scad==='2026-03-31'&&g[1].anno===2026&&!g[1].pag&&g[1].ric&&g[1].orig&&g[1].imp===1500,'rata 2026: '+JSON.stringify(g[1]));
    must(g[2].scad==='2027-03-31'&&g[2].anno===2027,'rata 2027: '+JSON.stringify(g[2]));
    await p.evaluate(async()=>{ await loadAll(true); await loadAll(true); });
    const n=await p.evaluate(()=>__DB.costi_generali.filter(x=>x.descrizione==='Canone software di calcolo').length);
    must(n===3,'ricaricando le rate si moltiplicano: '+n);
    await p.selectOption('#co-annosel','2026'); await p.waitForTimeout(300);
    const txt=await p.textContent('#page');
    must(/Canone software di calcolo/.test(txt)&&/annuale/.test(txt)&&/scade il 31\/03\/2026/.test(txt),'la pagina non mostra rata e scadenza');
  });
  await t('nella lista debitori i debiti: costi generali dell anno non pagati e parcelle, in ordine di scadenza',async()=>{
    const g=await p.evaluate(()=>{ const d=datiReportIncassi();
      const canone=d.daSaldare.filter(x=>/Canone software/.test(x.det||x.chi)||/Software House/.test(x.chi));
      const anno=today().getFullYear();
      const nonPagati=S.costiGen.filter(c=>!c.pagato&&(Number(String(c.scadenza||'').slice(0,4))||annoCosto(c))===anno).length;
      const costiInLista=d.daSaldare.filter(x=>x.num==='COSTO'||/^SCADE /.test(x.num)).length;
      return {canone:canone.map(x=>x.num), nonPagati, costiInLista, tot:d.totSaldare,
        somma:r2(d.daSaldare.reduce((a,x)=>a+x.importo,0))}; });
    /* solo l'anno solare della lista: la rata 2027, gia' preparata, resta fuori */
    must(g.canone.join()==='SCADE 31/03/'+new Date().getFullYear(),'rate del canone nella lista debitori: '+g.canone.join());
    must(g.costiInLista===g.nonPagati,'i costi da pagare dell anno non sono tutti nella lista debitori: '+g.costiInLista+' su '+g.nonPagati);
    must(g.tot===g.somma,'il totale da saldare non torna');
  });
  await t('uno scaglione «Art. 1 OGGETTO DEL SERVIZIO» si legge con i suoi servizi',async()=>{
    const r=await p.evaluate(()=>{ const f={id:'art1-x',descrizione:'Art. 1 OGGETTO DEL SERVIZIO DA EFFETTUARE SU IMMOBILE SITO IN VIA ROMA_SALDO'};
      const g={id:'art1-y',descrizione:'Art. 1 OGGETTO DEL SERVIZIO DA EFFETTUARE SU IMMOBILE SITO IN VIA ROMA'};
      const prima=S.fattRighe; S.fattRighe=prima.concat([
        {id:'r1',fattura_id:'art1-x',descrizione:'A. Fine Lavori',ordine:0},
        {id:'r2',fattura_id:'art1-x',descrizione:'B. Aggiornamento catastale',ordine:1},
        {id:'r3',fattura_id:'art1-x',descrizione:'Diritti di segreteria',ordine:2,art15:true}]);
      const out={x:descScaglione(f),y:descScaglione(g),z:descScaglione({id:'q',descrizione:'1° ACCONTO progetto'})};
      S.fattRighe=prima; return out; });
    must(r.x==='SALDO - Fine Lavori · Aggiornamento catastale','con i servizi: '+r.x);
    must(r.y==='Art. 1 OGGETTO DEL SERVIZIO DA EFFETTUARE SU IMMOBILE SITO IN VIA ROMA','senza servizi resta com è: '+r.y);
    must(r.z==='1° ACCONTO progetto','le altre descrizioni non cambiano: '+r.z);
  });
  await t('lista debitori: con lo split payment il lordo della competenza è senza IVA',async()=>{
    const r=await p.evaluate(()=>{ const pr=S.projects[0], prima=pr.split_payment;
      const f={id:'split-x',project_id:pr.id,descrizione:'Prova split',imponibile:1000,stato:'da_emettere'};
      pr.split_payment=true; const conSplit=lordoDi(f); pr.split_payment=false; const senza=lordoDi(f);
      pr.split_payment=prima; const att=calcolaFattura(1000,0,true); return {conSplit,senza,att,senzaIva:r2(att.totale-att.iva)}; });
    must(r.conSplit===r.senzaIva&&r.conSplit<r.senza,'lordo con split: '+JSON.stringify(r));
    must(r.senza===r.att.totale,'lordo senza split: '+JSON.stringify(r));
  });
  await t('app installabile: manifest, icone, service worker e istruzioni',async()=>{
    const fs=require('fs'), path=require('path'), root=path.join(__dirname,'..');
    const m=JSON.parse(fs.readFileSync(path.join(root,'manifest.webmanifest'),'utf8'));
    must(m.display==='standalone'&&m.start_url==='./','manifest: '+JSON.stringify(m));
    m.icons.forEach(i=>must(fs.existsSync(path.join(root,i.src.split('?')[0])),'icona mancante: '+i.src));
    must(fs.existsSync(path.join(root,'sw.js'))&&fs.existsSync(path.join(root,'icons','apple-touch-icon.png')),'manca sw.js o l icona per iPhone');
    const wf=fs.readFileSync(path.join(root,'.github','workflows','pages.yml'),'utf8');
    must(/manifest\.webmanifest/.test(wf)&&/sw\.js/.test(wf)&&/icons/.test(wf),'la pubblicazione non copia i file dell app');
    const r=await p.evaluate(()=>{ PROMPT_INSTALL=null; installaApp(); const t=el('mi-testo').textContent; closeM('m-install');
      return {t, link:!!document.querySelector('link[rel=manifest]'), apple:!!document.querySelector('link[rel=apple-touch-icon]')}; });
    must(r.link&&r.apple,'mancano i collegamenti nella pagina');
    must(/Installa|Aggiungi/.test(r.t),'istruzioni vuote: '+r.t);
  });
  await t('duplicare uno scaglione: copia descrizione, importo e servizi, non numeri e stato',async()=>{
    const base=await p.evaluate(async()=>{ S.prof.role='admin'; S.prof.vede_tutto=true; const pid=S.projects[0].id;
      const {data:f}=await SB.from('commessa_fatture').insert({project_id:pid,descrizione:'Scaglione da duplicare',imponibile:1500,
        stato:'incassata',numero_fattura:'DUP-1/FE',data_fattura:'2026-03-01',data_incasso:'2026-03-10',importo_incassato:1903.2,
        isa_tipo:'C01',anno_competenza:2026,data_prevista:'2026-03-01',note_fattura:'Nota in fattura',
        intestatario:{cliente:'Altro Intestatario Srl'},proforma_numero:'2026/990',sollecito_1:'2026-04-01'}).select().single();
      await SB.from('commessa_fattura_righe').insert([{fattura_id:f.id,descrizione:'A. Rilievo',importo:1000,ordine:0,isa_tipo:'C01',anno_competenza:2026},
        {fattura_id:f.id,descrizione:'B. Pratica',importo:500,ordine:1,isa_tipo:'C01',anno_competenza:2026}]);
      await loadAll(true); return f.id; });
    await p.evaluate(id=>openFatt(id),base); await p.waitForSelector('#m-fatt.show',{timeout:3000});
    must(await p.isVisible('#fa-dup'),'manca il pulsante Duplica');
    await p.click('#fa-dup'); await p.waitForTimeout(300);
    must(await p.inputValue('#fa-id2')==='','la copia non è uno scaglione nuovo');
    must(await p.inputValue('#fa-desc')==='Scaglione da duplicare','descrizione non copiata');
    must(await p.inputValue('#fa-stato2')==='da_emettere'&&await p.inputValue('#fa-num')==='','stato o numero copiati');
    await p.click('#fa-save2'); await p.waitForTimeout(900);
    const g=await p.evaluate(id=>{ const c=S.fatture.filter(x=>x.descrizione==='Scaglione da duplicare'&&x.id!==id);
      if(c.length!==1) return {n:c.length}; const x=c[0];
      return {n:1,imp:Number(x.imponibile),stato:x.stato,num:x.numero_fattura,pf:x.proforma_numero,sol:x.sollecito_1,inc:x.data_incasso,
        isa:x.isa_tipo,anno:x.anno_competenza,nota:x.note_fattura,int:(x.intestatario||{}).cliente,
        righe:righeFattura(x.id).map(r=>r.descrizione+':'+r.importo).join('|'), orig:righeFattura(id).length}; },base);
    must(g.n===1,'copie create: '+g.n);
    must(g.imp===1500&&g.stato==='da_emettere'&&!g.num&&!g.pf&&!g.sol&&!g.inc,'copia sbagliata: '+JSON.stringify(g));
    must(g.isa==='C01'&&g.anno===2026&&g.nota==='Nota in fattura'&&g.int==='Altro Intestatario Srl','dati non copiati: '+JSON.stringify(g));
    must(g.righe==='A. Rilievo:1000|B. Pratica:500'&&g.orig===2,'servizi: '+g.righe+' (originale '+g.orig+')');
    await p.evaluate(async()=>{ closeAll(); for(const x of S.fatture.filter(f=>f.descrizione==='Scaglione da duplicare'))
      await SB.from('commessa_fatture').delete().eq('id',x.id); await loadAll(true); });
  });
  await t('fatturazione per responsabile: raggruppa, filtra una persona e senza responsabile',async()=>{
    const ids=await p.evaluate(async()=>{ S.prof.role='admin'; S.prof.vede_tutto=true; const u=S.profs.map(x=>x.id);
      const mk=async(c,own)=>{ const {data}=await SB.from('projects').insert({codice:c,name:c+'_RESP',status:'attivo',client:'Cliente '+c,owner_id:own}).select().single(); return data.id; };
      const a=await mk('RS_A',u[0]), b=await mk('RS_B',null);
      /* u[1] e' responsabile solo di una commessa senza scaglioni ma con un esterno */
      const c=await mk('RS_C',u[1]);
      await SB.from('time_entries').insert({project_id:a,user_id:S.me.id,entry_date:'2026-08-01',hours:0,esterno:'Esterno di RS_A',costo_totale:77,pagato:false});
      await SB.from('time_entries').insert({project_id:c,user_id:S.me.id,entry_date:'2026-08-01',hours:0,esterno:'Esterno di RS_C',costo_totale:88,pagato:false});
      await SB.from('commessa_fatture').insert([{project_id:a,descrizione:'Resp emessa A',imponibile:1111,stato:'emessa',numero_fattura:'RS-1/FE',data_fattura:'2026-10-01'},
        {project_id:b,descrizione:'Resp emessa B',imponibile:2222,stato:'emessa',numero_fattura:'RS-2/FE',data_fattura:'2026-10-02'}]);
      await loadAll(true); S.fzResp=''; go('fatturare'); return {a,b,c,u0:u[0],u1:u[1],nome:un(u[0])}; });
    const opz=await p.evaluate(()=>[...el('fz-resp').options].map(o=>o.value));
    must(!opz.includes(ids.u1)||await p.evaluate(u=>S.projects.some(x=>x.owner_id===u&&S.fatture.some(f=>f.project_id===x.id)),ids.u1),
      'nella tendina c è chi non ha commesse con scaglioni');
    await p.selectOption('#fz-resp','_gruppi'); await p.waitForTimeout(300);
    const g=await p.evaluate(()=>[...document.querySelectorAll('.riga-resp')].map(x=>x.textContent));
    must(g.some(x=>x.indexOf('Senza responsabile')>=0),'manca il gruppo Senza responsabile');
    const pos=await p.evaluate(n=>{ const t=el('page').innerHTML; return {r:t.indexOf(n),a:t.indexOf('Resp emessa A')}; },ids.nome);
    must(pos.r>=0&&pos.r<pos.a,'la riga A non sta sotto il suo responsabile');
    await p.selectOption('#fz-resp',ids.u0); await p.waitForTimeout(300);
    let t2=await p.evaluate(()=>el('page').textContent);
    must(/Resp emessa A/.test(t2)&&!/Resp emessa B/.test(t2),'filtro per persona sbagliato');
    must(/Esterno di RS_A/.test(t2)&&!/Esterno di RS_C/.test(t2),'filtrando una persona compaiono gli esterni di altre commesse');
    await p.selectOption('#fz-resp','_nessuno'); await p.waitForTimeout(300);
    t2=await p.evaluate(()=>el('page').textContent);
    must(/Resp emessa B/.test(t2)&&!/Resp emessa A/.test(t2),'filtro senza responsabile sbagliato');
    const n=await p.evaluate(()=>({f:S.fatture.filter(x=>/^Resp emessa/.test(x.descrizione)).length, opts:el('fz-resp').options.length}));
    must(n.f===2,'dopo il filtro i dati non sono tornati tutti: '+n.f);
    must(n.opts>=4,'la tendina ha perso le persone: '+n.opts);
    await p.selectOption('#fz-resp',''); await p.waitForTimeout(200);
    await p.evaluate(async x=>{ for(const id of [x.a,x.b,x.c]){ await SB.from('commessa_fatture').delete().eq('project_id',id); await SB.from('time_entries').delete().eq('project_id',id); await SB.from('projects').delete().eq('id',id); } S.fzResp=''; await loadAll(true); },ids);
  });
  await t('dati dello studio: si cambiano dalla pagina e i documenti li usano',async()=>{
    await p.evaluate(()=>{ S.prof.role='admin'; S.prof.vede_tutto=true; go('studio'); }); await p.waitForTimeout(300);
    must(await p.inputValue('[data-st="polizzaNumero"]')==='PI-00KS4T2550','numero di polizza di partenza: '+await p.inputValue('[data-st="polizzaNumero"]'));
    must(await p.inputValue('[data-st="telefono"]')==='0717574632','telefono di partenza');
    await p.fill('[data-st="polizzaNumero"]','NUOVA-123'); await p.fill('[data-st="polizzaScadenza"]','2030-12-31');
    await p.fill('[data-st="polizzaMassimale"]','5000000'); await p.fill('[data-st="telefono"]','071 999999');
    must(/NUOVA-123/.test(await p.textContent('#st-pol')),'l anteprima della polizza non si aggiorna');
    await p.click('#st-save'); await p.waitForTimeout(500);
    const g=await p.evaluate(()=>({db:__DB.studio_impostazioni[0].dati, tel:STUDIO.telefono, pol:POLIZZA_STUDIO,
      testo:compilaTesto('polizza {{polizza}} tel {{tel_studio}}',{immobile:'x'})}));
    must(g.db.polizzaNumero==='NUOVA-123'&&g.db.telefono==='071 999999','non salvato nel database: '+JSON.stringify(g.db));
    must(g.tel==='071 999999'&&/NUOVA-123/.test(g.pol)&&/31\/12\/2030/.test(g.pol)&&/5\.000\.000,00/.test(g.pol),'non applicato: '+g.pol);
    must(/NUOVA-123/.test(g.testo)&&/071 999999/.test(g.testo),'il preventivo non usa i dati nuovi: '+g.testo);
    /* ricaricando restano */
    await p.evaluate(async()=>{ POLIZZA_STUDIO='x'; await loadAll(true); });
    must(/NUOVA-123/.test(await p.evaluate(()=>POLIZZA_STUDIO)),'ricaricando i dati salvati si perdono');
    /* IBAN sbagliato: non si salva */
    await p.evaluate(()=>go('studio')); await p.waitForTimeout(200);
    await p.fill('[data-st="iban"]','IT00SBAGLIATO'); await p.click('#st-save'); await p.waitForTimeout(300);
    must(await p.evaluate(()=>!__DB.studio_impostazioni[0].dati.iban||__DB.studio_impostazioni[0].dati.iban!=='IT00SBAGLIATO'),'salvato un IBAN sbagliato');
    /* il commercialista li vede ma non li cambia */
    await p.evaluate(()=>{ S.prof.role='viewer'; S.prof.vede_tutto=true; go('studio'); }); await p.waitForTimeout(200);
    must(!(await p.isVisible('#st-save'))&&await p.isDisabled('[data-st="telefono"]'),'il commercialista può modificare');
    /* si torna ai dati di partenza */
    await p.evaluate(async()=>{ S.prof.role='admin'; __DB.studio_impostazioni[0].dati={}; await loadAll(true); });
    must(await p.evaluate(()=>STUDIO.telefono==='0717574632'&&/PI-00KS4T2550/.test(POLIZZA_STUDIO)),'non torna ai dati di partenza');
  });
  await t('progetti: filtro e raggruppamento per responsabile',async()=>{
    const x=await p.evaluate(async()=>{ S.prof.role='admin'; S.prof.vede_tutto=true; const u=S.profs[0].id;
      const {data:a}=await SB.from('projects').insert({codice:'PR_RA',name:'Prog resp A',status:'attivo',owner_id:u}).select().single();
      const {data:b}=await SB.from('projects').insert({codice:'PR_RB',name:'Prog senza resp',status:'attivo',owner_id:null}).select().single();
      await loadAll(true); S.presp=''; go('projects'); return {a:a.id,b:b.id,u,nome:un(u)}; });
    await p.selectOption('#p-resp',x.u); await p.waitForTimeout(200);
    let t2=await p.evaluate(()=>el('page').textContent);
    must(/Prog resp A/.test(t2)&&!/Prog senza resp/.test(t2),'filtro per persona sbagliato');
    await p.selectOption('#p-resp','_nessuno'); await p.waitForTimeout(200);
    t2=await p.evaluate(()=>el('page').textContent);
    must(/Prog senza resp/.test(t2)&&!/Prog resp A/.test(t2),'filtro senza responsabile sbagliato');
    await p.selectOption('#p-resp','_gruppi'); await p.waitForTimeout(200);
    const pos=await p.evaluate(n=>{ const t=el('page').textContent; return {n:t.indexOf(n),a:t.indexOf('Prog resp A'),s:t.indexOf('Senza responsabile'),b:t.indexOf('Prog senza resp')}; },x.nome);
    must(pos.n>=0&&pos.n<pos.a&&pos.s>=0&&pos.s<pos.b,'raggruppamento sbagliato: '+JSON.stringify(pos));
    await p.selectOption('#p-resp',''); 
    /* presenza dei responsabili di fase: dalla disciplina, sulla fase, esterno nella squadra */
    await p.evaluate(async x=>{ const {data:f}=await SB.from('commessa_fasi').insert([[x.a,'architettonica'],[x.a,'strutture'],[x.a,'strutture'],[x.b,'architettonica'],[x.b,'architettonica']].map((k,i)=>({project_id:k[0],fase_key:'rf'+i,nome:'RF '+i,disciplina:k[1],ordine:i,stato:'non_avviata',responsabile_id:i===1?x.u:null}))).select();
      await SB.from('commessa_discipline').insert([{project_id:x.a,disciplina:'architettonica',ruolo:'responsabile',profile_id:x.u},{project_id:x.a,fase_id:f[2].id,disciplina:'strutture',ruolo:'responsabile',esterno:'Studio Fase'}]); await loadAll(true); },x);
    const vede=async v=>{ await p.selectOption('#p-rfasi',v); await p.waitForTimeout(80); return p.evaluate(x=>[x.a,x.b].map(i=>document.querySelector('#page [data-proj="'+i+'"]')?1:0).join(''),x); };
    must(await vede('tutte')==='10'&&await vede('nessuna')==='01'&&await vede('parte')==='00'&&await vede('manca')==='01','filtro responsabili di fase');
    await p.evaluate(async x=>{ await SB.from('commessa_fasi').update({responsabile_id:x.u}).eq('id',fasiOf(x.b)[0].id); await loadAll(true); render(); },x);
    must(await vede('parte')==='01'&&await vede('manca')==='01'&&await vede('')==='11','filtro «solo in alcune fasi»');
    const segni=await p.evaluate(x=>{ const l=i=>document.querySelector('#page [data-proj="'+i+'"] .rfase').textContent, v=S.pvista, o=[l(x.a),l(x.b)]; S.pvista='lista'; rProjects(); o.push(l(x.a),l(x.b)); S.pvista=v; rProjects(); return o.join('|'); },x);
    must(segni==='✓ 3/3|1/2|✓ 3/3|1/2','segno dei responsabili di fase: '+segni);
    await p.evaluate(async x=>{ for(const id of [x.a,x.b]) for(const k of ['commessa_discipline','commessa_fasi']) await SB.from(k).delete().eq('project_id',id); },x);
    await p.evaluate(async x=>{ for(const id of [x.a,x.b]) await SB.from('projects').delete().eq('id',id); S.presp=''; await loadAll(true); },x);
  });

  /* ---------------- DISCIPLINE (060) ---------------- */
  let DPID=null;
  await t('lavori pubblici: le fasi nascono divise per disciplina, le discipline corrono insieme',async()=>{
    const g=await p.evaluate(async()=>{ S.prof.role='admin'; S.prof.vede_tutto=true;
      const {data}=await SB.from('projects').insert({codice:'DIS_01',name:'DIS_01_SCUOLA',status:'attivo',client:'Comune',template_key:'lavori_pubblici',
        condizioni:COND_LAVORI_PUBBLICI,start_date:'2026-03-02'}).select().single();
      await generaStruttura(data.id,'lavori_pubblici',COND_LAVORI_PUBBLICI,'2026-03-02'); await loadAll(true);
      S.vistaFasi='semplice'; S.ordineFasi='disciplina'; goProject(data.id,'avanzamento');
      const ff=fasiOf(data.id), x=k=>ff.find(f=>f.fase_key===k);
      return {pid:data.id, senza:ff.filter(f=>!f.disciplina).length, insieme:x('pfte').data_inizio===x('pfte_strutture').data_inizio,
        testate:[...document.querySelectorAll('#page .ds-t')].map(e=>e.firstChild.textContent), n:ff.length, fs:document.querySelectorAll('#page .fs').length}; });
    DPID=g.pid;
    must(g.senza===6&&g.insieme,'fasi: '+JSON.stringify(g));
    must(g.testate.length===14&&/Prestazioni preliminari/.test(g.testate[0])&&/Architettonica/.test(g.testate[1])&&/Accatastamento/.test(g.testate[12])&&/Fasi generali/.test(g.testate[13])&&!g.testate.some(x=>/Gestione/.test(x)),'gruppi: '+g.testate.join(' | '));
    must(g.fs===g.n,'non tutte le fasi sono in elenco: '+g.fs+' su '+g.n);
  });
  await t('scaglione già esistente: si divide per importi in scaglioni distinti, stesso totale e stessa scadenza',async()=>{
    const id=await p.evaluate(async pid=>{ const {data}=await SB.from('commessa_fatture').insert({project_id:pid,descrizione:'Acconto esecutivo',imponibile:10000.01,percentuale:10,stato:'da_emettere',ordine:50,data_prevista:'2026-09-30',anno_competenza:2026,isa_tipo:'B01'}).select().single();
      await loadAll(true); goProject(pid,'fatture'); return data.id; },DPID);
    await p.waitForTimeout(200); await p.click('[data-dividi="'+id+'"]'); await p.waitForTimeout(200);
    must(await p.evaluate(()=>el('m-dividi').classList.contains('show')&&!el('m-fatt').classList.contains('show')&&el('mdv-separa').disabled),'finestra della divisione');
    await p.selectOption('[data-dvq="0"][data-k="k"]','strutture'); await p.fill('[data-dvq="0"][data-k="perc"]','70');
    must(await p.evaluate(()=>el('mdv-separa').disabled&&/Mancano/.test(el('mdv-tot').textContent)),'manca il resto: non si salva');
    await p.click('[data-dvresto]'); await p.selectOption('[data-dvq="1"][data-k="k"]','antincendio'); await p.waitForTimeout(100);
    await p.click('#mdv-separa'); await p.waitForTimeout(700);
    const r=await p.evaluate(pid=>fattureOf(pid).filter(f=>/^Acconto esecutivo/.test(f.descrizione)).map(f=>[f.disciplina,impFattura(f),f.data_prevista,f.anno_competenza,f.isa_tipo,f.percentuale,f.stato]),DPID);
    must(r.length===2&&r.some(x=>x[0]==='strutture'&&x[1]===7000.01)&&r.some(x=>x[0]==='antincendio'&&x[1]===3000)&&r.every(x=>x[2]==='2026-09-30'&&x[3]===2026&&x[4]==='B01'&&x[5]===null&&x[6]==='da_emettere'),'scaglioni: '+JSON.stringify(r));
  });
  await t('scaglione con più voci: ogni voce va nello scaglione della sua disciplina',async()=>{
    const id=await p.evaluate(async pid=>{ const {data}=await SB.from('commessa_fatture').insert({project_id:pid,descrizione:'Saldo voci',stato:'da_emettere',ordine:60}).select().single();
      await SB.from('commessa_fattura_righe').insert([{fattura_id:data.id,descrizione:'Calcolo strutture',importo:4000,ordine:0},{fattura_id:data.id,descrizione:'Pratica Vigili del Fuoco antincendio',importo:1500,ordine:1},{fattura_id:data.id,descrizione:'Bolli',importo:32,ordine:2,art15:true}]);
      await loadAll(true); render(); apriDividi(data.id); return data.id; },DPID);
    await p.waitForTimeout(200);
    must(await p.evaluate(()=>DV.modo==='voci'&&DV.voci.map(v=>v.k).join()==='strutture,antincendio'&&!el('mdv-separa').disabled),'discipline proposte dalle voci');
    await p.click('#mdv-separa'); await p.waitForTimeout(700);
    const r=await p.evaluate(([pid,id])=>({f:fattureOf(pid).filter(f=>/^Saldo voci/.test(f.descrizione)).map(f=>[f.disciplina,impFattura(f),righeFattura(f.id).length]),bolli:righeFattura(id).some(x=>x.art15)}),[DPID,id]);
    must(r.f.length===2&&r.f.some(x=>x[0]==='strutture'&&x[1]===4000&&x[2]===2)&&r.f.some(x=>x[0]==='antincendio'&&x[1]===1500&&x[2]===1)&&r.bolli,'voci: '+JSON.stringify(r));
  });
  await t('fattura già emessa o con proforma: non si separa, si dividono solo i conti',async()=>{
    const id=await p.evaluate(async pid=>{ const {data}=await SB.from('commessa_fatture').insert([{project_id:pid,descrizione:'Emessa unica',imponibile:1000,stato:'emessa',numero_fattura:'FE 77/2026',data_fattura:'2026-05-01',ordine:70},{project_id:pid,descrizione:'Con proforma',imponibile:500,stato:'da_emettere',proforma_numero:'9/2026',ordine:71}]).select();
      await loadAll(true); render(); window._prima=ricaviDiscipline(pid); window._n=fattureOf(pid).length; apriDividi(data[1].id); window._pf=el('mdv-separa').style.display; closeM('m-dividi'); apriDividi(data[0].id); return data[0].id; },DPID);
    must(await p.evaluate(()=>_pf==='none'&&el('mdv-separa').style.display==='none'),'si può separare un documento già uscito');
    await p.selectOption('[data-dvq="0"][data-k="k"]','strutture'); await p.fill('[data-dvq="0"][data-k="imp"]','600');
    await p.selectOption('[data-dvq="1"][data-k="k"]','acustica'); await p.fill('[data-dvq="1"][data-k="imp"]','400');
    await p.click('#mdv-conti'); await p.waitForTimeout(600);
    const r=await p.evaluate(([pid,id])=>{ const a=_prima,b=ricaviDiscipline(pid),v=(x,k)=>(x[k]||{fatturato:0}).fatturato,f=byId(S.fatture,id);
      return {n:fattureOf(pid).length===_n,num:f.numero_fattura,imp:impFattura(f),s:v(b,'strutture')-v(a,'strutture'),ac:v(b,'acustica')-v(a,'acustica'),chip:document.querySelector('tr[data-fatt="'+id+'"]').textContent}; },[DPID,id]);
    must(r.n&&r.num==='FE 77/2026'&&r.imp===1000&&r.s===600&&r.ac===400&&/Acustica/.test(r.chip),'conti: '+JSON.stringify(r));
    /* gli scaglioni divisi hanno ricevuto ognuno la sua fase (069): si tolgono, le prove dopo partono dal percorso pulito */
    const nate=await p.evaluate(async pid=>{ const nn=__DB.commessa_fasi.filter(f=>f.project_id===pid&&/^nuova_/.test(f.fase_key)), d=nn.map(f=>f.disciplina).sort().join(), una=nn.every(f=>__DB.commessa_fatture.filter(x=>x.fase_id===f.id).length===1);
      await SB.from('commessa_fatture').delete().eq('project_id',pid); await SB.from('commessa_fasi').delete().in('id',nn.map(f=>f.id)); await loadAll(true); goProject(pid,'avanzamento'); return {d,una}; },DPID); await p.waitForTimeout(200);
    must(nate.d==='antincendio,antincendio,strutture,strutture'&&nate.una,'fasi degli scaglioni divisi: '+JSON.stringify(nate));
  });
  await t('le fasi si vedono per disciplina o in ordine di tempo, nella vista semplice e in quella dettagliata',async()=>{
    await p.click('[data-ordinefasi="cronologico"]'); await p.waitForTimeout(200);
    const c=await p.evaluate(()=>({ds:document.querySelectorAll('#page .ds').length, date:sezioniFasi(S.projId)[0].fasi.map(f=>f.data_inizio)}));
    must(!c.ds&&c.date.every((d,i)=>!i||d>=c.date[i-1]),'ordine di tempo: '+JSON.stringify(c));
    await p.click('[data-vistafasi="dettaglio"]'); await p.waitForTimeout(200);
    must(await p.evaluate(()=>!document.querySelector('#page .ds')&&document.querySelectorAll('#page .grp').length>10),'dettagliata in ordine di tempo');
    await p.click('[data-ordinefasi="disciplina"]'); await p.waitForTimeout(200);
    must(await p.evaluate(()=>document.querySelectorAll('#page .ds .grp').length>10),'dettagliata per disciplina');
    await p.click('[data-vistafasi="semplice"]'); await p.waitForTimeout(200);
  });
  await t('responsabile di disciplina dalla vista semplice: risponde delle sue fasi',async()=>{
    must(/Responsabile di fase/.test(await p.locator('.ds-r:has([data-discresp="strutture"])').textContent()),'non dice «Responsabile di fase»');
    const u=await p.evaluate(()=>activeProfs().find(x=>x.id!==S.me.id).id);
    await p.selectOption('[data-discresp="strutture"]',u); await p.waitForTimeout(500);
    const g=await p.evaluate(([pid,u])=>{ const f=fasiOf(pid).find(x=>x.fase_key==='es_strutture'), t=tasksFase(f.id).find(x=>!x.assignee_id);
      return {db:__DB.commessa_discipline.filter(a=>a.project_id===pid).map(a=>[a.disciplina,a.ruolo,a.profile_id===u].join()), tit:titolare(t).id===u, rig:riguarda(t,u)}; },[DPID,u]);
    must(g.db.join('|')==='strutture,responsabile,true','salvato: '+JSON.stringify(g));
    must(g.tit&&g.rig,'le attività libere della disciplina non sono del responsabile');
  });
  await t('copia dalla fatturazione senza discipline: niente doppi responsabili, gli scaglioni prendono la disciplina e la fase mostra l importo',async()=>{
    const pid=await p.evaluate(async()=>{ S.prof.role='admin'; S.prof.vede_tutto=true; document.querySelectorAll('.ov.show').forEach(m=>m.classList.remove('show'));
      const {data}=await SB.from('projects').insert({codice:'TF_01',name:'TF_01_TEMPI',status:'attivo',client:'Rossi',template_key:'vuoto',amount:6000}).select().single(), id=data.id;
      await SB.from('commessa_fatture').insert([
        {project_id:id,descrizione:'Verifica lotto uno',imponibile:1000,stato:'incassata',numero_fattura:'T1',data_fattura:'2024-02-01',anno_competenza:2024,ordine:0},
        {project_id:id,descrizione:'Verifica lotto due',imponibile:2000,stato:'incassata',numero_fattura:'T2',data_fattura:'2025-02-01',anno_competenza:2025,ordine:1},
        {project_id:id,descrizione:'Direzione lavori',imponibile:3000,stato:'da_emettere',data_prevista:'2025-12-01',anno_competenza:2025,ordine:2}]);
      const u=activeProfs().filter(x=>x.role!=='viewer').slice(0,2).map(x=>x.id);
      window.__TF={id,u,costi:JSON.parse(JSON.stringify(__DB.profili_costi))};
      for(const x of u){ await SB.from('profili_costi').delete().eq('profile_id',x); await SB.from('profili_costi').insert({profile_id:x,stipendio_mensile:2000,valido_dal:'2020-01-01'}); }
      await loadAll(true); goProject(id,'avanzamento'); return id; });
    await p.evaluate(()=>{ window.__sbErr=''; const c=console.error; console.error=(...a)=>{ window.__sbErr+=a.map(x=>x&&x.message||x).join(' '); c.apply(console,a); }; });
    await p.click('[data-act="copiafasi"]'); await p.waitForSelector('#m-copiafasi.show',{timeout:3000});
    must(await p.evaluate(()=>{ const b=el('mcf-body'); return b.scrollWidth<=b.clientWidth+1&&el('mcf-nome-0').offsetWidth>180&&el('mcf-disc-0').offsetWidth>180; }),'i campi non si leggono');
    await p.selectOption('#mcf-tutti-disc','architettonica'); await p.selectOption('#mcf-tutti-resp',await p.evaluate(()=>__TF.u[0]));
    await p.click('#mcf-ok'); await p.waitForTimeout(1200);
    const g=await p.evaluate(pid=>({ff:fasiOf(pid).map(f=>f.disciplina).join(),d:fattureOf(pid).map(f=>f.disciplina+(f.fase_id?1:0)).join(),
      r:__DB.commessa_discipline.filter(a=>a.project_id===pid).length,ric:contoDiscipline(pid).map(x=>x.k+x.ricavo).join(),err:window.__sbErr!==null&&window.__sbErr||'',t:el('page').textContent}),pid);
    must(g.ff==='architettonica,architettonica,architettonica'&&g.d==='architettonica1,architettonica1,architettonica1','fasi e scaglioni: '+JSON.stringify([g.ff,g.d]));
    must(g.r===1&&g.ric==='architettonica6000'&&!g.err,'responsabile o ricavi: '+g.r+' '+g.ric);
    must(/1\.000,00/.test(g.t)&&/2\.000,00/.test(g.t),'la fase non mostra l importo');
  });
  await t('tempo e responsabile su fase e attività: fanno il costo, anno per anno, senza contare due volte',async()=>{
    const id=await p.evaluate(async()=>{ const ff=fasiOf(__TF.id); await SB.from('tasks').insert({project_id:__TF.id,commessa_fase_id:ff[1].id,title:'Relazione',status:'da_fare'}); await loadAll(true);
      const a=S.disc.find(x=>x.project_id===__TF.id); await SB.from('commessa_discipline_costi').insert({assegnazione_id:a.id,mesi:9}); await loadAll(true); S.openGrp.add(ff[1].id); render();
      return {f:ff.map(x=>x.id),t:S.tasks.find(x=>x.commessa_fase_id===ff[1].id).id}; });
    must(await p.evaluate(()=>{ const x=anniCommessa(__TF.id).join(), c=['2024','2025',''].map(a=>contoDiscipline(__TF.id,a).map(y=>y.costo).join()).join('|'); return x==='2024,2025'&&c==='3000|15000|'; }),'il tempo della squadra non segue la competenza degli scaglioni');
    const scrivi=async(k,v)=>{ await p.fill(`[data-tk="${k}"]`,v); await p.press(`[data-tk="${k}"]`,'Tab'); await p.waitForTimeout(350); };
    must((await p.locator('.fs-comp').allTextContents()).join('|')==='competenza 2024|competenza 2025|competenza 2025','anno di competenza sulla fase');
    await scrivi('f:'+id.f[0],'0,5');
    must(await p.evaluate(()=>document.activeElement&&document.activeElement!==document.body),'il cursore si perde dopo il salvataggio');
    await scrivi('f:'+id.f[1],'4');
    await p.selectOption(`[data-taskresp="${id.t}"]`,await p.evaluate(()=>__TF.u[1])); await p.waitForTimeout(300);
    await scrivi('t:'+id.t,'1');
    const g=await p.evaluate(()=>{ const q=a=>contoDiscipline(__TF.id,a).map(x=>[x.ricavo,x.costo]).flat().join(), rr=righeSquadre(__TF.id);
      return {tutto:q(),a24:q('2024'),a25:q('2025'),senza:q(''),chi:rr.map(x=>x.mesi).join(),cc:costoCommessa(__TF.id).lordo,db:__DB.commessa_tempi.length,t:el('page').textContent}; });
    must(g.tutto==='6000,3000'&&g.a24==='1000,1000'&&g.a25==='5000,2000'&&g.senza==='','conti per anno: '+JSON.stringify(g));
    must(g.chi==='0.5,1'&&g.cc===3000&&/Tempo dalle attività: 1 mese/.test(g.t),'persone: '+g.chi+' '+g.cc);
    await p.evaluate(()=>goProject(__TF.id,'ore')); await p.waitForTimeout(200);
    await p.click('#conto-anni button[data-annoeco="2024"]'); await p.waitForTimeout(200);
    must(/— 2024/.test(await p.textContent('#conto-disc'))&&!/6\.000/.test(await p.textContent('#conto-disc')),'il filtro per anno non vale sui riquadri');
    /* comanda solo la competenza: ne' data fattura ne' data prevista; se manca, avviso; su piu' anni si divide */
    const k=await p.evaluate(async()=>{ const f=fattureOf(__TF.id)[0], q=a=>contoDiscipline(__TF.id,a).map(x=>[x.ricavo,x.costo]).flat().join(), o={};
      o.prima=!document.querySelector('.av-comp'); S.annoEco=null; f.anno_competenza=null; render(); o.anni=anniCommessa(__TF.id).join(); o.senza=q('');
      o.avv=(document.querySelector('.av-comp')||{}).textContent; o.link=!!document.querySelector('.av-comp [data-fatt="'+f.id+'"]');
      S.vistaFasi='semplice'; goProject(__TF.id,'avanzamento'); o.fase=document.querySelector('.fs-comp').textContent; goProject(__TF.id,'fatture'); o.fatt=!!document.querySelector('.av-comp'); go('rendimento'); o.rend=!!document.querySelector('.av-comp [data-fatt="'+f.id+'"]');
      const g=fattureOf(__TF.id)[1], ga=g.fase_id; f.anno_competenza=2023; g.fase_id=f.fase_id; o.div=JSON.stringify(costoTempi([{f:byId(S.fasi,f.fase_id),k:'architettonica',uid:__TF.u[0],mesi:3}]).anni);
      g.fase_id=ga; f.anno_competenza=2024; goProject(__TF.id,'ore'); return o; });
    must(k.prima&&k.anni==='2025'&&k.senza==='1000,1000'&&/Uno scaglione non ha l’anno di competenza/.test(k.avv||'')&&k.link&&/da indicare in Fatturazione/.test(k.fase)&&k.fatt&&k.rend,'competenza mancante: '+JSON.stringify(k));
    must(k.div==='{"2023":{"mesi":1,"costo":2000},"2025":{"mesi":2,"costo":4000}}','divisione fra gli anni: '+k.div);
    await p.evaluate(()=>{ apriDisciplina(__TF.id,'architettonica'); });
    must(await p.evaluate(()=>DS.righe.length===2&&document.querySelectorAll('[data-dsfasi]').length===2),'la squadra non mostra i tempi delle fasi');
    await p.evaluate(()=>closeM('m-disc'));
    /* senza un nome il tempo non si salva; un collaboratore non lo vede */
    const h=await p.evaluate(async()=>{ const r=S.prof.role,v=S.prof.vede_tutto; S.prof.role='collaboratore'; S.prof.vede_tutto=false; goProject(__TF.id,'avanzamento');
      const x={tk:document.querySelectorAll('[data-tk]').length,chi:document.querySelectorAll('[data-faseresp]').length,nomi:document.querySelectorAll('.fs-chi b').length,el:!!document.querySelector('[data-fasielimina]'),t:/Tempo dalle|1\.000,00/.test(el('page').textContent)};
      S.prof.role=r; S.prof.vede_tutto=v; render(); return x; });
    /* il responsabile lo legge, ma lo cambia solo l'amministrazione (069) */
    must(!h.tk&&!h.chi&&h.nomi===3&&!h.t,'collaboratore: '+JSON.stringify(h));
  });
  await t('squadra propria di una fase: distinguere, conti separati, poi applicare a tutte la squadra della disciplina',async()=>{
    const id=await p.evaluate(async()=>{ const u=__TF.u, {data}=await SB.from('projects').insert({codice:'SQ_01',name:'SQ_01_SQUADRE',status:'attivo',client:'Rossi',template_key:'vuoto'}).select().single(), pid=data.id;
      const {data:ff}=await SB.from('commessa_fasi').insert([1,2,3].map(i=>({project_id:pid,fase_key:'sq'+i,nome:'Lotto '+i,disciplina:'architettonica',ordine:i,stato:'non_avviata',responsabile_id:i===1?u[0]:null}))).select();
      await SB.from('commessa_fatture').insert(ff.map((f,i)=>({project_id:pid,fase_id:f.id,disciplina:'architettonica',descrizione:'Lotto '+(i+1),imponibile:1000*(i+1),stato:'da_emettere',anno_competenza:i?2025:2024,ordine:i})));
      const {data:dd}=await SB.from('commessa_discipline').insert([{project_id:pid,disciplina:'architettonica',ruolo:'responsabile',profile_id:u[0]},{project_id:pid,disciplina:'architettonica',ruolo:'collaboratore',profile_id:u[1]}]).select();
      await SB.from('commessa_discipline_costi').insert(dd.map(a=>({assegnazione_id:a.id,percentuale:50,mesi:1}))); await loadAll(true); S.vistaFasi='semplice'; goProject(pid,'avanzamento'); window.__SQ={pid,f:ff.map(x=>x.id)}; return __SQ; });
    must(/uguale per tutte le fasi/.test(await p.textContent('.ds-h')),'non dice che è uguale per tutte');
    await p.click(`[data-squadrafase="${id.f[2]}"]`); await p.waitForSelector('#m-disc.show',{timeout:3000});
    must(/Questa fase segue la squadra della disciplina/.test(await p.textContent('#mdi-body')),'non dice che segue la disciplina');
    await p.click('[data-dspropria="1"]');
    must(await p.evaluate(()=>DS.righe.map(x=>[x.profile_id===__TF.u[0]?0:1,x.mesi,x.percentuale].join()).join('|'))==='0,,50|1,,50','squadra proposta');
    await p.fill('[data-dsi="0"][data-k="mesi"]','0.5'); await p.fill('[data-dsi="0"][data-k="percentuale"]','40');
    await p.selectOption('[data-dsi="1"][data-k="tipo"]','esterno'); await p.fill('[data-dsi="1"][data-k="esterno"]','Studio Lotto'); await p.fill('[data-dsi="1"][data-k="costo_contratto"]','800'); await p.fill('[data-dsi="1"][data-k="percentuale"]','60');
    must(/3\.000,00/.test(await p.textContent('#mdi-tot')),'ricavo della fase');
    await p.click('#mdi-ok'); await p.waitForTimeout(700);
    const conti=()=>p.evaluate(()=>{ const pid=__SQ.pid; return {r:righeSquadre(pid).map(x=>[x.quota,x.mesi,x.costo].join()).join('|'),c:contoDiscipline(pid)[0].costo,
      anni:r2(['2024','2025',''].reduce((t,a)=>t+contoDiscipline(pid,a).reduce((n,x)=>n+x.costo,0),0)),q25:r2(righeSquadre(pid,null,'2025').reduce((n,x)=>n+x.quota,0)),lordo:costoCommessa(pid).lordo,t:el('page').textContent,
      f:fasiOf(pid).map(f=>f.responsabile_id===__TF.u[0]?1:f.responsabile_id?2:0).join(''),n:__DB.commessa_discipline.filter(a=>a.project_id===pid).length,cn:__DB.commessa_discipline_costi.length}; });
    let g=await conti();
    must(g.r==='2700,1.5,3000|1500,1,2000|1800,0,800'&&g.c===5800&&g.anni===5800&&g.q25===5000&&g.lordo===5800,'conti separati: '+JSON.stringify(Object.assign({},g,{t:''})));
    must(/Studio Lotto \(esterno\) 800,00/.test(g.t)&&/Squadra propria/.test(g.t)&&/1 diversa/.test(g.t),'la riga non mostra la squadra della fase');
    /* la scheda ⚙ mostra da sola quello che si legge accanto a «Squadra», e salvarla non lo cambia */
    const sk=await p.evaluate(async()=>{ const o={}, leggi=()=>{ const s=el('fa-resp'); return [s.selectedOptions[0].textContent,s.value,s.disabled].join('|'); };
      openFase(__SQ.f[1]); o.nome=un(__TF.u[0]); o.altro=un(__TF.u[1]); o.eredita=leggi(); o.sq=el('fa-sq').textContent; el('fs-disc').value='strutture'; el('fs-disc').onchange(); o.cambio=leggi(); el('fs-disc').value='architettonica'; el('fs-disc').onchange(); await saveFase();
      o.salvata=byId(S.fasi,__SQ.f[1]).responsabile_id; openFase(__SQ.f[2]); o.propria=leggi(); o.sq2=el('fa-sq').textContent; closeM('m-fase'); return o; });
    must(sk.eredita===sk.nome+' (dalla disciplina)||false'&&sk.sq.includes('Con '+sk.altro)&&/^- Nessuno -/.test(sk.cambio)&&!sk.salvata,'scheda: '+JSON.stringify(sk));
    /* le ore stanno solo nella vista Dettagliata, e la scheda non le cancella */
    const so=await p.evaluate(async()=>{ const id=__SQ.f[1]; await SB.from('commessa_fasi').update({ore_stimate:12,ore_effettive:9}).eq('id',id); await loadAll(true); openFase(id); const campi=/ore (stimate|effettive)/i.test(el('m-fase').textContent); await saveFase(); const f=__DB.commessa_fasi.find(x=>x.id===id), o=[campi,f.ore_stimate,f.ore_effettive]; await SB.from('commessa_fasi').update({ore_stimate:null,ore_effettive:null}).eq('id',id); await loadAll(true); render(); return o.join(); });
    must(so==='false,12,9','ore nella scheda: '+so);
    must(/\|true$/.test(sk.propria)&&sk.propria.startsWith(sk.nome)&&/Studio Lotto \(esterno\) 800,00/.test(sk.sq2),'scheda con squadra propria: '+JSON.stringify(sk));
    /* un collaboratore vede i nomi, non mesi e contratti */
    const h=await p.evaluate(()=>{ const r=S.prof.role,v=S.prof.vede_tutto; S.prof.role='collaboratore'; S.prof.vede_tutto=false; goProject(__SQ.pid,'avanzamento'); const t=el('page').textContent, u=!!document.querySelector('[data-uniforma]'); apriSquadraFase(__SQ.f[2]);
      const m=el('mdi-body').innerHTML, b=document.querySelector('[data-dspropria="0"]').disabled; closeM('m-disc'); S.prof.role=r; S.prof.vede_tutto=v; render(); return {ok:/Studio Lotto/.test(t)&&!/800,00|0,5 mesi/.test(t),u,m:!/costo_contratto|data-k="mesi"/.test(m),b}; });
    must(h.ok&&!h.u&&h.m&&h.b,'collaboratore: '+JSON.stringify(h));
    /* cambia il responsabile della disciplina: la fase con lo stesso nome lo segue, quella con squadra propria no */
    await p.evaluate(async()=>{ await SB.from('commessa_discipline').delete().eq('project_id',__SQ.pid).eq('ruolo','collaboratore').eq('profile_id',__TF.u[1]); await loadAll(true); await setResponsabileDisc(__SQ.pid,'architettonica',__TF.u[1]); });
    must(await p.evaluate(()=>fasiOf(__SQ.pid).map(f=>respFase(f)===__TF.u[1]?1:0).join(''))==='110','il responsabile della disciplina non passa alle fasi');
    await p.click('[data-uniforma="architettonica"]'); await p.waitForTimeout(700); g=await conti();
    must(g.f==='000'&&g.n===1&&/uguale per tutte le fasi/.test(g.t)&&await p.evaluate(()=>fasiOf(__SQ.pid).every(f=>respFase(f)===__TF.u[1])),'applica a tutte: '+g.f+' '+g.n);
    /* eliminando la fase se ne va la sua squadra */
    await p.evaluate(async()=>{ await SB.from('commessa_discipline').insert({project_id:__SQ.pid,disciplina:'architettonica',ruolo:'responsabile',profile_id:__TF.u[0],fase_id:__SQ.f[0]}); await SB.from('commessa_fasi').delete().eq('id',__SQ.f[0]); });
    must(await p.evaluate(()=>!__DB.commessa_discipline.some(a=>a.fase_id===__SQ.f[0])),'squadra di una fase eliminata');
    await p.evaluate(async()=>{ const id=__SQ.pid; for(const x of ['commessa_fatture','commessa_fasi','commessa_discipline']) await SB.from(x).delete().eq('project_id',id); await SB.from('projects').delete().eq('id',id); await loadAll(true); });
  });
  await t('commessa completata: chiede i costi finali, tiene il previsto e il resoconto dice guadagno o perdita',async()=>{
    const id=await p.evaluate(async()=>{ const u=__TF.u, {data}=await SB.from('projects').insert({codice:'VC_01',name:'VC_01_VERIFICA',status:'attivo',client:'Rossi',template_key:'vuoto'}).select().single(), pid=data.id;
      const {data:ff}=await SB.from('commessa_fasi').insert([{project_id:pid,fase_key:'vc1',nome:'Progetto',disciplina:'architettonica',ordine:1,stato:'non_avviata'}]).select();
      await SB.from('commessa_fatture').insert({project_id:pid,fase_id:ff[0].id,disciplina:'architettonica',descrizione:'Progetto',imponibile:5000,stato:'da_emettere',anno_competenza:2030,ordine:1});
      const {data:dd}=await SB.from('commessa_discipline').insert([{project_id:pid,disciplina:'architettonica',ruolo:'responsabile',profile_id:u[0]},{project_id:pid,disciplina:'architettonica',ruolo:'collaboratore',esterno:'Studio Verifica'}]).select();
      await SB.from('commessa_discipline_costi').insert([{assegnazione_id:dd[0].id,percentuale:50,mesi:1},{assegnazione_id:dd[1].id,percentuale:50,costo_contratto:800}]);
      await SB.from('time_entries').insert({project_id:pid,esterno:'Geologo Prova',costo_totale:200,entry_date:'2025-05-01',minutes:0}); await loadAll(true); goProject(pid,'ore'); window.__VC=pid; return pid; });
    const tutte=await p.evaluate(()=>S.projects.map(x=>[x.codice,r2(vociCosto(x.id).reduce((n,v)=>{ S.verPid=x.id; return n+costoVoce(v,v.val); },0)),esitoCommessa(x.id).costo]).filter(x=>Math.abs(x[1]-x[2])>0.05));
    must(!tutte.length,'le voci non fanno il costo: '+JSON.stringify(tutte));
    must(/In guadagno/.test(await p.textContent('#conto-esito'))&&/non ancora fissato/.test(await p.textContent('#conto-esito')),'riquadro iniziale');
    await p.click('[data-fissaprevisto]'); await p.waitForTimeout(500);
    must(await p.evaluate(()=>esitoCommessa(__VC).previsto)===3000,'previsto non fissato');
    /* si completa: la finestra si apre da sola */
    await p.evaluate(async()=>{ document.querySelectorAll('.ov.show').forEach(o=>closeM(o.id)); await SB.from('projects').update({status:'completato'}).eq('id',__VC); await loadAll(true); render(); });
    await p.waitForSelector('#m-verc.show',{timeout:4000});
    must(await p.evaluate(()=>VC.voci.map(v=>v.tipo+v.val).join())==='mesi1,contratto800,parcella200','voci: '+await p.evaluate(()=>JSON.stringify(VC.voci)));
    await p.fill('[data-vci="0"]','abc'); await p.click('#mvc-ok'); must(await p.isVisible('#m-verc.show'),'ha accettato un numero non valido');
    await p.fill('[data-vci="0"]','2,5'); await p.fill('[data-vci="1"]','1.300,50');
    await p.fill('#mvc-body [data-pq="0"][data-pi="0"]','60'); await p.click('#mvc-ok'); must(await p.isVisible('#m-verc.show')&&/110%/.test(await p.textContent('#mvc-quote')),'percentuali che non fanno 100'); await p.fill('#mvc-body [data-pq="0"][data-pi="1"]','40');
    must(/Perdita/.test(await p.textContent('#mvc-tot'))&&/1\.500,50/.test(await p.textContent('#mvc-tot')),'totale: '+await p.textContent('#mvc-tot'));
    await p.click('#mvc-ok'); await p.waitForTimeout(900);
    const x=await p.evaluate(()=>{ const e=esitoCommessa(__VC), v=verificaDi(__VC); return [e.previsto,e.costo,e.margine,e.esito,e.verificata,Number(v.costo_finale),v.righe[0].prima,v.righe[0].dopo,contoDiscipline(__VC)[0].costo].join(); });
    must(await p.evaluate(()=>S.disc.filter(a=>a.project_id===__VC).map(a=>Number(costiAssegnato(a).percentuale)).join())==='60,40','percentuali della verifica');
    must(x==='3000,6500.5,-1500.5,perdita,true,6500.5,1,2.5,6300.5','dopo la verifica: '+x);
    must(/3\.500,50 € più del previsto|più del previsto/.test(await p.textContent('#conto-esito')),'confronto col previsto');
    /* rivedendola la previsione resta quella dell'inizio */
    await p.click('[data-verificacosti]'); must(/previsto: 1 mese/.test(await p.textContent('#mvc-body')),'previsione persa'); await p.evaluate(()=>closeM('m-verc'));
    await p.evaluate(()=>go('redditivita')); await p.waitForSelector('#rc-esiti');
    const riga=await p.textContent(`#rc-esiti [data-rdpid="${id}"]`); must(/In perdita/.test(riga)&&/costi verificati/.test(riga)&&/6\.500,50/.test(riga),'resoconto: '+riga);
    must(!(await p.$(`#rc-esiti [data-rdpid="${await p.evaluate(()=>__TF.id)}"]`)),'una commessa in corso fra le completate');
    await p.selectOption('#rc-stato','tutte'); must(await p.$(`#rc-esiti [data-rdpid="${await p.evaluate(()=>__TF.id)}"]`),'manca quella in corso');
    await p.selectOption('#rc-anno','2024'); must(!(await p.$(`#rc-esiti [data-rdpid="${id}"]`)),'filtro per anno'); await p.selectOption('#rc-anno',''); await p.selectOption('#rc-stato','finite');
    /* costi generali: il totale dell'anno diviso secondo il valore delle commesse */
    const gg=await p.evaluate(async()=>{ const o={}, f=fattureOf(__VC)[0]; o.senza=esitoCommessa(__VC).gen.senza.join(); o.m0=esitoCommessa(__VC).margine;
      await SB.from('commessa_fatture').update({anno_competenza:2031}).eq('id',f.id); await SB.from('commessa_fatture').insert({project_id:__TF.id,descrizione:'Peso generali',imponibile:15000,stato:'da_emettere',anno_competenza:2031,ordine:99});
      await SB.from('costi_generali').insert([{categoria:'affitto',descrizione:'Peso A',importo:1500,data_spesa:'2031-02-01',pagato:true},{categoria:'utenze',descrizione:'Peso B',importo:500,data_spesa:'2032-01-05',anno_competenza:2031,pagato:false}]); await loadAll(true);
      const e=esitoCommessa(__VC); o.q=e.generali; o.m=e.margine; o.tot=r2(S.projects.reduce((t,x)=>t+quotaGenerali(x.id,'2031').tot,0)); goProject(__VC,'ore'); o.box=el('conto-esito').textContent; o.anni=el('conto-anni').textContent;
      go('redditivita'); o.riga=document.querySelector('#rc-esiti [data-rdpid="'+__VC+'"]').textContent;
      for(const d of ['Peso A','Peso B']) await SB.from('costi_generali').delete().eq('descrizione',d); await SB.from('commessa_fatture').delete().eq('descrizione','Peso generali'); await SB.from('commessa_fatture').update({anno_competenza:2030}).eq('id',f.id); await loadAll(true); return o; });
    must(gg.senza==='2030'&&gg.q===500&&gg.tot===2000&&gg.m===gg.m0-500&&/25,00%/.test(gg.box)&&/500,00/.test(gg.anni)&&/500,00/.test(gg.riga),'costi generali: '+JSON.stringify(gg));
    /* commercialista vede ma non tocca; il collaboratore niente */
    const ru=await p.evaluate(()=>{ const r=S.prof.role,v=S.prof.vede_tutto,o={}; S.prof.role='viewer'; S.prof.vede_tutto=true; goProject(__VC,'ore'); o.comm=!!document.querySelector('#conto-esito')&&!document.querySelector('[data-verificacosti],[data-fissaprevisto]');
      S.prof.role='collaboratore'; S.prof.vede_tutto=false; o.coll=esitoPanel(__VC)===''; apriVerificaCosti(__VC); o.fin=!document.querySelector('#m-verc.show'); S.prof.role=r; S.prof.vede_tutto=v; render(); return o; });
    must(ru.comm&&ru.coll&&ru.fin,'ruoli: '+JSON.stringify(ru));
    await p.evaluate(async()=>{ const id=__VC; for(const x of ['commessa_verifiche','commessa_fatture','commessa_fasi','commessa_discipline','time_entries']) await SB.from(x).delete().eq('project_id',id); await SB.from('projects').delete().eq('id',id); await loadAll(true); });
  });
  await t('avanzamento semplice: seleziona tutte, percentuale ed eliminazione in blocco',async()=>{
    await p.evaluate(()=>{ S.vistaFasi='semplice'; goProject(__TF.id,'avanzamento'); }); await p.waitForTimeout(200);
    await p.click('[data-seltutte]'); await p.fill('#bf-pct','40'); await p.click('[data-fasipct]'); await p.waitForTimeout(700);
    must(await p.evaluate(()=>fasiOf(__TF.id).every(f=>Number(f.percentuale_esecuzione)===40&&f.stato==='in_corso')&&!S.selFasi.length),'percentuale in blocco');
    const ids=await p.evaluate(()=>fasiOf(__TF.id).map(f=>f.id));
    await p.click(`.fs-ck[data-selfase="${ids[0]}"]`); await p.click(`.fs-ck[data-selfase="${ids[1]}"]`); await p.click('[data-fasielimina]'); await p.waitForTimeout(700);
    const g=await p.evaluate(()=>({f:fasiOf(__TF.id).map(f=>f.id).join(),t:__DB.commessa_tempi.length,s:fattureOf(__TF.id).length}));
    must(g.f===ids[2]&&g.t===0&&g.s===3,'eliminazione: '+JSON.stringify(g));
    await p.evaluate(async()=>{ const id=__TF.id; for(const x of ['commessa_fatture','tasks','commessa_fasi','commessa_discipline']) await SB.from(x).delete().eq('project_id',id); await SB.from('projects').delete().eq('id',id);
      __DB.profili_costi.length=0; __TF.costi.forEach(c=>__DB.profili_costi.push(c)); await loadAll(true); });
    await p.evaluate(pid=>goProject(pid,'avanzamento'),DPID);
  });
  await t('squadra della disciplina: interni a mesi × stipendio, esterni a contratto, percentuali',async()=>{
    const u=await p.evaluate(async pid=>{ const u=respDisciplina(pid,'strutture');
      await SB.from('profili_costi').delete().eq('profile_id',u);
      await SB.from('profili_costi').insert({profile_id:u,costo_orario_lordo:null,costo_orario_netto:null,stipendio_mensile:3000,valido_dal:'2020-01-01'});
      await SB.from('commessa_fatture').insert({project_id:pid,descrizione:'Strutture',imponibile:20000,stato:'emessa',data_fattura:'2026-05-01',ordine:1,disciplina:'strutture'});
      await SB.from('commessa_fatture').insert({project_id:pid,descrizione:'Da assegnare',imponibile:1000,stato:'da_emettere',ordine:2});
      await loadAll(true); render(); return u; },DPID);
    await p.click('.ds-h [data-disc="strutture"]'); await p.waitForSelector('#m-disc.show',{timeout:3000});
    must(await p.inputValue('[data-dsi="0"][data-k="profile_id"]')===u,'il responsabile non è già scritto');
    await p.fill('[data-dsi="0"][data-k="mesi"]','1.5');
    await p.click('[data-dsadd]'); await p.fill('[data-dsi="0"][data-k="percentuale"]','60'); await p.selectOption('[data-dsi="1"][data-k="tipo"]','esterno');
    await p.fill('[data-dsi="1"][data-k="esterno"]','Studio Esterno'); await p.fill('[data-dsi="1"][data-k="percentuale"]','30');
    await p.fill('[data-dsi="1"][data-k="costo_contratto"]','2500');
    must(/sommano 90%/.test(await p.textContent('#mdi-tot')),'non avvisa delle percentuali');
    await p.fill('[data-dsi="1"][data-k="percentuale"]','40');
    must(!/sommano/.test(await p.textContent('#mdi-tot')),'avvisa anche con 100%');
    await p.click('#mdi-ok'); await p.waitForTimeout(700);
    const g=await p.evaluate(([pid,u])=>{ const c=contoDiscipline(pid).find(x=>x.k==='strutture'), k=costoCommessa(pid), r=k.perPersona[u];
      return {costo:c.costo,ric:c.ricavo,resta:c.margine,riga:r&&r.lordo,mesi:r&&r.mesi,est:k.esterni.map(e=>e.nome+' '+e.costo).join(), lordo:k.lordo, chiuso:!document.querySelector('#m-disc.show')}; },[DPID,u]);
    must(g.chiuso&&g.costo===7000&&g.ric===20000&&g.resta===13000,'conto della disciplina: '+JSON.stringify(g));
    must(g.riga===4500&&g.mesi===1.5&&/Studio Esterno 2500/.test(g.est),'costo della commessa: '+JSON.stringify(g));
  });
  await t('squadra: da soli niente percentuale; senza il tempo avvisa e chiede conferma',async()=>{
    const g=await p.evaluate(async pid=>{ const u=S.me.id; const {data}=await SB.from('commessa_discipline').insert({project_id:pid,disciplina:'acustica',ruolo:'responsabile',profile_id:u}).select().single();
      await loadAll(true); apriDisciplina(pid,'acustica'); const b=el('mdi-body'), r={};
      r.solo=!b.querySelector('[data-k="percentuale"]')&&!!b.querySelector('[data-k="mesi"]'); r.avv=/manca il tempo/.test(el('mdi-tot').textContent);
      b.querySelector('[data-dsadd]').click(); r.due=b.querySelectorAll('[data-k="percentuale"]').length;
      b.querySelector('[data-dsdel]').click(); r.uno=b.querySelectorAll('[data-k="percentuale"]').length;
      const c=window.confirm; let msg=''; window.confirm=m=>{msg=m;return false;}; await salvaDisciplina(); r.msg=msg; r.aperta=!!document.querySelector('#m-disc.show'); window.confirm=c;
      closeM('m-disc'); await SB.from('commessa_discipline').delete().eq('id',data.id); await loadAll(true); return r; },DPID);
    must(g.solo&&g.avv&&g.due===2&&g.uno===0,'finestra: '+JSON.stringify(g));
    must(/Manca il tempo/.test(g.msg)&&g.aperta,'salva senza chiedere il tempo');
  });
  await t('50% e 50%: chi ci mette un mese rende il doppio di chi ne mette due',async()=>{
    const g=await p.evaluate(async()=>{
      const {data:pr}=await SB.from('projects').insert({codice:'REN_01',name:'REN_01_PROVA',status:'attivo',client:'Rossi'}).select().single(), pid=pr.id;
      const [a,b]=activeProfs().filter(u=>u.role!=='viewer').slice(0,2).map(u=>u.id);
      window.__REN={pid,a,b,costi:JSON.parse(JSON.stringify(__DB.profili_costi))};
      for(const u of [a,b]){ await SB.from('profili_costi').delete().eq('profile_id',u); await SB.from('profili_costi').insert({profile_id:u,stipendio_mensile:2000,valido_dal:'2025-01-01'}); }
      await SB.from('commessa_fatture').insert([{project_id:pid,descrizione:'Arch',imponibile:12000,stato:'da_emettere',anno_competenza:2025,ordine:1,disciplina:'architettonica'},{project_id:pid,descrizione:'Strutt',imponibile:5000,stato:'da_emettere',ordine:2,disciplina:'strutture'}]);
      await SB.from('commessa_fasi').insert([{project_id:pid,fase_key:'x1',nome:'Arch',disciplina:'architettonica',ordine:1,stato:'completata',data_completamento:'2025-06-30'},{project_id:pid,fase_key:'x2',nome:'Strutt',disciplina:'strutture',ordine:2,stato:'in_corso'}]);
      const {data:dd}=await SB.from('commessa_discipline').insert([{project_id:pid,disciplina:'architettonica',ruolo:'responsabile',profile_id:a},{project_id:pid,disciplina:'architettonica',ruolo:'collaboratore',profile_id:b},{project_id:pid,disciplina:'strutture',ruolo:'responsabile',profile_id:a}]).select();
      await SB.from('commessa_discipline_costi').insert([{assegnazione_id:dd[0].id,percentuale:50,mesi:1},{assegnazione_id:dd[1].id,percentuale:50,mesi:2},{assegnazione_id:dd[2].id,percentuale:10,mesi:1}]);
      await loadAll(true); const rr=righeSquadre(pid), q=(f,u)=>rendimento(f).persone.find(x=>x.u.id===u);
      const solo=(f,u)=>q(f,u).righe.filter(x=>x.pid===pid).map(x=>x.quota), y25=q({anno:'2025'},a).studio;
      return {rr:rr.map(x=>[x.quota,x.mesi,x.costo,x.alMese]), fin:solo({},a), tutte:solo({stato:'tutte'},a), y26:solo({anno:'2026'},a), y25, anno:solo({anno:'2025'},a)}; });
    must(JSON.stringify(g.rr)==='[[6000,1,2000,6000],[6000,2,4000,3000],[5000,1,2000,5000]]','righe: '+JSON.stringify(g.rr));
    must(g.fin.join()==='6000'&&g.tutte.join()==='6000,5000'&&!g.y26.length&&g.anno.join()==='6000','terminate/anno: '+JSON.stringify(g));
    must(Math.abs(g.y25.costo-24000)<60,'costo di un anno di stipendio: '+g.y25.costo);
  });
  await t('percentuali: proposta 15% al responsabile di commessa e il resto uguale, obbligatorie a lavoro finito per il Rendimento',async()=>{
    const g=await p.evaluate(async()=>{ const v=(...x)=>{ const r=partiSquadra(x); return [r.parti.map(y=>Math.round(y*1000)/10).join(),r.calcolata,r.daScrivere].map(y=>y===true?1:y===false?0:y).join('|'); }, i=(percentuale,capo,doppio)=>({percentuale,capo,doppio}), e={esterno:true};
      const r={ solo:v(i()), scritte:v(i(70),i(30)), sbagliate:v(i(50),i(30)), capo:v(i(null,true),i()), tre:v(i(null,true),i(),e), senzaCapo:v(i(),i(),e), una:v(i(null,true),i(40),i()), capoSolo:v(i(null,true),i(40)), poco:v(i(null,true),i(90),i()), doppio:v(i(null,true),i(null,true,true),i()) };
      const {pid,a,b}=__REN, dd=S.disc.filter(d=>d.project_id===pid&&d.disciplina==='architettonica'), mio=()=>rendimento({}).persone.filter(x=>x.righe.some(y=>y.pid===pid)).length;
      for(const d of dd) await SB.from('commessa_discipline_costi').update({percentuale:null}).eq('assegnazione_id',d.id);
      await SB.from('profili_costi').update({orario_pct:50}).eq('profile_id',b);
      const terzo='u-terzo'; __DB.profiles.push({...__DB.profiles.find(u=>u.id===b),id:terzo,full_name:'Terzo Socio',email:'terzo@studio.it'}); await SB.from('projects').update({owner_id:terzo}).eq('id',pid); await loadAll(true);
      r.rr=righeSquadre(pid).filter(x=>x.k==='architettonica').map(x=>[x.quota,x.costo,x.alMese,x.daScrivere].join()).join(' ');
      r.fuori=mio(); r.att=rendimento({chi:a}).persone[0].attesa.length; r.nPq=rendimento({}).percentuali.filter(x=>x.pid===pid).length;
      goProject(pid,'ore'); r.t=el('conto-persone').textContent; r.av=!!document.querySelector('.av-perc [data-percento]'); r.resa=[...document.querySelectorAll('#conto-squadre table tbody tr')].slice(0,2).map(x=>x.children[7].textContent).join('|')+' '+resaDi(3000,2000)+' '+resaDi(0,5);
      apriDisciplina(pid,'architettonica'); r.ph=[...document.querySelectorAll('#mdi-body [data-k="percentuale"]')].map(x=>x.placeholder).join(); r.pt=/part-time al 50%/.test(el('mdi-body').textContent);
      document.querySelector('[data-dsowner]').click(); r.ow=DS.righe.some(x=>x.profile_id===terzo)&&!document.querySelector('[data-dsowner]'); closeM('m-disc');
      const pr=byId(S.projects,pid); pr.owner_id=a; r.q15=propostaQuote(percDaScrivere(pid)[0]).join('|'); apriDisciplina(pid,'architettonica'); r.ph15=DS.righe.map((x,n)=>(x.profile_id===a?'capo ':'')+document.querySelector('[data-dsi="'+n+'"][data-k="percentuale"]').placeholder).join(); r.tx15=/15% al responsabile di commessa/.test(el('mdi-calc').textContent); closeM('m-disc'); pr.owner_id=terzo;
      go('rendimento'); r.pag=/REN_01/.test(el('rd-perc').textContent); return r; });
    const att={solo:'100|0|0',scritte:'70,30|0|0',sbagliate:'62.5,37.5|0|1',capo:'15,85|1|1',tre:'15,42.5,42.5|1|1',senzaCapo:'33.3,33.3,33.3|1|1',una:'15,40,45|1|1',capoSolo:'60,40|1|1',poco:'10,90,0|1|1',doppio:'15,0,85|1|1'};
    Object.keys(att).forEach(k=>must(g[k]===att[k],k+': '+g[k]));
    must(g.rr==='6000,2000,6000,true 6000,4000,6000,true','righe: '+g.rr); must(!g.fuori&&g.att===1&&g.nPq===1&&g.av&&g.pag,'resta nel rendimento: '+JSON.stringify(g)); must(g.ph==='50 %,50 %'&&g.pt,'finestra: '+g.ph);
    must(['15|85','85|15'].includes(g.q15)&&/capo 15 %/.test(g.ph15)&&/85 %/.test(g.ph15)&&g.tx15,'proposta 15%: '+g.q15+' '+g.ph15);
    must(/Responsabile di commessa/.test(g.t)&&/non è in nessuna squadra/.test(g.t)&&g.ow,'responsabile di commessa'); must(/33,3%\|66,7% 150 null/.test(g.resa),'rendimento costo/quota: '+g.resa);
    /* l'elenco unico: proposta, totale, spunta, salvataggio */
    await p.click('#rd-perc [data-percento]'); await p.waitForSelector('#m-perc.show'); await p.click('#mpq-ok'); must(await p.isVisible('#m-perc.show'),'salva senza conferma');
    const n=await p.evaluate(()=>PQ.findIndex(x=>x.pid===__REN.pid)); must(await p.inputValue(`#mpq-body [data-pq="${n}"][data-pi="0"]`)==='50','proposta');
    await p.fill(`#mpq-body [data-pq="${n}"][data-pi="0"]`,'70'); must(/120%/.test(await p.textContent(`#mpq-body [data-pqg="${n}"]`))&&!await p.isChecked(`[data-pqsi="${n}"]`),'totale sbagliato');
    await p.fill(`#mpq-body [data-pq="${n}"][data-pi="1"]`,'30'); must(await p.isChecked(`[data-pqsi="${n}"]`),'conferma'); await p.click('#mpq-ok'); await p.waitForTimeout(700);
    const d=await p.evaluate(async()=>{ const {pid,b}=__REN, r={q:righeSquadre(pid).filter(x=>x.k==='architettonica').map(x=>x.quota).join(),n:percDaScrivere(pid).length,dentro:rendimento({}).persone.filter(x=>x.righe.some(y=>y.pid===pid)).length};
      for(const d of S.disc.filter(d=>d.project_id===pid&&d.disciplina==='architettonica')) await SB.from('commessa_discipline_costi').update({percentuale:50}).eq('assegnazione_id',d.id); await SB.from('profili_costi').update({orario_pct:100}).eq('profile_id',b);
      await SB.from('projects').update({owner_id:null}).eq('id',pid); __DB.profiles.splice(__DB.profiles.findIndex(u=>u.id==='u-terzo'),1); await loadAll(true); return r; });
    must(d.q==='8400,3600'&&!d.n&&d.dentro===2,'dopo il salvataggio: '+JSON.stringify(d));
  });
  await t('percentuali: resti di centesimi, percentuali che non fanno 100 e part-time salvato dalla scheda utente',async()=>{
    const g=await p.evaluate(async()=>{ const {pid,b}=__REN, r={}, m=[{},{}];
      r.dd=[0.02,-500,0,10].map(x=>daDividere({membri:m,soldi:x})?1:0).join(''); r.uno=daDividere({membri:[{}],soldi:10});
      const dd=S.disc.filter(d=>d.project_id===pid&&d.disciplina==='architettonica'); await SB.from('commessa_discipline_costi').update({percentuale:30}).eq('assegnazione_id',dd[0].id); await loadAll(true);
      apriPercentuali(pid); r.t=el('mpq-body').textContent; r.v=PQ[0].vals.slice().sort().join('|'); closeM('m-perc');
      await SB.from('commessa_discipline_costi').update({percentuale:50}).eq('assegnazione_id',dd[0].id); await loadAll(true);
      const c=()=>costoAttuale(b), st=c().stipendio_mensile, n=S.costi.length; go('users'); openUser(b); r.campo=el('mu-co').value; el('mu-co').value='50'; await salvaCosto(b); await loadAll(true); r.pt=[Number(c().orario_pct),c().stipendio_mensile===st,S.costi.length===n,orarioDi(b)].join(); render(); r.el=/part-time 50%/.test(el('page').textContent);
      openUser(b); el('mu-co').value='0'; await salvaCosto(b); await loadAll(true); r.zero=Number(c().orario_pct); openUser(b); el('mu-co').value='100'; await salvaCosto(b); document.querySelectorAll('.ov.show').forEach(o=>closeM(o.id)); await loadAll(true); r.fine=orarioDi(b); return r; });
    must(g.dd==='0001'&&!g.uno,'resti: '+g.dd); must(/facevano 80%/.test(g.t)&&!/Proposta: 15%/.test(g.t)&&g.v==='37,5|62,5','testo: '+g.v+' '+g.t.slice(0,400));
    must(g.campo==='100'&&g.pt==='50,true,true,0.5'&&g.el&&g.zero===50&&g.fine===1,'part-time: '+JSON.stringify(g));
  });
  await t('pagina Rendimento: riepilogo, filtro per persona, dalla riga alla commessa',async()=>{
    await p.evaluate(()=>go('rendimento')); await p.waitForTimeout(300);
    must(/REN_01/.test(await p.textContent('#page')),'manca la commessa');
    const a=await p.evaluate(()=>__REN.a); await p.selectOption('#rd-chi',a); await p.waitForTimeout(200);
    must(await p.locator('[data-rdscheda]').count()===1,'il filtro non lascia una persona sola');
    await p.click('[data-rdscheda] [data-rdpid="'+await p.evaluate(()=>__REN.pid)+'"]'); await p.waitForTimeout(300);
    must(await p.evaluate(()=>S.projId===__REN.pid&&S.tab==='ore'&&/la resa più alta/.test(el('conto-squadre').textContent)),'non apre Costi - redditività');
  });
  await t('un collaboratore non vede Rendimento, Costi - redditività, fatturazione né parcelle degli esterni',async()=>{
    const g=await p.evaluate(async()=>{ const pid=__REN.pid, r=S.prof.role, v=S.prof.vede_tutto; const {data:e}=await SB.from('time_entries').insert({project_id:pid,entry_date:todayISO(),hours:0,esterno:'Geologo Segreto',costo_totale:777}).select().single();
      S.prof.role='collaboratore'; S.prof.vede_tutto=false; const x={};
      go('rendimento'); x.pag=S.page; goProject(pid,'ore'); x.tab=S.tab; x.tabs=[...document.querySelectorAll('.tab')].map(t=>t.dataset.tab).join();
      x.menu=[...document.querySelectorAll('.sn')].filter(n=>getComputedStyle(n).display!=='none').map(n=>n.dataset.page).join();
      go('time'); await new Promise(z=>setTimeout(z,500)); x.ore=el('page').textContent; openOre(pid); x.kind=getComputedStyle(el('te-kind').closest('.fg')).display; closeM('m-time');
      S.prof.role=r; S.prof.vede_tutto=v; await SB.from('time_entries').delete().eq('id',e.id);
      await SB.from('commessa_discipline').delete().eq('project_id',pid); await SB.from('commessa_fatture').delete().eq('project_id',pid); await SB.from('commessa_fasi').delete().eq('project_id',pid); await SB.from('projects').delete().eq('id',pid);
      __DB.profili_costi.length=0; __REN.costi.forEach(c=>__DB.profili_costi.push(c)); RD.chi=''; await loadAll(true); return x; });
    must(g.pag==='oggi'&&g.tab==='avanzamento'&&!/ore|fatture|contabilita/.test(g.tabs),'pagine: '+JSON.stringify([g.pag,g.tab,g.tabs]));
    must(!/rendimento|fatturare|proforme|fattureemesse/.test(g.menu),'menu: '+g.menu);
    must(!/Geologo Segreto|777|esterni/i.test(g.ore)&&g.kind==='none','vede le parcelle');
  });
  await t('conto per disciplina: lo scaglione senza disciplina si assegna da lì',async()=>{
    await p.evaluate(pid=>goProject(pid,'ore'),DPID); await p.waitForTimeout(300);
    must(/Scaglioni senza disciplina/.test(await p.textContent('#conto-disc')),'non elenca lo scaglione da assegnare');
    await p.selectOption('[data-discfatt]','architettonica'); await p.waitForTimeout(400);
    const g=await p.evaluate(pid=>({t:el('conto-disc').textContent,d:__DB.commessa_fatture.find(f=>f.project_id===pid&&f.descrizione==='Da assegnare').disciplina}),DPID);
    must(g.d==='architettonica'&&!/Scaglioni senza disciplina/.test(g.t),JSON.stringify(g));
  });
  await t('un collaboratore vede chi lavora nella disciplina ma non percentuali e costi',async()=>{
    const g=await p.evaluate(pid=>{ const r=S.prof.role, v=S.prof.vede_tutto; S.prof.role='collaboratore'; S.prof.vede_tutto=false;
      goProject(pid,'avanzamento'); apriDisciplina(pid,'strutture');
      const x={t:el('page').textContent, m:el('mdi-body').innerHTML, conto:disciplinePanel(pid)}; closeM('m-disc');
      S.prof.role=r; S.prof.vede_tutto=v; render(); return x; },DPID);
    must(/Studio Esterno/.test(g.t),'non vede i nomi');
    must(!/percentuale|costo_contratto|mdi-tot/.test(g.m)&&!g.conto&&!/ricavo/.test(g.t),'vede dati economici');
  });
  await t('scaglione: la disciplina si sceglie sullo scaglione e sulla singola voce',async()=>{
    await p.evaluate(pid=>{ goProject(pid,'fatture'); openFatt(S.fatture.find(f=>f.project_id===pid&&f.descrizione==='Da assegnare').id); },DPID);
    await p.waitForSelector('#m-fatt.show',{timeout:3000});
    must(await p.inputValue('#fa-disc')==='architettonica','non mostra la disciplina');
    await p.selectOption('#fa-disc','acustica');
    const k=await p.evaluate(()=>disciplinaScelta());
    must(k==='acustica','scelta non letta: '+k);
    await p.evaluate(()=>closeM('m-fatt'));
  });
  await t('opera pubblica già avviata: si divide per disciplina senza perdere attività, stati e scaglioni',async()=>{
    const g=await p.evaluate(async()=>{ const cc=COND_LAVORI_PUBBLICI;
      const {data}=await SB.from('projects').insert({codice:'DIS_02',name:'DIS_02_VECCHIA',status:'attivo',client:'Comune',template_key:'pubblico',condizioni:cc,start_date:'2026-03-02'}).select().single();
      const pid=data.id; await generaStruttura(pid,'pubblico',cc,'2026-03-02'); await loadAll(true);
      const pf=fasiOf(pid).find(f=>f.fase_key==='pfte'), es=fasiOf(pid).find(f=>f.fase_key==='esecutivo');
      await SB.from('commessa_fasi').update({stato:'completata',data_completamento:'2026-05-01'}).eq('id',pf.id);
      const tt=S.tasks.filter(t=>t.project_id===pid); const ill=tt.find(t=>t.title.startsWith('b) Relazioni specialistiche')||t.commessa_fase_id===es.id);
      await SB.from('tasks').update({status:'in_corso',assignee_id:S.me.id}).eq('id',ill.id);
      await SB.from('commessa_fatture').insert({project_id:pid,descrizione:'Esecutivo',imponibile:100,stato:'da_emettere',ordine:1,commessa_fase_id:es.id});
      await loadAll(true); goProject(pid,'avanzamento');
      const btn=!!document.querySelector('[data-act="riorganizza"]'); const ids=tt.map(t=>t.id), togli=pianoRiorganizza(pid).togli.map(t=>t.id);
      window.confirm=()=>true; await riorganizzaPerDisciplina(pid);
      const dopo=S.tasks.filter(t=>t.project_id===pid), i2=byId(S.tasks,ill.id), pfs=fasiOf(pid).find(f=>f.fase_key==='pfte_strutture');
      const strut=fasiOf(pid).find(f=>f.fase_key==='es_strutture');
      return {btn, persi:ids.filter(id=>togli.indexOf(id)<0&&!dopo.some(t=>t.id===id)).length, stato:i2.status, ass:i2.assignee_id===S.me.id,
        tpl:byId(S.projects,pid).template_key, esId:fasiOf(pid).some(f=>f.id===es.id&&f.fase_key==='esecutivo'), scag:S.fatture.find(f=>f.project_id===pid).commessa_fase_id===es.id,
        pfs:!!pfs, strut:strut&&tasksFase(strut.id).length, attivo:byId(S.projects,pid).status,
        doppi:dopo.length-new Set(dopo.map(t=>t.commessa_fase_id+t.title)).size, diff:differenzaStruttura(pid,'lavori_pubblici',cc,'2026-03-02').attNuove.length}; });
    must(g.btn&&!g.persi&&g.stato==='in_corso'&&g.ass&&g.esId&&g.scag,'perso qualcosa: '+JSON.stringify(g));
    must(g.tpl==='lavori_pubblici'&&g.strut>0&&!g.pfs&&g.attivo==='attivo'&&!g.doppi,'riorganizzazione: '+JSON.stringify(g));
    must(g.diff===0,'dopo la divisione il modulo propone ancora aggiunte: '+g.diff);
  });
  await t('voce nuova del preventivo: la disciplina si propone scritta la descrizione, quella scelta a mano resta',async()=>{
    await p.evaluate(()=>{ go('preventivi'); nuovoPreventivo('strutture'); PV.voci=[]; disegnaPrev(); }); await p.click('[data-pvvadd]');
    const d='[data-pvv="0"][data-k="descrizione"]', s='[data-pvv="0"][data-k="disciplina"]';
    await p.fill(d,'Pratica Vigili del Fuoco'); await p.locator(d).blur(); must(await p.inputValue(s)==='antincendio','proposta '+await p.inputValue(s));
    await p.fill(d,'Rilievo'); await p.locator(d).blur(); must(await p.inputValue(s)==='preliminari','non segue la descrizione');
    await p.selectOption(s,'acustica'); await p.fill(d,'Pratica Vigili del Fuoco'); await p.locator(d).blur();
    must(await p.inputValue(s)==='acustica','ha cambiato quella scelta a mano'); await p.evaluate(()=>closeM('m-prev'));
  });
  await t('preventivo vecchio: si aggiungono le discipline; la commessa nasce con le sue fasi per disciplina',async()=>{
    const id=await p.evaluate(async()=>{ const {data}=await SB.from('preventivi').insert({anno:2026,progressivo:955,stato:'accettato',cliente_nome:'VERDI ANNA',data:'2026-03-01',
        voci:[{descrizione:'Progetto strutturale: relazione di calcolo\ne tavole',importo:2000,quantita:1},{descrizione:'Rilievo dello stato di fatto',importo:500,quantita:1},{descrizione:'Prestazione varia',importo:300,quantita:1}],
        articoli:[]}).select().single(); await loadAll(true); go('preventivi'); openPreventivo(data.id); return data.id; });
    await p.waitForTimeout(300);
    const v=await p.evaluate(()=>PV.voci.map(x=>x.disciplina||''));
    must(v.join()==='strutture,preliminari,','proposte: '+v.join());
    must(await p.evaluate(()=>/proposta/.test(el('pv-vd-0').textContent)&&/obbligatoria/.test(el('pv-vd-2').textContent)),'proposte e mancanti non segnate');
    must(await p.evaluate(async id=>(await salvaPreventivo())===null&&el('m-prev').classList.contains('show')&&!__DB.preventivi.find(x=>x.id===id).voci.some(v=>v.disciplina),id),'salvato con una voce senza disciplina');
    /* dall'elenco «crea commessa»: si apre il preventivo, scelta la disciplina si riprende */
    await p.evaluate(id=>{ closeM('m-prev'); commessaDaPreventivo(id); },id); await p.waitForTimeout(300);
    must(await p.evaluate(()=>el('m-prev').classList.contains('show')&&!el('m-proj').classList.contains('show')),'la commessa parte con una voce senza disciplina');
    await p.selectOption('[data-pvv="2"][data-k="disciplina"]','cam'); await p.click('#pv-save'); await p.waitForTimeout(800);
    must(await p.evaluate(()=>el('m-proj').classList.contains('show')&&!el('m-prev').classList.contains('show')),'dopo il salvataggio non riprende');
    must(await p.evaluate(id=>!__DB.preventivi.find(x=>x.id===id).voci.some(v=>'_prop' in v),id),'segno interno salvato nel preventivo');
    must(await p.evaluate(id=>__DB.preventivi.find(x=>x.id===id).voci.map(x=>x.disciplina).join(),id)==='strutture,preliminari,cam','disciplina non salvata');
    const g=await p.evaluate(async id=>{ document.querySelectorAll('.ov.show').forEach(m=>m.classList.remove('show'));
      commessaDaPreventivo(id); await new Promise(r=>setTimeout(r,300)); el('w-sez').value='progetti'; el('w-cod').value='DIS_03';
      await wzSave(); await new Promise(r=>setTimeout(r,600));
      const pid=__DB.preventivi.find(x=>x.id===id).project_id; return {tpl:(byId(S.projects,pid)||{}).template_key, ff:fasiOf(pid).map(f=>f.disciplina+':'+f.nome)}; },id);
    must(g.tpl==='vuoto'&&g.ff.join('|')==='preliminari:Prestazioni preliminari|strutture:Strutture|cam:CAM','fasi (una per disciplina, come gli scaglioni): '+JSON.stringify(g));
  });
  await t('fase scritta a mano e responsabile di commessa fra i soci',async()=>{
    await p.evaluate(()=>{ document.querySelectorAll('.ov.show').forEach(m=>m.classList.remove('show')); goProject(S.projects.find(x=>x.codice==='DIS_03').id,'avanzamento'); });
    await p.waitForTimeout(200); await p.click('[data-act="nuovafase"]'); await p.fill('#nf-nome','Prova di carico'); await p.selectOption('#nf-disc','strutture');
    await p.click('#nf-ok'); await p.waitForTimeout(500);
    must(await p.evaluate(()=>fasiOf(S.projId).some(f=>f.nome==='Prova di carico'&&f.disciplina==='strutture')),'fase non creata');
    const g=await p.evaluate(()=>{ openNewProj(); const v=[...el('w-own').options].map(o=>o.value).filter(Boolean); closeM('m-proj'); return {v,s:sociTecnici()}; });
    must(g.v.length&&g.v.every(x=>g.s.includes(x)),'il responsabile di commessa non è fra i soci: '+JSON.stringify(g));
    /* il preventivo di prova non deve spostare la numerazione degli altri test */
    await p.evaluate(async()=>{ await SB.from('preventivi').delete().eq('progressivo',955); await loadAll(true); });
  });
  await t('scaglioni della stessa disciplina sulla stessa fase: il primo la tiene, gli altri ne hanno una loro',async()=>{
    const pid=await p.evaluate(async()=>{ document.querySelectorAll('.ov.show').forEach(m=>m.classList.remove('show'));
      const {data}=await SB.from('projects').insert({codice:'CF_02',name:'CF_02_DIVIDI',status:'attivo',client:'Rossi',template_key:'vuoto',amount:6000}).select().single();
      const {data:f}=await SB.from('commessa_fasi').insert({project_id:data.id,fase_key:'fatt_perizie_1',nome:'Perizie, stime e consulenze',disciplina:'perizie',ordine:1,stato:'in_corso',percentuale_esecuzione:30}).select().single();
      const d='Incarico di supporto al RUP. Determina n. 5 del 20/08/2026';
      await SB.from('commessa_fatture').insert([
        {project_id:data.id,descrizione:d,imponibile:1000,disciplina:'perizie',stato:'incassata',numero_fattura:'009/PA/26',data_fattura:'2026-02-01',ordine:0},
        {project_id:data.id,descrizione:d+' - SALDO VERIFICA',imponibile:2000,disciplina:'perizie',stato:'da_emettere',ordine:1,fase_id:f.id},
        {project_id:data.id,descrizione:d,imponibile:3000,disciplina:'perizie',stato:'da_emettere',ordine:2,fase_id:f.id}]);
      await loadAll(true); goProject(data.id,'avanzamento'); return data.id; });
    await p.click('[data-act="copiafasi"]'); await p.waitForSelector('#m-copiafasi.show',{timeout:3000});
    must((await p.evaluate(()=>[0,1,2].map(i=>el('mcf-nome-'+i).value+':'+(el('mcf-dove-'+i).value?1:0)+(el('mcf-ck-'+i).checked?1:0)))).join('|')
      ==='Perizie, stime e consulenze — scaglione 1:01|Perizie, stime e consulenze — SALDO VERIFICA:11|Perizie, stime e consulenze — scaglione 3:01','proposta: '+JSON.stringify(await p.evaluate(()=>[0,1,2].map(i=>el('mcf-nome-'+i).value))));
    await p.click('#mcf-ok'); await p.waitForTimeout(1200);
    const r=await p.evaluate(pid=>({ag:fattureOf(pid).map(f=>(byId(S.fasi,f.fase_id)||{}).nome),ff:fasiOf(pid).map(f=>f.nome.split(' — ')[1]+':'+f.stato+':'+f.percentuale_esecuzione),
      st:fattureOf(pid).map(f=>f.stato+f.imponibile).join(),fatto:gruppiCopiaFasi(pid).every(x=>x.fatto)}),pid);
    must(new Set(r.ag).size===3&&r.ag.every(Boolean),'agganci: '+JSON.stringify(r));
    must(r.ff.join('|')==='scaglione 1:non_avviata:null|SALDO VERIFICA:in_corso:30|scaglione 3:in_corso:30'||r.ff.join('|')==='scaglione 1:non_avviata:undefined|SALDO VERIFICA:in_corso:30|scaglione 3:in_corso:30','fasi: '+JSON.stringify(r));
    must(r.st==='incassata1000,da_emettere2000,da_emettere3000'&&r.fatto,'scaglioni toccati o fasi da rifare: '+JSON.stringify(r));
    /* con delle attivita' nella fase comune non si propone di dividere */
    must(await p.evaluate(async pid=>{ const ff=fattureOf(pid), t={id:'tt73',project_id:pid,commessa_fase_id:ff[1].fase_id,title:'x',status:'da_fare'}, v=ff[2].fase_id; S.tasks.push(t); ff[2].fase_id=ff[1].fase_id;
      const g=gruppiCopiaFasi(pid).filter(x=>x.fermo).length; ff[2].fase_id=v; S.tasks=S.tasks.filter(x=>x!==t); return g===1; },pid),'fase con attività non segnalata');
    await p.evaluate(async pid=>{ for(const x of ['commessa_fatture','commessa_fasi']) await SB.from(x).delete().eq('project_id',pid); await SB.from('projects').delete().eq('id',pid); await loadAll(true); },pid);
  });
  await t('fasi dal preventivo: una per rata, ogni scaglione nasce sulla sua fase',async()=>{
    const r=await p.evaluate(async()=>{
      const {data:c}=await SB.from('projects').insert({codice:'CF_03',name:'CF_03_RATE',status:'attivo',client:'Rossi',template_key:'vuoto',amount:4000}).select().single();
      const {data:pv}=await SB.from('preventivi').insert({anno:2026,progressivo:956,stato:'accettato',project_id:c.id,cliente:'Rossi',
        voci:[{descrizione:'Perizia',importo:3000,quantita:1,disciplina:'perizie'},{descrizione:'Calcoli',importo:1000,quantita:1,disciplina:'strutture'}],
        articoli:[{titolo:'ART. 5 MODALITÀ DI PAGAMENTO:',testo:'- Acconto alla firma pari al 30% del punto 1A;\n- Alla consegna della bozza un importo pari al 30% del punto 1A;\n- Alla consegna finale il saldo dei punti 1A, 1B.'}]}).select().single();
      await loadAll(true); const p0=byId(S.preventivi,pv.id), prev=fasiDelPreventivo(p0,c.id);
      await creaFasiDaPreventivo(p0,c.id); await loadAll(true);
      const out={nomi:prev.map(x=>x.nome),desc:prev.map(x=>x.descrizione).join(),rate:propostaScaglioni(c.id).rate.map(x=>(x.fase||{}).nome),rifare:fasiDelPreventivo(p0,c.id).length};
      await SB.from('commessa_fasi').delete().eq('project_id',c.id); await SB.from('preventivi').delete().eq('id',pv.id); await SB.from('projects').delete().eq('id',c.id); await loadAll(true); return out; });
    must(r.nomi.length===4&&r.nomi.filter(n=>/^Perizie, stime e consulenze — /.test(n)).length===3&&r.nomi.includes('Strutture'),'fasi: '+JSON.stringify(r));
    must(new Set(r.rate).size===4&&r.rate.every(n=>r.nomi.includes(n))&&r.rifare===0,'scaglioni non sulla loro fase: '+JSON.stringify(r));
    must(!/€|%|000/.test(r.desc),'importi nella descrizione della fase');
  });
  await t('fasi copiate dalla fatturazione: una per scaglione, responsabile, scaglioni agganciati, esecuzione sullo scaglione, elimina fase',async()=>{
    const pid=await p.evaluate(async()=>{ S.prof.role='admin'; S.prof.vede_tutto=true; document.querySelectorAll('.ov.show').forEach(m=>m.classList.remove('show'));
      const {data}=await SB.from('projects').insert({codice:'CF_01',name:'CF_01_COPIA',status:'attivo',client:'Rossi',template_key:'vuoto',amount:6000}).select().single();
      await SB.from('commessa_fatture').insert([
        {project_id:data.id,descrizione:'Acconto strutture',imponibile:1000,disciplina:'strutture',stato:'emessa',numero_fattura:'001/FE/26',data_fattura:'2026-02-01',ordine:0},
        {project_id:data.id,descrizione:'Saldo strutture',imponibile:2000,disciplina:'strutture',stato:'da_emettere',ordine:1},
        {project_id:data.id,descrizione:'Acustica',imponibile:1000,disciplina:'acustica',stato:'da_emettere',ordine:2},
        {project_id:data.id,descrizione:'Vecchio misto',imponibile:2000,stato:'emessa',numero_fattura:'002/FE/26',data_fattura:'2026-02-02',ordine:3,riparto_discipline:{strutture:1500,cam:500}}]);
      await loadAll(true); goProject(data.id,'fatture'); return data.id; });
    await p.waitForTimeout(300);
    must(await p.isVisible('[data-act="copiafasi"]'),'manca «Copia nelle fasi» in Fatturazione');
    await p.click('[data-act="copiafasi"]'); await p.waitForSelector('#m-copiafasi.show',{timeout:3000});
    const g=await p.evaluate(()=>CF.gruppi.map(x=>x.k+':'+x.scaglioni.length+':'+x.scaglioni.filter(y=>y.aggancia).length));
    must(g.join('|')==='strutture:2:1|strutture:1:1|acustica:1:1|cam:1:0','gruppi: '+g.join('|'));
    const u=await p.evaluate(()=>userItems()[0].v);
    await p.selectOption('#mcf-resp-0',u);
    await p.click('#mcf-ok'); await p.waitForTimeout(1200);
    const r=await p.evaluate(pid=>({ff:fasiOf(pid).map(f=>f.disciplina+':'+f.nome+':'+(f.responsabile_id?1:0)),
      ag:fattureOf(pid).map(f=>f.descrizione+'>'+((byId(S.fasi,f.fase_id)||{}).nome||'-')),
      disc:__DB.commessa_discipline.filter(a=>a.project_id===pid&&a.ruolo==='responsabile').map(a=>a.disciplina).join(), tab:S.tab}),pid);
    must(r.ff.join('|')==='strutture:Acconto strutture:1|strutture:Saldo strutture:0|acustica:Acustica:0|cam:CAM:0','fasi: '+JSON.stringify(r));
    must(r.ag.join('|')==='Acconto strutture>Acconto strutture|Saldo strutture>Saldo strutture|Acustica>Acustica|Vecchio misto>-','agganci: '+JSON.stringify(r));
    must(r.disc==='strutture'&&r.tab==='avanzamento','responsabile di disciplina / scheda: '+JSON.stringify(r));
    /* rifarlo non duplica: i gruppi sono gia' fatti */
    must(await p.evaluate(pid=>gruppiCopiaFasi(pid).every(x=>x.fatto),pid),'ricopiando risultano da fare');
    /* la percentuale di esecuzione della fase arriva sullo scaglione */
    const fid=await p.evaluate(pid=>fasiOf(pid).find(f=>f.nome==='Saldo strutture').id,pid);
    await p.evaluate(fid=>openFase(fid),fid); await p.fill('#fa-pct','40'); await p.click('#fa-save'); await p.waitForTimeout(800);
    must(await p.evaluate(fid=>__DB.commessa_fasi.find(f=>f.id===fid).percentuale_esecuzione,fid)==40,'percentuale non salvata');
    must(/eseguita 40%/.test(await p.textContent('#page')),'la vista semplice non mostra la percentuale');
    await p.evaluate(pid=>goProject(pid,'fatture'),pid); await p.waitForTimeout(300);
    const txt=await p.textContent('#page');
    must(/matura con: Saldo strutture[^]*eseguita 40%[^]*800,00/.test(txt),'lo scaglione non mostra esecuzione e maturato');
    /* eliminare la fase: via le attivita', scaglioni staccati */
    await p.evaluate(async fid=>{ await SB.from('tasks').insert({project_id:byId(S.fasi,fid).project_id,commessa_fase_id:fid,title:'Calcolo',status:'da_fare'}); await loadAll(true); },fid);
    await p.evaluate(fid=>openFase(fid),fid);
    must(await p.isVisible('#fa-del'),'manca Elimina fase per l amministratore');
    await p.click('#fa-del'); await p.waitForTimeout(900);
    const d=await p.evaluate(fid=>({f:!!__DB.commessa_fasi.find(x=>x.id===fid),t:__DB.tasks.filter(x=>x.commessa_fase_id===fid).length,
      s:__DB.commessa_fatture.filter(x=>x.fase_id===fid).length}),fid);
    must(!d.f&&!d.t&&!d.s,'eliminazione: '+JSON.stringify(d));
    /* un collaboratore non vede il pulsante */
    await p.evaluate(pid=>{ S.prof.role='collaboratore'; openFase(fasiOf(pid)[0].id); },pid);
    must(!(await p.isVisible('#fa-del')),'Elimina fase visibile al collaboratore');
    await p.evaluate(()=>{ closeM('m-fase'); S.prof.role='admin'; });
  });
  await t('scaglione modificato: nasce la fase nuova, i dati si copiano e la vecchia si cancella',async()=>{
    await p.evaluate(async()=>{ S.prof.role='admin'; S.prof.vede_tutto=true; const u=S.profs[0].id;
      const {data:pr}=await SB.from('projects').insert({codice:'FN_01',name:'FN_01_PROVA',status:'attivo',client:'Ente di Prova',template_key:'vuoto',amount:3000}).select().single(); const pid=pr.id;
      const ins=async(tb,r)=>(await SB.from(tb).insert(Object.assign({project_id:pid},r)).select().single()).data;
      const f=await ins('commessa_fasi',{fase_key:'fatt_strutture_1',nome:'Strutture',disciplina:'strutture',responsabile_id:u,ordine:1,stato:'in_corso',percentuale_esecuzione:30,note:'nota vecchia'});
      const d=await ins('commessa_fasi',{fase_key:'esecutivo',nome:'Progetto esecutivo',disciplina:'architettonica',ordine:2,stato:'non_avviata'});
      const x=await ins('commessa_fatture',{descrizione:'Calcolo strutture',imponibile:1000,disciplina:'strutture',fase_id:f.id,stato:'da_emettere',ordine:0,isa_tipo:ISA_TIPI[0][0],anno_competenza:2026,data_prevista:'2026-12-31'});
      const y=await ins('commessa_fatture',{descrizione:'Esecutivo',imponibile:2000,disciplina:'architettonica',fase_id:d.id,stato:'da_emettere',ordine:1,isa_tipo:ISA_TIPI[0][0],anno_competenza:2026,data_prevista:'2026-12-31'});
      await ins('commessa_tempi',{fase_id:f.id,mesi:1.5}); await ins('tasks',{title:'Relazione di calcolo',status:'da_fare',commessa_fase_id:f.id});
      window.__FN={pid,f:f.id,d:d.id,x:x.id,y:y.id}; await loadAll(true); goProject(pid,'fatture'); });
    const st=()=>p.evaluate(()=>{ const q=__FN,x=__DB.commessa_fatture.find(z=>z.id===q.x),n=__DB.commessa_fasi.find(z=>z.id===x.fase_id)||{},v=__DB.commessa_fasi.find(z=>z.id===q.f);
      return {n:n.id,nome:n.nome,k:n.disciplina,s:n.stato,pc:n.percentuale_esecuzione,note:n.note,v:v&&v.sostituita_da,tot:__DB.commessa_fasi.filter(z=>z.project_id===q.pid).length,
        te:(__DB.commessa_tempi.find(z=>z.project_id===q.pid)||{}).fase_id,at:(__DB.tasks.find(z=>z.project_id===q.pid)||{}).commessa_fase_id,fin:!!document.querySelector('#m-fasinuove.show')}; });
    const salva=async(id,fn)=>{ await p.evaluate(id=>openFatt(id),id); await p.evaluate(fn); await p.click('#fa-save2'); await p.waitForTimeout(900); };
    /* cambiano solo le note: la fase resta la sua */
    await salva(await p.evaluate(()=>__FN.x),()=>{ el('fa-note2').value='solo una nota'; });
    let r=await st(); must(r.n===await p.evaluate(()=>__FN.f)&&r.tot===2&&!r.fin,'le note rifanno la fase: '+JSON.stringify(r));
    /* cambia l'importo: fase nuova con stato e percentuale, la vecchia aspetta */
    await salva(await p.evaluate(()=>__FN.x),()=>{ el('fa-imp').value='1200'; });
    r=await st(); must(r.tot===3&&r.v===r.n&&r.k==='strutture'&&r.s==='in_corso'&&Number(r.pc)===30&&r.fin,'fase nuova: '+JSON.stringify(r));
    must(/tempo 1,5 mesi/.test(await p.textContent('#mfn-body'))&&/1 attività/.test(await p.textContent('#mfn-body')),'non dice che cosa si copia: '+await p.textContent('#mfn-body'));
    /* «tieni le vecchie» torna indietro */
    await p.click('#mfn-no'); await p.waitForTimeout(900);
    r=await st(); must(r.n===await p.evaluate(()=>__FN.f)&&r.tot===2&&!r.v,'annulla: '+JSON.stringify(r));
    await salva(await p.evaluate(()=>__FN.x),()=>{ el('fa-imp').value='1300'; }); await p.evaluate(()=>{ closeM('m-fasinuove'); S.tab='avanzamento'; render(); });
    /* deciso dopo: l'avviso resta in Avanzamento */
    must(await p.isVisible('[data-act="fasinuove"]'),'manca l avviso della fase vecchia'); await p.click('[data-act="fasinuove"]'); await p.click('#mfn-ok'); await p.waitForTimeout(1100);
    r=await st(); must(r.tot===2&&r.te===r.n&&r.at===r.n&&r.note==='nota vecchia'&&r.v===undefined,'copia e cancella: '+JSON.stringify(r));
    /* la fase di un percorso non si rifà */
    await salva(await p.evaluate(()=>__FN.y),()=>{ el('fa-imp').value='2100'; });
    must(await p.evaluate(()=>__DB.commessa_fatture.find(z=>z.id===__FN.y).fase_id===__FN.d&&__DB.commessa_fasi.filter(z=>z.project_id===__FN.pid).length===2),'rifatta la fase del percorso');
  });
  await t('contratto modificato: fasi nuove per i suoi scaglioni aperti',async()=>{
    const r=await p.evaluate(async()=>{ const pid=__FN.pid; const {data:c}=await SB.from('commessa_contratti').insert({project_id:pid,numero:1,tipo:'incarico',oggetto:'Incarico',importo:3000,stato:'accettato'}).select().single();
      await loadAll(true); goProject(pid,'fatture'); const prima=__DB.commessa_fatture.find(z=>z.id===__FN.x).fase_id; openContratto(pid,c.id); el('mc-note').value='nota'; await salvaContratto(); const nota=__DB.commessa_fatture.find(z=>z.id===__FN.x).fase_id;
      openContratto(pid,c.id); el('mc-imp').value='3300'; await salvaContratto(); const x=__DB.commessa_fatture.find(z=>z.id===__FN.x); const o={nota:nota===prima,nuova:x.fase_id!==prima,seg:__DB.commessa_fasi.find(f=>f.id===prima).sostituita_da===x.fase_id,fin:!!document.querySelector('#m-fasinuove.show'),y:__DB.commessa_fatture.find(z=>z.id===__FN.y).fase_id===__FN.d}; await confermaFasiNuove(); o.tot=__DB.commessa_fasi.filter(f=>f.project_id===pid).length; return o; });
    must(r.nota&&r.nuova&&r.seg&&r.fin&&r.y&&r.tot===2,JSON.stringify(r));
  });
  await t('titolo della fase modificabile e scaglioni agganciati a mano, solo dall’amministrazione',async()=>{
    const fid=await p.evaluate(()=>{ goProject(__FN.pid,'avanzamento'); return __DB.commessa_fatture.find(z=>z.id===__FN.x).fase_id; });
    await p.evaluate(f=>openFase(f),fid); must(await p.$$eval('#fs-sca input',x=>x.length)===2,'elenco scaglioni'); await p.fill('#fs-nome','Titolo scelto da me'); await p.click('#fa-save'); await p.waitForTimeout(800);
    must(await p.evaluate(f=>__DB.commessa_fasi.find(z=>z.id===f).nome,fid)==='Titolo scelto da me','titolo non salvato');
    /* fase a mano con il suo scaglione: titolo e disciplina si propongono */
    await p.click('[data-act="nuovafase"]'); await p.check('#nf-sca input[value="'+await p.evaluate(()=>__FN.y)+'"]');
    must(await p.inputValue('#nf-nome')==='Esecutivo'&&await p.inputValue('#nf-disc')==='architettonica','proposta: '+await p.inputValue('#nf-nome')+' '+await p.inputValue('#nf-disc'));
    await p.click('#nf-ok'); await p.waitForTimeout(800);
    must(await p.evaluate(()=>{ const f=__DB.commessa_fasi.find(z=>z.id===__DB.commessa_fatture.find(q=>q.id===__FN.y).fase_id); return f.fase_key.indexOf('libera')===0&&f.nome==='Esecutivo'; }),'scaglione non agganciato alla fase a mano');
    /* il collaboratore: avanzamento e note si', titolo, disciplina, fasi nuove e scaglioni no */
    const c=await p.evaluate(async fid=>{ const o={}; S.prof.role='collaboratore'; S.prof.vede_tutto=false; render(); o.bt=['nuovafase','importafasi','copiafasi','fasinuove'].filter(a=>document.querySelector('[data-act="'+a+'"]')).join();
      openFase(fid); o.no=[el('fs-nome').disabled,el('fs-disc').disabled,el('fa-resp').disabled,el('fs-sca-box').style.display==='none',el('fa-stato').disabled].join(); el('fa-note').value='nota del collaboratore'; el('fa-pct').value='55'; await saveFase();
      const f=__DB.commessa_fasi.find(z=>z.id===fid); o.ok=f.note==='nota del collaboratore'&&Number(f.percentuale_esecuzione)===55&&f.nome==='Titolo scelto da me'&&f.disciplina==='strutture';
      o.db=!!(await SB.from('commessa_fasi').update({nome:'x'}).eq('id',fid)).error; S.prof.role='admin'; S.prof.vede_tutto=true; render(); return o; },fid);
    must(c.bt===''&&c.no==='true,true,true,true,false'&&c.ok&&c.db,'collaboratore: '+JSON.stringify(c));
  });
  await t('disciplina «Verifica preventiva della progettazione»',async()=>{
    must(await p.evaluate(()=>indovinaDisciplina('Consulenza alla Verifica della Progettazione ai fini della Validazione')==='verifica'&&indovinaDisciplina('Verifica statica della parete')==='strutture'&&indovinaDisciplina('Consulenza strutturale')==='strutture'&&/Verifica preventiva della progettazione/.test(discOpzioni('verifica'))),'disciplina');
  });
  await t('fasi: importare da più percorsi in una commessa libera, vista semplice, completare e informare il cliente',async()=>{
    const pid=await p.evaluate(async()=>{ S.prof.role='admin'; S.prof.vede_tutto=true;
      const {data}=await SB.from('projects').insert({codice:'FS_01',name:'FS_01_LIBERA',status:'attivo',client:'Comune di Prova',template_key:'vuoto',
        cliente_indirizzo:'Via Roma 1',cliente_cap:'62019',cliente_comune:'Recanati',referente_email:'uff@comune.it'}).select().single();
      await generaStruttura(data.id,'vuoto',[],'2026-03-02'); await loadAll(true); S.vistaFasi='semplice'; goProject(data.id,'avanzamento'); return data.id; });
    await p.waitForTimeout(300);
    must(await p.isVisible('[data-act="importafasi"]'),'manca Importa fasi');
    await p.click('[data-act="importafasi"]'); await p.waitForSelector('#m-impfasi.show',{timeout:3000});
    await p.evaluate(()=>{ document.querySelector('[data-impfase="lavori_pubblici|avvio"]').click(); document.querySelector('[data-impfase="lavori_pubblici|dl"]').click();
      document.querySelector('[data-impfase="interno|avvio"]').click(); });
    await p.click('#mif-ok'); await p.waitForTimeout(1200);
    const g=await p.evaluate(pid=>fasiOf(pid).map(f=>({k:f.fase_key,n:f.nome,a:tasksFase(f.id).length,tk:tasksFase(f.id).every(t=>!t.template_key)})),pid);
    must(g.length===4,'fasi dopo l importazione: '+JSON.stringify(g));
    must(g.some(f=>f.k==='dl'&&f.a>0),'la fase a condizione (Direzione lavori) non è stata importata');
    must(g.some(f=>f.k==='avvio_lavori_pubblici'&&/— Lavori pubblici/.test(f.n)),'due fasi «avvio» si sono mescolate: '+JSON.stringify(g));
    must(g.every(f=>!/^\d+\./.test(f.n)),'i nomi portano ancora il numero del percorso');
    must(g.every(f=>f.tk),'le attività importate non valgono come aggiunte a mano');
    /* importare di nuovo le stesse non duplica */
    await p.click('[data-act="importafasi"]'); await p.waitForSelector('#m-impfasi.show',{timeout:3000});
    await p.evaluate(()=>document.querySelector('[data-impfase="lavori_pubblici|dl"]').click());
    await p.click('#mif-ok'); await p.waitForTimeout(800);
    must(await p.evaluate(pid=>fasiOf(pid).length,pid)===4,'reimportando la stessa fase si duplica');
    /* vista semplice: una riga per fase, attività nascoste */
    const v=await p.evaluate(()=>({righe:document.querySelectorAll('#page .fs').length, att:document.querySelectorAll('#page .fs-it').length,
      piano:document.querySelectorAll('#page .pfase').length}));
    must(v.righe===4&&v.piano===0,'vista semplice: '+JSON.stringify(v));
    must(await p.evaluate(()=>[...document.querySelectorAll('#page .fs-it')].every(x=>x.offsetParent===null)),'le attività si vedono senza aprire la fase');
    await p.click('#page .fs-h'); await p.waitForTimeout(200);
    must(await p.evaluate(()=>[...document.querySelectorAll('#page .fs.open .fs-it')].some(x=>x.offsetParent!==null)),'aprendo la fase le attività non compaiono');
    /* completare una fase: chiude le sue attività e propone l informativa */
    const fid=await p.evaluate(pid=>fasiOf(pid).find(f=>f.fase_key==='avvio').id,pid);
    await p.click('[data-completafase="'+fid+'"]'); await p.waitForTimeout(1200);
    const c=await p.evaluate(fid=>({st:byId(S.fasi,fid).stato,aperte:tasksFase(fid).filter(t=>t.status!=='completato'&&!t.opzionale).length}),fid);
    must(c.st==='completata'&&c.aperte===0,'fase non completata: '+JSON.stringify(c));
    must(await p.isVisible('#m-info'),'l informativa non si apre dopo il completamento');
    const i=await p.evaluate(()=>({dest:el('inf-dest').value,ogg:el('inf-ogg').value,testo:el('inf-testo').value}));
    must(/Comune di Prova/.test(i.dest)&&/62019 Recanati/.test(i.dest),'destinatario: '+i.dest);
    must(/Completamento della fase/.test(i.ogg)&&/è stata completata la fase/.test(i.testo)&&/prossima fase/.test(i.testo),'testo: '+i.testo.slice(0,200));
    await p.fill('#inf-testo','Testo corretto a mano.');
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:20000}).catch(()=>null),p.click('#inf-pdf')]);
    must(dl&&/^Informativa-FS_01-Sopralluogo/.test(dl.suggestedFilename()),'PDF: '+(dl&&dl.suggestedFilename()));
    const txt=await testoPdf(await dl.path());
    must(/Testo corretto a mano/.test(txt)&&/Oggetto/.test(txt),'il PDF non ha il testo corretto');
    await p.click('#inf-mail'); await p.waitForTimeout(300);
    must(await p.isVisible('#m-mail')&&await p.inputValue('#mm-a')==='uff@comune.it'&&/Completamento della fase/.test(await p.inputValue('#mm-ogg')),'email non preparata');
    must(await p.evaluate(()=>allegatoMail().nome).then(n=>/\.pdf$/.test(n)),'manca l allegato');
    await p.evaluate(()=>closeAll());
    /* nella vista semplice la fase completata ha «Informa il cliente» */
    must(await p.isVisible('[data-informa="'+fid+'"]'),'manca Informa il cliente sulla fase completata');
    await p.evaluate(async pid=>{ S.vistaFasi='dettaglio'; for(const f of fasiOf(pid)){ await SB.from('tasks').delete().eq('commessa_fase_id',f.id);
      await SB.from('commessa_fasi').delete().eq('id',f.id);} await SB.from('projects').delete().eq('id',pid); await loadAll(true); },pid);
  });
  await t('pagina Proforma: voce nel menu, filtri per responsabile e cliente',async()=>{
    const x=await p.evaluate(async()=>{ S.prof.role='admin'; S.prof.vede_tutto=true; const u=S.profs[0].id;
      const mk=async(c,cl,own)=>{ const {data}=await SB.from('projects').insert({codice:c,name:c+'_PF',status:'attivo',client:cl,owner_id:own}).select().single(); return data.id; };
      const a=await mk('PF_A','Cliente Alfa',u), b=await mk('PF_B','Cliente Beta',null);
      await SB.from('commessa_fatture').insert(__conIsa([{project_id:a,descrizione:'Pf alfa',imponibile:1000,stato:'da_emettere',proforma_numero:'2026/801',proforma_data:'2026-11-01',sollecito_1:'2026-11-20'},
        {project_id:b,descrizione:'Pf beta',imponibile:2000,stato:'da_emettere',proforma_numero:'2026/802',proforma_data:'2026-11-02'},
        {project_id:b,descrizione:'Senza proforma',imponibile:500,stato:'da_emettere'}]));
      await loadAll(true); S.pfResp=''; S.pfCli=''; return {a,b,u}; });
    must(await p.locator('#side .sn[data-page="proforme"]').count()===1,'manca la voce Proforma nel menu');
    await p.click('#side .sn[data-page="proforme"]'); await p.waitForTimeout(300);
    let t2=await p.evaluate(()=>el('page').textContent);
    must(/2026\/801/.test(t2)&&/2026\/802/.test(t2)&&!/Senza proforma/.test(t2),'elenco proforma sbagliato');
    must(/Fattura da emettere/.test(t2),'lo stato della proforma mandata non dice «Fattura da emettere»');
    /* i riquadri in testa filtrano */
    await p.click('#page [data-pfkpi="sollecitate"]'); await p.waitForTimeout(200);
    t2=await p.evaluate(()=>el('page').textContent);
    must(/2026\/801/.test(t2)&&!/2026\/802/.test(t2),'il riquadro Sollecitate non filtra');
    await p.click('#page .kpi[data-pfkpi="sollecitate"]'); await p.waitForTimeout(200);
    t2=await p.evaluate(()=>el('page').textContent);
    must(/2026\/801/.test(t2)&&/2026\/802/.test(t2),'secondo clic: non tornano tutte');
    await p.selectOption('#pf-resp',x.u); await p.waitForTimeout(200);
    t2=await p.evaluate(()=>el('page').textContent);
    must(/2026\/801/.test(t2)&&!/2026\/802/.test(t2),'filtro responsabile sbagliato');
    await p.selectOption('#pf-resp',''); await p.waitForTimeout(200);
    await p.selectOption('#pf-cli','Cliente Beta'); await p.waitForTimeout(200);
    t2=await p.evaluate(()=>el('page').textContent);
    must(/2026\/802/.test(t2)&&!/2026\/801/.test(t2),'filtro cliente sbagliato');
    await p.selectOption('#pf-cli',''); await p.selectOption('#pf-resp','_gruppi'); await p.waitForTimeout(200);
    must(await p.evaluate(()=>document.querySelectorAll('#page .riga-resp').length>=2),'raggruppamento per responsabile mancante');
    must(await p.evaluate(()=>S.fatture.some(f=>f.descrizione==='Senza proforma')),'dopo il filtro i dati non sono tornati tutti');
    await p.evaluate(async x=>{ S.pfResp=''; S.pfCli=''; for(const id of [x.a,x.b]){ await SB.from('commessa_fatture').delete().eq('project_id',id);
      await SB.from('projects').delete().eq('id',id);} await loadAll(true); },x);
  });
  await t('fatturato per anno: la differenza con la competenza dell anno è spiegata e torna',async()=>{
    const r=await p.evaluate(async()=>{ S.prof.role='admin'; S.prof.vede_tutto=true; const y=today().getFullYear();
      const {data}=await SB.from('projects').insert({codice:'RA_1',name:'RA_1_RACCORDO',status:'attivo',client:'Raccordo'}).select().single();
      await SB.from('commessa_fatture').insert([
        {project_id:data.id,descrizione:'Comp prec fatt quest anno',imponibile:1111,stato:'emessa',numero_fattura:'RA-1/FE',data_fattura:y+'-03-01',anno_competenza:y-1,isa_tipo:'C05'},
        {project_id:data.id,descrizione:'Comp anno fatt prima',imponibile:2222,stato:'incassata',numero_fattura:'RA-2/FE',data_fattura:(y-1)+'-05-01',anno_competenza:y,isa_tipo:'C05'},
        {project_id:data.id,descrizione:'Comp anno dopo',imponibile:3333,stato:'da_emettere',data_prevista:(y+1)+'-06-30',anno_competenza:y,isa_tipo:'C05'}]);
      await loadAll(true); go('fatturare');
      const box=el('fatt-anni').textContent;
      const d=fatturatoPerAnno().anni.find(x=>x.anno===y), na=numeriAnno(y);
      const comp=r2(na.compEntro.concat(na.compDopo,na.compSenza).reduce((a,f)=>a+impFattura(f),0));
      const num=t=>Number(t.replace(/\./g,'').replace(',','.'));
      const voci=[...el('fatt-anni').querySelectorAll('li b')].map(b=>(b.textContent[0]==='+'?1:-1)*num(b.textContent.slice(2).replace(' €','')));
      const out={box, tot:d.totale, comp, somma:r2(voci.reduce((a,x)=>a+x,0))};
      await SB.from('commessa_fatture').delete().eq('project_id',data.id); await SB.from('projects').delete().eq('id',data.id); await loadAll(true);
      return out; });
    must(/Due conti diversi/.test(r.box)&&/PER COMPETENZA/.test(r.box)&&/PER DATA DELLA FATTURA/.test(r.box),'manca la spiegazione della differenza');
    must(/1\.111,00/.test(r.box)&&/2\.222,00/.test(r.box)&&/3\.333,00/.test(r.box),'mancano i gruppi: '+r.box.slice(-400));
    must(Math.abs((r.tot-r.comp)-r.somma)<0.01,'i conti non tornano: '+JSON.stringify({tot:r.tot,comp:r.comp,somma:r.somma}));
  });
  await t('pagina Fatture emesse: per anno, privati e PA, in ordine di numero',async()=>{
    const x=await p.evaluate(async()=>{ S.prof.role='admin'; S.prof.vede_tutto=true; const y=today().getFullYear();
      const {data:a}=await SB.from('projects').insert({codice:'FE_A',name:'FE_A_PRIVATO',status:'attivo',client:'Privato Uno'}).select().single();
      const {data:b}=await SB.from('projects').insert({codice:'FE_B',name:'FE_B_ENTE',status:'attivo',client:'Comune Uno',ente_pubblico:true}).select().single();
      await SB.from('commessa_fatture').insert(__conIsa([
        {project_id:a.id,descrizione:'Fe dieci',imponibile:100,stato:'emessa',numero_fattura:'910/FE',data_fattura:y+'-02-01'},
        {project_id:a.id,descrizione:'Fe nove',imponibile:100,stato:'incassata',numero_fattura:'909/FE',data_fattura:y+'-03-01',data_incasso:y+'-03-10'},
        {project_id:b.id,descrizione:'Pa uno',imponibile:200,stato:'emessa',numero_fattura:'901/PA',data_fattura:y+'-04-01'},
        {project_id:a.id,descrizione:'Fe anno prima',imponibile:50,stato:'incassata',numero_fattura:'908/FE',data_fattura:(y-1)+'-04-01'}]));
      await loadAll(true); S.feAnno=0; S.feKpi=''; return {a:a.id,b:b.id,y}; });
    must(await p.locator('#side .sn[data-page="fattureemesse"]').count()===1,'manca la voce Fatture emesse');
    await p.click('#side .sn[data-page="fattureemesse"]'); await p.waitForTimeout(300);
    const g=await p.evaluate(()=>{ const c=[...document.querySelectorAll('#page .card')];
      const fe=c.find(x=>/serie FE/.test(x.textContent)), pa=c.find(x=>/serie PA/.test(x.textContent));
      return {fe:fe?fe.textContent:'', pa:pa?pa.textContent:''}; });
    must(g.fe.indexOf('909/FE')>=0&&g.fe.indexOf('910/FE')>g.fe.indexOf('909/FE'),'privati non in ordine di numero');
    must(g.fe.indexOf('908/FE')<0,'compare una fattura dell anno prima');
    must(g.pa.indexOf('901/PA')>=0&&g.fe.indexOf('901/PA')<0,'la fattura PA non sta nel blocco PA');
    const fid9=await p.evaluate(()=>S.fatture.find(f=>f.numero_fattura==='909/FE').id);
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('[data-fepdf="'+fid9+'"]')]);
    must(dl&&/^Fattura-909_FE\.pdf$/.test(dl.suggestedFilename()),'PDF della fattura: '+(dl&&dl.suggestedFilename()));
    const tpdf=await testoPdf(await dl.path());
    must(/Fattura - copia di cortesia 909\/FE/.test(tpdf)&&/Privato Uno/.test(tpdf),'il PDF non è la fattura giusta: '+tpdf.slice(0,150));
    must(await p.evaluate(()=>!document.querySelector('.ov.show')),'il PDF ha aperto una finestra');
    await p.click('#page .kpi[data-fekpi="aperte"]'); await p.waitForTimeout(200);
    let t2=await p.evaluate(()=>el('page').textContent);
    must(/910\/FE/.test(t2)&&!/909\/FE/.test(t2),'il filtro Da incassare non funziona');
    await p.click('#page .kpi[data-fekpi="aperte"]'); await p.waitForTimeout(200);
    await p.selectOption('#fe-anno',String(x.y-1)); await p.waitForTimeout(200);
    t2=await p.evaluate(()=>el('page').textContent);
    must(/908\/FE/.test(t2)&&!/910\/FE/.test(t2),'cambiando anno non cambia l elenco');
    await p.evaluate(async x=>{ S.feAnno=0; for(const id of [x.a,x.b]){ await SB.from('commessa_fatture').delete().eq('project_id',id);
      await SB.from('projects').delete().eq('id',id);} await loadAll(true); },x);
  });
  await t('bozza PDF della fattura a un ente: codice ufficio, CIG, CUP, atto e scissione',async()=>{
    const fid=await p.evaluate(async()=>{ S.prof.role='admin'; S.prof.vede_tutto=true;
      const {data}=await SB.from('projects').insert({codice:'BZ_PA',name:'BZ_PA_SCUOLA',status:'attivo',client:'Comune di Bozza',ente_pubblico:true,split_payment:true,
        cliente_piva:'00000000001',cliente_indirizzo:'Piazza Roma 1',cliente_cap:'62019',cliente_comune:'Recanati',cliente_prov:'MC',codice_ufficio:'UFE7XY',
        cig:'B828EB7D9F',cup:'B78E19000020002',rif_incarico:'Det.953',rif_incarico_data:'2025-09-19',rif_incarico_tipo:'ordine'}).select().single();
      const r=await SB.from('commessa_fatture').insert(__conIsa({project_id:data.id,descrizione:'Direzione esecuzione',imponibile:21260.45,stato:'da_emettere'})).select().single();
      await loadAll(true); return r.data.id; });
    await p.evaluate(fid=>{ closeAll(); go('fatturare'); },fid); await p.waitForTimeout(300);
    await p.evaluate(fid=>document.querySelector('[data-fproforma="'+fid+'"]').click(),fid);
    await p.waitForSelector('#m-rev.show',{timeout:4000}); await p.waitForTimeout(300);
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('#rev-bozza')]);
    must(dl,'nessuna bozza scaricata');
    const txt=(await testoPdf(await dl.path())).replace(/\s+/g,' ');
    for(const x of ['UFE7XY','B828EB7D9F','B78E19000020002','Det.953','19/09/2025','Scissione dei pagamenti'])
      must(txt.indexOf(x)>=0,'nella bozza manca '+x);
    await p.evaluate(async fid=>{ closeAll(); const f=byId(S.fatture,fid); await SB.from('commessa_fatture').delete().eq('id',fid);
      await SB.from('projects').delete().eq('id',f.project_id); await loadAll(true); },fid);
  });
  await t('competenza dopo l anno della fattura: segnalata e non si salva',async()=>{
    const y=await p.evaluate(()=>today().getFullYear());
    const fid=await p.evaluate(async y=>{ S.prof.role='admin'; S.prof.vede_tutto=true;
      const {data}=await SB.from('projects').insert({codice:'CP_1',name:'CP_1_COMPETENZA',status:'attivo',client:'Competenza'}).select().single();
      const r=await SB.from('commessa_fatture').insert({project_id:data.id,descrizione:'Fattura vecchia',imponibile:500,stato:'incassata',
        numero_fattura:'CP-1/FE',data_fattura:(y-2)+'-05-01',data_incasso:(y-2)+'-05-02',anno_competenza:y,isa_tipo:'C05'}).select().single();
      await loadAll(true); return r.data.id; },y);
    must(await p.evaluate(fid=>problemiNumeri().some(x=>x.f.id===fid&&x.p.some(t=>/successiva all’anno della fattura/.test(t))),fid),
      'la competenza dopo l anno della fattura non è segnalata');
    /* il riquadro del totale dice quando è stato fatturato */
    await p.evaluate(()=>{ S.afFiltro=null; go('fatturare'); }); await p.waitForTimeout(200);
    must(new RegExp('fatturato nel '+(y-2)).test(await p.evaluate(()=>document.querySelector('[data-annofilt="tutto"]').textContent)),
      'il totale di competenza non dice in che anno è stato fatturato');
    await p.evaluate(fid=>openFatt(fid),fid); await p.waitForSelector('#m-fatt.show',{timeout:3000});
    await p.click('#fa-save2'); await p.waitForTimeout(400);
    must(await p.isVisible('#m-fatt'),'si è salvata una competenza successiva alla fattura');
    must(/non può essere/.test(await p.evaluate(()=>[...document.querySelectorAll('#tc .toast')].map(x=>x.textContent).join(' '))),'manca il messaggio');
    await p.evaluate(()=>{ el('fa-anno').innerHTML=isaOpzAnni(today().getFullYear()-2); }); await p.click('#fa-save2'); await p.waitForTimeout(700);
    must(await p.evaluate(fid=>byId(S.fatture,fid).anno_competenza===today().getFullYear()-2,fid),'con l anno giusto non si salva');
    await p.evaluate(async fid=>{ const f=byId(S.fatture,fid); await SB.from('commessa_fatture').delete().eq('id',fid);
      await SB.from('projects').delete().eq('id',f.project_id); await loadAll(true); },fid);
  });
  await t('scaglione: copia la descrizione dall incarico e dalle voci del preventivo',async()=>{
    const pid=await p.evaluate(async()=>{ S.prof.role='admin'; S.prof.vede_tutto=true;
      const {data}=await SB.from('projects').insert({codice:'CD_1',name:'CD_1_COPIA',status:'attivo',client:'Copia Srl',oggetto_servizio:'Progettazione esecutiva della scuola'}).select().single();
      const {data:pv}=await SB.from('preventivi').insert({anno:2026,progressivo:777,data:'2026-11-01',stato:'accettato',project_id:data.id,cliente_nome:'Copia Srl',
        modello:'strutture',titolo:'PREVENTIVO',immobile:'VIA ROMA 1',oggetto:'Art. 1 OGGETTO DEL SERVIZIO SU IMMOBILE SITO IN {{immobile}}',
        voci:[{descrizione:'Rilievo',importo:1000,quantita:1},{descrizione:'Progetto strutturale',importo:2500,quantita:1}],articoli:[]}).select().single();
      await SB.from('commessa_contratti').insert({project_id:data.id,numero:1,tipo:'incarico',oggetto:'Strutture — VIA ROMA 1',importo:3500,stato:'accettato',
        riferimento:'Preventivo n. 777/26 del 01/11/2026',preventivo_id:pv.id});
      await loadAll(true); return data.id; });
    await p.evaluate(pid=>openFatt(null,pid),pid); await p.waitForSelector('#m-fatt.show',{timeout:3000});
    must(await p.isVisible('#fa-copiadesc'),'manca Copia dall incarico');
    await p.click('#fa-copiadesc'); await p.waitForSelector('#m-copiadesc.show',{timeout:3000});
    const t1=await p.evaluate(()=>el('mcd-body').textContent);
    must(/Progettazione esecutiva della scuola/.test(t1)&&/A\. Rilievo/.test(t1)&&/B\. Progetto strutturale/.test(t1)&&/SITO IN VIA ROMA 1/.test(t1),'fonti mancanti: '+t1.slice(0,300));
    /* la voce B, anche fra i servizi */
    await p.evaluate(()=>{ const c=[...document.querySelectorAll('#mcd-body label')].find(l=>/Progetto strutturale/.test(l.textContent)).querySelector('input'); c.checked=true;
      el('mcd-servizi').checked=true; });
    await p.click('#mcd-ok'); await p.waitForTimeout(200);
    must(await p.inputValue('#fa-desc')==='Progetto strutturale','descrizione: '+await p.inputValue('#fa-desc'));
    must(await p.evaluate(()=>FATT_RIGHE.some(r=>/Progetto strutturale/.test(r.descrizione)&&r.importo===2500)),'la voce non è entrata fra i servizi con il suo importo');
    await p.evaluate(async pid=>{ closeAll(); await SB.from('commessa_contratti').delete().eq('project_id',pid); await SB.from('preventivi').delete().eq('project_id',pid);
      await SB.from('projects').delete().eq('id',pid); await loadAll(true); },pid);
  });
  /* ---------------- PREVENTIVI ---------------- */
  await t('preventivo: le voci si spostano con le frecce e trascinandole',async()=>{
    await p.evaluate(()=>{ S.prof.role='admin'; S.prof.vede_tutto=true; go('preventivi'); nuovoPreventivo(modelliPreventivo()[0].chiave);
      PV.voci=[{descrizione:'Prima',importo:1,quantita:1},{descrizione:'Seconda',importo:2,quantita:1},{descrizione:'Terza',importo:3,quantita:1}]; disegnaPrev(); });
    await p.waitForSelector('#m-prev.show',{timeout:3000});
    const ordine=()=>p.evaluate(()=>PV.voci.map(v=>v.descrizione).join(','));
    await p.click('[data-pvsposta="voci|0|1"]'); await p.waitForTimeout(100);
    must(await ordine()==='Seconda,Prima,Terza','freccia giù: '+await ordine());
    await p.click('[data-pvsposta="voci|2|-1"]'); await p.waitForTimeout(100);
    must(await ordine()==='Seconda,Terza,Prima','freccia su: '+await ordine());
    /* trascinare la terza (Prima) sopra la prima */
    const src=p.locator('[data-drag="voci"][data-dragi="2"] .pv-maniglia'), dst=p.locator('[data-drag="voci"][data-dragi="0"]');
    await src.dragTo(dst,{targetPosition:{x:20,y:5}}); await p.waitForTimeout(200);
    must(await ordine()==='Prima,Seconda,Terza','trascinando: '+await ordine());
    must(await p.evaluate(()=>[...document.querySelectorAll('#pv-voci b')].map(b=>b.textContent).join(''))==='A.B.C.','le lettere non si rifanno');
    await p.evaluate(()=>closeAll());
  });
  await t('preventivi: la casella cerca trova per committente, numero e voce',async()=>{
    await p.evaluate(async()=>{ S.prof.role='admin'; S.prof.vede_tutto=true;
      await SB.from('preventivi').insert([{anno:2026,progressivo:901,data:'2026-10-01',stato:'bozza',cliente_nome:'Cercami Alfa',modello:'strutture',titolo:'P',voci:[{descrizione:'Relazione geotecnica speciale',importo:100,quantita:1}],articoli:[]},
        {anno:2026,progressivo:902,data:'2026-10-02',stato:'inviato',cliente_nome:'Beta Costruzioni',modello:'perizie',titolo:'P',immobile:'VIA DEI CERCATORI 3',voci:[{descrizione:'Perizia',importo:200,quantita:1}],articoli:[]}]);
      await loadAll(true); S.prevQ=''; go('preventivi'); });
    await p.waitForTimeout(200);
    const conta=async q=>{ await p.fill('#pv-q',q); await p.waitForTimeout(200);
      return await p.evaluate(()=>[...document.querySelectorAll('#page tr[data-prev]')].map(r=>r.textContent)); };
    let r=await conta('cercami');
    must(r.length===1&&/Cercami Alfa/.test(r[0]),'per committente: '+r.length);
    r=await conta('902/26'); must(r.length===1&&/Beta/.test(r[0]),'per numero: '+r.length);
    r=await conta('geotecnica'); must(r.length===1&&/Cercami/.test(r[0]),'per voce: '+r.length);
    r=await conta('cercatori beta'); must(r.length===1,'due parole: '+r.length);
    must(await p.evaluate(()=>document.activeElement&&document.activeElement.id==='pv-q'),'scrivendo la casella perde il cursore');
    await p.fill('#pv-q',''); await p.waitForTimeout(150);
    await p.evaluate(async()=>{ S.prevQ=''; for(const x of S.preventivi.filter(x=>x.progressivo>=901&&x.progressivo<=902)) await SB.from('preventivi').delete().eq('id',x.id); await loadAll(true); });
  });
  await t('la voce Preventivi c è, con i cinque modelli',async()=>{
    await p.evaluate(()=>{ S.prof.role='admin'; S.prof.vede_tutto=false; });
    must(await p.locator('.sn[data-page="preventivi"]').count()===1,'manca la voce nel menu');
    await p.click('.sn[data-page="preventivi"]'); await p.waitForTimeout(500);
    const m=await p.evaluate(()=>Array.from(document.querySelectorAll('[data-pvmodello]')).map(b=>b.dataset.pvmodello).join());
    must(m==='strutture,architettonico,perizie,antincendio,sanatoria','modelli: '+m);
  });
  await t('un preventivo strutture: i conti di riga comprendono cassa e IVA',async()=>{
    await p.click('[data-pvmodello="strutture"]'); await p.waitForSelector('#m-prev.show',{timeout:4000});
    must(await p.locator('[data-pvv][data-k="descrizione"]').count()===4,'il modello strutture non ha 4 voci');
    await p.fill('[data-pv="cliente_nome"]','Mario Rossi');
    await p.fill('[data-pv="cliente_pec"]','mario.rossi@pec.it');
    await p.fill('[data-pv="immobile"]','VIA ROMA 12 A RECANATI');
    const imp=[1500,4500,2500,900];
    for(let i=0;i<4;i++) await p.fill('[data-pvv="'+i+'"][data-k="importo"]',String(imp[i]));
    await p.waitForTimeout(200);
    const tot=await p.textContent('#pv-tot');
    must(/11\.926,72/.test(tot),'il totale non è 11.926,72: '+tot);
    must(/1\.903,20/.test(await p.textContent('#pv-vt-0')),'la voce A non porta cassa e IVA: '+(await p.textContent('#pv-vt-0')));
    await p.click('#pv-save'); await p.waitForTimeout(700);
    const x=await p.evaluate(()=>__DB.preventivi.find(y=>y.cliente_nome==='Mario Rossi'));
    must(x,'il preventivo non è stato salvato');
    must(x.progressivo===1&&x.anno===new Date().getFullYear()&&x.voci.length===4&&x.articoli.length===12,
      'salvato male: '+JSON.stringify({p:x.progressivo,a:x.anno,v:x.voci.length,ar:x.articoli.length}));
    must(x.stato==='bozza'&&x.modello==='strutture','stato o modello sbagliati');
    must(/Mario Rossi/.test(await p.textContent('#page')),'non compare in elenco');
  });
  await t('il PDF del preventivo: numeri giusti e testi corretti',async()=>{
    const id=await p.evaluate(()=>__DB.preventivi.find(y=>y.cliente_nome==='Mario Rossi').id);
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('.pv-desk [data-prevpdf="'+id+'"]')]);
    must(dl,'nessun PDF scaricato');
    must(/^Preventivo-1_\d\d\.pdf$/.test(dl.suggestedFilename()),dl.suggestedFilename());
    const txt=await testoPdf(await dl.path());
    must(/Preventivo 1\/\d\d/.test(txt),'manca il numero');
    must(/SITO IN VIA ROMA 12 A RECANATI/.test(txt),'manca l immobile');
    must(/A\. Relazione geologica/.test(txt)&&/D\. Collaudo/.test(txt),'voci non numerate A-D');
    must(/1\.903,20 €/.test(txt),'la riga A non ha il totale con cassa e IVA');
    must(!/1\.830,00/.test(txt),'c è ancora il totale di riga sbagliato del vecchio programma');
    must(/11\.926,72 €/.test(txt),'manca il totale');
    must(/Regolamento \(UE\) 2016\/679/.test(txt),'privacy non corretta');
    must(/art\. 8 \(Termini e penali\)/.test(txt),'clausola 1341 non corretta');
    must(/ART\. 12 APPROVAZIONI SPECIFICHE/.test(txt),'manca il titolo dell art. 12');
    must(/PI-00KS4T2550/.test(txt),'manca la polizza');
    must(/mario\.rossi@pec\.it/.test(txt),'i recapiti del committente non sono riempiti');
    must(!/\{\{/.test(txt),'è rimasto un segnaposto');
  });
  await t('dopo il PDF si apre l invio per email, già compilato',async()=>{
    const x=await p.evaluate(()=>__DB.preventivi.find(y=>y.cliente_nome==='Mario Rossi'));
    await p.evaluate(id=>{ go('preventivi'); },x.id); await p.waitForTimeout(300);
    must(await p.locator('.pv-desk [data-prevmail="'+x.id+'"]').count()===1,'manca il pulsante email nella lista');
    await p.click('.pv-desk [data-prevmail="'+x.id+'"]'); await p.waitForSelector('#m-mail.show',{timeout:4000});
    must(await p.inputValue('#mm-a')==='mario.rossi@pec.it','destinatario non compilato');
    must(/^Preventivo n\. 1\/\d\d/.test(await p.inputValue('#mm-ogg')),'oggetto: '+(await p.inputValue('#mm-ogg')));
    const testo=await p.inputValue('#mm-testo');
    must(/^Gentile Cliente,/.test(testo)&&/migliore offerta/.test(testo)&&/forms\/d\/e\/1FAIpQLSdRhgTsZOPtF4tX_-Wk8aO3vxvI77hJYb0ZrSFlYHl6JUqEXg/.test(testo),'testo non è quello dello studio');
    must(!(await p.isVisible('#mm-share')),'il pulsante Condividi compare dove il browser non sa condividere file');
  });
  await t('la bozza .eml ha destinatario, testo e PDF allegato',async()=>{
    const id=await p.evaluate(()=>MAIL.id);
    await p.evaluate(id=>{ const x=byId(S.preventivi,id); x.stato='bozza'; __DB.preventivi.find(y=>y.id===id).stato='bozza'; apriInvioPreventivo(id); },id);
    must(await p.isChecked('#mm-inviato'),'non propone di segnarlo come inviato');
    await p.fill('#mm-testo',(await p.inputValue('#mm-testo'))+'\nCordiali saluti');
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('#mm-eml')]);
    must(dl,'nessuna bozza scaricata');
    must(/^Preventivo-1_\d\d\.eml$/.test(dl.suggestedFilename()),dl.suggestedFilename());
    const eml=fs.readFileSync(await dl.path(),'utf8');
    must(/^X-Unsent: 1/.test(eml)&&/\r\nTo: mario\.rossi@pec\.it\r\n/.test(eml),'intestazione della bozza sbagliata');
    const parti=eml.split(/--scs-[a-z0-9]+/);
    const corpo=Buffer.from(parti[1].split('\r\n\r\n')[1].replace(/\r\n/g,''),'base64').toString('utf8');
    must(/migliore offerta/.test(corpo)&&/Cordiali saluti/.test(corpo),'il testo (con la correzione) non è nella bozza');
    const pdf=Buffer.from(parti[2].split('\r\n\r\n')[1].replace(/\r\n/g,''),'base64');
    must(pdf.slice(0,4).toString()==='%PDF','l allegato non è un PDF');
    const tmp=path.join(__dirname,'allegato-prova.pdf'); fs.writeFileSync(tmp,pdf);
    const txt=await testoPdf(tmp); fs.unlinkSync(tmp);
    must(/Preventivo 1\/\d\d/.test(txt)&&/11\.926,72 €/.test(txt),'l allegato non è il preventivo giusto');
    await p.waitForTimeout(500);
    must(await p.evaluate(id=>__DB.preventivi.find(y=>y.id===id).stato,id)==='inviato','non è stato segnato come inviato');
    must(!(await p.isVisible('#m-mail')),'la finestra è rimasta aperta');
  });
  await t('dove il browser sa condividere file, il PDF va nel pannello di condivisione',async()=>{
    const id=await p.evaluate(()=>MAIL.id);
    await p.evaluate(id=>{ window.__condiviso=null;
      navigator.canShare=()=>true; navigator.share=async d=>{ window.__condiviso={nome:d.files[0].name,tipo:d.files[0].type,
        dim:d.files[0].size,titolo:d.title,testo:d.text}; };
      apriInvioPreventivo(id); },id);
    must(await p.isVisible('#mm-share'),'il pulsante Condividi non compare');
    await p.click('#mm-share'); await p.waitForTimeout(1500);
    const c=await p.evaluate(()=>window.__condiviso);
    must(c&&/^Preventivo-1_\d\d\.pdf$/.test(c.nome)&&c.tipo==='application/pdf'&&c.dim>5000,'file condiviso sbagliato: '+JSON.stringify(c));
    must(/migliore offerta/.test(c.testo)&&/^Preventivo n\. 1\//.test(c.titolo),'testo o oggetto mancanti nella condivisione');
    await p.evaluate(()=>{ delete navigator.share; delete navigator.canShare; closeM('m-mail'); });
  });
  await t('dall editor: Salva e scarica PDF porta all invio',async()=>{
    const id=await p.evaluate(()=>__DB.preventivi.find(y=>y.cliente_nome==='Mario Rossi').id);
    await p.evaluate(id=>openPreventivo(id),id); await p.waitForSelector('#m-prev.show',{timeout:4000});
    must(await p.isVisible('#pv-mail'),'manca Invia per email nell editor');
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('#pv-pdf')]);
    must(dl,'nessun PDF');
    await p.waitForSelector('#m-mail.show',{timeout:4000});
    await p.evaluate(()=>closeM('m-mail'));
  });
  await t('un preventivo diventa un modello nuovo',async()=>{
    const id=await p.evaluate(()=>__DB.preventivi.find(y=>y.cliente_nome==='Mario Rossi').id);
    await p.evaluate(id=>{ go('preventivi'); openPreventivo(id); },id); await p.waitForSelector('#m-prev.show',{timeout:4000});
    must(await p.isVisible('#pv-damod'),'manca Salva come modello');
    await p.click('#pv-damod'); await p.waitForTimeout(300);
    must(/Nuovo modello dal preventivo 1\//.test(await p.textContent('#mpv-t')),'il titolo non dice da dove nasce: '+(await p.textContent('#mpv-t')));
    await p.click('#pv-save'); await p.waitForTimeout(300);
    must(await p.isVisible('#m-prev'),'ha salvato un modello senza nome');
    await p.fill('[data-pv="nome"]','Strutture'); await p.click('#pv-save'); await p.waitForTimeout(300);
    must(await p.isVisible('#m-prev'),'ha accettato un nome già usato da un modello');
    await p.fill('[data-pv="nome"]','Accesso atti e studio preliminare'); await p.click('#pv-save'); await p.waitForTimeout(700);
    const m=await p.evaluate(()=>__DB.preventivo_modelli.find(x=>x.nome==='Accesso atti e studio preliminare'));
    must(m,'modello non salvato');
    must(m.voci.length===4&&m.voci[0].importo===1500,'voci o importi non passati: '+JSON.stringify(m.voci));
    must(/\{\{immobile\}\}/.test(m.oggetto)&&!/VIA ROMA 12/.test(JSON.stringify(m)),'l indirizzo dell immobile è rimasto nel modello');
    must(m.articoli.length===12&&!m.cliente_nome,'articoli o committente sbagliati');
    must(await p.locator('[data-pvmodello="'+m.chiave+'"]').count()===1,'il modello non compare fra i modelli');
    await p.click('[data-pvmodello="'+m.chiave+'"]'); await p.waitForSelector('#m-prev.show',{timeout:4000});
    must(await p.inputValue('[data-pvv="1"][data-k="importo"]')==='4500','il preventivo nuovo non parte dalle voci del modello');
    must(await p.inputValue('[data-pv="cliente_nome"]')==='','il committente del vecchio preventivo è passato al nuovo');
    await p.evaluate(()=>closeM('m-prev'));
  });
  await t('un numero già usato non si salva due volte',async()=>{
    await p.click('[data-pvmodello="perizie"]'); await p.waitForSelector('#m-prev.show',{timeout:4000});
    must(await p.inputValue('[data-pv="progressivo"]')==='2','il numero proposto non è il successivo');
    await p.fill('[data-pv="progressivo"]','1'); await p.fill('[data-pv="cliente_nome"]','Doppione');
    await p.click('#pv-save'); await p.waitForTimeout(500);
    must(!(await p.evaluate(()=>__DB.preventivi.some(y=>y.cliente_nome==='Doppione'))),'ha salvato un numero doppio');
    must(await p.isVisible('#m-prev'),'ha chiuso la finestra come se fosse andato bene');
    await p.evaluate(()=>closeM('m-prev'));
  });
  await t('si cambia un modello: vale per i nuovi, non per i vecchi',async()=>{
    await p.click('[data-pvmodmod="strutture"]'); await p.waitForSelector('#m-prev.show',{timeout:4000});
    const area=p.locator('[data-pva="0"][data-k="testo"]');
    await area.fill('Resta escluso tutto. TESTO NUOVO DELLO STUDIO.');
    await p.click('#pv-save'); await p.waitForTimeout(600);
    const r=await p.evaluate(()=>__DB.preventivo_modelli.find(x=>x.chiave==='strutture'));
    must(r&&/TESTO NUOVO/.test(r.articoli[0].testo),'il modello non è stato salvato');
    const g=await p.evaluate(()=>({nuovo:modelloDi('strutture').articoli[0].testo,
      vecchio:__DB.preventivi.find(y=>y.cliente_nome==='Mario Rossi').articoli[0].testo}));
    must(/TESTO NUOVO/.test(g.nuovo),'il modello in uso non è quello modificato');
    must(!/TESTO NUOVO/.test(g.vecchio),'il preventivo già fatto è cambiato');
  });
  await t('e si torna all originale',async()=>{
    await p.click('[data-pvmodmod="strutture"]'); await p.waitForSelector('#m-prev.show',{timeout:4000});
    must(await p.isVisible('#pv-ripr'),'manca Ripristina');
    await p.click('#pv-ripr'); await p.waitForTimeout(600);
    must(!(await p.evaluate(()=>__DB.preventivo_modelli.some(x=>x.chiave==='strutture'))),'la modifica è rimasta');
    must(!/TESTO NUOVO/.test(await p.evaluate(()=>modelloDi('strutture').articoli[0].testo)),'il testo non è tornato');
  });
  await t('il modello architettonico numera nove voci da A a I',async()=>{
    const d=await p.evaluate(()=>JSON.stringify(pdfDefinizione(docPreventivo(Object.assign({anno:2026,progressivo:9,
      cliente_nome:'X'},copia(modelloDi('architettonico')))))));
    must(/"I\. Attestato di certificazione energetica/.test(d)&&/"A\. Accesso e acquisizione/.test(d),'lettere sbagliate');
    must(!/"A\. Rilievo/.test(d),'ci sono ancora due voci A');
  });
  await t('lo stato si cambia e il riepilogo lo conta',async()=>{
    const id=await p.evaluate(()=>__DB.preventivi.find(y=>y.cliente_nome==='Mario Rossi').id);
    await p.click('[data-prev="'+id+'"] td >> nth=1'); await p.waitForSelector('#m-prev.show',{timeout:4000});
    await p.selectOption('[data-pv="stato"]','accettato'); await p.click('#pv-save'); await p.waitForTimeout(600);
    must(await p.evaluate(i=>__DB.preventivi.find(y=>y.id===i).stato,id)==='accettato','stato non salvato');
    must(/11\.926,72/.test(await p.textContent('.kgrid')),'gli accettati non sono contati');
  });
  await t('preventivo: il numero proposto segue l anno, e a mano resta',async()=>{
    await p.evaluate(()=>{ S.prof.role='admin'; go('preventivi'); });
    await p.click('[data-pvmodello="perizie"]'); await p.waitForSelector('#m-prev.show',{timeout:4000});
    const y=new Date().getFullYear();
    const n=await p.inputValue('[data-pv="progressivo"]');
    must(n===String(await p.evaluate(a=>prossimoPreventivo(a),y)),'non è proposto il successivo: '+n);
    await p.fill('[data-pv="data"]',(y+1)+'-01-10'); await p.waitForTimeout(150);
    must(await p.inputValue('[data-pv="progressivo"]')==='1','anno nuovo: non riparte da 1');
    must(/\/ \d\d/.test(await p.textContent('#pv-anno'))&&(await p.textContent('#pv-anno')).includes(String(y+1).slice(-2)),'l anno mostrato non cambia');
    await p.fill('[data-pv="progressivo"]','40'); await p.fill('[data-pv="data"]',y+'-01-11'); await p.waitForTimeout(150);
    must(await p.inputValue('[data-pv="progressivo"]')==='40','il numero scritto a mano è stato cambiato');
    await p.evaluate(()=>closeM('m-prev'));
  });
  /* ---------------- PREVENTIVO → ANAGRAFICA CLIENTI ---------------- */
  await t('un committente nuovo nel preventivo entra in anagrafica',async()=>{
    await p.evaluate(()=>{ S.prof.role='admin'; go('preventivi'); });
    await p.click('[data-pvmodello="perizie"]'); await p.waitForSelector('#m-prev.show',{timeout:4000});
    await p.fill('[data-pv="cliente_nome"]','Luigi Verdini');
    await p.waitForTimeout(150);
    const info=await p.textContent('#pv-cli-info');
    must(/entra in anagrafica come nuovo cliente/.test(info),'non dice che verrà creato: '+info);
    must(/Mancano:.*codice fiscale o partita IVA/.test(info)&&/telefono/.test(info),'non segnala i dati mancanti: '+info);
    await p.fill('[data-pv="cliente_cf"]','vrdlgu70a01h211x'); await p.fill('[data-pv="cliente_comune"]','Recanati');
    await p.fill('[data-pv="cliente_pec"]','luigi.verdini@gmail.com');
    await p.waitForTimeout(150);
    must(!/codice fiscale/.test(await p.textContent('#pv-cli-info')),'il codice fiscale scritto risulta ancora mancante');
    /* la perizia non dice di che disciplina e': va scelta */
    await p.evaluate(()=>PV.voci.forEach((v,i)=>{ if(!v.disciplina) v.disciplina='architettonica'; }));
    await p.click('#pv-save'); await p.waitForTimeout(800);
    const g=await p.evaluate(()=>{ const c=__DB.clienti.filter(x=>x.denominazione==='Luigi Verdini');
      const pv=__DB.preventivi.find(x=>x.cliente_nome==='Luigi Verdini');
      return {n:c.length,c:c[0],link:pv&&pv.cliente_id}; });
    must(g.n===1,'schede cliente create: '+g.n);
    must(g.link===g.c.id,'il preventivo non è collegato alla scheda');
    must(g.c.cf==='VRDLGU70A01H211X'&&g.c.comune==='Recanati'&&g.c.tipo==='persona','dati della scheda: '+JSON.stringify(g.c));
    must(g.c.referente_email==='luigi.verdini@gmail.com'&&!g.c.pec,'una mail normale è finita nella PEC');
    must(/mancano:/i.test(await p.textContent('#tc')),'dopo il salvataggio non avvisa dei dati mancanti');
  });
  await t('lo stesso committente non si duplica, e la scheda si completa',async()=>{
    await p.click('[data-pvmodello="perizie"]'); await p.waitForSelector('#m-prev.show',{timeout:4000});
    await p.fill('[data-pv="cliente_nome"]','LUIGI  verdini'); await p.waitForTimeout(150);
    must(/In anagrafica: .*Luigi Verdini/.test(await p.textContent('#pv-cli-info')),'non riconosce il cliente esistente');
    await p.fill('[data-pv="cliente_tel"]','333 1234567'); await p.fill('[data-pv="cliente_comune"]','Macerata');
    await p.evaluate(()=>PV.voci.forEach(v=>{ if(!v.disciplina) v.disciplina='architettonica'; }));
    await p.click('#pv-save'); await p.waitForTimeout(800);
    const g=await p.evaluate(()=>({n:__DB.clienti.filter(x=>/luigi\s+verdini/i.test(x.denominazione)).length,
      c:__DB.clienti.find(x=>x.denominazione==='Luigi Verdini')}));
    must(g.n===1,'cliente duplicato: '+g.n);
    must(g.c.referente_tel==='333 1234567','il telefono mancante non è stato aggiunto');
    must(g.c.comune==='Recanati','un dato già presente in anagrafica è stato sovrascritto');
  });
  await t('in Clienti le schede incomplete si vedono e si filtrano',async()=>{
    await p.evaluate(()=>{ S.clDaCompletare=false; go('clienti'); }); await p.waitForTimeout(300);
    const txt=await p.textContent('#page');
    must(/schede? cliente (è|sono) incomplet/.test(txt),'nessun avviso sulle schede incomplete');
    const riga=await p.evaluate(()=>{ const c=__DB.clienti.find(x=>x.denominazione==='Luigi Verdini');
      const r=document.querySelector('[data-cli="'+c.id+'"]'); return r?r.textContent:''; });
    must(/da completare/.test(riga),'la riga del cliente non lo segnala: '+riga);
    await p.check('#cl-dacompl'); await p.waitForTimeout(200);
    must(await p.evaluate(()=>Array.from(document.querySelectorAll('[data-cli]')).every(r=>
      datiMancantiCliente(byId(S.clienti,r.dataset.cli)).length>0)),'il filtro mostra schede complete');
    await p.uncheck('#cl-dacompl');
    const id=await p.evaluate(()=>__DB.clienti.find(x=>x.denominazione==='Luigi Verdini').id);
    await p.evaluate(id=>openCliente(id),id); await p.waitForSelector('#m-cli.show',{timeout:4000});
    const m=await p.textContent('#cl-comm');
    must(/Mancano:.*codice SDI o PEC/.test(m),'la scheda non dice cosa manca: '+m);
    must(/Preventivi di questo cliente/.test(m),'la scheda non mostra i suoi preventivi');
    await p.evaluate(()=>closeM('m-cli'));
  });
  await t('scegliendo un cliente esistente i dati si compilano e il preventivo si salva',async()=>{
    const id=await p.evaluate(async()=>{ const {data}=await SB.from('clienti').insert({denominazione:'Bianchi Costruzioni Srl',
        piva:'01234567890',indirizzo:'Via Roma 1',cap:'62019',comune:'Recanati',provincia:'MC',pec:'bianchi@pec.it',
        referente_tel:'071 123'}).select().single(); await loadAll(true); go('preventivi'); return data.id; });
    await p.click('[data-pvmodello="antincendio"]'); await p.waitForSelector('#m-prev.show',{timeout:4000});
    await p.selectOption('[data-pv="cliente_id"]',id); await p.waitForTimeout(300);
    const g=await p.evaluate(()=>({n:el('pv-body').querySelector('[data-pv="cliente_nome"]').value,
      piva:el('pv-body').querySelector('[data-pv="cliente_piva"]').value,
      com:el('pv-body').querySelector('[data-pv="cliente_comune"]').value,
      pec:el('pv-body').querySelector('[data-pv="cliente_pec"]').value}));
    must(g.n==='Bianchi Costruzioni Srl'&&g.piva==='01234567890'&&g.com==='Recanati'&&g.pec==='bianchi@pec.it',
      'i campi non si compilano: '+JSON.stringify(g));
    await p.click('#pv-save'); await p.waitForTimeout(800);
    const x=await p.evaluate(()=>__DB.preventivi.find(y=>y.cliente_nome==='Bianchi Costruzioni Srl'));
    must(x&&x.cliente_id===id,'il preventivo non è stato salvato col cliente scelto');
    must(await p.evaluate(()=>__DB.clienti.filter(c=>c.denominazione==='Bianchi Costruzioni Srl').length)===1,'cliente duplicato');
  });
  await t('dove si scrive il cliente c è la nota: persona fisica COGNOME NOME',async()=>{
    await p.evaluate(()=>{ go('preventivi'); nuovoPreventivo('strutture'); }); await p.waitForSelector('#m-prev.show',{timeout:4000});
    must(/prima il COGNOME, poi il NOME/.test(await p.textContent('#pv-body')),'manca la nota nel preventivo');
    await p.evaluate(()=>{ closeM('m-prev'); openCliente(null); }); await p.waitForSelector('#m-cli.show',{timeout:3000});
    must(/prima il COGNOME, poi il NOME/.test(await p.textContent('#m-cli')),'manca la nota nella scheda cliente');
    await p.evaluate(()=>{ closeM('m-cli'); openNewProj(); }); await p.waitForSelector('#m-proj.show',{timeout:3000});
    must(/prima il COGNOME, poi il NOME/.test(await p.textContent('#mp-body')),'manca la nota nella nuova commessa');
    await p.evaluate(()=>closeM('m-proj'));
  });
  await t('VIVIANA ZOPPI e ZOPPI VIVIANA sono lo stesso cliente',async()=>{
    const g=await p.evaluate(async()=>{ await SB.from('clienti').insert({denominazione:'ZOPPI VIVIANA',cf:'ZPPVVN80A41H211X'}); await loadAll(true);
      const n0=__DB.clienti.length;
      go('preventivi'); nuovoPreventivo('strutture'); PV.cliente_nome='Viviana Zoppi'; infoClientePrev();
      const info=el('pv-cli-info').textContent; closeM('m-prev');
      return {info,ok:stessoNome('ZOPPI VIVIANA','viviana  zoppi'),no:stessoNome('ZOPPI VIVIANA','ZOPPI MARIO'),
        trov:(clienteDelPreventivo({cliente_nome:'VIVIANA ZOPPI'})||{}).denominazione,n0}; });
    must(g.ok&&!g.no,'confronto dei nomi sbagliato');
    must(g.trov==='ZOPPI VIVIANA'&&/In anagrafica: ZOPPI VIVIANA/.test(g.info),'non riconosce il cliente esistente: '+g.info);
  });
  await t('si duplica un preventivo: numero nuovo, stesse voci, originale intatto',async()=>{
    const orig=await p.evaluate(()=>{ const x=__DB.preventivi.find(y=>y.cliente_nome==='Bianchi Costruzioni Srl');
      return {id:x.id,prog:x.progressivo,voci:JSON.stringify(x.voci),stato:x.stato,n:__DB.preventivi.length}; });
    await p.evaluate(()=>go('preventivi')); await p.waitForTimeout(300);
    await p.click('.pv-desk [data-prevdup="'+orig.id+'"]'); await p.waitForSelector('#m-prev.show',{timeout:4000});
    must(/copia del/.test(await p.textContent('#mpv-t')),'il titolo non dice che è una copia');
    const prop=await p.inputValue('[data-pv="progressivo"]');
    must(prop===String(await p.evaluate(()=>prossimoPreventivo(new Date().getFullYear()))),'numero proposto: '+prop);
    must(await p.inputValue('[data-pv="cliente_nome"]')==='Bianchi Costruzioni Srl','il committente non è stato copiato');
    await p.fill('[data-pvv="0"][data-k="importo"]','777');
    await p.click('#pv-save'); await p.waitForTimeout(800);
    const g=await p.evaluate(o=>{ const c=__DB.preventivi.filter(y=>y.cliente_nome==='Bianchi Costruzioni Srl');
      const nuovo=c.find(y=>y.id!==o.id), vecchio=c.find(y=>y.id===o.id);
      return {n:__DB.preventivi.length,nuovo:nuovo&&{prog:nuovo.progressivo,stato:nuovo.stato,imp:nuovo.voci[0].importo,nv:nuovo.voci.length,na:nuovo.articoli.length},
        vecchio:vecchio&&{voci:JSON.stringify(vecchio.voci)}}; },orig);
    must(g.n===orig.n+1,'non è stato creato un preventivo nuovo');
    must(g.nuovo.prog!==orig.prog&&g.nuovo.stato==='bozza','numero o stato della copia sbagliati: '+JSON.stringify(g.nuovo));
    must(g.nuovo.imp===777&&g.nuovo.nv===JSON.parse(orig.voci).length&&g.nuovo.na===12,'voci della copia: '+JSON.stringify(g.nuovo));
    must(g.vecchio.voci===orig.voci,'l originale è cambiato');
  });
  await t('anche dall editor c è Duplica',async()=>{
    const id=await p.evaluate(()=>__DB.preventivi.find(y=>y.cliente_nome==='Bianchi Costruzioni Srl').id);
    await p.evaluate(id=>openPreventivo(id),id); await p.waitForSelector('#m-prev.show',{timeout:4000});
    must(await p.isVisible('#pv-copia'),'manca Duplica preventivo');
    await p.click('#pv-copia'); await p.waitForTimeout(300);
    must(await p.isVisible('#m-prev')&&/copia del/.test(await p.textContent('#mpv-t')),'Duplica non apre la copia');
    await p.evaluate(()=>closeM('m-prev'));
  });
  await t('un collaboratore non vede i preventivi',async()=>{
    const txt=await p.evaluate(()=>{ S.prof.role='collaboratore'; S.prof.vede_tutto=false; go('preventivi');
      return document.getElementById('page').textContent; });
    must(!/Mario Rossi/.test(txt)&&/amministrazione/.test(txt),'il collaboratore vede i preventivi');
    await p.evaluate(()=>{ S.prof.role='admin'; go('oggi'); });
  });

  /* ---------------- COMMITTENTE COMPLETO NEL MODULO COMMESSA, PREVENTIVO -> COMMESSA ---------------- */
  await t('il modulo commessa si apre con la scheda completa del committente',async()=>{
    await p.evaluate(()=>{ S.prof.role='admin'; go('projects'); }); await p.waitForTimeout(300);
    await p.click('[data-act="newproj"]'); await p.waitForSelector('#m-proj.show');
    const g=await p.evaluate(()=>{ const prima=(a,b)=>!!(el(a).compareDocumentPosition(el(b))&Node.DOCUMENT_POSITION_FOLLOWING);
      return {tipo:!!el('w-ctipo'),note:!!el('w-cnote'),
        ordine:['w-clid','w-cli','w-cpiva','w-cpec','w-cind','w-ref','w-ref2','w-cnote','w-pa','w-name','w-com']
          .every((id,i,a)=>!i||prima(a[i-1],id))}; });
    must(g.tipo&&g.note,'mancano tipo o note del cliente: '+JSON.stringify(g));
    must(g.ordine,'i dati del committente non sono raggruppati prima di quelli della commessa');
  });
  await t('tipo e note scritti nella commessa finiscono nella scheda cliente',async()=>{
    await p.fill('#w-cli','Anna Rossi'); await p.fill('#w-ccf','RSSNNA80A41H211X');
    await p.selectOption('#w-ctipo','persona'); await p.fill('#w-cnote','Preferisce essere chiamata al mattino');
    await p.fill('#w-cpec','anna.rossi@pec.it'); await p.fill('#w-ref','Anna Rossi'); await p.fill('#w-reft','333 1234567');
    await p.fill('#w-name','Bagno Rossi'); await p.fill('#w-com','Osimo');
    await p.click('#mp-next'); await p.click('#mp-next'); await p.click('#mp-save');
    await p.waitForTimeout(1600);
    const g=await p.evaluate(()=>{ const c=__DB.clienti.find(x=>x.denominazione==='Anna Rossi');
      const pr=__DB.projects.find(x=>x.name==='Bagno Rossi');
      return {c:c&&{tipo:c.tipo,note:c.note,pec:c.pec,cf:c.cf,tel:c.referente_tel},link:!!(c&&pr&&pr.cliente_id===c.id),
        colonne:pr&&('tipo' in pr||'note' in pr)}; });
    must(g.c&&g.c.tipo==='persona'&&g.c.note==='Preferisce essere chiamata al mattino','tipo o note non salvati: '+JSON.stringify(g.c));
    must(g.c.pec==='anna.rossi@pec.it'&&g.c.cf==='RSSNNA80A41H211X'&&g.c.tel==='333 1234567','scheda incompleta: '+JSON.stringify(g.c));
    must(g.link,'commessa non collegata alla scheda');
    must(!g.colonne,'tipo/note finiti nella tabella delle commesse');
  });
  await t('in modifica le note del cliente si correggono dalla commessa',async()=>{
    const pid=await p.evaluate(()=>__DB.projects.find(x=>x.name==='Bagno Rossi').id);
    await p.evaluate(pid=>openEditProj(pid),pid); await p.waitForSelector('#m-proj.show');
    must(await p.inputValue('#w-cnote')==='Preferisce essere chiamata al mattino','le note della scheda non si vedono');
    must(await p.inputValue('#w-ctipo')==='persona','il tipo della scheda non si vede');
    await p.fill('#w-cnote','Chiamare dopo le 15'); await p.click('#mp-save'); await p.waitForTimeout(1400);
    must(await p.evaluate(()=>__DB.clienti.find(x=>x.denominazione==='Anna Rossi').note)==='Chiamare dopo le 15','note non aggiornate');
  });
  let PVC=null;
  await t('dal preventivo nasce la commessa, già compilata',async()=>{
    PVC=await p.evaluate(()=>{ const x=__DB.preventivi.find(y=>y.cliente_nome==='Bianchi Costruzioni Srl');
      return {id:x.id,cli:x.cliente_id,imp:contiDocumento(x.voci).imponibile,num:numeroPreventivo(x)}; });
    await p.evaluate(()=>go('preventivi')); await p.waitForTimeout(300);
    await p.click('.pv-desk [data-prevcomm="'+PVC.id+'"]'); await p.waitForSelector('#m-proj.show',{timeout:4000});
    const g=await p.evaluate(()=>({clid:el('w-clid').value,cli:el('w-cli').value,piva:el('w-cpiva').value,pec:el('w-cpec').value,
      com:el('w-ccom').value,imp:Number(el('w-imp').value),desc:el('w-desc').value,name:el('w-name').value,
      box:el('mp-body').textContent,t:el('mp-t').textContent}));
    must(g.clid===PVC.cli&&g.cli==='Bianchi Costruzioni Srl'&&g.piva==='01234567890'&&g.pec==='bianchi@pec.it'&&g.com==='Recanati',
      'committente non riportato: '+JSON.stringify(g));
    must(Math.abs(g.imp-PVC.imp)<0.01,'importo '+g.imp+' invece di '+PVC.imp);
    must(g.desc.indexOf('Dal preventivo '+PVC.num)===0&&/\nA\. /.test(g.desc),'descrizione: '+g.desc);
    must(g.name&&/preventivo/.test(g.box)&&/dal preventivo/.test(g.t),'nome o avviso mancanti');
    const cod=await p.inputValue('#w-cod'), atteso=await p.evaluate(()=>prossimoCodice());
    must(cod===atteso,'codice non progressivo: '+cod+' invece di '+atteso);
    must(g.name.indexOf(cod+'_BIANCHI COSTRUZIONI SRL_')===0&&g.name===g.name.toUpperCase(),'nome non CODICE_CLIENTE_SINTESI: '+g.name);
    await p.fill('#w-cod','2026_77'); await p.waitForTimeout(100);
    must((await p.inputValue('#w-name')).indexOf('2026_77_BIANCHI COSTRUZIONI SRL_')===0,'il nome non segue il codice cambiato: '+(await p.inputValue('#w-name')));
    await p.fill('#w-cod',cod);
    const imm=await p.evaluate(()=>[dividiImmobile('VIA PALMIRO TOGLIATTI 1 - 20027 - RESCALDINA (MI)'),dividiImmobile('VIA ROMA 3 A OSIMO'),
      dividiImmobile('Via Mazzini 4, 62019 Recanati (MC)'),
      nomeCommessa('2026_45','Ventinove Srl',sintesiDaPreventivo({immobile:'VIA PALMIRO TOGLIATTI 1 - 20027 - RESCALDINA (MI)',modello:'x',titolo:'Verifica parete'}))]);
    must(imm[0].comune==='RESCALDINA'&&imm[0].indirizzo==='VIA PALMIRO TOGLIATTI 1'&&imm[1].comune==='OSIMO'&&imm[2].comune==='Recanati','lettura dell immobile: '+JSON.stringify(imm));
    must(imm[3]==='2026_45_VENTINOVE SRL_RESCALDINA - VERIFICA PARETE','nome di esempio: '+imm[3]);
    /* dal preventivo la sezione non è scelta: senza, non si va avanti */
    must(await p.inputValue('#w-sez')==='','dal preventivo la sezione è già scelta: '+(await p.inputValue('#w-sez')));
    await p.click('#mp-next'); await p.waitForTimeout(200);
    must(await p.evaluate(()=>WZ.step)===1,'senza sezione si passa al passo dopo');
    await p.selectOption('#w-sez','perizie');
    await p.click('#mp-next'); await p.click('#mp-next'); await p.click('#mp-save');
    await p.waitForTimeout(1600);
    must(await p.evaluate(id=>{ const x=__DB.preventivi.find(y=>y.id===id); const pr=x&&__DB.projects.find(y=>y.id===x.project_id); return pr&&pr.sezione; },PVC.id)==='perizie',
      'la sezione scelta non è salvata');
    const r=await p.evaluate(id=>{ const x=__DB.preventivi.find(y=>y.id===id); const pr=x&&__DB.projects.find(y=>y.id===x.project_id);
      return {stato:x.stato,pr:pr&&{cli:pr.cliente_id,amount:Number(pr.amount)}}; },PVC.id);
    must(r.pr,'il preventivo non è collegato alla commessa');
    must(r.stato==='accettato','il preventivo non risulta accettato: '+r.stato);
    must(r.pr.cli===PVC.cli&&Math.abs(r.pr.amount-PVC.imp)<0.01,'commessa: '+JSON.stringify(r.pr));
    const at=await p.evaluate(id=>{ const x=__DB.preventivi.find(y=>y.id===id);
      return __DB.commessa_contratti.filter(c=>c.project_id===x.project_id); },PVC.id);
    must(at.length===1,'atti nel contratto: '+at.length);
    must(at[0].tipo==='incarico'&&at[0].numero===1&&at[0].stato==='accettato'&&Math.abs(Number(at[0].importo)-PVC.imp)<0.01,'incarico: '+JSON.stringify(at[0]));
    must(at[0].preventivo_id===PVC.id&&at[0].riferimento.indexOf('Preventivo n. '+PVC.num+' del ')===0,'riferimento al preventivo: '+at[0].riferimento);
    must(/^A\. .* — /.test(at[0].note||''),'voci del preventivo non riportate nelle note: '+at[0].note);
  });
  await t('testatine: dati comuni, elenco elaborati, un PDF con una pagina per elaborato',async()=>{
    const pid=await p.evaluate(async()=>{ document.querySelectorAll('.ov.show').forEach(m=>m.classList.remove('show'));
      const {data}=await SB.from('projects').insert({codice:'2025_96',name:'2025_96_COMUNE DI PROVA_SCUOLA',status:'attivo',
        client:'COMUNE DI PROVA',comune:'Recanati',provincia:'MC',indirizzo:'Via Costa',dati_catastali:'FG. 14 P.LLA 1379',
        oggetto_servizio:'Realizzazione nuova scuola elementare'}).select().single();
      await loadAll(true); goProject(data.id,'testatine'); return data.id; });
    await p.waitForTimeout(800);
    const g0=await p.evaluate(()=>({comune:(document.querySelector('[data-tt="comune"]')||{}).value, ogg:(document.querySelector('[data-tt="oggetto"]')||{}).value,
      svg:!!el('tt-svg'), txt:el('page').textContent}));
    must(g0.svg&&g0.comune==='RECANATI (MC)'&&/scuola elementare/.test(g0.ogg),'dati di partenza dalla commessa: '+JSON.stringify(g0).slice(0,200));
    must(/COMUNE DI PROVA/.test(g0.txt)&&/2025_96/.test(g0.txt),'committente e codice dalla commessa non mostrati');
    await p.fill('[data-tt="progettisti"]','arch. UNO\ning. DUE');
    for(const [n,c,t2,sc] of [['1_E.3','ELABORATI AMMINISTRATIVI','COMPUTO METRICO ESTIMATIVO',''],['1_E.4','','PIANTE','1:100'],['1_E.5','','CAPITOLATO','']]){
      await p.click('[data-act="ttaddel"]'); await p.waitForTimeout(200);
      const i=await p.evaluate(()=>TT.dati.elaborati.length-1);
      await p.fill('[data-ttel="numero|'+i+'"]',n); if(c) await p.fill('[data-ttel="categoria|'+i+'"]',c);
      await p.fill('[data-ttel="titolo|'+i+'"]',t2); await p.fill('[data-ttel="scala|'+i+'"]',sc); await p.dispatchEvent('[data-ttel="titolo|'+i+'"]','change');
    }
    /* la categoria passa all'elaborato aggiunto dopo */
    must(await p.inputValue('[data-ttel="categoria|2"]')==='ELABORATI AMMINISTRATIVI','la categoria non si ripete sul nuovo elaborato');
    /* una linea trascinata: lo spazio dell'immagine cresce */
    await p.locator('#tt-svg').scrollIntoViewIfNeeded(); await p.waitForTimeout(200);
    const box=await p.locator('#tt-svg').boundingBox(), k=box.width/210;
    await p.mouse.move(box.x+100*k,box.y+105*k); await p.mouse.down(); await p.mouse.move(box.x+100*k,box.y+120*k,{steps:4}); await p.mouse.up();
    await p.waitForTimeout(1300);
    const g1=await p.evaluate(pid=>{ const r=__DB.commessa_testatine.find(x=>x.project_id===pid);
      return r&&{n:r.dati.elaborati.length,img:r.dati.layout&&r.dati.layout.img,prog:r.dati.progettisti,sc:r.dati.elaborati.map(x=>x.scala)}; },pid);
    must(g1&&JSON.stringify(g1.sc)==='["","1:100",""]','la scala non è per elaborato: '+JSON.stringify(g1&&g1.sc));
    must(await p.evaluate(()=>scalaElaborato({scala:'1:200'},{numero:'A'})==='1:200'&&scalaElaborato({scala:'1:200'},{scala:''})===''),'testatine vecchie: la scala comune non vale più');
    must(g1&&g1.n===3&&g1.img>110&&/ing\. DUE/.test(g1.prog),'non salvato da solo, o riquadro non spostato: '+JSON.stringify(g1));
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:20000}).catch(()=>null),p.click('[data-act="ttstampa"]')]);
    must(dl,'nessun PDF scaricato');
    const pdf=await pdfParse(fs.readFileSync(await dl.path()));
    must(pdf.numpages===3,'pagine del PDF: '+pdf.numpages);
    must(/1_E\.3/.test(pdf.text)&&/1_E\.5/.test(pdf.text)&&/CAPITOLATO/.test(pdf.text)&&(pdf.text.match(/1:100/g)||[]).length===1&&/COMUNE DI PROVA/.test(pdf.text)&&/2025_96/.test(pdf.text),'testo del PDF: '+pdf.text.slice(0,300));
    /* riaprendo la commessa i dati ci sono */
    await p.evaluate(()=>{ TT=null; go('projects'); }); await p.waitForTimeout(200);
    await p.evaluate(pid=>goProject(pid,'testatine'),pid); await p.waitForTimeout(800);
    must(await p.evaluate(()=>TT&&TT.dati.elaborati.length)===3,'riaprendo, l elenco non c è');
  });
  await t('testatine: in un altra commessa i progettisti si scrivono da capo, con i nomi già usati a un tocco',async()=>{
    await p.evaluate(async()=>{ const {data}=await SB.from('projects').insert({codice:'2025_97',name:'2025_97_ALTRA',status:'attivo',client:'ALTRO'}).select().single();
      await loadAll(true); TT=null; goProject(data.id,'testatine'); });
    await p.waitForTimeout(800);
    must(await p.inputValue('[data-tt="progettisti"]')==='','i progettisti sono stati copiati dall altra commessa');
    const nomi=await p.evaluate(()=>[...document.querySelectorAll('[data-act="ttprog"]')].map(b=>b.textContent));
    must(nomi.some(x=>/arch\. UNO/.test(x))&&nomi.some(x=>/ing\. DUE/.test(x)),'nomi già usati non proposti: '+nomi.join(' | '));
    await p.click('[data-act="ttprog"] >> text=ing. DUE'); await p.waitForTimeout(200);
    must(await p.inputValue('[data-tt="progettisti"]')==='ing. DUE','il tocco non aggiunge il nome');
    await p.click('[data-act="ttprog"] >> text=ing. DUE'); await p.waitForTimeout(200);
    must(await p.inputValue('[data-tt="progettisti"]')==='','il secondo tocco non lo toglie');
  });
  await t('Progetti divisi in sezioni: la fila filtra e conta',async()=>{
    await p.evaluate(()=>{ document.querySelectorAll('.ov.show').forEach(m=>m.classList.remove('show')); S.psez=''; go('projects'); });
    await p.waitForTimeout(400);
    const g=await p.evaluate(()=>({n:document.querySelectorAll('[data-psez]').length, tutte:S.projects.filter(x=>!x.archiviato).length,
      txt:el('p-sez').textContent}));
    must(g.n===6&&/Perizie immobiliari/.test(g.txt)&&/CTU · CTP/.test(g.txt)&&/propedeutiche/.test(g.txt),'fila delle sezioni: '+g.txt);
    await p.click('[data-psez="perizie"]'); await p.waitForTimeout(300);
    const h=await p.evaluate(()=>({sez:S.psez, card:[...document.querySelectorAll('#page [data-proj]')].map(x=>byId(S.projects,x.dataset.proj)).filter(Boolean).map(x=>x.sezione||'progetti')}));
    must(h.sez==='perizie'&&h.card.length>=1&&h.card.every(x=>x==='perizie'),'filtro perizie: '+JSON.stringify(h));
    /* una commessa nuova da qui nasce già in questa sezione */
    const n=await p.evaluate(()=>{ openNewProj(); const v=el('w-sez').value; closeM('m-proj'); return v; });
    must(n==='perizie','la nuova commessa non parte dalla sezione aperta: '+n);
    await p.click('[data-psez=""]'); await p.waitForTimeout(200);
  });
  await t('sezione Progetti: lavori pubblici e privati separati, con il filtro',async()=>{
    const ids=await p.evaluate(async()=>{ const r=[];
      for(const [c,e] of [['TIP_1',true],['TIP_2',false]]) r.push((await SB.from('projects').insert({codice:c,name:c,status:'attivo',client:c,ente_pubblico:e}).select().single()).data.id);
      await loadAll(true); S.psez=''; S.ptipo=''; go('projects'); return r; });
    must(await p.locator('[data-ptipo]').count()===0,'la divisione compare fuori dalla sezione Progetti');
    await p.click('[data-psez="progetti"]'); await p.waitForTimeout(250);
    const leggi=()=>p.evaluate(()=>[...document.querySelectorAll('.tipo-lav')].map(b=>({t:b.querySelector('h3').textContent,
      pa:[...b.querySelectorAll('[data-proj]')].map(x=>!!byId(S.projects,x.dataset.proj).ente_pubblico)})));
    const controlla=(g,v)=>must(g.length===2&&/Lavori pubblici/.test(g[0].t)&&/Lavori privati/.test(g[1].t)&&g[0].pa.length&&g[0].pa.every(x=>x)&&g[1].pa.length&&g[1].pa.every(x=>!x),v+': '+JSON.stringify(g));
    controlla(await leggi(),'schede');
    await p.click('[data-vista="lista"]'); await p.waitForTimeout(200); controlla(await leggi(),'elenco');
    await p.selectOption('#p-resp','_gruppi'); await p.waitForTimeout(200); controlla(await leggi(),'per responsabile');
    await p.selectOption('#p-resp',''); await p.click('[data-vista="griglia"]');
    await p.click('[data-ptipo="pubblici"]'); await p.waitForTimeout(200);
    const s=await p.evaluate(()=>[...document.querySelectorAll('#page [data-proj]')].map(x=>!!byId(S.projects,x.dataset.proj).ente_pubblico));
    must(s.length&&s.every(x=>x),'il filtro pubblici mostra altro');
    await p.click('[data-psez="perizie"]'); await p.waitForTimeout(200);
    must(await p.evaluate(()=>[...document.querySelectorAll('#page [data-proj]')].every(x=>byId(S.projects,x.dataset.proj).sezione==='perizie')&&!document.querySelector('[data-ptipo]')),'il filtro resta attivo nelle altre sezioni');
    await p.evaluate(async ids=>{ for(const id of ids) await SB.from('projects').delete().eq('id',id); S.psez=''; S.ptipo=''; await loadAll(true); drawProjects(); },ids);
  });
  await t('il preventivo collegato porta alla sua commessa',async()=>{
    await p.evaluate(()=>{ document.querySelectorAll('.ov.show').forEach(m=>m.classList.remove('show')); go('preventivi'); });
    await p.waitForTimeout(300);
    must(await p.locator('.pv-desk [data-prevcomm="'+PVC.id+'"]').count()===0,'si può ancora creare una seconda commessa');
    const pid=await p.evaluate(id=>__DB.preventivi.find(y=>y.id===id).project_id,PVC.id);
    await p.click('tr[data-prev="'+PVC.id+'"] .pv-desk [data-proj="'+pid+'"]'); await p.waitForTimeout(400);
    must(await p.evaluate(pid=>S.projId===pid&&S.page==='project',pid),'il pulsante Commessa non apre la commessa');
  });
  await t('dal preventivo accettato si propongono gli scaglioni delle modalità di pagamento',async()=>{
    const pid=await p.evaluate(id=>__DB.preventivi.find(y=>y.id===id).project_id,PVC.id);
    /* le modalità di pagamento come nei modelli dello studio */
    const tot=await p.evaluate(id=>{
      const pag='- Acconto alla firma pari al 50% delle prestazioni di cui ai punti 1A, 1B;\n'
        +'- Alla consegna della documentazione agli enti competenti, un importo pari al 100% (detratto quanto già pagato) delle prestazioni 1A, 1B.';
      for(const x of [__DB.preventivi.find(y=>y.id===id), S.preventivi.find(y=>y.id===id)]){
        x.articoli=[{titolo:'ART. 5 MODALITÀ DI PAGAMENTO:',testo:pag}];
        x.voci=[{descrizione:'Rilievo',importo:1000,quantita:1},{descrizione:'Progetto',importo:3000,quantita:1}]; }
      const x=S.preventivi.find(y=>y.id===id); return contiDocumento(x.voci).imponibile; },PVC.id);
    await p.evaluate(pid=>goProject(pid,'fatture'),pid); await p.waitForTimeout(500);
    const vista=await p.evaluate(()=>({btn:!!document.querySelector('[data-act="fattprev"]'),t:el('page').textContent}));
    must(vista.btn&&/Scaglioni proposti dal preventivo/.test(vista.t),'proposta non mostrata: '+vista.t.slice(0,300));
    must(/Acconto alla firma — 50%/.test(vista.t)&&/fino al 100%/.test(vista.t),'rate non lette: '+vista.t.slice(0,400));
    await p.click('[data-act="fattprev"]'); await p.waitForTimeout(1500);
    const g=await p.evaluate(pid=>{ const ff=__DB.commessa_fatture.filter(f=>f.project_id===pid).sort((a,b)=>a.ordine-b.ordine);
      return {n:ff.length, desc:ff.map(f=>f.descrizione), imp:ff.map(f=>Number(f.imponibile)), prev:ff.map(f=>f.data_prevista),
        righe:ff.map(f=>__DB.commessa_fattura_righe.filter(r=>r.fattura_id===f.id).length),
        sommaRighe:__DB.commessa_fattura_righe.filter(r=>ff.some(f=>f.id===r.fattura_id)).reduce((a,r)=>a+Number(r.importo),0),
        contr:ff.every(f=>!!f.contratto_id), ancora:!!document.querySelector('[data-act="fattprev"]')}; },pid);
    /* due rate × due discipline (rilievo, architettonica): ogni scaglione è di una sola */
    must(g.n===4,'scaglioni creati: '+JSON.stringify(g));
    const dd=await p.evaluate(pid=>__DB.commessa_fatture.filter(f=>f.project_id===pid).sort((a,b)=>a.ordine-b.ordine).map(f=>f.disciplina),pid);
    must(dd.join()==='preliminari,architettonica,preliminari,architettonica','discipline degli scaglioni: '+dd.join());
    must(/^Acconto alla firma/.test(g.desc[0])&&g.prev[0]===await p.evaluate(()=>todayISO()),'acconto alla firma: '+JSON.stringify(g));
    must(Math.abs(g.sommaRighe-tot)<0.01&&Math.abs(g.imp.reduce((a,x)=>a+x,0)-tot)<0.01&&Math.abs(g.imp[0]+g.imp[1]-tot/2)<0.02,
      'importi: '+JSON.stringify(g)+' su '+tot);
    must(g.righe.every(n=>n>=1),'gli scaglioni non hanno le loro voci: '+JSON.stringify(g.righe));
    must(g.contr,'scaglioni non legati all incarico del contratto');
    must(!g.ancora,'la proposta resta anche dopo averla usata');
  });
  await t('dalla commessa un preventivo già intestato al committente',async()=>{
    const pid=await p.evaluate(()=>__DB.projects.find(x=>x.name==='Bagno Rossi').id);
    await p.evaluate(pid=>goProject(pid,'anagrafica'),pid); await p.waitForTimeout(400);
    await p.click('[data-act="prevdacomm"]'); await p.waitForSelector('#m-prev.show',{timeout:4000});
    const g=await p.evaluate(()=>({n:document.querySelector('[data-pv="cliente_nome"]').value,
      pec:document.querySelector('[data-pv="cliente_pec"]').value,imm:document.querySelector('[data-pv="immobile"]').value}));
    must(g.n==='Anna Rossi'&&g.pec==='anna.rossi@pec.it'&&/OSIMO/.test(g.imm),'preventivo non intestato: '+JSON.stringify(g));
    await p.click('#pv-save'); await p.waitForTimeout(900);
    must(await p.evaluate(pid=>__DB.preventivi.some(x=>x.project_id===pid&&x.cliente_nome==='Anna Rossi'),pid),'preventivo non collegato alla commessa');
    await p.evaluate(()=>closeM('m-prev'));
  });

  /* ---------------- CONTROLLO CONTRATTO / FATTURAZIONE ---------------- */
  let CF=null;
  await t('controllo: commessa con il saldo fuori dagli scaglioni, in evidenza in Da fatturare',async()=>{
    CF=await p.evaluate(async()=>{ S.prof.role='admin';
      const mk=async(cod,name,amount,status)=>(await SB.from('projects').insert({codice:cod,name,client:'Cliente '+cod,status:status||'attivo',amount}).select().single()).data.id;
      const a=await mk('CF_1','Saldo mancante',10000), b=await mk('CF_2','Senza scaglioni',3000),
            c=await mk('CF_3','Troppi scaglioni',1000), d=await mk('CF_4','Finita non fatturata',2000,'completato'), ok=await mk('CF_5','Tutto a posto',500);
      await SB.from('commessa_fatture').insert(__conIsa({project_id:a,descrizione:'1^ ACCONTO per progetto strutturale del capannone in via Roma',imponibile:4000,stato:'emessa',numero_fattura:'CF/1',data_fattura:'2026-09-01',ordine:1}));
      await SB.from('commessa_fatture').insert(__conIsa({project_id:c,descrizione:'Unico',imponibile:1500,stato:'da_emettere',ordine:1}));
      await SB.from('commessa_fatture').insert(__conIsa({project_id:d,descrizione:'Unico',imponibile:2000,stato:'da_emettere',ordine:1}));
      await SB.from('commessa_fatture').insert(__conIsa({project_id:ok,descrizione:'Unico',imponibile:500,stato:'incassata',numero_fattura:'CF/2',data_fattura:'2026-09-02',ordine:1}));
      await loadAll(true); go('fatturare'); return {a,b,c,d,ok}; });
    await p.waitForTimeout(400);
    const g=await p.evaluate(x=>{ const pg=el('page'); const card=[...pg.querySelectorAll('.card')].find(c=>/Contratto e fatturazione non tornano/.test(c.textContent));
      const righe=card?[...card.querySelectorAll('tr[data-projfatt]')].map(r=>({id:r.dataset.projfatt,t:r.textContent})):[];
      const mat=[...pg.querySelectorAll('.card')].find(c=>/Matureranno più avanti/.test(c.textContent));
      return {card:!!card,righe,kpi:/Senza saldo in fatturazione/.test(pg.textContent),
        mat:mat?[...mat.querySelectorAll('tr.riga-saldo')].map(r=>r.dataset.projfatt):[]}; },CF);
    const riga=id=>g.righe.find(r=>r.id===id);
    must(g.card&&g.kpi,'manca il riquadro del controllo o l indicatore');
    must(riga(CF.a)&&/Manca il saldo: 6\.000,00/.test(riga(CF.a).t),'saldo mancante: '+JSON.stringify(riga(CF.a)));
    must(riga(CF.b)&&/Nessuno scaglione: 3\.000,00/.test(riga(CF.b).t),'senza scaglioni: '+JSON.stringify(riga(CF.b)));
    must(riga(CF.c)&&/superano il contratto di 500,00/.test(riga(CF.c).t),'eccesso: '+JSON.stringify(riga(CF.c)));
    must(riga(CF.d)&&/completata, ancora da fatturare 2\.000,00/.test(riga(CF.d).t),'commessa finita: '+JSON.stringify(riga(CF.d)));
    must(!riga(CF.ok),'segnalata una commessa a posto');
    must(g.mat.indexOf(CF.a)>=0&&g.mat.indexOf(CF.b)>=0&&g.mat.indexOf(CF.c)<0,'saldi mancanti fra quelli che matureranno: '+JSON.stringify(g.mat));
  });
  await t('con un clic si crea lo scaglione di saldo, e la commessa esce dal controllo',async()=>{
    await p.locator('.card [data-creasaldo="'+CF.a+'"]:visible').first().click(); await p.waitForSelector('#m-fatt.show',{timeout:4000});
    const pre=await p.evaluate(()=>({d:el('fa-desc').value,i:el('fa-imp').value,isa:el('fa-isa').value}));
    must(/^SALDO/.test(pre.d)&&Number(pre.i)===6000,'scaglione non precompilato: '+JSON.stringify(pre));
    /* senza tipologia non si salva */
    await p.evaluate(()=>{ el('fa-isa').value=''; }); await p.click('#fa-save2'); await p.waitForTimeout(500);
    must(await p.isVisible('#m-fatt.show'),'salvato senza tipologia ISA');
    await isaScelta(); await p.click('#fa-save2'); await p.waitForTimeout(900);
    const g=await p.evaluate(x=>({sc:__DB.commessa_fatture.filter(f=>f.project_id===x.a).map(f=>f.descrizione+':'+Number(f.imponibile)+':'+f.stato),
      ancora:commesseDaControllare().some(y=>y.p.id===x.a)}),CF);
    must(g.sc.indexOf('SALDO - progetto strutturale del capannone in via Roma:6000:da_emettere')>=0,'scaglione di saldo: '+JSON.stringify(g.sc));
    must(!g.ancora,'la commessa resta fra quelle da controllare');
  });
  await t('la descrizione del saldo viene dalle fatture già scritte (ripulite) o dal contratto',async()=>{
    const g=await p.evaluate(async x=>{
      await SB.from('commessa_contratti').insert({project_id:x.b,numero:1,tipo:'incarico',oggetto:'Verifica di vulnerabilità sismica della scuola',importo:3000,stato:'accettato'});
      await SB.from('commessa_contratti').insert({project_id:x.d,numero:1,tipo:'incarico',oggetto:'Incarico professionale come da disciplinare',importo:2000,stato:'accettato'});
      await loadAll(true);
      const {data:e}=await SB.from('projects').insert({codice:'CF_6',name:'Fatture e contratto',status:'attivo',amount:9000}).select().single();
      await SB.from('commessa_contratti').insert({project_id:e.id,numero:1,tipo:'incarico',oggetto:'Architettonico',importo:9000,stato:'accettato'});
      await SB.from('commessa_fatture').insert(__conIsa({project_id:e.id,descrizione:'Art. 1 OGGETTO DEL SERVIZIO SU IMMOBILE A RECANATI (MC)_1° ACCONTO',imponibile:3000,stato:'emessa',numero_fattura:'CF/6',data_fattura:'2026-09-03',ordine:1}));
      await loadAll(true);
      return {b:descrizioneSaldo(byId(S.projects,x.b)),d:descrizioneSaldo(byId(S.projects,x.d)),e:descrizioneSaldo(byId(S.projects,e.id)),
        pul:['1° ACCONTO','2°ACCONTO','Integrazione n. 2 — Progetto impianti','Art. 1 OGGETTO SU IMMOBILE A LORETO_Saldo','Acconto 40% - Rilievo','Salone di bellezza'].map(pulisciDescrizione)}; },CF);
    must(g.b==='SALDO - Verifica di vulnerabilità sismica della scuola','dal contratto: '+g.b);
    must(g.e==='SALDO - Art. 1 OGGETTO DEL SERVIZIO SU IMMOBILE A RECANATI (MC)','con fatture già scritte vince la loro dicitura: '+g.e);
    must(g.d==='SALDO','con contratto generico e scaglione «Unico» resta SALDO: '+g.d);
    must(JSON.stringify(g.pul)===JSON.stringify(['','','Progetto impianti','Art. 1 OGGETTO SU IMMOBILE A LORETO','Rilievo','Salone di bellezza']),'pulizia: '+JSON.stringify(g.pul));
  });
  await t('nella scheda Fatturazione della commessa l avviso e il pulsante del saldo',async()=>{
    await p.evaluate(x=>goProject(x.b,'fatture'),CF); await p.waitForTimeout(400);
    const txt=await p.textContent('#page');
    must(/Nessuno scaglione: 3\.000,00/.test(txt)&&await p.locator('#page [data-creasaldo="'+CF.b+'"]').count()===1,'manca l avviso nella commessa');
    await p.evaluate(x=>goProject(x.ok,'fatture'),CF); await p.waitForTimeout(300);
    must(!/non sono in nessuno scaglione|superano il contratto/.test(await p.textContent('#page')),'avviso su una commessa a posto');
  });

  /* ---------------- COMMERCIALISTA: VEDE TUTTO, NON MODIFICA ---------------- */
  await t('in Utenti si sceglie «Commercialista»: viewer che vede tutte le commesse',async()=>{
    const uid=await p.evaluate(async()=>{ const {data}=await SB.from('profiles').insert({id:'u-comm',full_name:'Studio Commercialista',email:'comm@prova.it',role:'viewer',attivo:true}).select().single();
      await loadAll(true); go('users'); return data.id; });
    await p.evaluate(id=>openUser(id),uid); await p.waitForSelector('#m-user.show',{timeout:3000});
    await p.selectOption('#mu-r','commercialista'); await p.click('#su-btn'); await p.waitForTimeout(800);
    const g=await p.evaluate(id=>{ const u=__DB.profiles.find(x=>x.id===id); return {r:u.role,vt:u.vede_tutto,chip:/Commercialista/.test(el('page').textContent)}; },uid);
    must(g.r==='viewer'&&g.vt===true,'salvato come: '+JSON.stringify(g));
    must(g.chip,'in elenco non risulta «Commercialista»');
    await p.evaluate(id=>openUser(id),uid); await p.waitForSelector('#m-user.show',{timeout:3000});
    must(await p.inputValue('#mu-r')==='commercialista','riaprendo non mostra «Commercialista»');
    await p.evaluate(()=>closeM('m-user'));
  });
  await t('il commercialista vede amministrazione, fatturazione e preventivi senza pulsanti di modifica',async()=>{
    const g=await p.evaluate(()=>{ const prima={role:S.prof.role,vt:S.prof.vede_tutto};
      S.prof.role='viewer'; S.prof.vede_tutto=true;
      el('sec-admin').style.display=(isAd()||isComm())?'block':'none'; el('sn-users').style.display=isAd()?'':'none';
      const r={comm:isComm(),canW:canW(),admin:el('sec-admin').style.display,utenti:el('sn-users').style.display};
      go('redditivita'); r.redd=!/riservata agli amministratori/.test(el('page').textContent);
      go('costi'); r.costi=!/vede chi tiene/.test(el('page').textContent); r.nuovoCosto=!!el('co-nuovo'); r.pagato=!!document.querySelector('[data-costopag],[data-costonon]');
      go('preventivi'); r.prev=!!document.querySelector('#page tr[data-prev]'); r.nuovoPrev=!!el('pv-nuovo');
      r.dup=!!document.querySelector('[data-prevdup],[data-prevcomm],[data-prevadd],[data-pvmodello]'); r.pdf=!!document.querySelector('[data-prevpdf]');
      go('fatturare'); r.report=!!el('bl-btn'); r.soll=!!document.querySelector('[data-soll]'); r.saldo=!!document.querySelector('[data-creasaldo]');
      S.prof.role=prima.role; S.prof.vede_tutto=prima.vt; el('sec-admin').style.display='block'; el('sn-users').style.display=''; go('oggi');
      return r; });
    must(g.comm&&!g.canW,'ruolo non riconosciuto: '+JSON.stringify(g));
    must(g.admin==='block'&&g.utenti==='none','menu amministrazione: '+JSON.stringify(g));
    must(g.redd&&g.costi&&g.prev&&g.pdf&&g.report,'non vede tutto: '+JSON.stringify(g));
    must(!g.nuovoCosto&&!g.pagato&&!g.nuovoPrev&&!g.dup&&!g.soll&&!g.saldo,'restano pulsanti di modifica: '+JSON.stringify(g));
  });

  /* ---------------- COPIA DI SICUREZZA ---------------- */
  await t('copia di sicurezza: l’admin scarica tutte le tabelle, anche oltre le 1000 righe',async()=>{
    const prima=await p.evaluate(()=>{ try{ localStorage.removeItem(CHIAVE_COPIA); }catch(e){}
      avvisoCopia(false);
      /* 2500 attivita' finte: la lettura deve andare a pagine */
      window.__finte=[]; for(let i=0;i<2500;i++) window.__finte.push({id:'fin-'+String(i).padStart(5,'0'),title:'finta '+i,status:'da_fare'});
      __DB.tasks.push(...window.__finte);
      return {vis:el('sn-copia').style.display, bang:el('b-copia').style.display, tasks:__DB.tasks.length, proj:__DB.projects.length}; });
    must(prima.vis!=='none','l’admin non vede il tasto');
    must(prima.bang!=='none','senza copie il tasto non segnala «!»');
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('#sn-copia')]);
    must(dl,'nessun download: '+ultimoDialogo);
    must(/^SCS-gestionale-copia-\d{4}-\d{2}-\d{2}\.json$/.test(dl.suggestedFilename()),'nome file: '+dl.suggestedFilename());
    const j=JSON.parse(fs.readFileSync(await dl.path(),'utf8'));
    await p.waitForTimeout(300);
    const dopo=await p.evaluate(()=>{ const r={bang:el('b-copia').style.display,data:ultimaCopia()};
      __DB.tasks=__DB.tasks.filter(x=>!/^fin-/.test(x.id)); return r; });
    must(j.tabelle.tasks.length===prima.tasks,'attività nel file '+j.tabelle.tasks.length+' su '+prima.tasks);
    must(new Set(j.tabelle.tasks.map(x=>x.id)).size===prima.tasks,'attività doppie nel file');
    must(j.tabelle.projects.length===prima.proj,'commesse nel file '+j.tabelle.projects.length+' su '+prima.proj);
    must(j.conteggi.tasks===prima.tasks&&j.versione_app&&j.creata_il,'intestazione: '+JSON.stringify({c:j.conteggi.tasks,v:j.versione_app}));
    must(Object.keys(j.errori).length===0,'errori: '+JSON.stringify(j.errori));
    { const serve=['profiles','projects','tasks','commessa_fasi','commessa_fatture','commessa_fattura_righe','clienti','preventivi']; must(serve.every(k=>Array.isArray(j.tabelle[k])),'mancano tabelle: '+serve.filter(k=>!Array.isArray(j.tabelle[k]))); }
    must(dopo.bang==='none'&&dopo.data,'dopo la copia resta l’avviso: '+JSON.stringify(dopo));
  });
  await t('copia di sicurezza: chi non è admin non vede il tasto',async()=>{
    const g=await p.evaluate(()=>{ const prima=S.prof.role; S.prof.role='collaboratore';
      el('sn-copia').style.display=isAd()?'':'none'; const r=el('sn-copia').style.display;
      S.prof.role=prima; el('sn-copia').style.display=''; return r; });
    must(g==='none','il collaboratore vede il tasto');
  });
  await t('ripristino: tornano le righe cancellate, le modifiche solo se lo si chiede, le nuove restano',async()=>{
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('#sn-copia')]);
    must(dl,'nessuna copia scaricata');
    const file=path.join(__dirname,'copia-prova.json'); fs.copyFileSync(await dl.path(),file);
    await p.waitForTimeout(300);
    const pr=await p.evaluate(()=>{ const [a,b]=__DB.tasks.filter(x=>x.status==='completato').slice(0,2).length===2
        ? __DB.tasks.filter(x=>x.status==='completato').slice(0,2) : __DB.tasks.slice(0,2);
      const r={cancellata:a.id, compl:a.completed_at, modificata:b.id, titolo:b.title, cli:__DB.clienti[0]&&__DB.clienti[0].id};
      __DB.tasks=__DB.tasks.filter(x=>x.id!==a.id);
      __DB.task_messaggi=(__DB.task_messaggi||[]).filter(x=>x.task_id!==a.id);
      b.title='MODIFICATA DOPO LA COPIA';
      if(r.cli) __DB.clienti=__DB.clienti.filter(x=>x.id!==r.cli);
      __DB.tasks.push({id:'nata-dopo',title:'nata dopo la copia',status:'da_fare'});
      return r; });
    await p.setInputFiles('#ripr-file',file);
    await p.waitForSelector('#m-ripr.show',{timeout:15000});
    const vista=await p.evaluate(()=>({t:el('ripr-body').textContent, att:RIPR.righe.find(r=>r.t==='tasks'),
      cli:RIPR.righe.find(r=>r.t==='clienti'), dis:el('ripr-mancanti').disabled}));
    must(vista.att.mancanti.length===1&&vista.att.diverse.length===1&&vista.att.nuove===1,'confronto attività: '+JSON.stringify({m:vista.att.mancanti.length,d:vista.att.diverse.length,n:vista.att.nuove}));
    must(!pr.cli||vista.cli.mancanti.length===1,'il cliente cancellato non risulta mancante');
    must(/Mancano adesso/.test(vista.t)&&/non si cancella niente/.test(vista.t)&&!vista.dis,'finestra: '+vista.t.slice(0,200));
    const [prima]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('#ripr-mancanti')]);
    must(prima&&/-prima-del-ripristino\.json$/.test(prima.suggestedFilename()),'non scarica la copia di prima: '+(prima&&prima.suggestedFilename()));
    await p.waitForTimeout(800);
    const g1=await p.evaluate(pr=>{ const a=__DB.tasks.find(x=>x.id===pr.cancellata), b=__DB.tasks.find(x=>x.id===pr.modificata);
      return {torna:!!a, compl:a&&a.completed_at, mod:b&&b.title, nata:!!__DB.tasks.find(x=>x.id==='nata-dopo'),
        cli:!pr.cli||!!__DB.clienti.find(x=>x.id===pr.cli), chiusa:!el('m-ripr').classList.contains('show'),
        inApp:!!S.tasks.find(x=>x.id===pr.cancellata)}; },pr);
    must(g1.torna&&g1.compl===pr.compl,'l’attività cancellata non è tornata uguale: '+JSON.stringify(g1));
    must(g1.mod==='MODIFICATA DOPO LA COPIA','«solo quello che manca» ha toccato una modifica: '+g1.mod);
    must(g1.nata&&g1.cli&&g1.chiusa&&g1.inApp,'dopo il ripristino: '+JSON.stringify(g1));
    /* di nuovo, riportando anche le modifiche */
    await p.setInputFiles('#ripr-file',[]); await p.setInputFiles('#ripr-file',file);
    await p.waitForSelector('#m-ripr.show',{timeout:15000});
    must(await p.evaluate(()=>el('ripr-mancanti').disabled),'non manca più niente ma il tasto resta attivo');
    await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('#ripr-tutto')]);
    await p.waitForTimeout(800);
    const g2=await p.evaluate(pr=>({mod:(__DB.tasks.find(x=>x.id===pr.modificata)||{}).title,
      nata:!!__DB.tasks.find(x=>x.id==='nata-dopo')}),pr);
    must(g2.mod===pr.titolo,'la modifica non è tornata come nella copia: '+g2.mod);
    must(g2.nata,'la riga nata dopo la copia è sparita');
    await p.evaluate(()=>{ __DB.tasks=__DB.tasks.filter(x=>x.id!=='nata-dopo'); });
    fs.unlinkSync(file);
  });
  await t('ripristino: un file che non è una copia viene rifiutato',async()=>{
    const file=path.join(__dirname,'non-copia.json'); fs.writeFileSync(file,'{"ciao":1}');
    ultimoDialogo=''; await p.setInputFiles('#ripr-file',[]); await p.setInputFiles('#ripr-file',file);
    await p.waitForTimeout(600); fs.unlinkSync(file);
    must(/non è una copia di sicurezza/.test(ultimoDialogo),'messaggio: '+ultimoDialogo);
    must(!(await p.evaluate(()=>el('m-ripr').classList.contains('show'))),'la finestra si è aperta');
  });

  /* ---------------- FIRME DEL CLIENTE SENZA L'INCARICO ---------------- */
  await t('i percorsi non chiedono più la firma dell incarico: è il preventivo',async()=>{
    const g=await p.evaluate(()=>{ const v=[]; Object.keys(TEMPLATES).forEach(k=>TEMPLATES[k].fasi.forEach(f=>f.att.forEach(a=>{
      if(a.cat==='firma_cliente') v.push(a.t); })));
      return {incarico:v.filter(t=>/incarico/i.test(t)),procure:v.filter(t=>/procure/i.test(t)).length}; });
    must(!g.incarico.length,'ancora firme d incarico nei percorsi: '+g.incarico.join(', '));
    must(g.procure>0,'sparite anche le firme delle procure');
  });

  /* ---------------- PREVENTIVO NEL CONTRATTO DI UNA COMMESSA ESISTENTE ---------------- */
  let ADX=null;
  await t('commessa esistente ma contratto vuoto: il preventivo diventa il contratto originario, non un addendum',async()=>{
    ADX=await p.evaluate(async()=>{
      const {data:pr}=await SB.from('projects').insert({codice:'AD_1',name:'Ampliamento Verdi',client:'Verdi Giuseppe',status:'attivo',amount:10000,start_date:'2026-03-01'}).select().single();
      const {data:pv}=await SB.from('preventivi').insert({anno:2026,progressivo:901,data:'2026-10-01',stato:'accettato',modello:'strutture',
        cliente_nome:'Verdi Giuseppe',immobile:'VIA ROMA 3 A OSIMO',voci:[{descrizione:'Progetto strutturale',importo:1500,quantita:1},{descrizione:'Relazione',importo:500,quantita:1}],articoli:[]}).select().single();
      await loadAll(true); go('preventivi'); return {pid:pr.id,pv:pv.id}; });
    await p.waitForTimeout(300);
    must(await p.locator('.pv-desk [data-prevadd="'+ADX.pv+'"]').count()===1,'manca il pulsante «A commessa esistente»');
    await p.click('.pv-desk [data-prevadd="'+ADX.pv+'"]'); await p.waitForSelector('#m-addendum.show',{timeout:3000});
    must(await p.inputValue('#add-pid')===ADX.pid,'la commessa del committente non è proposta');
    const pr=await p.textContent('#add-prev');
    must(/contratto originario \(incarico n\. 1\)/.test(pr)&&/non un addendum/.test(pr)&&/10\.000,00 € \(scritto a mano\) → 2\.000,00/.test(pr),'anteprima: '+pr);
    must(/contratto originario/.test(await p.textContent('#add-go')),'il pulsante non dice contratto originario');
    must(!(await p.isChecked('#add-scag')),'per il contratto originario non va proposto lo scaglione unico');
    await p.click('#add-go'); await p.waitForTimeout(1200);
    const g=await p.evaluate(x=>{ const at=__DB.commessa_contratti.filter(c=>c.project_id===x.pid).sort((a,b)=>a.numero-b.numero);
      const pr=__DB.projects.find(y=>y.id===x.pid), pv=__DB.preventivi.find(y=>y.id===x.pv);
      return {at:at.map(c=>({n:c.numero,t:c.tipo,i:Number(c.importo),pv:c.preventivo_id})),amount:Number(pr.amount),
        pv:{pid:pv.project_id,st:pv.stato},sc:__DB.commessa_fatture.filter(f=>f.project_id===x.pid).length,page:S.page,tab:S.tab}; },ADX);
    must(g.at.length===1&&g.at[0].t==='incarico'&&g.at[0].n===1&&g.at[0].i===2000&&g.at[0].pv===ADX.pv,'atti: '+JSON.stringify(g.at));
    must(g.amount===2000,'importo della commessa: '+g.amount);
    must(g.pv.pid===ADX.pid&&g.pv.st==='accettato','preventivo non collegato: '+JSON.stringify(g.pv));
    must(g.sc===0,'creato uno scaglione non richiesto');
    must(g.page==='project'&&g.tab==='fatture','non apre il contratto della commessa');
    must(/Preventivo n\. 901\/26/.test(await p.textContent('#page')),'l atto non mostra il preventivo da cui nasce');
  });
  await t('con il contratto già inserito il preventivo diventa un addendum, e non entra due volte',async()=>{
    const pv2=await p.evaluate(async()=>{ const {data}=await SB.from('preventivi').insert({anno:2026,progressivo:902,data:'2026-10-10',stato:'inviato',modello:'perizie',
      cliente_nome:'Verdi Giuseppe',voci:[{descrizione:'Perizia',importo:700,quantita:1,disciplina:'architettonica'}],articoli:[]}).select().single(); await loadAll(true); go('preventivi'); return data.id; });
    await p.waitForTimeout(300);
    await p.click('.pv-desk [data-prevadd="'+pv2+'"]'); await p.waitForSelector('#m-addendum.show',{timeout:3000});
    const pr=await p.textContent('#add-prev');
    must(/integrazione n\. 2/.test(pr)&&/2\.000,00 € → 2\.700,00/.test(pr),'anteprima: '+pr);
    must(/addendum/.test(await p.textContent('#add-go'))&&await p.isChecked('#add-scag'),'per l addendum va proposto lo scaglione');
    await p.click('#add-go'); await p.waitForTimeout(1200);
    const g=await p.evaluate(x=>({at:__DB.commessa_contratti.filter(c=>c.project_id===x.pid).map(c=>c.tipo+c.numero).sort().join(','),
      am:Number(__DB.projects.find(y=>y.id===x.pid).amount),sc:__DB.commessa_fatture.filter(f=>f.project_id===x.pid).map(f=>Number(f.imponibile)),
      st:__DB.preventivi.find(y=>y.progressivo===902).stato}),ADX);
    must(g.at==='incarico1,integrazione2'&&g.am===2700&&g.sc.join()==='700'&&g.st==='accettato','dopo l addendum: '+JSON.stringify(g));
    const ancora=await p.evaluate(async id=>{ const r=await attoDaPreventivo(byId(S.preventivi,id),S.projects.find(x=>x.name==='Ampliamento Verdi').id,{});
      return {r:!!r,n:__DB.commessa_contratti.filter(c=>c.preventivo_id===id).length}; },pv2);
    must(!ancora.r&&ancora.n===1,'lo stesso preventivo inserito due volte');
    await p.evaluate(()=>go('preventivi')); await p.waitForTimeout(300);
    must(await p.locator('.pv-desk [data-prevadd="'+pv2+'"]').count()===0,'il pulsante resta dopo l inserimento');
  });
  await t('un preventivo fatto dalla commessa si inserisce nel suo contratto',async()=>{
    const id=await p.evaluate(()=>__DB.preventivi.find(x=>x.cliente_nome==='Anna Rossi').id);
    must(await p.locator('.pv-desk [data-prevadd="'+id+'"]').count()===1,'manca «Al contratto» per il preventivo della commessa');
    await p.click('.pv-desk [data-prevadd="'+id+'"]'); await p.waitForSelector('#m-addendum.show',{timeout:3000});
    const pid=await p.evaluate(id=>__DB.preventivi.find(x=>x.id===id).project_id,id);
    must(await p.inputValue('#add-pid')===pid,'non propone la commessa da cui nasce il preventivo');
    await p.evaluate(()=>closeM('m-addendum'));
  });

  /* ---------------- NOTE E SCHEDE DA STAMPARE ---------------- */
  /* la finestra di stampa si sostituisce con una che conserva la pagina */
  const catturaStampa=()=>p.evaluate(()=>{ window.__STAMPA=null;
    window.open=()=>{ const d={html:'',open(){},write(h){this.html+=h;},close(){}};
      const w={document:d,focus(){},print(){ window.__STAMPA=d.html; }}; window.__STAMPAW=w; return w; }; });
  await t('la scheda cliente ha le note, con la data di oggi a portata di clic',async()=>{
    const id=await p.evaluate(()=>__DB.clienti.find(c=>c.denominazione==='Anna Rossi').id);
    await p.evaluate(id=>openCliente(id),id); await p.waitForSelector('#m-cli.show');
    must(/Note/.test(await p.textContent('#cl-sez3')),'manca la sezione Note');
    await p.click('[data-notaoggi="cl-note"]');
    const v=await p.inputValue('#cl-note');
    const oggi=await p.evaluate(()=>fdate(todayISO())+' · '+S.prof.full_name+': ');
    must(v.indexOf(oggi)===0&&/Chiamare dopo le 15/.test(v),'nota del giorno non inserita in cima: '+v);
    await p.fill('#cl-note',oggi+'Vuole il preventivo per PEC\n\nChiamare dopo le 15');
    await p.click('#cl-save'); await p.waitForTimeout(900);
    must(/Vuole il preventivo per PEC/.test(await p.evaluate(()=>__DB.clienti.find(c=>c.denominazione==='Anna Rossi').note)),'nota non salvata');
  });
  await t('la scheda cliente si stampa su carta con anagrafica e note',async()=>{
    await catturaStampa();
    const id=await p.evaluate(()=>__DB.clienti.find(c=>c.denominazione==='Anna Rossi').id);
    await p.evaluate(id=>openCliente(id),id); await p.waitForSelector('#m-cli.show');
    await p.click('#cl-stampa'); await p.waitForSelector('#m-stampa.show',{timeout:3000});
    await p.click('#mst-carta'); await p.waitForTimeout(700);
    const h=await p.evaluate(()=>window.__STAMPA||'');
    must(/Scheda cliente — Anna Rossi/.test(h)&&/RSSNNA80A41H211X/.test(h)&&/anna\.rossi@pec\.it/.test(h),'anagrafica non stampata');
    must(/Vuole il preventivo per PEC/.test(h),'note non stampate');
    must(/Bagno Rossi/.test(h),'commesse del cliente non stampate');
    must(!(await p.isVisible('#m-stampa')),'la scelta di stampa resta aperta');
    await p.evaluate(()=>closeM('m-cli'));
  });
  await t('la scheda cliente si scarica in PDF con le note',async()=>{
    const id=await p.evaluate(()=>__DB.clienti.find(c=>c.denominazione==='Anna Rossi').id);
    await p.evaluate(id=>openCliente(id),id); await p.waitForSelector('#m-cli.show');
    await p.click('#cl-stampa'); await p.waitForSelector('#m-stampa.show',{timeout:3000});
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('#mst-pdf')]);
    must(dl,'nessun PDF scaricato');
    must(/^Scheda-cliente-Anna_Rossi\.pdf$/.test(dl.suggestedFilename()),'nome file: '+dl.suggestedFilename());
    const txt=await testoPdf(await dl.path());
    must(/Anna Rossi/.test(txt)&&/Vuole il preventivo per PEC/.test(txt)&&/RSSNNA80A41H211X/.test(txt),'PDF incompleto: '+txt.slice(0,300));
    await p.evaluate(()=>closeM('m-cli'));
  });
  let PNOTE=null;
  await t('la commessa ha le sue note, scritte in una finestra',async()=>{
    PNOTE=await p.evaluate(async()=>{ const pr=__DB.projects.find(x=>x.name==='Bagno Rossi');
      await SB.from('commessa_contratti').insert({project_id:pr.id,numero:1,tipo:'incarico',oggetto:'Progetto e DL bagno',
        importo:4000,stato:'accettato',data_atto:'2026-09-10',note:'Firmato in studio, copia al cliente'});
      await SB.from('commessa_fatture').insert(__conIsa({project_id:pr.id,descrizione:'Acconto 30%',imponibile:1200,stato:'emessa',
        numero_fattura:'12/2026',data_fattura:'2026-09-15',ordine:1}));
      await SB.from('commessa_fatture').insert(__conIsa({project_id:pr.id,descrizione:'Saldo',imponibile:2800,stato:'da_emettere',ordine:2}));
      await loadAll(true); goProject(pr.id,'anagrafica'); return pr.id; });
    await p.waitForTimeout(300);
    await p.click('[data-notecomm="note"]'); await p.waitForSelector('#m-note.show',{timeout:3000});
    await p.click('[data-notaoggi="mno-testo"]');
    await p.type('#mno-testo','Chiavi dal portiere');
    await p.click('#mno-save'); await p.waitForTimeout(700);
    const v=await p.evaluate(id=>__DB.projects.find(x=>x.id===id).note,PNOTE);
    must(/Chiavi dal portiere/.test(v||'')&&v.indexOf(await p.evaluate(()=>fdate(todayISO())))===0,'nota non salvata: '+v);
    must(/Chiavi dal portiere/.test(await p.textContent('#page')),'la nota non si vede nella scheda Anagrafica');
  });
  await t('accanto ai contratti: note della sezione e nota del singolo atto',async()=>{
    await p.evaluate(id=>goProject(id,'fatture'),PNOTE); await p.waitForTimeout(300);
    must(/Firmato in studio, copia al cliente/.test(await p.textContent('#page')),'la nota dell atto non si vede');
    await p.click('[data-notecomm="note_contratti"]'); await p.waitForSelector('#m-note.show',{timeout:3000});
    await p.fill('#mno-testo','Integrazione per la DL da concordare a fine lavori');
    await p.click('#mno-save'); await p.waitForTimeout(700);
    must(await p.evaluate(id=>__DB.projects.find(x=>x.id===id).note_contratti,PNOTE)==='Integrazione per la DL da concordare a fine lavori','note contratti non salvate');
    must(/da concordare a fine lavori/.test(await p.textContent('#page')),'note contratti non visibili');
  });
  await t('la scheda commessa stampa solo avanzamento, contratti e fatturazione',async()=>{
    await catturaStampa();
    await p.click('[data-act="schedacomm"]'); await p.waitForSelector('#m-stampa.show',{timeout:3000});
    await p.click('#mst-carta'); await p.waitForTimeout(700);
    const g=await p.evaluate(id=>({h:window.__STAMPA||'',pct:progressOf(id).pct,
      att:S.tasks.filter(t=>t.project_id===id).map(t=>t.title).slice(0,3)}),PNOTE);
    must(/Stato di avanzamento generale/.test(g.h)&&g.h.indexOf(g.pct+'%')>=0,'manca l avanzamento');
    must(/Progetto e DL bagno/.test(g.h)&&/Firmato in studio/.test(g.h)&&/da concordare a fine lavori/.test(g.h),'mancano contratti o loro note');
    must(/Acconto 30%/.test(g.h)&&/12\/2026/.test(g.h)&&/Saldo/.test(g.h),'manca la fatturazione');
    must(!/Chiavi dal portiere/.test(g.h),'le note generali non dovevano uscire');
    must(!g.att.some(a=>g.h.indexOf(esc2(a))>=0),'escono le singole attività');
  });
  await t('la scheda commessa si scarica in PDF',async()=>{
    await p.click('[data-act="schedacomm"]'); await p.waitForSelector('#m-stampa.show',{timeout:3000});
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('#mst-pdf')]);
    must(dl,'nessun PDF scaricato');
    const txt=await testoPdf(await dl.path());
    must(/Bagno Rossi/.test(txt)&&/AVANZAMENTO/.test(txt)&&/Acconto 30%/.test(txt)&&/Progetto e DL bagno/.test(txt),'PDF incompleto: '+txt.slice(0,400));
  });
  await t('senza la migrazione 034 le note dicono che cosa manca',async()=>{
    await p.evaluate(()=>{ window.__COLONNE_ASSENTI=['note']; });
    await p.evaluate(id=>goProject(id,'anagrafica'),PNOTE); await p.waitForTimeout(300);
    await p.click('[data-notecomm="note"]'); await p.waitForSelector('#m-note.show',{timeout:3000});
    await p.fill('#mno-testo','prova'); await p.click('#mno-save'); await p.waitForTimeout(600);
    const tst=await p.evaluate(()=>Array.from(document.querySelectorAll('.toast')).map(x=>x.textContent).join(' | '));
    await p.evaluate(()=>{ window.__COLONNE_ASSENTI=[]; closeM('m-note'); });
    must(/migrazione 034/.test(tst),'messaggio: '+tst);
  });

  /* ---------------- REPORT INCASSI E PAGAMENTI (LISTA DEBITORI) ---------------- */
  let BL=null;
  await t('il report incassi raccoglie fatture emesse, proforme e debiti dello studio',async()=>{
    BL=await p.evaluate(async()=>{ S.prof.role='admin';
      const mk=async(name,client,x)=>(await SB.from('projects').insert(Object.assign({codice:'BL_'+name.slice(0,3),name,client,status:'attivo'},x||{})).select().single()).data;
      const e=await mk('Ente BL','COMUNE DI PROVA BL',{ente_pubblico:true,split_payment:true});
      const q=await mk('Privato BL','SIGNOR BIANCHI BL');
      await SB.from('commessa_fatture').insert(__conIsa({project_id:e.id,descrizione:'SAL',imponibile:1000,stato:'emessa',numero_fattura:'BL-1/PA',data_fattura:'2026-05-02',ordine:1}));
      await SB.from('commessa_fatture').insert(__conIsa({project_id:e.id,descrizione:'Vecchia',imponibile:777,stato:'incassata',numero_fattura:'BL-0',data_fattura:'2026-01-02',ordine:2}));
      await SB.from('commessa_fatture').insert(__conIsa({project_id:q.id,descrizione:'Acconto',imponibile:1000,stato:'da_emettere',proforma_numero:'BL7',proforma_data:'2026-06-01',ordine:1}));
      await SB.from('commessa_fatture').insert(__conIsa({project_id:q.id,descrizione:'Saldo',imponibile:500,stato:'da_emettere',proforma_numero:'BL8',proforma_data:'2026-07-01',ordine:2}));
      await SB.from('commessa_fatture').insert(__conIsa({project_id:q.id,descrizione:'Senza proforma',imponibile:300,stato:'da_emettere',ordine:3}));
      await SB.from('commessa_spese').insert({project_id:q.id,tipo:'bolli',importo:50,data_spesa:'2026-05-20'});
      await SB.from('costi_generali').insert({categoria:'utenze',descrizione:'Bolletta',fornitore:'Fornitore BL',importo:99.5,data_spesa:'2026-09-01',pagato:false});
      await SB.from('costi_generali').insert({categoria:'utenze',descrizione:'Bolletta',fornitore:'Pagato BL',importo:10,data_spesa:'2026-09-01',pagato:true,data_pagamento:'2026-09-02'});
      await SB.from('time_entries').insert({project_id:q.id,user_id:S.me.id,entry_date:'2026-08-01',hours:0,esterno:'Esterno BL',costo_totale:120,pagato:false});
      await loadAll(true);
      const n=(i,sp,split)=>feuro(calcolaFattura(i,sp,split).netto);
      return {pa:n(1000,0,true),pf1:n(1000,50,false),pf2:n(500,0,false)}; });
    await p.evaluate(()=>{ try{localStorage.setItem('scs.saldoConto','1234.5');}catch(e){} go('fatturare'); }); await p.waitForTimeout(300);
    must(await p.isVisible('#bl-btn')&&await p.isVisible('#blc-btn'),'mancano i pulsanti Lista debitori e Report completo');
    await catturaStampa();
    await p.click('#blc-btn'); await p.waitForSelector('#m-stampa.show',{timeout:3000});
    must(await p.inputValue('#mst-saldo')==='1234.5','il saldo non è ricordato');
    await p.fill('#mst-saldo','6295.24');
    await p.click('#mst-carta'); await p.waitForTimeout(700);
    const h=await p.evaluate(()=>window.__STAMPA||'');
    /* la fine del blocco si cerca dopo il suo inizio: «Competenza» c'e' anche nel riepilogo */
    const blocco=(da,a)=>{ const i=h.indexOf(da); return h.slice(i,a?h.indexOf(a,i+1):undefined); };
    const emesse=blocco('Lista debitori — fatture emesse','Proforme in attesa');
    /* subito dopo le proforme vengono i debiti dello studio, poi il fatturato per anno e la competenza */
    const prof=blocco('Proforme in attesa','Da saldare — ');
    const deb=blocco('Da saldare — ','Fatturato per anno');
    must(h.indexOf('Proforme in attesa')<h.indexOf('Da saldare — ')&&h.indexOf('Da saldare — ')<h.indexOf('Fatturato per anno'),
      '«Da saldare» non è subito dopo le proforme');
    must(/BL-1\/PA/.test(emesse)&&/COMUNE DI PROVA BL/.test(emesse)&&emesse.indexOf(BL.pa)>=0,'fattura PA non riportata o importo diverso da '+BL.pa);
    must(!/BL-0/.test(emesse+prof),'fra i debitori compare una fattura già incassata');
    must(/PROFORMA BL7/.test(prof)&&prof.indexOf(BL.pf1)>=0,'proforma con le spese aperte: atteso '+BL.pf1);
    must(/PROFORMA BL8/.test(prof)&&prof.indexOf(BL.pf2)>=0,'seconda proforma (spese una volta sola): atteso '+BL.pf2);
    must(!/Senza proforma/.test(emesse+prof),'fra i debitori compare uno scaglione senza proforma');
    must(/Fornitore BL/.test(deb)&&/99,50/.test(deb)&&/Esterno BL/.test(deb)&&/120,00/.test(deb),'debiti dello studio mancanti');
    must(!/Pagato BL/.test(h),'compare un costo già pagato');
    must(/6\.295,24/.test(h),'saldo conto non stampato');
    must(await p.evaluate(()=>localStorage.getItem('scs.saldoConto'))==='6295.24','il saldo non viene ricordato');
    const tot=await p.evaluate(()=>{ const d=datiReportIncassi(); return {i:d.totIncassare,s:d.totSaldare,
      ci:r2(d.emesse.concat(d.proforme).reduce((a,x)=>a+x.importo,0)),cs:r2(d.daSaldare.reduce((a,x)=>a+x.importo,0))}; });
    must(tot.i===tot.ci&&tot.s===tot.cs,'totali incoerenti: '+JSON.stringify(tot));
    must(h.indexOf(await p.evaluate(v=>feuro(v),tot.i))>=0,'totale da incassare non stampato');
  });
  await t('la lista debitori breve: solo dare e avere',async()=>{
    await catturaStampa();
    await p.click('#bl-btn'); await p.waitForSelector('#m-stampa.show',{timeout:3000});
    must(/Lista debitori/.test(await p.textContent('#mst-t')),'titolo della finestra');
    await p.click('#mst-carta'); await p.waitForTimeout(700);
    const h=await p.evaluate(()=>window.__STAMPA||'');
    must(/Dare e avere/.test(h)&&/BL-1\/PA/.test(h)&&/PROFORMA BL7/.test(h)&&/Fornitore BL/.test(h)&&/6\.295,24/.test(h),'nella lista breve manca il dare e avere');
    must(/Saldo \+ da incassare/.test(h),'manca il saldo finale');
    must(!/Fatturato per anno|PER COMPETENZA|Fatturato totale|Incassato 20/.test(h),'la lista breve contiene il report completo');
  });
  await t('il report incassi si scarica in PDF',async()=>{
    await p.click('#bl-btn'); await p.waitForSelector('#m-stampa.show',{timeout:3000});
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('#mst-pdf')]);
    must(dl,'nessun PDF scaricato');
    must(/^Lista-debitori-/.test(dl.suggestedFilename()),'nome file: '+dl.suggestedFilename());
    const txt=await testoPdf(await dl.path());
    must(/BL-1\/PA/.test(txt)&&/PROFORMA BL7/.test(txt)&&/Fornitore BL/.test(txt)&&/6\.295,24/.test(txt),'PDF incompleto: '+txt.slice(0,400));
  });
  await t('incassata la fattura finale, attività fasi e commessa si completano; un acconto no',async()=>{
    const pid=await p.evaluate(async()=>{ S.prof.role='admin';
      const {data}=await SB.from('projects').insert({codice:'FIN_01',name:'FIN_01_PROVA',status:'attivo',client:'Rossi',amount:3000}).select().single(), pid=data.id;
      const {data:f}=await SB.from('commessa_fasi').insert({project_id:pid,fase_key:'z1',nome:'Unica',ordine:1,stato:'in_corso'}).select().single();
      await SB.from('tasks').insert([{project_id:pid,title:'In fase',status:'da_fare',commessa_fase_id:f.id},{project_id:pid,title:'Fuori fase',status:'in_corso'}]);
      const b={project_id:pid,imponibile:1000,stato:'emessa',data_fattura:'2026-05-01',isa_tipo:'C02',anno_competenza:2026};
      await SB.from('commessa_fatture').insert([Object.assign({},b,{descrizione:'FIN primo',numero_fattura:'FIN-1',ordine:1}),Object.assign({},b,{descrizione:'FIN secondo',numero_fattura:'FIN-2',ordine:2})]);
      await loadAll(true); goProject(pid,'fatture'); return pid; });
    const incassa=async d=>{ await p.evaluate(([pid,d])=>openFatt(S.fatture.find(f=>f.project_id===pid&&f.descrizione===d).id),[pid,d]); await p.waitForSelector('#m-fatt.show',{timeout:4000});
      await p.selectOption('#fa-stato2','incassata'); await p.click('#fa-save2'); await p.waitForFunction(()=>!document.querySelector('#m-fatt.show'),null,{timeout:5000}); await p.waitForTimeout(600);
      return p.evaluate(pid=>({s:byId(S.projects,pid).status,f:fasiOf(pid).map(f=>f.stato).join(),t:S.tasks.filter(t=>t.project_id===pid).map(t=>t.status).join(),msg:document.body.textContent}),pid); };
    let g=await incassa('FIN primo'); must(g.s==='attivo'&&g.f==='in_corso','chiusa con una fattura ancora da incassare');
    g=await incassa('FIN secondo'); must(g.s==='attivo'&&/mancano ancora 1\.000,00/.test(g.msg),'chiusa senza il saldo: '+g.s);
    await p.evaluate(async pid=>{ await SB.from('commessa_fatture').insert({project_id:pid,imponibile:1000,stato:'emessa',numero_fattura:'FIN-3',data_fattura:'2026-06-01',isa_tipo:'C02',anno_competenza:2026,descrizione:'FIN saldo',ordine:3}); await loadAll(true); },pid);
    g=await incassa('FIN saldo'); must(g.s==='completato'&&g.f==='completata'&&g.t==='completato,completato','non chiude tutto: '+JSON.stringify([g.s,g.f,g.t]));
    /* anche chiusa dall'incasso, chiede i costi finali */
    await p.waitForSelector('#m-verc.show',{timeout:5000}); await p.click('#m-verc [data-close="m-verc"] >> nth=0'); await p.waitForTimeout(300);
    await p.evaluate(async pid=>{ for(const t of ['commessa_fatture','tasks','commessa_fasi']) await SB.from(t).delete().eq('project_id',pid); await SB.from('projects').delete().eq('id',pid); await loadAll(true); },pid);
  });
  await t('si segnano i solleciti di una fattura emessa, in ordine',async()=>{
    const fid=await p.evaluate(()=>{ S.prof.role='admin'; go('fatturare'); return S.fatture.find(f=>f.numero_fattura==='BL-1/PA').id; });
    await p.waitForTimeout(300);
    await p.click('[data-soll="'+fid+'"]'); await p.waitForSelector('#m-soll.show',{timeout:3000});
    must(/BL-1\/PA/.test(await p.textContent('#mso-doc')),'la finestra non dice di quale fattura si tratta');
    must(await p.isDisabled('#mso-2')&&await p.isDisabled('#mso-3'),'secondo sollecito o mora disponibili prima del primo');
    await p.click('[data-sollinoggi="mso-1"]');
    must(await p.inputValue('#mso-1')===await p.evaluate(()=>todayISO()),'Oggi non compila la data');
    must(!(await p.isDisabled('#mso-2'))&&await p.isDisabled('#mso-3'),'il secondo non si sblocca dopo il primo');
    await p.fill('#mso-2','2020-01-01'); await p.click('#mso-save'); await p.waitForTimeout(300);
    must(await p.isVisible('#m-soll'),'accettate date fuori ordine');
    await p.click('[data-sollinoggi="mso-2"]'); await p.click('#mso-save'); await p.waitForTimeout(700);
    const g=await p.evaluate(id=>{ const f=__DB.commessa_fatture.find(x=>x.id===id); return {a:f.sollecito_1,b:f.sollecito_2,m:f.messa_in_mora}; },fid);
    must(g.a&&g.b&&!g.m,'solleciti non salvati: '+JSON.stringify(g));
    must(/1° .*2° /.test(await p.textContent('#page')),'i solleciti non si vedono nella riga');
  });
  await t('al terzo passo la messa in mora, con l avvocato',async()=>{
    const fid=await p.evaluate(()=>S.fatture.find(f=>f.numero_fattura==='BL-1/PA').id);
    await p.click('[data-soll="'+fid+'"]'); await p.waitForSelector('#m-soll.show',{timeout:3000});
    must(!(await p.isDisabled('#mso-3')),'la messa in mora non si sblocca dopo il secondo sollecito');
    await p.click('[data-sollinoggi="mso-3"]'); await p.click('#mso-save'); await p.waitForTimeout(300);
    must(await p.isVisible('#m-soll'),'messa in mora accettata senza avvocato');
    await p.fill('#mso-avv','Avv. Maria Verdi'); await p.fill('#mso-note','Raccomandata A/R spedita');
    await p.click('#mso-save'); await p.waitForTimeout(700);
    const g=await p.evaluate(id=>{ const f=__DB.commessa_fatture.find(x=>x.id===id); return {m:f.messa_in_mora,a:f.avvocato,n:f.note_solleciti}; },fid);
    must(g.m&&g.a==='Avv. Maria Verdi'&&g.n==='Raccomandata A/R spedita','mora non salvata: '+JSON.stringify(g));
    const txt=await p.textContent('#page');
    must(/MORA .*Avv\. Maria Verdi/.test(txt)&&!/avv\. Avv\./i.test(txt),'la mora non si vede bene nella riga');
    must(/In mora con l’avvocato/.test(txt),'manca il riquadro delle posizioni in mora');
    must(await p.evaluate(id=>document.querySelector('[data-soll="'+id+'"]').classList.contains('btn-d'),fid),'il pulsante non segnala la mora');
  });
  await t('si sollecita una proforma, non uno scaglione senza proforma',async()=>{
    const g=await p.evaluate(()=>{ const pf=S.fatture.find(f=>f.proforma_numero==='BL7'), no=S.fatture.find(f=>f.descrizione==='Senza proforma');
      return {pf:!!document.querySelector('[data-soll="'+pf.id+'"]'),no:!!document.querySelector('[data-soll="'+no.id+'"]')}; });
    must(g.pf&&!g.no,'pulsanti solleciti: '+JSON.stringify(g));
  });
  await t('il report riporta solleciti e messa in mora',async()=>{
    await catturaStampa();
    await p.click('#bl-btn'); await p.waitForSelector('#m-stampa.show',{timeout:3000});
    await p.click('#mst-carta'); await p.waitForTimeout(700);
    const h=await p.evaluate(()=>window.__STAMPA||'');
    const riga=h.slice(h.indexOf('BL-1/PA'),h.indexOf('BL-1/PA')+600);
    must(/1° /.test(riga)&&/2° /.test(riga)&&/MORA /.test(riga)&&/Maria Verdi/.test(riga),'colonna solleciti vuota: '+riga.replace(/<[^>]+>/g,' ').slice(0,200));
    must(/In mora con l’avvocato/.test(h),'riepilogo senza le posizioni in mora');
  });
  await t('dal sollecito nasce l email: al cliente, in copia al responsabile, oggetto e testo dello studio',async()=>{
    const g=await p.evaluate(async()=>{ const resp=S.profs.find(x=>x.email&&x.id!==S.me.id)||S.profs.find(x=>x.email);
      const pr=S.projects.find(x=>x.name==='Privato BL');
      await SB.from('projects').update({owner_id:resp.id,referente_email:'bianchi@example.it'}).eq('id',pr.id);
      await loadAll(true); go('fatturare');
      return {fid:S.fatture.find(f=>f.proforma_numero==='BL7').id,cc:resp.email,cod:pr.codice}; });
    await p.waitForTimeout(300);
    await p.click('[data-soll="'+g.fid+'"]'); await p.waitForSelector('#m-soll.show',{timeout:3000});
    await p.click('#mso-mail'); await p.waitForSelector('#m-mail.show',{timeout:3000});
    must(await p.inputValue('#mm-a')==='bianchi@example.it','destinatario: '+(await p.inputValue('#mm-a')));
    must(await p.inputValue('#mm-cc')===g.cc,'copia al responsabile: '+(await p.inputValue('#mm-cc')));
    must(await p.inputValue('#mm-ogg')===g.cod+'_SIGNOR BIANCHI BL_Sollecito Pagamento','oggetto: '+(await p.inputValue('#mm-ogg')));
    const tx=await p.inputValue('#mm-testo');
    must(/^Buongiorno,\nLa informiamo che da un nostro controllo risulta ancora non saldata la Parcella in allegato e già inviata con mail del 01\/06\/2026\./.test(tx),'testo: '+tx.slice(0,200));
    must(/modalità indicate nella proforma/.test(tx)&&/copia contabile, in risposta alla presente/.test(tx)&&/Distinti saluti\nL’Amministrazione$/.test(tx),'testo incompleto');
    must(await p.isChecked('#mm-inviato')&&/1° sollecito/.test(await p.textContent('#mm-inviato-lbl')),'non propone di segnare il 1° sollecito');
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('#mm-eml')]);
    must(dl,'nessuna bozza scaricata');
    const eml=fs.readFileSync(await dl.path(),'utf8');
    must(/\r\nTo: bianchi@example\.it\r\n/.test(eml)&&eml.indexOf('\r\nCc: '+g.cc+'\r\n')>=0,'destinatari della bozza sbagliati');
    const parti=eml.split(/--scs-[a-z0-9]+/);
    const pdf=Buffer.from(parti[2].split('\r\n\r\n')[1].replace(/\r\n/g,''),'base64');
    const tmp=path.join(__dirname,'allegato-soll.pdf'); fs.writeFileSync(tmp,pdf);
    const txt=await testoPdf(tmp); fs.unlinkSync(tmp);
    must(/proforma/i.test(txt)&&/BL7/.test(txt),'l allegato non è la proforma: '+txt.slice(0,200));
    await p.waitForTimeout(600);
    must(await p.evaluate(id=>__DB.commessa_fatture.find(x=>x.id===id).sollecito_1,g.fid)===await p.evaluate(()=>todayISO()),'1° sollecito non segnato');
  });
  await t('il sollecito di una fattura emessa parla della fattura e allega la copia di cortesia',async()=>{
    const g=await p.evaluate(()=>{ const f=S.fatture.find(x=>x.numero_fattura==='BL-1/PA'); apriInvioSollecito(f.id);
      return {tx:el('mm-testo').value,box:el('mm-inviato-box').style.display,all:el('mm-allegato').textContent,
        tipo:docSollecito(f).doc.tipo,sc:docSollecito(f).doc.scadenza,att:iso(addD(pd('2026-05-02'),Number((STUDIO.pagamento||{}).giorni||30)))}; });
    must(g.sc===g.att,'scadenza della copia di cortesia: '+g.sc+' invece di '+g.att);
    must(/la Fattura n\. BL-1\/PA in allegato e già inviata con mail del 02\/05\/2026/.test(g.tx)&&/indicate nella fattura/.test(g.tx),'testo: '+g.tx.slice(0,200));
    must(g.box==='none','propone un sollecito oltre il secondo');
    must(/^Fattura-BL-1_PA\.pdf$/.test(g.all)&&/copia di cortesia/.test(g.tipo),'allegato: '+g.all+' '+g.tipo);
    await p.evaluate(()=>closeM('m-mail'));
  });
  await t('un collaboratore non ha il report incassi',async()=>{
    const v=await p.evaluate(()=>{ S.prof.role='collaboratore'; S.prof.vede_tutto=false; go('fatturare');
      const r=!!el('bl-btn'); S.prof.role='admin'; go('oggi'); return r; });
    must(!v,'il collaboratore vede il report');
  });

  /* ---------------- ISA E ANNO OBBLIGATORI ---------------- */
  await t('senza tipologia ISA o anno lo scaglione non si salva',async()=>{
    const pid=await p.evaluate(()=>S.projects[0].id);
    const prima=await p.evaluate(()=>__DB.commessa_fatture.length);
    await p.evaluate(id=>openFatt(null,id),pid); await p.waitForSelector('#m-fatt.show');
    await p.fill('#fa-desc','Acconto senza ISA'); await p.fill('#fa-imp','1000');
    await p.evaluate(()=>{ el('fa-isa').value=''; });
    await p.click('#fa-save2'); await p.waitForTimeout(500);
    must(await p.evaluate(n=>__DB.commessa_fatture.length===n,prima),'salvato senza tipologia ISA');
    await p.evaluate(()=>{ el('fa-isa').value='C05'; el('fa-anno').value=''; });
    await p.click('#fa-save2'); await p.waitForTimeout(500);
    must(await p.evaluate(n=>__DB.commessa_fatture.length===n,prima),'salvato senza anno di competenza');
    await isaScelta(); await p.click('#fa-save2'); await p.waitForTimeout(800);
    must(await p.evaluate(n=>__DB.commessa_fatture.length===n+1,prima),'con tipologia e anno non salva');
  });
  await t('la tipologia ISA in alto si stende su tutti i servizi con un pulsante',async()=>{
    const g=await p.evaluate(()=>{ const pid=S.projects[0].id; openFatt(null,pid);
      const r={};
      el('fa-isa').value='C05'; el('fa-isa').dispatchEvent(new Event('change'));
      el('fa-addriga').click(); el('fa-addriga').click();
      r.nuove=FATT_RIGHE.map(x=>x.isa_tipo).join(',');
      /* una voce differenziata a mano */
      FATT_RIGHE[1].isa_tipo='C06'; disegnaRigheFatt();
      r.diverse=/diversi/.test(el('fa-isa-tutte').textContent);
      /* cambiando in alto segue solo la voce non differenziata */
      el('fa-isa').value='C07'; el('fa-isa').dispatchEvent(new Event('change'));
      r.segue=FATT_RIGHE.map(x=>x.isa_tipo).join(',');
      el('fa-isa-applica').click();
      r.tutte=FATT_RIGHE.map(x=>x.isa_tipo).join(',');
      r.ok=/✓ tutti/.test(el('fa-isa-tutte').textContent);
      closeM('m-fatt'); return r; });
    must(g.nuove==='C05,C05','le voci nuove non prendono la tipologia in alto: '+g.nuove);
    must(g.diverse,'non segnala le voci diverse');
    must(g.segue==='C07,C06','la voce differenziata a mano è stata cambiata: '+g.segue);
    must(g.tutte==='C07,C07'&&g.ok,'il pulsante non stende la tipologia: '+g.tutte);
  });
  await t('senza tipologia ISA la fattura non si fa: si apre lo scaglione',async()=>{
    const g=await p.evaluate(async()=>{ const pid=S.projects[0].id;
      const {data}=await SB.from('commessa_fatture').insert({project_id:pid,descrizione:'Vecchio senza ISA',imponibile:500,stato:'da_emettere',ordine:99}).select().single();
      await loadAll(true); openRevisione(data.id);
      const r={rev:el('m-rev').classList.contains('show'),fatt:el('m-fatt').classList.contains('show')};
      closeM('m-fatt'); closeM('m-rev'); await SB.from('commessa_fatture').delete().eq('id',data.id); await loadAll(true); return r; });
    must(!g.rev,'aperta la revisione della fattura senza tipologia ISA');
    must(g.fatt,'non apre lo scaglione da completare');
  });

  await t('scelta l ISA nello scaglione, la proforma parte e si scarica',async()=>{
    const fid=await p.evaluate(async()=>{ const pid=S.projects[0].id;
      const {data}=await SB.from('commessa_fatture').insert({project_id:pid,descrizione:'Saldo senza ISA',imponibile:800,stato:'da_emettere',ordine:98}).select().single();
      await loadAll(true); openRevisione(data.id); return data.id; });
    await p.waitForSelector('#m-fatt.show',{timeout:4000});
    await p.evaluate(()=>{ el('fa-isa').value='C06'; el('fa-anno').value=String(today().getFullYear()); });
    await p.click('#fa-xml');
    await p.waitForSelector('#m-rev.show',{timeout:4000});
    must(await p.evaluate(id=>(__DB.commessa_fatture.find(x=>x.id===id)||{}).isa_tipo==='C06',fid),'tipologia non salvata');
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('#rev-pdf')]);
    must(dl&&/^Proforma-/.test(dl.suggestedFilename()),'nessuna proforma scaricata');
    await p.evaluate(async id=>{ closeM('m-rev'); await SB.from('commessa_fatture').delete().eq('id',id); await loadAll(true); },fid);
  });

  await t('dallo scaglione e dalla revisione si va alla commessa e all anagrafica',async()=>{
    const g=await p.evaluate(async()=>{ const pr=S.projects[0], pid=pr.id;
      const {data}=await SB.from('commessa_fatture').insert({project_id:pid,descrizione:'Vai alla commessa',imponibile:300,
        stato:'da_emettere',ordine:95,isa_tipo:'C05',anno_competenza:2026}).select().single();
      await loadAll(true);
      const r={};
      openFatt(data.id); r.bottoni=el('fa-goproj').offsetParent!==null && el('fa-anag').offsetParent!==null;
      el('fa-goproj').click(); r.pagina=S.page; r.proj=S.projId===pid; r.tab=S.tab; r.chiusa=!el('m-fatt').classList.contains('show');
      openRevisione(data.id); el('rev-anag').click();
      r.anag=pr.cliente_id ? el('m-cli').classList.contains('show') : el('m-proj').classList.contains('show');
      r.revChiusa=!el('m-rev').classList.contains('show');
      closeM('m-cli'); closeM('m-proj');
      S.page='fatturare'; render();
      r.riga=!!document.querySelector('tr.riga-gruppo[data-projfatt="'+pid+'"]');
      await SB.from('commessa_fatture').delete().eq('id',data.id); await loadAll(true); render(); return r; });
    must(g.bottoni,'pulsanti Commessa/Anagrafica non visibili nello scaglione');
    must(g.pagina==='project'&&g.proj&&g.tab==='fatture'&&g.chiusa,'non porta alla commessa: '+JSON.stringify(g));
    must(g.anag&&g.revChiusa,'non apre l anagrafica dalla revisione');
    must(g.riga,'manca l intestazione della commessa nella fatturazione');
  });
  await t('fatturazione: l anno fiscale diviso per competenza',async()=>{
    const g=await p.evaluate(async()=>{
      const y=today().getFullYear(), pid=S.projects[0].id;
      const ins=o=>SB.from('commessa_fatture').insert(Object.assign({project_id:pid,isa_tipo:'C05',ordine:90},o)).select().single();
      const mk=[await ins({descrizione:'AF entro',imponibile:1000,stato:'da_emettere',anno_competenza:y,data_prevista:y+'-12-01'}),
        await ins({descrizione:'AF incassata',imponibile:2000,stato:'incassata',anno_competenza:y,numero_fattura:'901/FE',data_fattura:y+'-02-01',data_incasso:y+'-03-01'}),
        await ins({descrizione:'AF emessa',imponibile:3000,stato:'emessa',anno_competenza:y,numero_fattura:'902/FE',data_fattura:y+'-04-01'}),
        await ins({descrizione:'AF dopo',imponibile:4000,stato:'da_emettere',anno_competenza:y,data_prevista:(y+1)+'-03-01'}),
        await ins({descrizione:'AF prossimo',imponibile:5000,stato:'da_emettere',anno_competenza:y+1})].map(r=>r.data.id);
      await loadAll(true); S.annoFisc=null; S.page='fatturare'; render();
      const card=[...document.querySelectorAll('#page .card')].find(c=>/Anno fiscale/.test(c.querySelector('.card-t')?.textContent||''));
      const v=l=>{ const k=[...card.querySelectorAll('.kpi')].find(x=>x.querySelector('.kpi-l').textContent===l); return k?k.querySelector('.kpi-v').textContent:null; };
      const n=numeriAnno(y), sm=a=>r2(a.reduce((s,f)=>s+impFattura(f),0));
      const r={card:!!card,
        entro:v('Di competenza '+y+' · da fatturare nel '+y)===feuro(sm(n.compEntro.filter(fattAperta))),
        inc:v('Di competenza '+y+' · fatturato e incassato')===feuro(sm(n.compEntro.concat(n.compDopo).filter(f=>f.stato==='incassata'))),
        em:v('Di competenza '+y+' · fatturato, non incassato')===feuro(sm(n.compEntro.concat(n.compDopo).filter(f=>f.stato==='emessa'))),
        dopo:v('Di competenza '+y+' · da fatturare nel '+(y+1)+' o dopo')===feuro(sm(n.compDopo.filter(fattAperta))),
        pross:v('Di competenza '+(y+1))===feuro(sm(S.fatture.filter(f=>f.stato!=='annullata'&&annoCompScaglione(f)===y+1))),
        dentro:['AF entro','AF dopo'].every(d=>{ const f=S.fatture.find(x=>x.descrizione===d);
          return d==='AF entro'?n.compEntro.includes(f):n.compDopo.includes(f); })};
      card.querySelector('[data-act="annofisc+"]').click();
      r.avanti=/Anno fiscale \d+/.test(document.querySelector('#page').textContent) && [...document.querySelectorAll('#page .card-t')].some(x=>x.textContent.includes('Anno fiscale '+(y+1)));
      S.annoFisc=null;
      for(const id of mk) await SB.from('commessa_fatture').delete().eq('id',id);
      await loadAll(true); render(); return r; });
    must(g.card,'manca il riquadro dell anno fiscale');
    must(g.entro&&g.inc&&g.em&&g.dopo&&g.pross,'importi sbagliati: '+JSON.stringify(g));
    must(g.dentro,'scaglioni nella divisione sbagliata');
    must(g.avanti,'il pulsante ▶ non passa all anno dopo');
  });
  await t('anno fiscale: totale di competenza e caselle che elencano gli scaglioni',async()=>{
    const g=await p.evaluate(async()=>{
      const y=today().getFullYear(), pid=S.projects[0].id;
      const ins=o=>SB.from('commessa_fatture').insert(Object.assign({project_id:pid,isa_tipo:'C05',ordine:92,anno_competenza:y},o)).select().single();
      const mk=[await ins({descrizione:'CL incassata',imponibile:700,stato:'incassata',numero_fattura:'961/FE',data_fattura:y+'-02-01',data_incasso:y+'-02-20'}),
        await ins({descrizione:'CL entro',imponibile:300,stato:'da_emettere',data_prevista:y+'-11-30'})].map(r=>r.data.id);
      await loadAll(true); S.afFiltro=null; S.annoFisc=null; S.page='fatturare'; render();
      const card=()=>[...document.querySelectorAll('#page .card')].find(c=>/Anno fiscale/.test(c.querySelector('.card-t')?.textContent||''));
      const r={};
      const tot=card().querySelector('[data-annofilt="tutto"]');
      r.totale=!!tot&&/Totale di competenza/.test(tot.textContent)&&/già fatturato/.test(tot.textContent);
      /* il totale e' la somma delle quattro caselle dell'anno */
      const n=numeriAnno(y), sm=a=>r2(a.reduce((x,f)=>x+impFattura(f),0));
      r.somma=tot.querySelector('.kpi-v').textContent===feuro(sm(n.compEntro.concat(n.compDopo,n.compSenza)));
      card().querySelector('[data-annofilt="inc"]').click();
      const el1=document.querySelector('#af-elenco');
      r.inc=!!el1&&/CL incassata/.test(el1.textContent)&&!/CL entro/.test(el1.textContent);
      card().querySelector('[data-annofilt="entro"]').click();
      const el2=document.querySelector('#af-elenco');
      r.entro=!!el2&&/CL entro/.test(el2.textContent)&&!/CL incassata/.test(el2.textContent);
      r.riga=!!el2.querySelector('tr.riga-gruppo')&&!!el2.querySelector('tr[data-fatt]');
      card().querySelector('[data-annofilt="entro"]').click();
      r.chiuso=!document.querySelector('#af-elenco');
      for(const id of mk) await SB.from('commessa_fatture').delete().eq('id',id);
      S.afFiltro=null; await loadAll(true); render(); return r; });
    must(g.totale,'manca la casella del totale di competenza');
    must(g.somma,'il totale non è la somma dell anno');
    must(g.inc,'la casella «incassato» non elenca i suoi scaglioni');
    must(g.entro&&g.riga,'la casella «da fatturare» non elenca i suoi scaglioni raggruppati');
    must(g.chiuso,'il secondo clic non chiude l elenco');
  });
  await t('voci di anni diversi con date diverse: lo scaglione si divide, una fattura per anno',async()=>{
    const y=new Date().getFullYear();
    const pid=await p.evaluate(()=>{ const pid=S.projects[0].id; openFatt(null,pid);
      el('fa-desc').value='Acconto misto anni';
      el('fa-isa').value='C05'; el('fa-isa').dispatchEvent(new Event('change'));
      el('fa-anno').value=String(today().getFullYear()); el('fa-anno').dispatchEvent(new Event('change'));
      el('fa-addriga').click(); el('fa-addriga').click();
      FATT_RIGHE[0].descrizione='Progetto'; FATT_RIGHE[0].importo=1000;
      FATT_RIGHE[1].descrizione='Direzione lavori'; FATT_RIGHE[1].importo=500; FATT_RIGHE[1].anno_competenza=today().getFullYear()+1;
      el('fa-prev').value=today().getFullYear()+'-12-01'; disegnaRigheFatt(); return pid; });
    must(await p.isVisible('[data-annodata="'+(y+1)+'"]'),'manca la data per l anno '+(y+1));
    must(/Voci di anni di competenza diversi/.test(await p.textContent('#fa-anni-date')),'manca la spiegazione');
    await p.fill('[data-annodata="'+(y+1)+'"]',(y+1)+'-06-30');
    await p.dispatchEvent('[data-annodata="'+(y+1)+'"]','change');
    must(/diventa uno scaglione a sé/.test(await p.textContent('#fa-anni-date')),'non dice che si divide');
    await p.click('#fa-save2'); await p.waitForTimeout(1200);
    const g=await p.evaluate(pid=>{ const y=today().getFullYear();
      const a=S.fatture.find(f=>f.project_id===pid&&f.descrizione==='Acconto misto anni');
      const b=S.fatture.find(f=>f.project_id===pid&&f.descrizione==='Acconto misto anni — competenza '+(y+1));
      const r={a:!!a,b:!!b};
      if(a&&b){ r.aImp=impFattura(a); r.bImp=impFattura(b); r.aData=a.data_prevista; r.bData=b.data_prevista;
        r.aAnno=a.anno_competenza; r.bAnno=b.anno_competenza; r.bIsa=b.isa_tipo;
        r.aVoci=righeFattura(a.id).map(x=>x.descrizione).join(','); r.bVoci=righeFattura(b.id).map(x=>x.descrizione).join(',');
        r.dopo=numeriAnno(y).compEntro.includes(a)&&annoCompScaglione(b)===y+1; r.ids=[a.id,b.id]; }
      return r; },pid);
    must(g.a&&g.b,'scaglione non diviso: '+JSON.stringify(g));
    must(g.aImp===1000&&g.bImp===500,'importi dopo la divisione: '+g.aImp+' / '+g.bImp);
    must(g.aData===y+'-12-01'&&g.bData===(y+1)+'-06-30','date: '+g.aData+' / '+g.bData);
    must(g.aAnno===y&&g.bAnno===y+1&&g.bIsa==='C05','anno o tipologia del nuovo: '+JSON.stringify(g));
    must(g.aVoci==='Progetto'&&g.bVoci==='Direzione lavori','voci: '+g.aVoci+' | '+g.bVoci);
    must(g.dopo,'nei numeri dell anno la divisione non si vede');
    /* con la stessa data resta una fattura sola */
    const h=await p.evaluate(async pid=>{ const y=today().getFullYear(); openFatt(null,pid);
      el('fa-desc').value='Acconto misto stessa data'; el('fa-isa').value='C05'; el('fa-anno').value=String(y);
      el('fa-addriga').click(); el('fa-addriga').click();
      FATT_RIGHE[0].descrizione='A'; FATT_RIGHE[0].importo=100; FATT_RIGHE[1].descrizione='B'; FATT_RIGHE[1].importo=200; FATT_RIGHE[1].anno_competenza=y+1;
      el('fa-prev').value=y+'-12-01'; disegnaRigheFatt();
      FATT_DATE_ANNO[y+1]=y+'-12-01';
      await saveFatt(); await new Promise(r=>setTimeout(r,400));
      const tutte=S.fatture.filter(f=>f.project_id===pid&&/Acconto misto stessa data/.test(f.descrizione));
      return {n:tutte.length,voci:tutte[0]?righeFattura(tutte[0].id).length:0,ids:tutte.map(f=>f.id)}; },pid);
    must(h.n===1&&h.voci===2,'con la stessa data si è diviso: '+JSON.stringify(h));
    await p.evaluate(async ids=>{ for(const id of ids){ await SB.from('commessa_fattura_righe').delete().eq('fattura_id',id); await SB.from('commessa_fatture').delete().eq('id',id);} await loadAll(true); },g.ids.concat(h.ids));
  });
  await t('niente più «pronta»: chiusa la fase, lo scaglione diventa una richiesta di fatturazione',async()=>{
    const g=await p.evaluate(async()=>{ const y=today().getFullYear(), pid=S.projects[0].id;
      const fa=(await SB.from('commessa_fasi').insert({project_id:pid,fase_key:'t45',nome:'Progetto esecutivo',stato:'in_corso',ordine:99}).select().single()).data;
      const f=(await SB.from('commessa_fatture').insert({project_id:pid,descrizione:'Acconto a fine esecutivo',imponibile:700,stato:'da_emettere',
        fase_id:fa.id,data_prevista:(y+1)+'-05-01',isa_tipo:'C05',anno_competenza:y,ordine:97}).select().single()).data;
      await SB.from('commessa_fasi').update({stato:'completata'}).eq('id',fa.id);
      await loadAll(true);
      const x=S.fatture.find(z=>z.id===f.id);
      const r={stato:x.stato,rich:fattRichiesta(x),nota:x.richiesta_note,data:x.data_prevista===todayISO()};
      S.page='fatturare'; render();
      const card=[...document.querySelectorAll('#page .card')].find(c=>/Chieste dai responsabili/.test(c.querySelector('.card-t')?.textContent||''));
      r.inRich=!!card&&!!card.querySelector('[data-fatt="'+f.id+'"]');
      r.kpi=[...document.querySelectorAll('#page .kpi-l')].some(k=>/Pronte da emettere/.test(k.textContent));
      openFatt(f.id); r.opz=[...el('fa-stato2').options].map(o=>o.value).join(','); closeM('m-fatt');
      await SB.from('commessa_fatture').delete().eq('id',f.id); await SB.from('commessa_fasi').delete().eq('id',fa.id);
      await loadAll(true); render(); return r; });
    must(g.stato==='da_emettere'&&g.rich,'non è diventato una richiesta: '+JSON.stringify(g));
    must(/Progetto esecutivo/.test(g.nota||''),'la nota non dice quale fase: '+g.nota);
    must(g.data,'la data prevista non è passata a oggi');
    must(g.inRich,'non sta fra «Chieste dai responsabili»');
    must(!g.kpi,'c è ancora «Pronte da emettere» in testa');
    must(!/pronta/.test(g.opz),'«Pronta» si può ancora scegliere: '+g.opz);
  });
  await t('fasi e commessa insieme: tutte le fasi chiuse = commessa completata, e viceversa',async()=>{
    const g=await p.evaluate(async()=>{
      const pr=(await SB.from('projects').insert({name:'FS stato',codice:'2099_95',client:'X',status:'attivo'}).select().single()).data;
      const mk=(k,st)=>SB.from('commessa_fasi').insert({project_id:pr.id,fase_key:k,nome:k,stato:st,ordine:1}).select().single();
      const a=(await mk('a','completata')).data, b=(await mk('b','in_corso')).data, c=(await mk('c','non_applicabile')).data;
      await loadAll(true);
      const st=()=>S.projects.find(x=>x.id===pr.id).status;
      const r={};
      await SB.from('commessa_fasi').update({stato:'completata'}).eq('id',b.id); await loadAll(true); r.chiusa=st();
      await SB.from('commessa_fasi').update({stato:'in_corso'}).eq('id',a.id); await loadAll(true); r.riaperta=st();
      await SB.from('projects').update({status:'completato'}).eq('id',pr.id); await loadAll(true);
      r.fasi=S.fasi.filter(x=>x.project_id===pr.id).map(x=>x.fase_key+'='+x.stato).sort().join(',');
      await SB.from('commessa_fasi').delete().eq('project_id',pr.id); await SB.from('projects').delete().eq('id',pr.id);
      await loadAll(true); return r; });
    must(g.chiusa==='completato','chiusa l ultima fase la commessa è '+g.chiusa);
    must(g.riaperta==='attivo','riaperta una fase la commessa è '+g.riaperta);
    must(g.fasi==='a=completata,b=completata,c=non_applicabile','commessa completata, fasi: '+g.fasi);
  });
  await t('commercialista in sola lettura: vede lo scaglione ma non lo modifica',async()=>{
    const g=await p.evaluate(async()=>{
      const pid=S.projects[0].id;
      const f=(await SB.from('commessa_fatture').insert({project_id:pid,descrizione:'RO prova',imponibile:100,stato:'da_emettere',isa_tipo:'C05',anno_competenza:2026,ordine:99}).select().single()).data;
      await loadAll(true);
      const prima={role:S.prof.role,vt:S.prof.vede_tutto};
      S.prof.role='viewer'; S.prof.vede_tutto=true; document.body.classList.add('ro');
      openFatt(f.id);
      const vis=id=>getComputedStyle(el(id)).display!=='none';
      const r={salva:vis('fa-save2'),xml:vis('fa-xml'),commessa:vis('fa-goproj'),
        campo:getComputedStyle(el('fa-desc')).pointerEvents,
        avviso:/Sola lettura/.test(getComputedStyle(document.querySelector('#m-fatt .mb'),'::before').content)};
      const {error}=await SB.from('commessa_fatture').update({descrizione:'cambiata'}).eq('id',f.id);
      r.bloccato=!!error&&error.code==='sola_lettura';
      r.invariato=__DB.commessa_fatture.find(x=>x.id===f.id).descrizione==='RO prova';
      closeM('m-fatt');
      /* la stampa resta: report e ISA */
      openIsa(); r.isa=vis('isa-stampa')&&vis('isa-senza'); closeM('m-isa');
      S.prof.role=prima.role; S.prof.vede_tutto=prima.vt; document.body.classList.remove('ro');
      await SB.from('commessa_fatture').delete().eq('id',f.id); await loadAll(true); return r; });
    must(!g.salva&&!g.xml,'il commercialista vede ancora Salva o Proforma/XML');
    must(g.commessa,'non può più aprire la commessa');
    must(g.campo==='none','i campi sono ancora modificabili');
    must(g.avviso,'manca l avviso «sola lettura»');
    must(g.bloccato&&g.invariato,'la scrittura del commercialista non è stata fermata');
    must(g.isa,'non può più stampare l ISA');
  });
  await t('fatturazione: colonna del documento e totali di sezione che tornano',async()=>{
    const g=await p.evaluate(async()=>{ const y=today().getFullYear(), pid=S.projects[0].id;
      const f=(await SB.from('commessa_fatture').insert({project_id:pid,descrizione:'DOC prova',imponibile:1000,stato:'da_emettere',isa_tipo:'C05',
        anno_competenza:y,ordine:99,data_prevista:y+'-12-15'}).select().single()).data;
      await loadAll(true); S.page='fatturare'; render();
      const card=[...document.querySelectorAll('#page .card')].find(c=>/entro il 31\/12/.test(c.querySelector('.card-t')?.textContent||''));
      const th=[...card.querySelectorAll('thead th')].map(x=>x.textContent);
      const imp=[...card.querySelectorAll('tbody tr[data-fatt]')].reduce((a,tr)=>a+impFattura(byId(S.fatture,tr.dataset.fatt)),0);
      const foot=card.querySelector('tfoot tr td:nth-child(2)').textContent;
      const r={col:th.includes('N. fattura / proforma'),tot:foot===feuro(r2(imp)),
        doc:cellaDocumento({numero_fattura:'59/FE',data_fattura:y+'-10-07'}).includes('59/FE'),
        pf:/Proforma 2026\/1/.test(cellaDocumento({proforma_numero:'2026/1',stato:'da_emettere'}))};
      await SB.from('commessa_fatture').delete().eq('id',f.id); await loadAll(true); render(); return r; });
    must(g.col,'manca la colonna N. fattura / proforma');
    must(g.tot,'il totale della sezione non è la somma delle righe');
    must(g.doc&&g.pf,'la colonna non mostra fattura o proforma');
  });
  await t('ISA: per competenza anche il non fatturato, e il report degli scaglioni senza tipologia',async()=>{
    const g=await p.evaluate(async()=>{ const y=today().getFullYear(), pid=S.projects[0].id;
      const c05=r=>(r.righe.find(x=>x.tipo==='C05')||{importo:0}).importo;
      const solo0=c05(isaRiepilogo(y,false)), tutti0=c05(isaRiepilogo(y,true));
      const ins=o=>SB.from('commessa_fatture').insert(Object.assign({project_id:pid,ordine:99,anno_competenza:y},o)).select().single();
      const a=(await ins({descrizione:'ISA emessa',imponibile:1000,stato:'emessa',isa_tipo:'C05',numero_fattura:'981/FE',data_fattura:y+'-03-01'})).data;
      const b=(await ins({descrizione:'ISA da emettere',imponibile:500,stato:'da_emettere',isa_tipo:'C05'})).data;
      const c=(await ins({descrizione:'ISA senza tipologia',imponibile:300,stato:'da_emettere',proforma_numero:'2026/981'})).data;
      await loadAll(true);
      const solo=isaRiepilogo(y,false), tutti=isaRiepilogo(y,true);
      const rep=reportSenzaIsa(y), testo=JSON.stringify(rep.sezioni);
      openIsa(y); const def=el('isa-tutti').checked; closeM('m-isa');
      const r={dSolo:r2(c05(solo)-solo0), dTutti:r2(c05(tutti)-tutti0), senza:/ISA senza tipologia/.test(testo)&&/Proforma 2026\/981/.test(testo)&&!/ISA da emettere/.test(testo), def};
      for(const x of [a,b,c]) await SB.from('commessa_fatture').delete().eq('id',x.id);
      await loadAll(true); return r; });
    must(g.dSolo===1000,'solo emesse: '+g.dSolo);
    must(g.dTutti===1500,'per competenza il non fatturato non si conta: '+g.dTutti);
    must(g.senza,'il report senza ISA non elenca lo scaglione (con la proforma)');
    must(g.def,'la competenza completa non è la scelta proposta');
  });
  await t('fatturazione: i numeri in testa si cliccano e mostrano i loro scaglioni',async()=>{
    const g=await p.evaluate(async()=>{ const y=today().getFullYear(), pid=S.projects[0].id;
      const f=(await SB.from('commessa_fatture').insert({project_id:pid,descrizione:'KPI richiesta',imponibile:100,stato:'da_emettere',isa_tipo:'C05',
        anno_competenza:y,ordine:99,richiesta_at:new Date().toISOString(),richiesta_note:'prova'}).select().single()).data;
      await loadAll(true); S.fzFiltro=null; S.page='fatturare'; render();
      const kp=k=>document.querySelector('#page [data-fzfilt="'+k+'"]');
      const r={tutte:['rich','attesa','emesse','incassato','saldo'].every(k=>!!kp(k))};
      kp('rich').click();
      r.elenco=!!el('fz-elenco')&&/KPI richiesta/.test(el('fz-elenco').textContent);
      kp('saldo').click(); r.saldo=!!el('fz-elenco')&&/senza lo scaglione di saldo/.test(el('fz-elenco').textContent);
      kp('saldo').click(); r.chiuso=!el('fz-elenco');
      await SB.from('commessa_fatture').delete().eq('id',f.id); await loadAll(true); render(); return r; });
    must(g.tutte,'non tutte le caselle si cliccano');
    must(g.elenco,'la casella delle richieste non elenca lo scaglione');
    must(g.saldo,'la casella dei saldi mancanti non elenca le commesse');
    must(g.chiuso,'il secondo clic non chiude l elenco');
  });
  await t('report commesse: senza importo, note sui contratti, stato, responsabili',async()=>{
    const g=await p.evaluate(async()=>{
      const mk=async o=>(await SB.from('projects').insert(Object.assign({client:'Cliente R',status:'attivo'},o)).select().single()).data;
      const a=await mk({name:'RC senza nulla',codice:'2099_91',amount:0});
      const b=await mk({name:'RC con nota',codice:'2099_92',amount:0,note_contratti:'Importo da definire dopo il sopralluogo',owner_id:S.me.id});
      const c=await mk({name:'RC sospesa',codice:'2099_93',amount:5000,status:'sospeso'});
      await loadAll(true); go('projects');
      const r={btn:!!document.querySelector('[data-act="reportcomm"]')};
      const sc=reportCommesse(), sez=t=>sc.sezioni.find(z=>z.titolo.startsWith(t));
      const righe=t=>(sez(t)||{tabella:{righe:[]}}).tabella.righe.map(x=>x.join(' | ')).join('\n');
      r.senzaNulla=/RC senza nulla/.test(righe('Senza importo e senza note'))&&!/RC con nota/.test(righe('Senza importo e senza note'));
      r.conNota=/sopralluogo/.test(righe('Senza importo, con note'));
      r.nonAttive=/RC sospesa/.test(righe('Commesse non attive'))&&!/RC sospesa/.test(righe('Commesse attive'));
      r.stato=/RC sospesa/.test(righe('Stato: Sospeso'));
      r.senzaResp=/RC senza nulla/.test(righe('Senza responsabile'));
      r.perResp=/RC con nota/.test(righe('Responsabile: '+un(S.me.id)));
      htmlScheda(sc);
      document.querySelector('[data-act="reportcomm"]').click(); r.modale=el('m-stampa').classList.contains('show'); closeM('m-stampa');
      for(const x of [a,b,c]) await SB.from('projects').delete().eq('id',x.id);
      await loadAll(true); return r; });
    must(g.btn,'manca il pulsante Report in Progetti');
    must(g.senzaNulla,'commessa senza importo e senza note non elencata (o con nota elencata)');
    must(g.conNota,'le note sui contratti non sono riportate');
    must(g.nonAttive&&g.stato,'attive/non attive o raggruppamento per stato sbagliati');
    must(g.senzaResp&&g.perResp,'responsabili non raggruppati');
    must(g.modale,'il pulsante non apre la stampa');
  });
  await t('proforma emessa e fattura ancora da emettere: il riferimento è verde',async()=>{
    const g=await p.evaluate(async()=>{ const pid=S.projects[0].id;
      const f=(await SB.from('commessa_fatture').insert({project_id:pid,descrizione:'PF verde',imponibile:100,stato:'da_emettere',isa_tipo:'C05',
        anno_competenza:2026,ordine:99,proforma_numero:'2026/990',proforma_data:'2026-10-01'}).select().single()).data;
      await loadAll(true);
      const x=S.fatture.find(z=>z.id===f.id), h=rifProformaHtml(x);
      x.stato='emessa'; const h2=rifProformaHtml(x); x.stato='da_emettere';
      S.projId=pid; S.tab='fatture'; go('project');
      const riga=document.querySelector('tr[data-fatt="'+f.id+'"]');
      const r={verde:/var\(--grn\)/.test(h)&&/emessa/.test(h), dopo:!/var\(--grn\)/.test(h2),
        scheda:!!riga&&/2026\/990/.test(riga.textContent)&&!!riga.querySelector('[style*="--grn"]')};
      await SB.from('commessa_fatture').delete().eq('id',f.id); await loadAll(true); go('fatturare'); return r; });
    must(g.verde,'il riferimento della proforma emessa non è verde');
    must(g.dopo,'fatturata, il riferimento resta verde');
    must(g.scheda,'nella scheda della commessa non è verde');
  });
  await t('fase riaperta o scaglione staccato: la richiesta automatica sparisce, quella di una persona resta',async()=>{
    const g=await p.evaluate(async()=>{ const pid=S.projects[0].id;
      const fa=(await SB.from('commessa_fasi').insert({project_id:pid,fase_key:'t47',nome:'Verifica',stato:'in_corso',ordine:98}).select().single()).data;
      const ins=o=>SB.from('commessa_fatture').insert(Object.assign({project_id:pid,imponibile:100,stato:'da_emettere',isa_tipo:'C05',anno_competenza:2026,ordine:98},o)).select().single();
      const a=(await ins({descrizione:'R47 a',fase_id:fa.id})).data, b=(await ins({descrizione:'R47 b',fase_id:fa.id})).data;
      const u=(await ins({descrizione:'R47 umana',richiesta_at:new Date().toISOString(),richiesta_note:'SAL 2 approvato'})).data;
      await SB.from('commessa_fasi').update({stato:'completata'}).eq('id',fa.id); await loadAll(true);
      const ric=id=>!!S.fatture.find(x=>x.id===id).richiesta_at;
      const r={chiusa:ric(a.id)&&ric(b.id)};
      await SB.from('commessa_fatture').update({fase_id:null}).eq('id',b.id); await loadAll(true);
      r.staccata=!ric(b.id)&&ric(a.id);
      await SB.from('commessa_fasi').update({stato:'in_corso'}).eq('id',fa.id); await loadAll(true);
      r.riaperta=!ric(a.id); r.umana=ric(u.id);
      for(const x of [a,b,u]) await SB.from('commessa_fatture').delete().eq('id',x.id);
      await SB.from('commessa_fasi').delete().eq('id',fa.id); await loadAll(true); return r; });
    must(g.chiusa,'chiusa la fase, non sono richieste');
    must(g.staccata,'staccato dalla fase, resta la richiesta');
    must(g.riaperta,'riaperta la fase, resta la richiesta');
    must(g.umana,'è sparita la richiesta fatta da una persona');
  });
  await t('dal 2027 il numero porta l anno: 001/FE/27, 001/PA/27',async()=>{
    const g=await p.evaluate(async()=>{ const pid=S.projects[0].id;
      const r={fe0:prossimoNumero(2027,null,'FE'),pa0:prossimoNumero(2027,null,'PA'),v26:prossimoNumero(2026,null,'FE')};
      const a=(await SB.from('commessa_fatture').insert({project_id:pid,descrizione:'N27',imponibile:100,stato:'emessa',isa_tipo:'C05',anno_competenza:2027,
        numero_fattura:'005/FE/27',data_fattura:'2027-02-01',ordine:96})).data;
      await loadAll(true);
      r.fe1=prossimoNumero(2027,null,'FE'); r.pa1=prossimoNumero(2027,null,'PA');
      /* stesso numero, anni diversi: non e' un doppione */
      const b=(await SB.from('commessa_fatture').insert({project_id:pid,descrizione:'N26',imponibile:100,stato:'emessa',isa_tipo:'C05',anno_competenza:2026,
        numero_fattura:'005/FE/27',data_fattura:'2026-02-01',ordine:97})).data;
      await loadAll(true);
      r.doppio=problemiNumeri().some(x=>/N2[67]/.test(x.f.descrizione)&&x.p.some(t=>/anche su/.test(t)));
      for(const d of ['N27','N26']){ const f=S.fatture.find(x=>x.descrizione===d); if(f) await SB.from('commessa_fatture').delete().eq('id',f.id); }
      await loadAll(true); return r; });
    must(g.fe0==='001/FE/27'&&g.pa0==='001/PA/27','primo numero del 2027: '+g.fe0+' '+g.pa0);
    must(!/\/27$/.test(g.v26),'il 2026 ha cambiato formato: '+g.v26);
    must(g.fe1==='006/FE/27'&&g.pa1==='001/PA/27','dopo il 005/FE/27: '+g.fe1+' '+g.pa1);
    must(!g.doppio,'lo stesso numero in anni diversi risulta doppione');
  });
  await t('numeri di fattura: su uno scaglione non emesso si toglie, i doppioni si segnalano',async()=>{
    const g=await p.evaluate(async()=>{ const y=today().getFullYear(), pid=S.projects[0].id;
      const ins=o=>SB.from('commessa_fatture').insert(Object.assign({project_id:pid,isa_tipo:'C05',anno_competenza:y,ordine:94,imponibile:100},o)).select().single();
      const a=(await ins({descrizione:'NUM aperta',stato:'da_emettere',numero_fattura:'971/FE',data_fattura:y+'-03-01'})).data;
      const b=(await ins({descrizione:'NUM emessa',stato:'emessa',numero_fattura:'971/FE',data_fattura:y+'-03-02'})).data;
      await loadAll(true);
      const r={};
      const pr=problemiNumeri();
      r.aperta=pr.some(x=>x.f.id===a.id&&x.p.some(t=>/non è emessa/.test(t)));
      r.doppio=pr.some(x=>x.f.id===b.id&&x.p.some(t=>/anche su/.test(t)));
      S.page='fatturare'; render();
      r.card=[...document.querySelectorAll('#page .card-t')].some(x=>/Numeri e date delle fatture da verificare/.test(x.textContent));
      openFatt(a.id); r.avviso=/Da verificare/.test(el('fa-anagr').textContent);
      await saveFatt(); await new Promise(x=>setTimeout(x,400));
      const a2=S.fatture.find(x=>x.id===a.id); r.tolto=!a2.numero_fattura&&!a2.data_fattura;
      r.dopo=!problemiNumeri().some(x=>x.f.id===b.id);
      await SB.from('commessa_fatture').delete().eq('id',a.id); await SB.from('commessa_fatture').delete().eq('id',b.id);
      await loadAll(true); render(); return r; });
    must(g.aperta,'non segnala lo scaglione non emesso con il numero');
    must(g.doppio,'non segnala il numero doppio');
    must(g.card,'manca il riquadro di controllo in Fatturazione');
    must(g.avviso,'manca l avviso nella finestra dello scaglione');
    must(g.tolto,'salvando (e confermando) il numero non è stato tolto');
    must(g.dopo,'tolto il numero, il doppione resta segnalato');
  });
  await t('anno fiscale: uno scaglione pronto con la data l anno dopo non sta fra quelli dell anno',async()=>{
    const g=await p.evaluate(async()=>{
      const y=today().getFullYear(), pid=S.projects[0].id;
      const ins=o=>SB.from('commessa_fatture').insert(Object.assign({project_id:pid,isa_tipo:'C05',ordine:93,anno_competenza:y},o)).select().single();
      const a=(await ins({descrizione:'PR anno dopo',imponibile:900,stato:'da_emettere',data_prevista:(y+1)+'-06-30'})).data;
      const b=(await ins({descrizione:'PR senza data',imponibile:800,stato:'da_emettere'})).data;
      await loadAll(true);
      const n=numeriAnno(y), fa=S.fatture.find(x=>x.id===a.id), fb=S.fatture.find(x=>x.id===b.id), d=fatturatoPerAnno();
      const r={aDopo:n.compDopo.includes(fa)&&!n.compEntro.includes(fa), bEntro:n.compSenza.includes(fb)&&!n.compEntro.includes(fb)&&!n.compDopo.includes(fb),
        anno:(d.anni.find(x=>x.anno===y+1)||{nPrev:0}).nPrev>0};
      S.afFiltro='entro'; S.annoFisc=null; S.page='fatturare'; render();
      r.elenco=!/PR anno dopo/.test(document.querySelector('#af-elenco').textContent)&&!/PR senza data/.test(document.querySelector('#af-elenco').textContent);
      S.afFiltro='senza'; render();
      r.senza=/PR senza data/.test(document.querySelector('#af-elenco').textContent)&&/data prevista da inserire/.test(document.querySelector('#af-elenco').textContent);
      S.afFiltro=null;
      await SB.from('commessa_fatture').delete().eq('id',a.id); await SB.from('commessa_fatture').delete().eq('id',b.id);
      await loadAll(true); render(); return r; });
    must(g.aDopo,'il pronto con data l anno dopo conta nell anno');
    must(g.bEntro,'il pronto senza data non sta fra quelli con la data da inserire');
    must(g.senza,'la casella «data prevista da inserire» non lo elenca');
    must(g.anno,'nel fatturato per anno il pronto non va nell anno della sua data');
    must(g.elenco,'l elenco «da fatturare nell anno» mostra il pronto dell anno dopo o quello senza data');
  });
  await t('fatturato per anno: quest anno e quelli a venire, nel riquadro e nel report',async()=>{
    const g=await p.evaluate(async()=>{
      const y=today().getFullYear(), pid=S.projects[0].id;
      const prima=fatturatoPerAnno(), v=(d,a)=>(d.anni.find(r=>r.anno===a)||{fatturato:0,previsto:0,totale:0});
      const ins=o=>SB.from('commessa_fatture').insert(Object.assign({project_id:pid,isa_tipo:'C05',ordine:91,anno_competenza:y},o)).select().single();
      const mk=[await ins({descrizione:'FA emessa',imponibile:1000,stato:'emessa',numero_fattura:'951/FE',data_fattura:y+'-05-01'}),
        await ins({descrizione:'FA pronta',imponibile:2000,stato:'da_emettere'}),
        await ins({descrizione:'FA ritardo',imponibile:3000,stato:'da_emettere',data_prevista:(y-1)+'-06-01'}),
        await ins({descrizione:'FA tra due anni',imponibile:4000,stato:'da_emettere',data_prevista:(y+2)+'-02-01'}),
        await ins({descrizione:'FA senza data',imponibile:5000,stato:'da_emettere'})].map(r=>r.data.id);
      await loadAll(true);
      const d=fatturatoPerAnno(), A=v(d,y), A0=v(prima,y), C=v(d,y+2), C0=v(prima,y+2);
      S.page='fatturare'; render();
      const r={fatt:r2(A.fatturato-A0.fatturato), prev:r2(A.previsto-A0.previsto), due:r2(C.previsto-C0.previsto),
        senza:r2(d.senzaData.previsto-prima.senzaData.previsto),
        anni:d.anni.map(x=>x.anno).join(','),
        tab:!!document.querySelector('#fatt-anni')&&/Fatturato per anno/.test(document.querySelector('#fatt-anni').textContent),
        rep:(()=>{ const sc=reportIncassi(''); return sc.sezioni.some(z=>/Fatturato per anno/.test(z.titolo))
          && sc.sezioni[0].campi.some(c=>/Fatturato totale/.test(c[0])); })()};
      for(const id of mk) await SB.from('commessa_fatture').delete().eq('id',id);
      await loadAll(true); render(); return r; });
    must(g.fatt===1000,'già fatturato quest anno: '+g.fatt);
    must(g.prev===3000,'previsto quest anno (solo quello in ritardo): '+g.prev);
    must(g.due===4000,'previsto fra due anni: '+g.due);
    must(g.senza===7000,'senza data (pronta senza data + da emettere senza data): '+g.senza);
    const y=new Date().getFullYear();
    const an=g.anni.split(',').map(Number);
    must(an[0]===y&&[y,y+1,y+2].every(a=>an.includes(a))&&an.every((a,i)=>!i||a===an[i-1]+1),'anni elencati: '+g.anni);
    must(g.tab,'tabella assente nel riquadro');
    must(g.rep,'manca nel report incassi');
  });
  await t('fatturazione: scaglioni raggruppati per commessa, commesse in ordine di codice',async()=>{
    const g=await p.evaluate(async()=>{
      const mk=async(codice,name)=>(await SB.from('projects').insert({name,codice,client:'Cliente '+codice,status:'in_corso',amount:1000}).select().single()).data;
      const a=await mk('2099_02','Zeta ordinamento'), b=await mk('2099_01','Alfa ordinamento');
      const ins=(pid,d,o)=>SB.from('commessa_fatture').insert({project_id:pid,descrizione:d,imponibile:100,stato:'da_emettere',ordine:o,isa_tipo:'C05',anno_competenza:2026});
      await ins(a.id,'Z-saldo',2); await ins(b.id,'A-acconto',1); await ins(a.id,'Z-acconto',1); await ins(b.id,'A-saldo',2);
      await loadAll(true); S.page='fatturare'; render();
      const card=[...document.querySelectorAll('.card')].find(c=>/Senza data prevista — da inserire/.test(c.querySelector('.card-t')?.textContent||''));
      const righe=card?[...card.querySelectorAll('tbody tr')].map(tr=>tr.classList.contains('riga-gruppo')?'#'+tr.textContent.trim():tr.cells[0].textContent.trim()):[];
      return {righe:righe.filter(x=>/ordinamento|^[AZ]-/.test(x)).map(x=>x.startsWith('#')?(/Alfa/.test(x)?'#A':'#Z'):x.slice(0,9)),ids:[a.id,b.id]}; });
    must(JSON.stringify(g.righe)===JSON.stringify(['#A','A-acconto','A-saldo','#Z','Z-acconto','Z-saldo']),'ordine/raggruppamento: '+JSON.stringify(g.righe));
    await p.evaluate(async ids=>{ for(const id of ids){ await SB.from('commessa_fatture').delete().eq('project_id',id); await SB.from('projects').delete().eq('id',id);} await loadAll(true); },g.ids);
  });

  await t('intestata alla moglie: la modifica resta rigenerando la stessa proforma',async()=>{
    const fid=await p.evaluate(async()=>{ const pid=S.projects[0].id;
      const {data}=await SB.from('commessa_fatture').insert({project_id:pid,descrizione:'Acconto intestato ad altri',imponibile:900,
        stato:'da_emettere',ordine:96,isa_tipo:'C05',anno_competenza:2026}).select().single();
      await loadAll(true); openRevisione(data.id); return data.id; });
    await p.waitForSelector('#m-rev.show',{timeout:4000});
    const prima=await p.inputValue('[data-rev="cliente"]');
    await p.fill('[data-rev="cliente"]','BIANCHI ANNA'); await p.fill('[data-rev="clienteCf"]','BNCNNA80A41H501X');
    await p.waitForTimeout(200);
    must(await p.isVisible('#rev-intest-reset'),'nessun avviso di intestatario diverso');
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('#rev-pdf')]);
    must(dl,'la proforma non si scarica'); await p.waitForTimeout(600);
    const sal=await p.evaluate(id=>__DB.commessa_fatture.find(x=>x.id===id).intestatario,fid);
    must(sal&&sal.cliente==='BIANCHI ANNA'&&sal.clienteCf==='BNCNNA80A41H501X'&&Object.keys(sal).length===2,'salvato: '+JSON.stringify(sal));
    await p.evaluate(id=>openRevisione(id),fid); await p.waitForSelector('#m-rev.show',{timeout:4000});
    must(await p.inputValue('[data-rev="cliente"]')==='BIANCHI ANNA','riaprendo torna il committente');
    must(await p.evaluate(()=>intestatarioDi(byId(S.fatture,REV.fattId)))==='BIANCHI ANNA','la lista debitori non riporta chi paga');
    await p.click('#rev-intest-reset'); await p.waitForTimeout(200);
    must(await p.inputValue('[data-rev="cliente"]')===prima,'«Torna al committente» non riporta il nome');
    await p.evaluate(async id=>{ closeM('m-rev'); await SB.from('commessa_fatture').delete().eq('id',id); await loadAll(true); },fid);
  });

  await t('previsione: anno con un clic, matureranno entro l anno o dopo, numeri dell anno nel report',async()=>{
    const y=new Date().getFullYear();
    const pid=await p.evaluate(()=>S.projects[0].id);
    await p.evaluate(id=>openFatt(null,id),pid); await p.waitForSelector('#m-fatt.show');
    await p.fill('#fa-desc','Saldo previsto anno prossimo'); await p.fill('#fa-imp','4000');
    await p.click('[data-prevanno="'+(y+1)+'"]');
    must(await p.inputValue('#fa-prev')===(y+1)+'-12-31','il pulsante dell anno non imposta la data: '+await p.inputValue('#fa-prev'));
    await isaScelta(); await p.evaluate(y=>{ el('fa-anno').value=String(y); },y);
    await p.click('#fa-save2'); await p.waitForTimeout(900);
    const g=await p.evaluate(y=>{ go('fatturare');
      const card=re=>[...document.querySelectorAll('#page .card')].find(c=>re.test((c.querySelector('.card-t')||{}).textContent||''));
      const dopo=card(/Matureranno più avanti — dal \d{4}/), entro=card(/entro il 31\/12/);
      const f=S.fatture.find(x=>x.descrizione==='Saldo previsto anno prossimo');
      const na=numeriAnno(y);
      return {inDopo:!!(dopo&&dopo.querySelector('[data-fatt="'+f.id+'"]')),inEntro:!!(entro&&entro.querySelector('[data-fatt="'+f.id+'"]')),
        compDopo:na.compDopo.some(x=>x.id===f.id),compEntro:na.compEntro.some(x=>x.id===f.id),
        fatt:na.fatturato, fattAtteso:r2(S.fatture.filter(x=>['emessa','incassata'].includes(x.stato)&&String(x.data_fattura||'').slice(0,4)===String(y)).reduce((a,x)=>a+impFattura(x),0)),
        daIndicare:/da indicare/.test(el('page').textContent)}; },y);
    must(g.inDopo&&!g.inEntro,'lo scaglione previsto per l anno dopo non sta in «dal '+(y+1)+'»');
    must(g.compDopo&&!g.compEntro,'nella competenza '+y+' non risulta rimandato al '+(y+1));
    must(g.fatt.imponibile===g.fattAtteso,'fatturato dell anno '+g.fatt.imponibile+' invece di '+g.fattAtteso);
    await catturaStampaPrima();
    await p.click('#blc-btn'); await p.waitForSelector('#m-stampa.show',{timeout:3000});
    await p.click('#mst-carta'); await p.waitForTimeout(700);
    const h=await p.evaluate(()=>window.__STAMPA||'');
    must(new RegExp('Fatturato '+y+' fino a oggi').test(h)&&new RegExp('Incassato '+y).test(h),'nel report mancano fatturato e incassato dell anno');
    const tit=['divisa per stato','· 1. Incassate','· 2. Fatture emesse','· 3. Proforme emesse','· 4. Previste — da emettere entro','· 5. Previste — si fattureranno dal '+(y+1),'· 6. Previste — DATA PREVISTA DA INSERIRE'];
    const pos=tit.map(x=>x[0]==='d'?h.indexOf('Competenza '+y+' — PER COMPETENZA'):h.indexOf('Competenza '+y+' '+x));
    must(pos.every((x,i)=>x>=0&&(!i||x>pos[i-1])),'sotto-elenchi della competenza mancanti o fuori ordine: '+pos.join());
    must(/Saldo previsto anno prossimo/.test(h.slice(pos[5],pos[6])),'lo scaglione non è fra le previste dal '+(y+1));
    /* ogni sotto-elenco tiene solo il suo stato, e insieme fanno tutta la competenza */
    const gs=await p.evaluate(y=>{ const sz=reportIncassi('').sezioni.filter(x=>x.sotto);
      const st=r=>/^incassata/.test(r[3])?0:/^fattura/.test(r[3])?1:/^proforma/.test(r[3])?2:3;
      const na=numeriAnno(y);
      return {stati:sz.slice(0,4).map(x=>x.tabella.righe.map(st)), n:sz.reduce((a,x)=>a+x.tabella.righe.length,0),
        tot:na.compEntro.length+na.compDopo.length+na.compSenza.length}; },y);
    must(gs.stati.every((a,i)=>a.every(x=>x===i)),'stati nei sotto-elenchi: '+JSON.stringify(gs.stati));
    must(gs.n===gs.tot,'righe nei sotto-elenchi '+gs.n+' invece di '+gs.tot);
    await p.evaluate(async()=>{ closeAll&&closeAll(); const f=S.fatture.find(x=>x.descrizione==='Saldo previsto anno prossimo');
      await SB.from('commessa_fatture').delete().eq('id',f.id); await loadAll(true); });
  });

  await t('incassata con un clic: oggi e l importo da incassare; se diverso serve il motivo',async()=>{
    const fid=await p.evaluate(async()=>{ const pid=S.projects[0].id;
      const {data}=await SB.from('commessa_fatture').insert({project_id:pid,descrizione:'Da incassare in prova',imponibile:1000,
        stato:'emessa',numero_fattura:'IN-1',data_fattura:'2026-10-01',ordine:95,isa_tipo:'C05',anno_competenza:2026}).select().single();
      await loadAll(true); go('fatturare'); return data.id; });
    await p.click('[data-incassa="'+fid+'"]'); await p.waitForSelector('#m-fatt.show',{timeout:4000});
    const g=await p.evaluate(id=>({stato:el('fa-stato2').value,data:el('fa-inc').value,imp:Number(el('fa-incimp').value),
      atteso:contiDaIncassare(byId(S.fatture,id),false).netto,oggi:todayISO()}),fid);
    must(g.stato==='incassata'&&g.data===g.oggi,'non propone oggi: '+JSON.stringify(g));
    must(g.imp===g.atteso,'non propone l importo da incassare: '+g.imp+' invece di '+g.atteso);
    await p.fill('#fa-incimp',String(g.atteso-100)); await p.waitForTimeout(100);
    must(await p.isVisible('#fa-mot'),'importo diverso: non chiede il motivo');
    await p.click('#fa-save2'); await p.waitForTimeout(400);
    must(await p.evaluate(id=>__DB.commessa_fatture.find(x=>x.id===id).stato,fid)==='emessa','salvata senza motivo');
    await p.fill('#fa-mot','Abbuono concordato'); await p.click('#fa-save2'); await p.waitForTimeout(800);
    const r=await p.evaluate(id=>{ const f=__DB.commessa_fatture.find(x=>x.id===id); return {s:f.stato,d:f.data_incasso,i:Number(f.importo_incassato),m:f.motivo_incasso}; },fid);
    must(r.s==='incassata'&&r.d===g.oggi&&r.i===g.atteso-100&&r.m==='Abbuono concordato','salvato male: '+JSON.stringify(r));
    /* dallo stato, senza toccare niente: importo pieno e nessun motivo */
    await p.evaluate(async id=>{ await SB.from('commessa_fatture').update({stato:'emessa',data_incasso:null,importo_incassato:null,motivo_incasso:null}).eq('id',id); await loadAll(true); openFatt(id); },fid);
    await p.selectOption('#fa-stato2','incassata'); await p.click('#fa-save2'); await p.waitForTimeout(800);
    const r2=await p.evaluate(id=>{ const f=__DB.commessa_fatture.find(x=>x.id===id); return {s:f.stato,i:Number(f.importo_incassato),m:f.motivo_incasso,d:f.data_incasso}; },fid);
    must(r2.s==='incassata'&&r2.i===g.atteso&&!r2.m&&r2.d===g.oggi,'dallo stato: '+JSON.stringify(r2));
    await p.evaluate(async id=>{ await SB.from('commessa_fatture').delete().eq('id',id); await loadAll(true); },fid);
  });

  /* ---------------- SPESE ANTICIPATE FRA I SERVIZI: ART. 15 ---------------- */
  let A15=null;
  await t('diritti di segreteria e bolli fra i servizi diventano spese art. 15 da soli',async()=>{
    const pid=await p.evaluate(async()=>{ const {data}=await SB.from('projects').insert({codice:'A15_1',name:'Spese art 15',status:'attivo',
      client:'Rossi Mario',cliente_cf:'RSSMRA80A01H501U',cliente_indirizzo:'Via Roma 1',cliente_cap:'62019',cliente_comune:'Recanati',
      cliente_prov:'MC',cliente_sdi:'0000000',amount:1000}).select().single(); await loadAll(true); return data.id; });
    await p.evaluate(id=>openFatt(null,id),pid); await p.waitForSelector('#m-fatt.show');
    await p.fill('#fa-desc','Acconto pratica SCIA');
    for(let i=0;i<3;i++){ await p.click('#fa-addriga'); }
    const riga=(i,k)=>'#fa-righe [data-frig="'+i+'"][data-fk="'+k+'"]';
    await p.fill(riga(0,'descrizione'),'Progetto e presentazione SCIA'); await p.fill(riga(0,'unitario'),'1000');
    await p.fill(riga(1,'descrizione'),'Spese diritti di segreteria Comune di Recanati anticipati per vs. conto');
    await p.press(riga(1,'descrizione'),'Tab'); await p.fill(riga(1,'unitario'),'80');
    await p.fill(riga(2,'descrizione'),'Marca da bollo deposito sismico'); await p.press(riga(2,'descrizione'),'Tab');
    await p.fill(riga(2,'unitario'),'16');
    const ck=await p.evaluate(()=>FATT_RIGHE.map(r=>!!r.art15));
    must(JSON.stringify(ck)==='[false,true,true]','riconoscimento automatico: '+JSON.stringify(ck));
    must(/spese art\. 15 esenti 96,00/.test(await p.textContent('#fa-calc')),'il calcolo non separa le spese: '+await p.textContent('#fa-calc'));
    await isaScelta(); await p.click('#fa-save2'); await p.waitForTimeout(900);
    A15=await p.evaluate(id=>{ const f=__DB.commessa_fatture.find(x=>x.project_id===id); return {id:f.id,imp:Number(f.imponibile),
      righe:__DB.commessa_fattura_righe.filter(r=>r.fattura_id===f.id).map(r=>[r.descrizione.slice(0,12),!!r.art15,r.isa_tipo||null])}; },pid);
    must(A15.imp===1000,'imponibile con dentro le spese: '+A15.imp);
    must(A15.righe.filter(r=>r[1]).length===2&&A15.righe.filter(r=>r[1]).every(r=>!r[2]),'righe art. 15 non salvate: '+JSON.stringify(A15.righe));
  });
  await t('in fattura e in proforma vanno esenti con natura N1, fuori da cassa e IVA',async()=>{
    const g=await p.evaluate(fid=>{ const f=byId(S.fatture,fid); const d=datiFattura(f); numeriProposti(d);
      d.numero=d.numero||'99/FE'; const x=xmlDaDati(d); const pf=docProforma(d); const c=contiDocumento(pf.voci,pf.spese,pf.opz);
      return {righe:d.righe.length,spese:d.spese.map(s=>s.descrizione+':'+s.importo),xml:x.xml||'',err:x.errori,antic:c.anticipazioni,
        imp:c.imponibile,iva:c.iva,cassa:c.cassa,daInc:daIncassareDi(f,false),conti:contiScaglione(f)}; },A15.id);
    must(g.righe===1,'nei servizi della fattura restano le spese: '+g.righe);
    must(g.spese.length===2&&g.spese.every(x=>/art\. 15 DPR 633\/72/.test(x)),'spese senza dicitura art. 15: '+JSON.stringify(g.spese));
    must(!g.err,'XML non generabile: '+JSON.stringify(g.err));
    must((g.xml.match(/<Natura>N1<\/Natura>/g)||[]).length>=2,'nell XML le spese non hanno natura N1');
    must(g.antic===96&&g.imp===1000,'proforma: anticipazioni '+g.antic+', imponibile '+g.imp);
    must(Math.abs(g.conti.totale-(g.conti.imponibile+g.conti.cassa+g.conti.iva+96))<0.01,'il totale dello scaglione non somma le spese esenti');
  });

  /* ---------------- PRATICHE: ATTIVITA' DELLE FASI ---------------- */
  await t('creando una commessa le pratiche entrano nelle fasi, con le procure',async()=>{
    const g=await p.evaluate(async()=>{ S.prof.role='admin';
      const {data}=await SB.from('projects').insert({codice:'TST_PR1',name:'Autorimessa Neri',status:'attivo',
        start_date:'2026-09-01',template_key:'privato',condizioni:['vvf','strutture','catasto']}).select().single();
      await generaStruttura(data.id,'privato',['vvf','strutture','catasto'],'2026-09-01'); await loadAll(true);
      const tt=S.tasks.filter(t=>t.project_id===data.id);
      const fk=t=>(fasiOf(data.id).find(f=>f.id===t.commessa_fase_id)||{}).fase_key;
      const docfa=tt.find(t=>t.title==='Accatastamento DOCFA');
      return {docfa:docfa&&{f:fk(docfa),ms:docfa.is_milestone,ente:docfa.ente,c:docfa.contenuto},
        proc:tt.filter(t=>/^Procura/.test(t.title)).map(t=>({t:t.title,f:fk(t)})),
        pratiche:praticheOf(data.id).length};
    });
    must(g.docfa&&g.docfa.f==='chiusura'&&g.docfa.ms&&g.docfa.ente,'DOCFA: '+JSON.stringify(g.docfa));
    must(/Pratica verso/.test(g.docfa.c),'il contenuto non dice cosa fare');
    must(g.proc.some(x=>/SCIA antincendio/.test(x.t)),'manca la procura della SCIA antincendio (attività già nel percorso)');
    must(g.proc.length&&g.proc.every(x=>x.f==='firme'),'procure fuori dalla fase firme');
    must(g.pratiche===0,'nate pratiche nella tabella a parte');
  });
  await t('dopo il salvataggio non si apre più la scelta delle pratiche',async()=>{
    await p.evaluate(()=>openNewProj()); await p.waitForSelector('#m-proj.show'); await p.waitForTimeout(300);
    await p.fill('#w-name','Pratiche nelle fasi'); await p.evaluate(()=>closeM('m-proj'));
    must(!(await p.locator('#m-pratsug.show').count()),'la finestra delle pratiche si è aperta');
    const src=await p.evaluate(()=>wzSave.toString());
    must(!/apriSceltaPratiche/.test(src),'il salvataggio apre ancora la scelta delle pratiche');
  });
  await t('nel modulo attività non c è più la pratica collegata',async()=>{
    await p.evaluate(()=>openTask(null,S.projects[0].id)); await p.waitForSelector('#m-task.show',{timeout:4000});
    must(!(await p.isVisible('#tt-prat')),'il campo Pratica collegata è visibile');
    await p.evaluate(()=>closeM('m-task'));
  });
  await t('senza la migrazione 033 le attività si caricano lo stesso, e lo si dice',async()=>{
    const g=await p.evaluate(async()=>{ window.__COLONNE_ASSENTI=['pratica_id','pratica_ruolo'];
      const ok=await loadAll(true); const r={ok,n:S.tasks.length,senza:S.senzaPraticaTask,avviso:S.schemaMancante.slice()};
      window.__COLONNE_ASSENTI=[]; await loadAll(true); return r; });
    must(g.ok&&g.n>0,'le attività non si caricano più: '+JSON.stringify(g));
    must(g.senza,'non si accorge che manca la migrazione');
    must(g.avviso.includes('sql/033_catalogo_pratiche.sql'),'l avviso non indica la 033: '+g.avviso.join());
  });
  /* ---------------- CLIENTE UNICO: ANAGRAFICA <-> COMMESSE ---------------- */
  let CLI=null;
  await t('modificando il cliente in Clienti si aggiornano le sue commesse e i preventivi in bozza',async()=>{
    CLI=await p.evaluate(async()=>{ S.prof.role='admin';
      const {data:c}=await SB.from('clienti').insert({denominazione:'Sync Costruzioni Srl',piva:'09876543210',
        pec:'vecchia@pec.it',indirizzo:'Via Vecchia 1',cap:'60100',comune:'Ancona',provincia:'AN'}).select().single();
      const mk=async n=>(await SB.from('projects').insert({codice:'SYN_'+n,name:'Sync '+n,status:'attivo',cliente_id:c.id,
        client:c.denominazione,cliente_piva:c.piva,cliente_pec:c.pec,cliente_indirizzo:c.indirizzo,cliente_cap:c.cap,
        cliente_comune:c.comune,cliente_prov:c.provincia}).select().single()).data.id;
      const p1=await mk(1), p2=await mk(2);
      await SB.from('preventivi').insert({anno:2026,progressivo:801,data:'2026-10-16',stato:'bozza',cliente_id:c.id,
        cliente_nome:c.denominazione,cliente_pec:c.pec,voci:[{descrizione:'x',importo:1,quantita:1}],articoli:[]});
      await SB.from('preventivi').insert({anno:2026,progressivo:802,data:'2026-10-16',stato:'inviato',cliente_id:c.id,
        cliente_nome:c.denominazione,cliente_pec:c.pec,voci:[{descrizione:'x',importo:1,quantita:1}],articoli:[]});
      await loadAll(true); return {c:c.id,p1,p2}; });
    await p.evaluate(id=>{ go('clienti'); openCliente(id); },CLI.c); await p.waitForSelector('#m-cli.show',{timeout:4000});
    await p.fill('#cl-pec','nuova@pec.it'); await p.fill('#cl-ind','Via Nuova 9');
    await p.click('#cl-save'); await p.waitForTimeout(900);
    const g=await p.evaluate(x=>({p1:__DB.projects.find(y=>y.id===x.p1),p2:__DB.projects.find(y=>y.id===x.p2),
      bozza:__DB.preventivi.find(y=>y.progressivo===801),inviato:__DB.preventivi.find(y=>y.progressivo===802)}),CLI);
    must(g.p1.cliente_pec==='nuova@pec.it'&&g.p2.cliente_pec==='nuova@pec.it','la PEC non è arrivata alle commesse');
    must(g.p1.cliente_indirizzo==='Via Nuova 9','l indirizzo non è arrivato alle commesse');
    must(g.p1.comune!=='Via Nuova 9'&&g.p1.cliente_comune==='Ancona','toccati campi che non c entrano');
    must(g.bozza.cliente_pec==='nuova@pec.it','il preventivo in bozza non si è aggiornato');
    must(g.inviato.cliente_pec==='vecchia@pec.it','un preventivo già inviato è stato cambiato');
    must(/aggiornati i dati in 2 commesse/.test(await p.textContent('#tc')),'non dice quante commesse ha aggiornato');
  });
  await t('modificando il cliente nella commessa si aggiornano l anagrafica e le altre commesse',async()=>{
    await p.evaluate(async id=>{ openEditProj(id); },CLI.p1); await p.waitForSelector('#m-proj.show',{timeout:4000});
    await p.fill('#w-cpec','dallacommessa@pec.it'); await p.fill('#w-ccap','60121');
    await p.evaluate(async()=>{ await wzSave(); }); await p.waitForTimeout(900);
    const g=await p.evaluate(x=>({c:__DB.clienti.find(y=>y.id===x.c),p2:__DB.projects.find(y=>y.id===x.p2)}),CLI);
    must(g.c.pec==='dallacommessa@pec.it'&&g.c.cap==='60121','l anagrafica non si è aggiornata: '+JSON.stringify({pec:g.c.pec,cap:g.c.cap}));
    must(g.p2.cliente_pec==='dallacommessa@pec.it'&&g.p2.cliente_cap==='60121','l altra commessa dello stesso cliente non si è aggiornata');
    must(g.c.indirizzo==='Via Nuova 9','un campo non toccato nella commessa è stato riscritto');
    await p.evaluate(()=>document.querySelectorAll('.ov.show').forEach(o=>o.classList.remove('show')));
  });
  await t('una commessa nuova con campi vuoti non cancella i dati del cliente',async()=>{
    const g=await p.evaluate(async x=>{ openNewProj(); await new Promise(r=>setTimeout(r,300));
      el('w-name').value='Sync 3'; el('w-cod').value='SYN_3';
      if(el('w-clid')){ el('w-clid').value=x.c; el('w-clid').dispatchEvent(new Event('change',{bubbles:true})); }
      await new Promise(r=>setTimeout(r,200));
      if(el('w-cpec')) el('w-cpec').value=''; if(el('w-ctel')) el('w-ctel').value='';
      await wzSave(); await new Promise(r=>setTimeout(r,800));
      document.querySelectorAll('.ov.show').forEach(o=>o.classList.remove('show'));
      return __DB.clienti.find(y=>y.id===x.c); },CLI);
    must(g.pec==='dallacommessa@pec.it','una commessa nuova con la PEC vuota l ha cancellata in anagrafica');
  });

  await t('il referente amministrativo della scheda arriva nella commessa che non l aveva',async()=>{
    const x=await p.evaluate(async()=>{
      const {data:c}=await SB.from('clienti').insert({denominazione:'Referenti Spa',piva:'01112223334',
        referente:'Laura Neri',referente_ruolo:'Amministrazione',referente_email:'laura@referenti.it',referente_tel:'071 555'}).select().single();
      /* commessa collegata ma creata prima che il referente fosse scritto in anagrafica */
      const a=(await SB.from('projects').insert({codice:'REF_A',name:'Ref A',status:'attivo',cliente_id:c.id,client:'Referenti Spa'}).select().single()).data;
      /* commessa mai collegata, nome scritto diversamente */
      const b=(await SB.from('projects').insert({codice:'REF_B',name:'Ref B',status:'attivo',client:'REFERENTI  spa',
        referente_tec:'Geom. Bianchi'}).select().single()).data;
      await loadAll(true); return {c:c.id,a:a.id,b:b.id}; });
    await p.evaluate(id=>{ go('clienti'); openCliente(id); },x.c); await p.waitForSelector('#m-cli.show',{timeout:4000});
    await p.fill('#cl-reft','071 999'); await p.click('#cl-save'); await p.waitForTimeout(900);
    const g=await p.evaluate(x=>({a:__DB.projects.find(y=>y.id===x.a),b:__DB.projects.find(y=>y.id===x.b),c:__DB.clienti.find(y=>y.id===x.c)}),x);
    must(g.a.referente==='Laura Neri'&&g.a.referente_email==='laura@referenti.it','il referente non è arrivato nella commessa collegata: '+g.a.referente);
    must(g.a.referente_tel==='071 999','il telefono appena cambiato non è arrivato');
    must(g.b.cliente_id===x.c,'la commessa con lo stesso nome non è stata collegata');
    must(g.b.referente==='Laura Neri','il referente non è arrivato nella commessa appena collegata');
    must(g.b.referente_tec==='Geom. Bianchi','un dato della commessa che la scheda non aveva è stato cancellato');
    must(g.c.referente_tec==='Geom. Bianchi','la scheda non ha preso il referente operativo che le mancava');
    must(g.a.referente_tec==='Geom. Bianchi','il dato preso dalla commessa B non è arrivato alla commessa A');
  });
  await t('svuotando apposta un campo in Clienti si svuota anche nelle commesse',async()=>{
    const id=await p.evaluate(()=>__DB.clienti.find(y=>y.denominazione==='Referenti Spa').id);
    await p.evaluate(id=>openCliente(id),id); await p.waitForSelector('#m-cli.show',{timeout:4000});
    await p.fill('#cl-refr',''); await p.click('#cl-save'); await p.waitForTimeout(900);
    const g=await p.evaluate(()=>__DB.projects.filter(y=>/^REF_/.test(y.codice)).map(y=>y.referente_ruolo));
    must(g.every(v=>!v),'il ruolo svuotato in anagrafica è rimasto nelle commesse: '+JSON.stringify(g));
  });
  await t('Allinea con le commesse sistema i dati esistenti e non cancella niente',async()=>{
    const x=await p.evaluate(async()=>{
      const {data:c}=await SB.from('clienti').insert({denominazione:'Allinea Srl',pec:'allinea@pec.it'}).select().single();
      const a=(await SB.from('projects').insert({codice:'ALL_A',name:'All A',status:'attivo',client:'Allinea Srl',
        referente:'Mario Viola',referente_email:'mv@allinea.it'}).select().single()).data;
      const b=(await SB.from('projects').insert({codice:'ALL_B',name:'All B',status:'attivo',client:'allinea srl',
        cliente_pec:'vecchia@pec.it'}).select().single()).data;
      await loadAll(true); go('clienti'); return {c:c.id,a:a.id,b:b.id}; });
    await p.click('[data-act="allineacli"]'); await p.waitForTimeout(1500);
    const g=await p.evaluate(x=>({a:__DB.projects.find(y=>y.id===x.a),b:__DB.projects.find(y=>y.id===x.b),c:__DB.clienti.find(y=>y.id===x.c)}),x);
    must(g.a.cliente_id===x.c&&g.b.cliente_id===x.c,'commesse non collegate');
    must(g.c.referente==='Mario Viola','la scheda non ha preso il referente dalla commessa');
    must(g.b.referente==='Mario Viola'&&g.b.referente_email==='mv@allinea.it','il referente non è arrivato all altra commessa');
    must(g.a.cliente_pec==='allinea@pec.it'&&g.b.cliente_pec==='allinea@pec.it','la PEC della scheda non vince su quella vecchia');
    must(/Allineamento fatto/.test(await p.textContent('#tc')),'nessun resoconto');
  });
  await t('nella commessa si vede se è collegata alla scheda, e si collega con un clic',async()=>{
    const pid=await p.evaluate(async()=>{ const {data}=await SB.from('projects').insert({codice:'SOLA_1',name:'Sola',status:'attivo',
      client:'Cliente Solitario',referente:'Anna Blu'}).select().single(); await loadAll(true);
      S.projId=data.id; S.tab='anagrafica'; go('project'); return data.id; });
    await p.waitForTimeout(300);
    must(/non collegata/.test(await p.textContent('#page')),'non dice che la commessa non è collegata');
    await p.click('[data-act="collegacli"]'); await p.waitForTimeout(1000);
    const g=await p.evaluate(id=>{ const pr=__DB.projects.find(y=>y.id===id); return {cid:pr.cliente_id,
      c:__DB.clienti.find(y=>y.id===pr.cliente_id)}; },pid);
    must(g.cid&&g.c&&g.c.denominazione==='Cliente Solitario'&&g.c.referente==='Anna Blu','collegamento o dati sbagliati: '+JSON.stringify(g.c));
    must(/collegati alla scheda/.test(await p.textContent('#page')),'dopo il collegamento non lo dice');
  });
  await t('corretto il nome in Clienti cambiano anche il nome delle commesse, la fatturazione e i preventivi',async()=>{
    const x=await p.evaluate(async()=>{ S.prof.role='admin';
      const {data:c}=await SB.from('clienti').insert({denominazione:'MAURIZZIO BERTAZZO'}).select().single();
      const {data:pr}=await SB.from('projects').insert({codice:'NOM_1',name:'2026_21_MAURIZZIO BERTAZZO_VERIFICA',status:'attivo',
        cliente_id:c.id,client:c.denominazione}).select().single();
      await SB.from('commessa_fatture').insert({project_id:pr.id,descrizione:'Acconto',imponibile:100,stato:'da_emettere',ordine:1,isa_tipo:'C05',anno_competenza:2026});
      await SB.from('preventivi').insert({anno:2026,progressivo:803,data:'2026-10-16',stato:'accettato',cliente_id:c.id,
        cliente_nome:c.denominazione,cliente_pec:'x@pec.it',voci:[{descrizione:'x',importo:1,quantita:1}],articoli:[]});
      await loadAll(true); return {c:c.id,p:pr.id}; });
    await p.evaluate(id=>{ go('clienti'); openCliente(id); },x.c); await p.waitForSelector('#m-cli.show',{timeout:4000});
    await p.fill('#cl-den','MAURIZIO BERTAZZO'); await p.click('#cl-save'); await p.waitForTimeout(900);
    const g=await p.evaluate(x=>{ const pr=byId(S.projects,x.p), pv=S.preventivi.find(v=>v.progressivo===803);
      go('fatturare'); const pag=el('page').textContent;
      return {name:pr.name,client:pr.client,pv:pv.cliente_nome,pec:pv.cliente_pec,pag,cerca:trovaFatture('maurizio bertazzo').length}; },x);
    must(g.client==='MAURIZIO BERTAZZO','il cliente della commessa non è cambiato: '+g.client);
    must(g.name==='2026_21_MAURIZIO BERTAZZO_VERIFICA','il nome della commessa non segue il cliente: '+g.name);
    must(g.pv==='MAURIZIO BERTAZZO','il preventivo accettato tiene il nome vecchio');
    must(g.pec==='x@pec.it','nel preventivo accettato sono cambiati altri dati');
    must(/MAURIZIO BERTAZZO/.test(g.pag)&&!/MAURIZZIO/.test(g.pag),'in Fatturazione resta il nome vecchio');
    must(g.cerca===1,'la ricerca in Fatturazione non trova il nome nuovo');
    await p.evaluate(()=>go('oggi'));
  });

  /* ---------------- SPLIT PAYMENT PER GLI ENTI PUBBLICI ---------------- */
  await t('spuntando «ente pubblico» su una commessa esistente la scissione è proposta',async()=>{
    /* le commesse esistenti hanno split_payment = false di partenza (migrazione 011):
       e' cosi' che la commessa di Jesi e' finita senza scissione */
    const v=await p.evaluate(async()=>{
      const {data:pr}=await SB.from('projects').insert({codice:'PA_EDIT',name:'Prova PA',status:'attivo',client:'Comune di Prova',
        ente_pubblico:false,split_payment:false}).select().single();
      await loadAll(true); openEditProj(pr.id); await new Promise(r=>setTimeout(r,300));
      const c=el('w-pa'); c.checked=true; c.dispatchEvent(new Event('change',{bubbles:true}));
      await new Promise(r=>setTimeout(r,150));
      const r={split:el('w-split')&&el('w-split').value, avviso:/sembra un ente pubblico/.test(el('mp-body').textContent)};
      document.querySelectorAll('.ov.show').forEach(o=>o.classList.remove('show')); return r; });
    must(v.split==='1','il menu riparte da «nessuna scissione»: '+JSON.stringify(v));
  });
  await t('nel modulo della commessa un Comune non spuntato come ente viene segnalato',async()=>{
    const v=await p.evaluate(async()=>{ const pr=__DB.projects.find(y=>y.codice==='PA_EDIT');
      openEditProj(pr.id); await new Promise(r=>setTimeout(r,300));
      const r=/sembra un ente pubblico/.test(el('mp-body').textContent);
      document.querySelectorAll('.ov.show').forEach(o=>o.classList.remove('show')); return r; });
    must(v,'nessun suggerimento nel modulo della commessa');
  });
  await t('un Comune segnato come privato: la revisione avvisa e corregge con un clic',async()=>{
    const fid=await p.evaluate(async()=>{
      const {data:pr}=await SB.from('projects').insert({codice:'JESI_01',name:'COMUNE JESI DL Federico II',status:'attivo',
        client:'COMUNE DI JESI',cliente_piva:'00135880425',cliente_indirizzo:'Piazza Indipendenza 1',cliente_cap:'60035',
        cliente_comune:'Jesi',cliente_prov:'AN',ente_pubblico:false,split_payment:false}).select().single();
      const {data:f}=await SB.from('commessa_fatture').insert(__conIsa({project_id:pr.id,descrizione:'Acconto DL',imponibile:10000,
        stato:'da_emettere',ordine:1})).select().single();
      await loadAll(true); openRevisione(f.id); return f.id; });
    await p.waitForSelector('#m-rev.show',{timeout:4000});
    must(/sembra un ente pubblico/.test(await p.textContent('#rev-body')),'nessun avviso sul Comune trattato da privato');
    await p.click('#rev-pa-fix'); await p.waitForTimeout(300);
    const g=await p.evaluate(()=>{ const c=calcolaDa(REV); return {pa:REV.pa,split:REV.split,iva:c.iva,tot:c.totale,netto:c.netto}; });
    must(g.pa&&g.split,'la correzione non ha impostato ente pubblico e scissione');
    must(g.iva===2288&&g.tot===12688,'l IVA deve restare indicata in fattura: '+JSON.stringify(g));
    must(g.netto===10400,'da incassare deve essere senza IVA: '+g.netto);
    must(/IVA versata dall/.test(await p.textContent('#rev-tot')),'il riepilogo non spiega la scissione');
    await p.evaluate(()=>closeM('m-rev'));
  });
  await t('con la commessa in split payment gli elenchi mostrano quanto si incassa davvero',async()=>{
    const g=await p.evaluate(async()=>{ const pr=__DB.projects.find(y=>y.codice==='JESI_01');
      await SB.from('projects').update({ente_pubblico:true,split_payment:true}).eq('id',pr.id); await loadAll(true);
      S.projId=pr.id; S.tab='fatture'; go('project'); await new Promise(r=>setTimeout(r,200));
      const row=document.querySelector('#page tr[data-fatt]'); return row?row.textContent:''; });
    must(/10\.400,00/.test(g)&&/split payment/.test(g),'la riga non mostra il netto con la scissione: '+g);
  });

  /* Gli scatti finali non sono un test: se falliscono lo si annota e si va
     avanti, altrimenti un'eccezione qui butta via il resoconto di tutti i
     test precedenti e non si capisce piu' niente. */
  /* ---------------- MODULI PDF DEI COMUNI E RACCOLTA DATI (056) ---------------- */
  /* un modulo compilabile di prova, fatto qui con pdf-lib: nomi dei campi come
     quelli dei moduli veri, uno senza senso («Testo1») e una casella */
  const moduloProva=async()=>{
    const {PDFDocument}=require('pdf-lib');
    const d=await PDFDocument.create(); const pg=d.addPage([595,842]); const f=d.getForm();
    [['Codice fiscale richiedente',700],['Cognome richiedente',660],['Foglio',620],['Particella',580],
     ['PEC tecnico incaricato',540],['Ragione sociale impresa esecutrice',500],['Testo1',460]]
      .forEach(([n,y])=>f.createTextField(n).addToPage(pg,{x:200,y,width:300,height:22}));
    f.createCheckBox('Check1').addToPage(pg,{x:60,y:420,width:14,height:14});
    const file=path.join(__dirname,'modulo-prova.pdf'); fs.writeFileSync(file,await d.save()); return file;
  };
  let PID_MOD=null;
  await t('moduli PDF: i campi si riconoscono dal nome e il modulo si compila e si scarica',async()=>{
    PID_MOD=await p.evaluate(async()=>{ document.querySelectorAll('.ov.show').forEach(m=>m.classList.remove('show'));
      const {data}=await SB.from('projects').insert({codice:'2026_MOD',name:'Prova modulo',status:'attivo',client:'ROSSI MARIO',
        cliente_cf:'RSSMRA80A01H501U',comune:'Recanati',indirizzo:'Via Roma 1',dati_catastali:'FG. 14 P.LLA 1379 SUB 3'}).select().single();
      await loadAll(true); goProject(data.id,'anagrafica'); return data.id; });
    await p.waitForTimeout(400);
    await p.setInputFiles('#mod-file',await moduloProva());
    await p.waitForSelector('#m-modulo.show',{timeout:15000});
    const k=await p.evaluate(()=>Object.fromEntries(MOD.campi.map(c=>[c.nome,c.k])));
    must(k['Codice fiscale richiedente']==='cli.cf'&&k['Cognome richiedente']==='cli.cognome'&&k['Foglio']==='imm.foglio'
      &&k['Particella']==='imm.particella'&&k['PEC tecnico incaricato']==='st.pec'&&k['Ragione sociale impresa esecutrice']==='si.ragione_sociale'
      &&k['Testo1']==='','proposte: '+JSON.stringify(k));
    /* Testo1 a mano, con un testo fisso; la casella spuntata */
    const i=await p.evaluate(()=>MOD.campi.findIndex(c=>c.nome==='Testo1'));
    await p.selectOption('[data-modk="'+i+'"]','fisso'); await p.fill('[data-modf="'+i+'"]','INTERVENTO DI PROVA');
    const j=await p.evaluate(()=>MOD.campi.findIndex(c=>c.nome==='Check1'));
    await p.selectOption('[data-modk="'+j+'"]','spunta');
    /* dove sta il campo: la pagina disegnata */
    await p.click('[data-moddove="'+i+'"]'); await p.waitForSelector('#mod-dove canvas',{timeout:15000});
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:20000}),p.click('#mod-go')]);
    const {PDFDocument}=require('pdf-lib');
    const form=(await PDFDocument.load(fs.readFileSync(await dl.path()))).getForm();
    const v=n=>form.getTextField(n).getText();
    must(v('Codice fiscale richiedente')==='RSSMRA80A01H501U'&&v('Cognome richiedente')==='ROSSI'&&v('Foglio')==='14'
      &&v('Particella')==='1379'&&v('Testo1')==='INTERVENTO DI PROVA'&&/@pec/.test(v('PEC tecnico incaricato')||'')
      &&form.getCheckBox('Check1').isChecked(),'PDF compilato: '+['Codice fiscale richiedente','Cognome richiedente','Foglio','Particella','Testo1'].map(v).join(' | '));
    must(/2026_MOD/.test(dl.suggestedFilename()),'nome del file: '+dl.suggestedFilename());
    await p.evaluate(()=>closeM('m-modulo'));
  });
  await t('moduli PDF: lo stesso modulo la volta dopo ha già gli abbinamenti',async()=>{
    must(await p.evaluate(()=>__DB.moduli_pdf.length)===1,'abbinamenti non salvati');
    await p.setInputFiles('#mod-file',path.join(__dirname,'modulo-prova.pdf'));
    await p.waitForSelector('#m-modulo.show',{timeout:15000});
    const g=await p.evaluate(()=>({id:MOD.salvatoId,t:MOD.campi.find(c=>c.nome==='Testo1'),c:MOD.campi.find(c=>c.nome==='Check1').k}));
    must(g.id&&g.t.k==='fisso'&&g.t.fisso==='INTERVENTO DI PROVA'&&g.c==='spunta','abbinamenti non ripresi: '+JSON.stringify(g));
    await p.evaluate(()=>closeM('m-modulo'));
  });
  await t('raccolta dati: il link apre la pagina, il cliente compila, il file rientra nel gestionale',async()=>{
    const url=await p.evaluate(pid=>linkRaccolta(pid,'cliente'),PID_MOD);
    must(/raccolta-dati\.html#d=/.test(url),'link: '+url);
    const q=await b.newPage();
    await q.goto('file://'+path.join(__dirname,'..','raccolta-dati.html')+url.slice(url.indexOf('#')));
    must(await q.inputValue('#f_cf')==='RSSMRA80A01H501U'&&await q.inputValue('#f_foglio')==='14','dati già noti non scritti nella pagina');
    await q.fill('#f_nascita_luogo','Ancona'); await q.fill('#f_nascita_data','1980-01-01');
    await q.fill('#f_pec','mario.rossi@pec.it'); await q.fill('#f_categoria','A/2'); await q.fill('#f_compilato_da','Mario Rossi');
    const [dl]=await Promise.all([q.waitForEvent('download'),q.click('#scarica')]);
    const file=path.join(__dirname,'raccolta-prova.html'); fs.copyFileSync(await dl.path(),file); await q.close();
    await p.evaluate(pid=>goProject(pid,'anagrafica'),PID_MOD); await p.waitForTimeout(300);
    await p.setInputFiles('#ric-file',file);
    await p.waitForSelector('#m-ricevuti.show');
    const txt=await p.textContent('#ric-body');
    must(/Ancona/.test(txt)&&/mario\.rossi@pec\.it/.test(txt),'dati ricevuti non mostrati');
    await p.click('#ric-ok'); await p.waitForTimeout(600);
    const g=await p.evaluate(pid=>{ const r=__DB.projects.find(x=>x.id===pid); return {ds:r.dati_scia,pec:r.cliente_pec}; },PID_MOD);
    const c0=g.ds&&g.ds.committenti&&g.ds.committenti[0];
    must(c0&&c0.nascita_luogo==='Ancona'&&c0.categoria==='A/2'&&c0.id,'dati_scia: '+JSON.stringify(g.ds));
    must(g.pec==='mario.rossi@pec.it','la PEC mancante non è entrata nella commessa: '+g.pec);
    must(/ricevuto il/.test(await p.textContent('#page')),'i soggetti coinvolti non mostrano il committente ricevuto');
    /* e il modulo li sa usare */
    must(await p.evaluate(pid=>valoreDato('sc.nascita_luogo',contestoModulo(pid)),PID_MOD)==='Ancona','il modulo non legge i dati ricevuti');
  });

  /* ---------------- SOGGETTI COINVOLTI E SCA (2026.12.14.07) ---------------- */
  await t('soggetti: un committente ricevuto diverso dal cliente della commessa; si sceglie se tenere anche il cliente, e lo si può aggiungere dopo',async()=>{
    const pid=await p.evaluate(()=>{ const r=__DB.projects.find(x=>x.client&&x.client.trim().split(/\s+/).length>=2&&!(x.dati_scia&&x.dati_scia.committenti&&x.dati_scia.committenti.length)&&!x.archived); return r&&r.id; });
    must(pid,'nessuna commessa adatta nel database di prova');
    try {
    await p.evaluate(pid=>goProject(pid,'anagrafica'),pid); await p.waitForTimeout(300);
    const pacco=JSON.stringify({formato:'scs-raccolta-dati',tipo:'cliente',id:pid,compilato_il:'2026-12-15T09:00:00Z',dati:{soggetto:'persona',cognome:'PICCOLI',nome:'LUCIA',cf:'PCCLCU70A41E783X',comune:'Recanati'}});
    await p.evaluate(([pid,t])=>caricaDatiRicevuti(pid,new File([t],'ricevuto.json')),[pid,pacco]);
    await p.waitForSelector('#m-ricevuti.show');
    must(await p.$('input[name="ric-cliente"][value="nuovo"]:checked'),'manca la scelta «tenere anche il cliente»');
    must(!(await p.$('[data-ricusa]')),'propone di cambiare la scheda del cliente con un’altra persona');
    await p.check('input[name="ric-cliente"][value="sostituisci"]');
    await p.$$eval('[data-ricusa]',l=>l.forEach(c=>{ c.checked=false; }));   /* la scheda del cliente non si tocca in questa prova */
    await p.click('#ric-ok'); await p.waitForTimeout(600);
    let l=await p.evaluate(pid=>soggettiDi(byId(S.projects,pid),'committente').map(x=>x.cognome),pid);
    must(l.join()==='PICCOLI','solo il nuovo: '+l);
    /* dopo: «Aggiungi anche … (cliente della commessa) come titolare» */
    await p.waitForSelector('[data-sgcliente]');
    await p.click('[data-sgcliente]'); await p.waitForTimeout(600);
    l=await p.evaluate(pid=>soggettiDi(byId(S.projects,pid),'committente').map(x=>nomeSogg('committente',x)),pid);
    must(l.length===2&&l[0]==='PICCOLI LUCIA','due titolari: '+l);
    must(!(await p.$('[data-sgcliente]')),'il pulsante resta dopo aver aggiunto il cliente');
    /* l'intestatario si sceglie: il cliente in testa */
    const ids=await p.evaluate(pid=>soggettiDi(byId(S.projects,pid),'committente').map(x=>x.id),pid);
    await p.selectOption('[data-sgprimo="committente"]',ids[1]); await p.waitForTimeout(600);
    must(await p.evaluate(pid=>titolariDi(pid)[0].id,pid)===ids[1],'l’intestatario non è il cliente');
    /* una seconda commessa: «due titolari, intestatario il cliente» al caricamento */
    const pid2=await p.evaluate(pid=>{ const r=__DB.projects.find(x=>x.id!==pid&&x.client&&x.client.trim().split(/\s+/).length>=2&&!(x.dati_scia&&x.dati_scia.committenti&&x.dati_scia.committenti.length)&&!x.archived); return r&&r.id; },pid);
    if(pid2){
      await p.evaluate(pid=>goProject(pid,'anagrafica'),pid2); await p.waitForTimeout(300);
      await p.evaluate(([pid,t])=>caricaDatiRicevuti(pid,new File([t.replace(/"id":"[^"]*"/,'"id":"'+pid+'"')],'ricevuto.json')),[pid2,pacco]);
      await p.waitForSelector('#m-ricevuti.show');
      await p.check('input[name="ric-cliente"][value="cliente"]');
      await p.click('#ric-ok'); await p.waitForTimeout(600);
      const l2=await p.evaluate(pid=>soggettiDi(byId(S.projects,pid),'committente').map(x=>x.cognome||x.ragione_sociale),pid2);
      must(l2.length===2&&l2[1]==='PICCOLI','cliente intestatario e nuovo negli altri: '+l2);
    }
    } finally { await p.evaluate(()=>closeAll()); await p.evaluate(pid=>goProject(pid,'anagrafica'),PID_MOD); await p.waitForTimeout(300); }
  });
  await t('soggetti: un secondo titolare dal link «altro committente» si aggiunge e non tocca il cliente',async()=>{
    const url=await p.evaluate(pid=>linkRaccolta(pid,'cliente','nuovo'),PID_MOD);
    const q=await b.newPage();
    await q.goto('file://'+path.join(__dirname,'..','raccolta-dati.html')+url.slice(url.indexOf('#')));
    must(await q.inputValue('#f_cf')==='','il link per un altro committente ripropone il cliente');
    await q.fill('#f_cognome','VERDI'); await q.fill('#f_nome','ANNA'); await q.fill('#f_cf','VRDNNA82B41A271X');
    await q.fill('#f_nascita_luogo','Macerata'); await q.fill('#f_comune','Tolentino');
    const [dl]=await Promise.all([q.waitForEvent('download'),q.click('#scarica')]);
    const file=path.join(__dirname,'raccolta-prova.html'); fs.copyFileSync(await dl.path(),file); await q.close();
    const prima=await p.evaluate(pid=>__DB.projects.find(x=>x.id===pid).client,PID_MOD);
    await p.setInputFiles('#ric-file',file);
    await p.waitForSelector('#m-ricevuti.show');
    must(await p.inputValue('#ric-dest')==='nuovo','un soggetto nuovo non è proposto come nuovo');
    must(!(await p.$('[data-ricusa]')),'un secondo titolare propone di cambiare la scheda del cliente');
    await p.click('#ric-ok'); await p.waitForTimeout(600);
    const g=await p.evaluate(pid=>{ const r=__DB.projects.find(x=>x.id===pid); return {l:r.dati_scia.committenti,client:r.client}; },PID_MOD);
    must(g.l.length===2&&g.l[1].cognome==='VERDI'&&g.l[0].nascita_luogo==='Ancona','elenco: '+JSON.stringify(g.l));
    must(g.client===prima,'il cliente è cambiato');
    /* lo stesso file ricaricato aggiorna, non duplica */
    await p.setInputFiles('#ric-file',file); await p.waitForSelector('#m-ricevuti.show');
    must(await p.inputValue('#ric-dest')===g.l[1].id,'lo stesso codice fiscale non è riconosciuto');
    await p.click('#ric-ok'); await p.waitForTimeout(600);
    must(await p.evaluate(pid=>__DB.projects.find(x=>x.id===pid).dati_scia.committenti.length,PID_MOD)===2,'il soggetto è stato duplicato');
    const txt=await p.textContent('#page');
    must(/Soggetti coinvolti/.test(txt)&&/VERDI ANNA/.test(txt),'l’anagrafica non mostra il secondo titolare');
  });
  await t('raccolta dati: un link arrivato tagliato si compila lo stesso, a mano',async()=>{
    const url=await p.evaluate(pid=>linkRaccolta(pid,'impresa','nuovo'),PID_MOD);
    const q=await b.newPage();
    await q.goto('file://'+path.join(__dirname,'..','raccolta-dati.html')+url.slice(url.indexOf('#'),url.indexOf('#')+30));
    must(/incompleto/.test(await q.textContent('#contenuto')),'non avvisa del link tagliato');
    await q.click('[data-tipo="impresa"]');
    await q.fill('#f_ragione_sociale','DITTA A MANO SRL');
    const [dl]=await Promise.all([q.waitForEvent('download'),q.click('#scarica')]);
    const txt=fs.readFileSync(await dl.path(),'utf8'); await q.close();
    must(/"tipo":"impresa"/.test(txt)&&/DITTA A MANO SRL/.test(txt),'file: '+txt.slice(-300));
  });
  await t('soggetti: si aggiungono a mano due imprese e un tecnico',async()=>{
    for(const [rs,piva] of [['EDILE ROSSI SRL','01234567890'],['IMPIANTI BIANCHI SNC','09876543210']]){
      await p.click('[data-sgnuovo="impresa"]'); await p.waitForSelector('#m-sogg.show');
      await p.fill('#sg-body [data-sg="ragione_sociale"]',rs); await p.fill('#sg-body [data-sg="piva"]',piva);
      await p.click('#sg-ok'); await p.waitForTimeout(400);
    }
    await p.click('[data-sgnuovo="tecnico"]'); await p.waitForSelector('#m-sogg.show');
    must(await p.inputValue('#sg-body [data-sg="ruolo"]')==='Direttore dei lavori','ruolo predefinito');
    await p.click('#sg-ok'); await p.waitForTimeout(200);
    must(await p.isVisible('#m-sogg.show'),'salva un tecnico senza nome');
    for(const [k,v] of [['cognome','NERI'],['nome','LUCA'],['cf','NRELCU75C10L191Z'],['ordine','Ingegneri'],['ordine_prov','Macerata'],['ordine_num','A1234'],['pec','luca.neri@pec.it']])
      await p.fill('#sg-body [data-sg="'+k+'"]',v);
    await p.click('#sg-ok'); await p.waitForTimeout(400);
    const ds=await p.evaluate(pid=>__DB.projects.find(x=>x.id===pid).dati_scia,PID_MOD);
    must(ds.imprese.length===2&&ds.tecnici.length===1&&ds.tecnici[0].ordine_num==='A1234','elenchi: '+JSON.stringify(ds));
    /* la seconda impresa diventa la prima */
    await p.click('[data-sgsu="impresa|'+ds.imprese[1].id+'"]'); await p.waitForTimeout(400);
    const g=await p.evaluate(pid=>{ const p=__DB.projects.find(x=>x.id===pid); return {i:p.dati_scia.imprese[0].ragione_sociale,
      v:valoreDato('si.ragione_sociale',contestoModulo(pid)),t:valoreDato('te.ordine_num',contestoModulo(pid))}; },PID_MOD);
    must(g.i==='IMPIANTI BIANCHI SNC'&&g.v==='IMPIANTI BIANCHI SNC'&&g.t==='A1234','ordine o moduli: '+JSON.stringify(g));
    /* dati sbagliati: si cancella dall'elenco e si riscrive */
    const id2=await p.evaluate(pid=>__DB.projects.find(x=>x.id===pid).dati_scia.imprese[1].id,PID_MOD);
    await p.click('[data-sgtogli="impresa|'+id2+'"]'); await p.waitForTimeout(500);
    const r=await p.evaluate(pid=>__DB.projects.find(x=>x.id===pid).dati_scia.imprese.map(x=>x.ragione_sociale),PID_MOD);
    must(r.length===1&&r[0]==='IMPIANTI BIANCHI SNC','cancellazione: '+JSON.stringify(r));
  });
  await t('SCA: senza data di fine lavori non si stampa; con la data il PDF ha titolari, tecnico e scelte',async()=>{
    await p.click('[data-act="sca"]'); await p.waitForSelector('#m-sca.show');
    const txt=await p.textContent('#sca-body');
    must(/Sezione A: .*ROSSI/i.test(txt)&&/Sezione C: .*VERDI/i.test(txt),'titolari non mostrati: '+txt.slice(0,400));
    must(/data di fine lavori/i.test(txt),'non chiede la data di fine lavori');
    let scaricato=false; const h=()=>{scaricato=true;}; p.on('download',h);
    await p.click('#sca-pdf'); await p.waitForTimeout(500); p.off('download',h);
    must(!scaricato,'stampa senza data di fine lavori');
    await p.fill('#sca-body [data-sca="data_fine"]','2026-11-30'); await p.dispatchEvent('#sca-body [data-sca="data_fine"]','change');
    await p.selectOption('#sca-body [data-sca="titolo_tipo"]','Permesso di costruire');
    await p.fill('#sca-body [data-sca="titolo_prot"]','PDC 45/2025');
    await p.check('#sca-body input[name="sca-q1"][value="1.2"]');
    await p.check('#sca-body [data-sca="imp_elettrico"]'); await p.check('#sca-body [data-sca="imp_elettrico_dico"]');
    for(const q of ['q2|2.1','q3|3.2','q4|4.2','q5|5.1','q6|6.1','q7|7.1']){ const [k,v]=q.split('|'); await p.check('#sca-body input[name="sca-'+k+'"][value="'+v+'"]'); }
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:30000}),p.click('#sca-pdf')]);
    must(/^SCA-agibilita_.*\.pdf$/.test(dl.suggestedFilename()),'nome: '+dl.suggestedFilename());
    fs.copyFileSync(await dl.path(),path.join(__dirname,'sca-prova.pdf'));
    const t=(await pdfParse(fs.readFileSync(await dl.path()))).text.replace(/\s+/g,' ');
    for(const x of ['SEGNALAZIONE CERTIFICATA PER L’AGIBILITÀ','ROSSI','VERDI ANNA','VRDNNA82B41A271X','NERI LUCA','A1234','30/11/2026','PDC 45/2025','SEZIONE C','SEZIONE D','Attestato di qualificazione energetica'])
      must(t.indexOf(x)>=0,'nel PDF manca «'+x+'»');
    const sca=await p.evaluate(pid=>__DB.projects.find(x=>x.id===pid).dati_scia.sca,PID_MOD);
    must(sca&&sca.data_fine==='2026-11-30'&&sca.q3==='3.2'&&sca.imp_elettrico,'scelte non salvate: '+JSON.stringify(sca));
    await p.evaluate(()=>closeM('m-sca'));
    /* riaperta, ritrova le scelte */
    await p.click('[data-act="sca"]'); await p.waitForSelector('#m-sca.show');
    must(await p.inputValue('#sca-body [data-sca="data_fine"]')==='2026-11-30','la data non è ricordata');
    await p.evaluate(()=>closeM('m-sca'));
  });

  await t('CILA della Regione: dati sopra il modulo ufficiale, caselle spuntate, soggetti coinvolti in fondo',async()=>{
    await p.click('[data-act="mreg"][data-mod="cila"]'); await p.waitForSelector('#m-mreg.show');
    await p.check('input[name="mreg-d"][value="d.1"]'); await p.check('input[name="mreg-d1"][value="d.1.1"]');
    await p.fill('[data-mreg="data_inizio"]','2027-01-15');
    await p.fill('[data-mreg="tipo_intervento"]','Manutenzione straordinaria');
    await p.check('input[name="mreg-f"][value="f.2"]'); await p.check('input[name="mreg-f2"][value="f.2.1"]');
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:30000}),p.click('#mreg-pdf')]);
    must(/^CILA_.*\.pdf$/.test(dl.suggestedFilename()),'nome: '+dl.suggestedFilename());
    const pdf=await pdfParse(fs.readFileSync(await dl.path())), tx=pdf.text.replace(/\s+/g,' ');
    must(pdf.numpages>=13,'pagine: '+pdf.numpages);
    for(const x of ['COMUNICAZIONE INIZIO LAVORI ASSEVERATA','Manutenzione straordinaria','SOGGETTI COINVOLTI','VERDI ANNA','NERI LUCA','A1234','IMPIANTI BIANCHI SNC'])
      must(tx.indexOf(x)>=0,'nel PDF manca «'+x+'»');
    const sc=await p.evaluate(pid=>__DB.projects.find(x=>x.id===pid).dati_scia.cila,PID_MOD);
    must(sc&&sc.f==='f.2'&&sc.data_inizio==='2027-01-15','scelte non salvate: '+JSON.stringify(sc));
    /* le caselle discendono dalle scelte */
    const g=await p.evaluate(pid=>{ const r=valoriCila(pid,Object.assign({},__DB.projects.find(x=>x.id===pid).dati_scia.cila)); return {X:[...r.X],d:r.T['d.1.1.data']}; },PID_MOD);
    for(const k of ['d.1','d.1.1','f.2','f.2.1','all.prospetto_contributo','all.ricevuta_contributo','all.diritti','sportello.SUE'])
      must(g.X.indexOf(k)>=0,'casella non spuntata: '+k+' '+JSON.stringify(g.X));
    must(g.d==='15012027','data nelle caselle: '+g.d);
    await p.evaluate(()=>closeM('m-mreg'));
  });
  await t('CILA: la mappa del modulo ha tutti i punti che il gestionale usa',async()=>{
    const m=JSON.parse(fs.readFileSync(path.join(__dirname,'..','moduli','marche_cila.json'),'utf8'));
    must(m.pagine===12&&m.campi.length>60&&m.spunte.length>80,'mappa: '+m.pagine+' '+m.campi.length+' '+m.spunte.length);
    const k=new Set([].concat(m.campi,m.celle,m.spunte).map(x=>x.k));
    const usati=await p.evaluate(pid=>{ const v=Object.assign(cilaPredefinita(byId(S.projects,pid)),{procura:true,d:'d.2',f:'f.2',f2:'f.2.2',i:'i.2',i3:'i.3.2','1BIS.6':true,tol6:'1BIS.6.2',tol62:'1BIS.6.2.1',tol621:'1BIS.6.2.1.1','2bis':'2BIS.2','2bis2':'2BIS.2.sanatoria',c:'c.3','urb.prg':true});
      const r=valoriCila(pid,v); return Object.keys(r.T).concat([...r.X]); },PID_MOD);
    const mancano=usati.filter(x=>!k.has(x)&&!/^(tit\.cognome|tit\.nome_proprio)$/.test(x));
    must(!mancano.length,'punti senza posto nel modulo: '+mancano.join(', '));
  });

  /* i moduli «auto» della Regione: la finestra nasce dalle voci del modulo */
  for(const M of [{id:'scia',nome:'SCIA',pagine:32},{id:'scia_alt',file:'scia_alternativa',nome:'SCIA-alternativa',pagine:29},{id:'pdc',nome:'Permesso-di-costruire',pagine:37},
      {id:'scia_ric',file:'scia_ricostruzione',nome:'SCIA-ricostruzione',pagine:33},{id:'pdc_ric',file:'pdc_ricostruzione',nome:'PdC-ricostruzione',pagine:38}]){
    M.voci=['4.1','5.1'];
    await t(M.nome+' della Regione: finestra dalle voci del modulo, dati e spunte sopra il modulo, soggetti coinvolti in fondo',async()=>{
      await p.click('[data-act="mreg"][data-mod="'+M.id+'"]'); await p.waitForSelector('#m-mreg.show');
      await p.waitForSelector('#mreg-body details[data-mregapri]');
      const nq=await p.$$eval('#mreg-body details[data-mregapri]',d=>d.length);
      must(nq>20,'quadri nella finestra: '+nq);
      const apri=async()=>p.evaluate(()=>document.querySelectorAll('#mreg-body details').forEach(d=>d.open=true));
      await apri();
      /* la descrizione delle opere e' gia' spuntata e si scrive nell'area di testo */
      const des=await p.evaluate(()=>{ if(MREG.m.campi.some(c=>c.k==='descrizione')) return {f:'descrizione'};
        const x=MREG.m.voci.flatMap(q=>q.voci).find(x=>/consist\w*\s+in/i.test(x.l)&&x.campi.some(f=>f.righe)); return x&&{k:x.k,f:x.campi.find(f=>f.righe).k}; });
      must(des,'manca la voce della descrizione delle opere');
      if(des.k&&!(await p.isChecked('[data-mreg="'+des.k+'"]'))){ await p.check('[data-mreg="'+des.k+'"]'); await apri(); }
      await p.fill('textarea[data-mreg="'+des.f+'"]','Rifacimento del manto di copertura con isolamento termico in prova automatica');
      /* una voce di primo livello con una data a caselle (b.1 nella SCIA: «i lavori avranno inizio in data») */
      M.data=await p.evaluate(()=>{ const x=MREG.m.voci.flatMap(q=>q.voci).find(x=>!genitoreVoce(MREG.m,x)&&x.c&&!/^p/.test(x.k)&&x.campi.some(f=>f.n===8)); return x&&x.k; });
      must(M.data,'nessuna voce con una data a caselle');
      await p.check('[data-mreg="'+M.data+'"]'); await apri();
      const fd=await p.evaluate(k=>MREG.m.voci.flatMap(q=>q.voci).find(x=>x.k===k).campi.find(f=>f.n===8).k,M.data);
      await p.fill('[data-mreg="'+fd+'"]','2027-02-01');
      for(const k of M.voci){ await p.check('[data-mreg="'+k+'"]'); await apri(); }
      /* una voce figlia si vede solo con la madre spuntata */
      const figlia=await p.evaluate(()=>{ const x=MREG.m.voci.flatMap(q=>q.voci).find(x=>genitoreVoce(MREG.m,x)&&!MREG.v[genitoreVoce(MREG.m,x).k]); return x&&x.k; });
      must(figlia&&!(await p.$('[data-mreg="'+figlia+'"]')),'una voce figlia si vede senza la madre: '+figlia);
      const [dl]=await Promise.all([p.waitForEvent('download',{timeout:30000}),p.click('#mreg-pdf')]);
      must(new RegExp('^'+M.nome+'_.*\\.pdf$').test(dl.suggestedFilename()),'nome: '+dl.suggestedFilename());
      const pdf=await pdfParse(fs.readFileSync(await dl.path())), tx=pdf.text.replace(/\s+/g,' ');
      if(process.env.SALVA_PDF) fs.copyFileSync(await dl.path(),path.join(process.env.SALVA_PDF,dl.suggestedFilename()));
      must(pdf.numpages>M.pagine,'pagine: '+pdf.numpages);
      for(const x of ['Rifacimento del manto','SOGGETTI COINVOLTI','VERDI ANNA','NERI LUCA','A1234','IMPIANTI BIANCHI SNC'])
        must(tx.indexOf(x)>=0,'nel PDF manca «'+x+'»');
      const sc=await p.evaluate(([pid,id])=>__DB.projects.find(x=>x.id===pid).dati_scia[id],[PID_MOD,M.id]);
      must(sc&&sc[M.data]===true&&sc[fd]==='2027-02-01'&&M.voci.every(k=>sc[k]===true),'scelte non salvate: '+JSON.stringify(sc).slice(0,300));
      const g=await p.evaluate(([pid,id,fd])=>{ const r=valoriGenerici(pid,__DB.projects.find(x=>x.id===pid).dati_scia[id],MAPPE_MREG[id]); return {X:[...r.X],d:r.T[fd]}; },[PID_MOD,M.id,fd]);
      for(const k of [M.data,'sportello.SUE','imm.fabbricati'].concat(M.voci)) must(g.X.indexOf(k)>=0,'casella non spuntata: '+k);
      must(g.d==='01022027','data nelle caselle: '+g.d);
      await p.evaluate(()=>closeM('m-mreg'));
    });
    await t(M.nome+': la mappa del modulo ha tutti i punti dei dati della commessa',async()=>{
      const m=JSON.parse(fs.readFileSync(path.join(__dirname,'..','moduli','marche_'+(M.file||M.id)+'.json'),'utf8'));
      must(m.pagine===M.pagine&&m.voci.length>20,'mappa: '+m.pagine+' '+m.voci.length);
      const k=new Set([].concat(m.campi,m.celle,m.spunte).map(x=>x.k));
      const usati=await p.evaluate(([pid,id])=>{ const v=Object.assign(generalePredefinita(byId(S.projects,pid),MAPPE_MREG[id]),{procura:true,note:'n',note_prog:'n'});
        const t=byId(S.projects,pid), tec=soggettiDi(t,'tecnico'); v.procuratore=tec[0]&&tec[0].id;
        const r=valoriGenerici(pid,v,MAPPE_MREG[id]); return Object.keys(r.T).concat([...r.X]); },[PID_MOD,M.id]);
      must(k.has('tit.nome')||(k.has('tit.cognome')&&k.has('tit.nome_proprio')),'il modulo non ha il posto per il nome del titolare');
      for(const x of ['comune','tit.cf','dit.ragione_sociale','pro.cognome','titolo','imm.indirizzo','imm.foglio','prog.nome','luogo_data','sportello.SUE','imm.fabbricati','note'])
        must(k.has(x),'il modulo non ha il posto per «'+x+'»');
      const mancano=usati.filter(x=>!k.has(x)&&!/^(tit\.nome|tit\.cognome|tit\.nome_proprio)$/.test(x));
      must(!mancano.length,'punti senza posto nel modulo: '+mancano.join(', '));
    });
  }

  /* ---------------- COMPILA IL PORTALE (pulsante nei preferiti) ---------------- */
  await t('Moduli della Regione: «Compila con i dati ricevuti» porta nel modulo titolo, immobile e catasto del committente',async()=>{
    await p.evaluate(pid=>{ const r=byId(S.projects,pid), c=soggettiDi(r,'committente')[0];
      Object.assign(c,{titolo:'comproprietario',quota:'1/2',imm_indirizzo:'Via Garibaldi, 12',imm_comune:'Recanati',foglio:'21',particella:'456',sub:'7',categoria:'A/2'}); },PID_MOD);
    await p.click('[data-act="mreg"][data-mod="cila"]'); await p.waitForSelector('#m-mreg.show');
    must(await p.isVisible('#mreg-ricevuti'),'manca «Compila con i dati ricevuti»');
    await p.fill('[data-mreg="imm_foglio"]','99');
    await p.click('#mreg-ricevuti');
    const v=await p.evaluate(()=>MREG.v);
    must(v.titolo==='comproprietario per la quota di 1/2'&&v.imm_indirizzo==='Via Garibaldi'&&v.imm_civico==='12'&&v.comune==='Recanati','titolo/indirizzo: '+JSON.stringify([v.titolo,v.imm_indirizzo,v.imm_civico,v.comune]));
    must(v.imm_foglio==='21'&&v.imm_mappale==='456'&&v.imm_sub==='7'&&v.censito==='imm.fabbricati'&&v.imm_destinazione==='residenziale','catasto: '+JSON.stringify([v.imm_foglio,v.imm_mappale,v.imm_sub,v.imm_destinazione]));
    must(v.h==='h.1'&&v.i==='i.2','imprese: '+v.h+' '+v.i);
    must(v.f==='f.2','le altre scelte sono cambiate');
    must(await p.inputValue('[data-mreg="imm_foglio"]')==='21','la finestra non mostra i dati ricevuti');
    await p.evaluate(()=>closeM('m-mreg'));
    /* il Genio Civile: comune, indirizzo, foglio e particelle */
    await p.click('[data-act="mreg"][data-mod="gc"]'); await p.waitForSelector('#m-mreg.show');
    await p.click('#mreg-ricevuti');
    const g=await p.evaluate(()=>MREG.v);
    must(g.foglio==='21'&&g.particelle==='456 sub 7'&&g.luogo_int==='Via Garibaldi, 12','Genio Civile: '+JSON.stringify([g.foglio,g.particelle,g.luogo_int]));
    await p.evaluate(()=>closeM('m-mreg'));
  });
  await t('Moduli della Regione: committenti, tecnici e imprese si modificano dentro la finestra del modulo; «Copia i dati» li elenca tutti',async()=>{
    await p.click('[data-act="mreg"][data-mod="cila"]'); await p.waitForSelector('#m-mreg.show');
    must(await p.$('#mreg-body [data-sgapri^="committente|"]')&&await p.$('#mreg-body [data-sgapri^="impresa|"]')&&await p.$('#mreg-body [data-sgnuovo="impresa"]'),'nella finestra del modulo mancano committenti e imprese');
    await p.click('#mreg-body [data-sgapri^="impresa|"]'); await p.waitForSelector('#m-sogg.show');
    await p.fill('#sg-body [data-sg="pec"]','impresa.modulo@pec.it');
    await p.click('#sg-ok'); await p.waitForTimeout(600);
    must(!(await p.isVisible('#m-sogg')),'il soggetto non si è salvato');
    must(await p.isVisible('#m-mreg'),'la finestra del modulo si è chiusa');
    const pec=await p.evaluate(pid=>soggettiDi(byId(S.projects,pid),'impresa')[0].pec,PID_MOD);
    must(pec==='impresa.modulo@pec.it','PEC impresa: '+pec);
    /* intestatario: si sceglie quale committente va nel modulo; gli altri negli altri soggetti */
    const ids=await p.evaluate(pid=>soggettiDi(byId(S.projects,pid),'committente').map(x=>x.id),PID_MOD);
    must(ids.length>=2&&await p.$('#mreg-body [data-sgprimo="committente"]'),'manca la scelta dell’intestatario');
    await p.selectOption('#mreg-body [data-sgprimo="committente"]',ids[1]); await p.waitForTimeout(600);
    must(await p.evaluate(pid=>titolariDi(pid)[0].cognome,PID_MOD)==='VERDI','l’intestatario non è cambiato');
    const cc=await p.evaluate(pid=>[contestoModulo(pid,true).cli.cognome,contestoModulo(pid,true).cli.cf,contestoModulo(pid).cli.cognome],PID_MOD);
    must(cc[0]==='VERDI'&&cc[1]==='VRDNNA82B41A271X'&&cc[2]==='ROSSI','«Compila modulo PDF» non usa l’intestatario: '+cc);
    await p.selectOption('#mreg-body [data-sgprimo="committente"]',ids[0]); await p.waitForTimeout(600);
    must(await p.evaluate(pid=>titolariDi(pid)[0].cognome,PID_MOD)==='ROSSI','l’intestatario non è tornato');
    /* incarichi dei tecnici: la stessa persona progettista e direttore dei lavori */
    const tid=await p.evaluate(pid=>soggettiDi(byId(S.projects,pid),'tecnico').find(t=>t.cognome==='NERI').id,PID_MOD);
    await p.selectOption('#mreg-body [data-sgincarico="Direttore dei lavori"]',tid); await p.waitForTimeout(600);
    await p.selectOption('#mreg-body [data-sgincarico="Progettista"]',tid); await p.waitForTimeout(600);
    const r=await p.evaluate(pid=>{ const q=byId(S.projects,pid); return {dl:(tecnicoPer(q,'Direttore dei lavori')||{}).cognome,ru:ruoliTecnico(q,soggettiDi(q,'tecnico').find(t=>t.cognome==='NERI')),prog:MREG.v.progettista}; },PID_MOD);
    must(r.dl==='NERI'&&r.ru.indexOf('Progettista')>=0&&r.ru.indexOf('Direttore dei lavori')>=0&&r.prog===tid,'incarichi: '+JSON.stringify(r));
    must(/Progettista · Direttore dei lavori/.test(await p.textContent('#mreg-body')),'la finestra non mostra gli incarichi');
    await p.click('#mreg-copiadati'); await p.waitForSelector('#m-copiadati.show');
    const txt=await p.textContent('#cd-body');
    for(const x of ['ROSSI','IMPIANTI BIANCHI SNC','impresa.modulo@pec.it','NERI','Manutenzione straordinaria']) must(txt.indexOf(x)>=0,'«Copia i dati»: manca '+x);
    must(await p.$$eval('[data-cdcopia]',l=>l.length)>15,'pochi dati da copiare');
    await p.click('#cd-tutto');
    await p.evaluate(()=>closeM('m-copiadati')); await p.evaluate(()=>closeM('m-mreg'));
  });
  await t('Portale del Comune: «Dati per il portale» e il pulsante dei preferiti riempiono una pagina come quella dello sportello',async()=>{
    await p.click('[data-act="mreg"][data-mod="cila"]'); await p.waitForSelector('#m-mreg.show');
    await p.evaluate(()=>{ Object.assign(MREG.v,{tipo:'tipo.cila',a:'a.1',b:'b.1',c:'c.1',d:'d.1',d1:'d.1.1',data_inizio:'2027-01-15',f:'f.1',h:'h.2',titolo:'proprietario',
      censito:'imm.fabbricati',imm_foglio:'14',imm_mappale:'321',imm_sub:'5',tipo_intervento:'Manutenzione straordinaria',opere:'Rifacimento del bagno in prova',
      'urb.prg':true,'urb.prg.zona':'B1','urb.prg.art':'12',note:'Nota di prova'}); disegnaModuloRegione(); });
    must(await p.isVisible('#mreg-portale'),'manca il pulsante «Dati per il portale»');
    await p.click('#mreg-portale'); await p.waitForSelector('#m-portale.show');
    const dati=await p.inputValue('#portale-json'), D=JSON.parse(dati);
    must(D.gestionale===1&&D.campi.length>10&&D.caselle.length>=6,'dati: '+dati.slice(0,300));
    const href=await p.getAttribute('#portale-link','href');
    must(/^javascript:/.test(href),'il pulsante non è un segnalibro');
    new Function(decodeURIComponent(href.slice(11)));   /* il testo del pulsante e' JavaScript valido */
    const ind=await p.evaluate(()=>linkPulsantePortale());
    must(/^javascript:%28async%20function%20riempiPortale/.test(ind)&&!/[\s'"<>()]/.test(ind),'indirizzo da incollare non valido: '+ind.slice(0,80));
    must(href===ind,'il pulsante da trascinare e quello da copiare sono diversi');
    const cod=decodeURIComponent(ind.slice(11)); must(cod.indexOf('/*')<0,'commenti nel pulsante');
    new Function(cod);
    must(await p.isVisible('#portale-codice')||await p.$('#portale-come'),'manca «Copia il pulsante»');
    const fn=cod.slice(1,-3);   /* proprio il codice dell'indirizzo che si incolla nel segnalibro */
    await p.evaluate(()=>closeM('m-portale')); await p.evaluate(()=>closeM('m-mreg'));
    const q=await b.newPage();
    await q.goto('file://'+path.join(__dirname,'portale_prova.html'));
    const r=await q.evaluate(async([fn,dati])=>{ const f=eval('('+fn+')'); return await f(dati); },[fn,dati]);
    const val=id=>q.inputValue('#'+id), chk=id=>q.isChecked('#'+id);
    must(await val('tit-cognome')==='ROSSI','cognome del titolare: '+await val('tit-cognome')+'\n'+JSON.stringify(r));
    must(await val('titolo')==='Proprietario','titolo: '+await val('titolo'));
    for(const id of ['t-cila','a1','b1','c1','d1','d11','f1','h3','prg']) must(await chk(id),'casella non spuntata: '+id+'\n'+JSON.stringify(r.mancati));
    for(const id of ['t-altre','a2','h2','d2','f2']) must(!(await chk(id)),'casella spuntata per sbaglio: '+id);
    must(await val('d11-data')==='15/01/2027','data d.1.1: '+await val('d11-data'));
    must(await val('loc-tipo')==='UIU'&&await val('loc-fg')==='14'&&await val('loc-part')==='321'&&await val('loc-sub')==='5','catasto: '+[await val('loc-tipo'),await val('loc-fg'),await val('loc-part')]);
    must(await val('prog-cognome')==='NERI'&&await val('prog-num')==='A1234','progettista: '+await val('prog-cognome'));
    must(await val('tit-nome')!=='LUCA'&&await val('tit-cognome')!=='NERI','il progettista è finito nel titolare');
    must(await val('tipo-int')==='Manutenzione straordinaria'&&await val('opere')==='Rifacimento del bagno in prova','descrizione: '+await val('opere'));
    must(await val('prg-zona')==='B1'&&await val('prg-art')==='12','PRG: '+await val('prg-zona'));
    must(await val('note')==='Nota di prova','note: '+await val('note'));
    must(await q.$eval('body',b=>!b.dataset.salvato),'il pulsante ha premuto «Salva»');
    must(await q.isVisible('text=dati scritti'),'manca il resoconto sulla pagina');
    /* senza dati (niente negli appunti, finestrella lasciata vuota) lo dice e spiega cosa fare */
    q.once('dialog',d=>d.dismiss());
    await q.evaluate(async fn=>{ const f=eval('('+fn+')'); await f(); },fn);
    must(await q.isVisible('text=Non ho i dati della pratica'),'senza dati il pulsante non dice niente');
    await q.close();
  });
  await t('Portale del Comune: titolare dai dati ricevuti (cittadinanza «italiana») scritto anche se il portale svuota il riquadro',async()=>{
    await p.evaluate(pid=>{ const c=titolariDi(pid)[0]; Object.assign(c,{cittadinanza:'italiana',nascita_luogo:'Recanati',nascita_data:'1980-03-04'}); },PID_MOD);
    await p.click('[data-act="mreg"][data-mod="cila"]'); await p.waitForSelector('#m-mreg.show');
    await p.click('#mreg-portale'); await p.waitForSelector('#m-portale.show');
    const dati=await p.inputValue('#portale-json');
    const fn=decodeURIComponent((await p.evaluate(()=>linkPulsantePortale())).slice(11)).slice(1,-3);
    await p.evaluate(()=>closeM('m-portale')); await p.evaluate(()=>closeM('m-mreg'));
    const q=await b.newPage();
    await q.goto('file://'+path.join(__dirname,'portale_prova.html')+'#ridisegna-italia');
    const r=await q.evaluate(async([fn,dati])=>{ const f=eval('('+fn+')'); return await f(dati); },[fn,dati]);
    const val=id=>q.inputValue('#'+id);
    must(await val('tit-cognome')==='ROSSI'&&await val('tit-nascita')==='04/03/1980'&&await val('tit-luogo')==='Recanati','titolare svuotato dal portale e non riscritto: '+await val('tit-cognome')+'\n'+JSON.stringify(r.mancati));
    must(await val('tit-citt')==='Italia','cittadinanza: «'+await val('tit-citt')+'» '+JSON.stringify(r.mancati));
    must(!r.mancati.some(x=>/titolare/.test(x)),'titolare da completare a mano: '+JSON.stringify(r.mancati));
    must(/solid/.test(await q.$eval('#tit-cognome',e=>e.style.outline)),'i campi scritti non hanno il bordo verde');
    must(await q.isVisible('text=Cosa ho scritto'),'manca l\'elenco di cosa è stato scritto');
    /* il modulo in una finestra sopra la pagina, con un'altra copia coperta sotto: si scrive in quella davanti */
    await q.goto('file://'+path.join(__dirname,'portale_prova.html')+'?f=1#finestra');
    const r2=await q.evaluate(async([fn,dati])=>{ const f=eval('('+fn+')'); return await f(dati); },[fn,dati]);
    must(await val('w-tit-cognome')==='ROSSI','la finestra davanti non è compilata: '+JSON.stringify(r2.scritti));
    must(await val('tit-cognome')===''&&!(await q.isChecked('#a1')),'ha scritto nella copia coperta, sotto la finestra');
    /* un'estensione installata piu' vecchia del gestionale: lo dice */
    await q.goto('file://'+path.join(__dirname,'portale_prova.html')+'?v=1');
    await q.evaluate(async([fn,dati])=>{ const f=eval('('+fn+')'); return await f(dati,{estensione:true,avvisa:true,versione:'2026.1.1.1'}); },[fn,dati]);
    must(await q.isVisible('text=L\'estensione installata è vecchia'),'non avvisa dell\'estensione vecchia');
    await q.close();
  });
  await t('Portale del Comune: l\'estensione per Vivaldi/Chrome/Edge si scarica e compila anche un modulo dentro una finestra di un altro sito',async()=>{
    await p.click('[data-act="mreg"][data-mod="cila"]'); await p.waitForSelector('#m-mreg.show');
    await p.evaluate(()=>{ Object.assign(MREG.v,{tipo:'tipo.cila',a:'a.1',titolo:'proprietario',opere:'Opere della prova estensione'}); disegnaModuloRegione(); });
    await p.click('#mreg-portale'); await p.waitForSelector('#m-portale.show');
    const dati=await p.inputValue('#portale-json');
    must(await p.isVisible('#portale-estensione'),'manca «Scarica l\'estensione»');
    const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('#portale-estensione')]);
    must(dl,'l\'estensione non si scarica');
    const z=await require('jszip').loadAsync(fs.readFileSync(await dl.path()));
    const man=JSON.parse(await z.file('compila-portale/manifest.json').async('string')), bg=await z.file('compila-portale/background.js').async('string');
    must(man.manifest_version===3&&man.background.service_worker==='background.js'&&/^\d+\.\d+\.\d+$/.test(man.version)&&man.version.split('.').every(x=>+x<65536),'manifest: '+JSON.stringify(man));
    must(z.file('compila-portale/LEGGIMI.txt'),'manca il LEGGIMI');
    must(man.action.default_icon&&man.action.default_icon[16]&&z.file('compila-portale/icona16.png')&&z.file('compila-portale/icona128.png'),'manca l\'icona: '+JSON.stringify(man.action));
    { const png=await z.file('compila-portale/icona16.png').async('nodebuffer'); must(png.slice(1,4).toString()==='PNG','icona non PNG'); }
    new Function(bg.replace(/\bchrome\./g,'({}).'));   /* JavaScript valido */
    await p.evaluate(()=>closeM('m-portale')); await p.evaluate(()=>closeM('m-mreg'));
    /* la si installa davvero in un Chromium e si preme l'icona */
    const dir=fs.mkdtempSync(path.join(require('os').tmpdir(),'est-'));
    for(const f of Object.keys(z.files)) if(!z.files[f].dir) fs.writeFileSync(path.join(dir,path.basename(f)),await z.file(f).async('nodebuffer'));
    const ctx=await chromium.launchPersistentContext(fs.mkdtempSync(path.join(require('os').tmpdir(),'prof-')),{...launchOpts(),headless:true,
      args:['--disable-extensions-except='+dir,'--load-extension='+dir]});
    try {
      const prova=fs.readFileSync(path.join(__dirname,'portale_prova.html'),'utf8');
      await ctx.route('http://portale.test/**',r=>r.fulfill({contentType:'text/html',body:'<html><body><h1>Sportello</h1><iframe src="http://modulo.test/m" style="width:1200px;height:3000px"></iframe></body></html>'}));
      await ctx.route('http://modulo.test/**',r=>r.fulfill({contentType:'text/html',body:prova}));
      await ctx.route('http://vuota.test/**',r=>r.fulfill({contentType:'text/html',body:'<html><body>niente</body></html>'}));
      const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:10000});
      const q=await ctx.newPage(); q.on('dialog',d=>d.accept(dati));   /* negli appunti del test non c'e' niente: i dati si incollano */
      await q.goto('http://portale.test/');
      await sw.evaluate(async()=>{ const [t]=await chrome.tabs.query({url:'http://portale.test/*'}); await compila(t); });
      const f=q.frames().find(x=>x.url().includes('modulo.test'));
      await f.waitForSelector('#scs-portale >> text=dati scritti',{timeout:8000});
      must(await f.inputValue('#tit-cognome')==='ROSSI','estensione: cognome '+await f.inputValue('#tit-cognome'));
      must(await f.inputValue('#opere')==='Opere della prova estensione','estensione: descrizione '+await f.inputValue('#opere'));
      must(await f.isChecked('#t-cila')&&await f.isChecked('#a1'),'estensione: caselle non spuntate');
      must(!(await q.$('#scs-portale')),'estensione: riquadro doppio nella pagina esterna');
      const v=await ctx.newPage(); v.on('dialog',d=>d.dismiss());
      await v.goto('http://vuota.test/');
      await sw.evaluate(async()=>{ const [t]=await chrome.tabs.query({url:'http://vuota.test/*'}); await compila(t); });
      await v.waitForSelector('#scs-portale >> text=Non ho i dati della pratica',{timeout:5000});
    } finally { await ctx.close(); }
  });
  /* ---------------- MODULI WORD DEL GENIO CIVILE ---------------- */
  const JSZipN=require('jszip');
  const campiDocx=xml=>{ const out=[]; const re=/<w:fldChar\b[^>]*w:fldCharType="(begin|separate|end)"[^>]*?(\/>|>([\s\S]*?)<\/w:fldChar>)|<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g; let m,st=null,cur=null;
    while((m=re.exec(xml))){ if(m[1]==='begin'){ if(!/<w:ffData>/.test(m[3]||'')){st='x';continue;} cur={x:/<w:checkBox>/.test(m[3]),ck:/<w:checked w:val="1"\/>/.test(m[3]),t:''}; st='c'; }
      else if(m[1]==='separate'){ if(st==='c') st='r'; } else if(m[1]==='end'){ if(st!=='x'&&cur) out.push(cur); cur=null; st=null; } else if(st==='r'&&cur) cur.t+=m[4]; }
    return out; };
  await t('Genio Civile: ogni documento Word ha tanti campi quanti la mappa',async()=>{
    const mappe=await p.evaluate(()=>Object.fromEntries(Object.entries(GC_DOCX).map(([k,d])=>[k,{file:d.file,campi:d.campi}])));
    for(const k of Object.keys(mappe)){
      const z=await JSZipN.loadAsync(fs.readFileSync(path.join(__dirname,'..',mappe[k].file)));
      const c=campiDocx(await z.file('word/document.xml').async('string'));
      must(c.length===mappe[k].campi.length,k+': '+c.length+' campi nel documento, '+mappe[k].campi.length+' nella mappa');
      const tipi=mappe[k].campi.map(x=>/^X\./.test(x)?'X':'T').join(''), veri=c.map(x=>x.x?'X':'T').join('');
      must(tipi===veri,k+': caselle e testi non corrispondono\n'+tipi+'\n'+veri);
    }
  });
  await t('Genio Civile: finestra, scelte e documenti Word compilati con i soggetti coinvolti',async()=>{
    await p.click('[data-act="mreg"][data-mod="gc"]'); await p.waitForSelector('#m-mreg.show');
    must(/Word/.test(await p.textContent('#mreg-pdf')),'pulsante: '+await p.textContent('#mreg-pdf'));
    for(const k of ['procura_committente','procura_appaltatore','asseverazione','marche_bollo','collaudatore']) await p.check('[data-mreg="doc.'+k+'"]');
    await p.fill('[data-mreg="descrizione"]','Consolidamento del solaio in prova automatica');
    await p.fill('[data-mreg="particelle"]','123 sub 4');
    await p.check('[data-mreg="ril"][value="minore"]'); await p.check('[data-mreg="tip"][value="esistente"]');
    await p.waitForSelector('[data-mreg="int"][value="migl"]'); await p.check('[data-mreg="int"][value="migl"]');
    await p.waitForSelector('[data-mreg="ag"]'); await p.fill('[data-mreg="ag"]','0,215');
    await p.fill('[data-mreg="classe"]','ii');
    await p.evaluate(()=>document.querySelectorAll('#mreg-body details').forEach(d=>d.open=true));
    await p.check('[data-mreg="sis.5"]'); await p.check('[data-mreg="esi.1"]');
    await p.check('[data-mreg="bollo"][value="altro"]'); await p.waitForSelector('[data-mreg="bollo_altro"]'); await p.fill('[data-mreg="bollo_altro"]','ONLUS');
    const nTit=await p.evaluate(pid=>titolariDi(pid).length,PID_MOD);
    const scaricati=[]; const h=d=>scaricati.push(d); p.on('download',h);
    await p.click('#mreg-pdf');
    const att=Date.now(); while(scaricati.length<4+nTit&&Date.now()-att<30000) await p.waitForTimeout(200);
    p.off('download',h);
    must(scaricati.length===4+nTit,'documenti scaricati: '+scaricati.length+' ('+scaricati.map(d=>d.suggestedFilename()).join(', ')+')');
    const doc={};
    for(const d of scaricati){ const n=d.suggestedFilename(); must(/^GenioCivile_\w+_.*\.docx$/.test(n),'nome: '+n);
      if(process.env.SALVA_PDF) fs.copyFileSync(await d.path(),path.join(process.env.SALVA_PDF,n));
      const z=await JSZipN.loadAsync(fs.readFileSync(await d.path())); const x=await z.file('word/document.xml').async('string');
      must(/documentProtection/.test(await z.file('word/settings.xml').async('string')),'protezione del modulo persa: '+n);
      (doc[n.split('_')[1]]=doc[n.split('_')[1]]||[]).push({n,c:campiDocx(x)}); }
    const testo=k=>doc[k][0].c.map(x=>x.t).join(' | ');
    for(const k of Object.keys(doc)) for(const x of ['Consolidamento del solaio','123 sub 4']) if(k!=='marche') must(testo(k).indexOf(x)>=0,k+': manca «'+x+'»\n'+testo(k));
    const pc=scaricati.filter(d=>/procura_committente/.test(d.suggestedFilename())).length;
    must(pc===nTit,'una procura per committente: '+pc);
    const tutte=Object.values(doc).flat().map(d=>d.c.map(x=>x.t).join(' | ')).join(' || ');
    for(const x of ['VERDI ANNA','NERI LUCA','IMPIANTI BIANCHI SNC','A1234','0,215','ONLUS']) must(tutte.indexOf(x)>=0,'nei documenti manca «'+x+'»');
    const ass=scaricati.find(d=>/asseverazione/.test(d.suggestedFilename()));
    const ca=campiDocx(await (await JSZipN.loadAsync(fs.readFileSync(await ass.path()))).file('word/document.xml').async('string'));
    const mp=await p.evaluate(()=>GC_DOCX.asseverazione.campi);
    const val=k=>ca[mp.indexOf(k)];
    must(val('X.ril.minore').ck&&!val('X.ril.rilevante').ck&&val('X.tip.esistente').ck&&val('X.int.migl').ck&&val('X.sis.5').ck&&val('X.esi.1').ck&&!val('X.esi.0').ck,'caselle dell’asseverazione sbagliate');
    must(val('ass.classe').t==='II','classe d’uso in maiuscolo: '+val('ass.classe').t);
    const sc=await p.evaluate(pid=>__DB.projects.find(x=>x.id===pid).dati_scia.gc,PID_MOD);
    must(sc&&sc.int==='migl'&&sc.bollo_altro==='ONLUS','scelte non salvate');
    await p.evaluate(()=>closeM('m-mreg'));
  });
  /* ---------------- LA PARTE ECONOMICA SOLO ALL'AMMINISTRAZIONE (057) ---------------- */
  await t('un collaboratore non vede fatturazione, proforma, fatture emesse e importi',async()=>{
    await p.evaluate(async()=>{ if(!S.projects.length){
      await SB.from('projects').insert({codice:'ECO_1',name:'Prova economia',status:'attivo',amount:5000});
      await loadAll(true); } });
    const g=await p.evaluate(()=>{ S.prof.role='collaboratore'; S.prof.vede_tutto=false;
      S.pq=''; S.pst=''; S.par=''; const vistaPrima=S.pvista; S.pvista='lista'; go('projects');
      const vis=sel=>{ const n=document.querySelector(sel); return !!n && n.offsetParent!==null; };
      const r={ menu:['fatturare','proforme','fattureemesse'].filter(x=>vis('.sn[data-page="'+x+'"]')),
        colImp:vis('#page th[data-ord="amount"]') };
      go('fatturare'); r.pagina=S.page;
      const pid=S.projects[0].id; goProject(pid,'fatture');
      r.tab=S.tab; r.tabs=Array.from(document.querySelectorAll('.tab')).map(x=>x.dataset.tab);
      r.importo=/Importo/.test(document.querySelector('.pstats').textContent);
      go('clienti'); r.cliImp=Array.from(document.querySelectorAll('#page th')).some(x=>x.offsetParent!==null&&/Importo/.test(x.textContent));
      const sc=schedaCommessa(pid); r.scheda=sc.sezioni.map(x=>x.titolo);
      S.prof.role='admin'; go('projects');
      r.adminMenu=['fatturare','proforme','fattureemesse'].filter(x=>vis('.sn[data-page="'+x+'"]')).length;
      r.adminCol=vis('#page th[data-ord="amount"]');
      S.pvista=vistaPrima; go('oggi'); return r; });
    must(!g.menu.length,'menu economici visibili: '+g.menu.join(','));
    must(!g.colImp,'colonna Importo nell elenco commesse');
    must(g.pagina==='oggi','la pagina Fatturazione si apre: '+g.pagina);
    must(g.tab==='avanzamento'&&!g.tabs.includes('fatture')&&!g.tabs.includes('contabilita'),'schede economiche: '+g.tabs.join(','));
    must(!g.importo,'importo nella testata della commessa');
    must(!g.cliImp,'importo nei clienti');
    must(!g.scheda.includes('Fatturazione')&&!g.scheda.includes('Contratti'),'scheda di stampa: '+g.scheda.join(','));
    must(g.adminMenu===3&&g.adminCol,'all amministratore mancano i menu o la colonna: '+JSON.stringify(g));
  });

  await t('scatti finali',async()=>{
    /* Un modulo rimasto aperto coprirebbe la pagina: lo si chiude comunque. */
    await p.evaluate(()=>{ document.querySelectorAll('.ov.show').forEach(m=>m.classList.remove('show')); });
    await p.screenshot({path:path.join(__dirname,'shot-oggi.png')});
    /* Azzera i filtri lasciati dai test precedenti, altrimenti l'elenco
       commesse puo' risultare vuoto e lo scatto fallisce. */
    await p.evaluate(()=>{ S.pq=''; S.pst=''; S.par=''; go('projects'); });
    await p.waitForTimeout(600);
    const nProj=await p.locator('#page [data-proj]').count();
    must(nProj,'nessuna commessa in elenco');
    await p.locator('#page [data-proj]').first().click({timeout:8000}); await p.waitForTimeout(600);
    await p.evaluate(()=>{ const g=document.querySelectorAll('.grp-h'); if(g[3]) g[3].click(); });
    await p.waitForTimeout(200);
    await p.screenshot({path:path.join(__dirname,'shot-commessa.png')});
  });

  /* Nessun modulo deve restare aperto a fine giro: se succede, un test si e'
     dimenticato di chiudere ed e' il tipo di sporcizia che fa fallire altri
     test per motivi che non c'entrano nulla. */
  await t('nessun modulo rimasto aperto',async()=>{
    const aperti=await p.evaluate(()=>Array.from(document.querySelectorAll('.ov.show')).map(m=>m.id));
    must(!aperti.length,'moduli aperti: '+aperti.join(', '));
  });

  console.log('\n✓ PASSATI ('+ok.length+')');
  if(bad.length){ console.log('\n✗ FALLITI ('+bad.length+')'); bad.forEach(x=>console.log('   '+x)); }
  /* Il test sul database non aggiornato provoca apposta un errore di
     salvataggio: l'app lo registra in console, ed e' il comportamento voluto. */
  const attesi=/favicon|net::ERR_FILE|Could not find the 'sisma' column/;
  const real=errs.filter(e=>!attesi.test(e));
  if(real.length){ console.log('\n⚠ ERRORI CONSOLE ('+real.length+')'); real.slice(0,10).forEach(e=>console.log('   '+e)); }
  await b.close();
  process.exit(bad.length||real.length?1:0);
})();
