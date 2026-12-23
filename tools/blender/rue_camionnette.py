"""Camionnette du livreur : la fourgonnette générique de rue_voiture.py, seule dans son fichier, chargée après l'ouverture de la partie.
Même méthode et mêmes matières que la rue ; carrosserie blanche, repeinte par le jeu. Aucune marque.

Usage : Blender --background --factory-startup --python tools/blender/rue_camionnette.py -- <sortie.bin>
puis    node tools/rue-glb.mjs <sortie.bin> static/jeux/gym-tycoon/assets/livraison/camionnette.glb"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np

import rue_export as X
from rue_commun import CARROSSERIE, SOL, Maille, peint
from rue_finitions import retroviseurs
from rue_voiture import CAISSE, JOINT, NOIR, contour, plaque, voiture


def lumiere(t):
    """Éclairage d'un objet qui bouge, comme la voiture et les passants (rue.py lumiere_mobile)."""
    h = t['n'][:, 1]
    bas = np.clip(t['p'][:, 1] / .5, .35, 1)
    return X.code(np.stack(((.36 + .30 * h) * bas, np.full(len(h), .05), .13 + .15 * np.clip(h, 0, 1), np.full(len(h), .10)), 1))


def portes(m, r, v):
    """Portes avant, porte latérale coulissante et son rail, deux portes arrière, baguettes, rétroviseurs : ce qui fait lire un utilitaire."""
    for p in (68, 88, 112):
        plaque(m, r, v, 'contours', 1.6, 7.9, p - .2, p + .2, JOINT, .003, None, 5, 1)
    plaque(m, r, v, 'contours', 2.75, 2.95, 62, 118, NOIR, .008, None, 1, 6)
    plaque(m, r, v, 'contours', 6.9, 7.05, 112, 130, NOIR, .005, None, 1, 3)
    plaque(m, r, v, 'contours', 1.6, 7.9, 179.3, 179.98, JOINT, .004, None, 5, 1)
    plaque(m, r, v, 'cabine', .1, 2.6, 179.3, 179.98, JOINT, .004, None, 3, 1)
    for p in (84, 108, 174):
        plaque(m, r, v, 'contours', 5.5, 5.75, p - 1.6, p + 1.6, NOIR, .014, None, 1, 1)
    retroviseurs(m, r, contour, v, peint(0xFFFFFF, 1, CARROSSERIE))


def main():
    sortie = Path(sys.argv[sys.argv.index('--') + 1])
    m = Maille(7)
    voiture(m, SOL, 'fourgonnette', 0xFFFFFF, False)
    portes(m, SOL, CAISSE['fourgonnette'])
    t = m.tableaux()
    maille = X.compact(t, lumiere(t), np.zeros((len(t['p']), 2), np.float32))
    X.ecrit(sortie, {'camionnette': maille}, dict(plein=X.PLEIN, uvParCarreau=X.UV_PAR_CARREAU, lampes=[]))
    print(f"CAMIONNETTE {maille[0]['sommets']} sommets, {maille[0]['triangles']} triangles, {sortie.stat().st_size // 1024} Ko")


main()
