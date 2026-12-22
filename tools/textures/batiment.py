"""Prépare les textures « bâtiment » : couleur, normale OpenGL, ORM, en WebP.
Usage : python3 -I batiment.py <téléchargements> <dossier assets/textures> <dossier temporaire> [surface…]    Sources : SOURCES.txt."""
import os, subprocess, sys
import site; sys.path[:0] = [os.path.dirname(os.path.abspath(__file__))]; sys.path.append(site.getusersitepackages())   # python -I ne les ajoute pas
from hdr_lib import *
T, OUT, TMP, CHOIX = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]
LUM = np.array([.2126, .7152, .0722])

def lire(f):
    h = subprocess.run(['magick', 'identify', '-format', '%w %h', f], capture_output=True, check=True).stdout.split()
    l, h = int(h[0]), int(h[1])
    b = subprocess.run(['magick', f, '-depth', '8', '-colorspace', 'sRGB', '-type', 'TrueColor', 'rgb:-'], capture_output=True, check=True).stdout
    return np.frombuffer(b, np.uint8).reshape(h, l, 3).astype(np.float64) / 255
def src(nom):
    if os.path.isdir(f'{T}/{nom}/contenu'):
        p = f'{T}/{nom}/contenu/{nom}_1K-JPG_'; return p+'Color.jpg', p+'NormalGL.jpg', p+'Roughness.jpg', p+'AmbientOcclusion.jpg'
    return tuple(f'{T}/{nom}/{n}.jpg' for n in ('diff', 'nor_gl', 'rough', 'ao'))
def demi(a): return (a[0::2, 0::2]+a[1::2, 0::2]+a[0::2, 1::2]+a[1::2, 1::2])/4
def lisse(x, a, b): t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)
def webp(a, f, args):
    p = f'{TMP}/{os.path.basename(os.path.dirname(f))}-{os.path.basename(f)[:-5]}.ppm'
    ecrire_ppm(p, np.round(np.clip(a, 0, 1)*255).astype(np.uint8))
    subprocess.run(['cwebp', '-quiet', *args, p, '-o', f], check=True); return p
def regle(c, moy, sat=1.0, teinte=(1, 1, 1)):
    """Gain linéaire pour atteindre la luminance moyenne visée, saturation, teinte."""
    y = (c@LUM)[..., None]; c = (y+(c-y)*sat)*np.array(teinte); return c*moy/(c@LUM).mean()

def peinture_ecaillee(c, ao):
    # Le relevé d'origine est rouge : la peinture (forte dominante rouge) devient blanc cassé, l'enduit gris reste.
    y = c@LUM; rouge = (c[..., 0]-c[..., 1])/np.maximum(c[..., 0], 1e-4)
    m = lisse(rouge, .22, .42)[..., None]
    ref = np.median(y[m[..., 0] > .9])
    grain = np.clip(y/ref, 0, 1.5)[..., None]**.9
    blanc = grain*np.array([.655, .640, .590]); enduit = c*np.array([1.0, 1.0, 1.0])*1.25
    return (blanc*m+enduit*(1-m))*(ao[..., None]**.6)

# Normales : le WebP avec perte divise la résolution de R et V par deux. Sans perte quand c'est léger, quasi sans perte sinon.
INTACT = ['-lossless', '-z', '9']; DOUX = ['-q', '92', '-m', '6', '-sharp_yuv']; PERTE40 = ['-near_lossless', '40', '-m', '6']; PERTE60 = ['-near_lossless', '60', '-m', '6']
def egalise(c, k=9):
    """Remonte les briques très sombres : sans elles, la répétition ne se lit plus de loin."""
    y = c@LUM
    for ax in (0, 1): y = sum(np.roll(y, i, ax) for i in range(-k, k+1))/(2*k+1)
    return c*np.clip(.85*np.median(y)/y, 1, 2.4)[..., None]
def morceaux(trou):
    """Composantes connexes d'un masque périodique (parcours en largeur)."""
    N = trou.shape[0]; vu = np.zeros_like(trou); out = []
    for y0, x0 in zip(*np.nonzero(trou)):
        if vu[y0, x0]: continue
        pile = [(y0, x0)]; vu[y0, x0] = True; pts = []
        while pile:
            y, x = pile.pop(); pts.append((y, x))
            for v in ((y+1) % N, x), ((y-1) % N, x), (y, (x+1) % N), (y, (x-1) % N):
                if trou[v] and not vu[v]: vu[v] = True; pile.append(v)
        if len(pts) > 12: out.append(tuple(np.array(pts).T))
    return out
def etale(m, k):
    for _ in range(k): m = m | np.roll(m, 1, 0) | np.roll(m, -1, 0) | np.roll(m, 1, 1) | np.roll(m, -1, 1)
    return m
def panache(cartes):
    """Carreau deux fois plus large (3,6 m) : quatre copies décalées du relevé, assemblées par des masques périodiques.
    Un trou d'enduit est gardé entier ou écarté entier : aucun n'est coupé."""
    N = 1024; g = np.random.default_rng(GRAINE); f = np.fft.fftfreq(N)*N; rad = np.hypot(*np.meshgrid(f, f))
    def bruit(k): b = np.real(np.fft.ifft2(np.fft.fft2(g.standard_normal((N, N)))*np.exp(-(rad/k)**2))); return (b-b.mean())/b.std()
    dec = [(0, 0), (300, 180), (140, 420), (410, 330)]; poids = np.stack([bruit(3.2) for _ in dec])
    c = demi(cartes[0]); trou = (c[..., 0]-c[..., 2])/np.maximum(c[..., 0], 1e-4) > .24   # la peinture recolorée est à 0,10
    trou = etale(np.tile(trou, (2, 2)), 3); trous = [np.roll(trou, d, (0, 1)) for d in dec]
    lab = poids.argmax(0); garde = []
    for i, t in enumerate(trous):
        for k in morceaux(t): garde.append(((lab[k] == i).mean(), i, k))
    pris = np.zeros((N, N), bool)
    for part, i, k in sorted(garde, key=lambda q: -q[0]):
        if part > .5 and not pris[k].any(): lab[k] = i; pris[k] = True
    libre = np.where(np.stack(trous), -99, poids).argmax(0)      # meilleure copie sans trou à cet endroit
    coupe = np.take_along_axis(np.stack(trous), lab[None], 0)[0] & ~pris; lab[coupe] = libre[coupe]
    m = np.stack([(lab == i).astype(float) for i in range(4)])
    for _ in range(3): m = sum(np.roll(m, d, (1, 2)) for d in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)))/5
    out = []
    for a in cartes:
        double = np.tile(demi(a), (2, 2)+(1,)*(a.ndim-2))
        out.append(sum((m[i] if a.ndim == 2 else m[i][..., None])*np.roll(double, d, (0, 1)) for i, d in enumerate(dec)))
    return out
def contraste(c, k):
    """Écarte les tons autour de la moyenne : le fil du bois reste lisible en plein soleil."""
    y = c@LUM; m = np.exp(np.log(np.maximum(y, 1e-4)).mean()); return c*((np.maximum(y, 1e-4)/m)**(k-1))[..., None]
def bruit_large(N, kx, ky, graine):
    """Bruit périodique lisse : kx et ky, nombre de vagues par carreau dans chaque sens."""
    f = np.fft.fftfreq(N)*N; b = np.random.default_rng(graine).standard_normal((N, N))
    b = np.real(np.fft.ifft2(np.fft.fft2(b)*np.exp(-(f[None]/kx)**2-(f[:, None]/ky)**2))); b -= b.mean(); return b/b.std()
def rouleau(c, ao):
    """Peinture au rouleau : le relevé beige devient blanc cassé, avec des passes verticales à peine visibles."""
    y = c@LUM; y = y/y.mean(); y = 1+(y-1)*.9; N = len(y)
    passes = .006*bruit_large(N, 9, 1.6, 41)+.006*bruit_large(N, 4, 4, 42)
    return (y+passes)[..., None]*.70*np.array([1.012, 1, .972])
GRAINE = 5
S = {
 'mur-peint':     dict(nom='beige_wall_001', couleur=rouleau, tc=512, tn=1024, to=512, qc='95', n=DOUX, relief=1.5, rugosite=lambda r: .74+.9*(r-r.mean())+.03*bruit_large(len(r), 9, 1.6, 41)),
 'mur-abime':     dict(nom='peeling_painted_wall', couleur=peinture_ecaillee, tc=1024, tn=1024, to=512, n=PERTE40, large=True),
 'beton':         dict(nom='concrete_floor_worn_001', couleur=lambda c, ao: regle(c, .27, .5), tc=1024, tn=512, to=512, n=INTACT, inverse_v=True),
 'parquet':       dict(nom='laminate_floor_02', couleur=lambda c, ao: regle(contraste(c, 1.25), .27, 1.0, (1.03, 1, .95)), tc=1024, tn=512, to=512, n=INTACT),
 'dalle-plafond': dict(nom='OfficeCeiling001', couleur=lambda c, ao: regle(c, .80, 1)*(ao[..., None]**.7), tc=512, tn=512, to=512, coupe=True, rug=(.45, .95), n=PERTE40),
 'bois-comptoir': dict(nom='oak_veneer_01', couleur=lambda c, ao: regle(c, .27, .95, (1.03, 1, .96)), tc=1024, tn=512, to=512, n=INTACT),
 'brique':        dict(nom='Bricks101', couleur=lambda c, ao: regle(egalise(c), .24, .9), tc=512, tn=512, to=512, n=PERTE60),
}
for s, o in S.items():
    if CHOIX and s not in CHOIX: continue
    d = f'{OUT}/{s}'; os.makedirs(d, exist_ok=True)
    fc, fn, fr, fa = src(o['nom'])
    c, n, r, a = lin(lire(fc)), lire(fn)*2-1, lire(fr)[..., 0], lire(fa)[..., 0]
    if o.get('coupe'): c, n, r, a = (x[:512, :512] for x in (c, n, r, a))
    else:
        assert c.shape == (1024, 1024, 3), c.shape
    if 'rug' in o: r = np.clip(r, *o['rug'])
    c = o['couleur'](c, a)
    if o.get('large'): c, n, r, a = panache((c, n, r, a))
    if c.shape[0] > o['tc']: c = demi(c)
    if o.get('inverse_v'): n = n*np.array([1, -1, 1])   # carte livrée incohérente : R et V de sens opposés ; V retourné, les rayures creusent
    n[..., :2] -= n[..., :2].mean((0, 1)); n[..., :2] *= o.get('relief', 1)
    if 'rugosite' in o: r = np.clip(o['rugosite'](r), .4, .95)
    if n.shape[0] > o['tn']: n = demi(n)
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    orm = np.stack([a, r, np.zeros_like(r)], 2)
    if orm.shape[0] > o['to']: orm = demi(orm)
    webp(srgb(c), f'{d}/color.webp', ['-q', o.get('qc', '84'), '-m', '6', '-sharp_yuv'])
    webp(n*.5+.5, f'{d}/normal.webp', o['n'])
    webp(orm, f'{d}/orm.webp', ['-q', '84', '-m', '6', '-sharp_yuv'])
    v = srgb(c); pent = np.degrees(np.arccos(np.clip(n[..., 2], -1, 1)))
    print(f"{s:14s} sRGB moy {v.mean():.3f} min {v.min():.3f} max {v.max():.3f} blanc>0.98 {(v.min(2)>.98).mean():.4f} noir<0.05 {(v.max(2)<.05).mean():.4f} | rug {orm[...,1].mean():.2f} AO {orm[...,0].mean():.2f} | pente moy {pent.mean():.1f} max {pent.max():.0f} |", ' '.join(f"{x}={os.path.getsize(f'{d}/{x}.webp')//1024}Ko" for x in ('color', 'normal', 'orm')))
