"""Réserve : étagère métallique (shelf.glb) et carton (carton.glb).

shelf : un module de 1,30 m ; deux modules bout à bout font les 2,60 m du plan. Dessus des tablettes à 0,145 ; 0,645 ; 1,145 et
1,645 m, comme dans props.js. Avant vers -z, longueur selon x.
carton : `caisse`, `rabat_avant` (rotation.x de 0 à 2,3 rad), `rabat_arriere` (rotation.x de 0 à -2,3), `rabat_g` (côté +x, rotation.z
de 0 à -2,3), `rabat_d` (côté -x, rotation.z de 0 à 2,3), `scotch` (à cacher à l'ouverture). Ouvrir l'avant et l'arrière d'abord : les
rabats des petits côtés sont dessous.
"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import mobilier_commun as m  # noqa: E402
from mobilier_commun import PI, c, np  # noqa: E402

# --- Étagère ------------------------------------------------------------------------------------------------------

LX, LZ, HAUT = 1.30, 0.45, 2.00
NIVEAUX = (0.145, 0.645, 1.145, 1.645)


def lumieres(places, l, h):
    """Trous en trou de serrure des montants : pastilles sombres à fleur de tôle. places : (x, y, z, sens)."""
    p = []
    for x, y, z, sens in places:
        q = m.Piece([(-l / 2, -h / 2, 0), (-l / 2, h / 2, 0), (l / 2, h / 2, 0), (l / 2, -h / 2, 0)], [(0, 1, 2, 3)],
                    [np.array([(-l / 2, -h / 2), (-l / 2, h / 2), (l / 2, h / 2), (l / 2, -h / 2)])], [0])     # face vers -z
        p.append(q.tourne('y', {'-z': 0, '+z': PI, '+x': -PI / 2, '-x': PI / 2}[sens]).place(x, y, z))
    return m.assemble(*p)


def shelf():
    p, trous = [], []
    gris = lambda q: p.append((m.CLAIR, q))
    a, e = 0.042, 0.0022                                  # cornière en L : aile, épaisseur
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * LX / 2, sz * LZ / 2
            gris(m.panneau(a, HAUT - 0.012, e, 0.0006, sans='-y').place(x - sx * a / 2, 0.012 + (HAUT - 0.012) / 2, z - sz * e / 2))
            gris(m.panneau(e, HAUT - 0.012, a - e, 0.0006, sans='-y').place(x - sx * e / 2, 0.012 + (HAUT - 0.012) / 2, z - sz * (a + e) / 2))
            p.append((m.GOMME, m.panneau(a + 0.010, 0.030, a + 0.010, 0.002, sans='-y').place(x - sx * a / 2, 0.015, z - sz * a / 2)))
            for k in range(25):
                y = 0.085 + 0.0762 * k
                if all(abs(y - n + 0.02) > 0.045 for n in NIVEAUX):
                    trous.append((x - sx * 0.022, y, z + sz * 0.0003, '+z' if sz > 0 else '-z'))
                    trous.append((x + sx * 0.0003, y, z - sz * 0.022, '+x' if sx > 0 else '-x'))
    p.append((m.GOMME, lumieres(trous, 0.0085, 0.021)))
    vis = c.boulon(0.0065, 0.0042, 6)
    for y in NIVEAUX:                                     # tablettes : tôle pliée, raidisseurs, bords tombés
        gris(m.panneau(LX - 0.008, 0.0024, LZ - 0.008, 0.0008, 'x').place(0, y - 0.0012, 0))
        for sz in (-1, 1):
            gris(m.panneau(LX - 0.008, 0.042, 0.0026, 0.0008, 'x', sans='+y').place(0, y - 0.022, sz * (LZ / 2 - 0.0055)))
            gris(m.boite(LX - 0.030, 0.0022, 0.016, 'x', sans='+y').place(0, y - 0.042, sz * (LZ / 2 - 0.0150)))
        for sx in (-1, 1):
            gris(m.boite(0.0026, 0.042, LZ - 0.014, 'z', sans='+y').place(sx * (LX / 2 - 0.0055), y - 0.022, 0))
        gris(m.boite(LX - 0.040, 0.026, 0.040, 'x', sans='+y').place(0, y - 0.0155, 0))
        for sx in (-1, 1):
            for dy in (-0.012, -0.032):
                for sz in (-1, 1):
                    p.append((m.ACIER, m.vers(vis, '+z' if sz > 0 else '-z').place(sx * (LX / 2 - 0.022), y + dy, sz * LZ / 2)))
    # croisillons : deux plats au dos, deux par côté
    def plat(p0, p1, normale):
        return c.balayage([p0, p1], m.rect(0.022, 0.0024), haut=normale, bouchons=False)
    z, x = LZ / 2 + 0.0016, LX / 2 + 0.0016
    p.append((m.CLAIR, plat((-LX / 2 + 0.02, 0.68, z), (LX / 2 - 0.02, 1.10, z), (0, 0, 1))))
    p.append((m.CLAIR, plat((LX / 2 - 0.02, 0.68, z + 0.0026), (-LX / 2 + 0.02, 1.10, z + 0.0026), (0, 0, 1))))
    for s in (-1, 1):
        for y0 in (0.18, 1.18):
            p.append((m.CLAIR, plat((s * x, y0, -LZ / 2 + 0.02), (s * x, y0 + 0.42, LZ / 2 - 0.02), (1, 0, 0))))
            p.append((m.CLAIR, plat((s * (x + 0.0026), y0, LZ / 2 - 0.02), (s * (x + 0.0026), y0 + 0.42, -LZ / 2 + 0.02), (1, 0, 0))))
            p.append((m.ACIER, m.vers(vis, '+x' if s > 0 else '-x').place(s * (x + 0.0040), y0 + 0.21, 0)))
    p.append((m.ACIER, m.vers(vis, '+z').place(0, 0.89, z + 0.0040)))
    # plaque de charge, sans marque
    p.append((m.JAUNE, m.boite(0.110, 0.028, 0.0008, sans='+z').place(0.36, NIVEAUX[2] - 0.022, -LZ / 2 + 0.0038)))
    p.append((m.ENCRE, m.texte('MAX 150 KG', 0.0155).place(0.36, NIVEAUX[2] - 0.022, -LZ / 2 + 0.0032)))
    m.obj('etagere', p)


# --- Carton -------------------------------------------------------------------------------------------------------

CX, CY, CZ, EP = 0.40, 0.30, 0.30, 0.004


def rabat(l, prof):
    """Rabat à plat : charnière sur l'axe x en z = 0, il s'étend vers +z. Coins biseautés, chant ondulé clair."""
    contour = [(-l / 2, 0), (l / 2, 0), (l / 2, prof * 0.9), (l / 2 - 0.0025, prof), (-l / 2 + 0.0025, prof), (-l / 2, prof * 0.9)]
    return c.plaque(contour, EP * 0.8, 0.0006).tourne('x', PI / 2)


def carton():
    p, h = [], CY - 0.010
    dehors = [m.arrondi(CX, CZ, 0.004, 2), m.arrondi(CX - 2 * EP, CZ - 2 * EP, 0.003, 2)]
    p.append((m.CARTON, m.couches([(dehors[0] * 0.995, 0.0), (dehors[0], 0.003), (dehors[0], h - 0.002), (dehors[0] * 0.998, h), (dehors[1], h), (dehors[1], 0.005)], fil='y')))
    # marquages : deux flèches vers le haut et leur trait, sur l'avant et un petit côté ; étiquette vierge
    fleche = [(0, 0.030), (-0.017, 0.010), (-0.007, 0.010), (-0.007, -0.022), (0.007, -0.022), (0.007, 0.010), (0.017, 0.010)]
    signe = m.assemble(*[c.plaque(fleche, 0.0004, 0.0001, chant=False).place(x, 0, 0) for x in (-0.021, 0.021)], m.boite(0.084, 0.0035, 0.0004).place(0, -0.030, 0))
    signe = c.Piece(signe.v, *zip(*[(f, u, i) for f, u, i in zip(signe.f, signe.uv, signe.ilot) if signe.v[list(f)][:, 2].min() > 0]))
    p.append((m.ENCRE, signe.tourne('y', PI).place(-CX / 2 + 0.070, 0.205, -CZ / 2 - 0.0001)))
    p.append((m.ENCRE, signe.tourne('y', PI / 2).place(CX / 2 + 0.0001, 0.205, CZ / 2 - 0.070)))
    p.append((m.PAPIER, m.boite(0.120, 0.075, 0.0004, sans='+z').place(CX / 2 - 0.085, 0.205, -CZ / 2 - 0.0002)))
    for k, large in enumerate((0.080, 0.096, 0.060)):
        p.append((m.ENCRE, m.boite(large, 0.003, 0.0002, sans='+z').place(CX / 2 - 0.037 - large / 2, 0.224 - 0.012 * k, -CZ / 2 - 0.0005)))
    for k in range(17):                                   # code à barres inventé
        l = (0.0010, 0.0022, 0.0014)[(k * 5 + k * k) % 3]
        p.append((m.ENCRE, m.boite(l, 0.017, 0.0002, sans='+z,-x,+x,-y,+y').place(CX / 2 - 0.040 - 0.0042 * k, 0.182, -CZ / 2 - 0.0005)))
    # bande adhésive restée sur les faces avant et arrière
    for s in (-1, 1):
        p.append((m.SCOTCH, m.boite(0.050, 0.055, 0.0003, sans='-z' if s > 0 else '+z').place(0, h - 0.0275, s * (CZ / 2 + 0.0002))))
        p.append((m.SCOTCH, m.boite(0.050, 0.055, 0.0003, sans='-z' if s > 0 else '+z').place(0, 0.0285, s * (CZ / 2 + 0.0002))))
    caisse = m.obj('caisse', p)
    # rabats : ceux des petits côtés dessous, ceux de l'avant et de l'arrière dessus, bord à bord au milieu
    y1, y2 = h - EP * 0.45, h + EP * 0.42
    xc, court = CX / 2 - EP - 0.0005, rabat(CZ - 2 * EP - 0.002, 0.146)
    m.obj('rabat_g', [(m.CARTON, court.tourne('y', -PI / 2).place(xc, y1, 0))], (xc, y1, 0), caisse)
    m.obj('rabat_d', [(m.CARTON, court.tourne('y', PI / 2).place(-xc, y1, 0))], (-xc, y1, 0), caisse)
    long = rabat(CX - 0.002, CZ / 2 - 0.0015)
    m.obj('rabat_avant', [(m.CARTON, long.place(0, y2, -CZ / 2 + 0.0005))], (0, y2, -CZ / 2 + 0.0005), caisse)
    m.obj('rabat_arriere', [(m.CARTON, long.tourne('y', PI).place(0, y2, CZ / 2 - 0.0005))], (0, y2, CZ / 2 - 0.0005), caisse)
    # scotch : bande sur la jointure, retombée devant et derrière, bouts un peu de travers
    haut = y2 + EP * 0.4 + 0.0002
    trait = [(0.0, haut - 0.020, -CZ / 2 - 0.0005), (0, haut - 0.002, -CZ / 2 - 0.0005), (0, haut, -CZ / 2 + 0.0015), (0, haut, 0), (0, haut, CZ / 2 - 0.0015), (0, haut - 0.002, CZ / 2 + 0.0005), (0, haut - 0.020, CZ / 2 + 0.0005)]
    bande = np.array([[(x - s * 0.025 + 0.0010 * np.sin(9 * z), y, z) for s in (-1, 1)] for x, y, z in trait])
    long_b = c.cumul(bande[:, 0])
    ruban = m.nappe(bande, np.tile([0, 0.05], (len(trait), 1)), np.tile(long_b[:, None], (1, 2)))
    m.obj('scotch', [(m.SCOTCH, ruban if _vers_haut(ruban) else ruban.retourne())], (0, haut, 0), caisse)


def _vers_haut(q):
    """Vrai si la face du milieu regarde vers le haut."""
    a, b, d = (q.v[i] for i in q.f[3][:3])
    return np.cross(b - a, d - b)[1] > 0


if __name__ == '__main__':
    m.lance({'shelf': shelf, 'carton': carton})
