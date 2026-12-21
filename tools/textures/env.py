"""HDRI vers WebP sans perte : t = x / (1 + x), puis courbe sRGB sur 8 bits. Décodage : t = lin(v), x = t / (1 - t)."""
import os, subprocess, sys
import site; sys.path[:0] = [os.path.dirname(os.path.abspath(__file__))]; sys.path.append(site.getusersitepackages())   # python -I ne les ajoute pas
from hdr_lib import *
# Usage : python3 -I env.py <env.hdr> <interieur.webp> <temp.ppm>
a=lire_hdr(sys.argv[1]); g=(a@np.array([.2126,.7152,.0722],np.float32))[...,None]; a=g+(a-g)*.4   # rideau bleu neutralisé : saturation 40 %
out=sys.argv[2]; ref=moyenne_sphere(a)
t=a/(1+a); u=np.minimum(np.round(srgb(t)*255),254).astype(np.uint8)
ecrire_ppm(sys.argv[3],u); subprocess.run(['cwebp','-quiet','-lossless','-z','9',sys.argv[3],'-o',out],check=True)
tt=lin(u/255.); x=tt/(1-tt); y=np.array([.2126,.7152,.0722])
print('taille',os.path.getsize(out)//1024,'Ko  moyenne HDR',ref.round(3),'decodee',moyenne_sphere(x).round(3),'max',a.max().round(1),x.max().round(1),'moyenne compressee',moyenne_sphere(tt).round(3),'facteur sans decodage',(ref@y/(moyenne_sphere(tt)@y)).round(2),'erreur rel mediane',np.median(np.abs(x-a)/np.maximum(a,1e-3)).round(4))
