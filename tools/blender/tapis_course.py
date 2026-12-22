"""Tapis de course de salle : châssis acier, bande sur rouleaux, capot moteur, montants, mains courantes, console.

Avant vers -z : moteur et console côté -z, on court face à -z. Emprise 0,92 × 2,09 m, dessus de bande à 0,28 m.
Nœuds : `bande` (matière à part, UV0 qui suit le défilement), `rouleau` (axe x), `ecran` (matière à part, UV0 de 0 à 1),
`bouton_arret` (s'enfonce), emplacements vides `place_client`, `main_g`, `main_d`. Les côtés _g et _d partagent leur maillage.
"""
import sys
from pathlib import Path

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun as c  # noqa: E402
import cardio_commun as k  # noqa: E402
from cardio_commun import ACIER, BLANC, ECRAN, MOUSSE, NOIR, PLASTIQUE, ROUGE, Lot  # noqa: E402
from commun import math  # noqa: E402

CADRE, VERT, BANDE = 'metal-peint.anthracite', 'metal-peint.vert', 'caoutchouc.bande'
FOND = 1.045                                              # moitié de la profondeur
Y_BANDE, L_BANDE = 0.28, 0.51                             # dessus et largeur de la bande
R_ROULEAU, Z_ARRIERE, Z_AVANT = 0.043, 0.968, -0.70
X_RAIL, X_BORD = 0.262, 0.392                             # repose-pied : bord intérieur, bord extérieur
X_MONTANT, X_MAIN, Y_MAIN, Z_MAIN = 0.428, 0.398, 1.075, -0.655
CONSOLE, PENTE = (0, 1.345, -0.705), math.radians(32)     # centre et inclinaison de la console
FACE = 0.029                                              # face avant de la console, devant son centre
ANGLE = 50                                                # au-delà, une arête reste vive


# --- Bande et rouleau ---------------------------------------------------------------------------------------------

def bande():
    """Boucle complète, longueur ramenée à un nombre entier de carreaux : aucun raccord au défilement. La gomme mouchetée rend le
    mouvement visible ; le joint du carreau, en travers, fait la jonction de la bande (u reste loin des joints en long)."""
    yc = Y_BANDE - R_ROULEAU
    demi_tour = [(yc + R_ROULEAU * math.sin(a), R_ROULEAU * math.cos(a)) for a in np.linspace(math.pi / 2, -math.pi / 2, 13)]
    ligne = [(Y_BANDE, z) for z in np.linspace(Z_AVANT, Z_ARRIERE, 5)[:-1]]
    ligne += [(y, Z_ARRIERE + z) for y, z in demi_tour]
    ligne += [(yc - R_ROULEAU, z) for z in np.linspace(Z_ARRIERE, Z_AVANT, 3)[1:]]
    ligne += [(yc - (y - yc), Z_AVANT - z) for y, z in demi_tour[2::2]]
    p = np.array(ligne)
    carreau, long = c.carreau(BANDE), c.cumul(p)
    long = long / long[-1] * round(long[-1] / carreau) * carreau
    t = np.gradient(p, axis=0)
    dehors = np.stack([t[:, 1], -t[:, 0]], 1) / np.linalg.norm(t, axis=1)[:, None]    # (y, z) vers l'extérieur de la boucle
    demi, ep = L_BANDE / 2, 0.0025
    coupe = [(-demi, -ep), (-demi, 0), (demi, 0), (demi, -ep)]
    pts = np.array([[(x, y + n[0] * e, z + n[1] * e) for x, e in coupe] for (y, z), n in zip(p, dehors)])
    piece = c.nappe(pts, np.tile(0.245 + c.cumul(coupe), (len(p), 1)), np.tile(long[:, None], (1, 4)))
    f = next(f for f in piece.f if piece.v[list(f)][:, 1].min() > Y_BANDE - 1e-6)
    haut = np.cross(piece.v[f[1]] - piece.v[f[0]], piece.v[f[2]] - piece.v[f[0]])[1] > 0
    return piece if haut else piece.retourne()


def rouleau():
    r = R_ROULEAU - 0.003
    return c.tour([(0, -0.262), (r - 0.001, -0.262), (r, -0.260), (r, 0.260), (r - 0.001, 0.262), (0, 0.262)], 20).tourne('z', -math.pi / 2).place(0, Y_BANDE - R_ROULEAU, Z_ARRIERE)


# --- Côté droit (x > 0), reflété à gauche ---------------------------------------------------------------------------

def repose_pieds():
    """Profilé en aluminium et marche en gomme striée."""
    stries = []
    for i in range(7):
        x = X_RAIL + 0.012 + i * 0.0125
        stries += [(x, 0.2935), (x + 0.0025, 0.2965), (x + 0.0065, 0.2965), (x + 0.009, 0.2935)]
    marche = [(X_RAIL, 0.262), (X_RAIL, 0.2915), (X_RAIL + 0.002, 0.2935), *stries, (0.364, 0.2935), (0.364, 0.262)]
    alu = k.contour([(0.3635, 0.262, 0), (0.3635, 0.2955, 0.0015), (0.381, 0.2955, 0.012), (X_BORD, 0.272, 0.014), (X_BORD, 0.196, 0.004),
                     (0.386, 0.196, 0), (0.386, 0.258, 0)])
    pousse = lambda s: c.balayage([(0, 0, -0.698), (0, 0, 0.962)], list(s)[::-1], bouchons=False)      # contour dans le sens direct
    lot = Lot().met(PLASTIQUE, pousse(marche)).met(ACIER, pousse(alu))
    for z in (-0.28, 0.17, 0.62):                          # vis de maintien du profilé
        lot.met(NOIR, c.boulon(0.006, 0.0022, 6).tourne('z', -math.pi / 2).place(X_BORD, 0.232, z))
    return lot


def longeron():
    lot, x = Lot(), 0.352
    lot.met(CADRE, c.tube((x, 0.180, -0.93), (x, 0.180, 0.97), 0.05, 0.11))
    patin, tige = k.verin(0.027, 0.13)
    lot.met(PLASTIQUE, patin.place(x, 0, 0.905)).met(ACIER, tige.place(x, 0, 0.905))
    pneu, moyeu = k.roulette(0.040, 0.034)
    lot.met(PLASTIQUE, pneu.place(x, 0.040, -0.80)).met(ACIER, moyeu.place(x, 0.040, -0.80))
    chape = k.contour([(-0.028, 0.0, 0), (0.028, 0.0, 0), (0.018, -0.105, 0.014), (-0.018, -0.105, 0.014)], math.radians(45))
    for dx in (-0.0215, 0.0215):
        lot.met(CADRE, c.plaque(chape, 0.005, 0.0012).tourne('y', math.pi / 2).place(x + dx, 0.128, -0.80))
    lot.met(ACIER, c.boulon(0.010, 0.006).tourne('z', -math.pi / 2).place(0.376, 0.040, -0.80))
    embout = k.contour([(0.940, 0.112, 0.004), (1.020, 0.112, 0.022), (FOND, 0.150, 0.030), (FOND, 0.262, 0.045), (0.985, 0.3005, 0.030), (0.940, 0.3005, 0.003)])
    lot.met(PLASTIQUE, k.capot(embout, 0.136, 0.009, 2).place(0.3275))
    return lot.met(ACIER, k.six_pans(0.0085, 0.007).tourne('x', math.pi / 2).place(0.318, 0.205, FOND - 0.0006))


def _axe_console(y, z):
    """Point du repère de la console (y le long de la face, z vers le client) dans le repère de la machine."""
    return np.array([0, CONSOLE[1] + y * math.cos(PENTE) + z * math.sin(PENTE), CONSOLE[2] - y * math.sin(PENTE) + z * math.cos(PENTE)])


def montant():
    lot, x = Lot(), X_MONTANT
    plie, haut = _axe_console(-0.175, -0.050), _axe_console(0.03, -0.050)
    lot.met(CADRE, k.profile([(x, 0.115, -0.815), (x, *plie[1:]), (x, *haut[1:])], 0.046, 0.086, 0.016, 0.10, 3, dessus=(0, 0, 1), bouts=True))
    gaine = [(0.112, 0.064, 0.150), (0.180, 0.064, 0.142), (0.250, 0.056, 0.112), (0.300, 0.052, 0.094), (0.306, 0.047, 0.088)]
    pente = (plie[2] + 0.815) / (plie[1] - 0.115)
    chemin, coupes = [(x, y, -0.815 + (y - 0.115) * pente) for y, _, _ in gaine], [c.section_arrondie(l, h, 0.020, 3) for _, l, h in gaine]
    lot.met(PLASTIQUE, c.balayage(chemin, coupes, (0, 0, 1)))
    lot.met(CADRE, c.bloc(0.130, 0.090, 0.012, 0.002, 0.010).tourne('y', math.pi / 2).place(0.388, 0.180, -0.665))
    for dz in (-0.045, 0.045):
        lot.met(ACIER, k.six_pans(0.009, 0.007).tourne('z', -math.pi / 2).place(0.394, 0.180, -0.665 + dz))
    return lot


def poignee():
    """Gaine de mousse, bouchon, bride contre le montant, capteurs de pouls sous la console."""
    x, y, z, r = X_MAIN, Y_MAIN, Z_MAIN, 0.0165
    lot = Lot().met(MOUSSE, k.mousse_sur([(x, 0.9862, -0.0335), (x, 1.012, -0.110), (x, 1.0717, -0.420)], r + 0.0050, 0.10, 12))
    fin = np.array([0, -0.027, 0.080]) / math.hypot(0.027, 0.080)
    lot.met(PLASTIQUE, k.aligne(k.embout_rond(r + 0.0052, 0.012), fin).place(x, 0.985, -0.030))
    bride = k.contour([(-0.700, y - 0.028, 0.012), (-0.610, y - 0.028, 0.012), (-0.610, y + 0.028, 0.012), (-0.700, y + 0.028, 0.012)], math.radians(45))
    lot.met(PLASTIQUE, k.capot(bride, 0.030, 0.004, 1).place(0.397))
    for a, b in ((0.075, 0.150), (0.158, 0.233)):
        lot.met(ACIER, k.manchon((a, y, z), (b, y, z), r + 0.0022, 12, 0.2, 0.002))
    lot.met(PLASTIQUE, k.manchon((0.2325, y, z), (0.262, y, z), r + 0.0045, 12))
    tasse = [(0.0360, 1.085), (0.0430, 1.090), (0.0480, 1.198), (0.0465, 1.204), (0.0435, 1.203), (0.0385, 1.100), (0, 1.100)]
    lot.met(PLASTIQUE, k._dehors(c.tour([(0, 1.085), *tasse[:4]], 18, carreau_m=0), (0, 1.14, 0)).place(0.292, 0, -0.585))
    lot.met(NOIR, k._dehors(c.tour(tasse[3:], 18, carreau_m=0), (0, 1.16, 0)).retourne().place(0.292, 0, -0.585))
    return lot.met(PLASTIQUE, c.bloc(0.105, 0.075, 0.075, 0.006, 0.010).place(0.300, 1.165, -0.650))


# --- Milieu -------------------------------------------------------------------------------------------------------

def capot_moteur():
    """Capot moulé : nez arrondi, dos en pente vers la bande, insert peint bordé d'acier, ouïes d'aération, plinthe, prise."""
    lot = Lot()
    dessus = [(-1.030, 0.250, 0.10), (-0.945, 0.402, 0.13), (-0.735, 0.388, 0.09), (-0.606, 0.312, 0.012)]
    profil = k.contour([(-1.020, 0.118, 0.012), *dessus, (-0.606, 0.292, 0.002), (-0.700, 0.292, 0), (-0.700, 0.118, 0.004)], math.radians(20))
    lot.met(PLASTIQUE, k.capot(profil, 0.800, 0.045, 4, centre=(-0.80, 0.20)))
    plinthe = k.contour([(-FOND, 0.070, 0.008), (-FOND, 0.112, 0.016), (-1.018, 0.124, 0.004), (-0.690, 0.124, 0.002), (-0.690, 0.070, 0.004)])
    lot.met(CADRE, k.capot(plinthe, 0.804, 0.012, 2))
    haut = k.cintre([(-1.030, 0.190), *[(z, y) for z, y, _ in dessus]], [r for *_, r in dessus[:-1]], math.radians(16))[1:]
    lot.met(CADRE, k.ruban(haut, -0.225, 0.225, 0.0010)).met(ACIER, k.ruban(haut, -0.231, -0.225, 0.0014), k.ruban(haut, 0.225, 0.231, 0.0014))
    for z in -0.905 + np.arange(6) * 0.026:                # ouïes couchées sur la courbe du capot
        y, pente = np.interp(z, haut[:, 0], haut[:, 1]), np.interp([z - 0.01, z + 0.01], haut[:, 0], haut[:, 1])
        ouie = k.plot(0.26, 0.012, 0.0050, 0.003, 0.0015).tourne('x', -math.pi / 2 + math.atan2(pente[0] - pente[1], 0.02))
        lot.met(NOIR, ouie.place(0, y - 0.0012, z))
    prise = k.plot(0.050, 0.030, 0.006).tourne('y', math.pi).place(0.29, 0.170, -1.0215)
    lot.met(NOIR, prise).met(ROUGE, k.plot(0.018, 0.013, 0.004, 0.002).tourne('y', math.pi).place(0.30, 0.170, -1.0270))
    return lot.met(NOIR, k.tuyau([(0.278, 0.166, -1.024), (0.272, 0.120, -1.041), (0.250, 0.018, -1.036), (0.10, 0.006, -1.036)], 0.0040, 0.03, 6, carreau_m=0))


def plateau():
    """Traverses, planche sous la bande, traverse arrière, tube continu des mains courantes."""
    lot = Lot()
    for z in (-0.45, 0.20, 0.86):
        lot.met(CADRE, c.tube((-0.33, 0.150, z), (0.33, 0.150, z), 0.045, 0.035))
    lot.met(NOIR, c.bloc(0.52, 0.020, 1.52, 0.002).place(0, 0.262, 0.17))
    bas = k.contour([(0.955, 0.120, 0.004), (1.022, 0.120, 0.012), (1.030, 0.176, 0.010), (0.990, 0.184, 0.004), (0.955, 0.150, 0.004)])
    lot.met(PLASTIQUE, k.capot(bas, 0.522, 0.003, 1))
    cote = [(0.985, -0.030), (1.012, -0.110), (Y_MAIN, -0.440), (Y_MAIN, Z_MAIN)]
    chemin = [(-X_MAIN, *p) for p in cote] + [(X_MAIN, *p) for p in cote[::-1]]
    lot.met(ACIER, k.tuyau(chemin, 0.0165, [0.10, 0.30, 0.075, 0.075, 0.30, 0.10], 12))
    return lot.met(PLASTIQUE, k.manchon((-0.0755, Y_MAIN, Z_MAIN), (0.0755, Y_MAIN, Z_MAIN), 0.021, 12))


def tablette():
    """Tablette sous la console, clé de sécurité et son cordon. Renvoie (pièces fixes, bouton d'arrêt, axe du bouton, normale)."""
    lot = Lot()
    corps = k.contour([(-0.700, 1.128, 0.010), (-0.540, 1.142, 0.014), (-0.522, 1.186, 0.012), (-0.580, 1.200, 0.02), (-0.640, 1.226, 0.01), (-0.700, 1.226, 0.01)])
    lot.met(PLASTIQUE, k.capot(corps, 0.470, 0.010, 2))
    normale = np.array([0, math.cos(0.24), math.sin(0.24)])
    socle, pose = np.array([0, 1.1915, -0.5520]), lambda q: k.aligne(q, normale)
    lot.met(NOIR, pose(c.tour([(0.034, -0.012), (0.034, 0.002), (0.0325, 0.004), (0, 0.005)], 22, carreau_m=0)).place(*socle))
    cle = socle + np.array([0.085, 0, 0])
    lot.met(ROUGE, pose(c.bloc(0.026, 0.012, 0.018, 0.003, 0.004)).place(*(cle + normale * 0.007)))
    boucle = [(0.004, 0.012, 0.045), (0.012, -0.10, 0.052), (0.050, -0.165, 0.030), (0.085, -0.10, 0.008), (0.098, -0.028, -0.004)]
    fil = [cle + normale * 0.010, *[cle + p for p in np.array(boucle)]]
    lot.met(ROUGE, k.tuyau(fil, 0.0016, 0.04, 4, carreau_m=0))
    tete = c.tour([(0.012, 0.003), (0.012, 0.009), (0.0235, 0.011), (0.0255, 0.0135), (0.0245, 0.018), (0.016, 0.0225), (0, 0.0240)], 22, carreau_m=0)
    return lot, pose(tete).place(*socle), socle + normale * 0.005


def haut_parleur(s):
    lot, x, y = Lot(), s * 0.348, 0.075
    lot.met(PLASTIQUE, c.tour([(0.047, 0), (0.0460, 0.0040), (0.0415, 0.0040), (0.0405, 0)], 22, carreau_m=0).tourne('x', math.pi / 2).place(x, y, FACE))
    lot.met(NOIR, c.tour([(0.041, 0.0006), (0, 0.0006)], 16, carreau_m=0).tourne('x', math.pi / 2).place(x, y, FACE))
    for i in range(-2, 3):
        lot.met(PLASTIQUE, k.plot(2 * math.sqrt(0.040 ** 2 - (i * 0.0135) ** 2), 0.0045, 0.0032, 0.0012, 0.0008).place(x, y + i * 0.0135, FACE))
    return lot


def console():
    """Boîtier incliné : cadre noir, touches, haut-parleurs, dos nervuré. Repère de la console, face vers +z."""
    lot = Lot()
    lot.met(PLASTIQUE, c.bloc(0.892, 0.292, 2 * FACE, 0.014, 0.060, n=4, crans=2))
    lot.met(PLASTIQUE, c.bloc(0.560, 0.210, 0.060, 0.018, 0.045, n=3, crans=2).place(0, 0.010, -FACE - 0.018))
    for i in range(5):
        lot.met(NOIR, k.plot(0.30, 0.008, 0.003, 0.003).tourne('y', math.pi).place(0, 0.052 - i * 0.021, -FACE - 0.048))
    lot.met(NOIR, k.plot(0.500, 0.190, 0.005, 0.016, 0.002, 3).place(0, 0.036, FACE))
    lot.met(PLASTIQUE, c.bloc(0.440, 0.012, 0.030, 0.003, 0.005).place(0, -0.066, FACE + 0.010))     # rebord porte-tablette
    for s, valeurs in ((-1, (0, 2, 4, 6, 8, 10)), (1, (4, 6, 8, 10, 12, 14))):
        lot.ajoute(haut_parleur(s))
        for i, v in enumerate(valeurs):                    # raccourcis de pente à gauche, de vitesse à droite
            x, y = s * 0.349 + (0.022 if i % 2 else -0.022), 0.004 - (i // 2) * 0.030
            lot.met(NOIR, k.plot(0.036, 0.021).place(x, y, FACE)).met(BLANC, c.texte_plat(str(v), 0.013, 2).place(x, y - 0.0005, FACE + 0.0044))
        for j, signe in enumerate('+-'):
            x = s * 0.150 + (j - 0.5) * 0.050
            lot.met(NOIR, k.plot(0.040, 0.028, coin=0.007, n=2).place(x, -0.106, FACE)).met(BLANC, c.texte_plat(signe, 0.022, 1).place(x, -0.105, FACE + 0.0044))
    triangle = c.Piece([(-0.006, -0.008, 0), (0.009, 0, 0), (-0.006, 0.008, 0)], [(0, 1, 2)], [np.array([(-0.006, -0.008), (0.009, 0), (-0.006, 0.008)])], [0])
    lot.met(VERT, k.plot(0.074, 0.032, coin=0.009, n=2).place(0, -0.106, FACE)).met(BLANC, triangle.place(0, -0.106, FACE + 0.0044))
    return lot


def _pose_console(piece):
    return piece.tourne('x', -PENTE).place(*CONSOLE)


# --- Assemblage ---------------------------------------------------------------------------------------------------

def construit():
    for nom, teinte in {**k.TEINTES, CADRE: 0x363A40, VERT: 0x2F9D6A, BANDE: 0xB4B4B8}.items():
        c.matiere(nom, teinte)
    fixe, tete, axe = tablette()
    milieu = plateau().ajoute(capot_moteur()).ajoute(fixe).ajoute(console().bouge(_pose_console))
    parent = c.objet('chassis', milieu.p, angle=ANGLE)
    droit = c.objet('cote_d', repose_pieds().ajoute(longeron()).ajoute(montant()).ajoute(poignee()).p, (0, 0, 0), parent, angle=ANGLE)
    k.reflet(droit, 'cote_g', parent)
    c.objet('bande_maille', [(BANDE, bande())], (0, 0, 0), k.pivot('bande', (0, 0, 0)), angle=ANGLE)
    centre = (0, Y_BANDE - R_ROULEAU, Z_ARRIERE)
    c.objet('rouleau_maille', [(ACIER, rouleau())], centre, k.pivot('rouleau', centre))
    c.objet('bouton_maille', [(ROUGE, tete)], axe, k.pivot('bouton_arret', axe))
    dalle = _pose_console(k.ecran(0.462, 0.156).place(0, 0.036, FACE + 0.0056))
    c.objet('ecran_maille', [(ECRAN, dalle)], CONSOLE, k.pivot('ecran', CONSOLE), pondere=False)
    k.pivot('place_client', (0, Y_BANDE, 0.12))
    for cote, s in (('g', -1), ('d', 1)):
        k.pivot(f'main_{cote}', (s * X_MAIN, 1.035, -0.25))


if __name__ == '__main__':
    c.scene_vide()
    construit()
    print('EXPORT', k.exporte('treadmill'))
