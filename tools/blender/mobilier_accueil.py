"""Accueil : comptoir (counter.glb), clochette (bell.glb), borne (kiosk.glb). Caisse et terminal de paiement : mobilier_caisse.py.

Avant vers -z. Comptoir : l'avant est le côté clients, les tablettes du personnel sont côté +z.
bell : `socle`, `bouton` (s'enfonce de 4 mm : position.y). kiosk : `corps`, `ecran`, `voyant` (anneau du
lecteur, à recolorer : vert accepté, rouge refusé). Les écrans ont des UV0 de 0 à 1 ; texture.flipY = false, comme tout .glb.
"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import mobilier_commun as m  # noqa: E402
from mobilier_commun import PI, c, np  # noqa: E402

LONGUEUR = 2.0                          # comptoir : longueur en mètres ; le reste suit (essayé de 1,1 à 2,4)
PROF, HAUT = 0.60, 1.05


# --- Comptoir -----------------------------------------------------------------------------------------------------

def counter():
    """Aucune pièce fine et claire, aucun jour entre deux pièces : un biseau ou un joint de quelques millimètres fait moins d'un pixel à trois
    mètres et se voit en pointillé. L'habillage est jointif ; le bandeau et le filet se touchent et entrent sous le plateau."""
    l, p = LONGUEUR, []
    corps = HAUT - 0.036                                  # dessous du plateau
    av, ar = -PROF / 2 + 0.020, PROF / 2 - 0.022          # façade et bord côté personnel
    x1, bas, haut = l / 2 - 0.012, 0.085, 0.925           # nu des joues ; hauteurs du bois
    bois = lambda q, decal=(0, 0): p.append((m.BOIS, m.depli(q, 'y', decal)))
    clair = lambda q: p.append((m.STRATIFIE, q))
    prisme = lambda contour, y0, y1: m.couches([(np.array(contour), y0), (np.array(contour), y1)], fil='y')
    # plateau clair, chants arrondis
    contour = [(-0.300, corps + 0.004), (-0.296, corps), (0.296, corps), (0.300, corps + 0.004), (0.300, HAUT - 0.006), (0.294, HAUT), (-0.294, HAUT), (-0.300, HAUT - 0.006)]
    clair(m.depli(m.profil(contour, l, 0.003), 'x'))
    # socle en retrait
    p.append((m.GOMME, m.panneau(l - 0.12, 0.09, PROF - 0.13, 0.002, 'x', sans='-y,+y').place(0, 0.045, 0)))
    # façade : planches jointives, une rainure en V taillée dans le bois à chaque joint ; les bouts font l'angle
    n, dos = max(2, round(l / 0.5)), av + 0.018
    for k in range(n):
        a, b = -x1 + 2 * x1 * k / n, -x1 + 2 * x1 * (k + 1) / n
        g, d = (0.003, 0.003) if k == 0 else (0.004, 0.009), (0.003, 0.003) if k == n - 1 else (0.004, 0.009)
        bois(prisme([(a, dos), (a, av + g[1]), (a + g[0], av), (b - d[0], av), (b, av + d[1]), (b, dos)], bas, haut), (0.61 * k, 0.37 * k))
    # joues, puis montants arrière qui ferment le bandeau : le personnel ne voit que du bois
    for s in (-1, 1):
        bois(prisme([(s * x1, dos), (s * x1, ar - 0.024), (s * (x1 - 0.022), ar - 0.024), (s * (x1 - 0.022), dos)], bas, haut), (0.3, 0.2 * s))
        bois(prisme([(s * (x1 + 0.002), ar - 0.024), (s * (x1 + 0.002), ar - 0.003), (s * (x1 - 0.001), ar), (s * (x1 - 0.022), ar), (s * (x1 - 0.022), ar - 0.024)], bas, corps + 0.002), (0.8, 0.5 * s))
    # bandeau orange et filet d'acier : même contour en U, l'un sur l'autre, 2 mm devant le bois, jusque dans le plateau
    x, z, e = x1 + 0.002, av - 0.002, 0.012
    tour = [(-x, ar - 0.024), (-x, z), (x, z), (x, ar - 0.024), (x - e, ar - 0.024), (x - e, z + e), (-x + e, z + e), (-x + e, ar - 0.024)]
    p.append((m.ORANGE, prisme(tour, 0.905, 0.975)))
    p.append((m.ACIER, prisme(tour, 0.975, corps + 0.002)))
    # côté personnel : fond, séparations, tablettes, tiroir plat
    dedans, fond = l - 0.060, dos
    prof = ar - fond
    clair(m.boite(dedans, corps - 0.10, 0.012, 'x', sans='-z').place(0, (corps + 0.10) / 2, fond + 0.006))
    clair(m.panneau(dedans, 0.018, prof, 0.0012, 'x').place(0, 0.100, fond + prof / 2))
    baies = max(2, round(l / 0.66))
    large = dedans / baies
    for k in range(1, baies):
        clair(m.panneau(0.018, corps - 0.11, prof - 0.004, 0.0012).place((k - baies / 2) * large, (corps + 0.11) / 2, fond + prof / 2))
    for k in range(baies):
        x = (k + 0.5 - baies / 2) * large
        for y in (0.385, 0.665):
            clair(m.panneau(large - 0.022, 0.018, prof - 0.045, 0.0012, 'x').place(x, y, fond + (prof - 0.045) / 2))
        p.append((m.ANTHRACITE, m.panneau(large - 0.028, 0.115, 0.016, 0.0015, 'x').place(x, 0.9545, ar - 0.010)))
        poignee = [(x - 0.055, 0.945, ar - 0.002), (x - 0.055, 0.945, ar + 0.016), (x + 0.055, 0.945, ar + 0.016), (x + 0.055, 0.945, ar - 0.002)]
        p.append((m.ACIER, m.tuyau(poignee, 0.004, 0.010, 8, 3)))
    p.append((m.GOMME, m.c.tour([(0.032, 0), (0.032, 0.002), (0.028, 0.003), (0, 0.0015)], 20, carreau_m=0).place(l / 2 - 0.42, HAUT, 0.19)))   # passe-câbles
    m.obj('corps', p)


# --- Clochette ----------------------------------------------------------------------------------------------------

def bell():
    socle = [(0.041, 0), (0.0425, 0.002), (0.0425, 0.006), (0.040, 0.009), (0.022, 0.0105), (0.010, 0.0110), (0.006, 0.013), (0.006, 0.026)]
    dome = [(0.0345, 0.0165), (0.0385, 0.0160), (0.0392, 0.0175), (0.0385, 0.0200), (0.0362, 0.0290), (0.0315, 0.0380), (0.0245, 0.0450), (0.0155, 0.0495), (0.0065, 0.0512), (0.0033, 0.0514)]
    dedans = [(0.0345, 0.0165), (0.0340, 0.022), (0.0290, 0.036), (0.006, 0.047)]
    corps = m.obj('socle', [(m.GOMME, m.c.tour(socle, 32, carreau_m=0)), (m.LAITON, m.c.tour(dome, 40, carreau_m=0)), (m.LAITON, m.c.tour(dedans, 20, carreau_m=0).retourne())])
    bouton = [(0.0032, 0.0490), (0.0032, 0.0560), (0.0062, 0.0570), (0.0072, 0.0595), (0.0062, 0.0622), (0.0032, 0.0636), (0, 0.0640)]
    m.obj('bouton', [(m.POLI, m.c.tour(bouton, 18, carreau_m=0))], (0, 0.056, 0), corps)


# --- Borne de badge -----------------------------------------------------------------------------------------------

def kiosk():
    """Borne sur pied : platine vissée, mât plat, tête inclinée avec écran, zone de lecture à anneau lumineux."""
    p = [(m.NOIR, m.couches([(m.arrondi(0.34, 0.30, 0.030, 3), 0), (m.arrondi(0.34, 0.30, 0.030, 3), 0.007), (m.arrondi(0.336, 0.296, 0.028, 3), 0.009)], False))]
    for x in (-0.140, 0.140):
        for z in (-0.120, 0.120):
            p.append((m.ACIER, m.c.boulon(0.0085, 0.006, 6).place(x, 0.009, z)))
    fut = [(0.052, 0.009), (0.052, 0.90), (0.040, 0.93), (-0.012, 0.93), (-0.028, 0.90), (-0.040, 0.009)]
    p.append((m.ANTHRACITE, m.profil(fut, 0.150, 0.004)))
    p.append((m.ORANGE, m.profil([(-0.0405, 0.05), (-0.0295, 0.86), (-0.0325, 0.86), (-0.0435, 0.05)], 0.030, 0.0008)))
    p.append((m.GOMME, m.boite(0.090, 0.150, 0.002, sans='-z').place(0, 0.22, 0.0528)))              # trappe au dos
    for y in (0.160, 0.280):
        p.append((m.ACIER, m.vers(m.c.boulon(0.004, 0.0025), '+z').place(0, y, 0.0538)))
    # tête : boîtier incliné vers le visage
    pose = lambda q: q.tourne('x', 0.50).place(0, 1.075, -0.010)
    co = lambda l, h, r, y=0.0: m.arrondi(l, h, r, 4, y=y)
    tete = [(co(0.190, 0.290, 0.018), 0.046), (co(0.222, 0.322, 0.024), 0.030), (co(0.232, 0.332, 0.026), 0.012), (co(0.232, 0.332, 0.026), -0.012), (co(0.224, 0.324, 0.023), -0.017)]
    p.append((m.ANTHRACITE, pose(m.empile(tete, rond=True))))
    face = -0.0172
    vitre = [(co(0.206, 0.306, 0.016), face), (co(0.206, 0.306, 0.016), face - 0.0022), (co(0.203, 0.303, 0.0145), face - 0.0030)]
    p.append((m.GOMME, pose(m.empile(vitre, False))))
    p.append((m.PLASTIQUE, m.panneau(0.090, 0.130, 0.050, 0.005).tourne('x', 0.20).place(0, 0.975, 0.012)))   # col
    # lecteur : coupelle, pictogramme de carte, au-dessous de l'écran
    yl = -0.092
    p.append((m.PLASTIQUE, pose(m.vers(m.c.tour([(0.034, 0), (0.034, 0.003), (0.031, 0.0045), (0.028, 0.0030), (0, 0.0024)], 30, carreau_m=0), '-z').place(0, yl, face - 0.003))))
    carte = m.c.plaque(m.arrondi(0.029, 0.019, 0.003, 2), 0.0006, 0.0001, chant=False)
    p.append((m.BLANC, pose(carte.place(0, yl, face - 0.0061))))
    p.append((m.ENCRE, pose(m.boite(0.029, 0.0040, 0.0002, sans='+z').place(0, yl + 0.0040, face - 0.0065))))
    p.append((m.ENCRE, pose(m.boite(0.011, 0.0022, 0.0002, sans='+z').place(0.006, yl - 0.0045, face - 0.0065))))
    p.append((m.GOMME, pose(m.vers(m.disque(0.0045, 10), '-z').place(0, 0.143, face - 0.0032))))          # capteur
    corps = m.obj('corps', p)
    m.obj('ecran', [(m.ECRAN, pose(m.dalle_ecran(0.184, 0.178).place(0, 0.038, face - 0.0034)))], (0, 1.075, -0.010), corps)
    anneau = m.vers(m.c.tour([(0.034, 0.0002), (0.034, 0.0042), (0.0355, 0.0052), (0.0395, 0.0052), (0.041, 0.0040), (0.041, 0.0002)], 36, carreau_m=0), '-z')
    m.obj('voyant', [(m.VOYANT, pose(anneau.place(0, yl, face - 0.003)))], (0, 1.075, -0.010), corps)


if __name__ == '__main__':
    m.lance({'counter': counter, 'bell': bell, 'kiosk': kiosk})
