"""Personnages de Gym Tycoon : lecture des avatars Microsoft Rocketbox (licence MIT) et écriture des .glb.

Sources : dossier donné par GENS_SOURCES (avatars dans <nom>/, animations dans animations/), jamais dans le dépôt ; les
remplir avec gens_telecharger.py. Résultats intermédiaires : GENS_CACHE, ou un dossier temporaire.
Repère de sortie : celui du jeu (Three.js) : x droite, y haut, avant du personnage vers -z, mètres, pieds à y = 0.
Squelette : 54 os des avatars d'origine, sans le préfixe « Bip01 ». Les os du visage sont fondus dans la tête (sauf les
yeux) ; les cuisses sont attachées au bassin et les clavicules au haut du dos (positions constantes, vérifié).
"""
import json
import os
import struct
import tempfile
from pathlib import Path

import bpy
import numpy as np

RACINE = Path(__file__).resolve().parents[2]
GENS = RACINE / 'static/jeux/gym-tycoon/assets/people'
SOURCES = Path(os.environ.get('GENS_SOURCES', 'GENS_SOURCES-non-renseigne'))
CACHE = Path(os.environ.get('GENS_CACHE', Path(tempfile.gettempdir()) / 'gym-tycoon-gens'))

# Blender (z haut, personnage vers -y) -> Three (y haut, personnage vers -z).
VERS_THREE = np.array([[-1, 0, 0], [0, 0, 1], [0, 1, 0]], dtype=float)

DOIGTS = [f'Finger{d}{p}' for d in range(5) for p in ('', '1', '2')]
PARENTS = {'Pelvis': None, 'Spine': 'Pelvis', 'Spine1': 'Spine', 'Spine2': 'Spine1', 'Neck': 'Spine2', 'Head': 'Neck',
           'LEye': 'Head', 'REye': 'Head'}
for _c in 'LR':
    PARENTS.update({f'{_c}Clavicle': 'Spine2', f'{_c}UpperArm': f'{_c}Clavicle', f'{_c}Forearm': f'{_c}UpperArm', f'{_c}Hand': f'{_c}Forearm'})
    for _d in DOIGTS:
        PARENTS[f'{_c}{_d}'] = f'{_c}Hand' if len(_d) == 7 else f'{_c}{_d[:7]}' + ('1' if _d[7] == '2' else '')
    PARENTS.update({f'{_c}Thigh': 'Pelvis', f'{_c}Calf': f'{_c}Thigh', f'{_c}Foot': f'{_c}Calf', f'{_c}Toe0': f'{_c}Foot'})
OS = list(PARENTS)
RANG = {n: i for i, n in enumerate(OS)}

# Formes du visage gardées, avec leur dosage : paupières fermées, sourire franc (la bouche s'élargit, les joues montent, les yeux se
# plissent un peu). Le milieu des sourcils ne monte pas : il donnait un air inquiet.
FORMES = {'clin': {'AK_09_EyeBlinkLeft': 1.0, 'AK_10_EyeBlinkRight': 1.0}, 'sourire': {'AK_44_MouthSmileLeft': 1.0, 'AK_45_MouthSmileRight': 1.0, 'AK_46_MouthStretchLeft': 0.35, 'AK_47_MouthStretchRight': 0.35, 'AK_28_MouthDimpleLeft': 0.4, 'AK_29_MouthDimpleRight': 0.4,
                      'AK_07_CheekSquintLeft': 0.5, 'AK_08_CheekSquintRight': 0.5, 'AK_19_EyeSquintLeft': 0.22, 'AK_20_EyeSquintRight': 0.22, 'AK_04_BrowOuterUpLeft': 0.15, 'AK_05_BrowOuterUpRight': 0.15}}


def nom_court(nom):
    """« Bip01 L Finger01 » -> « LFinger01 »."""
    return nom.replace('Bip01 ', '').replace(' ', '')


def matrice3(m):
    return VERS_THREE @ np.array(m)[:3, :3]


def orthonorme(r):
    """Rotation la plus proche d'une matrice 3x3 (retire l'échelle 0,01 des fichiers source)."""
    u, _, v = np.linalg.svd(r)
    return u @ v


def ouvrir(chemin):
    if not Path(chemin).is_file():
        raise FileNotFoundError(f'{chemin} : renseigner GENS_SOURCES et lancer gens_telecharger.py')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=str(chemin))
    return next(o for o in bpy.data.objects if o.type == 'ARMATURE')


def _ancetre_garde(os_source):
    b = os_source
    while b is not None and nom_court(b.name) not in RANG:
        b = b.parent
    return RANG[nom_court(b.name)] if b else 0


def garder(fichier, donnees):
    """Écrit un cache en une fois : plusieurs Blender peuvent tourner ensemble."""
    CACHE.mkdir(parents=True, exist_ok=True); provisoire = fichier.with_name(f'{os.getpid()}-{fichier.name}'); np.savez_compressed(provisoire, **donnees); os.replace(provisoire, fichier)
    return donnees


def lire_avatar(nom):
    """Avatar source en tableaux numpy (repère Three). Résultat gardé en cache."""
    fichier = CACHE / f'avatar-3-{nom}.npz'
    if fichier.exists():
        with np.load(fichier, allow_pickle=False) as d:
            return {k: d[k] for k in d.files}
    arm = ouvrir(SOURCES / nom / f'{nom}_facial.fbx')
    obj = next(o for o in bpy.data.objects if o.type == 'MESH')
    me = obj.data; me.calc_loop_triangles()
    monde = np.array(obj.matrix_world)
    pose = lambda co: (np.array(co) @ monde[:3, :3].T + monde[:3, 3]) @ VERS_THREE.T
    points = pose([v.co for v in me.vertices])
    normales = np.array([n.vector for n in me.corner_normals]) @ monde[:3, :3].T @ VERS_THREE.T
    normales /= np.linalg.norm(normales, axis=1, keepdims=True)
    uv = np.array([(u.uv[0], 1 - u.uv[1]) for u in me.uv_layers[0].data])
    tri = np.array([t.loops for t in me.loop_triangles]); mat = np.array([t.material_index for t in me.loop_triangles])
    coins = np.array([l.vertex_index for l in me.loops])
    noms = ['tete' if 'head' in m.name else 'cheveux' if 'opacity' in m.name else 'corps' for m in me.materials]
    vers = {}
    for g in obj.vertex_groups:
        b = arm.data.bones.get(g.name)
        vers[g.index] = _ancetre_garde(b) if b else 0
    poids = np.zeros((len(points), len(OS)))
    for i, v in enumerate(me.vertices):
        for g in v.groups:
            poids[i, vers[g.group]] += g.weight
    poids /= np.maximum(poids.sum(1, keepdims=True), 1e-9)
    base = pose([k.co for k in me.shape_keys.key_blocks['Basis'].data]); formes = {}
    for forme, doses in FORMES.items():
        formes[f'forme_{forme}'] = sum(d * (pose([k.co for k in me.shape_keys.key_blocks[c].data]) - base) for c, d in doses.items())
    am = np.array(arm.matrix_world); rep_r = np.zeros((len(OS), 3, 3)); rep_t = np.zeros((len(OS), 3))
    for b in arm.data.bones:
        n = nom_court(b.name)
        if n in RANG:
            m = am @ np.array(b.matrix_local); rep_r[RANG[n]] = orthonorme(matrice3(m)); rep_t[RANG[n]] = VERS_THREE @ m[:3, 3]
    prefixe = me.materials[0].name.split('_')[0]
    donnees = dict(points=points, normales=normales, uv=uv, tri=tri, mat=mat, coins=coins, noms=np.array(noms), poids=poids, os_r=rep_r, os_t=rep_t, prefixe=np.array(prefixe), **formes)
    return garder(fichier, donnees)


def lire_clip(nom):
    """Animation source : rotations monde de chaque os par image, positions monde du bassin, images par seconde."""
    fichier = CACHE / f'clip-{nom}.npz'
    if fichier.exists():
        with np.load(fichier, allow_pickle=False) as d:
            return {k: d[k] for k in d.files}
    arm = ouvrir(SOURCES / 'animations' / f'{nom}.max.fbx'); scene = bpy.context.scene
    debut, fin = (int(round(x)) for x in arm.animation_data.action.frame_range); r = []; t = []
    for image in range(debut, fin + 1):
        scene.frame_set(image); am = np.array(arm.matrix_world); im_r = np.zeros((len(OS), 3, 3)); im_t = np.zeros((len(OS), 3))
        for pb in arm.pose.bones:
            n = nom_court(pb.name)
            if n in RANG:
                m = am @ np.array(pb.matrix); im_r[RANG[n]] = orthonorme(matrice3(m)); im_t[RANG[n]] = VERS_THREE @ m[:3, 3]
        r.append(im_r); t.append(im_t)
    donnees = dict(r=np.array(r), t=np.array(t), ips=np.array(30.0))
    return garder(fichier, donnees)


# --- quaternions (x, y, z, w) ---------------------------------------------------------------------------------------
def quat(m):
    """Matrices de rotation (…, 3, 3) -> quaternions (…, 4), convention glTF."""
    m = np.asarray(m); s = m.shape[:-2]; m = m.reshape(-1, 3, 3); q = np.zeros((len(m), 4))
    for i, a in enumerate(m):
        t = np.trace(a)
        if t > 0:
            k = np.sqrt(t + 1) * 2; q[i] = [(a[2, 1] - a[1, 2]) / k, (a[0, 2] - a[2, 0]) / k, (a[1, 0] - a[0, 1]) / k, k / 4]
        else:
            j = int(np.argmax(np.diag(a))); u, v = (j + 1) % 3, (j + 2) % 3
            k = np.sqrt(max(1e-12, 1 + a[j, j] - a[u, u] - a[v, v])) * 2
            q[i, j] = k / 4; q[i, u] = (a[u, j] + a[j, u]) / k; q[i, v] = (a[v, j] + a[j, v]) / k; q[i, 3] = (a[v, u] - a[u, v]) / k
    q /= np.linalg.norm(q, axis=1, keepdims=True)
    return q.reshape(*s, 4)


def rotation(axe, angle):
    """Matrice 3x3 : rotation d'un angle (radians) autour d'un axe."""
    a = np.asarray(axe, float); n = np.linalg.norm(a)
    if n < 1e-12:
        return np.eye(3)
    x, y, z = a / n; c, s = np.cos(angle), np.sin(angle); k = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + s * k + (1 - c) * k @ k


# --- écriture d'un .glb ----------------------------------------------------------------------------------------------
TYPES = {np.dtype('float32'): 5126, np.dtype('uint32'): 5125, np.dtype('uint16'): 5123, np.dtype('int16'): 5122, np.dtype('uint8'): 5121, np.dtype('int8'): 5120}
FORMES_GLTF = {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4'}


class Glb:
    """Écrivain glTF binaire minimal : accesseurs alignés sur 4 octets, un seul tampon."""

    def __init__(self):
        self.j = {'asset': {'version': '2.0', 'generator': 'gym-tycoon gens'}, 'buffers': [{}], 'bufferViews': [], 'accessors': []}; self.octets = bytearray()

    def vue(self, donnees, cible=None, pas=None):
        while len(self.octets) % 4:
            self.octets.append(0)
        v = {'buffer': 0, 'byteOffset': len(self.octets), 'byteLength': len(donnees)}
        if cible: v['target'] = cible
        if pas: v['byteStride'] = pas
        self.octets += donnees; self.j['bufferViews'].append(v)
        return len(self.j['bufferViews']) - 1

    def accesseur(self, tableau, normalise=False, cible=None, bornes=False):
        a = np.ascontiguousarray(tableau); a = a.reshape(len(a), -1); n = a.shape[1]; taille = n * a.dtype.itemsize; pas = None; brut = a.tobytes()
        if taille % 4 and cible == 34962:   # attributs de sommet : chaque élément tient sur un multiple de 4 octets
            large = (taille + 3) // 4 * 4; plein = np.zeros((len(a), large), 'uint8'); plein[:, :taille] = np.frombuffer(brut, 'uint8').reshape(len(a), taille); brut = plein.tobytes(); pas = large
        acc = {'bufferView': self.vue(brut, cible, pas), 'componentType': TYPES[a.dtype], 'count': len(a), 'type': FORMES_GLTF[n]}
        if normalise: acc['normalized'] = True
        if bornes: acc['min'] = [float(x) for x in a.min(0)]; acc['max'] = [float(x) for x in a.max(0)]
        self.j['accessors'].append(acc)
        return len(self.j['accessors']) - 1

    def serrer(self):
        """Une seule tranche d'octets pour tous les accesseurs (aucun n'est entrelacé) : mêmes données, trois fois moins d'en-tête."""
        if any('byteStride' in v or 'target' in v for v in self.j['bufferViews']):
            raise ValueError('réservé aux animations : un maillage garde ses tranches')
        for a in self.j['accessors']:
            debut = self.j['bufferViews'][a['bufferView']]['byteOffset'] + a.get('byteOffset', 0); a['bufferView'] = 0; a.pop('byteOffset', None)
            if debut: a['byteOffset'] = debut
        for anim in self.j.get('animations', []):
            for s in anim['samplers']:
                if s.get('interpolation') == 'LINEAR': del s['interpolation']   # valeur par défaut du format
        self.j['bufferViews'] = [{'buffer': 0, 'byteOffset': 0, 'byteLength': len(self.octets)}]

    def ecrire(self, chemin):
        while len(self.octets) % 4:
            self.octets.append(0)
        self.j['buffers'][0]['byteLength'] = len(self.octets); texte = json.dumps(self.j, separators=(',', ':'), ensure_ascii=False).encode()
        texte += b' ' * (-len(texte) % 4); total = 12 + 8 + len(texte) + 8 + len(self.octets)
        chemin = Path(chemin); chemin.parent.mkdir(parents=True, exist_ok=True)
        chemin.write_bytes(struct.pack('<4sII', b'glTF', 2, total) + struct.pack('<I4s', len(texte), b'JSON') + texte + struct.pack('<I4s', len(self.octets), b'BIN\0') + bytes(self.octets))
        return total
