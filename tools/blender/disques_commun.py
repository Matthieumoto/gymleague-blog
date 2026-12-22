"""Pièces communes des machines à disques, de l'étagère à kettlebells et du couloir : tubes cintrés, soudures de biais,
visserie, rouleaux gainés, poignées, goupilles de réglage, manchons et piles de disques.

Même repère et mêmes conventions que formes.py et commun.py, qui ne sont pas modifiés. Scripts servis : tirage.py, legcurl.py,
etagere_kb.py, couloir.py, disque_barre.py.
"""
import json
import struct
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun as c  # noqa: E402
from commun import math, np  # noqa: E402

ACIER, CHROME, FONTE, CUIR, MOUSSE = 'acier-brosse', 'chrome-molete', 'fonte', 'cuir-noir', 'mousse-grip'
NOIR, GOMME, ORANGE, BLANC, FIL, ROUGE = (f'metal-peint.{t}' for t in ('noir', 'gomme', 'orange', 'blanc', 'fil', 'rouge'))
TEINTES = {NOIR: 0x1C1E21, GOMME: 0x1F2022, ORANGE: 0xFF6A13, BLANC: 0xE9EAEC, FIL: 0x6F7278, ROUGE: 0xA31C24}
R_MANCHON, R_AXE = 0.0245, 0.0125         # manchon olympique de 50 mm, axes de 25 mm
G = math.pi / 2                           # quart de tour

# Surface utile au couloir, absente de la table commune : (mètres par carreau, rugosité, métal, couleur).
c.MATIERES.setdefault('tapis-entree', (0.50, 0.95, 0.0, 0xFFFFFF))


def teintes(extra=None):
    for nom, valeur in {**TEINTES, **(extra or {})}.items():
        c.matiere(nom, valeur)


def unitaire(v):
    v = np.asarray(v, dtype=float)
    return v / np.linalg.norm(v)


# --- Placement ----------------------------------------------------------------------------------------------------

def _base(direction, haut):
    t = unitaire(direction)
    n = np.asarray(haut, dtype=float)
    n = unitaire(n - (n @ t) * t)
    return np.cross(n, t), n, t


def aligne(piece, direction, haut=(1, 0, 0), position=(0, 0, 0)):
    """Pose une pièce dessinée le long de z : z suit `direction`, y suit `haut`, l'origine va à `position`."""
    p = piece.copie()
    p.v = p.v @ np.array(_base(direction, haut)) + np.array(position, dtype=float)
    return p


def dresse(piece, normale, position=(0, 0, 0)):
    """Pose une pièce dessinée le long de y (vis, goupille, pièce tournée) sur une surface de normale donnée."""
    haut = (1, 0, 0) if abs(unitaire(normale)[0]) < 0.9 else (0, 1, 0)
    return aligne(piece.tourne('x', G), normale, haut, position)


def miroir(modele, nom, parent=None):
    """Exemplaire symétrique (x inversé) : même maillage dans le .glb. Le pivot est en (-x, y, z)."""
    x, y, z = modele['origine']
    o = c.jumeau(modele, nom, (-x, y, z), 0.0, parent)
    o.scale = (-1, 1, 1)
    return o


def jumeau_droit(modele, nom, parent):
    """Copie d'une pièce portée par un bras en miroir, tournée d'un demi-tour : ses inscriptions restent lisibles."""
    o = c.bpy.data.objects.new(nom, modele.data)
    c.bpy.context.scene.collection.objects.link(o)
    o.parent, o.location, o.scale = parent, modele.location, (1, -1, 1)
    o['origine'] = list(modele['origine'])
    return o


def decale_uv(piece, du, dv):
    """Fait glisser l'image d'une pièce, en mètres : pour écarter un joint de dalle, par exemple."""
    p = piece.copie()
    p.uv = [np.asarray(u) + (du, dv) for u in p.uv]
    return p


# --- Tubes et tôles -----------------------------------------------------------------------------------------------

def cintre(points, rayon=0.08, pas=4):
    """Ligne brisée dont les angles deviennent des arcs de cintrage."""
    p = [np.asarray(a, dtype=float) for a in points]
    chemin = [p[0]]
    for a, b, d in zip(p, p[1:], p[2:]):
        u, v = unitaire(a - b), unitaire(d - b)
        t = rayon / math.tan(math.acos(max(-1, min(1, u @ v))) / 2)
        t = min(t, 0.49 * np.linalg.norm(a - b), 0.49 * np.linalg.norm(d - b))
        chemin += [(1 - k) ** 2 * (b + u * t) + 2 * k * (1 - k) * b + k * k * (b + v * t) for k in np.linspace(0, 1, pas + 1)]
    return np.array([*chemin, p[-1]])


def tube_cintre(points, largeur=0.05, hauteur=0.05, rayon=0.007, courbure=0.10, haut=(1, 0, 0), pas=5):
    return c.balayage(cintre(points, courbure, pas), c.section_arrondie(largeur, hauteur, rayon, 2), haut, bouchons=False)


def rond(points, r, courbure=0.03, cotes=12, haut=(0, 0.3, 1), pas=4, tuile=0.2):
    """Tube rond, droit ou cintré."""
    return c.balayage(cintre(points, courbure, pas), c.cercle(r, cotes), haut, bouchons=False, tour_entier=tuile)


def soudure(pied, axe, largeur, hauteur, haut=(1, 0, 0), normale=(0, 1, 0), rayon=0.008, taille=0.005):
    """Cordon au pied d'un tube, même de biais : il suit la rencontre du tube et du plan de normale donnée."""
    dx, dy, t = _base(axe, haut)
    n, pied, anneaux = unitaire(normale), np.asarray(pied, dtype=float), []
    if t @ n < 0:
        return soudure(pied, -t, largeur, hauteur, haut, normale, rayon, taille)
    for gros, monte in ((taille, 0.0), (0.45 * taille, 0.55 * taille), (0.0, taille)):
        s = c.section_arrondie(largeur + 2 * gros, hauteur + 2 * gros, rayon + gros, 2)
        pts = pied + s[:, :1] * dx + s[:, 1:] * dy
        anneaux.append(pts + ((monte - (pts - pied) @ n) / (t @ n))[:, None] * t)
    pts = np.array(anneaux)
    u = np.tile(c.cumul(pts[0], True), (3, 1))
    v = np.tile(np.array([0, 0.8, 1.6])[:, None] * taille, (1, pts.shape[1] + 1))
    return c.nappe(pts, u, v, boucle=True)


def enveloppe(cercles, n=16):
    """Contour tendu autour de cercles (x, y, rayon) : découpe d'une joue ou d'un gousset aux angles ronds."""
    pts = sorted({(round(x + r * math.cos(c.TAU * i / n), 6), round(y + r * math.sin(c.TAU * i / n), 6)) for x, y, r in cercles for i in range(n)})

    def demi(points):
        pile = []
        for p in points:
            while len(pile) > 1 and (pile[-1][0] - pile[-2][0]) * (p[1] - pile[-2][1]) <= (pile[-1][1] - pile[-2][1]) * (p[0] - pile[-2][0]) + 1e-12:
                pile.pop()
            pile.append(p)
        return pile[:-1]

    return np.array(demi(pts) + demi(pts[::-1]))


def joue(contour_zy, x, epaisseur=0.008, biseau=0.0014, trous=()):
    """Tôle dans le plan zy (contour en couples z, y), centrée en x."""
    return c.plaque(contour_zy, epaisseur, biseau, trous).tourne('y', -G).place(x)


def tole_pliee(points, rayon, epaisseur, longueur, pas=4):
    """Tôle pliée le long de x, donnée par sa ligne moyenne dans le plan zy, bords cassés."""
    ligne = cintre([(z, y, 0) for z, y in points], rayon, pas)[:, :2]
    d = np.gradient(ligne, axis=0)
    n = np.column_stack([-d[:, 1], d[:, 0]]) / np.linalg.norm(d, axis=1)[:, None] * epaisseur / 2
    return c.plaque(np.vstack([ligne + n, (ligne - n)[::-1]]), longueur, 0.0008).tourne('y', -G)


def semelle(lx, lz, h=0.013):
    """Semelle en gomme sous un tube posé à 12 mm du sol : seul le chant se voit."""
    return c.balayage([(0, 0, 0), (0, h, 0)], c.section_arrondie(lx, lz, 0.008, 2), haut=(0, 0, 1), bouchons=False)


# --- Petites pièces -----------------------------------------------------------------------------------------------

def prisme(rayon, bas, haut, cotes=6, retrait=0.0):
    """Tête de vis : prisme fermé en haut d'une seule face, axe y, dessous ouvert."""
    a, b = c.cercle(rayon, cotes), c.cercle(rayon - retrait, cotes)
    anneau = lambda s, y: [(x, y, -z) for x, z in s]
    tour_u = c.cumul(a, True)
    corps = c.nappe([anneau(a, bas), anneau(b, haut)], np.tile(tour_u, (2, 1)), np.tile([[0.0], [haut - bas]], (1, cotes + 1)), boucle=True)
    corps.f.append(tuple(range(cotes, 2 * cotes)))
    corps.uv.append(np.array(b))
    corps.ilot.append(1)
    return corps


def vis(r=0.0070, simple=False):
    """Vis à tête hexagonale sur sa rondelle, axe y, posée sur y = 0. `simple` : sans rondelle, pour les vis peu visibles."""
    if simple:
        return prisme(r * 1.50, -0.0005, 0.0055, 6, r * 0.12)
    rondelle = c.tour([(r * 1.95, -0.0005), (r * 1.30, 0.0022)], 8, carreau_m=0)
    return c.assemble(rondelle, prisme(r * 1.40, 0.0012, 0.0066, 6, r * 0.10))


def trou(r=0.0065):
    """Trou de réglage : pastille sombre à peine bombée, axe y."""
    return c.tour([(r + 0.0010, -0.0002), (0, 0.0012)], 8)


def goupille():
    """Goupille de réglage à ressort, axe y : bague vissée en acier, bouton orange. Renvoie des couples (matière, pièce)."""
    bague = c.tour([(0.0135, -0.001), (0.0135, 0.010), (0.0115, 0.012), (0.0085, 0.020)], 8)
    bouton = c.tour([(0.0100, 0.019), (0.0180, 0.0245), (0.0180, 0.036), (0.0140, 0.041), (0.0, 0.0425)], 10)
    return [(ACIER, bague), (ORANGE, bouton)]


def rouleau(longueur, r=0.060, segments=16):
    """Rouleau gainé, axe x, centré : flanc galbé, une couture creuse près de chaque bout, joue rentrée. (cuir, bouchons)"""
    d = longueur / 2
    demi = [(0.020, d), (r - 0.017, d - 0.0005), (r - 0.0050, d - 0.0060), (r, d - 0.021),
            (r - 0.0002, d - 0.031), (r - 0.0024, d - 0.0338), (r + 0.0002, d - 0.037), (r + 0.0014, d * 0.35)]
    cuir = c.tour([(a, -b) for a, b in demi] + demi[::-1], segments, c.carreau(CUIR))
    bout = c.tour([(0.021, d - 0.003), (0.0205, d + 0.004), (R_AXE, d + 0.006)], 12)
    bouts = c.assemble(bout, bout.tourne('x', math.pi))
    return cuir.tourne('z', -G), bouts.tourne('z', -G)


def poignee(longueur, r=0.0165, fermee=False):
    """Prise en mousse, axe x, de x = 0 à x = longueur, avec collerettes. Renvoie (mousse, embouts). `fermee` : bouts visibles."""
    prof = [(r, 0.0005), (r + 0.0007, 0.005), (r + 0.0007, longueur - 0.005), (r, longueur - 0.0005)]
    if fermee:
        prof = [(R_AXE, 0.0), *prof, (R_AXE, longueur)]
    mousse = c.tour(prof, 14, 0)
    bague = c.tour([(R_AXE, -0.004), (r + 0.0035, -0.004), (r + 0.0045, 0.0005), (r, 0.002)], 12)
    bout = c.tour([(r, longueur - 0.002), (r + 0.0035, longueur - 0.001), (r + 0.0040, longueur + 0.004), (r + 0.0015, longueur + 0.0085), (0, longueur + 0.0095)], 12)
    return mousse.tourne('z', -G), c.assemble(bague, bout).tourne('z', -G)


def manchon(racine, depart, fin, r=R_MANCHON):
    """Manchon porte-disques, axe x : pied soudé au levier en `racine`, collerette d'arrêt, tube brossé, bout chanfreiné."""
    prof = [(r, racine), (r, depart), (0.0445, depart + 0.0015), (0.0445, depart + 0.0095), (r, depart + 0.010),
            (r, fin - 0.004), (r - 0.0035, fin), (r - 0.0100, fin), (0, fin - 0.0030)]
    return c.tour(prof, 14).tourne('z', -G)


def strie(longueur, large=0.010, haut=0.0024):
    """Nervure moulée d'un tapis, axe x, posée sur y = 0 : trois faces, dessous absent."""
    profil = np.array([(0, large / 2), (haut, large / 2 - 0.0016), (haut, 0.0016 - large / 2), (0, -large / 2)])
    pts = [[(x, y, z) for x in (-longueur / 2, longueur / 2)] for y, z in profil]
    v = np.tile(c.cumul(profil)[:, None], (1, 2))
    return c.nappe(pts, np.tile([0, longueur], (4, 1)), v)


def passepoil(q, rayon=0.0038):
    """Passepoil d'un coussin (formes.Coussin) réduit à ce qui dépasse du cuir : trois faces, bords enfouis dessus et dessous."""
    bord = q.contour()
    t = np.roll(bord, -1, axis=0) - np.roll(bord, 1, axis=0)
    n = np.column_stack([t[:, 1], -t[:, 0]]) / np.linalg.norm(t, axis=1)[:, None]
    angles = np.radians([-125, -45, 35, 115])
    pts = [np.column_stack([bord[:, 0] + n[:, 0] * e, np.full(len(bord), q.flanc + rayon * math.sin(a)), bord[:, 1] + n[:, 1] * e])
           for a, e in ((a, rayon * math.cos(a) + 0.001) for a in angles)]
    u = np.tile(c.cumul(bord, True), (4, 1))
    v = np.tile((angles - angles[0])[:, None] * rayon, (1, len(bord) + 1))
    p = c.nappe(np.array(pts), u, v, boucle=True)
    k = len(bord)                                              # une face du rang du milieu doit regarder vers l'extérieur
    a, b, d = (p.v[i] for i in p.f[k][:3])
    dehors = np.cross(b - a, d - b)[[0, 2]] @ n[0]
    return p if dehors > 0 else p.retourne()


def capuchon(r, x, saillie=0.010):
    """Cache en plastique sur le bout d'un moyeu, axe x, vers l'extérieur."""
    return c.tour([(r, -0.004), (r + 0.002, -0.002), (r + 0.002, saillie * 0.6), (r - 0.004, saillie), (0, saillie + 0.0015)], 18).tourne('z', -G).place(x)


def cache(piece, voit):
    """Retire les faces invisibles : `voit` reçoit les sommets d'une face et dit si on la garde."""
    garde = [i for i, f in enumerate(piece.f) if voit(piece.v[list(f)])]
    utiles = sorted({k for i in garde for k in piece.f[i]})
    rang = {k: n for n, k in enumerate(utiles)}
    return c.Piece(piece.v[utiles], [tuple(rang[k] for k in piece.f[i]) for i in garde], [piece.uv[i] for i in garde], [piece.ilot[i] for i in garde])


def pile(rayon=0.200, epais=0.034, petit=0.140, petit_epais=0.026, texte='10 KG'):
    """Disques d'un côté, enfilés vers +x : le grand commence en x = 0. Collier de serrage à la fin."""
    grand, _ = c.disque(rayon, epais, segments=24, jante=45)
    plein, _ = c.disque_plein(petit, petit_epais, segments=32)
    dos, alesage = -petit_epais * 0.45, 0.027                # le dos touche le grand disque, l'alésage est sur le manchon
    hors_alesage = lambda v: np.hypot(v[:, 1], v[:, 2]).max() > alesage
    moyen = cache(plein, lambda v: v[:, 0].max() > dos and hors_alesage(v))
    bord = c.cercle(petit - 0.0045, 32)[::-1]                 # dos d'une seule face : on le voit par les poignées du grand
    moyen = c.assemble(moyen, c.Piece([(-petit_epais / 2, y, z) for y, z in bord], [tuple(range(32))], [bord], [0]))
    # le milieu du grand disque est caché par le petit, sauf dans ses poignées (faces non tournées vers l'avant)
    couvert = lambda v: v[:, 0].min() > epais * 0.1 and np.hypot(v[:, 1], v[:, 2]).max() < petit - 0.036
    grand = cache(grand, lambda v: hors_alesage(v) and not couvert(v))
    x1, x2 = epais / 2 + 0.001, epais + petit_epais / 2 + 0.0025
    x3 = x2 + petit_epais / 2 + 0.013
    lettres = c.texte_plat(texte, 0.030, 2).tourne('y', G).place(x2 + petit_epais * 0.225 + 0.0006, petit * 0.58, 0)
    collier = c.tour([(0.0250, -0.011), (0.036, -0.011), (0.038, -0.009), (0.038, 0.009), (0.036, 0.011), (0.0250, 0.011)], 14).tourne('z', -G)
    levier = c.bloc(0.034, 0.009, 0.016, 0.002, 0.003).place(x3 + 0.009, 0.0410, 0)
    return [(FONTE, grand.place(x1)), (FONTE, moyen.place(x2)), (NOIR, collier.place(x3)), (ORANGE, levier), (BLANC, lettres)]


class Pieces(list):
    """Liste de couples (matière, pièce) avec un raccourci par matière."""

    def met(self, matiere, *pieces):
        self.extend((matiere, p) for p in pieces)
        return self

    def patin(self, x, z, lx=0.050, lz=0.056):
        return self.met(GOMME, semelle(lx, lz).place(x, 0, z))

    def bouchon(self, position, direction, largeur=0.06, hauteur=0.06, haut=(0, 1, 0), profondeur=0.013, n=2):
        return self.met(GOMME, aligne(c.embout(largeur + 0.002, hauteur + 0.002, profondeur, n=n), direction, haut, position))

    def visse(self, normale, *positions, r=0.0070, simple=False):
        return self.met(ACIER, *(dresse(vis(r, simple), normale, p) for p in positions))

    def goupille(self, normale, position):
        self.extend((m, dresse(p, normale, position)) for m, p in goupille())
        return self


# --- Export -------------------------------------------------------------------------------------------------------

def exporte(nom):
    """Export commun, puis en-tête allégé : c'est un dixième du poids d'une machine aux nombreuses pièces."""
    chemin = c.exporte(nom)
    allege(chemin)
    return chemin


def redresse(noeud):
    """Un miroir sort de Blender en (demi-tour autour de x, échelle -1 -1 -1). On le réécrit (sans rotation, échelle -1 1 1) :
    le jeu peut alors animer `rotation.x` de la même façon sur les deux bras."""
    if max(noeud.get('scale', [1])) >= 0:
        return
    x, y, z, w = noeud.get('rotation', [0, 0, 0, 1])
    q = np.array([w, z, -y, -x])
    noeud['scale'] = [noeud['scale'][0], -noeud['scale'][1], -noeud['scale'][2]]
    if abs(q[3]) > 1 - 1e-6:
        noeud.pop('rotation', None)
    else:
        noeud['rotation'] = [float(v) for v in q]


def allege(chemin):
    """Regroupe les tampons de même nature dans une seule vue et raccourcit l'écriture des nombres. Les données ne changent pas."""
    brut = Path(chemin).read_bytes()
    n = struct.unpack_from('<I', brut, 12)[0]
    doc, binaire = json.loads(brut[20:20 + n]), brut[28 + n:]
    familles = {}
    for acc in doc['accessors']:
        vue = doc['bufferViews'][acc['bufferView']]
        cle = (vue['target'], acc['componentType'], acc['type'], vue.get('byteStride'))
        familles.setdefault(cle, []).append((acc, binaire[vue['byteOffset']:vue['byteOffset'] + vue['byteLength']]))
    vues, blocs, taille = [], [], 0
    for rang, ((cible, _, _, pas), membres) in enumerate(familles.items()):
        debut = taille
        for acc, octets in membres:
            acc['bufferView'] = rang
            if taille > debut:
                acc['byteOffset'] = taille - debut
            for borne in ('min', 'max'):
                if borne in acc:
                    acc[borne] = [float(str(np.float32(v))) for v in acc[borne]]       # écriture la plus courte du même nombre
            blocs.append(octets)
            taille += len(octets)
        vues.append({'buffer': 0, 'byteOffset': debut, 'byteLength': taille - debut, 'target': cible, **({'byteStride': pas} if pas else {})})
    doc['bufferViews'] = vues
    for noeud in doc['nodes']:
        redresse(noeud)
        for cle in ('translation', 'rotation', 'scale'):
            if cle in noeud:
                noeud[cle] = [round(v, 6) for v in noeud[cle]]
    texte = json.dumps(doc, separators=(',', ':'), ensure_ascii=False).encode()
    texte += b' ' * (-len(texte) % 4)
    Path(chemin).write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(texte) + taille) + struct.pack('<I4s', len(texte), b'JSON') + texte
                             + struct.pack('<I4s', taille, b'BIN\0') + b''.join(blocs))
