"""Mouvements des machines du lot 1 (poulie, rameur, barre de traction, banc incliné), dans leur propre fichier : animations-lot1.glb.

Le jeu ne le demande que si une de ces machines est achetée (ui/people-model.js, loadLate).

Les avatars d'origine ne sont pas nécessaires : le squelette de référence est relu dans les personnages du jeu (même repos, mêmes os).
Les animations déjà livrées sont recopiées à l'octet près ; seules celles nommées ici sont calculées, puis ajoutées ou remplacées.

  Blender --background --factory-startup --python tools/blender/gens_machines.py [-- noms…]
"""
import json
import struct
import sys
from pathlib import Path

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import gens_pose  # noqa: E402
from gens_commun import GENS, OS, PARENTS, RANG, Glb  # noqa: E402

MODELES = {'Sports_Male_04': 'homme-debardeur', 'Sports_Female_02': 'femme-debardeur'}
TYPES = {5120: 'int8', 5121: 'uint8', 5122: 'int16', 5123: 'uint16', 5125: 'uint32', 5126: 'float32'}
LARGE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def lire_glb(chemin):
    brut = Path(chemin).read_bytes(); n = struct.unpack_from('<I', brut, 12)[0]
    return json.loads(brut[20:20 + n]), brut[28 + n:]


def tableau(j, octets, i):
    """Accesseur en tableau numpy, valeurs normalisées comprises."""
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = np.dtype(TYPES[a['componentType']]); n = LARGE[a['type']]; debut = v.get('byteOffset', 0) + a.get('byteOffset', 0); pas = v.get('byteStride') or t.itemsize * n
    out = np.stack([np.frombuffer(octets, t, n, debut + k * pas) for k in range(a['count'])])
    return np.maximum(out / np.iinfo(t).max, -1) if a.get('normalized') else out


def matrice(q):
    x, y, z, w = np.asarray(q, float) / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def squelette(nom):
    """Repos des 54 os et peau de référence, relus dans un personnage du jeu."""
    j, octets = lire_glb(GENS / MODELES[nom] / 'modele.glb'); noeuds = {n['name']: n for n in j['nodes'] if n.get('name') in RANG}; r, t = np.zeros((len(OS), 3, 3)), np.zeros((len(OS), 3))
    for n in OS:
        i, p = RANG[n], PARENTS[n]; a, b = matrice(noeuds[n].get('rotation', (0, 0, 0, 1))), np.array(noeuds[n].get('translation', (0, 0, 0)), float); r[i], t[i] = (a, b) if p is None else (r[RANG[p]] @ a, r[RANG[p]] @ b + t[RANG[p]])
    corps = next(m for m in j['meshes'] if m['name'] == 'corps'); at = corps['primitives'][0]['attributes']; lire = lambda k: tableau(j, octets, at[k]); joints = [j['nodes'][k]['name'] for k in j['skins'][0]['joints']]; ranger = np.array([RANG[n] for n in joints])
    pts, qui, w = lire('POSITION').astype(float), ranger[lire('JOINTS_0').astype(int)], lire('WEIGHTS_0').astype(float); poids = np.zeros((len(pts), len(OS)))
    for k in range(4): np.add.at(poids, (np.arange(len(pts)), qui[:, k]), w[:, k])
    noeud = next((n for n in j['nodes'] if n.get('mesh') == j['meshes'].index(corps)), {}); inv = tableau(j, octets, j['skins'][0]['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1); k = joints.index('Pelvis'); monde = np.eye(4); monde[:3, :3], monde[:3, 3] = r[0], t[0]
    pts = (np.c_[pts, np.ones(len(pts))] @ (monde @ inv[k]).T)[:, :3]; assert noeud is not None
    return {'os_t': t, 'os_r': r, 'points': pts, 'poids': poids / poids.sum(1, keepdims=True)}


gens_pose.lire_avatar = squelette
from gens_animations import alleger, locales, prise, TOLERANCE, TOLERANCE_T  # noqa: E402
from gens_mouvements_lot1 import MOUVEMENTS  # noqa: E402


def recopier(g, j, octets, anim, temps):
    """Une animation livrée, mêmes octets ; les horloges communes restent partagées."""
    def acces(i):
        a = j['accessors'][i]; t = np.dtype(TYPES[a['componentType']]); n = LARGE[a['type']]; debut = j['bufferViews'][a['bufferView']].get('byteOffset', 0) + a.get('byteOffset', 0); brut = np.frombuffer(octets, t, a['count'] * n, debut).reshape(-1, n)
        return brut, a
    echant = []
    for s in anim['samplers']:
        e, _ = acces(s['input']); cle = e.astype('float32').tobytes()
        if cle not in temps: temps[cle] = g.accesseur(e, bornes=True)
        v, a = acces(s['output']); echant.append({'input': temps[cle], 'output': g.accesseur(v, a.get('normalized', False))})
    g.j['animations'].append({'name': anim['name'], 'channels': anim['channels'], 'samplers': echant})


def ajouter(g, nom, images, ips, temps):
    q, b = locales(images); a = {'name': nom, 'channels': [], 'samplers': []}

    def piste(noeud, chemin, t, acc):
        t = t.astype('float32'); cle = t.tobytes()
        if cle not in temps: temps[cle] = g.accesseur(t[:, None], bornes=True)
        a['samplers'].append({'input': temps[cle], 'output': acc}); a['channels'].append({'sampler': len(a['samplers']) - 1, 'target': {'node': noeud, 'path': chemin}})
    for i, n in enumerate(OS):
        if n in ('LEye', 'REye'): continue
        k = alleger(q[:, i], TOLERANCE * (0.6 if n in ('Pelvis', 'Spine', 'Spine1', 'Spine2', 'LThigh', 'RThigh', 'LCalf', 'RCalf') else 1.6 if 'Finger' in n else 1), True); piste(i, 'rotation', np.array(k) / ips, g.accesseur(np.round(q[k, i] * 32767).astype('int16'), True))
    k = alleger(b, TOLERANCE_T, False); k = k if len(k) > 1 else [0, len(b) - 1]; piste(0, 'translation', np.array(k) / ips, g.accesseur(b[k].astype('float32'))); g.j['animations'].append(a)


if __name__ == '__main__':
    noms = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else list(MOUVEMENTS)
    SORTIE, INFOS = GENS / 'animations-lot1.glb', GENS / 'mouvements-lot1.json'; commun, _ = lire_glb(GENS / 'animations.glb'); prises = json.loads((GENS / 'mouvements.json').read_text())['prises']
    j, octets = lire_glb(SORTIE) if SORTIE.exists() else ({'animations': []}, b''); infos = json.loads(INFOS.read_text()) if INFOS.exists() else {'mouvements': {}}; g = Glb(); g.j.update({k: commun[k] for k in ('asset', 'extensionsUsed', 'nodes', 'scenes')}); g.j['animations'] = []; temps = {}
    for a in j['animations']:
        if a['name'].rsplit('.', 1)[0] not in noms: recopier(g, j, octets, a, temps)
    for sexe in 'hf':
        s = gens_pose.Sujet(sexe); assert prise(s) == prises[sexe] or max(abs(np.array(prise(s)[c][k]) - prises[sexe][c][k]).max() for c in 'LR' for k in ('centre', 'tour')) < 2e-3, 'squelette de référence différent'
        for nom in noms:
            m = MOUVEMENTS[nom](s); ajouter(g, f'{nom}.{sexe}', m['images'], m['ips'], temps); d = {'duree': round((len(m['images']) - 1) / m['ips'], 4), 'boucle': m['boucle'], **{k: m[k] for k in ('place', 'pieces') if m.get(k)}}; infos['mouvements'].setdefault(nom, {})[sexe] = d; print(f'@@ {nom}.{sexe} écart {m.get("manque", 0) * 1000:.1f} mm')
    g.serrer(); poids = g.ecrire(SORTIE); INFOS.write_text(json.dumps(infos, ensure_ascii=False, separators=(',', ':'))); print(f'@@ {len(g.j["animations"])} animations, {poids // 1024} Ko')
