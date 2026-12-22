"""Télécharge les fichiers Microsoft Rocketbox utiles aux personnages (licence MIT), et rien d'autre : environ 1,1 Go.

  python3 -I tools/blender/gens_telecharger.py <dossier de destination>
Données seulement : aucun fichier n'est exécuté. Un fichier déjà complet n'est pas repris. Liste lisible : gens_sources.txt.
"""
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

BASE = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/'
AVATARS = {'f006': 'Adults/Female_Adult_17', 'f009': 'Adults/Female_Adult_09', 'f012': 'Adults/Female_Adult_12', 'f022': 'Adults/Female_Party_02', 'f013': 'Professions/Sports_Female_02',
           'm002': 'Adults/Male_Adult_01', 'm006': 'Adults/Male_Adult_04', 'm011': 'Adults/Male_Adult_06', 'm012': 'Adults/Male_Adult_14', 'm023': 'Adults/Male_Adult_18',
           'm024': 'Adults/Male_Adult_10', 'm027': 'Adults/Male_Adult_20', 'm026': 'Professions/Sports_Male_04'}
SANS_MECHES = ('m012', 'm023', 'm026', 'm027')   # avatars sans image de mèches
CLIPS = {'xy': ('m_walk_neutral_03', 'f_walk_neutral_02', 'm_run_slow_01', 'f_run_slow_01'),
         'static': ('m_idle_neutral_01', 'm_idle_neutral_09', 'm_idle_breathe_02', 'm_wave_01', 'f_idle_neutral_01', 'f_idle_neutral_03', 'f_idle_breathe_02', 'f_wave_01')}


def liste():
    for code, chemin in AVATARS.items():
        nom = chemin.split('/')[-1]; yield f'Assets/Avatars/{chemin}/Export/{nom}_facial.fbx', f'{nom}/{nom}_facial.fbx'
        cartes = [f'{code}_{p}_{c}.tga' for p in ('body', 'head') for c in ('color', 'normal', 'specular')] + ([] if code in SANS_MECHES else [f'{code}_opacity_color.tga'])
        for t in cartes: yield f'Assets/Avatars/{chemin}/Textures/{t}', f'{nom}/{t}'
    for dossier, noms in CLIPS.items():
        for n in noms: yield f'Assets/Animations/all_animations_max_motextr_{dossier}/{n}.max.fbx', f'animations/{n}.max.fbx'


def prendre(paire, racine):
    source, cible = BASE + paire[0], racine / paire[1]
    with urllib.request.urlopen(source, timeout=300) as r:
        taille = int(r.headers.get('Content-Length') or 0)
        if cible.exists() and cible.stat().st_size == taille: return f'déjà là  {paire[1]}'
        octets = r.read()
    if taille and len(octets) != taille: raise OSError(f'{paire[1]} : {len(octets)} octets reçus sur {taille}')
    cible.parent.mkdir(parents=True, exist_ok=True); cible.write_bytes(octets)
    return f'pris     {paire[1]}'


if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    racine = Path(sys.argv[1]).resolve(); erreurs = 0
    with ThreadPoolExecutor(6) as file:
        for paire, tache in [(p, file.submit(prendre, p, racine)) for p in liste()]:
            try: print(tache.result())
            except (OSError, urllib.error.URLError) as e: erreurs += 1; print(f'ERREUR   {paire[1]} : {e}')
    sys.exit(1 if erreurs else 0)
