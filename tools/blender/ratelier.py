"""Râtelier à haltères : deux étages en tube peint, berceaux en gomme, dix emplacements.

Avant vers -z. Nœuds : `cadre`, `berceaux`, puis `slot_01` à `slot_05` (étage du bas, de gauche à droite vu de l'avant)
et `slot_06` à `slot_10` (étage du haut). Un emplacement = position et orientation du nœud racine de dumbbell.glb.
Ses extras `diametre`, `epaisseur` et `kg` donnent l'échelle conseillée des têtes : du plus lourd, en bas, au plus léger.
"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun as c  # noqa: E402
from commun import math, np  # noqa: E402

CADRE, ORANGE, ACIER, GOMME = 'metal-peint.anthracite', 'metal-peint.orange', 'acier-brosse', 'metal-peint.gomme'
XM, PENTE, PAS = 0.556, math.radians(17), 0.212
R_BERCEAU, ECART = 0.073, 0.204                  # rayon des berceaux ; écart des deux lisses = centres des têtes
ETAGES = ((0.335, -0.055), (0.715, 0.075))       # hauteur et recul du point le plus bas des haltères
# Charge conseillée par emplacement : kg, facteur de diamètre et d'épaisseur des têtes (référence 10 kg).
CHARGES = ((20, 1.27, 1.24), (17.5, 1.23, 1.16), (15, 1.17, 1.10), (12.5, 1.10, 1.03), (10, 1.0, 1.0),
           (8, 0.94, 0.90), (6, 0.86, 0.80), (5, 0.81, 0.75), (4, 0.76, 0.68), (3, 0.70, 0.60))


def incline(piece, etage):
    """Pose une pièce dessinée à plat (origine sous l'haltère) sur un étage penché vers l'avant."""
    y, z = ETAGES[etage]
    return piece.tourne('x', -PENTE).place(0, y, z)


def dos(y):
    """Recul du montant à la hauteur y : il penche vers l'arrière."""
    return 0.012 + (y - 0.06) * 0.225


def cadre():
    p = []
    peint = lambda *q: p.extend((CADRE, a) for a in q)
    gomme = lambda *q: p.extend((GOMME, a) for a in q)
    vis = c.boulon(0.0085, 0.006)
    for s in (-1, 1):
        x = s * XM
        peint(c.tube((x, 0.040, -0.232), (x, 0.040, 0.232), 0.055, 0.055, 0.007))
        for z, tourne in ((-0.232, math.pi), (0.232, 0)):
            p.append((ORANGE, c.embout(0.057, 0.057, 0.013).tourne('y', tourne).place(x, 0.040, z)))
        for z in (-0.185, 0.185):
            gomme(semelle(0.050, 0.046).place(x, 0, z))
        haut = 0.845
        peint(c.tube((x, 0.055, dos(0.055)), (x, haut, dos(haut)), 0.055, 0.055, 0.007, haut=(0, 0, 1)))
        gomme(c.embout(0.057, 0.057, 0.012).tourne('x', -math.pi / 2 + 0.2213).place(x, haut, dos(haut)))
        gousset = c.plaque([(0, 0), (0.10, 0), (0.10, 0.012), (0.018, 0.10), (0.012, 0.10)], 0.006, 0.0012).tourne('y', -math.pi / 2)
        peint(gousset.place(x, 0.0665, 0.040))
        for k in range(2):
            p.extend(flasque(s, k))
    for k in range(2):
        for z in (-ECART / 2, ECART / 2):
            lisse = c.tube((-XM + 0.034, -0.043, z), (XM - 0.034, -0.043, z), 0.040, 0.040, 0.006)
            peint(incline(lisse, k))
    peint(c.tube((-XM + 0.026, 0.115, dos(0.115)), (XM - 0.026, 0.115, dos(0.115)), 0.040, 0.040, 0.006))
    return p


def flasque(s, etage):
    """Joue d'étage : tôle découpée qui relie les deux lisses au montant, vissée."""
    y, z = ETAGES[etage]
    recul = dos(y - 0.03) - z                          # centre du montant dans le repère de l'étage
    contour = [(-0.140, -0.066), (-0.150, -0.056), (-0.150, 0.010), (-0.140, 0.022), (-0.100, 0.022), (-0.070, -0.012),
               (0.070, -0.012), (0.100, 0.022), (0.140, 0.022), (0.150, 0.010), (0.150, -0.056), (0.140, -0.066), (0.030, -0.105), (-0.030, -0.105)]
    tole = c.plaque(contour, 0.007, 0.0015).tourne('y', -math.pi / 2).place(s * (XM - 0.031), 0, 0)
    vis = c.boulon(0.0085, 0.006).tourne('z', s * math.pi / 2)
    trous = [(-0.040, recul), (-0.080, recul)]
    pieces = [(CADRE, incline(tole, etage))]
    pieces += [(ACIER, incline(vis.place(s * (XM - 0.0345), a, max(-0.05, min(0.05, b))), etage)) for a, b in trous]
    return pieces


def semelle(lx, lz, h=0.013):
    return c.balayage([(0, 0, 0), (0, h, 0)], c.section_arrondie(lx, lz, 0.008, 2), haut=(0, 0, 1), bouchons=False)


def berceau():
    """Selle en gomme : creux circulaire où pose la tête, joues arrondies, base à plat sur la lisse."""
    r, n = R_BERCEAU, 8
    arc = [math.radians(a) for a in np.linspace(-46, 46, n)]
    creux = [(r * math.sin(a), r - r * math.cos(a)) for a in arc]
    x, y = creux[-1]
    contour = [*creux, (x + 0.006, y + 0.004), (x + 0.011, y - 0.001), (0.050, -0.0225), (-0.050, -0.0225), (-x - 0.011, y - 0.001), (-x - 0.006, y + 0.004)]
    return c.plaque(contour, 0.046, 0.0025)


def construit():
    for nom, teinte in ((CADRE, 0x444B57), (ORANGE, 0xFF6A13), (GOMME, 0x1F2022)):
        c.matiere(nom, teinte)
    c.objet('cadre', cadre(), angle=50)
    selle, places = berceau(), []
    for k in range(2):
        for i in range(5):
            x = (2 - i) * PAS                          # vu de l'avant, la gauche est du côté +x
            places.append((k, x))
    gomme = [(GOMME, incline(selle.place(x, 0, z), k)) for k, x in places for z in (-ECART / 2, ECART / 2)]
    c.objet('berceaux', gomme, angle=50)
    for n, ((k, x), (kg, diametre, epaisseur)) in enumerate(zip(places, CHARGES)):
        y, z = ETAGES[k]
        vide = c.repere(f'slot_{n + 1:02d}', (x, y, z), (-PENTE, math.pi / 2, 0))
        vide['kg'], vide['diametre'], vide['epaisseur'] = float(kg), float(diametre), float(epaisseur)


if __name__ == '__main__':
    c.scene_vide()
    construit()
    print('EXPORT', c.exporte('dumbbell_rack'))
