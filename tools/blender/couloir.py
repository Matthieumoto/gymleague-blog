"""Couloir de portage : bande de gazon synthétique ras à bordure en gomme biseautée, repères blancs imprimés.

Emprise 1,00 × 4,00 m, 9 mm d'épaisseur au plus : on marche dessus. Départ du côté -z. Nœuds : `piste` (gazon et bordure) et
`marquage` (lignes de côté, traits tous les 50 cm, mètres chiffrés, départ et demi-tour), posé 0,8 mm au-dessus du gazon.
"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import disques_commun as d  # noqa: E402
from disques_commun import FIL, G, GOMME, c, math, np  # noqa: E402

GAZON = 'tapis-entree.gazon'
W, D = 1.0, 4.0
BORD, H = 0.045, 0.009                           # largeur de la bordure, hauteur de sa lèvre
Y_GAZON, Y_TRAIT = 0.0075, 0.0083
X_LIGNE, L_LIGNE = 0.405, 0.040                  # lignes de côté : axe et largeur
Z_DEPART = 1.75                                  # traits de départ et de demi-tour, depuis le centre : 3,50 m de course
TRAIT, L_TRAIT = 0.030, 0.16


def nappe_plate(x0, x1, z0, z1, y, nx=1, nz=1):
    """Rectangle horizontal, face vers le haut, découpé en nx × nz (le rangement d'UV1 le coupe entre deux faces)."""
    xs, zs = np.linspace(x0, x1, nx + 1), np.linspace(z0, z1, nz + 1)
    pts = [[(x, y, z) for x in xs] for z in zs]
    return c.nappe(pts, np.tile(xs, (nz + 1, 1)), np.tile(-zs[:, None], (1, nx + 1))).retourne()


def bordure():
    """Cadre biseauté d'un seul tenant : pente vers l'extérieur, lèvre plate, retour sur le gazon. Coins à l'onglet."""
    a, b = W / 2, D / 2
    rangs = [(0.0, 0.0), (0.002, 0.0022), (BORD * 0.62, H - 0.0006), (BORD * 0.72, H), (BORD - 0.002, H), (BORD, Y_GAZON - 0.001)]
    largeurs = c.cumul(rangs)
    pieces = []
    for cx, cz, long, court in ((1, 0, b, a), (-1, 0, b, a), (0, 1, a, b), (0, -1, a, b)):
        n = max(2, round(2 * long / 0.8))
        pts, u, v = [], [], []
        for (retrait, y), l in zip(rangs, largeurs):
            t = np.linspace(-1, 1, n + 1) * (long - retrait)
            pts.append([(cx * (court - retrait), y, k * cx) if cx else (-k * cz, y, cz * (court - retrait)) for k in t])
            u.append(t)
            v.append(np.full(n + 1, l))
        p = c.nappe(pts, np.array(u), np.array(v))
        pieces.append(p if normale_haute(p) else p.retourne())
    return c.assemble(*pieces)


def normale_haute(p):
    q = p.v[list(p.f[len(p.f) // 2])]
    return np.cross(q[1] - q[0], q[2] - q[1])[1] > 0


def texte(mot, taille, x, z, demi_tour=False):
    """Inscription lisible en regardant vers +z (depuis le départ), ou vers -z si `demi_tour`."""
    q = c.texte_plat(mot, taille, 5).tourne('x', -G)               # à plat, haut des lettres vers -z
    return q.tourne('y', 0 if demi_tour else math.pi).place(x, Y_TRAIT, z)


def marquage():
    p = d.Pieces()
    for s in (-1, 1):                                              # lignes de côté
        p.met(FIL, nappe_plate(s * X_LIGNE - L_LIGNE / 2, s * X_LIGNE + L_LIGNE / 2, -Z_DEPART + 0.03, Z_DEPART - 0.03, Y_TRAIT, 1, 5))
        p.met(FIL, nappe_plate(-X_LIGNE - L_LIGNE / 2, X_LIGNE + L_LIGNE / 2, s * Z_DEPART - 0.030, s * Z_DEPART + 0.030, Y_TRAIT))
    bord = X_LIGNE - L_LIGNE / 2
    for k in range(1, 7):                                          # tous les 50 cm : petit trait, plus long à chaque mètre
        z = -Z_DEPART + 0.5 * k
        long = L_TRAIT if k % 2 == 0 else L_TRAIT * 0.45
        for s in (-1, 1):
            x0, x1 = sorted((s * bord, s * (bord - long)))
            p.met(FIL, nappe_plate(x0, x1, z - TRAIT / 2, z + TRAIT / 2, Y_TRAIT))
        if k % 2 == 0:
            p.met(FIL, texte(f'{k // 2} M', 0.200, 0, z))
    p.met(FIL, texte('DÉPART', 0.120, 0, -(Z_DEPART + D / 2 - BORD) / 2 - 0.013), texte('DEMI-TOUR', 0.120, 0, (Z_DEPART + D / 2 - BORD) / 2 + 0.013))
    return p


def construit():
    d.teintes({GAZON: 0x7FE070, FIL: 0xE4E6E2})
    x, z = W / 2 - BORD + 0.002, D / 2 - BORD + 0.002
    piste = [(GAZON, nappe_plate(-x, x, -z, z, Y_GAZON, 2, 10)), (GOMME, bordure())]
    c.objet('piste', piste, angle=30, pondere=False)
    c.objet('marquage', marquage(), angle=30, pondere=False)


if __name__ == '__main__':
    c.scene_vide()
    construit()
    print('EXPORT', d.exporte('carry_lane'))
