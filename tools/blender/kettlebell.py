"""Kettlebell : une seule pièce de fonte noire. Le dessus de la prise, poli par les mains, est fait par le jeu (attribut « usure »,
voir MODELS.kettlebell.polished dans js/ui/assets-data.js et js/ui/pbr-wear.js).

Origine au sol, sous le centre ; l'anse est dans le plan x-y. Cote de référence : 0,20 m de diamètre, environ 24 kg.
Autres charges : échelle uniforme (kg / 24) ** (1 / 3), soit 0,87 pour 16 kg et 0,69 pour 8 kg.
Dépliage : fût cylindrique, calotte à plat, congés à plat autour de chaque corne, anse en tube. Les coupures suivent des anneaux
réguliers : aucun triangle étiré, aucune ligne en escalier.
"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun as c  # noqa: E402
from commun import math, np  # noqa: E402
from formes import _reperes, _soude  # noqa: E402

R, Y = 0.099, 0.094            # rayon du corps et hauteur de son centre
CENTRE = np.array([0, Y, 0])
RT, COTES = 0.0168, 20         # rayon de l'anse, côtés de sa section
SEG = 48                       # côtés du corps
CALOTTE = math.radians(52)     # au-dessus de cet angle depuis l'axe, le corps est déplié à plat
CONGE, PAS_CONGE = 0.019, 8    # rayon du congé entre corne et corps, nombre d'anneaux


def corps():
    """Boule à base plate, en deux dépliages : fût autour de l'axe, calotte à plat vue de dessus."""
    a0 = math.asin(-Y / R * 0.985)
    bas = [(0, 0), (R * math.cos(a0) - 0.003, 0)] + [(R * math.cos(a), Y + R * math.sin(a)) for a in np.linspace(a0 + 0.10, math.pi / 2 - CALOTTE, 14)]
    angles = np.linspace(CALOTTE, 0, 9)
    haut = [(R * math.sin(a), Y + R * math.cos(a)) for a in angles]
    haut[-1] = (0, Y + R)
    tour = np.arange(SEG + 1) / SEG * c.TAU
    grille = lambda prof: np.array([[(r * math.cos(t), y, -r * math.sin(t)) for t in tour[:-1]] for r, y in prof])
    perimetre = max(1, round(c.TAU * R / c.carreau('fonte'))) * c.carreau('fonte')
    u, v = np.tile(tour / c.TAU * perimetre, (len(bas), 1)), np.tile(c.cumul(bas)[:, None], (1, SEG + 1))
    fut = c.nappe(grille(bas), u, v, boucle=True, ilots=[0] + [1] * (len(bas) - 2))
    dessous = [i for i, k in enumerate(fut.ilot) if k == 0]
    for i in dessous:
        fut.uv[i] = fut.v[list(fut.f[i])][:, [0, 2]]
    s = R * angles[:, None]
    calotte = c.nappe(grille(haut), s * np.cos(tour), s * np.sin(tour), boucle=True)
    return _soude(c.assemble(fut, calotte)).oriente()


def axe_anse(n=8):
    """Axe de l'anse, de la surface du corps à l'autre côté : montants évasés, coudes tangents, traverse droite."""
    bas, coude, haut = np.array([0.047, 0.158]), np.array([0.0615, 0.213]), 0.2625
    d = (coude - bas) / np.linalg.norm(coude - bas)
    q = bas - CENTRE[:2]
    t = -q @ d + math.sqrt((q @ d) ** 2 - q @ q + R * R)            # sortie de l'axe hors du corps
    depart = bas + d * (t + 0.017)
    angle = coude + d * (haut - coude[1]) / d[1]                    # rencontre des deux droites
    fin = np.array([0.026, haut])
    demi = [depart + (coude - depart) * k for k in (0, 0.5)]
    demi += [(1 - k) ** 2 * coude + 2 * k * (1 - k) * angle + k * k * fin for k in np.linspace(0, 1, n)]
    return np.array([(x, y, 0) for x, y in demi] + [(0, haut, 0)] + [(-x, y, 0) for x, y in demi[::-1]])


def conge(anneau, centre, vers_corps):
    """Congé fondu entre la corne et le corps : un arc par point de l'anneau, tangent à la corne puis à la boule."""
    grille = []
    for p in anneau:
        q = p - CENTRE
        coin = p + vers_corps * (-q @ vers_corps - math.sqrt((q @ vers_corps) ** 2 - q @ q + R * R))
        normale = (coin - CENTRE) / R
        sortie = p - centre
        t = sortie - (sortie @ normale) * normale
        pied = CENTRE + (coin + t / np.linalg.norm(t) * CONGE - CENTRE) / np.linalg.norm(coin + t / np.linalg.norm(t) * CONGE - CENTRE) * (R - 0.0003)
        grille.append([(1 - k) ** 2 * p + 2 * k * (1 - k) * coin + k * k * pied for k in np.linspace(0, 1, PAS_CONGE)])
    grille = np.array(grille).transpose(1, 0, 2)                    # anneaux, de la corne vers le corps
    rayon = RT + c.cumul(grille[:, 0])
    angle = np.arange(COTES + 1) / COTES * c.TAU
    return c.nappe(grille, rayon[:, None] * np.cos(angle), rayon[:, None] * np.sin(angle), boucle=True)


def anse():
    """Anse et cornes d'un seul tenant avec le corps."""
    axe = axe_anse()
    section = c.cercle(RT, COTES)
    tube = np.array([[p + a * dx + b * dy for a, b in section] for p, (dx, dy) in zip(axe, _reperes(axe, (0, 0, 1)))])
    perimetre = max(1, round(c.TAU * RT / c.carreau('fonte'))) * c.carreau('fonte')
    u = np.tile(np.arange(COTES + 1) / COTES * c.TAU * RT, (len(axe), 1)) if perimetre > 1.2 * c.TAU * RT else np.tile(np.arange(COTES + 1) / COTES * perimetre, (len(axe), 1))
    fut = c.nappe(tube, u, np.tile(c.cumul(axe)[:, None], (1, COTES + 1)), boucle=True)
    d0, d1 = axe[0] - axe[1], axe[-1] - axe[-2]
    a = conge(tube[0], axe[0], d0 / np.linalg.norm(d0))
    b = conge(tube[-1], axe[-1], d1 / np.linalg.norm(d1))
    return _soude(c.assemble(fut, a.retourne(), b)).oriente()


def construit():
    c.objet('kettlebell', [('fonte', corps()), ('fonte', anse())], angle=60, pondere=False)


if __name__ == '__main__':
    c.scene_vide()
    construit()
    print('EXPORT', c.exporte('kettlebell'))
