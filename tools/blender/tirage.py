"""Tirage vertical iso-latéral à disques : bâti en A, deux bras indépendants chargés à l'arrière, assise et appuie-cuisses.

Avant vers -z : le client est assis face à -z, le bâti derrière lui, les bras passent de part et d'autre de sa tête.
Nœuds : `chassis`, `flanc_d` et `flanc_g` (côtés du bâti), `assise`, `appuie_cuisses`, `bras_d` et `bras_g` (pivot dans l'axe des
paliers), leurs enfants `disques_d` et `disques_g`, et les repères `place_client`, `main_d`, `main_g`, `pied_d`, `pied_g`.
Mouvement : rotation autour de x des nœuds `bras_*`, de 0 (poignées en haut, bras en butée) à -0,70 rad (mains aux épaules).
Les pièces _g sont les _d en miroir (échelle x = -1) : même maillage. Masquer `disques_*` donne une machine vide.
"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import disques_commun as d  # noqa: E402
from disques_commun import ACIER, CUIR, FIL, G, GOMME, MOUSSE, NOIR, BLANC, ROUGE, c, math, np  # noqa: E402

CADRE = 'metal-peint.marine'
T, Y0, LARGE = 0.06, 0.042, 0.078                 # côté des tubes, hauteur de l'axe des tubes au sol, profondeur des jambes
X_PIED, X_TETE = 0.575, 0.395                    # écart des flancs au sol et en haut
Z_AVANT, Z_ARRIERE = -0.05, 0.84                 # pieds du A
PIVOT = np.array([0.515, 1.70, 0.42])            # axe d'un bras
BAS_LEVIER = np.array([0.0, -0.395, 0.137])      # manchon, compté depuis le pivot
X_DISQUES = 0.577
Z_ASSISE, Y_ASSISE = -0.13, 0.418
Z_CUISSES, Y_CUISSES = -0.435, 0.722
Z_TRAVERSES = (0.10, 0.62)
AMPLITUDE = -0.70


def jambe(z_pied, z_tete):
    """Axe d'une jambe du A : point au sol (dans la lisse) et point haut (dans la tête)."""
    return np.array([X_PIED, 0.050, z_pied]), np.array([X_TETE, 1.645, z_tete])


def sur_jambe(ab, y):
    a, b = ab
    return a + (b - a) * (y - a[1]) / (b[1] - a[1])


AVANT, ARRIERE = jambe(Z_AVANT, 0.392), jambe(Z_ARRIERE, 0.452)


def flanc():
    """Côté droit du bâti : lisse au sol, deux jambes inclinées, tête soudée qui porte le palier, butée du bras."""
    p = d.Pieces()
    p.met(CADRE, c.tube((X_PIED, Y0, -0.215), (X_PIED, Y0, 0.930), T, T))
    p.bouchon((X_PIED, Y0, -0.215), (0, 0, -1)).bouchon((X_PIED, Y0, 0.930), (0, 0, 1))
    for z in (-0.160, 0.875):
        p.patin(X_PIED, z)
    for ab, epais in ((AVANT, 0.056), (ARRIERE, 0.053)):        # épaisseurs différentes : aucune face confondue avec la voisine
        a, b = ab
        p.met(CADRE, c.tube(a, b, LARGE, epais, haut=(1, 0, 0)), d.soudure(sur_jambe(ab, Y0 + T / 2), b - a, LARGE, epais))
    # goussets au pied des jambes, à plat dans le plan du flanc
    for z, sens in ((Z_AVANT + 0.054, 1), (Z_ARRIERE - 0.054, -1)):
        contour = [(0, 0), (sens * 0.105, 0), (sens * 0.105, 0.010), (sens * 0.042, 0.120), (sens * 0.034, 0.120)]
        p.met(CADRE, d.joue(contour, X_PIED - 0.006, 0.006).place(0, Y0 + T / 2 - 0.001, z - sens * 0.012))
    p.extend(tete())
    p.extend(butee())
    for z in Z_TRAVERSES:                                   # platines des traverses, vissées contre la lisse
        p.met(CADRE, c.bloc(0.115, 0.056, 0.008, 0.002, 0.006).tourne('y', G).place(X_PIED - T / 2 - 0.004, Y0, z))
        p.visse((-1, 0, 0), *[(X_PIED - T / 2 - 0.008, Y0, z + e) for e in (-0.044, 0.044)], r=0.0055)
    # trous de réglage bouchés et vis de la traverse arrière
    haut = sur_jambe(ARRIERE, 0.75)
    p.visse((1, 0, 0), haut + (T / 2 + 0.001, 0.0, 0.0))
    return p


def tete():
    """Tête du A : caisson soudé, palier rond, bout d'axe avec son écrou côté intérieur."""
    x, y, z = X_TETE, *PIVOT[1:]
    p = d.Pieces()
    p.met(CADRE, c.bloc(0.070, 0.150, 0.150, 0.006, 0.010).place(x, y - 0.005, z))
    p.met(NOIR, c.bloc(0.066, 0.146, 0.012, 0.003, 0.008).tourne('x', G).place(x, y + 0.074, z))
    # flasque de palier : tôle ronde vissée et portée usinée
    p.met(NOIR, d.dresse(c.tour([(0.058, 0.0), (0.058, 0.0085), (0.0565, 0.010), (0.029, 0.010)], 20), (1, 0, 0), (x + 0.035, y, z)))
    portee = [(0.0300, 0.0), (0.0300, 0.016), (0.0280, 0.018), (d.R_AXE, 0.018)]
    p.met(ACIER, d.dresse(c.tour(portee, 16), (1, 0, 0), (x + 0.045, y, z)))
    p.visse((1, 0, 0), *[(x + 0.045, y + 0.044 * math.sin(a), z + 0.044 * math.cos(a)) for a in (math.pi / 4 + k * G for k in range(4))], r=0.0050)
    p.met(CADRE, c.bloc(0.136, 0.136, 0.008, 0.002, 0.008).tourne('y', G).place(x - 0.039, y - 0.005, z))
    p.visse((-1, 0, 0), *[(x - 0.043, y - 0.005 + a, z + b) for a in (-0.050, 0.050) for b in (-0.050, 0.050)], r=0.0055)
    p.met(ACIER, d.rond([(x + 0.05, y, z), (PIVOT[0] + 0.054, y, z)], d.R_AXE, cotes=12))
    return p


def butee():
    """Butée en gomme : le bras au repos s'y appuie, chargé ou non."""
    p, bas = d.Pieces(), sur_jambe(ARRIERE, 1.42)
    p.met(CADRE, c.bloc(0.100, 0.045, 0.012, 0.002, 0.005).place(PIVOT[0] - 0.025, 1.42, bas[2] - 0.036))
    z = bas[2] - 0.030
    tampon = [(0.017, -0.001), (0.017, 0.010), (0.014, 0.0135), (0, 0.0140)]
    p.met(GOMME, d.dresse(c.tour(tampon, 14), (0, 0, 1), (PIVOT[0], 1.42, z)))
    p.visse((0, 0, -1), (PIVOT[0], 1.42, z - 0.012), r=0.0055)
    return p


def chassis():
    """Pièces centrales : lisse, traverses, colonnes de l'assise et de l'appuie-cuisses."""
    p = d.Pieces()
    p.met(CADRE, c.tube((0, Y0, -0.884), (0, Y0, 0.592), T, T))
    p.met(CADRE, c.tube((-0.300, Y0, -0.912), (0.300, Y0, -0.912), T, T))
    for s in (-1, 1):
        p.bouchon((s * 0.300, Y0, -0.912), (s, 0, 0)).patin(s * 0.255, -0.912, 0.056, 0.050)
        gousset = c.plaque([(0, 0), (s * 0.10, 0), (s * 0.10, 0.012), (s * 0.012, 0.10), (0, 0.10)], 0.006, 0.0012)
        p.met(CADRE, gousset.tourne('x', G).place(s * (T / 2 - 0.001), Y0, -0.912 + T / 2 - 0.001))
    bout = X_PIED - T / 2 - 0.004
    for z, y in zip(Z_TRAVERSES, (Y0 - 0.002, Y0)):          # traverses au sol ; la première passe 2 mm sous la lisse qu'elle croise
        p.met(CADRE, c.tube((-bout, y, z), (bout, y, z), T, T))
    haut = sur_jambe(ARRIERE, 0.75)
    bout = haut[0] - T / 2 + 0.004
    p.met(CADRE, c.tube((-bout, haut[1], haut[2]), (bout, haut[1], haut[2]), 0.05, 0.05))
    p.extend(traverse_haute())
    p.extend(colonnes())
    parent = c.objet('chassis', p, angle=50)
    droit = c.objet('flanc_d', flanc(), (X_PIED, 0, 0), parent, angle=50)
    d.miroir(droit, 'flanc_g', parent)


def traverse_haute():
    """Traverse entre les deux têtes, inscription peinte. Ses platines sont dans les flancs."""
    p, bout, (_, y, z) = d.Pieces(), X_TETE - 0.039, PIVOT
    p.met(CADRE, c.tube((-bout, y - 0.005, z), (bout, y - 0.005, z), 0.07, 0.07, 0.008))
    p.met(BLANC, c.texte_plat('TIRAGE VERTICAL', 0.036, 2).tourne('y', math.pi).place(0, y - 0.005, z - 0.0357))
    return p


def colonnes():
    """Fourreaux peints soudés à la lisse, tubes coulissants en acier percés, goupilles de réglage."""
    p = d.Pieces()
    for z, haut, sommet, cote in ((Z_ASSISE, 0.290, Y_ASSISE - 0.006, 1), (Z_CUISSES, 0.480, Y_CUISSES, -1)):
        p.met(CADRE, c.tube((0, Y0 + T / 2 - 0.001, z), (0, haut, z), T, T, haut=(0, 0, 1)), c.cordon(T, T).place(0, Y0 + T / 2, z))
        p.met(NOIR, d.dresse(collerette(), (0, 1, 0), (0, haut, z)))
        p.met(ACIER, c.tube((0, haut - 0.01, z), (0, sommet, z), 0.048, 0.048, 0.006, haut=(0, 0, 1)))
        n = int((sommet - haut - 0.035) / 0.035)
        p.met(NOIR, *(d.dresse(d.trou(), (0, 0, k), (0, haut + 0.034 + 0.035 * i, z + k * 0.024)) for i in range(n) for k in (-1, 1)))
        p.goupille((cote, 0, 0), (cote * T / 2, haut - 0.045, z))
        gousset = c.plaque([(0, 0), (0.085, 0), (0.085, 0.010), (0.010, 0.085), (0, 0.085)], 0.006, 0.0012).tourne('y', -G)
        p.met(CADRE, gousset.place(0, Y0 + T / 2 - 0.001, z + T / 2 - 0.001))
    return p


def collerette():
    """Bague en plastique en haut d'un fourreau, axe y."""
    return c.bloc(0.066, 0.066, 0.016, 0.003, 0.010).tourne('x', G)


def assise():
    q = c.Coussin(0.36, 0.42, flanc=0.048, galbe=0.026, coin=0.055, coutures=(0.095,), graine=5)
    pose = lambda a: a.place(0, Y_ASSISE, Z_ASSISE)
    cuir = c.assemble(q.dessus(colonnes=15, pas=0.044), d.passepoil(q), q.flancs())
    support = c.bloc(0.24, 0.26, 0.007, 0.0015, 0.010).tourne('x', G).place(0, Y_ASSISE - 0.0036, Z_ASSISE)
    c.objet('assise', [(CUIR, pose(cuir)), (GOMME, pose(q.fond())), (FIL, pose(q.points_couture(0.095, pas=0.0155, longueur=0.0120))), (NOIR, support)],
            (0, Y_ASSISE, Z_ASSISE), angle=84, pondere=False)


def appuie_cuisses():
    """Deux rouleaux gainés sur un axe en acier, bridés en haut de la colonne avant."""
    p, y, z = d.Pieces(), Y_CUISSES, Z_CUISSES
    p.met(ACIER, d.rond([(-0.300, y, z), (0.300, y, z)], d.R_AXE, cotes=12))
    p.met(NOIR, c.bloc(0.076, 0.070, 0.066, 0.005, 0.012).place(0, y, z))
    p.visse((0, 0, -1), (-0.022, y, z - 0.033), (0.022, y, z - 0.033), r=0.0050)
    parent = c.objet('appuie_cuisses', p, (0, y, z), angle=50)
    cuir, bouts = d.rouleau(0.236, 0.060)
    bout = d.dresse(c.tour([(0.016, -0.004), (0.017, 0.004), (0.013, 0.009), (0, 0.010)], 12), (1, 0, 0), (0.130, 0, 0))
    ici = lambda q: q.place(0.168, y, z)
    droit = c.objet('rouleau_d', [(CUIR, ici(cuir)), (GOMME, ici(bouts)), (GOMME, ici(bout))], (0.168, y, z), parent, angle=50)
    c.jumeau(droit, 'rouleau_g', (-0.168, y, z), math.pi, parent)


# --- Bras ---------------------------------------------------------------------------------------------------------

def bras():
    """Bras droit : moyeu, flèche cintrée au-dessus de la tête, poignée coudée, levier et manchon à disques."""
    p, x = d.Pieces(), 0.0                        # repère local : pivot à l'origine
    moyeu = [(0.0300, -0.050), (0.0360, -0.048), (0.0360, 0.048), (0.0300, 0.050)]
    p.met(ROUGE, c.tour(moyeu, 18).tourne('z', -G))
    p.met(NOIR, d.capuchon(0.030, 0.050, 0.014)).met(ACIER, c.tour([(d.R_AXE, -0.053), (0.0285, -0.053), (0.0285, -0.049)], 14).tourne('z', -G))
    fleche = [(x, 0.012, -0.022), (x, 0.168, -0.205), (x, 0.205, -0.520), (x, 0.062, -0.765)]
    p.met(ROUGE, d.tube_cintre(fleche, 0.050, 0.050, courbure=0.16, pas=4))
    bout, fin = np.array(fleche[-2]), np.array(fleche[-1])
    p.bouchon(fin, fin - bout, 0.050, 0.050, (1, 0, 0), 0.012)
    p.extend(prise(fin, fin - bout))
    # levier de charge
    bas = BAS_LEVIER * 1.075
    p.met(ROUGE, c.tube((x, -0.01, 0.004), bas, 0.050, 0.050, 0.007, haut=(1, 0, 0)))
    p.bouchon(bas, BAS_LEVIER, 0.050, 0.050, (1, 0, 0), 0.012)
    p.met(ACIER, d.manchon(0.022, X_DISQUES - PIVOT[0] - 0.010, 0.231).place(0, *BAS_LEVIER[1:]))
    # deux tôles découpées prennent le moyeu, la flèche et le levier
    pli = enveloppe_bras()
    for s in (-1, 1):
        p.met(ROUGE, d.joue(pli, s * 0.0285, 0.008))
        p.visse((s, 0, 0), *[(s * 0.0325, a, b) for a, b in ((0.082, -0.103), (-0.145, 0.050))], r=0.0065)
    return p


def enveloppe_bras():
    return d.enveloppe([(0.004, -0.002, 0.047), (-0.125, 0.105, 0.026), (0.055, -0.170, 0.026)])


def prise(fin, axe):
    """Poignée : rond d'acier coudé vers l'intérieur, relevé au bout, prise en mousse. Repère local du bras."""
    p, t = d.Pieces(), d.unitaire(axe)
    depart = fin - t * 0.055
    coude = np.array([0.0, -0.012, -0.806])
    interieur = np.array([-0.192, 0.018, -0.806])
    p.met(ACIER, d.rond([depart, coude, interieur], 0.0125, 0.040, 11, haut=(1, 0, 0.2), pas=4))
    mousse, bouts = d.poignee(0.138, 0.0165)
    sens = d.unitaire(interieur - coude)
    base = interieur - sens * 0.136
    tourne = lambda q: d.aligne(q.tourne('y', -G), sens, (0, 1, 0), base)
    return p.met(MOUSSE, tourne(mousse)).met(GOMME, tourne(bouts))


def construit():
    d.teintes({CADRE: 0x22304F})
    chassis()
    assise()
    appuie_cuisses()
    local = [(m, q.place(*PIVOT)) for m, q in bras()]
    droit = c.objet('bras_d', local, PIVOT, angle=50)
    gauche = d.miroir(droit, 'bras_g')
    axe = PIVOT + BAS_LEVIER
    axe[0] = X_DISQUES
    disques = c.objet('disques_d', [(m, q.place(*axe)) for m, q in d.pile()], axe, droit, angle=50)
    d.jumeau_droit(disques, 'disques_g', gauche)
    for o in (droit, gauche):
        o['axe'], o['debattement'] = 'x', AMPLITUDE
    main = PIVOT + np.array([-0.125, 0.008, -0.806])
    for o, nom in ((droit, 'main_d'), (gauche, 'main_g')):
        r = c.repere(nom, main, parent=droit)
        r.parent = o
    c.repere('place_client', (0, Y_ASSISE + 0.081, Z_ASSISE + 0.015))
    for s, nom in ((1, 'pied_d'), (-1, 'pied_g')):
        c.repere(nom, (s * 0.20, 0, -0.545))


if __name__ == '__main__':
    c.scene_vide()
    construit()
    print('EXPORT', d.exporte('lat_pulldown'))
