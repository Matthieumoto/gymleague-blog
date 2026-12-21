# Prépare les matières souples : lit les cartes 1K d'ambientCG, écrit des PNG 8 bits, mesure les teintes.
# Usage : python3 -I souples.py <téléchargements> <dossier PNG de sortie> [surface…]    Puis : encode.sh. Sources : SOURCES.txt.
import os, sys
import site; sys.path[:0] = [os.path.dirname(os.path.abspath(__file__))]; sys.path.append(site.getusersitepackages())   # python -I ne les ajoute pas
import numpy as np
from PIL import Image
SRC, OUT, CHOIX = sys.argv[1], sys.argv[2], sys.argv[3:]

def carte(a, m):
    im = Image.open(f'{SRC}/souple-{a}/{a}_1K-JPG_{m}.jpg')
    return np.asarray(im.convert('RGB' if m in ('Color', 'NormalGL') else 'L')).astype(np.float64)
def gris(x): return x if x.ndim == 2 else x[..., 0] * 0.2126 + x[..., 1] * 0.7152 + x[..., 2] * 0.0722
def z(x): return (x - x.mean()) / (x.std() + 1e-9)
def flou(h, s):                                   # flou gaussien périodique : ne crée jamais de couture
    fy = np.fft.fftfreq(h.shape[0])[:, None]; fx = np.fft.rfftfreq(h.shape[1])[None]
    return np.fft.irfft2(np.fft.rfft2(h) * np.exp(-2 * (np.pi * s) ** 2 * (fx ** 2 + fy ** 2)), s=h.shape)
def taille(x, w, h=None):                         # réduction avec bords repliés, pour garder la répétition
    h = h or w; H, W = x.shape[:2]; p = 16
    y = np.pad(x, ((p, p), (p, p)) + ((0, 0),) * (x.ndim - 2), mode='wrap')
    box = (p, p, p + W, p + H)
    f = lambda c: np.asarray(Image.fromarray(c.astype(np.float32)).resize((w, h), Image.LANCZOS, box=box)).astype(np.float64)
    return f(y) if y.ndim == 2 else np.stack([f(y[..., k]) for k in range(3)], -1)
def vec(n): return n / 127.5 - 1
def unit(v): return v / np.linalg.norm(v, axis=-1, keepdims=True)
def force(v, k): return unit(v * np.array([1, 1, 1]) * np.stack([np.full(v.shape[:2], 1.0) * k, np.full(v.shape[:2], 1.0) * k, np.ones(v.shape[:2])], -1))
def ajoute(a, b): return unit(np.stack([a[..., 0] + b[..., 0], a[..., 1] + b[..., 1], a[..., 2] * b[..., 2]], -1))
def cavite(h, s, k): return np.clip(1 - k * np.clip(z(flou(h, s) - h), 0, 3) / 3, 0, 1)
def lisse(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def teinte(l, rgb): return np.stack([l * c for c in rgb], -1)

def ecrit(nom, color, n, ao, rough, tc, tn, to):
    c = taille(color, tc) if color.shape[0] != tc else color
    v = unit(taille(n, tn)) if n.shape[0] != tn else n
    orm = np.stack([ao * 255, rough * 255, np.zeros_like(ao)], -1)
    o = taille(orm, to) if orm.shape[0] != to else orm
    d = f'{OUT}/{nom}'; os.makedirs(d, exist_ok=True)
    for f, x in (('color', c), ('normal', (v + 1) * 127.5), ('orm', o)):
        Image.fromarray(np.clip(np.rint(x), 0, 255).astype(np.uint8)).save(f'{d}/{f}.png')
    g = gris(c); print(f'{nom:14s} luminosité moy {g.mean():.0f} p1 {np.percentile(g,1):.0f} p99 {np.percentile(g,99):.0f} | rugosité {rough.mean():.2f} ({np.percentile(rough,1):.2f}-{np.percentile(rough,99):.2f}) | occlusion {ao.mean():.2f} min {ao.min():.2f} | relief {np.degrees(np.arccos(np.clip(v[...,2],-1,1))).mean():.1f} deg')

def cuir_noir():
    h = carte('Leather037', 'Displacement'); r = carte('Leather037', 'Roughness') / 255
    n = force(vec(carte('Leather037', 'NormalGL')), 1.85)
    l = 46 + 4.0 * np.clip(z(h), -2.4, 1.2)
    ecrit('cuir-noir', teinte(l, (1.0, 0.99, 1.0)), n, cavite(h, 8, 0.55), np.clip(0.42 + (r - r.mean()) * 1.5, 0, 1), 512, 512, 512)

def cuir_use():
    d2 = lambda x: np.tile(taille(x, 512), (2, 2) + (1,) * (x.ndim - 2))
    grain = d2(carte('Leather037', 'Displacement')); ng = unit(d2(vec(carte('Leather037', 'NormalGL'))))
    hc = d2(carte('Leather007', 'Displacement')); nc = unit(d2(vec(carte('Leather007', 'NormalGL'))))
    hm = carte('Leather014', 'Displacement'); rm = carte('Leather014', 'Roughness'); nm = vec(carte('Leather014', 'NormalGL'))
    zone = lisse(-1.1, 1.9, -z(flou(hm, 22)))                       # là où le cuir d'origine est le plus creusé : zones d'usure
    fissure = lisse(0.9, 2.3, z(flou(hc, 9) - hc)) * (0.22 + 0.78 * zone)
    griffe = lisse(148, 190, rm)
    voile = z(flou(gris(carte('Leather014', 'Color')), 30))
    l = 47 + 2.4 * np.clip(z(grain), -2.4, 1.5) + 2.0 * voile + 4.5 * zone
    c = teinte(l, (1.02, 1.0, 0.985))
    toile = np.array([142, 135, 126.]); cuirpale = np.array([100, 96, 91.])
    c = c + (cuirpale - c) * (0.75 * griffe)[..., None]; c = c + (toile - c) * (0.80 * fissure)[..., None]
    n = ajoute(ajoute(force(ng, 1.6), force(nm, 1.8)), unit(nc * np.stack([3.8 * (0.15 + zone)] * 2 + [np.ones_like(zone)], -1)))
    ro = np.clip(0.56 + 0.10 * zone - 0.03 * z(grain) + 0.24 * np.maximum(griffe, fissure), 0, 0.98)
    ao = cavite(grain, 8, 0.30) * (1 - 0.45 * fissure)
    ecrit('cuir-use', c, n, ao, ro, 1024, 512, 512)

def caoutchouc():
    N = 1024; big = 2731                                              # nappe ramenée à 0,375 m : granulés de 1 à 4 mm, comme un vrai sol de salle
    def dalle(x):
        t = np.tile(x, (3, 3) + (1,) * (x.ndim - 2))[:big, :big]
        f = lambda k: np.asarray(Image.fromarray(k.astype(np.float32)).resize((N, N), Image.LANCZOS)).astype(np.float64)
        return f(t) if t.ndim == 2 else np.stack([f(t[..., i]) for i in range(3)], -1)
    s = dalle(carte('Rubber001', 'Color')); h = dalle(carte('Rubber001', 'Displacement')); r = dalle(carte('Rubber001', 'Roughness')) / 255
    n = unit(dalle(vec(carte('Rubber001', 'NormalGL')))); n = force(n, 1.7)
    g = gris(s); c = g[..., None] * 0.88 + s * 0.12
    c = 32 + 84 * (1 - np.exp(-c / 88))                          # pointes de gris adoucies : moucheté, pas scintillant
    i = np.arange(N) + 0.5; dx = np.minimum(i, N - i)[None].repeat(N, 0); dy = dx.T; bord = np.minimum(dx, dy)   # distance au joint, 1 px = 1 mm
    creux = 1 - lisse(1.0, 4.0, bord)
    pente = np.exp(-((bord - 2.4) / 1.3) ** 2) * 0.75
    sx = np.where(np.arange(N) < N / 2, -1.0, 1.0)[None].repeat(N, 0); versx = dx <= dy
    nj = unit(np.stack([np.where(versx, sx, 0) * pente, np.where(versx, 0, -sx.T) * pente, np.ones_like(pente)], -1))
    n = ajoute(n, nj)
    c = c * (1 - 0.62 * creux)[..., None]
    ao = cavite(h, 5, 0.35) * (1 - 0.6 * creux)
    ecrit('caoutchouc', c, n, ao, np.clip(0.80 + (r - r.mean()) * 1.0 + 0.12 * creux, 0, 1), 1024, 1024, 512)

def mousse():
    h = carte('Rubber004', 'Displacement'); g = gris(carte('Rubber004', 'Color')); r = carte('Rubber004', 'Roughness') / 255
    l = 45 + 4.0 * np.clip(z(h), -3, 1.3) + 1.5 * np.clip(z(g), -2, 2)
    n = force(vec(carte('Rubber004', 'NormalGL')), 2.4)
    ecrit('mousse-grip', teinte(l, (1, 1, 1.01)), n, cavite(h, 5, 0.40), np.clip(0.88 + (r - r.mean()), 0, 1), 512, 512, 512)

def carre(x, w=724):                                                  # nappe 724 × 1024 ramenée au carré par fondu sur 300 lignes
    b = x.shape[0] - w; m = x.mean(axis=(0, 1), keepdims=True); y = x - m; o = y[:w].copy()
    a = lisse(0, b, np.arange(b) + 0.5).reshape((-1,) + (1,) * (x.ndim - 1))
    lo = lambda q: np.stack([flou(q[..., k], 10) for k in range(q.shape[-1])], -1) if q.ndim == 3 else flou(q, 10)
    bas = lo(y); fin = y - bas
    o[:b] = a * bas[:b] + (1 - a) * bas[w:] + np.sqrt(a) * fin[:b] + np.sqrt(1 - a) * fin[w:]
    return o + m

def drap():
    c = carre(carte('Fabric001', 'Color')); h = carre(carte('Fabric001', 'Displacement')); r = carre(carte('Fabric001', 'Roughness')) / 255
    n = force(unit(carre(vec(carte('Fabric001', 'NormalGL')))), 1.5)
    e = c - c.mean(axis=(0, 1)); c = np.array([190, 185, 175.]) + gris(e)[..., None] * 0.8 + e * 0.2
    ecrit('drap', c, n, cavite(h, 6, 0.35), np.clip(0.92 + (r - r.mean()) * 2, 0, 1), 512, 512, 512)

def tapis():
    s = carte('Carpet012', 'Color'); h = carte('Carpet012', 'Displacement'); g = gris(s)
    c = g[..., None] * 0.92 + s * 0.08; c = c - 0.6 * (flou(g, 40) - g.mean())[..., None]; c = (23 + 0.62 * c) * np.array([0.98, 0.99, 1.04])
    a = carte('Carpet012', 'AmbientOcclusion') / 255; r = carte('Carpet012', 'Roughness') / 255
    n = vec(carte('Carpet012', 'NormalGL')); n = unit(np.stack([n[..., k] - 0.7 * (flou(n[..., k], 40) - n[..., k].mean()) for k in (0, 1)] + [n[..., 2]], -1))   # adoucit les grandes plaques qui trahiraient la répétition
    ecrit('tapis-entree', c, n, np.clip(0.35 + 0.65 * a, 0, 1), np.clip(0.95 + (r - r.mean()), 0, 1), 512, 512, 512)

FAIRE = {'cuir-noir': cuir_noir, 'cuir-use': cuir_use, 'caoutchouc': caoutchouc, 'mousse-grip': mousse, 'drap': drap, 'tapis-entree': tapis}
for nom, f in FAIRE.items():
    if not CHOIX or nom in CHOIX: f()
