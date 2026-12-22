"""Modelage des silhouettes : déplacements doux, fonctions de la place sur le corps, pour que les couches (sweat, peau,
pantalon) bougent ensemble sans se traverser. Aucune caricature : des proportions qu'on croise dans la vie.

Repère : x droite, y haut, avant vers -z ; `t` = positions des os au repos ; `w` = poids par os.
"""
import numpy as np

from gens_commun import RANG

BRAS = tuple(n for n in RANG if n[1:].startswith(('UpperArm', 'Forearm', 'Hand', 'Finger')))
TORSE = ('Pelvis', 'Spine', 'Spine1', 'Spine2', 'LClavicle', 'RClavicle')


def bosse(y, centre, bas, haut):
    """Cloche asymétrique : largeur `bas` en dessous du centre, `haut` au-dessus."""
    e = np.where(y < centre, bas, haut)
    return np.exp(-((y - centre) / e) ** 2)


def doux(k):
    k = np.clip(k, 0, 1)
    return k * k * (3 - 2 * k)


def poids_de(w, *noms):
    return sum(w[:, RANG[n]] for n in noms)


def _autour(p, a, b):
    """Écart radial à l'axe a-b et avancement (0 à 1) le long de cet axe."""
    axe = b - a; l2 = axe @ axe; s = np.clip((p - a) @ axe / l2, 0, 1); r = p - (a + s[:, None] * axe); d = np.linalg.norm(r, axis=1, keepdims=True)
    return r / np.maximum(d, 1e-5), s, d[:, 0]


def _torse(p, w, t, ventre, flancs, dos, poitrine, hanches, epaules, fesses):
    """Déplacement du tronc. Chaque valeur est une épaisseur ajoutée, en mètres."""
    y = p[:, 1]; hy = np.array([t[RANG[n]][1] for n in ('Pelvis', 'Spine1', 'Spine2', 'Neck')]); hz = np.array([t[RANG[n]][2] for n in ('Pelvis', 'Spine1', 'Spine2', 'Neck')]); zc = np.interp(y, hy, hz)
    bassin, cou = t[RANG['Pelvis']][1], t[RANG['Neck']][1]; x, z = p[:, 0], p[:, 2] - zc; r = np.hypot(x, z) + 1e-5; cote, avant, arriere = np.abs(x) / r, np.maximum(-z, 0) / r, np.maximum(z, 0) / r
    centre = np.exp(-(x / 0.15) ** 2)      # le ventre est plus plein au milieu que sur les côtés
    a = ventre * avant * (0.62 + 0.38 * centre) * bosse(y, bassin + 0.18, 0.15, 0.19) + poitrine * avant * bosse(y, bassin + 0.43, 0.13, 0.09)
    a += flancs * cote * bosse(y, bassin + 0.13, 0.19, 0.24) + dos * arriere * bosse(y, bassin + 0.30, 0.25, 0.18) + fesses * arriere * bosse(y, bassin - 0.01, 0.13, 0.11) + hanches * cote * bosse(y, bassin + 0.0, 0.20, 0.12)
    a += epaules * cote * bosse(y, cou - 0.09, 0.11, 0.06)
    d = np.stack([x / r, np.zeros_like(x), z / r], 1) * a[:, None]; d[:, 1] -= 0.25 * ventre * avant * centre * bosse(y, bassin + 0.10, 0.10, 0.10)   # le bas du ventre descend un peu
    # le haut du pantalon suit le ventre, même s'il est accroché aux cuisses ; le bas du haut serre les hanches (bord-côte)
    part = np.maximum(poids_de(w, *TORSE), doux((y - bassin + 0.24) / 0.22) * (1 - poids_de(w, *BRAS)))
    return d * part[:, None]


def _membre(p, w, t, a, b, noms, haut, bas, dedans=1.0):
    """Épaissit un membre le long de l'os a-b : `haut` à l'attache, `bas` à l'autre bout."""
    A, B = t[RANG[a]], t[RANG[b]]; dir_, s, _ = _autour(p, A, B); e = haut + (bas - haut) * s; cote = np.sign(A[0]); vers = np.maximum(-dir_[:, 0] * cote, 0)
    return dir_ * (e * (1 - (1 - dedans) * vers))[:, None] * poids_de(w, *noms)[:, None]


def _tete(p, w, t, joues, menton, cou):
    """Joues, dessous de menton et cou, sans toucher aux yeux, au nez ni aux lèvres."""
    tete = t[RANG['Head']]; oeil = t[RANG['LEye']]; y, x, z = p[:, 1], p[:, 0], p[:, 2]; haut = oeil[1] - 0.045; d = np.zeros_like(p); wt = poids_de(w, 'Head', 'Neck', 'Spine2')[:]
    # joues et mâchoire : vers l'extérieur, en s'annulant près du milieu du visage
    j = joues * bosse(y, haut - 0.004, 0.034, 0.030) * np.clip((np.abs(x) - 0.022) / 0.03, 0, 1) * np.clip((0.012 - z) / 0.045, 0, 1); d[:, 0] += np.sign(x) * j; d[:, 2] -= 0.35 * j * np.clip(-z / 0.08, 0, 1)
    m = menton * bosse(y, tete[1] - 0.012, 0.035, 0.028) * np.exp(-(x / 0.058) ** 2) * np.clip((0.02 - z) / 0.05, 0, 1); d[:, 1] -= 0.8 * m; d[:, 2] -= 0.55 * m
    dir_, s, r = _autour(p, t[RANG['Neck']] - np.array([0, 0.06, 0]), tete + np.array([0, 0.03, 0])); proche = np.clip((0.125 - r) / 0.03, 0, 1); d += dir_ * (cou * bosse(y, t[RANG['Neck']][1] + 0.03, 0.09, 0.05) * proche * (0.75 + 0.25 * np.clip(dir_[:, 2], 0, 1)))[:, None]
    return d * np.clip(wt, 0, 1)[:, None]


def _corps(p, w, t, r):
    d = _torse(p, w, t, *r['torse']) + _tete(p, w, t, *r['tete'])
    for c in 'LR':
        doigts = [n for n in RANG if n.startswith(c + 'Finger')]
        d += _membre(p, w, t, f'{c}Thigh', f'{c}Calf', (f'{c}Thigh',), *r['cuisse'], dedans=0.35) + _membre(p, w, t, f'{c}Calf', f'{c}Foot', (f'{c}Calf',), *r['mollet'], dedans=0.7)
        d += _membre(p, w, t, f'{c}UpperArm', f'{c}Forearm', (f'{c}UpperArm',), *r['bras']) + _membre(p, w, t, f'{c}Forearm', f'{c}Hand', (f'{c}Forearm',), *r['avantbras']) + _membre(p, w, t, f'{c}Hand', f'{c}Finger2', (f'{c}Hand', *doigts), r['main'], r['main'] * 0.4)
    return d


# Épaisseurs en mètres. torse : ventre, flancs, dos, poitrine, hanches, épaules, fesses. tete : joues, menton, cou.
LARGE = {'torse': (0.116, 0.068, 0.046, 0.056, 0.036, 0.020, 0.042), 'tete': (0.0105, 0.017, 0.018), 'cuisse': (0.043, 0.028), 'mollet': (0.017, 0.008), 'bras': (0.027, 0.020), 'avantbras': (0.015, 0.005), 'main': 0.003}
ATHLETE = {'torse': (0.004, 0.004, 0.018, 0.022, 0.004, 0.030, 0.010), 'tete': (0.0, 0.0, 0.008), 'cuisse': (0.012, 0.008), 'mollet': (0.007, 0.002), 'bras': (0.018, 0.012), 'avantbras': (0.009, 0.002), 'main': 0.001}
FEMME = {'torse': (0.040, 0.026, 0.014, 0.016, 0.026, 0.006, 0.026), 'tete': (0.0045, 0.004, 0.005), 'cuisse': (0.018, 0.009), 'mollet': (0.007, 0.003), 'bras': (0.011, 0.008), 'avantbras': (0.006, 0.002), 'main': 0.001}
HOMME = {'torse': (0.050, 0.026, 0.014, 0.022, 0.012, 0.010, 0.016), 'tete': (0.0050, 0.005, 0.006), 'cuisse': (0.013, 0.008), 'mollet': (0.006, 0.003), 'bras': (0.011, 0.008), 'avantbras': (0.006, 0.002), 'main': 0.001}


def sculpter(p, w, t, stade, piece=None):
    """Trois stades du héros : 1 large, 2 intermédiaire, 3 athlétique. Renvoie les nouvelles positions."""
    gros, fort = _corps(p, w, t, LARGE), _corps(p, w, t, ATHLETE)
    return p + {1: gros, 2: 0.48 * gros + 0.45 * fort, 3: fort}[stade]


def carrure(p, w, t, piece=None, sexe='h'):
    """Forme « carrure » des clients : +1 = plus rond, -0,6 = plus mince."""
    return p + _corps(p, w, t, FEMME if sexe == 'f' else HOMME)
