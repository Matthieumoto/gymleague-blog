// Entrée dans le jeu : session, lecture du compte, choix explicite (nouvelle partie, import, comparaison), prise du bail.
// Le démarrage est asynchrone AVANT la création du contrôleur, des minuteries et de la première sauvegarde.
import { createInitialState } from './economy.js';
import { parse, serialize } from './save.js';
import { awayGain, applyAway } from './away.js';
import { newOperationId } from './account-api.js';
import { decideEntry } from './boot-flow.js';
import { inspectLocal, handledHashes, markHandled, removeLocal, ficheOf, importPayload } from './local-save.js';

export const GAME = 'bench_clicker';

export function deviceLabel(nav = globalThis.navigator) {
  const tab = [...crypto.getRandomValues(new Uint8Array(2))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const platform = String(nav?.userAgentData?.platform ?? nav?.platform ?? 'appareil').replace(/[^\p{L}\p{N} ]/gu, '').slice(0, 20);
  return `${platform} ${tab}`.trim();
}

// Réponse du serveur → état de jeu. Le gain d'absence se calcule UNE fois, sur la fenêtre fournie par le serveur (heure serveur).
export function stateFromServer(res, now = Date.now()) {
  const { state, status } = parse(res.state, now);
  if (status !== 'ok') return { error: status };
  const from = res.away?.fromMs ?? res.serverNow ?? now;
  const to = res.away?.toMs ?? res.serverNow ?? now;
  const base = Object.freeze({ ...state, lastSeen: from });
  const gain = awayGain(base, to);
  return { state: applyAway(base, gain, to), gain: gain.kg > 0 ? gain : null };
}

async function readServer(api) {
  const r = await api.load(GAME);
  if (r.status === 200 && r.data?.ok) return r.data.exists ? { exists: true, ...r.data } : { exists: false };
  return { error: true, status: r.status };
}

export async function enterGame({ doc, storage, api, gate, now = () => Date.now(), tz, label = deviceLabel() }) {
  for (;;) {
    gate.loading();
    const session = await api.session();
    const server = session.authenticated ? await readServer(api) : null;
    const local = inspectLocal(storage, now());
    if (local.usable) local.usable.fiche = ficheOf(local.usable.state, local.usable.state.lastSeen);
    const d = decideEntry({ session, server, local, handled: handledHashes(storage) });
    const ctx = { session, server, d };

    if (d.action === 'login') { gate.login(); return new Promise(() => {}); } // la page part vers la connexion
    if (d.action === 'retry') { await gate.retry(d.reason); continue; }

    let res = null;
    let fromLocal = null;
    if (d.action === 'resume') {
      res = await api.start({ game: GAME, operationId: newOperationId(), deviceLabel: label });
    } else if (d.action === 'compare') {
      const serverFiche = ficheOf(parse(server.state, now()).state, server.savedAt);
      const pick = await gate.compare({ ...d.local }, serverFiche, tz);
      if (pick === 'replace') {
        const p = importPayload(d.local, now());
        res = await api.import({ game: GAME, operationId: newOperationId(), confirm: 'replace', expectedRevision: server.revision, state: p.state, original: p.original, deviceLabel: label });
        fromLocal = d.local;
      } else {
        markHandled(storage, d.local.hash);
        res = await api.start({ game: GAME, operationId: newOperationId(), deviceLabel: label });
      }
    } else { // new | import_choice
      let pick = 'new';
      if (d.action === 'import_choice') pick = await gate.importChoice(d.local, tz);
      else pick = await gate.newGame();
      if (pick === 'import') {
        const p = importPayload(d.local, now());
        res = await api.import({ game: GAME, operationId: newOperationId(), confirm: 'import', state: p.state, original: p.original, deviceLabel: label });
        fromLocal = d.local;
      } else {
        if (d.local) markHandled(storage, d.local.hash); // « nouvelle partie » choisie : on ne reposera pas la question pour ce fichier
        res = await api.start({ game: GAME, operationId: newOperationId(), create: true, state: serialize(createInitialState(now()), now()), deviceLabel: label });
      }
    }

    if (res.status === 401) continue;
    if (res.status !== 200 || !res.data?.ok) {
      if (res.status === 409) continue; // la partie a changé entre-temps : on relit tout
      await gate.retry('load');
      continue;
    }
    // L'import renvoie l'état déclaré par le joueur : on relit la partie du compte pour que la source de vérité soit le serveur.
    let data = res.data;
    if (!data.state) {
      const full = await api.load(GAME);
      if (full.status !== 200 || !full.data?.exists) { await gate.retry('load'); continue; }
      data = { ...full.data, playSession: data.playSession, away: data.away };
    }
    const entry = stateFromServer(data, now());
    if (entry.error) { await gate.notice('Partie illisible', 'La partie du compte est dans un format inconnu ou abîmée. Elle a été isolée et n’a pas été modifiée : contacte-nous si cela persiste.'); continue; }
    if (fromLocal) {
      markHandled(storage, fromLocal.hash);
      if ((await gate.askRemoveLocal()) === 'remove') removeLocal(storage);
    }
    gate.hide();
    return { state: entry.state, gain: entry.gain, playSession: data.playSession, revision: data.revision, accountRef: session.accountRef, created: data.created === true, ctx };
  }
}
