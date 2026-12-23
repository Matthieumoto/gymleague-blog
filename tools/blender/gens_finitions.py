"""Finitions des personnages, appelées par gens_corps.py et gens_textures.py : ce qui se voit de près, à la distance où l'on parle.

Visage : paupière fermée devant l'œil, lèvres closes dans le sourire. Tissus : masques de teinte étendus sous les coutures, trous
bouchés, doublures écartées, bas de sport lisse. Mèches : bord intérieur rompu, zones noires remplies de cheveux.
"""
import numpy as np

from gens_images import LUMA, combler, dilater, flou, lineaire, srvb

PAUPIERE = {'jeu': 0.0024, 'debut': 0.25, 'plein': 0.75, 'seuil': 0.002}     # m : passage devant l'œil ; parts du mouvement ; m
CILS = {'long': 0.0026, 'baisse': 0.0062, 'devant': 0.0014, 'pres': 0.03}      # m : du pied à la pointe ; la pointe descend plus que le pied
LEVRES = {'rayon': 0.0016, 'x': 0.042, 'haut': 0.024, 'bas': 0.022}          # m : lissage du sourire autour de la bouche
CEINTURE = {'etages': (0.045, 0.11), 'retrait': (0.016, 0.03), 'tranche': 0.045, 'ouverture': 0.3}       # m : le haut du pantalon continue sous le vêtement
CLAIR = 3.0                                                                  # fois la clarté du tissu : au-delà, c'est une doublure


# --- visage ----------------------------------------------------------------------------------------------------------
def paupieres_devant(d, rang):
    """Forme « clin » : la paupière descendue passe devant l'œil. Sans cela, l'iris la traverse chez certains visages."""
    p, clin = d['points'], d['forme_clin'].copy(); course = -clin[:, 1]
    for nom in ('LEye', 'REye'):
        globe = d['poids'][:, rang[nom]] > 0.5; centre = d['os_t'][rang[nom]]; v = p[globe] - centre; r = np.linalg.norm(v, axis=1)
        i = np.nonzero((course > PAUPIERE['seuil']) & (np.abs(p[:, 0] - centre[0]) < 0.03) & ~globe)[0]; part = np.clip((course[i] / course[i].max() - PAUPIERE['debut']) / (PAUPIERE['plein'] - PAUPIERE['debut']), 0, 1)
        q = p[i] + clin[i] - centre; loin = np.linalg.norm(q, axis=1); sens = q / loin[:, None]; bord = r[np.argmax(sens @ (v / r[:, None]).T, 1)]
        clin[i] += sens * (np.maximum(bord + PAUPIERE['jeu'] - loin, 0) * part)[:, None]
    return cils_baisses(d, rang, clin)


def cils_baisses(d, rang, clin):
    """Cils du haut (petites cartes) : la pointe suit son pied puis bascule vers le bas, devant la paupière fermée."""
    clin = clin.copy(); p = d['points']; meche = np.unique(d['coins'][d['tri'][d['noms'][d['mat']] == 'cheveux']]) if (d['noms'] == 'cheveux').any() else np.zeros(0, int)
    for nom in ('LEye', 'REye'):
        centre = d['os_t'][rang[nom]]; r = np.linalg.norm(p[meche] - centre, axis=1); i = meche[(r < CILS['pres']) & (clin[meche][:, 1] < -1e-4)]
        if not len(i):
            continue
        r = np.linalg.norm(p[i] - centre, axis=1); e = np.linalg.norm(p[i][:, None] - p[i][None], axis=2); e[r[None] > r[:, None] - CILS['long']] = 9; pointe = e.min(1) < 0.012; pied = np.where(pointe, e.argmin(1), np.arange(len(i))); pas = d['forme_clin'][i[pied]]; part = np.clip(-pas[:, 1] / np.abs(pas[:, 1]).max(), 0, 1)[:, None]
        sens = (p[i] + pas - centre); sens /= np.linalg.norm(sens, axis=1, keepdims=True); clin[i] = pas + sens * CILS['devant'] * part + np.array([0, -CILS['baisse'], 0]) * part * pointe[:, None]
    return clin


def levres_closes(d, rang):
    """Forme « sourire » : deux points voisins, un par lèvre, bougent ensemble. La bouche reste fermée jusqu'aux coins."""
    p, sourire = d['points'], d['forme_sourire'].copy(); oeil = (d['os_t'][rang['LEye']] + d['os_t'][rang['REye']]) / 2; milieu = oeil[1] - 0.066
    i = np.nonzero((np.abs(p[:, 0]) < LEVRES['x']) & (p[:, 1] < milieu + LEVRES['haut']) & (p[:, 1] > milieu - LEVRES['bas']) & (p[:, 2] < oeil[2] + 0.004) & (np.linalg.norm(sourire, axis=1) > 1e-5))[0]
    if not len(i):
        return sourire
    e = np.linalg.norm(p[i][:, None] - p[i][None], axis=2); w = np.exp(-(e / LEVRES['rayon']) ** 2); sourire[i] = (w @ d['forme_sourire'][i]) / w.sum(1, keepdims=True)
    return sourire


def ceinture(m, axe):
    """Prolonge le pantalon vers le haut, sous le tee-shirt. Quelqu'un d'allongé, vu des pieds, montrait sinon un corps creux."""
    _, soude = np.unique(np.round(m['p'], 5), axis=0, return_inverse=True); soude = soude.ravel(); bas = m['t'][m['piece'][m['t'][:, 0]] == 2]; aretes = {}
    for a, b, c in bas:
        for i, j in ((a, b), (b, c), (c, a)):
            aretes.setdefault(tuple(sorted((soude[i], soude[j]))), []).append((i, j))
    taille = m['p'][bas.ravel()][:, 1].max(); bord = [v[0] for v in aretes.values() if len(v) == 1 and min(m['p'][v[0][0]][1], m['p'][v[0][1]][1]) > taille - 0.09]
    if not bord:
        return m
    ids = np.unique(np.array(bord)); rang = {int(v): k for k, v in enumerate(ids)}; haut = np.nonzero(m['piece'] == 1)[0]; d = m['p'][ids] - axe; angle = np.arctan2(d[:, 0], d[:, 2]); neuf = {k: [] for k in ('p', 'n', 'w', 'uv')}
    for monte, retrait in zip(CEINTURE['etages'], CEINTURE['retrait']):
        for i, a in zip(ids, angle):
            y = taille + monte; pres = haut[np.abs(m['p'][haut][:, 1] - y) < CEINTURE['tranche']]; e = m['p'][pres] - axe; ecart = np.abs(np.angle(np.exp(1j * (np.arctan2(e[:, 0], e[:, 2]) - a)))); r = np.hypot(e[:, 0], e[:, 2]); q = np.argsort(ecart + 4 * (r > 0.24))[:3]; proche = (ecart < CEINTURE['ouverture']) & (r < 0.24); rayon = min(r[q].min(), r[proche].min() if proche.any() else 9) - retrait; sens = np.array([np.sin(a), 0, np.cos(a)])
            neuf['p'].append(axe * [1, 0, 1] + sens * rayon + [0, y, 0]); neuf['n'].append(sens); neuf['w'].append(m['w'][pres[q[0]]]); neuf['uv'].append(m['uv'][i])
    n0, k = len(m['p']), len(ids); etage = lambda v, e: int(v) if e < 0 else n0 + e * k + rang[int(v)]; tri = [t for i, j in bord for e in range(len(CEINTURE['etages'])) for t in ((etage(j, e - 1), etage(i, e - 1), etage(i, e)), (etage(j, e - 1), etage(i, e), etage(j, e)))]
    plus = len(neuf['p']); return {**m, **{c: np.concatenate([m[c], np.array(v)]) for c, v in neuf.items()}, 't': np.concatenate([m['t'], np.array(tri)]), 'piece': np.concatenate([m['piece'], np.full(plus, 2)]), 'formes': {c: np.concatenate([v, np.zeros((plus, 3))]) for c, v in m['formes'].items()}}


ENCOLURE = {'bas': 0.016, 'large': 0.016, 'pas': 2, 'image': 0.022}      # m : la peau descend sous l'encolure des vêtements ; rangs ajoutés ; part d'image : couleur prise un peu plus haut que le bord


def bord_du_cou(m):
    """Points du bord du cou (pièce 0, les plus bas), rangés par angle autour du cou."""
    _, soude = np.unique(np.round(m['p'], 5), axis=0, return_inverse=True); soude = soude.ravel(); compte = {}
    for a, b, c in m['t'][m['piece'][m['t'][:, 0]] == 0]:
        for i, j in ((a, b), (b, c), (c, a)): compte.setdefault(tuple(sorted((soude[i], soude[j]))), []).append((i, j))
    seuls = {}
    for v in compte.values():
        if len(v) == 1 and max(m['p'][list(v[0])][:, 1]) < 1.56:
            for i in v[0]: seuls.setdefault(soude[i], i)
    ids = np.array(list(seuls.values())); return ids[np.argsort(np.arctan2(m['p'][ids, 0], -m['p'][ids, 2]))]


def encolure(m, col):
    """Prolonge la peau du cou jusque sous une encolure ronde (`col` : ses points) : le tee-shirt et le débardeur ne laissent pas voir un
    corps creux. Couleur : celle du bord du cou, sans raccord."""
    ids = bord_du_cou(m); z0 = m['p'][ids, 2].mean(); polaire = lambda q: (np.arctan2(q[:, 0], -(q[:, 2] - z0)), np.hypot(q[:, 0], q[:, 2] - z0)); a, r = polaire(m['p'][ids]); ac, rc = polaire(col); o = np.argsort(ac); tour = lambda v: np.interp(a, np.concatenate([ac[o] - 2 * np.pi, ac[o], ac[o] + 2 * np.pi]), np.tile(v[o], 3))
    plus_bas = np.clip((m['p'][ids, 1] - tour(col[:, 1])) / 0.03, 0.15, 1)      # devant, la peau de la poitrine descend déjà sous l'encolure
    m = {**m, 'uv': m['uv'].copy()}; soudes = np.nonzero((np.abs(m['p'][:, None] - m['p'][ids][None]).max(2) < 1e-5).any(1) & (m['piece'] == 0))[0]; m['uv'][soudes, 1] -= 0.4 * ENCOLURE['image']      # le bord de l'image est sombre
    y1, r1 = np.minimum(m['p'][ids, 1], tour(col[:, 1])) - ENCOLURE['bas'] * plus_bas, np.maximum(r, tour(rc)) + ENCOLURE['large'] * plus_bas; n0, k = len(m['p']), len(ids); neuf = {c: [] for c in ('p', 'n', 'w', 'uv')}
    for e in range(ENCOLURE['pas'] + 1):      # le premier rang double le bord : son image n'est pas celle du cou
        t = e / ENCOLURE['pas']; rr = r + (r1 - r) * t; yy = m['p'][ids, 1] + (y1 - m['p'][ids, 1]) * t ** 1.5; neuf['p'].append(np.stack([np.sin(a) * rr, yy, z0 - np.cos(a) * rr], 1)); pente = 0.75 * t; n = np.stack([np.sin(a) * (1 - pente), np.full(k, pente), -np.cos(a) * (1 - pente)], 1); neuf['n'].append(n / np.linalg.norm(n, axis=1, keepdims=True)); neuf['w'].append(m['w'][ids]); neuf['uv'].append(np.stack([np.minimum(m['uv'][ids, 0], 0.5 - m['uv'][ids, 0]), m['uv'][ids, 1] - ENCOLURE['image'] * (0.4 + 0.6 * t)], 1))      # un seul côté du cou : aucune couture dans le dos
    rang = lambda i, e: n0 + e * k + i % k; tri = [t for i in range(k) for e in range(ENCOLURE['pas']) for t in ((rang(i, e), rang(i + 1, e + 1), rang(i, e + 1)), (rang(i, e), rang(i + 1, e), rang(i + 1, e + 1)))]
    plus = k * (ENCOLURE['pas'] + 1); return {**m, **{c: np.concatenate([m[c], np.concatenate(v)]) for c, v in neuf.items()}, 't': np.concatenate([m['t'], np.array(tri)]), 'piece': np.concatenate([m['piece'], np.zeros(plus, int)]), 'formes': {c: np.concatenate([v, np.zeros((plus, 3))]) for c, v in m['formes'].items()}}


# --- tissus ----------------------------------------------------------------------------------------------------------
def etendre(masque, valide, marge=3):
    """Prolonge un masque hors des îlots : le texel voisin d'une couture garde la teinte du vêtement, de près comme de loin."""
    sur = dilater(valide, -marge); return combler(np.repeat(masque[..., None], 3, 2), sur)[..., 0]


def boucher(masque, zone, rayon=14):
    """Tissu uni : les trous et les îlots plus petits que `rayon` prennent la valeur de leur entourage."""
    plein = flou((masque > 0.5).astype('float32'), rayon) / np.maximum(flou(zone.astype('float32'), rayon), 1e-3)
    return flou(((plein > 0.5) & zone).astype('float32'), 1.5)


def sans_doublure(masque, clarte, zone):
    """Retire en entier ce qui est bien plus clair que le tissu : doublure de capuche, cordons. Bords nets, sans plaques."""
    dedans = zone & (masque > 0.5); moyenne = np.median(clarte[dedans]) if dedans.any() else 1.0; part = zone.astype('float32'); locale = flou(clarte * part, 5) / np.maximum(flou(part, 5), 1e-3)
    return masque * (1 - flou((locale > CLAIR * max(moyenne, 0.012)).astype('float32'), 1.5))


def bas_de_sport(image, relief, zone, teinte):
    """Jean ou pantalon à poches -> maille de sport unie : seuls les plis larges restent, poches, rivets et coutures disparaissent."""
    v = dilater(zone, -2); clarte = combler(np.repeat((lineaire(image) @ LUMA)[..., None], 3, 2).astype('float32'), v)[..., 0]
    large = flou(clarte, 26); plis = np.clip(flou(clarte, 7) / np.maximum(large, 1e-3), 0.4, 1.8) ** 0.45; grain = 1 + 0.035 * np.sin(np.arange(image.shape[1]) * 1.9)[None] * np.sin(np.arange(image.shape[0]) * 0.9)[:, None]
    neuf = srvb(lineaire(np.asarray(teinte, float))[None, None] * (plis * grain)[..., None]).astype('float32'); m = flou(dilater(zone, 12).astype('float32'), 1)[..., None]
    lisse = flou(combler(relief, v), 11); lisse = 0.5 + (lisse - 0.5) * 1.35; lisse[..., 2] = np.maximum(lisse[..., 2], 0.75)
    return image * (1 - m) + neuf * m, relief * (1 - m) + np.clip(lisse, 0, 1) * m


# --- mèches ----------------------------------------------------------------------------------------------------------
def _bruit(taille, pas, graine):
    """Bruit lisse de cellules `pas`, entre 0 et 1."""
    g = np.random.default_rng(graine); n = taille // pas + 2; grille = g.random((n, n)).astype('float32'); x = np.arange(taille) / pas; i = x.astype(int); f = x - i; f = f * f * (3 - 2 * f)
    lignes = grille[i] * (1 - f[:, None]) + grille[i + 1] * f[:, None]
    return lignes[:, i] * (1 - f[None]) + lignes[:, i + 1] * f[None]


def boucles(couleur, alpha, cheveux, rompre=True, graine=5):
    """Bandes de cheveux crépus : le noir uni devient des cheveux ; `rompre` : le bord intérieur, coupé droit, est rompu en boucles.
    cheveux : couleur moyenne (linéaire) des cheveux peints sur le crâne, pour que les bandes s'y fondent."""
    t = alpha.shape[0]; dedans = alpha > 0.5; lin = lineaire(couleur); clarte = lin @ LUMA; bon = dedans & (clarte > 0.0045); plein = combler(couleur, bon); grain = 0.55 + 0.9 * _bruit(t, 9, graine) * (0.5 + _bruit(t, 4, graine + 1)); vide = flou((dedans & ~bon).astype('float32'), 3)[..., None]
    lin = lineaire(couleur * (1 - vide) + plein * vide) * (1 - vide + vide * grain[..., None]); lin *= np.asarray(cheveux) / np.maximum(lin[dedans].mean(0), 1e-4)
    if not rompre:
        return srvb(np.clip(lin, 0, 1)).astype('float32'), alpha
    prof = np.zeros((t, t), 'float32'); m = dedans.copy()
    for _ in range(9):      # distance au bord, par crans de 4 texels
        prof += m; m = dilater(m, -4)
    bruit = 0.6 * _bruit(t, 17, graine + 2) + 0.4 * _bruit(t, 7, graine + 3); coupe = np.clip((prof / 9 - (bruit - 0.36) * 1.5) / 0.16, 0, 1)
    return srvb(np.clip(lin, 0, 1)).astype('float32'), alpha * coupe
