"""Télécharge les masters (tools/voix/brut/<génération>.mp3) depuis les réponses d'état du connecteur sauvegardées en JSON.
Usage : python3 -I telecharger.py fichier1.json fichier2.json ... ; écrit aussi brut/meta.json (texte, durée, crédits par génération)."""
import json, re, sys, subprocess, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from ids import V, S
out = pathlib.Path(__file__).parent / "brut"; out.mkdir(exist_ok=True)
want = {v[0] for v in V.values()} | {s[0] for s in S.values()}
meta = json.loads((out/"meta.json").read_text()) if (out/"meta.json").exists() else {}
for f in sys.argv[1:]:
    d = json.load(open(f))
    for g in d.get("generation_links", []):
        gid = g["generation_id"]
        if gid in want and not (out/f"{gid}.mp3").exists():
            subprocess.run(["curl","-sSfL","-o",str(out/f"{gid}.mp3"),g["download_url"]], check=True)
    for g in d.get("generations", []):
        meta[g["id"]] = {"status": g.get("status"), "prompt": g.get("prompt"), "credits": (g.get("price") or {}).get("credits")}
json.dump(meta, open(out/"meta.json","w"), ensure_ascii=False, indent=1)
missing = [g for g in want if not (out/f"{g}.mp3").exists()]
print("manquants:", missing)
