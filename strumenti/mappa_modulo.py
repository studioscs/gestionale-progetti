#!/usr/bin/env python3
"""
MAPPA DI UN MODULO PDF «PIATTO» (senza campi da compilare)

I moduli edilizi della Regione Marche sono stampe in PDF: non hanno campi.
Il gestionale li compila scrivendo SOPRA il modulo originale, nei punti
giusti. Questo strumento trova quei punti una volta per tutte e li scrive in
un file .json accanto al PDF (moduli/<nome>.json):

  - le parole del modulo con la loro posizione (pdftotext -bbox);
  - le caselle da spuntare: quelle scritte come carattere (Wingdings) e
    quelle disegnate (riconosciute dall'immagine della pagina);
  - la «ricetta» del modulo (file <nome>.ricetta.py, accanto a questo
    strumento) dice quale dato va dove: «dopo la parola X alla riga Y».

Uso:  python3 strumenti/mappa_modulo.py moduli/marche_cila.pdf strumenti/marche_cila_ricetta.py
Serve: poppler-utils (pdftotext, pdftoppm), python3 con pillow, numpy, scipy.
"""
import sys, re, json, html, subprocess, tempfile, os, runpy
from PIL import Image
import numpy as np
from scipy import ndimage

PDF, RICETTA = sys.argv[1], sys.argv[2]
OUT = os.path.splitext(PDF)[0] + '.json'
tmp = tempfile.mkdtemp()

# --- le parole ---
subprocess.run(['pdftotext', '-bbox', PDF, tmp + '/b.html'], check=True)
src = open(tmp + '/b.html', encoding='utf-8').read()
pagine = re.split(r'<page ', src)[1:]
DIM = [tuple(float(v) for v in re.match(r'width="([\d.]+)" height="([\d.]+)"', pg).groups()) for pg in pagine]
PAROLE = {}
for i, pg in enumerate(pagine, 1):
    PAROLE[i] = [dict(x0=float(a), y0=float(b), x1=float(c), y1=float(d), t=html.unescape(t))
                 for a, b, c, d, t in re.findall(r'xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</word>', pg)]

# --- le caselle ---
subprocess.run(['pdftoppm', '-r', '288', '-png', PDF, tmp + '/p'], check=True)
CASELLE = {}
for i in PAROLE:
    fn = [f for f in os.listdir(tmp) if re.match(r'p-0*%d\.png$' % i, f)][0]
    a = np.array(Image.open(tmp + '/' + fn).convert('L')) < 128
    lab, n = ndimage.label(a, structure=np.ones((3, 3)))   # anche gli spigoli in diagonale
    out = []
    for sl in ndimage.find_objects(lab):
        h = sl[0].stop - sl[0].start; w = sl[1].stop - sl[1].start
        if 14 <= w <= 48 and 14 <= h <= 48 and abs(w - h) < 7:
            sub = a[sl]
            inner = sub[h // 4:h - h // 4, w // 4:w - w // 4].mean()
            # i quattro lati: una riga (o colonna) quasi piena vicino al bordo
            edge = min(sub[:4].mean(1).max(), sub[-4:].mean(1).max(), sub[:, :4].mean(0).max(), sub[:, -4:].mean(0).max())
            if sub.mean() < 0.45 and inner < 0.03 and edge > 0.75:
                out.append(dict(cx=(sl[1].start + w / 2) / 4, cy=(sl[0].start + h / 2) / 4, s=w / 4))
    for p in PAROLE[i]:   # caselle come carattere
        if p['t'] in ('', '', '', '☐'):
            c = dict(cx=(p['x0'] + p['x1']) / 2, cy=(p['y0'] + p['y1']) / 2 + 0.5, s=6.5)
            if not any(abs(c['cx'] - o['cx']) < 4 and abs(c['cy'] - o['cy']) < 4 for o in out): out.append(c)
    CASELLE[i] = out

def parola(p, testo, y=None, dopo_x=0, n=0):
    """la parola (o l'inizio di parola) piu' vicina alla riga y"""
    c = [w for w in PAROLE[p] if (w['t'] == testo or w['t'].startswith(testo)) and w['x0'] >= dopo_x]
    if y is not None: c = [w for w in c if abs(w['y1'] - y) < 4]
    if not c: raise SystemExit('pagina %d: non trovo «%s» (y=%s)' % (p, testo, y))
    c.sort(key=lambda w: (w['y1'], w['x0']))
    return c[n]

def campo_dopo(p, w):
    """il primo spazio da riempire (_____ o |__|__|) a destra di w, sulla stessa riga"""
    c = [v for v in PAROLE[p] if abs(v['y1'] - w['y1']) < 5 and v['x0'] >= w['x0'] and ('__' in v['t'])]
    c.sort(key=lambda v: v['x0'])
    if not c: raise SystemExit('pagina %d: niente da riempire dopo «%s»' % (p, w['t']))
    return c[0]

RIS = {'pagine': len(PAROLE), 'dim': DIM, 'campi': [], 'celle': [], 'spunte': []}

def T(k, p, testo, y=None, w=None, dopo=0, n=0, sotto=False, dx=0):
    """testo libero sulla riga ____ dopo la parola"""
    a = parola(p, testo, y, dopo, n)
    f = campo_dopo(p, a) if not sotto else a
    s = f['t']; cw = (f['x1'] - f['x0']) / max(1, len(s))
    i = s.index('__')
    x0 = f['x0'] + i * cw + 1 + dx
    RIS['campi'].append(dict(k=k, p=p, x=round(x0, 1), y=round(f['y1'] - 2.2, 1), w=round(w or (f['x1'] - x0), 1)))

def R(k, p, ys, testo='_____', w=None):
    """un testo lungo che va a capo sulle righe ____ alle altezze ys (pagina p)"""
    for i, y in enumerate(ys):
        f = parola(p, testo, y); s = f['t']; cw = (f['x1'] - f['x0']) / max(1, len(s))
        x0 = f['x0'] + s.index('__') * cw + 1
        RIS['campi'].append(dict(k=k, p=p, x=round(x0, 1), y=round(f['y1'] - 2.2, 1), w=round(w or (f['x1'] - x0), 1), r=i))

def D(k, p, y, w=200, giu=20):
    """data e luogo: si scrive sotto la scritta «Data e luogo» della riga y"""
    a = parola(p, 'Data', y)
    RIS['campi'].append(dict(k=k, p=p, x=round(a['x0'], 1), y=round(a['y1'] + giu, 1), w=w))

def C(k, p, testo, y=None, dopo=0, n=0):
    """caselle |__|__|: un carattere per casella"""
    a = parola(p, testo, y, dopo, n)
    f = campo_dopo(p, a); s = f['t']; cw = (f['x1'] - f['x0']) / len(s)
    xs = [round(f['x0'] + (m.start() + 1) * cw, 1) for m in re.finditer('__', s)]
    RIS['celle'].append(dict(k=k, p=p, y=round(f['y1'] - 3, 1), x=xs))

def S(k, p, testo=None, y=None, lato='dx', n=0, box=None):
    """la casella da spuntare accanto all'etichetta (a destra dell'etichetta, o a sinistra)"""
    if box is not None:
        b = box
    else:
        a = parola(p, testo, y, 0, n)
        ym = (a['y0'] + a['y1']) / 2
        c = [b for b in CASELLE[p] if abs(b['cy'] - ym) < 6]
        c = [b for b in c if (b['cx'] > a['x0'] if lato == 'dx' else b['cx'] < a['x0'])]
        c.sort(key=lambda b: abs(b['cx'] - (a['x1'] if lato == 'dx' else a['x0'])))
        if not c: raise SystemExit('pagina %d: nessuna casella per «%s»' % (p, testo))
        b = c[0]
    RIS['spunte'].append(dict(k=k, p=p, x=round(b['cx'], 1), y=round(b['cy'], 1), s=round(b['s'], 1)))
    USATE.append((p, b['cx'], b['cy']))

USATE = []   # caselle gia' assegnate dalla ricetta

def caselle(p, x_min=0, x_max=9999):
    return sorted([b for b in CASELLE[p] if x_min <= b['cx'] <= x_max], key=lambda b: b['cy'])

# --- le voci del modulo, trovate da sole ---
# Ogni casella non assegnata dalla ricetta diventa una «voce»: il suo codice
# (a.1, 1TER.2.3 ...), il testo accanto e gli spazi da riempire nel testo
# (data, numero ...). Le voci sono raggruppate per quadro (a), b), 1), 2) ...):
# la finestra del gestionale si costruisce da qui.
RE_COD = re.compile(r'^(\d+(BIS|TER|QUATER)?|[a-z](-BIS|-bis)?)(\.\d+|\.\(\d+-\d+\))+\.?$|^(\d+(BIS|TER|QUATER)|[a-z](-BIS|-bis)?)\.\d*\.?$')
RE_TIT = re.compile(r'^(\d+(BIS|TER|QUATER|QUINQUIES)?|[a-z](-BIS|-bis)?)\)$')

def righe(p):
    out = []
    for w in sorted(PAROLE[p], key=lambda w: (w['y1'], w['x0'])):
        if w['t'] in ('\uf0a8', '\uf06f', '\uf071', '☐'): continue
        if w['y1'] - w['y0'] < 7 and re.match(r'^[\d*]+$', w['t']): continue   # i richiami delle note (apici)
        if out and abs(out[-1][0] - w['y1']) < 2.5: out[-1][1].append(w)
        else: out.append([w['y1'], [w]])
    for r in out: r[1].sort(key=lambda w: w['x0'])
    return out

def spazi(w):
    """gli spazi da riempire dentro una parola (anche attaccati al testo: «____(Ad»)"""
    s = w['t']; cw = (w['x1'] - w['x0']) / max(1, len(s)); out = []
    for m in re.finditer(r'(\|__)+\||_{3,}', s):
        x0 = w['x0'] + m.start() * cw; x1 = w['x0'] + m.end() * cw
        if m.group().startswith('|'):
            xs = [round(w['x0'] + (mm.start() + 1) * cw, 1) for mm in re.finditer('__', m.group())]
            xs = [round(x + m.start() * cw, 1) for x in xs]
            out.append(dict(celle=xs, x0=x0, x1=x1))
        else:
            out.append(dict(x0=x0 + 1, x1=x1))
    return out

_BORDI = {}
def bordi(p):
    """le linee delle tabelle della pagina: orizzontali [(y, x0, x1)], verticali [(x, y0, y1)]"""
    if p not in _BORDI:
        import pdfplumber
        pg = pdfplumber.open(PDF).pages[p - 1]
        o = [(e['top'], e['x0'], e['x1']) for e in pg.edges if e['orientation'] == 'h']
        v = [(e['x0'], e['top'], e['bottom']) for e in pg.edges if e['orientation'] == 'v']
        _BORDI[p] = (o, v)
    return _BORDI[p]

def cella_a_destra(p, b):
    """il testo della cella di tabella a destra della casella (la colonna dopo quella della casella)"""
    o, v = bordi(p)
    sopra = [y for y, x0, x1 in o if x0 <= b['cx'] <= x1 and y < b['cy'] - 2]
    sotto = [y for y, x0, x1 in o if x0 <= b['cx'] <= x1 and y > b['cy'] + 2]
    if not sopra or not sotto: return None
    y0, y1 = max(sopra), min(sotto)
    vv = []
    for x in sorted(x for x, a, c in v if a <= (y0 + y1) / 2 <= c and x > b['cx'] + 4):
        if not vv or x - vv[-1] > 3: vv.append(x)   # i bordi doppi valgono uno
    if len(vv) < 2: return None
    x0, x1 = vv[0] - 1, vv[1] + 1
    ws = sorted([w for w in PAROLE[p] if x0 <= w['x0'] and w['x1'] <= x1 + 1 and y0 < (w['y0'] + w['y1']) / 2 < y1], key=lambda w: (round(w['y1']), w['x0']))
    return ' '.join(w['t'] for w in ws)

def voci_automatiche(pagine=None, x_titolo=80, salta=()):
    usate = lambda p, b: any(q == p and abs(b['cx'] - x) < 3 and abs(b['cy'] - y) < 3 for q, x, y in USATE)
    sezioni = [dict(t='Intestazione', voci=[])]
    codici = {}
    tutte = []
    for p in (pagine or range(2, RIS['pagine'] + 1)):
        if p in salta: continue
        R = righe(p)
        box = sorted([b for b in CASELLE[p] if not usate(p, b)], key=lambda b: (b['cy'], b['cx']))
        ev = [('t', r[0], r) for r in R if (r[1][0]['x0'] < x_titolo and RE_TIT.match(r[1][0]['t']))
              or (r[1][0]['t'] == 'DOCUMENTAZIONE' and len(r[1]) > 1 and r[1][1]['t'].isupper())]
        ev += [('b', b['cy'] + 3, b) for b in box]
        ev.sort(key=lambda e: (e[1], 0 if e[0] == 't' else 1, e[2]['cx'] if e[0] == 'b' else 0))
        for tipo, y, o in ev:
            if tipo == 't':
                sezioni.append(dict(t=' '.join(w['t'] for w in o[1])[:110], voci=[])); continue
            b = o
            # la riga della casella
            ri = [i for i, r in enumerate(R) if abs(r[0] - (b['cy'] + 3)) < 5]
            if not ri: continue
            i0 = min(ri, key=lambda i: abs(R[i][0] - (b['cy'] + 3)))
            riga = R[i0][1]
            sin = [w for w in riga if w['x1'] <= b['cx'] and b['cx'] - w['x1'] < 45]
            des = [w for w in riga if w['x0'] >= b['cx']]
            cod = ''
            if des and RE_COD.match(des[0]['t']) and des[0]['x0'] - b['cx'] < 20: cod = des[0]['t']; des = des[1:]
            elif sin and (RE_COD.match(sin[-1]['t']) or re.match(r'^\.[\d.]+$', sin[-1]['t'])):
                # il codice a volte e' spezzato in due parole attaccate: «f.» «1.2.» = f.1.2, «a-bis» «.1.» = a-bis.1
                cod = sin[-1]['t'] if RE_COD.match(sin[-1]['t']) else ''
                prima = [w for w in riga if w['x1'] <= sin[-1]['x0'] + 0.5 and sin[-1]['x0'] - w['x1'] < 4]
                if prima and RE_COD.match(prima[-1]['t'] + sin[-1]['t']): cod = prima[-1]['t'] + sin[-1]['t']
            # altre caselle sulla stessa riga: il testo si ferma alla prossima
            prossima = min([c['cx'] for c in box if abs(c['cy'] - b['cy']) < 4 and c['cx'] > b['cx'] + 3] + [9999])
            testo, campi, last = [], [], None
            def prendi(ws, fine):
                nonlocal last
                for n_w, w in enumerate(ws):
                    if w['x0'] > fine: break
                    # un grande spazio vuoto chiude il testo (colonne di tabella), a meno che dopo ci sia da riempire («n. ____ del |__|»)
                    if last is not None and w['x0'] - last > 45 and not any('__' in z['t'] for z in ws[n_w:]): break
                    sp = spazi(w)
                    resto = re.sub(r'(\|__)+\||_{3,}', ' ', w['t']).strip()
                    for f in sp:
                        lab = ' '.join([x for x in testo if x != '…'][-2:])
                        f.update(y=w['y1'], p=p, l=lab)
                        if re.fullmatch(r'_{10,}', w['t']) and len(ws) == 1 and last is None: f['r'] = 1   # una riga intera
                        campi.append(f); testo.append('…')
                    if resto: testo.append(resto)
                    last = w['x1']
            x_test = des[0]['x0'] if des else b['cx'] + 8
            tab = None
            if not cod and (not des or des[0]['x0'] - b['cx'] > 20): tab = cella_a_destra(p, b)
            if tab is not None:
                t = re.sub(r'\s+', ' ', tab).strip()
                if not t:   # cella senza bordi chiari: il testo accanto, all'altezza della casella
                    ws = sorted([w for w in PAROLE[p] if b['cx'] + 15 < w['x0'] < b['cx'] + 200 and abs((w['y0'] + w['y1']) / 2 - b['cy']) < 14],
                                key=lambda w: (round(w['y1']), w['x0']))
                    t = ' '.join(w['t'] for w in ws)
                v = dict(c='', l=t[:260], p=p, x=round(b['cx'], 1), y=round(b['cy'], 1), s=round(b['s'], 1), campi=[], all=1)
                sezioni[-1]['voci'].append(v); tutte.append(v); continue
            prendi(des, prossima)
            # le righe sotto, rientrate come il testo, fino alla prossima casella o al prossimo quadro
            j = i0 + 1; n = 0
            while j < len(R) and R[j][0] - R[j - 1][0] < 18:
                ws = R[j][1]
                if n >= 4 and not (len(ws) == 1 and re.fullmatch(r'_{10,}', ws[0]['t'])): break
                if any(abs(c['cy'] + 3 - R[j][0]) < 5 for c in CASELLE[p]): break
                riga_intera = len(ws) == 1 and re.fullmatch(r'_{10,}', ws[0]['t'])
                # una riga meno rientrata vale solo se ha spazi da riempire («del ____» a capo)
                con_spazi = any('__' in w['t'] for w in ws) and ws[0]['x0'] > b['cx'] - 45
                if (ws[0]['x0'] < x_test - 4 and not riga_intera and not con_spazi) or RE_COD.match(ws[0]['t']) or RE_TIT.match(ws[0]['t']): break
                last = None; prendi(ws, 9999); j += 1; n += 1
            t = re.sub(r'\s+', ' ', ' '.join(testo)).strip()
            if len(t) > 260: t = t[:257].rsplit(' ', 1)[0] + '…'
            cod = cod.rstrip('.')
            v = dict(c=cod, l=t, p=p, x=round(b['cx'], 1), y=round(b['cy'], 1), s=round(b['s'], 1), campi=campi)
            sezioni[-1]['voci'].append(v); tutte.append(v)
            if cod: codici[cod] = codici.get(cod, 0) + 1
    # le chiavi: il codice se e' unico nel modulo, altrimenti codice@pagina, o la posizione
    visti = {}
    for v in tutte:
        k = v['c'] if v['c'] and codici[v['c']] == 1 else (v['c'] + '@' if v['c'] else ('all' if v.get('all') else 'p')) + str(v['p']) + ('.' + str(round(v['y'])) if not v['c'] or codici[v['c']] > 1 else '')
        while k in visti: k += "'"
        visti[k] = 1; v['k'] = k
        RIS['spunte'].append(dict(k=k, p=v['p'], x=v['x'], y=v['y'], s=v['s']))
        fc = []; gruppi = []
        for f in v['campi']:
            if f.get('r') and gruppi and gruppi[-1][-1].get('r'): gruppi[-1].append(f)
            else: gruppi.append([f])
        for n, g in enumerate(gruppi):
            fk = k + '#' + str(n + 1); f = g[0]
            if len(g) > 1 or f.get('r'):
                for i, h in enumerate(g):
                    RIS['campi'].append(dict(k=fk, p=h['p'], x=round(h['x0'], 1), y=round(h['y'] - 2.2, 1), w=round(h['x1'] - h['x0'], 1), r=i))
                fc.append(dict(k=fk, l=f['l'], righe=len(g)))
                continue
            if 'celle' in f:
                RIS['celle'].append(dict(k=fk, p=f['p'], y=round(f['y'] - 3, 1), x=f['celle']))
                fc.append(dict(k=fk, l=f['l'], n=len(f['celle'])))
            else:
                RIS['campi'].append(dict(k=fk, p=f['p'], x=round(f['x0'], 1), y=round(f['y'] - 2.2, 1), w=round(f['x1'] - f['x0'], 1)))
                fc.append(dict(k=fk, l=f['l']))
        v['campi'] = fc
        for z in ('x', 'y', 's'): del v[z]
    RIS['voci'] = [s for s in sezioni if s['voci']]

runpy.run_path(RICETTA, init_globals=dict(T=T, C=C, S=S, R=R, D=D, caselle=caselle, parola=parola, PAROLE=PAROLE, RIS=RIS, voci_automatiche=voci_automatiche, righe=righe))
json.dump(RIS, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
print('scritto', OUT, '·', len(RIS['campi']), 'campi,', len(RIS['celle']), 'gruppi di caselle,', len(RIS['spunte']), 'spunte', '·', sum(len(s['voci']) for s in RIS.get('voci', [])), 'voci in', len(RIS.get('voci', [])), 'quadri')
