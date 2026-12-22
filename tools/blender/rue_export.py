"""Écrit la rue pour le jeu : lumiere.png (quatre cartes grises en carré) et rue.bin (maillages compacts, compressés).

rue.bin = gzip( longueur de l'en-tête (uint32) + en-tête JSON + tableaux alignés sur 4 octets ). Relu par js/ui/street-load.js.
Positions sur 16 bits, normales et teintes sur 8, UV sur 16 : au rendu, moins de 30 octets par sommet."""
import gzip
import json
import struct

import numpy as np

PLEIN = (1.35, 1.25, 2.6, 1.6)           # valeur de 255 pour chaque éclairage : ciel, soleil, lampes, vitrines
UV_PAR_CARREAU = 5000                    # pas d'UV0
VERS_JEU = np.array([-1.0, 1.0, -1.0])   # (u, v, w) -> Three.js


def code(v):
    """Lumière linéaire -> octet, en racine carrée : les noirs gardent leur finesse."""
    return np.round(np.sqrt(np.clip(np.asarray(v) / np.array(PLEIN), 0, 1)) * 255).astype(np.uint8)


def moyenne_lisse(t, faces, coins):
    """Même point, même normale : même lumière. Efface les facettes des surfaces courbes. coins : (faces, 4, 4)."""
    ids = np.array([i for f in faces for i in f])
    val = np.concatenate([coins[k, :len(f)] for k, f in enumerate(faces)])
    cle = np.round(np.concatenate((t['p'][ids] * 2000, t['n'][ids] * 60), 1)).astype(np.int64)
    _, inv = np.unique(cle, axis=0, return_inverse=True)
    inv = inv.ravel()
    n = np.bincount(inv)
    moy = np.stack([np.bincount(inv, val[:, c]) / n for c in range(4)], 1)[inv]
    out = np.zeros((len(t['p']), 4), np.float32)
    out[ids] = moy
    return out


def compact(t, lumiere, uv1, extra=None):
    """Quantifie et fond les sommets identiques. Renvoie (en-tête, liste de tableaux)."""
    uv = t['uv'].copy()
    for f in t['faces']:                                       # la texture se répète : on retire les tours entiers
        q = list(f)
        uv[q] -= np.floor(uv[q].min(0) + 1e-6)
    p = t['p'] * VERS_JEU
    bas, haut = p.min(0), p.max(0)
    pas = np.maximum((haut - bas) / 65535, 1e-9)
    cols = [np.round((p - bas) / pas).astype(np.uint16), np.round(np.clip(uv * UV_PAR_CARREAU, 0, 65535)).astype(np.uint16),
            np.round(uv1 * 32767).astype(np.int16).view(np.uint16), np.round(t['n'] * VERS_JEU * 127).astype(np.int8).view(np.uint8),
            np.round(np.sqrt(np.clip(t['teinte'], 0, 1)) * 255).astype(np.uint8), lumiere.astype(np.uint8),
            np.stack((t['mat'][:, 0], t['mat'][:, 1], np.round(np.clip(t['mat'][:, 2], 0, 1) * 255), np.round(t['mat'][:, 3] * 255)), 1).astype(np.uint8)]
    if extra is not None:
        cols.append(extra.astype(np.uint8))
    tout = np.concatenate([c.reshape(len(p), -1).astype(np.int32) for c in cols], 1)
    _, premier, inv = np.unique(tout, axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    ordre = np.argsort(premier)                                # l'ordre de construction : meilleure compression, meilleur cache
    rang = np.empty_like(ordre)
    rang[ordre] = np.arange(len(ordre))
    garde = premier[ordre]
    tri = []
    for f in t['faces']:
        i = [int(rang[inv[k]]) for k in f]
        tri += [i[0], i[1], i[2]] + ([i[0], i[2], i[3]] if len(i) == 4 else [])
    noms = ['position', 'uv', 'uv1', 'normal', 'teinte', 'lumiere', 'mat'] + (['membre'] if extra is not None else [])
    index = np.array(tri, np.uint32)
    return dict(sommets=len(garde), triangles=len(tri) // 3, bas=[round(float(x), 5) for x in bas], pas=[float(x) for x in pas]), [(n, c.reshape(len(p), -1)[garde]) for n, c in zip(noms, cols)] + [('index', index)]


def ecrit(chemin, maillages, donnees):
    """maillages : { nom : (en-tête, tableaux) }. Les composantes sont rangées par colonnes : gzip y gagne un tiers."""
    entete, corps, place = dict(donnees, maillages={}), [], 0
    for nom, (e, tableaux) in maillages.items():
        e['tableaux'] = {}
        for n, a in tableaux:
            a = np.ascontiguousarray(a)
            octets = a.T.tobytes() if a.ndim > 1 else a.tobytes()
            e['tableaux'][n] = dict(type={'uint8': 'u8', 'uint16': 'u16', 'uint32': 'u32'}[a.dtype.name], n=int(a.shape[1]) if a.ndim > 1 else 1, a=place)
            octets += b'\0' * (-len(octets) % 4)
            corps.append(octets)
            place += len(octets)
        entete['maillages'][nom] = e
    j = json.dumps(entete, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    brut = struct.pack('<I', len(j)) + j + b''.join(corps)
    with open(chemin, 'wb') as f:
        f.write(gzip.compress(brut, 9, mtime=0))
    return len(brut)
