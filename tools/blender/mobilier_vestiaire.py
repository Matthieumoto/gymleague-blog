"""Vestiaire et sanitaires : casiers (lockers.glb), cabine et lavabo (wc.glb), fontaine à eau (water_fountain.glb).

Avant vers -z. Vu de l'avant, la gauche est du côté +x : les casiers sont numérotés de gauche à droite.
lockers : `corps`, `porte_01` à `porte_04` (charnière à gauche, s'ouvrent vers l'avant : rotation.y de 0 à -1,9 rad).
wc : `cabine`, `porte` (charnière côté -x, s'ouvre vers l'intérieur : rotation.y de 0 à -1,45 rad) et son enfant
  `voyant_porte` (libre ou occupé), `abattant` (rotation.x de 0 à 1,75 rad), `levier_robinet` (rotation.x de 0 à 0,45 rad),
  `miroir` (à remplacer par le vrai miroir si besoin). WC côté -x, lavabo côté +x, comme WC_HOTSPOTS.
water_fountain : `corps`, `bouton` (s'enfonce de 6 mm : position.z).
"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import mobilier_commun as m  # noqa: E402
from mobilier_commun import PI, c, np  # noqa: E402

# --- Casiers ------------------------------------------------------------------------------------------------------

L, HAUT, PAS = 2.0, 1.90, 0.5
AV, AR = -0.222, 0.240                  # avant du caisson (les portes sont devant), dos
LP, HP = PAS - 0.034, 1.772             # porte
Y_PORTE = 0.105 + HP / 2


def ouie(x, y, large=0.15):
    """Ouïe d'aération emboutie : lamelle inclinée, dessous sombre."""
    a, h, s = large / 2, 0.013, 0.0065
    v = [(-a, h / 2, 0), (a, h / 2, 0), (-a, -h / 2, -s), (a, -h / 2, -s), (-a, -h / 2, 0.0002), (a, -h / 2, 0.0002)]
    peint = m.Piece(np.array(v), [(0, 1, 3, 2), (0, 2, 4), (1, 5, 3)], [np.zeros((4, 2)), np.zeros((3, 2)), np.zeros((3, 2))], [0, 1, 2])
    noir = m.Piece(np.array(v), [(2, 3, 5, 4)], [np.zeros((4, 2))], [0])
    return [(m.CLAIR, m.depli(peint, 'x').place(x, y, 0)), (m.GOMME, m.depli(noir, 'x').place(x, y, 0))]


def porte_casier():
    """Porte en tôle emboutie, dessinée autour de son centre, face avant en z = -0.009."""
    e = 0.009
    tole = m.empile([(m.rect(LP, HP), e), (m.rect(LP, HP), -e + 0.0018), (m.rect(LP - 0.0036, HP - 0.0036), -e), (m.rect(LP - 0.056, HP - 0.056), -e),
                     (m.rect(LP - 0.070, HP - 0.070), -e + 0.0050)])
    p, face = [(m.CLAIR, tole)], -e + 0.0050
    for y0 in (HP / 2 - 0.175, -HP / 2 + 0.085):
        for k in range(5):
            p += [(mat, q.place(0, 0, face)) for mat, q in ouie(0, y0 + 0.021 * k)]
    # poignée cuvette, serrure à clé et moraillon pour cadenas, à droite vu de l'avant (côté -x)
    x = -LP / 2 + 0.072
    fond = m.empile([(m.arrondi(0.046, 0.150, 0.009), face), (m.arrondi(0.046, 0.150, 0.009), face - 0.0050), (m.arrondi(0.042, 0.146, 0.008), face - 0.0064),
                     (m.arrondi(0.032, 0.088, 0.007, y=0.020), face - 0.0064), (m.arrondi(0.029, 0.083, 0.006, y=0.020), face - 0.0008)])
    p.append((m.PLASTIQUE, fond.place(x, 0.0, 0)))
    tirette = m.profil([(0, 0.024), (-0.013, 0.018), (-0.016, 0.006), (-0.016, -0.018), (-0.0125, -0.022), (-0.010, -0.016), (-0.009, 0.004), (0, 0.010)], 0.021, 0.001)
    p.append((m.ACIER, tirette.place(x, 0.032, face - 0.0008)))
    p.append((m.POLI, m.vers(m.fut(0.0085, 0.004, 12, 0), '-z').place(x, -0.050, face - 0.0062)))
    p.append((m.GOMME, m.boite(0.0016, 0.008, 0.0006, sans='+z').place(x, -0.050, face - 0.0104)))
    patte = m.profil([(0, -0.012), (-0.004, -0.012), (-0.004, 0.012), (0, 0.012)], 0.020, 0.0008)
    p.append((m.ACIER, patte.place(x, -0.105, face)))
    p.append((m.ACIER, m.tuyau([(x, -0.114, face), (x, -0.114, face - 0.020), (x, -0.096, face - 0.020), (x, -0.096, face)], 0.0022, 0.008, 6, 3)))
    # porte-numéro
    p.append((m.ORANGE, m.panneau(0.082, 0.052, 0.003, 0.0008, sans='+z').place(0, HP / 2 - 0.235, face - 0.0015)))
    # dos : raidisseur vertical et patère
    p.append((m.CLAIR, m.panneau(0.050, HP - 0.20, 0.012, 0.002, sans='-z').place(0.02, 0, e + 0.006)))
    for y in (-0.70, 0.0, 0.70):                          # charnières, à gauche vu de l'avant (côté +x)
        p.append((m.ACIER, m.fut(0.0052, 0.060, 7, 0, bas=True).place(LP / 2 + 0.006, y - 0.03, -e + 0.002)))
    return p


def lockers():
    p = []
    peint = lambda *q: p.extend((m.ANTHRACITE, a) for a in q)
    prof, zc = AR - AV, (AR + AV) / 2
    p.append((m.GOMME, m.panneau(L - 0.05, 0.085, prof - 0.05, 0.003, 'x', sans='-y,+y').place(0, 0.0425, zc + 0.012)))
    for k in range(5):
        x = (k - 2) * PAS
        e = 0.024 if 0 < k < 4 else 0.017
        x -= np.sign(k - 2) * e / 2 if k in (0, 4) else 0
        peint(m.panneau(e, HAUT - 0.103, prof - 0.0006, 0.0015, sans='-y,+y').place(x, 0.085 + (HAUT - 0.103) / 2, zc))
    peint(m.panneau(L, 0.018, prof, 0.0015, 'x').place(0, HAUT - 0.009, zc),
          m.panneau(L - 0.034, 0.018, prof - 0.002, 0.0015, 'x').place(0, 0.094, zc),
          m.panneau(L - 0.01, HAUT - 0.10, 0.006, 0.0008, sans='-y,+y').place(0, 0.09 + (HAUT - 0.10) / 2, AR - 0.003))
    for k in range(4):
        x = (1.5 - k) * PAS
        peint(m.panneau(PAS - 0.030, 0.014, prof - 0.030, 0.0015, 'x').place(x, 1.535, zc + 0.010))
        p.append((m.ACIER, m.vers(m.c.tour([(0.0085, 0), (0.0085, PAS - 0.026)], 8, carreau_m=0), '+x').place(x - (PAS - 0.026) / 2, 1.470, zc)))
        for dx in (-0.10, 0.06):                          # deux crochets sous la tringle
            p.append((m.ACIER, m.tuyau([(x + dx, 1.462, zc), (x + dx, 1.420, zc), (x + dx, 1.420, zc - 0.022), (x + dx, 1.438, zc - 0.022)], 0.0024, 0.008, 5, 2)))
    corps = m.obj('corps', p)
    modele = porte_casier()
    z = AV - 0.010
    premiere = None
    for k in range(4):
        x = (1.5 - k) * PAS
        pivot = (x + LP / 2 + 0.006, Y_PORTE, z - 0.007)
        if premiere is None:
            premiere = porte = m.obj('porte_01', [(mat, q.place(x, Y_PORTE, z)) for mat, q in modele], pivot, corps)
        else:
            porte = c.jumeau(premiere, f'porte_{k + 1:02d}', pivot, 0.0, corps)
        num = m.texte(str(k + 1), 0.046).place(x, Y_PORTE + HP / 2 - 0.235, z - 0.009 + 0.0050 - 0.0034)
        m.obj(f'numero_{k + 1:02d}', [(m.BLANC, num)], pivot, porte)


# --- Cabine et lavabo ---------------------------------------------------------------------------------------------

MUR = 0.755                             # face carrelée du mur du fond
X_WC, X_LAV = -0.345, 0.455
Z_FACE = -0.745                         # plan de la façade de cabine
Y_BAS, Y_HAUT = 0.15, 2.00              # panneaux décollés du sol


def cuvette():
    """Cuvette posée, d'un seul tenant : pied, galbe, bord, puis creux jusqu'au fond."""
    rangs = [(0.118, -0.500, -0.090, 0.0), (0.100, -0.466, -0.095, 0.15), (0.138, -0.545, -0.085, 0.27),
             (0.170, -0.618, -0.075, 0.335), (0.181, -0.646, -0.067, 0.382), (0.176, -0.641, -0.072, 0.400),
             (0.140, -0.606, -0.235, 0.400), (0.133, -0.598, -0.243, 0.388), (0.124, -0.583, -0.252, 0.31), (0.090, -0.520, -0.285, 0.23), (0.052, -0.460, -0.325, 0.195)]
    return m.couches([(m.ovale(d, a, b, 20), y) for d, a, b, y in rangs], False, rond=True)


def lunette():
    rangs = [(0.178, -0.644, -0.213, 0.404), (0.180, -0.646, -0.211, 0.414), (0.168, -0.632, -0.224, 0.421),
             (0.122, -0.580, -0.272, 0.420), (0.114, -0.571, -0.280, 0.402)]
    return m.couches([(m.ovale(d, a, b, 20), y) for d, a, b, y in rangs], False, False, rond=True)


def abattant():
    rangs = [(0.172, -0.638, -0.216, 0.4225), (0.180, -0.646, -0.209, 0.427), (0.180, -0.646, -0.209, 0.434), (0.172, -0.637, -0.217, 0.4395), (0.120, -0.58, -0.26, 0.4425)]
    return m.couches([(m.ovale(d, a, b, 20), y) for d, a, b, y in rangs], rond=True)


def reservoir():
    corps = [(0.340, 0.146, 0.395), (0.365, 0.168, 0.560), (0.368, 0.170, 0.735)]
    couvercle = [(0.374, 0.174, 0.735), (0.384, 0.182, 0.741), (0.384, 0.182, 0.755), (0.376, 0.175, 0.763), (0.30, 0.11, 0.766)]
    pose = lambda rangs, r, haut: m.couches([(m.arrondi(l, p, r, 3, y=-0.006 - 0.091), y) for l, p, y in rangs], False, haut, rond=True)
    return m.assemble(pose(corps, 0.045, False), pose(couvercle, 0.050, True))


def toilettes():
    p = [(m.CERAMIQUE, q) for q in (cuvette(), reservoir())]
    p.append((m.PLASTIQUE_CLAIR, lunette()))
    p.append((m.POLI, m.fut(0.026, 0.006, 11, 0).place(0, 0.765, -0.098)))
    p.append((m.GOMME, m.boite(0.001, 0.0008, 0.048, sans='-y').place(0.004, 0.7712, -0.098)))
    p.append((m.POLI, m.disque(0.090, 18).place(0, 0.236, -0.40)))
    for s in (-1, 1):
        p.append((m.POLI, m.fut(0.014, 0.022, 7, 0).place(s * 0.075, 0.402, -0.198)))
    # arrivée d'eau : robinet d'équerre et flexible
    p.append((m.POLI, m.tuyau([(0.13, 0.21, 0.0), (0.13, 0.21, -0.045), (0.165, 0.30, -0.055), (0.130, 0.405, -0.055)], 0.0055, 0.03, 6, 2)))
    p.append((m.POLI, m.vers(m.fut(0.018, 0.006, 9, 0), '-z').place(0.13, 0.21, 0)))
    p.append((m.POLI, m.vers(m.fut(0.010, 0.026, 7, 0), '-x').place(0.13, 0.21, -0.040)))
    return p


def lavabo():
    """Vasque suspendue, robinet à bec, siphon chromé."""
    rangs = [(0.13, -0.24, 0.0, 0.690), (0.235, -0.398, 0.0, 0.795), (0.252, -0.420, 0.0, 0.838), (0.247, -0.415, 0.0, 0.860),
             (0.214, -0.382, -0.118, 0.858), (0.206, -0.374, -0.126, 0.850), (0.188, -0.350, -0.142, 0.805), (0.140, -0.300, -0.170, 0.758), (0.050, -0.238, -0.205, 0.742)]
    p = [(m.CERAMIQUE, m.couches([(m.ovale(d, a, b, 22, 2.8, 5.0), y) for d, a, b, y in rangs], rond=True))]
    p.append((m.POLI, m.fut(0.021, 0.003, 12, 0).place(0, 0.742, -0.221)))
    p.append((m.GOMME, m.disque(0.012, 9).place(0, 0.7452, -0.221)))
    z = -0.062
    p.append((m.POLI, m.c.tour([(0.027, 0), (0.027, 0.004), (0.022, 0.008), (0.021, 0.080)], 12, carreau_m=0).place(0, 0.859, z)))
    p.append((m.POLI, m.tuyau([(0, 0.895, z), (0, 0.930, -0.140), (0, 0.930, -0.180), (0, 0.902, -0.190)], 0.0115, 0.025, 9, 2, bouts=True)))
    p.append((m.POLI, m.tuyau([(0, 0.700, -0.13), (0, 0.560, -0.13), (0, 0.560, -0.06), (0, 0.640, -0.06), (0, 0.640, 0)], 0.0160, 0.034, 8, 2)))
    p.append((m.POLI, m.c.tour([(0.016, 0), (0.0215, 0.002), (0.0215, 0.016), (0.016, 0.018)], 10, carreau_m=0).place(0, 0.655, -0.13)))
    p.append((m.POLI, m.vers(m.fut(0.030, 0.006, 11, 0), '-z').place(0, 0.640, 0)))
    return p


def cloisons():
    """Panneaux stratifiés sur pieds, barre de tête, mur du fond carrelé, sol carrelé."""
    p, h, yc = [], Y_HAUT - Y_BAS, (Y_BAS + Y_HAUT) / 2
    strat = lambda q: p.append((m.STRATIFIE, q))
    # sol et mur du fond
    p.append((m.BETON, m.panneau(1.6, 0.018, 1.6, 0.002, sans='-y').place(0, 0.009, 0)))
    p.append((m.CARREAU, m.carreaux(1.594, 1.594, 0.3188, 0.3188, 0.005).tourne('x', -PI / 2).place(0, 0.018, 0)))
    strat(m.panneau(1.6, 2.06, 0.030, 0.002, sans='-y').place(0, 1.03, 0.785))
    p.append((m.BETON, m.boite(1.594, 2.04, 0.0145, sans='+z,-y,+y').place(0, 1.03, 0.7625)))
    # la céramique du mur et celle des appareils partagent la même matière
    p.append((m.CERAMIQUE, m.carreaux(1.590, 2.036, 0.3975, 0.2545, 0.0045, 0.002).tourne('y', PI).place(0, 1.0385, 0.7555)))
    p.append((m.INOX, m.boite(1.6, 0.016, 0.050, 'x', sans='+z').place(0, 2.066, 0.775)))
    # côtés de cabine et poteaux de façade
    fond = MUR - Z_FACE - 0.008
    for x in (-0.790, 0.118):
        strat(m.panneau(0.016, h, fond, 0.002, sans='-z,+z,+y').place(x, yc, Z_FACE + 0.008 + fond / 2))
        p.append((m.INOX, m.boite(0.022, 0.030, fond, 'z', sans='-z,+z').place(x, Y_HAUT + 0.008, Z_FACE + 0.008 + fond / 2)))
        for y in (0.45, 1.70):
            p.append((m.INOX, m.boite(0.040, 0.050, 0.030, sans='+z').place(x, y, MUR - 0.014)))
    strat(m.panneau(0.120, h, 0.016, 0.002, sans='+y').place(-0.740, yc, Z_FACE))
    strat(m.panneau(0.130, h, 0.016, 0.002, sans='+y').place(0.061, yc, Z_FACE))
    p.append((m.INOX, m.panneau(0.928, 0.044, 0.030, 0.002, 'x').place(-0.337, Y_HAUT + 0.016, Z_FACE)))
    pied = m.c.tour([(0.028, 0), (0.010, 0.006), (0.010, 0.134)], 8, carreau_m=0)
    for x, z in ((-0.740, Z_FACE), (0.061, Z_FACE), (0.118, 0.45), (-0.774, 0.45)):
        p.append((m.INOX, pied.place(x, 0.0185, z)))
    return p


def accessoires():
    p = []
    # rouleau de papier et son capot, sur la cloison
    x = 0.110
    p.append((m.POLI, m.boite(0.006, 0.10, 0.125, 'z', sans='+x').place(x - 0.003, 0.76, 0.27)))
    p.append((m.PLASTIQUE_CLAIR, m.vers(m.c.tour([(0.020, 0), (0.054, 0.001), (0.054, 0.098), (0.020, 0.099), (0.020, 0)], 13, carreau_m=0), '+z').place(x - 0.064, 0.740, 0.221)))
    p.append((m.POLI, m.tuyau([(x - 0.004, 0.77, 0.335), (x - 0.064, 0.77, 0.335), (x - 0.064, 0.74, 0.335), (x - 0.064, 0.74, 0.212)], 0.004, 0.012, 5, 1, bouts=True)))
    p.append((m.PLASTIQUE_CLAIR, m.boite(0.0008, 0.085, 0.096).place(x - 0.1175, 0.700, 0.270)))
    # brosse
    pot = m.c.tour([(0.046, 0), (0.042, 0.150), (0.036, 0.150), (0.036, 0.130)], 9, carreau_m=0)
    p.append((m.PLASTIQUE_CLAIR, pot.place(-0.690, 0.0195, 0.660)))
    p.append((m.POLI, m.c.tour([(0.006, 0), (0.006, 0.26)], 6, carreau_m=0).place(-0.690, 0.12, 0.660)))
    p.append((m.PLASTIQUE_CLAIR, m.c.tour([(0.010, 0), (0, 0.075)], 7, carreau_m=0).place(-0.690, 0.375, 0.660)))
    # distributeur de savon, à droite du miroir
    savon = m.empile([(m.arrondi(0.085, 0.165, 0.014, 2), 0), (m.arrondi(0.085, 0.165, 0.014, 2), -0.070), (m.arrondi(0.071, 0.151, 0.012, 2), -0.080)], False, rond=True)
    p.append((m.PLASTIQUE_CLAIR, savon.place(0.742, 1.165, MUR)))
    p.append((m.GOMME, m.boite(0.060, 0.030, 0.022, sans='+y').place(0.742, 1.075, MUR - 0.070)))
    p.append((m.GOMME, m.boite(0.012, 0.060, 0.002, sans='+z').place(0.742, 1.185, MUR - 0.0808)))
    for dx, dy in ((-0.20, -0.30), (0.20, -0.30), (-0.20, 0.30), (0.20, 0.30)):   # pattes du miroir
        p.append((m.POLI, m.boite(0.018, 0.022, 0.013, sans='+z').place(X_LAV + dx, 1.46 + dy, MUR - 0.0065)))
    return p


def porte_wc():
    lp = 0.668
    x0, xc, yc = -0.677, -0.677 + lp / 2, (Y_BAS + Y_HAUT) / 2 - 0.004
    p = [(m.STRATIFIE_BLEU, m.panneau(lp, Y_HAUT - Y_BAS - 0.016, 0.016, 0.002).place(xc, yc, Z_FACE))]
    for y in (0.42, 1.72):
        p.append((m.INOX, m.boite(0.056, 0.085, 0.005, sans='+z').place(x0 + 0.030, y, Z_FACE - 0.0105)))
        p.append((m.INOX, m.fut(0.0085, 0.090, 6, 0).place(x0 - 0.002, y - 0.045, Z_FACE - 0.012)))
    xv = x0 + lp - 0.055
    p.append((m.INOX, m.vers(m.fut(0.027, 0.005, 14, 0), '-z').place(xv, 1.02, Z_FACE - 0.008)))
    p.append((m.INOX, m.vers(m.c.tour([(0.009, 0), (0.009, 0.022), (0.018, 0.028), (0.018, 0.041), (0, 0.045)], 12, carreau_m=0), '-z').place(xv, 0.93, Z_FACE - 0.008)))
    p.append((m.INOX, m.boite(0.075, 0.020, 0.012, 'x', sans='-z').place(xv + 0.020, 1.02, Z_FACE + 0.015)))
    p.append((m.CERAMIQUE, m.texte('WC', 0.150).place(xc, 1.52, Z_FACE - 0.0086)))
    porte = m.obj('porte', p, (x0 - 0.002, 0, Z_FACE - 0.012))
    m.obj('voyant_porte', [(m.VOYANT, m.vers(m.disque(0.0145, 14), '-z').place(xv, 1.02, Z_FACE - 0.0138))], (xv, 1.02, Z_FACE - 0.0138), porte)


def wc():
    au_wc = lambda q: [(mat, a.place(X_WC, 0.0195, MUR)) for mat, a in q]
    au_lavabo = lambda q: [(mat, a.place(X_LAV, 0, MUR)) for mat, a in q]
    m.obj('cabine', cloisons() + au_wc(toilettes()) + au_lavabo(lavabo()) + accessoires())
    m.obj('abattant', au_wc([(m.PLASTIQUE_CLAIR, abattant())]), (X_WC, 0.0195 + 0.424, MUR - 0.198))
    m.obj('miroir', [(m.MIROIR, m.panneau(0.46, 0.68, 0.006, 0.002, sans='+z').place(X_LAV, 1.46, MUR - 0.006))], (X_LAV, 1.46, MUR - 0.006))
    levier = m.empile([(m.arrondi(0.022, 0.012, 0.004, 1), 0.018), (m.arrondi(0.022, 0.012, 0.004, 1), -0.030), (m.arrondi(0.015, 0.007, 0.003, 1), -0.092)])
    axe = (X_LAV, 0.945, MUR - 0.062)
    dome = m.c.tour([(0.021, -0.004), (0.0215, 0.008), (0.016, 0.016), (0, 0.018)], 12, carreau_m=0)
    m.obj('levier_robinet', [(m.POLI, dome.place(*axe)), (m.POLI, levier.tourne('x', 0.16).place(axe[0], axe[1] + 0.014, axe[2]))], axe)
    porte_wc()


# --- Fontaine à eau -----------------------------------------------------------------------------------------------

def water_fountain():
    lx, lz, h = 0.34, 0.34, 0.92
    p = [(m.GOMME, m.panneau(lx - 0.05, 0.05, lz - 0.05, 0.003, 'x', sans='-y,+y').place(0, 0.025, 0.005))]
    fut = [(m.arrondi(lx, lz, 0.018, 3), y) for y in (0.050, h - 0.03)]
    p.append((m.INOX, m.couches([(m.arrondi(lx - 0.006, lz - 0.006, 0.016, 3), 0.047), *fut], True, False, rond=True)))
    # bac : rebord roulé puis cuvette en creux, vers l'avant
    carre = lambda l, q, r, z=0.0: m.arrondi(l, q, r, 4, y=z)
    bac = [(carre(lx, lz, 0.018), h - 0.030), (carre(lx + 0.018, lz + 0.018, 0.026), h - 0.022), (carre(lx + 0.022, lz + 0.022, 0.028), h - 0.006), (carre(lx + 0.014, lz + 0.014, 0.025), h),
           (carre(0.302, 0.234, 0.062, -0.045), h - 0.0005), (carre(0.294, 0.226, 0.060, -0.045), h - 0.004), (carre(0.282, 0.214, 0.056, -0.045), h - 0.018), (carre(0.258, 0.190, 0.052, -0.045), h - 0.036), (carre(0.10, 0.07, 0.030, -0.045), h - 0.046)]
    p.append((m.INOX, m.couches(bac, False, rond=True)))
    p.append((m.POLI, m.fut(0.024, 0.003, 14, 0).place(0, h - 0.0465, -0.045)))
    for k in range(6):                                    # grille de bonde
        a = c.TAU * k / 6
        p.append((m.GOMME, m.disque(0.0032, 6).place(0.013 * np.cos(a), h - 0.0433, -0.045 + 0.013 * np.sin(a))))
    # jet : bec incliné et protège-lèvres, à gauche ; col de cygne pour gourde, à droite
    x, z = 0.090, 0.124
    p.append((m.POLI, m.c.tour([(0.024, 0), (0.024, 0.006), (0.016, 0.012), (0.014, 0.034), (0, 0.036)], 16, carreau_m=0).place(x, h - 0.001, z)))
    p.append((m.POLI, m.tuyau([(x, h + 0.020, z), (x, h + 0.050, z), (x - 0.006, h + 0.058, z - 0.040)], 0.008, 0.016, 10, 3, bouts=True)))
    arceau = [(x + 0.030, h - 0.001, z - 0.022), (x + 0.030, h + 0.078, z - 0.022), (x - 0.042, h + 0.078, z - 0.022), (x - 0.042, h - 0.001, z - 0.022)]
    p.append((m.POLI, m.tuyau(arceau, 0.0038, 0.026, 8, 4, haut=(0, 0, 1))))
    x = -0.095
    p.append((m.POLI, m.c.tour([(0.024, 0), (0.024, 0.006), (0.013, 0.012), (0.012, 0.020)], 16, carreau_m=0).place(x, h - 0.001, z)))
    p.append((m.POLI, m.tuyau([(x, h + 0.01, z), (x, h + 0.300, z), (x, h + 0.300, z - 0.120), (x, h + 0.235, z - 0.120)], 0.0095, 0.058, 12, 6)))
    p.append((m.GOMME, m.c.tour([(0.0135, 0), (0.0135, 0.026), (0.0095, 0.030)], 12, carreau_m=0).place(x, h + 0.222, z - 0.120)))
    p.append((m.GOMME, m.c.tour([(0, 0.004), (0.010, 0.004), (0.0135, 0)], 12, carreau_m=0).place(x, h + 0.222, z - 0.120)))
    # façade : grille d'aération, bandeau, platine du bouton
    face = -lz / 2
    p.append((m.GOMME, m.boite(0.224, 0.150, 0.0012, sans='+z').place(0, 0.185, face - 0.0004)))
    for k in range(8):
        lame = m.profil([(0, 0.008), (-0.008, -0.004), (-0.008, -0.0065), (0, 0.0035)], 0.224, 0.0005)
        p.append((m.PLASTIQUE_GRIS, lame.place(0, 0.120 + 0.0185 * k, face)))
    p.append((m.ORANGE, m.panneau(lx - 0.044, 0.016, 0.004, 0.001, 'x', sans='+z').place(0, 0.775, face - 0.001)))
    p.append((m.PLASTIQUE, m.empile([(m.arrondi(0.110, 0.070, 0.016, 3), face), (m.arrondi(0.110, 0.070, 0.016, 3), face - 0.004), (m.arrondi(0.104, 0.064, 0.013, 3), face - 0.0055)], False).place(0, 0.840, 0)))
    for s in (-1, 1):
        p.append((m.ACIER, m.vers(m.c.boulon(0.0045, 0.003), '-z').place(s * 0.150, 0.33, face)))
        p.append((m.ACIER, m.vers(m.c.boulon(0.0045, 0.003), '-z').place(s * 0.150, 0.075, face)))
        for z in (-0.125, 0.130):
            p.append((m.GOMME, m.patin(0.020, 0.012).place(s * 0.125, 0, z)))
    goutte = [(0.010 * np.cos(a), 0.010 * np.sin(a)) for a in np.linspace(PI * 0.85, PI * 2.15, 9)] + [(0.0, 0.021)]
    p.append((m.BLANC, m.c.plaque(goutte, 0.0008, 0.0002, chant=False).tourne('y', PI).place(0.032, 0.836, face - 0.0058)))
    corps = m.obj('corps', p)
    bouton = m.vers(m.c.tour([(0.020, 0), (0.020, 0.007), (0.0175, 0.0095), (0.010, 0.0085), (0, 0.0080)], 20, carreau_m=0), '-z')
    axe = (-0.018, 0.840, face - 0.0055)
    m.obj('bouton', [(m.POLI, bouton.place(*axe))], axe, corps)


if __name__ == '__main__':
    m.lance({'lockers': lockers, 'wc': wc, 'water_fountain': water_fountain})
