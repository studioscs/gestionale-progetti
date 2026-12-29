/* Mock in-memory di Supabase: replica il minimo dell'API usata dall'app */
(function(){
  const UID='u-me', U2='u-due';
  const DB={
    profiles:[{id:UID,full_name:'Francesco Neri',email:'f@scs.it',role:'admin',attivo:true},
              {id:U2,full_name:'Anna Verdi',email:'a@scs.it',role:'collaboratore',attivo:true}],
    projects:[], tasks:[], commessa_fasi:[], commessa_pratiche:[],
    pratica_eventi:[], notifiche:[], time_entries:[], files:[],
    project_fasi:[], project_sottofasi:[], commessa_fatture:[], clienti:[],
    profili_costi:[], enti_pa:[], commessa_sal:[], commessa_varianti:[], task_messaggi:[],
    commessa_contratti:[], commessa_fattura_righe:[], commessa_spese:[], costi_generali:[],
    preventivi:[], preventivo_modelli:[], pratiche_catalogo:[],
    studio_impostazioni:[{id:1,dati:{}}], commessa_testatine:[], moduli_pdf:[],
    commessa_discipline:[], commessa_discipline_costi:[], commessa_tempi:[], commessa_verifiche:[],
    commessa_modelli:[], bim_libreria:[], prezzari:[]
  };
  window.__DB=DB;
  window.__BIM_BASE='../bim/';
  /* Colonne che il database NON ha: simula una migrazione non eseguita, come fa
     PostgREST quando l'app e' piu' avanti dello schema. */
  window.__COLONNE_ASSENTI=[];
  function verificaColonne(v){
    const assenti=window.__COLONNE_ASSENTI||[]; if(!assenti.length) return null;
    for(const rec of (Array.isArray(v)?v:[v]))
      for(const k of Object.keys(rec||{}))
        if(assenti.includes(k))
          return {message:"Could not find the '"+k+"' column of 'projects' in the schema cache"};
    return null;
  }
  /* Colonne NOT NULL, come le dichiarano le migrazioni. Servono a riprodurre il
     rifiuto del database: senza, un inserimento che in Supabase fallisce qui
     passava liscio e il guasto si vedeva solo in produzione. */
  const NOTNULL={
    tasks:['title','status','is_milestone','opzionale','sort_order'],
    commessa_fasi:['project_id','fase_key','nome','ordine','stato'],
    projects:['name','status'],
    commessa_pratiche:['project_id','ente','tipo','stato'],
    time_entries:['entry_date','hours'],
    commessa_contratti:['project_id','numero','tipo','oggetto','importo','stato'],
    commessa_fatture:['project_id','descrizione','stato'],
    commessa_fattura_righe:['fattura_id','descrizione','importo'],
    commessa_spese:['project_id','tipo','importo','data_spesa'],
    costi_generali:['categoria','descrizione','importo','data_spesa'],
    preventivi:['anno','progressivo','data','stato','voci','articoli'],
    preventivo_modelli:['chiave','nome','voci','articoli'],
    pratiche_catalogo:['chiave','tipo','ordine','procura','attivo'],
    commessa_discipline:['project_id','disciplina','ruolo'],
    commessa_discipline_costi:['assegnazione_id'],
    commessa_tempi:['project_id','mesi'],
    commessa_verifiche:['project_id'],
    commessa_modelli:['project_id'], bim_libreria:['tipo','nome'], prezzari:['nome','percorso'],
    profili_costi:['profile_id','valido_dal']
  };
  /* VINCOLI DI COERENZA, come li dichiara il database vero. Senza, in
     laboratorio passa roba che in produzione viene rifiutata: e' cosi' che la
     parcella di un esterno - zero ore - e' arrivata rotta agli utenti. */
  const VINCOLI={
    tasks:[
      [r=>r.pratica_ruolo===undefined||r.pratica_ruolo===null||['inizio','fine'].includes(r.pratica_ruolo),'ck_tasks_pratica_ruolo']
    ],
    time_entries:[
      [r=>{ const est=(r.esterno||'').trim();
            const h=Number(r.hours||0);
            if(est) return h===0;                 // parcella: nessuna ora
            if(r.operator_id===undefined) return true;  // aggiornamento parziale
            return h>0; },                        // ore dello studio: positive
       'ck_ore_o_parcella'],
      [r=>!(r.data_pagamento&&!r.pagato), 'ck_pagamento_coerente']
    ],
    preventivi:[
      [r=>r.stato===undefined||['bozza','inviato','accettato','rifiutato'].includes(r.stato),'preventivi_stato_check'],
      [r=>r.progressivo===undefined||Number(r.progressivo)>0,'preventivi_progressivo_check']
    ],
    costi_generali:[
      [r=>r.categoria===undefined||['qualita','consulenze','utenze','affitto',
        'software','hardware','assicurazioni','formazione','ordini_professionali',
        'veicoli','cancelleria','banca','altro'].includes(r.categoria),
       'costi_generali_categoria_check'],
      [r=>r.importo===undefined||Number(r.importo)>=0, 'costi_generali_importo_check'],
      [r=>!(r.data_pagamento&&!r.pagato), 'ck_costi_pagamento_coerente']
    ]
  };
  /* Trigger trg_pratica_da_attivita della migrazione 033: chiusa l'attivita'
     che avvia o conclude una pratica, la pratica cambia stato e lo scrive nel
     suo diario. */
  function praticaDaAttivita(t,prima){
    if(!t.pratica_id||t.status!=='completato'||prima==='completato') return;
    const p=DB.commessa_pratiche.find(x=>x.id===t.pratica_id); if(!p) return;
    const oggi=new Date().toISOString().slice(0,10);
    if(t.pratica_ruolo==='inizio'&&['da_preparare','in_preparazione'].includes(p.stato)){
      p.stato='inviata'; p.data_invio=p.data_invio||oggi;
      if(!p.data_scadenza&&Number(p.termine_giorni)>0){ const d=new Date(p.data_invio); d.setDate(d.getDate()+Number(p.termine_giorni));
        p.data_scadenza=d.toISOString().slice(0,10); }
      DB.pratica_eventi.push({id:uid(),pratica_id:p.id,tipo:'invio',data:oggi,created_at:new Date().toISOString(),
        descrizione:"Avviata con l'attività «"+t.title+"»",created_by:UID});
    } else if(t.pratica_ruolo==='fine'&&!['rilasciata','respinta','non_necessaria'].includes(p.stato)){
      p.stato='rilasciata'; p.data_esito=p.data_esito||oggi;
      DB.pratica_eventi.push({id:uid(),pratica_id:p.id,tipo:'rilascio',data:oggi,created_at:new Date().toISOString(),
        descrizione:"Conclusa con l'attività «"+t.title+"»",created_by:UID});
    }
  }
  function verificaVincoli(table,rec){
    for(const [ok,nome] of (VINCOLI[table]||[]))
      if(!ok(rec)) return {message:'new row for relation "'+table
        +'" violates check constraint "'+nome+'"'};
    return null;
  }

  let seq=0; const uid=()=>'id'+(++seq);
  const clone=x=>JSON.parse(JSON.stringify(x));
  const giornoPrima=d=>{ const x=new Date(d+'T00:00:00'); x.setDate(x.getDate()-1);
    return x.toISOString().slice(0,10); };
  const r2=n=>Math.round(n*100)/100;

  /* --- trigger della migrazione 012, replicati --- */
  function percSal(s){
    if(s.percentuale!=null) return;
    const p=DB.projects.find(x=>x.id===s.project_id);
    const base=p&&Number(p.importo_lavori||0);
    if(base>0) s.percentuale=Math.min(100,r2(Number(s.importo_progressivo||0)/base*100));
  }
  function maturaDL(s){
    const p=DB.projects.find(x=>x.id===s.project_id);
    const compenso=p?Number(p.compenso_dl||0):0;
    const perc=Number(s.percentuale||0);
    if(compenso<=0||perc<=0) return;
    const maturato=r2(compenso*perc/100);
    const prima=DB.commessa_fatture.filter(f=>f.project_id===s.project_id&&f.sal_id&&f.stato!=='annullata')
      .filter(f=>{const s2=DB.commessa_sal.find(y=>y.id===f.sal_id); return s2&&s2.numero<s.numero;})
      .reduce((a,f)=>a+Number(f.imponibile||0),0);
    const quota=r2(maturato-prima);
    const desc='Direzione lavori — quota su SAL n. '+s.numero+' ('+perc.toFixed(2)+'%)';
    const esistente=DB.commessa_fatture.find(f=>f.sal_id===s.id&&f.stato!=='annullata');
    if(quota<=0){ if(esistente&&['da_emettere','pronta'].includes(esistente.stato)) esistente.imponibile=0; return; }
    if(esistente){ if(['da_emettere','pronta'].includes(esistente.stato)){
        esistente.imponibile=quota; esistente.descrizione=desc; } return; }
    DB.commessa_fatture.push({id:uid(),project_id:s.project_id,descrizione:desc,
      ordine:DB.commessa_fatture.filter(f=>f.project_id===s.project_id).length+1,
      imponibile:quota,data_prevista:s.data_emissione||null,stato:'pronta',sal_id:s.id,
      created_at:new Date().toISOString()});
    prontaInRichiesta(DB.commessa_fatture[DB.commessa_fatture.length-1]);
  }
  /* Trigger della migrazione 045: «pronta» non resta, diventa una richiesta
     di fatturazione (con la nota del perche') e la data prevista va a oggi
     se manca o e' piu' avanti. */
  function prontaInRichiesta(f,nota){
    if(f.stato!=='pronta') return;
    const oggi=new Date().toISOString().slice(0,10);
    f.stato='da_emettere';
    if(!f.richiesta_at){ f.richiesta_at=new Date().toISOString(); f.richiesta_da=f.richiesta_da||UID;
      f.richiesta_note=f.richiesta_note||nota||(f.sal_id?'Quota di direzione lavori maturata con il SAL':'Segnato come pronto da emettere'); }
    if(!f.data_prevista||f.data_prevista>oggi) f.data_prevista=oggi;
  }
  /* Trigger della migrazione 005 (con la 045): la fase completata fa maturare
     gli scaglioni agganciati, che diventano richieste */
  /* Migrazione 047: la richiesta nata dalla fase sparisce se la fase si
     riapre o se lo scaglione si stacca da una fase completata */
  const togliRichiestaFase=f=>{ f.richiesta_at=null; f.richiesta_da=null; f.richiesta_note=null; };
  const richiestaDiFase=f=>f.stato==='da_emettere'&&!f.proforma_numero&&/^Fase «/.test(f.richiesta_note||'');
  function controllaRichiesteDiFase(){
    DB.commessa_fatture.filter(richiestaDiFase).forEach(f=>{
      const fa=DB.commessa_fasi.find(x=>x.id===f.fase_id);
      if(!fa||fa.stato!=='completata') togliRichiestaFase(f); });
  }
  /* Migrazione 069: un collaboratore non crea fasi (salvo nella commessa creata da
     lui) e non ne cambia titolo, disciplina e responsabile; le squadre le scrive
     solo l'amministrazione */
  function soloAdmin(table,righe,upd){
    if(typeof S==='undefined'||!S.prof||S.prof.role!=='collaboratore') return null;
    if(table==='commessa_discipline') return {message:'new row violates row-level security policy for table "commessa_discipline"',code:'42501'};
    if(table!=='commessa_fasi') return null;
    if(!upd) return righe.every(r=>(DB.projects.find(p=>p.id===r.project_id)||{}).created_by===UID)?null:{message:"Le fasi le aggiunge solo l'amministrazione",code:'42501'};
    const K=['nome','descrizione','icona','disciplina','responsabile_id','ordine','fase_key','project_id','sostituita_da'];
    return righe.some(r=>K.some(k=>k in upd&&(upd[k]??null)!==(r[k]??null)))?{message:"Titolo, disciplina e responsabile di una fase li cambia solo l'amministrazione",code:'42501'}:null;
  }
  function maturaFase(fa){
    if(fa.stato!=='completata') return controllaRichiesteDiFase();
    DB.commessa_fatture.filter(f=>f.fase_id===fa.id&&f.stato==='da_emettere'&&!f.richiesta_at).forEach(f=>{
      f.stato='pronta'; prontaInRichiesta(f,'Fase «'+fa.nome+'» completata il '+new Date().toLocaleDateString('it-IT')); });
  }
  /* Migrazione 048: stato della commessa e delle fasi insieme */
  function fasiStatoCommessa(fa){
    const p=DB.projects.find(x=>x.id===fa.project_id); if(!p) return;
    const ff=DB.commessa_fasi.filter(x=>x.project_id===p.id);
    const aperte=ff.filter(x=>x.stato!=='completata'&&x.stato!=='non_applicabile').length;
    const fatte=ff.filter(x=>x.stato==='completata').length;
    if(aperte===0&&fatte>0) p.status='completato';
    else if(p.status==='completato'&&fa.stato!=='completata'&&fa.stato!=='non_applicabile') p.status='attivo';
  }
  function commessaCompletaFasi(p){
    if(p.status!=='completato') return;
    const oggi=new Date().toISOString().slice(0,10);
    DB.commessa_fasi.filter(x=>x.project_id===p.id&&x.stato!=='completata'&&x.stato!=='non_applicabile')
      .forEach(x=>{ x.stato='completata'; x.data_completamento=x.data_completamento||oggi; maturaFase(x); });
  }
  /* Trigger della migrazione 021: l'importo della commessa e' la somma degli
     atti accettati. Finche' la commessa non ha atti, resta quello scritto a
     mano - come fa il database. */
  function ricalcolaImporto(pid){
    const atti=DB.commessa_contratti.filter(c=>c.project_id===pid);
    if(!atti.length) return;
    const tot=r2(atti.filter(c=>c.stato==='accettato')
      .reduce((a,c)=>a+Number(c.importo||0),0));
    const p=DB.projects.find(x=>x.id===pid);
    if(p) p.amount=tot;
  }
  /* Trigger della migrazione 024: l'imponibile dello scaglione e' la somma
     delle sue righe. Senza righe resta quello scritto a mano, come fa il
     database. */
  function ricalcolaImponibile(fid){
    const rr=DB.commessa_fattura_righe.filter(r=>r.fattura_id===fid);
    if(!rr.length) return;
    /* migrazione 040: le anticipazioni art. 15 restano fuori dall'imponibile */
    const tot=r2(rr.filter(r=>!r.art15).reduce((a,r)=>a+Number(r.importo||0),0));
    const f=DB.commessa_fatture.find(x=>x.id===fid);
    if(f) f.imponibile=tot;
  }
  /* Trigger della migrazione 025: la fine prevista della commessa segue le sue
     fasi. Solo in avanti, e mai su una commessa chiusa o archiviata. */
  function allineaFine(pid){
    const p=DB.projects.find(x=>x.id===pid);
    if(!p||p.status==='completato'||p.archiviato) return;
    const date=DB.commessa_fasi.filter(f=>f.project_id===pid)
      .map(f=>f.data_fine_prevista).filter(Boolean).sort();
    const ultima=date[date.length-1];
    if(ultima&&(!p.end_date||ultima>p.end_date)) p.end_date=ultima;
  }
  function applicaVariante(v){
    if(v.stato!=='approvata'||v._applicata||!v.aggiorna_importo||v.importo==null) return;
    const p=DB.projects.find(x=>x.id===v.project_id);
    if(p){ p.importo_lavori=Number(p.importo_lavori||0)+Number(v.importo); v._applicata=true; }
  }

  function Q(table){
    // vista calcolata: conteggio messaggi per pratica
    if(table==='v_pratiche_chat'){
      DB[table]=DB.commessa_pratiche.map(p=>({pratica_id:p.id,project_id:p.project_id,
        messaggi:DB.pratica_eventi.filter(e=>e.pratica_id===p.id&&e.tipo==='messaggio').length,
        eventi_totali:DB.pratica_eventi.filter(e=>e.pratica_id===p.id).length}));
    }
    let rows=()=>clone(DB[table]||[]);
    const flt=[]; let ord=null, lim=null, off=0, single=false, maybe=false;
    const api={
      /* Come PostgREST: con un elenco di colonne arrivano SOLO quelle. Prima il
         finto database restituiva sempre tutto, e un elenco dimenticato
         nell'app (il collegamento attivita'-pratica) passava inosservato. */
      select(c,o){ if(o&&o.head){api._count=true;}
        if(typeof c==='string'&&c.trim()&&c.indexOf('*')<0&&c.indexOf('(')<0)
          api._cols=c.split(',').map(x=>x.trim()).filter(Boolean);
        return api; },
      order(c,o){ ord={c,asc:!o||o.ascending!==false}; return api; },
      limit(n){ lim=n; return api; },
      range(a,b){ off=a; lim=b-a+1; return api; },
      eq(c,v){ flt.push(r=>r[c]===v); return api; },
      neq(c,v){ flt.push(r=>r[c]!==v); return api; },
      in(c,a){ flt.push(r=>a.includes(r[c])); return api; },
      single(){ single=true; return api; },
      maybeSingle(){ maybe=true; return api; },
      insert(v){ const err=verificaColonne(v); if(err){ api._err=err; return api; }
        let arr=Array.isArray(v)?v:[v];
        { const e=soloAdmin(table,arr); if(e){ api._err=e; return api; } }
        /* PostgREST costruisce UN SOLO insert con l'unione delle chiavi di tutte
           le righe: dove una chiave manca ci mette NULL, non il default della
           colonna. Una riga costruita a mano, con meno campi delle altre, fa
           quindi fallire l'intero blocco. */
        const chiavi={}; arr.forEach(x=>Object.keys(x||{}).forEach(k=>chiavi[k]=1));
        arr=arr.map(x=>{ const o={}; Object.keys(chiavi).forEach(k=>o[k]=x[k]===undefined?null:x[k]); return o; });
        for(const r of arr) for(const k of (NOTNULL[table]||[]))
          if(k in r && r[k]===null){
            api._err={message:'null value in column "'+k+'" of relation "'+table
                      +'" violates not-null constraint'};
            return api;
          }
        for(const r of arr){ const v=verificaVincoli(table,r); if(v){ api._err=v; return api; } }
        /* indici unici della 060, 064 e 066 */
        for(const r of arr){
          const doppio=table==='commessa_discipline'&&r.ruolo==='responsabile'
              ? DB[table].some(x=>r.fase_id?x.fase_id===r.fase_id&&x.ruolo==='responsabile':!x.fase_id&&x.ruolo==='responsabile'&&x.project_id===r.project_id&&x.disciplina===r.disciplina)&&'uq_disciplina_responsabile'
            : table==='commessa_tempi'?DB[table].some(x=>(r.fase_id&&x.fase_id===r.fase_id)||(r.task_id&&x.task_id===r.task_id))&&'uq_tempo':'';
          if(doppio){ api._err={message:'duplicate key value violates unique constraint "'+doppio+'"'}; return api; } }
        const made=arr.map(x=>Object.assign({id:uid(),created_at:new Date().toISOString()},x));
        /* Replica il trigger trg_chiudi_costo della migrazione 009: inserendo un
           nuovo costo, il periodo aperto precedente si chiude il giorno prima. */
        if(table==='profili_costi') made.forEach(n=>{
          DB.profili_costi.forEach(r=>{ if(r.profile_id===n.profile_id&&!r.valido_al&&r.valido_dal<n.valido_dal)
            r.valido_al=giornoPrima(n.valido_dal); }); });
        DB[table].push(...made);
        if(table==='tasks') made.forEach(t=>praticaDaAttivita(t,null));
        /* Trigger della migrazione 012: percentuale calcolata e quota di DL
           che matura sul SAL. Replicati qui perche' l'app ci conta. */
        if(table==='commessa_sal') made.forEach(percSal), made.forEach(maturaDL);
        if(table==='commessa_varianti') made.forEach(applicaVariante);
        if(table==='commessa_contratti') made.forEach(c=>ricalcolaImporto(c.project_id));
        if(table==='commessa_fattura_righe') made.forEach(r=>ricalcolaImponibile(r.fattura_id));
        if(table==='commessa_fasi') made.forEach(f=>allineaFine(f.project_id));
        if(table==='commessa_fatture') made.forEach(f=>prontaInRichiesta(f));
        api._res=made; return api; },
      upsert(v,opt){ const arr=Array.isArray(v)?v:[v]; const keys=(opt&&opt.onConflict||'').split(',').filter(Boolean);
        const made=[];
        arr.forEach(x=>{ const dup=keys.length&&DB[table].some(r=>keys.every(k=>r[k]===x[k]));
          if(dup&&opt&&opt.ignoreDuplicates)return;
          /* come Postgres: con il conflitto la riga esistente si aggiorna */
          if(dup){ const r=DB[table].find(r=>keys.every(k=>r[k]===x[k])); Object.assign(r,x); made.push(r); return; }
          const rec=Object.assign({id:uid(),created_at:new Date().toISOString()},x); DB[table].push(rec); made.push(rec); });
        if(table==='commessa_fasi') made.forEach(f=>allineaFine(f.project_id));
        api._res=made; return api; },
      update(v){ const err=verificaColonne(v); if(err){ api._err=err; return api; }
        api._upd=v; return api; },
      /* Replica il trigger trg_stamp_task_completion della migrazione 001:
         chiudendo un'attivita' il database segna quando e da chi. Con una
         differenza voluta: se l'aggiornamento porta gia' una completed_at la si
         rispetta, mentre Postgres la sovrascriverebbe con now(). Serve ai test
         per collocare il lavoro in una data precisa. */
      _stampaChiusura(){
        if(table!=='tasks'||!api._upd||api._upd.status===undefined) return;
        if(api._upd.status==='completato'){
          if(api._upd.completed_at===undefined) api._upd.completed_at=new Date().toISOString();
          if(api._upd.completed_by===undefined) api._upd.completed_by=UID;
        }else{ api._upd.completed_at=null; api._upd.completed_by=null; }
      },
      _dopoUpdate(){
        if(table==='commessa_sal') DB.commessa_sal.filter(r=>flt.every(f=>f(r)))
          .forEach(r=>{ percSal(r); maturaDL(r); });
        if(table==='commessa_varianti') DB.commessa_varianti.filter(r=>flt.every(f=>f(r)))
          .forEach(applicaVariante);
        if(table==='commessa_contratti') DB.commessa_contratti.filter(r=>flt.every(f=>f(r)))
          .forEach(c=>ricalcolaImporto(c.project_id));
        /* come il trigger: anche lo scaglione da cui una voce se ne va */
        if(table==='commessa_fattura_righe') DB.commessa_fatture.forEach(f=>ricalcolaImponibile(f.id));
        if(table==='commessa_fasi') DB.commessa_fasi.filter(r=>flt.every(f=>f(r)))
          .forEach(f=>{ allineaFine(f.project_id); maturaFase(f); if(api._upd&&'stato' in api._upd) fasiStatoCommessa(f); });
        if(table==='projects'&&api._upd&&api._upd.status==='completato')
          DB.projects.filter(r=>flt.every(f=>f(r))).forEach(commessaCompletaFasi);
        if(table==='commessa_fatture'){ DB.commessa_fatture.filter(r=>flt.every(f=>f(r))).forEach(f=>prontaInRichiesta(f));
          if(api._upd&&'fase_id' in api._upd) controllaRichiesteDiFase(); }
      },
      delete(){ api._del=true; return api; },
      then(res,rej){
        try{
          if(api._err) return res({data:null,error:api._err});
          if(api._upd){ api._stampaChiusura();
            { const v=verificaVincoli(table,api._upd)||soloAdmin(table,DB[table].filter(r=>flt.every(f=>f(r))),api._upd); if(v) return res({data:null,error:v}); }
            const toccate=[];
            DB[table].forEach(r=>{ if(flt.every(f=>f(r))){ const prima=r.status; Object.assign(r,api._upd); toccate.push(r);
              if(table==='tasks') praticaDaAttivita(r,prima); } });
            api._dopoUpdate();
            /* come PostgREST: con .select() tornano le righe cambiate (per il modello 3D: nessuna = qualcun altro ha salvato prima) */
            if(maybe&&table==='commessa_modelli') return res({data:clone(toccate)[0]||null,error:null});
            return res({data:null,error:null}); }
          if(api._del){ const tolti=DB[table].filter(r=>flt.every(f=>f(r)));
            DB[table]=DB[table].filter(r=>!flt.every(f=>f(r)));
            if(table==='commessa_contratti') tolti.forEach(c=>ricalcolaImporto(c.project_id));
            if(table==='commessa_fattura_righe') tolti.forEach(r=>ricalcolaImponibile(r.fattura_id));
            /* cascade: tolta la fase se ne vanno le sue attivita', gli scaglioni e le pratiche restano staccati */
            if(table==='tasks') tolti.forEach(t=>{ DB.commessa_tempi=DB.commessa_tempi.filter(x=>x.task_id!==t.id); });
            if(table==='commessa_fasi') tolti.forEach(f=>{ const att=DB.tasks.filter(t=>t.commessa_fase_id===f.id).map(t=>t.id);
              DB.commessa_tempi=DB.commessa_tempi.filter(x=>x.fase_id!==f.id&&!att.includes(x.task_id)); DB.tasks=DB.tasks.filter(t=>t.commessa_fase_id!==f.id);
              { const via=DB.commessa_discipline.filter(x=>x.fase_id===f.id).map(x=>x.id); DB.commessa_discipline=DB.commessa_discipline.filter(x=>x.fase_id!==f.id); DB.commessa_discipline_costi=DB.commessa_discipline_costi.filter(x=>!via.includes(x.assegnazione_id)); }
              DB.commessa_fatture.forEach(x=>{ if(x.fase_id===f.id) x.fase_id=null; });
              (DB.commessa_pratiche||[]).forEach(x=>{ if(x.fase_id===f.id) x.fase_id=null; }); });
            /* cascade della 060: tolta la persona dalla disciplina, via i suoi costi */
            if(table==='commessa_discipline') tolti.forEach(d=>{ DB.commessa_discipline_costi=
              DB.commessa_discipline_costi.filter(r=>r.assegnazione_id!==d.id); });
            /* cascade: cancellando lo scaglione spariscono le sue righe */
            if(table==='commessa_fatture') tolti.forEach(f=>{ DB.commessa_fattura_righe=
              DB.commessa_fattura_righe.filter(r=>r.fattura_id!==f.id); });
            return res({data:null,error:null}); }
          if(api._res!==undefined){ const d=api._res; return res({data:single||maybe?d[0]||null:d,error:null}); }
          let d=rows().filter(r=>flt.every(f=>f(r)));
          if(api._count) return res({data:null,count:d.length,error:null});
          if(ord) d.sort((a,b)=>{const x=a[ord.c],y=b[ord.c];
            if(x==null&&y==null)return 0; if(x==null)return 1; if(y==null)return -1;
            return (x>y?1:x<y?-1:0)*(ord.asc?1:-1);});
          if(lim) d=d.slice(off,off+lim);
          if(api._cols){
            /* una colonna che il database non ha (migrazione non eseguita) e' un errore */
            const assenti=window.__COLONNE_ASSENTI||[];
            const manca=api._cols.find(k=>assenti.indexOf(k)>=0);
            if(manca) return res({data:null,error:{message:'column '+table+'.'+manca+' does not exist'}});
            d=d.map(r=>{ const o={}; api._cols.forEach(k=>{ o[k]=r[k]===undefined?null:r[k]; }); return o; });
          }
          return res({data:single||maybe?(d[0]||null):d,error:null});
        }catch(e){ return res({data:null,error:{message:String(e)}}); }
      }
    };
    return api;
  }
  /* Funzione della migrazione 016: assegna il progressivo di invio una volta
     sola per fattura, come fa il database. */
  let seqProg=1000;
  function assegnaProgressivo(fid){
    const f=DB.commessa_fatture.find(x=>x.id===fid);
    if(!f) return null;
    if(f.progressivo_invio!=null) return f.progressivo_invio;
    f.progressivo_invio=seqProg++;
    return f.progressivo_invio;
  }

  window.supabase={createClient:function(url,key,opts){
    /* i test controllano che l'app chieda esplicitamente il flusso implicit */
    window.__CLIENTOPTS=opts;
    return {
    from:t=>Q(t),
    rpc:(nome,args)=>{
      if(nome==='assegna_progressivo')
        return Promise.resolve({data:assegnaProgressivo(args&&args.fattura),error:null});
      /* Migrazione 050: le righe di una copia tornano senza far scattare i
         trigger (qui: senza le imitazioni dei trigger), le esistenti restano
         o si sovrascrivono. Solo l'admin; profiles no. */
      if(nome==='ripristina_righe'){
        const me=(DB.profiles||[]).find(p=>p.id===UID);
        if(!me||me.role!=='admin') return Promise.resolve({data:null,error:{message:'Il ripristino lo fa solo un amministratore'}});
        if(args.tabella==='profiles'||args.tabella==='notifiche') return Promise.resolve({data:null,error:{message:'Questa tabella non si ripristina: '+args.tabella}});
        if(window.__RIPR_ERR&&window.__RIPR_ERR(args)) return Promise.resolve({data:null,error:{message:'riga rifiutata per prova'}});
        DB[args.tabella]=DB[args.tabella]||[];
        let n=0;
        (args.righe||[]).forEach(r=>{ if(!r||r.id==null) return;
          const i=DB[args.tabella].findIndex(x=>x.id===r.id);
          if(i<0){ DB[args.tabella].push(clone(r)); n++; }
          else if(args.sovrascrivi){ DB[args.tabella][i]=Object.assign({},DB[args.tabella][i],clone(r)); n++; } });
        if(args.tabella==='commessa_fattura_righe') DB.commessa_fatture.forEach(f=>ricalcolaImponibile(f.id));
        if(args.tabella==='commessa_contratti') (args.righe||[]).forEach(c=>c&&ricalcolaImporto(c.project_id));
        return Promise.resolve({data:n,error:null});
      }
      /* Migrazione 058: utenti e password senza email, solo l'admin */
      if(nome==='admin_crea_utente'||nome==='admin_imposta_password'){
        const me=(DB.profiles||[]).find(p=>p.id===UID);
        if(!me||me.role!=='admin') return Promise.resolve({data:null,error:{message:'Solo un amministratore può creare utenti'}});
        if(String(args.p_password||'').length<8) return Promise.resolve({data:null,error:{message:'La password provvisoria deve avere almeno 8 caratteri'}});
        window.__PWDPROVV=(window.__PWDPROVV||[]).concat([{nome,args:clone(args)}]);
        if(nome==='admin_imposta_password') return Promise.resolve({data:'x@scs.it',error:null});
        const em=String(args.p_email).trim().toLowerCase(), gia=(DB.profiles||[]).find(p=>(p.email||'').toLowerCase()===em);
        if(gia) return Promise.resolve({data:gia.id,error:null});
        const id='u-'+Math.random().toString(36).slice(2,8);
        DB.profiles.push({id,full_name:args.p_nome,email:em,role:'viewer',attivo:true,vede_tutto:false});
        return Promise.resolve({data:id,error:null});
      }
      return Promise.resolve({data:null,error:{message:'rpc sconosciuta: '+nome}});
    },
    auth:{
      /* __PWDDASCEGLIERE riproduce l'account invitato che non ha ancora scelto
         una password: su Supabase e' un dato dell'utente, qui e' un
         interruttore che i test accendono. */
      getSession:()=>Promise.resolve({data:{session:window.__NOSESSION?null:{user:{id:UID,email:'f@scs.it',
        user_metadata:{pwd_da_scegliere:!!window.__PWDDASCEGLIERE}}}}}),
      getUser:()=>Promise.resolve({data:{user:{id:UID,email:'f@scs.it',
        user_metadata:{pwd_da_scegliere:!!window.__PWDDASCEGLIERE}}}}),
      onAuthStateChange:(cb)=>{ window.__AUTHCB=cb; return {data:{subscription:{unsubscribe(){}}}}; },
      /* __EXCHFAIL fa fallire lo scambio del codice, come capiterebbe aprendo
         il link da un dispositivo diverso da quello con cui e' stato chiesto
         il recupero - il caso vero che ha causato il bug segnalato. */
      exchangeCodeForSession:(code)=>{ window.__EXCHANGED=code;
        if(window.__EXCHFAIL) return Promise.resolve({data:null,
          error:{message:'invalid request: both auth code and code verifier should be non-empty'}});
        window.__NOSESSION=false; window.__PWDDASCEGLIERE=window.__PWDDASCEGLIERE||false;
        return Promise.resolve({data:{session:{user:{id:UID,email:'f@scs.it'}}},error:null}); },
      updateUser:(attrs)=>{ window.__UPDATED=attrs;
        if(attrs.password==='VecchiaPass1') return Promise.resolve({data:null,error:{message:'New password should be different from the old password.'}});
        /* come Supabase: il contrassegno viaggia con l'utente */
        if(attrs.data&&'pwd_da_scegliere' in attrs.data) window.__PWDDASCEGLIERE=attrs.data.pwd_da_scegliere;
        return Promise.resolve({data:{user:{id:'u-me'}},error:null}); },
      resetPasswordForEmail:(em,o)=>{ window.__RESET={email:em,opts:o}; return Promise.resolve({data:{},error:null}); },
      /* Iscrizione: con __CONFERMA Supabase chiede di confermare la mail e
         non apre la sessione; senza, l'account e' gia' attivo e la apre. */
      signUp:(o)=>{ window.__SIGNUP=o;
        return Promise.resolve({data:{user:{id:'u-nuovo'},session:window.__CONFERMA?null:{user:{id:'u-nuovo'}}},error:null}); },
      /* accesso con email e password: __LOGINPROVV = password provvisoria data dall'admin (058) */
      signInWithPassword:(o)=>{ window.__LOGIN=o; window.__NOSESSION=false;
        if(window.__LOGINPROVV) window.__PWDDASCEGLIERE=true;
        const user={id:UID,email:o.email,user_metadata:{pwd_da_scegliere:!!window.__PWDDASCEGLIERE}};
        if(window.__AUTHCB) setTimeout(()=>window.__AUTHCB('SIGNED_IN',{user}),0);
        return Promise.resolve({data:{user,session:{user}},error:null}); },
      signOut:()=>{ window.__SIGNEDOUT=(window.__SIGNEDOUT||0)+1; return Promise.resolve({error:null}); }
    },
    /* La funzione «ipa» (Indice PA) con un solo ufficio inventato: TSTU01.
       __IPAGIU simula l'IPA irraggiungibile. */
    functions:{invoke:(nome,o)=>{
      window.__IPACHIAMATE=(window.__IPACHIAMATE||0)+1;
      if(nome!=='ipa') return Promise.resolve({data:null,error:{message:'funzione sconosciuta: '+nome}});
      if(window.__IPAGIU) return Promise.resolve({data:null,error:{message:'IPA non raggiungibile'}});
      const c=String((o&&o.body&&o.body.codice)||'').toUpperCase();
      const u={codice_univoco:'TSTU01',denominazione:'Comune di Prova',ufficio:'Uff_eFatturaPA',cf:'00000000001',
        piva:'00000000001',indirizzo:'Piazza del Municipio 1',cap:'62100',comune:'Prova',provincia:'MC',
        pec:'protocollo@pec.comune.prova.it',categoria:'Comuni e loro Consorzi e Associazioni'};
      return Promise.resolve({data:{uffici:c==='TSTU01'?[u]:[]},error:null});
    }},
    storage:{from:()=>({
      list:(prefix)=>Promise.resolve({data:(window.__STORAGE||[]).filter(x=>x.startsWith(prefix+'/'))
              .map(x=>({name:x.split('/').slice(1).join('/')})),error:null}),
      upload:(p,b)=>{ (window.__STORAGE=window.__STORAGE||[]).push(p); (window.__BLOB=window.__BLOB||{})[p]=b; return Promise.resolve({data:{},error:null}); },
      remove:(ps)=>{ window.__STORAGE=(window.__STORAGE||[]).filter(x=>!ps.includes(x)); return Promise.resolve({data:{},error:null}); },
      download:(p)=>{ const b=(window.__BLOB||{})[p]; return Promise.resolve(b?{data:b,error:null}:{data:null,error:{message:'Object not found'}}); },
      createSignedUrl:()=>Promise.resolve({data:{signedUrl:'#'},error:null})
    })}
  };  // fine dell'oggetto client restituito
  }};  // fine di createClient e dell'oggetto window.supabase
})();
