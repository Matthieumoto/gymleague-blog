"""Images de la rue : lumière précalculée, découpes, ciels. Dernière étape après tools/blender/rue.py.
Usage : /usr/bin/python3 -I rue_images.py <lumiere.pgm> <decoupes.png> <ciel de 17 h .hdr> <ciel du soir .hdr> <dossier assets/rue> <dossier temporaire>
ciels.webp : le ciel de 17 h au-dessus, celui du crépuscule en dessous ; 200 degrés de large vers le fond de la rue, de 0 à 70 degrés de haut."""
import os, site, subprocess, sys
sys.path.append(site.getusersitepackages()); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # python -I ne les ajoute pas
import numpy as np
from PIL import Image
from hdr_lib import lire_hdr

np.seterr(all='ignore')
LUMIERE, DECOUPES, JOUR, SOIR, SORTIE, TMP = sys.argv[1:7]
srgb = lambda c: np.where(c <= .0031308, c*12.92, 1.055*np.clip(c, 0, None)**(1/2.4)-.055)
lin = lambda c: np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)

def webp(image, nom, *args):
    png = f'{TMP}/rue-{nom}.png'; image.save(png); f = f'{SORTIE}/{nom}.webp'
    subprocess.run(['cwebp', '-quiet', '-m', '6', '-metadata', 'none', *args, png, '-o', f], check=True); print(f, os.path.getsize(f)//1024, 'Ko')

def ronge(m, tours):
    for _ in range(tours): m = m & np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1)
    return m
def etale_couleur(c, a, tours=12):
    """Prolonge la couleur des bords dans le vide : pas de liseré sombre autour des feuilles."""
    plein = a > .5
    haut = np.zeros_like(plein); haut[:512] = True          # feuillage : la photo garde un bord pâle, remplacé par la couleur du dedans
    plein = np.where(haut, ronge(plein, 4), plein); c = c*plein[..., None]
    for _ in range(tours):
        s, n = np.zeros_like(c), np.zeros(a.shape)
        for d in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            s += np.roll(c, d, (0, 1)); n += np.roll(plein, d, (0, 1))
        neuf = ~plein & (n > 0); c[neuf] = s[neuf]/n[neuf][:, None]; plein = plein | neuf
    return c

d = np.asarray(Image.open(DECOUPES).convert('RGBA'), float)/255
c, a = etale_couleur(lin(d[..., :3]), d[..., 3], 16), d[..., 3].copy()
a[:512] *= ronge(a > .5, 1)[:512]
petit = lambda x: x.reshape(512, 2, 512, 2, -1).mean((1, 3))
c, a = petit(c), petit(a)
webp(Image.fromarray(np.round(np.concatenate((srgb(np.clip(c, 0, 1)), a), 2)*255).astype(np.uint8)), 'decoupes', '-q', '82', '-alpha_q', '90', '-exact', '-sharp_yuv')

LARGE, HAUT, DECALAGE = 200, 70, 125          # degrés ; DECALAGE : le soleil est à 125 degrés à gauche de l'axe de la vue
def ciel(chemin, gain, sature, plafond):
    h = lire_hdr(chemin).astype(float); n, l = h.shape[:2]; y = h@np.array([.2126, .7152, .0722])
    colonne = np.argmax(y[:n//2].max(0)); print('soleil à', round(colonne/l*360), 'degrés')
    az = colonne/l*360+DECALAGE+np.linspace(-LARGE/2, LARGE/2, 1024); el = np.linspace(HAUT, 0, 256)
    u, v = (az/360*l) % l, (90-el)/180*n
    i, j = np.floor(u).astype(int), np.clip(np.floor(v).astype(int), 0, n-2); p, q = (u-i)[None, :, None], (v-j)[:, None, None]
    H = lambda dy, dx: h[np.ix_(j+dy, (i+dx) % l)]
    x = (H(0, 0)*(1-p)+H(0, 1)*p)*(1-q)+(H(1, 0)*(1-p)+H(1, 1)*p)*q
    g = (x@np.array([.2126, .7152, .0722]))[..., None]; m = np.median(g); x = np.clip(g+(x-g)*sature, 0, None)*gain/m
    print('médiane', round(float(m), 3), 'max', round(float(x.max()), 2)); return plafond*(1-np.exp(-x/plafond))      # jamais de blanc brûlé
webp(Image.fromarray(np.round(np.clip(srgb(np.concatenate((ciel(JOUR, .52, .8, .95), ciel(SOIR, .30, .95, .9)))), 0, 1)*255).astype(np.uint8)), 'ciels', '-q', '86', '-sharp_yuv')

webp(Image.open(LUMIERE), 'lumiere', '-q', '80')
