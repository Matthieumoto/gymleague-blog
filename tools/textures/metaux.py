# Prépare les cinq métaux : couleur (sRGB), normale (OpenGL), orm (R occlusion, V rugosité, B métal, linéaire).
# Usage : python3 -I metaux.py <téléchargements> <dossier PNG de sortie> [surface…]    Puis : encode.sh. Sources : SOURCES.txt.
import os, subprocess, sys
import site; sys.path[:0] = [os.path.dirname(os.path.abspath(__file__))]; sys.path.append(site.getusersitepackages())   # python -I ne les ajoute pas
import numpy as np

SRC, OUT, CHOIX = sys.argv[1], sys.argv[2], sys.argv[3:]

def lire(ident, carte):
    f = os.path.join(SRC, f'metaux-{ident}', f'{ident}_1K-JPG_{carte}.jpg')
    brut = subprocess.run(['magick', f, '-depth', '8', '-type', 'TrueColor', 'rgb:-'], check=True, capture_output=True).stdout
    return np.frombuffer(brut, np.uint8).reshape(1024, 1024, 3).astype(np.float64) / 255

def ecrire(surface, carte, img):
    d = os.path.join(OUT, surface); os.makedirs(d, exist_ok=True)
    h, w, _ = img.shape
    data = np.round(np.clip(img, 0, 1) * 255).astype(np.uint8).tobytes()
    subprocess.run(['magick', '-size', f'{w}x{h}', '-depth', '8', 'rgb:-', '-strip', os.path.join(d, f'{carte}.png')], input=data, check=True)

lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - 0.055)
gris = lambda c: c @ np.array([0.2126, 0.7152, 0.0722])
marche = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
moitie = lambda a: (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4
pile = lambda r, v, b: np.stack([r, v, b], -1)
norme = lambda h: (h - h.mean()) / h.std()

def flou(h, sigma):  # gaussien périodique : la répétition reste sans couture
    n = h.shape[0]; f = np.fft.fftfreq(n)
    g = np.exp(-2 * (np.pi * sigma) ** 2 * (f[:, None] ** 2 + f[None, :] ** 2))
    return np.fft.ifft2(np.fft.fft2(h) * g).real

def flou_x(h, sigma):  # flou le long des lignes de brossage seulement (axe horizontal, périodique)
    f = np.fft.fftfreq(h.shape[1]); return np.fft.ifft(np.fft.fft(h, axis=1) * np.exp(-2 * (np.pi * sigma * f) ** 2)[None, :], axis=1).real

def grain(n, onde, graine):  # bruit périodique centré sur une longueur d'onde (pixels)
    b = np.random.default_rng(graine).standard_normal((n, n))
    return norme(flou(b, onde / 5) - flou(b, onde / 2.2))

def pentes(h): return (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
def normale(h, force=None, facteur=None):  # force = pente moyenne quadratique visée
    dx, dy = pentes(h)
    k = facteur if facteur is not None else force / np.sqrt((dx ** 2 + dy ** 2).mean())
    v = pile(-dx * k, dy * k, np.ones_like(h))  # dy image vers le bas : +dy donne le vert OpenGL
    return v / np.linalg.norm(v, axis=-1, keepdims=True) * 0.5 + 0.5

def creux(h, sigma, k): return np.clip(1 - np.clip(flou(h, sigma) - h, 0, None) * k, 0.35, 1)

def controle_gl(ident):  # la normale recalculée doit aller dans le sens de NormalGL, pas de NormalDX
    dx, dy = pentes(lire(ident, 'Displacement')[..., 0])
    for c in ('NormalGL', 'NormalDX'):
        n = lire(ident, c)
        print(ident, c, 'corr R %.3f  corr V %.3f' % (np.corrcoef(-dx.ravel(), n[..., 0].ravel())[0, 1], np.corrcoef(dy.ravel(), n[..., 1].ravel())[0, 1]))

def acier():
    c, h, r = lire('Metal009', 'Color'), lire('Metal009', 'Displacement')[..., 0], lire('Metal009', 'Roughness')[..., 0]
    g = gris(lin(c)); rel = (g / g.mean()) ** 1.5
    col = np.clip(0.50 * rel, 0, 1)[..., None] * np.array([0.995, 1.0, 1.012])
    ecrire('acier-brosse', 'color', srgb(pile(*(moitie(col[..., i]) for i in range(3)))))
    hm = moitie(h); hp = norme(hm - flou(hm, 12))
    lignes = norme(flou_x(hp, 7)) + 0.12 * hp  # ne garde que le brossage : pas de bosses
    ecrire('acier-brosse', 'normal', normale(lignes, force=0.07))
    rr = moitie(r); ru = np.clip(0.37 + (rr - rr.mean()) * 1.7, 0.2, 0.65)
    ecrire('acier-brosse', 'orm', pile(creux(norme(lignes), 3, 0.05), ru, np.ones_like(ru)))

def chrome():  # moletage fabriqué : aucune texture CC0 de moletage n'existe
    n, nu, nv, sur = 512, 16, 9, 4; m = n * sur
    u, v = np.meshgrid((np.arange(m) + 0.5) / m, (np.arange(m) + 0.5) / m)
    a, b = nu * u + nv * v, nu * u - nv * v
    pic = lambda t: 1 - np.abs((t % 1) - 0.5) * 2  # 0 au fond du sillon, 1 au centre
    d = np.minimum(pic(a), pic(b))
    plat = 0.70
    h = np.where(d < plat, d, plat + (1 - np.exp(-(d - plat) * 6)) / 6 * 0.35)
    # usure : chaque losange a une hauteur un peu différente (indices modulo la répétition)
    alea = np.random.default_rng(5).uniform(0.90, 1.0, (64, 64))
    i, j = np.floor(a).astype(int), np.floor(b).astype(int)
    iu, iv = (i + j + 1) % (2 * nu), (i - j) % (2 * nv)
    h = h * alea[iu, iv]
    red = lambda t: t.reshape(n, sur, n, sur).mean((1, 3))
    h, d = red(h), red(d)
    h = flou(h, 0.7)
    fond = 1 - marche(0.05, 0.42, d)
    taches = norme(flou(np.random.default_rng(8).standard_normal((n, n)), 22))
    micro = grain(n, 5, 9)
    # sillon : demi-largeur 16 px environ, pente visée 0,65 sur les flancs
    ecrire('chrome-molete', 'normal', normale(h + micro * 0.0025, facteur=9.5))
    val = np.clip(0.68 * (1 - 0.55 * fond) * (1 + 0.03 * taches + 0.015 * micro), 0, 1)
    ecrire('chrome-molete', 'color', srgb(val[..., None] * np.array([1.0, 1.003, 1.006])))
    ru = np.clip(0.17 + 0.32 * fond + 0.03 * taches + 0.012 * micro, 0.12, 0.7)
    ecrire('chrome-molete', 'orm', pile(1 - 0.55 * fond, ru, 1 - 0.25 * fond))

def peint():  # peinture époxy : carreau de 8 cm, peau d'orange d'un millimètre, satinée. L'usure des arêtes est faite par le jeu (pbr-wear.js)
    c, h, r = lire('Metal027', 'Color'), lire('Metal027', 'Displacement')[..., 0], lire('Metal027', 'Roughness')[..., 0]
    g = moitie(gris(c)); g = norme(g - flou(g, 40))
    col = np.clip(0.955 + 0.006 * np.clip(g, -3, 3), 0, 1)
    ecrire('metal-peint', 'color', pile(col, col, col))
    hp = moitie(h); hp = np.clip(norme(hp - flou(hp, 10)), -1.4, 2.2)  # écrête les rayures profondes : peinture neuve
    peau = grain(512, 9, 3)  # peau d'orange de la poudre époxy : 9 pixels, soit 1,4 mm
    rel = 0.12 * norme(flou(hp, 0.6)) + 1.0 * peau
    ecrire('metal-peint', 'normal', normale(rel, force=0.030))
    ru = np.clip(0.31 + 0.022 * np.clip(norme(flou(moitie(r), 2)), -3, 3) + 0.008 * peau, 0.2, 0.5)
    ecrire('metal-peint', 'orm', pile(creux(norme(rel), 3, 0.05), ru, np.zeros_like(ru)))

def fonte():  # fonte peinte noire : carreau de 15 cm, couleur unie, grain de coulée de 1 à 2 mm. Le métal nu des arêtes est fait par le jeu (pbr-wear.js)
    h, r = lire('Metal046B', 'Displacement')[..., 0], lire('Metal046B', 'Roughness')[..., 0]
    hh, rr = moitie(h), moitie(r)
    f1, f2 = grain(512, 5, 21), grain(512, 11, 22)  # 0,29 mm par pixel : grains de 1,5 et 3 mm
    rel = norme(hh - flou(hh, 9)) * 0.55 + f1 * 0.75 + f2 * 0.45  # le relevé ne garde que ses détails fins : ni bosses ni nuages
    val = 0.052 * (1 + 0.05 * f1 + 0.03 * f2)
    ecrire('fonte', 'color', srgb(val[..., None] * np.array([1.01, 1.0, 0.99])))
    ecrire('fonte', 'normal', normale(rel, force=0.062))
    ru = np.clip(0.43 + (rr - flou(rr, 9)) * 0.7 + 0.018 * f1, 0.3, 0.7)
    ecrire('fonte', 'orm', pile(creux(norme(rel), 3, 0.07), ru, np.full_like(ru, 0.38)))

def use():
    c, h, r, m = lire('Metal021', 'Color'), lire('Metal021', 'Displacement')[..., 0], lire('Metal021', 'Roughness')[..., 0], lire('Metal021', 'Metalness')[..., 0]
    l = lin(c); g = gris(l)[..., None]
    chaud = marche(0.0, 0.10, c[..., 0] - c[..., 2])[..., None]  # rouille : garde sa teinte
    ray = 1 - lire('Metal054B', 'Metalness')[..., 0]  # rayures fines de Metal054B, par zones seulement
    zone = marche(-0.2, 1.3, grain(1024, 330, 33)); ray = np.clip(ray - flou(ray, 9) * 1.2, 0, 1) * zone * (1 - chaud[..., 0])
    acier_ = (g + (l - g) * 0.22) * 2.05 + 0.26 * ray[..., None]  # acier : bleu retiré, éclairci
    rouille = l * np.array([1.15, 1.10, 1.05]) + 0.004
    ecrire('metal-use', 'color', srgb(np.clip(acier_ * (1 - chaud) + rouille * chaud, 0, 1)))
    fin = norme(gris(c) - flou(gris(c), 6)) * (1 - chaud[..., 0])  # rayures fines lues dans la couleur
    rel = flou(moitie(h), 0.6) * 9 + 0.55 * norme(moitie(fin)) + 0.35 * grain(512, 26, 31) - 1.6 * moitie(ray)
    ecrire('metal-use', 'normal', normale(rel, force=0.095))
    ru = np.clip(0.50 + (moitie(r) - r.mean()) * 0.95 - 0.12 * moitie(ray), 0.28, 0.95)
    met = np.clip(moitie(m) * 0.82, 0, 1)  # film de crasse : jamais tout à fait métal
    ecrire('metal-use', 'orm', pile(creux(moitie(h) * 14, 5, 0.09), ru, met))

controle_gl('Metal046B'); controle_gl('Metal021')
FAIRE = {'acier-brosse': acier, 'chrome-molete': chrome, 'metal-peint': peint, 'fonte': fonte, 'metal-use': use}
for nom, f in FAIRE.items():
    if not CHOIX or nom in CHOIX: f()
