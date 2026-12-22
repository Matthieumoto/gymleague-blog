"""Socle de la rue vue par la vitrine : matières, repères, maillage à attributs, panneaux de lumière précalculée.

Repère de dessin, vu depuis la salle : u vers la droite, v vers le haut, w vers la salle ; la vitrine est le plan w = 0 et la rue
s'étend vers w < 0. `d` désigne la profondeur dans la rue (d = -w). Conversion vers Three.js en sortie : x = -u, y = v, z = d.

Chaque face appartient soit à un panneau (grande surface plane : lumière lue dans une image, UV1), soit au détail (lumière par sommet).
Attributs par sommet : position, normale, uv (carreaux), uv1, teinte RVB, lumière (ciel, soleil, lampes, vitrines),
matière (couche, genre, lustre, hasard)."""
import math
from dataclasses import dataclass, replace

import numpy as np

from rue_cases import CASES, DECOUPES, PLANCHE

COUCHES = ('enduit', 'pierre', 'brique', 'ardoise', 'tuile', 'asphalte', 'dalles', 'paves', 'ecorce', 'menuiseries')
CARREAU = {'enduit': 2.6, 'pierre': 3.0, 'brique': 1.55, 'ardoise': 2.7, 'tuile': 2.6, 'asphalte': 2.0, 'dalles': 2.0, 'paves': 2.0, 'ecorce': 1.2}
# Genres relus par le programme de rendu (js/ui/street-shader.js).
UNI, FENETRE, VITRINE, LAMPE, CARROSSERIE, GLACE, PHARE, FEU = range(8)


def lineaire(hexa):
    c = np.array([(hexa >> d & 255) / 255 for d in (16, 8, 0)])
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


@dataclass(frozen=True)
class Matiere:
    """couche : texture. teinte : couleur moyenne réelle (0xRRVVBB). case : dessin de la planche de menuiseries, sinon motif répété."""
    couche: str
    teinte: int
    genre: int = UNI
    lustre: float = 0.0
    case: str = ''
    echelle: float = 1.0
    tourne: bool = False


def bois(case, teinte, lustre=.12):
    return Matiere('menuiseries', teinte, UNI, lustre, case)


def peint(teinte, lustre=.12, genre=UNI):
    return Matiere('menuiseries', teinte, genre, lustre, 'uni')


class Repere:
    """Repère orthonormé direct : origine et axes u, v, w exprimés dans le repère de dessin."""

    def __init__(self, o=(0, 0, 0), eu=(1, 0, 0), ev=(0, 1, 0), ew=(0, 0, 1)):
        self.o, self.m = np.array(o, float), np.array([eu, ev, ew], float)

    def p(self, u, v, w=0.0):
        return self.o + np.array((u, v, w), float) @ self.m

    def dans(self, u=0, v=0, w=0, lacet=0.0, tangage=0.0):
        """Repère fils, déplacé puis tourné : lacet autour de v (degrés, positif vers la gauche vu du dessus), tangage autour de u."""
        a, b = math.radians(lacet), math.radians(tangage)
        eu = np.array((math.cos(a), 0, -math.sin(a)))
        ew = np.array((math.sin(a), 0, math.cos(a)))
        ev = np.array((0, 1.0, 0))
        ev, ew = ev * math.cos(b) + ew * math.sin(b), ew * math.cos(b) - ev * math.sin(b)
        return Repere(self.p(u, v, w), eu @ self.m, ev @ self.m, ew @ self.m)


SOL = Repere()


class Maille:
    """Accumule des faces de trois ou quatre sommets. Chaque face garde ses propres sommets ; les doublons sont fondus à l'export."""

    def __init__(self, graine=1):
        self.p, self.n, self.uv, self.f = [], [], [], []
        self.teinte, self.mat, self.panneau = [], [], []
        self.panneaux = []
        self.fenetres = 0
        self.g = np.random.default_rng(graine)

    # --- Panneaux ---
    def ouvre(self, repere, larg, haut, finesse, nom=''):
        """Déclare un rectangle plan de larg x haut mètres, éclairé par image à `finesse` texels par mètre."""
        self.panneaux.append(dict(nom=nom, r=repere, l=larg, h=haut, finesse=finesse))
        return len(self.panneaux) - 1

    # --- Faces ---
    def face(self, points, mat, uv=None, panneau=-1, normales=None, alea=None, nuance=1.0):
        pts = np.array(points, float)
        n = np.cross(pts[1] - pts[0], pts[-1] - pts[0])
        taille = np.linalg.norm(n)
        if taille < 1e-10:
            return
        n = n / taille
        if uv is None:
            uv = self.uv_auto(pts, n, mat)
        k = len(pts)
        base = len(self.p)
        self.p.extend(pts)
        self.n.extend(normales if normales is not None else [n] * k)
        self.uv.extend(np.array(uv, float))
        t = lineaire(mat.teinte) * nuance
        self.teinte.extend([t] * k)
        r = self.g.random() if alea is None else alea
        self.mat.extend([(COUCHES.index(mat.couche), mat.genre, mat.lustre, r)] * k)
        self.panneau.extend([panneau] * k)
        self.f.append(tuple(range(base, base + k)))

    def uv_auto(self, pts, n, mat):
        """Projection à l'échelle réelle sur le plan le plus proche ; une case de menuiserie s'étire sur la face."""
        if mat.couche == 'menuiseries':
            return self.uv_case(mat.case, len(pts))
        t = CARREAU[mat.couche] * mat.echelle
        ax = np.abs(n)
        if ax[1] >= max(ax[0], ax[2]):
            a, b = pts[:, 0], pts[:, 2]
        elif ax[2] >= ax[0]:
            a, b = pts[:, 0], pts[:, 1]
        else:
            a, b = pts[:, 2], pts[:, 1]
        # Une façade tournée garde l'échelle : longueur mesurée le long de la face.
        if ax[1] < .5:
            l = np.array((n[2], 0, -n[0]))
            l = l / max(np.linalg.norm(l), 1e-9)
            a = pts @ l
        return np.stack((b, a) if mat.tourne else (a, b), 1) / t

    @staticmethod
    def uv_case(case, k=4, zone=(0, 0, 1, 1)):
        """Coins d'une case (sens trigonométrique depuis le bas gauche), en part de la couche ; zone : partie de la case."""
        x, y, w, h = CASES[case]
        m = 1.2 if case != 'uni' else 20
        x0, x1 = x + m + (w - 2 * m) * zone[0], x + m + (w - 2 * m) * zone[2]
        y0, y1 = PLANCHE - (y + h - m - (h - 2 * m) * zone[1]), PLANCHE - (y + h - m - (h - 2 * m) * zone[3])
        c = np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)]) / PLANCHE
        return c[:k]

    def rect(self, r, u0, u1, v0, v1, w, mat, **o):
        """Rectangle face à +w du repère r."""
        self.face([r.p(u0, v0, w), r.p(u1, v0, w), r.p(u1, v1, w), r.p(u0, v1, w)], mat, **o)

    def boite(self, r, u0, u1, v0, v1, w0, w1, mat, faces='dghba', chant=None, **o):
        """Boîte. faces : d devant (+w), f fond, g gauche, r droite, h haut, b bas. chant : matière des côtés."""
        c = chant or (replace(mat, case='uni') if mat.couche == 'menuiseries' else mat)
        P = r.p
        faces = faces.replace('a', 'r')
        q = {'d': ((u0, v0, w1), (u1, v0, w1), (u1, v1, w1), (u0, v1, w1)), 'f': ((u1, v0, w0), (u0, v0, w0), (u0, v1, w0), (u1, v1, w0)),
             'g': ((u0, v0, w0), (u0, v0, w1), (u0, v1, w1), (u0, v1, w0)), 'r': ((u1, v0, w1), (u1, v0, w0), (u1, v1, w0), (u1, v1, w1)),
             'h': ((u0, v1, w1), (u1, v1, w1), (u1, v1, w0), (u0, v1, w0)), 'b': ((u0, v0, w0), (u1, v0, w0), (u1, v0, w1), (u0, v0, w1))}
        for k in faces:
            self.face([P(*x) for x in q[k]], mat if k in 'df' else c, **o)

    def mur(self, r, larg, haut, trous, mat, panneau, w=0.0, bas=0.0, maille=None, **o):
        """Mur percé : grille calée sur les bords des trous (u0, u1, v0, v1), sans jonction en T."""
        us = sorted({0.0, larg, *(t[0] for t in trous), *(t[1] for t in trous)})
        vs = sorted({bas, haut, *(t[2] for t in trous), *(t[3] for t in trous)})
        us, vs = [x for x in us if 0 <= x <= larg], [y for y in vs if bas <= y <= haut]
        for a, b in zip(us, us[1:]):
            for c, d in zip(vs, vs[1:]):
                if not any(t[0] - 1e-6 <= a and b <= t[1] + 1e-6 and t[2] - 1e-6 <= c and d <= t[3] + 1e-6 for t in trous):
                    self.rect(r, a, b, c, d, w, mat, panneau=panneau, **o)

    def profil(self, r, u0, u1, points, mat, bouts=True, **o):
        """Moulure : suite de points (v, w) du bas vers le haut, tirée de u0 à u1."""
        for (v0, w0), (v1, w1) in zip(points, points[1:]):
            self.face([r.p(u0, v0, w0), r.p(u1, v0, w0), r.p(u1, v1, w1), r.p(u0, v1, w1)], mat, **o)
        if bouts:
            v0, v1 = points[0][0], points[-1][0]
            for (va, wa), (vb, wb) in zip(points, points[1:]):
                if abs(vb - va) > 1e-4 and max(wa, wb) > 1e-3:
                    self.face([r.p(u0, va, 0), r.p(u0, va, wa), r.p(u0, vb, wb), r.p(u0, vb, 0)], mat, **o)
                    self.face([r.p(u1, va, wa), r.p(u1, va, 0), r.p(u1, vb, 0), r.p(u1, vb, wb)], mat, **o)

    def tube(self, a, b, ra, rb, cotes, mat, bouts=False, tours=1.0, **o):
        """Tronc de cône lisse entre deux points."""
        a, b = np.array(a, float), np.array(b, float)
        axe = b - a
        long = np.linalg.norm(axe)
        axe = axe / long
        s = np.cross(axe, (0, 0, 1) if abs(axe[2]) < .9 else (1, 0, 0))
        s /= np.linalg.norm(s)
        t = np.cross(axe, s)
        rond = [s * math.cos(x) + t * math.sin(x) for x in np.linspace(0, math.tau, cotes + 1)]
        unie = mat.couche == 'menuiseries'
        for i in range(cotes):
            p, q = rond[i], rond[i + 1]
            uv = None if unie else np.array([(i / cotes * tours, 0), ((i + 1) / cotes * tours, 0), ((i + 1) / cotes * tours, long / CARREAU[mat.couche]), (i / cotes * tours, long / CARREAU[mat.couche])])
            self.face([a + p * ra, a + q * ra, b + q * rb, b + p * rb], mat, uv=uv, normales=[p, q, q, p], **o)
            if bouts and rb > 0:
                self.face([b + p * rb, b + q * rb, b], mat, uv=self.uv_case('uni', 3) if unie else None, **o)

    def tourne(self, r, profil, cotes, mat, **o):
        """Solide de révolution autour de l'axe v du repère : suite de points (rayon, v), normales lissées par segment."""
        ang = np.linspace(0, math.tau, cotes + 1)
        for (r0, v0), (r1, v1) in zip(profil, profil[1:]):
            pente = np.array((v1 - v0, r0 - r1))
            pente = pente / max(np.linalg.norm(pente), 1e-9)
            for a, b in zip(ang, ang[1:]):
                pts = [r.p(math.cos(-x) * q, v, math.sin(-x) * q) for x, q, v in ((b, r0, v0), (a, r0, v0), (a, r1, v1), (b, r1, v1))]
                nor = [(r.p(math.cos(-x) * pente[0], pente[1], math.sin(-x) * pente[0]) - r.o) for x in (b, a, a, b)]
                pts2, nor2 = ([p for p, q in zip(pts, (r0, r0, r1, r1))], nor)
                if r0 < 1e-6:
                    pts2, nor2 = [pts[0], pts[2], pts[3]], [nor[0], nor[2], nor[3]]
                elif r1 < 1e-6:
                    pts2, nor2 = pts[:3], nor[:3]
                if np.dot(np.cross(pts2[1] - pts2[0], pts2[-1] - pts2[0]), nor2[0]) < 0:
                    pts2, nor2 = pts2[::-1], nor2[::-1]
                self.face(pts2, mat, normales=nor2, **o)

    def grille(self, points, mat, normales=None, ferme=False, uv=None, **o):
        """Nappe lisse : tableau (lignes, colonnes, 3). Les normales se déduisent des voisins."""
        g = np.array(points, float)
        if normales is None:
            normales = normales_nappe(g, ferme)
        for i in range(g.shape[0] - 1):
            for j in range(g.shape[1] - 1):
                ids = ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))
                self.face([g[k] for k in ids], mat, normales=[normales[k] for k in ids], uv=None if uv is None else [uv[k] for k in ids], **o)

    # --- Sortie ---
    def tableaux(self):
        return dict(p=np.array(self.p), n=np.array(self.n), uv=np.array(self.uv), teinte=np.array(self.teinte), mat=np.array(self.mat, float),
                    panneau=np.array(self.panneau, int), faces=self.f)

    @property
    def triangles(self):
        return sum(len(f) - 2 for f in self.f)


def coins(x, y, l, h):
    """Coins d'un rectangle d'image (pixels comptés du haut), du bas gauche vers le haut gauche, v vers le haut."""
    return np.array([(x, PLANCHE - y - h), (x + l, PLANCHE - y - h), (x + l, PLANCHE - y), (x, PLANCHE - y)]) / PLANCHE


class Decoupes(Maille):
    """Maillage découpé par l'opacité : ferronneries, feuillage, antennes. L'attribut `lustre` porte la prise au vent."""

    def panneau_decoupe(self, r, u0, u1, v0, v1, w, case, tours=1.0, teinte=0x33363B, vent=0.0, **o):
        """Rectangle(s) portant une case ; `tours` : nombre de cases sur la longueur, par morceaux."""
        x, y, l, h = DECOUPES[case]
        mat = Matiere('menuiseries', teinte, UNI, vent, 'uni')
        i = 0
        while i < tours - 1e-6:
            f = min(1, tours - i)
            a, b = u0 + (u1 - u0) * i / tours, u0 + (u1 - u0) * (i + f) / tours
            uv = coins(x, y, l * f, h)
            self.face([r.p(a, v0, w), r.p(b, v0, w), r.p(b, v1, w), r.p(a, v1, w)], mat, uv=uv, **o)
            i += 1


def normales_nappe(g, ferme=False):
    a = np.roll(g, -1, 1) - np.roll(g, 1, 1) if ferme else np.gradient(g, axis=1)
    b = np.gradient(g, axis=0)
    n = np.cross(a, b)
    return n / np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9)
