"""Banc incliné : dossier à 38 degrés, assise relevée, deux montants à crochets, barre courte chargée.

Avant vers -z : les montants et la barre sont côté -z, la tête du client aussi, comme le banc plat (banc.py). Emprise 1,30 × 1,40 m.
Nœud mobile : `barre` (origine dans son axe, y et z), avec ses disques. Emplacement vide : `place_client`.
"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun as c  # noqa: E402
import cardio_commun as k  # noqa: E402
from cardio_commun import ACIER, BLANC, CUIR, FIL, FONTE, NOIR, PLASTIQUE, Lot  # noqa: E402
from commun import math  # noqa: E402

CADRE, ORANGE, CHROME = 'metal-peint.gris', 'metal-peint.orange', 'chrome-molete'
XM, ZM, T, HAUT = 0.485, -0.520, 0.060, 1.330            # montants
Y_BARRE, Z_BARRE = 1.220, -0.458                         # barre sur ses crochets
PENTE, ANGLE_CUIR = math.radians(38), (0.470, 0.130)     # dossier ; angle du siège et du dossier, sur le cuir (y, z)
DOSSIER, ASSISE, LARGE = 0.860, 0.330, 0.290
EPAIS = 0.056                                            # du dessous du coussin au cuir
ANGLE = 50
EN_X = lambda p: p.tourne('z', -math.pi / 2)


def au_dossier(p):
    """Du repère du dossier (dessus y = 0, tête vers -z, z = 0 à l'angle) à celui de la machine."""
    return p.tourne('x', PENTE).place(0, *ANGLE_CUIR)


def a_l_assise(p):
    """Assise relevée de 8 degrés vers les genoux, qui empêche de glisser."""
    return p.tourne('x', -math.radians(8)).place(0, *ANGLE_CUIR)


def montant():
    """Montant droit : longeron, tube percé, gousset, crochet garni. Reflété à gauche."""
    lot = Lot(); x = XM
    lot.met(CADRE, c.tube((x, 0.045, -0.672), (x, 0.045, -0.150), T, 0.060, 0.010))
    for z, a in ((-0.672, math.pi), (-0.150, 0)): lot.met(PLASTIQUE, c.embout(T + 0.002, 0.062, 0.015, 0.010).tourne('y', a).place(x, 0.045, z))
    for z in (-0.615, -0.205): lot.met(PLASTIQUE, k.semelle(0.050, 0.056).place(x, 0, z))
    lot.met(CADRE, c.tube((x, 0.072, ZM), (x, HAUT, ZM), T, T, 0.010, (0, 0, 1), 3), c.cordon(T, T, 0.010).place(x, 0.075, ZM)).met(PLASTIQUE, c.embout(T + 0.002, T + 0.002, 0.012, 0.010).tourne('x', -math.pi / 2).place(x, HAUT, ZM))
    lot.met(CADRE, k.dans_zy(c.plaque([(0, 0), (0.130, 0), (0.130, 0.012), (0.012, 0.150), (0, 0.150)], 0.006, 0.0012)).place(x, 0.073, ZM + T / 2 - 0.001))
    for i in range(11):
        y = 0.440 + i * 0.075
        if abs(y - Y_BARRE) > 0.085: lot.met(NOIR, k.pastille(0.0085).tourne('x', math.pi / 2).place(x, y, ZM + T / 2))
    # crochet en J, garni, et sa platine vissée
    r, e, n = 0.0165, 0.007, 7; arc = [math.pi + math.pi * i / 6 for i in range(n)]; cercle = lambda q: [(q * math.cos(a), q * math.sin(a)) for a in arc]
    tole = [(-r - e, 0.050), (-r, 0.050), *cercle(r), (r, 0.014), (r + 0.004, 0.022), (r + e + 0.004, 0.022), (r + e, 0.010), *cercle(r + e)[::-1]]
    gomme = [(-r, 0.044), (-r + 0.0025, 0.044), *cercle(r - 0.0025), (r - 0.0025, 0.012), (r, 0.012), *cercle(r)[::-1]]
    pose = lambda p: k.dans_zy(p).place(x, Y_BARRE, Z_BARRE)
    lot.met(NOIR, pose(c.plaque(tole, 0.040, 0.0012)), c.bloc(0.052, 0.130, 0.008, 0.002, 0.008).place(x, Y_BARRE - 0.005, ZM + T / 2 + 0.004), c.bloc(0.040, 0.034, 0.016, 0.002, 0.004).place(x, Y_BARRE + 0.012, ZM + T / 2 + 0.012)).met(PLASTIQUE, pose(c.plaque(gomme, 0.044, 0.0008)))
    for d in (-0.050, 0.050): lot.met(ACIER, k.six_pans(0.0075, 0.006).tourne('x', math.pi / 2).place(x, Y_BARRE - 0.005 + d, ZM + T / 2 + 0.008))
    return lot


def chassis():
    """Traverse des montants, poutre centrale, pied, supports du dossier et de l'assise."""
    lot = Lot(); x = XM - T / 2 + 0.002; s38, c38 = math.sin(PENTE), math.cos(PENTE)
    lot.met(CADRE, c.tube((-x, 0.330, ZM), (x, 0.330, ZM), T, T, 0.010), c.tube((0, 0.330, ZM + T / 2 - 0.002), (0, 0.330, 0.330), T, T, 0.010)).met(PLASTIQUE, c.embout(T + 0.002, T + 0.002, 0.012, 0.010).place(0, 0.330, 0.330))
    for s in (-1, 1):
        lot.met(CADRE, c.plaque([(0, 0), (-s * 0.110, 0), (-s * 0.012, -0.110), (0, -0.110)][::-s], 0.006, 0.0012).place(s * x, 0.302, ZM))
        lot.met(ACIER, *(k.aligne(k.six_pans(0.0080, 0.006), (-s, 0, 0)).place(s * (x - 0.004), 0.330 + d, ZM + d) for d in (-0.016, 0.016)))
        lot.met(PLASTIQUE, c.embout(0.054, 0.054, 0.014, 0.010).tourne('y', s * math.pi / 2).place(s * 0.150, 0.043, 0.660), k.semelle(0.046, 0.050).place(s * 0.120, 0, 0.660))
    # jambe arrière et son pied, étroit : les pieds du client passent de chaque côté
    lot.met(CADRE, c.tube((0, 0.325, 0.270), (0, 0.055, 0.640), T, T, 0.010, (0, 0, 1)), c.tube((-0.150, 0.043, 0.660), (0.150, 0.043, 0.660), 0.052, 0.052, 0.010))
    # dossier : lisse sous le coussin, jambe de force percée, goupille orange
    a = lambda y, z: tuple(au_dossier(c.bloc(0.01, 0.01, 0.01, 0.001, 0.002).place(0, y, z)).v.mean(axis=0))
    lot.met(CADRE, c.tube(a(-EPAIS - 0.024, 0.010), a(-EPAIS - 0.024, -0.760), 0.050, 0.044, 0.008)).met(PLASTIQUE, au_dossier(c.embout(0.052, 0.046, 0.012, 0.008).tourne('y', math.pi).place(0, -EPAIS - 0.024, -0.760)))
    for z in (-0.130, -0.420, -0.700): lot.met(CADRE, au_dossier(c.bloc(0.220, 0.046, 0.007, 0.0015, 0.008).tourne('x', math.pi / 2).place(0, -EPAIS - 0.0035, z)))
    haut = a(-EPAIS - 0.046, -0.560); lot.met(CADRE, c.tube((0, 0.350, -0.400), haut, 0.038, 0.046, 0.007, (0, 0, 1)))
    for i in range(4):
        t = 0.22 + i * 0.18; q = [p + (h - p) * t for p, h in zip((0, 0.350, -0.400), haut)]; lot.met(NOIR, *(k.aligne(k.pastille(0.0075), (s, 0, 0)).place(s * 0.0190, q[1], q[2]) for s in (-1, 1)))
    q = [p + (h - p) * 0.40 for p, h in zip((0, 0.350, -0.400), haut)]; lot.met(ACIER, EN_X(c.tour([(0.007, 0), (0.007, 0.020)], 10, carreau_m=0)).place(0.018, q[1], q[2])).met(ORANGE, EN_X(k.etoile(0.022, 0.024)).place(0.036, q[1], q[2]))
    # assise : cale soudée et équerres
    lot.met(CADRE, k.boite(0.054, 0.060, 0.120).place(0, 0.385, 0.270))
    for z in (0.080, 0.250): lot.met(CADRE, a_l_assise(c.bloc(0.220, 0.044, 0.007, 0.0015, 0.008).tourne('x', math.pi / 2).place(0, -EPAIS - 0.0035, z)))
    return lot.met(BLANC, c.texte_plat('INCLINÉ', 0.030, 2).place(0, 0.330, ZM + 0.0304).place(-0.200, 0, 0))


def coussins():
    """Dossier et assise en simili cuir, coutures et passepoil."""
    lot = Lot()
    for long, centre, pose, coutures in ((DOSSIER, -DOSSIER / 2 - 0.012, au_dossier, (-0.150, 0.150)), (ASSISE, ASSISE / 2 + 0.010, a_l_assise, ())):
        q = k.Assise(LARGE, long, flanc=0.044, coutures=coutures); met = lambda p, d=pose, z=centre: d(p.place(0, -EPAIS, z))
        lot.met(CUIR, *(met(p) for p in (q.dessus(), q.passepoil(), q.flancs()))).met(PLASTIQUE, met(q.fond())).met(FIL, *(met(q.fil(z)) for z in q.coutures))
    return lot


def barre():
    """Barre courte de 1,28 m : prises moletées, bagues d'arrêt, un disque plein de chaque côté, collier orange."""
    r = 0.0140; lot = Lot(); fut = lambda a, b, q, m: c.balayage([(a, 0, 0), (b, 0, 0)], c.cercle(q, 16), bouchons=False, tour_entier=m)
    lot.met(ACIER, fut(-0.120, 0.120, r - 0.0004, 0.2)); disque, bague = c.disque_plein(0.170, 0.030, segments=36)
    for s in (-1, 1):
        lot.met(CHROME, fut(*sorted((s * 0.120, s * 0.455)), r + 0.0003, 0.024)).met(ACIER, fut(*sorted((s * 0.455, s * 0.530)), r - 0.0004, 0.2))
        bout = c.tour([(r - 0.001, 0.525), (0.032, 0.525), (0.034, 0.528), (0.034, 0.538), (0.032, 0.541), (0.0245, 0.541), (0.0245, 0.637), (0.021, 0.641), (0, 0.641)], 18); lot.met(ACIER, bout.tourne('z', -s * math.pi / 2))
        cote = Lot().met(FONTE, disque.place(0.5575)).met(ACIER, bague.place(0.5575)).met(NOIR, EN_X(c.tour([(0.025, -0.010), (0.036, -0.010), (0.038, -0.008), (0.038, 0.008), (0.036, 0.010), (0.025, 0.010)], 18)).place(0.588)).met(ORANGE, c.bloc(0.034, 0.009, 0.016, 0.002, 0.003).place(0.596, 0.041, 0)).met(BLANC, c.texte_plat('10 KG', 0.032).tourne('y', math.pi / 2).place(0.5790, 0.098, 0))
        lot.ajoute(cote if s > 0 else cote.bouge(lambda p: p.tourne('y', math.pi)))
    return lot


def construit():
    for nom, teinte in {**k.TEINTES, CADRE: 0x5B6470, ORANGE: 0xFF6A13}.items(): c.matiere(nom, teinte)
    parent = c.objet('chassis', chassis().p, angle=ANGLE); droit = c.objet('montant_d', montant().p, (0, 0, 0), parent, angle=ANGLE); k.reflet(droit, 'montant_g', parent)
    c.objet('coussins', coussins().p, (0, *ANGLE_CUIR), parent, angle=70, pondere=False)
    axe = (0, Y_BARRE, Z_BARRE); c.objet('barre_maille', [(m, p.place(*axe)) for m, p in barre().p], axe, k.pivot('barre', axe), angle=ANGLE)
    k.pivot('place_client', (0, 0, 0))


if __name__ == '__main__':
    c.scene_vide()
    construit()
    print('EXPORT', k.exporte('incline_bench'))
