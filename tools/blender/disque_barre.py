"""Disque de fonte de 20 kg (plate.glb) et barre olympique de 20 kg (barbell.glb), seuls, faits pour être instanciés.

plate.glb : disque debout, axe x, face marquée vers +x, posé au sol. Nœud `disque` (fonte, pivot au centre) et ses enfants `bague`
(insert en acier) et `marquage` (peinture). Un nœud = un maillage = une matière : trois InstancedMesh suffisent pour toute la salle.
Extras du nœud `disque` : `kg`, `rayon`, `epaisseur`. Autres charges : échelle (épaisseur, diamètre, diamètre), sans le marquage.
barbell.glb : barre posée au sol, axe x, longueur 2,20 m. Nœud `barre` (pivot dans l'axe) et repères `manchon_d`, `manchon_g` : pied
du manchon, x vers le bout, là où se pose le premier disque.
"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import disques_commun as d  # noqa: E402
from disques_commun import ACIER, BLANC, CHROME, FONTE, G, c, math, np  # noqa: E402

R_DISQUE, E_DISQUE = 0.225, 0.040
R_FUT, X_ARRET, X_BOUT = 0.0140, 0.655, 1.100    # fût de 28 mm, collerette, demi-longueur
R_COLLERETTE = 0.0355


def poignee_percee(milieu, r0, r1, demi_angle, n=7, m=9):
    """Contour d'une poignée : deux arcs autour de l'axe, reliés par des demi-cercles."""
    rm, r = (r0 + r1) / 2, (r1 - r0) / 2
    polaire = lambda rayon, a: np.array([rayon * math.cos(a), rayon * math.sin(a)])
    pts = [polaire(r1, milieu + a) for a in np.linspace(-demi_angle, demi_angle, m)]
    for sens in (1, -1):
        fin = milieu + sens * demi_angle
        centre, u, w = polaire(rm, fin), polaire(1, fin), polaire(1, fin + sens * G)
        pts += [centre + r * (sens * math.cos(t) * u + math.sin(t) * w) for t in np.linspace(0, math.pi, n + 2)[1:-1]]
        if sens > 0:
            pts += [polaire(r0, milieu + a) for a in np.linspace(demi_angle, -demi_angle, m)]
    return pts


def fonte_et_bague(rayon, epaisseur, tours=72):
    """Disque à trois poignées, axe x : jante arrondie, voile en retrait, moyeu en saillie, insert en acier."""
    e, ri, rm, trou = epaisseur / 2, rayon * 0.87, 0.052, 0.0262
    jante = [(ri, -e * 0.45), (ri + 0.005, -e * 0.96), (ri + 0.008, -e), (rayon - 0.006, -e), (rayon - 0.0018, -e + 0.0022), (rayon, -e + 0.0065),
             (rayon, e - 0.0065), (rayon - 0.0018, e - 0.0022), (rayon - 0.006, e), (ri + 0.008, e), (ri + 0.005, e * 0.96), (ri, e * 0.45)]
    moyeu = [(trou + 0.004, -e * 0.96), (rm - 0.006, -e * 0.96), (rm - 0.0015, -e * 0.86), (rm + 0.004, -e * 0.38),
             (rm + 0.004, e * 0.38), (rm - 0.0015, e * 0.86), (rm - 0.006, e * 0.96), (trou + 0.004, e * 0.96)]
    trous = [poignee_percee(G + c.TAU * (k + 0.5) / 3, rm + 0.040, ri - 0.024, 0.46) for k in range(3)]
    n = tours // 2
    voile = c.plaque(c.cercle((ri + 0.002) / math.cos(math.pi / n), n), e * 0.9, 0.0035, trous, chant=False).tourne('y', G)
    couche = lambda q: q.tourne('z', -G)
    corps = c.assemble(couche(c.tour(jante, tours, 0.15)), couche(c.tour(moyeu, 36, 0.15, plan=True)), voile)
    bague = [(trou - 0.001, -e), (trou + 0.007, -e - 0.0015), (trou + 0.009, -e * 0.9), (trou + 0.009, e * 0.9), (trou + 0.007, e + 0.0015), (trou - 0.001, e), (trou - 0.001, -e)]
    return corps, couche(c.tour(bague, 32))


def disque():
    fonte, bague = fonte_et_bague(R_DISQUE, E_DISQUE)
    axe = (0, R_DISQUE, 0)
    ici = lambda q: q.place(*axe)
    corps = c.objet('disque', [(FONTE, ici(fonte))], axe, angle=50)
    corps['kg'], corps['rayon'], corps['epaisseur'] = 20.0, R_DISQUE, E_DISQUE
    c.objet('bague', [(ACIER, ici(bague))], axe, corps, angle=50)
    # inscriptions sur la jante, des deux côtés : « 20 KG » en haut et en bas, en arc
    lettres = [cintrees('20 KG', a) for a in (0.0, math.pi)]
    face = c.assemble(*lettres).tourne('y', G).place(E_DISQUE / 2 + 0.0005)
    c.objet('marquage', [(BLANC, ici(c.assemble(face, face.tourne('y', math.pi))))], axe, corps, angle=50)


def cintrees(texte, tour):
    """Texte plat courbé le long de la jante, dans le plan xy, centré en haut puis tourné de `tour`."""
    q = c.texte_plat(texte, 0.0225, 3)
    rayon = R_DISQUE * 0.935
    milieu = (q.v[:, 1].max() + q.v[:, 1].min()) / 2
    a = q.v[:, 0] / rayon
    r = rayon + q.v[:, 1] - milieu
    q.v = np.column_stack([r * np.sin(a), r * np.cos(a), np.zeros(len(a))])
    return q.tourne('z', tour)


def cylindre(a, b, r, tuile, cotes=20):
    return c.balayage([(a, 0, 0), (b, 0, 0)], c.cercle(r, cotes), bouchons=False, tour_entier=tuile)


def barre():
    """Fût moleté avec repères lisses, bagues d'arrêt, manchons rainurés, bouts creux à circlip."""
    y, morceaux, x = R_COLLERETTE, [], -0.630
    prises = [(-0.625, -0.412), (-0.404, -0.200), (-0.060, 0.060), (0.200, 0.404), (0.412, 0.625)]
    for a, b in prises:
        morceaux += [(ACIER, cylindre(x, a, R_FUT - 0.0004, 0.2)), (CHROME, cylindre(a, b, R_FUT + 0.0003, 0.024))]
        x = b
    morceaux.append((ACIER, cylindre(x, 0.630, R_FUT - 0.0004, 0.2)))
    m, rc = d.R_MANCHON, R_COLLERETTE
    profil = [(R_FUT - 0.001, 0.624), (0.0190, 0.624), (0.0205, 0.6255), (0.0205, 0.631), (rc - 0.0025, 0.631), (rc, 0.6335), (rc, X_ARRET - 0.0025), (rc - 0.0025, X_ARRET), (m, X_ARRET)]
    for k in range(5):                                             # rainures qui retiennent les disques
        g = 0.700 + 0.075 * k
        profil += [(m, g), (m - 0.0008, g + 0.0015), (m - 0.0008, g + 0.0045), (m, g + 0.006)]
    profil += [(m, X_BOUT - 0.004), (m - 0.0035, X_BOUT), (0.0170, X_BOUT), (0.0158, X_BOUT - 0.004), (0.0135, X_BOUT - 0.004), (0.0125, X_BOUT - 0.0025), (0, X_BOUT - 0.0025)]
    manchon = c.tour(profil, 28)
    axe = (0, y, 0)
    corps = [(m_, p.place(*axe)) for m_, p in morceaux]
    objet = c.objet('barre', corps, axe, angle=50)
    droit = c.objet('fourreau_d', [(ACIER, manchon.tourne('z', -G).place(*axe))], axe, objet, angle=50)
    c.jumeau(droit, 'fourreau_g', axe, math.pi, objet)
    objet['kg'], objet['longueur'] = 20.0, 2 * X_BOUT
    for s, nom in ((1, 'manchon_d'), (-1, 'manchon_g')):
        r = c.repere(nom, (s * X_ARRET, y, 0), (0, 0 if s > 0 else math.pi, 0), parent=objet)
        r['longueur'] = round(X_BOUT - X_ARRET, 3)


if __name__ == '__main__':
    for nom, construit in (('plate', disque), ('barbell', barre)):
        c.scene_vide()
        d.teintes()
        construit()
        print('EXPORT', d.exporte(nom))
