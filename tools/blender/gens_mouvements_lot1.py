"""Mouvements des quatre machines du lot 1, calés sur leurs modèles (poulie.py, rameur.py, traction.py, banc_incline.py).

Mêmes conventions que gens_mouvements.py : repère de la machine, avant vers -z, sol à y = 0. Les pièces rendues sont des positions
[y, z] : le jeu en déduit lui-même l'angle et la longueur des câbles (ui/people-machines.js).
"""
import numpy as np

from gens_commun import RANG, rotation
from gens_mouvements import _boucle, aller_retour, cotes, doux, melange, r, v
from gens_pose import X, Y, Z, Pose

# --- cotes communes aux modèles ---------------------------------------------------------------------------------------------
BARRE_TRACTION = v(0, 2.20, 0.0)                 # axe de la barre de traction
PENTE = 38                                       # dossier du banc incliné, en degrés
SIEGE_RAMEUR = 0.400                             # dessus du siège du rameur
CALE = v(0, 0.262, -0.235)                       # chevilles posées sur les cale-pieds
PENTE_CALE = 42                                  # inclinaison des cale-pieds, en degrés


def _bras(s):
    """Longueur d'un bras tendu, de l'épaule à l'axe de ce que la main tient."""
    return s.l('LUpperArm', 'LForearm') + s.l('LForearm', 'LHand') + 0.080


def _epaules(q):
    return (q.pos('LUpperArm') + q.pos('RUpperArm')) / 2 * [0, 1, 1]


def _controle(m, suivi):
    m['manque'] = max(suivi) if suivi else 0.0
    return m


def poulie(s):
    """Tirage bras tendus à la poulie haute : debout face à la colonne, buste penché, la barre descend en arc jusqu'aux cuisses."""
    f = s.sexe == 'f'; demi = 0.200 if f else 0.225; suivi = []; course = lambda p: aller_retour(p, 0.40, 0.10, 0.42)

    def corps(p):
        q = Pose(s); k = course(p); q.tronc(v(0, s.hanche - 0.035, 0.500 - 0.02 * k), rotation(X, -r(27 - 8 * k)), 5 - 3 * k, 0, -14 + 10 * k); return q, k

    def barre(p):
        q, k = corps(p); a = r(melange(119, 17, k)); return _epaules(q) + v(0, -np.cos(a), -np.sin(a)) * np.sqrt((_bras(s) * 0.965) ** 2 - 0.01)

    def pose(p):
        q, _ = corps(p); g = barre(p)
        for c, x in cotes(s):
            q.jambe(c, v(x * 0.130, s.jambe, 0.470 + (0.03 if c == 'L' else -0.05)), v(x * 0.15, 0, -1), rotation(Y, -x * r(9))); suivi.append(q.saisir(c, g + v(x * demi, 0, 0), v(-x, 0, 0), v(x * 1.0, -0.25, 0.35), casse=2))
        return q
    return _controle(_boucle(3.0, pose, {'barre': lambda p: barre(p)[1:]}), suivi)


def rameur(s):
    """Rameur : poussée des jambes, buste qui s'ouvre, puis bras ; retour dans l'ordre inverse. Le siège glisse, les pieds restent calés."""
    f = s.sexe == 'f'; suivi = []; assis = SIEGE_RAMEUR + (0.096 if f else 0.090); long = s.l('LThigh', 'LCalf') + s.l('LCalf', 'LFoot'); fin = CALE[2] + np.sqrt((long * 0.970) ** 2 - (assis - CALE[1]) ** 2); debut = CALE[2] + (0.385 if f else 0.375)
    phase = lambda p, a, b, c, d: doux((p - a) / (b - a)) if p < c else 1 - doux((p - c) / (d - c))
    jambes = lambda p: phase(p, 0.0, 0.27, 0.62, 0.985); buste = lambda p: phase(p, 0.13, 0.35, 0.52, 0.72); bras = lambda p: phase(p, 0.21, 0.37, 0.42, 0.57); bassin = lambda p: v(0, assis, melange(debut, fin, jambes(p)))

    def corps(p):
        q = Pose(s); k = buste(p); q.tronc(bassin(p), rotation(X, r(melange(-19, 19, k))), melange(16, 4, k), 0, melange(-20, 20, k)); return q

    def poignee(p):
        q = corps(p); e = _epaules(q); b = bassin(p); y = 0.735; portee = np.sqrt((_bras(s) * 0.985) ** 2 - (e[1] - y) ** 2); return melange(v(0, y, e[2] - portee), v(0, 0.800, b[2] - (0.150 if f else 0.165)), bras(p))

    def pose(p):
        q = corps(p); g = poignee(p)
        for c, x in cotes(s):
            suivi.append(q.jambe(c, CALE + v(x * 0.100, 0, 0), v(x * 0.10, 1, -0.2), rotation(X, r(PENTE_CALE)))); suivi.append(q.saisir(c, g + v(x * 0.165, 0, 0), v(-x, 0, 0), v(x * 0.55, -1, 0.45), casse=0))
        return q
    return _controle(_boucle(2.5, pose, {'poignee': lambda p: poignee(p)[1:], 'siege': lambda p: bassin(p)[2], 'volant': lambda p: 2 * np.pi * (3 * p + 0.12 * np.sin(2 * np.pi * p))}), suivi)


def traction(s):
    """Tractions : suspendu bras tendus, genoux un peu pliés, puis le menton passe la barre. Les pieds ne touchent jamais le sol."""
    f = s.sexe == 'f'; demi = 0.290 if f else 0.330; suivi = []; course = lambda p: aller_retour(p, 0.40, 0.08, 0.44); dos = s.T[RANG['LUpperArm']][1] - s.hanche; large = s.T[RANG['RUpperArm']][0]
    pendu = BARRE_TRACTION[1] - np.sqrt((_bras(s) * 0.985) ** 2 - (demi - large) ** 2) - dos + 0.030; haut = BARRE_TRACTION[1] - (0.150 if f else 0.165) - dos

    def pose(p):
        q = Pose(s); k = course(p); b = v(0, melange(pendu, haut, k), melange(0.030, 0.205, k)); q.tronc(b, rotation(X, r(2 + 9 * k)), 1 - 5 * k, 0, 6 * k + 2)
        for c, x in cotes(s):
            q.jambe(c, b + v(x * 0.075, -(0.72 + 0.02 * k), 0.215 + (0.03 if c == 'L' else -0.02)), v(x * 0.12, 0, -1), rotation(X, -r(38))); suivi.append(q.saisir(c, BARRE_TRACTION + v(x * demi, 0, 0), v(-x, 0, 0), v(x * 1.0, -0.9, 0.25), casse=0))
        return q
    return _controle(_boucle(3.2, pose), suivi)


def incline(s):
    """Développé incliné : dos sur un dossier à 38°, pieds au sol, la barre part du haut de la poitrine et monte à la verticale des épaules."""
    f = s.sexe == 'f'; suivi = []; a = r(PENTE); u, n = v(0, np.sin(a), -np.cos(a)), v(0, np.cos(a), np.sin(a)); couche = rotation(X, a) @ np.stack([-X, -Z, -Y], 1); demi = 0.385 if f else 0.430; epais = 0.106 if f else 0.120
    bassin = ASSISE_INCLINE + n * epais + u * 0.085; epaule = bassin + u * (s.T[RANG['LUpperArm']][1] - s.hanche); portee = np.sqrt((_bras(s) * (0.945 if f else 0.975)) ** 2 - (demi - (0.174 if f else 0.212)) ** 2); haut, bas = epaule + v(0, portee, -0.010), epaule + n * (0.150 if f else 0.156) - u * 0.085
    barre = lambda p: melange(bas, haut, aller_retour(p, 0.40, 0.12, 0.42))

    def pose(p):
        q = Pose(s); k = aller_retour(p, 0.40, 0.12, 0.42); q.tronc(bassin, couche, -5 + 1.2 * (1 - k), 0, 9); g = barre(p)
        for c, x in cotes(s):
            q.jambe(c, v(-x * 0.255, s.jambe, bassin[2] + 0.415), v(-x * 0.35, 1, 0.5), rotation(Y, np.pi + x * r(18))); suivi.append(q.saisir(c, g + v(-x * demi, 0, 0), v(x, 0, 0), v(-x * 1.0, -0.75, 0.25), casse=-6))
        return q
    return _controle(_boucle(2.8, pose, {'barre': lambda p: barre(p)[1:]}), suivi)


ASSISE_INCLINE = v(0, 0.470, 0.130)              # angle du siège et du dossier, sur le cuir
MOUVEMENTS = {'poulie': poulie, 'rameur': rameur, 'traction': traction, 'incline': incline}
