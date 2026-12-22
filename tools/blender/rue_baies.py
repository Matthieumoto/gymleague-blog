"""Percements de façade : fenêtres, volets, garde-corps, portes, vitrines de commerce, rideaux baissés, soupiraux.

Toutes les fonctions dessinent dans le repère d'une façade (u vers la droite, v vers le haut, w vers la rue, mur en w = 0) et
renvoient le trou à percer dans le mur (u0, u1, v0, v1). `detail` : 2 = vu de près, 1 = lointain."""
from dataclasses import dataclass, replace

from rue_commun import FENETRE, VITRINE, Maille, Matiere, bois, peint

BLANC, SOMBRE = peint(0xE4E1D8, .15), peint(0x17181A, .1)
ZINC = peint(0x8F969B, .3)
FER = Matiere('menuiseries', 0x23262A, 0, .2, 'uni')
VERRE = Matiere('menuiseries', 0x808080, FENETRE, 1, 'uni')
VERRE_BOUTIQUE = Matiere('menuiseries', 0x808080, VITRINE, 1, 'uni')
PLEIN = [(0, 0), (1, 0), (1, 1), (0, 1)]


@dataclass(frozen=True)
class Style:
    """Habillage commun aux fenêtres d'une façade."""
    larg: float = 1.1
    haut: float = 1.9
    prof: float = .20                    # retrait de la menuiserie
    cadre: Matiere = BLANC
    petits_bois: int = 2                 # traverses par vantail
    tableau: Matiere = None              # intérieur du percement
    encadrement: Matiere = None          # pierre autour de la baie
    larg_encadrement: float = .16
    appui: Matiere = None
    volets: Matiere = None
    garde: str = ''                      # 'ancien', 'simple' ou rien
    linteau: float = 0.0                 # hauteur de la clé saillante
    roulant: Matiere = None              # volet roulant : coffre et lames


def tableau(m, r, u0, u1, v0, v1, prof, mat, bas=True):
    """Les faces du percement, du nu du mur à la menuiserie, et un fond sombre derrière les jours de la menuiserie."""
    P = r.p
    if not bas:
        m.rect(r, u0, u1, v0, v1, -prof - .012, SOMBRE)
    m.face([P(u0, v0, -prof), P(u0, v0, 0), P(u0, v1, 0), P(u0, v1, -prof)][::-1], mat)
    m.face([P(u1, v0, 0), P(u1, v0, -prof), P(u1, v1, -prof), P(u1, v1, 0)][::-1], mat)
    m.face([P(u0, v1, 0), P(u1, v1, 0), P(u1, v1, -prof), P(u0, v1, -prof)][::-1], mat, nuance=.92)
    if bas:
        m.face([P(u0, v0, 0), P(u1, v0, 0), P(u1, v0, -prof), P(u0, v0, -prof)], mat)


def croisee(m, r, u0, u1, v0, v1, w, s, detail):
    """Dormant, deux ouvrants, petits-bois, et une seule vitre derrière."""
    # Hasards bien répartis (nombre d'or) : à toute heure, des voisines allumées et d'autres éteintes.
    m.fenetres += 1
    m.rect(r, u0, u1, v0, v1, w - .035, VERRE, uv=PLEIN, alea=m.fenetres * .618034 % 1)
    mi, e = (u0 + u1) / 2, .055
    if detail > 1:
        for a, b, c, d in ((u0, u0 + e, v0, v1), (u1 - e, u1, v0, v1)):
            m.boite(r, a, b, c, d, w - .035, w + .02, s.cadre, 'dgr')
        m.boite(r, mi - .05, mi + .05, v0 + e, v1 - e, w - .035, w + .035, s.cadre, 'dgr')
        for c, d in ((v0, v0 + .085), (v1 - e, v1)):
            m.boite(r, u0 + e, u1 - e, c, d, w - .035, w + .02, s.cadre, 'dhb')
        for i in range(s.petits_bois):
            v = v0 + .085 + (v1 - v0 - .14) * (i + 1) / (s.petits_bois + 1)
            m.rect(r, u0 + e, mi - .05, v - .013, v + .013, w - .015, s.cadre)
            m.rect(r, mi + .05, u1 - e, v - .013, v + .013, w - .015, s.cadre)
        return
    for a, b in ((u0, u0 + .07), (mi - .055, mi + .055), (u1 - .07, u1)):
        m.rect(r, a, b, v0, v1, w, s.cadre)
    for i in range(s.petits_bois + 2):
        v = v0 + .04 + (v1 - v0 - .08) * i / (s.petits_bois + 1)
        m.rect(r, u0 + .07, u1 - .07, v - .03, v + .03, w - .01, s.cadre)


def garde_corps(d, r, u0, u1, v0, w, genre, haut=.95):
    """Ferronnerie découpée (maillage des découpes `d`)."""
    d.panneau_decoupe(r, u0, u1, v0, v0 + haut, w, 'balcon-ancien' if genre == 'ancien' else 'balcon-simple', max(1, round((u1 - u0) / 1.1)) / 2)


def fenetre(m, d, r, u, v0, s, detail=2, volet_ferme=0.0, haut=None):
    """Fenêtre centrée en u, appui à la hauteur v0."""
    h = haut or s.haut
    u0, u1, v1 = u - s.larg / 2, u + s.larg / 2, v0 + h
    entoure = s.tableau or s.encadrement
    tableau(m, r, u0, u1, v0, v1, s.prof, entoure)
    haut_vitre = v1
    if s.roulant:
        coffre = .2
        m.boite(r, u0, u1, v1 - coffre, v1, -s.prof, -s.prof + .14, s.cadre, 'db')
        baisse = v1 - coffre - volet_ferme * (h - coffre)
        if volet_ferme:
            m.rect(r, u0, u1, baisse, v1 - coffre, -s.prof + .07, s.roulant, uv=Maille.uv_case('roulant', 4, (0, 0, 1, volet_ferme)))
        haut_vitre = v1 - coffre
    croisee(m, r, u0, u1, v0, haut_vitre, -s.prof, s, detail)
    e = s.larg_encadrement
    if s.encadrement and detail > 1:
        for a, b in ((u0 - e, u0), (u1, u1 + e)):
            m.boite(r, a, b, v0 - .02, v1, 0, .035, s.encadrement, 'dgr')
        m.boite(r, u0 - e, u1 + e, v1, v1 + e * 1.15, 0, .035, s.encadrement, 'dgrhb')
        if s.linteau:
            m.face([r.p(u - .11, v1 - .02, .075), r.p(u + .11, v1 - .02, .075), r.p(u + .15, v1 + s.linteau, .075), r.p(u - .15, v1 + s.linteau, .075)], s.encadrement)
            m.boite(r, u - .15, u + .15, v1 - .02, v1 + s.linteau, .03, .074, s.encadrement, 'grhb')
            m.profil(r, u0 - e - .04, u1 + e + .04, [(v1 + e * 1.15, .035), (v1 + e * 1.15 + .03, .11), (v1 + e * 1.15 + .09, .13), (v1 + e * 1.15 + .12, 0)], s.encadrement)
    elif s.encadrement:
        for a, b, c, f in ((u0 - e, u0, v0, v1), (u1, u1 + e, v0, v1), (u0 - e, u1 + e, v1, v1 + e)):
            m.rect(r, a, b, c, f, .02, s.encadrement)
    if s.appui:
        m.boite(r, u0 - .09, u1 + .09, v0 - .09, v0, -.02 if detail > 1 else 0, .07, s.appui, 'dhbgr' if detail > 1 else 'dhb')
    if s.volets:
        lv = s.larg / 2
        for cote in (-1, 1):
            ferme = volet_ferme and not s.roulant
            ouvre = m.g.uniform(0, 5) if detail > 1 else 0
            if m.g.random() < .12 and detail > 1:
                ouvre = m.g.uniform(12, 38)
            gond = r.dans(u0 if cote < 0 else u1, 0, .03, (180 if ferme else ouvre) * cote if not ferme else 0)
            a, b = (0, lv) if (cote < 0) == bool(ferme) else (-lv, 0)
            uv = Maille.uv_case(s.volets.case)
            uv = uv[[1, 0, 3, 2]] if cote > 0 else uv
            z = .0 if not ferme else -.05
            m.face([gond.p(a, v0, z + .04), gond.p(b, v0, z + .04), gond.p(b, v1, z + .04), gond.p(a, v1, z + .04)], s.volets, uv=uv)
            if detail > 1:
                m.boite(gond, a, b, v0, v1, z, z + .04, replace(s.volets, case='uni'), 'grhb')
    if s.garde:
        garde_corps(d, r, u0 + .01, u1 - .01, v0 - .02 if s.haut > 2.05 else v0, -.05, s.garde, .95 if s.haut > 2.05 else .5)
    return u0, u1, v0, v1


# --- Rez-de-chaussée --------------------------------------------------------------------------------------------

def porte(m, r, u0, u1, h, mat, tab, imposte=.45, seuil=None, prof=.24):
    """Porte d'entrée pleine, imposte vitrée, seuil en pierre."""
    tableau(m, r, u0, u1, 0, h, prof, tab, False)
    hp = h - imposte
    m.rect(r, u0 + .06, u1 - .06, .04, hp - .06, -prof, mat, uv=Maille.uv_case(mat.case))
    uni = replace(mat, case='uni')
    for a, b in ((u0, u0 + .06), (u1 - .06, u1)):
        m.boite(r, a, b, 0, h, -prof, -prof + .05, uni, 'dgr')
    m.boite(r, u0 + .06, u1 - .06, hp - .06, hp, -prof, -prof + .06, uni, 'dhb')
    if imposte:
        m.rect(r, u0 + .06, u1 - .06, hp, h, -prof, VERRE, uv=[(0, .75), (1, .75), (1, 1), (0, 1)])
        m.boite(r, u0 + .06, u1 - .06, h - .05, h, -prof, -prof + .05, uni, 'db')
        m.rect(r, (u0 + u1) / 2 - .02, (u0 + u1) / 2 + .02, hp, h - .05, -prof + .02, uni)
    m.boite(r, u0 - .05, u1 + .05, 0, .04, -prof, .12, seuil or tab, 'dhgr')
    return u0, u1, 0, h


def cochere(m, r, u0, u1, h, mat, tab, prof=.38):
    """Porte cochère à deux vantaux, sous linteau droit."""
    tableau(m, r, u0, u1, 0, h, prof, tab, False)
    mi = (u0 + u1) / 2
    for a, b, inverse in ((u0 + .05, mi - .006, False), (mi + .006, u1 - .05, True)):
        uv = Maille.uv_case(mat.case)
        m.rect(r, a, b, .05, h - .05, -prof, mat, uv=uv[[1, 0, 3, 2]] if inverse else uv)
    m.boite(r, mi - .05, mi + .05, .05, h - .05, -prof, -prof + .035, replace(mat, case='uni'), 'dgr')
    m.rect(r, u0, u1, h - .05, h, -prof + .01, replace(mat, case='uni'))
    m.rect(r, u0, u1, 0, .05, -prof + .01, tab)
    for a in (u0 + .02, u1 - .2):                       # chasse-roues
        m.boite(r, a, a + .18, 0, .42, -.02, .16, tab, 'dhgr')
    return u0, u1, 0, h


def rideau(m, r, u0, u1, h, teinte, tab, prof=.14):
    """Rideau métallique baissé, dans ses coulisses, sous son coffre."""
    tableau(m, r, u0, u1, 0, h, prof, tab, False)
    lame = bois('rideau', teinte, .22)
    pas = 1.05
    v = .03
    while v < h - .3:
        f = min(1, (h - .3 - v) / pas)
        nb = max(1, round((u1 - u0 - .12) / 1.6))
        for i in range(nb):
            a, b = u0 + .06 + (u1 - u0 - .12) * i / nb, u0 + .06 + (u1 - u0 - .12) * (i + 1) / nb
            m.rect(r, a, b, v, v + pas * f, -prof, lame, uv=Maille.uv_case('rideau', 4, (0, 0, 1, f)), nuance=m.g.uniform(.97, 1.03))
        v += pas
    c = peint(teinte, .2)
    for a, b in ((u0, u0 + .07), (u1 - .07, u1)):
        m.boite(r, a, b, 0, h - .3, -prof, -prof + .05, c, 'dgr')
    m.boite(r, u0, u1, h - .3, h, -prof, .06, c, 'dhb')
    m.boite(r, u0 + .06, u1 - .06, .02, .1, -prof, -prof + .035, replace(c, teinte=0x5A5D60), 'dh')
    return u0, u1, 0, h


BOULANGERIE, FLEURISTE, LIBRAIRIE = range(3)                     # intérieurs dessinés par js/ui/street-shader.js (shopfront)


def commerce_de(m, commerce):
    """Hasard d'une devanture : son tiers dit le commerce, le reste sa variante."""
    r = m.g.random()
    return r if commerce is None else (commerce + .05 + .9 * r) / 3


def boutique(m, r, u0, u1, h, teinte, porte_a='droite', store=None, panneaux=True, allume=True, commerce=None):
    """Devanture en bois peint, en applique : pilastres, soubassement lambrissé, vitrine, porte vitrée, bandeau sans aucun texte."""
    p, uni, lam = .16, peint(teinte, .2), bois('lambris', teinte, .2)
    qui = commerce_de(m, commerce)                                          # même hasard pour toutes les vitres : la boutique s'éteint d'un coup
    larg = u1 - u0
    pil = .3
    for a in (u0, u1 - pil):
        m.boite(r, a, a + pil, .22, h - .62, 0, p, lam, 'dgr')
        m.boite(r, a - .02, a + pil + .02, 0, .22, 0, p + .03, uni, 'dhgr')
        m.boite(r, a - .02, a + pil + .02, h - .74, h - .62, 0, p + .05, uni, 'dbgr')
    m.boite(r, u0, u1, h - .62, h - .1, 0, p + .02, uni, 'dgrb')
    m.profil(r, u0 - .05, u1 + .05, [(h - .12, p + .02), (h - .09, p + .1), (h - .03, p + .16), (h, p + .17), (h + .03, 0)], uni)
    for a, b in ((u0 + .35, u0 + larg * .5 - .06), (u0 + larg * .5 + .06, u1 - .35)):      # deux tables du bandeau
        m.rect(r, a, b, h - .53, h - .2, p + .03, replace(uni, teinte=teinte), nuance=.88)
    a, b, lp = u0 + pil, u1 - pil, .95
    ent = (b - lp, b) if porte_a == 'droite' else (a, a + lp)
    vit = (a, b - lp - .1) if porte_a == 'droite' else (a + lp + .1, b)
    ht = h - .74
    m.rect(r, u0, u1, 0, h - .3, -.34, SOMBRE)
    entre = (vit[1], ent[0]) if porte_a == 'droite' else (ent[1], vit[0])
    m.boite(r, *entre, 0, ht + .15, .0, p - .02, uni, 'dgr')
    m.boite(r, a, b, ht, h - .6, -.32, p - .04, uni, 'db')
    # Vitrine sur soubassement
    n = max(1, round((vit[1] - vit[0]) / .95))
    for i in range(n):
        c, e = vit[0] + (vit[1] - vit[0]) * i / n, vit[0] + (vit[1] - vit[0]) * (i + 1) / n
        m.rect(r, c, e, .12, .6, p - .05, lam, uv=Maille.uv_case('lambris'))
    m.rect(r, vit[0], vit[1], 0, .12, p - .03, uni, nuance=.7)
    m.boite(r, vit[0], vit[1], .6, .67, .02, p, uni, 'dh')
    ndiv = max(1, round((vit[1] - vit[0]) / 1.5))
    m.rect(r, vit[0], vit[1], .67, ht, .02, VERRE_BOUTIQUE, uv=PLEIN, nuance=1 if allume else 0, alea=qui)
    for i in range(ndiv + 1):
        x = vit[0] + (vit[1] - vit[0]) * i / ndiv
        m.boite(r, max(vit[0], x - .035), min(vit[1], x + .035), .67, ht, .02, p - .03, uni, 'dgr')
    m.boite(r, vit[0], vit[1], ht - .52, ht - .46, .02, p - .05, uni, 'dhb')
    # Porte vitrée en retrait
    e0, e1 = ent
    q = -.32
    tableau(m, r, e0, e1, 0, ht, -q, uni, False)
    m.face([r.p(e0, 0, 0), r.p(e1, 0, 0), r.p(e1, 0, q), r.p(e0, 0, q)], Matiere('dalles', 0x8D8A84))
    m.rect(r, e0 + .1, e1 - .1, .5, ht - .55, q, VERRE_BOUTIQUE, uv=[(.1, .25), (.45, .25), (.45, 1), (.1, 1)], nuance=1 if allume else 0, alea=qui)
    m.rect(r, e0, e1, ht - .45, ht, q, VERRE_BOUTIQUE, uv=[(.1, .9), (.45, .9), (.45, 1), (.1, 1)], nuance=1 if allume else 0, alea=qui)
    m.rect(r, e0, e1, 0, .5, q + .03, lam, uv=Maille.uv_case('lambris'))
    for x0, x1, y0, y1 in ((e0, e0 + .1, .5, ht - .45), (e1 - .1, e1, .5, ht - .45), (e0, e1, ht - .55, ht - .45)):
        m.boite(r, x0, x1, y0, y1, q, q + .04, uni, 'dgrhb')
    m.boite(r, e1 - .16, e1 - .13, .95, 1.4, q + .05, q + .1, ZINC, 'dgrhb')
    if store:
        banne(m, r, u0 + .1, u1 - .1, h - .16, store)
    return u0 + .02, u1 - .02, 0, h - .3


def banne(m, r, u0, u1, v, teinte, avance=1.15, chute=.5):
    """Store de toile déplié, lambrequin droit, bras repliables ; aucun texte."""
    toile = peint(teinte, .03)
    m.boite(r, u0, u1, v - .02, v + .14, .18, .36, peint(0xD8D6D0, .2), 'dhbgr')
    n = 6
    pts = lambda t: (v + .04 - chute * t + .05 * (4 * t * (1 - t)) * -.4, .3 + avance * t)
    for i in range(n):
        x, y = pts(i / n), pts((i + 1) / n)
        m.face([r.p(u0 + .05, y[0], y[1]), r.p(u1 - .05, y[0], y[1]), r.p(u1 - .05, x[0], x[1]), r.p(u0 + .05, x[0], x[1])], toile)
        m.face([r.p(u1 - .05, y[0] - .004, y[1]), r.p(u0 + .05, y[0] - .004, y[1]), r.p(u0 + .05, x[0] - .004, x[1]), r.p(u1 - .05, x[0] - .004, x[1])], toile, nuance=.8)
    vb, wb = pts(1)
    m.boite(r, u0 + .03, u1 - .03, vb - .03, vb + .03, wb - .02, wb + .03, peint(0xD8D6D0, .2), 'dhbgr')
    m.boite(r, u0 + .05, u1 - .05, vb - .22, vb - .03, wb + .005, wb + .012, toile, 'df')
    for x in (u0 + .25, u1 - .25):
        m.tube(r.p(x, v - .02, .3), r.p(x + .02, vb - .02, wb), .018, .018, 6, peint(0xC9C7C2, .3))


def vitrine_moderne(m, r, u0, u1, h, tab, prof=.12, montants=3, cadre=None, allume=True, bas=.0, commerce=None):
    """Vitrine en aluminium, du sol au linteau."""
    alu = cadre or peint(0x4A4E52, .3)
    tableau(m, r, u0, u1, 0, h, prof, tab, False)
    m.rect(r, u0, u1, .1, h, -prof, VERRE_BOUTIQUE, uv=PLEIN, nuance=1 if allume else 0, alea=commerce_de(m, commerce))
    for i in range(montants + 1):
        x = u0 + (u1 - u0) * i / montants
        m.boite(r, max(u0, x - .03), min(u1, x + .03), 0, h, -prof, -prof + .06, alu, 'dgr')
    for a, b in ((0, .12), (h - .4, h - .34), (h - .06, h)):
        m.boite(r, u0, u1, a, b, -prof, -prof + .055, alu, 'dhb')
    m.boite(r, u0 - .02, u1 + .02, 0, .03, -prof, .05, tab, 'dhgr')
    return u0, u1, 0, h


def garage(m, r, u0, u1, h, teinte, tab, prof=.2):
    tableau(m, r, u0, u1, 0, h, prof, tab, False)
    m.rect(r, u0, u1, .02, h, -prof, bois('garage', teinte, .15), uv=Maille.uv_case('garage'))
    m.rect(r, u0, u1, 0, .02, -prof + .01, SOMBRE)
    return u0, u1, 0, h


def soupirail(m, r, u, tab):
    """Soupirail grillagé au ras du trottoir."""
    m.rect(r, u - .28, u + .28, .14, .42, .004, bois('avaloir', 0x6A6C6E), uv=Maille.uv_case('avaloir'))

