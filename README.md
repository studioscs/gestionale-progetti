# SCS Gestionale Progetti

Gestionale di commessa per studio tecnico, pensato per un organico di 6-8 persone.
Applicazione a file singolo (`index.html`) su Supabase: nessun build, nessun server,
si apre da browser o si pubblica su qualsiasi hosting statico.

**Il principio di progetto:** il collaboratore non crea task. Alla creazione della
commessa sceglie un percorso di lavoro e spunta le condizioni che la riguardano
(vincolo paesaggistico? attività soggetta a VVF? autorizzazione sismica preventiva?).
Il gestionale genera da solo fasi, attività e pratiche verso gli enti, con le
scadenze già calcolate. Da lì in avanti il lavoro quotidiano è **un click per
spuntare**, senza modali e senza salvataggi.

---

## Installazione

### 1. Database

Apri Supabase → **SQL Editor** → esegui **in ordine**:

1. [`sql/001_gestionale_v2.sql`](sql/001_gestionale_v2.sql) — struttura principale
2. [`sql/002_chat_pratiche.sql`](sql/002_chat_pratiche.sql) — conversazione sulle pratiche
3. [`sql/004_categorie_attivita.sql`](sql/004_categorie_attivita.sql) — firme del cliente
4. [`sql/005_fatturazione.sql`](sql/005_fatturazione.sql) — scaglioni di fatturazione
5. [`sql/006_verifica_sicurezza.sql`](sql/006_verifica_sicurezza.sql) — **RLS sulle tabelle preesistenti: da eseguire**
6. [`sql/007_referente_tecnico.sql`](sql/007_referente_tecnico.sql) — secondo referente di commessa
7. [`sql/008_anagrafica_clienti.sql`](sql/008_anagrafica_clienti.sql) — anagrafica clienti
8. [`sql/009_costi_personale.sql`](sql/009_costi_personale.sql) — costo orario e costo del lavoro per commessa
9. [`sql/010_lavori_sisma.sql`](sql/010_lavori_sisma.sql) — contrassegno lavori sisma e IBAN dedicato
10. [`sql/011_fatturazione_pa.sql`](sql/011_fatturazione_pa.sql) — fatturazione alla PA, registro uffici, CIG/CUP separati
11. [`sql/012_dl_sal_varianti.sql`](sql/012_dl_sal_varianti.sql) — SAL, varianti e maturazione del compenso di DL
12. [`sql/013_ordine_pratiche.sql`](sql/013_ordine_pratiche.sql) — ordine di esecuzione delle pratiche
13. [`sql/014_chat_attivita.sql`](sql/014_chat_attivita.sql) — conversazione dentro ogni attività
14. [`sql/015_blocco_autopromozione.sql`](sql/015_blocco_autopromozione.sql) — **falla di sicurezza: da eseguire**
15. [`sql/016_progressivo_invio.sql`](sql/016_progressivo_invio.sql) — progressivo di invio persistente
16. [`sql/017_ore_fase.sql`](sql/017_ore_fase.sql) — ore stimate ed effettive della fase
17. [`sql/018_visibilita_commesse.sql`](sql/018_visibilita_commesse.sql) — **privacy: ognuno vede le sue commesse, da eseguire**
18. [`sql/019_richiesta_fattura.sql`](sql/019_richiesta_fattura.sql) — «questa si può fatturare»: dal tecnico all'amministrazione
19. [`sql/020_codice_commessa.sql`](sql/020_codice_commessa.sql) — il codice commessa è unico
20. [`sql/021_contratti_commessa.sql`](sql/021_contratti_commessa.sql) — contratto e integrazioni, con l'importo che si somma da solo
21. [`sql/022_ripartizione_soci.sql`](sql/022_ripartizione_soci.sql) — il lavoro non assegnato si divide fra i soci tecnici
22. [`sql/023_ore_esterni.sql`](sql/023_ore_esterni.sql) — costi dei collaboratori esterni, non solo ore
23. [`sql/024_righe_fattura.sql`](sql/024_righe_fattura.sql) — più servizi nella stessa fattura, uno per riga
24. [`sql/025_fine_commessa.sql`](sql/025_fine_commessa.sql) — la fine prevista della commessa segue le sue fasi
25. [`sql/026_note_fattura.sql`](sql/026_note_fattura.sql) — le note che il committente legge in fattura le scrive una persona
26. [`sql/027_spese_anticipate.sql`](sql/027_spese_anticipate.sql) — spese anticipate per il committente, art. 15
27. [`sql/028_esterni_pagamento.sql`](sql/028_esterni_pagamento.sql) — parcelle dei collaboratori esterni: pagate e da pagare
28. [`sql/029_ore_zero_esterni.sql`](sql/029_ore_zero_esterni.sql) — **una parcella non ha ore: lo zero va ammesso, da eseguire**
29. [`sql/030_isa.sql`](sql/030_isa.sql) — tipologia ISA e anno di competenza su ogni riga di fattura
30. [`sql/031_costi_generali.sql`](sql/031_costi_generali.sql) — costi generali dello studio, fuori dalle commesse
31. [`sql/032_proforma_preventivi.sql`](sql/032_proforma_preventivi.sql) — proforma PDF prima della fattura, e i preventivi
32. [`sql/033_catalogo_pratiche.sql`](sql/033_catalogo_pratiche.sql) — catalogo delle pratiche, attività che avviano o concludono una pratica
33. [`sql/034_note_commessa.sql`](sql/034_note_commessa.sql) — note della commessa e note sui contratti
34. [`sql/035_solleciti.sql`](sql/035_solleciti.sql) — solleciti di pagamento e messa in mora con l'avvocato
35. [`sql/036_viste_sicure.sql`](sql/036_viste_sicure.sql) — **sicurezza: le viste rispettano le regole di accesso, niente si legge senza login** (applicata il 21/10/2026)
36. [`sql/037_funzioni_private.sql`](sql/037_funzioni_private.sql) — **sicurezza: le funzioni del database non si chiamano da fuori** (applicata il 21/10/2026)
37. [`sql/038_contratto_da_preventivo.sql`](sql/038_contratto_da_preventivo.sql) — l'atto del contratto ricorda il preventivo da cui nasce
38. [`sql/039_commercialista.sql`](sql/039_commercialista.sql) — il commercialista: vede tutto come l'amministrazione, non modifica niente
39. [`sql/040_spese_art15_nei_servizi.sql`](sql/040_spese_art15_nei_servizi.sql) — spese anticipate scritte fra i servizi: esenti art. 15, fuori dall'imponibile
40. [`sql/041_cliente_propaga.sql`](sql/041_cliente_propaga.sql) — correggere il cliente in anagrafica corregge commesse (anche il nome) e preventivi
41. [`sql/042_costi_ricorrenti.sql`](sql/042_costi_ricorrenti.sql) — costi che si ripetono ogni anno, con la loro scadenza
42. [`sql/043_intestatario_fattura.sql`](sql/043_intestatario_fattura.sql) — fattura o proforma intestata a chi paga, se non è il committente
43. [`sql/044_motivo_incasso.sql`](sql/044_motivo_incasso.sql) — il motivo di un incasso diverso dal dovuto
44. [`sql/045_pronta_diventa_richiesta.sql`](sql/045_pronta_diventa_richiesta.sql) — niente più stato «pronta»: quello che si può fatturare è una richiesta
45. [`sql/046_accessi_sicuri.sql`](sql/046_accessi_sicuri.sql) — chi si iscrive da solo non ottiene niente; disattivato = fuori
46. [`sql/047_fase_riaperta_toglie_richiesta.sql`](sql/047_fase_riaperta_toglie_richiesta.sql) — fase riaperta o scaglione staccato: via la richiesta automatica
47. [`sql/048_fasi_e_stato_commessa.sql`](sql/048_fasi_e_stato_commessa.sql) — stato della commessa e delle fasi insieme
48. [`sql/049_allinea_stato_commesse.sql`](sql/049_allinea_stato_commesse.sql) — allineamento una tantum delle commesse già incoerenti
49. [`sql/050_ripristino_copia.sql`](sql/050_ripristino_copia.sql) — ripristino da una copia di sicurezza senza far scattare gli automatismi
50. [`sql/051_dati_studio.sql`](sql/051_dati_studio.sql) — dati dello studio (polizza, recapiti, IBAN) modificabili dall'app; la legge ogni utente attivo, la scrive solo un amministratore
51. [`sql/052_clienti_esteri.sql`](sql/052_clienti_esteri.sql) — clienti stranieri: la nazione del cliente in anagrafica e nella commessa
52. [`sql/053_sezioni_commesse.sql`](sql/053_sezioni_commesse.sql) — le commesse divise in sezioni (progetti, perizie, CTU/CTP, gare, propedeutiche)
53. [`sql/054_quantita_servizi.sql`](sql/054_quantita_servizi.sql) — la quantità nelle righe dei servizi di fattura e proforma
54. [`sql/055_testatine_elaborati.sql`](sql/055_testatine_elaborati.sql) — le testatine (frontespizi) degli elaborati di una commessa
55. [`sql/056_moduli_pdf.sql`](sql/056_moduli_pdf.sql) — moduli PDF dei Comuni: gli abbinamenti fra campi e dati si ricordano (`moduli_pdf`); i dati ricevuti da cliente e impresa nella commessa (`projects.dati_scia`)
56. [`sql/057_economia_solo_amministrazione.sql`](sql/057_economia_solo_amministrazione.sql) — scaglioni, fatture, contratti, SAL, varianti e spese anticipate: li legge solo l'amministrazione (e il commercialista), li scrive solo l'amministrazione
57. [`sql/058_password_senza_email.sql`](sql/058_password_senza_email.sql) — utenti e password senza email: l'amministratore crea un utente o gli dà una password provvisoria dal gestionale (al primo accesso se ne sceglie una propria)
58. [`sql/059_commenti_visibilita.sql`](sql/059_commenti_visibilita.sql) — i vecchi commenti delle attività (`task_comments`) li legge solo chi vede la commessa, non più chiunque abbia fatto l'accesso
59. [`sql/060_discipline.sql`](sql/060_discipline.sql) — discipline delle commesse: disciplina su fasi, scaglioni e voci, responsabile e collaboratori interni ed esterni, percentuali, mesi e costi (solo amministrazione), stipendio mensile delle persone
60. [`sql/061_riparto_discipline.sql`](sql/061_riparto_discipline.sql) — `commessa_fatture.riparto_discipline`: quanto di uno scaglione è di ogni disciplina, quando la fattura resta una sola
61. [`sql/062_esecuzione_fasi.sql`](sql/062_esecuzione_fasi.sql) — `commessa_fasi.percentuale_esecuzione`: quanto è eseguita la fase, scritto dal responsabile; compare sugli scaglioni agganciati
62. [`sql/063_parcelle_solo_amministrazione.sql`](sql/063_parcelle_solo_amministrazione.sql) — le parcelle degli esterni (righe di `time_entries` con un nome in `esterno`) le legge solo chi vede l'economia e le scrive solo l'amministratore
63. [`sql/064_tempi_fasi.sql`](sql/064_tempi_fasi.sql) — `commessa_tempi`: i mesi lavorati di ogni fase o attività; li legge solo chi vede l'economia e li scrive solo l'amministratore
64. [`sql/065_tempi_anno_di_competenza.sql`](sql/065_tempi_anno_di_competenza.sql) — l'anno dei tempi non si scrive più: vale quello di competenza degli scaglioni
65. [`sql/066_squadra_fasi.sql`](sql/066_squadra_fasi.sql) — `commessa_discipline.fase_id`: la squadra propria di una fase, diversa da quella della disciplina
66. [`sql/067_verifica_costi.sql`](sql/067_verifica_costi.sql) — `commessa_verifiche`: costo previsto e costo finale verificato di ogni commessa
67. [`sql/068_modello_3d.sql`](sql/068_modello_3d.sql) — modello 3D e computo: `commessa_modelli`, `bim_libreria` (materiali, pacchetti e infissi dello studio), `prezzari` e l'archivio privato «modelli» per prezzari, foto e disegni
68. [`sql/069_fasi_nuove.sql`](sql/069_fasi_nuove.sql) — `commessa_fasi.sostituita_da` (la fase nuova al posto della vecchia); fasi e squadre: titolo, disciplina, responsabile e fasi nuove solo all'amministrazione, l'avanzamento a tutto lo staff
69. [`sql/070_orario_part_time.sql`](sql/070_orario_part_time.sql) — `profili_costi.orario_pct`: tempo pieno o part-time di ogni persona

(`003_permessi_pratiche.sql` è facoltativo: serve solo se vuoi che anche i
collaboratori possano eliminare le pratiche.)

> **La 018 va sempre per ultima.** Le regole di lettura di PostgreSQL si
> *sommano*: se su una tabella ne resta anche una sola che dice «leggono tutti»,
> vince quella e tutte le altre non contano più niente. Le migrazioni prima
> della 018 quelle regole aperte le creano — quindi rieseguirne una **dopo** la
> 018 (capita: si ricontrolla l'ordine, si rilancia per sicurezza) riaprirebbe
> in silenzio tutte le commesse a tutti.
>
> Non serve ricordarselo a memoria: **riesegui la 018 alla fine, sempre.** Non
> si limita a rimettere le sue regole: finisce stampando un referto, una riga
> per tabella. Nella colonna `esito` deve esserci scritto `protetta` **su tutte
> le righe** — le eventuali righe con problemi finiscono in cima, così le vedi
> per prime senza scorrere. È l'ultima cosa che lo script esegue, quindi è
> quello che compare sotto «Results» appena premi Run.
>
> (Il referto c'è perché l'editor SQL di Supabase non mostra gli avvisi di
> PostgreSQL: fa vedere solo il risultato dell'ultima istruzione. Una tabella si
> vede, un avviso no.)

> **Se salti una migrazione l'app te lo dice, e ti dice quale.** All'avvio, se
> manca una tabella, compare un avviso in cima alla pagina con l'elenco esatto dei
> file da eseguire. E se un salvataggio fallisce perché manca una colonna, il
> messaggio nomina la migrazione che la introduce — non un generico "esegui la
> 001", che costringerebbe a provarle tutte.

Ogni script è **idempotente** (puoi rilanciarlo) e **solo additivo**: non modifica né
cancella le tabelle esistenti (`projects`, `tasks`, `time_entries`, `files`,
`profiles`, `project_fasi`, `project_sottofasi`). Aggiunge:

| Oggetto | Cosa fa |
|---|---|
| `commessa_fasi` | Fasi di lavoro generate da template. Vincolo `unique(project_id, fase_key)` che impedisce le generazioni duplicate |
| `commessa_pratiche` | Autorizzazioni e pareri: ente, protocollo, data invio, termine di legge, scadenza, esito |
| `pratica_eventi` | Diario della pratica: invio, sollecito, integrazione, rilascio |
| `notifiche` | Avvisi in-app (sostituiscono il vecchio `mailto:` che scriveva solo a te stesso) |
| Colonne su `projects` | `codice`, `template_key`, `condizioni[]`, `comune`, `provincia`, `indirizzo`, `dati_catastali`, referenti |
| Colonne su `tasks` | `commessa_fase_id`, `sort_order`, `completed_at/by`, `is_milestone`, `opzionale`, `ente`, `rif_normativo` |
| Trigger | `updated_at` automatico; timbro di chi/quando chiude un'attività; calcolo automatico della scadenza di una pratica da `data_invio + termine_giorni` |
| Policy RLS | Lettura a tutto lo studio, scrittura a `collaboratore`/`admin`, cancellazione ad `admin`. Le notifiche le vede solo il destinatario |
| `v_avanzamento_commesse` | Vista di riepilogo con percentuale di avanzamento calcolata dal DB |

La 002 aggiunge inoltre: `notifiche.pratica_id` (per aprire la pratica giusta dalla
campanella), l'indice cronologico sulla conversazione, la vista `v_pratiche_chat`
con il conteggio messaggi, e le policy che lasciano correggere o cancellare **solo
i propri** messaggi.

### 2-bis. La 015 chiude una falla, non aggiunge una funzione

La politica di aggiornamento di `profiles` permette a ciascuno di modificare la
propria riga — serve, perché ognuno deve poter correggere il proprio nome. Ma
l'RLS decide **quali righe** si possono toccare, non **quali colonne**: un
collaboratore poteva quindi chiamare l'API con la chiave anon — che è pubblica,
sta dentro `index.html` — e scriversi `role = 'admin'` sulla propria riga.

Verificato su PostgreSQL 16 prima della correzione: l'aggiornamento passava e il
ruolo diventava `admin`. Da lì si vedono i costi orari di tutti, si eliminano
commesse e si cambiano i ruoli altrui.

La 015 aggiunge un trigger che, quando chi scrive non è amministratore, rimette
ruolo e stato ai valori di prima. Non nega l'aggiornamento — il nome deve poter
cambiare — nega la modifica di quelle due colonne, **nel database e non
nell'interfaccia**, perché l'interfaccia si aggira.

### 2. Sicurezza: perché la 006 non è facoltativa

L'app è una pagina statica: la chiave `anon` di Supabase sta nel sorgente ed è
leggibile da chiunque. **È corretto** — quella chiave nasce per stare nel browser
— ma proprio per questo l'unica difesa dei dati sono le policy RLS.

Le migrazioni 001, 002 e 005 impostano RLS sulle tabelle che creano. Le tabelle
preesistenti (`projects`, `tasks`, `time_entries`, `files`, `profiles` e le
legacy) potrebbero non averla. Se anche una sola resta scoperta, chiunque
conosca l'indirizzo dell'app può leggere e modificare commesse, clienti, ore e
file **senza fare login**.

Il **passo 1** di `006_verifica_sicurezza.sql` è una query di sola diagnosi:
puoi eseguirla da sola per vedere la situazione prima di cambiare qualcosa. Ogni
riga con `rls_attiva = false` è una tabella esposta.

Verificato su PostgreSQL 16 dopo l'esecuzione: un utente **anonimo vede zero
commesse**, un *viewer* legge ma non scrive, un *collaboratore* scrive ma non
cancella, un *admin* fa tutto. La 006 chiude anche il bucket `commesse` dello
storage, altrimenti gli allegati restano scaricabili da chiunque conosca l'URL.

### 3. Storage

La sezione *File Commesse* è stata rimossa: i documenti si tengono dove lo studio
già li tiene, e un archivio in più da mantenere allineato è un archivio in meno
di cui fidarsi.

Il bucket privato `commesse` resta previsto dalla 006 e continua a essere svuotato
quando una commessa viene eliminata, perché nelle installazioni già in uso può
contenere file caricati prima. Su un'installazione nuova non serve crearlo.

### 4. URL di reindirizzamento (necessario per il recupero password)

Supabase → **Authentication → URL Configuration**: inserisci l'indirizzo da cui
servi l'app in **Site URL** e aggiungilo anche fra i **Redirect URLs**
(es. `https://tuodominio.it/index.html`). Senza questo passaggio il link di
recupero password ricevuto per email rimanda a una pagina che Supabase rifiuta.

### 5. Utenti

**Senza email (consigliato col piano gratuito di Supabase, che manda pochissime
email all'ora e poi le blocca)**: in *Amministrazione → Utenti* il pulsante
**«＋ Crea utente»** crea l'account con una **password provvisoria** (proposta
dal gestionale, «Genera»), che l'amministratore comunica a voce o di persona;
nella scheda di un utente **«Password provvisoria»** serve a chi l'ha
dimenticata. Al primo accesso con la provvisoria il gestionale chiede subito
di sceglierne una propria e non fa entrare prima. Nessuna email parte
(migrazione 058: `admin_crea_utente`, `admin_imposta_password`, solo admin).
L'utente nasce Viewer senza accesso: il ruolo glielo dai dalla sua scheda.

Le altre strade, che hanno bisogno delle email:

- **«Registrati»** dalla schermata di accesso: la persona sceglie da sé la
  password, conferma la mail e aspetta che tu la abiliti. È la strada semplice.
- **Invito** da Supabase → *Authentication → Users → Invite*: al primo accesso
  il gestionale le chiede di **scegliere una password** prima di farla entrare.

Il link dell'invito **autentica già chi lo apre**: senza quel passaggio si
entrerebbe con un account che una password non ce l'ha, e chiunque arrivasse a
quella mail entrerebbe al posto suo — per sempre, perché senza password non
c'è nient'altro da indovinare. Finché la password non è scelta il gestionale
riporta lì a ogni accesso, anche chiudendo la finestra e tornando il giorno
dopo: la sessione resta valida, ma non basta per entrare.
Chi si registra nasce **Viewer** (sola lettura): un admin lo promuove a
Collaboratore da *Amministrazione → Utenti*.

Ruoli: `viewer` (legge) · `collaboratore` (modifica) · `admin` (modifica + elimina + utenti).

---

## Percorsi di lavoro precaricati

Per una commessa **nuova** si sceglie fra **Lavori pubblici** (per discipline) e
**Commessa libera (basica)**, vedi [Le fasi per disciplina](#le-fasi-per-disciplina-migrazione-060).
Gli altri percorsi restano per le commesse che li hanno e per «Importa fasi».
Ogni attività ha il riferimento
normativo e con la nota su **che cosa deve contenere**.

| Template | Fasi | Copre |
|---|---|---|
| **Ristrutturazione interna — CILA** | 6 | Verifiche → **firme del cliente** → progetto e asseverazione → presentazione CILA → lavori → fine lavori. Nessun parere di enti terzi |
| **Edilizia privata** | 16 | Incarico → stato legittimo → indagini → preliminare → **firme del cliente** → pareri vincolanti → architettonico → strutture e pratica sismica → impianti → energetica → acustica → sicurezza → titolo edilizio → avvio cantiere → DL → agibilità |
| **Opera pubblica** (D.Lgs 36/2023) | 10 | Programmazione → **documentazione per i pareri** → PFTE → conferenza di servizi → (definitivo, solo se richiesto) → esecutivo → verifica e validazione → gara → DL → collaudo/CRE |
| **Incarico strutturale / sismico** | 8 | Dati → **firme del cliente** → indagini → calcolo → elaborati → deposito o autorizzazione sismica → DL strutturale → collaudo statico |
| **Bene vincolato** | 6 | Ricognizione vincoli → **firme del cliente** → rilievo e degrado → progetto → istanze agli enti → alta sorveglianza |
| **Sola DL e CSE** (opera pubblica) | 6 | Avvio → consegna → contabilità e SAL → varianti → sicurezza in esecuzione → collaudo/CRE |
| **Violazioni alle norme sismiche** | 10 | Incarico → ricostruzione documentale → rilievo → **qualificazione della violazione** → conoscenza della struttura → verifiche → pratica sismica postuma → pratica edilizia → eventuali opere → stato legittimo aggiornato |
| **Commessa libera** | 1 | Nessuna checklist: consulenze, perizie, incarichi non standard |

Le pratiche generate dipendono dal template, non solo dalle condizioni: una CILA
per opere interne produce **6 fasi, 46 attività e 3 pratiche**, una commessa di
edilizia privata completa arriva a **16 fasi, 133 attività e 35 pratiche**, e la
commessa per le sole violazioni sismiche a **10 fasi, 71 attività e 10 pratiche**
— nessuna estranea al suo scopo, perché quel template dichiara un elenco chiuso.

---

## Due scelte che fanno risparmiare tempo

### Le firme del cliente stanno all'inizio, non alla fine

La **procura speciale** per la presentazione telematica (art. 1392 c.c.) vale per
**una sola pratica**: va firmata a mano dal committente e corredata della copia di
un documento d'identità di ogni sottoscrittore, poi scansionata, firmata
digitalmente dal tecnico e allegata. Se servono cinque pratiche servono cinque
procure. Raccoglierle mano a mano significa far tornare il cliente cinque volte.

I portali generano il modulo mentre si compila la pratica, ma **molti consentono di
ottenerlo in anticipo simulando quella sezione**: è questo che permette di
anticipare la firma. Per questo ogni template ha una fase *Dati definitivi e firme
del cliente* collocata **subito dopo le verifiche preliminari**, che:

1. congela anagrafiche e dati catastali;
2. verifica sul portale se la procura è pre-generabile;
3. genera in anticipo **una procura per ciascuna pratica prevista** — create
   automaticamente dal gestionale, una per ogni pratica telematica;
4. porta a un **unico appuntamento** in cui si firma tutto.

⚠️ Se dopo la firma cambiano anagrafica o dati catastali, la procura va rigenerata
e fatta rifirmare: per questo il congelamento dei dati è la prima attività della
fase, non un dettaglio.

Le firme stanno nella fase **Firme del cliente** della commessa, come attività da
spuntare. Le firme che maturano più avanti (nomina del DL, contratto d'appalto)
stanno nelle fasi successive: al primo appuntamento non ha senso chiederle.

### Sul pubblico, la documentazione per i pareri viene prima

I pareri si raccolgono in **conferenza di servizi decisoria** sul PFTE, in forma
semplificata e modalità asincrona (art. 38 D.Lgs 36/2023): **60 giorni** per i
pareri, **90** per gli enti preposti alla tutela di paesaggio, beni culturali e
ambiente. Sono i tempi che dettano il cronoprogramma, e decorrono dal protocollo.

Il template mette quindi una fase *Enti coinvolti e documentazione preliminare per
i pareri* **prima del PFTE**: mappatura degli enti, individuazione per ciascuno
degli elaborati che ne condizionano il parere, cronoprogramma a ritroso dalla data
della conferenza, e avvio delle relazioni specialistiche. Lo **stralcio archeologico**
si trasmette alla Soprintendenza anche prima che il PFTE sia completo (art. 41 c. 4
e Allegato I.8: il Soprintendente ha 30 giorni perentori per chiedere la verifica).

Il template recepisce anche i **due soli livelli di progettazione** introdotti dal
D.Lgs 36/2023 — PFTE ed esecutivo: il definitivo è una fase opzionale, da attivare
solo se la stazione appaltante lo richiede.

Le attività portano un contrassegno che dice cosa sono: ✍️ *firma del cliente*,
💻 *portale telematico*, *sblocca un parere*.

### Enti coperti

Soprintendenza (paesaggistica ordinaria e semplificata, art. 21, art. 12),
Soprintendenza Archeologia, Comando VVF (valutazione progetto, SCIA, deroga, CPI),
Genio Civile (autorizzazione art. 94, deposito art. 93, denuncia c.a. art. 65,
collaudo statico), Comune/SUE (PdC, SCIA, CILA, agibilità), Commissione Locale per
il Paesaggio, ASL, Autorità di Bacino, Regione (VIA e screening), ARPA, Consorzi e
gestori reti, Agenzia delle Entrate (DOCFA/Pregeo), Provincia/ANAS.

> I termini precaricati (45 gg paesaggistica, 60 gg VVF, 90 gg PdC…) sono
> **indicativi**. Vanno verificati con i regolamenti regionali e comunali vigenti,
> tenendo conto delle sospensioni per integrazioni. L'app li mostra come valori
> modificabili, mai come dato certo.

### Personalizzare i template

Sono dati, non codice. Nel blocco `TEMPLATES` di `index.html`:

```js
{ k:'esecutivo', nome:'9. Progetto esecutivo', ic:'📏', dur:35, att:[
  { t:'Dettagli costruttivi 1:20 e 1:5', h:32 },
  { t:'SCIA antincendio', h:10, ente:'Vigili del Fuoco',
    rif:'art. 4 DPR 151/2011', cond:'vvf', ms:1 }
]}
```

`dur` durata in giorni · `h` ore stimate · `rif` riferimento normativo · `ente` ·
`cond` condizione che deve essere attiva perché la voce venga creata ·
`ms` milestone (scade a fine fase, priorità alta) · `opt` opzionale (esclusa dal
calcolo di avanzamento) · `cat` categoria (`firma_cliente`, `piattaforma`,
`prereq_parere`). Sulla fase, `desc` è la nota operativa mostrata nella checklist.

Aggiungere una pratica al catalogo: una riga in `PRATICHE_CAT` con `ente`, `tipo`,
`gg` (termine), `rif`, la `cond` che la attiva e `proc:1` se richiede la procura
speciale del committente (da cui il gestionale genera la relativa firma).

Un template può inoltre dichiarare `prat: [...]` — elenco chiuso delle pratiche che
genera, come fa quello della CILA per restare snello — oppure `pratBase: [...]` per
aggiungerne di fisse a quelle guidate dalle condizioni.

---

## Come si usa quotidianamente

- **Oggi** è la home: in ritardo, in scadenza oggi, questa settimana, cose da
  verificare. Ogni riga si spunta dove sta.
- **Un click sulla casella** chiude l'attività. Se ha un verificatore diverso da te
  passa in *Revisione* e chi deve approvare riceve la notifica.
- **Le fasi si aggiornano da sole**: nessuno deve mantenere a mano lo stato. Quando
  l'ultima attività obbligatoria si chiude, la fase diventa *Completata* e i
  responsabili della fase successiva vengono avvisati. Una fase marcata
  *Non applicabile* non viene più toccata dall'automatismo.
- **Assegnatario e scadenza** si cambiano dal popover inline (`+ assegna`, `📅`),
  con preset *oggi / domani / +1 settimana / +2 settimane / +1 mese*.
- **Scorciatoie:** `n` nuova attività · `p` nuova commessa · `o` registra ore ·
  `/` cerca · `Esc` chiude.
- **Password dimenticata**: dal link ricevuto per email si arriva a una schermata
  che chiede la nuova password. Se il link è scaduto lo dice e invita a
  richiederne uno nuovo.
- **Anagrafica clienti** (voce *Clienti*): un cliente che torna non si riscrive.
  Nel modulo di creazione commessa lo scegli dall'elenco e dati fiscali, sede e
  referenti vengono compilati da soli; se è nuovo lo compili lì e viene aggiunto
  all'anagrafica al salvataggio, senza passaggi in più. Ogni scheda mostra le sue
  commesse, quante sono attive e l'importo complessivo.

  La commessa conserva una **copia** dei dati del cliente, non un semplice
  riferimento: se fra due anni il cliente cambia sede, le fatture già emesse
  restano coerenti con quanto fu dichiarato allora. Il collegamento resta per
  sapere di chi si tratta.

  Eseguendo la migrazione 008 i clienti delle commesse già create vengono
  **importati automaticamente**, unendo i dati più completi trovati e
  ricollegando le commesse.
- **Due referenti per commessa**, con ruoli distinti perché servono a cose diverse:
  l'**amministrativo** riceve la copia della fattura, l'**operativo** le
  comunicazioni tecniche e di cantiere. Di ciascuno si registrano nominativo,
  ruolo, email e telefono; nella scheda *Anagrafica* i contatti sono cliccabili e
  ci sono due scorciatoie che aprono una bozza di email già intestata — al
  referente operativo con i riferimenti della commessa, all'amministrativo con
  numero, imponibile, IVA e totale della fattura (l'allegato va aggiunto a mano:
  un `mailto:` non può allegare file).
- **Costo del lavoro per commessa** (solo amministratori). In *Amministrazione →
  Utenti* ogni collaboratore ha un **costo orario lordo** (retribuzione più oneri:
  quello che la commessa paga davvero) e un **netto**, con una data di decorrenza.
  Nella scheda **Ore** di ogni commessa compare allora un pannello con costo del
  lavoro, costo orario medio, durata effettiva dalla prima all'ultima registrazione
  di ore, margine sull'importo di commessa e la tabella di chi ci ha lavorato con
  ore, costo e quota percentuale. Se qualcuno ha registrato ore senza avere una
  tariffa nel periodo, il pannello lo dice invece di far passare per buono un costo
  più basso del reale.

  Due scelte deliberate dietro a questa funzione:

  - **I costi non stanno in `profiles`.** Quella tabella è leggibile da ogni utente
    autenticato — serve ad assegnare le attività e mostrare i nomi. Mettendoci lo
    stipendio, chiunque potrebbe leggere quello degli altri interrogando l'API con
    la chiave anon, che è pubblica. I costi vivono in `profili_costi`, con RLS che
    ammette i soli amministratori. Non è una questione di interfaccia: un
    collaboratore che interroga il database a mano ottiene comunque zero righe.
  - **I costi sono storicizzati.** Un aumento non riscrive il costo delle commesse
    già chiuse. Ogni riga vale da una data a un'altra; salvando un nuovo costo il
    periodo precedente si chiude da solo il giorno prima, e le ore già registrate
    restano valorizzate alla tariffa di allora. Se correggi un costo lasciando la
    stessa decorrenza, è una correzione del periodo in corso e non ne apre uno nuovo.

- **Conto di accredito** — nel modulo di creazione commessa c'è la casella *Lavoro
  di ricostruzione post-sisma*: spuntandola, tutte le fatture di quella commessa
  riportano l'IBAN del conto dedicato invece di quello ordinario. La scelta si fa
  una volta all'apertura del lavoro, così nessuno deve ricordarsene al momento di
  emettere. L'IBAN in uso è scritto nella scheda *Anagrafica* e in quella
  *Fatturazione*.
- **Committente pubblico** — spuntando *Il committente è un ente pubblico* nel
  modulo commessa si compilano Codice Univoco Ufficio, CIG, CUP, atto di
  affidamento e oggetto del servizio. Digitando un codice ufficio già usato, i
  dati del committente si ricompilano da soli. La fattura esce in formato FPA12
  con CIG e CUP al posto giusto e la scissione dei pagamenti.
  **Il gestionale lo propone da solo**: scrivendo il cliente, se il nome
  sembra un ente pubblico (Comune, Provincia, Regione, AST/ASL/ATS/ULSS,
  Ministero, Prefettura, ARPA, ERAP, università, istituti scolastici,
  Soprintendenza, Genio civile…) compare subito sotto il nome un avviso con il
  pulsante **Sì, è un ente pubblico**, che spunta la casella e apre i campi
  della PA. Salvando una commessa nuova con un nome così e la casella vuota,
  il gestionale chiede conferma.
- **Ogni fattura si rivede prima di generarla**: il pulsante 📥 apre una finestra
  dove ogni campo dell'XML è modificabile e i totali si ricalcolano mentre scrivi.
  Finché manca un dato obbligatorio il pulsante *Genera* resta spento e la
  finestra dice cosa manca.
- **Sola direzione lavori e CSE** — c'è un percorso per gli incarichi che partono
  a progetto già approvato e gara già fatta: nessuna fase di progettazione, si
  comincia dall'atto di nomina. Nella scheda **Contabilità & SAL** si registrano
  gli stati di avanzamento e le varianti.
- **Il SAL fa maturare l'onorario da solo.** Registrato un SAL, il gestionale
  calcola la percentuale sull'importo contrattuale dei lavori e apre lo scaglione
  di fatturazione corrispondente, già pronto da emettere: compenso di DL per la
  percentuale del SAL, meno quanto già fatturato sui SAL precedenti.
- **La conversazione sta dentro l'attività.** Ogni attività ha una scheda
  *Conversazione*: lì si scrivono dubbi, misure da ricontrollare, risposte del
  committente — accanto al lavoro di cui parlano. Chi è assegnato e chi verifica
  ricevono la notifica, e il riquadro dice **prima** chi la riceverà: se
  l'attività non ha né assegnatario né verificatore lo segnala, invece di
  lasciarti scrivere nel vuoto. In elenco, le attività con una conversazione
  mostrano 💬 con il numero di messaggi.
- **La pagina Chat non è dove si scrive: è dove si vede.** Raccoglie tutti i
  messaggi in ordine di tempo, raggruppati per giorno, con ricerca e filtro per
  commessa. Cliccando un messaggio si apre la sua attività, già sulla scheda
  della conversazione: si riprende il discorso dov'era rimasto invece di doverlo
  ritrovare.
- **Il proprio costo orario si imposta come quello degli altri.** Nella pagina
  *Utenti* anche la propria riga ha il pulsante Modifica. Sulla propria scheda
  ruolo e stato sono bloccati: declassarsi o disattivarsi da soli chiuderebbe
  fuori senza più modo di rimediare dall'app.
- **Redditività** (solo admin): per ogni commessa, quanto ha reso e come si
  divide. Vedi sotto.
- **Kanban** con drag & drop tra le colonne.
- **Scadenzario** unifica le attività di tutto lo studio (pratiche comprese), filtrabile per persona.
- **Chiudere una commessa**: dal dettaglio → *Modifica* trovi due operazioni distinte.
  - **Archivia** (collaboratori e admin, reversibile): la commessa esce dagli elenchi
    e dai menu a tendina ma resta consultabile dal filtro *Archiviate*, con tutto lo
    storico di ore e file. È quello che serve quasi sempre a fine lavori.
  - **Elimina** (solo admin, irreversibile): mostra prima quante fasi, attività,
    pratiche, ore e file verranno distrutti e chiede di **riscrivere il nome della
    commessa** per procedere. Cancella anche i file dallo Storage e i figli in ordine
    esplicito, senza dipendere dagli `ON DELETE CASCADE` delle tabelle preesistenti.
- I dati si ricaricano da soli ogni 60 secondi (in pausa quando la scheda è in
  secondo piano o mentre stai compilando una modale).

---

## Installare l'app su Mac, Windows e iPhone

Il gestionale si può installare come un'app: icona nel Dock, nel menu Start o
sulla schermata Home, e si apre in una finestra sua, senza la barra del
browser. È lo stesso sito: dati, accesso e aggiornamenti sono gli stessi, non
c'è niente da scaricare a parte l'icona.

Nel menu a sinistra, in fondo, c'è **📲 Installa l'app** (e nella pagina di
accesso il collegamento *Installa l'app su questo dispositivo*):

- **Mac e Windows con Chrome o Edge**: un clic su *Installa l'app* e poi
  *Installa*. In alternativa l'icona *Installa* nella barra dell'indirizzo.
- **Mac con Safari**: menu *File* → *Aggiungi al Dock…* → *Aggiungi*.
- **iPhone e iPad** (con Safari): pulsante *Condividi* → *Aggiungi alla
  schermata Home* → *Aggiungi*.

L'icona è quella dello studio con la scritta **COMMESSE** sotto (come l'app
dei cantieri, che ha **CANTIERI**), e sulla schermata Home il nome è
*Commesse SCS*. Chi aveva già aggiunto l'icona prima della versione
2026.11.26.03 la toglie e la rimette per vedere quella nuova.

**Sul telefono** (iPhone, Android, larghezza fino a 760 punti) la barra in alto
va su due righe — titolo, campanella e ricarica sopra, pulsanti della pagina
sotto — le attività mettono il titolo a tutta larghezza e assegna/scadenza
sotto, le cifre dei riquadri stanno su una riga, e gli avvisi compaiono in
alto (si chiudono con un tocco) invece di coprire i pulsanti «Salva».

Il pulsante sparisce quando il gestionale è già aperto come app. Gli
aggiornamenti arrivano da soli: l'app chiede sempre prima la versione
pubblicata e solo senza rete apre l'ultima copia salvata. Il *service worker*
(`sw.js`) non salva mai dati del database: serve solo a rendere l'app
installabile. I file sono `manifest.webmanifest`, `sw.js` e la cartella
`icons/`, pubblicati insieme a `index.html`.

## Sto usando la versione giusta?

In fondo alla barra laterale (e sotto il logo nella schermata di accesso) compare
`versione 2026.07.31.4`. Se dopo aver caricato un `index.html` nuovo il numero non
cambia, il browser ti sta servendo la copia in cache: forza il ricaricamento con
**Ctrl+Shift+R** (Windows/Linux) o **Cmd+Shift+R** (Mac).

È la causa più comune di "ho aggiornato ma non vedo le modifiche": un file singolo
non può invalidare la propria cache da solo. Se pubblichi su un hosting statico e
il problema si ripete, richiama il file con un parametro, ad esempio
`index.html?v=4`.

---

## Dati dello studio

Nel menu *Amministrazione* c'è **🏢 Dati dello studio** (migrazione 051): qui
si cambiano, senza toccare il programma, i dati che finiscono nei documenti:

- **Anagrafica**: denominazione, indirizzo, partita IVA e codice fiscale, REA,
  piè di pagina dei documenti;
- **Recapiti**: telefono, email, email info, PEC, sito, email
  dell'amministrazione (dove arrivano le richieste di fatturazione), codice
  SDI dello studio;
- **Pagamento**: IBAN dei lavori ordinari e della ricostruzione post-sisma,
  giorni per il pagamento;
- **Polizza RC professionale**: numero, compagnia, scadenza, massimale. Sotto
  si vede la frase che compare all'art. 7 dei preventivi (`{{polizza}}`).

Si preme **Salva i dati** e valgono da subito per **preventivi, proforma,
fatture, solleciti e stampe**, anche riscaricando un documento già fatto.
Li modifica solo un **amministratore**; il commercialista li vede. La partita
IVA deve avere 11 cifre e l'IBAN deve essere italiano e completo, altrimenti
non si salva; se la polizza risulta scaduta l'app chiede conferma.

Restano nel programma, e si cambiano con il commercialista, le **aliquote**
(IVA, cassa), il **regime fiscale** e la **ritenuta**: un errore lì fa
scartare le fatture. Finché un campo resta vuoto vale il dato scritto nel
programma. I dati entrano nella copia di sicurezza e nel ripristino.

## Copia di sicurezza

Il piano gratuito di Supabase **non fa copie di sicurezza**: un dato cancellato
per sbaglio non si recupera. Per questo l'amministratore ha nel menu a sinistra,
sezione *Amministrazione*, il tasto **💾 Copia di sicurezza**:

- un clic scarica `SCS-gestionale-copia-AAAA-MM-GG.json` con **tutte** le
  tabelle del gestionale (commesse, fasi, attività, scaglioni e voci, contratti,
  SAL, varianti, spese, clienti, preventivi, costi, utenti…). Le tabelle si
  leggono a pagine da 1000 righe, quindi anche le migliaia di attività ci sono
  tutte;
- il file va **salvato sul server dello studio** (NAS), per esempio una volta a
  settimana: è la copia indipendente da Supabase;
- se una tabella non si riesce a leggere la copia si scarica lo stesso, con
  l'elenco degli errori nel file, e un messaggio lo dice subito;
- quando l'ultima copia ha più di **7 giorni** (o non ce n'è nessuna) il tasto
  mostra un **«!»** rosso e all'apertura dell'app compare un promemoria. La data
  dell'ultima copia è ricordata **sul dispositivo** da cui la si scarica.

I file caricati nello Storage non sono nella copia: oggi ci sono solo le
cartelle vuote delle commesse.

### Ripristinare da una copia

Subito sotto c'è **↺ Ripristina da copia** (solo admin, serve la migrazione
**050**). Si sceglie il file `.json` di una copia passata e l'app lo confronta
con i dati di adesso, tabella per tabella: quante righe **mancano adesso**
(cancellate dopo la copia), quante sono state **modificate dopo**, quante sono
**nuove dopo**. Poi due possibilità:

- **Recupera solo quello che manca** — tornano le righe cancellate; tutto il
  resto resta com'è adesso. È quella da usare dopo una cancellazione sbagliata.
- **Recupera e riporta anche le modifiche** — in più le righe modificate tornano
  come nella copia (le modifiche fatte dopo su quelle righe si perdono: lo si
  chiede due volte).

In nessuno dei due casi **si cancella qualcosa**: le righe nate dopo la copia
restano. Prima di scrivere l'app **scarica una copia dei dati di adesso**
(`…-prima-del-ripristino.json`): un ripristino sbagliato si annulla
ripristinando quella. Gli utenti non si ripristinano (stanno nell'accesso di
Supabase).

Le righe le rimette il database con `ripristina_righe` (050), che per la tabella
che sta scrivendo spegne gli automatismi del lavoro di tutti i giorni: altrimenti
un'attività completata prenderebbe la data di oggi, un SAL rifarebbe la sua quota
di direzione lavori (doppia), una variante si sommerebbe di nuovo all'importo.
Restano attivi i controlli dei collegamenti e i ricalcoli delle somme (importo
dai contratti, imponibile dalle voci). Le tabelle si rimettono nell'ordine dei
collegamenti (clienti, commesse, fasi, attività, scaglioni, voci…); una riga che
non si può rimettere non ferma le altre e viene elencata alla fine.

---

## Bug corretti rispetto alla versione precedente

| Punto | Problema |
|---|---|
| `drawTaskTable` | Header a 9 colonne, righe a 8: mancava il `<td>` Responsabile, tabella disallineata |
| `rKanban` / `rTimeline` | Leggevano `PROJS`/`TSKS` senza caricarli: dopo "Task" o "Ore" la Timeline mostrava sempre "Nessun progetto con date" |
| `bdg()` | Non conosceva `non_avviata`/`completata`: stampava la stringa grezza nelle sottofasi |
| `isOD()` | Applicato anche ai task completati, che apparivano in rosso con ⚠ |
| `saveTask` | Scriveva `created_by` anche in update, sovrascrivendo l'autore originale |
| `openEditSF` | `addEventListener` dentro la `.then()`: ogni apertura accumulava un listener |
| `initFasiProgetto` | Nessun vincolo di unicità: aprendo la pagina in due si generavano fasi duplicate |
| `rFasi` | Filtro `status='attivo'`: i progetti in pianificazione erano invisibili ai collaboratori |
| `inviaNotificaSF` | Il `mailto:` era indirizzato solo a se stessi (`profiles` non aveva la colonna email) |
| `fillProjSel` | Senza progetti inviava `project_id:''` → errore UUID |
| `boot()` | Profilo mancante → app in sola lettura senza alcun avviso |
| Gantt `bar()` | `tot=365` fisso sull'anno corrente: le commesse pluriennali erano rese male |
| `fTasks` | Eccezione su `title` null |
| `setLoading` | Doppia chiamata: il pulsante perdeva l'etichetta |
| Popover *(introdotto e corretto in questa versione)* | Si chiudeva sul `mousedown`, quindi il `click` sulla voce non arrivava mai |
| Avanzamento fase *(idem)* | Stato salvato correttamente ma badge a schermo non aggiornato |
| Barra superiore *(idem)* | I pulsanti azione erano fuori dall'area con delega eventi e non rispondevano |
| Invito senza password | Il link di invito di Supabase **autentica già chi lo apre**: l'app lo trattava come un accesso normale e si entrava con un account che una password non aveva mai avuto. Chiunque fosse arrivato a quella mail entrava al posto suo, e non c'era niente da indovinare. Ora invito e link magico portano alla scelta della password, senza scorciatoia per saltarla, e l'account resta segnato finché una password non c'è |
| Recupero password *(idem)* | Il link ricevuto per email autentica già l'utente: la sessione veniva trattata come un login normale e si entrava nell'app **senza mai poter cambiare la password**. Ora il link porta a una schermata dedicata; il link scaduto viene riconosciuto e spiegato |
| Parcella dell'esterno rifiutata dal database | Il vincolo sulle ore nasce con la tabella e pretende `hours > 0`; dalla 023 però una registrazione può essere la parcella di un esterno, che ha **zero ore** per definizione. Ogni inserimento veniva rifiutato con `time_entries_hours_check`. Il vincolo ora dice la cosa giusta: ore positive per chi lavora in studio, zero per una parcella. **Non se n'era accorto nessuno perché quel vincolo stava nel database vero ma non nello schema di prova**: ora c'è in tutti e due |
| «Password dimenticata» che non apriva nulla | Il file carica la libreria Supabase senza fissarne la versione. Le versioni recenti generano di default link `?code=...` invece del vecchio frammento autosufficiente `#access_token=...`: quel formato va scambiato esplicitamente, e lo scambio riesce **solo dallo stesso browser** che ha chiesto il recupero. Aprire la mail sul telefono dopo aver chiesto il recupero dal computer — il caso più comune — non funzionava, e senza un errore a spiegarlo il link sembrava non fare niente. Il client ora chiede esplicitamente il formato a frammento (che funziona da qualunque dispositivo); un `?code=` viene comunque gestito come rete di sicurezza, con un messaggio chiaro se lo scambio fallisce |

Correzioni trasversali: parsing date senza slittamento UTC (una scadenza *oggi* non
risulta più scaduta), `esc()` che gestisce apostrofi e lo zero, messaggi d'errore
Supabase tradotti (colonna o tabella mancante → "esegui la migrazione"),
un solo handler delegato al posto di centinaia di listener per riga.

---

## Test

```bash
cd test
npm install          # solo playwright
node audit.js        # audit statico: funzioni, id, stato, migrazioni, cataloghi
node logic.js        # 194 asserzioni su date, template, pianificazione, avanzamento, costi
node e2e.js          # 201 test end-to-end in Chromium su un mock di Supabase
node walk.js         # giro completo dell'interfaccia a caccia di errori a runtime
node password.js     # 11 test sul recupero password
node fattura.js      # 87 controlli su FatturaPA privati e PA, validati contro l'XSD ufficiale
```

`e2e.js` copre: login, wizard a 3 passi, generazione della struttura, spunta e
riapertura di un'attività, avanzamento automatico delle fasi, popover di
assegnazione e scadenza, drag & drop Kanban, calcolo dei termini di legge,
Gantt pluriennale, archiviazione con ripristino, eliminazione con conferma e
verifica che non restino record orfani, filtri e raggruppamenti delle pratiche,
invio ed eliminazione di messaggi in chat, anagrafica clienti, costo orario dei
collaboratori con chiusura del periodo precedente, tutte le pagine e l'assenza di
errori in console.
`mock.js` è un Supabase in memoria: i test non toccano il database reale.

### `audit.js` — quello che i test non vedono

I test coprono i comportamenti che qualcuno ha pensato di verificare. `audit.js`
cerca i guasti nel codice che nessun test attraversa: funzioni chiamate e mai
definite, `el('...')` su id inesistenti, gestori agganciati a pulsanti che non
ci sono, chiavi di stato lette e mai scritte, tabelle interrogate dall'app ma
assenti dalle migrazioni, condizioni usate nei template ma non dichiarate,
chiavi duplicate nei cataloghi, codice morto.

Per farlo, dal sorgente vengono prima tolti commenti, stringhe e letterali
regex. Senza quel passaggio ogni parola italiana seguita da una parentesi in un
commento verrebbe scambiata per una chiamata di funzione — e un audit che grida
al lupo cento volte non lo legge più nessuno.

### `walk.js` — il giro dell'interfaccia

Apre ogni pagina, ogni scheda e ogni modale, con i tre ruoli, sia a database
vuoto sia con una commessa per ciascun template, e poi **clicca ogni pulsante di
ogni pagina** passando dalla delega degli eventi come farebbe una persona.
Raccoglie qualunque errore di esecuzione. Non verifica comportamenti: serve a
stanare quello che si rompe solo arrivando in un punto preciso — una pagina che
va in errore quando non c'è niente da mostrare, una scheda che dà per scontati
dati assenti, un pulsante collegato a nulla.

140 passi. I comandi distruttivi sono esclusi apposta: cancellerebbero i dati a
metà giro e il rumore che ne segue nasconderebbe i guasti veri.

### `modello.js` — modello 3D e computo

Una casa inventata disegnata in PDF e una scansione inventata: riconoscimento,
misure, computo, libreria, 3D, foto, esportazioni, due persone sullo stesso
modello, planimetria DOCFA, lavorazioni con cronoprogramma e interferenze, sola lettura. Circa un minuto. Con
`SOLO=parola node e2e.js` si lanciano solo le prove di `e2e.js` che la contengono.

### `mobile.js` — iPad e iPhone

Rifà il giro su **otto schermi** — iPhone SE, iPhone 13, iPhone 14, un Android
grande, iPhone in orizzontale,
iPad mini e iPad Pro in verticale, iPad in orizzontale — toccando col dito, non
cliccando col mouse. Su ognuno verifica che aprendo una commessa la scheda si
apra davvero, che in tutte e sei le sue linguette **niente finisca oltre il
bordo destro**, e che le finestre ci stiano nello schermo.

Su iPad controlla in più che la barra laterale resti dov'è. Su iPhone che
diventi un cassetto, che si arrivi in fondo al menu, che si richiuda da sola
quando scegli dove andare, che ogni voce sia alta almeno 44 punti — la misura
sotto la quale un dito sbaglia bersaglio — e che nessun campo abbia il testo
sotto i 16 punti, perché sotto quella soglia Safari di iOS ingrandisce la pagina
da solo appena tocchi una casella. Controlla anche la **barra in alto** (titolo
su una riga, pulsanti dentro lo schermo) e che gli **avvisi** compaiano in alto
e si chiudano con un tocco, senza coprire i pulsanti delle finestre, e che in
Fatturazione raggruppata la riga del responsabile resti dentro lo schermo
anche scorrendo la tabella di lato. Tocca **ogni voce del menu** laterale (per
l'amministratore, quindi tutte) e verifica che porti alla sua pagina e che il
cassetto si richiuda, anche dopo *Copia di sicurezza* e *Ripristina da copia*.

36 controlli.

---

Sul telefono (fino a 760 px di larghezza) la pagina **Clienti** mostra una
scheda per cliente (nome, indirizzo, P.IVA, SDI/PEC, referente con telefono ed
email toccabili, commesse) al posto della tabella a sette colonne. Il menu
chiuso non proietta più l'ombra sul bordo sinistro delle pagine.

## Fatturazione

Il software di fatturazione sa emettere fatture ma **non sa nulla della commessa**:
non sa che il SAL è chiuso, che la fase autorizzativa è conclusa, che l'acconto
alla firma dell'incarico non è mai stato emesso. È lì che uno studio perde soldi,
non nella compilazione della fattura.

### Le fasi: vista semplice, importare, completare, informare il cliente

Nella scheda **Avanzamento** della commessa ci sono due viste (pulsante in alto,
la scelta resta ricordata sul dispositivo):

- **Semplice** (quella di partenza): una riga per fase con il numero, il nome,
  «3 di 5 attività», lo stato e il pulsante **✓ Completa**. Toccando la fase si
  vedono solo le sue attività, con la casella per spuntarle e la scadenza.
- **Dettagliata**: com'era prima — date, ore stimate ed effettive (si scrivono
  solo qui, non nella scheda ⚙ della fase), pratiche
  collegate, assegnazioni, selezione di più fasi per cambiarne lo stato.

**Completa** chiude la fase e le sue attività ancora aperte (come la selezione
in blocco) e propone subito l'**informativa al cliente**.

**＋ Importa fasi** (anche nella commessa libera, senza fasi): si scelgono le
fasi da uno o più percorsi — opera pubblica, edilizia privata, CILA, strutture,
vincoli, sismica, DL e CSE — e arrivano in fondo con le loro attività. Una fase
già presente con lo stesso nome non si ripete; una diversa con lo stesso nome
interno si aggiunge con il nome del percorso («Avvio e programmazione — Lavori
pubblici…»). Le fasi «a condizione» (es. Direzione lavori) si importano se
scelte. Le attività importate valgono come aggiunte a mano: «Aggiorna percorso»
non le tocca.

**📨 Informa il cliente** (sulle fasi completate, in entrambe le viste): apre
una lettera già scritta — destinatario con indirizzo, oggetto «Completamento
della fase …», testo con la data, le attività svolte e la fase successiva,
firma del responsabile — che si corregge e poi si **scarica in PDF** su carta
intestata dello studio o si manda con **Prepara email** (email del committente,
copia al responsabile, PDF allegato).

### Le fasi per disciplina (migrazione 060)

**Commessa nuova: due sole scelte.** «Lavori pubblici» (percorso completo, con
PFTE ed esecutivo divisi per disciplina e tutte le condizioni accese) oppure
«Commessa libera (basica)», che nasce vuota: poi si usa «＋ Importa fasi» o
«＋ Fase». I vecchi percorsi restano per le commesse che li hanno e per
l'importazione.

**Dividere uno scaglione che c'è già** (061): commessa → Fatturazione → «🧩
Dividi» sullo scaglione (c'è anche nella finestra dello scaglione e in «Ore /
costi esterni»). Si divide voce per voce, oppure per importi o percentuali, a
mano o con le proporzioni del preventivo; il totale non cambia mai. Se non è
partita né la fattura né la proforma (e non viene da un SAL) nascono scaglioni
distinti, con stessa data prevista, competenza e fase. Se il documento è già
uscito resta com'è e si dividono solo i conti dello studio.

**Le discipline**: prestazioni preliminari (accesso atti, indagini, rilievi),
architettonica, strutture, impianti elettrici, antincendio, meccanici (termici e
idrico-sanitari), fognari, acustica, CAM, BIM, controllo di coerenza generale,
direzione lavori e sicurezza, accatastamento (nei lavori pubblici ha la sua
fase, prima di collaudo e agibilità), perizie, stime e consulenze (dai
preventivi; il percorso dei lavori pubblici non le ha). Incarico, firme, enti, titoli, gara e
chiusura non sono di una disciplina: stanno in fondo fra le **fasi generali**,
seguite dal responsabile di commessa. Le fasi nate prima prendono la disciplina dal loro tipo
(`DISC_FASE`): si cambia con ⚙ sulla fase.

**Due ordini**, sia nella vista semplice sia in quella dettagliata: «Per
disciplina» e «In ordine di tempo».

**Chi**: il responsabile di commessa è uno dei soci (chi ha «Socio tecnico» in
Utenti); ogni disciplina ha il suo **responsabile di fase**, scelto dalla sua riga, e con
«👥 Squadra» i collaboratori, dello studio o esterni. Chi ha una disciplina
vede la commessa; le attività non assegnate sono del responsabile di fase o,
se manca, di quello di disciplina.

**Squadra della disciplina o della fase** (066). La squadra della disciplina
vale per tutte le sue fasi («✓ uguale per tutte le fasi»). Con «👥 Squadra»
accanto a una fase si sceglie **Come la disciplina** o **Squadra propria di
questa fase**: responsabile, più collaboratori, esterni, ognuno con mesi,
percentuale o contratto. Il guadagno degli scaglioni di quella fase va alla sua
squadra; mesi e contratti della disciplina valgono per le altre fasi e i due si
sommano (se tutte le fasi hanno una squadra propria, quelli della disciplina non
contano). «⇊ Applica a tutte le fasi» riporta tutte alla squadra della
disciplina, cancellando quelle proprie (solo amministratore, con conferma).
La scheda ⚙ della fase mostra da sola responsabile, squadra e mesi che si
leggono in quella riga («… (dalla disciplina)» se la fase la segue).
Cambiando il responsabile della disciplina lo seguono anche le fasi su cui era
scritto lo stesso nome.

**Costo previsto e costo finale** (067). All'inizio mesi e contratti sono una
previsione: in *Costi - redditività* della commessa «📌 Fissa come costo
previsto» la conserva. Quando la commessa diventa completata si apre da sola la
**Verifica dei costi finali**: una riga per ogni persona, contratto e parcella,
con quanto era previsto e quanto è costato davvero. Confermando, i nuovi valori
prendono il posto dei vecchi e la previsione resta salvata (`commessa_verifiche`).
Con «Più tardi» resta l'avviso nella scheda. Se la commessa la completa un
collaboratore, gli amministratori ricevono una notifica.

**Dove si è guadagnato e dove si è perso**: in cima a *Costi - redditività*
generale, una riga per commessa con guadagno o perdita, ricavo, costo previsto e
costo, costi generali, prima quelle in perdita; filtri per completate/in corso e anno di
competenza. Ricavo = scaglioni; costo = mesi × stipendio, contratti e parcelle
(senza ore stimate), più la quota dei costi generali. Se manca un tempo o un contratto la
commessa sta in «Costi da completare», con scritto che cosa manca, a meno che
non sia già in perdita.

**Costi generali su ogni commessa**: il totale di *Costi generali* di un anno si
divide fra tutte le commesse secondo il loro valore, cioè gli scaglioni con
quell'anno di competenza sul totale degli scaglioni dello studio (una commessa che
vale il 5% si prende il 5%). La quota si vede in *Costi - redditività* della
commessa (con il calcolo, anno per anno), nella verifica finale e nel resoconto, ed
è tolta dal guadagno; costo previsto e finale restano quelli diretti. Se per un
anno non c'è nessun costo generale scritto la quota è zero e compare un avviso. Le
spese fatte per una sola commessa non vanno fra i costi generali.

**Quanto** (solo amministrazione): il **tempo** di ciascuno, chiesto sempre
perché è quello che fa il costo; la **percentuale del lavoro** solo quando c'è
una squadra, e serve solo a dividere il guadagno (da soli è 100%). Per gli
interni il costo è i **mesi** lavorati nel proprio orario (un mese di chi è
part-time si scrive 1: il part-time è già nello stipendio) × lo **stipendio mensile** (Utenti ›
Modifica; se manca, costo orario × ore del giorno × 21); per gli esterni il
costo da contratto. In «Costi - redditività» la tabella «Quanto rende e quanto costa ogni
disciplina» confronta il costo con gli scaglioni di quella disciplina. Se per
una persona sono scritti i mesi, nel costo della commessa sostituiscono le sue
ore, per non contarla due volte.
Sotto, «Chi ci ha lavorato e quanto rende» dice per ogni persona quota di
guadagno, tempo, costo e **resa al mese** (quota ÷ mesi): metà e metà della
stessa disciplina, uno in un mese e l'altro in due, il primo rende il doppio.
Finché in una squadra **mancano le percentuali** se ne usa una **proposta**, sempre
modificabile: **15% al responsabile di commessa** e il resto in parti uguali fra gli
altri, esterni compresi (parti uguali se il responsabile di commessa non è in quella
squadra). Non dipende da mesi, orario o stipendio. L'**orario** (Utenti › Modifica,
100 = tempo pieno, 50 = part-time a metà) serve alla resa al mese. **A lavoro
finito le percentuali sono obbligatorie** e devono fare 100%: si confermano o si
correggono in «Verifica i costi finali», o tutte insieme da Rendimento ›
«Inserisci le percentuali». La commessa si completa lo stesso, ma resta segnata
«Percentuali da inserire» e quella disciplina non entra nel Rendimento. Nella finestra della squadra la percentuale proposta si
legge in grigio nel campo vuoto, e un pulsante aggiunge il responsabile di
commessa se non c'è. Sotto, «Quanto del ricavo della commessa è di ognuno» somma
tutte le discipline.

**Tempo su ogni fase e attività** (064). In Avanzamento › Semplice ogni fase e
ogni sua attività ha il **collaboratore responsabile** (lo sceglie lo staff) e,
per l'amministratore, i **mesi** lavorati; accanto si legge l'anno di
**competenza** dei suoi scaglioni. Il costo è mesi ×
stipendio di quel collaboratore. Se le attività hanno un tempo valgono quelle e
non anche quello della fase; per quella persona e disciplina questi tempi
prendono il posto dei mesi scritti in «Squadra», dove si leggono «dalle fasi».
Chi ha un tempo ma non è nella squadra entra lo stesso nei conti.

**Anno per anno.** In «Costi - redditività» della commessa la prima tabella
divide ricavi, costi e parcelle per anno. L'anno è **sempre e solo quello di
competenza scritto in Fatturazione** (scaglione o sua voce), mai la data della
fattura o quella prevista. I tempi di una fase vanno negli anni dei suoi
scaglioni, i mesi e i contratti scritti nella squadra in quelli della
disciplina, le parcelle in quelli della commessa: se gli anni sono più d'uno, in
proporzione agli importi. Toccando un anno i riquadri sotto mostrano solo
quello. Se a uno scaglione **manca la competenza** compare un avviso (qui, in
Fatturazione, in Avanzamento e in Rendimento) e i suoi importi restano «anno da
indicare».

### Rendimento dei collaboratori

*Amministrazione → Rendimento* (amministratori e commercialista), con i filtri
per collaboratore, anno di competenza e lavori terminati / anche in corso:

- **Ha prodotto**: la sua parte del ricavo (imponibile) delle discipline
  **terminate**, cioè con tutte le fasi completate (o la commessa completata, se
  la disciplina non ha fasi);
- **Costo dei lavori**: tempo indicato × stipendio; **Rendimento** = costo ÷ quota di
  guadagno (scritta o calcolata), in percentuale, solo sui lavori di cui si conosce il
  tempo: più è basso meglio è, sopra 100% il lavoro è costato più di quanto vale. Si
  legge anche in «Costi - redditività», per disciplina e per persona, responsabile di
  commessa ed esterni compresi;
- **Costo totale studio**: gli stipendi mensili del periodo, da «In vigore dal»;
  chi non ha uno stipendio mensile costa solo il lavoro svolto;
- **Differenza**: prodotto − costo totale.

Una scheda per persona elenca ogni commessa e disciplina. In fondo i lavori
terminati **di nessuno**: manca la disciplina dello scaglione o la squadra.

**Opere pubbliche già avviate**: in Avanzamento c'è «Dividi per disciplina».
Sposta le attività nella disciplina giusta con stato, assegnatario e messaggi;
non stacca gli scaglioni e non aggiunge lavoro alle fasi già chiuse.

**Dal preventivo**: ogni voce **deve** avere la sua disciplina, altrimenti il
preventivo (o il modello) non si salva, non si stampa e non diventa commessa.
Il gestionale la propone dalla descrizione («proposta: controlla») e dove non
la capisce la segna in rosso. Un preventivo vecchio con una voce che non si
capisce si apre da solo quando se ne fa una commessa, un addendum, le fasi o
gli scaglioni: scelta la disciplina e salvato, si continua da lì. Anche
l'addendum crea uno scaglione per disciplina. La disciplina non esce sul
documento. **Fasi e fatturazione coincidono**: creando la commessa nasce **una
fase per ogni scaglione** delle modalità di pagamento (art. 5), anche quando la
disciplina è la stessa: tre rate della stessa disciplina sono tre fasi
(«Perizie, stime e consulenze — Acconto alla firma»…). Nella descrizione ci
sono le prestazioni, mai gli importi. Una disciplina con una rata sola, o un
preventivo senza modalità di pagamento leggibili, dà una fase con il nome della
disciplina. Gli scaglioni proposti si agganciano ciascuno alla sua fase. In una commessa già fatta c'è «＋ Fasi
dal preventivo».

**Percentuale di esecuzione** (062): nella finestra ⚙ della fase il
responsabile scrive quanto è fatto (0–100). Vuota, si calcola dalle attività
spuntate; fase completata = 100%. Si vede nella vista semplice («eseguita
40%», con il responsabile della fase o, se manca, della disciplina) e passa da
sola allo **scaglione agganciato**: in Fatturazione «matura con: Strutture ·
resp. … · eseguita 40% (≈ € … maturati)».

**Commesse già avviate: dalla fatturazione alle fasi.** Dove alcune fatture
sono uscite e gli scaglioni non si dividono più, le discipline si scrivono solo
negli scaglioni (o nel riparto dei conti, 061) e poi «🧩 Copia nelle fasi»
(Fatturazione, solo amministrazione; anche «🧩 Copia dalla fatturazione» in
Avanzamento) crea **una fase per ogni scaglione**, anche della stessa
disciplina, con il suo responsabile. Se più scaglioni stavano sulla stessa
fase, il primo la tiene e gli altri ne ricevono una loro, con lo stesso stato e
la stessa percentuale (non proposto se la fase ha attività, che non si spostano).
I nomi tengono quello che distingue gli scaglioni, o il loro numero. Si possono
cambiare nome, disciplina e responsabile, o scegliere una fase che c'è già.
Quelli divisi fra più discipline restano staccati e danno una fase alle
discipline che non ne hanno; quelli già soli sulla loro fase non si toccano. Il responsabile scelto diventa anche responsabile
della disciplina, se non ce n'era uno. Gli scaglioni senza disciplina
prendono quella scelta nella finestra, così il loro importo entra nei conti; in
Avanzamento la fase mostra l'importo dei suoi scaglioni (solo amministrazione).

**Più fasi insieme**: in Avanzamento, anche nella vista semplice, si spuntano le
fasi (o «Seleziona tutte») e si cambia stato, si scrive la percentuale di
esecuzione o, solo l'amministratore, si eliminano.

**Eliminare una fase** (solo amministrazione): ⚙ sulla fase → «🗑 Elimina
fase». Se ne vanno le sue attività con i loro messaggi; le ore registrate, gli
scaglioni e le pratiche restano, staccati dalla fase.

### Scaglioni agganciati alle fasi

Nella scheda **Fatturazione** di ogni commessa definisci gli scaglioni (acconto
alla firma, alla presentazione della pratica, saldo a fine lavori), con importo
fisso o percentuale dell'importo di commessa. Ogni scaglione può essere
**agganciato a una fase**: quando quella fase si chiude, lo scaglione passa
automaticamente a *pronto da emettere*. Il passaggio lo fa un trigger sul
database, quindi vale anche se nessuno ha l'app aperta.

`Genera scaglioni standard` crea in un click il classico 30/40/30 già collegato
alle fasi giuste del template in uso.

La pagina **Da fatturare** raccoglie tutto lo studio: pronte da emettere, in
attesa di maturare, emesse non ancora incassate.

### Scaglione o contratto modificato: fasi nuove (migrazione 069)

Quando l'amministrazione cambia **descrizione, importo, voci o disciplina** di uno
scaglione, lo divide, ne aggiunge uno, o modifica **oggetto, importo, tipo o
stato** di un atto del contratto, il gestionale crea da solo le **fasi nuove**
(per l'atto: quelle dei suoi scaglioni non ancora fatturati). Date, numeri, note e
incassi non rifanno niente.

- La fase nuova riprende stato, date e percentuale di quella di prima, e lo
  scaglione è già agganciato alla nuova.
- La vecchia resta, con l'etichetta «fase vecchia», e si apre la finestra **Fasi
  nuove al posto delle vecchie**: mesi, squadra propria, attività, pratiche, ore e
  note passano alla nuova (si può scegliere un'altra fase) e la vecchia si
  cancella. Togliendo la spunta i dati si perdono, dopo conferma.
- **Decido dopo** lascia tutto com'è: l'avviso resta in Avanzamento. **Tieni le
  vecchie** torna indietro.
- Non si rifanno: le fasi di un percorso (PFTE, esecutivo, deposito…), quelle
  scelte a mano nello scaglione in quel momento, gli scaglioni divisi fra più
  discipline. Una fase nuova ancora vuota si aggiorna, non si raddoppia.

### Titolo della fase e scaglioni agganciati a mano

Con ⚙ sulla fase l'amministrazione cambia il **titolo** e spunta gli **scaglioni
agganciati**. Anche **＋ Fase** permette di sceglierne uno: titolo e disciplina si
propongono da lì. Uno scaglione matura con una fase sola: spuntarlo qui lo toglie
da quella di prima.

I **collaboratori** aggiornano stato, percentuale, date, ore e note. Non creano né
importano fasi e non cambiano titolo, disciplina, responsabile, squadre e
scaglioni; lo impedisce anche il database. Unica eccezione: la commessa che hanno
creato loro, dove le fasi nascono con il percorso.

### Copiare la descrizione dall'incarico

Nello scaglione, accanto a **Descrizione**, il pulsante **📋 Copia dall'incarico**
(c'è quando la commessa ha qualcosa da cui copiare) apre l'elenco di quello che è
già scritto: l'**oggetto del servizio** della commessa, l'oggetto di ogni **atto
del contratto** e, per l'atto nato da un **preventivo**, l'oggetto del preventivo
e le sue **voci A, B, C…** con l'importo (anche dei preventivi della commessa non
ancora entrati nel contratto). Si spunta quello che serve — l'oggetto, una o più
voci, o entrambi — e finisce nella descrizione (se c'era già un testo si sceglie
se sostituirlo o aggiungere in coda). Con **«Aggiungi le voci scelte anche fra i
servizi»** le voci entrano anche fra i servizi dello scaglione, con il loro
importo.

### Duplicare uno scaglione

Nella finestra dello scaglione c'è **⧉ Duplica** (per chi può scrivere). Apre
uno scaglione nuovo della stessa commessa già compilato come l'originale:
descrizione, percentuale o importo, **servizi** (comprese le spese anticipate),
tipologia ISA, anno di competenza, data prevista, note e intestatario.
**Non** si copiano stato, numeri e date di proforma e fattura, incasso,
solleciti, richiesta di fatturazione e fase agganciata: la copia nasce
*da emettere*. Si controlla, si cambia quello che serve e si preme **Salva**;
chiudendo senza salvare non si crea niente.

### Più servizi nella stessa fattura

Una fattura quasi mai copre una prestazione sola: rilievo, pratica edilizia e
deposito sismico finiscono nello stesso documento, e il committente vuole
leggere quanto costa ciascuno — a maggior ragione un ente pubblico, che liquida
per voci.

Nel modulo dello scaglione c'è **Servizi in questa fattura**: `+ Aggiungi
servizio` mette una riga, ognuna con la sua descrizione e il suo importo.

- **Il totale delle righe è l'imponibile della fattura.** Appena c'è almeno un
  servizio, percentuale e importo fisso si disattivano: comandano le righe, e
  non c'è modo di far divergere i due numeri.
- **In fattura elettronica ogni servizio diventa una riga sua** (`DettaglioLinee`
  numerate da 1), con il suo importo. Chi riceve legge l'elenco, non un totale
  da interpretare.
- **La somma la tiene il database**, non solo l'app: l'imponibile dello scaglione
  si riallinea da solo a ogni riga aggiunta, cambiata o tolta. Così la
  situazione economica, la pagina *Da fatturare* e la redditività leggono tutte
  lo stesso numero.
- **Lasciare l'elenco vuoto va benissimo**: la fattura esce a voce unica, con la
  descrizione dello scaglione, esattamente come prima.
- **«Art. 1 OGGETTO DEL SERVIZIO…» si legge con i servizi.** Quando la
  descrizione dello scaglione è la prima riga del preventivo («Art. 1 OGGETTO
  DEL SERVIZIO DA EFFETTUARE SU IMMOBILE SITO IN…»), negli elenchi di
  *Fatturazione*, nella lista debitori, nei report e nei solleciti al suo posto
  compaiono i servizi dello scaglione (senza le lettere A., B. e senza le spese
  anticipate), con «SALDO -» o «ACCONTO -» davanti se la descrizione lo dice.
  Il testo salvato non cambia: resta nella finestra dello scaglione, nella
  scheda della commessa (dove i servizi sono già elencati sotto) e in fattura.

Il gestionale si rifiuta di generare l'XML se un servizio è senza descrizione
(uscirebbe una riga vuota) o se le righe non sommano l'imponibile del documento
— in quel caso lo SdI scarterebbe la fattura, ed è meglio accorgersene prima.

### Quantità nei servizi (migrazione 054)

Ogni servizio dello scaglione ha **Q.tà × Prezzo unitario = Totale**: due
dichiarazioni ENEA da 300 € si scrivono «Q.tà 2 × 300» e la riga vale 600 €. In
fattura elettronica escono `<Quantita>2.00</Quantita>`, `<PrezzoUnitario>300.00`
e `<PrezzoTotale>600.00` (se la quantità non divide il totale in centesimi il
prezzo unitario porta fino a 8 decimali, come ammette lo schema); nel PDF di
proforma e fattura la colonna Q.TÀ riporta la quantità. Copiando le voci dal
preventivo la quantità viene con loro. L'importo salvato della riga resta il
totale, quindi imponibile, ISA e competenza non cambiano; le righe di prima hanno
quantità 1.

## Percorsi privati asciutti, opera pubblica articolata

Per il committente privato la checklist era diventata burocrazia: l'*Edilizia
privata* generava 105 attività in 15 fasi per un lavoro tipico. I percorsi
privati sono stati riscritti accorpando i micro-passaggi in poche attività che
**dicono nel loro testo che cosa comprendono** — la conoscenza resta, la lista
si legge in un colpo d'occhio. Le voci legate alle condizioni (strutture,
impianti, vincoli, pareri…) compaiono solo se la commessa le prevede.

| Percorso | senza condizioni | lavoro tipico* | tutte le condizioni |
|---|---|---|---|
| Ristrutturazione interna — CILA | 39 → **13** | 45 → **18** | 46 → **18** |
| Edilizia privata | 55 → **19** | 105 → **35** | 133 → **55** |
| Incarico strutturale / sismico | 37 → **10** | 44 → **12** | 48 → **14** |
| Pratica su bene vincolato | 24 → **10** | 24 → **10** | 39 → **19** |
| Violazioni alle norme sismiche | 56 → **18** | 59 → **20** | 71 → **32** |
| Opera pubblica | 62 (invariato) | 85 | 96 |
| DL e CSE in appalto pubblico | 34 (invariato) | 49 | 49 |

\* strutture, catasto, energetica, impianti, DL, sicurezza, agibilità.

Restano le regole che contano: stato legittimo prima del progetto, firme del
committente in un'unica seduta all'inizio, pareri vincolanti prima del titolo,
titolo prima del cantiere, catasto e collaudi prima dell'agibilità, e per le
violazioni sismiche il bivio fra tolleranze, parziale e totale difformità.

**Le commesse già create non cambiano.** Per portarne una al percorso nuovo:
*Modifica commessa* → passo 3 → spunta *Rimuovi anche queste voci*: le attività
mai toccate del vecchio percorso se ne vanno e arrivano quelle nuove; quelle già
avviate, chiuse, aggiunte a mano o con una conversazione restano.

## Le pratiche sono attività delle fasi

Non c'è più la sezione *Pratiche & Enti* (né nel menu né nella commessa), e
dopo aver creato una commessa non si apre più la finestra per scegliere le
pratiche. Le pratiche stanno **dentro le fasi**, insieme al resto del lavoro.

- **Creando la commessa** ogni pratica che il percorso e le condizioni
  richiedono diventa un'**attività della fase in cui si fa**, marcata come
  pietra miliare, con ente, riferimento normativo e termini («Termine
  indicativo: 60 giorni», «Efficace al protocollo»). Le pratiche telematiche
  sono segnate *piattaforma*.
- **La fase giusta**: ogni pratica ha il suo momento nel procedimento —
  ricerche iniziali, pareri degli enti, titolo edilizio, pratica sismica,
  energetica, cantiere, chiusura — e finisce nella fase del percorso che
  corrisponde (nel privato: *Pareri*, *Strutture*, *Presentazione*, *Avvio
  lavori*, *Chiusura*…). Se il percorso non ha quella fase, quella che nella
  sequenza sta allo stesso punto.
- **Niente doppioni**: se il percorso ha già un'attività equivalente — stesso
  articolo della stessa legge (l'art. 93 DPR 380/2001 è coperto da «artt. 93 e
  65 DPR 380/2001») o stesso nome — la pratica non si aggiunge.
- **La procura speciale** di ogni pratica telematica (art. 1392 c.c.) nasce
  nella fase delle firme della commessa.
- **Il riepilogo** prima di salvare dice quante sono e quali.

Le pratiche aperte prima di questo cambio sono state riportate nelle loro
commesse: quasi tutte avevano già l'attività equivalente; le due che mancavano
(una comunicazione di fine lavori strutturali e un APE) sono state aggiunte
come attività. La tabella `commessa_pratiche` resta nel database per lo
storico, ma l'app non la carica più; il catalogo delle pratiche resta e
continua a decidere quali pratiche entrano nelle fasi.

## Il cliente è uno solo, dappertutto

**Come si scrive il nome.** Sotto il campo del nome (preventivo, scheda
Clienti, nuova commessa) c'è la regola: **persona fisica: prima il COGNOME,
poi il NOME** (es. CLEMENTONI STEFANO); **società, condominio o ente**: la
denominazione completa con la forma societaria (VENTINOVE SRL, CONDOMINIO VIA
ROMA 12, COMUNE DI JESI). Se comunque qualcuno scrive il nome al contrario,
nel preventivo il cliente esistente viene riconosciuto lo stesso (VIVIANA
ZOPPI = ZOPPI VIVIANA) e non se ne crea un secondo.

I dati del committente (denominazione, P.IVA, C.F., SDI, PEC, indirizzo,
**referente amministrativo e operativo**) si modificano in un posto e arrivano
ovunque: da *Clienti* a tutte le commesse del cliente e ai suoi preventivi in
bozza, da *Modifica commessa* all'anagrafica e alle altre commesse dello stesso
cliente. I dati del cantiere (comune e indirizzo dell'immobile) non c'entrano.

**La regola, uguale nei due sensi**

- un dato **cambiato** in quel salvataggio vince, anche se lo si è svuotato
  apposta;
- per il resto **un dato scritto vince su uno vuoto**: una scheda senza
  referente non cancella il referente scritto nella commessa, anzi lo prende e
  lo passa alle altre commesse;
- le commesse con **lo stesso nome** del cliente ma non collegate (create
  prima dell'anagrafica, o con maiuscole e spazi diversi) si collegano;
- i preventivi già inviati, accettati o rifiutati non cambiano.

**Per i dati che c'erano già**: in *Clienti* il pulsante **⇄ Allinea con le
commesse** collega e allinea tutto in una volta, senza cancellare niente, e
dice quante commesse e schede ha sistemato. Nella scheda *Anagrafica* di ogni
commessa si vede se è collegata alla scheda cliente; se non lo è, **Collega e
allinea** lo fa per quella.

**Nuova commessa: prima la scheda del committente.** Il primo passo del
modulo comincia con la scheda completa del cliente, con gli stessi campi di
*Clienti* e nello stesso ordine: denominazione, tipo (società/ente o persona
fisica), P.IVA, C.F., SDI, PEC, indirizzo, i due referenti, le note e la
casella *ente pubblico*. Poi vengono nome e codice della commessa, l'immobile,
importi e date. Scegliendo un cliente già in anagrafica si compila tutto da
solo; se è nuovo, al salvataggio entra in anagrafica già completo (tipo e note
compresi, che stanno solo nella scheda e non nella commessa).

**Dal preventivo alla commessa, e ritorno.**

- In *Preventivi* (riga o editor) **➜ Crea commessa** apre il modulo già
  compilato. Il **codice** è il primo libero dell'anno e il **nome** segue la
  regola dello studio `CODICE_CLIENTE_SINTESI`, in maiuscolo: per esempio
  `2026_45_VENTINOVE SRL_RESCALDINA - VERIFICA PARETE`. La sintesi è il comune
  dell'immobile (letto da «Via … 3 a Osimo», «Via …, 62019 Recanati (MC)»,
  «Via … - 20027 - Rescaldina (MI)») e il tipo di lavoro (il titolo del
  preventivo se personalizzato, altrimenti il nome del modello); si ritocca a
  mano. Cambiando il codice, il nome lo segue. Indirizzo e comune
  dell'immobile vanno nei rispettivi campi. Inoltre: committente dalla sua scheda (creata al volo se manca), importo
  = somma delle prestazioni senza cassa e IVA, descrizione con le voci del
  preventivo, percorso proposto dal modello
  (strutture, sanatoria → violazioni sismiche, architettonico → edilizia
  privata). Salvata la commessa, il preventivo risulta **accettato e
  collegato**: al posto del pulsante compare **📁 Commessa**, che la apre.
- Nella scheda *Anagrafica* della commessa il riquadro **Preventivi** elenca
  quelli collegati e **+ Preventivo per questo committente** ne apre uno nuovo
  già intestato, con l'immobile della commessa.

**Il preventivo entra nel contratto** (migrazione 038).

- Creando la commessa da un preventivo, nella sezione *Fatturazione →
  Contratto e integrazioni* nasce già l'**incarico originario**: oggetto
  (tipo di preventivo e immobile), importo delle prestazioni, data,
  riferimento «Preventivo n. … del …» e, nelle note, le voci A, B, C… con il
  loro importo.
- **Commessa già creata**: dal preventivo, **➕ A commessa esistente** (riga
  o editor). Si sceglie la commessa — sono proposte per prime quelle dello
  stesso committente — e la finestra dice che cosa succede prima di
  confermare. **La discriminante è il contratto, non la commessa**:
  - se nel contratto della commessa **non c'è ancora nessun atto** (qualcuno
    ha creato la commessa senza inserire il contratto), il preventivo diventa
    il **contratto originario** (incarico n. 1), e l'importo della commessa
    diventa il suo, anche se prima ce n'era uno scritto a mano;
  - se il contratto **c'è già**, il preventivo diventa un **addendum**
    (integrazione n. …) e l'importo della commessa si somma. Per l'addendum
    è proposto anche lo scaglione di fatturazione.
- Un preventivo fatto dalla commessa, o già collegato a una commessa senza
  atto, mostra **➕ Al contratto**: un clic e conferma.
- Ogni atto ricorda il preventivo da cui nasce: lo stesso preventivo non si
  inserisce due volte, e il pulsante sparisce una volta inserito.

### Il nome corretto in Clienti arriva ovunque, anche al nome della commessa

Correggendo nome e cognome (o qualunque altro dato) nella scheda in *Clienti*
la modifica arriva a:

- tutte le **commesse** del cliente: dati del committente e, se il nome della
  commessa contiene quello del cliente («2026_21_MAURIZZIO BERTAZZO_VNS»),
  anche il **nome della commessa**;
- quindi alla **Fatturazione** (elenchi, ricerca, proforma e fatture che si
  generano da qui in poi) e ai **Progetti**;
- ai **preventivi** in bozza (tutti i dati) e a quelli già inviati o accettati
  (solo il nome: il resto resta quello del documento mandato).

Lo fa il database (migrazione [`sql/041_cliente_propaga.sql`](sql/041_cliente_propaga.sql)),
non il browser di chi salva: prima un collaboratore che correggeva la scheda
aggiornava solo le commesse che segue, e le altre restavano con il dato
vecchio senza avviso. Si copiano solo i campi **cambiati**: un dato scritto
nella commessa e assente nella scheda non viene cancellato. Le fatture già
emesse non cambiano: sono documenti già inviati allo SdI.

## Firme del cliente: niente sezione a parte

Non c'è più la voce *Firme cliente* nel menu. L'incarico si firma con il
**preventivo accettato**, che diventa commessa e contratto dalla sezione
*Preventivi*; quello che resta da far firmare — le **procure speciali** (una
per ogni pratica telematica, art. 1392 c.c.), i documenti degli aventi titolo,
gli assensi — sono **attività della fase «Firme del cliente»** della commessa,
dove si spuntano come tutte le altre e compaiono nello scadenzario.

La firma del cliente non si «acquisisce» per riusarla: un'immagine della firma
apposta dallo studio non è una firma del cliente, nemmeno con la sua
autorizzazione. Le strade valide sono la procura speciale firmata a mano (o
digitalmente) e la firma elettronica avanzata o remota del cliente.

## Note e schede da stampare

**Note.** Ci sono in quattro posti:

- nella **scheda cliente** (*Clienti*), sezione *Note*;
- nella **commessa**, scheda *Anagrafica*: riquadro *Note della commessa*;
- nella **parte dei contratti** (scheda *Fatturazione*, sotto *Contratto e
  integrazioni*): riquadro *Note sui contratti*;
- in **ogni singolo atto** (incarico, integrazione): campo *Note* della sua
  finestra, e la nota si legge nella riga dell'atto.

Il pulsante **+ Nota con la data di oggi** mette in cima una riga con data e
nome di chi scrive: le note più recenti si leggono per prime. Le note della
commessa e dei contratti si scrivono in una finestra e non direttamente nella
pagina, perché l'aggiornamento automatico di ogni minuto ridisegna la pagina e
cancellerebbe quello che si sta scrivendo. Le due note della commessa
richiedono la **migrazione 034** (poi la 018); senza, il gestionale dice che
cosa manca.

**Schede da stampare.** Dalla scheda cliente (**🖨️ Stampa / PDF**) e dalla
commessa (**🖨️ Scheda**, in alto) si sceglie **Stampa su carta** (la finestra
di stampa del sistema, da cui si può anche salvare in PDF) oppure **Scarica
PDF**. Il contenuto è lo stesso nei due casi.

- *Scheda cliente*: dati anagrafici e fiscali, referenti, **note**, commesse
  e preventivi del cliente. Si stampa quello che c'è nel modulo, anche prima
  di salvarlo.
- *Scheda commessa*: **solo** dati generali, **stato di avanzamento
  generale** (percentuale complessiva e fase per fase), **contratti** (con le
  note degli atti e le note sui contratti) e **fatturazione** (scaglioni,
  fatture emesse, fatturato, incassato, ancora da fatturare). Non escono le
  attività una per una, le ore, i costi né le note generali della commessa.

## Controllo: il contratto è tutto in fatturazione?

L'importo della commessa (scritto a mano o somma degli atti del contratto)
deve trovarsi **per intero negli scaglioni di fatturazione**, e a commessa
completata dev'essere **tutto fatturato**. Prima una commessa senza lo
scaglione di saldo non compariva da nessuna parte: il saldo restava da
fatturare senza che nessuno lo vedesse.

In *Da fatturare*:
- l'indicatore **Senza saldo in fatturazione** dice quante commesse hanno una
  parte di contratto fuori da ogni scaglione, e quanto vale;
- il riquadro rosso **Contratto e fatturazione non tornano** elenca le
  commesse con contratto, importo negli scaglioni, fatturato, ancora da
  fatturare e il problema: *manca il saldo* (o *nessuno scaglione*), *gli
  scaglioni superano il contratto*, *commessa completata ancora da fatturare*;
- fra quelli che **matureranno più avanti** compaiono in rosso anche i saldi
  mancanti, «Saldo finale mancante» o «Nessuno scaglione», con l'importo
  scoperto.

**+ Saldo** crea con un clic lo scaglione di saldo per l'importo che manca
(già *pronto da emettere* se la commessa è completata). La descrizione è
**`SALDO - ` seguito dalla dicitura del lavoro**, presa dall'ultima fattura o
scaglione già scritto (la frase che il committente conosce) oppure, se non ce
ne sono, dall'oggetto del contratto. Dalle descrizioni copiate si tolgono le
diciture di rata — «1^ ACCONTO per», «2°ACCONTO», «…_SALDO», «Integrazione n.
2 —» — così non esce un «SALDO - 1^ ACCONTO…». Se non c'è niente di utile
resta «SALDO». La descrizione si vede prima di confermare e si corregge poi
dallo scaglione. Lo stesso avviso, con lo
stesso pulsante, compare in testa alla scheda *Fatturazione* della commessa.
Le commesse archiviate non si controllano.

## Report incassi e pagamenti («lista debitori»)

In *Fatturazione* (solo per chi tiene l'amministrazione) due pulsanti, su
carta o in PDF:

- **🖨️ Lista debitori**: breve, solo il **dare e avere** — riepilogo (saldo
  del conto, totale da incassare, totale da saldare, posizioni in mora, saldo
  finale), fatture emesse non incassate, proforme in attesa e «Da saldare».
- **🖨️ Report completo**: tutto quello descritto qui sotto, con anche
  fatturato, incassato e competenza dell'anno.

Il report completo è lo stesso foglio che lo studio teneva a mano:

- **Riepilogo**: saldo del conto, totale da incassare (fatture + proforme),
  totale da saldare e, se il saldo è indicato, *saldo + da incassare − da
  saldare*. Il saldo del conto il gestionale non lo conosce: si scrive al
  momento della stampa e resta ricordato su quel dispositivo (si può lasciare
  vuoto).
- **Lista debitori**: fatture **emesse e non ancora incassate**, con anno, numero,
  intestatario e quanto il committente deve versare (imponibile, cassa, IVA,
  spese anticipate, meno l'eventuale ritenuta; per gli enti in scissione dei
  pagamenti senza l'IVA, che l'ente versa all'erario). Conta l'importo
  intero finché la fattura non è segnata *incassata*.
- Per ogni fattura e proforma la **data di emissione** e le colonne **Imponibile** (il netto), **Cassa
  4%**, **IVA** — oppure *split payment* quando la versa l'ente —, **Spese
  art. 15** (solo se ce ne sono) e **Lordo**, cioè quello che il committente
  deve versare allo studio; in fondo il totale di ogni colonna. Il report si
  stampa con il foglio in orizzontale.
- **Proforme** mandate e non ancora pagate (scaglioni con proforma ancora da
  fatturare), con lo stesso importo del PDF della proforma: comprese le spese
  anticipate non ancora fatturate della commessa, contate una volta sola.
- **Da saldare**: le parcelle degli esterni non pagate e i **costi generali
  dell'anno solare della lista** (quello della data in cui la si genera) non
  ancora pagati a quella data, comprese le rate annuali di software,
  assicurazioni e abbonamenti, in ordine di **scadenza** («SCADE 31/03/2026»).
  L'anno di un costo è quello della scadenza, se c'è, altrimenti quello di
  competenza: restano fuori le rate già preparate per l'anno dopo e i costi
  degli anni passati. Nel foglio questa tabella viene **subito dopo le
  proforme**; sotto restano il fatturato per anno e le tabelle di competenza.

**Segnare l'incasso.** Sulle fatture emesse c'è il pulsante **✓ Incassata**
(o, nella finestra dello scaglione, lo stato *Incassata*): si compilano da
soli la **data di oggi** e l'**importo da incassare** (con la scissione dei
pagamenti senza l'IVA). Si possono cambiare; se l'importo è diverso da quello
atteso il gestionale chiede il **motivo** (abbuono, trattenuta, pagamento
parziale…), che resta scritto sullo scaglione (migrazione
[`sql/044_motivo_incasso.sql`](sql/044_motivo_incasso.sql)).

**I numeri dell'anno solare** (quello della data di stampa), nel riepilogo:

- **Fatturato fino a oggi**: fatture emesse o incassate con data nell'anno,
  imponibile e lordo;
- **Incassato**: fatture incassate con data d'incasso nell'anno (per quelle in
  cui la data d'incasso non è stata segnata vale l'anno della fattura, e il
  report dice quante sono: conviene compilarla);
- la **competenza dell'anno, ragionata come l'ISA**: un riquadro con i totali
  e poi un **sotto-elenco per stato**, ciascuno con il suo totale:
  1. **incassate**;
  2. **fatture emesse** non ancora incassate;
  3. **proforme emesse** non ancora pagate;
  4. **previste** da emettere entro il 31/12;
  5. **previste** dall'anno dopo (data prevista oltre l'anno);
  6. **previste senza data** (da inserire).

  Dentro ogni elenco l'ordine è per data. Il **lordo** (anche nel fatturato
  per anno) per gli enti in **split payment** è senza IVA, come nella lista
  dei debitori: l'IVA la versa l'ente all'erario.

**La previsione si indica sullo scaglione**: nel campo *Data prevista* la data
concordata con il cliente o, se si sa solo l'anno, un clic su *Entro fine
2026* / *Nel 2027* / *Nel 2028* (mette il 31/12 di quell'anno). In
*Fatturazione* quello che maturerà è diviso in **entro il 31/12**, **dal
prossimo anno** e **❓ senza data prevista — da inserire**; dove la data
manca la colonna dice *da inserire*.

La colonna *Solleciti* riporta i solleciti segnati nel gestionale (vedi
sotto); nel riepilogo compaiono anche le posizioni **in mora con
l'avvocato**.

### Solleciti e messa in mora

Su una fattura **emessa e non pagata**, o su una **proforma mandata e non
saldata**, il pulsante 🔔 (in *Da fatturare* e nella scheda *Fatturazione*
della commessa, solo per chi tiene l'amministrazione) apre la finestra dei
solleciti:

1. **1° sollecito** — la data (pulsante *Oggi*);
2. **2° sollecito** — si sblocca dopo il primo;
3. **messa in mora con l'avvocato** — il terzo passo, si sblocca dopo il
   secondo e chiede il nome dell'avvocato.

Le date devono andare in ordine; nelle note si scrive come si è sollecitato e
che cosa ha risposto il cliente. Nella riga compare lo stato (🔔 1° … 2° …,
⚖️ MORA in rosso), in *Da fatturare* il riquadro **In mora con l'avvocato**
con quante posizioni e quanto vale, e tutto esce nel report. Quando la
fattura viene incassata la storia dei solleciti resta registrata. Serve la
**migrazione 035** (poi la 018).

**Scrivere il sollecito.** Nella finestra dei solleciti, **✉️ Scrivi il
sollecito** prepara l'email:

- **A**: l'email del committente (referente amministrativo, altrimenti la
  PEC); **Cc**: il responsabile della commessa;
- **oggetto**: `codice commessa_NOME CLIENTE_Sollecito Pagamento` (es.
  `2026_33_VIVIANA ZOPPI_Sollecito Pagamento`);
- **testo**: quello dell'amministrazione («La informiamo che da un nostro
  controllo risulta ancora non saldata la Parcella in allegato e già inviata
  con mail del …»), con la data della proforma o della fattura; per una
  fattura emessa dice «la Fattura n. …» e «le modalità indicate nella
  fattura». Tutto si può correggere prima di inviare;
- **allegato**: la proforma in PDF, oppure la **copia di cortesia** della
  fattura (l'originale resta l'XML passato dallo SdI).

Si invia come per i preventivi (bozza con allegato, condividi, solo testo).
La casella *Segna come 1° (o 2°) sollecito* registra da sola la data di oggi.

## Il commercialista: vede tutto, non modifica niente (migrazione 039)

Fra gli utenti c'è il ruolo **Commercialista**: vede quello che vede
l'amministrazione — tutte le commesse, contratti, fatturazione e *Da
fatturare* (con il report incassi), preventivi, costi generali, redditività
compreso il costo orario delle persone — ma **non può modificare niente**.

**Come si dà l'accesso.** Il commercialista si registra dalla pagina di
accesso del gestionale (oppure lo si invita da Supabase → Authentication →
Users); nasce *Viewer*. Un amministratore apre *Utenti*, clicca il suo nome e
sceglie il ruolo **Commercialista**. Per toglierlo basta disattivarlo o
riportarlo a Viewer.

Tecnicamente è un *viewer* con la visibilità su tutte le commesse. La sola
lettura non dipende dai pulsanti nascosti nell'app ma dal database: ogni
scrittura richiede di essere amministratore o collaboratore. La 039 ha chiuso
le quattro tabelle (costi generali, preventivi, modelli di preventivo,
catalogo pratiche) dove bastava «vede tutte le commesse» anche per scrivere.
La pagina *Utenti* resta solo agli amministratori.

## Sicurezza delle viste (migrazione 036)

Il 21/10/2026, controllando il database in uso, è emerso che sette viste
create dalle prime migrazioni (`v_clienti_riepilogo`, `v_contatti_commessa`,
`v_da_fatturare`, `v_fatturato_commessa`, `v_avanzamento_commesse`,
`v_firme_cliente`, `v_pratiche_chat`) giravano con i permessi di chi le aveva
create: per loro le regole di accesso non valevano, e si potevano leggere
**anche senza login** con la chiave pubblica che sta in `index.html`. Le
tabelle erano protette, le viste sopra di esse no.

La **036** (già applicata al database) le fa leggere con i permessi di chi
interroga e toglie ai visitatori senza login la lettura delle viste e
l'esecuzione delle funzioni. Le migrazioni 001–008 sono state corrette allo
stesso modo, e il controllo automatico (`test/audit.js`) ora rifiuta qualunque
vista senza `security_invoker = true`. Se una migrazione futura aggiunge
funzioni, rieseguire la 036 le richiude ai visitatori anonimi.

**Migrazione 037 (applicata anch'essa).** Le funzioni che decidono chi vede
che cosa (`is_admin`, `is_staff`, `vede_tutte_commesse`, `commesse_visibili`,
`vede_commessa`, `current_role_scs`) stanno ora nello schema **`private`**,
che l'API di Supabase non pubblica: le regole di accesso le usano come prima,
ma nessuno le può chiamare da fuori. Le funzioni dei trigger e i ricalcoli non
li esegue più nessuno direttamente (i trigger scattano comunque).
`assegna_progressivo`, l'unica che l'app chiama, gira ora con i permessi di
chi la chiama e numera solo le fatture che quella persona può già modificare.
Tutte le funzioni hanno lo schema di ricerca fissato. Le migrazioni precedenti
sono state aggiornate (`private.is_admin()` e così via): **dalla 037 in poi
una migrazione nuova deve usare `private.` per queste funzioni.**

## Moduli PDF dei Comuni e raccolta dati (migrazione 056)

Nella commessa, scheda **Anagrafica**, il riquadro **«Soggetti coinvolti e moduli»**:

- **Compila modulo PDF**: si sceglie il modulo del Comune (un PDF con i campi da
  compilare). L'app legge i campi e propone per ciascuno il dato giusto,
  riconoscendolo dal nome («codice fiscale richiedente», «foglio», «PEC
  tecnico», «impresa esecutrice»…): committente, immobile e catasto, commessa,
  studio, dati ricevuti da cliente e impresa. I campi con nomi senza senso
  («Testo1») si abbinano a mano; il pulsante 📍 mostra dove stanno nel modulo.
  Si può anche scrivere un testo fisso. «Compila e scarica» dà il PDF riempito,
  ancora modificabile. Tutto avviene nel browser (pdf-lib, pdf.js): niente
  servizi esterni, niente costi, il modulo non si salva da nessuna parte. Gli
  abbinamenti si ricordano (`moduli_pdf`): lo stesso modulo, la volta dopo, è
  già pronto. I PDF «piatti» (senza campi) e i moduli solo XFA non si possono
  compilare così.
- **Link per raccolta dati**: un link per il **cliente** e uno per
  l'**impresa**, da mandare con WhatsApp o email. Apre `raccolta-dati.html`
  (pubblicata accanto al gestionale) con i dati già noti scritti; chi compila
  preme «Invia allo studio» e rimanda un file. I dati viaggiano nel link dopo
  il `#`, che non arriva a nessun server, e la pagina non ha accesso al
  database. Se il link arriva tagliato (alcune app di posta spezzano i link
  lunghi; nella mail il link va fra `< >` per evitarlo) la pagina lo dice e
  fa compilare lo stesso, a mano.
- **Carica dati ricevuti**: si carica quel file; tutti i dati entrano nella
  commessa (`dati_scia`, mostrati nel riquadro) e si sceglie quali portare
  anche nella scheda del cliente e nella commessa (spuntati quelli che
  mancavano; quelli diversi li decidi tu).

### Soggetti coinvolti (più committenti, imprese e tecnici)

Nello stesso riquadro ci sono tre elenchi: **committenti / titolari**,
**imprese** e **tecnici** (in `projects.dati_scia`: `committenti`, `imprese`,
`tecnici`, ognuno con il suo `id`; nessuna migrazione). Si aggiungono a mano
(«＋ Aggiungi a mano», se la ditta non manda il modulo), con il link di raccolta («per un altro committente», «per
un'altra impresa») o caricando il file ricevuto: lo stesso codice fiscale (o
partita IVA) aggiorna il soggetto che c'è già, altrimenti se ne aggiunge uno
nuovo; la scelta si può cambiare. Solo il **primo committente** aggiorna la
scheda del cliente e la commessa. Se non c'è ancora nessun committente vale il
cliente della commessa. Il **primo** di ogni elenco (si riordina con ↑) è
quello che i moduli PDF usano come committente, impresa, tecnico. Per un
tecnico si possono riprendere quelli già scritti in altre commesse o le
persone dello studio. Il cestino 🗑 accanto a ogni soggetto lo cancella (dati
sbagliati): poi si ricarica il file o si riscrive a mano. I dati scritti prima di questa versione (un solo
committente e una sola impresa) diventano il primo dell'elenco.

### Moduli ufficiali della Regione Marche (CILA, SCIA, permesso di costruire)

I moduli edilizi della Regione Marche sono PDF «piatti» (stampe, senza campi
da compilare): «Compila modulo PDF» non li può riempire. Per questi il
gestionale tiene nella cartella `moduli/` il **PDF ufficiale** e la sua
**mappa** (`moduli/<nome>.json`): dove sta ogni riga da riempire, ogni gruppo
di caselle `|__|__|` e ogni casella da spuntare. Compilare vuol dire scrivere
i dati **sopra il modulo originale** (pdf-lib), che resta identico pagina per
pagina; in fondo si aggiunge l'allegato **«Soggetti coinvolti»** con tutti i
titolari, i tecnici (progettista, direttore dei lavori, strutturista, altri) e
le imprese (con i dati per il DURC).

I pulsanti blu nel riquadro dei soggetti coinvolti:

| Pulsante | Modulo | PDF | Scelte in |
|---|---|---|---|
| CILA | Allegato A | `moduli/marche_cila.pdf` | `dati_scia.cila` |
| SCIA | Allegato B | `moduli/marche_scia.pdf` | `dati_scia.scia` |
| SCIA alternativa | Allegato C (alternativa al permesso di costruire) | `moduli/marche_scia_alternativa.pdf` | `dati_scia.scia_alt` |
| Permesso di costruire | Allegato D | `moduli/marche_pdc.pdf` | `dati_scia.pdc` |
| SCIA ricostruzione | Allegato E (sisma) | `moduli/marche_scia_ricostruzione.pdf` | `dati_scia.scia_ric` |
| PdC ricostruzione | Allegato F (sisma) | `moduli/marche_pdc_ricostruzione.pdf` | `dati_scia.pdc_ric` |

In tutti: titolare (e ditta, se è una società; nel permesso di costruire
cognome e nome su due righe), procuratore, «ha titolo in quanto», immobile con
i dati catastali, progettista, note, luogo e data vengono dalla commessa e dai
soggetti coinvolti.

**Soggetti dentro la finestra del modulo**: committenti, tecnici e imprese
compaiono nella finestra di ogni modulo (CILA, SCIA, PdC, Genio Civile) con
«Modifica» e «＋ Aggiungi a mano», come nell'anagrafica della commessa (sono gli
stessi dati, `dati_scia`): non serve chiudere il modulo per correggerli. La
finestra del soggetto si apre sopra quella del modulo (`openM` mette l'ultima
finestra aperta sopra le altre).

**Il cliente e il committente ricevuto**: se la commessa non ha ancora titolari
e arriva il file di una persona diversa dal cliente della commessa, al
caricamento si sceglie: due titolari con intestatario il nuovo (predefinito),
due titolari con intestatario il cliente, oppure solo il nuovo (il cliente
resta solo chi paga la fattura; la sua scheda non si tocca). Se il cliente non
è fra i titolari, nell'elenco c'è «＋ Aggiungi anche … (cliente della
commessa) come titolare»; poi si sceglie l'intestatario e si cancella chi non
serve.

Anche **«Compila modulo PDF»** (per i moduli caricati a mano) prende il
«Committente» dall'intestatario dei soggetti coinvolti, che può essere diverso
dal cliente che paga la fattura (`contestoModulo(pid, true)`); se la commessa
non ha soggetti, dal cliente.

**Chi va nel modulo**: con più committenti la scelta «Intestatario del
modulo» (e per le imprese «Impresa principale») mette quel soggetto in testa
all'elenco: è lui che va nel modulo, gli altri finiscono nell'allegato
«Soggetti coinvolti». Anche caricando un file ricevuto di un soggetto in più
si sceglie se è l'intestatario o un «altro soggetto». Per i tecnici gli
**Incarichi** (`dati_scia.incarichi`: progettista, direttore dei lavori,
progettista strutturale, coordinatore per la sicurezza, collaudatore) dicono chi
fa cosa, anche più incarichi alla stessa persona; un incarico non scelto lì
viene dal «Ruolo» scritto nella scheda del tecnico (`tecnicoPer`,
`ruoliTecnico`). Valgono per tutti i moduli della commessa e per l'allegato.

**Elenco dati da copiare a mano** (pulsante in fondo alla finestra del modulo): tutti i dati
della pratica in chiaro (titolari, scelte e voci del modulo, tecnici,
imprese), sezione per sezione, ognuno con il suo pulsante 📋, più «Copia
tutto». Servono per i portali da compilare a mano; il PDF compilato si scarica
sempre con «Scarica il PDF compilato», senza caricare nessun modulo.

**Dati ricevuti** (raccolta dati del committente e dell'impresa): se la
commessa ne ha, in cima alla finestra di ogni modulo (CILA, SCIA, PdC, Genio
Civile) c'è **«Compila con i dati ricevuti»** (`datiRicevutiModulo`): porta nel
modulo il titolo sull'immobile (con la quota, se non è intera), comune,
indirizzo e numero civico, foglio, mappale, sub, la destinazione d'uso dalla
categoria catastale (A → residenziale, A/10 → direzionale, C/1 → commerciale…)
e, nella CILA, h) e i) secondo che ci sia un'impresa; nel Genio Civile comune,
indirizzo, foglio, particelle e l'appaltatore. Sovrascrive solo questi dati;
le altre scelte restano. La prima volta che si apre un modulo (nessuna scelta
salvata) i dati ricevuti entrano da soli.

- **CILA**: la finestra delle scelte è scritta a mano (quadri a–i, tipologia
  e descrizione delle opere, tolleranze 1BIS, strumenti urbanistici, 2BIS,
  note, allegati); le caselle del quadro riepilogativo si spuntano da sole
  secondo le scelte.
- **Gli altri cinque** hanno centinaia di voci ciascuno: la finestra si
  costruisce **da sola dalle voci del modulo**, quadro per quadro (a), b), …,
  1), 1BIS), …, 27) e i quadri «Documentazione allegata»), con il codice e il
  testo di ogni voce come nel modulo. Si spuntano le voci che valgono; gli
  spazi dentro il testo (numeri, date, importi, «consistono in…») si aprono
  quando la voce è spuntata, e le voci «figlie» (es. 1TER.2.1) compaiono solo
  con la voce madre spuntata. Le date a caselle `|__|` si scelgono dal
  calendario. Prima di scaricare avvisa se una voce spuntata ha la data vuota.
  Già spuntati all'apertura: il tipo di pratica (la prima voce in testa al
  modulo), a.1 «titolarità esclusiva» se c'è, e la descrizione delle opere
  (dall'oggetto della commessa). Nel permesso di costruire le pagine della
  sezione «Soggetti coinvolti» interna al modulo restano vuote: i soggetti
  vanno nell'allegato aggiunto in fondo.

**Le mappe** si fanno con `strumenti/mappa_modulo.py`: legge le parole del PDF
(pdftotext), trova le caselle (quelle scritte come carattere e quelle disegnate,
dall'immagine della pagina) e le linee delle tabelle (pdfplumber). Ogni modulo
ha la sua «ricetta» in `strumenti/<nome>_ricetta.py` con i dati della commessa
(T = testo dopo una parola, C = caselle `|__|`, S = casella da spuntare,
R = testo lungo su più righe, D = data e luogo); `voci_automatiche()` in fondo
alla ricetta trova da sola tutte le altre caselle con il loro codice, il testo e
gli spazi da riempire, e le scrive nella mappa (`voci`). Per rifare una mappa:
`python3 strumenti/mappa_modulo.py moduli/<nome>.pdf strumenti/<nome>_ricetta.py`.

**Un modulo nuovo**: il PDF ufficiale in `moduli/`, la ricetta (si parte da
quella di un modulo simile, cambiando le righe: `pdftotext -bbox` dà le
posizioni), la mappa, e una riga in `MODULI_REGIONE` con `auto: true`. I test
«la mappa del modulo ha tutti i punti» controllano che ogni dato della commessa
abbia il suo posto nel modulo.

### Moduli Word del Genio Civile (deposito sismico)

Il pulsante **Genio Civile** nel riquadro dei soggetti coinvolti compila i
moduli Word della Regione Marche per il deposito sismico. Sono documenti
protetti con i campi da compilare: il gestionale apre il `.docx` originale
(`moduli/gc_*.docx`), scrive i dati **dentro i campi**, nell'ordine in cui
stanno nel documento, e scarica il `.docx` compilato; tutto il resto, compresa
la protezione, non cambia. Lo studio lo apre in Word, lo controlla, lo salva in
PDF e lo firma.

| Modulo | File | Chi |
|---|---|---|
| Procura del committente | `gc_procura_committente.docx` | una per ogni committente (persona «in proprio», o società con il firmatario) e il procuratore |
| Procura dell'appaltatore | `gc_procura_appaltatore.docx` | l'impresa scelta, il suo legale rappresentante e il procuratore |
| Asseverazione | `gc_asseverazione.docx` | il progettista strutturale, con D.M., classe d'uso, VN, rilevanza, tipo di intervento, ag, sistema costruttivo e lavori |
| Dichiarazione marche da bollo | `gc_marche_bollo.docx` | il procuratore o il committente; marche da bollo o esenzione (ente pubblico, altro) |
| Dichiarazione del collaudatore | `gc_collaudatore.docx` | il tecnico con ruolo «Collaudatore» |

In tutti: comune, località e indirizzo, committenti, foglio, particelle, breve
descrizione (dall'oggetto della commessa) e, dove c'è, il numero del progetto o
della richiesta. Davanti al nome dei tecnici il titolo (Ing., Arch., Geom.)
viene dall'ordine. Le scelte si salvano in `dati_scia.gc`.

I campi dei moduli non hanno nomi utili (sono quasi tutti «Testo23»): in
`index.html` la tabella `GC_DOCX` dice, campo per campo e nell'ordine del
documento, quale dato ci va. Il test «ogni documento Word ha tanti campi quanti
la mappa» avvisa se la Regione cambia un modulo: in quel caso si sostituisce il
file in `moduli/` e si aggiorna la sua riga in `GC_DOCX`. La libreria JSZip
(per aprire e richiudere il `.docx`) si carica dal CDN solo quando serve.

### Compilare il portale del Comune (estensione o pulsante nei preferiti)

Alcuni portali (es. lo sportello telematico del Comune) creano loro il PDF
della pratica dopo la compilazione online e accettano solo quel file, firmato
digitalmente e senza modifiche: un modulo riempito fuori verrebbe rifiutato, ed
è giusto così. Lì il gestionale **scrive i dati nel portale**:

1. nella finestra del modulo (CILA, SCIA, PdC…) il pulsante **«Compila il portale (estensione)», prima «Dati per il
   portale»** copia negli appunti i dati della pratica (titolare o società,
   PEC per le comunicazioni, titolo, immobile e catasto, progettista, tipo di
   intervento e descrizione, strumenti urbanistici, note) e le voci spuntate;
2. una volta sola, nel browser dove si apre il portale, si installa
   l'**estensione «Compila portale»** (Vivaldi, Chrome, Edge: consigliata):
   «Scarica l'estensione» nella finestra dà uno zip con la cartella
   `compila-portale` (manifest, `background.js`, icona blu con foglio e spunta verde, LEGGIMI); si estrae,
   si apre `vivaldi://extensions` (o `chrome://`, `edge://`), si accende
   «Modalità sviluppatore» e con «Carica estensione non pacchettizzata» si
   sceglie la cartella. L'estensione non si ferma davanti ai portali che
   vietano i segnalibri «javascript:» ed entra anche nelle finestre interne
   che vengono da un altro sito (lancia `riempiPortale` in ogni finestra della
   pagina; quelle senza campi restano zitte). In alternativa (Safari, o se non
   si può installare) si crea il segnalibro
   **«Compila portale»**: «Copia il pulsante» nella finestra e si incolla come
   indirizzo (URL) di un segnalibro nuovo nella barra dei preferiti (le
   istruzioni per Chrome/Edge e Safari sono nella finestra); se il gestionale
   è aperto nel browser si può anche trascinare il pulsante nella barra, ma
   dall'app installata no, perché la sua finestra non ha i preferiti;
3. sulla pagina del modulo nel portale si preme «Compila portale»: un
   riquadro in alto a destra compare subito; il pulsante legge i dati dagli
   appunti (se il browser non lo permette chiede di incollarli; senza dati
   spiega cosa fare; se il modulo sta in una finestra di un altro sito, che il
   pulsante non può leggere, propone di aprirlo a pagina intera) e riempie i
   campi che riconosce: per sezione
   (`SEZIONI_PORTALE`: «Dati del titolare», «Sede legale», «e) Localizzazione»,
   «Il sottoscritto progettista»…) e nome del campo, aspettando i comuni che
   arrivano dopo la provincia; le caselle per **codice** (a.1, d.1.1,
   1-bis.2…) controllato con le **parole** della voce, perché la numerazione
   del portale può essere diversa (nella CILA «in prima persona» è h.2 nel
   modulo e h.3 nel portale); la data accanto a d.1.1 e zona/articolo nella
   riga del PRG. Poi **ricontrolla** la pagina: alcuni portali (es. Recanati),
   dopo una scelta come il sesso, ridisegnano il riquadro del titolare e lo
   svuotano; i campi spariti si riscrivono (fino a tre giri) e, se restano
   vuoti, il resoconto lo dice invece di contarli come scritti. La
   cittadinanza si prova come «italiana», «Italia» o simili. Le scelte
   (sesso, cittadinanza, provincia…) si fanno prima dei testi; i campi
   scritti hanno un **bordo verde** e il resoconto ha «Cosa ho scritto»; se
   l'estensione installata è più vecchia del gestionale lo dice (va
   scaricata e caricata di nuovo: il programma è dentro la cartella);
   se il modulo è aperto in una **finestra sopra la pagina** (Recanati) e
   sotto ce n'è un'altra copia coperta, si scrive solo in quella davanti;
4. alla fine un riquadro dice quanti dati ha scritto e **cosa resta da fare a
   mano**. «Salva» non lo preme mai: lo preme lo studio dopo aver controllato.

Il pulsante e l'estensione sono la stessa funzione `riempiPortale` (in `index.html`; l'estensione la
riceve dentro `background.js`, costruito da `fileEstensionePortale`), che gira nella
pagina del portale senza usare niente del gestionale e senza mandare dati da
nessuna parte. `test/portale_prova.html` è una pagina finta, fatta come quella
dello sportello, su cui il test lo prova; il test installa anche l'estensione
in Chromium e la prova con il modulo dentro una finestra di un altro sito.

### SCA: segnalazione certificata per l'agibilità (fine lavori)

Il pulsante **«SCA agibilità»** apre il modulo unificato della Regione Marche
(DGR 1660/2025, aggiornato al «Salva casa») e scarica il PDF compilato
(pdfmake), con il testo del modulo:

- **sezione A**: il primo titolare (se è una società, anche i dati della
  ditta e del firmatario), l'eventuale procuratore, l'immobile con i dati
  catastali (fino a 4 righe), il titolo edilizio, la **fine lavori** («vale
  come comunicazione di fine lavori», con la **data obbligatoria**:
  senza, il PDF non si scarica; oppure «già presentata» con protocollo),
  agibilità totale o parziale (art. 24 c. 4 lett. a/b);
- **sezione B**: il tecnico scelto fra i tecnici della commessa (direttore dei
  lavori o professionista abilitato), i casi dei commi 5-bis/5-ter/5-quater e
  i punti 1–8 (impianti con la tabella, statica, energia, barriere, catasto,
  toponomastica, antincendio, ascensori);
- **sezione C**: tutti gli altri titolari;
- **sezione D**: gli allegati, spuntati da soli secondo le scelte (procura,
  planimetria se parziale, conformità e collaudo impianti, collaudo statico,
  AQE, numerazione civica, SCIA antincendio).

Le scelte si salvano nella commessa (`dati_scia.sca`) e si ritrovano la volta
dopo. Il modulo ufficiale non ha un quadro per l'impresa esecutrice e ha un
solo tecnico che firma: le imprese e gli altri tecnici restano nei soggetti
coinvolti, per gli altri moduli.

## La parte economica solo all'amministrazione (migrazione 057)

Fatturazione, proforma, fatture emesse, scaglioni, «Chiedi di fatturare»,
contratti, SAL, varianti, spese anticipate e importi delle commesse li vedono
solo gli **amministratori (soci)** e il **commercialista**; li modificano solo
gli amministratori. Ai **collaboratori** l'app non mostra niente di tutto
questo: niente menu Fatturazione / Proforma / Fatture emesse, niente schede
*Fatturazione* e *Contabilità & SAL* nella commessa, niente colonna o riquadro
*Importo* (elenco commesse, clienti, anagrafica, modulo della commessa, scheda
di stampa), niente report delle commesse. Non è solo grafica: con la 057 il
database non dà ai collaboratori nemmeno le righe di queste sei tabelle
(`private.vede_economia()`). Gli automatismi (la fase chiusa che chiede di
fatturare, la quota della direzione lavori sui SAL) continuano a funzionare
anche quando li fa scattare un collaboratore. L'importo della commessa resta
una colonna della commessa: l'app non lo mostra, ma non è chiuso dal database.
La 018 è stata aggiornata con le stesse regole: rieseguirla non le riapre.

## Modello 3D e computo (migrazione 068)

Scheda «Modello 3D e computo» della commessa: dalla pianta al modello, alle
tavole, alle misure e al computo. La usa tutto lo staff; chi è in sola lettura
vede ed esporta. Una commessa può avere più modelli (stato di fatto, progetto).

1. **Carica pianta**: PDF del CAD, DXF (si scelgono gli strati; i DWG vanno
   salvati prima in DXF), planimetria catastale (anche scansione) o foto. Si dice
   che cosa c'è sul disegno: **stato di fatto**, **progetto con rossi e gialli**,
   **stato futuro**, **pianta della copertura**. Si sceglie il colore dei
   muri **nelle tavole** (nero, grigio, rosso); quello del file si riconosce da
   solo, e solo se sbaglia si indica in «Non ha trovato i muri giusti?». Trova le piante sulla pagina, i muri, le porte, le finestre e i nomi
   dei locali se sono testo. La scala si legge dal disegno o dalla cornice della
   visura, altrimenti è presunta (1:200 per il catasto) e va controllata con
   «Correggi con una misura nota». Più piante diventano più piani sovrapposti.
   - *Tettoie, portici, depositi aperti* (`aperte.js`, scansioni e piante a due
     linee): si leggono i pilastri (quadratini della stessa misura e in fila) e il
     tratteggio, cioè la proiezione della copertura. Il tratteggio chiude il locale
     senza essere un muro: dà la superficie, non entra nel computo. Se manca un
     lato lo si chiude in automatico. La copertura: senza linee in mezzo né in
     diagonale è una falda sola, e scende dall'altezza maggiore alla minore scritte
     sui lati opposti (H max / H min); una linea in mezzo è il colmo (due falde),
     le diagonali fanno un padiglione. I pilastri salgono fino alla falda.
   - *Scritte delle scansioni*: nomi dei locali, altezze e piano si leggono con
     Tesseract, che gira nel browser (il disegno non viene mandato a nessuno; la
     prima volta scarica circa 5 MB). Se non si scarica, si va avanti senza.
   - *Rossi e gialli*: rosso = muro nuovo; campitura gialla = si demolisce il
     tratto colorato; croce gialla = si demolisce il tratto di muro fino al primo
     incrocio (o fino alla porta, se la croce riempie quel pezzo).
   - *Stato futuro*: si sovrappone allo stato di fatto e le differenze diventano
     demolizioni e nuove opere, oppure si fa un modello a parte.
   - *Copertura*: ogni zona chiusa da linee è una falda; il verso viene dalle
     frecce o dai coppi, la pendenza dalla scritta «%» (se manca si indica).
2. **Piani e altezze**: numero di piani, interpiano (da pavimento a pavimento),
   spessore totale di ogni solaio, tipo di copertura. L'altezza interna viene da
   sola. Il **sottotetto** si toglie con la spunta «C'è il sottotetto»: senza,
   l'ultimo piano è aperto fino alle falde.
   - *Muri in linea fra i piani* (`pile.js`): di partenza i muri di un piano si
     mettono sul **filo esterno** di quelli di sotto (a scelta filo interno, asse o
     nessuno). Corregge scarti fino a 30 cm; i muri interni vanno sull'asse e
     quelli arretrati di più restano dove sono. Dopo si cambia per i muri scelti,
     in pianta o nel 3D, o per tutto il piano, rispetto al piano di sotto o di sopra.
     Ogni piano caricato si appoggia da solo su quello di sotto (`MD.appoggia`): si
     raddrizza se il foglio era storto (fino a 4 gradi), poi si sceglie la posizione
     in cui combacia di più tutto insieme (muri, contorno, finestre, scale, pilastri).
     Se un piano più piccolo può stare bene in due posti lo si chiede: «⇄ Mettilo
     dall'altra parte» o «È giusto così». Se dopo qualche muro non è in linea con
     quello di sotto, a destra della pianta compare l'avviso con «Metti in linea».
     «Piano di sotto», sopra la pianta, lo fa vedere in arancio.
   - *Sposta o gira tutto il piano* ✥ (`sposta.js`): clic su un punto del piano, clic
     dove deve andare; libero, solo in orizzontale o solo in verticale, fino a uno
     spigolo o al filo di un muro del piano di confronto. «Gira attorno a un punto»:
     il punto fermo, un secondo punto, dove deve andare. Si possono anche scrivere
     centimetri, metri o gradi. Vengono dietro segni a mano, ritocchi, foto, disegno
     originale e, a scelta, i piani di sopra.
   - *Quanti gradini ha la scala?*: dove la pianta ha il simbolo della scala
     (gradini a trattini, freccia) si prepara la scala e si chiede il numero di
     gradini; si può invertire il verso o dire che non è una scala.
   - *Solai ad altezze diverse* (`altezze.js`): le altezze scritte nei locali si
     leggono e i solai nascono a quote diverse; altrimenti si segna la zona e si
     scrive l'altezza. Il pavimento del piano di sopra resta a una quota sola.
3. **Di che cosa sono fatti?**: il pacchetto per gruppi di muri uguali, infissi,
   solai, copertura e finiture. Con «👆 Scegli quali» si accendono e spengono i
   singoli muri sulla pianta: quelli lasciati fuori fanno un gruppo a parte. Il catalogo viene dalle relazioni ex Legge 10
   dello studio (senza dati dei clienti) più alcune stratigrafie tipiche con
   valori indicativi. Si creano pacchetti e materiali nuovi (λ o R, massa,
   calore specifico, μ) e si salvano nella libreria dello studio.
4. **Pianta**: si corregge e si disegna. Il muro nuovo chiede prima il
   pacchetto; mentre si disegna si scrive la misura e si preme Invio.
   - *Schermo*: gli strumenti stanno sempre nello schermo (con poco spazio vanno
     su più colonne); «⤢ Schermo intero» usa tutta la finestra, Esc esce.
   - *Scegliere più elementi*: Maiuscolo (o Ctrl) + clic, un riquadro trascinato
     con Maiuscolo, oppure 🔲 (comodo sul tablet). Il pannello dice quanti sono e
     li cambia tutti insieme.
   - *Dividere*: un muro si divide nel punto cliccato (✂️), dove lo toccano gli
     altri muri, in parti uguali o a una distanza dal punto A; un balcone nel
     punto cliccato. Porte e finestre restano nel loro pezzo.
   - *Allineare mentre si disegna*: passando col mouse compaiono linee tratteggiate
     con gli **assi** (centro) e i **fili** (lati) di muri e pilastri; muri, pilastri
     e aperture nuovi o trascinati ci si agganciano, al centro o di lato. Si
     accendono e spengono nel pannello; con Alt si disegna libero.
     **Griglia** (casella in alto): passo a scelta; si centra o si mette a filo di un
     muro o pilastro dal suo pannello (premendo ancora passa al filo dopo) e vale
     per tutti i piani. **Assi fissi** (┼): un clic sul muro o pilastro, al centro o
     sul filo, oppure due clic nel vuoto; si spostano e si copiano a distanza.
     Il **muro** si può disegnare al centro o sul filo di sinistra o destra: le
     misure scritte sono allora quelle del filo. Griglia e assi non vanno nelle
     tavole, nelle misure né nel computo.
   - *Nicchie e sguinci*: si leggono dalla pianta le rientranze che non passano
     dall'altra parte del muro (larghezza e profondità) e le spallette smussate
     delle finestre. Gli smussi partono dal davanzale e sono alti come la finestra;
     si vedono in pianta, 3D, sezioni, tavole, Docfa e IFC. Dalla pianta non si
     sanno l'altezza della nicchia (si propone 2,10 m da terra) né quella del
     davanzale (90 cm): si correggono nel pannello. Si aggiungono a mano con ⊓ e
     «Metti gli sguinci»; «Stessi sguinci alle altre finestre» li copia sul piano.
     Superfici dei locali e quantità del computo non cambiano.
   - *Spallette interne*: al posto dello smusso, spallette **dritte** che sporgono
     nel vano vicino alla faccia interna e lo stringono (sporgenza da ogni lato e
     spessore). Si leggono dalla pianta o si mettono con «Metti le spallette».
   - *Prospetti e sezioni*: hanno i loro pulsanti accanto ai piani. Sul prospetto,
     con 🖱️, si spostano porte, finestre e tetto; una sezione appena tracciata
     compare subito fra i pulsanti.
   - *Modifiche nel 3D*: un clic sceglie muri, aperture, solai o tetto e apre lo
     stesso pannello della pianta; le maniglie blu si tirano (altezza, posizione,
     lunghezza, larghezza, colmo e gronda). Si aggiungono porte e finestre sul
     muro scelto, si scelgono più elementi, si nasconde quello che copre.
   - *Balconi e logge*: si leggono dal disegno anche se piastrellati o davanti a
     una finestra, oppure si disegnano (▱); hanno il loro stato e si vedono in 3D.
     Se una scala è in realtà un balcone: clic sulla scala, «È un balcone, non una
     scala». Sono gli stessi della planimetria per il Docfa (`piano.docfa.est`).
   - *Stati*: ogni muro, apertura, pilastro, scala o balcone è **esistente** (i
     lavori non lo toccano), **da demolire** (giallo) o **nuovo** (rosso), con i
     tre tasti del pannello o con 🎨; si guarda lo stato di fatto, il confronto
     (giallo e rosso) o il progetto, in pianta, in 3D e nelle tavole.
   - *Scale*: si contano i gradini, l'alzata viene dall'interpiano; dritte, con
     pianerottolo, a L, a U, a chiocciola. Bucano il solaio di sopra.
   - *Copertura*: piana, falda unica, doppia falda, padiglione, volte (botte,
     crociera, padiglione, vela, schifo), cupola; poi colmo, gronda e gli altri
     punti si trascinano o se ne scrive l'altezza.
5. **Computo**: ogni pacchetto o infisso ha le sue voci di prezzario, cercate o
   proposte dagli strati (sempre da confermare). Vuoti detratti secondo le regole
   dei prezzari Marche e Cratere. I prezzari XPWE si caricano una volta.
   Con demolizioni o nuove opere si misurano anche le **lavorazioni collegate**
   (macerie, discarica, riprese di intonaco e pavimento, architravi, infissi da
   togliere e da mettere, controtelai, sigillature, finiture, ponteggio…): per
   ognuna si sceglie la voce del prezzario o «Non serve». Regole in
   `correlate.js`; nel computo entrano solo le opere nuove, o tutto l'edificio.
   **Disegno** (scheda ✏️; conti in `prospetti.js` e `annota.js`, schermate in
   `disegno.js`): si sceglie una pianta, una sezione, la copertura o un prospetto e ci si
   aggiungono quote, quote di livello, testi, linee, frecce, arredi, sanitari, retini e
   legenda. Esce tutto in «Tavole», nel PDF e nel DXF.
   - *Prospetti*: quattro, dal modello, con falde, porte, finestre, balconi, quote e livelli.
     Il nome si cambia («Prospetto nord»). Con 🖱️ si trascinano o si ridimensionano porte e
     finestre, e si cambiano le altezze del **colmo** (cambia la pendenza), della **gronda**
     (cambia la sporgenza) e dell'**incontro con i muri** (cambia l'ultimo piano): il
     modello, le misure e il computo seguono.
   - *Retini*: un clic in un locale, in un muro o su una facciata, oppure una zona
     disegnata. A scelta scrivono la superficie (al netto dei vuoti) e un'etichetta; la
     legenda elenca da sola i retini del disegno e somma quelli uguali. Sui prospetti la
     superficie è quella in proiezione.
   - Ogni elemento è *esistente*, *da demolire* o *nuovo*, come i muri: si vede nelle
     tavole giuste, giallo o rosso nel raffronto. Non entra nel computo.
   - *Arredi e sanitari*: più di 70 pezzi (camera, soggiorno, cucina, bagno, impianti, ufficio,
     esterno), dal pulsante «🛋️ Arredi» della pianta. In «Tavole» si sceglie se stampare gli
     arredi nelle piante, in una **pianta arredata** a parte (elaborato T.3 o T.5) o da nessuna
     parte. In «Abachi» → «Arredi e sanitari» (`arredi.js`) c'è quanti sono e in che locale, con
     attacchi, miscelatori e gruppi doccia: PDF (A.4) ed Excel. I sanitari disegnati danno le
     quantità alle lavorazioni scelte; da soli non aggiungono voci al computo. Un arredo occupa
     circa 100 caratteri nel modello: sul consumo di Supabase non incide.
   **Abachi** (scheda 📋; conti e disegni in `abachi.js`, schermate e PDF in `tabelle.js`):
   tre abachi (più quello degli arredi) con sigle, scheda per scheda, dallo stato di progetto o da quello di fatto.
   - *Infissi* (FE finestre, PF portefinestre, PE e PI porte esterne e interne): uguali per
     misura (entro 1 cm, per le piante lette; «Pareggia tutte» le rende uguali nel modello),
     tipo, ante e apertura stanno insieme. Disegno con ante e verso di apertura,
     luce netta, vano finito e foro grezzo (luce lorda), destre e sinistre, telaio, vetro, Uw, Ug, g,
     acustica, aria-acqua-vento, resistenza al fuoco o «Non REI», chiusura automatica,
     maniglione, antieffrazione, oscurante, posa, dove si trovano.
   - *Murature* (ME, MI): strati disegnati e numerati, spessore, U, massa, metri, superfici,
     volume, funzione, fuoco, acustica; per i setti i dati del cemento armato.
   - *Solai e solette* (SO, SL balconi e solette piene, CO coperture): strati, superfici,
     volume, peso, tipo, carichi, fuoco, calcestruzzo, acciaio, copriferro e armature.
   Le caratteristiche stanno sull'infisso o sul pacchetto; «Proponi i valori tipici» riempie
   solo i vuoti e restano **in giallo finché non si confermano**. Armature, copriferro ed
   esposizione non si propongono mai. Avvisi: Uw oltre il limite della zona climatica (DM 26/6/2015 aggiornato
   dal DM 28/10/2025), porte strette (DM 236/89), porte REI senza chiusura automatica,
   vetri bassi. PDF con testatina (elaborati A.1, A.2, A.3), Excel, e a scelta le stesse
   sigle sulle piante.
   **Travi, cordoli e architravi** (strumento in pianta; conti in `strutture.js` e
   `modello.js`, schermate in `travi.js`): cordoli in calcestruzzo sui muri portanti (di un
   piano o di tutti, senza doppioni), travi su muri o pilastri, architravi sui vani, in
   calcestruzzo armato, acciaio (HEA, HEB, IPE, UPN), legno lamellare o massiccio, sotto il
   solaio, nello spessore o sotto la falda. Si trascinano, hanno lo stato come i muri e si
   vedono in pianta (tratteggiate), sezioni, prospetti, 3D, misure (volume, peso, casseri),
   computo, IFC, DXF ed Excel. Le dimensioni proposte **non sono un calcolo strutturale**.
   **Più piante insieme** (`importa.js`): si caricano fino a 12 disegni in una volta, o tutte
   le pagine di un PDF, compresa la pianta della copertura; ogni disegno ha la sua linguetta,
   il nome del piano si legge dal disegno o dal nome del file, la copertura può stare anche
   sullo stesso foglio dei piani.
   **Sezioni**: i muri dell'ultimo piano salgono oltre il cordolo fino alla falda e si tagliano
   inclinati come lei (quelli interni solo se non c'è il solaio del sottotetto).
   **Ritocchi** (`ritocchi.js`; ✏️ in «Disegno»): ogni linea, scritta, quota o riempimento dei
   disegni automatici si sposta, si cambia o si toglie, senza toccare modello, misure e
   computo. «Com'era» lo rimette; se il modello cambia e il segno non si trova più, lo si dice.
   **Tavole su misura** (`foglio.js`): il foglio si ridimensiona sui disegni e li dispone
   senza sprechi, testatina compresa; si può sempre scegliere A4, A3… Le scale 1:50, 1:100 e
   1:200 si propongono con il foglio che ne viene; di partenza **1:100** per
   l'architettonico e **1:10** per i particolari, ma ogni disegno può avere la sua.
   **Particolari costruttivi** (`particolari.js`, `tipici.js`, schermate in `dettagli.js`):
   riquadri presi dalle sezioni e dalle piante del modello, oppure tipici (imbotti con o
   senza cassonetto, ponti termici di spigoli e solai, porte) con le misure da cambiare;
   etichette e quote automatiche, tutto modificabile.
   **Inquadramento** (`inquadra.js`, `inquadramento.js`): estratto di mappa, foto aerea, PRG,
   legenda e articoli delle norme, caricati dalla persona, ritagliati e messi in scala su una
   tavola apposta.
6. **Foto**: foto già scattate, didascalia e punto di ripresa sulla pianta.
7. **Relazione**: la relazione tecnica scritta dai dati del
   modello: stato di fatto, demolizioni e nuove opere piano per piano, stato di
   progetto con il confronto delle superfici, materiali, rapporti
   aeroilluminanti, importo dei lavori. Dove il modello non sa resta
   **[da completare: …]**, in giallo nel PDF. Ogni sezione si corregge, si esclude o
   si rifà dal modello; se il modello cambia dopo una correzione, un avviso lo dice.
   **Che pratica è?** (`pratica.js`, solo conti e testi; schermate in `elaborati.js`): si
   sceglie il tipo fra edilizia libera, manutenzione straordinaria, restauro,
   ristrutturazione, nuova costruzione o ampliamento, cambio d'uso, variante, sanatoria,
   tolleranze costruttive, stato legittimo (o «illustrativa», come prima). Il programma
   fa solo le domande che servono a quel tipo e, dalle risposte, propone il **titolo
   edilizio** (CILA, SCIA, permesso, sanatoria) con l'articolo di legge e il perché,
   segnala le contraddizioni con il modello, prepara i capitoli giusti e l'elenco dei
   **documenti da allegare**. Il titolo entra nella relazione solo se confermato; se una
   risposta lo cambia, la conferma cade.
   - *Tolleranze* (art. 34-bis): tabella con misura del titolo e misura rilevata; limite
     2% oppure, per i lavori entro il 24 maggio 2024, dal 2% al 6% secondo la superficie
     utile. Dentro il limite si possono dichiarare (con conferma del tecnico); fuori mai.
   - *Sanatoria*: assenza di titolo o totale difformità (art. 36, doppia conformità),
     parziale difformità, variazioni essenziali e SCIA (art. 36-bis), varianti prima della
     legge 10/1977 (art. 34-ter), CILA tardiva; epoca, prove, oblazione, sismica,
     paesaggio, catasto. Se manca una conformità lo dice e non propone il titolo.
   - Senza una pianta: «📝 Solo la relazione» la scrive dalle sole risposte.
   - Fonti: DPR 380/2001 con il DL 69/2024 (L. 105/2024), modulistica unificata
     dell'Accordo del 27/3/2025, nelle Marche DGR 902/2025 e L.R. 1/2018 modificata dalla
     L.R. 4/2025; verificate a dicembre 2026. Se la legge cambia si aggiorna `pratica.js`.
8. **Elaborati**: tavole, relazione, computo e foto con numero, categoria e titolo,
   ognuno **con la testatina** della commessa. Una tavola per lo stato di fatto, una
   per il progetto, una per il raffronto, sul foglio più piccolo che basta (da A3 ad
   A0), con la testatina A4 in basso a destra; gli altri documenti l'hanno come
   prima pagina. Tutto in un PDF o un PDF per elaborato; «Metti nell'elenco
   elaborati» li aggiunge o li aggiorna senza doppioni. In «Tavole» la testatina si
   può togliere: torna il cartiglio piccolo.
   **Documenti economici** (dentro «Computo», cinque pagine; conti in
   `economia.js`, schermate e PDF in `documenti.js`):
   - *Computo* diviso per categorie, con voci dal modello, dal prezzario, scritte a
     mano o prese da un computo di PriMus (XPWE). Una voce segnata «sicurezza» (dal
     PSC) sta in una tabella a parte, non soggetta a ribasso.
   - *Categorie SOA e TOL*: ogni voce ha una categoria di appalto (allegato II.12 del
     D.Lgs. 36/2023) e una sola tipologia omogenea di lavorazioni (allegato II.2-bis),
     proposte dalla descrizione e correggibili voce per voce o per tutta la categoria;
     da un computo di PriMus si leggono quelle già scritte. Riepiloghi con importi e
     percentuali, sicurezza del piano ripartita fra le TOL, riepilogo strutturale. Gli
     importi arrivano **da soli nella parte A del quadro economico**: «Righe dei lavori»
     sceglie se una riga per categoria SOA (lavori pubblici), per categoria del computo
     (privati) o raccolte in poche voci.
   - *Categorie, manodopera e sicurezza*: le percentuali del prezzario; dove
     mancano il programma ne consiglia una, presa dalle voci simili dei prezzari
     caricati o, se non ce ne sono, dal valore tipico della categoria (indicativo).
     La sicurezza compresa nei prezzi si calcola dalle spese generali.
   - *Analisi nuovi prezzi*: materiali, manodopera, noli, trasporti, spese generali
     e utile, una domanda alla volta su quello che manca. Un prezzo di prezzario
     si scorpora di spese e utile, per non contarli due volte.
   - *Quadro tecnico economico*: stesso schema e stessi colori del quadro dello studio
     (a.1 lavori con le sottovoci, a.2 sicurezza, ribasso, importo contrattuale, somme
     b.0–b.15, economie C). Le righe si aggiungono, tolgono, spostano e dividono in
     «di cui»; un importo può essere una somma (`50.800+27.660`) o una percentuale di
     una o più righe a scelta, e sigle e testi si aggiornano da soli. I lavori vengono
     dal computo (le categorie si raccolgono in «Voci dei lavori») o si scrivono a mano.
     «Conserva questa versione» tiene il quadro di oggi accanto a quello di variante.
     PDF ed Excel con le formule (foglio del quadro e foglio di confronto).
   - *Stampe*: computo, elenco prezzi con il prezzo in lettere, analisi, incidenze,
     costi della sicurezza, quadro; un Excel con le formule; XPWE per PriMus.
   **Sicurezza** (scheda 🦺; domande, rischi e testi in `psc.js`, schermate e PDF in
   `sicurezza.js`): il PSC si costruisce insieme, a domande. Dal computo nascono le
   lavorazioni con uomini-giorno, durata, cronoprogramma, contemporaneità, rischi
   (probabilità × danno), misure e DPI, tutti correggibili. Dalle risposte escono il testo
   (allegato XV), l'elenco dei costi da cercare nel prezzario, messi nella categoria a
   parte del computo, e il fascicolo dell'opera (allegato XVI). Tre PDF: PSC, analisi dei
   rischi, fascicolo, anche fra gli elaborati (S.1, S.2, S.3). È una bozza che il
   coordinatore controlla e firma; la planimetria di cantiere va aggiunta.
   **Che lavori si fanno?** (prima pagina di «Computo»; conti in `lavorazioni.js`, schermata in
   `guida.js`): si sceglie il tipo di intervento e **le lavorazioni entrano da sole con la voce
   del prezzario**; poi si toglie quello che non serve o si cambia la voce. Tolto l'intervento
   se ne vanno, tranne quelle corrette a mano. L'elenco ne ha oltre 300 (`lavorazioni.js` e
   `opere.js`), per capitolo: scavi, consolidamenti, cemento armato, acciaio, legno, muri,
   coperture, facciate, finiture, sanitari e attacchi, scarichi, elettrico, clima, antincendio,
   esterni… con la ricerca («bidet», «micropali»). Quelle che non servono sempre sono «da
   valutare»; quelle collegate si propongono con il perché. Le quantità vengono
   dal modello, si limitano a un piano o ai locali scelti, e solo quello che il modello non può
   sapere si scrive a mano. Le voci sono
   segnate «proposta» finché non si confermano; ogni scelta aggiorna computo, cronoprogramma e PSC.
   - *Cronoprogramma* (`crono.js`, schermata in `cantiere.js`, elaborato C.8): fasi dal
     computo, durate dalla manodopera, tempi di asciugatura, ponteggio montato e smontato,
     feste nazionali, maltempo, costi mese per mese; tutto si corregge. PDF ed Excel. Nei
     lavori pubblici anche le fasi del procedimento (allegato I.7, art. 30, D.Lgs. 36/2023).
   - *Interferenze* (`interferenze.js`, scheda 🦺): lavorazioni negli stessi giorni nella stessa
     zona, o una sopra l'altra: rischi trasmessi, soluzione proposta (separare nel tempo, nello
     spazio, proteggere), misure, DPI, chi attua e chi verifica (allegato XV, punto 2.3), più le
     domande su chi resta nell'edificio, altri cantieri, attrezzature comuni. Non esiste una
     tabella ufficiale delle incompatibilità: le regole riassumono piani pubblicati.
9. **Esporta**: IFC4 (con lo stato di ogni elemento), PDF delle tavole quotate e delle sezioni, DXF, Excel delle
   misure, XPWE, PDF del computo e della documentazione fotografica.

Si salva da solo; se due persone lavorano insieme, chi salva per secondo può
tenere la sua versione come copia.

**Limiti.** Le planimetrie disegnate a mano o tratteggiate si riconoscono in
parte o per niente: il disegno resta in sottofondo e si ricalca. Le
coperture con corpi ad altezze diverse si leggono come un tetto solo: le quote
vanno corrette a mano. Le lavorazioni collegate sono un promemoria con quantità
stimate, da controllare. Trasmittanza senza ponti termici: non
sostituisce la relazione energetica. La copia di sicurezza contiene i modelli e
la libreria, **non** i file dell'archivio (foto, disegni, prezzari, tavole caricate).

**Misure delle facciate.** Le facce dei muri si calcolano per intero, angoli compresi; la faccia
esterna comprende la fascia dei solai fra un piano e l'altro e i timpani del tetto a falde (righe a
parte nel computo: «fascia del solaio», «timpano»). L'insufflaggio non conta la fascia.
**Prova della lettura**: `test/piante.js` inventa piante, le disegna (CAD o scansione), le rilegge e
confronta locali, porte, finestre e larghezze. Sulle scansioni una finestra attaccata a un tramezzo
può risultare più larga: va controllata.

**Com'è fatto.** Cartella `bim/`, scaricata solo aprendo la scheda: `geometria`,
`scale`, `coperture`, `correlate` (lavorazioni collegate), `leggi-pdf`,
`leggi-dxf`, `raster` (scansioni), `riconosci`, `modello` (misure e computo),
`segni` (rossi, gialli e pianta della copertura), `catalogo`, `disegna`,
`cad`, `esporta`, `elenco` (elaborati della commessa), e l'interfaccia `app`, `libreria`, `piani`, `tetto`, `lavori`, `sposta`,
`altezze`, `pile`, `arredi`, `opere` (lavorazioni di dettaglio), `lavorazioni`, `vista3d`, `importa`, `stampe`, `stile.css`.

### Modellare: solai, forme, raccordi, copia proprietà

Comandi della pianta (`bim/modella.js` schermate, `muri.js` e `forme.js` solo conti):

- **Bordo del solaio** (senza niente di scelto → «▱ Bordo del solaio»): cerchi
  sugli spigoli, barre blu sui lati, + verde per uno spigolo nuovo. Tirando un
  lato il solaio si allunga da quella parte, anche fuori dai muri. Sta in
  `piano.bor`; senza, il solaio segue il filo dei muri. Lo stesso vale per
  balconi, zone di solaio ad altezza diversa e forme; nel 3D ci sono le frecce.
- **Forma libera** ⬟ e **Riempi uno spazio** 🪣 (`piano.forme`): un contorno
  qualsiasi con una quota sopra e una sotto per ogni spigolo, e punti interni
  per gobbe e avvallamenti. Ha sigla (X1), volume, fianchi, pacchetto e prezzi, colore
  e stato. Si modifica in pianta, nel 3D, nei prospetti e nelle sezioni.
- **Tagli**: la forma può tagliare muri, solaio, tetto e altri elementi (`tg`),
  anche senza vedersi (`vuo`); oppure si fa scavare da loro, o si unisce a
  un'altra. 🔪 taglia con una linea muri, balconi, zone e forme.
- **Raccorda** ⌐: due clic e i muri si incontrano in un angolo; in fila
  diventano uno solo; «Raccorda tutti» chiude gli angoli aperti entro 35 cm.
- **Copia proprietà**: scelto un elemento, il suo strumento ne disegna uno uguale;
  con 💧 si danno le stesse proprietà ad altri. **Modifica**: sposta, copia,
  specchia, ruota, moltiplica, muro parallelo.

### Strumenti da CAD in «Disegno»

`bim/cad.js` (solo conti) e `bim/attrezzi.js` (clic, pannelli, lettere rapide).
Tutto finisce in `M.dis`: esce nelle tavole, nel PDF e nel DXF, e non cambia mai
modello, misure o computo.

- **Figure**: linea, rettangolo, cerchio, arco, ellisse, poligono, retini, con
  colore, spessore, tratteggio e riempimento dalla tavolozza.
- **Scritte e quote**: testo, etichetta con freccia, quote di lunghezze, angoli,
  raggi e diametri, tabella (si incolla da Excel), misura al volo di distanze e aree.
- **Modifiche**: sposta, copia, ruota, specchia, scala, serie, parallela, taglia,
  estendi, raccordo, smusso, spezza, unisci, esplodi, copia proprietà,
  davanti e dietro. Taglia ed estendi usano come limite anche il disegno del modello,
  ma cambiano solo quello che si è disegnato a mano.
- **Scegliere**: clic; Maiuscole e clic per più elementi; Maiuscole e trascina
  per un riquadro. I cerchietti spostano capi, spigoli, centro e raggio.
- **Precisione**: aggancio a punti, incroci, metà e lati; Maiuscole = dritto, Alt =
  libero; dopo il primo clic si scrive la misura (`3,50`, oppure `3;2`) e Invio.
- **Lettere rapide** come nei CAD (L, C, REC, M, CO, RO, TR, EX, F, O…): sono scritte
  sui pulsanti; si preme Invio o si aspetta un attimo.

### Colori delle tavole

In «Disegno», senza niente di scelto: **muri neri, grigi o rossi** con un clic,
e una tavolozza per tutto il resto, per tutti i disegni o per uno solo
(`M.sti`, `bim/colori.js`, `tinte.js`). Il colore dei muri si può scegliere già quando si
carica la pianta. Nel raffronto giallo e rosso restano sempre.

### Planimetria per il DOCFA (scheda «Docfa» della commessa)

Dalla pianta del progetto finale (PDF o DXF) al DXF spoglio da caricare nel DOCFA:
solo linee di muri, porte, finestre e scale, nomi dei locali, piano, altezza e
nord. Niente arredi, quote, campiture. Foglio A4 o A3, scala 1:200 (1:100 e 1:500
se servono).

1. Si carica la pianta, oppure si usa il modello della commessa.
2. L'**anteprima** mostra il foglio. I nomi dei locali partono da quelli del
   progetto e si cambiano, si tolgono, si aggiungono e si trascinano; qui non
   cambiano quelli del modello. Si disegnano balconi e linee, si esclude un
   locale, si indica l'ingresso e il **nord**.
3. **Genera il DXF** chiede sempre se si vogliono cambiare i nomi, elenca le cose
   da controllare e solo dopo scarica il file.

Il riconoscimento dei muri va controllato: dove un locale non si chiude si
corregge nella scheda «Modello 3D e computo». Regole in `bim/docfa.js`, finestre
in `bim/catasto.js`.

## Testatine degli elaborati (migrazione 055)

Nella commessa, scheda **Elenco elaborati e testatine**: il frontespizio di ogni elaborato di progetto
(A4 verticale, come quello dello studio).

- **Dati comuni**, scritti una volta: comune, luogo, catasto (proposti dalla
  commessa), oggetto (proposto dall'oggetto del servizio), progettisti (uno per
  riga, si scrivono per ogni commessa: sotto ci sono i nomi già usati nelle altre
  commesse, da aggiungere o togliere con un tocco),
  data e fino a quattro revisioni. **Committente** e **codice commessa** vengono
  dalla commessa e non si riscrivono.
- **Scala**: si scrive **per ogni elaborato**, nell'elenco (vuota per le
  relazioni); un elaborato nuovo riprende quella del precedente. Nelle
  testatine salvate prima vale la scala comune di allora, finché non se ne
  scrive una.
- **Immagine in alto**: «Inserisci immagine» la carica (ridotta a 2000 px, in JPEG)
  e la adatta da sola allo spazio bianco, centrata e senza deformarla.
- **Riquadri**: nell'anteprima si **trascinano le linee tratteggiate blu** (spazio
  immagine, colonna dei progettisti, comune/luogo, committente, elaborato, tabella
  in basso); oppure si scrivono le misure in mm. «Misure di partenza» rimette le
  misure iniziali.
- **Elenco elaborati**: numero (es. `1_E.3`), categoria (prima riga, es.
  «ELABORATI AMMINISTRATIVI», ripresa dal precedente) e nome (seconda riga).
- **Tavole già pronte** (ArchiCAD o altri programmi): «📎 Carica tavole già pronte» prende
  più file insieme. PDF e immagini entrano nella pratica; DWG, DXF, Word e gli altri si
  allegano soltanto. Numero, nome e scala sono proposti dal nome del file (la scala anche
  dal testo del PDF), il formato del foglio si legge dal PDF. Un PDF di più pagine può
  diventare una riga per pagina. «testatina davanti» mette il nostro frontespizio prima
  della tavola (di solito no: ha già il suo cartiglio). Il file si può caricare anche su una
  riga esistente, al posto di quello del modello. I file stanno nell'archivio privato
  `modelli`, cartella `<commessa>/elaborati`, con le regole d'accesso della commessa; **non**
  sono nella copia di sicurezza.
- **Tavole, relazione, abachi, computo e PSC del «Modello 3D e computo»**: arrivano nell'elenco
  **da soli** e lo seguono. Un documento nuovo prende la sua riga, uno che nel modello non c'è più
  la perde, scale e nomi si aggiornano. Quello che scrive una persona **resta** (e vale anche nel
  modello, nelle tavole e nella pratica: numero e nome sono uno solo), i file caricati e le righe
  a mano non si toccano, una riga tolta con ✕ non torna finché non la si rispunta in «Elaborati».
  Se l'elenco era già scritto a mano, la prima volta si chiede: «Dal modello ci sono N elaborati che
  qui mancano → Aggiungi all'elenco». Un numero già usato diventa il primo libero; i numeri doppi
  sono segnalati. Sulla riga: «Apri» mostra il documento finito con la sua testatina, «Nel modello»
  porta dove si modifica. Regole in `bim/elenco.js` (solo conti), prove in `test/modello.js`.
- **La pratica**: ▲ ▼ cambiano l'ordine; «📚 Pratica completa in un PDF» mette in fila elenco
  elaborati, tavole caricate ed elaborati del modello 3D (rifatti al momento, con numero e
  titolo dell'elenco); «Un file per elaborato» li scarica separati, per i portali dei Comuni;
  «Elenco in PDF» fa solo l'elenco.
- **Stampa**: «PDF delle testatine» fa un PDF con una pagina per elaborato;
  «Un PDF per testatina» ne scarica uno per ciascuno; il tasto «Testatina» sulla riga fa
  solo quello. Fra una testatina e l'altra cambiano solo numero e nome.

Tutto si salva da solo poco dopo ogni modifica (c'è anche «Salva»). I loghi dello
studio e della certificazione sono in `icons/logo-scs.png` e
`icons/logo-certificazione.png`; il piede riporta i dati dello studio. La tabella
`commessa_testatine` (una riga per commessa) ha le regole d'accesso delle altre
tabelle della commessa ed entra in copia di sicurezza e ripristino.

## Progetti divisi in sezioni (migrazione 053)

In cima alla pagina **Progetti** c'è una fila di pulsanti, uno per sezione, con il
numero di commesse:

- **Progetti · DL · consulenze**
- **Perizie immobiliari**
- **CTU · CTP**
- **Gare e consulenze per imprese**
- **Accessi agli atti e propedeutiche** (lavoro fatto prima che l'incarico sia conferito)

più **Tutte**. Il numero tiene conto degli altri filtri (stato, responsabile, ricerca);
la sezione scelta resta per la volta dopo. Con «Tutte» ogni scheda dice la sua
sezione.

Ogni commessa ha la sua **Sezione** nel modulo (passo 1, sezione «Commessa»):

- una commessa nuova parte dalla sezione che si sta guardando (o «Progetti»);
- una commessa **dal preventivo** non ha la sezione scelta: va indicata, e senza
  non si va avanti;
- si cambia dalla **Modifica** della commessa, per esempio quando dopo un accesso
  agli atti l'incarico viene conferito.

Le commesse che c'erano partono tutte da «Progetti».

**Lavori pubblici e lavori privati.** Dentro «Progetti · DL · consulenze» le
commesse sono divise in due blocchi, prima i lavori pubblici e poi i privati; una
seconda fila di pulsanti ne mostra uno solo. È pubblica la commessa con la spunta
**«ente pubblico»** (Modifica, passo 1), la stessa che decide serie della fattura
e CIG. Funziona con le schede, con l'elenco e con «Raggruppa per responsabile».

**Responsabili di fase in Progetti**: ogni commessa mostra quante fasi hanno un
responsabile (verde con «✓» se tutte; passandoci sopra, i nomi di quelle che
mancano) e una tendina filtra: in tutte le fasi, solo in alcune, in nessuna, ne
manca almeno uno. Vale il nome scritto sulla fase, nella sua squadra (anche
esterno) o nella squadra della sua disciplina. Si combina con il filtro del
responsabile di commessa.

## Clienti stranieri (migrazione 052)

Nella scheda **Clienti** e nel modulo della commessa c'è la **Nazione** del
cliente (Italia se non detto). Con una nazione diversa la fattura esce come
chiedono le FAQ dell'Agenzia delle Entrate sulle *fatture verso soggetti
stranieri*:

- codice destinatario **XXXXXXX** (il cliente estero riceve la **copia di
  cortesia** in PDF; l'XML va solo allo SdI, che lo trasmette all'Agenzia);
- nel blocco della partita IVA il **paese** del cliente (es. `NL`) e un
  **identificativo**: la partita IVA estera senza prefisso e senza punti,
  altrimenti il codice fiscale (anche italiano), altrimenti `99999999999` — lo
  SdI non lo controlla;
- **niente codice fiscale**, anche per un privato;
- indirizzo con la **Nazione**, **CAP 00000** e **niente provincia**: il codice
  postale vero va davanti al comune («2741 KA Waddinxveen»);
- nel PDF l'indirizzo finisce con il nome del paese e la partita IVA si legge
  «VAT …».

Per un cliente estero non servono codice SDI, CAP italiano e codice fiscale:
l'anagrafica non li chiede. Nella finestra di revisione si può cambiare la
nazione per quel documento, e un riquadro ricorda la regola dell'**IVA**: a un
privato estero, e per i servizi su immobili in Italia, si applica l'IVA
italiana; a un'azienda estera con partita IVA, per servizi non legati a immobili
in Italia, l'operazione può essere non soggetta (art. 7-ter DPR 633/72) — da
verificare con il commercialista prima di emettere. Validato con lo schema
ufficiale FPR12. Gli enti pubblici restano sempre italiani.

## Enti pubblici: identificati con il codice fiscale, senza «IT»

Nell'XML la partita IVA del committente sta in un blocco che porta anche il paese
(`IdPaese` = IT), e i programmi la mostrano come «IT00224000430». Per gli **enti
pubblici** il numero va invece solo nel **codice fiscale** del committente, senza
paese: il codice fiscale dell'anagrafica se c'è, altrimenti la partita IVA (per un
ente sono lo stesso numero, e spesso è un codice fiscale numerico come
81003650447). Lo schema ufficiale FPA12 ammette il committente con il solo codice
fiscale (verificato con l'XSD).

Per tutti: se in anagrafica la partita IVA è scritta con «IT» davanti
(«IT01387090416»), l'«IT» si toglie da solo, nell'XML e nel PDF, invece di
raddoppiarsi.

**Ente pubblico: codice fiscale non compilato = partita IVA.** Solo per gli enti
pubblici, se il codice fiscale è vuoto si usa la partita IVA (senza «IT»): in
fattura (XML, PDF, revisione) e salvando la scheda in Clienti (ente già segnato
o codice ufficio di 6 caratteri) o il committente di una commessa pubblica. Per i
privati il codice fiscale vuoto resta vuoto: per una ditta individuale è quello
della persona e non si può indovinare.

## Enti pubblici: la scissione dei pagamenti

Per gli enti pubblici vale la **scissione dei pagamenti** (art. 17-ter DPR
633/72): **l'IVA si scrive in fattura, ma non la paga allo studio**: la versa
l'ente direttamente all'erario. Nel file XML l'IVA ha esigibilità `S` e
l'importo del pagamento è senza IVA; nella proforma il riepilogo lo dice.
Togliere l'IVA dalla fattura sarebbe sbagliato: è il pagamento che si fa
senza.

Perché una commessa per un Comune poteva uscire con l'IVA da incassare:

- se non era spuntata come **ente pubblico** la fattura era da privato.
  Ora la revisione della fattura avvisa quando il committente *sembra* un ente
  pubblico (Comune, Provincia, Regione, ASL/AST, Università, scuole, Camera di
  commercio…, o codice destinatario di sei caratteri) e lo corregge con un
  clic; anche il modulo della commessa lo suggerisce;
- spuntando la casella su una **commessa esistente** il menu dell'IVA partiva
  da «nessuna scissione», il valore registrato quando la casella era vuota.
  Ora parte da «Scissione dei pagamenti».

Negli elenchi delle fatture, per le commesse in split payment la cifra è
quella che arriva davvero (senza IVA), con la scritta *split payment*; lo
stesso nel modulo dello scaglione, nella richiesta di fatturazione e nelle
email al referente.

**Per la commessa di Jesi**: *Modifica commessa* → spunta «Il committente è un
ente pubblico» → IVA «Scissione dei pagamenti», codice univoco ufficio e CIG →
salva, e rigenera l'XML.

## Numeri dei documenti: proposti, sempre modificabili

**Fatture: due serie, n/FE e n/PA.** Le fatture ai privati sono numerate
`n/FE`, quelle alla pubblica amministrazione `n/PA`, ognuna con il suo
contatore che riparte da 1 a inizio anno. Il numero proposto è l'ultimo della
**stessa serie** più uno: dopo `66/FE` viene `67/FE`, dopo `16/PA` viene
`17/PA`, senza che l'una conti per l'altra. La serie la decide la commessa:
**PA** se è segnata come *committente pubblico*, altrimenti **FE**. Il numero
resta modificabile a mano, nella revisione dell'XML e nello scaglione.

Fatture, proforma e preventivi ricevono **da soli il numero successivo**, e il
campo resta **sempre scrivibile a mano**.

- **Fattura**: nella finestra di revisione il numero è quello dopo il più
  alto dell'anno della *data fattura*. Nello scaglione c'è il pulsante ↻ accanto
  a «Numero fattura», e mettendo lo stato su *Emessa* o *Incassata* senza
  numero lo propone da solo.
- **Proforma**: stessa regola, sulla *data proforma*, con la sua numerazione.
- **Preventivo**: il progressivo dopo l'ultimo dell'anno (`36/26` → `37/26`).

Il formato è quello che usate: `2026/014` → `2026/015`, `47` → `48`,
`47/26` → `48/26`, con gli zeri davanti che avete messo. Finché il numero è
quello proposto **segue l'anno della data**: una fattura datata 3 gennaio
riparte dalla numerazione del nuovo anno. **Appena lo scrivi a mano resta
quello che hai scritto.** Un numero già usato nello stesso anno viene
segnalato (per i preventivi non si salva; per fatture e proforma compare un
avviso, perché può essere una correzione voluta).

## Preventivi

Nel menu, subito sotto **Da fatturare**. Li vede e li prepara chi tiene
l'amministrazione (amministratori e chi ha *vede tutte le commesse*): il blocco
è nel database, migrazione 032.

**Si parte da un modello.** Ci sono le cinque bozze che usavate in
FatturaElettronica APP: *Strutture*, *Architettonico*, *Perizie*,
*Antincendio*, *Sanatoria*. Con `＋ Strutture` si apre un preventivo già
scritto: si sceglie il committente dall'anagrafica (o lo si scrive a mano),
si mette l'immobile, si aggiustano voci, importi e quantità, e con **Salva e
scarica PDF** esce il documento. Il numero (`36/26`) lo propone il gestionale,
uno dopo l'ultimo dell'anno; due preventivi con lo stesso numero non si
possono salvare. Ogni preventivo ha il suo stato: bozza, inviato, accettato,
rifiutato, e in cima alla pagina si legge quanto è in attesa di risposta e
quanto è stato accettato.

**I modelli si modificano** con la matita accanto al nome: voci, articoli,
note. Vale per i preventivi che verranno; quelli già fatti tengono il testo con
cui sono stati scritti. *Ripristina l'originale* torna al testo di partenza,
*Duplica come nuovo modello* ne crea un sesto. Nei testi si possono usare
`{{immobile}}`, `{{polizza}}`, `{{pec_studio}}`, `{{email_studio}}`,
`{{tel_studio}}`, `{{contatti_committente}}`: quando cambia la polizza si
cambia una volta sola (`POLIZZA_STUDIO` in `index.html`).

### Spostare voci e articoli del preventivo

Nel preventivo (e nel modello) le **voci** A, B, C… e gli **articoli** si
riordinano: al computer si **trascinano** dalla maniglia ⠿ a sinistra (una
linea blu mostra dove andranno), oppure — anche sul telefono — con le frecce
**↑ ↓** accanto alla ✕. Le lettere si rifanno da sole nel nuovo ordine.

### Cercare un preventivo

In alto nella pagina **Preventivi** c'è la casella **Cerca**: si scrive e
l'elenco si restringe mentre si digita. Trova per numero (84/26), data,
committente, immobile, tipo di preventivo, stato, commessa collegata, voci e
importo totale; con più parole («cercatori beta») restano i preventivi che le
contengono tutte. Si combina con il filtro degli stati.

### Duplicare un preventivo

Il pulsante ⧉ nell'elenco (o *Duplica preventivo* nell'editor) apre un
preventivo nuovo che parte da quello scelto: stesse voci, importi, articoli,
note e committente, ma **numero nuovo, data di oggi e stato bozza**. Si cambia
quello che serve — spesso il committente — e si salva; l'originale non cambia.

### Un preventivo riuscito diventa un modello

Nell'editor di un preventivo, **📋 Salva come modello** apre un modello nuovo
con le sue voci (importi compresi), gli articoli e le note; il committente
resta fuori, e dove nel testo compare l'indirizzo dell'immobile torna il
segnaposto `{{immobile}}`. Si dà un nome — per esempio *Accesso atti e
studio preliminare* — e il modello compare accanto agli altri, modificabile
con la matita come quelli di base. Due modelli con lo stesso nome non si
possono creare.

### Dal preventivo accettato, gli scaglioni già proposti

Nella scheda **Fatturazione** di una commessa nata da un preventivo accettato, finché
non ci sono scaglioni, compare il riquadro **«Scaglioni proposti dal preventivo»**:
il gestionale legge l'articolo **«Modalità di pagamento»** del preventivo, una rata
per ogni riga che comincia con «-», e per ciascuna mostra le voci (1A, 1B, …) con i
loro importi e la fase della commessa a cui si aggancia. Con **«Crea questi
scaglioni»** nascono tutti, ciascuno con le sue voci, legati all'incarico del
contratto.

Come si legge una riga:

- **la percentuale** («pari al 50%») vale per i **punti** indicati («punti 1A, 1B»,
  anche «1A e 1B»); senza punti vale per tutte le voci;
- **«detratto quanto già pagato / versato»**: la percentuale è il totale da
  raggiungere su quelle voci, meno quanto chiesto nelle rate prima (per questo si
  legge «fino al 100%»);
- **«saldo»**: quello che resta di quelle voci;
- le voci che **nessuna riga nomina** finiscono in un ultimo «Saldo», segnalato
  in arancione da controllare;
- la rata si aggancia alla fase che le somiglia: firma → fase delle firme (con la
  data di oggi), consegna/deposito agli enti → fase della pratica, fine lavori o
  documentazione finale → fase di chiusura, agibilità → agibilità. Alla chiusura
  della fase lo scaglione diventa da solo una richiesta di fatturazione.

Provato sui cinque modelli e sulle modalità di pagamento scritte a mano nei
preventivi dello studio. Dopo la creazione gli scaglioni si correggono come gli
altri; tipologia ISA e anno si scelgono quando si fattura.

**Una disciplina per scaglione** (060): la rata che copre più discipline si
divide, così si sa quanto rende ciascuna. La disciplina è quella della voce del
preventivo o, se manca, quella che si capisce dalla descrizione.

### Il committente entra in anagrafica

Salvando un preventivo, il committente scritto a mano diventa una **scheda in
Clienti** (persona fisica se c'è solo un codice fiscale personale), e il
preventivo resta collegato a lei. Se il cliente c'è già — stesso nome, codice
fiscale o partita IVA — non si duplica: ci si aggancia, e i dati che in
anagrafica mancavano si completano con quelli del preventivo, senza toccare
quelli già scritti. Nel campo «PEC o mail» una PEC va fra i dati fiscali, una
mail normale fra i recapiti del referente.

**I dati mancanti si segnalano**: mentre si scrive il preventivo un riquadro
dice se il cliente entrerà in anagrafica o c'è già e che cosa manca; dopo il
salvataggio un avviso arancione ripete cosa manca nella scheda. In *Clienti*
le schede incomplete hanno il segno «da completare» (passandoci sopra si
legge cosa manca), in cima c'è il conteggio e la casella *Solo da completare*
le filtra; la scheda del cliente elenca i dati mancanti e i suoi preventivi.
Si considera completa una scheda con codice fiscale o partita IVA, indirizzo,
CAP, comune, codice SDI o PEC, email e telefono.

### Inviare il preventivo per email

Dopo **Salva e scarica PDF** si apre la finestra di invio (oppure ✉️
nell'elenco, o *Invia per email* nell'editor): destinatario preso dalla PEC/mail
del committente, oggetto proposto (`Preventivo n. 36/26 - Tipo antincendio -
…`), il testo dello studio con il link al sondaggio, tutto modificabile prima
di inviare. Spuntando *Segna come «Inviato»* il preventivo cambia stato.

I browser non permettono a un link `mailto:` di allegare file, quindi ci sono
tre pulsanti:

- **Bozza con allegato** — scarica un file `.eml`: una mail completa, con
  destinatario, oggetto, testo e **PDF allegato**, segnata come da inviare.
  Doppio clic e **Outlook** la apre pronta: si preme Invia.
- **Condividi** — su iPhone, iPad, Mac (Safari) e Chrome/Edge su Windows:
  si apre il pannello di condivisione, si sceglie Mail o Outlook e la mail
  nasce con testo e **PDF già allegato** (il destinatario si sceglie lì). Su
  dispositivi Apple è il pulsante principale, perché Mail di Apple apre i file
  `.eml` come posta ricevuta e non come bozza.
- **Solo testo** — apre la posta predefinita con destinatario, oggetto e testo;
  il PDF si scarica e va trascinato dentro. Serve per chi usa la posta dal
  browser (Gmail web).

Il testo sta in `TESTO_MAIL_PREVENTIVO` in `index.html`.

### I conti tornano riga per riga

Il vecchio programma scriveva accanto a ogni voce un totale fatto di importo
più IVA, **senza il contributo cassa**: 1.500 € diventavano 1.830 €. In fondo
invece cassa e IVA c'erano, e la somma delle righe non era il totale del
documento. Ora ogni voce ha le sue colonne nell'ordine in cui si applicano:

| | Importo | Q.tà | Imponibile | Cassa 4% | IVA 22% | Totale |
|---|---|---|---|---|---|---|
| A. Relazione geologica… | 1.500,00 | 1 | 1.500,00 | 60,00 | 343,20 | **1.903,20** |

e una riga *Totali* che somma le colonne. Cassa e IVA sono calcolate sul
totale del documento, come vuole il fisco, e poi ripartite sulle righe al
centesimo: la colonna dei totali somma **esattamente** il totale dovuto.

### Cosa è stato corretto nei testi dei modelli

- Le voci si numerano da sole (A, B, C…). Nell'architettonico tre voci si
  chiamavano «A» e il pagamento citava lettere che non tornavano; ora sono
  A–I e il pagamento le copre tutte (A–D alla consegna, E–I al saldo:
  **da verificare** che sia la suddivisione che intendete).
- La clausola degli artt. 1341–1342 citava due volte l'art. 9: i termini
  sono all'art. 8.
- Privacy: il rimando era all'art. 6 (obblighi) invece che all'art. 8
  (termini), e il Regolamento è il (UE) 2016/679.
- Recesso: gli importi sono all'art. 1, non all'art. 5.
- L'art. 11 si chiama «Comunicazioni e indirizzi» (le autorizzazioni sono il
  10 bis), e la PEC e il telefono del committente si riempiono da soli quando
  li conosciamo.
- Refusi: «alloggetto», «lesecuzione», «arti. 1341 c 1342», «legge il 27/2012».
- L'ultimo articolo, con l'approvazione specifica delle clausole (artt. 1341 e
  1342 c.c.), si intitola **ART. 12 APPROVAZIONI SPECIFICHE**.

## Proforma prima della fattura

Nella scheda **Fatturazione** di ogni commessa, e nella pagina *Da
fatturare*, ogni scaglione ha ora il pulsante 📄 accanto a 📥. Apre la
stessa finestra di revisione della fattura, con in più **N. proforma** e
**Data proforma**, e il pulsante **Proforma PDF**.

La proforma è lo stesso documento che diventerà la fattura — oggetto in
testa, servizi, spese anticipate art. 15, cassa, IVA, IBAN, scadenza — in
PDF, con la dicitura *«Documento privo di valore fiscale ai sensi dell'art.
21 del DPR 633/72. La fattura elettronica sarà emessa al ricevimento del
pagamento.»* Ha una numerazione sua (`2026/001`, `2026/002`…) che non
consuma i numeri delle fatture. Numero e data restano scritti sullo
scaglione («📄 proforma 2026/001 del 09/10/2026»); lo stato non cambia.

Quando il committente paga, dallo stesso scaglione si genera l'XML come
sempre: **il sistema di fatturazione non è cambiato**, la proforma ci si
mette davanti.

I PDF si scrivono nel browser con una libreria (pdfmake) che si scarica dal
CDN la prima volta che serve: senza connessione il gestionale lo dice invece
di bloccarsi.


**La fattura richiama la proforma.** Se per lo scaglione è stata fatta la
proforma, l'XML della fattura finale riporta nelle **note** (la `Causale`,
quella che si legge stampando la fattura) `Rif. proforma n. 2026/012 del
01/09/2026`, in fondo a quello eventualmente scritto in «Note in fattura». Se
la proforma non è stata fatta non si scrive niente (il numero solo *proposto*
nella finestra di revisione non conta). Le descrizioni delle righe restano
com'erano. La finestra di revisione mostra il riferimento sotto le note prima
di generare.

**Mai per gli enti pubblici.** Agli enti si manda una **bozza della fattura** da
controllare, non una proforma: nelle fatture PA il riferimento alla proforma non
compare (né nell'XML, né nella copia di cortesia, né in revisione), anche se una
proforma per quello scaglione fosse stata emessa. Le note scritte a mano restano.

### Intestata a chi paga, se non è il committente

Se paga la moglie, la sorella o la società del committente, nella finestra di
revisione si correggono nome, codice fiscale, indirizzo (o codice SDI, PEC):
un riquadro avvisa che il documento è intestato a una persona diversa dal
committente. Generando la proforma o la fattura **la modifica resta su quello
scaglione**: rigenerando lo stesso documento si ritrova, e chi paga compare
anche nella lista debitori e nella ricerca. La commessa e l'anagrafica del
cliente non cambiano; il pulsante **Torna al committente** annulla.

Per non appesantire il database si salvano **solo i campi che differiscono**
dal committente, in una colonna che resta vuota quando la fattura è intestata
a lui, cioè quasi sempre (migrazione
[`sql/043_intestatario_fattura.sql`](sql/043_intestatario_fattura.sql)).

### La pagina Proforma

Nel menu a sinistra, fra **Fatturazione** e **Preventivi**, c'è **📄 Proforma**:
le sole proforma mandate e non ancora diventate fattura (con *Anche già
fatturate* si vedono anche quelle), con in testa quante sono, quanto c'è da
incassare, quante sono state sollecitate e quante già fatturate. Si filtrano con
due tendine: **responsabile** della commessa (anche *Raggruppa per
responsabile*, o *Solo senza responsabile*) e **cliente** (l'intestatario della
proforma). Righe e pulsanti sono quelli di Fatturazione: solleciti, riapri la
proforma, fattura XML; un clic sulla riga apre lo scaglione.

I **riquadri in testa sono filtri**: un clic su *Proforma in attesa*,
*Scadute* (oltre i giorni di pagamento dalla data della proforma, quelli dei
Dati dello studio), *Sollecitate* o *Già fatturate* mostra solo quelle; un
secondo clic, o *Mostra tutte*, torna all'elenco completo. Si combinano con
responsabile e cliente.

Lo stato di uno scaglione con la proforma già mandata si legge **«Fattura da
emettere»** (in Proforma, in Fatturazione, nella ricerca, nella commessa, nella scheda
commessa stampata e nel report ISA):
«Da emettere» da solo sembrava riferito alla proforma.

### La pagina Fatture emesse

Nel menu, dopo **Proforma**, c'è **🧾 Fatture emesse**: le fatture di un **anno
solare** (per data della fattura, tendina *Anno*), in due elenchi — **Privati,
serie FE** e **Pubblica amministrazione, serie PA** — ciascuno in **ordine di
numero**, con data, intestatario, commessa e scaglione, imponibile, totale e
stato (incassata con la data, oppure emessa con solleciti e pulsante
*Incassata*). In testa: quante fatture e l'imponibile dell'anno, quante privati
e quante PA, quante da incassare e quante incassate; queste due caselle sono
filtri. Si filtra anche per responsabile e cliente. La serie si legge dal
numero (…/FE, …/PA); un numero senza serie va fra i privati, o fra la PA se la
commessa è di un ente pubblico. La pagina Fatturazione resta com'è.

Su ogni riga il pulsante **📄 PDF** riscarica la fattura in PDF come **copia di
cortesia** (numero, data, scadenza, dati della fattura elettronica: codice
ufficio o SDI, CIG, CUP, atto). I dati del committente sono quelli attuali della
commessa e dell'anagrafica; l'originale resta l'XML trasmesso allo SdI.

Anche in **Proforma** c'è la tendina dell'**anno** (della proforma).

### L'elenco delle proforma emesse

In testa a **Fatturazione**, subito sotto i numeri di sintesi, il riquadro
**📄 Proforma emesse in attesa di incasso** elenca le proforma scaricate: numero, data, commessa e
cliente, scaglione, totale e stato. Di base mostra quelle **la cui fattura non
è ancora stata emessa** — le richieste di pagamento in sospeso; il pulsante
*Anche già fatturate* le mostra tutte, con il numero della fattura in cui sono
diventate. Un clic sulla riga apre lo scaglione, 📄 riapre la proforma per
riscaricarla.

### I numeri in testa contano ogni somma una volta sola

Uno scaglione con la **proforma già emessa** e la fattura non ancora fatta è
una richiesta di pagamento in sospeso, come una fattura emessa. Per questo:

- **Emesse non incassate** comprende le fatture emesse **e** le proforma
  emesse senza fattura (sotto il totale: quante fatture, quante proforma);
- **Pronte da emettere**, **In attesa di maturare** e **Chieste dai tecnici**
  non le contano più;
- le stesse regole valgono per le tabelle: lo scaglione con proforma non sta
  più fra le pronte, fra quelle che matureranno né fra quelle chieste dai
  responsabili, ma in **📄 Proforma emesse in attesa di incasso**, da cui si
  genera la fattura quando arriva il pagamento (📥) e da cui si fanno i
  solleciti (🔔). Subito sotto c'è **📤 Fatture emesse in attesa di incasso**.

Prima la stessa somma compariva fra le pronte e, a parte, come proforma.

### Progetti per responsabile

In *Progetti*, accanto al filtro degli stati, c'è la tendina **👤**:
**Tutti i responsabili**, **Raggruppa per responsabile** (un titolo per
persona con le sue commesse sotto, in schede o in elenco, e in fondo
**Senza responsabile**), **Solo «nome»** oppure **Solo senza responsabile**.
Si combina con la ricerca, lo stato e attive/archiviate, e resta ricordata su
quel dispositivo.

### Fatturazione per responsabile

In alto in *Fatturazione* c'è la tendina **👤 Responsabile**, che usa il
*Responsabile* indicato nella commessa (la persona dello studio che la segue):

- **Tutti i responsabili**: la pagina come sempre.
- **Raggruppa per responsabile**: in ogni sezione — proforma emesse, fatture
  emesse, chieste dai responsabili, matureranno entro l'anno, dal prossimo,
  senza data — le righe stanno sotto il **nome del responsabile**, con il suo
  numero di scaglioni e il suo totale, e dentro per commessa. In fondo a ogni
  sezione il gruppo **Senza responsabile** raccoglie le commesse dove non è
  indicato nessuno.
- **Solo «nome»** oppure **Solo senza responsabile**: tutta la pagina (numeri
  in testa, anno fiscale, sezioni) conta solo quelle commesse.

Nella tendina compaiono solo i responsabili che hanno commesse **con scaglioni
di fatturazione**. Scegliendo una persona si vedono anche solo le ore e le
parcelle degli esterni delle sue commesse; se le sue commesse non hanno
scaglioni lo dice in cima, con il loro elenco.

La scelta resta ricordata su quel dispositivo. Per mettere o cambiare il
responsabile: commessa → *Modifica* → *Responsabile*.

### L'ordine della pagina Fatturazione

Dall'alto: la ricerca e i numeri di sintesi, poi **📄 Proforma emesse in
attesa di incasso**, **📤 Fatture emesse in attesa di incasso** (solo le
fatture: le proforma stanno sopra), le **richieste dei responsabili**, poi
quello che resta da fatturare diviso per anno: **⏳ entro il 31/12 dell'anno
in corso**, **📅 dall'anno prossimo** e **❓ senza data prevista — da
inserire** (solo scaglioni senza proforma né fattura). In fondo il
controllo contratto/fatturazione e le parcelle degli esterni.

### Niente più «Pronta da emettere»

Lo stato «Pronta» diceva che uno scaglione era maturato; poi sono arrivate
la richiesta del responsabile (chi, quando, con quali note) e la data
prevista, che decide sezione e anno, e «Pronta» era diventato un doppione.
Ora gli scaglioni aperti sono tutti **da emettere**, e quello che si può
fatturare subito è una **richiesta di fatturazione** («📣 Chieste dai
responsabili»), che venga da una persona o da sola:

- **chiusa la fase** a cui lo scaglione è agganciato, lo scaglione diventa
  una richiesta con la nota «Fase «…» completata il …»;
- **registrato un SAL** di direzione lavori, la quota che matura nasce come
  richiesta;
- in tutti e due i casi, se la data prevista manca o è più avanti, diventa
  **oggi**.

Se la fase **si riapre** (non è più completata), o lo scaglione viene
**staccato** da quella fase, la richiesta automatica sparisce (migrazione
047); quelle fatte da una persona restano sempre.

È una regola del database (migrazione 045): vale anche per un browser rimasto
aperto sulla versione di prima. I 13 scaglioni che erano «pronti» sono
diventati «da emettere» con la loro data; i 2 maturati per la chiusura di una
fase sono diventati richieste. In testa alla pagina non c'è più il numero
«Pronte da emettere».

### L'anno fiscale, per competenza

Sotto i numeri di sintesi c'è il riquadro **📅 Anno fiscale** (quello in
corso; con ◀ ▶ si passa all'anno prima o dopo). Divide gli scaglioni per
**anno di competenza** — lo stesso dell'ISA — in sette caselle, con
l'imponibile e quanti sono:

1. **totale di competenza dell'anno** (vedi sotto);
2. **di competenza dell'anno, da fatturare nell'anno**: non ancora
   fatturati, ma con la proforma mandata o con la data prevista entro il
   31/12 — da fatturare e quindi da incassare. **La data prevista decide**,
   anche per gli scaglioni «pronti»: uno pronto con la data a giugno
   dell'anno dopo sta nella casella dell'anno dopo;
3. **di competenza dell'anno, fatturato e incassato**;
4. **di competenza dell'anno, fatturato e non ancora incassato**;
5. **di competenza dell'anno, da fatturare l'anno dopo o più avanti**: con la
   data prevista oltre il 31/12;
6. **di competenza dell'anno, data prevista da inserire**: aperti, senza
   proforma e **senza data prevista** (pronti compresi). Non si indovina in
   che anno cadranno: la casella è rossa finché ce n'è, e il suo elenco dice
   quali completare;
7. **di competenza dell'anno successivo**, tutto.

La prima casella, **Totale di competenza dell'anno**, mette insieme tutto
quello dell'anno: già fatturato (incassato e non) più da fatturare, entro
l'anno e dopo. **Ogni casella si clicca**: sotto compare l'elenco degli
scaglioni che la compongono, raggruppati per commessa in ordine di codice,
con stato e importi; il clic su una riga apre lo scaglione, sull'intestazione
la commessa. Di nuovo clic sulla casella (o ✕) e l'elenco sparisce.

In testa il totale dell'anno. Le regole sono quelle del Report
incassi, quindi i numeri tornano fra le due pagine. Gli scaglioni aperti
senza anno di competenza né date non stanno in nessun anno: una riga sotto
dice quanti sono.

### Il fatturato per anno

Sotto le cinque caselle, e nel **Report incassi** (riepilogo e tabella), il
**fatturato per anno della fattura**: per l'anno in corso e per ogni anno a
venire,

- **già fatturato**: fatture emesse o incassate con la data nell'anno;
- **da fatturare (previsto)**: nell'anno in corso gli scaglioni con la
  proforma mandata o con la data prevista entro il 31/12 (anche passata:
  sono in ritardo, restano qui); negli anni dopo quelli con la data
  prevista in quell'anno (anche se già pronti);
- **totale** imponibile e lordo.

Gli scaglioni aperti senza data prevista e senza proforma (anche se pronti)
sono in una riga a parte, «Senza data prevista»: finché non si indica la
data non si sa in che anno cadranno. Nel report c'è anche la tabella
«Competenza dell'anno — data prevista da inserire». Nel riepilogo del report c'è anche la riga
«Fatturato totale dell'anno (emesso + da emettere entro il 31/12)».


**Perché il totale dell'anno non coincide con l'Anno fiscale.** Sotto la tabella
un riquadro spiega la differenza fra il totale dell'anno qui (per **data della
fattura**) e la **competenza** dello stesso anno nell'Anno fiscale, voce per
voce: più gli scaglioni di altre competenze fatturati (o da fatturare)
quest'anno, meno quelli di questa competenza fatturati in anni passati o che si
fattureranno dopo. La somma delle voci è esattamente la differenza.

Il riquadro **Totale di competenza** dice anche **quando** quel lavoro è stato
o sarà fatturato: «fatturato nel 2025», «fatturato nel 2026», «da fatturare nel
2026», «da fatturare dal 2027», «senza data prevista», ciascuno con il suo
importo.

**Una fattura emessa non può essere di competenza di un anno dopo** la sua data:
lo scaglione (anche le singole voci) non si salva, e se capita nei dati
l'elenco «Numeri e date delle fatture da verificare» lo segnala.

Per non confondere i due conti, ogni tabella porta la sua etichetta colorata:
**PER COMPETENZA** (viola: Anno fiscale, ISA, competenza nella lista debitori) e
**PER DATA DELLA FATTURA** (verde acqua: Fatturato per anno). Il riquadro della
differenza è giallo, e la stessa spiegazione compare nella stampa della lista
debitori, sopra la tabella del fatturato per anno.

### Anteprima PDF della fattura

Nella finestra di **revisione** (quella da cui si fanno proforma e XML) c'è
**👀 Anteprima PDF fattura**: la fattura come uscirà — numero, data, cliente,
voci, cassa, IVA o split payment, totali — con la scritta **BOZZA** di traverso
e l'avviso che non ha valore fiscale. Sotto i dati del destinatario porta i
**dati della fattura elettronica**: per un ente pubblico codice univoco ufficio,
CIG, CUP, atto di affidamento (tipo, numero, data) e scissione dei pagamenti;
per un privato il codice destinatario SDI (o la PEC). Gli stessi dati dell'ente
compaiono anche sulla proforma a un ente pubblico. Serve a rileggerla o farla vedere prima
di generare l'XML; non registra niente. I pulsanti in fondo alla finestra stanno
su due righe (strumenti sopra, documenti sotto), così nessuno sporge.

### Raggruppate per commessa

In ogni tabella della pagina Fatturazione (proforma emesse, fatture emesse,
richieste, pronte, matureranno) gli scaglioni sono **raggruppati per
commessa**: una riga d'intestazione con 📁 codice e nome della commessa,
cliente, quanti sono e quanto fanno in tutto; sotto, gli scaglioni nel loro
ordine. Le commesse si susseguono **in ordine di codice** (2022_20, 2024_38,
2026_16…); quelle senza codice in fondo. Il clic sull'intestazione apre la
commessa, quello su uno scaglione apre lo scaglione. La ricerca resta un
elenco unico.

### Dalla fatturazione alla commessa e all'anagrafica

Fatturando ci si accorge che manca il CAP, la P.IVA o il codice SDI. Per
correggerlo senza cercare la commessa:

- nelle tabelle di Fatturazione, il clic sulla riga **📁** d'intestazione
  della commessa la apre (scheda Fatturazione); se dopo il nome compare un
  **!** arancione al committente mancano dati (passandoci sopra si vede
  quanti). Nei risultati della ricerca c'è il pulsante 📁 accanto al nome;
- nella scheda dello scaglione e nella revisione Proforma/XML, in basso, ci
  sono **📁 Commessa** e **✏️ Anagrafica**. Nello scaglione, se mancano dati,
  un riquadro in alto li elenca con **Completa l'anagrafica**.

*Anagrafica* apre la scheda del cliente in **Clienti** (la correzione passa da
sola a tutte le sue commesse e fatture); se la commessa non è collegata a un
cliente dell'anagrafica, apre **Modifica commessa**. Dopo aver salvato si
riapre lo scaglione o la proforma: i dati sono quelli corretti.

### Cercare una fattura o una proforma

La sezione del menu si chiama ora **Fatturazione** (prima *Da fatturare*). In
cima c'è una casella **Cerca**: numero di fattura (es. *77/FE*), numero di
proforma, commessa (nome o codice), cliente, descrizione dello scaglione o dei
servizi, data, importo. Cerca in **tutti** gli scaglioni, anche quelli già
incassati e delle commesse archiviate; più parole restringono. Mentre si cerca
il resto della pagina si toglie di mezzo, svuotata la casella torna.

## Costi generali dello studio

Non tutto quello che lo studio paga appartiene a una commessa: la consulenza
per il sistema qualità, le bollette, l'affitto, gli abbonamenti e la
manutenzione dei programmi, le assicurazioni, le quote dell'Ordine. Queste
spese hanno una pagina loro: **Amministrazione → Costi generali**.

Ogni costo ha una **categoria** (sistema qualità, consulenze, utenze e
bollette, affitto, software e abbonamenti, computer e manutenzione,
assicurazioni, formazione, ordini e casse, veicoli, cancelleria, banca, altro),
una descrizione, il fornitore (quelli già usati vengono proposti), l'importo,
la data e se è già stato pagato.

In cima alla pagina si sceglie l'anno e si legge:

- **quanto è costato lo studio** in quell'anno, quanto è già stato pagato e
  quanto resta da pagare;
- **dove vanno i soldi**: le categorie dalla più pesante, ognuna con la sua
  quota da pagare;
- l'elenco delle voci, con **Segna pagato** direttamente sulla riga.

L'**anno di competenza** è un campo suo, come per l'ISA: la bolletta di
dicembre pagata a gennaio si scrive col 2025 e resta nel 2025. Se non lo si
indica vale l'anno della data.

> **Chi li vede.** Solo chi tiene l'amministrazione: gli amministratori e chi
> ha il contrassegno *vede tutte le commesse*. Il blocco è nel database (regole
> RLS della migrazione 031), non solo nell'interfaccia: un collaboratore non li
> legge nemmeno interrogando Supabase direttamente.

### Costi che si ripetono ogni anno: software, assicurazioni, abbonamenti

Nel modulo del costo ci sono la **scadenza del pagamento** e la spunta
**🔁 Si ripete ogni anno**. Passata la scadenza (o, senza, la data) di un
costo ricorrente, il gestionale prepara da solo quello dell'anno dopo: stesso
importo, fornitore e categoria, date spostate di un anno, **da pagare**,
collegato al precedente. Se si riapre il gestionale dopo molto tempo prepara
tutte le rate mancanti, fino alla prima con la scadenza nel futuro. Una rata
non si crea mai due volte, nemmeno con due persone collegate insieme (lo
impedisce il database, migrazione
[`sql/042_costi_ricorrenti.sql`](sql/042_costi_ricorrenti.sql)). Nella lista
dei costi ogni voce mostra 🔁 *annuale* e, se non pagata, la scadenza (in
rosso se passata); le rate dell'anno in corso non pagate entrano nella lista
debitori.

## ISA: il quadro C si compila da sé

Ogni anno il modello ISA (EK23U, studi tecnici) chiede, per ognuna delle
tipologie da **C01 a C29**, quanti incarichi e che percentuale del lavoro
rappresentano. Quelle percentuali si ricostruivano a fine anno rileggendo le
fatture una per una e decidendo a posteriori a quale casella apparteneva
ciascuna: un lavoro lungo, fatto quando i dettagli si sono dimenticati.

**La tipologia si sceglie quando si sa**: alla firma del contratto, mentre si
predispongono gli scaglioni. Nel modulo dello scaglione ci sono due tendine —
*Tipologia ISA* e *Anno di competenza* — e le stesse due su **ogni servizio
elencato**, perché lo stesso acconto può coprire progettazione e direzione
lavori, che sono caselle diverse. Quando ci sono i servizi, vince quello scritto
sul servizio.

L'**anno di competenza non è per forza quello della fattura**: un acconto
incassato a gennaio può essere competenza dell'anno prima. Per questo è un campo
suo e non una data dedotta.

### Obbligatori: senza, lo scaglione non si salva e la fattura non si fa

Le due tendine in alto nello scaglione — *Tipologia ISA* e *Anno di
competenza* — sono **obbligatorie**:

- **Salva** rifiuta lo scaglione se ne manca una, e dice quale.
- **Proforma / fattura XML**: se lo scaglione non è classificato non si apre la
  revisione; si apre invece lo scaglione, da completare.
- **+ Saldo** non salva più alla cieca: apre lo scaglione già compilato
  (descrizione, importo), con la tipologia dell'ultimo scaglione della commessa
  proposta; si conferma e si salva.
- **Chiedi fatturazione → nuovo scaglione** chiede anche lì tipologia e anno.
- Gli scaglioni che nascono da soli (dall'atto del contratto, dal preventivo,
  dal modello 30/40/30) prendono la tipologia dell'ultimo scaglione
  classificato della commessa e l'anno in corso; se la commessa non ne ha
  ancora, vanno completati prima di fatturarli.

Gli scaglioni già esistenti senza tipologia restano come sono finché non li si
apre: alla prima modifica, o alla prima fattura, va scelta.

### Voci di anni diversi fatturate in date diverse

Se i servizi di uno scaglione sono di **anni di competenza diversi**, sotto
la data prevista compare un riquadro con una riga per anno (con il suo
importo) e una **data prevista per ciascun anno**. La riga dell'anno dello
scaglione è la «Data prevista» stessa.

Una fattura ha una data sola: se le date sono **diverse**, salvando lo
scaglione **si divide** — le voci del suo anno restano, quelle di ogni altro
anno con una data diversa diventano uno scaglione a sé («… — competenza
2027»), con la loro data, la tipologia ISA delle voci e l'anno. Prima di
dividere il gestionale chiede conferma. Con la **stessa data** (o senza data)
resta una fattura sola, con le voci dei due anni. Così Report incassi, anno
fiscale e fatturato per anno contano ogni parte nell'anno giusto.

Si può solo finché lo scaglione è da emettere o pronto: con la proforma o il
numero di fattura il documento è già uno.

### Dal 2027 il numero di fattura porta l'anno

Lo stesso numero torna ogni anno (il 59/FE del 2026 e quello del 2027 sono
due fatture diverse, ed è normale). Per non confonderle, **dal 2027** il
numero proposto ha l'anno in fondo: **001/FE/27**, **001/PA/27** (fatture ai
privati e alla PA, due serie separate), con il contatore che riparte da 001
ogni anno. Resta sempre modificabile. Fino al 2026 il formato non cambia.
Il controllo dei doppioni guarda il numero **e l'anno della data della
fattura**: stesso numero in anni diversi non è un doppione.

### Numeri e date delle fatture da verificare

In fondo a Fatturazione, se ce ne sono, il riquadro rosso **Numeri e date
delle fatture da verificare** elenca: scaglioni non emessi che hanno un
numero di fattura, numeri usati su due documenti dello stesso anno, fatture
emesse o incassate senza numero, incassi datati prima della fattura, fatture
datate nel futuro. Il clic apre lo scaglione, dove lo stesso avviso è in
alto. Salvando:

- uno scaglione «da emettere» o «pronto» con un numero: il gestionale chiede
  se toglierlo (con la data della fattura) — un numero vale solo per una
  fattura emessa;
- una fattura emessa o incassata con un numero già usato nello stesso anno
  da un'altra: chiede conferma prima di salvare.

### La tipologia ISA in alto e quella dei singoli servizi

Nello scaglione la **tipologia ISA** e l'**anno di competenza** si scelgono in
alto. Se lo scaglione elenca dei servizi:

- il pulsante **⇩ Applica tipologia e anno a tutti i servizi** li stende su
  tutte le voci (tranne le spese anticipate art. 15, che non ne hanno);
  accanto si legge se le voci sono tutte uguali o se qualcuna è diversa;
- le voci nuove nascono già con la tipologia e l'anno scelti in alto;
- cambiando la scelta in alto la seguono le voci vuote o rimaste uguali alla
  scelta di prima; quelle **differenziate a mano restano come sono**;
- salvando, una voce rimasta senza tipologia prende quella dello scaglione.

Così chi ha voci tutte della stessa casella non deve ripeterla, e chi deve
distinguere (progettazione e direzione lavori nello stesso acconto) cambia
solo la voce che serve.

### Il pulsante ISA

**Contano tutte le fatture emesse o incassate di quell'anno**: l'anno è
quello di competenza scritto sullo scaglione (o sul singolo servizio) e, per
le fatture di prima che fosse obbligatorio, quello della data della fattura.
Gli scaglioni ancora da emettere
o solo pronti non sono compensi fatturati e restano fuori dalle percentuali.
Sotto la tabella si legge quanto vale quello che ha la stessa competenza ma
non è ancora fatturato, così a fine anno si vede cosa manca. Prima entravano
anche questi: nel 2026 più di 370.000 € di lavoro non fatturato spostavano le
percentuali.

Nella pagina **Da fatturare**, in alto a destra. Si sceglie l'anno e compare il
quadro C già fatto:

| | Tipologia | Incarichi | Importo | Attività % |
|---|---|---|---|---|
| **C02** | Progettazione opere pubbliche | 12 | 52.340,00 € | 52,34 % |
| **C06** | Progett. esecutiva privata — fino a 51.646 | 21 | 5.000,00 € | 5,00 % |
| | **Totale** | **34** | **100.000,00 €** | **100,00 %** |

Le due colonne di destra sono quelle da ricopiare sul modello. Si stampa.

Tre cose che vale la pena sapere su come sono calcolate:

- **Incarichi**: quante commesse *diverse* hanno almeno una voce di quella
  tipologia nell'anno. La stessa commessa conta una volta per ogni casella che
  tocca, ma una volta sola nel totale.
- **Attività %**: la quota di importo sul totale dell'anno, **aggiustata perché
  la somma faccia esattamente 100,00** come pretende il modello. Arrotondando
  ogni quota per conto suo verrebbe 99,99 o 100,01; il resto si assegna alle
  voci che hanno perso di più nell'arrotondamento, e sposta al massimo un
  centesimo per voce.
- Gli importi sono **imponibili**: le anticipazioni art. 15 non sono compensi e
  restano fuori, e le fatture annullate pure.

> **Quello che non è classificato viene detto, non nascosto.** Se ci sono voci
> senza tipologia, in cima compare quante sono, quanto valgono e da quali
> commesse: restano fuori dai totali, quindi le percentuali non le comprendono.
> Una percentuale calcolata su metà dei dati è peggio di nessuna percentuale.

### Spese collaboratori esterni

Il geologo, il collaudatore, l'acustico non mandano ore: mandano una parcella.
Nella scheda **Ore** di ogni commessa c'è il riquadro **Spese collaboratori
esterni**, con chi, quanto, quando — e la cosa che prima non aveva risposta:
**se è già stata pagata.** In testa si legge il totale sulla commessa, quanto è
già uscito e quanto resta.

Si segna pagata **con un click** (`Segna pagata`), e la data la mette il
gestionale a oggi; per una data diversa si apre la registrazione. Si torna
indietro con lo stesso click al contrario.

> **Il costo pesa sulla commessa dal momento in cui lo registri, pagato o no.**
> Aspettare il pagamento per contarlo farebbe sembrare la commessa più
> redditizia di quello che è, e te ne accorgeresti al bonifico. Il pagamento
> dice solo se i soldi sono già usciti dalla cassa — e c'è un controllo che
> verifica proprio questo: segnare pagata una parcella non sposta di un euro il
> costo né il margine.

### Quello che esce, su tutto lo studio

La pagina **Da fatturare** dice quanto deve entrare. Ma su una commessa i soldi
si muovono nei due sensi, e il geologo va pagato che il committente abbia
saldato o no. Sotto i riquadri delle fatture c'è ora l'altra metà:

| | |
|---|---|
| **Totale affidato agli esterni** | quanto è stato dato fuori, in tutto |
| **Già pagato** | quanto è uscito dalla cassa |
| **Ancora da pagare** | quanto deve ancora uscire |

E sotto, l'elenco delle parcelle in sospeso **raggruppate per commessa**,
ordinate da chi deve di più, con chi va pagato e da quanto tempo aspetta.
Toccando una riga si apre la commessa.

### Spese anticipate per il committente (art. 15)

Bolli del Genio civile, bolli del Comune, visure al catasto, diritti di
segreteria: soldi che lo studio tira fuori di tasca **in nome e per conto del
cliente** e che il cliente restituisce. Non erano scritti da nessuna parte — chi
fatturava doveva ricordarsele, e quando se ne dimenticava una quella era persa.

Nella scheda **Fatturazione** di ogni commessa c'è ora l'elenco, con `＋ Spesa`
per aggiungerne una: tipo (bolli Genio, bolli Comune, catasto, spese e diritti
Comune, *altro — specificare*), importo, data, e note interne che restano fra
voi. In testa al riquadro si legge sempre **quanto c'è ancora da farsi
restituire**.

**Finiscono da sole sulla prima fattura che generi**, con la dicitura di legge:

```
DESCRIZIONE                                             IMPORTO  Q.TÀ  IVA   TOTALE
A. rilievo geometrico confermativo                     1.000,00 €  1  22% 1.220,00 €
Spese anticipate esenti IVA art. 15 DPR 633/72 — Bolli     32,00 €  1   0%    32,00 €
Spese anticipate esenti IVA art. 15 DPR 633/72 — diritti…  24,50 €  1   0%    24,50 €
```

**Niente IVA e niente cassa**: le anticipazioni in nome e per conto stanno fuori
dalla base imponibile (art. 15, comma 1, n. 3 del DPR 633/72). In fattura sono
righe ad aliquota zero con natura `N1` — escluse ex art. 15 — e si sommano solo
al totale del documento. La base su cui si calcola il contributo cassa resta il
**solo compenso**. Trattarle come un compenso significherebbe pagare IVA e cassa
su soldi che non sono un ricavo: un costo vero, ogni volta.

Dal momento in cui il file viene generato, ogni spesa **resta attaccata a quella
fattura**: non torna sulla successiva e, finché la fattura è emessa, non si può
più modificare, perché cambierebbe il totale di un documento già trasmesso. Non
si può né dimenticarne una né metterla due volte.

**Se la fattura va rifatta, rimettila «da emettere».** Le sue spese tornano
libere: aprendone una puoi correggerla, eliminarla oppure usare **Togli da
questa fattura** per lasciarla alla prossima. Anche nella finestra di revisione
le spunte tornano attive su tutte. Poi rigeneri l'XML: la fattura torna emessa e
le spese che contiene tornano fisse.

**Una spesa aggiunta dopo aver generato il file** non si perde: rigenera l'XML
dalla stessa fattura e la trovi nella finestra di revisione, nel riquadro
*Spese anticipate art. 15*, già spuntata e con l'avviso «ci sono spese
registrate dopo l'ultima generazione». Il file nuovo le contiene tutte; quelle
già entrate prima restano fisse. Se invece quella spesa la vuoi far pagare con
la fattura successiva, **togli la spunta**: resta da farsi restituire e va sulla
prossima. Le fatture incassate o annullate non prendono più spese nuove.

Le spese possono essere quante vuoi: ognuna esce sulla sua riga `N1`, e il
riepilogo `N1` ne porta la somma.

Il modello è la parcella 47 dello studio, che questa riga la fa da anni: un
controllo confronta la riga che generiamo con la sua — quantità, aliquota,
natura.


#### Anche quando le si scrive fra i servizi dello scaglione

Nella pratica le spese si scrivevano spesso come **servizi** dello scaglione
(«SPESE DIRITTI DI SEGRETERIA COMUNE … ANTICIPATI PER VS. CONTO»): così
finivano nell'imponibile, con cassa e IVA. Ora ogni servizio ha la spunta
**Spesa anticipata per il cliente — esente IVA art. 15 DPR 633/72**, che si
mette **da sola** quando la descrizione parla di diritti di segreteria, marca
da bollo, bolli, tributi o diritti catastali, o di spesa «anticipata» (si può
sempre togliere o mettere a mano). Le righe spuntate:

- non entrano nell'imponibile dello scaglione, né in cassa e IVA, né nel
  quadro ISA (non chiedono tipologia e anno);
- in **fattura XML** e in **proforma** vanno fra le spese anticipate, con la
  dicitura *Spese anticipate esenti IVA art. 15 DPR 633/72* e natura **N1**;
- si sommano al totale del documento e a quello da incassare.

Migrazione [`sql/040_spese_art15_nei_servizi.sql`](sql/040_spese_art15_nei_servizi.sql):
aggiunge la spunta, fa sommare all'imponibile solo i compensi e segna le righe
già scritte che si riconoscono, **solo sugli scaglioni non ancora emessi** — le
fatture già mandate restano come sono.

### La premessa: l'oggetto in testa, senza importi

La **Descrizione** dello scaglione — «Art. 1 OGGETTO DEL SERVIZIO SU IMMOBILE
SITO IN…» — diventa la **prima riga della fattura**, sopra le voci che costano,
e esce senza prezzo, senza quantità, senza aliquota:

```
DESCRIZIONE                                    IMPORTO  Q.TÀ  IVA    TOTALE
Art. 1 OGGETTO DEL SERVIZIO SU IMMOBILE SITO IN VIA…
A. rilievo geometrico confermativo             250,00 €   1   22%   305,00 €
B. verifica di conformità strutturale        2.250,00 €   1   22% 2.745,00 €
```

*Come si ottiene una riga senza numeri*: **con la quantità a zero.**

Nel tracciato FatturaPA prezzo unitario, prezzo totale e aliquota sono
obbligatori su ogni riga — una riga senza importi non esiste. Ma la **quantità è
facoltativa**, e messa a zero i programmi di fatturazione riconoscono la riga
come descrittiva e stampano la sola descrizione a tutta larghezza: niente
prezzo, niente quantità, niente aliquota.

L'aliquota resta quella delle altre righe, e **il totale non si muove di un
centesimo**. Con la fattura a voce unica la premessa non compare: la descrizione
*è* la riga.

Non è una deduzione, è copiato da una parcella dello studio scritta dentro
FatturaElettronica APP:

| riga | quantità | prezzo | IVA | come esce nel documento |
|---|---|---|---|---|
| `ART.1 - Immobile sito in…` | **0,00** | 0,00 | 22% | **nuda, a tutta larghezza** |
| `Redazione di descrittiva…` | 1,00 | 0,00 | 22% | `0,000 € 1 22% 0,00 €` |

Stesso prezzo, stessa aliquota: l'unica differenza è la quantità. Quella
parcella sta in `test/riferimenti/parcella_47.xml` (dati del committente
sostituiti) e un controllo confronta riga per riga la premessa che generiamo con
la sua: se un domani cambiasse il modo di scriverla, si vedrebbe subito che non
somiglia più a quella che funziona.

> **Strada già provata e scartata:** mettere l'aliquota a zero con natura `N2.2`
> per far uscire la riga fuori campo IVA. Non serve — i numeri il documento li
> stampa lo stesso — e in più aggiunge ai totali due righe di esenzione IVA che
> non c'entrano niente. Non rifarla.

### Nelle note va solo quello che scrivi tu

`Causale` è il campo che i programmi di fatturazione mostrano come **«Note»**:
lo legge il committente. Il gestionale se lo componeva da solo — ci metteva
l'oggetto dell'incarico e il riferimento alla commessa — e il risultato era che
in fattura compariva **sempre** una nota che nessuno aveva scritto e nessuno
poteva togliere.

Ora sullo scaglione c'è una casella **«Note in fattura — le legge il
committente»**. In `Causale` va quello che c'è scritto lì dentro, e nient'altro.
Vuota, il documento esce **senza note**, che è il caso normale.

Tre caselle, tre destinatari diversi, nessuna che si travasa nell'altra:

| Casella | Dove si scrive | Chi la legge |
|---|---|---|
| **Note in fattura** | scaglione (scheda Fatturazione) | il committente |
| **Note interne** | scaglione (scheda Fatturazione) | solo voi |
| **Nota per l'amministrazione** | «Chiedi di fatturare» | voi e chi fattura |

Nella finestra di revisione la stessa casella si rilegge e si corregge per
l'ultima volta prima di generare il file.

> **L'oggetto dell'incarico non compare più da solo nel documento.** Prima
> apriva le note; ora, se lo vuoi in fattura, hai due strade: scriverlo nella
> casella *Note in fattura*, oppure — meglio — lasciarlo dire alle descrizioni
> dei servizi, che sono la parte del documento fatta apposta per raccontare cosa
> si è fatto.

### Esportazione XML per FatturaElettronica APP

Il gestionale genera il file **FatturaPA 1.2 (FPR12)** da trascinare nella
funzione *"Importa e salva fatture"* di
[FatturaElettronica APP](https://www.fatturaelettronica-app.it/), che accetta file
`.xml` e `.p7m`. Non serve alcuna API: così nessuna credenziale finisce nel file
HTML, che è pubblico per costruzione.

L'XML prodotto è validato contro lo **schema ufficiale dell'Agenzia delle
Entrate** dalla suite `test/fattura.js` in sette varianti: con contributo cassa,
con ritenuta d'acconto, con PEC al posto del codice destinatario, con l'IBAN nei
dati di pagamento, verso la Pubblica Amministrazione con CIG/CUP e split payment,
con più servizi elencati, e con le modifiche fatte a mano in revisione.

### In fattura non esce niente di scritto per uso interno

`Causale` è il campo che i programmi di fatturazione mostrano come «note»: **lo
legge il committente**. Ci va il riferimento alla commessa (nome e codice, che
le righe non portano) e nient'altro, a meno che tu non scriva qualcosa nel campo
**Causale in fattura** della finestra di revisione — l'unico campo del
gestionale che dichiara di essere letto dal cliente, e che nasce vuoto a ogni
fattura.

Restano fuori, per costruzione:

| Campo | Dove si scrive | Chi lo legge |
|---|---|---|
| **Note interne** | modulo dello scaglione | solo voi |
| **Nota per l'amministrazione** | «Chiedi di fatturare» | solo voi e chi fattura |
| **Causale in fattura** | finestra di revisione | il committente |

Sono due bug corretti, non una precauzione teorica. Nel primo ci finiva
l'oggetto del servizio, che in mancanza di una dicitura d'incarico è la
descrizione dello scaglione: la stessa frase usciva due volte nello stesso
documento. Nel secondo — introdotto nel correggere il primo — ci finivano le
note dello scaglione e la nota della richiesta di fatturazione: su una commessa
reale è arrivato al documento un «chiedi a Giorgio le spese catastali» scritto
per l'amministrazione. **Nessun campo pensato per parlare fra colleghi finisce
in fattura da solo.**

### Il gestionale non trasmette allo SdI

Il pulsante 📥 **scarica un file**, e finisce lì. Non c'è nessuna chiamata di
rete verso l'esterno: la trasmissione al Sistema di Interscambio la fa
FatturaElettronica APP dopo l'importazione, ed è lei a gestire firma, ricevute e
conservazione sostitutiva.

È una scelta, non un pezzo mancante: trasmettere allo SdI richiede credenziali, e
questo gestionale è un unico file HTML pubblico con la chiave Supabase in chiaro
dentro. Metterci credenziali fiscali significherebbe regalarle a chiunque apra il
sorgente.

> Alla generazione dell'XML lo scaglione passa a **emessa**. In quel momento hai
> però soltanto scaricato un file: se lo SdI dovesse scartare la fattura, il
> gestionale non lo verrebbe a sapere. Qui "emessa" significa *XML prodotto e
> passato al software di fatturazione*, non *accettata dallo SdI*.

### Il nome del file non si ripete mai

Nome file e `ProgressivoInvio` devono essere **unici per chi trasmette**: è così
che lo SdI riconosce un invio già fatto, e i software di fatturazione fanno lo
stesso in importazione.

Il progressivo lo assegna il database (migrazione 016), una volta sola per
fattura, e resta scritto sulla riga. Rigenerando l'XML dello stesso documento si
riusa il suo numero — è la stessa fattura — mentre una fattura nuova ne prende
uno mai usato. La finestra di revisione mostra il nome del file prima di
generarlo.

> Prima della 016 il progressivo era una variabile tenuta in memoria dal browser,
> **azzerata a ogni ricaricamento della pagina**. Due fatture generate in due
> momenti diversi uscivano quindi con lo stesso nome file: il software di
> fatturazione le leggeva come un documento già importato e non proponeva più
> l'invio. Se hai file già prodotti con quel difetto, rigenerali dopo la 016.

### Prima di generare: la finestra di revisione

Il pulsante 📥 non produce più il file di slancio: apre una **finestra di
revisione** con tutto quello che finirà nell'XML in campi modificabili — numero,
data, imponibile, oggetto, dati del committente, CIG, CUP, atto di affidamento,
aliquote, regime IVA, IBAN, giorni di pagamento. Il riepilogo degli importi si
ricalcola mentre si scrive, e in fondo c'è l'anteprima dell'XML.

Serve perché un dato sbagliato scoperto dopo l'invio allo SdI non si corregge
più: si emette una nota di credito. Meglio trenta secondi di controllo prima.

Le modifiche valgono **per quel file** e non riscrivono la commessa: il caso
tipico è l'oggetto adattato a questo stato di avanzamento, che non deve cambiare
l'incarico. Fanno eccezione numero e data della fattura, che tornano sullo
scaglione perché è quello che si rilegge poi negli elenchi. Un pulsante
*Ripristina i dati della commessa* annulla tutte le correzioni.

Finché manca qualcosa di obbligatorio il pulsante *Genera XML* resta disattivato
e la finestra elenca esattamente cosa manca.

### Fatturare a una stazione appaltante

Nel modulo di creazione commessa la casella **"Il committente è un ente
pubblico"** apre il blocco dei dati che servono solo alla PA. Cambia parecchio
rispetto a una fattura fra privati:

| | Privato | Ente pubblico |
|---|---|---|
| Formato di trasmissione | FPR12 | **FPA12** |
| Destinatario | codice SDI, 7 caratteri | **Codice Univoco Ufficio, 6 caratteri** |
| CIG e CUP | non previsti | **CIG obbligatorio**, CUP se il progetto ne ha uno |
| IVA | incassata da noi | **scissione dei pagamenti**: la versa l'ente |

**Il Codice Univoco Ufficio è la chiave.** Digitandolo, denominazione, codice
fiscale, partita IVA, indirizzo, CAP, comune, provincia e PEC del committente si
compilano da soli:

1. prima si guarda nel **registro dello studio** (gli uffici già usati);
2. se non c'è, si chiede all'**Indice della PA** (IPA, AgID — dati pubblici,
   licenza CC-BY 4.0) e l'ufficio trovato entra nel registro.

Si riempiono i campi **vuoti**. Se un campo è già scritto e l'IPA dice
altro (es. una PEC diversa), un riquadro lo segnala e il pulsante **Usa i dati
dell'ente** lo sostituisce: chi ha scritto a mano decide. Se il codice non
esiste nell'IPA lo si dice; se l'IPA non risponde si compila a mano.

Funziona in tre punti:
- **Nuova / Modifica commessa**, campo *Codice Univoco Ufficio*;
- **Nuova / Modifica commessa**, campo *Codice destinatario SDI*: un codice
  di **6** caratteri è di un ufficio pubblico (quelli dei privati ne hanno 7),
  quindi si spunta da sola «ente pubblico», il codice passa al suo campo e
  l'ente si compila;
- **Clienti**, campo *Codice SDI*: con 6 caratteri la scheda si compila.

Il browser non può interrogare l'IPA direttamente: lo fa la piccola funzione
`ipa` su Supabase ([`supabase/functions/ipa/index.ts`](supabase/functions/ipa/index.ts)),
riservata agli utenti collegati, in sola lettura, senza chiavi né segreti.
Per ripubblicarla: `supabase functions deploy ipa` (con la verifica del login
attiva, che è l'impostazione predefinita).

Il codice identifica l'*ufficio*, non l'ente: lo stesso comune ha spesso più
uffici con codici diversi, ed è per questo che va chiesto insieme all'incarico.
Se non lo si conosce si cerca su [indicepa.gov.it](https://indicepa.gov.it).

**CIG e CUP sono ora due campi separati** — prima erano un campo solo. Sono cose
diverse: il CIG identifica la procedura di affidamento (10 caratteri), il CUP il
progetto di investimento pubblico (15 caratteri), e in fattura vanno in due
elementi distinti. La migrazione 011 separa da sola i valori già inseriti
insieme, ma **solo quando è certa**: interviene se la stringa contiene esattamente
due gruppi, uno di 10 e uno di 15 caratteri. In ogni altro caso lascia tutto
com'è, da sistemare a mano — meglio un dato da correggere che un dato spostato
male.

Serve anche il **riferimento all'atto di affidamento** (determina, contratto o
ordine, max 20 caratteri): non è un capriccio, è lo schema — CIG e CUP viaggiano
dentro il blocco del documento correlato, che senza il riferimento al documento
non è valido. Senza, i codici non si possono proprio trasmettere.

**L'oggetto del servizio** della commessa si incolla dal disciplinare
d'incarico: è la dicitura che l'ente si aspetta di rileggere in fattura.

**La prima riga della fattura è però la descrizione dello scaglione**, come la si
legge e la si corregge in Fatturazione: ogni acconto ha la sua («…_1 ACCONTO»,
«…_2 ACCONTO»). Prima vinceva sempre la dicitura dell'incarico, uguale per tutti
gli scaglioni, e la descrizione corretta nello scaglione non arrivava all'XML.
Le due cose sono **la stessa**: se in revisione si corregge «Oggetto del
servizio», appena si esce dal campo la correzione diventa la descrizione dello
scaglione, e nell'elenco si legge quello che va in fattura (un campo svuotato non
cancella la descrizione). Il tasto **Usa la dicitura dell'incarico** rimette con
un clic quella della commessa, anche sullo scaglione; se lo scaglione non ha
descrizione la si usa da sola.

> **Il copia-incolla da Word è gestito.** I campi di testo della FatturaPA
> accettano solo Latin-1: lettere accentate sì, ma virgolette curve (`’` `“` `”`),
> trattini lunghi (`—`) e puntini di sospensione (`…`) no — esattamente i
> caratteri che Word mette al posto di quelli battuti. Vengono convertiti da soli
> nell'equivalente battibile, e gli a capo appiattiti. Senza questo passaggio una
> dicitura incollata dall'incarico farebbe scartare la fattura per un motivo
> incomprensibile a chi la emette.

### Due conti correnti: ordinario e sisma

Lo studio incassa su due conti: uno **dedicato alla ricostruzione post-sisma** e
uno per tutto il resto. Le somme non devono mescolarsi, perché la rendicontazione
del contributo guarda i movimenti di quel conto.

Se l'IBAN lo sceglie una persona al momento di emettere la fattura, prima o poi
finisce sul conto sbagliato e correggerlo costa una nota di credito. Per questo la
scelta si fa **una volta sola, all'apertura della commessa**: nel modulo di
creazione c'è la casella *Lavoro di ricostruzione post-sisma*, e sotto compare
subito l'IBAN che verrà usato. Da lì in poi ogni fattura di quella commessa esce
con il conto giusto, senza che nessuno debba ricordarselo.

L'IBAN scelto è ripetuto in chiaro in due punti dove serve vederlo: nella scheda
**Anagrafica** della commessa e nel riquadro *Dati per la fattura elettronica*
della scheda **Fatturazione**, accanto a un'etichetta che dice se si tratta del
conto sisma o di quello ordinario.

Prima di generare l'XML l'IBAN viene **verificato formalmente** (lunghezza, paese,
resto 1 sul modulo 97). Non dice che il conto esiste, ma intercetta una cifra
sbagliata prima che finisca su una fattura già trasmessa allo SdI, quando l'unico
rimedio è la nota di credito.

> Il blocco `STUDIO` in cima a `index.html` è **già compilato** con i dati dello
> studio: STUDIO TECNICO SCS SRL STP, P.IVA 02077580435, sede in Recanati (MC),
> iscrizione REA MC-279947, e i due IBAN (ordinario e sisma). Resta da aggiungere,
> se lo si vuole esporre in fattura, il capitale sociale.
>
> Il codice univoco `N92GLON` e la PEC dello studio sono conservati nella
> configurazione ma **non entrano nelle fatture emesse**: servono da comunicare ai
> fornitori, perché in una fattura in uscita il codice destinatario è quello del
> cliente.
>
> I valori sono impostati per una **S.r.l. tra Professionisti**:
> regime ordinario `RF01`, contributo integrativo Inarcassa `TC04` al 4% soggetto
> a IVA, **nessuna ritenuta d'acconto** (le società di capitali non vi sono
> soggette). **Fai verificare la configurazione al tuo commercialista**: il
> gestionale calcola quello che gli dici, non stabilisce il trattamento fiscale.

I dati fiscali del committente (partita IVA o codice fiscale, sede, codice
destinatario SDI o PEC) si compilano nella scheda della commessa.

---


#### Fatture di sole spese, privati senza codice SDI

- Uno scaglione fatto **solo di spese anticipate** (il rimborso dei diritti di
  segreteria, per esempio) si fattura e si mette in proforma: nessuna riga di
  compenso a zero, solo le spese esenti con natura N1.
- Nel riepilogo IVA delle spese esenti c'è il riferimento normativo
  *Escluse ex art. 15 DPR 633/72*.
- Un **privato senza partita IVA**, senza codice SDI né PEC, non blocca più la
  fattura: parte con codice destinatario **0000000** e lo SdI la mette
  nell'area riservata del cliente; la revisione ricorda di mandargli una copia
  di cortesia. Per chi ha la partita IVA codice o PEC restano obbligatori.

Verificato generando, sui dati reali, XML e proforma di tutti gli scaglioni
aperti e validandoli con lo **schema ufficiale FatturaPA 1.2.2**: tutti quelli
con i dati completi sono validi e i totali di XML e proforma coincidono. Per
ripetere la verifica: `XSD_FATTURAPA=/percorso/Schema_del_file_xml_FatturaPA_v1.2.2.xsd node test/fattura.js`
(lo schema importa `xmldsig-core-schema.xsd`, da tenere nella stessa cartella).

## Da iPad e da iPhone

**Su iPad si lavora**, non si consulta soltanto: la barra laterale resta dov'è
in tutte le posizioni — anche sull'iPad mini in verticale, che è il più stretto
—, le linguette della commessa si raggiungono tutte e le finestre ci stanno
nello schermo. Non serve fare niente di diverso da come si fa al computer.

**Su iPhone si consulta comodamente.** Sotto i 760 punti di larghezza — cioè
ogni iPhone, e nessun iPad — la barra laterale non ci starebbe: si mangiava 224
dei 320 punti di un iPhone SE, lasciandone 96 al lavoro vero. Diventa quindi un
**cassetto**: lo apri col pulsante ☰ in alto a sinistra, si richiude da solo
appena scegli dove andare, e il contenuto prende tutta la larghezza.

Sempre sotto quella soglia: i moduli passano a una colonna sola, le file di
pulsanti vanno a capo invece di finire oltre il bordo, e i campi di testo
salgono a 16 punti — sotto quella misura Safari di iOS ingrandisce la pagina da
solo appena tocchi una casella, e poi tocca a te rimpicciolirla a mano.

L'altezza della pagina è misurata in `dvh` e non in `vh`: su Safari di iPhone e
iPad `100vh` vale l'altezza dello schermo *senza* la barra degli indirizzi, che
però c'è, e il fondo della pagina finisce sotto il bordo visibile. È il motivo
per cui dal telefono le ultime voci del menu non si raggiungevano.

Tutto questo è verificato a ogni modifica da `test/mobile.js` su sei schermi.

## Edilizia privata: il percorso completo

Il percorso privato copre l'intervento di rilievo dallo stato legittimo
all'agibilità: **16 fasi e circa 130 attività**, con tutte le discipline che il
committente si aspetta di trovare — architettonico, strutture, impianti,
energetica, acustica, barriere architettoniche, sicurezza.

L'ordine delle fasi è esso stesso un'informazione, e i test lo verificano:

1. **Incarico e fattibilità** — CDU, vincoli, fattibilità, disciplinare
2. **Stato legittimo e rilievo** — accesso agli atti, art. 9-bis, tolleranze art. 34-bis, eventuale sanatoria art. 36-bis
3. **Indagini e diagnosi** — geologia, materiali, impianti esistenti
4. **Preliminare e verifiche urbanistiche** — parametri, RAI, oneri, gialli e rossi
5. **Dati definitivi e firme** — qui si firmano *tutte* le procure, in una sola seduta
6. **Pareri e autorizzazioni** — paesaggistica, Soprintendenza, VVF, idrogeologico, acustica…
7. **Progetto architettonico** — l'elenco degli elaborati a corredo del titolo
8. **Strutture e pratica sismica** — artt. 93/94, denuncia c.a.
9. **Impianti** — elettrico, termomeccanico, idrico, gas, FV, VMC
10. **Energetica e rinnovabili** — relazione ex L.10, requisiti minimi, obbligo FER 60%
11. **Requisiti acustici passivi**
12. **Sicurezza in progettazione** — PSC e fascicolo
13. **Presentazione del titolo**
14. **Avvio del cantiere** — notifica preliminare, denuncia c.a., amianto, terre e rocce
15. **Direzione lavori**
16. **Fine lavori, collaudi e agibilità** — collaudo statico, APE, DOCFA, poi agibilità

**Le firme stanno al punto 5, non alla fine.** Le procure per le piattaforme si
generano prima delle istanze agli enti, che sono a loro volta pratiche
telematiche: ogni procura vale per un solo procedimento (art. 1392 c.c.), quindi
si firmano tutte insieme in una convocazione sola.

### Il Salva Casa è dentro il percorso

La L. 105/2024 ha riscritto proprio i passaggi iniziali, e il percorso li segue:
lo **stato legittimo** nella nuova formulazione dell'art. 9-bis c. 1-bis, le
**tolleranze costruttive** dell'art. 34-bis scaglionate per soglie di superficie,
la **sanatoria dell'art. 36-bis** con doppia conformità attenuata per le
difformità parziali, e le deroghe ad altezze e superfici per l'**agibilità**
dell'esistente.

### Le pratiche escono già in ordine di esecuzione

Il catalogo conta ora **43 pratiche**, ciascuna con un numero d'ordine, e
l'elenco le mostra in sequenza invece che per nome dell'ente. Non è estetica:
sbagliare l'ordine è la causa più comune di cantieri fermi.

- accesso agli atti e CDU **prima** di progettare
- eventuale sanatoria **prima** del nuovo titolo
- pareri vincolanti (paesaggistica, Soprintendenza, VVF, idrogeologico) **prima**
  del titolo edilizio — un titolo depositato senza nasce inefficace
- deposito sismico **dopo** il titolo ma **prima** dell'inizio lavori
- collaudo statico, DOCFA e APE **prima** dell'agibilità, che li richiama

La migrazione 013 riallinea anche le pratiche già create nelle commesse aperte
prima, altrimenti resterebbero in ordine casuale per sempre.

### Ogni elaborato dice cosa deve contenere

Come per il PFTE pubblico, le attività che corrispondono a un elaborato portano
il riferimento normativo e un campo **"cosa deve contenere"**, consultabile dalla
riga di checklist. Vale per la relazione di calcolo (compreso il giudizio
motivato di accettabilità dei risultati, quello che manca più spesso), per la
relazione ex L.10, per il PSC, per la tavola dei gialli e rossi, per la SCIA di
agibilità e per un'altra ventina di voci.

Anche qui: **sintesi operative, non testo di legge**, con il richiamo esatto alla
norma perché il riscontro sia immediato.

## Contratto e integrazioni

L'importo della commessa era un campo solo, scritto a mano. Ma un incarico quasi
mai resta quello di partenza: il committente chiede una prestazione in più, si
concorda un atto aggiuntivo, l'importo cresce. Riscrivere quel campo faceva
sparire la storia — quanto era l'incarico originario, che cosa è stato aggiunto,
quando e per quale accordo — e soprattutto **non produceva le fatture
corrispondenti**: quelle andavano ricordate a mente.

Nella scheda **Fatturazione**, in testa, c'è ora **Contratto e integrazioni**:
una riga per ogni atto.

| Tipo | Quando si usa |
|---|---|
| **Incarico originario** | l'atto di partenza, uno solo |
| **Integrazione** | prestazioni aggiuntive richieste in corso d'opera |
| **Riduzione** | uno stralcio, con importo negativo |

Ogni atto ha oggetto, importo, data, riferimento (preventivo, delibera,
protocollo) e uno **stato**: *proposto*, *accettato*, *rifiutato*. Solo gli atti
**accettati** concorrono all'importo — un'integrazione proposta e non firmata non
è ancora denaro, e il riquadro lo dice a parte.

### L'importo se lo calcola il gestionale

Dal primo atto registrato, **l'importo della commessa è la somma degli atti
accettati** e lo tiene il database: nel modulo della commessa il campo diventa di
sola lettura, perché non c'è più niente da scrivere a mano e quindi niente da
disallineare.

Le commesse che di atti non ne hanno tengono l'importo scritto a mano, come hanno
sempre fatto: gli atti sono una scelta, commessa per commessa. Registrando
l'incarico originario, l'importo già presente viene **ereditato** — è quello che
il committente ha firmato, riscriverlo sarebbe solo lavoro in più.

### E le fatture

Salvando un atto nuovo, la spunta **«Crea subito lo scaglione di fatturazione»**
genera la fattura corrispondente, già agganciata all'atto. Da lì in poi segue la
strada normale: si può chiedere all'amministrazione di emetterla, si può
suddividere in acconti.

Il riquadro dice, atto per atto, **quanto è già in fatturazione e quanto resta**:
così alla domanda «questa integrazione l'abbiamo poi fatturata?» si risponde
guardando, non ricordando.

## «Questa si può fatturare»

Gli scaglioni si predispongono a inizio commessa secondo contratto: acconto,
secondo acconto, saldo. Poi qualcuno deve accorgersi che uno è maturato e dirlo
a chi fattura. Quel passaggio non stava da nessuna parte — avveniva a voce, e
quando non avveniva la fattura restava lì per settimane.

Chi lo sa è il responsabile della commessa, che però non fattura; chi fattura
non segue i lavori e non può indovinare.

### Come funziona

Nella scheda **Fatturazione** della commessa, il pulsante 📣 accanto a ogni
scaglione ancora aperto — o **Chiedi di fatturare** in testa alla scheda. Si
apre una finestra che chiede:

- **quale scaglione**, scelto fra quelli aperti del contratto. Se serve
  fatturare qualcosa che il contratto non aveva previsto (una variante, una
  prestazione aggiuntiva), c'è **Nuovo scaglione** e lo si descrive lì: viene
  creato già come richiesta, da emettere con la data di oggi;
- una **nota per l'amministrazione**: riferimenti, SAL, prescrizioni sul
  documento.

Alla conferma succedono tre cose:

1. lo scaglione va fra le **richieste di fatturazione**, con scritto **chi**
   l'ha chiesto, **quando** e **con quali note** (se la data prevista manca o
   è più avanti, diventa oggi);
2. parte una **notifica nel gestionale** a chi emette le fatture — gli
   amministratori e chi ha il contrassegno *«vede tutte le commesse»*;
3. si apre il programma di posta con la **mail già scritta** a
   `amministrazione@studiotecnicoscs.com`: commessa, committente, CIG e CUP se
   il committente è pubblico, importi calcolati (imponibile, cassa, IVA, netto),
   l'avviso sull'IBAN dedicato se è un lavoro sisma, le note e chi ha chiesto.

Il gestionale non spedisce niente da solo: apre la posta con tutto compilato,
così la mail parte dalla casella di chi la manda e resta nei suoi inviati.

### Dove le vede chi fattura

In **Da fatturare**, le richieste stanno **in cima e in una sezione a parte** —
sono l'unica cosa in quella pagina che qualcuno ha esplicitamente chiesto di
fare — con il nome di chi ha chiesto, la data e la nota sotto ciascuna riga.

La richiesta **si chiude da sola** quando la fattura viene segnata come emessa:
nessun secondo pulsante da ricordarsi di premere.

## Chi vede quali commesse

Fino alla migrazione 018 **tutti vedevano tutto**. Le tabelle nascevano con
`for select ... using (true)`, quindi chiunque avesse un accesso allo studio
poteva leggere ogni commessa: importi, dati fiscali dei committenti, fatture,
conversazioni. E non era un problema di interfaccia risolvibile nascondendo una
voce di menu — **la chiave anon sta dentro `index.html`, che è pubblico**, e con
quella si interroga l'API direttamente.

### La regola

**Si vede una commessa quando ci si lavora.** Basta un solo aggancio:

- un'attività assegnata;
- la verifica di un'attività;
- la responsabilità di una fase o di una pratica;
- ore registrate su quella commessa;
- esserne responsabile o averla creata.

E da quel momento la si vede **per intero**: chi lavora a una fase deve poter
capire dove si colloca, e nascondergli il resto della commessa non protegge
nessuno. Gli **amministratori** vedono tutto.

### L'eccezione dichiarata

Chi tiene l'amministrazione emette fatture di commesse su cui non ha mai
lavorato. Per questo c'è il contrassegno **«Vede tutte le commesse dello
studio»** sulla scheda utente, che un amministratore accende da **Utenti**.
Nessuno se lo può dare da solo, e sulla propria scheda il campo è bloccato —
come il ruolo.

### Dove è applicata

Nel **database**, con le politiche RLS: `projects`, `tasks`, `commessa_fasi`,
`commessa_pratiche`, `commessa_fatture`, `commessa_sal`, `commessa_varianti`,
`time_entries`, `files`, gli eventi delle pratiche, i messaggi delle attività e
l'anagrafica clienti. Anche la **scrittura** segue la lettura: non si modifica
ciò che non si vede, quindi indovinare un id non serve a niente.

L'interfaccia si limita a spiegarlo: in **Progetti**, a chi non vede tutto,
compare la nota che dice perché l'elenco è corto. La protezione non sta lì.

### Verificarlo

Non fidarti: [`sql/998_verifica_visibilita.sql`](sql/998_verifica_visibilita.sql)
crea due utenti e due commesse di prova, interroga il database come ciascuno di
loro e ripulisce tutto. Su Supabase basta entrare con due utenti diversi e
guardare l'elenco delle commesse.

## Modificare una commessa già avviata

Il modulo della commessa ha **tre passi anche in modifica**: dati, percorso di
lavoro, condizioni. Il percorso non si sceglie una volta per sempre — a metà
commessa ci si accorge che serve la pratica sismica, o che il vincolo
paesaggistico non c'era.

Il pulsante **Salva Modifiche** è disponibile da subito: per correggere un nome
non si deve attraversare tutto il modulo.

### Cosa succede a fasi e attività

Al passo 3, invece del totale, si vede la **differenza**:

- **Verrà aggiunto** — fasi, attività e pratiche che il nuovo percorso prevede e
  che non ci sono. Le aggiunte partono sempre: aggiungere è sicuro.
- **Non è più previsto** — voci generate dal template che il nuovo percorso non
  contempla più, **mai avviate e senza conversazioni**. Restano dove sono a meno
  che tu non spunti *«Rimuovi anche queste voci»*, e in quel caso viene chiesta
  conferma.
- **Resta comunque** — quello che non si tocca nemmeno chiedendolo.

Quattro cose sono **intoccabili**, sempre:

| | Perché |
|---|---|
| Le attività aggiunte a mano | Non le ha scritte un generatore, le ha scritte una persona |
| Quelle già avviate o chiuse | C'è del lavoro dentro |
| Quelle con una conversazione | Qualcuno ci ha ragionato sopra |
| Le pratiche già inviate o protocollate | Esistono fuori dal gestionale |

Salvare due volte non crea doppioni: il confronto è per titolo dentro la fase,
quindi ciò che c'è già viene riconosciuto.

Se una commessa vecchia non ha il percorso registrato, viene **riconosciuto
dalle fasi che ha**: senza, il passo 3 mostrerebbe l'intera checklist come «non
più prevista», che è il modo peggiore di aprire un modulo.

## Vedere le commesse: schede o elenco

In **Progetti** l'interruttore in alto a destra passa fra le due viste. Le
**schede** vanno bene finché le commesse sono poche; quando crescono serve
l'**elenco**, con le colonne su cui si ragiona davvero — avanzamento, chi la
segue, importo, fine prevista, quante cose sono in ritardo — e l'ordinamento
cliccando l'intestazione (un secondo clic inverte il verso). La scelta resta
come l'hai lasciata: è una preferenza di chi guarda, non un filtro da rifare
ogni volta.

### Il codice commessa

L'elenco parte ordinato per **codice commessa crescente** — `2025_32`, `2026_01`,
`2026_06` — perché è l'ordine con cui lo studio nomina il proprio lavoro:
ritrovare *2026_06* è più rapido che cercare un nome.

L'ordinamento è **naturale, non alfabetico**: `2026_9` sta prima di `2026_10` e
non dopo, e `2026_6` finisce dove finirebbe `2026_06`. Chi non ha ancora un
codice va in fondo, segnalato in rosso.

Il codice è **obbligatorio**. Per una commessa nuova viene già proposto il primo
libero dell'anno nel formato `ANNO_NN`, così l'obbligo non costa niente. Due
commesse non possono averlo uguale: lo impedisce l'applicazione al salvataggio e
lo impedisce il database con un indice unico — spazi e maiuscole non fanno un
codice diverso. Le commesse vecchie senza codice non bloccano nulla: l'elenco le
segnala e si sistemano una alla volta.

## Ore e collaborazioni

Nella scheda **Costi - redditività** di ogni commessa si registrano due cose
diverse. La scheda la vedono solo amministratori e commercialista: i
collaboratori registrano le loro ore da *Oggi* o da *Ore registrate*, e le
parcelle degli esterni non le vedono (063).

**Ore di una persona dello studio.** Si sceglie **chi** ha fatto il lavoro —
prima venivano attribuite d'ufficio a chi stava compilando, che è il modo più
rapido di far risultare una persona sola al lavoro su tutto. Il campo propone te
e si cambia con un clic.

**Costo di un collaboratore esterno.** Il geologo, il collaudatore, l'acustico
non mandano ore: mandano una parcella. Si registrano con **nome e costo
totale** — i nomi già usati vengono riproposti — e le ore restano a zero, perché
quello che pesa è l'importo.

Le parcelle degli esterni **entrano nel costo della commessa** e quindi nella
Redditività: tolgono capienza esattamente come le ore di chi sta in studio. Le
trovi come voce a sé, distinta dalla *quota dei soci* e dal *costo interno*,
perché non sono né l'una né l'altro: sono una spesa in più.

**Ogni registrazione si riapre e si corregge**, o si elimina. Basta cliccarci
sopra, nella scheda *Costi - redditività* della commessa o in *Ore registrate*.

## Da dove vengono le ore

Tre fonti, in ordine di precedenza. Sopra c'è sempre il dato che qualcuno ha
scritto a mano, sotto quello che si ricava da solo.

**1. Le ore registrate** sulla commessa. Se qualcuno le registra valgono quelle:
è il dato vero e batte tutto.

**2. Le ore effettive scritte sulla fase**, in *Avanzamento*, vista *Dettagliata*. Chi le compila sta
dicendo «questa fase è costata tanto», e il calcolo automatico si fa da parte per
quella fase. È la via d'uscita quando il calcolo non somiglia a com'è andata
davvero, e non costringe a registrare le ore una per una — che è esattamente ciò
che nessuno fa.

**3. Il calcolo automatico**, per tutto il resto. Nessuno registra le ore tutti i
giorni, e se il conto dipendesse solo da quelle una commessa lavorata per mesi
risulterebbe costata zero.

### Come lavora il calcolo automatico

L'unità di misura è la **fase**, non la singola spunta. Una fase ha un periodo:

- dalla **data di inizio** — quella che si scrive in *Avanzamento* quando la fase
  viene assegnata — al giorno in cui viene **chiusa**;
- se è ancora aperta, il periodo arriva **a oggi**: il lavoro in corso sta
  costando adesso;
- si contano i **giorni feriali** di quel periodo, da 8 ore l'uno (configurabile
  in `STUDIO.oreGiorno`). **Sabato e domenica non contano.**

Contano solo le fasi **avviate o concluse**. Le date che il template scrive alla
generazione sono un piano, non un consuntivo: se bastassero quelle, una commessa
appena creata risulterebbe subito costata mesi di lavoro. Lo stato della fase si
aggiorna da solo quando si spuntano le attività, quindi è un fatto e non una
previsione.

### A chi va quel tempo

A chi ha in carico le attività della fase — **tutte**, non solo quelle già
spuntate: chi ha in mano un elaborato ci sta lavorando anche prima di poterlo
dichiarare finito. L'ordine è:

1. l'**assegnatario** dell'attività;
2. se l'attività non è assegnata, il **responsabile della fase**;
3. solo in ultima istanza, chi l'ha **spuntata**.

Il terzo gradino è l'ultimo apposta. Chi spunta è spesso soltanto chi passa la
checklist — tipicamente sempre la stessa persona — ed è il motivo per cui prima
il costo di tutte le commesse finiva addosso a lei sola.

### Il lavoro senza un nome sopra

Quando un'attività non è assegnata a nessuno **e** la fase non ha un
responsabile, il costo finiva su chi aveva messo la spunta — sempre la stessa
persona, quella che passa la checklist. La Redditività mostrava un socio che
lavorava a tutto e gli altri fermi, che non è quello che succede.

Ora quel lavoro **si divide in parti uguali fra i soci tecnici**. Non è una
stima migliore — non sappiamo chi l'ha fatto — ma è onesta: dice «lo ha fatto lo
studio» invece di dire il nome sbagliato. E il totale non cambia: quattro
persone al 25% fanno la stessa giornata di una al 100%.

Chi sia un socio tecnico non lo decide il ruolo: c'è un contrassegno sulla
scheda utente, **«Socio tecnico — riceve una quota»**. Chi tiene
l'amministrazione ne resta fuori anche se è amministratore del gestionale —
assegnargli un quarto di ogni fase falserebbe sia il suo costo sia quello degli
altri. La migrazione lo imposta la prima volta sugli amministratori che non
vedono tutte le commesse; da lì in poi lo si corregge da **Utenti**.

L'ordine resta questo, dal più preciso al meno:

1. l'**assegnatario** dell'attività;
2. il **responsabile della fase**;
3. i **soci tecnici**, in parti uguali;
4. solo se non c'è nemmeno un socio contrassegnato, chi ha messo la spunta.

### Chi lavora e chi verifica: 70/30

Un'attività ha due caselle: **Assegnata a** — chi la fa — e **Verifica /
approva**. Quando sono due persone diverse il lavoro non è di una sola:

- **70% a chi la svolge** (l'assegnatario);
- **30% a chi la verifica**.

Chi verifica ci mette del tempo, ma non la giornata intera di chi ha prodotto
l'elaborato: attribuire tutto all'uno o all'altro falserebbe entrambi i costi.
Le due quote sommate fanno **una giornata sola**: il costo della commessa non
cresce, cambia solo a chi viene imputato. Se la casella della verifica è vuota,
o è la stessa persona, l'attività vale per intero a chi l'ha portata avanti.

Le percentuali sono in `STUDIO.quotaLavoro` e `STUDIO.quotaVerifica`. La modale
dell'attività dice, sotto le due caselle, come si dividerà il costo — così chi
assegna vede subito l'effetto sulla Redditività.

### Nessuno lavora più di una giornata al giorno

È la regola che tiene in piedi tutti i numeri. In un giorno una persona può avere
aperte più fasi, anche di commesse diverse: **la sua giornata si divide fra
quelle**. Se i pesi sommano meno di uno ognuno prende il suo; se sommano più di
uno si riducono in proporzione.

Senza questa divisione la stessa giornata verrebbe contata per intero su ogni
commessa, e sommando le commesse verrebbero fuori settimane da quaranta giorni:
numeri che non reggono il confronto con la realtà e che renderebbero inutile
l'intera pagina.

**È il motivo per cui due giorni feriali possono non fare sedici ore.** Se in
quei due giorni chi ci lavora aveva aperte altre fasi, la giornata si è divisa
fra tutte. Il riquadro in *Avanzamento* lo dice per esteso: quanto varrebbe la
fase se fosse l'unica, con quante altre fasi ha condiviso le giornate, e che
scrivere le **ore effettive** è la via per imporre il numero giusto.

Da qui una cosa a cui fare attenzione: **una fase lasciata aperta continua ad
accumulare giornate**, e le toglie a tutte le altre. Se una fase supera la sua
fine prevista il riquadro lo segnala e invita a chiuderla. Le fasi di una
commessa **archiviata o completata** smettono da sole di maturare: si fermano
alla data di fine della commessa.

### Chiudendo una fase si chiude quello che contiene

Spuntare una fase e lasciarci dentro dieci attività «da fare» è una
contraddizione che si paga sullo **Scadenzario**: continuerebbero a comparire
come arretrati, e chi guarda quella pagina smetterebbe di fidarsene.

Segnando una fase come **completata** — dalla sua finestra o dal comando in
blocco — vengono spuntate anche le attività aperte che contiene. Prima di farlo
il gestionale dice quante sono e chiede conferma.

Tre limiti, voluti:

- **solo in avanti**: riaprire una fase *non* riapre le attività, perché quello
  sarebbe cancellare un lavoro fatto davvero;
- **le pratiche verso gli enti non si toccano**: «rilasciata» è un fatto che
  dipende dall'ente, non una casella da spuntare. Restano nello Scadenzario
  finché non arriva il provvedimento;
- **niente riguarda il costo**: la Redditività calcola sul periodo della fase,
  non sulle singole spunte, quindi chiudere a cascata non gonfia niente.

Per le commesse **chiuse prima di questa regola** non serve toccare nulla:
Scadenzario, Oggi, Firme e i contatori dei ritardi **ignorano le attività di una
fase completata o non applicabile**, anche se nel database sono rimaste aperte.

### Una scadenza è tale solo se è di qualcuno

Generare una commessa crea più di cento attività, ognuna con una data calcolata
dal template. Se comparissero tutte, lo Scadenzario diventerebbe un muro di date
che non riguardano ancora nessuno — e chi lo guarda smetterebbe di fidarsene,
che è il modo peggiore di perdere una scadenza vera.

Quindi **una data diventa una scadenza solo quando qualcuno se ne sta
occupando**. Basta uno di questi tre:

| Cosa fai | Effetto |
|---|---|
| Assegni la **fase** a una persona (⚙ sulla fase) | tutte le sue attività diventano scadenze di quella persona |
| Assegni la **singola attività** | diventa una scadenza sua |
| Metti qualcuno a **verificarla** | idem |

Assegnare la fase è la strada normale: una mossa e l'intero blocco entra nello
Scadenzario, senza passare sulle attività una per una. Filtrando per persona
escono anche le attività che le toccano *perché è sua la fase*, non solo quelle
assegnate a mano — nella colonna di destra il nome porta la dicitura `· fase`,
così si distingue da un'assegnazione puntuale.

La data intanto **resta scritta e visibile** sull'attività: serve a pianificare.
Semplicemente non viene segnata in rosso, non entra nei contatori «in ritardo» e
non accende il pallino nel menu.

Il lavoro nascosto non sparisce in silenzio: in cima allo Scadenzario c'è
sempre scritto **quante attività hanno una data ma nessuno che se ne occupi**, e
come farle comparire. Se la pagina è vuota, quella riga dice se è vuota perché
non c'è niente da fare o perché non è ancora stato assegnato niente.

### La fine della commessa segue le sue fasi

La fine prevista si scriveva una volta, all'apertura della commessa, e poi
restava lì. Ma il lavoro si ripianifica: si sposta la fine di una fase, se ne
aggiunge una che va oltre, il committente chiede una variante. La commessa
continuava a dire la data vecchia e — peggio — **a segnalarsi come scaduta in
rosso subito dopo che avevi aggiornato le fasi**.

Una data rossa che rossa non è costa più di quanto sembri: chi guarda l'elenco
impara a ignorare il rosso, e il giorno che una commessa è davvero in ritardo
non se ne accorge nessuno.

Ora **una commessa non può finire prima del lavoro che contiene**: la fine
prevista viene portata avanti fino all'ultima fase, ogni volta che una fase
nasce, cambia data, o viene generata da un template. Il gestionale te lo dice
quando succede.

Con tre limiti, tutti voluti:

- **Solo in avanti, mai indietro.** Se le fasi finiscono *prima* della data di
  commessa non si tocca niente: quel margine — il tempo per la consegna, per il
  collaudo, per il committente che deve firmare — è una scelta di chi l'ha
  scritta, e non spetta al gestionale toglierlo. Si corregge solo la
  contraddizione.
- **Le commesse chiuse non si toccano.** Su una commessa completata o
  archiviata la fine prevista è un dato storico: sistemare un'ora o una nota su
  una fase di un lavoro finito non deve riscriverne la data di chiusura.
- **Togliere una fase non accorcia la commessa**, per la stessa ragione del
  primo punto.

La regola sta nel database (trigger della migrazione 025), quindi vale per
chiunque scriva — e la migrazione **sistema una volta sola le commesse già in
contraddizione**, elencandole mentre lo fa. L'app applica la stessa regola in
memoria, così la data si aggiorna sotto gli occhi senza aspettare un
ricaricamento.

### Più fasi insieme

A fine commessa si chiudono cinque fasi in fila, e aprire cinque volte la stessa
finestra per cambiare la stessa cosa è tempo buttato. In **Avanzamento** ogni
fase ha una casella a sinistra: si spuntano quelle che interessano e si dice una
volta sola che cosa devono diventare — *Completata*, *In corso*, *Non avviata*,
*Non applicabile*.

Due cose che il comando rispetta:

- una fase **già chiusa tiene la sua data di completamento**, non viene spostata
  a oggi — altrimenti si sposterebbe in avanti il periodo su cui si calcola il
  costo;
- le **attività aperte restano aperte**: cambiare lo stato della fase non le
  spunta, e se poi ne spunti una lo stato torna a essere quello che risulta
  dalle attività.

### Le quattro caselle in Avanzamento

Dentro ogni fase, sopra l'elenco delle attività:

| Casella | A cosa serve |
|---|---|
| **Data inizio** | da qui parte il conteggio dei giorni feriali |
| **Fine prevista** | la scadenza pianificata della fase |
| **Ore stimate** | il preventivo interno. **Non entra nel costo**: serve a vedere lo scostamento fra quanto si era previsto e quanto è venuto fuori |
| **Ore effettive** | quante ore la fase è costata davvero. Se c'è, **vince sul calcolo automatico** e si divide fra chi ha partecipato secondo gli stessi pesi 70/30 |

Sotto le caselle il riquadro dice sempre da dove escono le ore — periodo, giorni
feriali, totale — e **a chi vanno**, persona per persona. Se non va a nessuno lo
dice in rosso: vuol dire che le attività non sono assegnate e la fase non ha un
responsabile.

La stima resta una stima, e l'interfaccia lo dice sempre: ogni riga indica se le
ore sono **registrate**, **stimate** o **forzate sulla fase**, e la pagina spiega
in cima da dove vengono i numeri.

Nella scheda di ogni commessa c'è **Dove è andato il tempo**: giorni, ore e costo
fase per fase, con chi ci ha lavorato e per quanti giorni. È lì che si vede se
una fase è costata più di quanto valeva.

### «Il costo orario gliel'ho messo, ma dice che manca»

Il costo è **storicizzato**: vale da una data in avanti, e la casella *In vigore
dal* propone oggi. Chi imposta i costi adesso li fa quindi decorrere da adesso —
e tutto il lavoro precedente conta **zero**, con la Redditività che mostra
commesse più redditizie di quanto siano.

La Redditività lo dice per nome: chi, da quando lavora, da quando è coperto. La
scheda utente propone già la data giusta e ha un pulsante che porta indietro la
decorrenza in un clic. Non crea un secondo periodo — sarebbe un secondo costo
contemporaneamente in vigore, che il database giustamente rifiuta: **corregge
l'inizio di quello esistente**.

Regola pratica: quando aggiungi una persona, fai decorrere il suo costo da
**quando ha cominciato a lavorare**, non da oggi.

## Violazioni alle norme sismiche

Template dedicato alla sola regolarizzazione sismica dell'esistente, separato
dai percorsi di progetto perché ha un'altra logica: non si costruisce, si
dimostra.

Il percorso si biforca su **tre casi**, che si scelgono fra le condizioni della
commessa e che hanno presupposti, documenti ed esiti diversi:

| Caso | Riferimenti | In sostanza |
|---|---|---|
| **Tolleranze costruttive** | art. 34-bis DPR 380/2001 · art. 12-bis L.R. Marche 1/2018 | Scostamenti entro le soglie. In zona sismica l'ammissibilità richiede anche l'attestazione di conformità alle norme tecniche per le costruzioni |
| **Parziale difformità o variazione essenziale** | art. 36-bis DPR 380/2001 · art. 12-ter L.R. Marche 1/2018 | Accertamento di conformità con doppia conformità **attenuata**: urbanistica al momento della domanda, edilizia all'epoca |
| **Assenza di titolo o totale difformità** | art. 36 DPR 380/2001 · art. 12-quater L.R. Marche 1/2018 | Doppia conformità **piena**. Il caso più stretto: l'ammissibilità del titolo sismico postumo va verificata caso per caso |

Le dieci fasi seguono l'ordine in cui il lavoro si fa davvero: incarico e
inquadramento, ricostruzione documentale, rilievo, **qualificazione della
violazione** (il bivio), conoscenza della struttura, verifiche e attestazioni,
pratica sismica postuma, pratica edilizia collegata, eventuali opere di
adeguamento, chiusura con l'aggiornamento dello stato legittimo.

Tre cose che il template tiene ferme perché sono quelle che si sbagliano:

- **Due archivi, non uno.** Il Comune conserva i titoli edilizi, il Genio Civile
  le pratiche sismiche. Una pratica edilizia regolare non dice nulla sul
  deposito sismico, ed è proprio lì che si annidano le violazioni.
- **La data di realizzazione si accerta prima delle verifiche.** Alla
  regolarizzazione postuma si guarda alla norma vigente **all'epoca**, non a
  quella di oggi: verificare con le NTC 2018 un edificio degli anni Settanta
  significa farlo bocciare senza motivo.
- **La pratica sismica precede quella edilizia**, mai il contrario.

Riferimenti richiamati: L.R. Marche 1/2018 come aggiornata dalla L.R. Marche
4/2025, con le linee guida approvate con DGR 976/2025 e modificate dalla DGR
1396/2025; artt. 32, 34-bis, 36 e 36-bis DPR 380/2001 dopo il Salva Casa
(L. 105/2024); NTC 2018 e Circolare 7/2019.

> I testi «cosa deve contenere» sono **sintesi operative, non il testo della
> norma**. Ogni voce porta il riferimento esatto: verificalo sulla norma
> vigente prima della consegna, e in particolare sulle linee guida regionali,
> che cambiano più spesso della legge.

## Redditività: chi fattura allo studio e cosa resta

In uno studio associato la stessa persona può essere due cose insieme: chi
lavora e chi emette parcella allo studio. **Le ore di un socio non sono un costo
del personale come le altre: sono una fattura che arriverà.**

La sezione *Costi - redditività* del menu — riservata agli amministratori — fa questo conto per
ogni commessa:

| | |
|---|---|
| **Importo della commessa** | quello scritto in Anagrafica |
| − **Quota dei soci** | quanto ciascun socio dovrà fatturare per le ore fatte |
| − **Costo interno** | le ore di chi socio non è: stipendi e oneri |
| = **Residuo** | quello che gli altri soci possono ancora fatturare |

**Socio = amministratore.** Tutti gli utenti con ruolo *admin* sono soci, senza
eccezioni e senza un elenco a parte da tenere aggiornato: nominare un socio è una
cosa sola — gli si dà il ruolo *amministratore* da **Utenti** — e da quel momento
le sue ore finiscono automaticamente fra quelle da fatturare allo studio invece
che nel costo del personale.

Il residuo è **una cosa sola vista da due lati**, non due voci diverse: è
capienza finché qualcuno la usa, ed è **guadagno extra dello studio** se a
commessa chiusa nessuno se l'è presa. La scheda lo dice a parole, così non serve
interpretarlo.

Se le ore valgono più di quanto la commessa incassa, il residuo va in negativo e
compare l'avviso di **capienza superata**: da lì in poi non c'è più niente da
fatturare e ogni ora aggiunta è perdita.

Quando qualcuno ha registrato ore in un periodo per cui non è impostato un costo
orario, quelle ore contano zero e i totali risultano più favorevoli del vero: la
pagina lo segnala in cima invece di lasciar leggere numeri sbagliati.

## Direzione lavori: SAL, varianti e compenso che matura col cantiere

Il compenso per direzione lavori e CSE non matura a fasi come la progettazione:
matura con l'avanzamento del cantiere. Se la DL emette il SAL n. 2 che porta i
lavori contabilizzati al 55%, allo studio spetta il 55% del compenso, meno quanto
già fatturato.

Farlo a mano vuol dire ricalcolare ogni volta la differenza e ricordarsi di
emettere. È il punto in cui più spesso si perdono soldi, perché **un SAL non
fatturato non se lo ricorda nessuno**. Qui il calcolo lo fa il database quando il
SAL viene registrato.

Servono due importi sulla commessa, da non confondere:

| | Che cos'è |
|---|---|
| **Importo contrattuale dei lavori** | l'appalto dell'impresa: la base su cui si calcola la percentuale del SAL |
| **Compenso per DL e CSE** | la quota del *nostro* onorario che matura col cantiere |

L'importo del SAL va inserito **progressivo** — i lavori contabilizzati
dall'inizio, non quelli del solo periodo. È l'errore più comune e porterebbe a
fatturare due volte lo stesso avanzamento; il modulo lo dice in cima, e mentre si
scrive mostra quanto quel SAL renderà fatturabile.

Le **varianti** si registrano nella stessa scheda. Una variante approvata aumenta
l'importo contrattuale dei lavori, e i SAL successivi calcolano la percentuale
sulla nuova base. Vale anche per una variante inserita già approvata — il caso
normale, quando si registra a posteriori qualcosa deciso il mese prima.

Quando c'è compenso maturato e non ancora fatturato, la scheda lo dice a chiare
lettere con l'importo.

## Il PFTE segue l'Allegato I.7

Il D.Lgs 36/2023 ha ridotto i livelli di progettazione a due: **PFTE ed
esecutivo**. Il PFTE ha assorbito il vecchio progetto definitivo, quindi la fase
*Progetto definitivo* è stata tolta dal percorso delle opere pubbliche (resta in
quello privato, dove il definitivo è una fase di prassi e non un livello del
Codice).

Le attività del PFTE ricalcano ora gli elaborati dell'**Allegato I.7, art. 6
c. 7**, lettera per lettera: dalla relazione generale al piano di sicurezza e
coordinamento, più il piano particellare di esproprio quando la condizione
*Espropri e asservimenti* è attiva.

Lo stesso vale per il **progetto esecutivo**, che segue l'**art. 22 c. 1** dalla
lettera a) alla m): relazione generale, relazioni specialistiche, elaborati
grafici (architettonici, strutturali e impiantistici), calcoli esecutivi di
strutture e impianti, piano di manutenzione, aggiornamento del PSC, quadro di
incidenza della manodopera, cronoprogramma, elenco prezzi, computo e quadro
economico, schema di contratto e capitolato speciale.

Ogni attività porta con sé il riferimento normativo e un campo **"cosa deve
contenere"**, consultabile dalla riga di checklist senza aprire l'attività.
Qualche esempio di ciò che i testi ricordano:

- il **piano di manutenzione** è tre documenti, non uno: manuale d'uso, manuale
  di manutenzione e programma di manutenzione articolato nei sottoprogrammi
  delle prestazioni, dei controlli e degli interventi;
- i **calcoli esecutivi** devono contenere il giudizio motivato di accettabilità
  dei risultati del calcolo automatico;
- il **quadro di incidenza della manodopera** serve alla verifica dell'anomalia,
  quindi un dato sbagliato lì si trascina in tutta la gara;
- il **computo** va allineato ai grafici: una discordanza diventa una riserva.

Il *fascicolo dell'opera* compare accanto agli elaborati dell'art. 22 ma **non è
una delle sue lettere**: nasce dall'Allegato XVI del D.Lgs 81/2008 ed è
richiamato per quello, senza attribuirgli una lettera che non ha.

> **Quei testi sono sintesi operative, non il testo di legge.** Il contenuto
> degli articoli non è stato trascritto alla lettera: l'ambiente in cui il
> gestionale è stato sviluppato blocca l'accesso alle banche dati normative, e
> riportare a memoria il testo di una norma è il modo peggiore di trattarla.
> Ogni voce richiama l'articolo esatto perché sia verificabile in un attimo, e
> l'app stessa lo ripete accanto al testo. Prima di una consegna, il riscontro
> va fatto sull'Allegato.

## Fonti

I contenuti normativi e procedurali dei template sono stati verificati su:

- [Modulo di procura speciale per la presentazione telematica (art. 1392 c.c.)](https://storagecportalpublicdocs.blob.core.windows.net/l470/SUE/Pratiche%20edilizie/Modulo%20di%20procura%20speciale.pdf)
- [Procura speciale per l'invio telematico delle pratiche SUAP/SUE — Comune di San Lazzaro di Savena](https://www.comune.sanlazzaro.bo.it/amministrazione/documenti-e-dati/modulistica/sue/edilizia-privata/procura-speciale/procura-speciale/@@download/file_principale)
- [Procura speciale — Regione Toscana](https://www.regione.toscana.it/documents/10180/23119/procura_speciale.pdf)
- [Procura speciale per la sottoscrizione digitale e presentazione telematica — Comune di Milano](https://www.comune.milano.it/documents/20126/1471479/PROCURA+SPECIALE+per+la+sottoscrizione+digitale+e+presentazione+telematica_01062020.pdf)
- [Guida all'utilizzo del portale regionale SUAP — Regione Friuli Venezia Giulia](https://suap.regione.fvg.it/portale/export/sites/SUAP/allegati/archivio_file/GUIDA-PER-UTENTI.pdf)
- [Portale Accesso Unitario SUAP/SUE — Comune di Reggio Emilia](https://www.comune.reggioemilia.it/argomenti/suap/portale-accesso-unitario)
- [Soggetti titolati a presentare la pratica edilizia — Studio Tecnico Pagliai](https://www.studiotecnicopagliai.it/soggetti-titolati-a-presentare-la-pratica-edilizia/)
- [CILA: obblighi di fine lavori, durata e Direttore Lavori — Studio Tecnico Pagliai](https://www.studiotecnicopagliai.it/cila-fine-lavori-durata-direttore-lavori/)
- [Modulo unificato nazionale CILA](https://www.glossarioedilizia.it/wp-content/uploads/2018/08/CILA-nazionale-editabile-2018.pdf)
- [D.Lgs 36/2023 — testo coordinato, Bosetti & Gatti](https://www.bosettiegatti.eu/info/norme/statali/2023_0036.htm)
- [Allegato I.7 — Contenuti minimi di PFTE e progetto esecutivo](https://www.codiceappalti.it/DLGS_36_2023/Allegato_I_7_Contenuti_minimi_del_quadro_esigenziale,_del_documento_di_fattibilit%C3%A0_delle_alternative_progettuali,_del_documento_di_indirizzo_della_progettazione,_del_progetto_di_fattibilit%C3%A0_tecnica_ed_economica_e_del_progetto_esecutivo_/12883)
- [Allegato I.8 — Verifica preventiva dell'interesse archeologico](https://www.codiceappalti.it/DLGS_36_2023/Allegato_I_8_Verifica_preventiva_dell'interesse_archeologico_/12884)
- [I livelli di progettazione nel nuovo Codice Appalti — BibLus ACCA](https://biblus.acca.it/nuovo-codice-appalti-addio-al-progetto-definitivo/)
- [Conferenza di servizi art. 38: termini per le amministrazioni — LavoriPubblici](https://www.lavoripubblici.it/news/conferenza-servizi-art-38-termini-amministrazioni-parere-mit-4068-37693)
- [La conferenza di servizi: indirizzi e istruzioni operative — Regione Lazio](https://www.regione.lazio.it/sites/default/files/cds-indirizzi-istruzioni-operative/DGR-649-31-07-2025-Allegato-A.pdf)
- [Circolare n. 26/2024 sulla verifica preventiva dell'interesse archeologico — DG ABAP, Ministero della Cultura](https://dgabap.cultura.gov.it/wp-content/uploads/2024/06/Circolare-VPIA_aggiornamenti-normativi-signed-4.pdf)
- [Come importare fatture da altri software — FatturaElettronica APP](https://intercom.help/fatturaelettronica-app/it/articles/7858536-come-importare-fatture-da-altri-software)
- [Come scaricare fatture e notifiche in PDF e XML — FatturaElettronica APP](https://intercom.help/fatturaelettronica-app/it/articles/2662530-come-scaricare-fatture-e-notifiche-in-pdf-e-xml)
- [Specifiche tecniche e schema XSD FatturaPA — Developers Italia](https://developers.italia.it/it/fatturapa/)

Le procedure telematiche variano da Comune a Comune e da Regione a Regione:
verifica sempre il portale che usi. I termini restano indicativi.

---

## Pubblicazione

Il repository è pubblico e l'app è servita da **GitHub Pages** dal ramo `main`
tramite il flusso [`.github/workflows/pages.yml`](.github/workflows/pages.yml):
ogni push pubblica, non c'è nulla da caricare a mano.

> **Impostazione necessaria, una volta sola:** *Settings → Pages → Build and
> deployment → Source:* **GitHub Actions**. Con la pubblicazione "da ramo" i push
> fatti da un'applicazione non facevano ripartire il rilascio in modo affidabile,
> e il sito restava fermo a una versione precedente finché qualcuno non caricava
> un file dall'interfaccia web. Dalla scheda *Actions* puoi anche ripubblicare a
> mano con *Run workflow*. Dopo un
aggiornamento i collaboratori devono fare **Ctrl+Shift+R** (o Cmd+Shift+R): un
file singolo non può invalidare la propria cache, e Pages la tiene per qualche
minuto. Il numero di versione in fondo alla barra laterale dice a colpo d'occhio
quale copia si sta usando.

Essendo il repository pubblico, non mettere mai in `index.html` dati che non
possono essere letti da chiunque: niente chiavi API di servizi terzi, niente
`service_role` di Supabase. La chiave `anon` è l'unica che può stare lì, e solo
perché protetta da RLS.

---

## Limiti noti

- L'integrazione con la fatturazione è **per file, non via API**: non ho trovato
  documentazione pubblica di API per gli utenti finali di FatturaElettronica APP.
  Se il tuo piano ne prevede, un'integrazione diretta dal browser resterebbe
  comunque sconsigliata (la chiave sarebbe leggibile da chiunque apra la pagina):
  servirebbe una Edge Function Supabase a custodire il segreto.
- La numerazione delle fatture non è gestita dal gestionale: il numero lo scrivi
  tu, coerente con il registro tenuto nel software di fatturazione.
- Le notifiche sono **in-app**. Per l'invio email servirebbe una Edge Function
  Supabase con un provider SMTP: non è inclusa.
- Non c'è gestione documentale versionata: i file sono un elenco piatto per commessa.
- I template sono nel file. Modificarli non tocca le commesse già generate: usa
  *"＋ Aggiungi fasi da template"* per integrare le fasi mancanti su una commessa
  esistente (non duplica ciò che c'è già).
- La chiave anon Supabase è nel sorgente: è corretto e previsto, ma **richiede che
  RLS sia attiva su tutte le tabelle**. La migrazione la configura sulle tabelle
  nuove; verifica che lo sia anche su quelle preesistenti.

## Iscrizione e accesso

**Come funziona oggi.** Su Supabase la *conferma dell'email* è spenta: chi
si iscrive dalla pagina di accesso sceglie la sua password lì, l'account è
subito attivo e **nessuna mail di conferma parte** (per questo il
commercialista non l'ha ricevuta: non c'era niente da confermare, la
password l'aveva già scelta). Il gestionale ora lo dice chiaramente alla
fine dell'iscrizione.

**Chi si iscrive da solo non ottiene niente** (migrazione 046): nasce
«viewer», non vede nessuna commessa, nessun cliente, nessuna fattura e
nell'elenco utenti solo se stesso; in Gestione utenti compare come **Da
abilitare**. Lo abilita un amministratore: ruolo Collaboratore/Admin, oppure
«vede tutte le commesse» per il commercialista (sola lettura di tutto).
Nessuno, tranne un amministratore, può cambiarsi ruolo, stato o «vede tutto»,
nemmeno chiamando direttamente il database.

**Disattivato = fuori.** Un utente disattivato non ha più accesso a niente
nel database, non riesce più ad accedere (l'account è sospeso anche su
Supabase) e la sessione eventualmente aperta scade entro un'ora.
Riattivandolo torna come prima.

**Consigliato, da fare una volta nel pannello di Supabase** (non si può
fare dal gestionale): *Authentication → Sign In / Providers → Email*

- **«Allow new users to sign up» spento**, se gli utenti li aggiungete solo
  voi: si invitano da *Authentication → Users → Invite user*, ricevono la
  mail e scelgono la password al primo accesso (il gestionale lo gestisce);
- oppure **«Confirm email» acceso**, se volete lasciare l'iscrizione aperta:
  chi si iscrive deve aprire il link ricevuto prima di poter entrare. In
  *Authentication → URL Configuration* il *Site URL* deve essere l'indirizzo
  del gestionale, altrimenti il link porta altrove.

## Report commesse

In **Progetti**, il pulsante **🖨️ Report** prepara su carta o in PDF (pagina
orizzontale) il quadro di tutte le commesse, archiviate comprese:

- **riepilogo**: quante sono, attive e non attive, per stato, quante senza
  importo, con e senza responsabile;
- **senza importo e senza note sui contratti**: le commesse da sistemare;
- **senza importo, con note sui contratti**: con il testo delle note — quelle
  della commessa e quelle scritte sui singoli atti;
- **attive** e **non attive** (in pianificazione, sospese, completate,
  archiviate);
- **per stato**, con l'avanzamento (attività fatte su quelle previste) e
  l'importo;
- **senza responsabile**, e poi le commesse **di ciascun responsabile**.

Vede le commesse che chi lo genera può vedere: per un quadro di tutto lo
studio va generato da un amministratore o da chi vede tutte le commesse.

## Stato della commessa e stato delle fasi vanno insieme

Regola del database (migrazione 048), in tutte e due le direzioni:

- quando **tutte le fasi** sono completate (le «non applicabili» non
  contano) la commessa diventa **Completato** — anche quando l'ultima fase si
  chiude da sola perché sono state spuntate tutte le sue attività;
- quando la commessa viene segnata **Completato** (Modifica commessa), le
  fasi ancora aperte diventano completate con la data di oggi; il gestionale
  chiede conferma e chiude anche le attività non ancora spuntate. Come per
  ogni fase chiusa, gli scaglioni agganciati diventano richieste di
  fatturazione;
- se una fase **si riapre** mentre la commessa è completata, la commessa
  torna **Attivo**;
- quando si segna **incassata l'ultima fattura** (tutti gli scaglioni non
  annullati sono incassati) l'applicazione chiude da sola attività, fasi e
  commessa. Se gli scaglioni non arrivano all'importo della commessa quella
  non era la fattura finale: la commessa resta aperta e un avviso dice quanto
  manca. Le pratiche verso gli enti non si toccano, salvo quelle che la loro
  attività conclusiva chiude già di suo.

Riaprire la commessa non riapre le fasi: quali riaprire lo decide chi ci
lavora. Le commesse che erano già incoerenti prima di questa regola non
sono state toccate.

## Commercialista e viewer: sola lettura

Chi non è Admin o Collaboratore (il commercialista, i viewer) **consulta e
stampa, non modifica**:

- apre ogni scheda e ogni finestra, ma i campi non si possono cambiare e i
  pulsanti che salvano, eliminano o generano documenti (proforma, XML) non ci
  sono; in alto la finestra dice «Sola lettura»;
- restano tutte le stampe e i report: scheda commessa, report commesse,
  report incassi, ISA (con il report senza tipologia);
- anche se una modifica partisse lo stesso, il gestionale la ferma prima di
  inviarla con un messaggio chiaro — e il database la rifiuterebbe comunque.
  Prima un salvataggio rifiutato dal database poteva dire «salvato».

## Fatturazione: documento e totali

Le tabelle della pagina Fatturazione hanno la colonna **N. fattura /
proforma** con la data di emissione (la proforma in verde se è partita e la
fattura è ancora da emettere). Ogni sezione ha in testa e in fondo
l'**imponibile** — lo stesso dei numeri di riepilogo — e il **totale
documento** (con cassa e IVA); i saldi mancanti, che non sono scaglioni, si
sommano a parte. I numeri in testa dicono quali sezioni sommano:

- «Chieste dai tecnici» = la sezione delle richieste;
- «In attesa di maturare» = le sezioni «Matureranno» e «Senza data» (senza i
  saldi mancanti);
- «Emesse non incassate» = fatture emesse + proforma emesse.

**I numeri in testa si cliccano** (come le caselle dell'Anno fiscale): sotto
compare l'elenco di quello che sommano — scaglioni raggruppati per commessa,
o per «Senza saldo» le commesse con il contratto, quanto è negli scaglioni,
lo scoperto e il pulsante «+ Saldo». Di nuovo clic (o ✕) e l'elenco sparisce.

Le sezioni «Matureranno» vanno per **data prevista**, di qualunque anno di
competenza, e non contengono richieste e proforma; le caselle dell'**Anno
fiscale** vanno per **anno di competenza** e le contengono: per questo i due
numeri non coincidono, e la pagina lo dice.

## ISA per competenza e report senza tipologia

Nella finestra ISA la casella **«Tutta la competenza dell'anno, anche non
ancora fatturata»** è spuntata di partenza: conta tutti gli scaglioni di
competenza dell'anno — fatture, proforma e da emettere — come serve alla
dichiarazione. Togliendola restano le sole fatture emesse o incassate.

Il pulsante **📋 Report senza ISA** prepara, su carta o in PDF, l'elenco delle
commesse con scaglioni (o servizi) di competenza dell'anno **senza
tipologia ISA**, fatturati e no, con stato, documento e importo: sono le
voci da completare prima della dichiarazione.

