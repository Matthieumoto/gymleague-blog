"""Tenues du héros : tee-shirt et débardeur, bras nus compris, dans une seule image, à part de son corps de départ (chargées plus tard).

  GENS_SOURCES=<dossier des avatars> Blender --background --factory-startup --python tools/blender/gens_tenues.py

Tout vient d'un avatar déjà employé, m026 (homme-debardeur), dont le squelette est celui du héros : son débardeur devient un tissu uni, reteint
dans le jeu ; ses manches de tee-shirt sont taillées dans la forme du bras. Bras, épaule et manche : le côté droit seulement, le jeu fait l'autre
par symétrie (ui/people-outfits.js).
tenues.glb : maillages « torse », « epaule », « bras », « manche », et les deux coupes (gens_coupes.py) ; joints dans l'ordre du squelette de heros/modele.glb.
"""
import sys
from pathlib import Path

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from gens_commun import CACHE, GENS, RANG, Glb, lire_avatar  # noqa: E402
from gens_corps import ecrire_maillage, heros_nu  # noqa: E402
from gens_coupes import peindre, rentrer  # noqa: E402
from gens_images import LUMA, accorder_peau, appliquer_teint, combler, dilater, encoder, flou, lineaire, reduire, srvb, teint_naturel  # noqa: E402
from gens_personnages import A, rvb  # noqa: E402
from gens_textures import TAILLE, ZONES, charger, corps_de, ilots, zones_du_corps  # noqa: E402

DOSSIER = GENS / 'heros-tenues'
SOURCE = 'm026'
# Morceaux de l'image de sortie : fenêtre dans l'image d'origine (x0, y0, x1, y1), coin et échelle dans la nouvelle (parts de côté).
MORCEAUX = {'torse': {'fenetre': (0.352, 0.066, 0.648, 0.824), 'coin': (0.004, 0.004), 'ech': 1.30}, 'bras': {'fenetre': (0.002, 0.486, 0.285, 0.994), 'coin': (0.396, 0.004), 'ech': 1.55}}
MANCHE = {'coin': (0.398, 0.806), 'cote': (0.44, 0.185), 'coude': 0.72, 'jeu': 0.007}      # place du tissu des manches dans l'image ; ourlet, part du bras ; m entre peau et tissu
GRIS = 0x8E9196                          # tissu neutre : les vraies couleurs sont posées dans le jeu
SOUS = 0.52                              # sous la manche, le bras n'est pas dessiné plus haut que cette part de l'os
TEINT_BRAS = 0.92                        # la peau des bras, un peu moins claire que celle des joues
MARGE = 0.005                            # m entre le vêtement et ce qu'il couvre


def morceau(d, faces, uv_de):
    """Triangles choisis d'un avatar -> tableaux par sommet, sommets communs soudés."""
    coins = d['tri'][faces].ravel(); sv = d['coins'][coins]; cle = np.concatenate([sv[:, None], np.round(d['uv'][coins] * 8192), np.round(d['normales'][coins] * 60)], 1).astype(int)
    _, premier, inverse = np.unique(cle, axis=0, return_index=True, return_inverse=True); c = coins[premier]; s = d['coins'][c]
    return {'p': d['points'][s].copy(), 'n': d['normales'][c].copy(), 'uv': uv_de(d['uv'][c]), 'w': d['poids'][s].copy(), 't': inverse.reshape(-1, 3)}


def repere(nom):
    """Repère d'image d'origine -> repère de sortie, pour un morceau."""
    m = MORCEAUX[nom]; x0, y0 = m['fenetre'][:2]; k = m['ech']; cx, cy = m['coin']
    return lambda uv: (uv - [x0, y0]) * k + [cx, cy]


def ilot(d, zone, os_max, droite=False):
    """Triangles d'une zone dont l'îlot d'image tient surtout à un os."""
    z = zones_du_corps(d); f = np.nonzero(np.isin(z, zone))[0]; g = ilots(d, f); garde = []
    for i in np.unique(g):
        ff = f[g == i]; v = np.unique(d['coins'][d['tri'][ff]]); nom = max(RANG, key=lambda n: d['poids'][v, RANG[n]].sum())
        if nom in os_max and (not droite or d['points'][v, 0].mean() > 0): garde.append(ff)
    return np.concatenate(garde)


def avance(p, t):
    """Avancement (0 épaule, 1 coude) et écart à l'os, le long du bras droit."""
    a, b = t[RANG['RUpperArm']], t[RANG['RForearm']]; axe = b - a; s = (p - a) @ axe / (axe @ axe); r = p - (a + s[:, None] * axe)
    return s, r, np.linalg.norm(r, axis=1)


def couper(m, t, bout):
    """Garde ce qui est au-dessus de l'ourlet : les triangles à cheval sont coupés net."""
    s = avance(m['p'], t)[0]; cles = ('p', 'n', 'w', 'uv'); points = {c: list(m[c]) for c in cles}; milieu = {}; tri = []

    def entre(i, j):
        k = (min(i, j), max(i, j))
        if k not in milieu:
            f = (bout - s[i]) / (s[j] - s[i]); milieu[k] = len(points['p'])
            for c in cles: points[c].append(points[c][i] * (1 - f) + points[c][j] * f)
        return milieu[k]
    for a, b, c in m['t']:
        dedans = [s[i] <= bout for i in (a, b, c)]
        if all(dedans): tri.append((a, b, c)); continue
        if not any(dedans): continue
        poly = []
        for i, j in ((a, b), (b, c), (c, a)):
            if s[i] <= bout: poly.append(i)
            if (s[i] <= bout) != (s[j] <= bout): poly.append(entre(i, j))
        tri += [(poly[0], poly[k], poly[k + 1]) for k in range(1, len(poly) - 1)]
    ids, inv = np.unique(np.array(tri), return_inverse=True); return {**{c: np.array(points[c])[ids] for c in cles}, 't': inv.reshape(-1, 3)}


def manche(epaule, bras, torse, t):
    """Manche de tee-shirt : l'épaule et le haut du bras, écartés de la peau, avec un repère d'image en cylindre et un ourlet retourné. Elle reste cousue
    au buste : ses points communs avec lui ne bougent pas."""
    m = {k: np.concatenate([epaule[k], bras[k]]) for k in ('p', 'n', 'w', 'uv')}; m['t'] = np.concatenate([epaule['t'], bras['t'] + len(epaule['p'])]); m = couper(m, t, MANCHE['coude']); s, r, dist = avance(m['p'], t); sens = r / np.maximum(dist, 1e-5)[:, None]
    couture = np.linalg.norm(m['p'][:, None] - torse['p'][None], axis=2).min(1); lache = np.clip((s + 0.02) / 0.4, 0, 1) * np.clip(couture / 0.03, 0, 1); m['p'] = m['p'] + sens * (MANCHE['jeu'] * lache * (1 + 0.5 * np.clip(s, 0, 1)))[:, None]
    # Ourlet : le tissu rentre et remonte un peu, pour qu'il ait une épaisseur.
    bord = np.nonzero(np.abs(s - MANCHE['coude']) < 1e-6)[0]; _, inv = np.unique(np.round(m['p'], 5), axis=0, return_inverse=True); inv = inv.ravel(); axe = t[RANG['RForearm']] - t[RANG['RUpperArm']]; axe = axe / np.linalg.norm(axe); seuls = {}
    for a, b, c in m['t']:
        for i, j in ((a, b), (b, c), (c, a)): seuls.setdefault(tuple(sorted((inv[i], inv[j]))), []).append((i, j))
    aretes = [v[0] for v in seuls.values() if len(v) == 1 and v[0][0] in set(bord) and v[0][1] in set(bord)]; ids = np.unique(np.array(aretes)); rang = {int(i): len(m['p']) + k for k, i in enumerate(ids)}
    for c in ('w', 'uv'): m[c] = np.concatenate([m[c], m[c][ids]])
    m['n'] = np.concatenate([m['n'], -m['n'][ids]]); m['p'] = np.concatenate([m['p'], m['p'][ids] - sens[ids] * 0.0045 - axe * 0.012]); m['t'] = np.concatenate([m['t'], np.array([t2 for i, j in aretes for t2 in ((j, i, rang[int(i)]), (j, rang[int(i)], rang[int(j)]))])])
    s, r, dist = avance(m['p'], t); haut = np.array([0.69, 0.72, 0.0]); avant = np.array([0, 0, -1.0]); angle = np.arctan2(r @ avant, r @ haut) / np.pi; cx, cy = MANCHE['coin']; lx, ly = MANCHE['cote']
    m['uv'] = np.stack([cx + lx * (0.5 + 0.49 * angle), cy + ly * np.clip((s + 0.75) / (MANCHE['coude'] + 0.78), 0, 1)], 1); return m


def plein(m):
    """Points d'un maillage, plus le milieu des arêtes et des triangles : un repère assez serré pour écarter un tissu."""
    a, b, c = (m['p'][m['t'][:, k]] for k in range(3)); return np.concatenate([a, b, c, (a + b) / 2, (b + c) / 2, (c + a) / 2, (a + b + c) / 3])


def dehors(m, dessous, axe, y0, y1, fondu=0.02, marge=MARGE):
    """Entre deux hauteurs, le vêtement passe partout au-dessus de ce qu'il couvre (pantalon, peau du cou), vu depuis un axe vertical."""
    p = m['p'].copy(); q = dessous - axe; aq, rq = np.arctan2(q[:, 0], q[:, 2]), np.hypot(q[:, 0], q[:, 2]); v = p - axe; av, rv = np.arctan2(v[:, 0], v[:, 2]), np.hypot(v[:, 0], v[:, 2])
    for i in np.nonzero((p[:, 1] > y0 - fondu) & (p[:, 1] < y1 + fondu))[0]:
        pres = (np.abs(dessous[:, 1] - p[i, 1]) < 0.022) & (np.abs(np.angle(np.exp(1j * (aq - av[i])))) * max(rv[i], 0.03) < 0.026)
        if not pres.any(): continue
        manque = rq[pres].max() + marge - rv[i]; k = min(1, (p[i, 1] - y0 + fondu) / fondu, (y1 + fondu - p[i, 1]) / fondu)
        if manque > 0: p[i, [0, 2]] += v[i, [0, 2]] / max(rv[i], 1e-5) * manque * k
    return p


def uni(couleur, normale, masque):
    """Débardeur à empiècements -> tissu uni : les plis viennent du relief, jamais du motif."""
    relief = normale * 2 - 1; pli = 1 + 0.34 * flou(relief[..., 1], 2) + 0.16 * flou(relief[..., 0], 2); creux = flou(relief[..., 2], 1) / np.maximum(flou(relief[..., 2], 24), 1e-3); maille = 1 + 0.03 * np.sin(np.arange(TAILLE) * 2.1)[None] * np.sin(np.arange(TAILLE) * 1.05)[:, None]
    neuf = srvb(lineaire(np.asarray(rvb(GRIS), float))[None, None] * np.clip(pli * np.clip(creux, 0.6, 1.1) ** 1.6 * maille, 0.25, 1.5)[..., None]); doux = flou(dilater(masque, 4).astype('float32'), 1)[..., None]
    return (couleur * (1 - doux) + neuf * doux).astype('float32')


def poser(sortie, source, nom):
    """Copie une fenêtre de l'image d'origine à sa place et à son échelle."""
    m = MORCEAUX[nom]; n = sortie.shape[0]; x0, y0, x1, y1 = m['fenetre']; k = m['ech']; cx, cy = m['coin']; w, h = int(round((x1 - x0) * k * n)), int(round((y1 - y0) * k * n)); X0, Y0 = int(round(cx * n)), int(round(cy * n))
    u = (x0 + (np.arange(w) + 0.5) / (k * n)) * TAILLE; v = (y0 + (np.arange(h) + 0.5) / (k * n)) * TAILLE; doux = flou(source, TAILLE / (k * n) / 4); a, b = np.clip(u - 0.5, 0, TAILLE - 2), np.clip(v - 0.5, 0, TAILLE - 2); i, j = a.astype(int), b.astype(int); fa, fb = (a - i)[None, :, None], (b - j)[:, None, None]; lu = lambda jj, ii: doux[jj][:, ii]
    sortie[Y0:Y0 + h, X0:X0 + w] = (lu(j, i) * (1 - fa) + lu(j, i + 1) * fa) * (1 - fb) + (lu(j + 1, i) * (1 - fa) + lu(j + 1, i + 1) * fa) * fb; return np.s_[Y0:Y0 + h, X0:X0 + w]


def plis_de_manche(h, l):
    """Tissu des manches : quelques plis en biais, plus serrés vers l'aisselle, et la couture de l'ourlet. Renvoie couleur (facteur) et relief."""
    y, x = np.mgrid[0:h, 0:l]; u, v = x / l * 2 - 1, y / h; hauteur = 0.0018 * np.sin(v * 21 + 2.2 * np.sin(u * 5.3) + 6 * u ** 2) * np.exp(-((v - 0.62) / 0.26) ** 2) * (0.35 + 0.65 * np.abs(u)) + 0.0011 * np.sin(u * 17 + v * 6) * np.clip(v - 0.3, 0, 1)
    hauteur -= 0.0009 * np.exp(-((v - 0.93) / 0.008) ** 2); pas = 0.22 / h; gy, gx = np.gradient(hauteur / pas); n = np.stack([-gx, gy, np.ones_like(gx)], 2); n /= np.linalg.norm(n, axis=2, keepdims=True); return np.clip(1 + 0.34 * n[..., 1] + 0.12 * n[..., 0], 0.5, 1.4), n * 0.5 + 0.5


def textures(cote=1024):
    c = corps_de(SOURCE); tc = charger('m002', 'head', 'color')[..., :3]; t0, t1 = int(0.36 * TAILLE), int(0.46 * TAILLE); joue = np.median(lineaire(np.concatenate([tc[t0:t1, int(a * TAILLE):int((a + 0.06) * TAILLE)].reshape(-1, 3) for a in (0.40, 0.54)])), 0); gains = teint_naturel(joue)
    cible = (joue * TEINT_BRAS + corps_de('m002')['teint']) / 2      # entre les joues et les mains
    valide = c['carte'] >= 0; tissu = (c['carte'] == ZONES['haut']) & (c['peau'] < 0.4); img = appliquer_teint(accorder_peau(c['color'], c['peau'], cible), c['peau'], gains); ourlet = flou((dilater(tissu, 3) & ~dilater(tissu, -12)).astype('float32'), 2)[..., None] * 0.75; c['normal'] = c['normal'] * (1 - ourlet) + np.array([0.5, 0.5, 1.0]) * ourlet      # le biais du débardeur faisait un trait clair le long des coutures
    img = uni(img, c['normal'], tissu); r = np.clip(0.93 - 0.2 * c['spec'], 0.80, 0.95) * (1 - c['peau']) + np.clip(0.60 - 0.55 * c['spec'], 0.40, 0.62) * c['peau']
    images = {'color': combler(img, valide), 'normal': combler(c['normal'], valide), 'orm': combler(np.stack([flou(dilater(tissu, 2).astype('float32'), 1), r, np.zeros_like(r)], 2).astype('float32'), valide)}
    clair, relief = plis_de_manche(int(MANCHE['cote'][1] * cote) + 8, int(MANCHE['cote'][0] * cote) + 8); X, Y = int(MANCHE['coin'][0] * cote) - 4, int(MANCHE['coin'][1] * cote) - 4; bloc = np.s_[Y:Y + clair.shape[0], X:X + clair.shape[1]]
    manches = {'color': srvb(lineaire(np.asarray(rvb(GRIS), float))[None, None] * clair[..., None]), 'normal': relief, 'orm': np.array([1, 0.9, 0])}; octets = {}
    for carte, img in images.items():
        out = np.zeros((cote, cote, 3), 'float32'); pose = np.zeros((cote, cote), bool)
        for nom in MORCEAUX: pose[poser(out, img, nom)] = True
        out[bloc] = manches[carte]; pose[bloc] = True; out = combler(out, pose)
        if carte == 'normal': n = out * 2 - 1; out = n / np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-6) * 0.5 + 0.5
        if carte == 'color': final = out
        if carte == 'orm': clarte = float(np.average(lineaire(final) @ LUMA, weights=out[..., 0] ** 2 + 1e-9)); out = reduire(out)
        octets[carte] = encoder(out, DOSSIER / f'{carte}.webp', {'color': 84, 'normal': 84, 'orm': 75}[carte], CACHE / 'tampon-tenues')
    return round(clarte, 4), octets


def construire():
    d = lire_avatar(A[SOURCE]); t = d['os_t']; corps = heros_nu(); cou = corps['piece'] == 0; bas = {**corps, 't': corps['t'][(corps['piece'][corps['t'][:, 0]] == 2)]}; tete = {**corps, 't': corps['t'][cou[corps['t'][:, 0]]]}
    pieces = {'torse': morceau(d, ilot(d, (ZONES['haut'],), ('Spine2',)), repere('torse')), 'epaule': morceau(d, ilot(d, (ZONES['haut'],), ('RClavicle',)), repere('torse')), 'bras': morceau(d, ilot(d, (ZONES['main'],), ('RHand',)), repere('bras'))}
    pieces['manche'] = manche(pieces['epaule'], pieces['bras'], pieces['torse'], t); torse = pieces['torse']; torse['p'] = dehors(torse, plein(bas), t[RANG['Pelvis']] * [1, 0, 1], 0.93, 1.12); peau = plein(tete); torse['p'] = dehors(torse, peau[((peau[:, 1] < 1.50) & (np.abs(peau[:, 0]) < 0.075) & (peau[:, 2] < -0.02)) | ((np.abs(peau[:, 0]) < 0.05) & (peau[:, 2] > 0.05) & (peau[:, 1] < 1.545))], t[RANG['Neck']] * [1, 0, 1], 1.40, 1.56, marge=0.0025)
    clarte, octets = textures(); peints, zone = peindre(DOSSIER, CACHE / 'tampon-tenues'); octets.update(peints); g = Glb(); g.j['extensionsUsed'] = ['KHR_mesh_quantization']; g.j['extensionsRequired'] = ['KHR_mesh_quantization']; g.j['materials'] = [{'name': 'gens-corps', 'doubleSided': True, 'pbrMetallicRoughness': {'metallicFactor': 0}}]; g.j['nodes'] = []
    for nom, m in pieces.items(): g.j['nodes'].append({'name': nom, 'mesh': ecrire_maillage(g, nom, m, 0)})
    # Coupes : rangs des points de la tête et leurs déplacements, lus par ui/people-hair.js (un maillage sans triangle utile).
    for nom, (rangs, delta) in rentrer(corps, zone).items():
        prim = {'attributes': {'POSITION': g.accesseur(delta.astype('float32'), cible=34962, bornes=True), '_RANG': g.accesseur(rangs.astype('uint16'), cible=34962)}, 'indices': g.accesseur(np.zeros(3, 'uint16'), cible=34963)}; g.j['meshes'].append({'name': f'coupe-{nom}', 'primitives': [prim]}); g.j['nodes'].append({'name': f'coupe-{nom}', 'mesh': len(g.j['meshes']) - 1}); print('@@ coupe', nom, len(rangs))
    g.j['scenes'] = [{'nodes': list(range(len(g.j['nodes'])))}]; g.j['scene'] = 0; g.j['asset']['copyright'] = 'Microsoft Rocketbox, licence MIT ; adaptation Gym League'; g.j['asset']['extras'] = {'clarte': clarte, 'sous': SOUS}
    poids = g.ecrire(DOSSIER / 'tenues.glb'); print('@@ tenues', {k: (len(m['p']), len(m['t'])) for k, m in pieces.items()}, 'glb', poids // 1024, 'Ko', {k: v // 1024 for k, v in octets.items()}, 'clarté', clarte)


if __name__ == '__main__':
    construire()
