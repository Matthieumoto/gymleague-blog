"""Rue vue par la vitrine : part utile d'une photo à 360 degrés, en WebP. Usage : python3 -I rue.py <tonemapped.jpg> <rue.webp> [qualité]
Cadre : 190 degrés de large autour de l'axe de la rue, de 60 degrés au-dessus de l'horizon à 35 au-dessous (ui/street.js relit ces angles).
Les plaques d'immatriculation sont floutées. Source : SOURCES.txt."""
import os, subprocess, sys

AXE = 0.536                       # position de l'axe dans la photo, de 0 à 1 (azimut)
LARGEUR, HAUT, BAS = 190, 60, 35  # degrés
SORTIE = (2048, 1024)
PLAQUES = [(1888, 733, 58, 24), (1900, 711, 24, 15), (1576, 658, 36, 22), (956, 666, 28, 22)]   # plaques et sigle à flouter, en pixels de l'image de sortie : (x, y, largeur, hauteur)

entree, sortie, qualite = sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else '78'
l, h = map(int, subprocess.run(['magick', 'identify', '-format', '%w %h', entree], capture_output=True, check=True, text=True).stdout.split())
assert l == 2 * h, 'photo à 360 degrés attendue (deux fois plus large que haute)'
w, x = round(l * LARGEUR / 360), round(l * AXE - l * LARGEUR / 720)
y, hh = round(h * (90 - HAUT) / 180), round(h * (HAUT + BAS) / 180)
assert 0 <= x and x + w <= l, 'le cadre dépasse le bord de la photo'
floues = [a for px, py, pw, ph in PLAQUES for a in ('-region', f'{pw}x{ph}+{px}+{py}', '-blur', '0x4', '+region')]
png = sortie[:-5] + '.png'
subprocess.run(['magick', entree, '-crop', f'{w}x{hh}+{x}+{y}', '+repage', '-filter', 'Lanczos', '-resize', f'{SORTIE[0]}x{SORTIE[1]}!', *floues, '-strip', png], check=True)
subprocess.run(['cwebp', '-quiet', '-m', '6', '-q', qualite, '-sharp_yuv', '-metadata', 'none', png, '-o', sortie], check=True)
os.remove(png)
print(sortie, os.path.getsize(sortie) // 1024, 'Ko')
