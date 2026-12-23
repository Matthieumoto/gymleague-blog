"""Poste d'encaissement : caisse tactile (till.glb) et terminal de paiement (terminal.glb), posés sur le comptoir.

Avant vers -z : le côté de celui qui encaisse. La caisse se regarde surtout de là, de haut et de près (60 cm).
till : `corps` (coffre du tiroir, pied en acier, écran, imprimante, câbles), `tiroir` (sort vers l'avant : position.z de 0 à -0,27 m),
`ecran` (image du jeu, 16:10), `ecran_client` (au dos, vers le client), `ticket` (papier de l'imprimante : pivot dans la fente, échelle y
et z pour le faire sortir). terminal : `corps`, `ecran`. Les écrans ont des UV0 de 0 à 1 ; texture.flipY = false, comme tout .glb.
Aucune marque : les billets sont de simples coupures de couleur, avec leur valeur.
"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import mobilier_commun as m  # noqa: E402
from mobilier_commun import PI, c, np  # noqa: E402

# Coffre du tiroir : largeur, dessus, avant, arrière. Le comptoir fait 60 cm de profondeur : il reste 4 cm devant.
L, DESSUS, AV, AR = 0.400, 0.098, -0.190, 0.195
PENTE, CENTRE = 0.44, (0, 0.268, 0.002)      # écran : bascule vers l'arrière (rad) et milieu de la dalle
IMP = (-0.288, 0.0, -0.045)                  # imprimante : à droite de celui qui encaisse


def contour(l, h, r, n=3, dx=0.0, dy=0.0):
    return m.arrondi(l, h, r, n, dx, dy)


# --- Tiroir -------------------------------------------------------------------------------------------------------

def billets(x, z, valeur, teinte, n):
    """Liasse d'une coupure : trois couches un peu décalées, cadre pâle et valeur, puis la pince à ressort."""
    p, y = [], 0.0215
    for k in range(3):
        h = 0.0022 * n
        q = m.boite(0.071, h, 0.136, 'z', sans='-y').tourne('y', (0.022, -0.016, 0.006)[k])
        p.append((teinte, q.place(x + (0.0012, -0.0010, 0)[k], y + h / 2, z + (0.002, -0.002, 0)[k])))
        y += h
    a_plat = lambda q: q.tourne('x', PI / 2).tourne('y', 0.006)
    p.append((m.PAPIER, a_plat(m.rectangle(0.062, 0.126)).place(x, y + 0.0002, z)))
    p.append((teinte, a_plat(m.rectangle(0.0595, 0.1235)).place(x, y + 0.0003, z)))
    p.append((m.PAPIER, a_plat(m.rectangle(0.0595, 0.0400)).place(x, y + 0.0004, z - 0.034)))
    p.append((m.ENCRE, a_plat(m.texte(valeur, 0.030)).place(x, y + 0.0006, z - 0.034)))
    # pince : bras d'acier articulé au fond, patin noir posé sur la liasse
    bras = m.balayage([(x, 0.066, 0.152), (x, 0.060, z + 0.040), (x, y + 0.0045, z + 0.004), (x, y + 0.0030, z - 0.004)], m.rect(0.013, 0.0016))
    p += [(m.INOX, bras), (m.GOMME, m.boite(0.030, 0.004, 0.016, 'x', sans='-y').place(x, y + 0.0022, z - 0.004))]
    return p


def monnaie(x, z, large, metal, coeur, n, graine):
    """Pièces en vrac dans une case à fond creux : quelques-unes à plat, une ou deux penchées."""
    de, p = np.random.default_rng(graine), []
    r = {0: 0.0085, 1: 0.0098, 2: 0.0116}[min(2, graine % 3)]
    for k in range(n):
        dx, dz = (de.random(2) - 0.5) * (large - 2.3 * r, 0.050)
        penche, tour = (de.random() - 0.4) * 0.36, de.random() * PI
        pose = lambda q: q.tourne('x', penche).tourne('y', tour).place(x + dx, 0.0225 + 0.0019 * k, z + dz)
        p.append((metal, pose(m.fut(r, 0.0019, 12, 0))))
        if coeur:
            p.append((coeur, pose(m.disque(r * 0.66, 12).place(0, 0.0020, 0))))
    return p


def tiroir():
    """Façade d'acier brossé à chants repliés, serrure, fente à chèques ; bac moulé : huit cases à pièces devant, quatre à billets derrière."""
    p = []
    f = lambda dl, z: (contour(L - 0.016 - dl, 0.0765 - dl, 0.0035), z)
    p.append((m.INOX, m.empile([f(0.004, AV + 0.013), f(0, AV + 0.012), f(0, AV + 0.0016), f(0.0032, AV)], fil='x').place(0, 0.0530, 0)))
    p.append((m.GOMME, m.boite(0.128, 0.0045, 0.0012, sans='+z').place(0, 0.0760, AV - 0.0001)))                       # fente à chèques
    p.append((m.POLI, m.boite(0.136, 0.0016, 0.0016, 'x', sans='+z').place(0, 0.0727, AV - 0.0006)))
    serrure = [(0.0125, 0), (0.0125, 0.0022), (0.0112, 0.0034), (0.0090, 0.0034), (0.0084, 0.0024), (0, 0.0024)]
    p.append((m.POLI, m.vers(m.c.tour(serrure, 14, carreau_m=0), '-z').place(0, 0.0400, AV)))
    p.append((m.GOMME, m.boite(0.0018, 0.0090, 0.0004, sans='+z').tourne('z', 0.35).place(0, 0.0400, AV - 0.0026)))
    # caisson d'acier peint, puis le bac moulé posé dedans
    z0, z1, haut = AV + 0.012, 0.158, 0.070
    for s in (-1, 1):
        p.append((m.ANTHRACITE, m.boite(0.0022, 0.050, z1 - z0, 'z', sans='-y').place(s * 0.1855, 0.041, (z0 + z1) / 2)))
        p.append((m.INOX, m.boite(0.003, 0.012, z1 - z0 - 0.02, 'z').place(s * 0.1882, 0.034, (z0 + z1) / 2)))           # glissière
    bac = lambda lx, lz, y, x=0.0, z=0.0: p.append((m.GOMME, m.boite(lx, haut - 0.014 - y, lz, 'x', sans='-y').place(x, (haut + 0.014 - y) / 2, z)))
    p.append((m.GOMME, m.boite(0.369, 0.003, z1 - z0, 'x', sans='-y').place(0, 0.0165, (z0 + z1) / 2)))
    milieu = z0 + 0.098
    for z in (z0 + 0.003, milieu, z1 - 0.003):
        bac(0.369, 0.0045, 0.0, 0, z)
    for s in (-1, 1):
        bac(0.004, z1 - z0, 0.0, s * 0.1825, (z0 + z1) / 2)
    pas = 0.365 / 8
    for k in range(1, 8):
        bac(0.0032, milieu - z0, 0.006, (k - 4) * pas, (z0 + milieu) / 2)
    for k in range(1, 4):
        bac(0.0032, z1 - milieu, 0.004, (k - 2) * 2 * pas, (milieu + z1) / 2)
    creux = np.linspace(-1, 1, 6)                                    # fond creux des cases à pièces : on les prend du doigt
    for k in range(8):
        pts = np.array([[((k - 3.5) * pas + s * pas * 0.46, 0.0185 + 0.016 * abs(a) ** 3, (z0 + milieu) / 2 + a * 0.046) for s in (-1, 1)] for a in creux])
        p.append((m.GOMME, m.nappe(pts, np.tile([0, pas], (6, 1)), np.tile((creux * 0.05)[:, None], (1, 2)))))
    pieces = [(m.CUIVRE, None, 2), (m.CUIVRE, None, 2), (m.CUIVRE, None, 2), (m.LAITON, None, 3), (m.LAITON, None, 2), (m.LAITON, None, 2), (m.POLI, m.LAITON, 2), (m.LAITON, m.POLI, 2)]
    for k, (metal, coeur, n) in enumerate(pieces):                   # de gauche à droite pour celui qui encaisse : du cuivre aux deux euros
        p += monnaie((3.5 - k) * pas, (z0 + milieu) / 2, pas, metal, coeur, n, 7 + k)
    for k, (valeur, teinte, n) in enumerate((('5', m.BILLET_5, 2), ('10', m.BILLET_10, 3), ('20', m.BILLET_20, 4), ('50', m.BILLET_50, 2))):
        p += billets((1.5 - k) * 2 * pas, (milieu + z1) / 2 - 0.002, valeur, teinte, n)
    return p


# --- Coffre et pied -----------------------------------------------------------------------------------------------

def coffre():
    """Tôle peinte pliée, ouverte devant : le chant, puis l'intérieur que l'on voit quand le tiroir sort."""
    y = (DESSUS + 0.007) / 2
    h = DESSUS - 0.007
    r = lambda dl, ray, z: (contour(L - dl, h - dl, ray), z)
    tole = [r(0.004, 0.003, AR), r(0, 0.005, AR - 0.002), r(0, 0.005, AV + 0.0042), r(0.0020, 0.004, AV + 0.0022), r(0.0100, 0.003, AV + 0.0022), r(0.0108, 0.003, AV + 0.0032), r(0.0108, 0.003, AR - 0.012)]
    p = [(m.ANTHRACITE, m.empile(tole, fil='x').place(0, y, 0))]
    for s in (-1, 1):
        for z in (AV + 0.035, AR - 0.035):
            p.append((m.GOMME, m.boite(0.022, 0.008, 0.022, sans='-y,+y').place(s * 0.165, 0.004, z)))
            p.append((m.ACIER, m.vers(m.c.boulon(0.0032, 0.0016, 6), '+x' if s > 0 else '-x').place(s * L / 2, 0.030, z)))
    return p


def ruban(axe, e):
    """Silhouette (z, y) d'un plat cintré d'épaisseur e autour d'un axe de points (z, y)."""
    a = np.asarray(axe, dtype=float)
    t = np.gradient(a, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    n = np.column_stack([-t[:, 1], t[:, 0]]) * e / 2
    return np.concatenate([a + n, (a - n)[::-1]])


def arc(centre, rayon, a0, a1, n):
    return [(centre[0] + rayon * np.cos(a), centre[1] + rayon * np.sin(a)) for a in np.linspace(a0, a1, n)]


def pied():
    """Semelle et col d'un seul plat d'acier brossé, cintré : il part de l'avant, tourne derrière et porte la rotule de l'écran."""
    y0 = DESSUS + 0.0042
    axe = [(-0.066, y0), (0.000, y0), (0.058, y0), *arc((0.070, y0 + 0.030), 0.030, -PI / 2, 0.30, 7), (0.087, y0 + 0.080), *arc((0.068, y0 + 0.114), 0.022, 0.25, 1.25, 4)]
    p = [(m.ACIER, m.profil(ruban(axe, 0.0066), 0.150, 0.0014))]
    p.append((m.GOMME, m.boite(0.142, 0.0012, 0.120, 'x', sans='-y,+y').place(0, DESSUS + 0.0006, 0.004)))      # feutre sous la semelle
    p.append((m.GOMME, m.vers(m.disque(0.013, 12), '+z').tourne('x', -0.05).place(0, y0 + 0.055, 0.0900)))              # passage des câbles
    p.append((m.POLI, m.vers(m.c.tour([(0.013, 0), (0.0150, 0), (0.0150, 0.0014), (0.0130, 0.0014)], 14, carreau_m=0), '+z').tourne('x', -0.05).place(0, y0 + 0.055, 0.0899)))
    p.append((m.INOX, m.vers(m.fut(0.0095, 0.150, 14, 0.0012, bas=True), '+x').place(-0.075, y0 + 0.132, 0.071)))      # axe de la charnière
    for s in (-1, 1):
        p.append((m.PLASTIQUE_MAT, m.vers(m.fut(0.0125, 0.010, 14, 0.0014, bas=True), '+x').place(s * 0.080 - 0.005, y0 + 0.132, 0.071)))
    return p


# --- Écrans -------------------------------------------------------------------------------------------------------

def pose_ecran(q):
    return q.tourne('x', PENTE).place(*CENTRE)


def moniteur():
    """Dalle fine : jonc d'acier brossé, verre noir, dos moulé avec ouïes, rotule."""
    e = lambda l, h, r, z: (contour(l, h, r, 3), z)
    l, h = 0.326, 0.212
    p = [(m.ACIER, pose_ecran(m.empile([e(l - 0.003, h - 0.003, 0.0085, 0.0085), e(l, h, 0.010, 0.0070), e(l, h, 0.010, -0.0008), e(l - 0.0024, h - 0.0024, 0.0088, -0.0020), e(l - 0.0060, h - 0.0060, 0.007, -0.0020)], debut=False, fin=False, rond=True)))]
    p.append((m.ECRAN, pose_ecran(m.empile([e(l - 0.0060, h - 0.0060, 0.007, -0.0014), e(l - 0.0070, h - 0.0070, 0.0065, -0.0024)], debut=False, rond=True))))
    dos = [e(l - 0.004, h - 0.004, 0.008, 0.0080), e(l - 0.010, h - 0.010, 0.010, 0.0110), e(l - 0.062, h - 0.058, 0.014, 0.0190), e(l - 0.072, h - 0.066, 0.012, 0.0205)]
    p.append((m.PLASTIQUE_MAT, pose_ecran(m.empile(dos, debut=False, rond=True))))
    for k in range(5):                                               # ouïes, en haut du dos
        p.append((m.GOMME, pose_ecran(m.boite(0.0044, 0.022, 0.0006, sans='-z').place((k - 2) * 0.0125, 0.045, 0.0206))))
    p.append((m.PLASTIQUE_MAT, pose_ecran(m.panneau(0.112, 0.046, 0.020, 0.004, 'x').place(0, -0.020, 0.0290))))         # bloc de la charnière
    p.append((m.VOYANT, pose_ecran(m.boite(0.0070, 0.0014, 0.0004, sans='+z').place(-0.142, -0.0990, -0.0026))))       # témoin de marche
    return p


def afficheur_client():
    """Petit écran du client : boîtier penché vers lui, porté par un bras d'acier vissé sur la semelle."""
    pose = lambda q: q.tourne('y', PI).tourne('x', -0.42).place(0, 0.168, 0.142)
    e = lambda l, h, r, z: (contour(l, h, r, 3), z)
    p = [(m.PLASTIQUE_MAT, pose(m.empile([e(0.128, 0.050, 0.006, 0.0110), e(0.138, 0.060, 0.008, 0.0080), e(0.140, 0.062, 0.009, -0.0030), e(0.137, 0.059, 0.008, -0.0055), e(0.129, 0.0465, 0.003, -0.0055), e(0.128, 0.0455, 0.003, -0.0040)], rond=True)))]
    p.append((m.ACIER, m.tuyau([(0, 0.128, 0.094), (0, 0.128, 0.118), (0, 0.160, 0.134)], 0.0055, 0.016, 12, 4)))
    return p, pose


# --- Imprimante ---------------------------------------------------------------------------------------------------

FENTE = (0.1130, -0.0440)                    # imprimante : hauteur et profondeur de la fente, dans son repère
PAPIER_L, LONG_T = 0.0740, 0.105            # papier : largeur, longueur sortie


def courbe_ticket(t):
    """Le papier sort droit et se couche vers l'arrière, imprimé face à celui qui encaisse. t : 0 (fente) à 1 (bout). Renvoie y, z et sa pente."""
    pente = lambda k: 0.12 + 0.95 * k ** 1.3
    pas = np.linspace(0, t, 24)
    return np.trapezoid(np.cos(pente(pas)), pas) * LONG_T, np.trapezoid(np.sin(pente(pas)), pas) * LONG_T, pente(t)


def ticket():
    """Papier thermique : deux faces, bord dentelé, texte lisible."""
    t = np.linspace(0, 1, 9)
    pts = np.array([[(s * PAPIER_L / 2, *courbe_ticket(a)[:2]) for s in (1, -1)] for a in t])
    u, v = np.tile([0, PAPIER_L], (9, 1)), np.tile((t * LONG_T)[:, None], (1, 2))
    face = m.nappe(pts, u, v)
    p = [(m.PAPIER, face), (m.PAPIER, face.place(0, 0, 0.0003).retourne())]
    y1, z1, a1 = courbe_ticket(1.0)
    n = 14                                                          # dents du massicot
    dents = [((k + 0.5 - n / 2) * PAPIER_L / n, PAPIER_L / n / 2) for k in range(n)]
    for x, d in dents:
        q = m.Piece([(x + d, 0, 0), (x - d, 0, 0), (x, 0.0028, 0)], [(0, 1, 2)], [np.array([(0, 0), (d, 0), (0, d)])], [0])
        p.append((m.PAPIER, q.tourne('x', a1).place(0, y1, z1)))

    def ecrit(q, t0):
        y, z, a = courbe_ticket(t0)
        return q.tourne('x', a).place(0, y + 0.0005 * np.sin(a), z - 0.0005 * np.cos(a))
    p.append((m.ENCRE, ecrit(m.texte('TICKET', 0.0105), 0.86)))
    lignes = ((0.74, 0.030, 0.010), (0.655, 0.022, 0.012), (0.57, 0.034, 0.010))
    for t0, a, b in lignes:
        p.append((m.ENCRE, ecrit(m.rectangle(a, 0.0022).place((PAPIER_L - a) / 2 - 0.007, 0, 0), t0)))
        p.append((m.ENCRE, ecrit(m.rectangle(b, 0.0022).place(-(PAPIER_L - b) / 2 + 0.007, 0, 0), t0)))
    p.append((m.ENCRE, ecrit(m.rectangle(0.060, 0.0006), 0.49)))
    p.append((m.ENCRE, ecrit(m.texte('MERCI', 0.0095), 0.38)))
    for k in range(13):                                             # code-barres
        p.append((m.ENCRE, ecrit(m.rectangle(0.0009 + 0.0011 * (k * 7 % 3 == 0), 0.011).place((k - 6) * 0.0036, 0, 0), 0.20)))
    return p


def imprimante():
    """Imprimante à ticket : cuve et capot moulés, joint creux, massicot d'acier, deux touches et leurs témoins."""
    l, x, z = 0.128, IMP[0], IMP[2]
    pose = lambda q: q.place(x, 0, z)
    cuve = [(-0.090, 0.004), (-0.094, 0.009), (-0.094, 0.066), (0.088, 0.066), (0.088, 0.009), (0.084, 0.004)]
    capot = [(-0.094, 0.0685), (-0.094, 0.082), (-0.090, 0.094), (-0.080, 0.103), (-0.056, 0.1125), (0.010, 0.1200), (0.060, 0.1210), (0.076, 0.1170), (0.086, 0.1060), (0.088, 0.092), (0.088, 0.0685)]
    p = [(m.PLASTIQUE_MAT, pose(m.profil(cuve, l, 0.0036))), (m.PLASTIQUE_MAT, pose(m.profil(capot, l, 0.0050)))]
    p.append((m.GOMME, pose(m.boite(l - 0.008, 0.006, 0.174, sans='-y,+y').place(0, 0.0672, -0.003))))                  # joint creux
    y, zf = FENTE
    pente = np.arctan2(0.1200 - 0.1125, 0.066)
    dessus = lambda q, dx, dz: pose(q.tourne('x', -pente).place(dx, 0.1125 + (dz + 0.056) * np.tan(pente) + 0.0002, dz))
    p.append((m.GOMME, dessus(m.panneau(0.092, 0.0016, 0.016, 0.0006, 'x', sans='-y'), 0, zf)))
    dents = [(0.040, -0.0016), *[q for k in range(10) for q in ((0.040 - k * 0.0080, 0.0016), (0.0360 - k * 0.0080, 0.0038))], (-0.040, 0.0016), (-0.040, -0.0016)]
    p.append((m.INOX, dessus(m.c.plaque(np.array(dents)[::-1], 0.0008, 0.0001).tourne('x', PI / 2), 0, zf + 0.0050)))     # massicot
    front = lambda q, dx, y0: pose(q.place(dx, y0, -0.0940))
    p.append((m.GOMME, front(m.panneau(0.070, 0.022, 0.0016, 0.0006, 'x', sans='+z'), 0.012, 0.040)))
    for k, mat in ((0, m.PLASTIQUE_GRIS), (1, m.PLASTIQUE_GRIS)):
        p.append((mat, front(m.panneau(0.020, 0.0085, 0.0030, 0.0010, 'x', sans='+z'), 0.030 - 0.026 * k, 0.040)))
    for k, mat in ((0, m.VOYANT), (1, m.CLAIR)):
        p.append((mat, front(m.boite(0.0030, 0.0030, 0.0022, sans='+z'), -0.010 - 0.008 * k, 0.040)))
    for sx in (-1, 1):
        for sz in (-0.070, 0.064):
            p.append((m.GOMME, pose(m.boite(0.014, 0.005, 0.014, sans='-y,+y').place(sx * 0.046, 0.0025, sz))))
    return p


def cables():
    """Câbles noirs : de l'écran au passage du col ; de l'imprimante à un passe-câbles percé derrière elle. Rien ne traîne sur le comptoir."""
    trou = (IMP[0], 0.0, 0.088)
    p = [(m.GOMME, m.c.tour([(0.020, 0), (0.0195, 0.0024), (0.0130, 0.0028), (0, 0.0006)], 14, carreau_m=0).place(*trou))]
    fil = lambda pts, r, coude: p.append((m.GOMME, m.tuyau(pts, r, coude, 6, 3)))
    for dx, r in ((0.012, 0.0032),):
        fil([(trou[0] + dx, 0.030, 0.041), (trou[0] + dx, 0.030, 0.060), (trou[0] + dx * 0.4, 0.024, 0.080), (trou[0] + dx * 0.3, 0.0, 0.088)], r, 0.016)
    y0 = DESSUS + 0.0042
    fil([(0.020, y0 + 0.118, 0.092), (0.020, y0 + 0.092, 0.108), (0.004, y0 + 0.055, 0.106), (0.001, y0 + 0.055, 0.086)], 0.0028, 0.020)
    return p


def till():
    client, pose_client = afficheur_client()
    corps = m.obj('corps', coffre() + pied() + moniteur() + client + imprimante() + cables())
    m.obj('ecran', [(m.ECRAN, pose_ecran(m.dalle_ecran(0.3056, 0.1910).place(0, 0.0015, -0.0027)))], CENTRE, corps)
    m.obj('ecran_client', [(m.ECRAN, pose_client(m.dalle_ecran(0.1270, 0.0409).place(0, 0, -0.0046)))], (0, 0.168, 0.142), corps)
    m.obj('tiroir', tiroir(), (0, 0.053, AV), corps)
    pivot = (IMP[0], FENTE[0], IMP[2] + FENTE[1])
    m.obj('ticket', [(mat, q.place(*pivot)) for mat, q in ticket()], pivot, corps)


# --- Terminal de paiement -----------------------------------------------------------------------------------------

def terminal():
    """Terminal d'aujourd'hui, posé sur son socle : grand écran, clavier souple, lecteur sans contact sous l'écran, fente à carte devant."""
    pente = 0.30
    pose = lambda q: q.tourne('x', -pente).place(0, 0.0385, 0.004)
    e = lambda l, p, r, y: (contour(l, p, r, 5), y)
    coque = [e(0.066, 0.158, 0.012, -0.0150), e(0.074, 0.168, 0.015, -0.0105), e(0.0765, 0.171, 0.016, 0.0000), e(0.0765, 0.171, 0.016, 0.0030)]
    p = [(m.PLASTIQUE_MAT, pose(m.couches(coque, fin=False, rond=True)))]
    p.append((m.ACIER, pose(m.couches([e(0.0765, 0.171, 0.016, 0.0030), e(0.0775, 0.172, 0.0165, 0.0036), e(0.0775, 0.172, 0.0165, 0.0056), e(0.0765, 0.171, 0.016, 0.0062)], False, False, rond=True))))   # jonc
    p.append((m.PLASTIQUE_MAT, pose(m.couches([e(0.0765, 0.171, 0.016, 0.0062), e(0.0750, 0.1695, 0.0155, 0.0088), e(0.0715, 0.166, 0.014, 0.0100)], debut=False, rond=True))))
    vitre = lambda d, y: (m.arrondi(0.0680 - d, 0.0830 - d, 0.006, 3, 0, 0.0375), y)
    p.append((m.ECRAN, pose(m.couches([vitre(0, 0.0098), vitre(0, 0.0104), vitre(0.0010, 0.0108)], debut=False))))
    # sans contact : quatre arcs gravés sous l'écran
    for k in range(4):
        r = 0.0028 + 0.0026 * k
        arcs = np.array([[(np.sin(a) * rr, 0.0110, 0.0030 + 0.0 + (np.cos(a)) * rr) for rr in (r + 0.0007, r)] for a in np.linspace(-0.7, 0.7, 6)])
        p.append((m.CLAIR, pose(m.nappe(arcs, np.zeros((6, 2)), np.zeros((6, 2))))))
    # clavier : quatre rangs de trois, puis annuler, corriger, valider
    touche = (0.0190, 0.0088)
    place = lambda k: ((1 - k % 3) * 0.0222, -0.0140 - 0.0118 * (k // 3))
    p.append((m.PLASTIQUE_GRIS, pose(m.touches([(*place(k), *touche) for k in range(12)], 0.0020, 0.0008).place(0, 0.0099, 0))))
    for k, mat in enumerate((m.ROUGE, m.JAUNE, m.VOYANT)):
        p.append((mat, pose(m.touches([(*place(12 + k), *touche)], 0.0024, 0.0008).place(0, 0.0099, 0))))
    for k, mot in enumerate('123456789*0#'):
        x, z = place(k)
        p.append((m.BLANC, pose(m.texte(mot, 0.0078).tourne('x', PI / 2).place(x, 0.0121, z))))
    x, z = place(12)
    for s in (-1, 1):
        p.append((m.BLANC, pose(m.boite(0.0072, 0.0002, 0.0013, sans='-y').tourne('y', s * PI / 4).place(x, 0.0125, z))))
    x, z = place(14)
    p.append((m.BLANC, pose(m.c.tour([(0.0019, 0), (0.0031, 0)], 14, carreau_m=0).place(x, 0.0125, z))))
    p.append((m.GOMME, pose(m.boite(0.0580, 0.0030, 0.0020, sans='+z').place(0, -0.0045, -0.0850))))                    # fente à carte
    # socle de charge : coin de gomme lesté
    socle = [(-0.062, 0.000), (-0.066, 0.004), (-0.064, 0.0075), (0.060, 0.0455), (0.066, 0.0440), (0.072, 0.0060), (0.069, 0.000)]
    p.append((m.GOMME, m.profil(socle, 0.062, 0.0030)))
    corps = m.obj('corps', p)
    dalle = m.dalle_ecran(0.0620, 0.0477).tourne('x', PI / 2)
    m.obj('ecran', [(m.ECRAN, pose(dalle.place(0, 0.0110, 0.0520)))], (0, 0.0385, 0.004), corps)


if __name__ == '__main__':
    m.lance({'till': till, 'terminal': terminal})
