"""Étagère à kettlebells à deux niveaux : montants inclinés, plateaux en tôle pliée à rebords, tapis en caoutchouc, poids affichés.

Avant vers -z. Nœuds : `cadre`, `cote_d` et `cote_g` (en miroir), `plateaux`, puis `slot_01` à `slot_04` (niveau du bas) et
`slot_05` à `slot_09` (niveau du haut), de gauche à droite vu de l'avant. Un emplacement = position et orientation du nœud racine
de kettlebell.glb ; ses extras `kg` et `echelle` donnent la charge affichée et l'échelle uniforme à appliquer.
"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import disques_commun as d  # noqa: E402
from disques_commun import ACIER, BLANC, G, NOIR, c, math, np  # noqa: E402

CADRE, TAPIS = 'metal-peint.brique', 'caoutchouc'
XM, T, Y0 = 0.4675, 0.05, 0.037                  # montants, côté du tube au sol, hauteur de son axe
PENTE = math.radians(7)                          # plateaux penchés vers l'avant
LARGEUR = 0.876                                  # tôle, entre les deux joues
# étages : hauteur et recul du milieu du plateau, demi-profondeur, charges de gauche à droite vues de l'avant
ETAGES = ((0.165, -0.052, 0.165, (32, 28, 24, 20)), (0.565, 0.070, 0.145, (16, 14, 12, 10, 8)))
R_KB, KG_KB = 0.099, 24                          # rayon et poids de kettlebell.glb


def echelle(kg):
    return (kg / KG_KB) ** (1 / 3)


def recul(y):
    """Axe du montant à la hauteur y : il passe au milieu des deux plateaux."""
    (y1, z1, *_), (y2, z2, *_) = ETAGES
    return z1 + (y - y1) * (z2 - z1) / (y2 - y1) + 0.012


def incline(piece, etage):
    y, z = ETAGES[etage][:2]
    return piece.tourne('x', -PENTE).place(0, y, z)


def point(etage, x, y, z):
    """Point donné dans le repère d'un plateau, rendu dans celui de l'étagère."""
    y0, z0 = ETAGES[etage][:2]
    return np.array([x, y0 + y * math.cos(PENTE) + z * math.sin(PENTE), z0 - y * math.sin(PENTE) + z * math.cos(PENTE)])


def cote():
    """Côté droit : pied, montant incliné, gousset, joues vissées des deux plateaux."""
    p, haut = d.Pieces(), 0.700
    p.met(CADRE, c.tube((XM, Y0, -0.232), (XM, Y0, 0.232), T, T, 0.007))
    for z, sens in ((-0.232, -1), (0.232, 1)):
        p.bouchon((XM, Y0, z), (0, 0, sens), T, T)
        p.patin(XM, z - sens * 0.045, 0.042, 0.050)
    a, b = np.array([XM, 0.045, recul(0.045)]), np.array([XM, haut, recul(haut)])
    p.met(CADRE, c.tube(a, b, 0.070, 0.048, 0.007, haut=(1, 0, 0)))
    y_pied = Y0 + T / 2
    p.met(CADRE, d.soudure((XM, y_pied, recul(y_pied)), b - a, 0.070, 0.048, rayon=0.007))
    p.bouchon(b, b - a, 0.070, 0.048, (1, 0, 0), 0.011)
    for sens in (-1, 1):
        contour = [(0, 0), (sens * 0.085, 0), (sens * 0.085, 0.010), (sens * 0.020, 0.095), (sens * 0.010, 0.095)]
        p.met(CADRE, d.joue(contour, XM, 0.006).place(0, y_pied - 0.001, recul(y_pied) + sens * 0.034))
    for k in range(2):
        demi = ETAGES[k][2]
        contour = d.enveloppe([(-demi + 0.006, 0.030, 0.016), (demi - 0.006, 0.050, 0.016), (demi - 0.006, -0.018, 0.016), (-demi + 0.006, -0.018, 0.016), (0, -0.045, 0.022)], 12)
        p.met(NOIR, incline(d.joue(contour, LARGEUR / 2 + 0.0035, 0.006), k))
        for z in (-0.016, 0.026):
            q = point(k, LARGEUR / 2 + 0.0005, -0.030, z)
            p.visse((-1, 0, 0), q, r=0.0060)
    return p


def plateau(etage):
    """Tôle pliée d'un seul tenant : lèvre avant ourlée, fond, rebord arrière ; tapis en caoutchouc collé."""
    demi, p = ETAGES[etage][2], d.Pieces()
    ligne = [(-demi + 0.012, 0.026), (-demi, 0.030), (-demi, -0.003), (demi, -0.003), (demi, 0.052), (demi - 0.012, 0.050)]
    p.met(NOIR, incline(d.tole_pliee(ligne, 0.007, 0.0035, LARGEUR, 3), etage))
    p.met(NOIR, *(incline(c.tube((-LARGEUR / 2, -0.0165, z), (LARGEUR / 2, -0.0165, z), 0.030, 0.024, 0.004), etage) for z in (-0.045, 0.055)))
    tapis = d.decale_uv(c.bloc(LARGEUR - 0.010, 2 * demi - 0.020, 0.005, 0.0015, 0.006), 0.5, 0.5)      # loin des joints de dalle
    p.met(TAPIS, incline(tapis.tourne('x', G).place(0, 0.0012, 0), etage))
    return p


def etiquettes(etage):
    """Poids peints sur la lèvre avant, sous chaque kettlebell."""
    demi = ETAGES[etage][2]
    return [(BLANC, incline(c.texte_plat(f'{kg} KG', 0.0205, 2).tourne('y', math.pi).place(x, 0.0125, -demi - 0.0023), etage)) for x, kg in places(etage)]


def places(etage):
    """Abscisse et charge de chaque kettlebell : même vide entre deux voisines. La gauche vue de l'avant est du côté +x."""
    charges = ETAGES[etage][3]
    diametres = [2 * R_KB * echelle(kg) for kg in charges]
    vide = (LARGEUR - sum(diametres)) / (len(charges) + 1)
    x, sortie = LARGEUR / 2, []
    for kg, large in zip(charges, diametres):
        x -= vide + large / 2
        sortie.append((x, kg))
        x -= large / 2
    return sortie


def construit():
    d.teintes({CADRE: 0xB23C0E})
    p = d.Pieces()
    for y in (0.092, 0.448):                                  # traverses entre les montants, sous chaque plateau
        p.met(CADRE, c.tube((-XM + 0.022, y, recul(y)), (XM - 0.022, y, recul(y)), 0.040, 0.040, 0.006))
    parent = c.objet('cadre', p, angle=50)
    droit = c.objet('cote_d', cote(), (XM, 0, 0), parent, angle=50)
    d.miroir(droit, 'cote_g', parent)
    tout = d.Pieces()
    for k in range(2):
        tout.extend(plateau(k))
        tout.extend(etiquettes(k))
    c.objet('plateaux', tout, angle=50)
    n = 0
    for k in range(2):
        for x, kg in places(k):
            n += 1
            vide = c.repere(f'slot_{n:02d}', point(k, x, 0.0042, 0.0), (-PENTE, 0, 0))
            vide['kg'], vide['echelle'] = float(kg), round(echelle(kg), 4)


if __name__ == '__main__':
    c.scene_vide()
    construit()
    print('EXPORT', d.exporte('kettlebell_rack'))
