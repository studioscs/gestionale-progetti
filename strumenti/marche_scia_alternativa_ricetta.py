# Ricetta della SCIA alternativa al permesso di costruire (Allegato C, moduli/marche_scia_alternativa.pdf).
# Stessi nomi della CILA e della SCIA; le altre caselle le trova voci_automatiche().

# pagina 2: intestazione e titolare
T('comune', 2, 'di', 115.1)
S('sportello.SUAP', 2, 'SUAP', 152.4, lato='sx'); S('sportello.SUE', 2, 'SUE', 170.8, lato='sx')
T('tit.nome', 2, 'Nome', 429.7)
C('tit.cf', 2, 'codice', 457.4)
T('tit.nascita_luogo', 2, 'nato', 487.2); C('tit.nascita_prov', 2, 'prov.', 487.2); T('tit.nascita_stato', 2, 'stato', 487.2)
C('tit.nascita_data', 2, 'nato', 514.4)
T('tit.comune', 2, 'residente', 541.7); C('tit.provincia', 2, 'prov.', 541.7); T('tit.stato', 2, 'stato', 541.7)
T('tit.indirizzo', 2, 'indirizzo', 576.5); T('tit.civico', 2, 'n.', 576.5); C('tit.cap', 2, 'C.A.P.', 576.5)
T('tit.pec', 2, 'elettronica', 612.0); T('tit.tel', 2, '______', 634.8, sotto=True)
# pagina 3: ditta o societa'
T('dit.qualita', 3, 'di', 123.2); T('dit.ragione_sociale', 3, 'società', 150.7); C('dit.cf', 3, 'p.', 181.7)
T('dit.cciaa', 3, 'di', 212.4); C('dit.cciaa_prov', 3, 'prov.', 212.4); C('dit.rea', 3, 'n.', 212.4)
T('dit.sede_comune', 3, 'in', 239.5); C('dit.sede_prov', 3, 'prov.', 239.5); T('dit.sede_indirizzo', 3, 'indirizzo', 239.5)
T('dit.pec', 3, 'elettronica', 283.8); C('dit.sede_cap', 3, 'C.A.P.', 283.8); T('dit.tel', 3, 'fisso', 311.1)
# procuratore
T('pro.cognome', 3, 'Cognome', 421.1); T('pro.nome', 3, 'Nome', 421.1)
C('pro.cf', 3, 'codice', 440.9)
T('pro.nascita_luogo', 3, 'Nato/a', 460.7); C('pro.nascita_prov', 3, 'prov.', 460.7); T('pro.nascita_stato', 3, 'Stato___', 460.7, sotto=True)
C('pro.nascita_data', 3, 'il', 480.5)
T('pro.comune', 3, 'residente', 500.3); C('pro.provincia', 3, 'prov.', 500.3); T('pro.stato', 3, 'Stato', 500.3)
T('pro.indirizzo', 3, 'indirizzo', 520.1); T('pro.civico', 3, 'n.', 520.1); C('pro.cap', 3, 'C.A.P.', 520.1)
T('pro.pec', 3, 'elettronica', 539.9); T('pro.tel', 3, 'cellulare', 559.7)
# pagina 4: titolo
T('titolo', 4, '_____', 217.9, sotto=True, w=200)

# pagina 5: localizzazione
T('imm.indirizzo', 5, 'ecc.)', 291.5); T('imm.civico', 5, 'n.', 291.5)
T('imm.scala', 5, 'scala', 317.6); T('imm.piano', 5, 'Piano', 317.6); T('imm.interno', 5, 'interno', 317.6); C('imm.cap', 5, 'C.A.P.', 317.6)
S('imm.fabbricati', 5, 'fabbricati', 351.2, lato='sx'); S('imm.terreni', 5, 'terreni', 366.8, lato='sx')
T('imm.foglio', 5, 'n.', 366.8); T('imm.mappale', 5, 'map.', 366.8); T('imm.sub', 5, 'sub.', 366.8)
T('imm.sez', 5, 'sez.', 366.8); T('imm.sez_urb', 5, 'urb.', 366.8)
T('imm.destinazione', 5, 'd’uso', 409.8); T('imm.coordinate', 5, 'Coordinate', 428.9, sotto=True, w=200)

# pagine 8-9: note, data e luogo, titolare del trattamento
R('note', 8, [750.1, 760.4, 770.7])
D('luogo_data', 9, 174.3)
T('suap_di', 9, 'di', 539.4, dopo=180)

# pagina 10: progettista
T('prog.nome', 10, 'Nome', 215.7); T('prog.ordine', 10, 'all’ordine/collegio', 250.1); T('prog.ordine_prov', 10, 'di', 250.1)
C('prog.ordine_num', 10, 'n.', 250.1)

# pagine 23-24: note del progettista, data e luogo, titolare del trattamento
R('note_prog', 23, [236.4, 246.7, 257.1])
D('prog.luogo_data', 23, 514.5)
T('suap_di_2', 24, 'di', 122.3, dopo=180)

voci_automatiche()
