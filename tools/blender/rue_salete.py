"""Saleté et usure à grande échelle, multipliées dans la lumière précalculée : coulures, soubassements, traces de roues, taches, rapiéçage.
Elles cassent la répétition des matières. Calcul par texel, à partir de la position réelle de chaque panneau."""
import numpy as np


class Bruit:
    """Bruit de valeurs lissé, en mètres."""

    def __init__(self, graine):
        self.t = np.random.default_rng(graine).random((256, 256))

    def __call__(self, x, y, octaves=3):
        s, f, a, n = 0, 1.0, 1.0, 0
        for k in range(octaves):
            u, v = x * f + 17.3 * k, y * f + 9.1 * k
            i, j = np.floor(u).astype(int), np.floor(v).astype(int)
            p, q = u - i, v - j
            p, q = p * p * (3 - 2 * p), q * q * (3 - 2 * q)
            T = lambda c, d: self.t[(i + c) % 256, (j + d) % 256]
            s = s + a * ((T(0, 0) * (1 - p) + T(1, 0) * p) * (1 - q) + (T(0, 1) * (1 - p) + T(1, 1) * p) * q)
            n, f, a = n + a, f * 2.1, a * .5
        return s / n


def lisse(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mur(b, x, y, haut):
    """Façade : pied sombre et irrégulier, coulures verticales sous les corniches et appuis, grandes nuances d'enduit."""
    pied = 1 - .38 * np.exp(-y / (.35 + .5 * b(x * .9, y * .3)))
    coul = b(x * 5.5, y * .22, 2) * b(x * 1.3 + 40, y * .12, 2)
    coulures = 1 - .46 * lisse(coul, .32, .62) * (.35 + .65 * lisse(y, haut * .25, haut))
    nuances = .87 + .26 * b(x * .35, y * .35)
    grain = .965 + .07 * b(x * 2.4 + 9, y * 2.4)
    return pied * coulures * nuances * grain


def trottoir(b, x, d, fini):
    taches = 1 - .15 * lisse(b(x * .8, d * .8), .52, .75) - .10 * lisse(b(x * 3.1 + 5, d * 3.1), .62, .8)
    gommes = 1 - .24 * lisse(b(x * 9, d * 9, 1), .86, .93) if fini else 1
    bord = 1 - .16 * np.exp(-d / .22)
    return taches * gommes * bord * (.93 + .14 * b(x * .25, d * .5))


def chaussee(b, x, d):
    """d : profondeur depuis la bordure côté salle. Voie roulée plus claire, huile au milieu des places, joues sombres près des caniveaux."""
    voie = 1 + .16 * np.exp(-((d - 1.35) / .33) ** 2) + .16 * np.exp(-((d - 2.95) / .33) ** 2)
    huile = 1 - .30 * lisse(b(x * .55, d * .9 + 3), .50, .72) * np.exp(-((d - 4.7) / .62) ** 2) - .12 * np.exp(-((d - 2.15) / .5) ** 2)
    joues = 1 - .22 * np.exp(-d / .3) - .22 * np.exp(-(6.1 - d) / .3)
    fissures = 1 - .12 * lisse(1 - np.abs(b(x * .7 + 3, d * .7, 4) - .5) * 26, .1, 1)
    return voie * huile * joues * fissures * (.84 + .32 * b(x * .3, d * .4))


def salete(panneaux, cote):
    """Carte multiplicative cote x cote, 1 = propre."""
    b, carte = Bruit(21), np.ones((cote, cote), np.float32)
    for i, p in enumerate(panneaux):
        m = 2                                                 # la marge reçoit la même saleté
        xs, ys = np.meshgrid((np.arange(-m, p['tw'] + m) + .5) / p['tw'] * p['l'], (np.arange(-m, p['th'] + m) + .5) / p['th'] * p['h'])
        o = p['r'].o
        dx = o[0] + xs + 7.7 * i if p['nom'] in ('facade', 'pignon') else o[0] + xs
        if p['nom'] in ('facade', 'pignon'):
            s = mur(b, dx, ys, p['h'])
        elif p['nom'].startswith('trottoir'):
            s = trottoir(b, dx, ys if p['nom'] == 'trottoir' else p['h'] - ys, p['nom'] == 'trottoir')
        elif p['nom'] == 'chaussee':
            s = chaussee(b, dx, ys)
        else:
            s = .82 + .3 * b(dx * .4, ys * .4) - .12 * lisse(b(dx * 1.3, ys * 1.3), .55, .8)
        carte[p['y'] - m:p['y'] + p['th'] + m, p['x'] - m:p['x'] + p['tw'] + m] = np.clip(s, .25, 1.3)
    return carte
