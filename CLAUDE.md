# CLAUDE.md — SCS Gestionale Progetti

Istruzioni per Claude (Claude Code) che lavora su questo repository. Le regole
qui sotto sono state concordate con lo studio: seguile anche quando una
richiesta non le ripete. Il dettaglio di ogni funzione è nel `README.md`.

## Con chi parli e come

- Lo studio è **Studio Tecnico SCS SRL STP** (ingegneria/architettura). Chi
  scrive non è un programmatore: **rispondi in italiano**, in modo semplice,
  passo per passo, senza gergo tecnico. Se una cosa si fa nel pannello di
  Supabase o di GitHub, scrivi dove cliccare.
- Risposte brevi: cosa è cambiato, cosa vede l'utente, cosa resta da decidere.
- Prima di cambiare **dati veri** in blocco (stati, numeri, date su molte righe)
  o fare qualcosa di difficile da annullare, spiega cosa farai e chiedi
  conferma. Per una singola correzione richiesta esplicitamente, procedi.
- Se trovi incoerenze nei dati, segnalale con un elenco chiaro (codice
  commessa, cosa non torna) e proponi la correzione; non correggere da solo.

## Com'è fatto

- **`index.html`**: l'intera applicazione (HTML + CSS + JavaScript), nessun
  build. Usa Supabase dal CDN e pdfmake per i PDF.
- **`bim/`**: sezione «Modello 3D e computo», script classici caricati da
  `caricaBim` solo quando si apre la scheda (elenco `BIM_FILE`).
- **`manifest.webmanifest`, `sw.js`, `icons/`**: app installabile (Mac,
  Windows, iPhone). Il service worker non salva mai dati del database.
- **`sql/NNN_*.sql`**: migrazioni del database Supabase, numerate.
- **`supabase/functions/ipa/`**: funzione Supabase per i dati dell'Indice PA.
- **`test/`**: test Playwright e Node con un database finto (`mock.js`).
- **Pubblicazione**: GitHub Pages con `.github/workflows/pages.yml`. Ogni push
  su `main` pubblica il sito.
- **Database**: Supabase, progetto `aaneazempmhuznvornwn`.

## Sicurezza — regole fisse

- Il repository è **pubblico** e la chiave *anon* di Supabase è in chiaro in
  `index.html`: **la protezione vera sono le regole RLS del database**. Ogni
  nuova tabella o funzione deve avere le sue regole d'accesso.
- **Mai** nel repository: la chiave *service_role*, credenziali dello SdI o di
  intermediari fiscali, password, dati personali reali di clienti (copie del
  database, elenchi, PDF con nomi): quelli restano fuori dal repository.
- Ruoli: `admin`, `collaboratore` (staff, scrivono); `viewer` (sola lettura);
  il **commercialista** è `viewer` con `vede_tutto = true`: vede e stampa
  tutto, non modifica nulla. Chi si iscrive da solo nasce `viewer` senza
  accesso; un utente disattivato non entra (migrazione 046).
- Nell'app chi non è admin/collaboratore è in **sola lettura**: le scritture
  sono bloccate prima di partire (`proteggiScritture`) e le finestre si
  aprono senza campi modificabili (CSS `body.ro`). Le finestre di sola
  stampa/consultazione hanno la classe `ro-ok`.

## Come si lavora

1. Lavora su un ramo, non direttamente su `main`.
2. Ogni modifica a `index.html` che l'utente vede: **incrementa `VERSIONE`**
   (`const VERSIONE = 'AAAA.MM.GG.N'`), così si capisce se il sito è aggiornato.
3. Aggiorna il `README.md` (sezione della funzione, ed elenco migrazioni).
4. Aggiungi o aggiorna i test, poi falli girare tutti (vedi sotto).
5. Commit con messaggio in italiano che spiega il perché; push sul ramo, poi
   porta il ramo su `main` per pubblicare e controlla che il workflow Pages
   finisca con successo (a volte GitHub Pages va in timeout: rilancia).
6. Di' all'utente il numero di versione da vedere e, se serve, di ricaricare.

## Migrazioni del database

- Una migrazione = un file `sql/NNN_nome.sql`, **idempotente** (rieseguibile
  senza danni), con in testa il commento IL PROBLEMA / LA CORREZIONE e in
  fondo una `select` di resoconto leggibile (l'editor SQL di Supabase mostra
  solo l'ultimo risultato).
- Le funzioni di servizio stanno nello schema `private`, `security definer`,
  con `set search_path = public` e `revoke` da `public, anon, authenticated`.
- La **`018_visibilita_commesse.sql` va rieseguita per ultima** dopo una
  migrazione che crea tabelle o tocca le regole d'accesso. Se cambi
  `vede_tutte_commesse()` o `commesse_visibili()`, aggiorna anche la 018,
  altrimenti rieseguirla annulla la modifica.
- Se la migrazione aggiunge colonne usate dall'app, aggiungile alla mappa
  `migrazioneDi` in `index.html` (serve ad avvisare se manca la migrazione).
- Prova la migrazione su un Postgres locale prima del database vero; sul
  database vero verifica dentro `begin; … rollback;` quando possibile.
- Le conferme di approvazione di Supabase a volte **non arrivano**: se una
  migrazione non si riesce ad applicare, dai all'utente il file da incollare
  in Supabase → SQL Editor → New query → Run, e poi verifica tu il risultato.
- Il database finto dei test (`test/mock.js`) deve **imitare i trigger**
  delle migrazioni che cambiano dati da soli: aggiornalo insieme alla
  migrazione.
- **Copia di sicurezza e ripristino seguono sempre lo schema.** A ogni
  modifica del database, nello stesso lavoro:
  - tabella nuova → aggiungila in `index.html` a `TABELLE_COPIA`, a
    `ORDINE_RIPRISTINO` (dopo le tabelle che richiama, prima di quelle che la
    richiamano) e a `NOMI_TABELLE`, e nell'elenco `consentite` di
    `public.ripristina_righe` con una nuova migrazione che ridefinisce la
    funzione (partendo dalla 050 o dall'ultima che l'ha ridefinita);
  - trigger nuovo che crea o cambia dati: verifica che durante il ripristino
    vada spento (lo fa da sola la funzione) o, se ricalcola una somma da
    tutte le righe, aggiungilo a `restano_accesi`;
  - colonna nuova: non serve niente (la copia prende tutte le colonne, il
    ripristino di una copia vecchia lascia il valore predefinito), ma se è
    obbligatoria senza valore predefinito il ripristino delle copie vecchie
    fallirebbe: dagliene uno.
  Il test `logic.js` («COPIA DI SICUREZZA E RIPRISTINO») fallisce se una
  tabella usata dall'app manca da uno di questi elenchi.

## Test

Da `test/` (servono `npm install` e Playwright con Chromium):

```
node logic.js      # regole di calcolo
node fattura.js    # FatturaPA: XML valido sullo schema (XSD_FATTURAPA=percorso/fatturapa.xsd)
node e2e.js        # l'app intera su database finto (circa 10 minuti, ~400 test)
node password.js   # accesso, iscrizione, recupero password
node walk.js       # giro di tutte le pagine
node mobile.js     # telefono e tablet
node modello.js    # modello 3D e computo (circa un minuto)
```

Lancia gli script con il percorso completo o da dentro `test/`. Lo schema
XSD della FatturaPA non è nel repository (è quello ufficiale, con
`xmldsig-core-schema.xsd` accanto).

## Regole di dominio da non rompere

- **Scaglioni di fatturazione**: stati `da_emettere`, `emessa`, `incassata`,
  `annullata`. Lo stato «pronta» non c'è più (045): quello che si può
  fatturare subito è una **richiesta di fatturazione** (`richiesta_at`), fatta
  da una persona o nata dalla chiusura della fase agganciata; sparisce se la
  fase si riapre (047).
- **Copia di sicurezza** (solo admin): scarica tutte le tabelle in un JSON da
  salvare sul NAS; **Ripristina da copia** (050) rimette le righe mancanti o
  anche le modifiche, non cancella mai niente e prima scarica la copia di
  adesso.
- **Fasi e commessa** (048): tutte le fasi completate → commessa
  «completato»; commessa completata → fasi completate; fase riaperta →
  commessa di nuovo «attivo». Incassata l'ultima fattura (e scaglioni che
  coprono l'importo) → tutto completato (`chiudiSeTuttoIncassato`).
- **Anno**: l'**anno di competenza** (ISA, Anno fiscale, report) è diverso
  dall'anno della **data prevista** (sezioni «Matureranno») e dall'anno della
  **data fattura** (fatturato per anno). Decide la data prevista; senza data
  prevista non si indovina l'anno: «data prevista da inserire».
- Voci di anni di competenza diversi con date diverse → lo scaglione si
  divide, una fattura per anno (una fattura ha una data sola).
- **ISA**: per competenza, compresi gli scaglioni non ancora fatturati
  (serve alla dichiarazione); report degli scaglioni senza tipologia.
- **Numeri di fattura**: serie `FE` (privati) e `PA` (enti pubblici); lo
  stesso numero in anni diversi è normale, un doppione è solo nello stesso
  anno. Dal 2027 il formato è `001/FE/27`, `001/PA/27`. Un numero vale solo
  per una fattura emessa.
- **Spese anticipate** (diritti di segreteria, bolli, catasto): esenti IVA
  art. 15 DPR 633/72, natura N1, fuori da imponibile, cassa e IVA.
- **Testatine degli elaborati** (055): `commessa_testatine`, una riga per
  commessa (dati comuni + elenco elaborati + misure dei riquadri in `dati`,
  immagine ridotta in `immagine`); committente e codice dalla commessa; la
  stessa geometria (`geomTestatina`) per anteprima e PDF.
- **Discipline** (060): elenco `DISCIPLINE`; ogni fase, voce di preventivo e
  scaglione ha la sua, uno scaglione dal preventivo è sempre di una sola.
  Nomi in `commessa_discipline` (li vede chi vede la commessa), percentuali,
  mesi e costi in `commessa_discipline_costi` (solo amministrazione). Nel
  preventivo la disciplina di ogni voce è obbligatoria (`vociSenzaDisciplina`,
  `disciplineComplete`). Uno
  scaglione già fatturato o con proforma non si separa mai: si divide solo nei
  conti con `riparto_discipline` (061, `quoteDiscipline`). Le
  commesse nuove si scelgono solo fra `lavori_pubblici` e `vuoto`.
- **Fasi = fatturazione** (062): **una fase per scaglione**, anche nella stessa
  disciplina, sia dal preventivo (una per rata, `rateDivise`, `nomiRate`,
  `fasiDelPreventivo`, `faseDellaRata`) sia dalla fatturazione
  (`gruppiCopiaFasi`, `nomiScaglioni`); mai importi nella descrizione della fase. `commessa_fasi.percentuale_esecuzione`
  (responsabile; vuota = dalle attività; completata = 100, `esecuzioneFase`)
  compare sugli scaglioni agganciati. Commesse avviate: «🧩 Copia nelle fasi»
  (`apriCopiaFasi`, solo admin). Eliminare una fase: solo admin (RLS), ⚙ →
  «Elimina fase» (`eliminaFase`).
- **Costi e rendimento** (063): il **tempo** (mesi) fa il costo e si chiede
  sempre; la **percentuale** solo se nella disciplina si è in più d'uno e divide
  solo il guadagno (`partiSquadra`, `righeSquadre`). Percentuale vuota = solo una
  proposta modificabile: 15% al responsabile di commessa (`QUOTA_CAPO`), il resto in parti
  uguali, esterni compresi (`partiSquadra`); mai da mesi, orario (`orarioDi`, 070) o stipendio.
  I mesi si scrivono nell'orario della persona (un mese part-time = 1).
  A lavoro finito vanno scritte e fare 100 (`percDaScrivere`, `apriPercentuali`, verifica dei
  costi): finché mancano la disciplina è fuori dal Rendimento, ma la commessa si completa.
  **Rendimento = costo ÷ quota di guadagno** in % (`resaDi`): basso è meglio, mai l'inverso. Pagina «Rendimento»
  (`rendimento`, `rRendimento`): prodotto = quote delle discipline terminate.
  I collaboratori non vedono Rendimento, la scheda «Costi - redditività», la
  fatturazione né le parcelle degli esterni (righe `time_entries.esterno`).
- **Tempi sulle fasi** (064): `commessa_tempi`, mesi per fase o attività
  (solo amministrazione); chi = responsabile della fase / assegnatario. I tempi
  delle attività prevalgono su quello della fase, e quelli delle fasi sui mesi
  della squadra: mai sommarli (`tempiCommessa`, `squadraDi`, `costoAssegnato`).
- **Squadra di una fase** (066): righe di `commessa_discipline` con `fase_id`
  (`squadraFase`, `apriSquadraFase`); senza, la fase segue la disciplina
  (`discDi` = solo righe senza fase). Mesi e contratti della disciplina valgono
  per le fasi che la seguono (`squadraVale`) e si **sommano** a quelli delle fasi
  con squadra propria, che hanno anche il loro ricavo (`ricavoFase`). Chi esegue
  una fase si chiede sempre a `respFase`. «Applica a tutte» = `uniformaFasi`.
- **Verifica dei costi** (067): `commessa_verifiche`, previsto e finale, solo
  amministrazione. Commessa completata → `commesseFinite` apre
  `apriVerificaCosti`; le voci (`vociCosto`) devono sempre sommare al costo di
  `esitoCommessa`. Resoconto guadagni/perdite: `resocontoCommesse`; con costi
  mancanti non si dice «in guadagno» ma «da completare». Dal guadagno si toglie
  la quota dei costi generali dell'anno di competenza, in proporzione al valore
  della commessa (`quotaGenerali`); previsto e finale restano costi diretti.
- **Anno di costi e redditività** (065): sempre e solo l'anno di competenza
  scritto in Fatturazione, anche per tempi, squadra, parcelle e Rendimento
  (`partiAnni`, in proporzione agli importi se gli anni sono più d'uno). Mai
  data fattura, data prevista o anno scritto a mano; se manca, avviso
  (`avvisoCompetenza`) e «da indicare».
- **Modello 3D e computo** (068): `commessa_modelli.dati` (piani, muri, aperture,
  pacchetti, voci), `bim_libreria`, `prezzari`, bucket privato `modelli`
  (`prezzari/…`, `<commessa>/foto|sfondi/…`). Lo usa tutto lo staff e i prezzi li
  vedono tutti. Ogni modifica passa da `U.fai` (annulla e salvataggio). Il muro
  nuovo chiede sempre il pacchetto. Stato di un elemento in `st`: assente =
  esistente, `D` = da demolire (giallo), `N` = nuovo (rosso); misure e tavole
  passano da `MD.vista(M, 'fatto'|'progetto'|'confronto')`. Lavorazioni collegate
  in `correlate.js`. Campi nuovi nel JSON: i modelli vecchi devono funzionare. Le voci scelte da
  sole entrano subito nel computo ma restano «proposta» (`pr: 1`) finché una persona non le guarda.
  Mai nel repository prezzari, planimetrie o relazioni vere: nei test solo dati
  inventati.
- **Balconi del modello**: `piano.docfa.est` (`MD.balconi`), con `st` come gli altri
  elementi; può mancare. Selezione multipla `A.sel = {t:'multi', ids}`. Una lettura
  senza muri deve sempre avere la scala `k` e non creare un modello vuoto senza
  chiederlo.
- **Tettoie e colonne** (`bim/aperte.js`, solo conti): proiezione della copertura =
  divisorio immaginario con `pro: true` (`virt: true`), mai un muro vero. Accanto a una
  casa valgono solo se il tratteggio sta fuori dai muri. Mai il padiglione di partenza:
  senza colmi disegnati la falda è unica, dalla H maggiore alla minore (`APE.falda`).
- **Nicchie e sguinci del modello**: la nicchia è un'apertura `tipo:'nicchia'` (`prof`,
  `lato`) ma non buca il muro: sta in `geo(p).nic`, mai in `geo(p).ap` (misure,
  computo, Docfa e infissi leggono solo `ap`). Gli smussi delle finestre sono
  `sg = {lato, a, b, p}`, dal davanzale e alti come il vano. Il contorno in pianta è
  sempre `MD.sagomaVano` / `MD.vano`. Non cambiano superfici dei locali né quantità.
- **Spallette dritte**: `sg.f = 'sp'`; `MD.sgu` le dà con `a` e `b` **negativi** (stringono).
  `o.l` resta il vano dietro le spallette; misure e computo non cambiano.
- **Solai ad altezze diverse** (`bim/altezze.js`, solo conti): `piano.sol` = `{id, h, x, y}` (locale)
  o `{id, h, p}` (zona); può mancare. `piano.h` è sempre la più alta.
- **Scale dal simbolo**: `SCA.simboli`; la scala nasce con `dubbio` e i gradini li dice la persona
  (`U.chiediScale`), mai indovinati.
- **Muri fra i piani** (`bim/pile.js`, solo conti): `M.pila` (`est` di partenza, `int`, `asse`, `no`; può
  mancare). Automatico al caricamento e in «Piani e altezze», entro 30 cm; gli altri solo se scelti.
- **Piani uno sull'altro**: un piano si posa solo con `MD.appoggia` (le due direzioni si decidono insieme, mai una alla
  volta); `piano.alt` = l'altra posizione possibile, la decide la persona. Chi sposta o gira un piano intero passa da
  `U.spostaPiani` / `U.giraPiani` (`bim/sposta.js`), che portano dietro segni a mano, ritocchi, foto e tetto disegnato.
- **3D**: si modifica con la stessa `A.sel` e lo stesso pannello della pianta; le `maniglie()` mostrano
  un'anteprima e al rilascio fanno un solo `U.fai`.
- **Prospetti e sezioni** accanto ai piani: `U.barraViste`, stesso motore di «Disegno».
- **Assi, fili e griglia** (`bim/allinea.js`, solo conti): `piano.assi` = `{id, a, b}`,
  `M.griglia` = `{o, b, passo}` per tutti i piani; possono mancare e servono solo a
  disegnare (mai in tavole, misure, esportazioni). Ogni strumento a mano si aggancia
  con `aggancia`, `agganciaPil`, `agganciaAp`; le linee da mostrare stanno in `A.gui`.
- **Tavole finite, relazione, elaborati** (`bim/stampe.js`, `relazione.js`,
  `elaborati.js`): dati comuni solo da `commessa_testatine`; numeri e titoli in
  `M.elab`, scelte delle tavole in `M.tav`, correzioni della relazione in `M.rel`
  (possono mancare). Testatina nel foglio = la stessa `paginaTestatina`, spostata;
  anteprima = `svgTestatina(…, elaborato)`. La relazione dice solo quello che il
  modello sa: il resto è «[da completare: …]», mai testo inventato o conformità date
  per certe. Nelle testatine gli elaborati del modello hanno `mod`: gli altri non si toccano.
- **Tipo di pratica** (`bim/pratica.js` solo conti e testi): risposte in `M.rel.pra` (può mancare =
  illustrativa di sempre); valgono solo quelle alle domande che si fanno adesso (`vive`). Il titolo è una
  proposta: entra nella relazione solo se confermato (`tit`), come la dichiarazione di tolleranze (`dich`), e
  la conferma cade se la risposta la cambia (`rispondi`). Oltre la tolleranza non si dichiara mai; una
  conformità si scrive solo se la persona ha risposto di averla verificata.
- **Tavole di altri programmi** («Elenco elaborati e testatine»): `elaborati[i].file` = `{p, n, t, pag, fmt, kb}`, bucket
  `modelli`, `<commessa>/elaborati/…`; `tes` = testatina davanti. Il file vale più di `mod`. Un file si
  cancella solo dopo aver salvato l'elenco. La pratica completa è `componiPratica` + `U.perPratica`.
- **Elenco elaborati = modello** (`bim/elenco.js` solo conti; `seguiModelli` in `index.html`, `U.allineaElenco` nel
  modello): righe con `mod` allineate da sole nei due versi, `pro` = valori proposti l'ultima volta, `tolti` = mod levati
  dalla persona. Numero e nome sono uno solo: `U.elaborati()` legge l'elenco, `U.elaborati(true)` la proposta del modello.
  Mai riscrivere quello che ha scritto la persona né togliere righe con file; mai allineare su una lettura a metà.
  Un documento nuovo del modello va in `U.elaborati`, `pdfDi` e `DOVE`, e solo se si può davvero stampare.
- **Facce dei muri**: calcolo esatto (`vede`), con `fas` (fascia del solaio) e `tim` (timpano) per muro; le lavorazioni
  di facciata li prendono da `CR.sopraMuro`. Chi tocca la lettura delle piante fa girare `test/piante.js` su più semi.
- **Documenti economici** (`bim/economia.js` solo conti, `bim/documenti.js` schermate e PDF):
  dati in `M.eco` (categorie, correzioni per tariffa, analisi `np`, quadro `qe`; può
  mancare). Due sicurezze diverse, mai sommate: quella **compresa nei prezzi** (percentuale,
  come la manodopera) e i **costi del PSC** (`extra` con `sic: true`), fuori da `C.voci` e
  `C.totale`, in `C.sicurezza` e `C.totSic`, non soggetti a ribasso. Manodopera mancante: si
  propone un valore, ma vale solo se la persona lo conferma. Il prezzo di un NP viene sempre
  dall'analisi; un prezzo di prezzario dentro un'analisi si scorpora (`l`). Il quadro economico (`EC.quadro`,
  `EC.tabella`, `EC.confronto`) ha una sola tabella per schermo, PDF ed Excel (`fogliQuadro`): lo
  schema è quello dello studio, le righe con `di` o `con` sono già comprese in un'altra e non si
  sommano, e ogni formula di Excel deve dare lo stesso importo dell'app.
- **Disegno** (`bim/annota.js` e `prospetti.js` solo conti, `disegno.js` schermate): quello che si
  aggiunge a mano sta in `M.dis[chiave]` (`p`+piano, `s`+sezione, `cop`, `f`+lato; può mancare), con
  `st` come i muri. Per le tavole vale `U.stati`, per il computo solo `MD.haStati`: un segno a mano
  non deve mai cambiare misure o computo. Un retino con `q` segue l'area, non ne copia il contorno.
  Superficie, etichetta e legenda solo se richieste. Dal prospetto si cambia il modello vero:
  `PR.daiVano` (posizione, misure) e `PR.daiTetto` (colmo, gronda, imposta).
- **Arredi e sanitari** (`ARREDI` in `bim/annota.js`, `bim/arredi.js` solo conti): stanno in `M.dis['p' + piano]`; danno
  le quantità alle lavorazioni scelte (`CONTA`) ma da soli non aggiungono mai voci. Un pezzo nuovo che ha attacchi va
  anche in `CONTA`; `no: 1` = non si conta nell'abaco. `M.tav.arr` = nelle piante (assente), `parte`, `no`.
- **Abachi** (`bim/abachi.js` solo conti e disegni, `bim/tabelle.js` schermate e PDF): quantità e
  misure sempre dal modello; caratteristiche in `infisso.c`, `pacchetto.c`, `M.aba` (balconi, zona
  climatica), `ante`, `apre` e `sig` sull'apertura (possono mancare). I valori proposti stanno in
  `c.pr` e restano gialli finché una persona non li conferma; armature, copriferro ed esposizione non
  si propongono mai. Le sigle (FE01, ME01, SO01…) sono dei tipi, non dei singoli F1, P1, M1.
- **Travi e cordoli** (`bim/strutture.js` solo conti, `travi.js` schermate): `piano.travi` (può
  mancare) = cordolo `{muro}`, architrave `{ap}` o trave `{a, b}`, con `st` come i muri. Posizione e
  quantità solo da `MD.postoTrave` / `MD.misuraTrave`. Le dimensioni proposte non sono un calcolo.
- **Forme, bordo del solaio, raccordi** (`bim/forme.js`, `muri.js` solo conti; `modella.js`
  schermate): `piano.forme` = `{id, p, t, b, i, col, pac, st, tg, vuo}` con una quota sopra e una sotto
  per spigolo (dal pavimento del piano), `piano.bor` = bordo del solaio a mano; possono mancare. `tg` =
  elementi tagliati (anche `solaio`, `tetto`): le misure tolgono il volume. Contorni sempre con
  `FR.spigolo/allunga/aggiungi/togli` (tornano null se si incrocia). Lo strumento premuto con un elemento
  scelto ne prende le proprietà (`U.prendiP`); solo muri, vani, pilastri, travi, scale e forme.
- **Strumenti da CAD** (`bim/cad.js` solo conti, `attrezzi.js` schermate): scrivono solo in `M.dis`; tipi
  `curva`, `etich`, `angolo`, `raggio`, `tabella` accanto a quelli di `annota.js`; `sot` = sotto al disegno.
  Un tipo nuovo va in `CAD.TIPI`, `disegna`, `sagoma`, `muovi`, `prese`. Le icone degli strumenti sono `svg`: il
  disegno è `.bim-dis .bim-svg svg`. La scelta di più elementi è `ds().molti`.
- **Colori delle tavole** (`bim/colori.js` solo conti, `tinte.js` tavolozza): `M.sti` (può mancare), per tutti
  o per un disegno; cambia solo i colori, mai forme o misure, e mai il giallo e il rosso del raffronto. Nel
  caricamento la domanda è il colore **nelle tavole**: quello del file si riconosce da solo.
- **Tavole e scale** (`bim/foglio.js` solo conti): foglio `auto` = su misura; di partenza 1:100
  l'architettonico e 1:10 i particolari; la scala di un solo disegno sta in `M.tav.sc[chiave]`.
- **Ritocchi** (`bim/ritocchi.js` solo conti): `M.rit[chiave]` (può mancare) cambia solo il disegno
  automatico, mai modello, misure o computo; ogni disegno prodotto dall'app deve potersi ritoccare.
- **Sezioni**: i muri dell'ultimo piano salgono fino alla falda, tagliati inclinati.
- **Particolari e inquadramento**: `M.part` (dal modello o `tip`, tipici) e `M.inq` (immagini
  caricate dalla persona nel bucket `modelli`); mai estratti veri nel repository.
- **Più piante** (`importa.js`): `FF` = disegni caricati, `W` = quello mostrato; piani e copertura
  nascono insieme, con nomi diversi.
- **SOA e TOL** (`economia.js`): ogni voce ha `soa` e una sola `tol`; proposte da `soaDi` e
  `tolDi`, scelte della persona in `M.eco.app[ks]`, lavori edili in `M.eco.og`. La sicurezza del
  piano non ne ha: si ripartisce fra le TOL in proporzione. Le righe A del quadro vengono da
  `modoQ` (`qe.per`: `soa`, `cat`, `gr`) e la loro somma deve sempre dare il totale del computo:
  una categoria nuova prende la sua riga, mai persa. Una TOL può contenere la parola
  «sicurezza»: non è un costo della sicurezza (`leggiApp` prima del controllo).
- **PSC** (`bim/psc.js` solo conti e testi, `bim/sicurezza.js` schermate e PDF): dati in `M.psc`
  (`r` risposte, `f` lavorazioni, `sez` testi, `fas` fascicolo; può mancare). Lavorazioni dal
  computo; un rischio tolto è `null`. Il testo segue le risposte finché non lo si corregge; quello
  che non si sa resta «[da completare: …]». I costi vanno sempre in `extra` con `sic: true`.
- **Che lavori si fanno, cronoprogramma, interferenze** (`bim/lavorazioni.js`, `crono.js`, `interferenze.js` solo
  conti; `guida.js`, `cantiere.js` schermate): scelte in `M.lavs` (`t` tipi, `s` lavorazioni, `no`, `x` voci tolte),
  `M.cro`, `M.psc.f` (tempi), `M.psc.int` (decisioni); possono mancare. Fatta la scelta i documenti escono da soli
  (`U.autoVoci`) e si correggono dopo: una correzione della persona non si sovrascrive mai, una voce tolta non torna.
  La somma delle fasi e quella dei mesi devono sempre dare il totale del computo; i costi della sicurezza a parte.
  Scelto un intervento, lavorazioni e voci entrano **da sole** (`LV.segui`, segnate `a: 1`) e la persona toglie o
  cambia; tolto l'intervento escono solo quelle mai toccate. Tipo con `?` davanti = solo «da valutare». Lavorazioni di
  dettaglio in `bim/opere.js`: solo titoli e parole di ricerca nostri, mai testi dei prezzari; `NON` e `CODA` dicono che
  cosa una voce non deve essere: meglio nessuna voce che una sbagliata.
  Una lavorazione già nel disegno (`pari`) non si conta due volte. Mai dire che le incompatibilità sono di legge.
- **Planimetria DOCFA** (scheda `docfa`): `bim/docfa.js` (regole e DXF) e
  `bim/catasto.js` (schermate). DXF R12 di sole linee, cerchi, archi e testi. Prima di
  generare si chiede **sempre** se cambiare i nomi dei locali; i nomi del Docfa
  (`piano.docfa`) non cambiano quelli del modello.
- **Fasi rifatte** (069): cambiato uno scaglione (`firmaScaglione`) o un atto,
  `rifaiFasiEChiedi` crea la fase nuova e segna la vecchia (`sostituita_da`); i dati
  si **spostano** (`spostaDatiFase`), mai duplicati. Le fasi dei percorsi non si
  rifanno. Fasi nuove, titolo, disciplina, responsabile, squadre e scaglioni: solo
  admin (trigger `tg_fasi_solo_admin`); i collaboratori solo avanzamento e note.
- **Sezioni delle commesse** (053): `projects.sezione` = `progetti`,
  `perizie`, `ctu`, `gare`, `propedeutiche`; dal preventivo la sezione si
  sceglie sempre.
- **Clienti stranieri** (052): nazione del cliente (`clienti.nazione`,
  `projects.cliente_nazione`, IT se non detto). Estero → codice destinatario
  `XXXXXXX`, IdPaese estero + identificativo, niente codice fiscale, CAP
  `00000`, niente provincia. Gli enti pubblici sono sempre IT.
- **Enti pubblici**: formato FPA12, codice univoco ufficio (6 caratteri, con i
  dati dall'Indice PA), CIG, scissione dei pagamenti.
- Tutti gli importi di riepilogo sono **imponibili**, salvo dove è scritto
  «totale» (con cassa e IVA) o «incassato».
