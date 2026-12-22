"""Pec deck à charge guidée : colonne arrière, pile de plaques sur deux tiges, câble, potence, deux bras à coussins et poignées.

Avant vers -z : on s'assoit dos au mât, face à -z. Emprise 1,15 × 1,35 m bras au repos (ouverts à 60°), hauteur 1,95 m.
Nœuds mobiles : `bras_d` et `bras_g` (axe y ; fermer = tourner bras_d de +1,25 rad et bras_g de -1,25 rad), `pile_mobile` (monte selon
y, 0 à 0,30 m), `cable` (pivot en haut : échelle y = 1 - montée / extras.longueur). `pile_fixe` reste posée.
Emplacements vides : `place_client`, `main_g` et `main_d` (enfants des bras).
"""
import sys
from pathlib import Path

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun as c  # noqa: E402
import cardio_commun as k  # noqa: E402
from cardio_commun import ACIER, BLANC, CUIR, FIL, MOUSSE, NOIR, PLASTIQUE, Lot  # noqa: E402
from commun import math  # noqa: E402

CADRE, ORANGE = 'metal-peint.gris', 'metal-peint.orange'
Z_TOUR, X_TOUR = 0.520, 0.262                             # colonne : axe des montants
Z_MAT, Y_POTENCE = 0.088, 1.765
PIVOT, OUVERT = (0.130, 1.700, -0.100), math.radians(60)  # axe du bras droit, ouverture au repos
PLAQUES, SOULEVEES, PAS = 14, 6, 0.0240                   # pile : nombre, plaques prises par la goupille, épaisseur d'une plaque
Y_PILE, X_TIGE = 0.155, 0.122
Y_CABLE, R_POULIE = 1.800, 0.052                          # départ du brin vertical, au bord de la poulie haute
Y_CAME = 1.8125                                           # hauteur de la gorge des cames
Y_ASSISE, Z_ASSISE = 0.420, -0.270
ANGLE = 50
EN_X = lambda p: p.tourne('z', -math.pi / 2)             # axe y -> axe x
A_PLAT = lambda p: p.tourne('x', math.pi / 2)            # épaisseur z -> y


# --- Châssis ------------------------------------------------------------------------------------------------------

def base():
    lot = Lot()
    lot.met(CADRE, c.tube((0, 0.047, -0.600), (0, 0.047, 0.600), 0.090, 0.060, 0.010))
    lot.met(CADRE, c.tube((-0.240, 0.047, -0.632), (0.240, 0.047, -0.632), 0.070, 0.0605, 0.010))
    lot.met(CADRE, c.tube((-0.330, 0.047, 0.632), (0.330, 0.047, 0.632), 0.070, 0.0605, 0.010))
    lot.met(CADRE, c.tube((-0.236, 0.047, Z_TOUR), (0.236, 0.047, Z_TOUR), 0.080, 0.0600, 0.010))
    # mât derrière le dossier, soudé sur la lisse, goussets
    lot.met(CADRE, c.tube((0, 0.070, Z_MAT), (0, Y_POTENCE - 0.03, Z_MAT), 0.060, 0.076, 0.010, (0, 0, 1)), c.cordon(0.060, 0.076, 0.010).place(0, 0.077, Z_MAT))
    gousset = [(0, 0), (0.120, 0), (0.120, 0.012), (0.012, 0.150), (0, 0.150)]
    for x in (-0.024, 0.024):
        lot.met(CADRE, k.dans_zy(c.plaque(gousset, 0.006, 0.0012)).place(x, 0.076, Z_MAT + 0.037))
        lot.met(CADRE, k.dans_zy(c.plaque([(a, -b) for a, b in gousset][::-1], 0.006, 0.0012)).place(x, Y_POTENCE - 0.039, Z_MAT + 0.037))
    # potence et traverse qui porte les axes des bras
    lot.met(CADRE, c.tube((0, Y_POTENCE, Z_TOUR - 0.03), (0, Y_POTENCE, -0.075), 0.060, 0.080, 0.010))
    lot.met(CADRE, c.tube((-0.188, Y_POTENCE, -0.100), (0.188, Y_POTENCE, -0.100), 0.090, 0.070, 0.012, n=3))
    return lot.ajoute(siege()).ajoute(tour_haute())


def siege():
    """Pied télescopique, platine et molette de réglage de l'assise, équerres du dossier."""
    lot = Lot()
    lot.met(CADRE, c.tube((0, 0.070, Z_ASSISE), (0, 0.290, Z_ASSISE), 0.070, 0.070, 0.010, (0, 0, 1)), c.cordon(0.070, 0.070, 0.010).place(0, 0.077, Z_ASSISE))
    lot.met(PLASTIQUE, c.bloc(0.080, 0.080, 0.026, 0.004, 0.014, n=2).tourne('x', math.pi / 2).place(0, 0.292, Z_ASSISE))
    lot.met(ACIER, c.tube((0, 0.290, Z_ASSISE), (0, 0.412, Z_ASSISE), 0.054, 0.054, 0.006, (0, 0, 1)))
    for i in range(3):
        lot.met(NOIR, EN_X(k.pastille(0.0065)).place(0.0270, 0.322 + i * 0.030, Z_ASSISE))
    lot.met(CADRE, A_PLAT(c.bloc(0.230, 0.250, 0.008, 0.002, 0.020)).place(0, Y_ASSISE - 0.0045, Z_ASSISE))
    lot.met(ACIER, EN_X(c.tour([(0.008, 0), (0.008, 0.026)], 8, carreau_m=0)).place(0.035, 0.255, Z_ASSISE))
    lot.met(ORANGE, EN_X(k.etoile(0.024, 0.024)).place(0.056, 0.255, Z_ASSISE))
    for y, recul in ((0.760, -0.004), (1.190, 0.040)):    # équerres entre mât et dossier
        lot.met(CADRE, k.boite(0.050, 0.060, 0.056 - recul).place(0, y, (recul + 0.054) / 2))
        lot.met(CADRE, c.bloc(0.200, 0.070, 0.007, 0.002, 0.012).tourne('x', 0.10).place(0, y, recul + 0.002))
        for x in (-0.080, 0.080):
            lot.met(ACIER, c.boulon(0.0085, 0.006, 6).tourne('x', math.pi / 2).place(x, y, recul + 0.0055))
    return lot


def tour_haute():
    """Tiges de guidage, amortisseurs, traverse haute, carter, poulies et câble le long de la potence."""
    lot = Lot()
    lot.met(CADRE, c.tube((-0.240, 1.862, Z_TOUR), (0.240, 1.862, Z_TOUR), 0.070, 0.060, 0.010))
    lot.met(PLASTIQUE, c.embout(0.0620, 0.0820, 0.010, 0.011).place(0, Y_POTENCE, Z_TOUR - 0.030))
    for s in (-1, 1):                                      # flasques : la potence est pendue à la traverse
        lot.met(CADRE, k.boite(0.006, 0.142, 0.062).place(s * 0.0325, 1.814, Z_TOUR - 0.058))
        lot.met(ACIER, c.boulon(0.0085, 0.006, 6).tourne('z', -s * math.pi / 2).place(s * 0.0355, Y_POTENCE + 0.005, Z_TOUR - 0.060))
    coiffe = k.contour([(0.425, 1.842, 0.006), (0.425, 1.925, 0.040), (0.470, 1.950, 0.030), (0.590, 1.950, 0.040), (0.615, 1.900, 0.030), (0.615, 1.842, 0.006)], math.radians(32))
    lot.met(PLASTIQUE, k.capot(coiffe, 0.610, 0.022, 2))
    lot.met(NOIR, k.boite(0.300, 0.016, 0.110).place(0, 0.086, Z_TOUR))
    for y, z, r in ((Y_CABLE, Z_TOUR - R_POULIE, R_POULIE + 0.004), (Y_CAME + 0.025, 0.300, 0.028)):
        lot.met(PLASTIQUE, k.poulie(r, 0.020, 0.006, 0.010, 16).place(0, y, z))
        lot.met(ACIER, EN_X(c.tour([(0, -0.030), (0.012, -0.030), (0.012, 0.030), (0, 0.030)], 8, carreau_m=0)).place(0, y, z))
        for x in (-0.018, 0.018):
            h = y - Y_POTENCE + 0.012
            lot.met(CADRE, k.boite(0.005, h, 0.036).place(x, y + 0.012 - h / 2, z))
    haut = Y_CABLE + R_POULIE
    chemin = [(0, Y_CABLE, Z_TOUR), (0, haut, Z_TOUR), (0, haut, Z_TOUR - R_POULIE), (0, Y_CAME, 0.300), (0, Y_CAME, 0.215)]
    lot.met(NOIR, k.tuyau(chemin, 0.0032, [R_POULIE - 0.001, 0.02, 0.06], 6, carreau_m=0))
    return lot.ajoute(palonnier())


def palonnier():
    """Barrette qui partage le câble entre les deux cames ; chaque brin s'enroule sur le côté extérieur de sa came."""
    lot, z0, r = Lot().met(ACIER, A_PLAT(c.bloc(0.112, 0.030, 0.010, 0.002, 0.010, n=2)).place(0, Y_CAME, 0.205)), 0.198, 0.0965
    x0, x, z = 0.044, PIVOT[0], PIVOT[2]
    depart = math.atan2(z0 - z, x0 - x) - math.acos(r / math.hypot(x0 - x, z0 - z))       # point de tangence
    arc = [(x + r * math.cos(a), Y_CAME, z + r * math.sin(a)) for a in np.linspace(depart, depart - 1.5, 7)]
    brin = c.balayage([(x0, Y_CAME, z0), *arc], c.cercle(0.0032, 6), bouchons=False)
    return lot.met(NOIR, brin, k.miroir(brin))


def cote_droit():
    """Montant droit de la colonne, tige de guidage, embouts, semelles, visserie. Reflété à gauche."""
    lot = Lot()
    lot.met(CADRE, c.tube((X_TOUR, 0.070, Z_TOUR), (X_TOUR, 1.900, Z_TOUR), 0.052, 0.092, 0.012, (0, 0, 1), 3))
    lot.met(CADRE, A_PLAT(c.bloc(0.092, 0.150, 0.010, 0.002, 0.010)).place(X_TOUR + 0.004, 0.083, Z_TOUR), c.cordon(0.052, 0.092, 0.012).place(X_TOUR, 0.088, Z_TOUR))
    lot.met(CADRE, c.tube((X_TOUR, 0.047, Z_TOUR - 0.075), (X_TOUR, 0.047, 0.640), 0.090, 0.0590, 0.010))
    lot.met(PLASTIQUE, c.embout(0.0920, 0.0605, 0.012, 0.011).tourne('y', math.pi).place(X_TOUR, 0.047, Z_TOUR - 0.075))
    for dz in (-0.062, 0.062):
        lot.met(ACIER, k.six_pans(0.0095, 0.008).place(X_TOUR + 0.004, 0.088, Z_TOUR + dz))
    lot.met(PLASTIQUE, c.embout(0.0725, 0.0625, 0.016, 0.011).tourne('y', math.pi / 2).place(0.330, 0.047, 0.632))
    lot.met(PLASTIQUE, c.embout(0.0725, 0.0625, 0.016, 0.011).tourne('y', math.pi / 2).place(0.240, 0.047, -0.632))
    lot.met(PLASTIQUE, k.semelle(0.060, 0.050).place(0.200, 0, -0.632), k.semelle(0.060, 0.050).place(0.285, 0, 0.632), k.semelle(0.050, 0.050).place(X_TOUR, 0, Z_TOUR - 0.030))
    lot.met(PLASTIQUE, c.embout(0.0925, 0.0725, 0.012, 0.013, 3).tourne('y', math.pi / 2).place(0.188, Y_POTENCE, -0.100))
    lot.met(ACIER, c.balayage([(X_TIGE, 0.094, Z_TOUR), (X_TIGE, 1.850, Z_TOUR)], c.cercle(0.0125, 14), (0, 0, 1), bouchons=False, tour_entier=0.1))
    lot.met(PLASTIQUE, c.tour([(0.025, 0.094), (0.022, 0.108), (0.026, 0.124), (0.022, 0.138), (0.025, Y_PILE)], 10, carreau_m=0).place(X_TIGE, 0, Z_TOUR))
    for dy in (-0.020, 0.020):                             # potence boulonnée sur la colonne
        lot.met(ACIER, EN_X(k.six_pans(0.009, 0.007)).place(X_TOUR + 0.026, 1.862 + dy * 0.9, Z_TOUR))
    # paliers de l'axe du bras
    x, _, z = PIVOT
    return lot.met(ACIER, c.tour([(0.034, 0), (0.034, 0.005), (0.026, 0.0085), (0.016, 0.0085)], 18, carreau_m=0).place(x, Y_POTENCE + 0.0345, z))


# --- Pile de plaques ----------------------------------------------------------------------------------------------

def plaque_pile(rang, fermee=False):
    """Plaque d'acier peinte, numérotée devant ; `fermee` : dessus et dessous visibles quand la pile s'ouvre."""
    y, e, b = Y_PILE + rang * PAS, PAS, 0.0030
    secs = [c.section_arrondie(0.356 - 2 * r, 0.128 - 2 * r, 0.010, 1) for r in (0, 0, b)]
    corps = c.balayage([(0, y + h, Z_TOUR) for h in (0, e - b, e)], secs, (0, 0, 1), bouchons=fermee)
    lot = Lot().met(NOIR, corps)
    devant = lambda p: p.tourne('y', math.pi).place(0, y + e / 2, Z_TOUR - 0.0642)
    lot.met(BLANC, devant(k.nombre(5 * (PLAQUES - rang), 0.0165).place(0.060)))
    return lot.met(ACIER, k.rond_plat(0.0055, 6).tourne('x', -math.pi / 2).place(0, y + e / 2, Z_TOUR - 0.0643))


def pile_fixe():
    lot = Lot()
    for i in range(PLAQUES - SOULEVEES):
        lot.ajoute(plaque_pile(i, i == PLAQUES - SOULEVEES - 1))
    return lot


def pile_mobile():
    """Plaques prises, tête de pile, tige de sélection et goupille."""
    lot, bas = Lot(), PLAQUES - SOULEVEES
    for i in range(bas, PLAQUES):
        lot.ajoute(plaque_pile(i, i == bas))
    haut = Y_PILE + PLAQUES * PAS
    lot.met(CADRE, A_PLAT(c.bloc(0.356, 0.128, 0.040, 0.004, 0.012, n=2)).place(0, haut + 0.020, Z_TOUR))
    for s in (-1, 1):                                      # bagues de guidage
        lot.met(PLASTIQUE, c.tour([(0.021, 0.038), (0.021, 0.051), (0.0128, 0.053)], 12, carreau_m=0).place(s * X_TIGE, haut, Z_TOUR))
    lot.met(ACIER, c.tour([(0.010, Y_PILE + 0.004), (0.010, haut + 0.030)], 10, carreau_m=0).place(0, 0, Z_TOUR))
    lot.met(ACIER, c.tour([(0.016, 0.038), (0.016, 0.053), (0.0095, 0.054), (0.0095, 0.078), (0, 0.084)], 10, carreau_m=0).place(0, haut, Z_TOUR))
    y, z = Y_PILE + bas * PAS + PAS / 2, Z_TOUR - 0.0640
    lot.met(ACIER, k.manchon((0, y, z + 0.004), (0, y, z - 0.022), 0.0046, 8, 0, 0.001))
    lot.met(ORANGE, k.aligne(c.tour([(0.007, 0), (0.0120, 0.002), (0.0120, 0.015), (0.0145, 0.028), (0, 0.030)], 12, carreau_m=0), (0, 0, -1)).place(0, y, z - 0.018))
    return lot, haut + 0.084


# --- Coussins et bras ---------------------------------------------------------------------------------------------

def gaine(q, pose, colonnes, pas):
    """Coussin complet : cuir, dessous, fil des coutures."""
    lot = Lot().met(CUIR, pose(q.dessus(colonnes, pas)), pose(q.passepoil()), pose(q.flancs())).met(PLASTIQUE, pose(q.fond()))
    return lot.met(FIL, *[pose(q.fil(z)) for z in q.coutures])


def coussins():
    assise = k.Assise(0.360, 0.385, flanc=0.048, galbe=0.026, coin=0.060, coutures=(0.105,), graine=5)
    dossier = k.Assise(0.300, 0.740, flanc=0.046, galbe=0.026, coin=0.050, coutures=(-0.130, 0.190), graine=8)
    lot = gaine(assise, lambda p: p.tourne('x', 0.045).place(0, Y_ASSISE, Z_ASSISE), 15, 0.050)
    droit = lambda p: p.tourne('x', -math.pi / 2 + 0.10).place(0, 0.985, 0.018)
    return lot.ajoute(gaine(dossier, droit, 13, 0.055))


def bras():
    """Bras droit dessiné pointé vers -z (fermé), puis ouvert de 60°. Fermer le pousse vers x = 0 : le coussin est côté +x."""
    lot, r = Lot(), 0.385
    lot.met(CADRE, c.tour([(0.020, -0.032), (0.040, -0.032), (0.043, -0.029), (0.043, 0.024), (0.040, 0.027), (0.020, 0.027)], 18, carreau_m=0.08))
    lot.met(ACIER, c.tour([(0.028, 0.0265), (0.028, 0.031), (0.012, 0.031)], 14, carreau_m=0), c.tour([(0, -0.044), (0.010, -0.043), (0.015, -0.034), (0.015, -0.031)], 6, carreau_m=0))
    lot.met(CADRE, k.profile([(0, -0.004, -0.030), (0, -0.004, -r), (0, -0.735, -r)], 0.046, 0.050, 0.011, 0.095))
    lot.met(PLASTIQUE, c.embout(0.0485, 0.0525, 0.012, 0.012).tourne('x', math.pi / 2).place(0, -0.735, -r))
    # came et son écrou, au-dessus de la traverse
    came = k.poulie(0.100, 0.016, 0.0055, 0.014, 24).tourne('z', math.pi / 2).place(0, Y_CAME - PIVOT[1], 0)
    lot.met(NOIR, came).met(ACIER, k.six_pans(0.014, 0.014).place(0, 0.119, 0))
    for a in (0.4, 2.5, 4.6):
        lot.met(ACIER, k.rond_plat(0.008).place(0.055 * math.cos(a), 0.1195, 0.055 * math.sin(a)))
    # coussin d'avant-bras sur sa platine
    q = k.Assise(0.140, 0.400, flanc=0.034, galbe=0.020, coin=0.036, graine=11)
    pose = lambda p: p.tourne('x', -math.pi / 2).tourne('y', -math.pi / 2).place(0.033, -0.530, -0.338)
    lot.ajoute(gaine(q, pose, 9, 0.050))
    lot.met(CADRE, c.bloc(0.100, 0.260, 0.008, 0.002, 0.012).tourne('y', math.pi / 2).place(0.028, -0.530, -0.345))
    for y in (-0.625, -0.435):
        lot.met(ACIER, c.boulon(0.008, 0.005).tourne('z', math.pi / 2).place(-0.0228, y, -r))
    # poignée verticale en bout de bras
    z = -0.474
    lot.met(ACIER, k.tuyau([(0, -0.535, -r - 0.020), (0, -0.535, z), (0, -0.715, z), (0, -0.715, -r - 0.020)], 0.0120, 0.024, 10))
    lot.met(MOUSSE, k.manchon((0, -0.690, z), (0, -0.560, z), 0.0170, 12, 0.125, 0.003))
    return lot.bouge(lambda p: p.tourne('y', -OUVERT).place(*PIVOT))


def _sur_bras(r, y):
    return (PIVOT[0] + r * math.sin(OUVERT), PIVOT[1] + y, PIVOT[2] - r * math.cos(OUVERT))


# --- Assemblage ---------------------------------------------------------------------------------------------------

def construit():
    for nom, teinte in {**k.TEINTES, CADRE: 0x6B7280, ORANGE: 0xFF6A13}.items():
        c.matiere(nom, teinte)
    parent = c.objet('chassis', base().p, angle=ANGLE)
    droit = c.objet('cote_d', cote_droit().p, (0, 0, 0), parent, angle=ANGLE)
    k.reflet(droit, 'cote_g', parent)
    c.objet('coussins', coussins().p, (0, 0, 0), parent, angle=70, pondere=False)
    c.objet('pile_fixe', pile_fixe().p, (0, Y_PILE, Z_TOUR), parent, angle=ANGLE)
    mobile, attache = pile_mobile()
    origine = (0, Y_PILE + (PLAQUES - SOULEVEES) * PAS, Z_TOUR)
    c.objet('pile_mobile_maille', mobile.p, origine, k.pivot('pile_mobile', origine), angle=ANGLE)
    haut, cable = (0, Y_CABLE, Z_TOUR), None
    brin = c.balayage([haut, (0, attache - 0.004, Z_TOUR)], c.cercle(0.0032, 6), (0, 0, 1), bouchons=False)
    cable = k.pivot('cable', haut)
    cable['longueur'] = round(Y_CABLE - attache, 4)
    c.objet('cable_maille', [(NOIR, brin)], haut, cable)
    bras_d, bras_g = k.pivot('bras_d', PIVOT), k.pivot('bras_g', (-PIVOT[0], *PIVOT[1:]))
    modele = c.objet('bras_d_maille', bras().p, PIVOT, bras_d, angle=ANGLE)
    k.reflet(modele, 'bras_g_maille', bras_g)
    x, y, z = _sur_bras(0.474, -0.625)
    k.pivot('main_d', (x, y, z), bras_d)
    k.pivot('main_g', (-x, y, z), bras_g)
    k.pivot('place_client', (0, 0.495, -0.200))


if __name__ == '__main__':
    c.scene_vide()
    construit()
    print('EXPORT', k.exporte('pec_fly'))
