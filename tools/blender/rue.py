"""Construit la rue vue par la vitrine : géométrie, lumière précalculée, fichiers du jeu.

  Blender --background --factory-startup --python rue.py -- <decoupes.png> <dossier de travail> [échantillons]
Sorties : <travail>/lumiere.png (quatre cartes grises : ciel et soleil en haut, lampes et vitrines en bas) et assets/rue/rue.bin.
Étapes d'avant : rue_planches.py (menuiseries, découpes) puis tools/textures/rue_matieres.py. Étapes d'après : tools/textures/rue_images.py,
tools/rue-glb.mjs puis tools/rue-sans-arbres.mjs (les arbres du jeu sont dessinés par js/ui/street-trees.js)."""
import sys
from pathlib import Path

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import rue_export as X  # noqa: E402
from rue_cuisson import COTE, cuisson  # noqa: E402
from rue_mobilier import verres  # noqa: E402
from rue_salete import salete  # noqa: E402
from rue_scene import construire  # noqa: E402

RACINE = Path(__file__).resolve().parents[2]
SORTIE = RACINE / 'static/jeux/gym-tycoon/assets/rue'


def lumiere_feuilles(d, t):
    """Feuillage : lumière calculée d'après la place du rameau dans la couronne et la distance aux lampes et à la salle."""
    out = np.zeros((len(t['p']), 4))
    lampes = [np.array(p) for p, force in verres() if force == 1]
    for i, f in enumerate(t['faces']):
        q = list(f)
        p = t['p'][q]
        if i in d.lumieres:
            centre, rayon, ombre = d.lumieres[i]
            h = np.clip((p[:, 1] - centre[1]) / rayon[1], -1, 1)
            out[q, 0] = ombre * (.62 + .30 * h)
            out[q, 1] = .10 * ombre + .55 * ombre * np.clip(h - .35, 0, 1) * np.clip(-(p[:, 0] - centre[0]) / rayon[0] + .5, 0, 1)
        else:
            out[q, 0], out[q, 1] = .55, .40 if p[:, 1].mean() > 2.6 else .04
        for l in lampes:
            v = l - p
            r2 = np.maximum((v * v).sum(1), .5)
            out[q, 2] += 1.5 * np.clip(.35 + .65 * v[:, 1] / np.sqrt(r2), .06, 1) / r2
        salle = np.maximum(-p[:, 2], .6)
        out[q, 3] = .55 * np.exp(-(p[:, 0] / 5.5) ** 2) / (1 + .28 * salle ** 1.6) * np.clip(1.3 - p[:, 1] * .16, .1, 1)
    return X.code(out)


def lumiere_mobile(t):
    """Voiture et passants : ciel par l'orientation, un peu de tout le reste ; le jeu module selon leur place."""
    h = t['n'][:, 1]
    bas = np.clip(t['p'][:, 1] / .5, .35, 1)
    return X.code(np.stack(((.36 + .30 * h) * bas, np.full(len(h), .05), .13 + .15 * np.clip(h, 0, 1), np.full(len(h), .10)), 1))


def quatre(carte):
    """Carte COTE x COTE x 4 -> image grise 2 COTE x 2 COTE : ciel, soleil / lampes, vitrines (lues du haut)."""
    c = X.code(carte)[::-1]
    return np.concatenate((np.concatenate((c[..., 0], c[..., 1]), 1), np.concatenate((c[..., 2], c[..., 3]), 1)), 0)


def ecrit_gris(chemin, a):
    h, l = a.shape
    with open(chemin, 'wb') as f:
        f.write(b'P5\n%d %d\n255\n' % (l, h) + a.tobytes())


def main():
    decoupes, travail = sys.argv[sys.argv.index('--') + 1:][:2]
    echantillons = int(sys.argv[sys.argv.index('--') + 3]) if len(sys.argv) > sys.argv.index('--') + 3 else 192
    q = construire()
    carte, coins, t, uv1, details = cuisson(q['fixe'], q['decoupes'], decoupes, echantillons)
    carte *= salete(q['fixe'].panneaux, COTE)[..., None]
    lum = X.moyenne_lisse(t, details, coins)
    lum[uv1[:, 0] >= 0] = X.PLEIN
    ecrit_gris(Path(travail) / 'lumiere.pgm', quatre(carte))
    np.save(Path(travail) / 'carte.npy', carte)
    td, tv, tp = q['decoupes'].tableaux(), q['voiture'].tableaux(), q['passant'].tableaux()
    vide = lambda x: np.full((len(x['p']), 2), -1.0)
    SORTIE.mkdir(parents=True, exist_ok=True)
    maillages = {'fixe': X.compact(t, X.code(lum), uv1), 'decoupes': X.compact(td, lumiere_feuilles(q['decoupes'], td), vide(td)),
                 'voiture': X.compact(tv, lumiere_mobile(tv), vide(tv)), 'passant': X.compact(tp, lumiere_mobile(tp), vide(tp), np.array(q['passant'].membre)[:, None])}
    brut = X.ecrit(SORTIE / 'rue.bin', maillages, dict(plein=X.PLEIN, uvParCarreau=X.UV_PAR_CARREAU, lampes=[[round(float(x), 3) for x in np.array(p) * X.VERS_JEU] for p, _ in verres()], cote=COTE))
    for n, (e, _) in maillages.items():
        print(f"{n:9s} {e['sommets']} sommets, {e['triangles']} triangles")
    print(f"rue.bin : {brut // 1024} Ko, {(SORTIE / 'rue.bin').stat().st_size // 1024} Ko compressés")


main()
