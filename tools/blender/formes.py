"""Formes de base des modèles de Gym Tycoon : tubes, blocs arrondis, pièces tournées, tôles, coussins, disques.

Repère : celui de Three.js. x à droite, y vertical, l'avant de la machine vers -z, en mètres.
Chaque pièce porte ses UV en mètres et ses numéros d'îlots ; la mise à l'échelle se fait dans commun.py.
"""
import math

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon

TAU = 2 * math.pi

# --- Pièces : sommets, faces, UV en mètres, îlots -----------------------------------------------------------------

class Piece:
    """Morceau de maillage. `uv` contient un tableau par face, `ilot` un numéro par face."""

    def __init__(self, sommets, faces, uv, ilot):
        self.v = np.asarray(sommets, dtype=float).reshape(-1, 3)
        self.f, self.uv, self.ilot = list(faces), list(uv), list(ilot)

    def copie(self):
        return Piece(self.v.copy(), self.f, self.uv, self.ilot)

    def place(self, x=0.0, y=0.0, z=0.0):
        p = self.copie()
        p.v = p.v + np.array([x, y, z])
        return p

    def tourne(self, axe, angle):
        p = self.copie()
        p.v = p.v @ np.array(Matrix.Rotation(angle, 3, axe.upper())).T
        return p

    def volume(self):
        c = self.v.mean(axis=0)
        total = 0.0
        for f in self.f:
            p = self.v[list(f)] - c
            for k in range(1, len(f) - 1):
                total += np.dot(p[0], np.cross(p[k], p[k + 1]))
        return total / 6

    def oriente(self):
        """Retourne les faces d'une pièce fermée si ses normales regardent vers l'intérieur."""
        return self.retourne() if self.volume() < 0 else self

    def retourne(self):
        return Piece(self.v, [tuple(reversed(f)) for f in self.f], [u[::-1] for u in self.uv], self.ilot)


def assemble(*pieces):
    v, f, uv, ilot, nv, ni = [], [], [], [], 0, 0
    for p in pieces:
        v.append(p.v)
        f += [tuple(i + nv for i in face) for face in p.f]
        uv += p.uv
        ilot += [i + ni for i in p.ilot]
        nv += len(p.v)
        ni += max(p.ilot, default=-1) + 1
    return Piece(np.concatenate(v), f, uv, ilot)


def nappe(points, u, v, boucle=False, ilots=None):
    """Grille de points (lignes, colonnes, 3). `boucle` referme les colonnes : u et v ont alors une colonne de plus.
    Une ligne réduite à un point (pôle) devient un seul sommet."""
    points = np.asarray(points, dtype=float)
    m, n = points.shape[:2]
    sommets, index = [], np.zeros((m, n + 1), dtype=int)
    for i in range(m):
        pole = np.ptp(points[i], axis=0).max() < 1e-9
        for j in range(n):
            if pole and j:
                index[i, j] = index[i, 0]
                continue
            index[i, j] = len(sommets)
            sommets.append(points[i, j])
        index[i, n] = index[i, 0]
    faces, uv, ilot = [], [], []
    for i in range(m - 1):
        for j in range(n if boucle else n - 1):
            coins = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
            face, coord = [], []
            for a, b in coins:
                if index[a, b] in face:
                    continue
                face.append(int(index[a, b]))
                coord.append((u[a, b], v[a, b]))
            if len(face) < 3:
                continue
            faces.append(tuple(face))
            uv.append(np.array(coord))
            ilot.append(0 if ilots is None else ilots[i])
    return Piece(sommets, faces, uv, ilot)


def cumul(points, ferme=False):
    """Longueur cumulée le long d'une suite de points."""
    p = np.asarray(points, dtype=float)
    if ferme:
        p = np.vstack([p, p[:1]])
    return np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])


def section_arrondie(largeur, hauteur, rayon, n=3):
    """Contour fermé d'un rectangle à coins arrondis, n segments par coin, centré sur 0."""
    rayon = min(rayon, largeur / 2 - 1e-5, hauteur / 2 - 1e-5)
    a, b, pts = largeur / 2 - rayon, hauteur / 2 - rayon, []
    for k, (cx, cy) in enumerate([(a, b), (-a, b), (-a, -b), (a, -b)]):
        for i in range(n + 1):
            t = (k + i / n) * math.pi / 2
            pts.append((cx + rayon * math.cos(t), cy + rayon * math.sin(t)))
    return np.array(pts)


def cercle(rayon, n):
    return np.array([(rayon * math.cos(TAU * i / n), rayon * math.sin(TAU * i / n)) for i in range(n)])


def _reperes(chemin, haut):
    """Repères le long d'un chemin par transport parallèle : pas de vrille dans les coudes."""
    p = np.asarray(chemin, dtype=float)
    tang = np.gradient(p, axis=0)
    tang /= np.linalg.norm(tang, axis=1)[:, None]
    n = np.asarray(haut, dtype=float)
    reperes = []
    for t in tang:
        n = n - np.dot(n, t) * t
        n /= np.linalg.norm(n)
        reperes.append((np.cross(n, t), n))
    return reperes


def balayage(chemin, sections, haut=(0, 1, 0), bouchons=True, tour_entier=0.0, sans_v=False):
    """Tube : une section (ou une par station) balayée le long d'un chemin. `tour_entier` : taille de carreau à
    répéter un nombre entier de fois autour du tube, pour ne laisser aucune couture."""
    chemin = np.asarray(chemin, dtype=float)
    m = len(chemin)
    secs = [np.asarray(sections)] * m if np.ndim(sections[0][0]) == 0 else [np.asarray(s) for s in sections]
    pts = np.array([[c + s[0] * dx + s[1] * dy for s in sec]
                    for c, sec, (dx, dy) in zip(chemin, secs, _reperes(chemin, haut))])
    ref = cumul(max(secs, key=lambda s: cumul(s, True)[-1]), True)
    if tour_entier:
        ref = ref / ref[-1] * max(1, round(ref[-1] / tour_entier)) * tour_entier
    long = np.max([cumul(pts[:, j]) for j in range(pts.shape[1])], axis=0) if not sans_v else cumul(chemin)
    n = pts.shape[1]
    corps = nappe(pts, np.tile(ref, (m, 1)), np.tile(long[:, None], (1, n + 1)), boucle=True)
    if not bouchons:
        return corps
    corps.f += [tuple(range(n))[::-1], tuple(range((m - 1) * n, m * n))]
    corps.uv += [np.array(secs[0])[::-1], np.array(secs[-1])]
    corps.ilot += [1, 2]
    return corps.oriente()


def tube(a, b, largeur=0.06, hauteur=0.06, rayon=0.008, haut=(0, 1, 0), n=2):
    """Tube droit à section rectangulaire arrondie, du point a au point b. Bouts ouverts : embout ou soudure les cachent."""
    return balayage([a, b], section_arrondie(largeur, hauteur, rayon, n), haut, bouchons=False)


def bloc(lx, ly, lz, rayon=0.004, coin=None, n=1, crans=1):
    """Boîte aux arêtes arrondies, centrée sur 0. `coin` : rayon des angles vus dans l'axe z."""
    coin = max(rayon, coin or rayon)
    stations = [(-lz / 2 + rayon * (1 - math.cos(k / crans * math.pi / 2)),
                 rayon * (1 - math.sin(k / crans * math.pi / 2))) for k in range(crans + 1)]
    stations += [(-z, r) for z, r in stations[::-1]]
    secs = [section_arrondie(lx - 2 * r, ly - 2 * r, max(coin - r, 1e-4), n) for _, r in stations]
    return balayage([(0, 0, z) for z, _ in stations], secs)


def tour(profil, segments=32, carreau_m=0.2, plan=False, depart=0.0):
    """Pièce tournée autour de l'axe y. `profil` : liste (rayon, y) du bas vers le haut, fermée sur l'axe ou sur
    elle-même. `carreau_m` : nombre entier de carreaux autour (0 : taille réelle). `plan` : les faces horizontales
    sont dépliées à plat (fonte) au lieu d'un brossage circulaire (acier)."""
    prof = np.asarray(profil, dtype=float)
    ang = depart + np.arange(segments) / segments * TAU
    pts = np.stack([np.outer(prof[:, 0], np.cos(ang)), np.tile(prof[:, 1:2], (1, segments)),
                    -np.outer(prof[:, 0], np.sin(ang))], axis=2)
    perimetre = TAU * prof[:, 0].max()
    if carreau_m:
        perimetre = max(1, round(perimetre / carreau_m)) * carreau_m
    u = np.tile(np.arange(segments + 1) / segments * perimetre, (len(prof), 1))
    v = np.tile(cumul(prof)[:, None], (1, segments + 1))
    pas = np.diff(prof, axis=0)
    plat = [plan and abs(d[1]) < 0.6 * abs(d[0]) for d in pas]
    ilots, k = [], 0
    for i, p in enumerate(plat):
        k += int(i > 0 and p != plat[i - 1])
        ilots.append(k)
    piece = nappe(pts, u, v, boucle=True, ilots=ilots)
    if plan:
        a_plat = {ilots[i] for i, p in enumerate(plat) if p}
        piece.uv = [piece.v[list(f)][:, [0, 2]] if i in a_plat else c
                    for f, c, i in zip(piece.f, piece.uv, piece.ilot)]
    return piece.oriente()


def _decale(contour, d):
    """Décale un contour fermé vers l'intérieur (d > 0) ou vers l'extérieur, en gardant le nombre de points."""
    p = np.asarray(contour, dtype=float)
    a, b = p - np.roll(p, 1, axis=0), np.roll(p, -1, axis=0) - p
    na = np.stack([-a[:, 1], a[:, 0]], 1) / np.linalg.norm(a, axis=1)[:, None]
    nb = np.stack([-b[:, 1], b[:, 0]], 1) / np.linalg.norm(b, axis=1)[:, None]
    n = na + nb
    n /= np.maximum(0.35, (n * na).sum(axis=1))[:, None]
    x, y = p[:, 0], p[:, 1]
    sens = np.sign((x * np.roll(y, -1) - np.roll(x, -1) * y).sum())
    return p + n * d * sens


def plaque(contour, epaisseur, biseau=0.0015, trous=(), chant=True):
    """Tôle découpée dans le plan xy, épaisseur selon z, arêtes cassées, trous possibles.
    `chant=False` : le bord extérieur, caché par une autre pièce, n'est pas construit."""
    sommets, faces, uv, ilot, anneaux = [], [], [], [], []
    for k, c in enumerate([contour, *trous]):
        c = np.asarray(c, dtype=float)
        retrait = -biseau if k else biseau * chant     # bord caché : la face va jusqu'au contour
        plans = [(-epaisseur / 2, retrait), (-epaisseur / 2 + biseau, 0), (epaisseur / 2 - biseau, 0), (epaisseur / 2, retrait)]
        pts = np.array([np.column_stack([_decale(c, r), np.full(len(c), z)]) for z, r in plans])
        tour_c = np.tile(cumul(c, True), (4, 1))
        haut_c = np.tile(cumul([(0, z, r) for z, r in plans])[:, None], (1, len(c) + 1))
        paroi = nappe(pts, tour_c, haut_c, boucle=True)
        ref = np.asarray(c)
        aire = (ref[:, 0] * np.roll(ref[:, 1], -1) - np.roll(ref[:, 0], -1) * ref[:, 1]).sum()
        if (aire < 0) != (k > 0):
            paroi = paroi.retourne()
        d = len(sommets)
        sommets += list(paroi.v)
        if k or chant:
            faces += [tuple(i + d for i in f) for f in paroi.f]
            uv += paroi.uv
            ilot += [k + 2] * len(paroi.f)
        anneaux.append((d, len(c)))
    for face, (rang, sens) in enumerate([(0, -1), (3, 1)]):
        ids = [[d + rang * n + i for i in range(n)] for d, n in anneaux]
        plats = sum(ids, [])
        for t in tessellate_polygon([[Vector(sommets[i]) for i in a] for a in ids]):
            tri = [plats[i] for i in t]
            p = np.array([sommets[i][:2] for i in tri])
            aire = np.cross(np.append(p[1] - p[0], 0), np.append(p[2] - p[0], 0))[2]
            if abs(aire) < 1e-12:
                continue
            tri = tri if aire * sens > 0 else tri[::-1]
            faces.append(tuple(tri))
            uv.append(np.array([sommets[i][:2] for i in tri]))
            ilot.append(face)
    return Piece(sommets, faces, uv, ilot)


# --- Petites pièces de machine ------------------------------------------------------------------------------------

def boulon(rayon=0.008, saillie=0.006, segments=8):
    """Vis à tête bombée, axe y, posée sur y = 0. Le dessous, caché, reste ouvert."""
    r, h = rayon, saillie
    return tour([(r, -0.001), (r, h * 0.35), (r * 0.62, h), (0, h * 1.05)], segments, carreau_m=0)


def cordon(largeur, hauteur, rayon=0.008, taille=0.005, n=2):
    """Cordon de soudure autour d'un tube : couché dans le plan xz, il remonte le long de y."""
    pied = section_arrondie(largeur + 2 * taille, hauteur + 2 * taille, rayon + taille, n)
    milieu = section_arrondie(largeur + 0.9 * taille, hauteur + 0.9 * taille, rayon + 0.45 * taille, n)
    tete = section_arrondie(largeur, hauteur, rayon, n)
    pts = np.array([[(x, y, -z) for x, z in s] for s, y in ((pied, 0), (milieu, 0.55 * taille), (tete, taille))])
    long = np.tile(cumul(pied, True), (3, 1))
    haut = np.tile(np.array([0, 0.8, 1.6])[:, None] * taille, (1, len(pied) + 1))
    return nappe(pts, long, haut, boucle=True)


def embout(largeur, hauteur, profondeur=0.012, rayon=0.009, n=2):
    """Bouchon de tube, axe z, base en z = 0, face vers +z."""
    c, stations = 0.0035, [(-0.004, 0.001), (0.0, 0.0), (profondeur - 0.0035, 0.0), (profondeur, 0.0035)]
    secs = [section_arrondie(largeur - 2 * r, hauteur - 2 * r, max(rayon - r, c / 2), n) for _, r in stations]
    bouchon = balayage([(0, 0, z) for z, _ in stations], secs)
    k = len(bouchon.f) - 2                             # la face cachée dans le tube n'est pas gardée
    fond = min((k, k + 1), key=lambda i: bouchon.v[list(bouchon.f[i])][:, 2].mean())
    garde = [i for i in range(len(bouchon.f)) if i != fond]
    return Piece(bouchon.v, [bouchon.f[i] for i in garde], [bouchon.uv[i] for i in garde], [bouchon.ilot[i] for i in garde])


# --- Coussin ------------------------------------------------------------------------------------------------------

def _dist_bord(x, z, l, L, r):
    """Distance au bord d'un rectangle arrondi, positive à l'intérieur."""
    qx, qz = np.abs(x) - (l / 2 - r), np.abs(z) - (L / 2 - r)
    return r - np.hypot(np.maximum(qx, 0), np.maximum(qz, 0)) - np.minimum(np.maximum(qx, qz), 0)


class Coussin:
    """Coussin gainé : dessus galbé, plis le long des coutures, passepoil, flanc et fond.
    Le dessus regarde vers y, la longueur suit z. `y = 0` est le dessous du coussin."""

    def __init__(self, largeur, longueur, flanc=0.045, galbe=0.028, coin=0.04, coutures=(), graine=3):
        self.l, self.L, self.flanc, self.galbe, self.r = largeur, longueur, flanc, galbe, coin
        self.coutures = coutures
        rng = np.random.default_rng(graine)
        self.ondes = [(rng.uniform(8, 26), rng.uniform(-14, 14), rng.uniform(0, TAU)) for _ in range(5)]
        self.phase = rng.uniform(0, TAU, 8)

    def hauteur(self, x, z):
        d = np.maximum(_dist_bord(x, z, self.l, self.L, self.r), 0)
        appui = min(0.05, self.l * 0.3)
        bord = np.sqrt(np.maximum(1 - (1 - np.minimum(d / appui, 1)) ** 2.4, 0))
        y = self.flanc + self.galbe * bord + 0.007 * (1 - (2 * x / self.l) ** 2) * bord
        for a, b, p in self.ondes:                       # mollesse de la mousse
            y = y + 0.0007 * bord * np.sin(a * x + b * z + p)
        p1, p2, p3 = self.phase[:3]
        for zc in self.coutures:
            e = np.abs(z - zc)
            irreg = 0.55 + 0.45 * np.sin(37 * x + p1 + zc * 9)
            plis = np.sin(TAU * x / 0.034 + 1.3 * np.sin(23 * x + p2) + p3)
            y = y - bord * (0.0075 * np.exp(-(e / 0.007) ** 2) + 0.004 * np.exp(-e / 0.035))
            y = y + bord * 0.0032 * irreg * plis * np.exp(-e / 0.026) * (1 - np.exp(-(e / 0.011) ** 2))
        tour_b = np.where(np.abs(x) / self.l > np.abs(z) / self.L, z, x)   # fronces au bord du passepoil
        fronce = np.sin(TAU * tour_b / 0.041 + 1.6 * np.sin(19 * tour_b + p1)) * (0.5 + 0.5 * np.sin(11 * tour_b + p2))
        return y + 0.0018 * fronce * np.exp(-((d - 0.016) / 0.012) ** 2)

    def dessus(self, colonnes=23, pas=0.036):
        t = np.linspace(-1, 1, colonnes)
        s = 0.62 * t + 0.38 * np.sin(t * math.pi / 2)
        z = list(np.linspace(-self.L / 2 + self.r, self.L / 2 - self.r, int((self.L - 2 * self.r) / pas) + 1))
        coin = [self.r * k for k in (0, 0.13, 0.38, 0.68)]
        z += [e * (self.L / 2 - c) for c in coin for e in (-1, 1)]
        for zc in self.coutures:
            z = [a for a in z if abs(a - zc) > 0.026] + [zc + e for e in (-0.022, -0.011, -0.005, 0, 0.005, 0.011, 0.022)]
        z = np.array(sorted(z))
        exc = np.maximum(np.abs(z) - (self.L / 2 - self.r), 0)
        demi = self.l / 2 - self.r + np.sqrt(np.maximum(self.r ** 2 - exc ** 2, 0))
        X, Z = demi[:, None] * s[None, :], np.tile(z[:, None], (1, colonnes))
        P = np.stack([X, self.hauteur(X, Z), Z], axis=2)
        milieu, axe = P[len(z) // 2], P[:, colonnes // 2]
        return nappe(P, np.tile(cumul(milieu), (len(z), 1)), np.tile(cumul(axe)[:, None], (1, colonnes))).retourne()

    def contour(self, par_coin=4, pas=0.06):
        """Tour du coussin vu de dessus : (x, z), avec des points réguliers sur les côtés droits."""
        c, pts = section_arrondie(self.l, self.L, self.r, par_coin), []
        for a, b in zip(c, np.roll(c, -1, axis=0)):
            n = max(1, round(np.linalg.norm(b - a) / pas))
            pts += [a + (b - a) * k / n for k in range(n)]
        return np.array(pts)

    def passepoil(self, rayon=0.0038, cotes=5, contour=None):
        c = self.contour() if contour is None else contour
        t = np.roll(c, -1, axis=0) - np.roll(c, 1, axis=0)
        n = np.stack([t[:, 1], -t[:, 0]], 1) / np.linalg.norm(t, axis=1)[:, None]
        ang = np.arange(cotes) / cotes * TAU
        P = np.array([[(x + nx * (rayon * math.cos(a) + 0.001), self.flanc + rayon * math.sin(a), z + nz * (rayon * math.cos(a) + 0.001))
                       for a in ang] for (x, z), (nx, nz) in zip(c, n)])
        P = P.transpose(1, 0, 2)
        P = np.concatenate([P, P[:1]])
        u = np.tile(cumul(c, True), (cotes + 1, 1))
        v = np.tile(np.arange(cotes + 1)[:, None] / cotes * TAU * rayon, (1, len(c) + 1))
        return _soude(nappe(P, u, v, boucle=True)).oriente()

    def flancs(self):
        c, p = self.contour(), self.phase
        rangs = [(-0.002, self.flanc), (0.0015, self.flanc * 0.62), (0.001, self.flanc * 0.28), (-0.0015, 0.004), (-0.007, 0.0)]
        long = cumul(c, True)
        pts = []
        for sortie, y in rangs:
            onde = 0.0012 * np.sin(long[:-1] * TAU / 0.13 + p[4] + y * 30) * (0.3 < y / self.flanc < 0.7)
            q = _decale(c, -(sortie + onde)[:, None])
            pts.append(np.column_stack([q[:, 0], np.full(len(q), y), q[:, 1]]))
        v = np.tile(cumul(np.array(rangs))[:, None], (1, len(c) + 1))
        paroi = nappe(np.array(pts), np.tile(long, (len(rangs), 1)), v, boucle=True)
        if np.dot(np.cross(paroi.v[1] - paroi.v[0], paroi.v[len(c)] - paroi.v[0]), [paroi.v[0][0], 0, paroi.v[0][2]]) < 0:
            return paroi.retourne()
        return paroi

    def fond(self):
        c = np.column_stack([_decale(self.contour(), 0.007), np.zeros(len(self.contour()))])[:, [0, 2, 1]]
        ordre = range(len(c)) if (c[:, 0] * np.roll(c[:, 2], -1) - np.roll(c[:, 0], -1) * c[:, 2]).sum() > 0 else range(len(c))[::-1]
        return Piece(c, [tuple(ordre)], [c[list(ordre)][:, [0, 2]]], [0])

    def points_couture(self, zc, ecart=0.0058, pas=0.0125, longueur=0.0098, large=0.0017, epais=0.0010):
        """Points de fil de part et d'autre d'une couture : petits arceaux posés sur le cuir."""
        sommets, faces, uv, ilot = [], [], [], []
        n = int((self.l - 0.014) / pas)                    # d'un passepoil à l'autre
        for rang, dz in enumerate((-ecart, ecart)):
            for k in range(n):
                x0 = (k - n / 2 + 0.5) * pas
                d = len(sommets)
                for i, (e, h) in enumerate([(-0.5, -0.0004), (0, epais), (0.5, -0.0004)]):
                    for c in (-0.5, 0.5):
                        x, z = x0 + e * longueur, zc + dz + c * large
                        sommets.append((x, float(self.hauteur(np.array(x), np.array(z))) + h, z))
                for i in (0, 2):
                    faces.append((d + i, d + i + 1, d + i + 3, d + i + 2))
                    a, b = k * pas + i / 2 * longueur / 2, k * pas + (i / 2 + 1) * longueur / 2
                    uv.append(np.array([(a, 0), (a, large), (b, large), (b, 0)]))
                    ilot.append(rang)
        return Piece(sommets, faces, uv, ilot)


def _soude(piece, tol=1e-7):
    """Fusionne les sommets confondus : la jointure d'un anneau disparaît."""
    cle, garde, renvoi = {}, [], []
    for p in piece.v:
        k = tuple(np.round(p / tol).astype(np.int64))
        if k not in cle:
            cle[k] = len(garde)
            garde.append(p)
        renvoi.append(cle[k])
    return Piece(garde, [tuple(renvoi[i] for i in f) for f in piece.f], piece.uv, piece.ilot)


# --- Disques ------------------------------------------------------------------------------------------------------

CARREAU_FONTE = 0.15            # m, copie de MATIERES dans commun.py


def disque(rayon=0.225, epaisseur=0.034, trou=0.0265, poignees=3, segments=44, jante=None):
    """Disque en fonte, axe x : jante épaisse, voile percé de poignées, moyeu. Renvoie (fonte, bague en acier).
    `jante` : côtés de la jante seule, dont on voit la silhouette."""
    tours = jante or segments
    R, e = rayon, epaisseur / 2
    ri, b = R * 0.86, 0.0045
    jante = [(ri, -e * 0.4), (ri + 0.006, -e), (R - b, -e), (R, -e + b), (R, e - b), (R - b, e), (ri + 0.006, e), (ri, e * 0.4)]
    rm = max(trou + 0.022, R * 0.24)
    moyeu = [(trou, -e * 0.96), (rm - 0.004, -e * 0.96), (rm + 0.004, -e * 0.35), (rm + 0.004, e * 0.35), (rm - 0.004, e * 0.96), (trou, e * 0.96)]
    trous = []
    r0, r1 = rm + (ri - rm) * 0.32, rm + (ri - rm) * 0.80
    for k in range(poignees):
        milieu, moyen = TAU * k / poignees + math.pi / 2 + math.pi / poignees, (r0 + r1) / 2
        haricot = section_arrondie(0.558 * TAU / poignees * moyen, r1 - r0, (r1 - r0) * 0.48, 3)
        trous.append([(moyen + y) * np.array([math.cos(milieu + x / moyen), math.sin(milieu + x / moyen)]) for x, y in haricot])
    n = segments // 2
    voile = plaque(cercle((ri + 0.002) / math.cos(math.pi / n), n), e * 0.9, 0.0025, trous, chant=False).tourne('y', math.pi / 2)
    couche = lambda p: p.tourne('z', -math.pi / 2)
    corps = assemble(couche(tour(jante, tours, CARREAU_FONTE)), couche(tour(moyeu, segments // 2, CARREAU_FONTE, plan=True)), voile)
    bague = [(trou - 0.001, -e), (trou + 0.007, -e - 0.0015), (trou + 0.009, -e * 0.9), (trou + 0.009, e * 0.9), (trou + 0.007, e + 0.0015), (trou - 0.001, e)]
    return corps, couche(tour(bague, segments // 2))


def disque_plein(rayon=0.160, epaisseur=0.028, trou=0.0265, segments=40):
    """Petit disque sans poignée, axe x, d'une seule pièce tournée. Le dos, collé au grand disque, est plat : il coûte peu."""
    R, e, b = rayon, epaisseur / 2, 0.0045
    ri, rm = R * 0.86, max(trou + 0.022, R * 0.24)
    profil = [(trou, -e * 0.96), (R - b, -e), (R, -e + b), (R, e - b), (R - b, e), (ri + 0.006, e), (ri, e * 0.45),
              (rm + 0.004, e * 0.45), (rm - 0.004, e * 0.96), (trou, e * 0.96), (trou, -e * 0.96)]
    bague = [(trou + 0.009, e * 0.9), (trou + 0.007, e + 0.0015), (trou - 0.001, e), (trou - 0.001, -e * 0.5), (trou + 0.009, e * 0.9)]
    couche = lambda p: p.tourne('z', -math.pi / 2)
    return couche(tour(profil, segments, CARREAU_FONTE, plan=True)), couche(tour(bague, 22))


def texte_plat(texte, taille, finesse=3):
    """Texte peint : lettres plates dans le plan xy, face vers +z, avec la police fournie dans Blender."""
    courbe = bpy.data.curves.new('texte', 'FONT')
    courbe.body, courbe.size, courbe.resolution_u = texte, taille, finesse
    courbe.align_x, courbe.align_y = 'CENTER', 'CENTER'
    obj = bpy.data.objects.new('texte', courbe)
    maillage = bpy.data.meshes.new_from_object(obj)
    v = np.array([p.co[:] for p in maillage.vertices])
    faces = [tuple(p.vertices) if p.normal.z > 0 else tuple(p.vertices)[::-1] for p in maillage.polygons]
    bpy.data.objects.remove(obj)
    bpy.data.curves.remove(courbe)
    bpy.data.meshes.remove(maillage)
    return Piece(v, faces, [v[list(f)][:, :2] for f in faces], [0] * len(faces))
