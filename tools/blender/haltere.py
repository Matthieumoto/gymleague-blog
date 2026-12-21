"""Haltère tout métal : deux têtes en acier usiné, poignée moletée chromée légèrement renflée.

Axe de la poignée : x. Origine au sol, sous le centre. Cote de référence : têtes de 110 mm (environ 10 kg).
Nœuds : `poignee`, `tete_g`, `tete_d`. Le pivot d'une tête est au centre de sa face intérieure : l'agrandir
(x = épaisseur, y et z = diamètre) la garde collée à la poignée, dont la prise ne change pas.
Les deux têtes partagent le même maillage : un seul InstancedMesh peut les porter.
"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun as c  # noqa: E402

R, L = 0.055, 0.070            # rayon et épaisseur d'une tête
PRISE, R_BOUT, R_MILIEU = 0.134, 0.0148, 0.0168


def tete():
    """Profil tourné (rayon, longueur) : face intérieure, chanfreins, fût rainuré, face extérieure en creux où le jeu grave le poids
    (ENGRAVING dans js/ui/assets-data.js : face gravée à L - 0.0021)."""
    ch = 0.0065
    profil = [
        (0.0, 0.0), (0.024, 0.0), (R - ch - 0.001, 0.0030), (R, 0.0030 + ch),
        (R, L - 0.0225), (R - 0.0020, L - 0.0202), (R, L - 0.0179),
        (R, L - ch), (R - ch, L), (0.0410, L), (0.0390, L - 0.0021), (0.0, L - 0.0021),
    ]
    return c.tour(profil, 40)


def poignee():
    """Barre moletée renflée au milieu, entre deux bagues lisses."""
    n, demi = 6, PRISE / 2 - 0.0105
    x = [-demi + 2 * demi * i / n for i in range(n + 1)]
    r = [R_BOUT + (R_MILIEU - R_BOUT) * (1 - (a / demi) ** 2) for a in x]
    fut = c.balayage([(a, 0, 0) for a in x], [c.cercle(b, 20) for b in r], bouchons=False, tour_entier=0.024, sans_v=True)
    bague = [(0.0208, -0.002), (0.0208, 0.0035), (0.0188, 0.0060), (0.0160, 0.0070), (R_BOUT + 0.0004, 0.0112), (0.0100, 0.0112), (0.0208, -0.002)]
    b = c.tour(bague, 20)
    g = b.tourne('z', -c.math.pi / 2).place(-PRISE / 2, 0, 0)
    d = b.tourne('z', c.math.pi / 2).place(PRISE / 2, 0, 0)
    return fut, g, d


def construit():
    fut, g, d = poignee()
    c.objet('poignee', [('chrome-molete', fut.place(0, R, 0)), ('acier-brosse', c.assemble(g, d).place(0, R, 0))], (0, R, 0))
    piece = tete().tourne('z', -c.math.pi / 2).place(PRISE / 2, R, 0)
    droite = c.objet('tete_d', [('acier-brosse', piece)], (PRISE / 2, R, 0), angle=30)
    c.jumeau(droite, 'tete_g', (-PRISE / 2, R, 0), c.math.pi)


if __name__ == '__main__':
    c.scene_vide()
    construit()
    print('EXPORT', c.exporte('dumbbell'))
