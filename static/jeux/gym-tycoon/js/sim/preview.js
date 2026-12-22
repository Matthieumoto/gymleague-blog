// Aperçu « drap et chiffon » (mode local seulement, ?local=1&apercu=drap) : un banc poussiéreux sous un drap blanc, posé à un
// endroit libre fixe de la salle. Élément d'aperçu : ni objet de la simulation, ni sauvegardé, sans effet sur les quêtes, la
// caisse ou la pose ; il bloque seulement le joueur. Aucun DOM, aucun Three.js : la logique vient de sim/renov.js (reprise en J3).
// Les champs drape et mask sont remplacés (jamais modifiés) à chaque geste ; version augmente quand le masque change.
import { PREVIEW_TEXT } from '../data/texts.js';
import { createDirtMask, applyStroke, cleanPercent, isClean, createDrape, holdStep, releaseHold, removeDrape } from './renov.js';
import { boxTarget } from './reach.js';

export const PREVIEW_KINDS = Object.freeze(['drap']);
export const PREVIEW_ID = 'preview_bench';
export const PREVIEW_MASK_SEED = 1812;     // graine du bruit de saleté (fixe, hors state.rng)
export const WIPE_RADIUS = 0.07;           // rayon d'un trait de chiffon, en UV
// Fond droit de la salle : hors de la porte, de la file du comptoir, des accès du joueur et des chemins des clients.
const AT = Object.freeze({ x: 10.6, z: 8.9, rot: 0 });
const SIZE = Object.freeze({ w: 1.2, d: 0.45, h: 0.48 });   // m : banc plat, long côté selon x
const BOX = Object.freeze({ id: PREVIEW_ID, name: 'le banc sous un drap', x0: AT.x - SIZE.w / 2, x1: AT.x + SIZE.w / 2, z0: AT.z - SIZE.d / 2, z1: AT.z + SIZE.d / 2, y0: 0, y1: SIZE.h });
export const PREVIEW_BENCH = Object.freeze({ id: PREVIEW_ID, ...AT, ...SIZE, box: BOX });

const refused = (code, message, extra = {}) => ({ ok: false, code, message, ...extra });

export class DrapePreview {
  constructor() {
    this.kind = 'drap'; this.bench = PREVIEW_BENCH;
    this.drape = createDrape(); this.mask = createDirtMask(PREVIEW_MASK_SEED);
    this.percent = 0; this.done = false; this.version = 0;
  }
  // Étape : 'covered' (sous le drap), 'dirty' (à essuyer), 'clean' (propre à 99 % au moins).
  get stage() { return this.drape.covered ? 'covered' : this.done ? 'clean' : 'dirty'; }
  get label() { return PREVIEW_TEXT[this.stage]; }
  // Cible de visée (sim/reach.js) : la boîte du banc, libellée selon l'étape.
  target() { return boxTarget(PREVIEW_ID, 'preview', this.label, BOX); }
  // Ce qu'ouvre E sur le banc à portée : l'étape dit au rendu s'il faut maintenir E (drap) ou frotter (chiffon).
  openResult() { return { ok: true, message: '', open: 'preview', id: PREVIEW_ID, stage: this.stage }; }

  // Appui sur E pendant dt secondes : { ok, progress, removed } ; removed vaut true au pas qui retire le drap.
  holdSheet(dt) {
    if (!this.drape.covered) return refused('removed', PREVIEW_TEXT.alreadyRemoved, { progress: 1 });
    this.drape = holdStep(this.drape, dt);
    return { ok: true, progress: this.drape.progress, removed: !this.drape.covered };
  }
  // E relâché avant la fin : passé DRAPE_COMMIT le drap est retiré (removed: true), avant la progression repart de zéro.
  releaseSheet() {
    const had = this.drape.covered; this.drape = releaseHold(this.drape);
    return { ok: true, progress: this.drape.progress, ...(had && !this.drape.covered ? { removed: true } : {}) };
  }
  // Retrait immédiat (fin d'animation, crochets de test).
  removeSheet() {
    if (!this.drape.covered) return refused('removed', PREVIEW_TEXT.alreadyRemoved);
    this.drape = removeDrape(this.drape);
    return { ok: true, removed: true };
  }
  // Trait de chiffon en (u, v) sur le banc : { ok, percent (0 à 100, au dixième), done, justDone, cleaned }. justDone vaut true une seule fois, au
  // trait qui rend le banc propre (étincelles, carillon, « Banc propre »).
  wipe(u, v, { radius = WIPE_RADIUS } = {}) {
    if (this.drape.covered) return refused('covered', PREVIEW_TEXT.stillCovered, { percent: 0, done: false });
    if (this.done) return { ok: true, percent: 100, done: true, justDone: false, cleaned: 0 };
    const { mask, cleaned, changed } = applyStroke(this.mask, u, v, radius);
    if (changed > 0) { this.mask = mask; this.version += 1; }
    this.done = isClean(this.mask);
    this.percent = this.done ? 100 : Math.floor(cleanPercent(this.mask) * 10) / 10;   // au dixième, arrondi en dessous
    return { ok: true, percent: this.percent, done: this.done, justDone: this.done, cleaned };
  }
}

// Aperçu demandé : seulement en mode développement et pour un genre connu ; sinon null.
export const createPreview = (kind, { dev = false } = {}) => (dev && PREVIEW_KINDS.includes(kind) ? new DrapePreview() : null);
