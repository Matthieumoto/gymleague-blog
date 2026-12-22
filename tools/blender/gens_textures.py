"""Textures d'un personnage : une image large [ tête | corps ] par carte, plus les mèches de cheveux.

color.webp  : couleur ; normal.webp : relief ; orm.webp : rouge = tissu du haut, vert = rugosité, bleu = tissu du bas
(les deux masques servent à reteindre les vêtements dans le jeu ; rien n'est métallique) ; cheveux.webp : mèches avec alpha.
"""
import numpy as np

from gens_commun import OS, SOURCES, lire_avatar
from gens_finitions import bas_de_sport, boucher, boucles, etendre, sans_doublure
from gens_images import LUMA, accorder_peau, appliquer_teint, combler, dilater, encoder, flou, lineaire, lire_tga, peau, rasteriser, reduire, srvb, teint_naturel, teinter
from gens_personnages import A, OURLETS, RETOUCHES, rvb

TAILLE = 2048
JAMBES = {'LThigh', 'LCalf', 'LFoot', 'LToe0', 'RThigh', 'RCalf', 'RFoot', 'RToe0'}; PIEDS = {'LFoot', 'LToe0', 'RFoot', 'RToe0'}
ZONES = {'haut': 0, 'main': 1, 'bas': 2, 'pieds': 3}


def ilots(d, faces):
    """Numéro d'îlot UV de chaque triangle du corps."""
    cle, par, ids = {}, [], []

    def racine(x):
        while par[x] != x:
            par[x] = par[par[x]]; x = par[x]
        return x
    for t in d['tri'][faces]:
        r = []
        for c in t:
            k = (int(d['coins'][c]), round(float(d['uv'][c, 0]), 4), round(float(d['uv'][c, 1]), 4))
            if k not in cle:
                cle[k] = len(par); par.append(cle[k])
            r.append(cle[k])
        par[racine(r[1])] = racine(r[0]); par[racine(r[2])] = racine(r[0]); ids.append(r[0])
    return np.array([racine(i) for i in ids])


def zones_du_corps(d):
    """Zone de chaque triangle : haut, main, bas ou pieds pour le corps, -1 pour la tête et les mèches."""
    corps = np.nonzero(d['noms'][d['mat']] == 'corps')[0]; g = ilots(d, corps); zone = np.full(len(d['tri']), -1)
    for i in np.unique(g):
        f = corps[g == i]; v = np.unique(d['coins'][d['tri'][f]]); w = d['poids'][v].sum(0); os_max = OS[int(np.argmax(w))]; haut = d['points'][v, 1].max()
        if os_max in PIEDS and haut < 0.2:
            z = 'pieds'
        elif os_max in JAMBES and haut < 1.05:
            z = 'bas'
        elif 'Hand' in os_max or 'Finger' in os_max:
            z = 'main'
        else:
            z = 'haut'
        zone[f] = ZONES[z]
    return zone


def charger(code, partie, carte):
    a = lire_tga(SOURCES / A[code] / f'{code}_{partie}_{carte}.tga')
    return a if a.shape[0] == TAILLE else np.repeat(np.repeat(a, TAILLE // a.shape[0], 0), TAILLE // a.shape[1], 1)


def combler_carre(bloc, valide):
    """Remplissage d'un rectangle quelconque : complété en carré de côté puissance de deux, puis lissé."""
    n = 2 ** int(np.ceil(np.log2(max(bloc.shape[:2])))); h, l = bloc.shape[:2]; img = np.zeros((n, n, 3), 'float32'); ok = np.zeros((n, n), bool); img[:h, :l] = bloc; ok[:h, :l] = valide; p = combler(img, ok); lisse = flou(p, 9)
    return np.where(valide[..., None], bloc, lisse[:h, :l])


def _cle_couleur(img, nom):
    r, v, b = img[..., 0], img[..., 1], img[..., 2]
    if nom == 'violet':
        return (np.minimum(r, b) - v > 0.10) & (b > 0.25)
    if nom == 'fil violet':
        return np.minimum(r, b) - v > 0.028
    if nom == 'turquoise':
        return (np.minimum(v, b) - r > 0.05) & (v > 0.2)
    return (r > 0.45 * v) & (b > 0.30) & (b > v + 0.04)   # rose sur tee-shirt bleu canard


def retoucher(code, img, mats):
    """Retire logos, textes et motifs : remplissage par diffusion, puis grain du tissu voisin."""
    img = img.copy()
    for r in RETOUCHES.get(code, []):
        if r.get('symetrie'):   # la moitié droite de l'image reprend la gauche (motif, cordon abîmé)
            x0, y0, x1, y1 = r['rect']; img[y0:y1, TAILLE - x1:TAILLE - x0] = img[y0:y1, x0:x1][:, ::-1]; continue
        if r.get('bandes'):   # plusieurs bandes parallèles -> une seule bande claire, unie
            zone = mats['haut'] & (np.abs(img[..., 0] - img[..., 1]) < 0.12) & (np.abs(img[..., 0] - img[..., 2]) < 0.14)
            zone = flou((flou(dilater(zone, 6).astype('float32'), 3) > 0.6).astype('float32'), 9) > 0.52; zone = dilater(zone, -4)
            clair = 0.80 + 0.25 * (img @ LUMA - flou(img @ LUMA, 8)); m = flou((zone & mats['bande']).astype('float32'), 1.2)[..., None]
            img = img * (1 - m) + (clair[..., None] * np.array([1, 0.985, 0.95])) * m; continue
        x0, y0, x1, y1 = r['rect']; rects = [(x0, y0, x1, y1)] + ([(TAILLE - x1, y0, TAILLE - x0, y1)] if r.get('miroir') else [])
        for a0, b0, a1, b1 in rects:
            m = np.zeros(img.shape[:2], bool); m[b0:b1, a0:a1] = True
            if 'couleur' in r:
                m &= dilater(_cle_couleur(img, r['couleur']) & m, 5)
            if not m.any():
                raise ValueError(f'{code} : rien à effacer pour « {r["nom"]} »')
            marge = 60; bloc = np.s_[max(0, b0 - marge):b1 + marge, max(0, a0 - marge):a1 + marge]; sous = img[bloc]; sm = m[bloc]
            plein = combler_carre(sous, ~sm); fin = sous - flou(sous, 3); grain = np.roll(fin, (0, 37), (0, 1)); grain[np.roll(sm, 37, 1)] = 0
            doux = flou(sm.astype('float32'), 1.0)[..., None]; img[bloc] = np.clip(sous * (1 - doux) + (plein + grain) * doux, 0, 1)
    return img


def lisser_relief(code, normale):
    """Efface du relief les broderies retirées de la couleur."""
    for r in RETOUCHES.get(code, []):
        if r.get('relief'):
            x0, y0, x1, y1 = r['rect']; bloc = np.s_[y0 - 40:y1 + 40, x0 - 40:x1 + 40]; m = np.zeros(normale[bloc].shape[:2], bool); m[40:-40, 40:-40] = True; doux = flou(m.astype('float32'), 2)[..., None]; normale[bloc] = normale[bloc] * (1 - doux) + combler_carre(normale[bloc], ~m) * doux
    return normale


def corps_de(code):
    """Texture de corps d'un avatar : cartes, zones par texel, part de peau et couleur moyenne de la peau."""
    d = lire_avatar(A[code]); zone = zones_du_corps(d); f = np.nonzero(zone >= 0)[0]; carte = rasteriser(d['uv'][d['tri'][f]], TAILLE, zone[f])
    img = charger(code, 'body', 'color')[..., :3]; main = carte == ZONES['main']; mats = {n: carte == z for n, z in ZONES.items()}
    if code == 'm024':   # bandes : manches et épaules seulement, pas la fermeture ni le tee-shirt
        yy, xx = np.mgrid[0:TAILLE, 0:TAILLE]; mats['bande'] = mats['haut'] & ((xx < 0.30 * TAILLE) | (xx > 0.70 * TAILLE) | ((yy > 0.44 * TAILLE) & (yy < 0.48 * TAILLE) & (np.abs(xx - TAILLE / 2) > 0.045 * TAILLE)))
    img = retoucher(code, img, mats); p = np.maximum(peau(img, dilater(main, -6), carte >= 0) * (carte != ZONES['pieds']), main.astype('float32')); lin = lineaire(img)
    return {'d': d, 'zone': zone, 'carte': carte, 'color': img, 'normal': lisser_relief(code, charger(code, 'body', 'normal')[..., :3].copy()), 'spec': charger(code, 'body', 'specular')[..., :3] @ LUMA, 'peau': p, 'teint': lin[dilater(main, -6)].mean(0)}


def tissu(c, zone):
    """Masque du tissu principal d'une zone : hors peau, et proche de la couleur dominante (cordons et fermetures exclus)."""
    m = (c['carte'] == ZONES[zone]) & (c['peau'] < 0.4); lin = lineaire(c['color']); clair = lin @ LUMA; dom = np.median(lin[m], 0)
    if dom.max() < 0.035:   # vêtement noir : la teinte ne dit rien, on écarte seulement ce qui est clair ou vif
        vif = lin.max(2) - lin.min(2); ecart = np.maximum(clair - 0.09, 0) * 8 + np.maximum(vif - 0.06, 0) * 8
    else:
        n = lin / np.maximum(lin.sum(2, keepdims=True), 0.02); ecart = np.linalg.norm(n - dom / dom.sum(), axis=2) * np.minimum(1, clair / 0.02) * 6
    return flou((dilater(m, 3) & (ecart < 1)).astype('float32'), 1.5)


def composer(p, dossier, tampon, qualites=(84, 82, 75)):
    """Écrit les textures du personnage `p` et renvoie clartés moyennes des tissus, part de peau et poids des fichiers."""
    tete, haut, bas, pieds = (p[k] for k in ('tete', 'haut', 'bas', 'pieds')); C = {k: corps_de(k) for k in {tete, haut, bas, pieds}}; H = C[haut]
    couleur, normale, spec, carte, pau = (H[k].copy() for k in ('color', 'normal', 'spec', 'carte', 'peau')); teint = C[tete]['teint']; sources = {'haut': H, 'bas': C[bas], 'pieds': C[pieds]}
    couleurs, tissus = {}, {}
    for nom in ('haut', 'bas', 'pieds'):   # chaque source : peau accordée à la tête, tissu reteint
        c = sources[nom]; img = c['color']
        if nom != 'pieds':
            zone = (c['carte'] == ZONES[nom]) & (c['peau'] < 0.4); m = tissu(c, nom)
            if nom in p.get('sport', []):   # jean ou pantalon de ville -> maille de sport unie
                bord = OURLETS.get(p[nom], TAILLE); zone[bord:] = False; c['peau'][bord:] = np.maximum(c['peau'][bord:], c['carte'][bord:] == ZONES[nom])
                img, c['normal'] = bas_de_sport(img, c['normal'], zone, rvb(p['teintes'][nom])); m = flou(dilater(zone, 3).astype('float32'), 1.5)
            if nom in p.get('plein', []):
                zone = c['carte'] == ZONES[nom]; m = boucher(m, zone); c['peau'] = c['peau'] * ~zone
            if nom in p.get('doublure', []): m = sans_doublure(m, lineaire(img) @ LUMA, zone)
            if nom in p.get('uni', []):     # toile délavée -> tissu uni : on garde les plis, pas les usures
                img = np.clip(flou(img, 40).mean((0, 1)) * (0.9 + 0.35 * (img - flou(img, 10))) * m[..., None] + img * (1 - m[..., None]), 0, 1)
            if nom in p.get('teintes', {}):
                img, _ = teinter(img, m, rvb(p['teintes'][nom]))
            tissus[nom] = m
        if not np.allclose(c['teint'], teint):
            img = accorder_peau(img, c['peau'], teint)
        couleurs[nom] = img
    couleur = couleurs['haut'].copy(); masque_h = tissus['haut'].copy(); masque_b = np.zeros_like(masque_h)
    for nom in ('bas', 'pieds'):
        c = sources[nom]; vise = c['carte'] == ZONES[nom]
        if c is not H or nom == 'bas':
            m = dilater(vise, 10) & ~(dilater((H['carte'] == ZONES['haut']) | (H['carte'] == ZONES['main']), 1)) if c is not H else vise
            couleur[m] = couleurs[nom][m]; normale[m] = c['normal'][m]; spec[m] = c['spec'][m]; pau[m] = c['peau'][m]; masque_h[m] = 0; carte[m] = np.where(vise[m], ZONES[nom], carte[m])
            if nom == 'bas': masque_b[m] = tissus[nom][m]
            else: masque_b[m] = 0
    # Rugosité tirée du spéculaire : peau légèrement satinée, tissu mat, chaussures entre les deux.
    r_tissu = np.clip(0.93 - 0.35 * spec, 0.72, 0.95); r_peau = np.clip(0.60 - 0.55 * spec, 0.40, 0.62); r = r_tissu * (1 - pau) + r_peau * pau; r[carte == ZONES['pieds']] = np.clip(0.72 - 0.6 * spec, 0.35, 0.75)[carte == ZONES['pieds']]
    valide = carte >= 0; r = combler(np.repeat(r[..., None], 3, 2), valide)[..., 0]
    d = C[tete]['d']; ft = np.nonzero(d['noms'][d['mat']] == 'tete')[0]; tr = d['tri'][ft]; ct = rasteriser(d['uv'][tr], TAILLE); tc = retoucher(f'{tete}-tete', charger(tete, 'head', 'color')[..., :3], {}); tn = charger(tete, 'head', 'normal')[..., :3]; ts = charger(tete, 'head', 'specular')[..., :3] @ LUMA
    oeil = d['poids'][d['coins'][tr]][:, :, [OS.index('LEye'), OS.index('REye')]].sum((1, 2)) > 1.5; yeux = np.isin(ct, np.nonzero(oeil)[0]); rt = np.clip(0.60 - 0.55 * ts, 0.38, 0.64); rt[yeux] = 0.12
    t0, t1 = int(0.36 * TAILLE), int(0.46 * TAILLE); joue = np.median(lineaire(np.concatenate([tc[t0:t1, int(a * TAILLE):int((a + 0.06) * TAILLE)].reshape(-1, 3) for a in (0.40, 0.54)])), 0); gains = teint_naturel(joue)
    lt = lineaire(tc); rouge = lt[..., 0] / np.maximum(lt[..., 2], 1e-3); chair = np.clip((lt @ LUMA - 0.12 * (joue @ LUMA)) / (0.25 * (joue @ LUMA)), 0, 1) * np.clip((rouge - 1.6) / 0.6, 0, 1) * ~yeux; chair = flou(chair.astype('float32'), 2); tc = appliquer_teint(tc, chair, gains); couleur = appliquer_teint(couleur, pau, gains)
    rt = np.where(yeux, rt, np.maximum(rt, 0.80) * (1 - chair) + rt * chair)   # cheveux et sourcils : mats
    if p.get('gris'):
        tc = grisonner(tc, C[tete]['teint'], p['gris'], ~yeux)
    couleur = combler(couleur, valide); greffe = p.get('greffe')
    if greffe:   # cou et buste d'un autre avatar : son morceau de tête est rangé dans un coin libre de l'image du corps
        x0, y0, k = greffe['uv']; gd = charger(greffe['de'], 'head', 'color')[..., :3]; gd = appliquer_teint(srvb(lineaire(gd) * (teint / C[greffe['de']]['teint'])).astype('float32'), np.ones(gd.shape[:2]), gains)   # même correction que la peau du corps : aucun raccord
        bande = np.s_[int(0.595 * TAILLE):int(0.625 * TAILLE), int(0.30 * TAILLE):int(0.70 * TAILLE)]; ombre = np.median(lineaire(tc[bande]).reshape(-1, 3), 0) / np.median(lineaire(gd[bande]).reshape(-1, 3), 0); part = np.clip((0.735 - np.arange(TAILLE) / TAILLE) / 0.115, 0, 1)[:, None, None]
        gd = srvb(lineaire(gd) * ombre ** part).astype('float32')   # l'ombre du menton se prolonge et s'efface sur le buste
        X0, Y0, X1, Y1 = (int(q * TAILLE) for q in greffe['boite']); yy, xx = np.mgrid[Y0:Y1, X0:X1]; sx = np.clip(((xx / TAILLE - x0) / k * TAILLE).astype(int), 0, TAILLE - 1); sy = np.clip(((yy / TAILLE - y0) / k * TAILLE).astype(int), 0, TAILLE - 1)
        couleur[Y0:Y1, X0:X1] = gd[sy, sx]; normale[Y0:Y1, X0:X1] = charger(greffe['de'], 'head', 'normal')[..., :3][sy, sx]; r[Y0:Y1, X0:X1] = 0.55; masque_h[Y0:Y1, X0:X1] = 0; masque_b[Y0:Y1, X0:X1] = 0
    if p.get('bouche'): tc[int(0.585 * TAILLE):, :int(0.175 * TAILLE)] *= 0.12      # dents et gencives dans l'ombre : entre les lèvres, une ligne sombre
    tc = combler(tc, ct >= 0); masque_h, masque_b = etendre(masque_h, valide), etendre(masque_b, valide)
    if greffe: masque_h[Y0:Y1, X0:X1] = 0; masque_b[Y0:Y1, X0:X1] = 0      # la peau greffée n'est pas un tissu
    large = lambda g, dr: np.concatenate([reduire(g), reduire(dr)], 1)
    n = large(tn, normale) * 2 - 1; n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-6)
    zero = np.zeros((TAILLE, TAILLE), 'float32'); orm = np.stack([large(zero[..., None], masque_h[..., None])[..., 0], large(rt[..., None], r[..., None])[..., 0], large(zero[..., None], masque_b[..., None])[..., 0]], 2)
    final = large(tc, couleur); lin = lineaire(final) @ LUMA; clartes = [float(np.average(lin, weights=orm[..., k] ** 2 + 1e-9)) for k in (0, 2)]
    poids = {'color': encoder(final, dossier / 'color.webp', qualites[0], tampon), 'normal': encoder(n * 0.5 + 0.5, dossier / 'normal.webp', qualites[1], tampon), 'orm': encoder(reduire(orm), dossier / 'orm.webp', qualites[2], tampon)}
    if (d['noms'][d['mat']] == 'cheveux').any():
        m = charger(tete, 'opacity', 'color'); c, a = retoucher(f'{tete}-meches', m[..., :3], {}), m[..., 3]
        if p.get('boucles'):   # le haut de l'image de la tête porte les cheveux peints sur le crâne
            y0, y1, x0, x1 = (int(q * TAILLE) for q in (0.05, 0.2, 0.08, 0.3)); c, a = boucles(c, a, lineaire(tc[y0:y1, x0:x1]).reshape(-1, 3).mean(0), p['boucles'] == 'rompues')
        if p.get('gris'):
            c = grisonner(c, None, p['gris'], np.ones_like(a, bool))
        c = combler(c, a > 0.55); poids['cheveux'] = encoder(reduire(c), dossier / 'cheveux.webp', 72, tampon, alpha=reduire(a[..., None])[..., 0], option=('-exact', '-alpha_q', '60'))
    return {'clartes': [round(x, 4) for x in clartes], 'octets': poids, 'zones': {k: C[k]['zone'] for k in C}}


def grisonner(img, teint, force, zone):
    """Cheveux poivre et sel : désature et éclaircit ce qui n'est pas de la peau."""
    lin = lineaire(img); clair = lin @ LUMA; n = lin / np.maximum(lin.sum(2, keepdims=True), 1e-3)
    if teint is None:
        m = np.ones_like(clair)
    else:
        m = np.clip((np.median(clair[clair > 0.2]) * 0.42 - clair) / 0.05, 0, 1); yy = np.mgrid[0:img.shape[0], 0:img.shape[1]][0] / img.shape[0]; m = m * np.clip((0.5 - yy) / 0.05, 0, 1); xx = np.abs(np.mgrid[0:img.shape[0], 0:img.shape[1]][1] / img.shape[1] - 0.5); m = m * np.clip(np.maximum((xx - 0.17) / 0.04, (0.2 - yy) / 0.04), 0, 1)
        L, C = np.mgrid[0:img.shape[0], 0:img.shape[1]]; m = np.maximum(m, (L > 0.69 * img.shape[0]) & (C > 0.5 * img.shape[1]))   # chignon, rangé en bas à droite de l'image
    m = flou((m * zone).astype('float32'), 1.5) * force; gris = np.clip(clair * 1.9 + 0.035, 0, 1)[..., None] * np.array([1.0, 0.975, 0.94])
    return srvb(lin * (1 - m[..., None]) + gris * m[..., None]).astype('float32')
