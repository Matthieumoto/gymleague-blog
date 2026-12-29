# Mannequin 3D des fiches d'exercices

- `src/` : le lecteur. `solveur.js` place le squelette, `exercices.js` décrit les 22 mouvements, `materiel.js` dessine barres, bancs et machines.
- `build.mjs` : compile `src/` vers `assets/mannequin/mannequin.js`.
- `images.mjs` : refait les images fixes de `assets/exercices/` (Chrome et `cwebp` requis).
- `blender/` : fabrique `assets/mannequin/corps.glb` à partir du modèle anatomique de l'application.

```bash
cd tools/mannequin && npm ci && node build.mjs && node images.mjs
```

Refaire le corps (rare) : `MANNEQUIN_SOURCE` = modèle `Muscle_clean.glb`, `MANNEQUIN_TRAVAIL` = dossier temporaire.

```bash
blender -b -P blender/body.py
blender -b $MANNEQUIN_TRAVAIL/corps.blend -P blender/rig.py
blender -b $MANNEQUIN_TRAVAIL/rig.blend -P blender/greffe.py -- 120000
npx gltf-transform meshopt $MANNEQUIN_TRAVAIL/corps_brut.glb ../../assets/mannequin/corps.glb --level high
```

Modèle anatomique : adapté de Z-Anatomy, CC BY-SA 4.0. Le corps adapté reste sous cette licence.
