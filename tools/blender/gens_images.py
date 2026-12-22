"""Images des personnages (numpy seul) : lecture TGA, tri des zones (peau, tissu, chaussures), teintes, nettoyage des
motifs, cartes couleur / normale / rugosité, encodage WebP par cwebp. Valeurs sRVB entre 0 et 1, ligne 0 en haut."""
import subprocess
from pathlib import Path

import numpy as np

LUMA = np.array([0.2126, 0.7152, 0.0722])


def lire_tga(chemin):
    """TGA non compressé 24 ou 32 bits -> tableau (h, l, 3 ou 4) entre 0 et 1."""
    b = Path(chemin).read_bytes(); idl, _, genre = b[0], b[1], b[2]; l, h, bits, desc = b[12] | b[13] << 8, b[14] | b[15] << 8, b[16], b[17]
    if genre != 2 or bits not in (24, 32) or not (0 < l <= 4096 and 0 < h <= 4096):
        raise ValueError(f'TGA inattendu : {chemin}')
    n = bits // 8; a = np.frombuffer(b, 'uint8', l * h * n, 18 + idl).reshape(h, l, n).astype('float32') / 255
    if not desc & 0x20:
        a = a[::-1]
    return np.concatenate([a[..., 2::-1], a[..., 3:]], axis=2)


def reduire(a, facteur=2):
    h, l = a.shape[0] // facteur, a.shape[1] // facteur
    return a[:h * facteur, :l * facteur].reshape(h, facteur, l, facteur, -1).mean((1, 3)).reshape(h, l, *a.shape[2:])


def lineaire(c):
    return np.where(c <= 0.04045, c / 12.92, ((np.maximum(c, 0) + 0.055) / 1.055) ** 2.4)


def srvb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def flou(a, rayon):
    """Flou à peu près gaussien : trois moyennes glissantes. `rayon` en pixels (écart type)."""
    if rayon < 0.5:
        return a
    k = max(1, int(round(rayon * 1.0))); out = np.asarray(a, 'float32')
    for _ in range(3):
        for axe in (0, 1):
            m = np.moveaxis(out, axe, 0); plein = np.concatenate([np.repeat(m[:1], k + 1, 0), m, np.repeat(m[-1:], k, 0)], 0); s = np.cumsum(plein, 0, dtype='float64')
            out = np.moveaxis(((s[2 * k + 1:] - s[:-2 * k - 1]) / (2 * k + 1)).astype('float32'), 0, axe)
    return out


def dilater(m, n):
    """Masque booléen élargi de n pixels (rétréci si n < 0)."""
    if n < 0:
        return ~dilater(~m, -n)
    m = m.copy()
    for _ in range(n):
        p = m.copy(); p[1:] |= m[:-1]; p[:-1] |= m[1:]; p[:, 1:] |= m[:, :-1]; p[:, :-1] |= m[:, 1:]; m = p
    return m


def combler(image, valide):
    """Remplit les texels non valides depuis leurs voisins, par pyramide (évite les coutures noires dans les mipmaps)."""
    c, w = (image * valide[..., None]).astype('float32'), valide.astype('float32'); etages = [(c, w)]
    while min(w.shape) > 1:
        c, w = reduire(c) * 4, reduire(w[..., None])[..., 0] * 4; etages.append((c, w))
    plein = etages[-1][0] / np.maximum(etages[-1][1], 1e-6)[..., None]
    for c, w in reversed(etages[:-1]):
        haut = np.repeat(np.repeat(plein, 2, 0), 2, 1)[:c.shape[0], :c.shape[1]]; plein = np.where(w[..., None] > 0, c / np.maximum(w, 1e-6)[..., None], haut)
    return np.where(valide[..., None], image, plein).astype('float32')


def rasteriser(uv, taille, valeurs=None):
    """Triangles UV (n, 3, 2) -> image des numéros (ou valeurs) par texel ; -1 hors des triangles."""
    carte = np.full((taille, taille), -1, 'int32'); p = uv * taille - 0.5
    for i, t in enumerate(p):
        x0, y0 = np.floor(t.min(0)).astype(int) - 1; x1, y1 = np.ceil(t.max(0)).astype(int) + 1
        x0, y0, x1, y1 = max(0, x0), max(0, y0), min(taille - 1, x1), min(taille - 1, y1)
        if x1 < x0 or y1 < y0:
            continue
        (ax, ay), (bx, by), (cx, cy) = t; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-9:
            continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); u = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / d; v = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / d
        e = 0.75 / max(1e-6, np.sqrt(abs(d))); dedans = (u >= -e) & (v >= -e) & (u + v <= 1 + e)
        carte[y0:y1 + 1, x0:x1 + 1][dedans] = i if valeurs is None else valeurs[i]
    return carte


def teinter(image, masque, teinte, reference=None):
    """Remplace la couleur d'un tissu en gardant ses plis : teinte × (clarté / clarté moyenne). Sortie : image, clarté."""
    lin = lineaire(image); clarte = lin @ LUMA; ref = float(np.average(clarte, weights=masque + 1e-9)) if reference is None else reference
    neuf = lineaire(np.asarray(teinte, float)) * (clarte / max(ref, 1e-4))[..., None]
    return srvb(lin * (1 - masque[..., None]) + np.clip(neuf, 0, 1) * masque[..., None]).astype('float32'), ref


def accorder_peau(image, masque, cible):
    """Accorde la peau d'un corps à celle d'un autre avatar : même moyenne par canal, relief et veines conservés."""
    lin = lineaire(image); moyenne = np.array([np.average(lin[..., k], weights=masque + 1e-9) for k in range(3)]); gain = np.asarray(cible) / np.maximum(moyenne, 1e-4)
    return srvb(lin * (1 - masque[..., None]) + np.clip(lin * gain, 0, 1) * masque[..., None]).astype('float32')


def teint_naturel(joue):
    """Gains par canal qui ramènent un teint photographié trop orangé vers des rapports de peau réels, à clarté égale."""
    r, v, b = np.maximum(joue, 1e-4); rv, rb = 1.55 + (r / v - 1.55) * 0.55, 2.3 + (r / b - 2.3) * 0.38; neuf = np.array([r, r / min(rv, r / v), r / min(rb, r / b)]); neuf *= (joue @ LUMA) / (neuf @ LUMA)
    return neuf / joue


def appliquer_teint(image, masque, gains):
    lin = lineaire(image)
    return srvb(lin * (1 + (gains - 1) * masque[..., None])).astype('float32')


def peau(image, main, zone):
    """Part de peau (0 à 1) dans `zone`, d'après la teinte des mains de la même texture."""
    lin = lineaire(image); s = lin.sum(2, keepdims=True) + 1e-4; chroma = lin / s; ref = np.median(chroma[main], 0); clair = np.median(s[..., 0][main])
    ecart = np.linalg.norm(chroma - ref, axis=2); lum = np.abs(np.log(np.maximum(s[..., 0], 1e-3) / clair))
    brut = (ecart < 0.11) & (lum < 1.6) & zone; net = flou(brut.astype('float32'), 5) > 0.5; net = net | (dilater(dilater(net, 24), -20) & (ecart < 0.19) & (lum < 1.9))   # ombres et rougeurs entre deux zones sûres
    return flou((net & zone).astype('float32'), 1.2)


def encoder(image, chemin, qualite, tampon, sans_perte=False, alpha=None, option=()):
    """Écrit un WebP avec cwebp en passant par un fichier PAM temporaire."""
    a = np.clip(image, 0, 1); a = a if alpha is None else np.concatenate([a, alpha[..., None]], 2); h, l, n = a.shape
    octets = (a * 255 + 0.5).astype('uint8').tobytes(); tampon = Path(tampon); tampon.mkdir(parents=True, exist_ok=True); pam = tampon / (Path(chemin).stem + '.pam')
    pam.write_bytes(f'P7\nWIDTH {l}\nHEIGHT {h}\nDEPTH {n}\nMAXVAL 255\nTUPLTYPE {"RGB_ALPHA" if n == 4 else "RGB"}\nENDHDR\n'.encode() + octets)
    Path(chemin).parent.mkdir(parents=True, exist_ok=True)
    cmd = ['cwebp', '-quiet', '-m', '6', *(['-lossless'] if sans_perte else ['-q', str(qualite), '-sharp_yuv']), *option, str(pam), '-o', str(chemin)]
    subprocess.run(cmd, check=True); pam.write_bytes(b'')
    return Path(chemin).stat().st_size
