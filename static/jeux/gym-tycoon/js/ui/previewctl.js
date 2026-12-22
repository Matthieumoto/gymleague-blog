// Aperçu « drap et chiffon » (D10, ?local=1&apercu=drap) : gestes du joueur sur le banc d'aperçu (game.preview, sim/preview.js).
// Maintenir E en visant le drap (anneau du HUD, fp/hold.js) attrape l'étoffe et la tire (tissu simulé, ui/cloth/) ; au bout de
// DRAPE_HOLD_SEC, ou relâché passé DRAPE_COMMIT, le drap est retiré ; relâché avant, il retombe où il est. Puis, chiffon en main, maintenir le clic (ou E)
// en visant le banc frotte la saleté sous le réticule : un trait par point visé (UV du dessus du banc, donné par le rendu),
// texture renvoyée à chaque trait, pourcentage dans le HUD, son de frottement en boucle ; à 100 % : étincelles, carillon,
// « Banc propre ». Aucune règle ici (sim/renov.js), rien n'est sauvegardé, rien ne touche aux quêtes ni à la caisse.
import { IDLE_HOLD, holdSet, holdTick, holdRing } from '../fp/hold.js';
import { DRAPE_HOLD_SEC, commits } from '../sim/renov.js';
import { SOUNDS, LOOPS } from '../fp/audio.js';

export const DRAPE_LABEL = 'Retirer le drap';
export const CLEAN_LABEL = 'Banc';
export const CLEAN_SHOW_SEC = 3;            // « Banc propre » reste affiché ce temps-là
export const STROKE_SPACING = 0.03;         // UV entre deux traits d'un même geste (rayon du trait : 0,07)
export const MAX_STROKES = 64;              // traits au plus par image (visée qui saute d'un bout à l'autre)
const RUB_GAIN = 1.6;                       // intensité du frottement par unité d'UV parcourue par seconde
const RUB_IDLE = 0.25;                      // chiffon immobile sur le banc : frottement léger
const SHEET_QUIET = 0.08; const SHEET_LOUD = 1.7;          // m/s : tissu presque immobile (inaudible), tissu tiré vivement
const DUST = Object.freeze({ r: 148, g: 142, b: 132 });   // poussière grise, un peu chaude
const ALPHA_MIN = 70; const ALPHA_SPAN = 165;              // alpha d'un texel sale : 70 à 235 (jamais opaque)
const TEXT = Object.freeze({ holdE: 'Maintiens E pour retirer le drap.', cloth: 'Chiffon en main : maintiens le clic sur le banc.', clean: 'Banc propre', already: 'Banc propre.' });

const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

// Invite du HUD pour le banc visé, selon l'étape de l'aperçu ; null quand il n'y a plus rien à faire.
export function previewPrompt(stage) {
  if (stage === 'covered') return { text: DRAPE_LABEL, hold: true };
  if (stage === 'dirty') return { text: 'Essuyer le banc au chiffon', hold: true };
  return null;
}

// Masque de saleté (0 propre, 1 à 255 sale ; data[j * size + i], ligne 0 = v 0) → pixels RGBA d'une texture size × size.
// Le rendu garde la ligne 0 en v 0 (texture sans retournement).
export function maskToRGBA(mask, out = new Uint8ClampedArray(mask.size * mask.size * 4)) {
  const { data } = mask;
  for (let k = 0; k < data.length; k += 1) {
    const d = data[k]; const o = k * 4;
    // Grain fin fixe (haché sur l'indice) : la poussière n'est pas une fumée lisse.
    const shade = d ? (d - 128) / 12 + ((Math.imul(k, 2654435761) >>> 27) - 16) : 0;
    out[o] = DUST.r + shade; out[o + 1] = DUST.g + shade; out[o + 2] = DUST.b + shade;
    out[o + 3] = d ? ALPHA_MIN + Math.round((d / 255) * ALPHA_SPAN) : 0;
  }
  return out;
}

// Points d'un trait de chiffon entre la visée d'avant et celle-ci (sans la première, avec la dernière), réguliers.
export function strokePath(from, to, spacing = STROKE_SPACING) {
  if (!from) return [to];
  const du = to.u - from.u; const dv = to.v - from.v;
  const n = Math.min(MAX_STROKES, Math.max(1, Math.ceil(Math.hypot(du, dv) / spacing - 1e-9)));
  return Array.from({ length: n }, (_, k) => ({ u: from.u + (du * (k + 1)) / n, v: from.v + (dv * (k + 1)) / n }));
}

// preview : game.preview (ou null) ; hud : setHold, setClean, setTool ; audio : play, loop ; say(message, { silent }) (silent : l'invite, l'outil en main ou la coche le montrent déjà, le message n'est que lu) ;
// view : rendu du banc { removeDrape(), setMask(mask), sparkle() } et, si le drap est simulé, grab(), pull(progress), drop(),
// holding (étoffe en main), bare (lâché, il est tombé tout entier hors du banc) et clothSpeed (m/s, pour le son) ; at : position du son (dessus du banc).
export function createPreviewControl({ preview, hud, audio, view, say, at = null }) {
  let hold = IDLE_HOLD; let rubbing = false; let rub = null; let last = null; let tool = null; let shown = -1; let cleanFor = 0; let sheet = null;
  const id = preview?.bench?.id ?? null;
  const where = at ?? (preview ? { x: preview.bench.x, y: preview.bench.h, z: preview.bench.z } : null);

  function setTool(next) { if (tool !== next) { tool = next; hud.setTool(next); } }
  function showClean() { hud.setClean({ label: CLEAN_LABEL, percent: preview.done ? 100 : preview.percent, done: preview.done }); }
  function stopRub() { rubbing = false; last = null; rub?.stop(); rub = null; }

  // L'état de l'aperçu a pu changer ailleurs (crochets de test) : outil et pourcentage suivent.
  function sync() {
    if (!preview) return;
    if (preview.stage === 'dirty') { setTool('cloth'); showClean(); }
  }
  function removed() {
    hud.setHold(null);
    if (!preview.removeSheet().ok) return;
    view.removeDrape(); if (!finite(view.clothSpeed)) audio.play(SOUNDS.SHEET_SLIDE, { at: where });
    setTool('cloth'); say(TEXT.cloth, { silent: true }); showClean();
  }
  function finished() {
    stopRub(); setTool(null); cleanFor = CLEAN_SHOW_SEC;
    view.sparkle(); audio.play(SOUNDS.CHIME, { at: where }); say(TEXT.clean, { silent: true }); showClean();
  }

  // Glissement du drap : son tenu tant que le tissu bouge, réglé sur sa vitesse réelle.
  function tickSheet() {
    const v = view?.clothSpeed; if (!finite(v)) return;
    const level = clamp01((v - SHEET_QUIET) / (SHEET_LOUD - SHEET_QUIET));
    if (sheet) sheet.set(level); else if (level > 0) sheet = audio.loop(LOOPS.SHEET, { at: where, intensity: level });
    if (sheet && v === 0) stopSheet();
  }
  function stopSheet() { sheet?.stop(); sheet = null; }
  // Étoffe en main, on peut tourner la tête ou reculer : c'est tirer sur le drap, pas viser ailleurs.
  function tickHold(dt, aimedId) {
    hold = holdTick(hold, dt, { target: view.holding ? id : aimedId ?? null });
    if (hold.event === 'done') { hold = IDLE_HOLD; removed(); return; }
    if (hold.active) view.pull?.(hold.progress); else view.drop?.();
    const ring = holdRing(hold);
    hud.setHold(ring === null ? null : { progress: ring, label: DRAPE_LABEL });
  }
  // Un trait par point du chemin parcouru par le réticule sur le dessus du banc.
  function tickRub(dt, uv) {
    if (!uv) { rub?.set(0); last = null; return; }
    const speed = last && dt > 0 ? Math.hypot(uv.u - last.u, uv.v - last.v) / dt : 0;
    rub?.set(clamp01(RUB_IDLE + speed * RUB_GAIN));
    let justDone = false;
    for (const p of strokePath(last, uv)) { if (preview.wipe(p.u, p.v).justDone) { justDone = true; break; } }
    last = uv;
    if (preview.version !== shown) { shown = preview.version; view.setMask(preview.mask); showClean(); }
    if (justDone) finished();
  }

  return {
    get holding() { return hold.active; },
    get rubbing() { return rubbing; },
    get tool() { return tool; },
    // Début d'un geste ('interact' = E, 'use' = clic) sur le banc visé, à l'étape donnée (Game.interactAt → open: 'preview').
    // Renvoie true si le geste est pris.
    begin(action, stage) {
      if (!preview || (action !== 'interact' && action !== 'use')) return false;
      if (stage === 'covered') {
        if (action === 'use') { say(TEXT.holdE, { silent: true }); return true; }
        hold = holdSet(hold, true, { target: id, duration: DRAPE_HOLD_SEC });
        view.grab?.();
        hud.setHold({ progress: 0, label: DRAPE_LABEL });
        return true;
      }
      if (stage === 'dirty') {
        setTool('cloth');
        if (!rubbing) { rubbing = true; last = null; rub = audio.loop(LOOPS.RUB, { at: where, intensity: RUB_IDLE }); }
        return true;
      }
      say(TEXT.already, { silent: true });
      return true;
    },
    // Fin d'un geste (touche ou bouton relâché, ou bascule du réglage « maintenir ou basculer »).
    end() {
      if (!preview) return;
      if (hold.active) { const done = commits(hold.progress); hold = IDLE_HOLD; if (done) removed(); else { hud.setHold(null); view.drop?.(); } }
      if (rubbing) stopRub();
    },
    // Une image : dt en secondes réelles ; aimedId : cible visée (Game.aim) ; uv : point visé sur le dessus du banc, ou null.
    tick(dt, { aimedId = null, uv = null } = {}) {
      if (!preview) return;
      if (preview.stage === 'dirty' && tool !== 'cloth') sync();
      if (hold.active || hold.event) tickHold(dt, aimedId);
      else if (preview.stage === 'covered' && view?.bare) removed();   // lâché tôt mais tiré en reculant : le banc est nu, la règle suit
      tickSheet();
      if (rubbing) tickRub(dt, uv && finite(uv.u) && finite(uv.v) ? uv : null);
      if (cleanFor > 0) { cleanFor -= finite(dt) ? dt : 0; if (cleanFor <= 0) hud.setClean(null); }
    },
    sync,
    dispose() { stopRub(); stopSheet(); hold = IDLE_HOLD; },
  };
}
