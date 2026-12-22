"""Les immeubles de la rue et leur place. Vu de la salle : de gauche à droite, u croissant."""
import math
from dataclasses import replace

import rue_baies as B
from rue_commun import Matiere, Repere, bois, peint
from rue_immeubles import Immeuble, immeuble, pignon
from rue_sol import DROITE, FACADE, FOND, HAUT, RUELLE, VIRAGE, rive

PIERRE = Matiere('pierre', 0xC5B79D, 0, .04)
PIERRE_CLAIRE = Matiere('enduit', 0xCDC4B0, 0, .04, '', .5)
PIERRE_GRISE = Matiere('enduit', 0xB4AC9D, 0, .04, '', .5)
CREME = Matiere('enduit', 0xD0C4A8, 0, .02)
ROSE = Matiere('enduit', 0xC6AA94, 0, .02)
PALE = Matiere('enduit', 0xCFC8B8, 0, .02)
JAUNE = Matiere('enduit', 0xCDBB94, 0, .02)
GRIS = Matiere('enduit', 0xB9B5AB, 0, .02)
BRIQUE = Matiere('brique', 0x966455, 0, .03)
ARDOISE = Matiere('ardoise', 0x565C64, 0, .22)
TUILE = Matiere('tuile', 0x8E6050, 0, .04)
TUILE_B = Matiere('tuile', 0x7E5A4A, 0, .04)

FEN_PIERRE = B.Style(1.12, 2.15, .24, tableau=PIERRE_CLAIRE, encadrement=PIERRE_CLAIRE, garde='ancien', linteau=.3, appui=None)
FEN_CREME = B.Style(1.05, 1.72, .19, tableau=CREME, encadrement=PIERRE_CLAIRE, larg_encadrement=.13, appui=PIERRE_CLAIRE, volets=bois('persienne', 0x8199A6))
FEN_BRIQUE = B.Style(1.05, 1.95, .2, tableau=PIERRE_CLAIRE, encadrement=PIERRE_CLAIRE, larg_encadrement=.18, appui=PIERRE_CLAIRE, garde='simple', linteau=.24, petits_bois=1)
FEN_ROSE = B.Style(1.0, 1.6, .19, tableau=ROSE, encadrement=PALE, larg_encadrement=.12, appui=PIERRE_GRISE, volets=bois('volet', 0xD8D4C8), petits_bois=2)
FEN_GRIS = B.Style(1.45, 1.42, .16, tableau=GRIS, encadrement=PALE, larg_encadrement=.1, appui=PIERRE_GRISE, roulant=bois('roulant', 0xD5D2C8), petits_bois=0)


def pres():
    """Façades proches, face à la salle : (position u, immeuble)."""
    brique = Immeuble(8.0, 3.6, (3.05, 2.85), BRIQUE, PIERRE_CLAIRE, (1.45, 4.0, 6.55), FEN_BRIQUE, .5, socle=PIERRE_GRISE, haut_socle=.75, corniche='pierre', toit='mansarde',
                      couverture=ARDOISE, lucarnes=(2.7, 5.3), cheminees=((.9, -3.6, 3), (7.2, -3.4, 2)), chaine=PIERRE_CLAIRE, descente=.25, fermes={(1, 2): .55},
                      percements=((B.porte, dict(u0=5.95, u1=7.1, h=3.0, mat=bois('porte', 0x33483F, .2), tab=PIERRE_CLAIRE, imposte=.55)),
                                  (fen_rdc, dict(u=1.45, v=1.05, s=replace(FEN_BRIQUE, garde='', haut=1.8), grille=True)), (fen_rdc, dict(u=4.0, v=1.05, s=replace(FEN_BRIQUE, garde='', haut=1.8), grille=True)),
                                  (soup, dict(u=1.45, tab=PIERRE_GRISE)), (soup, dict(u=4.0, tab=PIERRE_GRISE))))
    creme = Immeuble(8.0, 3.45, (2.8, 2.65), CREME, PIERRE_CLAIRE, (1.5, 4.05, 6.5), FEN_CREME, .62, corniche='simple', toit='tuile', couverture=TUILE, lucarnes=(3.1,),
                     cheminees=((6.6, -3.2, 3),), socle=PIERRE_GRISE, haut_socle=.5, fermes={(1, 0): 1.0},
                     percements=((B.boutique, dict(u0=.5, u1=5.7, h=3.25, teinte=0x2C4A43, porte_a='droite', commerce=B.BOULANGERIE)), (B.porte, dict(u0=6.25, u1=7.2, h=2.75, mat=bois('porte', 0x6B3A2C, .2), tab=PIERRE_CLAIRE, imposte=.4))))
    pierre = Immeuble(10.2, 4.0, (3.35, 3.1, 2.75), PIERRE, PIERRE_CLAIRE, (1.35, 3.85, 6.35, 8.85), FEN_PIERRE, .42, corniche='pierre', toit='mansarde', couverture=ARDOISE, lucarnes=(1.35, 3.85, 6.35, 8.85),
                      cheminees=((.6, -3.4, 4), (9.6, -3.4, 4)), socle=PIERRE_GRISE, haut_socle=.7, descente=.22, balcon=((0, 2.95, 7.25, 'balcon-ancien'),), fermes={},
                      percements=((B.cochere, dict(u0=.75, u1=3.35, h=3.35, mat=bois('cochere', 0x3C4F5C, .22), tab=PIERRE_CLAIRE)), (B.rideau, dict(u0=4.05, u1=6.6, h=3.1, teinte=0x9EA3A5, tab=PIERRE_CLAIRE)),
                                  (B.vitrine_moderne, dict(u0=7.2, u1=9.7, h=3.1, tab=PIERRE_CLAIRE, montants=2, commerce=B.LIBRAIRIE))), finesse=22)
    rose = Immeuble(8.0, 3.4, (2.75, 2.6), ROSE, PALE, (1.45, 4.0, 6.55), FEN_ROSE, .6, corniche='simple', toit='tuile', couverture=TUILE_B, lucarnes=(5.2,), cheminees=((1.3, -3.2, 2),),
                    socle=PIERRE_GRISE, haut_socle=.55, descente=7.8, fermes={(0, 2): 1.0},
                    percements=((B.boutique, dict(u0=.45, u1=6.3, h=3.2, teinte=0x5B2430, porte_a='gauche', store=0x7A2A35, commerce=B.FLEURISTE)), (B.porte, dict(u0=6.7, u1=7.6, h=2.6, mat=bois('porte', 0x4A5A66, .2), tab=PALE, imposte=.35))))
    return ((-20.5, brique), (-12.5, creme), (-4.5, pierre), (RUELLE[1], rose))


def fen_rdc(m, r, u, v, s, grille=False):
    t = B.fenetre(m, m.decoupes, r, u, v, s, 2)
    if grille:
        m.decoupes.panneau_decoupe(r, t[0] + .01, t[1] - .01, t[2] + .02, t[3] - .03, -.05, 'balcon-simple', .5)
    return t


def soup(m, r, u, tab):
    B.soupirail(m, r, u, tab)


def loin():
    """Immeubles lointains, moins détaillés : (repère, immeuble)."""
    lib = []
    droite = lambda u: Repere((u, HAUT, -FACADE))
    gris = Immeuble(9.6, 3.2, (2.8, 2.8, 2.8), GRIS, PALE, (1.6, 4.8, 8.0), FEN_GRIS, .85, corniche='simple', toit='plat', detail=1, finesse=10, fermes={(1, 1): .5, (2, 2): 1.0, (0, 0): .3},
                    percements=((B.garage, dict(u0=.7, u1=3.2, h=2.3, teinte=0xC9C6BD, tab=GRIS)), (B.vitrine_moderne, dict(u0=4.0, u1=8.9, h=2.7, tab=GRIS, montants=4))))
    jaune = Immeuble(8.2, 3.3, (2.7, 2.5), JAUNE, PIERRE_CLAIRE, (1.4, 4.1, 6.8), replace(FEN_CREME, tableau=JAUNE, volets=bois('persienne', 0x6E7F6A)), .6, corniche='simple', toit='tuile', couverture=TUILE,
                     cheminees=((4.0, -3.2, 3),), detail=1, finesse=9, percements=((B.boutique, dict(u0=.6, u1=5.2, h=3.0, teinte=0x3B4E63)), (B.porte, dict(u0=6.1, u1=7.0, h=2.6, mat=bois('porte', 0x7A4632), tab=PIERRE_CLAIRE))))
    brq = Immeuble(8.0, 3.5, (3.0, 2.8, 2.6), replace(BRIQUE, teinte=0x9C6C5C), PIERRE_CLAIRE, (1.4, 4.0, 6.6), FEN_BRIQUE, .5, corniche='pierre', toit='mansarde', couverture=ARDOISE, lucarnes=(2.7, 5.3), chaine=PIERRE_CLAIRE,
                   cheminees=((1.0, -3.4, 3),), detail=1, finesse=9, percements=((B.porte, dict(u0=.9, u1=1.9, h=2.9, mat=bois('porte', 0x4B2F26), tab=PIERRE_CLAIRE)), (B.vitrine_moderne, dict(u0=2.9, u1=7.3, h=2.9, tab=PIERRE_CLAIRE, montants=3))))
    pal = Immeuble(8.0, 3.4, (2.8, 2.7), PALE, PIERRE_CLAIRE, (1.4, 4.0, 6.6), replace(FEN_ROSE, tableau=PALE, volets=bois('persienne', 0x8C4B3E)), .6, corniche='simple', toit='tuile', couverture=TUILE_B, detail=1, finesse=9,
                   cheminees=((6.6, -3.2, 2),), percements=((B.boutique, dict(u0=.5, u1=5.6, h=3.0, teinte=0x7B6A4A)), (B.porte, dict(u0=6.3, u1=7.2, h=2.6, mat=bois('porte', 0x36474A), tab=PIERRE_CLAIRE))))
    lib += [(droite(RUELLE[1] + 8.0), gris), (droite(RUELLE[1] + 17.6), jaune), (droite(RUELLE[1] + 25.8), brq)]
    # Virage de gauche : façades qui se tournent peu à peu vers la salle.
    for k, s in enumerate((replace(pal, larg=9.0, baies=(1.5, 4.5, 7.5)), replace(jaune, larg=9.0, baies=(1.5, 4.5, 7.5), mur=CREME), replace(brq, larg=10.0, baies=(1.6, 5.0, 8.4), lucarnes=(3.3, 6.7)))):
        a, b = VIRAGE[k + 1], VIRAGE[k]
        ang = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
        lib.append((Repere((a[0], HAUT, -a[1])).dans(lacet=ang), s))
    # Fond de droite : façade en travers, puis fond de la ruelle.
    face = Repere((FOND, HAUT, -24.0), (0, 0, 1), (0, 1, 0), (-1, 0, 0))
    lib += [(face, replace(pal, larg=9.0, baies=(1.5, 4.5, 7.5), mur=CREME)), (face.dans(9.0), replace(brq, larg=10.0, baies=(1.6, 5.0, 8.4), lucarnes=(3.3, 6.7), mur=PIERRE, chaine=None)), (face.dans(19.0), replace(jaune, larg=10, baies=(1.6, 5, 8.4)))]
    lib.append((Repere((RUELLE[0] - 2.2, HAUT + .1, -RUELLE[2])), replace(pal, larg=9.0, baies=(1.5, 4.5, 7.5), mur=JAUNE)))
    return lib


def clocher(m):
    """Clocher au loin, derrière la place : ferme la perspective de droite."""
    r = Repere((68, 0, -10.5), (0, 0, 1), (0, 1, 0), (-1, 0, 0))
    p = PIERRE_GRISE
    m.boite(r, -2.4, 2.4, 0, 17, -4.8, 0, p, 'dgr')
    m.boite(r, -2.6, 2.6, 16.6, 17.2, -5, .2, p, 'dghr')
    for u in (-.95, .95):
        m.rect(r, u - .5, u + .5, 12.2, 15.4, .02, peint(0x2B2C30))
    n = 8
    for i in range(n):
        a, b = math.tau * i / n + math.pi / 8, math.tau * (i + 1) / n + math.pi / 8
        q = [r.p(2.5 * math.cos(x), 17.2, -2.4 + 2.5 * math.sin(x)) for x in (a, b)]
        m.face([q[1], q[0], r.p(0, 27, -2.4)], ARDOISE, uv=[(0, 0), (.9, 0), (.45, 3.6)])
    m.boite(r, -9, 9, 0, 9.5, -16, -5, p, 'dgr')
    m.face([r.p(-9.4, 9.4, -5), r.p(9.4, 9.4, -5), r.p(9.4, 14, -10.5), r.p(-9.4, 14, -10.5)], ARDOISE)


def decor(m, d):
    m.decoupes = d
    for u, s in pres():
        immeuble(m, d, Repere((u, HAUT, -FACADE)), s)
    for r, s in loin():
        immeuble(m, d, r, s)
    # Murs de la ruelle : côté de l'immeuble en pierre, puis côté de l'immeuble rose.
    a, b, fin = RUELLE
    st = replace(FEN_CREME, volets=bois('persienne', 0x8C8F86))
    gauche = Repere((a, HAUT, -FACADE), (0, 0, -1), (0, 1, 0), (1, 0, 0))
    pignon(m, gauche, 9.0, 13.2, PIERRE, 12, ((2.2, 5.2), (2.2, 8.4), (6.4, 5.2), (6.4, 1.2)), replace(FEN_PIERRE, garde='', haut=1.8), d)
    pignon(m, gauche.dans(9.0), fin - FACADE - 9.0, 8.4, CREME, 7, ((2.5, 1.1), (2.5, 4.6), (6, 4.6), (9.5, 1.1), (9.5, 4.6)), st, d)
    dr = Repere((b, HAUT, -fin), (0, 0, 1), (0, 1, 0), (-1, 0, 0))
    long = fin - FACADE
    pignon(m, dr.dans(long - 9.0), 9.0, 8.7, ROSE, 12, ((2.4, 1.2), (2.4, 4.4), (6.2, 4.4)), FEN_ROSE, d)
    pignon(m, dr, long - 9.0, 7.6, PALE, 7, ((3, 1.1), (3, 4.4), (8, 4.4), (12.5, 1.1), (12.5, 4.4)), st, d)
    for q, l, h, t in ((gauche.dans(9.0), fin - FACADE - 9, 8.4, TUILE), (dr, long - 9, 7.6, TUILE_B)):
        m.face([q.p(0, h - .1, .3), q.p(l, h - .1, .3), q.p(l, h + 3, -3.5), q.p(0, h + 3, -3.5)], t)
    clocher(m)


def ecrans_virage():
    """Même chose le long du virage : (point a, point b, hauteur), du plus proche au plus lointain."""
    r = rive(FACADE)
    return [(r[i], r[i + 1], h) for i, h in enumerate((10.2, 7.8, 9.4))]


def ecrans():
    """Volumes qui ne se voient pas mais font de l'ombre et ferment le ciel : immeubles du côté de la salle.
    Liste de (u0, u1, hauteur, profondeur bâtie). La hauteur règle le bas du soleil sur les façades d'en face."""
    return ((-20.5, -7, 8.2, 9), (-7, 7, 8.6, 12), (7, 16, 11.0, 9), (16, 30, 8.2, 9), (30, DROITE, 10.5, 9))
