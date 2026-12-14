# Ricetta della SCIA per la ricostruzione (sisma, Allegato E, moduli/marche_scia_ricostruzione.pdf):
# pagine 2-5 come la SCIA (Allegato B), il resto spostato.
# T = testo sulla riga dopo una parola, C = caselle |__|, S = casella da spuntare,
# R = testo lungo su piu' righe. I numeri sono le righe (y in punti, dall'alto).
# Qui solo le parti con i dati della commessa (stessi nomi della CILA); tutte le
# altre caselle del modulo le trova da sola voci_automatiche() in fondo.

# pagina 2: intestazione e titolare
T('comune', 2, 'di', 110.5)
S('sportello.SUAP', 2, 'SUAP', 228.2, lato='sx'); S('sportello.SUE', 2, 'SUE', 249.0, lato='sx')
T('tit.nome', 2, 'Nome', 435.3)
C('tit.cf', 2, 'codice', 462.5)
T('tit.nascita_luogo', 2, 'nato', 491.5); C('tit.nascita_prov', 2, 'prov.', 491.5); T('tit.nascita_stato', 2, 'stato', 491.5)
C('tit.nascita_data', 2, 'nato', 518.0)
T('tit.comune', 2, 'residente', 544.7); C('tit.provincia', 2, 'prov.', 544.7); T('tit.stato', 2, 'Stato', 544.7)
T('tit.indirizzo', 2, 'indirizzo', 579.0); T('tit.civico', 2, 'n.', 579.0); C('tit.cap', 2, 'C.A.P.', 579.0)
T('tit.pec', 2, 'elettronica', 613.3); T('tit.tel', 2, '______', 635.7, sotto=True)
# ditta o societa'
T('dit.qualita', 2, 'di', 711.0); T('dit.ragione_sociale', 2, 'società', 738.3); C('dit.cf', 2, 'p.', 769.4)
T('dit.cciaa', 3, 'di', 101.5); C('dit.cciaa_prov', 3, 'prov.', 101.5); C('dit.rea', 3, 'n.', 101.5)
T('dit.sede_comune', 3, 'in', 128.6); C('dit.sede_prov', 3, 'prov.', 128.6); T('dit.sede_indirizzo', 3, 'Indirizzo', 128.6)
T('dit.pec', 3, 'elettronica', 172.9); C('dit.sede_cap', 3, 'C.A.P.', 172.9); T('dit.tel', 3, 'fisso', 200.1)

# pagina 3: procuratore e titolo
T('pro.cognome', 3, 'Cognome', 288.5); T('pro.nome', 3, 'Nome', 288.5)
C('pro.cf', 3, 'codice', 308.3)
T('pro.nascita_luogo', 3, 'Nato/a', 328.1); C('pro.nascita_prov', 3, 'prov.', 328.1); T('pro.nascita_stato', 3, 'Stato___', 328.1, sotto=True)
C('pro.nascita_data', 3, 'il', 347.9)
T('pro.comune', 3, 'residente', 367.7); C('pro.provincia', 3, 'prov.', 367.7); T('pro.stato', 3, 'Stato', 367.7)
T('pro.indirizzo', 3, 'indirizzo', 387.5); T('pro.civico', 3, 'n.', 387.5); C('pro.cap', 3, 'C.A.P.', 387.5)
T('pro.pec', 3, 'elettronica', 407.3); T('pro.tel', 3, 'cellulare', 427.1)
T('titolo', 3, '____', 588.5, sotto=True, w=140)

# pagina 6: localizzazione
T('imm.indirizzo', 6, 'ecc.)', 602.0); T('imm.civico', 6, 'n.', 602.0)
T('imm.scala', 6, 'Scala', 628.2); T('imm.piano', 6, 'Piano', 628.2); T('imm.interno', 6, 'interno', 628.2); C('imm.cap', 6, 'C.A.P.', 628.2)
S('imm.fabbricati', 6, 'fabbricati', 662.4, lato='sx'); S('imm.terreni', 6, 'terreni', 677.9, lato='sx')
T('imm.foglio', 6, 'n.', 677.9); T('imm.mappale', 6, 'map.', 677.9); T('imm.sub', 6, 'sub.', 677.9)
T('imm.sez', 6, 'sez.', 677.9); T('imm.sez_urb', 6, 'urb.', 677.9)
T('imm.destinazione', 6, '_____', 732.8, sotto=True); T('imm.coordinate', 6, 'Coordinate', 740.0, sotto=True, w=200)

# pagina 10: note, data e luogo, titolare del trattamento
R('note', 10, [143.4, 153.7])
D('luogo_data', 10, 246.8)
T('suap_di', 10, 'di', 550.8, dopo=180)

# pagina 11: progettista
T('prog.nome', 11, 'Nome', 198.7); T('prog.ordine', 11, 'all’ordine/collegio', 233.0); T('prog.ordine_prov', 11, 'di', 233.0)
C('prog.ordine_num', 11, 'n.', 233.0)

# pagine 25-26: note del progettista, data e luogo, titolare del trattamento
R('note_prog', 25, [636.0, 646.4])
D('prog.luogo_data', 26, 242.0)
T('suap_di_2', 26, 'di', 613.2, dopo=180)

voci_automatiche()
