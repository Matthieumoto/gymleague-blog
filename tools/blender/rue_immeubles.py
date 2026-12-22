"""Immeubles de la rue : murs percés, bandeaux, corniches, toits, lucarnes, souches de cheminée, descentes d'eau."""
import math
from dataclasses import dataclass, field, replace

import rue_baies as B
from rue_commun import Matiere, peint

CUIVRE = peint(0x6F7479, .25)
MITRON = Matiere('menuiseries', 0xA5603F, 0, .05, 'uni')


@dataclass
class Immeuble:
    larg: float
    rdc: float                           # hauteur du rez-de-chaussée
    etages: tuple                        # hauteurs des étages
    mur: Matiere
    pierre: Matiere                      # bandeaux, corniche, tableaux
    baies: tuple                         # centres des travées
    style: B.Style
    allege: float = .55                  # hauteur d'appui aux étages
    mur_rdc: Matiere = None
    socle: Matiere = None
    haut_socle: float = .6
    corniche: str = 'pierre'             # 'pierre', 'simple', 'gouttiere'
    toit: str = 'tuile'                  # 'tuile', 'mansarde', 'plat'
    couverture: Matiere = None
    lucarnes: tuple = ()
    cheminees: tuple = ()
    chaine: Matiere = None               # chaînes d'angle
    percements: tuple = ()               # rez-de-chaussée : (fonction, dict)
    balcon: tuple = ()                   # (étage, u0, u1, genre)
    profondeur: float = 9.0
    detail: int = 2
    fermes: dict = field(default_factory=dict)      # (étage, travée) -> part de volet fermée
    descente: float = None
    finesse: float = 20


def toiture(m, d, r, s, h):
    larg, c = s.larg, s.couverture
    if s.toit == 'plat':
        m.boite(r, 0, larg, h, h + .5, -.25, .02, s.pierre, 'dh')
        m.rect(r.dans(0, h + .02, 0, 0, -90), 0, larg, 0, s.profondeur, 0, peint(0x6E6E6C, .02))
        return h + .5
    if s.toit == 'mansarde':
        brisis, incl = 2.45, .62
        a, b = (h, .12), (h + brisis, .12 - incl)
        m.face([r.p(0, a[0], a[1]), r.p(larg, a[0], a[1]), r.p(larg, b[0], b[1]), r.p(0, b[0], b[1])], c, uv=[(0, 0), (larg / 2.7, 0), (larg / 2.7, .93), (0, .93)])
        m.boite(r, 0, larg, b[0] - .06, b[0] + .08, b[1] - .1, b[1] + .07, CUIVRE, 'dhb')
        som, fond = h + brisis + 1.5, -s.profondeur / 2
        m.face([r.p(0, b[0], b[1]), r.p(larg, b[0], b[1]), r.p(larg, som, fond), r.p(0, som, fond)], CUIVRE)
        for u in s.lucarnes:
            lucarne(m, r, u, h + .25, .02, s)
    else:
        som, fond = h + s.profondeur / 2 * .84, -s.profondeur / 2
        m.face([r.p(0, h - .12, .34), r.p(larg, h - .12, .34), r.p(larg, som, fond), r.p(0, som, fond)], c)
        m.boite(r, 0, larg, h - .17, h - .1, .2, .36, peint(0xB9B2A4, .05), 'db')
        m.boite(r, 0, larg, som - .06, som + .08, fond - .12, fond + .12, c, 'dh')
        for u in s.lucarnes:
            tabatiere(m, r, u, h, s)
    for u, w, n in s.cheminees:
        souche(m, d, r, u, w, (som if w < -2 else som - 1) - .6, n, s)
    # Pignons au-dessus des voisins
    for u, sens in ((0, -1), (larg, 1)):
        q = [(h, 0), (h + 2.45, -.5), (som, fond), (h, fond)] if s.toit == 'mansarde' else [(h - .1, .2), (som - .02, fond), (h - .1, fond)]
        pts = [r.p(u, v, w) for v, w in q]
        m.face(pts if sens < 0 else pts[::-1], s.mur if s.mur.couche == 'enduit' else replace(s.pierre, teinte=0xB3A48C), nuance=.86)
    return som


def lucarne(m, r, u, v, w, s):
    """Lucarne à fronton cintré simplifié, en bois peint, joues en ardoise."""
    l, ht, q = 1.05, 1.62, .10
    bl = s.pierre
    m.boite(r, u - l / 2 - .14, u - l / 2, v, v + ht, -.9, w + q, bl, 'dgr')
    m.boite(r, u + l / 2, u + l / 2 + .14, v, v + ht, -.9, w + q, bl, 'dgr')
    m.boite(r, u - l / 2 - .2, u + l / 2 + .2, v - .1, v, -.5, w + q + .08, bl, 'dhgr')
    B.croisee(m, r, u - l / 2, u + l / 2, v, v + ht, w + q - .14, s.style, s.detail)
    m.boite(r, u - l / 2 - .14, u + l / 2 + .14, v + ht, v + ht + .16, -.9, w + q, bl, 'dgr')
    n = 6
    for i in range(n):
        a, b = math.pi * (1 - i / n), math.pi * (1 - (i + 1) / n)
        ra, h0 = l / 2 + .22, v + ht + .16
        A, D = (u + ra * math.cos(a), h0 + .42 * math.sin(a)), (u + ra * math.cos(b), h0 + .42 * math.sin(b))
        m.face([r.p(u, h0, w + q), r.p(D[0], D[1], w + q), r.p(A[0], A[1], w + q)][::-1], bl, uv=None if bl.couche != 'menuiseries' else m.uv_case('uni', 3))
        m.face([r.p(A[0], A[1], w + q + .06), r.p(D[0], D[1], w + q + .06), r.p(D[0], D[1], -1.4), r.p(A[0], A[1], -1.4)], CUIVRE)
        m.face([r.p(A[0], A[1] - .05, w + q + .06), r.p(D[0], D[1] - .05, w + q + .06), r.p(D[0], D[1], w + q + .06), r.p(A[0], A[1], w + q + .06)], CUIVRE)


def tabatiere(m, r, u, h, s):
    """Fenêtre de toit posée dans la pente."""
    p = math.degrees(math.atan2(s.profondeur / 2 * .84, s.profondeur / 2 + .34))
    f = r.dans(u, h - .12, .34, 0, -(90 - p))
    a = 1.5
    m.boite(f, -.4, .4, a, a + 1.0, 0, .07, CUIVRE, 'dghrb')
    m.rect(f, -.33, .33, a + .07, a + .93, .075, B.VERRE, uv=[(0, .8), (1, .8), (1, 1), (0, 1)])


def souche(m, d, r, u, w, v, n, s):
    """Souche de cheminée en brique, couronnement, mitrons ; parfois une antenne."""
    l = .36 * n + .3
    br = Matiere('brique', 0x9A6248)
    m.boite(r, u - l / 2, u + l / 2, v - 1.2, v + 1.25, w - .3, w + .3, br, 'dgrf')
    m.boite(r, u - l / 2 - .07, u + l / 2 + .07, v + 1.25, v + 1.4, w - .37, w + .37, s.pierre, 'dghrbf')
    for i in range(n):
        x = u + (i - (n - 1) / 2) * .36
        m.tube(r.p(x, v + 1.4, w), r.p(x, v + 1.82, w), .13, .10, 8, MITRON, True)
    if m.g.random() < .55:
        d.panneau_decoupe(r, u + l / 2 - .5, u + l / 2 + .75, v + 1.0, v + 2.6, w + .31, 'antenne', 1, 0x4A4C50)


def corniche(m, r, s, h):
    l = s.larg
    if s.corniche == 'pierre':
        pts = [(h - .62, 0), (h - .60, .05), (h - .42, .05), (h - .40, .10), (h - .30, .13), (h - .25, .30), (h - .10, .32), (h - .06, .40), (h, .42), (h + .02, 0)]
        m.profil(r, 0, l, pts, s.pierre)
        n = int(l / .34)
        if s.detail > 1:                                 # modillons
            for i in range(n):
                u = (i + .5) * l / n
                m.boite(r, u - .06, u + .06, h - .40, h - .25, .05, .26, s.pierre, 'dgrb')
    elif s.corniche == 'simple':
        m.profil(r, 0, l, [(h - .30, 0), (h - .28, .06), (h - .16, .08), (h - .12, .18), (h, .20), (h + .01, 0)], s.pierre)
    gouttiere(m, r, 0, l, h + (.02 if s.corniche == 'pierre' else -.06), .42 if s.corniche == 'pierre' else .36)


def gouttiere(m, r, u0, u1, v, w):
    """Gouttière demi-ronde en zinc."""
    n, ra = 4, .075
    for i in range(n):
        a, b = math.pi * i / n, math.pi * (i + 1) / n
        A, D = (v - ra * math.sin(a), w + ra * math.cos(a)), (v - ra * math.sin(b), w + ra * math.cos(b))
        m.face([r.p(u0, D[0], D[1]), r.p(u1, D[0], D[1]), r.p(u1, A[0], A[1]), r.p(u0, A[0], A[1])], CUIVRE)
    m.rect(r.dans(0, v, w, 0, -90), u0, u1, -ra, ra, -.03, peint(0x2A2B2C))


def descente(m, r, u, h, w):
    """Descente d'eau pluviale, colliers et dauphin en fonte."""
    m.tube(r.p(u, 1.7, .10), r.p(u, h - .75, .10), .05, .05, 8, CUIVRE)
    m.tube(r.p(u, h - .75, .10), r.p(u, h - .08, w), .05, .05, 8, CUIVRE)
    m.tube(r.p(u, .12, .10), r.p(u, 1.72, .10), .058, .058, 8, peint(0x4E5254, .2))
    m.tube(r.p(u, .12, .10), r.p(u, .04, .19), .058, .055, 8, peint(0x4E5254, .2), True)
    for v in (2.4, 4.6, 6.8, 9.0):
        if v < h - 1:
            m.tube(r.p(u, v, .10), r.p(u, v + .05, .10), .062, .062, 8, CUIVRE, True)


def chaines(m, r, s, v0, v1):
    """Chaînes d'angle : assises longues et courtes, en légère saillie."""
    n = max(2, int((v1 - v0) / .33))
    for i in range(n):
        a, b = v0 + (v1 - v0) * i / n, v0 + (v1 - v0) * (i + 1) / n
        l = .62 if i % 2 else .40
        for u0, u1 in ((0, l), (s.larg - l, s.larg)):
            m.boite(r, u0, u1, a + .008, b - .008, 0, .03, s.chaine, 'dgr' + ('hb' if s.detail > 1 else ''), nuance=m.g.uniform(.92, 1.06))


def balcon(m, d, r, u0, u1, v, genre, pierre, avance=.75):
    """Balcon filant : dalle moulurée, consoles, ferronnerie sur trois côtés."""
    m.profil(r, u0, u1, [(v - .17, 0), (v - .16, avance - .12), (v - .11, avance - .02), (v - .05, avance), (v, avance), (v + .001, 0)], pierre)
    n = max(2, round((u1 - u0) / 1.7))
    for i in range(n + 1):
        u = u0 + .18 + (u1 - u0 - .36) * i / n
        m.boite(r, u - .09, u + .09, v - .34, v - .17, 0, avance * .72, pierre, 'dgrb')
        m.boite(r, u - .09, u + .09, v - .56, v - .34, 0, avance * .32, pierre, 'dgrb')
    a = avance - .06
    d.panneau_decoupe(r, u0 + .03, u1 - .03, v, v + .98, a, genre, max(1, round(u1 - u0)) / 2)
    m.boite(r, u0 + .01, u1 - .01, v + .97, v + 1.0, a - .025, a + .025, B.FER, 'dhb')
    for u, lac in ((u0 + .03, 90), (u1 - .03, 90)):
        f = r.dans(u, 0, 0, lac)
        d.panneau_decoupe(f, -a, 0, v, v + .98, 0, genre, .5)


def immeuble(m, d, r, s):
    """Dessine l'immeuble dans le repère r (coin bas gauche de la façade). Renvoie la hauteur de l'égout."""
    h = s.rdc + sum(s.etages)
    panneau = m.ouvre(r, s.larg, h, s.finesse, 'facade')
    trous_rdc = [f(m, r, **a) for f, a in s.percements]
    trous_rdc = [t for t in trous_rdc if t]
    trous, v = [], s.rdc
    for e, he in enumerate(s.etages):
        filant = [b for b in s.balcon if b[0] == e]
        for k, u in enumerate(s.baies):
            x = u + (m.g.uniform(-.015, .015) if s.detail > 1 else 0)
            grand = any(b[1] < u < b[2] for b in filant)
            st = replace(s.style, garde='', appui=None) if grand else s.style
            bas, haut = (v + .06, s.style.haut + s.allege - .06) if grand else (v + s.allege, None)
            trous.append(B.fenetre(m, d, r, x, bas, st, s.detail, s.fermes.get((e, k), 0), haut))
        for b in filant:
            balcon(m, d, r, b[1], b[2], v, b[3], s.pierre)
        if e and s.detail > 1:
            m.profil(r, 0, s.larg, [(v - .07, 0), (v - .06, .035), (v + .05, .05), (v + .08, 0)], s.pierre, False)
        v += he
    ecl = m.g.random()
    socle = s.haut_socle if s.socle else 0
    if s.mur_rdc:
        m.mur(r, s.larg, s.rdc, trous_rdc, s.mur_rdc, panneau, bas=socle, alea=ecl)
        m.mur(r, s.larg, h, trous, s.mur, panneau, bas=s.rdc, alea=ecl)
    else:
        m.mur(r, s.larg, h, trous + trous_rdc, s.mur, panneau, bas=socle, alea=ecl)
    if s.socle:
        m.mur(r, s.larg, socle, trous_rdc, s.socle, panneau, w=.03, alea=ecl)
        libre, bords = 0.0, sorted((t[0], t[1]) for t in trous_rdc if t[2] < socle)
        for a, b in [*bords, (s.larg, s.larg)]:
            if a - libre > .02:
                m.boite(r, libre, a, 0, socle, 0, .03, s.socle, 'hgr')
            libre = b
    m.profil(r, 0, s.larg, [(s.rdc - .16, 0), (s.rdc - .14, .06), (s.rdc - .04, .08), (s.rdc, .15), (s.rdc + .05, .15), (s.rdc + .08, 0)], s.pierre)
    if s.chaine:
        chaines(m, r, s, s.rdc + .1 if s.mur_rdc else socle + .05, h - .65)
    corniche(m, r, s, h)
    if s.descente is not None:
        descente(m, r, s.descente, h, .42 if s.corniche == 'pierre' else .36)
    toiture(m, d, r, s, h)
    return h


def pignon(m, r, larg, haut, mat, finesse=9, fenetres=(), style=None, d=None):
    """Mur latéral simple, quelques fenêtres."""
    p = m.ouvre(r, larg, haut, finesse, 'pignon')
    trous = [B.fenetre(m, d, r, u, v, style, 1) for u, v in fenetres]
    m.mur(r, larg, haut, trous, mat, p)
