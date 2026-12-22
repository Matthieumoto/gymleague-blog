"""Vélo droit de salle : cadre en tube vert, volant d'inertie apparent, courroie sous carter, selle large, guidon, écran.

Avant vers -z : guidon et volant côté -z. Emprise 0,60 × 1,10 m, dessus de selle à 0,96 m.
Nœuds : `pedalier` (axe x, manivelles comprises ; à 0 la manivelle droite pointe vers l'avant), ses enfants `pedale_g` et
`pedale_d` (à tourner en sens inverse pour rester à plat), `volant` (axe x), `ecran` (matière à part, UV0 de 0 à 1),
emplacements vides `place_client`, `main_g`, `main_d`, et `pied_g`, `pied_d` sur les pédales.
"""
import sys
from pathlib import Path

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun as c  # noqa: E402
import cardio_commun as k  # noqa: E402
from cardio_commun import ACIER, BLANC, CUIR, ECRAN, FONTE, MOUSSE, NOIR, PLASTIQUE, Lot  # noqa: E402
from commun import math  # noqa: E402

CADRE, ORANGE = 'metal-peint.vert', 'metal-peint.orange'
PEDALIER, VOLANT = (0, 0.340, 0.030), (0, 0.312, -0.300)  # axes de rotation
R_VOLANT, MANIVELLE = 0.200, 0.170
TIGE_BAS, TIGE_HAUT = np.array([0, 0.085, 0.130]), np.array([0, 0.640, 0.280])    # tube de selle
AXE_TIGE = (TIGE_HAUT - TIGE_BAS) / np.linalg.norm(TIGE_HAUT - TIGE_BAS)
SELLE = (0, 0.898, 0.332)                                 # dessous de la selle
FOURCHE = (0, 0.645, -0.283)                              # tête de fourche
POTENCE = (0, 1.120, -0.352)
CONSOLE, PENTE = (0, 1.268, -0.405), math.radians(38)
ANGLE = 50
EN_X = lambda p: p.tourne('z', -math.pi / 2)             # axe y -> axe x


# --- Cadre --------------------------------------------------------------------------------------------------------

def cadre():
    lot = Lot()
    lot.met(CADRE, k.profile([(0, 0.066, -0.526), (0, 0.066, 0.541)], 0.080, 0.046, 0.010, bouts=True))
    for z in (-0.500, 0.515):
        lot.met(CADRE, c.tube((-0.272, 0.052, z), (0.272, 0.052, z), 0.060, 0.046, 0.012, n=3))
    lot.met(CADRE, k.profile([TIGE_BAS - AXE_TIGE * 0.01, TIGE_HAUT], 0.046, 0.074, 0.016, n=3, dessus=(0, 0, 1)))
    lot.met(CADRE, c.tube((0, 0.080, 0.030), (0, 0.320, 0.030), 0.044, 0.060, 0.012, (0, 0, 1), 3))
    lot.met(CADRE, c.tube((0, 0.340, 0.045), (0, 0.340, 0.195), 0.040, 0.056, 0.012, n=3))
    lot.met(CADRE, k.profile([(0, 0.345, 0.020), (0, 0.480, -0.100), (0, FOURCHE[1] + 0.012, FOURCHE[2] + 0.010)], 0.044, 0.064, 0.016, 0.30, 3))
    boitier = [(0.030, -0.041), (0.040, -0.041), (0.0415, -0.0395), (0.0415, 0.0395), (0.040, 0.041), (0.030, 0.041)]
    lot.met(CADRE, EN_X(c.tour(boitier, 22, carreau_m=0.08)).place(*PEDALIER))
    # cordons de soudure au pied des tubes
    lot.met(CADRE, c.cordon(0.044, 0.060, 0.012, 0.005, 3).place(0, 0.089, 0.030))
    lot.met(CADRE, c.cordon(0.046, 0.076, 0.016, 0.005, 3).place(0, 0.089, 0.131))
    # tête de fourche et colonne du guidon
    lot.met(CADRE, c.bloc(0.104, 0.062, 0.072, 0.007, 0.016, n=2, crans=2).place(*FOURCHE))
    bas, haut = np.array(FOURCHE), np.array(POTENCE)
    axe = (haut - bas) / np.linalg.norm(haut - bas)
    lot.met(CADRE, k.profile([bas + axe * 0.02, bas + axe * 0.315], 0.050, 0.062, 0.016, n=3, dessus=(0, 0, 1)))
    lot.met(ACIER, k.profile([bas + axe * 0.30, haut], 0.036, 0.046, 0.010, dessus=(0, 0, 1)))
    lot.ajoute(collier(bas + axe * 0.315, axe, 0.058, 0.070, -1))
    lot.ajoute(collier(TIGE_HAUT, AXE_TIGE, 0.054, 0.082, 1))
    lot.met(ACIER, k.profile([TIGE_HAUT - AXE_TIGE * 0.03, TIGE_HAUT + AXE_TIGE * 0.252], 0.032, 0.056, 0.010, dessus=(0, 0, 1)))
    for i in range(7):                                    # trous de réglage de la hauteur de selle
        p = TIGE_HAUT + AXE_TIGE * (0.045 + i * 0.027) + np.array([0, -AXE_TIGE[2], AXE_TIGE[1]]) * 0.028
        lot.met(NOIR, k.aligne(k.pastille(0.0062), (0, -AXE_TIGE[2], AXE_TIGE[1])).place(*p))
    return lot


def collier(centre, axe, large, prof, sens):
    """Bague moulée en haut d'un tube télescopique, molette de serrage devant (-1) ou derrière (1)."""
    a = np.array(axe)
    secs = [(-0.020, -0.004), (-0.016, 0), (0.014, 0), (0.020, -0.005)]
    coupes = [c.section_arrondie(large + 2 * e, prof + 2 * e, 0.018, 3) for _, e in secs]
    lot = Lot().met(PLASTIQUE, c.balayage([np.array(centre) + a * h for h, _ in secs], coupes, (0, 0, 1)))
    dehors = np.array([0, -a[2], a[1]]) * sens
    pied = np.array(centre) + dehors * prof / 2
    lot.met(ACIER, k.aligne(c.tour([(0.006, 0), (0.006, 0.014)], 8, carreau_m=0), dehors).place(*pied))
    return lot.met(PLASTIQUE, k.aligne(k.etoile(0.021, 0.021), dehors).place(*(pied + dehors * 0.012)))


def transmission():
    """Carter de courroie côté droit, cache rond côté gauche, frein magnétique et sa molette."""
    lot, zp, yp, zv, yv = Lot(), PEDALIER[2], PEDALIER[1], VOLANT[2], VOLANT[1]
    grand = k.goutte((zp, yp), 0.108, (zv, yv), 0.054, 11)
    lot.met(PLASTIQUE, k.dans_zy(c.plaque(grand, 0.036, 0.007)).place(0.066))
    petit = k.goutte((zp, yp), 0.086, (zv, yv), 0.034, 9)
    lot.met(CADRE, k.dans_zy(c.plaque(petit, 0.004, 0.0012)).place(0.0855))
    rail = k.goutte((zp, yp), 0.0945, (zv, yv), 0.0415, 9)       # vis au milieu du bord noir
    for z, y in (rail[0], rail[4], rail[8], (rail[8] + rail[9]) / 2, rail[9], rail[13], rail[17], (rail[17] + rail[0]) / 2):
        lot.met(ACIER, EN_X(c.boulon(0.0042, 0.0022, 6)).place(0.0835, y, z))
    lot.met(PLASTIQUE, EN_X(k._dehors(c.tour([(0.030, -0.012), (0.055, -0.012), (0.058, -0.009), (0.058, 0.012), (0.040, 0.012)], 22, carreau_m=0))).place(-0.054, yp, zp))
    lot.met(PLASTIQUE, c.bloc(0.066, 0.052, 0.074, 0.007, 0.010, n=2).tourne('x', -0.45).place(0, 0.505, -0.205))
    normale = np.array([0, 0.76, 0.65])
    lot.met(ACIER, k.aligne(c.tour([(0.0055, 0), (0.0055, 0.050)], 8, carreau_m=0), normale).place(0, 0.512, -0.115))
    lot.met(ORANGE, k.aligne(k.etoile(0.024, 0.024, 6), normale).place(*(np.array([0, 0.512, -0.115]) + normale * 0.040)))
    return lot


def cote_droit():
    """Moitié droite, reflétée à gauche : fourche, bouchons, roulette, vérin, poignée du guidon."""
    lot = Lot()
    lot.met(CADRE, c.tube((0.0405, 0.072, -0.318), (0.0405, 0.650, -0.283), 0.013, 0.046, 0.005, (0, 0, 1)))
    lot.met(ACIER, EN_X(k.six_pans(0.012, 0.010)).place(0.0470, VOLANT[1], VOLANT[2]))
    for z in (-0.500, 0.515):
        lot.met(PLASTIQUE, c.embout(0.0625, 0.0485, 0.020, 0.013, 3).tourne('y', math.pi / 2).place(0.272, 0.052, z))
    pneu, moyeu = k.roulette(0.027, 0.024)
    lot.met(PLASTIQUE, pneu.place(0.212, 0.0335, -0.523)).met(ACIER, moyeu.place(0.212, 0.0335, -0.523))
    for z in (-0.485, 0.515):
        patin, tige = k.verin(0.024, 0.032)
        lot.met(PLASTIQUE, patin.place(0.245, 0, z)).met(ACIER, tige.place(0.245, 0, z))
    x, r = 0.236, 0.0145
    lot.met(MOUSSE, k.mousse_sur([(x, 1.170, -0.075), (x, 1.112, -0.165), (x, 1.112, -0.262)], r + 0.0052, 0.10, 12))
    lot.met(PLASTIQUE, k.aligne(k.embout_rond(r + 0.0055, 0.012), (0, 0.54, 0.84)).place(x, 1.171, -0.0735))
    lot.met(PLASTIQUE, k.manchon((x, 1.112, -0.260), (x, 1.112, -0.272), r + 0.0062, 12, 0))
    lot.met(ACIER, k.manchon((0.060, 1.1185, -0.3575), (0.150, 1.1165, -0.3575), r + 0.0020, 12, 0.2, 0.002))    # capteurs de pouls
    lot.met(PLASTIQUE, k.manchon((0.046, 1.119, -0.3575), (0.060, 1.119, -0.3575), r + 0.0045, 12))
    return lot


def guidon():
    """Cintre en U, bride à quatre vis, col de la console."""
    x, lot = 0.236, Lot()
    chemin = [(x, 1.170, -0.075), (x, 1.112, -0.165), (x, 1.112, -0.3575), (0, 1.120, -0.3575)]
    chemin += [(-a, b, d) for a, b, d in chemin[-2::-1]]
    lot.met(ACIER, k.tuyau(chemin, 0.0145, [0.10, 0.085, 0, 0.085, 0.10], 12))
    lot.met(PLASTIQUE, c.bloc(0.088, 0.056, 0.064, 0.008, 0.014, n=2, crans=2).place(0, 1.118, -0.355))
    for a in (-0.028, 0.028):
        for b in (-0.016, 0.016):
            lot.met(ACIER, c.boulon(0.0048, 0.0030, 6).tourne('x', math.pi / 2).place(a, 1.118 + b, -0.323))
    return lot.met(PLASTIQUE, k.profile([(0, 1.130, -0.360), (0, 1.195, -0.375), (0, 1.262, -0.425)], 0.056, 0.034, 0.010, 0.10, dessus=(0, 0, 1)))


def console():
    """Boîtier de l'écran, face vers +z avant inclinaison."""
    lot = Lot()
    lot.met(PLASTIQUE, c.bloc(0.248, 0.196, 0.036, 0.010, 0.030, n=4, crans=2))
    lot.met(PLASTIQUE, c.bloc(0.130, 0.110, 0.030, 0.010, 0.020, n=2, crans=2).place(0, -0.010, -0.026))
    lot.met(NOIR, k.plot(0.214, 0.126, 0.0035, 0.010, 0.0014, 2).place(0, 0.022, 0.018))
    for i, signe in enumerate(('-', '', '+')):
        lot.met(ORANGE if not signe else NOIR, k.plot(0.046, 0.022, coin=0.006, n=2).place((i - 1) * 0.062, -0.068, 0.018))
        if signe:
            lot.met(BLANC, c.texte_plat(signe, 0.020, 1).place((i - 1) * 0.062, -0.067, 0.0224))
    return lot


def _pose_console(piece):
    return piece.tourne('x', -PENTE).place(*CONSOLE)


# --- Selle --------------------------------------------------------------------------------------------------------

def _doux(t):
    """Passage progressif de 0 à 1."""
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def selle():
    """Selle large : bec étroit, assise bombée, creux central, passepoil, coque et chariot de réglage."""
    demi = [(0.013, -0.1445), (0.024, -0.133), (0.030, -0.110), (0.034, -0.060), (0.047, -0.012), (0.075, 0.034), (0.099, 0.072), (0.108, 0.103),
            (0.105, 0.126), (0.090, 0.143), (0.060, 0.1505), (0.028, 0.149)]
    tour_b = k.lisse([(0, -0.148), *demi, (0, 0.147), *[(-x, z) for x, z in demi[::-1]]], 2)
    monte = lambda z: 0.016 * np.clip((z + 0.02) / 0.15, 0, 1) ** 1.5

    def relief(x, z, rho):
        bosse = (1 - rho ** 2.6) * (0.021 + 0.011 * _doux((z + 0.02) / 0.10) * (1 - np.exp(-(x / 0.045) ** 2)))
        creux = 0.0045 * np.exp(-(x / 0.022) ** 2) * _doux((z + 0.12) / 0.09) * _doux((0.14 - z) / 0.07) * (1 - rho ** 4)
        return 0.040 + monte(z) + bosse - creux

    dessus, jonc, flancs, fond = k.housse(tour_b, 0.040, relief, (1, 0.965, 0.90, 0.80, 0.67, 0.52, 0.35, 0.18, 0), (0, 0.040))
    pose = lambda p: p.place(*SELLE)
    lot = Lot().met(CUIR, pose(dessus), pose(flancs), pose(jonc)).met(PLASTIQUE, pose(fond))
    chariot = Lot().met(PLASTIQUE, c.bloc(0.062, 0.020, 0.190, 0.004, 0.006).place(0, SELLE[1] - 0.006, SELLE[2] + 0.020))
    chariot.met(ACIER, c.tube((0, SELLE[1] - 0.026, SELLE[2] - 0.075), (0, SELLE[1] - 0.026, SELLE[2] + 0.125), 0.044, 0.022, 0.004))
    chariot.met(PLASTIQUE, *[c.embout(0.0455, 0.0235, 0.008, 0.005).tourne('y', t).place(0, SELLE[1] - 0.026, SELLE[2] + z) for z, t in ((0.125, 0), (-0.075, math.pi))])
    chariot.met(ACIER, EN_X(c.tour([(0.005, 0), (0.005, 0.030)], 8, carreau_m=0)).place(0.022, SELLE[1] - 0.026, SELLE[2] + 0.055))
    return lot, chariot.met(PLASTIQUE, EN_X(k.etoile(0.018, 0.018)).place(0.044, SELLE[1] - 0.026, SELLE[2] + 0.055))


# --- Pièces mobiles -----------------------------------------------------------------------------------------------

def volant():
    """Volant en fonte à cinq fenêtres, jante en acier tourné, axe."""
    r, e, lot = R_VOLANT, 0.015, Lot()
    pose = lambda p: p.place(*VOLANT)
    fenetres = [c.cercle(0.030, 14) + 0.105 * np.array([math.cos(a), math.sin(a)]) for a in np.arange(5) / 5 * c.TAU + 0.3]
    lot.met(FONTE, pose(c.plaque(c.cercle(0.1685, 30), 0.012, 0.002, fenetres, chant=False).tourne('y', math.pi / 2)))
    flanc = c.tour([(r, e), (0.171, e), (0.166, 0.005)], 40, 0.15)
    moyeu = c.tour([(0.043, 0.005), (0.038, 0.017), (0.012, 0.017)], 20, 0.15)
    for piece in (flanc, moyeu):
        droite = EN_X(k._dehors(piece, (0, -0.2, 0)))
        lot.met(FONTE, pose(droite), pose(k.miroir(droite)))
    jante = c.tour([(r - 0.0005, -e), (r + 0.0045, -e + 0.0030), (r + 0.0045, e - 0.0030), (r - 0.0005, e)], 40, 0.1)
    axe = c.balayage([(-0.052, 0, 0), (0.052, 0, 0)], c.cercle(0.0110, 10))
    return lot.met(ACIER, pose(EN_X(k._dehors(jante))), pose(axe))


def pedalier():
    """Axe et deux manivelles opposées : la droite pointe vers -z."""
    lot, (_, y, z) = Lot(), PEDALIER
    lot.met(ACIER, c.balayage([(-0.100, y, z), (0.100, y, z)], c.cercle(0.011, 10)))
    bras = k.goutte((0, 0), 0.0205, (-MANIVELLE, 0), 0.0150, 7)
    droite = k.dans_zy(c.plaque(bras, 0.015, 0.0035)).place(0.1005)
    gauche = k.miroir(droite).tourne('x', math.pi)
    lot.met(ACIER, droite.place(0, y, z), gauche.place(0, y, z))
    for s in (-1, 1):
        lot.met(PLASTIQUE, c.tour([(0.0125, 0), (0.0125, 0.0045), (0.009, 0.007), (0, 0.007)], 12, carreau_m=0).tourne('z', -s * math.pi / 2).place(s * 0.1075, y, z))
    return lot


def pedale():
    """Pédale droite, à plat, centrée sur son axe : cage striée, axe, sangle."""
    lot = Lot()
    lot.met(PLASTIQUE, c.bloc(0.088, 0.022, 0.082, 0.004, 0.012, n=2).place(0.050))
    for i in range(5):
        lot.met(NOIR, k.plot(0.070, 0.0055, 0.0030, 0.002).tourne('x', -math.pi / 2).place(0.050, 0.0108, (i - 2) * 0.0145))
    lot.met(ACIER, c.balayage([(-0.012, 0, 0), (0.008, 0, 0)], c.cercle(0.0085, 10)))
    arche = [(0.004, 0.002, -0.004), (0.006, 0.052, -0.012), (0.034, 0.078, -0.016), (0.066, 0.078, -0.016), (0.095, 0.050, -0.012), (0.0965, 0.002, -0.004)]
    return lot.met(PLASTIQUE, c.balayage(k.cintre(arche, 0.030, math.radians(30)), c.section_arrondie(0.034, 0.0026, 0.0011, 1), (1, 0, 0)))


# --- Assemblage ---------------------------------------------------------------------------------------------------

def construit():
    for nom, teinte in {**k.TEINTES, CADRE: 0x2F9D6A, ORANGE: 0xFF6A13}.items():
        c.matiere(nom, teinte)
    housse, chariot = selle()
    fixe = cadre().ajoute(transmission()).ajoute(guidon()).ajoute(chariot).ajoute(console().bouge(_pose_console))
    parent = c.objet('chassis', fixe.p, angle=ANGLE)
    droit = c.objet('cote_d', cote_droit().p, (0, 0, 0), parent, angle=ANGLE)
    k.reflet(droit, 'cote_g', parent)
    c.objet('selle', housse.p, SELLE, parent, angle=70, pondere=False)
    c.objet('volant_maille', volant().p, VOLANT, k.pivot('volant', VOLANT), angle=ANGLE)
    axe = k.pivot('pedalier', PEDALIER)
    c.objet('pedalier_maille', pedalier().p, PEDALIER, axe, angle=ANGLE)
    maille = None
    for cote, s in (('d', 1), ('g', -1)):
        centre = (s * 0.109, PEDALIER[1], PEDALIER[2] - s * MANIVELLE)
        noeud = k.pivot(f'pedale_{cote}', centre, axe)
        if maille is None:
            maille = c.objet('pedale_d_maille', pedale().bouge(lambda p: p.place(*centre)).p, centre, noeud, angle=ANGLE)
        else:
            _reflet_pedale(maille, centre, noeud)
        k.pivot(f'pied_{cote}', (centre[0] + s * 0.050, centre[1] + 0.014, centre[2]), noeud)
    dalle = _pose_console(k.ecran(0.198, 0.110).place(0, 0.022, 0.0222))
    c.objet('ecran_maille', [(ECRAN, dalle)], CONSOLE, k.pivot('ecran', CONSOLE), pondere=False)
    k.pivot('place_client', (0, 0.960, 0.385))
    for cote, s in (('g', -1), ('d', 1)):
        k.pivot(f'main_{cote}', (s * 0.236, 1.128, -0.200))


def _reflet_pedale(maille, centre, noeud):
    o = c.bpy.data.objects.new('pedale_g_maille', maille.data)
    c.bpy.context.scene.collection.objects.link(o)
    c._pose(o, centre, noeud)
    o.scale = (-1, 1, 1)


if __name__ == '__main__':
    c.scene_vide()
    construit()
    print('EXPORT', k.exporte('bike_upright'))
