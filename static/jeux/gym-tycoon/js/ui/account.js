// Compte : session, lecture de la partie Gym Tycoon, reprise ou création. Aucune partie n'est jamais écrasée en silence.
import { createAccountApi, newOperationId, loginUrl, registerUrl } from '../../../../jeu/js/account-api.js';
import { Game } from '../game.js';
import { CFG } from '../data/config.js';
import { readSaveVersion } from '../sim/migrate.js';
import { BOOKS, closeMonths } from '../sim/books.js';
import { SAVE_VERSION } from '../sim/state.js';

export const GAME = 'gym_tycoon';
export const deviceLabel = () => `${String(navigator.platform || 'appareil').replace(/[^\p{L}\p{N} ]/gu, '').slice(0, 20)} ${[...crypto.getRandomValues(new Uint8Array(2))].map((b) => b.toString(16).padStart(2, '0')).join('')}`.trim();

// Sauvegarde que ce client ne sait pas charger (SaveVersionError, le plus souvent créée par une version plus récente du jeu).
// On s'arrête là : aucune partie ouverte, donc aucune synchronisation ni autre écriture ; la sauvegarde du serveur reste intacte.
const isSaveVersionError = (e) => e?.code === 'save_version';
function versionScreen(api, err) {
  const newer = Number.isInteger(err.version) && err.version > SAVE_VERSION;
  const text = newer
    ? 'Ta partie a été enregistrée par une version plus récente de Gym Tycoon. Recharge la page pour mettre le jeu à jour. Ta sauvegarde n’a pas été modifiée.'
    : 'Cette version de Gym Tycoon ne sait pas lire ta sauvegarde. Recharge la page pour mettre le jeu à jour. Ta sauvegarde n’a pas été modifiée.';
  return { screen: 'version', api, title: 'Mise à jour du jeu nécessaire', text, version: err.version };
}
// Toute autre erreur remonte telle quelle : elle ne doit pas passer pour un simple problème de version.
function guardVersion(fn) {
  try { return { value: fn() }; } catch (e) { if (isSaveVersionError(e)) return { error: e }; throw e; }
}

// Partie impossible à ouvrir pour une autre raison (sauvegarde illisible ou incohérente) : écran clair, aucune partie ouverte,
// donc aucune synchronisation ni écriture. detail : message technique, pour la console seulement.
export function unreadableScreen(api, err) {
  return { screen: 'unreadable', api, title: 'Impossible d’ouvrir ta partie',
    text: 'Ta sauvegarde n’a pas pu être lue par le jeu. Elle n’a pas été modifiée. Recharge la page ; si le problème revient, signale-le depuis ton compte Gym League.',
    detail: String(err?.message ?? err) };
}

// Retourne { game, api, playSession, revision, accountRef } ou { screen } quand une carte doit rester affichée.
// screen 'version' porte aussi { title, text, version } : le message à montrer au joueur.
export async function enter(api = createAccountApi()) {
  const s = await api.session();
  if (s.error) return { screen: 'down', api };
  if (!s.authenticated) return { screen: 'login', api };
  const r = await api.load(GAME);
  if (r.status === 403 && r.data?.code === 'tycoon_closed') return { screen: 'closed', api };
  if (r.status !== 200 || !r.data?.ok) return { screen: 'down', api };
  // Vérifiée avant start : start prend le bail de la partie et couperait l'appareil qui joue avec la version à jour.
  if (r.data.exists && r.data.state != null) {
    const checked = guardVersion(() => readSaveVersion(r.data.state));
    if (checked.error) return versionScreen(api, checked.error);
    Game.restore(r.data.state);   // essai à blanc, en mémoire : une sauvegarde impossible à rouvrir lève ici, avant tout bail ou écriture
  }
  const body = r.data.exists
    ? { game: GAME, operationId: newOperationId(), deviceLabel: deviceLabel() }
    : { game: GAME, operationId: newOperationId(), create: true, state: JSON.stringify(Game.fresh().state), deviceLabel: deviceLabel() };
  const res = await api.start(body);
  if (res.status === 403 && res.data?.code === 'tycoon_closed') return { screen: 'closed', api };
  if (res.status !== 200 || !res.data?.ok) return { screen: 'down', api };
  let data = res.data;
  if (!data.state) { const full = await api.load(GAME); if (full.status !== 200 || !full.data?.exists) return { screen: 'down', api }; data = { ...full.data, playSession: data.playSession }; }
  // La sauvegarde a pu changer entre load et start (autre appareil à jour) : même garde, et rien n'est écrit ensuite.
  const restored = guardVersion(() => Game.restore(data.state));
  if (restored.error) return versionScreen(api, restored.error);
  const { fromMs, toMs } = data.away ?? {}; if (toMs > fromMs) restored.value.bank = Math.min(CFG.rush.bank, (toMs - fromMs) / 1000);      // absent depuis la dernière sauvegarde : du temps réel d'avance
  // Jour que le compte possède déjà au format 2. Partie v1 : aucun, donc rien ne se clôt avant son premier accusé. Une partie lourde s'allège dès l'ouverture.
  const g = restored.value; g.received(readSaveVersion(data.state) === SAVE_VERSION ? g.state.day : 0); if (BOOKS.on && closeMonths(g.state, g.receivedDay)) g.dirty = true;
  return { game: restored.value, api, playSession: data.playSession, revision: data.revision, accountRef: s.accountRef };
}
export { loginUrl, registerUrl };
