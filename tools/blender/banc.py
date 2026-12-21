"""Banc plat de développé couché : châssis en tube d'acier peint, coussin en simili cuir, barre chromée chargée.

Avant vers -z : les montants et la barre sont côté -z, la tête du client aussi (comme le modèle actuel du jeu).
Nœuds : `chassis` (enfants `montant_g`, `montant_d`), `coussin`, `barre` (pivot dans l'axe de la barre, à poser ou
soulever) et ses enfants `disques_g`, `disques_d`. Les pièces _g et _d partagent leur maillage. Masquer `barre` donne le châssis nu, avant l'achat du kit.
"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun as c  # noqa: E402
from commun import math  # noqa: E402

BLEU, NOIR, ORANGE, FIL, BLANC, GOMME = (f'metal-peint.{t}' for t in ('bleu', 'noir', 'orange', 'fil', 'blanc', 'gomme'))
ACIER, CHROME, FONTE, CUIR = 'acier-brosse', 'chrome-molete', 'fonte', 'cuir-noir'

XM, ZM, T = 0.597, -0.45, 0.06          # montants : écart, recul, côté du tube
Y_POUTRE = Y_LISSE = 0.322              # traverse entre montants, lisse sous le coussin
Y_BARRE, Z_BARRE = 0.975, -0.378
Y_COUSSIN, L_COUSSIN, l_COUSSIN = 0.391, 1.20, 0.285
HAUT_MONTANT = 1.075


def montant():
    """Montant droit complet : patin au sol, tube percé, gousset, crochet. Le gauche est le même, décalé."""
    x, p = XM, []
    peint = lambda *q: p.extend((BLEU, a) for a in q)
    gomme = lambda *q: p.extend((GOMME, a) for a in q)
    peint(c.tube((x, 0.042, -0.640), (x, 0.042, -0.055), T, T))
    gomme(c.embout(T + 0.002, T + 0.002, 0.014).tourne('y', math.pi).place(x, 0.042, -0.640),
          c.embout(T + 0.002, T + 0.002, 0.014).place(x, 0.042, -0.055))
    for z in (-0.585, -0.115):
        gomme(semelle(0.056, 0.05).place(x, 0, z))
    peint(c.tube((x, 0.070, ZM), (x, HAUT_MONTANT, ZM), T, T, haut=(0, 0, 1)), c.cordon(T, T).place(x, 0.072, ZM))
    gomme(c.embout(T + 0.002, T + 0.002, 0.012).tourne('x', -math.pi / 2).place(x, HAUT_MONTANT, ZM))
    gousset = c.plaque([(0, 0), (0.115, 0), (0.115, 0.012), (0.012, 0.125), (0, 0.125)], 0.006, 0.0012).tourne('y', -math.pi / 2)
    peint(gousset.place(x, 0.071, ZM + T / 2 - 0.001))
    for k in range(9):                                    # trous de réglage, devant et derrière
        y = 0.50 + 0.06 * k
        if abs(y - Y_BARRE) > 0.075:
            p.append((NOIR, trou().tourne('x', math.pi / 2).place(x, y, ZM + T / 2)))
            p.append((NOIR, trou().tourne('x', -math.pi / 2).place(x, y, ZM - T / 2)))
    return p + crochet(x)


def semelle(lx, lz, h=0.013):
    """Semelle en gomme sous un tube : seul le chant se voit."""
    return c.balayage([(0, 0, 0), (0, h, 0)], c.section_arrondie(lx, lz, 0.008, 2), haut=(0, 0, 1), bouchons=False)


def chassis():
    p = []
    peint = lambda *q: p.extend((BLEU, a) for a in q)
    gomme = lambda *q: p.extend((GOMME, a) for a in q)
    vis = c.boulon(0.0085, 0.006)
    # traverse entre montants, platines boulonnées, goussets à plat contre la lisse
    peint(c.tube((-XM + T / 2 + 0.004, Y_POUTRE, ZM), (XM - T / 2 - 0.004, Y_POUTRE, ZM), T, T))
    for s in (-1, 1):
        x = s * (XM - T / 2 - 0.004)
        peint(c.bloc(0.058, 0.13, 0.008, 0.002, 0.006).tourne('y', math.pi / 2).place(x, Y_POUTRE, ZM))
        for dy in (-0.048, 0.048):
            p.append((ACIER, vis.tourne('z', s * math.pi / 2).place(x - s * 0.004, Y_POUTRE + dy, ZM)))
        gousset = c.plaque([(0, 0), (s * 0.12, 0), (s * 0.12, -0.012), (s * 0.012, -0.12), (0, -0.12)], 0.006, 0.0012).tourne('x', -math.pi / 2)
        peint(gousset.place(s * (T / 2 - 0.001), Y_POUTRE, ZM + T / 2 - 0.001))
        gomme(c.embout(T + 0.002, T + 0.002, 0.014).tourne('y', s * math.pi / 2).place(s * 0.235, 0.042, 0.622))
        gomme(semelle(0.05, 0.056).place(s * 0.19, 0, 0.622))
    # lisse sous le coussin, jambe et pied arrière
    peint(c.tube((0, Y_LISSE, ZM + T / 2 - 0.002), (0, Y_LISSE, 0.515), T, T))
    gomme(c.embout(T + 0.002, T + 0.002, 0.012).place(0, Y_LISSE, 0.515))
    peint(c.tube((0, Y_LISSE - 0.01, 0.440), (0, 0.055, 0.612), T, T, haut=(0, 0, 1)))
    peint(c.tube((-0.235, 0.042, 0.622), (0.235, 0.042, 0.622), T, T))
    for z in (-0.33, 0.05, 0.40):                         # équerres du coussin
        peint(c.bloc(0.235, 0.045, 0.007, 0.0015, 0.008).tourne('x', math.pi / 2).place(0, Y_COUSSIN - 0.0045, z))
        cale = Y_COUSSIN - 0.007 - (Y_LISSE + T / 2)
        peint(c.bloc(0.075, 0.045, cale, 0.002, 0.004).tourne('x', math.pi / 2).place(0, Y_LISSE + T / 2 + cale / 2, z))
    parent = c.objet('chassis', p, angle=50)
    droit = c.objet('montant_d', montant(), (XM, 0, ZM), parent, angle=50)
    c.jumeau(droit, 'montant_g', (-XM, 0, ZM), 0.0, parent)


def trou():
    """Trou de réglage bouché : pastille sombre au bord chanfreiné, axe y."""
    return c.tour([(0.0112, -0.0002), (0.0096, 0.0014), (0, 0.0010)], 8)


def crochet(x):
    """Crochet en J : tôle noire épaisse, garniture en gomme où repose la barre, platine vissée."""
    r, e = 0.0165, 0.007
    arc = [math.pi + math.pi * k / 6 for k in range(7)]
    dedans = [(r * math.cos(a), r * math.sin(a)) for a in arc]
    dehors = [((r + e) * math.cos(a), (r + e) * math.sin(a)) for a in arc]
    profil = [(-r - e, 0.045), (-r, 0.045), *dedans, (r, 0.020), (r + 0.004, 0.030), (r + e + 0.004, 0.030), (r + e, 0.016), *dehors[::-1]]
    garniture = [(-r, 0.040), (-r + 0.0025, 0.040), *[((r - 0.0025) * math.cos(a), (r - 0.0025) * math.sin(a)) for a in arc],
                 (r - 0.0025, 0.018), (r, 0.018), *dedans[::-1]]
    pose = lambda q: q.tourne('y', -math.pi / 2).place(x, Y_BARRE, Z_BARRE)
    platine = c.bloc(0.056, 0.13, 0.008, 0.002, 0.008).place(x, Y_BARRE - 0.005, ZM + T / 2 + 0.004)
    long = Z_BARRE - r - (ZM + T / 2)
    bride = c.bloc(0.050, 0.030, long, 0.002, 0.004).place(x, Y_BARRE + 0.012, ZM + T / 2 + long / 2)
    vis = c.boulon(0.008, 0.006).tourne('x', math.pi / 2)
    return [(NOIR, pose(c.plaque(profil, 0.046, 0.0012))), (GOMME, pose(c.plaque(garniture, 0.050, 0.0008))), (NOIR, platine), (NOIR, bride),
            *[(ACIER, vis.place(x, Y_BARRE - 0.005 + d, ZM + T / 2 + 0.008)) for d in (-0.05, 0.05)]]


def coussin():
    q = c.Coussin(l_COUSSIN, L_COUSSIN, flanc=0.047, coutures=(-0.215, 0.215))
    pose = lambda a: a.place(0, Y_COUSSIN, (-0.575 + 0.625) / 2)
    fil = c.assemble(*[q.points_couture(z) for z in q.coutures])
    c.objet('coussin', [(CUIR, pose(c.assemble(q.dessus(), q.passepoil(), q.flancs()))), (GOMME, pose(q.fond())), (FIL, pose(fil))],
            (0, Y_COUSSIN, 0.025), angle=70, pondere=False)


def barre():
    """Barre chromée de 1,90 m : prises moletées, repères lisses, bagues d'arrêt, manchons, embouts."""
    r, m = 0.0140, 0.0245
    prises = [(-0.560, -0.385), (-0.375, -0.170), (-0.060, 0.060), (0.170, 0.375), (0.385, 0.560)]
    morceaux, x = [], -0.63
    for a, b in prises:
        morceaux.append((CHROME, cylindre(a, b, r + 0.0003, 0.024)))
        morceaux.append((ACIER, cylindre(x, a, r - 0.0004, 0.2)))
        x = b
    morceaux.append((ACIER, cylindre(x, 0.63, r - 0.0004, 0.2)))
    bout = [(r - 0.001, 0.628), (0.0330, 0.628), (0.0355, 0.6305), (0.0355, 0.6545), (0.0330, 0.657), (m, 0.657),
            (m, 0.9445), (m - 0.0035, 0.948), (0.0165, 0.948), (0.0150, 0.9455), (0.0, 0.9455)]
    fut = c.tour(bout, 18)
    for s in (-1, 1):
        morceaux.append((ACIER, fut.tourne('z', -s * math.pi / 2)))
    pose = [(mat, p.place(0, Y_BARRE, Z_BARRE)) for mat, p in morceaux]
    axe = (0, Y_BARRE, Z_BARRE)
    parent = c.objet('barre', pose, axe, angle=50)
    droite = c.objet('disques_d', [(mat, p.place(*axe)) for mat, p in charge()], axe, parent, angle=50)
    c.jumeau(droite, 'disques_g', axe, math.pi, parent)


def cylindre(a, b, r, tuile):
    return c.balayage([(a, 0, 0), (b, 0, 0)], c.cercle(r, 16), bouchons=False, tour_entier=tuile)


def charge():
    """Côté droit : un grand disque, un moyen, un collier de serrage à levier orange."""
    grand, _ = c.disque(0.225, 0.034, segments=44, jante=72)
    moyen, bague = c.disque_plein(0.160, 0.028)
    x1, x2 = 0.657 + 0.018, 0.657 + 0.036 + 0.0155
    x3 = x2 + 0.030
    lettres = c.texte_plat('10 KG', 0.034).tourne('y', math.pi / 2).place(x2 + 0.0070, 0.093, 0)
    collier = c.tour([(0.0250, -0.012), (0.037, -0.012), (0.039, -0.010), (0.039, 0.010), (0.037, 0.012), (0.0250, 0.012)], 18).tourne('z', -math.pi / 2)
    levier = c.bloc(0.040, 0.009, 0.017, 0.002, 0.003).place(x3 + 0.010, 0.0420, 0)
    return [(FONTE, grand.place(x1)), (FONTE, moyen.place(x2)), (ACIER, bague.place(x2)), (NOIR, collier.place(x3)), (ORANGE, levier), (BLANC, lettres)]


def construit():
    for nom, teinte in ((BLEU, 0x1F468F), (NOIR, 0x1C1E21), (ORANGE, 0xFF6A13), (FIL, 0x6F7278), (BLANC, 0xE9EAEC), (GOMME, 0x1F2022)):
        c.matiere(nom, teinte)
    chassis()
    coussin()
    barre()


if __name__ == '__main__':
    c.scene_vide()
    construit()
    print('EXPORT', c.exporte('bench'))
