# Ricetta della CILA della Regione Marche (Allegato A, moduli/marche_cila.pdf).
# T = testo sulla riga dopo una parola, C = caselle |__|, S = casella da spuntare.
# I numeri sono le righe (y in punti, dall'alto) lette con pdftotext -bbox.

# pagina 2: intestazione e titolare
T('comune', 2, 'di____', 68.1, sotto=True, w=210)
S('sportello.SUAP', 2, 'SUAP', 87.0, lato='sx'); S('sportello.SUE', 2, 'SUE', 105.4, lato='sx')
S('tipo.cila', 2, 'CILA', 130.2, lato='sx'); S('tipo.altre', 2, 'CILA', 144.0, lato='sx'); S('tipo.atti', 2, 'CILA', 157.8, lato='sx')
T('tit.nome', 2, 'Nome', 286.9)
C('tit.cf', 2, 'codice', 314.0)
T('tit.nascita_luogo', 2, 'nato', 343.1); C('tit.nascita_prov', 2, 'prov.', 343.1); T('tit.nascita_stato', 2, 'stato', 343.1)
C('tit.nascita_data', 2, 'nato', 369.7)
T('tit.comune', 2, 'residente', 396.2); C('tit.provincia', 2, 'prov.', 396.2); T('tit.stato', 2, 'Stato', 396.2)
T('tit.indirizzo', 2, 'indirizzo', 430.2); T('tit.civico', 2, 'n.', 430.2); C('tit.cap', 2, 'C.A.P.', 430.2)
T('tit.pec', 2, 'elettronica', 465.0); T('tit.tel', 2, '______', 487.3, sotto=True)
# ditta o societa'
T('dit.qualita', 2, 'in', 562.5); T('dit.ragione_sociale', 2, 'società', 590.0); C('dit.cf', 2, 'p.', 621.0)
T('dit.cciaa', 2, 'di', 652.1); C('dit.cciaa_prov', 2, 'prov.', 652.1); C('dit.rea', 2, 'n.', 652.1)
T('dit.sede_comune', 2, 'con', 678.9); C('dit.sede_prov', 2, 'prov.', 678.9); T('dit.sede_indirizzo', 2, 'indirizzo', 678.9)
T('dit.pec', 2, 'elettronica', 723.1); C('dit.sede_cap', 2, 'C.A.P.', 723.1); T('dit.tel', 2, 'fisso', 750.5)

# pagina 3: procuratore e dichiarazioni a), b)
T('pro.cognome', 3, 'Cognome', 105.7); T('pro.nome', 3, 'Nome', 105.7)
C('pro.cf', 3, 'codice', 125.5)
T('pro.nascita_luogo', 3, 'Nato/a', 145.3); C('pro.nascita_prov', 3, 'prov.', 145.3); T('pro.nascita_stato', 3, 'Stato___', 145.3, sotto=True)
C('pro.nascita_data', 3, 'il', 165.1)
T('pro.comune', 3, 'residente', 184.9); C('pro.provincia', 3, 'prov.', 184.9); T('pro.stato', 3, 'Stato', 184.9)
T('pro.indirizzo', 3, 'indirizzo', 204.7); T('pro.civico', 3, 'n.', 204.7); C('pro.cap', 3, 'C.A.P.', 204.7)
T('pro.pec', 3, 'elettronica', 224.5); T('pro.tel', 3, 'cellulare', 244.3)
T('titolo', 3, 'quanto', 421.8)
for k, y in (('a.1', 458.9), ('a.2', 479.5), ('b.1', 571.5), ('b.2', 587.9), ('b.3', 604.2), ('b.4', 641.3)): S(k, 3, k, y)

# pagina 4: c), d), e), f)
for k, y in (('c.1', 118.9), ('c.2', 129.2), ('c.3', 149.9), ('d.1', 262.5), ('d.1.1', 299.6), ('d.1.2', 315.9),
             ('d.2', 342.7), ('d.3', 369.3), ('d.4', 418.4), ('d.5', 434.7), ('f.1', 710.0), ('f.2', 720.3), ('f.2.1', 751.4), ('f.2.2', 761.7)):
    S(k, 4, k, y)
C('d.1.1.data', 4, 'data', 299.6); C('d.2.data', 4, 'data', 342.7); C('d.3.data', 4, 'data', 369.3)
T('imm.indirizzo', 4, 'ecc.)', 529.5); T('imm.civico', 4, 'n.', 529.5)
T('imm.scala', 4, 'scala', 552.2); T('imm.piano', 4, 'piano', 552.2); T('imm.interno', 4, 'interno', 552.2); C('imm.cap', 4, 'C.A.P.', 552.2)
S('imm.fabbricati', 4, 'fabbricati', 552.2, lato='sx'); S('imm.terreni', 4, 'terreni', 552.2, lato='sx')
T('imm.foglio', 4, 'n.', 575.5); T('imm.mappale', 4, 'map.', 575.5); T('imm.sub', 4, 'sub.', 575.5)
T('imm.sez', 4, 'sez.', 575.5); T('imm.sez_urb', 4, 'urb.', 575.5)
T('imm.destinazione', 4, 'd’uso', 596.1); T('imm.coordinate', 4, 'coordinate', 628.9, sotto=True, w=200)

# pagina 5: g), h), i)
for k, y in (('g.1', 100.2), ('g.2', 116.5), ('h.1', 171.4), ('h.2', 188.1), ('i.1', 284.4), ('i.2', 311.1), ('i.2.1.1', 373.2),
             ('i.2.1.2', 435.3), ('i.3.1', 549.1), ('i.3.2', 569.9), ('i.3.2.1', 590.5), ('i.4', 611.3)):
    S(k, 5, k, y)

# pagina 6: data e luogo, titolare del trattamento
T('luogo_data', 6, '_____', 190.5, sotto=True, w=200, dx=30)
T('suap_di', 6, 'di', 412.2, dopo=180)

# pagina 7: progettista e tipologia
T('prog.nome', 7, 'Nome', 97.4); T('prog.ordine', 7, 'all’ordine/collegio', 131.4); T('prog.ordine_prov', 7, 'di', 131.4)
C('prog.ordine_num', 7, 'n.', 131.4)
S('1.tipo', 7, '(specificare', 355.7, lato='sx')
T('1.tipo_1', 7, '_____', 372.0, sotto=True); T('1.tipo_2', 7, '_____', 392.6, sotto=True)
T('1.opere_1', 7, '_____', 434.0, sotto=True); T('1.opere_2', 7, '_____', 454.8, sotto=True)
for k, lab, y in (('1BIS.1', '1BIS.1.', 549.3), ('1BIS.2', '1BIS.2.', 599.9), ('1BIS.2.1', '1BIS.2.1.', 650.3), ('1BIS.2.2', '1BIS.2.2.', 665.0),
                  ('1BIS.2.3', '1BIS.2.3.', 679.8), ('1BIS.2.4', '1BIS.2.4.', 694.5), ('1BIS.2.5', '1BIS.2.5.', 709.3), ('1BIS.3', '1BIS.3.', 724.1),
                  ('1BIS.4', 'BIS.4.', 774.5)):
    S(k, 7, lab, y)

# pagina 8: tolleranze (seguito) e strumenti urbanistici
for k, lab, y in (('1BIS.5', 'BIS.5.', 97.3), ('1BIS.6', '1BIS.6.', 282.9), ('1BIS.6.1', '1BIS.6.1.', 312.8), ('1BIS.6.2', '1BIS.6.2.', 330.7),
                  ('1BIS.6.2.1', 'BIS.6.2.1.', 360.5), ('1BIS.6.2.1.1', 'BIS.6.2.1.1', 390.2), ('1BIS.6.2.1.2', 'BIS.6.2.1.2.', 431.0),
                  ('1BIS.6.2.2', 'BIS.6.2.2.', 472.7), ('1BIS.6.2.3', 'BIS.6.2.3.', 528.1)):
    S(k, 8, lab, y)
# 1 BIS.5.1: casella disegnata senza etichetta a fianco, la seconda della colonna a x 126
S('1BIS.5.1', 8, box=[b for b in caselle(8, 120, 132) if 140 < b['cy'] < 160][0])
for k, lab, y in (('urb.prg', 'PRG', 663.2), ('urb.pp', 'PIANO', 681.5), ('urb.pdr', 'PIANO', 699.8), ('urb.pip', 'P.I.P', 718.1),
                  ('urb.peep', 'P.E.E.P.', 736.4), ('urb.altro', 'ALTRO:', 754.7)):
    S(k, 8, lab, y, lato='sx')
    w = parola(8, lab, y)
    RIS['campi'].append(dict(k=k + '.specifica', p=8, x=212, y=round(w['y1'] - 1, 1), w=132))
    RIS['campi'].append(dict(k=k + '.zona', p=8, x=360, y=round(w['y1'] - 1, 1), w=88))
    RIS['campi'].append(dict(k=k + '.art', p=8, x=464, y=round(w['y1'] - 1, 1), w=90))

# pagina 9: 2BIS e note
S('2BIS.1', 9, box=[b for b in caselle(9, 60, 75) if b['cy'] < 80][0])
S('2BIS.2', 9, box=[b for b in caselle(9, 60, 75) if 85 < b['cy'] < 110][0])
S('2BIS.2.non_iniziate', 9, box=[b for b in caselle(9, 80, 95) if 120 < b['cy'] < 130][0])
S('2BIS.2.sanatoria', 9, box=[b for b in caselle(9, 80, 95) if 130 < b['cy'] < 140][0])
T('2BIS.casistica', 9, 'riguardano:', 214.1)
T('note_1', 9, '_____', 741.6, sotto=True); T('note_2', 9, '_____', 751.9, sotto=True)

# pagina 10: data e luogo del progettista, titolare del trattamento
T('prog.luogo_data', 10, '_____', 207.6, sotto=True, w=120)
T('suap_di_2', 10, 'di', 494.1, dopo=180)

# pagine 11-12: quadro riepilogativo (caselle disegnate, dall'alto in basso)
nomi11 = ['all.procura', 'all.soggetti', 'all.diritti', 'all.identita', 'all.assenso', 'all.oblazione_corso', 'all.oblazione_realizzato',
          'all.prospetto_contributo', 'all.ricevuta_contributo', 'all.notifica', 'all.relazione', 'all.grafici', 'all.foto',
          'all.copertura', 'all.aut_sismica', 'all.dep_minore', 'all.dep_privi_tolleranze']
c11 = caselle(11, 50, 80); c12 = caselle(12, 50, 80)
# le righe con la spunta gia' stampata (soggetti coinvolti, relazione, grafici) non hanno la casella vuota
print('caselle pagina 11:', len(c11), 'pagina 12:', len(c12))
for k, b in zip(['all.procura', 'all.diritti', 'all.identita', 'all.assenso', 'all.oblazione_corso', 'all.oblazione_realizzato',
                 'all.prospetto_contributo', 'all.ricevuta_contributo', 'all.notifica', 'all.foto', 'all.copertura',
                 'all.aut_sismica', 'all.dep_minore', 'all.dep_privi_tolleranze'], c11):
    S(k, 11, box=b)
for k, b in zip(['all.dep_privi_2bis', 'all.altre_segnalazioni', 'all.atti_assenso'], c12):
    S(k, 12, box=b)
T('all.altre_segnalazioni.testo', 12, '_____', 224.1, sotto=True)
T('all.atti_assenso.testo', 12, '_____', 393.2, sotto=True)
