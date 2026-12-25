"""Poulie réglable à charge guidée : colonne, pile de plaques sur deux tiges, rail percé, chariot à goupille, barre au bout du câble.

Avant vers -z : la colonne est devant, on se tient debout entre les deux longerons, face à -z. Emprise 1,10 × 1,30 m, hauteur 2,15 m.
Nœuds mobiles : `cable_avant` (pivot à la sortie de la poulie : rotation x vers la barre, échelle y = longueur / extras.longueur), `barre`
(origine sur son axe, y et z), `pile_mobile` (monte de la moitié du câble tiré), `cable` (pivot en haut : échelle y = 1 - montée / extras.longueur).
Repos : la barre pend sous la poulie. Emplacement vide : `place_client`.
"""
import sys
from pathlib import Path

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun as c  # noqa: E402
import cardio_commun as k  # noqa: E402
from cardio_commun import ACIER, BLANC, MOUSSE, NOIR, PLASTIQUE, Lot  # noqa: E402
from commun import math  # noqa: E402

CADRE, ORANGE = 'metal-peint.gris', 'metal-peint.orange'
Z_TOUR, X_TOUR, X_PIED = -0.560, 0.225, 0.505            # colonne et longerons au sol
PLAQUES, SOULEVEES, PAS = 15, 6, 0.0240                  # pile : nombre, plaques prises par la goupille, épaisseur
Y_PILE, X_TIGE, LARGE = 0.165, 0.112, 0.316
Z_RAIL, HAUT = -0.452, 2.075                             # rail de réglage, axe de la traverse haute
SORTIE = (0.0, 1.985, -0.340)                            # le câble quitte la poulie ici, vers le bas
R_POULIE, R_HAUTE = 0.045, 0.052
Y_CABLE = 2.020                                          # départ du brin de la pile, au bord de la poulie haute
ETRIER, REPOS = 0.105, 0.300                             # axe de la barre sous le mousqueton ; du mousqueton à la poulie, barre comprise
ANGLE = 50
EN_X = lambda p: p.tourne('z', -math.pi / 2)            # axe y -> axe x
A_PLAT = lambda p: p.tourne('x', math.pi / 2)           # épaisseur z -> y
VERS_CLIENT = lambda p: p.tourne('x', math.pi / 2)      # axe y -> +z


def base():
    """Traverse sous la colonne, traverse et carter hauts, rail percé et gradué, inscription."""
    lot = Lot()
    lot.met(CADRE, c.tube((-X_PIED + 0.030, 0.047, Z_TOUR), (X_PIED - 0.030, 0.047, Z_TOUR), 0.100, 0.0600, 0.010))
    lot.met(CADRE, c.tube((-X_TOUR - 0.022, HAUT, Z_TOUR), (X_TOUR + 0.022, HAUT, Z_TOUR), 0.080, 0.060, 0.010))
    coiffe = k.contour([(-0.640, HAUT - 0.012, 0.006), (-0.640, HAUT + 0.045, 0.035), (-0.590, HAUT + 0.075, 0.030), (-0.440, HAUT + 0.075, 0.040), (-0.395, HAUT + 0.030, 0.030), (-0.395, HAUT - 0.012, 0.006)], math.radians(30))
    lot.met(PLASTIQUE, k.capot(coiffe, 0.560, 0.022, 2))
    lot.met(BLANC, c.texte_plat('POULIE', 0.040, 2).tourne('x', -0.76).place(0, HAUT + 0.0535, -0.4166))
    lot.met(NOIR, k.boite(0.290, 0.016, 0.110).place(0, 0.092, Z_TOUR))
    # rail : tube percé, vissé en bas et en haut
    lot.met(ACIER, c.tube((0, 0.085, Z_RAIL), (0, HAUT - 0.020, Z_RAIL), 0.050, 0.050, 0.006, (0, 0, 1)))
    for y in (0.095, HAUT - 0.030):
        lot.met(CADRE, c.bloc(0.070, 0.060, 0.090, 0.003, 0.008).place(0, y, Z_RAIL - 0.030))
    lot.met(CADRE, c.tube((0, 0.047, Z_TOUR + 0.045), (0, 0.047, Z_RAIL + 0.050), 0.080, 0.0590, 0.010)).met(PLASTIQUE, c.embout(0.0820, 0.0610, 0.010, 0.010).place(0, 0.047, Z_RAIL + 0.050))
    for i in range(22):
        y = 0.205 + i * 0.080
        if abs(y - SORTIE[1]) > 0.090: lot.met(NOIR, VERS_CLIENT(k.pastille(0.0068)).place(0, y, Z_RAIL + 0.0252))
        if i % 3 == 0 and abs(y - SORTIE[1]) > 0.10: lot.met(NOIR, k.nombre(1 + i // 3, 0.017).place(0.0165, y, Z_RAIL + 0.0254))
    return lot.ajoute(chariot()).ajoute(renvoi())


def chariot():
    """Chariot réglable : manchon sur le rail, goupille orange, chape pivotante et poulie de sortie."""
    lot = Lot(); y, z = SORTIE[1], SORTIE[2] - R_POULIE
    lot.met(CADRE, c.tube((0, y - 0.085, Z_RAIL), (0, y + 0.060, Z_RAIL), 0.066, 0.066, 0.009, (0, 0, 1)))
    for h in (y - 0.085, y + 0.060): lot.met(PLASTIQUE, A_PLAT(c.bloc(0.072, 0.072, 0.012, 0.003, 0.010)).place(0, h, Z_RAIL))
    lot.met(ACIER, EN_X(c.tour([(0.012, 0), (0.012, 0.016), (0.0075, 0.018), (0.0075, 0.030)], 10, carreau_m=0)).place(0.033, y - 0.045, Z_RAIL))
    lot.met(ORANGE, EN_X(k.etoile(0.024, 0.026)).place(0.060, y - 0.045, Z_RAIL))
    for x in (-0.019, 0.019):                             # chape
        lot.met(CADRE, k.dans_zy(c.plaque(k.contour([(Z_RAIL + 0.030, y - 0.034, 0.004), (z + 0.018, y - 0.026, 0.020), (z + 0.018, y + 0.026, 0.020), (Z_RAIL + 0.030, y + 0.040, 0.004)], math.radians(30)), 0.005, 0.0010)).place(x))
    lot.met(PLASTIQUE, k.poulie(R_POULIE + 0.003, 0.022, 0.006, 0.010, 20).place(0, y, z))
    for s in (-1, 1): lot.met(ACIER, k.aligne(k.six_pans(0.0085, 0.007), (s, 0, 0)).place(s * 0.0215, y, z))
    # brin fixe : du chariot à la poulie haute, contre le rail
    dessus = [(0, y, z + R_POULIE), (0, y + R_POULIE, z + R_POULIE), (0, y + R_POULIE, z - 0.004), (0, y + 0.052, Z_RAIL + 0.032)]
    return lot.met(NOIR, k.tuyau(dessus, 0.0030, [R_POULIE - 0.001, 0.02], 6, carreau_m=0))


def renvoi():
    """Poulie haute sous le carter et départ du brin de la pile."""
    lot = Lot(); z = Z_TOUR + R_HAUTE
    lot.met(PLASTIQUE, k.poulie(R_HAUTE + 0.004, 0.020, 0.006, 0.010, 18).place(0, Y_CABLE, z))
    for x in (-0.018, 0.018): lot.met(CADRE, k.boite(0.005, 0.070, 0.040).place(x, Y_CABLE + 0.022, z))
    lot.met(ACIER, EN_X(c.tour([(0, -0.026), (0.011, -0.026), (0.011, 0.026), (0, 0.026)], 8, carreau_m=0)).place(0, Y_CABLE, z))
    return lot


def cote_droit():
    """Longeron au sol, montant, tige de guidage et son amortisseur, visserie. Reflété à gauche."""
    lot = Lot(); long = 0.632
    lot.met(CADRE, c.tube((X_PIED, 0.047, -long), (X_PIED, 0.047, long), 0.066, 0.0600, 0.010))
    for z, a in ((-long, math.pi), (long, 0)): lot.met(PLASTIQUE, c.embout(0.0680, 0.0620, 0.016, 0.011).tourne('y', a).place(X_PIED, 0.047, z))
    for z in (-0.560, 0.560): lot.met(PLASTIQUE, k.semelle(0.052, 0.060).place(X_PIED, 0, z))
    lot.met(CADRE, c.tube((X_TOUR, 0.075, Z_TOUR), (X_TOUR, HAUT - 0.028, Z_TOUR), 0.050, 0.084, 0.011, (0, 0, 1), 3), c.cordon(0.050, 0.084, 0.011).place(X_TOUR, 0.078, Z_TOUR))
    gousset = c.plaque([(0, 0), (0.130, 0), (0.130, 0.012), (0.012, 0.170), (0, 0.170)], 0.006, 0.0012)
    lot.met(CADRE, gousset.place(X_TOUR + 0.024, 0.076, Z_TOUR))
    lot.met(CADRE, c.plaque([(0, 0), (0.095, 0), (0, 0.095)], 0.0060, 0.0012).tourne('x', math.pi / 2).tourne('y', -math.pi / 2).place(X_PIED - 0.032, 0.047, Z_TOUR + 0.049))
    for y in (0.120, 1.960):                              # carter latéral vissé sur le montant
        lot.met(ACIER, EN_X(k.six_pans(0.0085, 0.007)).place(X_TOUR + 0.025, y + (0.10 if y < 1 else 0), Z_TOUR))
    lot.met(ACIER, c.balayage([(X_TIGE, 0.098, Z_TOUR), (X_TIGE, HAUT - 0.028, Z_TOUR)], c.cercle(0.0120, 14), (0, 0, 1), bouchons=False, tour_entier=0.1))
    lot.met(PLASTIQUE, c.tour([(0.025, 0.098), (0.022, 0.112), (0.026, 0.130), (0.022, 0.146), (0.025, Y_PILE)], 10, carreau_m=0).place(X_TIGE, 0, Z_TOUR))
    # crochet où pend la poignée d’une main (poignee_simple, à droite)
    lot.met(ACIER, k.tuyau([(X_TOUR + 0.024, 1.300, Z_TOUR + 0.020), (X_TOUR + 0.075, 1.300, Z_TOUR + 0.020), (X_TOUR + 0.075, 1.335, Z_TOUR + 0.020)], 0.0050, 0.012, 8, True))
    return lot


def poignee_simple():
    """Poignée d'une main rangée sur le crochet droit : sangle noire et prise en mousse."""
    lot = Lot(); x, y, z = X_TOUR + 0.062, 1.302, Z_TOUR + 0.020
    lot.met(NOIR, c.balayage([(x, y - 0.002, z), (x, y - 0.090, z - 0.052), (x, y - 0.158, z - 0.058)], c.section_arrondie(0.022, 0.0035, 0.0015, 1), (1, 0, 0)), c.balayage([(x, y - 0.002, z), (x, y - 0.090, z + 0.052), (x, y - 0.158, z + 0.058)], c.section_arrondie(0.022, 0.0035, 0.0015, 1), (1, 0, 0)))
    return lot.met(MOUSSE, k.manchon((x, y - 0.160, z - 0.056), (x, y - 0.160, z + 0.056), 0.0165, 12, 0.125, 0.003)).met(ACIER, k.manchon((x, y - 0.160, z - 0.070), (x, y - 0.160, z + 0.070), 0.0080, 8, 0))


# --- Pile de plaques ----------------------------------------------------------------------------------------------

def plaque_pile(rang, fermee=False):
    """Plaque d'acier peinte, numérotée côté client ; `fermee` : dessous visible quand la pile s'ouvre. Le rail cache le milieu : chiffres à droite."""
    y, e, b = Y_PILE + rang * PAS, PAS, 0.0030
    secs = [c.section_arrondie(LARGE - 2 * r, 0.128 - 2 * r, 0.010, 1) for r in (0, 0, b)]
    lot = Lot().met(NOIR, c.balayage([(0, y + h, Z_TOUR) for h in (0, e - b, e)], secs, (0, 0, 1), bouchons=fermee))
    lot.met(BLANC, k.nombre(5 * (PLAQUES - rang), 0.0165).place(0.095, y + e / 2, Z_TOUR + 0.0643))
    return lot.met(ACIER, VERS_CLIENT(k.rond_plat(0.0055, 6)).place(0.055, y + e / 2, Z_TOUR + 0.0643))


def pile(debut, fin):
    lot = Lot()
    for i in range(debut, fin): lot.ajoute(plaque_pile(i, i in (debut if debut else -1, fin - 1 if fin < PLAQUES else -1)))
    return lot


def pile_mobile():
    """Plaques prises, tête de pile, bagues, tige de sélection et goupille. Renvoie aussi la hauteur d'attache du câble."""
    bas = PLAQUES - SOULEVEES; lot = pile(bas, PLAQUES); haut = Y_PILE + PLAQUES * PAS
    lot.met(CADRE, A_PLAT(c.bloc(LARGE, 0.128, 0.040, 0.004, 0.012, n=2)).place(0, haut + 0.020, Z_TOUR))
    for s in (-1, 1): lot.met(PLASTIQUE, c.tour([(0.020, 0.038), (0.020, 0.051), (0.0123, 0.053)], 12, carreau_m=0).place(s * X_TIGE, haut, Z_TOUR))
    lot.met(ACIER, c.tour([(0.016, 0.038), (0.016, 0.053), (0.0095, 0.054), (0.0095, 0.078), (0, 0.084)], 10, carreau_m=0).place(0, haut, Z_TOUR))
    y, z = Y_PILE + bas * PAS + PAS / 2, Z_TOUR + 0.0640
    lot.met(ACIER, k.manchon((0.055, y, z - 0.004), (0.055, y, z + 0.022), 0.0046, 8, 0, 0.001))
    lot.met(ORANGE, VERS_CLIENT(c.tour([(0.007, 0), (0.0120, 0.002), (0.0120, 0.015), (0.0145, 0.028), (0, 0.030)], 12, carreau_m=0)).place(0.055, y, z + 0.018))
    return lot, haut + 0.084


# --- Barre --------------------------------------------------------------------------------------------------------

def barre():
    """Barre droite de 56 cm, prises en mousse, étrier et mousqueton. Repère local : axe de la barre à l'origine, câble vers +y."""
    lot = Lot().met(ACIER, k.manchon((-0.125, 0, 0), (0.125, 0, 0), 0.0125, 14, 0.1), *(c.tour([(0.016, 0), (0.019, 0.003), (0.019, 0.007), (0.015, 0.010), (0, 0.011)], 14, carreau_m=0).tourne('z', -s * math.pi / 2).place(s * 0.280) for s in (-1, 1)))
    for s in (-1, 1): lot.met(MOUSSE, k.manchon((s * 0.122, 0, 0), (s * 0.281, 0, 0), 0.0165, 14, 0.125, 0.003))
    lot.met(NOIR, c.tour([(0.021, -0.016), (0.021, 0.016), (0.0125, 0.018)], 14, carreau_m=0).tourne('z', math.pi / 2), c.tour([(0.0125, -0.018), (0.021, -0.016)], 14, carreau_m=0).tourne('z', math.pi / 2))
    lot.met(ACIER, c.tour([(0.007, 0.016), (0.007, 0.034), (0.012, 0.036), (0.012, 0.046), (0, 0.049)], 10, carreau_m=0))
    anneau = [(0, 0.044, 0), (0.0125, 0.052, 0), (0.0125, 0.088, 0), (0, 0.098, 0), (-0.0125, 0.088, 0), (-0.0125, 0.052, 0), (0, 0.044, 0)]
    lot.met(ACIER, k.tuyau(anneau, 0.0034, 0.010, 6, carreau_m=0))
    return lot.met(PLASTIQUE, c.tour([(0.004, 0.092), (0.0100, 0.096), (0.0125, 0.106), (0.0100, 0.116), (0.004, 0.121)], 10, carreau_m=0))


def construit():
    for nom, teinte in {**k.TEINTES, CADRE: 0x5B6470, ORANGE: 0xFF6A13}.items(): c.matiere(nom, teinte)
    parent = c.objet('chassis', base().p, angle=ANGLE)
    droit = c.objet('cote_d', cote_droit().p, (0, 0, 0), parent, angle=ANGLE); k.reflet(droit, 'cote_g', parent)
    c.objet('poignee_simple', poignee_simple().p, (0, 0, 0), parent, angle=ANGLE)
    c.objet('pile_fixe', pile(0, PLAQUES - SOULEVEES).p, (0, Y_PILE, Z_TOUR), parent, angle=ANGLE)
    mobile, attache = pile_mobile(); origine = (0, Y_PILE + (PLAQUES - SOULEVEES) * PAS, Z_TOUR)
    c.objet('pile_mobile_maille', mobile.p, origine, k.pivot('pile_mobile', origine), angle=ANGLE)
    haut = (0, Y_CABLE, Z_TOUR); cable = k.pivot('cable', haut); cable['longueur'] = round(Y_CABLE - attache, 4)
    c.objet('cable_maille', [(NOIR, c.balayage([haut, (0, attache - 0.004, Z_TOUR)], c.cercle(0.0032, 6), (0, 0, 1), bouchons=False))], haut, cable)
    x, y, z = SORTIE; avant = k.pivot('cable_avant', SORTIE); avant['longueur'] = round(REPOS - ETRIER, 4); avant['etrier'] = ETRIER
    c.objet('cable_avant_maille', [(NOIR, c.balayage([SORTIE, (x, y - REPOS + ETRIER, z)], c.cercle(0.0030, 6), (0, 0, 1), bouchons=False))], SORTIE, avant)
    repos = (0, y - REPOS, z); c.objet('barre_maille', [(m, p.place(*repos)) for m, p in barre().p], repos, k.pivot('barre', repos), angle=ANGLE)
    k.pivot('place_client', (0, 0, 0.480))


if __name__ == '__main__':
    c.scene_vide()
    construit()
    print('EXPORT', k.exporte('cable_station'))
