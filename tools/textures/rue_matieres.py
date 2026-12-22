"""Matières de la rue vue par la vitrine : une bande de couches carrées de 512 pixels, relues par js/ui/street-load.js.
Usage : /usr/bin/python3 -I rue_matieres.py <téléchargements> <anciens téléchargements> <menuiseries.png> <dossier assets/rue> <dossier temporaire>
Chaque couche est ramenée à une moyenne linéaire de 0,45 : la couleur réelle vient de la teinte portée par la géométrie. Le relief et
l'occlusion des photos sont fondus dans la couleur, avec le soleil de 17 h (en haut à gauche). Sources : SOURCES.txt."""
import os, site, subprocess, sys
sys.path.append(site.getusersitepackages())   # python -I ne l'ajoute pas
import numpy as np
from PIL import Image

np.seterr(all='ignore')   # fausses alertes du produit matriciel d'Accelerate
T, V, MENUISERIES, SORTIE, TMP = sys.argv[1:6]
COTE, MOYENNE = 512, .45
LUM = np.array([.2126, .7152, .0722])
lin = lambda c: np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)
srgb = lambda c: np.where(c <= .0031308, c*12.92, 1.055*np.clip(c, 0, None)**(1/2.4)-.055)

def lire(chemin, mode='RGB'):
    return np.asarray(Image.open(chemin).convert(mode), dtype=np.float64)/255
def reduit(a, n=COTE):
    k = a.shape[0]//n
    return a[:n*k, :n*k].reshape(n, k, n, k, -1).mean((1, 3))
def relief(normale, force, lumiere):
    """Éclairement d'une petite bosse par une lumière rasante, 1 = à plat."""
    n = normale*2-1; n[..., :2] *= force; n /= np.linalg.norm(n, axis=2, keepdims=True)
    l = np.array(lumiere, float); l /= np.linalg.norm(l)
    return np.clip(n@l, 0, None)/l[2]
def etend(c, k):
    """Écarte (k > 1) ou resserre les écarts à la moyenne."""
    m = c.mean((0, 1)); return np.clip(m+(c-m)*k, 0, None)
def sature(c, k):
    y = (c@LUM)[..., None]; return y+(c-y)*k
def aplanit(c, vagues):
    """Retire les grandes taches, qui trahissent la répétition : divise par une version très floue (vagues par carreau)."""
    n = c.shape[0]; f = np.fft.fftfreq(n)*n; g = np.exp(-(np.hypot(*np.meshgrid(f, f))/vagues)**2)
    y = c@LUM; doux = np.real(np.fft.ifft2(np.fft.fft2(y)*g)); return c*(y.mean()/np.maximum(doux, 1e-3))[..., None]

MUR, SOL = (-.55, .5, .67), (-.5, .45, .75)
def couche(diff, nor=None, ao=None, force=1., creux=1., lum=MUR, sat=1., contraste=1., plat=0, teinte_locale=True):
    c = lin(lire(diff))
    if plat: c = aplanit(c, plat)
    c = etend(sature(c, sat), contraste)
    if nor: c = c*relief(lire(nor), force, lum)[..., None]
    if ao: c = c*lire(ao, 'L')[..., None]**creux
    c = reduit(c); m = c.mean((0, 1)) if teinte_locale else np.full(3, (c@LUM).mean())
    return np.clip(c/m*MOYENNE, 0, 1)

ph = lambda n: dict(diff=f'{T}/rue-{n}/Diffuse.jpg', nor=f'{T}/rue-{n}/nor_gl.jpg', ao=f'{T}/rue-{n}/AO.jpg')
def enduit():
    grain = couche(f'{V}/white_stucco/diff.jpg', f'{V}/white_stucco/nor_gl.jpg', f'{V}/white_stucco/ao.jpg', force=1.3, creux=.8, sat=.3)
    taches = couche(f'{V}/plastered_wall_03/diff.jpg', sat=.35, contraste=.75)
    return np.clip(grain*(taches/MOYENNE)**.55, 0, 1)
def menuiseries():
    """Planche photographiée par tools/blender/rue_planches.py : l'aplat de référence (case « uni ») est ramené à la moyenne."""
    c = reduit(lin(lire(MENUISERIES))); return np.clip(c*MOYENNE/c[150:240, 465:500].mean(), 0, 1)
COUCHES = [
    ('enduit', enduit),
    ('pierre', lambda: couche(**ph('sandstone_blocks_08'), force=1.6, creux=1.5, contraste=1.15)),
    ('brique', lambda: couche(f'{V}/red_brick/diff.jpg', f'{V}/red_brick/nor_gl.jpg', f'{V}/red_brick/ao.jpg', force=.6, creux=.9, sat=.9)),
    ('ardoise', lambda: couche(**ph('roof_slates_03'), force=.8, creux=.8, contraste=1.1, plat=1.5)),
    ('tuile', lambda: couche(**ph('clay_roof_tiles_03'), force=.6, creux=1, sat=.85)),
    ('asphalte', lambda: couche(**ph('asphalt_pit_lane'), force=.7, creux=.8, lum=SOL, sat=.35, contraste=1.5, plat=2)),
    ('dalles', lambda: couche(**ph('granite_tile_04'), force=.8, creux=.9, lum=SOL, sat=.45, contraste=1.25, plat=1.2)),
    ('paves', lambda: couche(**ph('square_cobblestone'), force=.6, creux=1, lum=SOL, sat=.5)),
    ('ecorce', lambda: couche(**ph('bark_platanus'), force=.5, creux=1, sat=.7)),
    ('menuiseries', menuiseries),
]
bande = np.zeros((COTE*len(COUCHES), COTE, 3), np.uint8)
for i, (nom, fait) in enumerate(COUCHES):
    c = fait(); bande[i*COTE:(i+1)*COTE] = np.round(srgb(c)*255).astype(np.uint8)
    print(f'{i} {nom:12s} moyenne {c.mean((0, 1)).round(3)} clair {(c.max(2) >= .999).mean():.4f} écart {c.std():.3f}')
png = f'{TMP}/rue-matieres.png'; Image.fromarray(bande).save(png)
sortie = f'{SORTIE}/matieres.webp'; os.makedirs(SORTIE, exist_ok=True)
subprocess.run(['cwebp', '-quiet', '-m', '6', '-q', '80', '-sharp_yuv', '-metadata', 'none', png, '-o', sortie], check=True)
print(sortie, os.path.getsize(sortie)//1024, 'Ko')
