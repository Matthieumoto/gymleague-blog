"""Mouvements des personnages, calés sur les machines du jeu (repère de chaque machine : avant vers -z, sol à y = 0).

Chaque fonction reçoit le sujet et renvoie un dict : images (poses), ips, boucle, place [x, y, z, lacet] où poser le personnage
dans le repère de la machine, et pieces : ce que la machine doit faire au même instant (valeurs échantillonnées).
"""
import numpy as np

from gens_commun import RANG, lire_clip, rotation
from gens_pose import AVANT, X, Y, Z, Pose, depuis_clip, unitaire

IPS = 20
DROIT = np.eye(3)
r = np.radians
v = lambda *a: np.array(a, float)
melange = lambda a, b, k: a + (b - a) * k


def doux(k):
    k = np.clip(k, 0, 1)
    return k * k * (3 - 2 * k)


def aller_retour(p, monte=0.42, haut=0.08, descend=0.42):
    """Courbe d'une répétition : 0 -> 1 -> 0, avec un temps d'arrêt en haut."""
    if p < monte: return doux(p / monte)
    if p < monte + haut: return 1.0
    return 1 - doux((p - monte - haut) / descend)


def cotes(s):
    return (('L', -1), ('R', 1))


# --- mouvements de la bibliothèque Rocketbox ----------------------------------------------------------------------------
def source(s, nom, sur_place=False, debut=0, fin=None):
    c = lire_clip(nom); R, T = c['r'][debut:fin], c['t'][debut:fin].copy(); n = len(R); vitesse = 0.0
    if sur_place:   # avance retirée : c'est le jeu qui déplace le personnage
        pas = (T[-1, 0] - T[0, 0]) / (n - 1); vitesse = float(np.hypot(pas[0], pas[2]) * 30); T -= (np.arange(n)[:, None] * pas * [1, 0, 1])[:, None]
    T -= [T[:, 0, 0].mean(), 0, 0]
    if not sur_place: T -= [0, 0, T[:, 0, 2].mean()]
    return [depuis_clip(s, a, b) for a, b in zip(R, T)], vitesse


def bloquer_pieds(im, vitesse, ips=30, fondu=4):
    """Pied posé = immobile sur le sol : corrige la cheville par cinématique inverse, avec un fondu avant et après l'appui."""
    n = len(im) - 1
    for c in 'LR':
        p = np.array([q.pos(f'{c}Toe0') for q in im[:n]]); vz = (np.roll(p[:, 2], -1) - p[:, 2]) * ips - vitesse; vz[-1] = vz[-2]; pose = (p[:, 1] < p[:, 1].min() + 0.014) & (np.abs(vz) < 0.5)
        if not pose.any() or pose.all(): continue
        debut = max((i for i in range(n) if pose[i] and not pose[i - 1]), key=lambda i: next(k for k in range(1, n + 1) if not pose[(i + k) % n])); long = next(k for k in range(1, n + 1) if not pose[(debut + k) % n])
        sol = np.array([p[(debut + k) % n] - [0, 0, vitesse * k / ips] for k in range(long)]); fixe = sol[long // 4:max(long // 4 + 1, 3 * long // 4)].mean(0); ecart = np.zeros((n, 3))
        for k in range(-fondu, long + fondu):
            j = int(np.clip(k, 0, long - 1)); poids = doux(1 - max(0, -k, k - long + 1) / (fondu + 1)); ecart[(debut + k) % n] = (fixe - sol[j]) * [1, 0, 1] * poids
        for i in range(n):
            if np.abs(ecart[i]).max() > 1e-5:
                q = im[i]; genou = q.pos(f'{c}Calf') - (q.pos(f'{c}Thigh') + q.pos(f'{c}Foot')) / 2; pied, bout = q.rot(f'{c}Foot'), q.rot(f'{c}Toe0'); q.jambe(c, q.pos(f'{c}Foot') + ecart[i], genou, pied); q.fixer(f'{c}Toe0', bout)
    haut = np.median([min(q.pos('LToe0')[1], q.pos('RToe0')[1]) for q in im]) - im[0].s.T[RANG['LToe0']][1]     # semelles ramenées au sol
    for q in im[:n]: q.bassin = q.bassin - [0, np.clip(haut, 0, 0.02), 0]
    im[-1] = Pose(im[0].s, im[0].bassin, im[0].A)
    return im


def marche(s):
    im, vit = source(s, {'h': 'm_walk_neutral_03', 'f': 'f_walk_neutral_02'}[s.sexe], True); bloquer_pieds(im, vit)
    return {'images': im, 'ips': 30, 'boucle': True, 'vitesse': vit}


def tapis(s):
    im, vit = source(s, {'h': 'm_run_slow_01', 'f': 'f_run_slow_01'}[s.sexe], True); bloquer_pieds(im, vit, fondu=3)
    return {'images': im, 'ips': 30, 'boucle': True, 'vitesse': vit, 'place': [0, 0.28, 0.12, 0]}


def attente(s):
    return {'images': source(s, {'h': 'm_idle_neutral_01', 'f': 'f_idle_neutral_01'}[s.sexe])[0], 'ips': 30, 'boucle': True}


def attente2(s):
    return {'images': source(s, {'h': 'm_idle_neutral_09', 'f': 'f_idle_neutral_03'}[s.sexe])[0], 'ips': 30, 'boucle': True}


def salut(s):
    return {'images': source(s, {'h': 'm_wave_01', 'f': 'f_wave_01'}[s.sexe])[0], 'ips': 30, 'boucle': False}


def respire(s, secondes, n=None):
    """Attente calme rééchantillonnée : base vivante sous un geste posé."""
    im = source(s, {'h': 'm_idle_breathe_02', 'f': 'f_idle_breathe_02'}[s.sexe])[0]; n = n or int(secondes * IPS)
    return [Pose(s, im[i].bassin, im[i].A) for i in np.linspace(0, len(im) - 1, n).round().astype(int)]


# --- gestes debout ------------------------------------------------------------------------------------------------------
def badge(s):
    """Présente une carte au lecteur de la borne : lecteur à 1,02 m de haut, à 0,46 m devant soi. Un aller et retour."""
    n = int(2.6 * IPS); im = respire(s, 2.6, n + 1); lecteur = v(0.02, 1.045, -0.46)
    for i, p in enumerate(im):
        k = doux(min(i / (0.32 * n), (n - i) / (0.34 * n))); bas, main0 = p.pos('RHand'), p.rot('RHand'); coude0 = p.pos('RForearm') - p.pos('RUpperArm')
        poignet = melange(bas, lecteur - v(-0.03, 0.01, -0.135), k) + v(0.05, 0.02, -0.05) * np.sin(np.pi * k); vise = p.main('R', v(-0.55, 0.75, 0.1), v(-0.22, 0.10, -1))
        q = main0 if k < 1e-3 else _entre(main0, vise, k); p.bras('R', poignet, melange(unitaire(coude0), v(0.45, -1, 0.25), k), q); p.fermer('R', 0.55 * k)
    return {'images': im, 'ips': IPS, 'boucle': False, 'pieces': {'carte': [round(float(doux(min(j / 23 / 0.32, (1 - j / 23) / 0.34))), 3) for j in range(24)]}}


def comptoir(s):
    """Debout face au comptoir (plateau à 1,05 m, bord à 0,27 m devant soi) : avant-bras droit posé, main gauche à plat."""
    im = respire(s, 10); T = 1.055
    for i, p in enumerate(im):
        t = i / (len(im) - 1) * 2 * np.pi; souple = 0.004 * np.sin(2 * t); b = p.bassin + v(0.012 * np.sin(t), -0.012, -0.035); p.tronc(b, rotation(Y, r(-3)) @ rotation(X, r(-5)), 9 + 0.5 * np.sin(2 * t), 0, -8 + 1.5 * np.sin(t), 3 * np.sin(t + 0.6))
        for c, x in cotes(s): p.jambe(c, v(x * (0.105 if s.sexe == 'f' else 0.125), s.jambe + 0.0, -0.045 if c == 'L' else 0.06), v(x * 0.15, 0, -1), rotation(Y, -x * r(9)))
        p.bras('R', v(0.130, T + 0.048, -0.375 + souple), v(0.80, -0.50, 0.40), p.main('R', v(-0.42, 0.04, 0.90), v(-0.90, -0.05, -0.42))); p.fermer('R', 0.12)
        p.bras('L', v(-0.235, T + 0.052, -0.355 + souple), v(-0.75, -0.75, 0.4), p.main('L', v(0.95, 0.03, 0.30), v(0.28, -0.10, -1))); p.fermer('L', 0.06)
    return {'images': im, 'ips': IPS, 'boucle': True}


def _entre(a, b, k):
    """Rotation à mi-chemin entre deux rotations."""
    q = b @ a.T; ang = np.arccos(np.clip((np.trace(q) - 1) / 2, -1, 1))
    if ang < 1e-5: return b
    axe = v(q[2, 1] - q[1, 2], q[0, 2] - q[2, 0], q[1, 0] - q[0, 1])
    return rotation(axe, ang * k) @ a


# --- machines -------------------------------------------------------------------------------------------------------------
def _boucle(duree, pose, pieces=()):
    n = max(8, int(round(duree * IPS))); im = [pose(i / n) for i in range(n)]
    return {'images': im + [Pose(im[0].s, im[0].bassin, im[0].A)], 'ips': IPS, 'boucle': True, 'pieces': {k: [_rond(f(j / 24)) for j in range(25)] for k, f in dict(pieces).items()}}


def _rond(x):
    return round(float(x), 4) if np.isscalar(x) else [round(float(q), 4) for q in x]


def developpe(s):
    """Banc : coussin de z = -0,575 à 0,625, dessus à 0,47 m ; tête côté -z, yeux sous la barre, pieds au sol."""
    f = s.sexe == 'f'; couche = np.stack([-X, -Z, -Y], 1); bassin = v(0, 0.472 + (0.108 if f else 0.122), 0.395 if f else 0.420); demi = 0.40 if f else 0.445
    epaule = bassin[2] - (s.T[RANG['LUpperArm']][1] - s.hanche); portee = (s.l('LUpperArm', 'LForearm') + s.l('LForearm', 'LHand')) * 0.985; haut_y = (0.486 if f else 0.530) + np.sqrt(portee ** 2 - (demi - (0.174 if f else 0.212)) ** 2) + 0.079   # bras tendus sans forcer
    haut, bas = v(0, haut_y, epaule - 0.015), v(0, 0.472 + (0.245 if f else 0.262), epaule + 0.115)
    barre = lambda p: melange(bas, haut, aller_retour(p, 0.40, 0.12, 0.42)) + v(0, 0, 0)

    def pose(p):
        q = Pose(s); k = aller_retour(p, 0.40, 0.12, 0.42); q.tronc(bassin + v(0, 0.004, 0), couche @ rotation(X, r(4)), -6 + 1.2 * (1 - k), 0, 9); g = barre(p)
        for c, x in cotes(s):   # couché, la gauche de la personne est à droite de l'image (x > 0)
            q.jambe(c, v(-x * 0.27, s.jambe, bassin[2] + 0.30), v(-x * 0.45, 1, 0.55), rotation(Y, np.pi + x * r(20)))
            q.saisir(c, g + v(-x * demi, 0, 0), v(x, 0, 0), v(-x * 1.0, -0.55, 0.55), casse=-8)
        return q
    return _boucle(2.8, pose, {'barre': lambda p: barre(p)[1:]})


def velo(s):
    """Vélo droit : selle à 0,965 m, pédalier (0, 0,34, 0,03), manivelles de 0,17 m, guidon (±0,236 ; 1,128 ; -0,20)."""
    f = s.sexe == 'f'; selle = v(0, 0.965 + 0.072, 0.355 if f else 0.375)

    def pose(p):
        q = Pose(s); a = 2 * np.pi * p; q.tronc(selle + v(0.006 * np.sin(a), 0.002 * np.cos(2 * a), 0), rotation(Z, r(1.6) * np.sin(a)) @ rotation(X, r(-17)), 17, 0, -22)
        for c, x in cotes(s):
            b = a + (np.pi if c == 'L' else 0); pedale = v(x * 0.150, 0.34 - 0.17 * np.sin(b) + 0.016, 0.03 - 0.17 * np.cos(b)); pointe = r(-9 - 11 * np.cos(b + 0.9)); pied = rotation(X, pointe); T = s.T; avant_pied = T[RANG[f'{c}Toe0']] * [1, 0, 1] + v(0, 0, 0.012)
            q.jambe(c, pedale - pied @ (avant_pied - T[RANG[f'{c}Foot']]), v(x * 0.10, 0.2, -1), pied); q.saisir(c, v(x * 0.236, 1.128, -0.20), v(0, 0.28, -0.96), v(x * 0.7, -0.8, 0.5), casse=0, serre=0.95)
        return q
    return _boucle(0.85, pose, {'pedalier': lambda p: -2 * np.pi * p})


def pecs(s):
    """Pec deck : assise à 0,495 m, dossier incliné, bras de machine autour de (±0,13 ; -0,10), poignées verticales à 1,075 m."""
    f = s.sexe == 'f'; bassin = v(0, 0.495 + (0.098 if f else 0.092), -0.235 if f else -0.222); ferme = 1.12; angle = lambda p: ferme * aller_retour(p, 0.40, 0.10, 0.42)

    def pose(p):
        q = Pose(s); th = angle(p); q.tronc(bassin, rotation(X, r(7)), 2 + 2 * th, 0, 4)
        for c, x in cotes(s):
            q.jambe(c, v(x * 0.19, s.jambe, bassin[2] - 0.40), v(x * 0.28, 0.5, -1), rotation(Y, -x * r(12))); g = v(0.13, 1.075, -0.10) + rotation(Y, th) @ v(0.41, 0, -0.237); q.saisir(c, g * [x, 1, 1], Y, v(x * 1.0, -0.42, 0.45), casse=4)
        return q
    return _boucle(3.0, pose, {'bras': angle, 'pile': lambda p: 0.30 * angle(p) / 1.25})


def tirage(s):
    """Tirage vertical : assise à 0,50 m, appuie-cuisses à 0,66 m, bras de machine autour de (y 1,70 ; z 0,42), débattement -0,70 rad."""
    f = s.sexe == 'f'; bassin = v(0, 0.499 + (0.098 if f else 0.092), -0.110); debut = -0.25 if f else -0.075; angle = lambda p: debut + (-0.68 - debut) * aller_retour(p, 0.40, 0.08, 0.42)

    def pose(p):
        q = Pose(s); th = angle(p); k = (th - debut) / (-0.68 - debut); q.tronc(bassin, rotation(X, r(3 + 5 * k)), 3 - 6 * k, 0, -5 + 5 * k)
        for c, x in cotes(s):
            q.jambe(c, v(x * 0.185, s.jambe, -0.545), v(x * 0.2, 0.6, -1), rotation(Y, -x * r(8))); g = v(0.515, 1.70, 0.42) + rotation(X, th) @ v(-0.125, 0.008, -0.806); q.saisir(c, g * [x, 1, 1], v(-x, 0, 0), v(x * 0.9, -1, 0.15), casse=0)
        return q
    return _boucle(3.0, pose, {'bras': angle})


def legcurl(s):
    """Leg curl assis : genoux dans l'axe (0,655 ; -0,15), chevilles à 0,39 m de l'axe, mains sur l'arceau, dossier à 15°."""
    f = s.sexe == 'f'; bassin = v(0, 0.594 + (0.094 if f else 0.088), 0.262 if f else 0.238); angle = lambda p: -1.42 * aller_retour(p, 0.38, 0.08, 0.44)

    def pose(p):
        q = Pose(s); th = angle(p); k = th / -1.42; q.tronc(bassin, rotation(X, r(19)), 7 + 2 * k, 0, 9)
        for c, x in cotes(s):
            ch = v(x * 0.095, 0.655, -0.15) + rotation(X, th) @ v(0, 0.0, -0.392); q.jambe(c, ch, v(x * 0.02, 1, -0.25), rotation(X, th + r(82))); q.saisir(c, v(x * 0.118, 0.934, -0.045), v(-x, 0, 0), v(x * 0.9, -0.7, 0.5), casse=0)
        return q
    return _boucle(3.0, pose, {'bras': angle})


# --- charges libres, debout face au rangement -----------------------------------------------------------------------------
def curl(s):
    """Curl alterné aux haltères : bras le long du corps, puis flexion en tournant la paume vers l'épaule."""
    f = s.sexe == 'f'; im = respire(s, 3.6, 72)

    def pose(p, q):
        for c, x in cotes(s):
            k = aller_retour((p + (0.5 if c == 'L' else 0)) % 1, 0.24, 0.03, 0.26) if (p + (0.5 if c == 'L' else 0)) % 1 < 0.53 else 0.0
            ep = q.pos(f'{c}UpperArm'); a = r(6 + 128 * k); l1, l2 = s.l('LUpperArm', 'LForearm'), s.l('LForearm', 'LHand') + 0.08; coude = ep + v(x * 0.055, -l1 * 0.985, -0.03 - 0.03 * k); g = coude + v(x * 0.03 * (1 - k), -np.cos(a), -np.sin(a)) * l2; ecart = v(x * (0.035 if f else 0.030), 0, 0) * (1 - k)
            pouce = unitaire(melange(v(0, 0.15, -1), v(x * 0.95, 0.25, 0.1), doux(k * 1.5))); q.saisir(c, g + ecart, pouce, v(x * 0.35, -1, 0.45), casse=2 + 8 * k)
        return q
    im = [pose(i / 71, q) for i, q in enumerate(im)]; im[-1] = Pose(s, im[0].bassin, im[0].A)
    return {'images': im, 'ips': IPS, 'boucle': True}


def swing(s):
    """Swing kettlebell à deux mains : charnière de hanches, dos plat, la cloche passe entre les cuisses puis monte à la poitrine."""
    f = s.sexe == 'f'

    def pose(p):
        k = 0.5 - 0.5 * np.cos(2 * np.pi * p); m = doux(k); q = Pose(s); flex = 1 - m; h = s.hanche; pli = 52 * flex; b = v(0, h - 0.012 - 0.085 * flex, 0.015 + 0.150 * flex); q.tronc(b, rotation(X, -r(pli)), 6 * flex - 3 * m, 0, -30 * flex + 2)
        for c, x in cotes(s): q.jambe(c, v(x * 0.235, s.jambe, 0.02), v(x * 0.38, 0, -1), rotation(Y, -x * r(16)))
        ep = (q.pos('LUpperArm') + q.pos('RUpperArm')) / 2; tot = s.l('LUpperArm', 'LForearm') + s.l('LForearm', 'LHand') + 0.055; a = r(melange(-27, 84, m)) ; d = v(0, -np.cos(a), -np.sin(a)); g = ep + d * tot * 0.985
        for c, x in cotes(s): q.saisir(c, g + v(x * 0.046, 0, 0), v(-x, 0, 0), v(x * 0.8, -0.3 * m, 0.35 + 0.6 * m), casse=0, serre=0.95)
        q.cloche = [float(z) for z in (*g[1:], a)]
        return q
    return _boucle(1.7, pose, {'cloche': lambda p: pose(p).cloche})


def portage(s):
    """Portage : marche, bras tendus, une charge dans chaque main ; épaules basses, buste gainé."""
    m = marche(s); im = m['images']; n = len(im)
    for i, q in enumerate(im):
        t = 2 * np.pi * i / (n - 1); base = q.rot('Pelvis'); q.tronc(q.bassin + v(0, -0.004, 0), melange_rot(base, DROIT, 0.35), 1, 0, 0)
        for c, x in cotes(s):
            ep = q.pos(f'{c}UpperArm'); tot = s.l('LUpperArm', 'LForearm') + s.l('LForearm', 'LHand') + 0.07; bal = 0.045 * np.sin(t + (0 if c == 'R' else np.pi)); g = ep + v(x * 0.085, -np.sqrt(tot ** 2 * 0.972 - 0.085 ** 2), -0.02 + bal); q.saisir(c, g, v(0, 0.05, -1), v(x * 0.35, -0.2, 1), casse=0)
    im[-1] = Pose(s, im[0].bassin, im[0].A)
    return {**m, 'images': im}


def melange_rot(a, b, k):
    return _entre(a, b, k)


MOUVEMENTS = {'marche': marche, 'attente': attente, 'attente2': attente2, 'salut': salut, 'badge': badge, 'comptoir': comptoir, 'course': tapis, 'velo': velo, 'developpe': developpe, 'pecs': pecs, 'tirage': tirage, 'legcurl': legcurl, 'curl': curl, 'swing': swing, 'portage': portage}
assert AVANT[2] == -1
