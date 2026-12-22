"""Leg curl assis à disques : siège haut à dossier incliné, bras de levier à droite avec rouleau de chevilles et disques.

Avant vers -z : le client est assis dos au dossier, jambes tendues vers -z, les genoux dans l'axe du bras.
Nœuds : `chassis`, `assise`, `dossier`, `maintien` (arceau des cuisses et ses poignées, pivot à sa charnière), `bras` (pivot dans
l'axe des genoux) avec ses enfants `rouleau` et `disques`, et les repères `place_client`, `genoux`, `cheville_d`, `cheville_g`, `main_d`, `main_g`.
Mouvement : rotation de `bras` autour de x, de 0 (jambes tendues, bras en butée) à -1,60 rad (talons sous l'assise).
`maintien` peut se relever (rotation autour de x, de 0 à +0,9 rad) pour laisser entrer le client. Masquer `disques` : machine vide.
"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import disques_commun as d  # noqa: E402
from disques_commun import ACIER, CUIR, FIL, G, GOMME, MOUSSE, NOIR, ORANGE, ROUGE, c, math, np  # noqa: E402

CADRE = 'metal-peint.anthracite'
T, Y0 = 0.06, 0.042
GENOUX = np.array([0.0, 0.655, -0.150])          # axe du bras, à hauteur des genoux
X_BRAS, X_JOUE = 0.318, 0.250
ROULEAU = np.array([0.0, -0.100, -0.385])        # axe du rouleau, compté depuis les genoux
CHARGE = np.array([0.0, -0.300, 0.120])          # axe du manchon, idem
CHARNIERE = np.array([0.0, 0.612, 0.105])        # charnière du maintien des cuisses
CUISSES = np.array([0.0, 0.822, -0.005])         # axe du rouleau de cuisses
Y_ASSISE, Z_ASSISE, TILT = 0.512, 0.158, math.radians(4)
INCLINE = math.radians(15)                       # dossier, depuis la verticale
DOS = np.array([0.0, 0.952, 0.560])              # milieu de l'arrière du dossier
X_DISQUES, AMPLITUDE, RELEVE = 0.386, -1.60, 0.9
HAUT, FACE = np.array([0, math.cos(INCLINE), math.sin(INCLINE)]), np.array([0, math.sin(INCLINE), -math.cos(INCLINE)])


def mat(y):
    """Axe du mât à la hauteur y : parallèle au dossier, 55 mm derrière lui."""
    p = DOS - FACE * 0.056
    return p + HAUT * (y - p[1]) / HAUT[1]


def chassis():
    p = d.Pieces()
    # base : lisse centrale, barres avant et arrière
    p.met(CADRE, c.tube((0, Y0, -0.876), (0, Y0, 0.876), T, T))
    for z, demi in ((-0.905, 0.300), (0.905, 0.474)):
        p.met(CADRE, c.tube((-demi, Y0, z), (demi, Y0, z), T, T))
        for s in (-1, 1):
            p.bouchon((s * demi, Y0, z), (s, 0, 0), n=2 if z < 0 else 1).patin(s * (demi - 0.045), z, 0.056, 0.050)
            if z > 0:                                              # à l'avant, le marchepied les cacherait
                gousset = c.plaque([(0, 0), (s * 0.09, 0), (s * 0.09, 0.010), (s * 0.010, 0.09), (0, 0.09)], 0.006, 0.0012)
                p.met(CADRE, gousset.tourne('x', -G).place(s * (T / 2 - 0.001), Y0, z - T / 2 + 0.001))
    # mât incliné, jambe de force arrière, poteau avant, poutre d'assise
    pied, haut = mat(0.05), mat(1.13)
    axe = haut - pied
    # épaisseurs légèrement différentes : aucune face confondue avec celle du tube voisin
    p.met(CADRE, c.tube(pied, haut, 0.075, 0.058, haut=(1, 0, 0)), d.soudure(mat(Y0 + T / 2), axe, 0.075, 0.058))
    p.bouchon(haut, axe, 0.075, 0.058, (1, 0, 0), 0.012, 1)
    bas, noeud = np.array([0, 0.050, 0.835]), mat(0.70)
    p.met(CADRE, c.tube(bas, noeud, T, 0.054, haut=(1, 0, 0)), d.soudure(bas + (noeud - bas) * 0.034, noeud - bas, T, 0.054))
    p.met(CADRE, c.tube((0, Y0 + T / 2 - 0.001, 0.150), (0, 0.445, 0.150), 0.056, 0.056, haut=(0, 0, 1)), c.cordon(0.056, 0.056).place(0, Y0 + T / 2, 0.150))
    y = 0.468
    p.met(CADRE, c.tube((0, y, 0.022), (0, y, mat(y)[2]), 0.062, T))
    p.bouchon((0, y, 0.022), (0, 0, -1), 0.062, n=1)
    for s, z in ((-1, 0.150 - 0.028), (1, 0.150 + 0.028)):
        gousset = c.plaque([(0, 0), (0.075, 0), (0.075, -0.010), (0.010, -0.075), (0, -0.075)], 0.006, 0.0012).tourne('y', -G if s > 0 else G)
        p.met(CADRE, gousset.place(0, y - T / 2 + 0.001, z - s * 0.001))
    # traverse sous l'assise : elle porte les deux joues
    p.met(CADRE, c.tube((-X_JOUE + 0.004, y, 0.070), (X_JOUE - 0.004, y, 0.070), 0.05, 0.05))
    p.extend(joues(y))
    p.extend(marchepied())
    # supports de l'assise et du dossier
    p.met(NOIR, c.bloc(0.26, 0.30, 0.007, 0.0015, 0.010).tourne('x', G + TILT).place(0, Y_ASSISE - 0.0045, Z_ASSISE))
    p.met(CADRE, c.tube((0, y + T / 2 - 0.002, Z_ASSISE), (0, Y_ASSISE - 0.006, Z_ASSISE), 0.050, 0.24, 0.004, (0, 0, 1)))
    for e in (-0.16, 0.16):
        p.met(NOIR, d.aligne(c.bloc(0.24, 0.055, 0.007, 0.0015, 0.010), FACE, HAUT, DOS - FACE * 0.0036 + HAUT * e))
        p.met(CADRE, c.tube(DOS - FACE * 0.021 + HAUT * e, DOS - FACE * 0.006 + HAUT * e, 0.052, 0.040, 0.004, HAUT))
        p.visse(-FACE, *[DOS - FACE * 0.0071 + HAUT * e + (s * 0.095, 0, 0) for s in (-1, 1)], r=0.0055, simple=True)
    p.goupille((-1, 0, 0), mat(0.90) + (-0.029, 0, 0))
    c.objet('chassis', p, angle=50)


def joues(y):
    """Joues en tôle de part et d'autre de l'assise. À droite : palier, secteur de réglage et butée du bras."""
    p = d.Pieces()
    zy = lambda q, r: (q[2], q[1], r)
    trave, bute = np.array([0, y, 0.070]), np.array([0, 0.520, -0.098])
    p.met(CADRE, d.joue(d.enveloppe([zy(GENOUX, 0.046), zy(trave, 0.046), zy(CHARNIERE, 0.030), zy(bute, 0.034)]), X_JOUE, 0.010))
    p.met(CADRE, d.joue(d.enveloppe([zy(trave, 0.046), zy(CHARNIERE, 0.030), (-0.010, 0.560, 0.030)]), -X_JOUE, 0.010))
    for s in (-1, 1):
        x = s * (X_JOUE + 0.005)
        p.visse((s, 0, 0), *[(x, y + a, 0.070 + b) for a, b in ((-0.022, -0.022), (0.022, 0.022))], r=0.0060, simple=s < 0)
    # secteur percé : cale de départ du bras
    centre, r = GENOUX + (X_JOUE + 0.0095, 0, 0), 0.098
    arc = [math.radians(a) for a in range(20, 201, 12)]
    secteur = [(r * math.cos(a), r * math.sin(a)) for a in arc] + [(-0.052, -0.050), (0.052, -0.010)]
    p.met(ACIER, c.plaque(secteur, 0.008, 0.0012).tourne('y', -G).place(*centre))
    p.met(NOIR, *(d.dresse(d.trou(0.0075), (1, 0, 0), centre + (0.0042, 0.079 * math.sin(a), 0.079 * math.cos(a))) for a in (math.radians(k) for k in range(35, 186, 25))))
    portee = c.tour([(0.034, 0.0), (0.034, 0.010), (0.031, 0.012), (d.R_AXE, 0.012)], 18)
    p.met(ACIER, d.dresse(portee, (1, 0, 0), centre + (0.004, 0, 0)))
    p.met(ACIER, d.rond([centre, (X_BRAS + 0.050, *GENOUX[1:])], d.R_AXE, cotes=10))
    # butée en gomme contre le levier
    a = d.unitaire(CHARGE)
    n = np.array([0, a[2], -a[1]]) * -1                              # du levier vers l'avant
    contact = GENOUX + a * 0.150 + n * 0.0245
    p.met(CADRE, d.aligne(c.bloc(0.100, 0.040, 0.012, 0.002, 0.005), n, (0, 1, 0), contact + n * 0.020 + (X_JOUE + 0.045, 0, 0)))
    tampon = c.tour([(0.016, -0.001), (0.016, 0.010), (0.013, 0.0135), (0, 0.0140)], 12)
    p.met(GOMME, d.dresse(tampon, -n, contact + n * 0.0140 + (X_BRAS, 0, 0)))
    p.visse(n, contact + n * 0.026 + (X_BRAS, 0, 0), r=0.0055)
    return p


def marchepied():
    """Marche inclinée à l'avant, pour monter s'asseoir : tôle pliée et tapis de gomme."""
    p = d.Pieces()
    ligne = [(-0.845, 0.050), (-0.845, 0.082), (-0.640, 0.205), (-0.620, 0.050)]
    p.met(NOIR, d.tole_pliee(ligne, 0.014, 0.006, 0.340, 3))
    a, b = np.array([0, 0.082, -0.845]), np.array([0, 0.205, -0.640])
    pente = d.unitaire(b - a)
    dessus = np.array([0, pente[2], -pente[1]])
    p.met(GOMME, d.aligne(c.bloc(0.320, 0.190, 0.006, 0.0018, 0.010), dessus, pente, (a + b) / 2 + dessus * 0.0055))
    for k in range(6):                                              # stries antidérapantes
        p.met(GOMME, d.aligne(d.strie(0.290).tourne('x', G), dessus, pente, (a + b) / 2 + dessus * 0.0084 + pente * (k - 2.5) * 0.030))
    return p


# --- Coussins -----------------------------------------------------------------------------------------------------

def coussin(nom, q, pose, origine, couture):
    cuir = c.assemble(q.dessus(colonnes=15, pas=0.056), d.passepoil(q), q.flancs())
    fil = q.points_couture(couture, pas=0.0165, longueur=0.0126)
    c.objet(nom, [(CUIR, pose(cuir)), (GOMME, pose(q.fond())), (FIL, pose(fil))], origine, angle=84, pondere=False)


def coussins():
    q = c.Coussin(0.42, 0.42, flanc=0.050, galbe=0.028, coin=0.055, coutures=(-0.10,), graine=8)
    coussin('assise', q, lambda a: a.tourne('x', TILT).place(0, Y_ASSISE, Z_ASSISE), (0, Y_ASSISE, Z_ASSISE), -0.10)
    q = c.Coussin(0.38, 0.62, flanc=0.048, galbe=0.028, coin=0.060, coutures=(-0.12,), graine=11)
    coussin('dossier', q, lambda a: a.tourne('x', -(G - INCLINE)).place(*DOS), DOS, -0.12)


def maintien():
    """Arceau articulé : deux plats, rouleau posé sur les cuisses, barre à deux prises en mousse."""
    p = d.Pieces()
    zy = lambda q, r: (q[2], q[1], r)
    for s in (-1, 1):
        x_plat = s * (X_JOUE - 0.0095)
        p.met(NOIR, d.joue(d.enveloppe([zy(CHARNIERE, 0.022), zy(CUISSES, 0.022)], 10), x_plat, 0.008))
        p.visse((-s, 0, 0), (x_plat - s * 0.004, *CHARNIERE[1:]), r=0.0070, simple=True)
    p.met(ACIER, d.rond([(-X_JOUE + 0.008, *CUISSES[1:]), (X_JOUE - 0.008, *CUISSES[1:])], d.R_AXE, cotes=10))
    # barre des mains, soudée en haut des plats
    y, z = CUISSES[1] + 0.112, CUISSES[2] - 0.040
    e = X_JOUE - 0.0095
    p.met(ACIER, d.rond([(-e, *CUISSES[1:]), (-e, y, z), (e, y, z), (e, *CUISSES[1:])], 0.0125, 0.045, 10, pas=3))
    o = c.objet('maintien', p, CHARNIERE, angle=50)
    o['axe'], o['debattement'] = 'x', RELEVE
    mousse, _ = d.poignee(0.120, 0.0160, fermee=True)
    droite = c.objet('mousse_d', [(MOUSSE, mousse.place(0.058, y, z))], (0.118, y, z), o, angle=50)
    c.jumeau(droite, 'mousse_g', (-0.118, y, z), 0.0, o)
    return o, y, z


def rouleaux(maintien_, levier):
    """Le même rouleau sert aux chevilles et aux cuisses : un seul maillage."""
    cuir, bouts = d.rouleau(0.420, 0.060)
    centre = GENOUX + ROULEAU + (0.015, 0, 0)
    bas = c.objet('rouleau', [(CUIR, cuir.place(*centre)), (GOMME, bouts.place(*centre))], centre, levier, angle=50)
    c.jumeau(bas, 'rouleau_cuisses', CUISSES, 0.0, maintien_)


# --- Bras ---------------------------------------------------------------------------------------------------------

def bras():
    """Bras de levier : moyeu, deux tôles, tube du rouleau réglable, tube de charge et manchon."""
    p = d.Pieces()
    p.met(ROUGE, c.tour([(0.0290, -0.036), (0.0340, -0.034), (0.0340, 0.034), (0.0290, 0.036)], 18).tourne('z', -G))
    p.met(NOIR, d.capuchon(0.029, 0.036, 0.013))
    avant, bas = d.unitaire(ROULEAU), d.unitaire(CHARGE)
    zy = lambda q, r: (q[2], q[1], r)
    for s in (-1, 1):
        p.met(ROUGE, d.joue(d.enveloppe([(0, 0, 0.044), zy(avant * 0.150, 0.025), zy(bas * 0.140, 0.025)], 14), s * 0.0265, 0.007))
        p.visse((s, 0, 0), *[np.array([s * 0.030, 0, 0]) + v for v in (avant * 0.135, bas * 0.120)], r=0.0060, simple=s < 0)
    # tube du rouleau : fourreau peint, coulisse percée, goupille
    long = float(np.linalg.norm(ROULEAU))
    p.met(ROUGE, c.tube(avant * 0.020, avant * 0.262, 0.046, 0.046, 0.007, haut=(1, 0, 0)))
    p.met(NOIR, d.aligne(c.bloc(0.052, 0.052, 0.014, 0.003, 0.009), avant, (1, 0, 0), avant * 0.262))
    p.met(ACIER, c.tube(avant * 0.25, avant * (long + 0.022), 0.036, 0.036, 0.005, haut=(1, 0, 0)))
    p.bouchon(avant * (long + 0.022), avant, 0.036, 0.036, (1, 0, 0), 0.008, 1)
    p.met(NOIR, *(d.dresse(d.trou(0.0055), (1, 0, 0), avant * (0.290 + 0.026 * k) + (0.0182, 0, 0)) for k in range(4)))
    p.goupille((1, 0, 0), avant * 0.215 + (0.023, 0, 0))
    # tube de charge
    fin = float(np.linalg.norm(CHARGE)) + 0.026
    p.met(ROUGE, c.tube(bas * 0.020, bas * fin, 0.046, 0.046, 0.007, haut=(1, 0, 0)))
    p.bouchon(bas * fin, bas, 0.046, 0.046, (1, 0, 0), 0.010, 1)
    p.met(ACIER, d.manchon(0.020, X_DISQUES - X_BRAS - 0.012, 0.492 - X_BRAS).place(*CHARGE))
    # axe du rouleau de chevilles
    p.met(ACIER, d.rond([ROULEAU + (0.012, 0, 0), ROULEAU + (-X_BRAS - 0.205, 0, 0)], d.R_AXE, cotes=10))
    p.met(ACIER, d.dresse(c.tour([(0.021, 0.0), (0.021, 0.008), (0.0125, 0.010)], 12), (-1, 0, 0), ROULEAU + (-0.018, 0, 0)))
    p.met(GOMME, d.dresse(c.tour([(0.016, -0.002), (0.017, 0.004), (0.013, 0.009), (0, 0.010)], 12), (-1, 0, 0), ROULEAU + (-X_BRAS - 0.206, 0, 0)))
    p.met(ACIER, d.dresse(d.vis(0.0080), (1, 0, 0), ROULEAU + (0.018, 0, 0)))
    return p


def construit():
    d.teintes({CADRE: 0x444B57})
    chassis()
    coussins()
    arceau, y, z = maintien()
    pivot = GENOUX + (X_BRAS, 0, 0)
    levier = c.objet('bras', [(m, q.place(*pivot)) for m, q in bras()], pivot, angle=50)
    levier['axe'], levier['debattement'] = 'x', AMPLITUDE
    rouleaux(arceau, levier)
    axe = GENOUX + CHARGE + (X_DISQUES, 0, 0)
    c.objet('disques', [(m, q.place(*axe)) for m, q in d.pile(0.200, 0.034, 0.140, 0.024)], axe, levier, angle=50)
    c.repere('place_client', (0, Y_ASSISE + 0.082, 0.275))
    c.repere('genoux', GENOUX)
    for s, cote in ((1, 'd'), (-1, 'g')):
        c.repere(f'cheville_{cote}', GENOUX + ROULEAU + (s * 0.095, 0.100, -0.005), parent=levier)
        c.repere(f'main_{cote}', (s * 0.118, y, z), parent=arceau)


if __name__ == '__main__':
    c.scene_vide()
    construit()
    print('EXPORT', d.exporte('leg_curl'))
