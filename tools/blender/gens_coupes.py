"""Coupes du héros, « courte » et « dégradé » : le volume des cheveux rentre vers le crâne, et l'image du crâne est repeinte (cheveux plus
courts, front dégagé, tempes et nuque qui se fondent dans la peau). Appelé par gens_tenues.py ; rien d'autre que la tête déjà employée (m002).
"""
import numpy as np

from gens_commun import CACHE, RANG, lire_avatar
from gens_images import LUMA, combler, dilater, encoder, flou, lineaire, reduire, srvb, teint_naturel, appliquer_teint
from gens_personnages import A
from gens_textures import TAILLE, charger

TETE = 'm002'
# Hauteurs (m, au repos) : le front se dégage au-dessus de `front` ; sur les côtés et la nuque, le dégradé va de la peau (bas) aux cheveux (haut).
FRONT, DEGRADE = 1.744, (1.606, 1.742)
VOLUME = {'courte': 0.0062, 'degrade': 0.0085}      # m que les cheveux perdent
DESSUS = 1.755                                      # m : au-dessus, le dégradé garde le volume et les mèches


def places(d, faces):
    """Place dans l'espace de chaque texel de la tête (interpolée dans les triangles) ; nan hors des triangles."""
    out = np.full((TAILLE, TAILLE, 3), np.nan, 'float32'); uv = d['uv'][d['tri'][faces]] * TAILLE - 0.5; pos = d['points'][d['coins'][d['tri'][faces]]]
    for t, p in zip(uv, pos):
        x0, y0 = np.maximum(np.floor(t.min(0)).astype(int) - 1, 0); x1, y1 = np.minimum(np.ceil(t.max(0)).astype(int) + 1, TAILLE - 1); (ax, ay), (bx, by), (cx, cy) = t; det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if x1 <= x0 or y1 <= y0 or abs(det) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); u = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / det; v = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / det; e = 0.02; ok = (u >= -e) & (v >= -e) & (u + v <= 1 + e); q = u[..., None] * p[0] + v[..., None] * p[1] + (1 - u - v)[..., None] * p[2]; out[y0:y1 + 1, x0:x1 + 1][ok] = q[ok]
    return out


def bruit(n, pas, graine):
    g = np.random.default_rng(graine); m = n // pas + 2; grille = g.random((m, m)).astype('float32'); x = np.arange(n) / pas; i = x.astype(int); f = x - i; f = f * f * (3 - 2 * f); lignes = grille[i] * (1 - f[:, None]) + grille[i + 1] * f[:, None]; return lignes[:, i] * (1 - f[None]) + lignes[:, i + 1] * f[None]


def doux(v, a, b):
    k = np.clip((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k)


def analyse():
    """Tête d'origine : image au bon teint, part de cheveux (0 à 1) par texel, place des texels, couleur de la peau."""
    d = lire_avatar(A[TETE]); f = np.nonzero(d['noms'][d['mat']] == 'tete')[0]; tc = charger(TETE, 'head', 'color')[..., :3]; t0, t1 = int(0.36 * TAILLE), int(0.46 * TAILLE); joue = np.median(lineaire(np.concatenate([tc[t0:t1, int(a * TAILLE):int((a + 0.06) * TAILLE)].reshape(-1, 3) for a in (0.40, 0.54)])), 0)
    lt = lineaire(tc); rouge = lt[..., 0] / np.maximum(lt[..., 2], 1e-3); chair = np.clip((lt @ LUMA - 0.12 * (joue @ LUMA)) / (0.25 * (joue @ LUMA)), 0, 1) * np.clip((rouge - 1.6) / 0.6, 0, 1); chair = flou(chair.astype('float32'), 2); tc = appliquer_teint(tc, chair, teint_naturel(joue)); pos = places(d, f)
    return d, f, tc, chair, pos, lineaire(tc)[t0:t1, int(0.40 * TAILLE):int(0.46 * TAILLE)].reshape(-1, 3).mean(0)


def zone_cheveux(chair, pos):
    """Cheveux : ce qui n'est pas de la peau, sur le crâne (ni sourcils, ni yeux, ni bouche, ni ombre du cou)."""
    y, z, x = pos[..., 1], pos[..., 2], np.abs(pos[..., 0]); visage = (z < -0.02) & (y < 1.725) & (x < 0.062); m = (chair < 0.55) & np.isfinite(y) & (y > 1.585) & ~visage; m = flou(m.astype('float32'), 6) > 0.42; return dilater(m, 7)


def peindre(sortie, tampon):
    """Deux images de tête, transparentes là où rien ne change. Renvoie les poids et la part de cheveux par texel."""
    d, f, tc, chair, pos, peau = analyse(); zone = zone_cheveux(chair, pos); lin = lineaire(tc); y, z, ax = pos[..., 1], pos[..., 2], np.abs(pos[..., 0]); valide = np.isfinite(y)
    # Mèches fines : un morceau de la vraie chevelure, réduit et répété en miroir, sur les grandes nuances d'origine.
    cote = 640; carre = lin[250:250 + cote, 150:150 + cote] @ LUMA; grain = carre / np.maximum(flou(carre, 30), 1e-3); petit = reduire(np.concatenate([np.concatenate([grain, grain[:, ::-1]], 1), np.concatenate([grain[::-1], grain[::-1, ::-1]], 1)], 0)[..., None])[..., 0]; n = TAILLE // petit.shape[0] + 1; fin = np.tile(petit, (n, n))[:TAILLE, :TAILLE]
    base = combler(lin.astype('float32'), zone & (chair < 0.25)); base = flou(base, 26) * 0.92; cheveux = base * np.clip(0.45 + 0.55 * fin, 0.25, 1.9)[..., None]; pas = 0.75 + 0.5 * bruit(TAILLE, 3, 4)
    nue = combler(lin.astype('float32'), valide & (chair > 0.93) & (y > 1.60) & ~dilater(zone, 14)); nue = flou(nue, 18) * 0.55 + peau * 0.45; nue = nue * (0.95 + 0.1 * bruit(TAILLE, 5, 9))[..., None]
    # Ligne du front : nette mais pas droite ; au-dessous, la peau remplace la frange.
    pointes = np.repeat(bruit(TAILLE, 7, 2)[:1], TAILLE, 0); ligne = FRONT + 0.007 * doux(ax, 0.020, 0.048) - 0.080 * doux(ax, 0.052, 0.080) + 0.006 * (pointes - 0.5); avant = (z < 0.012) & (ax < 0.080); racines = np.where(avant, doux(y, ligne - 0.003, ligne + 0.011), 1.0); octets = {}
    favoris = dilater(valide & (ax > 0.052) & (z < -0.010) & (z > -0.060) & (y > 1.622) & (y < 1.690) & (chair < 0.95) & ~zone, 5)      # mèches devant l'oreille
    touche = zone | favoris | (avant & valide & (y > FRONT - 0.03) & dilater(zone, 30)); alpha = flou(dilater(touche, 4).astype('float32'), 4)
    for nom in ('courte', 'degrade'):
        densite = racines.copy(); bas, haut = DEGRADE if nom == 'degrade' else (1.582, 1.612); part = doux(y + 0.006 * (bruit(TAILLE, 23, 5) - 0.5), bas, haut); densite *= (0.16 + 0.84 * part) * ~favoris
        semis = np.clip(densite * 1.25 - 0.25 + (densite * (1 - densite) * 4) * (pas - 1) * 1.1, 0, 1); ras = 0.62 * densite ** 0.55; k = np.maximum(semis, ras * (densite > 0.02))[..., None]; img = nue * (1 - k) + cheveux * k
        plein = combler(np.nan_to_num(srvb(img)).astype('float32'), valide); a = np.where(valide, alpha, 0); a = combler(np.repeat(a[..., None], 3, 2).astype('float32'), valide)[..., 0]
        octets[nom] = encoder(reduire(plein), sortie / f'coupe-{nom}.webp', 80, tampon, alpha=reduire(a[..., None])[..., 0], option=('-alpha_q', '70'))
    return octets, zone


def rentrer(corps, zone):
    """Déplacements des points de la tête pour chaque coupe : { nom: (rangs, déplacements) }. corps : heros_nu()."""
    tete = np.nonzero(corps['piece'] == 0)[0]; p = corps['p']; uv = corps['uv'][tete] * [2, 1]; q = np.clip((uv * TAILLE).astype(int), 0, TAILLE - 1); large = flou(zone.astype('float32'), 10); part = np.zeros(len(p)); part[tete] = large[q[:, 1], q[:, 0]] * (p[tete, 1] > 1.56)
    _, inv = np.unique(np.round(p, 5), axis=0, return_inverse=True); inv = inv.ravel(); n = inv.max() + 1; compte = np.bincount(inv, minlength=n); moyenne = lambda v: np.stack([np.bincount(inv, v[:, k], n) for k in range(v.shape[1])], 1) / compte[:, None]; P, W = moyenne(p), moyenne(part[:, None])[:, 0]
    t = inv[corps['t'][corps['piece'][corps['t'][:, 0]] == 0]]; e = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0); e = e[e[:, 0] != e[:, 1]]; voisins = np.bincount(e.ravel(), minlength=n); centre = np.array([0, 1.690, 0.012]); sorties = {}
    for nom, epais in VOLUME.items():
        Q = P.copy(); w = np.clip(W * 1.4 - 0.2, 0, 1); garde = 1 - doux(P[:, 1], DESSUS - 0.03, DESSUS + 0.01) if nom == 'degrade' else np.ones(n); sens = P - centre; sens /= np.maximum(np.linalg.norm(sens, axis=1, keepdims=True), 1e-6); Q -= sens * (epais * w * garde * (1 - 0.6 * doux(P[:, 1], 1.74, 1.79)))[:, None]
        for tour in range(16):      # lisse les paquets de mèches modelés, sans toucher à la peau ; un tour sur deux regonfle, pour garder le volume
            s = np.zeros_like(Q)
            for a, b in ((0, 1), (1, 0)): np.add.at(s, e[:, a], Q[e[:, b]])
            Q += (s / np.maximum(voisins, 1)[:, None] - Q) * ((0.5 if tour % 2 == 0 else -0.52) * w * garde)[:, None] * (voisins > 0)[:, None]
        delta = (Q - P)[inv]; delta[corps['piece'] != 0] = 0; i = np.nonzero(np.abs(delta).max(1) > 5e-5)[0]; sorties[nom] = (i, delta[i])
    return sorties
