"""Barre de traction : portique en tube d'acier, deux longerons au sol, barre avancée et gainée, marche pour l'atteindre.

Avant vers -z : les montants sont devant, on se suspend face à eux. Emprise 1,20 × 1,20 m, axe de la barre à 2,20 m.
Aucune pièce mobile : c'est le corps qui monte. Emplacement vide : `place_client`.
"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun as c  # noqa: E402
import cardio_commun as k  # noqa: E402
from cardio_commun import ACIER, BLANC, MOUSSE, NOIR, PLASTIQUE, Lot  # noqa: E402
from commun import math  # noqa: E402

CADRE, ORANGE = 'metal-peint.gris', 'metal-peint.orange'
Y_BARRE, X_MONTANT, Z_MONTANT, T = 2.200, 0.535, -0.430, 0.070
LONG = 0.582                                             # demi-longueur d'un longeron, sans ses embouts
ANGLE = 50
VERS_CLIENT = lambda p: p.tourne('x', math.pi / 2)       # axe y -> +z


def cote_droit():
    """Longeron, montant percé, potence et sa jambe de force, marche, visserie. Reflété à gauche."""
    lot = Lot(); x, z = X_MONTANT, Z_MONTANT; haut = Y_BARRE + 0.050
    lot.met(CADRE, c.tube((x, 0.047, -LONG), (x, 0.047, LONG), T, 0.060, 0.010))
    for s, a in ((-1, math.pi), (1, 0)): lot.met(PLASTIQUE, c.embout(T + 0.002, 0.062, 0.016, 0.011).tourne('y', a).place(x, 0.047, s * LONG), k.semelle(0.054, 0.060).place(x, 0, s * 0.520))
    lot.met(CADRE, c.tube((x, 0.075, z), (x, haut, z), T, T, 0.010, (0, 0, 1), 3), c.cordon(T, T, 0.010).place(x, 0.078, z)).met(PLASTIQUE, c.embout(T + 0.002, T + 0.002, 0.012, 0.010).tourne('x', -math.pi / 2).place(x, haut, z))
    # renforts au pied : devant et derrière le montant
    for s in (-1, 1): lot.met(CADRE, k.dans_zy(c.plaque([(0, 0), (s * 0.105, 0), (s * 0.105, 0.012), (s * 0.012, 0.150), (0, 0.150)][::s], 0.006, 0.0012)).place(x, 0.076, z + s * (T / 2 - 0.001)))
    # potence jusqu'à la barre, jambe de force, joue vissée au bout
    lot.met(CADRE, c.tube((x, Y_BARRE, z + T / 2 - 0.002), (x, Y_BARRE, 0.030), 0.050, 0.064, 0.009), c.tube((x, 1.900, z + 0.030), (x, Y_BARRE - 0.026, -0.110), 0.040, 0.040, 0.008, (0, 0, 1)))
    lot.met(PLASTIQUE, c.embout(0.052, 0.066, 0.013, 0.009).place(x, Y_BARRE, 0.030))
    lot.met(CADRE, k.dans_zy(c.plaque(k.contour([(-0.052, -0.058, 0.014), (0.038, -0.058, 0.014), (0.038, 0.058, 0.014), (-0.052, 0.058, 0.014)], math.radians(30)), 0.008, 0.0012)).place(x - 0.029, Y_BARRE, 0))
    for dz, dy in ((-0.036, -0.042), (-0.036, 0.042), (0.024, -0.042), (0.024, 0.042)): lot.met(ACIER, k.aligne(k.six_pans(0.0070, 0.006), (-1, 0, 0)).place(x - 0.033, Y_BARRE + dy, dz))
    for i in range(16):                                   # trous de réglage, numérotés
        y = 0.420 + i * 0.090
        lot.met(NOIR, VERS_CLIENT(k.pastille(0.0080)).place(x, y, z + T / 2))
        if i % 3 == 0: lot.met(BLANC, k.nombre(1 + i // 3, 0.018).place(x + 0.022, y, z + T / 2 + 0.0004))
    # marche antidérapante et repose-élastiques
    lot.met(CADRE, c.tube((x - T / 2 + 0.002, 0.420, z), (x - 0.180, 0.420, z), 0.046, 0.030, 0.007)).met(PLASTIQUE, c.embout(0.048, 0.032, 0.012, 0.007).tourne('y', -math.pi / 2).place(x - 0.180, 0.420, z))
    lot.met(NOIR, *(k.boite(0.007, 0.003, 0.038).place(x - 0.060 - i * 0.017, 0.4360, z) for i in range(7)))
    for y in (0.760, 1.120): lot.met(ACIER, k.manchon((x + T / 2 - 0.002, y, z), (x + T / 2 + 0.024, y, z), 0.0100, 12, 0, 0.002)).met(ORANGE, k.manchon((x + T / 2 + 0.018, y, z), (x + T / 2 + 0.028, y, z), 0.0140, 14, 0, 0.003))
    return lot


def traverses():
    """Traverse au sol, traverse haute et son inscription, plaque de liaison."""
    lot = Lot(); x, z = X_MONTANT - T / 2 + 0.002, Z_MONTANT
    lot.met(CADRE, c.tube((-x, 0.047, z), (x, 0.047, z), 0.060, 0.060, 0.010), c.tube((-x, Y_BARRE, z), (x, Y_BARRE, z), 0.060, 0.080, 0.010))
    lot.met(BLANC, c.texte_plat('TRACTIONS', 0.034, 2).place(0, Y_BARRE, z + 0.0304))
    for s in (-1, 1):
        lot.met(CADRE, c.plaque([(0, 0), (-s * 0.130, 0), (0, -0.130)][::-s], 0.006, 0.0012).place(s * x, Y_BARRE - 0.039, z))
        lot.met(ACIER, *(VERS_CLIENT(k.six_pans(0.0075, 0.006)).place(s * (x - 0.045), Y_BARRE + d, z + 0.030) for d in (-0.022, 0.022)))
    return lot


def barre():
    """Barre ronde de 32 mm : deux longues prises en mousse, milieu brossé, bagues orange."""
    x = X_MONTANT - 0.030; lot = Lot().met(ACIER, k.manchon((-x, 0, 0), (x, 0, 0), 0.0150, 16, 0.1, 0.001))
    for s in (-1, 1):
        lot.met(MOUSSE, k.manchon((s * 0.170, 0, 0), (s * 0.440, 0, 0), 0.0175, 16, 0.125, 0.003))
        lot.met(ORANGE, *(k.manchon((s * a, 0, 0), (s * (a + 0.008), 0, 0), 0.0195, 16, 0, 0.002) for a in (0.162, 0.440)))
    return lot


def construit():
    for nom, teinte in {**k.TEINTES, CADRE: 0x5B6470, ORANGE: 0xFF6A13}.items(): c.matiere(nom, teinte)
    parent = c.objet('chassis', traverses().p, angle=ANGLE); droit = c.objet('cote_d', cote_droit().p, (0, 0, 0), parent, angle=ANGLE); k.reflet(droit, 'cote_g', parent)
    axe = (0, Y_BARRE, 0); c.objet('barre_fixe', [(m, p.place(*axe)) for m, p in barre().p], axe, parent, angle=ANGLE)
    k.pivot('place_client', (0, 0, 0.030))


if __name__ == '__main__':
    c.scene_vide()
    construit()
    print('EXPORT', k.exporte('pullup_bar'))
