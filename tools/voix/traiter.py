"""Masters bruts -> MP3 du jeu. Voix : mono, silences coupés (garde 40 ms), loudnorm -18, 24 kHz 48 kbit/s.
Appels de Marc (appel-*) : filtre téléphone (300-3400 Hz + compression douce). Bruits : mono, 44,1 kHz 64 kbit/s, -22 LUFS (-28 ambiances) ; ceux de LEGERS, plus graves ou très courts : 32 kHz et le débit indiqué.
Boucles : fondu croisé de la fin sur le début (0,8 s).
Sans argument : tout (il faut tous les masters). Avec des noms (« traiter.py sonnette_hotel tiroir_caisse ») : ceux-là seulement, le reste du manifeste est gardé."""
import json, re, subprocess, pathlib, shutil, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from ids import V, S, LEGERS
here = pathlib.Path(__file__).parent; brut = here/"brut"
root = here.parent.parent/"static/jeux/gym-tycoon/assets"
vdir, sdir = root/"voix", root/"sons"; vdir.mkdir(parents=True, exist_ok=True); sdir.mkdir(parents=True, exist_ok=True)
meta = json.load(open(brut/"meta.json"))
TRIM = ("silenceremove=start_periods=1:start_duration=0.02:start_threshold=-50dB:start_silence=0.04,areverse,"
        "silenceremove=start_periods=1:start_duration=0.02:start_threshold=-50dB:start_silence=0.04,areverse")
PHONE = "highpass=f=300,lowpass=f=3400,acompressor=threshold=-24dB:ratio=3:attack=5:release=80,volume=1.3"
def run(a): subprocess.run(["ffmpeg","-v","error","-y",*a], check=True)
def dur(p): return float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",str(p)]))
def voix(label, gen):
    chain = [TRIM] + ([PHONE] if label.startswith("appel-") else []) + ["loudnorm=I=-18:TP=-1.5:LRA=11","alimiter=limit=0.7:level=0:attack=1:release=30"]
    run(["-i",str(brut/f"{gen}.mp3"),"-af",",".join(chain),"-ac","1","-ar","24000","-b:a","48k",str(vdir/f"{label}.mp3")])
def bruit(name, gen, lufs, loop):
    src = brut/f"{gen}.mp3"; ln = f"loudnorm=I={lufs}:TP=-2:LRA=11,alimiter=limit=0.7:level=0:attack=1:release=30"
    if loop:
        d = dur(src); c = 0.8
        fc = (f"[0]atrim=0:{c},asetpts=PTS-STARTPTS[h];[0]atrim={d-c}:{d},asetpts=PTS-STARTPTS[b];"
              f"[0]atrim={c}:{d-c},asetpts=PTS-STARTPTS[m];[b][h]acrossfade=d={c}[x];[x][m]concat=n=2:v=0:a=1,{ln}[o]")
        run(["-i",str(src),"-filter_complex",fc,"-map","[o]","-ac","1","-ar","44100","-b:a","64k",str(sdir/f"{name}.mp3")])
    else:
        run(["-i",str(src),"-af",f"{TRIM},{ln}","-ac","1",*(["-ar","32000","-b:a",LEGERS[name]] if name in LEGERS else ["-ar","44100","-b:a","64k"]),str(sdir/f"{name}.mp3")])
only = set(sys.argv[1:]); keep = lambda n: not only or n in only
for l,(g,_,_) in V.items():
    if keep(l): voix(l,g)
if keep("intro-10-autre"): shutil.copy(vdir/"intro-10-autre.mp3", vdir/"intro-18-autre.mp3")
for n,(g,lufs,loop) in S.items():
    if keep(n): bruit(n,g,lufs,loop)
# manifeste
tag = re.compile(r"\[[^\]]*\]\s*")
man = []
for l,(g,perso,vid) in V.items():
    if not keep(l): continue
    p = vdir/f"{l}.mp3"; m = meta[g]
    man.append({"fichier":f"assets/voix/{l}.mp3","texte":tag.sub("",m["prompt"]).strip(),"prompt_envoye":m["prompt"],"personnage":perso,"voice_id":vid,
                "modele":"eleven_v4","duree_s":round(dur(p),2),"octets":p.stat().st_size,"generation":g,"credits":m["credits"]})
if keep("intro-10-autre"): man.append({**man[[x["fichier"] for x in man].index("assets/voix/intro-10-autre.mp3")],"fichier":"assets/voix/intro-18-autre.mp3","note":"copie de intro-10-autre (même réplique)"})
for n,(g,lufs,loop) in S.items():
    if not keep(n): continue
    p = sdir/f"{n}.mp3"; m = meta[g]
    man.append({"fichier":f"assets/sons/{n}.mp3","texte":None,"prompt_envoye":m["prompt"],"personnage":None,"voice_id":None,"modele":"eleven_text_to_sound_v3",
                "duree_s":round(dur(p),2),"octets":p.stat().st_size,"generation":g,"credits":m["credits"],"boucle":loop,"cible_lufs":lufs})
if only:
    done = {x["fichier"] for x in man}; man = [x for x in json.load(open(here/"manifeste.json"))["fichiers"] if x["fichier"] not in done] + man
json.dump({"flow":"oZZdKrYbkSw2aevLVMbY","fichiers":man}, open(here/"manifeste.json","w"), ensure_ascii=False, indent=1)
print(len(man), sum(x["octets"] for x in man))
