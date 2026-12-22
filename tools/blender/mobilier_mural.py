"""Technique et décor : tableau électrique (breaker), vanne d'eau (valve), extincteur (extinguisher), plante (plant), horloge (clock).

breaker et clock sont muraux : origine au centre du dos, mur en z = 0. valve va du sol au coude du haut (1,30 m), mur en z = 0.
breaker : `coffret`, `porte` (charnière à gauche vu de l'avant, rotation.y de 0 à -1,9 rad), `manette` (rotation.x de 0, en marche, à -1,0, coupé).
valve : `tuyauterie`, `volant` (rotation.z libre). extinguisher : `extincteur`, `goupille` (à retirer : position.x), `support` (platine murale,
mur à z = +0,112). clock : `cadran`, `aiguille_heures`, `aiguille_minutes`, `aiguille_secondes` : rotation.z = 2 pi x part de tour, sens des
aiguilles vu de l'avant ; toutes à midi au repos. plant : une seule pièce.
"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import mobilier_commun as m  # noqa: E402
from formes import _soude  # noqa: E402
from mobilier_commun import PI, c, np  # noqa: E402


# --- Tableau électrique -------------------------------------------------------------------------------------------

BX, BY, BZ = 0.40, 0.56, 0.105


def module(x, y, l, h=0.045):
    """Disjoncteur modulaire : seul le nez dépasse du plastron, le reste est caché."""
    return m.boite(l - 0.0009, h, 0.054, sans='+z').place(x, y, -0.047)


def breaker():
    av = -BZ + 0.012                                      # plan de la porte
    p = [(m.PLASTIQUE_CLAIR, m.panneau(BX, BY, 0.004, 0.001, sans='+z').place(0, 0, -0.002))]
    for s in (-1, 1):
        p.append((m.PLASTIQUE_CLAIR, m.panneau(0.006, BY, -av, 0.002, sans='+z').place(s * (BX / 2 - 0.003), 0, av / 2)))
        p.append((m.PLASTIQUE_CLAIR, m.panneau(BX - 0.012, 0.006, -av, 0.002, 'x', sans='+z,-x,+x').place(0, s * (BY / 2 - 0.003), av / 2)))
    # plastron à fenêtres : cadre percé devant les deux rangées
    y_rang, haut_f = (0.115, -0.105), 0.050
    fen = [m.rect(0.330, haut_f, 0, y)[::-1] for y in y_rang]
    p.append((m.PLASTIQUE_CLAIR, c.plaque(m.arrondi(BX - 0.014, BY - 0.014, 0.004, 1), 0.003, 0.0006, fen).place(0, 0, -0.066)))
    p.append((m.GOMME, m.boite(BX - 0.02, BY - 0.02, 0.002, sans='+z').place(0, 0, -0.010)))
    # rangée du haut : seize départs ; rangée du bas : disjoncteur général à gauche, puis onze départs
    pas = 0.0178
    leviers = lambda x, y, l: [(m.GOMME, m.profil([(-0.060, -0.006), (-0.076, 0.004), (-0.078, 0.010), (-0.073, 0.013), (-0.060, 0.009)], l, 0.0006).place(x, y, -0.010))]
    for k in range(16):
        x = (7.5 - k) * pas * 1.12
        p.append((m.BLANC if k % 5 else m.PLASTIQUE_GRIS, module(x, y_rang[0], pas * 1.12)))
        p += leviers(x, y_rang[0], 0.0105)
        p.append((m.ENCRE, m.boite(0.0080, 0.0022, 0.0003, sans='+z').place(x, y_rang[0] - 0.0150, -0.0745)))
    for k in range(11):
        x = -0.1515 + k * pas * 1.12
        p.append((m.BLANC, module(x, y_rang[1], pas * 1.12)))
        p += leviers(x, y_rang[1], 0.0105)
        p.append((m.ENCRE, m.boite(0.0080, 0.0022, 0.0003, sans='+z').place(x, y_rang[1] - 0.0150, -0.0745)))
    xg = 0.1125
    p.append((m.PLASTIQUE_GRIS, module(xg, y_rang[1], 0.094, 0.047)))
    p.append((m.ROUGE, m.boite(0.026, 0.0065, 0.0003, sans='+z').place(xg - 0.022, y_rang[1] - 0.0150, -0.0745)))
    p.append((m.VOYANT, m.boite(0.026, 0.0065, 0.0003, sans='+z').place(xg + 0.022, y_rang[1] - 0.0150, -0.0745)))
    # étiquettes de repérage sous chaque rangée
    for y in y_rang:
        p.append((m.PAPIER, m.boite(0.324, 0.013, 0.0006, sans='+z').place(0, y - 0.037, -0.0678)))
        for k in range(8):
            p.append((m.ENCRE, m.boite(0.022 - 0.003 * (k % 3), 0.0020, 0.0002, sans='+z,-x,+x,-y,+y').place(0.140 - 0.040 * k, y - 0.037, -0.0683)))
    # arrivée de câbles : gaine en haut
    p.append((m.PLASTIQUE_CLAIR, m.panneau(0.070, 0.030, 0.050, 0.002, sans='+z,-y').place(0.08, BY / 2 + 0.013, -0.028)))
    coffret = m.obj('coffret', p)
    # manette générale : grande, rouge
    axe = (xg, y_rang[1], -0.068)
    man = m.profil([(-0.060, -0.008), (-0.082, 0.006), (-0.086, 0.015), (-0.079, 0.0195), (-0.060, 0.010)], 0.070, 0.0015).place(xg, y_rang[1], -0.012)
    m.obj('manette', [(m.ROUGE, man)], axe, coffret)
    # porte pleine, triangle de danger, poignée-loquet
    z, lp, hp = av - 0.0065, BX - 0.002, BY - 0.002
    q = [(m.PLASTIQUE_CLAIR, m.empile([(m.rect(lp - 0.014, hp - 0.014), 0.0010), (m.rect(lp - 0.012, hp - 0.012), 0.0055), (m.rect(lp, hp), 0.0055), (m.rect(lp, hp), -0.0035), (m.rect(lp - 0.006, hp - 0.006), -0.0065),
                                      (m.rect(lp - 0.070, hp - 0.070), -0.0065), (m.rect(lp - 0.076, hp - 0.076), -0.0050)], True, True).place(0, 0, z))]
    face = z - 0.0052
    tri = lambda r: [(r * np.sin(a), r * np.cos(a)) for a in (0, c.TAU / 3, 2 * c.TAU / 3)]
    pose = lambda f, y=0.150: f.tourne('y', PI).place(0, y, face)
    p_tri = np.array(tri(0.058))
    q.append((m.ENCRE, pose(c.plaque(p_tri, 0.0006, 0.0001, chant=False))))
    q.append((m.JAUNE, pose(c.plaque(p_tri * 0.80, 0.0006, 0.0001, chant=False)).place(0, 0, -0.0004)))
    eclair = np.array([(0.004, 0.026), (-0.011, 0.001), (-0.002, 0.001), (-0.006, -0.020), (0.011, 0.007), (0.002, 0.007), (0.010, 0.026)]) * 0.86
    q.append((m.ENCRE, pose(c.plaque(eclair, 0.0006, 0.0001, chant=False)).place(0, 0, -0.0008)))
    xl = -lp / 2 + 0.022
    q.append((m.PLASTIQUE, m.empile([(m.arrondi(0.026, 0.070, 0.006, 2), 0), (m.arrondi(0.026, 0.070, 0.006, 2), -0.004), (m.arrondi(0.022, 0.066, 0.005, 2), -0.0055)], False).place(xl, 0, z - 0.0062)))
    q.append((m.PLASTIQUE, m.panneau(0.012, 0.030, 0.010, 0.002, sans='+z').place(xl, -0.006, z - 0.0160)))
    pivot = (BX / 2 - 0.002, 0, z + 0.002)
    for y in (-0.19, 0.19):
        q.append((m.PLASTIQUE, m.fut(0.0045, 0.050, 8, 0, bas=True).place(BX / 2 - 0.001, y - 0.025, z + 0.0015)))
    m.obj('porte', q, pivot, coffret)


# --- Vanne d'eau --------------------------------------------------------------------------------------------------

def valve():
    zt, yv = -0.062, 0.60
    p = [(m.CUIVRE, m.c.tour([(0.0135, 0), (0.0135, 0.505)], 16, carreau_m=0).place(0, 0, zt))]
    p.append((m.CUIVRE, m.tuyau([(0, 0.695, zt), (0, 1.2865, zt), (0, 1.2865, 0)], 0.0135, 0.034, 16, 5)))             # coude vers le mur
    p.append((m.CLAIR, m.vers(m.c.tour([(0.030, 0), (0.030, 0.003), (0.014, 0.006)], 18, carreau_m=0), '-z').place(0, 1.2865, 0)))
    p.append((m.CLAIR, m.c.tour([(0.034, 0), (0.034, 0.003), (0.014, 0.007)], 18, carreau_m=0).place(0, 0, zt)))          # rosace au sol
    # corps de vanne : écrous six pans, corps renflé, chapeau vers l'avant
    laiton = lambda q: p.append((m.INOX, q))
    ecrou = lambda y: m.c.tour([(0.0150, 0), (0.0235, 0.003), (0.0235, 0.021), (0.0150, 0.024)], 6, carreau_m=0).place(0, y, zt)
    corps = [(0.0170, 0.520), (0.0200, 0.530), (0.0215, 0.548), (0.0275, 0.572), (0.0300, 0.600), (0.0275, 0.628), (0.0215, 0.652), (0.0200, 0.670), (0.0170, 0.680)]
    laiton(m.c.tour(corps, 20, carreau_m=0).place(0, 0, zt))
    laiton(ecrou(0.500))
    laiton(ecrou(0.676))
    chapeau = [(0.0215, 0.012), (0.0215, 0.032), (0.0185, 0.038), (0.0150, 0.050), (0.0115, 0.056), (0.0115, 0.066), (0.0080, 0.069), (0.0055, 0.069), (0.0055, 0.098)]
    laiton(m.vers(m.c.tour(chapeau, 16, carreau_m=0), '-z').place(0, yv, zt))
    laiton(m.vers(m.c.tour([(0.0155, 0.041), (0.0225, 0.043), (0.0225, 0.054), (0.0155, 0.056)], 6, carreau_m=0), '-z').place(0, yv, zt))
    # colliers muraux
    for y in (0.24, 1.08):
        p.append((m.ACIER, m.c.tour([(0.0137, 0), (0.0175, 0), (0.0175, 0.020), (0.0137, 0.020)], 14, carreau_m=0).place(0, y, zt)))
        p.append((m.ACIER, m.vers(m.fut(0.0050, 0.046, 8, 0), '-z').place(0, y + 0.010, 0)))
        p.append((m.ACIER, m.vers(m.fut(0.0165, 0.004, 14), '-z').place(0, y + 0.010, 0)))
        for s in (-1, 1):
            p.append((m.ACIER, m.panneau(0.014, 0.020, 0.0085, 0.001).place(s * 0.0220, y + 0.010, zt)))
            p.append((m.ACIER, m.vers(m.c.boulon(0.0042, 0.003, 6), '-z').place(s * 0.0220, y + 0.010, zt - 0.0042)))
    # étiquette bleue : goutte d'eau, accrochée au tuyau
    p.append((m.BLEU, m.panneau(0.056, 0.074, 0.0022, 0.0006).place(0, 0.845, zt - 0.0158)))
    goutte = [(0.0125 * np.cos(a), 0.0125 * np.sin(a)) for a in np.linspace(PI * 0.85, PI * 2.15, 11)] + [(0.0, 0.027)]
    p.append((m.BLANC, c.plaque(goutte, 0.0006, 0.0001, chant=False).tourne('y', PI).place(0, 0.839, zt - 0.0170)))
    for y in (0.822, 0.868):
        p.append((m.GOMME, m.c.tour([(0.0137, 0), (0.0150, 0.0005), (0.0150, 0.0035), (0.0137, 0.004)], 12, carreau_m=0).place(0, y, zt)))
    tuyauterie = m.obj('tuyauterie', p)
    # volant : jante ondulée, cinq rayons cintrés, moyeu et écrou
    zv, n, tour, cotes = zt - 0.086, 40, [], 8
    r = 0.046
    for k in range(n):
        a = c.TAU * k / n
        rayon = r + 0.0009 * np.cos(5 * a)
        co = [(rayon + 0.0068 * np.cos(b), 0.0062 * np.sin(b)) for b in np.arange(cotes) * c.TAU / cotes]
        tour.append([(q * np.cos(a), q * np.sin(a), h) for q, h in co])
    tour = np.array(tour).transpose(1, 0, 2)
    tour = np.concatenate([tour, tour[:1]])
    long, autour = np.tile(c.cumul(tour[0], True), (cotes + 1, 1)), np.tile(np.arange(cotes + 1)[:, None] * 0.0051, (1, n + 1))
    jante = _soude(m.nappe(tour, long, autour, boucle=True))
    q = [(m.ROUGE, jante.oriente())]
    for k in range(5):
        a = c.TAU * k / 5
        rayon = c.balayage([(0.008, 0, 0.006), (0.022, 0, 0.004), (0.036, 0, 0.0005), (0.044, 0, 0)], m.arrondi(0.0060, 0.0100, 0.0025, 1), haut=(0, 1, 0), bouchons=False)
        q.append((m.ROUGE, rayon.tourne('z', a)))
    q.append((m.ROUGE, m.vers(m.c.tour([(0.0055, -0.010), (0.0135, -0.009), (0.0135, 0.003), (0.0115, 0.006), (0.0040, 0.006)], 16, carreau_m=0), '-z')))
    q.append((m.ACIER, m.vers(m.c.tour([(0.0078, 0.006), (0.0078, 0.0115), (0.0055, 0.0130), (0, 0.0130)], 6, carreau_m=0), '-z')))
    axe = (0, yv, zv)
    m.obj('volant', [(mat, f.place(*axe)) for mat, f in q], axe, tuyauterie)


# --- Extincteur ---------------------------------------------------------------------------------------------------

def extinguisher():
    r = 0.080
    p = [(m.ROUGE, m.c.tour([(r - 0.004, 0.022), (r, 0.030), (r, 0.392), (r * 0.985, 0.412), (r * 0.90, 0.436), (r * 0.72, 0.456), (r * 0.46, 0.468), (0.0205, 0.472)], 36, carreau_m=0.08))]
    p.append((m.GOMME, m.c.tour([(r - 0.010, 0), (r + 0.0015, 0.002), (r + 0.0025, 0.030), (r + 0.0010, 0.034), (r - 0.002, 0.034)], 28, carreau_m=0)))
    # étiquette enroulée : fond blanc, bandeau, pictogrammes simples
    def feuille(a0, a1, y0, y1, sur):
        ang = np.linspace(a0, a1, max(2, int(abs(a1 - a0) / 0.17) + 1))
        P = np.array([[((r + sur) * np.sin(a), y, -(r + sur) * np.cos(a)) for a in ang] for y in (y0, y1)])
        u = np.tile(-ang * r, (2, 1))
        f = m.nappe(P, u, np.array([[y0] * len(ang), [y1] * len(ang)]))
        a, b, d = (f.v[i] for i in f.f[0][:3])
        return f if np.cross(b - a, d - b) @ np.array([a[0], 0, a[2]]) > 0 else f.retourne()
    p.append((m.PAPIER, feuille(-0.95, 0.95, 0.120, 0.330, 0.0005)))
    p.append((m.ROUGE, feuille(-0.95, 0.95, 0.292, 0.318, 0.0009)))
    for k in range(3):                                    # trois cases de mode d'emploi
        a = 0.56 - 0.56 * k
        p.append((m.ENCRE, feuille(a - 0.23, a + 0.23, 0.212, 0.272, 0.0009)))
        p.append((m.JAUNE if k == 1 else m.PAPIER, feuille(a - 0.20, a + 0.20, 0.216, 0.268, 0.0012)))
        p.append((m.ENCRE, feuille(a - 0.07, a + 0.07, 0.224 + 0.006 * k, 0.246 + 0.006 * k, 0.0015)))
    for k in range(5):
        p.append((m.ENCRE, feuille(-0.76, 0.76 - 0.13 * (k % 3), 0.194 - 0.013 * k, 0.1975 - 0.013 * k, 0.0009)))
    # tête : col, corps de robinet, manomètre, poignées, percuteur
    p.append((m.LAITON, m.c.tour([(0.021, 0.470), (0.021, 0.480), (0.016, 0.484), (0.016, 0.496)], 14, carreau_m=0)))
    p.append((m.POLI, m.panneau(0.030, 0.034, 0.050, 0.004).place(0, 0.510, 0.004)))
    basse = [(0.024, 0.516), (0.030, 0.524), (-0.060, 0.520), (-0.105, 0.504), (-0.108, 0.498), (-0.102, 0.497), (-0.058, 0.512), (0.010, 0.514)]
    p.append((m.GOMME, m.profil(basse, 0.026, 0.0015)))
    levier = [(0.030, 0.530), (0.026, 0.538), (-0.050, 0.552), (-0.112, 0.546), (-0.116, 0.540), (-0.110, 0.537), (-0.050, 0.543), (0.020, 0.526)]
    p.append((m.GOMME, m.profil(levier, 0.024, 0.0015)))
    p.append((m.POLI, m.vers(m.fut(0.0035, 0.034, 8, 0, bas=True), '+x').place(-0.017, 0.531, 0.020)))
    mano = m.vers(m.c.tour([(0.0135, 0), (0.0150, 0.002), (0.0150, 0.009), (0.0130, 0.0105), (0.0125, 0.0092)], 18, carreau_m=0), '-x')
    p.append((m.POLI, mano.place(-0.015, 0.508, -0.006)))
    p.append((m.PAPIER, m.vers(m.disque(0.0128, 18), '-x').place(-0.0240, 0.508, -0.006)))
    arc = lambda a0, a1, r0, r1: [(r0 * np.cos(a), r0 * np.sin(a)) for a in np.linspace(a0, a1, 6)] + [(r1 * np.cos(a), r1 * np.sin(a)) for a in np.linspace(a1, a0, 6)]
    for mat, a0, a1 in ((m.VOYANT, 1.1, 2.05), (m.ROUGE, 2.15, 3.4), (m.ROUGE, -0.26, 1.0)):
        p.append((mat, c.plaque(arc(a0, a1, 0.0075, 0.0108), 0.0003, 0.00005, chant=False).tourne('y', -PI / 2).place(-0.0243, 0.508, -0.006)))
    p.append((m.ENCRE, m.boite(0.0003, 0.010, 0.0012).place(-0.0246, 0.512, -0.006)))
    # tuyau souple et buse, retenus au flanc
    trajet = [(0.012, 0.508, 0.006), (0.060, 0.508, 0.006), (0.110, 0.480, 0.004), (0.104, 0.360, 0.000), (0.0975, 0.265, 0.000)]
    p.append((m.GOMME, m.tuyau(trajet, 0.0085, 0.050, 10, 5)))
    p.append((m.POLI, m.c.tour([(0.0110, 0), (0.0110, 0.016), (0.0088, 0.018)], 12, carreau_m=0).tourne('z', PI / 2).place(0.030, 0.508, 0.006)))
    p.append((m.GOMME, m.c.tour([(0.0165, 0.140), (0.0175, 0.142), (0.0120, 0.215), (0.0110, 0.268), (0.0085, 0.272)], 14, carreau_m=0).place(0.0975, 0, 0)))
    p.append((m.ENCRE, m.disque(0.0160, 12).retourne().place(0.0975, 0.1405, 0)))
    sangle = m.c.tour([(r + 0.0004, 0), (r + 0.0016, 0.001), (r + 0.0016, 0.015), (r + 0.0004, 0.016)], 28, carreau_m=0)
    p.append((m.GOMME, sangle.place(0, 0.342, 0)))
    p.append((m.GOMME, m.panneau(0.020, 0.018, 0.024, 0.002).place(0.0890, 0.350, 0)))
    corps = m.obj('extincteur', p)
    # goupille et anneau
    anneau = [(0.026 + 0.012 + 0.012 * np.cos(a), 0.533 + 0.012 * np.sin(a) - 0.004, 0.0) for a in np.linspace(PI, PI + c.TAU, 15)]
    g = [(m.POLI, c.balayage(anneau, c.cercle(0.0013, 5), haut=(0, 0, 1), bouchons=False)), (m.POLI, m.vers(m.fut(0.0018, 0.050, 6, 0, bas=True), '+x').place(-0.022, 0.529, 0))]
    m.obj('goupille', g, (0, 0.529, 0), corps)
    # platine murale et crochet
    s = [(m.ACIER, m.panneau(0.060, 0.150, 0.003, 0.001, sans='+z').place(0, 0.420, 0.1105)), (m.ACIER, m.profil([(0.109, 0.462), (0.026, 0.478), (0.026, 0.474), (0.109, 0.455)], 0.022, 0.0008))]
    for y in (0.365, 0.480):
        s.append((m.ACIER, m.vers(c.boulon(0.0055, 0.0035, 8), '-z').place(0, y, 0.109)))
    m.obj('support', s, (0, 0.420, 0.112), corps)


# --- Plante -------------------------------------------------------------------------------------------------------

def feuille_plante(long, large, creux, chute, onde):
    """Grande feuille en lyre : limbe plié sur la nervure, bord à peine ondulé, pointe qui tombe. Part de l'origine vers +z.
    Deux faces, car les matières du jeu ne montrent pas l'envers."""
    t = np.array([0, 0.10, 0.25, 0.42, 0.60, 0.77, 0.90, 1.0])
    demi = large * np.array([0.05, 0.42, 0.66, 0.80, 1.0, 0.97, 0.62, 0.03])
    P = []
    for a, d in zip(t, demi):
        y = long * (0.20 * np.sin(a * PI * 0.55) - chute * a ** 2.2)
        P.append([(s * d, y + creux * d * abs(s) + s * s * 0.022 * long * np.sin(a * 9 + onde + 1.4 * s), long * a) for s in (-1, 0, 1)])
    P = np.array(P)
    dessus = m.nappe(P, P[:, :, 0], np.tile((t * long)[:, None], (1, 3)))
    dessus = dessus if np.cross(dessus.v[1] - dessus.v[0], dessus.v[4] - dessus.v[1])[1] > 0 else dessus.retourne()
    return m.assemble(dessus, dessus.place(0, -0.0008, 0).retourne())


def plant():
    rng = np.random.default_rng(12)
    r, h = 0.165, 0.300
    p = [(m.POT, m.c.tour([(r * 0.78, 0.012), (r * 0.80, 0.016), (r, h - 0.004), (r - 0.003, h), (r - 0.018, h), (r - 0.022, h - 0.040)], 32, carreau_m=0))]
    p.append((m.GOMME, m.c.tour([(r * 0.90, 0), (r * 0.93, 0.004), (r * 0.94, 0.020), (r * 0.91, 0.020), (r * 0.80, 0.013)], 28, carreau_m=0)))
    # terreau : disque bosselé
    n = 16
    anneaux = [[(q * np.cos(c.TAU * k / n), h - 0.036 + b * rng.uniform(-1, 1), q * np.sin(c.TAU * k / n)) for k in range(n)] for q, b in ((r - 0.019, 0.001), (0.095, 0.007), (0.045, 0.006))]
    terre = m.peau(anneaux, False, True)
    normale = np.cross(*(terre.v[list(terre.f[0])][k + 1] - terre.v[list(terre.f[0])][0] for k in range(2)))[1]
    p.append((m.TERREAU, terre if normale > 0 else terre.retourne()))
    # deux troncs légèrement tordus
    troncs = [([(0.018, h - 0.05, 0.01), (0.026, 0.48, 0.020), (-0.004, 0.74, 0.006), (0.014, 1.02, -0.012), (0.004, 1.24, 0.004)], 0.0125), ([(-0.036, h - 0.05, -0.02), (-0.066, 0.46, -0.038), (-0.050, 0.66, -0.064), (-0.082, 0.88, -0.050)], 0.0100)]
    feuilles = []
    for pts, rayon in troncs:
        axe = m.trajet(pts, 0.35, 4)
        rayons = np.linspace(rayon, rayon * 0.45, len(axe))
        p.append((m.TIGE, c.balayage(axe, [c.cercle(q, 7) for q in rayons], haut=(0, 0, 1), bouchons=False)))
        cum = c.cumul(axe)
        nb = 23 if rayon > 0.011 else 13
        for k in range(nb):
            s = cum[-1] * (0.30 + 0.70 * (k + 0.4) / nb)
            q = np.array([np.interp(s, cum, axe[:, a]) for a in range(3)])
            f = (k + 0.5) / nb
            long = 0.262 * (0.80 + 0.30 * np.sin(PI * min(1, f * 1.1))) * rng.uniform(0.88, 1.12)
            leve = 0.10 + 0.85 * f ** 2.2 + rng.uniform(-0.12, 0.12)
            tour = 2.39996 * k + rng.uniform(-0.25, 0.25)                                       # angle d'or
            limbe = feuille_plante(long, long * 0.30, 0.22, 0.46 - 0.24 * f, rng.uniform(0, 6)).place(0, 0, 0.030)
            tige = c.balayage([(0, 0, 0), (0, 0.002, 0.034)], c.cercle(0.0024, 4), bouchons=False)
            pose = lambda x: x.tourne('z', rng_z).tourne('x', -leve).tourne('y', tour).place(*q)
            rng_z = rng.uniform(-0.25, 0.25)
            feuilles += [(m.FEUILLE_JEUNE if f > 0.80 else m.FEUILLE, pose(limbe)), (m.FEUILLE_JEUNE, pose(tige))]
    m.obj('plante', p + feuilles, angle=70)


# --- Horloge ------------------------------------------------------------------------------------------------------

def clock():
    r = 0.175
    boitier = [(r - 0.020, 0), (r - 0.003, 0.001), (r, 0.006), (r, 0.030), (r - 0.004, 0.036), (r - 0.012, 0.038), (r - 0.016, 0.036), (r - 0.017, 0.026)]
    p = [(m.PLASTIQUE, m.vers(m.c.tour(boitier, 56, carreau_m=0), '-z'))]
    z = -0.0262
    p.append((m.PAPIER, m.vers(m.disque(r - 0.0165, 48), '-z').place(0, 0, z)))
    for k in range(60):
        a, gros = c.TAU * k / 60, k % 5 == 0
        l, e = (0.0145, 0.0050) if gros else (0.0070, 0.0016)
        q = m.boite(e, l, 0.0004, sans='+z,-x,+x,-y,+y').place(0, r - 0.0235 - l / 2, 0)
        p.append((m.ENCRE, q.tourne('z', a).place(0, 0, z - 0.0002)))
    for k in range(1, 13):                                # chiffres droits
        a = c.TAU * k / 12
        p.append((m.ENCRE, m.texte(str(k), 0.036).place(-0.116 * np.sin(a), 0.116 * np.cos(a), z - 0.0004)))
    cadran = m.obj('cadran', p)

    def aiguille(nom, mat, contour, dz, moyeu):
        q = [(mat, c.plaque(contour, 0.0012, 0.0002).place(0, 0, z - dz)), (mat, m.vers(m.fut(moyeu, 0.0016, 14, 0), '-z').place(0, 0, z - dz + 0.0004))]
        m.obj(nom, q, (0, 0, z - dz), cadran)

    aiguille('aiguille_heures', m.ENCRE, [(-0.0045, -0.022), (0.0045, -0.022), (0.0052, 0.060), (0, 0.084), (-0.0052, 0.060)], 0.0024, 0.0090)
    aiguille('aiguille_minutes', m.ENCRE, [(-0.0034, -0.026), (0.0034, -0.026), (0.0038, 0.110), (0, 0.133), (-0.0038, 0.110)], 0.0048, 0.0080)
    aiguille('aiguille_secondes', m.ORANGE, [(-0.0024, -0.038), (0.0024, -0.038), (0.0008, 0.0), (0.0006, 0.138), (-0.0006, 0.138), (-0.0008, 0.0)], 0.0072, 0.0060)


if __name__ == '__main__':
    m.lance({'breaker': breaker, 'valve': valve, 'extinguisher': extinguisher, 'plant': plant, 'clock': clock})
