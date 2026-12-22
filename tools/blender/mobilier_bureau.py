"""Bureau du gérant : table (desk.glb), fauteuil (office_chair.glb), ordinateur (computer.glb), téléphone fixe (phone.glb).

Avant vers -z : le côté où l'on s'assoit pour la table, l'ordinateur et le téléphone ; le sens du regard pour le fauteuil.
desk : `plateau`, `pietement`, `caisson`, `tiroir_1` à `tiroir_3` (sortent vers l'avant : position.z de 0 à -0,38 m).
office_chair : `pied` (enfants `roulette_1` à `roulette_5`) et `assise` (tout le haut, tourne autour de y). computer : `moniteur`, `ecran` (image du jeu), `clavier`, `souris`.
phone : `base`, `combine` (se soulève), `cordon` (à cacher quand le combiné est décroché), `ecran`.
Les écrans ont des UV0 de 0 à 1 ; texture.flipY = false, comme tout .glb. L'écran de computer.glb est à z = +0,18 : posé à (0,90 ; 3,85) sur
le bureau du jeu, il tombe sur la boîte PC de sim/geometry.js.
"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import mobilier_commun as m  # noqa: E402
from mobilier_commun import PI, c, np  # noqa: E402


# --- Table --------------------------------------------------------------------------------------------------------

def tiroir_caisson(h, nom, y, parent, x, z0, large, prof):
    """Tiroir en tôle : façade, poignée en étrier, bac ouvert."""
    p = [(m.CLAIR, m.panneau(large, h - 0.004, 0.016, 0.0018).place(x, y, z0))]
    yp = y + h / 2 - 0.034
    barre = [(x - 0.064, yp, z0 - 0.007), (x - 0.064, yp, z0 - 0.030), (x + 0.064, yp, z0 - 0.030), (x + 0.064, yp, z0 - 0.007)]
    p.append((m.ACIER, m.tuyau(barre, 0.0045, 0.010, 8, 3)))
    zc = z0 + 0.008 + (prof - 0.03) / 2
    p.append((m.GOMME, m.boite(large - 0.036, 0.004, prof - 0.03, 'z').place(x, y - h / 2 + 0.014, zc)))
    for s in (-1, 1):
        p.append((m.GOMME, m.boite(0.004, h * 0.62, prof - 0.03, 'z').place(x + s * (large / 2 - 0.020), y - h * 0.10, zc)))
    p.append((m.GOMME, m.boite(large - 0.036, h * 0.62, 0.004).place(x, y - h * 0.10, z0 + prof - 0.024)))
    m.obj(nom, p, (x, y, z0), parent)


def desk():
    lx, lz, h, e = 1.30, 0.60, 0.75, 0.025
    plat = [(m.BOIS, m.panneau(lx, e, lz, 0.0025, 'x', (0.2, 0.9)).place(0, h - e / 2, 0))]
    plat.append((m.GOMME, m.c.tour([(0.034, 0), (0.034, 0.002), (0.030, 0.0032), (0, 0.0015)], 20, carreau_m=0).place(-0.46, h, 0.215)))
    plateau = m.obj('plateau', plat)
    # piètement : deux cadres en tube, lisse, voile de fond
    p, t, x, ztot = [], 0.045, 0.585, 0.255
    dessous = h - e
    for s in (-1, 1):
        for z in (-ztot, ztot):
            p.append((m.ANTHRACITE, m.c.tube((s * x, 0.016, z), (s * x, dessous - 0.002, z), t, t, 0.006, haut=(0, 0, 1))))
            p.append((m.GOMME, m.patin(0.019, 0.017).place(s * x, 0, z)))
            p.append((m.GOMME, m.boite(t - 0.003, 0.003, t - 0.003, sans='+y').place(s * x, 0.0165, z)))
        p.append((m.ANTHRACITE, m.c.tube((s * x, dessous - 0.024, -ztot + t / 2), (s * x, dessous - 0.024, ztot - t / 2), t, t, 0.006)))
        p.append((m.ANTHRACITE, m.c.tube((s * x, 0.120, -ztot + t / 2), (s * x, 0.120, ztot - t / 2), 0.030, 0.030, 0.005)))
        for z in (-ztot + 0.09, ztot - 0.09):             # vis du plateau
            p.append((m.ACIER, m.vers(m.c.boulon(0.006, 0.004), '-x' if s > 0 else '+x').place(s * (x - t / 2), dessous - 0.024, z)))
    p.append((m.ANTHRACITE, m.c.tube((-x + t / 2, dessous - 0.024, ztot), (x - t / 2, dessous - 0.024, ztot), t, t, 0.006)))
    p.append((m.CLAIR, m.panneau(2 * x - t - 0.004, 0.330, 0.010, 0.0015, 'x').place(0, dessous - 0.215, ztot - 0.004)))
    for s in (-1, 1):
        for y in (0.10, 0.29):
            p.append((m.ACIER, m.vers(m.c.boulon(0.006, 0.004), '-z').place(s * 0.52, dessous - y, ztot - 0.009)))
    m.obj('pietement', p, parent=plateau)
    # caisson à trois tiroirs, à gauche de la personne assise (côté +x : elle regarde vers +z)
    large, prof, bas, haut = 0.300, 0.460, 0.110, dessous - 0.055
    xc, zc = 0.402, -0.020
    q = [(m.ANTHRACITE, m.panneau(0.014, haut - bas, prof, 0.0015).place(xc + s * (large / 2 + 0.008), (haut + bas) / 2, zc)) for s in (-1, 1)]
    q += [(m.ANTHRACITE, m.panneau(large + 0.030, 0.012, prof, 0.0015, 'x').place(xc, y, zc)) for y in (haut, bas)]
    q.append((m.ANTHRACITE, m.boite(large, haut - bas, 0.008).place(xc, (haut + bas) / 2, zc + prof / 2 - 0.004)))
    for s in (-1, 1):
        for z in (-0.12, 0.12):
            q.append((m.ANTHRACITE, m.boite(0.030, 0.052, 0.030, sans='-y,+y').place(xc + s * 0.10, haut + 0.030, zc + z)))
    q.append((m.POLI, m.vers(m.fut(0.0085, 0.004, 14, 0), '-z').place(xc + 0.115, haut - 0.022, zc - prof / 2 - 0.0085)))
    caisson = m.obj('caisson', q, parent=plateau)
    utile = haut - bas - 0.020
    y = haut - 0.010
    for k, part in enumerate((0.27, 0.27, 0.46)):
        hh = utile * part
        tiroir_caisson(hh, f'tiroir_{k + 1}', y - hh / 2, caisson, xc, zc - prof / 2 - 0.001, large - 0.004, prof - 0.02)
        y -= hh


# --- Fauteuil -----------------------------------------------------------------------------------------------------

def roulette():
    """Roulette double : deux galets, capot, axe vertical. Origine au sol, sous l'axe."""
    r = 0.026
    galet = m.c.tour([(0.006, -0.0085), (r - 0.003, -0.0085), (r, -0.005), (r, 0.005), (r - 0.003, 0.0085), (0.006, 0.0085)], 14, carreau_m=0)
    p = [(m.GOMME, m.vers(galet, '+x').place(s * 0.0165, r, 0.014)) for s in (-1, 1)]
    capot = [(0.014 + (r + 0.004) * np.cos(a), r + (r + 0.004) * np.sin(a)) for a in np.linspace(-0.25, PI * 0.86, 8)] + [(-0.012, r + 0.008), (0.010, r - 0.004)]
    p.append((m.PLASTIQUE, m.profil(capot, 0.014, 0.001)))
    p.append((m.POLI, m.c.tour([(0.0055, r + 0.018), (0.0055, 0.072)], 8, carreau_m=0)))
    return p


def pied():
    p, n, long = [], 5, 0.262
    vieux = lambda l, h: m.arrondi(l, h, min(l, h) * 0.30, 2)
    for k in range(n):
        a = c.TAU * k / n + PI / 10
        branche = m.empile([(vieux(0.058, 0.046) + [0, 0.094], 0.030), (vieux(0.050, 0.036) + [0, 0.091], long * 0.55), (vieux(0.036, 0.024) + [0, 0.083], long), (vieux(0.026, 0.014) + [0, 0.083], long + 0.010)], False)
        p.append((m.PLASTIQUE, branche.tourne('y', a)))
    p.append((m.PLASTIQUE, m.c.tour([(0.044, 0.064), (0.046, 0.070), (0.046, 0.112), (0.040, 0.122), (0.0272, 0.124)], 20, carreau_m=0)))
    p.append((m.PLASTIQUE, m.c.tour([(0.027, 0.120), (0.027, 0.232), (0.0245, 0.236), (0.014, 0.236)], 18, carreau_m=0)))    # fût du vérin
    p.append((m.POLI, m.c.tour([(0.0140, 0.230), (0.0140, 0.365)], 14, carreau_m=0)))
    bas = m.obj('pied', p)
    premiere = None
    for k in range(n):                                    # cinq roulettes : un seul maillage dans le fichier
        a = c.TAU * k / n + PI / 10
        centre = (long * 0.965 * np.sin(a), 0, long * 0.965 * np.cos(a))
        if premiere is None:
            premiere = m.obj('roulette_1', [(mat, q.place(*centre)) for mat, q in roulette()], centre, bas)
        else:
            c.jumeau(premiere, f'roulette_{k + 1}', centre, 1.9 * k, bas)


class Coussin(c.Coussin):
    """Coussin aux angles bien ronds : plus de points dans les coins, moins sur les côtés."""

    def contour(self, par_coin=7, pas=0.10):
        return super().contour(par_coin, pas)


def coussin_courbe(coussin, f):
    """Dessus, passepoil, flancs et fond d'un coussin, déformés par f(sommets)."""
    pieces = [(m.TISSU, coussin.dessus(15, 0.055)), (m.PLASTIQUE, coussin.passepoil()), (m.TISSU, coussin.flancs())]
    sortie = []
    for mat, q in pieces:
        q = q.copie()
        q.v = f(q.v)
        sortie.append((mat, q))
    return sortie


def office_chair():
    pied()
    p = []
    # mécanisme et assise galbée, bord avant qui descend
    p.append((m.PLASTIQUE, m.c.bloc(0.150, 0.045, 0.200, 0.008, 0.010).place(0, 0.385, 0.01)))
    p.append((m.POLI, m.tuyau([(-0.070, 0.385, -0.04), (-0.190, 0.385, -0.04), (-0.225, 0.392, -0.052)], 0.0045, 0.02, 8, 3)))
    p.append((m.PLASTIQUE, m.c.bloc(0.012, 0.026, 0.044, 0.004, 0.005).place(-0.232, 0.393, -0.053)))
    y0 = 0.412
    assise = Coussin(0.470, 0.460, flanc=0.040, galbe=0.030, coin=0.085, graine=5)

    def pose_assise(v):
        x, y, z = v.T
        y = y + 0.020 * (2 * x / 0.47) ** 2 - 0.045 * np.clip((-z - 0.13) / 0.10, 0, 1.3) ** 2 - 0.008 * np.exp(-((z - 0.05) / 0.11) ** 2) * (1 - (2 * x / 0.47) ** 2)
        return np.column_stack([x, y + y0, z - 0.012])

    p += coussin_courbe(assise, pose_assise)
    coque = m.couches([(m.arrondi(0.300, 0.300, 0.06, 4), 0.404), (m.arrondi(0.440, 0.420, 0.08, 4, y=0.004), 0.420), (m.arrondi(0.452, 0.432, 0.08, 4, y=0.004), 0.434)], True, False, rond=True)
    p.append((m.PLASTIQUE, coque.place(0, 0, -0.008)))
    # dossier : coussin redressé, creux lombaire, coque au dos
    h_dos, y_dos = 0.470, 0.760
    dossier = Coussin(0.430, h_dos, flanc=0.026, galbe=0.026, coin=0.095, graine=9)

    def pose_dos(v):
        x, y, z = v.T                                     # z : bas (+) vers haut (-) ; y : épaisseur, vers l'avant
        haut = -z
        fleche = 0.026 * np.cos(np.clip((haut + 0.10) / 0.16, -PI / 2, PI / 2)) - 0.30 * np.clip(haut - 0.06, 0, None) ** 1.5 + 0.10 * (x / 0.215) ** 2 * 0.40
        large = 1 - 0.10 * np.clip(haut / 0.235, 0, 1) ** 2
        prof = 0.198 + 0.10 * (haut + 0.235) - y - fleche
        return np.column_stack([x * large, y_dos + haut, prof])

    p += coussin_courbe(dossier, pose_dos)
    contour = c.section_arrondie(0.408, h_dos - 0.022, 0.088, 6)
    rangs = []
    for r, dy in ((1.0, 0.004), (0.985, -0.010), (0.90, -0.017), (0.60, -0.019), (0.28, -0.020), (0.03, -0.020)):
        co = contour * r
        rangs.append(pose_dos(np.column_stack([co[:, 0], np.full(len(co), dy), co[:, 1]])))
    p.append((m.PLASTIQUE, m.peau(rangs, False, True, rond=True)))
    # lame du dossier, vissée sous l'assise
    lame = [(0.060, 0.392), (0.225, 0.388), (0.272, 0.410), (0.286, 0.450), (0.268, 0.700), (0.252, 0.700), (0.268, 0.455), (0.258, 0.424), (0.220, 0.404), (0.060, 0.406)]
    p.append((m.PLASTIQUE, m.profil(lame, 0.064, 0.003)))
    p.append((m.PLASTIQUE, m.panneau(0.110, 0.090, 0.024, 0.006).tourne('x', 0.09).place(0, 0.690, 0.246)))
    p.append((m.GOMME, m.vers(m.c.tour([(0.020, 0), (0.022, 0.004), (0.022, 0.020), (0.018, 0.024), (0, 0.025)], 14, carreau_m=0), '+z').place(0, 0.600, 0.272)))
    # accoudoirs en T
    for s in (-1, 1):
        x = s * 0.262
        bras = [(s * 0.13, 0.400, 0.020), (x, 0.400, 0.020), (x, 0.640, 0.010)]
        p.append((m.PLASTIQUE, c.balayage(m.trajet(bras, 0.05, 4), c.section_arrondie(0.020, 0.046, 0.007, 2), haut=(0, 0, 1), bouchons=False)))
        manchette = m.couches([(m.arrondi(0.050, 0.200, 0.020, 3), 0.632), (m.arrondi(0.068, 0.232, 0.028, 3), 0.640), (m.arrondi(0.070, 0.236, 0.030, 3), 0.652), (m.arrondi(0.060, 0.224, 0.026, 3), 0.662), (m.arrondi(0.030, 0.180, 0.013, 3), 0.664)], rond=True)
        p.append((m.GOMME, manchette.place(x, 0, -0.010)))
    m.obj('assise', p, (0, 0.236, 0), angle=60)


# --- Ordinateur ---------------------------------------------------------------------------------------------------

def moniteur():
    lx, ly, yc, z = 0.550, 0.330, 0.222, 0.180
    co = lambda l, h, r: m.arrondi(l, h, r, 3, y=yc)
    dos = [(co(0.220, 0.170, 0.020), z + 0.046), (co(0.250, 0.200, 0.024), z + 0.040), (co(0.300, 0.230, 0.026), z + 0.018), (co(lx - 0.006, ly - 0.006, 0.010), z + 0.013), (co(lx, ly, 0.012), z + 0.008),
           (co(lx, ly, 0.012), z + 0.0015), (co(lx - 0.003, ly - 0.003, 0.0105), z), (co(lx - 0.016, ly - 0.016, 0.004), z), (co(lx - 0.018, ly - 0.018, 0.003), z + 0.0014)]
    p = [(m.PLASTIQUE, m.empile(dos))]
    p.append((m.PLASTIQUE, m.panneau(lx - 0.014, 0.012, 0.0025, 0.0008, 'x', sans='+z').place(0, yc - ly / 2 + 0.0140, z + 0.0002)))     # menton
    p.append((m.VOYANT, m.boite(0.008, 0.0016, 0.0006, sans='+z').place(-lx / 2 + 0.030, yc - ly / 2 + 0.0140, z - 0.0012)))
    for k in range(9):                                    # aérations du dos
        p.append((m.GOMME, m.boite(0.130, 0.0028, 0.0006, sans='-z').place(0, yc + 0.074 - 0.0075 * k, z + 0.0462)))
    p.append((m.GOMME, m.boite(0.120, 0.014, 0.0006, sans='-z').place(0, yc - 0.066, z + 0.0462)))                                      # prises
    # pied : col incliné, platine, socle
    col = [(z + 0.040, 0.150), (z + 0.056, 0.150), (z + 0.062, 0.012), (z + 0.040, 0.012)]
    p.append((m.PLASTIQUE, m.profil(col, 0.046, 0.002)))
    p.append((m.PLASTIQUE, m.couches([(m.arrondi(0.235, 0.165, 0.014, 3), 0.0012), (m.arrondi(0.235, 0.165, 0.014, 3), 0.007), (m.arrondi(0.232, 0.162, 0.013, 3), 0.0085)], False).place(0, 0, z - 0.003)))
    p.append((m.GOMME, m.boite(0.200, 0.0014, 0.130, sans='+y').place(0, 0.0007, z - 0.003)))
    p.append((m.GOMME, m.tuyau([(0.030, yc - 0.066, z + 0.046), (0.030, yc - 0.066, z + 0.064), (0.024, 0.075, z + 0.066), (0.010, 0.004, z + 0.066)], 0.0030, 0.014, 6, 2)))
    bas = m.obj('moniteur', p, (0, 0, z))
    haut = 0.004
    m.obj('ecran', [(m.ECRAN, m.dalle_ecran(lx - 0.018, ly - 0.018 - 2 * haut - 0.006).place(0, yc + haut + 0.003, z + 0.0012))], (0, yc, z), bas)


def clavier():
    """Clavier complet : bloc principal, flèches, pavé numérique ; plan légèrement incliné."""
    rangs = [  # largeurs en pas, de gauche à droite ; un nombre négatif est un vide
        [1, -0.5, 1, 1, 1, 1, -0.3, 1, 1, 1, 1, -0.3, 1, 1, 1, 1, -0.4, 1, 1, 1, -0.4, 1, 1, 1, 1],
        [1] * 13 + [1.5, -0.4, 1, 1, 1, -0.4, 1, 1, 1, 1],
        [1.5] + [1] * 12 + [1, -0.4, 1, 1, 1, -0.4, 1, 1, 1, 1],
        [1.75] + [1] * 11 + [1.75, -3.8, 1, 1, 1, 1],
        [1.25] + [1] * 11 + [2.25, -1.4, 1, -1.4, 1, 1, 1, 1],
        [1.25, 1.25, 1.25, 5.75, 1.25, 1.25, 1.25, 1.25, -0.4, 1, 1, 1, -0.4, 2, 1, 1],
    ]
    large = max(sum(abs(a) for a in r) for r in rangs)
    p_x = 0.374 / large
    places = []
    for j, r in enumerate(rangs):
        x = 0.187
        z = 0.046 - 0.0185 * j - (0.004 if j else 0)
        for a in r:
            if a > 0:
                places.append((x - a * p_x / 2, z, a * p_x - 0.0026, 0.0158 if j else 0.0125))
            x -= abs(a) * p_x
    pente = 0.075
    pose = lambda q: q.tourne('x', -pente).place(0, 0.0165, 0)
    dessous = m.boite(0.37, 0.0025, 0.110, sans='+y').place(0, 0.0012, 0)
    coque = m.profil([(-0.066, 0.002), (0.066, 0.002), (0.067, 0.006), (0.066, 0.0202), (0.063, 0.0215), (-0.063, 0.0115), (-0.067, 0.008)], 0.400, 0.0018)
    socle = [(m.PLASTIQUE, coque), (m.GOMME, dessous), (m.GOMME, pose(m.boite(0.382, 0.0006, 0.118, 'x', sans='-y').place(0, 0.0001, 0)))]
    axe = (0.062, 0, -0.155)
    o = m.obj('clavier', [(mat, q.place(*axe)) for mat, q in socle], axe)
    # normales douces : huit sommets par touche au lieu de vingt
    m.obj('touches', [(m.PLASTIQUE_GRIS, pose(m.touches(places, 0.0052, 0.0016)).place(*axe))], axe, o, angle=100)


def souris():
    """Souris : coque bombée, fente entre les boutons, molette."""
    n, rangs = 20, []
    for y, k in ((0.0015, 0.93), (0.006, 1.0), (0.013, 0.99), (0.021, 0.93), (0.028, 0.80), (0.0330, 0.55), (0.0350, 0.22)):
        co = m.ovale(0.0305 * k, -0.054 * k - 0.002 * (1 - k), 0.050 * k + 0.012 * (1 - k), n, 2.5, 2.3)
        creux = 0.002 * np.cos(co[:, 1] / 0.05)
        rangs.append(np.column_stack([co[:, 0], np.full(n, y) + creux * (k < 0.95) - 0.10 * np.clip(-co[:, 1], 0, None) * (y > 0.02), co[:, 1]]))
    axe = (-0.215, 0, -0.150)                             # sous la main droite : la personne regarde vers +z
    p = [(m.PLASTIQUE, m.peau(rangs, False, True, rond=True))]
    p.append((m.GOMME, m.couches([(m.ovale(0.027, -0.050, 0.046, n, 2.5, 2.3), 0), (m.ovale(0.028, -0.051, 0.047, n, 2.5, 2.3), 0.002)], False, False, rond=True)))
    fente = [(-0.0535, 0.012), (-0.047, 0.0235), (-0.036, 0.0298), (-0.022, 0.0330), (-0.006, 0.0360), (-0.006, 0.030), (-0.040, 0.020)]
    p.append((m.GOMME, m.profil(fente, 0.0012, 0.0002)))
    p.append((m.GOMME, m.vers(m.c.tour([(0.0085, -0.0032), (0.0095, -0.0020), (0.0095, 0.0020), (0.0085, 0.0032)], 14, carreau_m=0), '+x').place(0, 0.0258, -0.030)))
    m.obj('souris', [(mat, q.place(*axe)) for mat, q in p], axe, angle=60)


def computer():
    moniteur()
    clavier()
    souris()


# --- Téléphone ----------------------------------------------------------------------------------------------------

def phone():
    """Poste fixe : socle en pente, combiné posé à gauche, touches, petit écran, cordon spirale."""
    p = []
    flanc = [(-0.104, 0.0), (0.100, 0.0), (0.103, 0.006), (0.103, 0.060), (0.096, 0.068), (0.080, 0.068), (-0.092, 0.027), (-0.104, 0.018)]
    p.append((m.PLASTIQUE, m.profil(flanc, 0.176, 0.004)))
    pente = np.arctan2(0.068 - 0.027, 0.172)
    pose = lambda q, x, z: q.tourne('x', -pente).place(x, 0.0275 + (z + 0.092) * np.tan(pente), z)
    # berceaux du combiné
    xg = 0.056
    for z in (-0.062, 0.062):
        p.append((m.GOMME, pose(m.couches([(m.arrondi(0.050, 0.052, 0.016, 3), 0.0), (m.arrondi(0.050, 0.052, 0.016, 3), 0.0045), (m.arrondi(0.040, 0.042, 0.012, 3), 0.0030)], False), xg, z)))
    # touches numérotées, touches de fonction, écran
    xt, chiffres = -0.034, []
    for k in range(12):
        chiffres.append(((1 - k % 3) * 0.0225, -0.0085 - 0.0165 * (k // 3) + 0.004, 0.0185, 0.0125))
    p.append((m.PLASTIQUE_CLAIR, pose(m.touches(chiffres, 0.0032, 0.0008), xt, 0)))
    for k, mot in enumerate('123456789*0#'):
        x, z = chiffres[k][:2]
        p.append((m.ENCRE, pose(m.texte(mot, 0.0098).tourne('x', PI / 2).place(x, 0.0034, z), xt, 0)))
    fonctions = [((1.5 - k) * 0.0168, 0.0165, 0.0140, 0.0070) for k in range(4)]
    p.append((m.PLASTIQUE_GRIS, pose(m.touches(fonctions, 0.0026, 0.0007), xt, 0)))
    p.append((m.ROUGE, pose(m.touches([(-0.0225, -0.0745, 0.0185, 0.0090)], 0.0030, 0.0008), xt, 0)))
    p.append((m.VOYANT, pose(m.touches([(0.0225, -0.0745, 0.0185, 0.0090)], 0.0030, 0.0008), xt, 0)))
    cadre = [(m.arrondi(0.078, 0.040, 0.004, 2), 0), (m.arrondi(0.078, 0.040, 0.004, 2), 0.0036), (m.arrondi(0.075, 0.037, 0.003, 2), 0.0044)]
    p.append((m.GOMME, pose(m.couches(cadre, False), xt, 0.046)))
    p.append((m.VOYANT, pose(m.boite(0.012, 0.002, 0.004, sans='-y').place(0, 0.001, 0), xt - 0.028, 0.073)))
    base = m.obj('base', p)
    ecran = m.dalle_ecran(0.068, 0.030).tourne('x', PI / 2)
    m.obj('ecran', [(m.ECRAN, pose(ecran.place(0, 0.0046, 0), xt, 0.046))], (xt, 0.060, 0.046), base)
    # combiné : poignée arquée et deux coupelles, une seule peau
    rangs = []
    for t in np.linspace(-1, 1, 15):
        a = abs(t)
        large = 0.0215 + 0.0045 * np.clip((a - 0.45) / 0.3, 0, 1) - 0.010 * np.clip((a - 0.92) / 0.08, 0, 1)
        haut = 0.0235 - 0.0085 * a ** 2 - 0.004 * np.clip((a - 0.92) / 0.08, 0, 1)
        bas = 0.0075 * (1 - np.clip((a - 0.45) / 0.18, 0, 1)) - 0.0065 * np.clip((a - 0.50) / 0.15, 0, 1) + 0.006 * np.clip((a - 0.92) / 0.08, 0, 1)
        co = m.arrondi(2 * large, haut - bas, min(0.0085, (haut - bas) * 0.42), 3)
        rangs.append(np.column_stack([co[:, 0], co[:, 1] + (haut + bas) / 2, np.full(len(co), 0.097 * t)]))
    q = [(m.PLASTIQUE, pose(m.peau(rangs, rond=True), xg, 0).place(0, 0.0085, 0))]
    centre = (xg, 0.0275 + 0.092 * np.tan(pente) + 0.0085, 0)
    m.obj('combine', q, centre, base, angle=60)
    # cordon spirale : du bas du combiné au flanc gauche du socle, enroulé autour d'une courbe
    a, b, d = (np.array(q) for q in ((xg + 0.012, 0.0095, -0.116), (0.128, 0.0085, -0.122), (0.094, 0.0100, 0.030)))
    tours, par, chemin = 16, 7, [(xg + 0.002, 0.0345, -0.094), (xg + 0.004, 0.0300, -0.108)]
    for k in range(tours * par + 1):
        s, angle = k / (tours * par), c.TAU * k / par
        axe = (1 - s) ** 2 * a + 2 * s * (1 - s) * b + s * s * d
        sens = (1 - s) * (b - a) + s * (d - b)
        cote = np.cross([0, 1, 0], sens / np.linalg.norm(sens))
        chemin.append(axe + 0.0062 * (np.cos(angle) * np.array([0, 1, 0]) + np.sin(angle) * cote))
    chemin.append((0.086, 0.012, 0.036))
    m.obj('cordon', [(m.GOMME, c.balayage(chemin, c.cercle(0.0016, 4), bouchons=False))], parent=base, angle=100)


if __name__ == '__main__':
    m.lance({'desk': desk, 'office_chair': office_chair, 'computer': computer, 'phone': phone})
