// Migration des sauvegardes vers le contrat v2 (docs/jeux/etat-v2.md §1). Pure et idempotente : renvoie toujours une copie.
import { DEFS } from '../data/catalog.js';
import { SAVE_VERSION, optionalBlocks } from './state.js';
import { QUEST_BY_ID } from './quests.js';
import { seqFromState } from './ids.js';
import { purgeState } from './purge.js';

export class SaveVersionError extends Error {
  constructor(message, version) { super(message); this.name = 'SaveVersionError'; this.code = 'save_version'; this.version = version; }
}

function checkVersion(v) {
  if (v === undefined || v === null) throw new SaveVersionError('Sauvegarde sans numéro de version : impossible de la charger.', v);
  if (!Number.isInteger(v)) throw new SaveVersionError(`Numéro de version de sauvegarde invalide (${JSON.stringify(v)}) : impossible de la charger.`, v);
  if (v > SAVE_VERSION) throw new SaveVersionError(`Sauvegarde v${v} créée par une version plus récente du jeu : recharge la page pour mettre le jeu à jour.`, v);
  if (v < 1) throw new SaveVersionError(`Version de sauvegarde inconnue (v${v}) : impossible de la charger.`, v);
}

// v1 : indice numérique de l'étape. v2 : identifiant de l'étape, null quand la quête est finie.
function stepIdsFromIndexes(quests) {
  const step = {};
  for (const [id, value] of Object.entries(quests?.step ?? {})) {
    const q = QUEST_BY_ID[id];
    if (!q || typeof value !== 'number') { step[id] = value; continue; }   // quête inconnue ou déjà un identifiant : laissée telle quelle
    if (quests.done?.[id]) step[id] = null;
    else if (Number.isInteger(value) && value >= 0) step[id] = q.steps[value]?.id ?? null;
    else step[id] = q.steps[0].id;
  }
  return { ...quests, step };
}

// Reventes v1 sans référence catalogue : la note (nom du catalogue) et le montant permettent souvent de la retrouver.
const DEF_BY_NAME = new Map(Object.values(DEFS).map((d) => [d.name, d.id]));
function resaleWithDef(entry) {
  if (entry.type !== 'resale' || entry.def) return entry;
  const def = DEF_BY_NAME.get(entry.note);
  return def && DEFS[def].resale === entry.cents ? { ...entry, def } : entry;
}

function v1ToV2(s) {
  const out = { ...s, quests: stepIdsFromIndexes(s.quests), ledger: (s.ledger ?? []).map(resaleWithDef) };
  for (const [k, value] of Object.entries(optionalBlocks())) if (out[k] === undefined) out[k] = value;
  delete out.pendingEvents;
  out.seq ??= seqFromState(out);
  purgeState(out);
  out.v = 2;
  return out;
}

function readSave(json) {
  const src = typeof json === 'string' ? JSON.parse(json) : json;
  if (!src || typeof src !== 'object' || Array.isArray(src)) throw new SaveVersionError('Sauvegarde illisible : un objet JSON est attendu.', undefined);
  checkVersion(src.v);
  return src;
}

// Vérifie seulement que ce client sait charger la sauvegarde, sans rien copier ni migrer : renvoie sa version, sinon SaveVersionError.
export const readSaveVersion = (json) => readSave(json).v;

// json : chaîne JSON ou objet. Version absente, non entière, nulle ou plus récente que le jeu : erreur explicite.
export function migrate(json) {
  const src = readSave(json);
  const copy = JSON.parse(JSON.stringify(src));
  return copy.v === SAVE_VERSION ? copy : v1ToV2(copy);
}
