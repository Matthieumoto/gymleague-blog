"""Corps des personnages : assemble les pièces, modèle les silhouettes, allège, écrit modele.glb et ses textures.

  GENS_SOURCES=<dossier des avatars> Blender --background --factory-startup --python tools/blender/gens_corps.py -- [noms…]
Sans nom : tous les personnages. Option --sans-textures : géométrie seule.

modele.glb : squelette de 54 os, maillages « corps » (tête et corps, une seule image) et « cheveux » (mèches), plus « corps-leger »
pour le lointain. Formes : clin, sourire, carrure (négatif = plus mince). Celle du héros est vide : sa silhouette se calcule dans le jeu.
"""
import json
import sys
from pathlib import Path

import bpy
import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from gens_commun import GENS, OS, PARENTS, RANG, Glb, lire_avatar, quat  # noqa: E402
from gens_finitions import ceinture, encolure, levres_closes, paupieres_devant  # noqa: E402
from gens_modelage import carrure  # noqa: E402
from gens_personnages import A, PERSONNAGES  # noqa: E402
from gens_textures import ZONES, composer, zones_du_corps  # noqa: E402

LEGER = 2480                       # triangles de la version légère, mèches comprises (les mèches servent telles quelles)
SEUIL_FORME = 2e-5                 # m : en dessous, un déplacement n'est pas écrit


def bouche(d):
    """Triangles de l'intérieur de la bouche (gencives, langue) : jamais visibles, lèvres closes."""
    uv = d['uv'][d['tri']]; devant = d['points'][d['coins'][d['tri']]][:, :, 2].max(1) < 0.02      # l'arrière d'une coiffure touche cette zone de l'image
    return (uv[:, :, 0].max(1) < 0.175) & (uv[:, :, 1].min(1) > 0.585) & devant


def rentrer(m, t, fort):
    """Le haut du pantalon passe sous l'ourlet : il est rapproché du corps, davantage s'il vient d'un autre avatar. Sans cela il
    perce le vêtement du dessus dès que la personne s'assoit."""
    ourlet = m['p'][m['piece'] == 1][:, 1].min(); i = m['piece'] == 2; p = m['p'].copy(); axe = t[RANG['Pelvis']]; r = p[i] - axe; r[:, 1] = 0; d = np.linalg.norm(r, axis=1, keepdims=True); marge = 0.004 if fort else 0.045; k = np.clip((p[i, 1] - ourlet + marge) / (marge + 0.026), 0, 1)
    p[i] -= r / np.maximum(d, 1e-5) * (np.minimum(0.026 if fort else 0.013, d[:, 0] * 0.3) * k * k * (3 - 2 * k))[:, None]
    return p


def meches(d, masque, retirer=None):
    """Triangles des mèches, sans leur double retourné (la matière est visible des deux côtés) ni les mèches indésirables."""
    f = np.nonzero(masque)[0]; v = d['points'][d['coins'][d['tri'][f]]]; vus, garde = set(), []
    for i, t in zip(f, v):
        cle = tuple(sorted(tuple(np.round(q, 4)) for q in t)); cote = retirer and (np.abs(t[:, 0]).min() > retirer['x'] and t[:, 1].max() < retirer['y'] or t[:, 1].max() > retirer['haut'])
        if cle not in vus and not cote: vus.add(cle); garde.append(i)
    return np.array(garde, int)


def assembler(p):
    """Pièces d'un personnage -> dict de tableaux par sommet (position, normale, uv, poids, formes) et triangles par maillage."""
    blocs = {'corps': [], 'cheveux': []}; zones = {k: zones_du_corps(lire_avatar(A[p[k]])) for k in ('haut', 'bas', 'pieds')}
    choix = [('tete', None), ('haut', (ZONES['haut'], ZONES['main'])), ('bas', (ZONES['bas'],)), ('pieds', (ZONES['pieds'],))]
    direct = lambda uv: uv * [0.5, 1]; droite = lambda uv: uv * [0.5, 1] + [0.5, 0]; greffe = p.get('greffe')
    for piece, zs in choix:
        d = lire_avatar(A[p[piece]]); genre = d['noms'][d['mat']]; haut_tri = d['points'][d['coins'][d['tri']]][:, :, 1]
        if piece == 'tete':
            d = {**d, 'forme_clin': paupieres_devant(d, RANG), 'forme_sourire': levres_closes(d, RANG)}
            f = (genre == 'tete') & (~bouche(d) | bool(p.get('bouche'))); f = f & (haut_tri.min(1) > greffe['coupe'] - 0.012) if greffe else f; blocs['corps'].append((d, np.nonzero(f)[0], direct, piece)); f = meches(d, genre == 'cheveux', p.get('sans_meches'))
            if len(f): blocs['cheveux'].append((d, f, None, piece))
            if greffe:   # cou et buste d'un autre avatar, rangés dans un coin de l'image du corps
                g = lire_avatar(A[greffe['de']]); c = g['coins'][g['tri']]; bas = (g['points'][c][:, :, 1].min(1) < greffe['coupe']) & (g['noms'][g['mat']] == 'tete') & (g['poids'][c][:, :, RANG['Head']].sum(1) < 2.9); x0, y0, ech = greffe['uv']
                blocs['corps'].append((g, np.nonzero(bas)[0], lambda uv: droite(uv * ech + [x0, y0]), piece))
        else:
            f = np.isin(zones[piece], zs); f = f & (d['uv'][d['tri']][:, :, 1].min(1) < greffe['boite'][1]) if greffe and piece == 'haut' else f; blocs['corps'].append((d, np.nonzero(f)[0], droite, piece))
    sortie = {}
    for nom, liste in blocs.items():
        P, N, U, W, T, R, F = [], [], [], [], [], [], {'clin': [], 'sourire': []}; decalage = 0
        for d, faces, place, piece in liste:
            coins = d['tri'][faces].ravel(); sv = d['coins'][coins]; cle = np.concatenate([sv[:, None], np.round(d['uv'][coins] * 8192), np.round(d['normales'][coins] * 60)], 1).astype(int)
            _, premier, inverse = np.unique(cle, axis=0, return_index=True, return_inverse=True); c = coins[premier]; s = d['coins'][c]
            P.append(d['points'][s]); N.append(d['normales'][c]); U.append(d['uv'][c] if place is None else place(np.clip(d['uv'][c], 0, 1))); W.append(d['poids'][s])
            for k in F: F[k].append(d[f'forme_{k}'][s])
            R.append(np.full(len(s), ('tete', 'haut', 'bas', 'pieds').index(piece))); T.append(inverse.reshape(-1, 3) + decalage); decalage += len(s)
        if P:
            sortie[nom] = {'p': np.concatenate(P), 'n': np.concatenate(N), 'uv': np.concatenate(U), 'w': np.concatenate(W), 't': np.concatenate(T), 'piece': np.concatenate(R), 'formes': {k: np.concatenate(v) for k, v in F.items()}}
    if 'cheveux' in sortie:   # mèches : normales presque rondes autour du crâne, sinon chaque carte plate brille à sa façon
        m = sortie['cheveux']; centre = lire_avatar(A[p['tete']])['os_t'][RANG['Head']] + [0, 0.085, 0.0]; rond = m['p'] - centre; rond[:, 1] = np.maximum(rond[:, 1], -0.02); rond /= np.linalg.norm(rond, axis=1, keepdims=True); n = np.where((m['n'] * rond).sum(1, keepdims=True) < 0, -m['n'], m['n']); m['n'] = 0.1 * n + 0.9 * rond; m['n'] /= np.linalg.norm(m['n'], axis=1, keepdims=True)
    return sortie


def normales(p, t):
    """Normales lissées par surface, en soudant les sommets confondus (coutures d'UV invisibles)."""
    _, inv = np.unique(np.round(p, 5), axis=0, return_inverse=True); inv = inv.ravel(); f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); acc = np.zeros((inv.max() + 1, 3))
    for k in range(3):
        np.add.at(acc, inv[t[:, k]], f)
    n = acc[inv]
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def deformer(m, nouveau, repos=None):
    """Nouvelles positions : corrige les normales d'origine de la différence entre surface d'avant et d'après."""
    avant = normales(m['p'] if repos is None else repos, m['t']); n = m['n'] + (normales(nouveau, m['t']) - avant)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def alleger_corps(m, cible):
    """Version légère du corps : mains très simplifiées, visage presque intact, le reste partage ce qui reste de triangles."""
    w = m['w']; doigts = w[:, [RANG[n] for n in OS if 'Finger' in n]].sum(1); visage = (m['piece'] == 0) & (m['p'][:, 2] < 0.03) & (m['uv'][:, 0] < 0.5); t = m['t']; main = doigts[t].mean(1) > 0.3; face = visage[t].all(1) & ~main; reste = ~main & ~face; morceaux = []
    for masque, n in ((main, 130), (face, 760), (reste, cible - 130 - 760)):
        ids, inv = np.unique(t[masque], return_inverse=True); morceaux.append(alleger({**{k: m[k][ids] for k in ('p', 'n', 'uv', 'w')}, 't': inv.reshape(-1, 3)}, n))
    d = np.cumsum([0] + [len(x['p']) for x in morceaux[:-1]]); out = {k: np.concatenate([x[k] for x in morceaux]) for k in ('p', 'uv', 'w')}; out['t'] = np.concatenate([x['t'] + o for x, o in zip(morceaux, d)]); out['n'] = normales(out['p'], out['t'])
    return out


def alleger(m, cible):
    """Version légère par effondrement d'arêtes dans Blender (poids et UV conservés)."""
    if len(m['t']) <= cible:
        return {k: m[k] for k in ('p', 'n', 'uv', 'w', 't')}
    me = bpy.data.meshes.new('leger'); _, prem, inv = np.unique(np.round(m['p'], 5), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); t = inv[m['t']]; bon = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2]); t, src = t[bon], m['t'][bon]
    me.from_pydata(m['p'][prem].tolist(), [], t.tolist()); uv = me.uv_layers.new(name='UV'); uv.data.foreach_set('uv', m['uv'][src.ravel()].astype('float32').ravel()); o = bpy.data.objects.new('leger', me); bpy.context.scene.collection.objects.link(o)
    W = m['w'][prem]
    for j, nom in enumerate(OS):
        i = np.nonzero(W[:, j] > 0.004)[0]
        if len(i):
            g = o.vertex_groups.new(name=nom)
            for k in i: g.add([int(k)], float(W[k, j]), 'REPLACE')
    me.validate(); mod = o.modifiers.new('d', 'DECIMATE'); mod.ratio = cible / len(me.polygons); mod.use_collapse_triangulate = True
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); r = ev.to_mesh(); r.calc_loop_triangles(); tri = np.array([x.loops for x in r.loop_triangles]).ravel(); lv = np.array([x.vertex_index for x in r.loops]); luv = np.array([x.uv[:] for x in r.uv_layers[0].data]); P = np.array([v.co[:] for v in r.vertices]); w = np.zeros((len(P), len(OS)))
    noms = {g.index: RANG[g.name] for g in o.vertex_groups}
    for i, v in enumerate(r.vertices):
        for g in v.groups: w[i, noms[g.group]] += g.weight
    w /= np.maximum(w.sum(1, keepdims=True), 1e-9); cle = np.concatenate([lv[tri][:, None], np.round(luv[tri] * 4096)], 1).astype(int); _, p1, i1 = np.unique(cle, axis=0, return_index=True, return_inverse=True); c = tri[p1]; s = lv[c]; ev.to_mesh_clear(); bpy.data.objects.remove(o)
    f = i1.reshape(-1, 3); return {'p': P[s], 'n': normales(P[s], f), 'uv': luv[c], 'w': w[s], 't': f}


def ecrire_maillage(g, nom, m, materiau, formes=None):
    p = m['p'].astype('float32'); a = {'POSITION': g.accesseur(p, cible=34962, bornes=True), 'NORMAL': g.accesseur(np.round(m['n'] * 127).astype('int8'), True, 34962)}
    uv = m['uv']
    a['TEXCOORD_0'] = g.accesseur(np.round(uv * 65535).astype('uint16'), True, 34962) if uv.min() >= 0 and uv.max() <= 1 else g.accesseur(uv.astype('float32'), cible=34962)
    ordre = np.argsort(-m['w'], 1)[:, :4]; w = np.take_along_axis(m['w'], ordre, 1); w /= w.sum(1, keepdims=True); e = np.floor(w * 255); e[:, 0] += 255 - e.sum(1); ordre = np.where(e > 0, ordre, 0)
    a['JOINTS_0'] = g.accesseur(ordre.astype('uint8'), cible=34962); a['WEIGHTS_0'] = g.accesseur(e.astype('uint8'), True, 34962)
    prim = {'attributes': a, 'indices': g.accesseur(m['t'].astype('uint16').ravel(), cible=34963), 'material': materiau}
    maille = {'name': nom, 'primitives': [prim]}
    if formes:
        prim['targets'] = [{'POSITION': creux(g, dp), **({'NORMAL': creux(g, dn)} if dn is not None else {})} for dp, dn in formes.values()]; maille['weights'] = [0] * len(formes); maille['extras'] = {'targetNames': list(formes)}
    g.j.setdefault('meshes', []).append(maille)
    return len(g.j['meshes']) - 1


def creux(g, delta):
    """Accesseur « sparse » : seuls les sommets qui bougent sont écrits (entiers 16 bits normalisés)."""
    e = np.round(np.clip(delta, -1, 1) * 32767).astype('int16'); i = np.nonzero(np.abs(e).max(1) > max(1, SEUIL_FORME * 32767))[0]; i = i if len(i) else np.array([0])
    acc = {'componentType': 5122, 'normalized': True, 'count': len(delta), 'type': 'VEC3', 'min': [float(x) for x in np.minimum(e.min(0), 0)], 'max': [float(x) for x in np.maximum(e.max(0), 0)], 'sparse': {'count': len(i), 'indices': {'bufferView': g.vue(i.astype('uint16').tobytes()), 'componentType': 5123}, 'values': {'bufferView': g.vue(np.ascontiguousarray(e[i]).tobytes())}}}
    g.j['accessors'].append(acc)
    return len(g.j['accessors']) - 1


def squelette(g, d):
    """Noeuds des os (repos de l'avatar) et matrices inverses."""
    r, t = d['os_r'], d['os_t']; noeuds = g.j.setdefault('nodes', []); base = len(noeuds)
    for i, nom in enumerate(OS):
        pere = PARENTS[nom]; n = {'name': nom}
        lr, lt = (r[i], t[i]) if pere is None else (r[RANG[pere]].T @ r[i], r[RANG[pere]].T @ (t[i] - t[RANG[pere]]))
        n['rotation'] = [round(float(x), 6) for x in quat(lr)]; n['translation'] = [round(float(x), 6) for x in lt]; enfants = [base + RANG[k] for k, v in PARENTS.items() if v == nom]
        if enfants: n['children'] = enfants
        noeuds.append(n)
    inv = np.zeros((len(OS), 4, 4)); inv[:, 3, 3] = 1; inv[:, :3, :3] = r.transpose(0, 2, 1); inv[:, :3, 3] = -np.einsum('nji,nj->ni', r, t)
    g.j.setdefault('skins', []).append({'joints': list(range(base, base + len(OS))), 'skeleton': base, 'inverseBindMatrices': g.accesseur(inv.transpose(0, 2, 1).reshape(-1, 16).astype('float32'))})
    return base


def silhouettes(p, m, repos, os_t):
    """Forme « carrure » des clients. Le héros garde ses proportions d'origine : le jeu calcule sa silhouette (ui/people-shape.js) ; la forme
    reste, vide, pour que ses programmes de rendu soient ceux des clients."""
    if p.get('heros'):
        return {'carrure': (np.zeros_like(repos), np.zeros_like(repos))}
    q = carrure(repos, m['w'], os_t, None, p['sexe'])
    return {'carrure': (q - repos, deformer(m, q, repos) - m['n'])}


def col_rond(d):
    """Encolure ronde du débardeur (gens_tenues.py), au-dessus de la poitrine."""
    f = np.nonzero(np.isin(zones_du_corps(d), (ZONES['haut'],)))[0]; t = d['coins'][d['tri'][f]]; e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); a, n = np.unique(e, axis=0, return_counts=True); p = d['points'][np.unique(a[n == 1])]
    return p[(p[:, 1] > 1.47) & (np.abs(p[:, 0]) < 0.1)]


def haut_a_part(m):
    """Héros : les triangles du haut et des mains passent à la fin, pour que le jeu puisse mettre une autre tenue (gens_tenues.py)."""
    haut = m['piece'][m['t'][:, 0]] == 1
    return {**m, 't': np.concatenate([m['t'][~haut], m['t'][haut]])}, int((~haut).sum())


def heros_nu():
    """Corps du héros au repos, avec son cou prolongé et sa ceinture : ce que ses tenues doivent couvrir (gens_tenues.py)."""
    p = PERSONNAGES['heros']; corps = assembler(p)['corps']; os_t = lire_avatar(A[p['haut']])['os_t']; corps['p'] = rentrer(corps, os_t, p['bas'] != p['haut'])
    return encolure(ceinture(corps, os_t[RANG['Pelvis']]), col_rond(lire_avatar(A['m026'])))


def construire(nom, dossier, tampon, textures=True):
    p = PERSONNAGES[nom]; pieces = assembler(p); d = lire_avatar(A[p['haut']]); corps = pieces['corps']; infos = composer(p, dossier, tampon, p.get('qualites', (84, 82, 75))) if textures else {}; memoire = tampon.parent / f'infos-{nom}.json'
    if textures:
        memoire.write_text(json.dumps({k: infos[k] for k in ('clartes', 'octets')}))
    elif memoire.exists():
        infos = json.loads(memoire.read_text())
    formes, bases, sans_haut = {}, {}, None
    corps['p'] = rentrer(corps, d['os_t'], p['bas'] != p['haut'])
    corps = pieces['corps'] = ceinture(corps, d['os_t'][RANG['Pelvis']])
    if p.get('heros'):
        corps, sans_haut = haut_a_part(encolure(corps, col_rond(lire_avatar(A['m026'])))); pieces['corps'] = corps
    for cle, m in pieces.items():
        bases[cle] = m['p'].copy(); f = {k: (v, deformer(m, m['p'] + v) - m['n'] if k == 'clin' and cle == 'corps' else None) for k, v in m['formes'].items()};   # paupière fermée : elle prend la lumière de face
        f.update(silhouettes(p, m, bases[cle], d['os_t']))
        formes[cle] = f
    g = Glb(); g.j['extensionsUsed'] = ['KHR_mesh_quantization']; g.j['extensionsRequired'] = ['KHR_mesh_quantization']; g.j['materials'] = [{'name': 'gens-corps', 'doubleSided': True, 'pbrMetallicRoughness': {'metallicFactor': 0}}, {'name': 'gens-cheveux', 'doubleSided': True, 'alphaMode': 'MASK', 'pbrMetallicRoughness': {'metallicFactor': 0}}]
    base = squelette(g, d); racine = [base]; tris = {}
    for cle, m in pieces.items():
        versions = [('', m, formes[cle])] + ([None] if cle == 'corps' else [])
        if cle == 'corps':   # mêmes silhouettes de loin : la version légère est modelée comme l'autre
            x = alleger_corps({**m, 'p': bases[cle]}, LEGER - len(pieces['cheveux']['t'] if 'cheveux' in pieces else [])); versions[1] = ('-leger', x, silhouettes(p, x, x['p'], d['os_t']))
        for suffixe, x, f in versions:
            g.j['nodes'].append({'name': cle + suffixe, 'mesh': ecrire_maillage(g, cle + suffixe, x, 0 if cle == 'corps' else 1, f), 'skin': 0}); racine.append(len(g.j['nodes']) - 1); tris[cle + suffixe] = len(x['t'])
    g.j['scenes'] = [{'nodes': racine, 'name': nom}]; g.j['scene'] = 0
    taille = float(corps['p'][:, 1].max()); g.j['asset']['copyright'] = 'Microsoft Rocketbox, licence MIT ; adaptation Gym League'; g.j['asset']['extras'] = {'sexe': p['sexe'], 'taille': round(taille, 3), **({'ecart': {'bras': 9, 'jambes': 3}, 'sans_haut': sans_haut} if p.get('heros') else {}), 'clartes': infos.get('clartes'), **({'paupiere': p['paupiere']} if 'paupiere' in p else {})}
    poids = g.ecrire(dossier / 'modele.glb')
    print(f'@@ {nom} triangles {tris} glb {poids // 1024} Ko textures {({k: v // 1024 for k, v in infos.get("octets", {}).items()})} clartés {infos.get("clartes")}')


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; avec = '--sans-textures' not in args; noms = [a for a in args if not a.startswith('--')] or list(PERSONNAGES)
    from gens_commun import CACHE
    for n in noms:
        construire(n, GENS / n, CACHE / f'tampon-{n}', avec)
