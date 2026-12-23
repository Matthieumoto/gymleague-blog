"""Animations communes : calcule chaque mouvement pour les deux squelettes, allège les courbes, écrit animations.glb et
mouvements.json (durées, vitesses, place sur la machine, course des pièces mobiles, prise des mains).

  GENS_SOURCES=<dossier des avatars> Blender --background --factory-startup --python tools/blender/gens_animations.py -- [noms…]
"""
import json
import sys
from pathlib import Path

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from gens_commun import CACHE, GENS, OS, PARENTS, RANG, Glb, quat  # noqa: E402
from gens_mouvements import MOUVEMENTS  # noqa: E402
from gens_pose import BARRE, Sujet  # noqa: E402

TOLERANCE = np.radians(0.35)       # écart d'angle accepté en retirant une image clé
TOLERANCE_T = 0.0008               # m, pour le bassin


def locales(images):
    """Rotations locales (images, os, 4) et positions du bassin."""
    q = []
    for p in images:
        r, _ = p.monde(); q.append([quat(r[i] if PARENTS[n] is None else r[RANG[PARENTS[n]]].T @ r[i]) for i, n in enumerate(OS)])
    q = np.array(q)
    for i in range(1, len(q)):     # même signe d'une image à l'autre : interpolation par le plus court chemin
        s = np.sign((q[i] * q[i - 1]).sum(1)); s[s == 0] = 1; q[i] *= s[:, None]
    return q, np.array([p.bassin for p in images])


def alleger(v, tol, angle):
    """Indices des images clés à garder : coupe récursive là où l'interpolation s'écarte de plus de `tol`."""
    n = len(v)
    if np.abs(v - v[0]).max() < 1e-5: return [0]
    garde = {0, n - 1}; pile = [(0, n - 1)]
    while pile:
        a, b = pile.pop()
        if b - a < 2: continue
        k = (np.arange(a + 1, b) - a)[:, None] / (b - a); m = v[a] * (1 - k) + v[b] * k
        if angle: m /= np.linalg.norm(m, axis=1, keepdims=True); e = 2 * np.arccos(np.clip(np.abs((m * v[a + 1:b]).sum(1)), 0, 1))
        else: e = np.linalg.norm(m - v[a + 1:b], axis=1)
        i = int(np.argmax(e))
        if e[i] > tol: garde.add(a + 1 + i); pile += [(a, a + 1 + i), (a + 1 + i, b)]
    return sorted(garde)


def ecrire(clips, chemin):
    g = Glb(); g.j['extensionsUsed'] = ['KHR_mesh_quantization']; g.j['nodes'] = [{'name': n} for n in OS]; g.j['animations'] = []; g.j['scenes'] = [{'nodes': [0]}]; temps = {}
    for i, n in enumerate(OS):
        e = [RANG[k] for k, p in PARENTS.items() if p == n]
        if e: g.j['nodes'][i]['children'] = e
    g.j['asset']['copyright'] = 'Microsoft Rocketbox, licence MIT ; mouvements ajoutés par Gym League'

    def horloge(t):
        cle = t.tobytes()
        if cle not in temps: temps[cle] = g.accesseur(t[:, None], bornes=True)
        return temps[cle]
    for nom, (q, b, ips) in clips.items():
        a = {'name': nom, 'channels': [], 'samplers': []}

        def piste(noeud, chemin_, t, acc):
            a['samplers'].append({'input': horloge(t), 'output': acc, 'interpolation': 'LINEAR'}); a['channels'].append({'sampler': len(a['samplers']) - 1, 'target': {'node': noeud, 'path': chemin_}})
        fin = (len(q) - 1) / ips
        for i, n in enumerate(OS):
            if n in ('LEye', 'REye'): continue   # le regard est réglé dans le jeu
            k = alleger(q[:, i], TOLERANCE * (0.6 if n in ('Pelvis', 'Spine', 'Spine1', 'Spine2', 'LThigh', 'RThigh', 'LCalf', 'RCalf') else 1.6 if 'Finger' in n else 1), True); t = np.array(k) / ips; piste(i, 'rotation', t.astype('float32'), g.accesseur(np.round(q[k, i] * 32767).astype('int16'), True))
        k = alleger(b, TOLERANCE_T, False); k = k if len(k) > 1 else [0, len(b) - 1]; piste(0, 'translation', (np.array(k) / ips).astype('float32'), g.accesseur(b[k].astype('float32'))); assert abs(k[-1] / ips - fin) < 1e-6
        g.j['animations'].append(a)
    g.serrer(); return g.ecrire(chemin)


def prise(s):
    """Centre et axes d'une barre tenue, dans le repère de l'os de la main : x le long de la barre, y du côté du poignet (une charge
    qui pend est donc vers -y)."""
    out = {}
    for c in 'LR':
        r = s.mains[c]['repere']; R = s.R[RANG[f'{c}Hand']]; centre = R.T @ (r[:, 1] * BARRE[0] + r[:, 2] * BARRE[1]); axes = R.T @ np.stack([r[:, 0], -r[:, 1], np.cross(r[:, 0], -r[:, 1])], 1); out[c] = {'centre': [round(float(x), 4) for x in centre], 'tour': [round(float(x), 5) for x in quat(axes)]}
    return out


def glisse(images, ips, vitesse):
    """Plus grande vitesse d'un pied posé (m/s) une fois l'avance rendue : 0 = aucun glissement."""
    pire = 0
    for c in 'LR':
        p = np.array([im.pos(f'{c}Toe0') for im in images]); p[:, 2] -= np.arange(len(p)) / ips * vitesse; bas = p[:, 1] < p[:, 1].min() + 0.012; d = np.linalg.norm(np.diff(p[:, [0, 2]], axis=0), axis=1) * ips; ok = bas[1:] & bas[:-1]
        if ok.any(): pire = max(pire, float(np.median(d[ok])))
    return pire


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; noms = args or list(MOUVEMENTS); clips, infos = {}, {}
    for sexe in 'hf':
        s = Sujet(sexe); infos.setdefault('prises', {})[sexe] = prise(s)
        for nom in noms:
            m = MOUVEMENTS[nom](s); q, b = locales(m['images']); clips[f'{nom}.{sexe}'] = (q, b, m['ips']); d = {'duree': round((len(q) - 1) / m['ips'], 4), 'boucle': m['boucle']}
            for k in ('place', 'pieces'):
                if m.get(k): d[k] = m[k]
            if m.get('vitesse'): d['vitesse'] = round(m['vitesse'], 3); print(f'@@ {nom}.{sexe} vitesse {m["vitesse"]:.2f} m/s, glissement {glisse(m["images"], m["ips"], m["vitesse"]):.3f} m/s')
            infos.setdefault('mouvements', {}).setdefault(nom, {})[sexe] = d
    dossier = GENS if not args else CACHE / 'essai-anim'; poids = ecrire(clips, dossier / 'animations.glb'); (dossier / 'mouvements.json').write_text(json.dumps(infos, ensure_ascii=False, separators=(',', ':')))
    print(f'@@ {len(clips)} animations, {poids // 1024} Ko dans {dossier}')
