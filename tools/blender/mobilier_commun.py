"""Outils communs du mobilier de Gym Tycoon : matières, panneaux, peaux, tubes coudés, touches, export.

Complète commun.py et formes.py sans les modifier. Repère : celui de Three.js, avant vers -z, mètres.
Objets posés au sol ou sur un plateau : origine au centre de l'emprise, y = 0 dessous.
Objets muraux (clock, breaker) : origine au centre du dos, mur en z = 0, l'objet dépasse vers -z.
Une matière « metal-peint.xxx » prend sa finition (brillant, relief, usure, métal) dans js/ui/pbr-mobilier.js.
"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun as c  # noqa: E402
from commun import Piece, assemble, balayage, math, nappe, np  # noqa: E402,F401

PI = math.pi
# Matières absentes de commun.py : mètres par carreau, rugosité, métal, couleur moyenne (copie de SURFACES dans pbr-data.js).
c.MATIERES.update({
    'bois-comptoir': (1.83, 0.53, 0.0, 0xFFFFFF), 'mur-peint': (1.40, 0.74, 0.0, 0xFFFFFF),
    'beton': (3.00, 0.54, 0.0, 0xFFFFFF), 'drap': (0.70, 0.92, 0.0, 0xFFFFFF),
})
METAL = 'metal-peint'
TEINTES = {
    f'{METAL}.anthracite': 0x444B57, f'{METAL}.noir': 0x1C1E21, f'{METAL}.orange': 0xFF6A13, f'{METAL}.bleu': 0x1F468F,
    f'{METAL}.blanc': 0xE9EAEC, f'{METAL}.gomme': 0x1F2022, f'{METAL}.clair': 0xC4C9CE, f'{METAL}.rouge': 0xB5121B,
    f'{METAL}.ceramique': 0xF4F4F1, f'{METAL}.carreau': 0xA9AEB2, f'{METAL}.stratifie': 0xD5D9DD, f'{METAL}.stratifie-bleu': 0x2F5D8C,
    f'{METAL}.plastique': 0x2B2D31, f'{METAL}.plastique-clair': 0xD9DAD7, f'{METAL}.plastique-gris': 0x7C8086,
    f'{METAL}.plastique-mat': 0x4A4D52, f'{METAL}.billet-5': 0x7F8B7C, f'{METAL}.billet-10': 0xA95F50, f'{METAL}.billet-20': 0x4F7597, f'{METAL}.billet-50': 0xB87A35,
    f'{METAL}.ecran': 0x0C1016, f'{METAL}.voyant': 0x31C46C, f'{METAL}.encre': 0x24262A, f'{METAL}.papier': 0xF6F4EE,
    f'{METAL}.feuille': 0x3F7038, f'{METAL}.tige': 0x6B5136, f'{METAL}.jaune': 0xF2B71B,
    f'{METAL}.chrome': 0xD5D8DA, f'{METAL}.inox': 0xC3C6C8, f'{METAL}.miroir': 0xEEF1F0, f'{METAL}.laiton': 0xDCAE4E, f'{METAL}.cuivre': 0xD8946C, f'{METAL}.feuille-jeune': 0x6D9A45,
    'acier-brosse': 0xFFFFFF,
    'bois-comptoir': 0xFFFFFF, 'mur-peint.carton': 0xC79A63, 'mur-peint.scotch': 0xB98A4E, 'caoutchouc.terreau': 0x9A7452,
    'drap.assise': 0x4A525E, 'beton': 0xFFFFFF, 'beton.pot': 0xF2EFE9,
}
ACIER, BOIS = 'acier-brosse', 'bois-comptoir'
POLI, INOX, MIROIR, LAITON, CUIVRE, FEUILLE_JEUNE = (f'{METAL}.{t}' for t in ('chrome', 'inox', 'miroir', 'laiton', 'cuivre', 'feuille-jeune'))
ANTHRACITE, NOIR, ORANGE, BLEU, BLANC, GOMME, CLAIR, ROUGE = (f'{METAL}.{t}' for t in ('anthracite', 'noir', 'orange', 'bleu', 'blanc', 'gomme', 'clair', 'rouge'))
CERAMIQUE, CARREAU, STRATIFIE, STRATIFIE_BLEU, FEUILLE, TIGE, JAUNE = (f'{METAL}.{t}' for t in ('ceramique', 'carreau', 'stratifie', 'stratifie-bleu', 'feuille', 'tige', 'jaune'))
PLASTIQUE, PLASTIQUE_CLAIR, PLASTIQUE_GRIS, ECRAN, VOYANT, ENCRE, PAPIER = (f'{METAL}.{t}' for t in ('plastique', 'plastique-clair', 'plastique-gris', 'ecran', 'voyant', 'encre', 'papier'))
PLASTIQUE_MAT, BILLET_5, BILLET_10, BILLET_20, BILLET_50 = (f'{METAL}.{t}' for t in ('plastique-mat', 'billet-5', 'billet-10', 'billet-20', 'billet-50'))
CARTON, SCOTCH, TERREAU, TISSU, BETON, POT = 'mur-peint.carton', 'mur-peint.scotch', 'caoutchouc.terreau', 'drap.assise', 'beton', 'beton.pot'


# --- Objets et export ---------------------------------------------------------------------------------------------

def obj(nom, morceaux, origine=(0, 0, 0), parent=None, angle=50, pondere=True):
    """Objet nommé ; `origine` est son pivot. Les matières sont créées à la demande avec leur teinte."""
    for m, _ in morceaux:
        c.matiere(m, TEINTES[m])
    if len({m for m, _ in morceaux}) == 1:                # une seule matière : le pivot est un nœud vide, que la fusion du jeu garde
        pivot = c.repere(nom, origine, parent=parent)
        c.objet(f'{nom}_forme', morceaux, origine, pivot, angle, pondere)
        return pivot
    return c.objet(nom, morceaux, origine, parent, angle, pondere)


def lance(modeles):
    """Construit et exporte les modèles demandés après « -- », ou tous. `modeles` : nom du fichier -> fonction. L'en-tête du .glb est ensuite
    allégé, comme pour les machines : aucune forme ne change."""
    from cardio_commun import _regroupe
    demandes = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for nom in demandes or modeles:
        c.scene_vide()
        modeles[nom]()
        chemin = c.exporte(nom)
        _regroupe(chemin)
        print('EXPORT', chemin)


# --- Dépliage -----------------------------------------------------------------------------------------------------

_POIDS = np.array([1.0, 1.0001, 1.0002])      # arête à 45° : toujours rattachée au même côté


def depli(piece, fil='y', decal=(0.0, 0.0)):
    """UV en mètres : chaque face est projetée sur l'axe le plus proche de sa normale ; un îlot = faces voisines de
    même orientation. `fil` : axe suivi par le fil du bois ou le brossage. `decal` : décale le motif."""
    cles = []
    for f in piece.f:
        p = piece.v[list(f)]
        n = np.cross(p, np.roll(p, -1, axis=0)).sum(axis=0)
        axe = int(np.argmax(np.abs(n) * _POIDS))
        cles.append((axe, n[axe] > 0))
    chef = list(range(len(piece.f)))

    def racine(i):
        while chef[i] != i:
            chef[i] = chef[chef[i]]
            i = chef[i]
        return i

    bords = {}
    for k, f in enumerate(piece.f):
        for a, b in zip(f, (*f[1:], f[0])):
            voisin = bords.setdefault((min(a, b), max(a, b)), k)
            if cles[voisin] == cles[k]:
                chef[racine(k)] = racine(voisin)
    uv, long = [], 'xyz'.index(fil)
    for f, (axe, _) in zip(piece.f, cles):
        autres = [a for a in range(3) if a != axe]
        v = long if long in autres else autres[-1] if axe == 1 else 1
        u = next(a for a in autres if a != v)
        uv.append(piece.v[list(f)][:, [u, v]] + np.array(decal))
    numero = {r: i for i, r in enumerate(dict.fromkeys(racine(k) for k in range(len(piece.f))))}
    return Piece(piece.v, piece.f, uv, [numero[racine(k)] for k in range(len(piece.f))])


# --- Volumes ------------------------------------------------------------------------------------------------------

def panneau(lx, ly, lz, b=0.0015, fil='y', decal=(0.0, 0.0), sans=''):
    """Boîte pleine aux arêtes cassées, centrée sur 0. `sans` : grandes faces cachées à ne pas construire, « -y,+z »."""
    demi = np.array([lx, ly, lz]) / 2
    b = min(b, demi.min() * 0.6)
    coins = [(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    v = np.array([[s * (d if k == a else d - b) for k, (s, d) in enumerate(zip(coin, demi))] for coin in coins for a in range(3)])
    num = lambda signes, a: 3 * coins.index(tuple(signes[k] for k in range(3))) + a
    faces = []
    for a in range(3):
        p, q = [k for k in range(3) if k != a]
        for s in (-1, 1):
            if ('+' if s > 0 else '-') + 'xyz'[a] not in sans:
                faces.append([num({a: s, p: i, q: j}, a) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
            for t in (-1, 1):                              # arêtes entre les axes a et q, le long de p
                if a < q:
                    faces.append([num({a: s, q: t, p: i}, k) for i, k in ((-1, a), (-1, q), (1, q), (1, a))])
                if a < p:
                    faces.append([num({a: s, p: t, q: i}, k) for i, k in ((-1, a), (-1, p), (1, p), (1, a))])
    faces += [[num(coin, a) for a in range(3)] for coin in coins]
    return depli(_dehors(v, faces), fil, decal)


def _dehors(v, faces):
    """Oriente les faces d'un volume convexe centré sur 0."""
    bonnes = []
    for f in faces:
        p = v[f]
        n = np.cross(p, np.roll(p, -1, axis=0)).sum(axis=0)
        bonnes.append(tuple(f if n @ p.mean(axis=0) > 0 else f[::-1]))
    return Piece(v, bonnes, [np.zeros((len(f), 2)) for f in bonnes], [0] * len(bonnes))


def boite(lx, ly, lz, fil='y', sans=''):
    """Boîte à arêtes vives, pour les pièces cachées ou lointaines."""
    d = np.array([lx, ly, lz]) / 2
    coins = [(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    faces = []
    for a in range(3):
        p, q = [k for k in range(3) if k != a]
        for s in (-1, 1):
            if ('+' if s > 0 else '-') + 'xyz'[a] in sans:
                continue
            carre = [{a: s, p: i, q: j} for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            faces.append([coins.index(tuple(g[k] for k in range(3))) for g in carre])
    return depli(_dehors(np.array(coins) * d, faces), fil)


def peau(rangs, debut=True, fin=True, fil='y', rond=False):
    """Volume fait d'anneaux de n points (n, 3) reliés dans l'ordre, fermé par des fonds plats.
    `rond` : déroulé d'un seul tenant autour de l'axe (céramique, plastique galbé), bien plus léger que six projections."""
    rangs = np.array(rangs, dtype=float)
    m, n = rangs.shape[:2]
    if rond:
        grand = c.cumul(max(rangs, key=lambda r: c.cumul(r, True)[-1]), True)
        long = np.mean([c.cumul(rangs[:, j]) for j in range(n)], axis=0)
        p = nappe(rangs, np.tile(grand, (m, 1)), np.tile(long[:, None], (1, n + 1)), boucle=True)
        bouts = [(0, -1)] * debut + [(m - 1, 1)] * fin
        plat = lambda k: rangs[k][:, [i for i in range(3) if i != int(np.ptp(rangs[k], axis=0).argmin())]]
        fonds = [tuple(range(k * n, (k + 1) * n))[::s] for k, s in bouts]
        return Piece(p.v, p.f + fonds, p.uv + [plat(k)[::s] for k, s in bouts], p.ilot + [i + 1 for i in range(len(bouts))]).oriente()
    vide = np.zeros((m, n + 1))
    p = nappe(rangs, vide, vide, boucle=True)
    fonds = [tuple(range(n))[::-1]] * debut + [tuple(range((m - 1) * n, m * n))] * fin
    p = Piece(p.v, p.f + fonds, p.uv + [np.zeros((n, 2))] * len(fonds), [0] * (len(p.f) + len(fonds)))
    return depli(p.oriente(), fil)


def empile(rangs, debut=True, fin=True, fil='y', rond=False):
    """Anneaux empilés selon z : [(contour xy, z), …]. Sert aux portes embouties, cadres et boîtiers."""
    return peau([np.column_stack([np.asarray(co), np.full(len(co), z)]) for co, z in rangs], debut, fin, fil, rond)


def couches(rangs, debut=True, fin=True, fil='z', rond=False):
    """Anneaux empilés selon y : [(contour (x, z), y), …]. Sert aux cuvettes, bacs et boîtiers posés."""
    return peau([np.column_stack([np.asarray(co)[:, 0], np.full(len(co), y), np.asarray(co)[:, 1]]) for co, y in rangs], debut, fin, fil, rond)


def rect(l, h, x=0.0, y=0.0):
    return np.array([(l / 2, h / 2), (-l / 2, h / 2), (-l / 2, -h / 2), (l / 2, -h / 2)]) + [x, y]


def arrondi(l, h, r, n=3, x=0.0, y=0.0):
    return c.section_arrondie(l, h, r, n) + [x, y]


def ovale(demi, avant, arriere, n=28, carre=2.2, dos=2.8):
    """Contour (x, z) d'une cuvette : demi-largeur, bord avant et bord arrière en z ; `dos` rend l'arrière plus carré."""
    milieu, pts = (avant + arriere) / 2 + (arriere - avant) * 0.08, []
    for k in range(n):
        a = c.TAU * k / n
        x, z = math.cos(a), math.sin(a)
        p = dos if z > 0 else carre
        prof = arriere - milieu if z > 0 else milieu - avant
        pts.append((demi * math.copysign(abs(x) ** (2 / p), x), milieu + prof * math.copysign(abs(z) ** (2 / p), z)))
    return np.array(pts)


def profil(contour, largeur, biseau=0.0015, trous=(), chant=True):
    """Silhouette de côté extrudée selon x. `contour` : points (z, y)."""
    return c.plaque(contour, largeur, biseau, trous, chant).tourne('y', -PI / 2)


# --- Cylindres et tubes -------------------------------------------------------------------------------------------

def vers(piece, sens):
    """Tourne une pièce d'axe y vers « +x », « -x », « +z », « -z », « -y » ou « +y »."""
    axe, angle = {'+y': ('x', 0), '-y': ('x', PI), '+z': ('x', PI / 2), '-z': ('x', -PI / 2), '+x': ('z', -PI / 2), '-x': ('z', PI / 2)}[sens]
    return piece.tourne(axe, angle)


def fut(r, h, n=16, ch=0.0008, bas=False):
    """Cylindre d'axe y posé sur y = 0. `ch` : chanfrein du haut (0 : arête vive, plus léger). `bas` : ferme le dessous."""
    rond = c.cercle(r, n)
    rangs = [(rond, 0), (rond, h - ch)] + [(rond * (1 - ch / r), h)] * (ch > 0)
    return couches(rangs, bas, True, rond=True)


def disque(r, n=16):
    """Pastille plate d'axe y, face vers le haut."""
    rond = c.cercle(r, n)
    return Piece(np.column_stack([rond[:, 0], np.zeros(n), -rond[:, 1]]), [tuple(range(n))], [rond], [0])


def trajet(points, coude=0.03, pas=4):
    """Points d'un parcours aux coudes adoucis. `coude` : rayon de raccord ; `pas` : segments par coude."""
    p = [np.array(q, dtype=float) for q in points]
    chemin = [p[0]]
    for a, b, d in zip(p, p[1:], p[2:]):
        u, w = (a - b) / np.linalg.norm(a - b), (d - b) / np.linalg.norm(d - b)
        demi = math.acos(np.clip(u @ w, -1, 1)) / 2
        t = min(coude / math.tan(demi), 0.49 * np.linalg.norm(a - b), 0.49 * np.linalg.norm(d - b))
        e0, e1 = b + u * t, b + w * t
        for k in range(pas + 1):                           # raccord : arc approché par une courbe de Bézier
            s = k / pas
            chemin.append((1 - s) ** 2 * e0 + 2 * s * (1 - s) * b + s * s * e1)
    return np.array(chemin + [p[-1]])


def tuyau(points, r, coude=0.03, n=10, pas=4, bouts=False, haut=(0, 1, 0)):
    """Tube rond qui suit des points, coudes adoucis (voir trajet)."""
    chemin = trajet(points, coude, pas)
    direction = chemin[1] - chemin[0]
    if abs(direction @ np.array(haut)) > 0.98 * np.linalg.norm(direction):
        haut = (0, 0, 1)
    return c.balayage(chemin, c.cercle(r, n), haut, bouchons=bouts)


# --- Détails ------------------------------------------------------------------------------------------------------

def texte(mot, taille, finesse=2):
    """Texte à plat, face vers -z (lisible de l'avant)."""
    return c.texte_plat(mot, taille, finesse).tourne('y', PI)


def touches(places, h=0.004, pente=0.0012):
    """Touches de clavier posées sur y = 0 : [(x, z, largeur, profondeur), …]. Huit sommets par touche."""
    v, f, uv, ilot = [], [], [], []
    for k, (x, z, l, p) in enumerate(places):
        d = len(v)
        for y, r in ((0, 0), (h, pente)):
            v += [(x + sx * (l / 2 - r), y, z + sz * (p / 2 - r)) for sx, sz in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
        for q in ((4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            f.append(tuple(d + i for i in q))
            uv.append(np.array([(v[d + i][0], v[d + i][2]) for i in q]))
            ilot.append(k)
    return Piece(v, f, uv, ilot)


def carreaux(large, haut, pas_x, pas_y, joint=0.004, relief=0.0015):
    """Carrelage dans le plan xy, face vers +z, centré : chaque carreau a ses bords cassés ; les joints restent creux."""
    nx, ny = round(large / pas_x), round(haut / pas_y)
    places = [((i + 0.5) * large / nx - large / 2, -(j + 0.5) * haut / ny + haut / 2, large / nx - joint, haut / ny - joint) for j in range(ny) for i in range(nx)]
    return touches(places, relief, 2 * relief).tourne('x', PI / 2)


def dalle_ecran(l, h):
    """Écran plat face vers -z, UV0 de 0 à 1 (image du jeu à l'endroit, vue de l'avant)."""
    k = c.carreau(ECRAN)
    v = [(l / 2, -h / 2, 0), (-l / 2, -h / 2, 0), (-l / 2, h / 2, 0), (l / 2, h / 2, 0)]
    return Piece(v, [(0, 1, 2, 3)], [np.array([(0, 0), (1, 0), (1, 1), (0, 1)]) * k], [0])


def rectangle(l, h):
    """Étiquette plate dans le plan xy, face vers -z."""
    co = np.array([(l / 2, -h / 2), (-l / 2, -h / 2), (-l / 2, h / 2), (l / 2, h / 2)])
    return Piece(np.column_stack([co, np.zeros(4)]), [(0, 1, 2, 3)], [co], [0])


def patin(r=0.018, h=0.012):
    """Patin réglable rond, posé au sol."""
    return c.tour([(r * 0.9, 0), (r, h * 0.35), (r, h * 0.7), (r * 0.5, h)], 10, carreau_m=0)
