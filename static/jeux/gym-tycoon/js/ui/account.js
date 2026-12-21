// Compte : session, lecture de la partie Gym Tycoon, reprise ou création. Aucune partie n'est jamais écrasée en silence.
import { createAccountApi, newOperationId, loginUrl, registerUrl } from '../../../../jeu/js/account-api.js';
import { Game } from '../game.js';

export const GAME = 'gym_tycoon';
export const deviceLabel = () => `${String(navigator.platform || 'appareil').replace(/[^\p{L}\p{N} ]/gu, '').slice(0, 20)} ${[...crypto.getRandomValues(new Uint8Array(2))].map((b) => b.toString(16).padStart(2, '0')).join('')}`.trim();

// Retourne { game, api, playSession, revision, accountRef } ou { screen } quand une carte doit rester affichée.
export async function enter(api = createAccountApi()) {
  const s = await api.session();
  if (s.error) return { screen: 'down', api };
  if (!s.authenticated) return { screen: 'login', api };
  const r = await api.load(GAME);
  if (r.status === 403 && r.data?.code === 'tycoon_closed') return { screen: 'closed', api };
  if (r.status !== 200 || !r.data?.ok) return { screen: 'down', api };
  const body = r.data.exists
    ? { game: GAME, operationId: newOperationId(), deviceLabel: deviceLabel() }
    : { game: GAME, operationId: newOperationId(), create: true, state: JSON.stringify(Game.fresh().state), deviceLabel: deviceLabel() };
  const res = await api.start(body);
  if (res.status === 403 && res.data?.code === 'tycoon_closed') return { screen: 'closed', api };
  if (res.status !== 200 || !res.data?.ok) return { screen: 'down', api };
  let data = res.data;
  if (!data.state) { const full = await api.load(GAME); if (full.status !== 200 || !full.data?.exists) return { screen: 'down', api }; data = { ...full.data, playSession: data.playSession }; }
  return { game: Game.restore(data.state), api, playSession: data.playSession, revision: data.revision, accountRef: s.accountRef };
}
export { loginUrl, registerUrl };
