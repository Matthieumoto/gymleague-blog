"""Rameur à air : volant dans sa cage, rail en acier brossé, siège sur galets, cale-pieds sanglés, poignée au bout de la chaîne.

Avant vers -z : le volant est devant, on s'assoit face à -z et on recule en poussant sur les jambes. Emprise 0,60 × 2,20 m, hauteur 1,09 m.
Nœuds mobiles : `siege` (origine à la hanche, glisse en z), `poignee` (origine sur l'axe des prises, y et z), `chaine` (pivot à la sortie :
rotation x vers la poignée, échelle y = longueur / extras.longueur), `volant` (tourne autour de x). Emplacement vide : `place_client`.
"""
import sys
from pathlib import Path

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun as c  # noqa: E402
import cardio_commun as k  # noqa: E402
from cardio_commun import ACIER, BLANC, CUIR, ECRAN, MOUSSE, NOIR, PLASTIQUE, Lot  # noqa: E402
from commun import math  # noqa: E402

CADRE, ORANGE = 'metal-peint.gris', 'metal-peint.orange'
MOYEU, R_CAGE, X_CAGE = (0.0, 0.365, -0.800), 0.268, 0.092          # volant et sa cage
Y_RAIL, H_RAIL, L_RAIL, Z_RAIL = 0.293, 0.060, 0.052, (-0.500, 1.030)
SIEGE, Z_SIEGE = 0.400, 0.140                                       # dessus du siège, hanche au départ
SORTIE, REPOS, ETRIER = (0.0, 0.660, -0.722), (0.0, 0.735, -0.652), 0.046
CALE, PENTE = (0.186, -0.300), math.radians(42)                     # un point de la semelle (y, z), pente du cale-pied
ANGLE = 50
EN_X = lambda p: p.tourne('z', -math.pi / 2)                        # axe y -> axe x
VERS_CLIENT = lambda p: p.tourne('x', math.pi / 2)                  # axe y -> +z


def anneau(r, x, tube, n=36, cotes=6):
    """Cercle de fil d'acier autour de l'axe du volant."""
    a = np.linspace(0, 2 * math.pi, n + 1); chemin = np.column_stack([np.full(n + 1, x), MOYEU[1] + r * np.sin(a), MOYEU[2] + r * np.cos(a)])
    return c.balayage(chemin, c.cercle(tube, cotes), (1, 0, 0), bouchons=False)


def cage():
    """Bandeau moulé et deux grilles rondes ; le volant se voit au travers."""
    lot = Lot(); e, r = X_CAGE, R_CAGE
    bande = c.tour([(r - 0.012, -e), (r, -e + 0.004), (r, e - 0.004), (r - 0.012, e), (r - 0.012, -e)], 32, carreau_m=0.1)
    lot.met(PLASTIQUE, EN_X(bande).place(*MOYEU))
    for s in (-1, 1):
        lot.met(NOIR, *(anneau(q, s * (e + 0.002), 0.0034, 24, 4) for q in (0.095, 0.150, 0.205)))
        for i in range(12):
            a = i * 2 * math.pi / 12; d = np.array([0, math.sin(a), math.cos(a)]); o = np.array(MOYEU) + (s * (e + 0.005), 0, 0)
            lot.met(NOIR, c.balayage([o + d * 0.050, o + d * (r - 0.014)], c.cercle(0.0034, 4), (1, 0, 0), bouchons=False))
        lot.met(CADRE, EN_X(c.tour([(0, 0), (0.058, 0), (0.058, 0.007), (0.052, 0.011), (0, 0.011)], 22, carreau_m=0)).tourne('y', 0 if s > 0 else math.pi).place(s * (e + 0.002), MOYEU[1], MOYEU[2]))
        lot.met(ACIER, k.aligne(k.six_pans(0.012, 0.009), (s, 0, 0)).place(s * (e + 0.013), MOYEU[1], MOYEU[2]))
    return lot


def volant():
    """Roue à pales, moyeu et jante, autour de x."""
    lot = Lot().met(ACIER, EN_X(c.tour([(0, -0.070), (0.034, -0.070), (0.034, 0.070), (0, 0.070)], 18, carreau_m=0)))
    lot.met(PLASTIQUE, EN_X(c.tour([(0.034, -0.004), (0.245, -0.004), (0.245, 0.004), (0.034, 0.004)], 32, carreau_m=0)))
    pale = k.boite(0.132, 0.181, 0.004).place(0, 0.1455, 0)
    for i in range(10): lot.met(ORANGE if i % 5 == 0 else CADRE, pale.tourne('x', i * math.pi / 5))
    return lot


def chassis():
    lot = Lot(); z0, z1 = Z_RAIL
    # rail brossé, filets noirs, butée arrière
    lot.met(ACIER, c.tube((0, Y_RAIL, z0), (0, Y_RAIL, z1), L_RAIL, H_RAIL, 0.007))
    for s in (-1, 1): lot.met(NOIR, k.boite(0.002, 0.012, z1 - z0 - 0.10).place(s * L_RAIL / 2, Y_RAIL + 0.004, (z0 + z1) / 2))
    lot.met(PLASTIQUE, c.embout(L_RAIL + 0.004, H_RAIL + 0.004, 0.018, 0.009).place(0, Y_RAIL, z1), k.boite(0.034, 0.024, 0.026).place(0, Y_RAIL + H_RAIL / 2 + 0.010, 0.900))
    # pied arrière : jambe et traverse
    lot.met(CADRE, c.tube((0, Y_RAIL - 0.020, 0.985), (0, 0.060, 1.062), 0.050, 0.050, 0.009, (0, 0, 1)), c.tube((-0.282, 0.044, 1.070), (0.282, 0.044, 1.070), 0.056, 0.054, 0.010))
    # avant : traverse au sol, deux flasques qui portent le moyeu et le rail
    lot.met(CADRE, c.tube((-0.282, 0.044, -1.070), (0.282, 0.044, -1.070), 0.056, 0.054, 0.010))
    for s in (-1, 1):
        x = s * (X_CAGE + 0.030)
        lot.met(CADRE, k.profile([(x, 0.052, -1.062), (x, MOYEU[1], MOYEU[2] - 0.020), (x, Y_RAIL, -0.500), (x, Y_RAIL, -0.440)], 0.022, 0.046, 0.007, 0.050, 2, (0, 0, 1)))
        lot.met(PLASTIQUE, c.embout(0.024, 0.048, 0.010, 0.007).place(x, Y_RAIL, -0.440))
        for z in (-1.070, 1.070): lot.met(PLASTIQUE, c.embout(0.058, 0.056, 0.016, 0.011).tourne('y', s * math.pi / 2).place(s * 0.282, 0.044, z), k.semelle(0.060, 0.050).place(s * 0.245, 0, z))
        for z in (-0.485, -0.460): lot.met(ACIER, k.aligne(k.six_pans(0.0070, 0.006), (s, 0, 0)).place(x + s * 0.011, Y_RAIL, z))
    lot.met(CADRE, c.tube((-X_CAGE - 0.024, Y_RAIL, -0.473), (X_CAGE + 0.024, Y_RAIL, -0.473), 0.044, 0.044, 0.006))
    return lot.ajoute(tete()).ajoute(console())


def tete():
    """Carter de la chaîne au-dessus de la cage, et berceau où se range la poignée."""
    lot = Lot(); y, z = SORTIE[1], SORTIE[2]
    profil = k.contour([(z - 0.085, 0.600, 0.010), (z - 0.075, y + 0.006, 0.026), (z - 0.004, y + 0.012, 0.012), (z + 0.052, y - 0.016, 0.018), (z + 0.066, 0.575, 0.010)], math.radians(24))
    lot.met(PLASTIQUE, k.capot(profil, 0.110, 0.014, 2)).met(NOIR, k.plot(0.036, 0.020, 0.004, 0.006).tourne('x', -math.pi / 2).place(0, y + 0.0095, z + 0.004))
    for s in (-1, 1):                                     # berceau : deux doigts gainés, ouverts vers le rameur
        x = s * 0.044; lot.met(NOIR, k.tuyau([(x, y - 0.020, z + 0.030), (x, y + 0.050, REPOS[2] - 0.0215), (x, REPOS[1] - 0.0190, REPOS[2] - 0.002), (x, REPOS[1] - 0.0190, REPOS[2] + 0.016)], 0.0052, [0.02, 0.008], 8, True, 0))
    return lot


def console():
    """Compteur sur son bras : cadre moulé et vitre sombre, sans chiffre figé."""
    lot = Lot(); lot.met(CADRE, k.tuyau([(0, 0.560, -0.900), (0, 0.800, -0.960), (0, 0.985, -0.905)], 0.0150, 0.10, 12, False, 0))
    face = lambda p: p.tourne('x', -math.radians(16)).place(0, 1.010, -0.880)
    lot.met(PLASTIQUE, face(c.bloc(0.190, 0.130, 0.032, 0.006, 0.016)))
    lot.met(ECRAN, face(k.plot(0.160, 0.078, 0.003, 0.006).place(0, 0.016, 0.0155)))
    lot.met(BLANC, face(c.texte_plat('RAMEUR', 0.012, 1).place(0, 0.0435, 0.0190)))
    for i in range(3): lot.met(ORANGE if i == 1 else NOIR, face(k.plot(0.036, 0.016, 0.0035, 0.005).place((i - 1) * 0.050, -0.043, 0.0155)))
    return lot


def cale(x):
    """Cale-pied à droite : plateau strié, talonnière et sangle, sur sa traverse. Repère du plateau : dessus y = 0, pointe vers -z."""
    pose = lambda p: p.tourne('x', PENTE).place(x, CALE[0], CALE[1]); lot = Lot(); plat = Lot()
    plat.met(PLASTIQUE, c.bloc(0.112, 0.300, 0.014, 0.003, 0.018).tourne('x', math.pi / 2).place(0, -0.0075, -0.045))
    for i in range(7): plat.met(NOIR, k.boite(0.088, 0.003, 0.007).place(0, 0.0005, -0.165 + i * 0.030))
    plat.met(PLASTIQUE, c.balayage([(-0.050, 0.012, 0.070), (-0.034, 0.014, 0.098), (0.034, 0.014, 0.098), (0.050, 0.012, 0.070)], c.section_arrondie(0.006, 0.040, 0.002, 1), (0, 1, 0)))
    sangle = [(-0.057, -0.010, -0.085), (-0.054, 0.052, -0.085), (-0.030, 0.082, -0.082), (0.030, 0.082, -0.082), (0.054, 0.052, -0.085), (0.057, -0.010, -0.085)]
    plat.met(NOIR, c.balayage(k.cintre(sangle, 0.026), c.section_arrondie(0.004, 0.034, 0.0015, 1), (0, 0, 1))).met(ORANGE, c.bloc(0.030, 0.012, 0.040, 0.002, 0.003).place(0, 0.086, -0.082))
    return lot.ajoute(plat.bouge(pose))


def cales():
    """Traverse sous le rail et les deux cale-pieds, écartés du rail."""
    y, z = CALE[0] + 0.012, CALE[1] - 0.060
    return Lot().met(CADRE, c.tube((-0.135, y, z), (0.135, y, z), 0.030, 0.026, 0.006), k.boite(0.060, 0.050, 0.060).place(0, y + 0.034, z)).ajoute(cale(0.100)).ajoute(cale(-0.100))


def siege():
    """Assise creusée, chariot et galets. Origine : la hanche (z), au niveau du sol."""
    lot = Lot(); q = k.Assise(0.300, 0.250, flanc=0.034, coutures=()); pose = lambda p: p.place(0, SIEGE - 0.0440, 0.020)
    lot.met(CUIR, *(pose(p) for p in (q.dessus(), q.passepoil(), q.flancs()))).met(PLASTIQUE, pose(q.fond()))
    haut = Y_RAIL + H_RAIL / 2
    lot.met(CADRE, c.bloc(0.110, 0.180, 0.010, 0.002, 0.010).tourne('x', math.pi / 2).place(0, SIEGE - 0.0500, 0.020))
    for s in (-1, 1):
        lot.met(CADRE, k.boite(0.005, 0.064, 0.150).place(s * 0.044, haut - 0.004, 0.020))
        for z in (-0.036, 0.076):
            bande, moyeu = k.roulette(0.0135, 0.012); lot.met(NOIR, bande.place(s * 0.0345, haut + 0.0130, z)).met(ACIER, moyeu.place(s * 0.0345, haut + 0.0130, z))
            lot.met(ACIER, k.aligne(k.six_pans(0.0060, 0.005), (s, 0, 0)).place(s * 0.0465, haut + 0.0130, z))
    return lot


def bout_plein(s, x, r):
    """Embout fermé d'une prise, vers l'extérieur du côté s."""
    return c.tour([(r - 0.003, 0), (r, 0.003), (r, 0.006), (r - 0.004, 0.010), (0, 0.011)], 14, carreau_m=0).tourne('z', -s * math.pi / 2).place(s * x)


def poignee():
    """Barre légèrement cintrée, prises en mousse, attache. Repère local : axe des prises à l'origine, chaîne vers +y."""
    lot = Lot().met(ACIER, k.manchon((-0.085, 0, 0), (0.085, 0, 0), 0.0120, 14, 0.1))
    for s in (-1, 1): lot.met(MOUSSE, k.manchon((s * 0.082, 0, 0), (s * 0.248, 0, 0), 0.0160, 14, 0.125, 0.003)).met(PLASTIQUE, bout_plein(s, 0.246, 0.0185))
    lot.met(PLASTIQUE, c.bloc(0.052, 0.034, 0.032, 0.004, 0.008).place(0, 0.004, 0)).met(ACIER, c.tour([(0.008, 0.018), (0.008, 0.032), (0.0050, 0.036), (0.0050, 0.050), (0, 0.052)], 10, carreau_m=0))
    return lot


def construit():
    for nom, teinte in {**k.TEINTES, CADRE: 0x5B6470, ORANGE: 0xFF6A13}.items(): c.matiere(nom, teinte)
    parent = c.objet('chassis', chassis().p, angle=ANGLE); c.objet('cage', cage().p, MOYEU, parent, angle=ANGLE); c.objet('cale_pieds', cales().p, (0, CALE[0], CALE[1]), parent, angle=ANGLE)
    c.objet('volant_maille', [(m, p.place(*MOYEU)) for m, p in volant().p], MOYEU, k.pivot('volant', MOYEU), angle=ANGLE)
    origine = (0, 0, Z_SIEGE); c.objet('siege_maille', [(m, p.place(*origine)) for m, p in siege().p], origine, k.pivot('siege', origine), angle=60)
    ecart = np.array(REPOS) - SORTIE; loin = float(np.linalg.norm(ecart)); tourne = math.atan2(-ecart[2], -ecart[1])
    chaine = k.pivot('chaine', SORTIE); chaine['longueur'] = round(loin - ETRIER, 4); chaine['etrier'] = ETRIER
    c.objet('chaine_maille', [(ACIER, c.balayage([SORTIE, (0, SORTIE[1] - loin + ETRIER, SORTIE[2])], c.section_arrondie(0.0075, 0.0050, 0.0015, 1), (0, 0, 1), bouchons=False))], SORTIE, chaine)
    prise = k.pivot('poignee', REPOS); c.objet('poignee_maille', [(m, p.place(*REPOS)) for m, p in poignee().p], REPOS, prise, angle=ANGLE)
    for o in (chaine, prise): o.rotation_quaternion = (math.cos(tourne / 2), math.sin(tourne / 2), 0, 0)               # au repos comme en jeu : la chaîne va droit à la poignée
    k.pivot('place_client', (0, 0, 0))


if __name__ == '__main__':
    c.scene_vide()
    construit()
    print('EXPORT', k.exporte('rower'))
