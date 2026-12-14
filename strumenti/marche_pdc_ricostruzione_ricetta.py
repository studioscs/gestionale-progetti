# Ricetta del permesso di costruire per la ricostruzione (sisma, Allegato F, moduli/marche_pdc_ricostruzione.pdf):
# come il permesso di costruire (Allegato D), con alcune parti spostate.
# Stessi nomi della CILA e della SCIA; le altre caselle le trova voci_automatiche().
# Le pagine 11-14 sono la sezione «Soggetti coinvolti» del modulo: il gestionale
# aggiunge in fondo il suo allegato con tutti i soggetti, quindi qui restano vuote.

# pagina 2: intestazione e titolare (cognome e nome su due righe)
T('comune', 2, 'di', 89.3)
S('sportello.SUAP', 2, 'Sportello', 128.6, lato='sx'); S('sportello.SUE', 2, 'Sportello', 145.9, lato='sx')
T('tit.cognome', 2, 'Cognome', 347.4); T('tit.nome_proprio', 2, 'Nome', 374.5)
C('tit.cf', 2, 'codice', 405.6)
T('tit.nascita_luogo', 2, 'nato', 434.5); C('tit.nascita_prov', 2, 'prov.', 434.5); T('tit.nascita_stato', 2, 'stato', 434.5)
C('tit.nascita_data', 2, 'nato', 461.1)
T('tit.comune', 2, 'residente', 487.8); C('tit.provincia', 2, 'prov.', 487.8); T('tit.stato', 2, 'stato', 487.8)
T('tit.indirizzo', 2, 'indirizzo', 522.1); T('tit.civico', 2, 'n.', 522.1); C('tit.cap', 2, 'C.A.P.', 522.1)
T('tit.pec', 2, 'elettronica', 556.4); T('tit.tel', 2, '______', 578.7, sotto=True)
# ditta o societa'
T('dit.qualita', 2, 'di', 654.5); T('dit.ragione_sociale', 2, 'società', 682.3); C('dit.cf', 2, 'p.', 713.4)
T('dit.cciaa', 2, 'di', 744.5); C('dit.cciaa_prov', 2, 'prov.', 744.5); C('dit.rea', 2, 'n.', 744.5)
T('dit.sede_comune', 2, 'in', 771.6); C('dit.sede_prov', 2, 'prov.', 771.6); T('dit.sede_indirizzo', 2, 'indirizzo', 771.6)
T('dit.pec', 3, 'elettronica', 115.7); C('dit.sede_cap', 3, 'C.A.P.', 115.7); T('dit.tel', 3, 'fisso', 143.4)
# pagina 3: procuratore
T('pro.cognome', 3, 'Cognome', 253.8); T('pro.nome', 3, 'Nome', 253.8)
C('pro.cf', 3, 'codice', 275.3)
T('pro.nascita_luogo', 3, 'Nato/a', 296.9); C('pro.nascita_prov', 3, 'prov.', 296.9); T('pro.nascita_stato', 3, 'Stato___', 296.9, sotto=True)
C('pro.nascita_data', 3, 'il', 318.3)
T('pro.comune', 3, 'residente', 339.8); C('pro.provincia', 3, 'prov.', 339.8); T('pro.stato', 3, 'Stato', 339.8)
T('pro.indirizzo', 3, 'indirizzo', 361.4); T('pro.civico', 3, 'n.', 361.4); C('pro.cap', 3, 'C.A.P.', 361.4)
T('pro.pec', 3, 'elettronica', 382.9); T('pro.tel', 3, 'cellulare', 404.4)

# pagine 5-6: titolo e localizzazione
T('titolo', 5, '_____', 690.2, sotto=True, w=125)
T('imm.indirizzo', 6, 'ecc.)', 153.1); T('imm.civico', 6, 'n.', 153.1)
T('imm.scala', 6, 'scala', 179.3); T('imm.piano', 6, 'piano', 179.3); T('imm.interno', 6, 'interno', 179.3); C('imm.cap', 6, 'C.A.P.', 179.3)
S('imm.fabbricati', 6, 'fabbricati', 217.1, lato='sx'); S('imm.terreni', 6, 'terreni', 232.5, lato='sx')
T('imm.foglio', 6, 'n.', 228.9); T('imm.mappale', 6, 'map.', 228.9); T('imm.sub', 6, 'sub.', 228.9)
T('imm.sez', 6, 'sez.', 228.9); T('imm.sez_urb', 6, 'urb.', 228.9)
T('imm.destinazione', 6, 'd’uso', 270.3, sotto=True); T('imm.coordinate', 6, '(*)', 294.7, sotto=True, w=200)

# pagine 9-10: note, data e luogo, titolare del trattamento
R('note', 9, [594.5, 604.8])
D('luogo_data', 9, 666.8)
T('suap_di', 10, 'di', 224.7, dopo=160)

# pagina 15: progettista, tipo di intervento e descrizione delle opere (righe senza casella)
R('descrizione', 15, [666.6, 677.0, 687.3, 697.7, 708.0])
T('prog.nome', 15, 'Nome', 343.3); T('prog.ordine', 15, 'all’ordine/collegio', 377.3); T('prog.ordine_prov', 15, 'di', 377.3)
C('prog.ordine_num', 15, 'n.', 377.3)

# pagine 30-31: note del progettista, data e luogo, titolare del trattamento
R('note_prog', 30, [443.4, 453.7, 464.1])
D('prog.luogo_data', 30, 711.1)
T('suap_di_2', 31, 'di', 300.2, dopo=160)

voci_automatiche(salta=(11, 12, 13, 14))
