"""Bibliothèque commune des modèles 3D de Gym Tycoon (Blender 5.3, sans interface) : matières, objets, UV, export glb.

Les formes (tubes, coussins, disques, boulons…) sont dans formes.py et réexportées ici.
Repère de travail : celui de Three.js (y vertical, avant vers -z, mètres), converti une seule fois dans `objet`.

UV0 : échelle réelle. Une unité d'UV = un carreau de la matière.
UV1 : les mêmes îlots, rangés sans chevauchement dans le carré 0-1 pour tout le modèle (saleté, occlusion).
Matières : nommées d'après les dossiers de assets/textures. « metal-peint.bleu » = dossier « metal-peint », variante
« bleu » ; la teinte est la couleur de base du matériau. Aucune image dans le .glb.

Construire un modèle : Blender --background --factory-startup --python <script>.py
  haltere.py -> dumbbell.glb, kettlebell.py -> kettlebell.glb, banc.py -> bench.glb, ratelier.py -> dumbbell_rack.glb
Puis contrôler : node tools/assets-check.mjs. Rendu de contrôle : rendu.py.
"""
import json
import math
import struct
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Euler, Matrix

sys.path.insert(0, str(Path(__file__).resolve().parent))
from formes import *  # noqa: E402,F401,F403
from formes import assemble  # noqa: E402

RACINE = Path(__file__).resolve().parents[2]
ASSETS = RACINE / 'static/jeux/gym-tycoon/assets'
MODELES = ASSETS / 'models'

# Mètres couverts par un carreau de texture, puis valeurs moyennes sans texture : rugosité, métal, couleur.
MATIERES = {
    'acier-brosse': (0.20, 0.37, 1.0, 0xB9BCC0), 'chrome-molete': (0.024, 0.30, 0.9, 0xC9CCD0),
    'metal-peint': (0.08, 0.31, 0.0, 0xFFFFFF), 'fonte': (0.15, 0.43, 0.38, 0xFFFFFF),
    'metal-use': (0.60, 0.50, 0.77, 0xFFFFFF), 'cuir-noir': (0.30, 0.42, 0.0, 0xFFFFFF),
    'cuir-use': (0.50, 0.61, 0.0, 0xFFFFFF), 'mousse-grip': (0.25, 0.88, 0.0, 0xFFFFFF),
    'caoutchouc': (1.00, 0.80, 0.0, 0xFFFFFF),
}
VERS_BLENDER = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], dtype=float)
MARGE_UV1 = 0.0025       # marge autour de chaque îlot, en part du carré
LONG_UV1 = 1.25          # un îlot plus long (tour de coussin, jante) est coupé en tronçons, en mètres


def base(matiere):
    """Dossier de textures d'une matière : « metal-peint.bleu » donne « metal-peint »."""
    return matiere.split('.')[0]


def carreau(matiere):
    return MATIERES[base(matiere)][0]


def scene_vide():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _lineaire(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def matiere(nom, teinte=None):
    """Matériau Blender nommé d'après son dossier de textures. `teinte` : 0xRRGGBB, multipliée par la texture."""
    if nom in bpy.data.materials:
        return bpy.data.materials[nom]
    _, rugosite, metal, blanc = MATIERES[base(nom)]
    hexa = 0xFFFFFF if teinte is None and base(nom) != 'metal-peint' else (blanc if teinte is None else teinte)
    m = bpy.data.materials.new(nom)
    m.use_backface_culling = True
    noeud = m.node_tree.nodes.get('Principled BSDF')
    rgb = [_lineaire((hexa >> d & 255) / 255) for d in (16, 8, 0)]
    noeud.inputs['Base Color'].default_value = (*rgb, 1)
    noeud.inputs['Roughness'].default_value = rugosite
    noeud.inputs['Metallic'].default_value = metal
    return m


# --- Objets -------------------------------------------------------------------------------------------------------

def objet(nom, morceaux, origine=(0, 0, 0), parent=None, angle=40, pondere=True):
    """Crée un objet à partir de couples (matière, pièce). `origine` : pivot, dans le repère de la machine.
    `angle` : au-delà, l'arête reste vive. `pondere` : normales pondérées par l'aire (métal), sinon lissage simple."""
    noms = list(dict.fromkeys(m for m, _ in morceaux))
    tout = assemble(*[p for _, p in morceaux])
    rang = [noms.index(m) for m, p in morceaux for _ in p.f]
    me = bpy.data.meshes.new(nom)
    me.from_pydata((tout.v - np.array(origine)) @ VERS_BLENDER.T, [], tout.f)
    for m in noms:
        me.materials.append(matiere(m))
    me.polygons.foreach_set('material_index', rang)
    me.polygons.foreach_set('use_smooth', [True] * len(tout.f))
    metres = me.uv_layers.new(name='UV0')
    metres.data.foreach_set('uv', np.concatenate(tout.uv).ravel())
    me.uv_layers.new(name='UV1')
    me.attributes.new('ilot', 'INT', 'FACE').data.foreach_set('value', tout.ilot)
    if me.validate():
        raise ValueError(f'{nom} : maillage invalide')
    me.set_sharp_from_angle(angle=math.radians(angle))
    o = bpy.data.objects.new(nom, me)
    bpy.context.scene.collection.objects.link(o)
    _pose(o, origine, parent)
    if pondere:
        _pondere(me, math.radians(angle))
    return o


def _pondere(me, angle):
    """Normales pondérées par l'aire des plans entiers : une grande face reste parfaitement plate jusqu'à son biseau, même
    découpée en triangles fins (le modificateur de Blender pèse chaque triangle seul et fait pencher les normales près des trous)."""
    n = len(me.polygons)
    normales, aires = np.zeros(n * 3), np.zeros(n)
    me.polygons.foreach_get('normal', normales)
    me.polygons.foreach_get('area', aires)
    normales = normales.reshape(-1, 3)
    def groupes(liens):
        """Numéro de groupe de chaque élément relié par une liste de paires."""
        chef = {}

        def racine(i):
            chef.setdefault(i, i)
            while chef[i] != i:
                chef[i] = chef[chef[i]]
                i = chef[i]
            return i

        for i, j in liens:
            chef[racine(i)] = racine(j)
        return racine

    bords = {}
    for f in me.polygons:
        for cle in f.edge_keys:
            bords.setdefault(cle, []).append(f.index)
    paires = [(cle, f[0], f[1]) for cle, f in bords.items() if len(f) == 2]
    plan_de = groupes((f, g) for _, f, g in paires if normales[f] @ normales[g] > 0.99999)
    region = np.array([plan_de(i) for i in range(n)])
    plan = np.bincount(region, aires, n)[region]
    # Éventail d'un sommet : les faces reliées par des arêtes douces, comme le fait Blender.
    limite = math.cos(angle)
    eventail = groupes(((f, v), (g, v)) for cle, f, g in paires if normales[f] @ normales[g] >= limite for v in cle)
    membres = {}
    for f in me.polygons:
        for v in f.vertices:
            membres.setdefault(eventail((f.index, v)), []).append(f.index)
    somme = {}
    for cle, faces in membres.items():
        uniques = {region[k]: k for k in faces}                     # chaque plan compte une fois, de toute son aire
        s = sum(normales[k] * plan[k] for k in uniques.values())
        somme[cle] = s / np.linalg.norm(s)
    coins = [somme[eventail((f.index, v))] for f in me.polygons for v in f.vertices]
    me.normals_split_custom_set(coins)


def jumeau(modele, nom, origine, tour_y=0.0, parent=None):
    """Deuxième exemplaire d'une pièce : même maillage dans le .glb (poids et mémoire partagés)."""
    o = bpy.data.objects.new(nom, modele.data)
    bpy.context.scene.collection.objects.link(o)
    _pose(o, origine, parent)
    o.rotation_euler = (0, 0, tour_y)
    return o


def _pose(o, origine, parent):
    p = np.array(origine, dtype=float)
    if parent is not None:
        o.parent = parent
        p = p - np.array(parent['origine'])
    o['origine'] = [float(a) for a in origine]
    o.location = VERS_BLENDER @ p


def repere(nom, position, rotation=(0, 0, 0), parent=None):
    """Nœud vide (emplacement). `rotation` : angles x, y, z en radians, ordre XYZ, dans le repère de Three.js."""
    o = bpy.data.objects.new(nom, None)
    o.empty_display_size = 0.05
    bpy.context.scene.collection.objects.link(o)
    _pose(o, position, parent)
    c = Matrix(VERS_BLENDER.tolist())
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = (c @ Euler(rotation, 'ZYX').to_matrix() @ c.transposed()).to_quaternion()
    return o


# --- UV1 : rangement des îlots ------------------------------------------------------------------------------------

def _range(rects, largeur, marge):
    """Rangement par étagères de rectangles (l, h) déjà triés par hauteur. Renvoie positions et hauteur totale."""
    x = y = etage = 0.0
    pos = []
    for l, h in rects:
        if x + l + marge > largeur and x > 0:
            x, y, etage = 0.0, y + etage + marge, 0.0
        pos.append((x, y))
        x += l + marge
        etage = max(etage, h)
    return pos, y + etage


def _lit_uv(me):
    uv = np.zeros(len(me.loops) * 2)
    me.uv_layers['UV0'].data.foreach_get('uv', uv)
    return uv.reshape(-1, 2)


def _coupe(uv, ilots, faces):
    """Coupe les îlots trop longs, face par face, le long de leur grand côté."""
    debut = np.concatenate([[0], np.nonzero(np.diff(faces))[0] + 1])
    centres = (np.add.reduceat(uv, debut) / np.diff(np.append(debut, len(uv)))[:, None])[faces]
    sortie, suivant = ilots.copy(), ilots.max() + 1
    for i in np.unique(ilots):
        sel = ilots == i
        axe = int(np.ptp(uv[sel], axis=0).argmax())
        etendue = np.ptp(uv[sel][:, axe])
        n = math.ceil(etendue / LONG_UV1)
        if n > 1:
            rang = np.minimum(((centres[sel][:, axe] - uv[sel][:, axe].min()) / etendue * n).astype(int), n - 1)
            sortie[sel] = np.where(rang == 0, i, suivant + rang - 1)
            suivant += n - 1
    return sortie


def range_uv(objets):
    """UV1 = îlots d'UV0 (en mètres) rangés pour tout le modèle, puis UV0 ramenée à l'échelle des carreaux."""
    ilots, neuves = [], []
    for o in objets:
        me = o.data
        uv, tailles = _lit_uv(me), [p.loop_total for p in me.polygons]
        face = np.zeros(len(me.polygons), dtype=int)
        me.attributes['ilot'].data.foreach_get('value', face)
        par_boucle = _coupe(uv, np.repeat(face, tailles), np.repeat(np.arange(len(tailles)), tailles))
        neuve = np.zeros_like(uv)
        neuves.append(neuve)
        for i in np.unique(par_boucle):
            sel = np.nonzero(par_boucle == i)[0]
            p = uv[sel] - uv[sel].min(axis=0)
            p = p[:, ::-1] if np.ptp(p[:, 1]) > np.ptp(p[:, 0]) else p       # îlot couché : étagères mieux remplies
            ilots.append((neuve, sel, p, p.max(axis=0)))
        echelle = np.repeat([1 / carreau(me.materials[p.material_index].name) for p in me.polygons], tailles)
        me.uv_layers['UV0'].data.foreach_set('uv', (uv * echelle[:, None]).ravel())
        me.attributes.remove(me.attributes['ilot'])
    ilots.sort(key=lambda t: (-t[3][1], -t[3][0]))
    rects = [t[3] for t in ilots]
    large = max(r[0] for r in rects) * 1.01
    essais = [large * (1 + 0.04 * k) for k in range(60)]
    cote = min(max(l, _range(rects, l, l * MARGE_UV1)[1]) for l in essais)
    choisi = min(essais, key=lambda l: max(l, _range(rects, l, l * MARGE_UV1)[1]))
    pos, _ = _range(rects, choisi, choisi * MARGE_UV1)
    for (neuve, sel, p, _), (x, y) in zip(ilots, pos):
        neuve[sel] = (p + [x, y]) / cote * 0.996 + 0.002
    for o, neuve in zip(objets, neuves):
        o.data.uv_layers['UV1'].data.foreach_set('uv', neuve.ravel())


# --- Export -------------------------------------------------------------------------------------------------------

def exporte(nom, dossier=None):
    """Range les UV, exporte <nom>.glb et compacte les attributs. Renvoie le chemin."""
    maillages = list({o.data.name: o for o in bpy.data.objects if o.type == 'MESH'}.values())
    range_uv(maillages)
    for o in bpy.data.objects:
        o.pop('origine', None)                          # repère de travail, inutile dans le jeu
    chemin = Path(dossier or MODELES) / f'{nom}.glb'
    chemin.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(chemin), export_format='GLB', export_yup=True, export_apply=True, export_texcoords=True,
        export_normals=True, export_tangents=False, export_materials='EXPORT', export_image_format='NONE',
        export_animations=False, export_extras=True, export_cameras=False, export_lights=False)
    compacte(chemin)
    return chemin


_TYPES = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
_LARGEURS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def compacte(chemin):
    """Réécrit le .glb avec des normales sur 8 bits (KHR_mesh_quantization) et UV1 sur 16 bits.
    Three.js lit ce format sans décodeur ; positions et UV0 restent en flottants."""
    brut = Path(chemin).read_bytes()
    n_json = struct.unpack_from('<I', brut, 12)[0]
    doc = json.loads(brut[20:20 + n_json])
    binaire = brut[28 + n_json:]
    usage = {}
    for mesh in doc['meshes']:
        for prim in mesh['primitives']:
            usage.update({i: cle for cle, i in prim['attributes'].items()})
            usage[prim['indices']] = 'INDICE'
    vues, blocs, taille = [], [], 0
    for i, acc in enumerate(doc['accessors']):
        vue = doc['bufferViews'][acc['bufferView']]
        n, typ = _LARGEURS[acc['type']], _TYPES[acc['componentType']]
        debut = vue.get('byteOffset', 0) + acc.get('byteOffset', 0)
        t = np.frombuffer(binaire, typ, acc['count'] * n, debut).reshape(-1, n)
        pas = None
        if usage.get(i) == 'NORMAL':
            q = np.round(np.clip(t, -1, 1) * 127).astype(np.int8)
            t, pas = np.column_stack([q, np.zeros(len(q), np.int8)]), 4
            acc.update(componentType=5120, normalized=True)
        elif usage.get(i) == 'TEXCOORD_1':
            t = np.round(np.clip(t, 0, 1) * 65535).astype(np.uint16)
            acc.update(componentType=5123, normalized=True)
        acc.pop('byteOffset', None)
        acc['bufferView'] = len(vues)
        octets = t.tobytes()
        octets += b'\0' * (-len(octets) % 4)
        cible = 34963 if usage.get(i) == 'INDICE' else 34962
        vues.append({'buffer': 0, 'byteOffset': taille, 'byteLength': len(octets), 'target': cible, **({'byteStride': pas} if pas else {})})
        blocs.append(octets)
        taille += len(octets)
    doc['bufferViews'], doc['buffers'] = vues, [{'byteLength': taille}]
    for liste in ('extensionsUsed', 'extensionsRequired'):
        doc[liste] = sorted({*doc.get(liste, []), 'KHR_mesh_quantization'})
    texte = json.dumps(doc, separators=(',', ':'), ensure_ascii=False).encode()
    texte += b' ' * (-len(texte) % 4)
    total = 28 + len(texte) + taille
    Path(chemin).write_bytes(struct.pack('<4sII', b'glTF', 2, total) + struct.pack('<I4s', len(texte), b'JSON') + texte
                             + struct.pack('<I4s', taille, b'BIN\0') + b''.join(blocs))
