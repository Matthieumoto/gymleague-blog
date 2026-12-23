"""Pièces communes au tapis de course, au vélo droit et au pec deck : tubes cintrés, capots moulés, roulettes, vérins, écrans.

Même repère et mêmes conventions que commun.py (y vertical, avant vers -z, mètres, UV en mètres).
Une pièce mobile est un nœud vide (`pivot`) placé sur son axe, avec ses maillages dessous : le jeu tourne ou déplace le nœud.
"""
import json
import math
import struct
import sys
from pathlib import Path

import numpy as np
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun as c  # noqa: E402
from formes import TAU, Piece, _decale, assemble, balayage, cercle, cumul, nappe, section_arrondie, tour  # noqa: E402

PLASTIQUE, NOIR, BLANC, ROUGE, ECRAN = (f'metal-peint.{t}' for t in ('gomme', 'noir', 'blanc', 'rouge', 'ecran'))
ACIER, MOUSSE, CUIR, FONTE, FIL = 'acier-brosse', 'mousse-grip', 'cuir-noir', 'fonte', 'metal-peint.fil'
TEINTES = {PLASTIQUE: 0x26282C, NOIR: 0x141518, BLANC: 0xE4E6E8, ROUGE: 0xC8161D, ECRAN: 0x0A1420, FIL: 0x6F7278}
CARREAU_PEINT = 0.08


class Lot:
    """Liste de couples (matière, pièce) avec une écriture courte : lot.met(ACIER, piece, piece)."""

    def __init__(self):
        self.p = []

    def met(self, matiere, *pieces):
        self.p += [(matiere, q) for q in pieces]
        return self

    def ajoute(self, autre):
        self.p += autre.p if isinstance(autre, Lot) else autre
        return self

    def bouge(self, f):
        """Même lot, chaque pièce passée dans la fonction f (rotation, déplacement)."""
        r = Lot()
        r.p = [(m, f(q)) for m, q in self.p]
        return r


def pivot(nom, position, parent=None):
    """Nœud vide posé sur l'axe d'une pièce mobile."""
    return c.repere(nom, position, parent=parent)


# --- Orientation --------------------------------------------------------------------------------------------------

def aligne(piece, vers, de=(0, 1, 0)):
    """Tourne une pièce pour amener la direction `de` sur la direction `vers`."""
    q = Vector(de).rotation_difference(Vector(vers)).to_matrix()
    p = piece.copie()
    p.v = p.v @ np.array(q).T
    return p


def miroir(piece):
    """Pièce symétrique par rapport au plan x = 0 (géométrie recopiée, faces remises à l'endroit)."""
    p = piece.copie()
    p.v = p.v * np.array([-1, 1, 1])
    return p.retourne()


# --- Contours et chemins ------------------------------------------------------------------------------------------

def _arc(avant, sommet, apres, rayon, pas):
    """Points de l'arc qui remplace un angle vif. Le rayon est réduit si les côtés sont trop courts."""
    a, b = avant - sommet, apres - sommet
    la, lb = np.linalg.norm(a), np.linalg.norm(b)
    ua, ub = a / la, b / lb
    ouverture = math.acos(max(-1.0, min(1.0, float(ua @ ub))))
    virage = math.pi - ouverture
    if rayon <= 0 or virage < 1e-3:
        return [sommet]
    recul = min(rayon / math.tan(ouverture / 2), 0.49 * min(la, lb))
    rayon = recul * math.tan(ouverture / 2)
    bis = (ua + ub) / np.linalg.norm(ua + ub)
    centre = sommet + bis * rayon / math.sin(ouverture / 2)
    d, f, n = sommet + ua * recul - centre, sommet + ub * recul - centre, max(1, math.ceil(virage / pas))
    return [centre + (d * math.sin((1 - k / n) * virage) + f * math.sin(k / n * virage)) / math.sin(virage) for k in range(n + 1)]


def cintre(points, rayon=0.06, pas=math.radians(18)):
    """Chemin brisé dont les coudes deviennent des arcs, comme un tube passé à la cintreuse."""
    p = [np.asarray(q, dtype=float) for q in points]
    rayons = rayon if isinstance(rayon, (list, tuple)) else [rayon] * (len(p) - 2)
    milieu = [q for k in range(1, len(p) - 1) for q in _arc(p[k - 1], p[k], p[k + 1], rayons[k - 1], pas)]
    return np.array([p[0], *milieu, p[-1]])


def contour(coins, pas=math.radians(24)):
    """Contour fermé à coins arrondis : liste de (a, b, rayon)."""
    p = [np.array(q[:2], dtype=float) for q in coins]
    n = len(p)
    return np.array([q for k in range(n) for q in _arc(p[k - 1], p[k], p[(k + 1) % n], coins[k][2], pas)])


def goutte(a, ra, b, rb, n=9):
    """Contour convexe autour de deux cercles : carter de courroie, manivelle, came."""
    a, b = np.array(a, dtype=float), np.array(b, dtype=float)
    d = np.linalg.norm(b - a)
    cap, ouvre = math.atan2(*(b - a)[::-1]), math.acos((ra - rb) / d)
    arc = lambda centre, r, de, a_: [centre + r * np.array([math.cos(t), math.sin(t)]) for t in np.linspace(de, a_, n)]
    return np.array(arc(a, ra, cap + ouvre, cap + TAU - ouvre) + arc(b, rb, cap - ouvre, cap + ouvre))


# --- Tubes --------------------------------------------------------------------------------------------------------

def _haut(points):
    """Direction de départ des sections, jamais parallèle au premier tronçon."""
    t = np.asarray(points[1], dtype=float) - np.asarray(points[0], dtype=float)
    return (0, 1, 0) if abs(t[1]) < 0.9 * np.linalg.norm(t) else (0, 0, 1)


def _rond(r, cotes):
    """Section ronde dont la couture d'UV est en bas du tube, hors de vue."""
    return cercle(r, cotes) @ np.array([[0, -1], [1, 0]])


def tuyau(points, r, coude=0.06, cotes=12, bouts=False, carreau_m=0.1):
    """Tube rond cintré. Un demi-carreau d'acier suffit au tour d'un petit tube : le brossage garde sa taille réelle."""
    chemin = cintre(points, coude) if len(points) > 2 else points
    return balayage(chemin, _rond(r, cotes), _haut(points), bouchons=bouts, tour_entier=carreau_m)


def profile(points, large, haut, rayon=0.010, coude=0.08, n=2, dessus=None, bouts=False):
    """Tube rectangulaire cintré. `dessus` : direction du côté `haut` au départ."""
    chemin = cintre(points, coude) if len(points) > 2 else points
    return balayage(chemin, section_arrondie(large, haut, rayon, n), dessus or _haut(points), bouchons=bouts)


def _dehors(piece, centre=(0, 0, 0)):
    """Retourne une nappe ouverte dont les faces regardent vers le centre."""
    s = 0.0
    for f in piece.f:
        p = piece.v[list(f)]
        n = sum(np.cross(p[k] - p[0], p[k + 1] - p[0]) for k in range(1, len(f) - 1))
        s += n @ (p.mean(axis=0) - np.array(centre))
    return piece if s > 0 else piece.retourne()


def embout_rond(r, long=0.012):
    """Bouchon d'un tube rond, axe y, posé sur y = 0."""
    return tour([(r + 0.0012, -0.006), (r + 0.0012, long * 0.45), (r * 0.72, long), (0, long * 1.05)], 12, carreau_m=0)


def manchon(a, b, r, cotes=12, carreau_m=0.25, bout=0.004):
    """Poignée ou bague droite de a vers b, bouts arrondis."""
    a, b = np.array(a, dtype=float), np.array(b, dtype=float)
    long = np.linalg.norm(b - a)
    prof = [(r - bout, 0), (r, bout), (r, long - bout), (r - bout, long)]
    return aligne(_dehors(tour(prof, cotes, carreau_m), (0, long / 2, 0)), b - a).place(*a)


def mousse_sur(points, r, coude=0.06, cotes=12):
    """Gaine de mousse le long d'un tube cintré, bouts légèrement rentrés."""
    chemin = cintre(points, coude) if len(points) > 2 else np.asarray(points, dtype=float)
    d, f = chemin[1] - chemin[0], chemin[-1] - chemin[-2]
    d, f, e = d / np.linalg.norm(d), f / np.linalg.norm(f), 0.004
    chemin = np.array([chemin[0], chemin[0] + d * e, *chemin[1:-1], chemin[-1] - f * e, chemin[-1]])
    plein, creux = _rond(r, cotes), _rond(r - 0.0035, cotes)
    return balayage(chemin, [creux] + [plein] * (len(chemin) - 2) + [creux], _haut(points), bouchons=False, tour_entier=0.125)


# --- Capots moulés ------------------------------------------------------------------------------------------------

def capot(profil, largeur, arrondi=0.02, crans=3, centre=None):
    """Coque moulée : profil fermé (z, y) étiré selon x, flancs arrondis. Aux flancs, le profil se resserre vers `centre`
    (par défaut le milieu de son encombrement) : l'arrondi reste propre même sur une forme creuse ou très fine."""
    p, demi = np.asarray(profil, dtype=float), largeur / 2
    o = (p.min(axis=0) + p.max(axis=0)) / 2 if centre is None else np.array(centre, dtype=float)
    portee = np.linalg.norm(p - o, axis=1).max()
    bords = [(-demi + arrondi * (1 - math.cos(i / crans * math.pi / 2)), arrondi * (1 - math.sin(i / crans * math.pi / 2))) for i in range(crans + 1)]
    stations = bords + [(-x, d) for x, d in bords[::-1]]
    pts = []
    for x, d in stations:
        q = o + (p - o) * (1 - d / portee)
        pts.append(np.column_stack([np.full(len(q), x), q[:, 1], q[:, 0]]))
    m, n = len(stations), len(p)
    haut = np.tile(cumul(np.array(stations))[:, None], (1, n + 1))
    coque = nappe(np.array(pts), np.tile(cumul(p, True), (m, 1)), haut, boucle=True)
    coque.f += [tuple(range(n))[::-1], tuple(range((m - 1) * n, m * n))]
    coque.uv += [pts[0][::-1][:, [2, 1]], pts[-1][:, [2, 1]]]
    coque.ilot += [1, 2]
    return coque.oriente()


def ruban(ligne, x0, x1, saillie=0.0008, dehors=(0, 1)):
    """Filet de couleur posé sur un profil : bande de x0 à x1 qui suit une ligne (z, y)."""
    p = np.asarray(ligne, dtype=float)
    t = np.gradient(p, axis=0)
    n = np.stack([-t[:, 1], t[:, 0]], 1) / np.linalg.norm(t, axis=1)[:, None]
    n = n if n.sum(axis=0) @ np.array(dehors) > 0 else -n
    p = p + n * saillie
    pts = np.array([[(x, y, z) for x in (x0, x1)] for z, y in p])
    long = np.tile(cumul(p)[:, None], (1, 2))
    piece = nappe(pts, np.tile([0.0, abs(x1 - x0)], (len(p), 1)), long)
    f = piece.f[0]
    a = np.cross(piece.v[f[1]] - piece.v[f[0]], piece.v[f[2]] - piece.v[f[0]])
    return piece if a[2] * n[0][0] + a[1] * n[0][1] > 0 else piece.retourne()


def ecran(large, haut, tuile=CARREAU_PEINT):
    """Dalle d'écran, face vers +z, UV0 de 0 à 1 (origine en bas à gauche) : le jeu y pose une image dessinée."""
    x, y = large / 2, haut / 2
    return Piece([(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0)], [(0, 1, 2, 3)],
                 [np.array([(0, 0), (tuile, 0), (tuile, tuile), (0, tuile)])], [0])


# --- Petites pièces -----------------------------------------------------------------------------------------------

def six_pans(r=0.008, h=0.006):
    """Tête de vis à six pans avec sa rondelle, axe y, posée sur y = 0."""
    return assemble(tour([(r * 1.55, 0), (r * 1.50, 0.0014), (r * 0.9, 0.0016)], 10, carreau_m=0),
                    tour([(r, 0.001), (r, h * 0.8), (r * 0.82, h), (0, h)], 6, carreau_m=0))


def verin(r=0.026, haut=0.12, tige=0.0065):
    """Pied réglable : (patin en gomme, tige filetée avec écrou), posé sur y = 0."""
    patin = tour([(r * 0.92, 0), (r, 0.004), (r, 0.010), (r * 0.55, 0.018), (0, 0.019)], 14, carreau_m=0)
    ecrou = tour([(tige * 1.9, 0), (tige * 1.9, 0.008), (0, 0.008)], 6, carreau_m=0).place(0, 0.026)
    return patin, assemble(tour([(tige, 0.016), (tige, haut)], 8, carreau_m=0), ecrou)


def roulette(r, large):
    """Roulette, axe x : (bandage, moyeu)."""
    couche = lambda p: p.tourne('z', -math.pi / 2)
    e = large / 2
    bandage = tour([(r * 0.62, -e), (r * 0.93, -e), (r, -e * 0.6), (r, e * 0.6), (r * 0.93, e), (r * 0.62, e)], 18, carreau_m=0)
    moyeu = tour([(0, -e * 0.7), (r * 0.62, -e * 0.7), (r * 0.62, e * 0.7), (0, e * 0.7)], 12, carreau_m=0)
    return couche(bandage), couche(moyeu)


def poulie(r, large=0.022, gorge=0.007, trou=0.009, cotes=22):
    """Poulie à gorge, axe x."""
    e = large / 2
    prof = [(trou, -e * 0.8), (r - gorge, -e * 0.8), (r, -e), (r - gorge, 0), (r, e), (r - gorge, e * 0.8), (trou, e * 0.8)]
    return tour(prof, cotes, 0.1).tourne('z', -math.pi / 2)


def etoile(r=0.022, h=0.022, branches=5):
    """Molette de serrage à lobes, axe y, posée sur y = 0."""
    n = branches * 4
    a = np.arange(n) / n * TAU
    forme = r * (0.90 + 0.10 * np.cos(branches * a))
    rangs = [(0.55, 0.0), (1.0, h * 0.25), (1.0, h * 0.8), (0.84, h), (0.0, h * 1.02)]
    pts = np.array([np.column_stack([forme * k * np.cos(a), np.full(n, y), -forme * k * np.sin(a)]) for k, y in rangs])
    u = np.tile(np.arange(n + 1) / n * TAU * r, (len(rangs), 1))
    v = np.tile(cumul([(k * r, y) for k, y in rangs])[:, None], (1, n + 1))
    return _dehors(nappe(pts, u, v, boucle=True), (0, h / 2, 0))


def plot(l, h, ep=0.004, coin=0.004, rayon=0.0012, n=1):
    """Relief posé sur une face : touche, grille, cadre d'écran. Face vers +z, posé sur z = 0, sans dos (il est caché)."""
    secs = [section_arrondie(l - 2 * r, h - 2 * r, max(coin - r, 3e-4), n) for r in (0, 0, rayon)]
    corps = balayage([(0, 0, z) for z in (0, ep - rayon, ep)], secs)
    k_ = len(corps.f) - 2                                # face cachée : celle dont le centre est à z = 0
    dos = min((k_, k_ + 1), key=lambda i: corps.v[list(corps.f[i])][:, 2].mean())
    garde = [i for i in range(len(corps.f)) if i != dos]
    return Piece(corps.v, [corps.f[i] for i in garde], [corps.uv[i] for i in garde], [corps.ilot[i] for i in garde])


def reflet(modele, nom, parent=None):
    """Exemplaire symétrique d'un objet par rapport au plan x = 0 : même maillage dans le .glb, échelle x = -1.
    Le pivot du modèle est reflété lui aussi."""
    o = c.bpy.data.objects.new(nom, modele.data)
    c.bpy.context.scene.collection.objects.link(o)
    x, y, z = modele['origine']
    c._pose(o, (-x, y, z), parent)
    o.scale = (-1, 1, 1)
    return o


# --- Selle et coussins de forme libre -------------------------------------------------------------------------------

def jonc(tour_b, hauteur, dehors=0.0046, dedans=0.0032, demi=0.0036):
    """Passepoil de section triangulaire le long d'un contour (x, z) ; sa base s'enfonce dans la couture, sans jour.
    `hauteur` : cote y de la couture, unique ou une par point."""
    b = np.asarray(tour_b, dtype=float)
    y = np.broadcast_to(np.asarray(hauteur, dtype=float), (len(b),))
    t = np.roll(b, -1, axis=0) - np.roll(b, 1, axis=0)
    n = np.stack([t[:, 1], -t[:, 0]], 1) / np.linalg.norm(t, axis=1)[:, None]
    n = n if (n * (b - b.mean(axis=0))).sum() > 0 else -n
    lignes = [(dehors, 0.0), (-dedans, demi), (-dedans, -demi), (dehors, 0.0)]
    pts = np.array([np.column_stack([b[:, 0] + n[:, 0] * e, y + h, b[:, 1] + n[:, 1] * e]) for e, h in lignes])
    piece = nappe(pts[:3], np.zeros((3, len(b) + 1)), np.zeros((3, len(b) + 1)), boucle=True)
    k_ = len(b)
    piece.f += [(2 * k_ + i, 2 * k_ + (i + 1) % k_, (i + 1) % k_, i) for i in range(k_)]
    long, haut = cumul(b, True), np.array([0.0, 0.0085, 0.0155, 0.024])
    piece.uv = [np.array([(long[i], haut[r]), (long[i + 1], haut[r]), (long[i + 1], haut[r + 1]), (long[i], haut[r + 1])]) for r in range(3) for i in range(k_)]
    piece.ilot = [0] * (3 * k_)
    return piece.oriente()


def housse(tour_b, flanc, relief, anneaux=(1, 0.985, 0.955, 0.91, 0.84, 0.74, 0.6, 0.42, 0.22, 0), centre=(0, 0)):
    """Coussin gainé de contour quelconque : (dessus, passepoil, flancs, fond). `relief(x, z, rho)` donne la hauteur ;
    rho vaut 1 au bord. Le dessus regarde vers y, le dessous est à y = 0."""
    b, o = np.asarray(tour_b, dtype=float), np.array(centre, dtype=float)
    pts = []
    for rho in anneaux:
        q = o + (b - o) * rho
        pts.append(np.column_stack([q[:, 0], relief(q[:, 0], q[:, 1], rho), q[:, 1]]))
    pts = np.array(pts)
    dessus = nappe(pts, np.zeros((len(pts), len(b) + 1)), np.zeros((len(pts), len(b) + 1)), boucle=True)
    dessus.uv = [dessus.v[list(f)][:, [0, 2]] for f in dessus.f]
    dessus = _dehors(dessus, (0, -1, 0))
    hauteur = relief(b[:, 0], b[:, 1], 1.0)
    passepoil = jonc(b, hauteur, 0.0036)                 # il suit la hauteur du bord
    rangs = [(0.001, 1.0), (-0.0015, 0.6), (0.002, 0.08), (0.010, 0.0)]
    parois = np.array([np.column_stack([q[:, 0], hauteur * h, q[:, 1]]) for q, h in ((_decale(b, r), h) for r, h in rangs)])
    v = np.tile(np.array([(1 - h) * flanc for _, h in rangs])[:, None], (1, len(b) + 1))
    flancs = _dehors(nappe(parois, np.tile(cumul(b, True), (len(rangs), 1)), v, boucle=True), (o[0], flanc / 2, o[1]))
    bas = parois[-1]
    fond = Piece(bas, [tuple(range(len(bas)))], [bas[:, [0, 2]]], [0])
    p = fond.v
    y = sum(np.cross(p[k] - p[0], p[k + 1] - p[0])[1] for k in range(1, len(p) - 1))
    return dessus, passepoil, flancs, (fond if y < 0 else fond.retourne())


def lisse(points, pas=3):
    """Courbe fermée passant par tous les points (Catmull-Rom), `pas` segments entre deux points."""
    p, sortie = np.asarray(points, dtype=float), []
    for i in range(len(p)):
        a, b, d, e = p[i - 1], p[i], p[(i + 1) % len(p)], p[(i + 2) % len(p)]
        for t in np.arange(pas) / pas:
            sortie.append(0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t ** 2 + (3 * b - a - 3 * d + e) * t ** 3))
    return np.array(sortie)


def pastille(r=0.006):
    """Trou de réglage : rond sombre au bord chanfreiné, axe y, posé sur y = 0."""
    return tour([(r * 1.15, -0.0002), (r, 0.0012), (0, 0.0009)], 8, carreau_m=0)


def dans_zy(piece):
    """Pièce dessinée dans le plan (a, b) : a devient z, b reste y, l'épaisseur suit x."""
    return piece.tourne('y', -math.pi / 2)


def semelle(lx, lz, h=0.016):
    """Semelle en gomme sous un tube : seul le chant se voit."""
    return balayage([(0, 0, 0), (0, h, 0)], section_arrondie(lx, lz, 0.008, 2), haut=(0, 0, 1), bouchons=False)


def rond_plat(r=0.005, cotes=8):
    """Rond peint ou percé vu à plat, face vers +y."""
    p = cercle(r, cotes)
    return Piece(np.column_stack([p[:, 0], np.zeros(cotes), -p[:, 1]]), [tuple(range(cotes))], [p], [0])


def boite(lx, ly, lz):
    """Boîte à arêtes vives centrée sur 0, pour une petite tôle à demi cachée."""
    p = [(x * lx / 2, y * ly / 2, z * lz / 2) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    v = np.array(p)
    axes = [(2, 1), (2, 1), (0, 2), (0, 2), (0, 1), (0, 1)]
    return Piece(p, faces, [v[list(f)][:, list(a)] for f, a in zip(faces, axes)], range(6))


def nombre(valeur, taille):
    """Nombre peint, face vers +z. Peu de points par chiffre ; le zéro, trop anguleux dans ce cas, est un anneau."""
    chiffres, pas = str(valeur), taille * 0.62
    p = []
    for i, d in enumerate(chiffres):
        x = (i - (len(chiffres) - 1) / 2) * pas
        if d != '0':
            p.append(c.texte_plat(d, taille, 1).place(x))
            continue
        n, a = 8, np.arange(8) / 8 * TAU
        pts = np.array([np.column_stack([k_ * np.cos(a) * taille * 0.25, (np.sin(a) * taille * (0.345 - (1 - k_) * 0.25)), np.zeros(n)]) for k_ in (1, 0.62)])
        anneau = nappe(pts, np.zeros((2, n + 1)), np.zeros((2, n + 1)), boucle=True)
        anneau.uv = [anneau.v[list(f)][:, :2] for f in anneau.f]
        f = anneau.f[0]
        endroit = np.cross(anneau.v[f[1]] - anneau.v[f[0]], anneau.v[f[2]] - anneau.v[f[0]])[2] > 0
        p.append((anneau if endroit else anneau.retourne()).place(x))
    return assemble(*p)


class Assise(c.Coussin):
    """Coussin de commun.py, contour allégé sur les côtés droits, jonc et fil de couture plus simples."""

    def passepoil(self):
        return jonc(self.contour(), self.flanc)

    def contour(self, par_coin=4, pas=0.13):
        return super().contour(par_coin, pas)

    def fil(self, zc, ecart=0.0062, pas=0.0160, longueur=0.0120, large=0.0018, epais=0.0009):
        """Deux rangs de points de fil, un petit rectangle par point."""
        n, v, f, uv = int((self.l - 0.016) / pas), [], [], []
        for dz in (-ecart, ecart):
            for i in range(n):
                x0, d = (i - n / 2 + 0.5) * pas, len(v)
                coins = [(x0 + a * longueur / 2, zc + dz + b * large / 2) for a, b in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
                v += [(x, float(self.hauteur(np.array(x), np.array(z))) + epais, z) for x, z in coins]
                f.append((d, d + 1, d + 2, d + 3))
                uv.append(np.array(coins))
        return Piece(v, f, uv, [0] * len(f))


# --- Export -------------------------------------------------------------------------------------------------------

def exporte(nom):
    """Export commun, puis regroupement des tampons : l'en-tête du .glb pèse moitié moins."""
    chemin = c.exporte(nom)
    _regroupe(chemin)
    return chemin


def _court(x):
    """Nombre à virgule écrit avec le minimum de chiffres qui redonne la même valeur sur 32 bits."""
    return int(x) if float(x).is_integer() else float(str(np.float32(x)))


def _regroupe(chemin):
    brut = Path(chemin).read_bytes()
    n = struct.unpack_from('<I', brut, 12)[0]
    doc, binaire = json.loads(brut[20:20 + n]), brut[28 + n:]
    groupes = {}
    for acc in doc['accessors']:
        vue = doc['bufferViews'][acc['bufferView']]
        pas = vue.get('byteStride') or c._LARGEURS[acc['type']] * c._TYPES[acc['componentType']]().itemsize
        cle = (vue['target'], pas, acc['componentType'])
        bloc, debut = groupes.setdefault(cle, bytearray()), vue.get('byteOffset', 0) + acc.get('byteOffset', 0)
        acc['bufferView'] = list(groupes).index(cle)
        acc['byteOffset'] = len(bloc)
        bloc += binaire[debut:debut + pas * acc['count']]
        for borne in ('min', 'max'):
            if borne in acc:
                acc[borne] = [_court(x) for x in acc[borne]]
    vues, blocs, taille = [], [], 0
    for (cible, pas, _), bloc in groupes.items():
        bloc += b'\0' * (-len(bloc) % 4)
        vues.append({'buffer': 0, 'byteOffset': taille, 'byteLength': len(bloc), 'target': cible, **({'byteStride': pas} if cible == 34962 else {})})
        blocs.append(bytes(bloc))
        taille += len(bloc)
    for noeud in doc['nodes']:
        for cle in ('translation', 'rotation', 'scale'):
            if cle in noeud:
                noeud[cle] = [_court(x) for x in noeud[cle]]
    for finition in doc.get('materials', []):
        reglages = finition.get('pbrMetallicRoughness', {})
        for cle, valeur in reglages.items():
            if isinstance(valeur, (int, float)):
                reglages[cle] = _court(valeur)
            elif isinstance(valeur, list):
                reglages[cle] = [_court(x) for x in valeur]
    doc['bufferViews'], doc['buffers'] = vues, [{'byteLength': taille}]
    texte = json.dumps(doc, separators=(',', ':'), ensure_ascii=False).encode()
    texte += b' ' * (-len(texte) % 4)
    Path(chemin).write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(texte) + taille) + struct.pack('<I4s', len(texte), b'JSON') + texte
                             + struct.pack('<I4s', taille, b'BIN\0') + b''.join(blocs))
