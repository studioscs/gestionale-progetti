/* iPad e iPhone: che tutto sia raggiungibile con un dito.
   Le due macchine hanno esigenze diverse e sono provate diversamente:
   - su iPad la barra laterale resta fissa e il lavoro si fa tutto da li';
   - su iPhone la barra diventa un cassetto, e quello che conta e' che si apra,
     si chiuda da sola quando serve, e non lasci niente fuori dal bordo. */
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
function launchOpts(){for(const q of ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome','/opt/pw-browsers/chromium/chrome-linux/chrome','/opt/pw-browsers/chromium'])if(fs.existsSync(q))return{executablePath:q};return{};}

const SCHERMI=[
  ['iPhone SE',           320,568,  'telefono'],
  ['iPhone 13',           390,664,  'telefono'],
  ['iPhone 14',           390,844,  'telefono'],
  ['Android grande',      412,915,  'telefono'],
  ['iPhone orizzontale',  664,390,  'telefono'],
  ['iPad mini verticale', 768,1024, 'tavoletta'],
  ['iPad Pro verticale',  834,1194, 'tavoletta'],
  ['iPad orizzontale',   1024,768,  'tavoletta'],
];

(async()=>{
  const src=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
  fs.writeFileSync(path.join(__dirname,'app-mobile.html'),
    src.replace(/<script src="https:\/\/cdn\.jsdelivr\.net[^"]*"><\/script>/,'<script src="mock.js"></script>'));
  const b=await chromium.launch(launchOpts());
  const URL0='file://'+path.join(__dirname,'app-mobile.html');
  const ok=[],ko=[];
  const must=(c,m)=>{ if(!c) throw new Error(m||'falso'); };
  const t=async(n,f)=>{ try{ await f(); ok.push(n); console.log('  ✓',n); }
                        catch(e){ ko.push(n+' → '+e.message.split('\n')[0]); console.log('  ✗',n,'→',e.message.split('\n')[0]); } };

  /* Chi sborda per davvero: non chi sta dentro un contenitore fatto apposta
     per scorrere in orizzontale, come le tabelle o la barra delle schede. */
  const SBORDANO=`(()=>{
    const pg=document.getElementById('page');
    const dentroScroller=e=>{ let n=e.parentElement;
      while(n&&n!==pg){ const st=getComputedStyle(n);
        if(st.overflowX==='auto'||st.overflowX==='scroll') return true; n=n.parentElement; }
      return false; };
    return [...pg.querySelectorAll('*')].filter(e=>{
      const r=e.getBoundingClientRect();
      return r.width>0 && r.right>window.innerWidth+1 && !dentroScroller(e);
    }).map(e=>e.tagName.toLowerCase()+'."'+(e.textContent||'').trim().slice(0,24)+'"');
  })()`;

  for(const [nome,w,h,tipo] of SCHERMI){
    console.log('\n— '+nome+' ('+w+'x'+h+') —');
    const ctx=await b.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true});
    const p=await ctx.newPage();
    p.on('pageerror',e=>ko.push('PAGEERROR '+nome+': '+e.message));
    await p.goto(URL0); await p.waitForTimeout(1000);
    await p.evaluate(async()=>{
      const {data}=await SB.from('projects').insert({codice:'MOB_01',name:'Villa sul mare',
        status:'attivo',client:'Rossi Mario',amount:24000,start_date:'2026-03-02',
        end_date:'2026-09-30'}).select().single();
      await generaStruttura(data.id,'interno',['catasto'],'2026-03-02');
      await loadAll(true); go('projects');
    });
    await p.waitForTimeout(700);

    if(tipo==='tavoletta'){
      await t(nome+': la barra laterale resta al suo posto',async()=>{
        const g=await p.evaluate(()=>({
          largh:Math.round(document.getElementById('side').getBoundingClientRect().width),
          x:Math.round(document.getElementById('side').getBoundingClientRect().left),
          bottone:getComputedStyle(document.getElementById('menubtn')).display}));
        must(g.largh>200&&g.x===0,'la barra non e visibile a sinistra: '+JSON.stringify(g));
        must(g.bottone==='none','su tavoletta compare il pulsante del menu, che non serve');
      });
    } else {
      await t(nome+': la barra e un cassetto, e il contenuto prende tutto',async()=>{
        const g=await p.evaluate(()=>({
          main:Math.round(document.getElementById('main').getBoundingClientRect().width),
          bottone:getComputedStyle(document.getElementById('menubtn')).display,
          velo:document.getElementById('sidevelo').hidden}));
        must(g.main>=w-1,'al contenuto restano solo '+g.main+' punti su '+w);
        must(g.bottone!=='none','manca il pulsante per aprire il menu');
        must(g.velo===true,'il velo e gia visibile a cassetto chiuso');
      });
      await t(nome+': il cassetto si apre e si arriva in fondo al menu',async()=>{
        await p.tap('#menubtn'); await p.waitForTimeout(400);
        const g=await p.evaluate(()=>{
          const s=document.getElementById('side');
          s.scrollTop=s.scrollHeight;
          const voci=[...document.querySelectorAll('.sn')].filter(v=>v.offsetParent!==null); /* le voci nascoste (es. Firme per chi non segue commesse) non contano */
          const u=voci[voci.length-1].getBoundingClientRect();
          const alte=voci.filter(v=>v.getBoundingClientRect().height>=44).length;
          return {aperto:s.classList.contains('aperto'), velo:!document.getElementById('sidevelo').hidden,
                  ultimaDentro:u.top>=0&&u.bottom<=window.innerHeight+1&&u.left>=-1,
                  vociAlte:alte, voci:voci.length};
        });
        must(g.aperto,'il cassetto non si e aperto');
        must(g.velo,'il velo non e comparso');
        must(g.ultimaDentro,'l ultima voce del menu resta fuori dallo schermo');
        must(g.vociAlte===g.voci,'solo '+g.vociAlte+' voci su '+g.voci+' sono alte almeno 44 punti');
      });
      await t(nome+': scegliendo una voce il cassetto si richiude da solo',async()=>{
        await p.tap('.sn[data-page="fatturare"]'); await p.waitForTimeout(400);
        const g=await p.evaluate(()=>({
          aperto:document.getElementById('side').classList.contains('aperto'),
          velo:!document.getElementById('sidevelo').hidden, pagina:S.page}));
        must(g.pagina==='fatturare','non e andato su "Da fatturare": '+g.pagina);
        must(!g.aperto,'il cassetto e rimasto aperto sopra la pagina appena scelta');
        must(!g.velo,'il velo e rimasto');
      });
      await t(nome+': toccando il velo si richiude',async()=>{
        await p.tap('#menubtn'); await p.waitForTimeout(350);
        await p.tap('#sidevelo',{position:{x:w-10,y:h-10}}); await p.waitForTimeout(350);
        must(!(await p.evaluate(()=>document.getElementById('side').classList.contains('aperto'))),
          'il velo non richiude il cassetto');
      });
      await t(nome+': la barra in alto: titolo su una riga e pulsanti dentro lo schermo',async()=>{
        const fuori=[];
        for(const pg of ['oggi','fatturare','preventivi','costi']){
          await p.evaluate(x=>{ S.prof.role='admin'; S.prof.vede_tutto=true; go(x); },pg); await p.waitForTimeout(250);
          const g=await p.evaluate(()=>{ const h=document.getElementById('ptitle').getBoundingClientRect();
            const b=[...document.querySelectorAll('#top button, #top-act > *')].filter(x=>x.getBoundingClientRect().width>0)
              .filter(x=>{ const r=x.getBoundingClientRect(); return r.left<-1||r.right>innerWidth+1; }).length;
            return {alto:Math.round(h.height), b}; });
          if(g.alto>26||g.b) fuori.push(pg+' '+JSON.stringify(g));
        }
        must(!fuori.length,fuori.join(' | '));
      });
      await t(nome+': gli avvisi stanno in alto e non coprono i pulsanti delle finestre',async()=>{
        const g=await p.evaluate(()=>{ toast('Prova avviso','warning'); const r=document.querySelector('#tc .toast').getBoundingClientRect();
          return {top:Math.round(r.top), h:innerHeight}; });
        must(g.top<g.h/3,'l avviso compare in basso: '+JSON.stringify(g));
        await p.tap('#tc .toast'); await p.waitForTimeout(100);
        must(await p.evaluate(()=>!document.querySelector('#tc .toast')),'toccando l avviso non si chiude');
        await p.evaluate(()=>go('projects'));
      });
      await t(nome+': in Fatturazione raggruppata, responsabile e commessa restano visibili scorrendo la tabella',async()=>{
        const g=await p.evaluate(async()=>{ S.prof.role='admin'; S.prof.vede_tutto=true; const u=S.profs[0].id;
          const {data}=await SB.from('projects').insert({codice:'MOB_RS',name:'MOB_RS_COMMESSA CON UN NOME MOLTO LUNGO DA LEGGERE',status:'attivo',owner_id:u}).select().single();
          await SB.from('commessa_fatture').insert({project_id:data.id,descrizione:'Acconto mob',imponibile:5000,stato:'emessa',numero_fattura:'M-1/FE',data_fattura:'2026-10-02'});
          await loadAll(true); S.fzResp='_gruppi'; go('fatturare');
          const r=document.querySelector('.riga-resp'); if(!r) return {manca:true};
          const tw=r.closest('.tw'); tw.scrollLeft=tw.scrollWidth;
          const d=r.querySelector('td > div').getBoundingClientRect(); const out={l:Math.round(d.left),r:Math.round(d.right),w:innerWidth};
          S.fzResp=''; await SB.from('commessa_fatture').delete().eq('project_id',data.id); await SB.from('projects').delete().eq('id',data.id); await loadAll(true);
          return out; });
        must(!g.manca,'nessuna riga del responsabile');
        must(g.l>=0&&g.r<=g.w+1,'la riga del responsabile esce dallo schermo: '+JSON.stringify(g));
        await p.evaluate(()=>go('projects'));
      });
      await t(nome+': ogni voce del menu porta alla sua pagina e il menu si richiude',async()=>{
        await p.evaluate(()=>{ S.prof.role='admin'; S.prof.vede_tutto=true; ['sec-admin','sn-users','sn-copia','sn-ripr','sn-studio','sn-prev']
          .forEach(id=>el(id).style.display=id==='sec-admin'?'block':''); });
        const voci=await p.evaluate(()=>[...document.querySelectorAll('#side .sn')].filter(v=>getComputedStyle(v).display!=='none')
          .map(v=>v.dataset.page?'[data-page="'+v.dataset.page+'"]':'#'+v.id));
        const male=[];
        for(const v of voci){
          if(!(await p.evaluate(()=>el('side').classList.contains('aperto')))){ await p.tap('#menubtn'); await p.waitForTimeout(300); }
          const fc=v==='#sn-ripr'?p.waitForEvent('filechooser',{timeout:4000}).catch(()=>null):null;
          await p.tap(v[0]==='['?'#side .sn'+v:v);
          await p.waitForTimeout(v==='#sn-copia'?1500:350);
          const g=await p.evaluate(()=>({page:S.page,aperto:el('side').classList.contains('aperto'),
            titolo:el('ptitle').textContent}));
          if(fc&&!(await fc)) male.push(v+': non apre la scelta del file');
          if(g.aperto) male.push(v+': il menu resta aperto');
          const pg=(v.match(/data-page="([a-z]+)"/)||[])[1];
          if(pg&&g.page!==pg) male.push(v+' porta a '+g.page);
          if(pg&&!/[A-Z]/.test(g.titolo[0]||'')) male.push(v+': titolo "'+g.titolo+'"');
          await p.evaluate(()=>{ closeAll(); });
        }
        must(!male.length,male.join(' | '));
        await p.evaluate(()=>go('projects'));
      });
      await t(nome+': i campi non fanno ingrandire la pagina da soli',async()=>{
        /* Safari di iOS ingrandisce quando si tocca un campo sotto i 16px */
        await p.evaluate(()=>{ go('projects'); openNewProj(); });
        await p.waitForTimeout(400);
        const piccoli=await p.evaluate(()=>[...document.querySelectorAll('.ov.show input,.ov.show textarea,.ov.show select')]
          .filter(e=>parseFloat(getComputedStyle(e).fontSize)<16).length);
        must(piccoli===0,piccoli+' campi hanno il testo sotto i 16 punti: iOS ingrandirebbe la pagina');
        await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      });
    }

    await t(nome+': nei preventivi i pulsanti PDF, Email e Duplica si vedono, con la scritta',async()=>{
      const g=await p.evaluate(async()=>{
        await SB.from('preventivi').insert({anno:2026,progressivo:99,data:'2026-10-12',stato:'bozza',
          cliente_nome:'Mario Rossi Costruzioni Generali',modello:'strutture',titolo:'PREVENTIVO TIPO STRUTTURE',
          voci:[{descrizione:'Relazione',importo:1500,quantita:1}],articoli:[]});
        await loadAll(true); go('preventivi');
        /* il pulsante visibile: sul telefono quello sotto il nome, altrimenti quello in fondo alla riga */
        const vis=k=>[...document.querySelectorAll('[data-'+k+']')].find(b=>b.getBoundingClientRect().width>0);
        return ['prevpdf','prevmail','prevdup'].map(k=>{ const b=vis(k); if(!b) return k+': assente';
          const r=b.getBoundingClientRect();
          return (r.width>0&&r.left>=0&&r.right<=window.innerWidth+1)?'':k+': fuori schermo'; }).filter(Boolean)
          .concat(/Duplica/.test((vis('prevdup')||{}).textContent||'')?[]:['senza la scritta Duplica']);
      });
      must(!g.length,g.join(', '));
      await p.evaluate(()=>go('projects')); await p.waitForTimeout(300);
    });
    await t(nome+': si apre una commessa toccandola',async()=>{
      await p.evaluate(()=>{ go('projects'); });
      await p.waitForTimeout(500);
      const riga=p.locator('#page [data-proj]').first();
      must(await riga.count()>0,'nessuna commessa da toccare');
      await riga.tap();
      await p.waitForTimeout(600);
      must(await p.evaluate(()=>S.page)==='project','la scheda non si e aperta');
    });
    await t(nome+': dentro la commessa niente finisce oltre il bordo',async()=>{
      const fuori=[];
      /* le chiavi vere delle schede: 'fatture', non 'fatturazione' - con un
         nome sbagliato la pagina resta vuota e il controllo non prova niente */
      for(const tab of ['avanzamento','pratiche','fatture','contabilita','anagrafica','testatine','docfa','ore']){
        await p.evaluate(x=>{ S.tab=x; render(); },tab);
        await p.waitForTimeout(tab==='testatine'?700:250);
        const vuota=await p.evaluate(()=>document.getElementById('page').innerHTML.length<400);
        must(!vuota,'la scheda '+tab+' non disegna niente: nome della scheda sbagliato?');
        const s=await p.evaluate(SBORDANO);
        if(s.length) fuori.push(tab+': '+s.slice(0,2).join(', '));
      }
      must(fuori.length===0,'oltre il bordo → '+fuori.join(' | '));
    });
    await t(nome+': le finestre ci stanno nello schermo',async()=>{
      for(const apri of ['openNewProj()','openTask(null,S.projId)','openOre(S.projId)']){
        await p.evaluate(a=>{ eval(a); },apri);
        await p.waitForTimeout(350);
        const g=await p.evaluate(()=>{
          const m=document.querySelector('.ov.show .modal'); if(!m) return {salta:true};
          const r=m.getBoundingClientRect();
          return {ci:r.left>=-1&&r.right<=window.innerWidth+1&&r.height<=window.innerHeight+1,
                  w:Math.round(r.width),h:Math.round(r.height)};
        });
        if(!g.salta) must(g.ci,apri+' esce dallo schermo ('+g.w+'x'+g.h+')');
        await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      }
    });
    /* LE NOVITA' DI DICEMBRE: sezioni, scaglioni dal preventivo, clienti esteri */
    const SBORDA_FINESTRA=`(()=>{
      const m=document.querySelector('.ov.show .modal'); if(!m) return ['nessuna finestra aperta'];
      const mr=m.getBoundingClientRect();
      const dentroScroller=e=>{ let n=e.parentElement;
        while(n&&n!==m){ const st=getComputedStyle(n);
          if(st.overflowX==='auto'||st.overflowX==='scroll') return true; n=n.parentElement; }
        return false; };
      const fuori=[...m.querySelectorAll('*')].filter(e=>{ const r=e.getBoundingClientRect();
        return r.width>0 && (r.right>mr.right+1 || r.right>window.innerWidth+1) && !dentroScroller(e); })
        .map(e=>e.tagName.toLowerCase()+'#'+(e.id||'')+'."'+(e.textContent||'').trim().slice(0,20)+'"');
      if(mr.left<-1||mr.right>window.innerWidth+1) fuori.unshift('finestra larga '+Math.round(mr.width));
      return fuori; })()`;
    await t(nome+': Progetti, la fila delle sezioni sta nello schermo e si tocca',async()=>{
      await p.evaluate(()=>{ document.querySelectorAll('.ov.show').forEach(m=>m.classList.remove('show')); S.psez=''; go('projects'); });
      await p.waitForTimeout(400);
      const s=await p.evaluate(SBORDANO);
      must(!s.length,'oltre il bordo: '+s.slice(0,3).join(', '));
      const b=p.locator('[data-psez="perizie"]');
      must(await b.count()===1,'manca il pulsante delle perizie');
      await b.scrollIntoViewIfNeeded(); await p.waitForTimeout(150);
      const box=await b.boundingBox();
      must(box&&box.height>=34&&box.x>=0&&box.x+box.width<=w+1,'pulsante troppo piccolo o fuori: '+JSON.stringify(box));
      /* sul telefono: una riga sola, non sei */
      if(tipo==='telefono'&&w<700){ const alto=await p.evaluate(()=>el('p-sez').getBoundingClientRect().height);
        must(alto<70,'la fila delle sezioni occupa troppe righe: alta '+Math.round(alto)); }
      await b.tap(); await p.waitForTimeout(300);
      must(await p.evaluate(()=>S.psez)==='perizie','il tocco non sceglie la sezione');
      await p.evaluate(()=>{ S.psez='progetti'; drawProjects(); }); await p.waitForTimeout(200);
      const s2=await p.evaluate(SBORDANO);
      must(!s2.length&&await p.locator('[data-ptipo]').count()===3,'pubblici e privati oltre il bordo: '+s2.slice(0,3).join(', '));
      await p.evaluate(()=>{ S.psez=''; drawProjects(); });
    });
    await t(nome+': Clienti si leggono, sul telefono una scheda per cliente',async()=>{
      await p.evaluate(async()=>{ document.querySelectorAll('.ov.show').forEach(m=>m.classList.remove('show'));
        if(!S.clienti.length){ await SB.from('clienti').insert({denominazione:'COSTRUZIONI EDILI ROSSI & FIGLI S.R.L.',piva:'01234567890',
          sdi:'ABC1234',indirizzo:'Via Giuseppe Garibaldi 123/B',cap:'62019',comune:'Recanati',provincia:'MC',referente:'Mario Rossi',
          referente_email:'amministrazione@rossi-costruzioni.it',referente_tel:'+39 333 1234567'}); await loadAll(true); }
        go('clienti'); });
      await p.waitForTimeout(400);
      const g=await p.evaluate(()=>{ const vis=e=>!!e&&e.getBoundingClientRect().height>0;
        return {schede:vis(document.querySelector('.cli-schede')), tab:vis(document.querySelector('.cli-tab'))}; });
      if(w<700) must(g.schede&&!g.tab,'sul telefono serve la scheda, non la tabella: '+JSON.stringify(g));
      else must(g.tab&&!g.schede,'su schermo largo resta la tabella: '+JSON.stringify(g));
      const s=await p.evaluate(SBORDANO);
      must(!s.length,'oltre il bordo: '+s.slice(0,3).join(', '));
      if(w<700){ await p.locator('.cli-schede [data-cli]').first().tap(); await p.waitForTimeout(300);
        must(await p.evaluate(()=>el('m-cli').classList.contains('show')),'toccando la scheda non si apre il cliente');
        await p.evaluate(()=>closeM('m-cli')); }
    });
    await t(nome+': a menu chiuso nessuna ombra sul bordo sinistro',async()=>{
      const g=await p.evaluate(()=>{ const sd=el('side'); return {aperto:sd.classList.contains('aperto'), ombra:getComputedStyle(sd).boxShadow,
        fisso:getComputedStyle(sd).position}; });
      if(g.fisso==='fixed'&&!g.aperto) must(g.ombra==='none','il menu chiuso proietta ancora un ombra: '+g.ombra);
    });
    await t(nome+': nel modulo della commessa Sezione e Nazione stanno dentro la finestra',async()=>{
      await p.evaluate(()=>{ openNewProj(); }); await p.waitForTimeout(350);
      must(await p.locator('#w-sez').count()===1&&await p.locator('#w-cnaz').count()===1,'mancano i campi Sezione o Nazione');
      const s=await p.evaluate(SBORDA_FINESTRA);
      must(!s.length,'oltre il bordo della finestra: '+s.slice(0,3).join(', '));
      await p.keyboard.press('Escape'); await p.evaluate(()=>closeM('m-proj')); await p.waitForTimeout(200);
    });
    await t(nome+': la scheda cliente con nazione estera sta nello schermo',async()=>{
      await p.evaluate(()=>{ openCliente(null); el('cl-naz').value='NL'; hintNazioneCliente(); }); await p.waitForTimeout(300);
      const s=await p.evaluate(SBORDA_FINESTRA);
      must(!s.length,'oltre il bordo: '+s.slice(0,3).join(', '));
      await p.evaluate(()=>closeM('m-cli'));
    });
    await t(nome+': Fatturazione, la proposta degli scaglioni dal preventivo non sborda',async()=>{
      await p.evaluate(async()=>{
        const pid=S.projects.find(x=>x.codice==='MOB_01').id;
        const {data:pv}=await SB.from('preventivi').insert({anno:2026,progressivo:901,stato:'accettato',project_id:pid,
          cliente_nome:'Rossi Mario',data:'2026-03-01',
          voci:[{descrizione:'Rilievo geometrico e restituzione grafica dello stato di fatto con accesso agli atti',importo:1500,quantita:1},
                {descrizione:'Progettazione architettonica e pratica edilizia',importo:3500,quantita:1}],
          articoli:[{titolo:'ART. 5 MODALITÀ DI PAGAMENTO:',testo:'- Acconto alla firma pari al 50% delle prestazioni di cui ai punti 1A, 1B;\n- Alla consegna della documentazione al cliente ed agli enti competenti, un importo pari al 100% (detratto quanto già pagato) delle prestazioni 1A, 1B.'}]
        }).select().single();
        await loadAll(true); goProject(pid,'fatture');
      });
      await p.waitForTimeout(500);
      must(await p.locator('[data-act="fattprev"]').count()===1,'la proposta non compare');
      const s=await p.evaluate(SBORDANO);
      must(!s.length,'oltre il bordo: '+s.slice(0,3).join(', '));
      const box=await p.locator('[data-act="fattprev"]').boundingBox();
      must(box&&box.x>=0&&box.x+box.width<=w+1,'il pulsante Crea questi scaglioni esce dallo schermo');
    });
    await t(nome+': revisione della fattura a un cliente estero dentro lo schermo',async()=>{
      await p.evaluate(async()=>{
        const pid=S.projects.find(x=>x.codice==='MOB_01').id;
        await SB.from('projects').update({cliente_nazione:'NL',cliente_indirizzo:'Henegouwerweg 102a',cliente_cap:'2741 KA',cliente_comune:'Waddinxveen'}).eq('id',pid);
        const {data:f}=await SB.from('commessa_fatture').insert({project_id:pid,descrizione:'Rilievo e progetto',imponibile:1000,
          stato:'da_emettere',ordine:9,isa_tipo:'C05',anno_competenza:2026}).select().single();
        await loadAll(true); openRevisione(f.id);
      });
      await p.waitForTimeout(500);
      const txt=await p.evaluate(()=>el('rev-body').textContent);
      must(/Cliente estero/.test(txt),'la revisione non mostra il riquadro del cliente estero');
      const s=await p.evaluate(SBORDA_FINESTRA);
      must(!s.length,'oltre il bordo: '+s.slice(0,3).join(', '));
      await p.evaluate(()=>closeM('m-rev'));
    });
    await ctx.close();
  }
  await b.close();
  console.log(ko.length?'\n✗ FALLITI ('+ko.length+')\n   '+ko.join('\n   '):'\n✓ PASSATI ('+ok.length+')');
  process.exit(ko.length?1:0);
})();
