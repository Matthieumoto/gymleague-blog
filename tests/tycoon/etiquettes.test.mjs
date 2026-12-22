// Étiquettes des clients vues de près, en première personne : un nom reste au-dessus de sa personne ou disparaît ; seule une parole est
// ramenée au bord de l'écran. Ni sur la bouche au comptoir, ni sur le « ! » d'une main levée. Et la fiche : un libellé par état.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { S, etatApresQ03 } from './helpers.mjs';
import { installFakeDocument } from './helpers/fake-dom.mjs';

const VUE = { width: 1280, height: 720 }; const NOM = { width: 60, height: 26 }; const BULLE = { width: 220, height: 80 };
const cap = (de, vers) => Math.atan2(vers.x - de.x, vers.z - de.z);
// Une personne au milieu de la salle, le joueur à d mètres, tourné vers cible. Tailles rendues comme par le navigateur.
async function scene(env, visiteur, { d = 1.5, regard = 0, pitch = 0, ...options } = {}) {
  const { createOverlay } = await S('ui/overlay.js'); const g = await etatApresQ03(); const v = { id: 'v1', personId: 'nora', x: 7, z: 5, state: 'queued', steps: [], stepIdx: -1, counterWait: 0, timeline: [], ...visiteur }; g.state.visitors.v1 = v;
  const namesEl = env.doc.createElement('div'); const poser = namesEl.append.bind(namesEl);
  namesEl.append = (el) => { el.getBoundingClientRect = () => (el.querySelector('.thought').hidden ? NOM : BULLE); poser(el); };
  const o = createOverlay({ game: g, renderer: { anchorOf: () => null, screenOf: () => ({ x: 640, y: 300, visible: true }) }, hotsEl: env.doc.createElement('div'), namesEl, onAction: () => {} });
  const eye = { x: 7 - d, z: 5 }; const camera = { ...eye, y: 1.65, yaw: cap(eye, v) + regard, pitch, fov: 75 };
  return { g, image: (plus = {}) => { o.update(g.state, { eye, camera, viewport: VUE, ...options, ...plus }); const el = namesEl.children[0]; const [, x, y] = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(el.style.transform); return { cache: el.hidden, x: Number(x), y: Number(y) }; },
    parle: () => g.state.thoughts.push({ id: `th${g.state.thoughts.length}`, day: g.state.day, t: g.state.t, personId: 'nora', visitId: 'v1', cause: 'FULL', text: 'Déjà du monde.' }) };
}
const dom = (fn) => async () => { const env = installFakeDocument(); try { await fn(env); } finally { env.restore(); } };

test('client à côté ou derrière, muet : aucune étiquette ; s’il parle, sa bulle est au bord', dom(async (env) => {
  for (const regard of [Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const t = await scene(env, {}, { regard }); assert.equal(t.image().cache, true, `regard tourné de ${regard}`);
    t.parle(); const b = t.image(); assert.equal(b.cache, false); assert.ok(b.x - BULLE.width / 2 >= 0 && b.x + BULLE.width / 2 <= VUE.width && b.y - BULLE.height >= 0 && b.y <= VUE.height, JSON.stringify(b));
  }
}));

test('en face, de près : le nom reste au-dessus de la tête, à sa vraie hauteur', dom(async (env) => {
  const t = await scene(env, {}); const n = t.image(); assert.equal(n.cache, false); assert.ok(Math.abs(n.x - 640) < 1);
  // Regard baissé : l'ancrage frôle le haut de l'écran. L'étiquette se pose juste sous le bord, pas 96 px plus bas, sur la bouche.
  const bas = await scene(env, {}, { pitch: -0.52 }); const m = bas.image(); assert.equal(m.cache, false); assert.ok(m.y < 45, `bas de l’étiquette à ${m.y} px`);
  const plusBas = await scene(env, {}, { pitch: -0.75 }); assert.equal(plusBas.image().cache, true, 'tête hors de l’écran : pas de nom sur la poitrine');
}));

test('comptoir ouvert : le panneau donne le nom, l’étiquette du client servi ne montre que ce qu’il dit', dom(async (env) => {
  const t = await scene(env, { state: 'counter_wait' }); assert.equal(t.image().cache, false, 'panneau fermé'); assert.equal(t.image({ serving: 'v1' }).cache, true); t.parle(); assert.equal(t.image({ serving: 'v1' }).cache, false);
}));

test('main levée : de près, le nom laisse voir le « ! » ; de loin, il est au-dessus', dom(async (env) => {
  const lever = { state: 'wait_decision', askPlayer: true, timer: 60, decisionInfo: { need: 'bench', wait: 300, canRotate: false } };
  assert.equal((await scene(env, lever)).image().cache, true, 'à 1,5 m, l’invite dit « Répondre à Nora »'); assert.equal((await scene(env, lever, { d: 3.5 })).image().cache, false);
}));

test('client qui attend le joueur, tout près mais hors du champ : le repère de bord prend le relais du nom', async () => {
  const { placeIndicators } = await S('fp/indicators.js'); const oeil = { x: 6, y: 1.65, z: 5, pitch: 0, fov: 75 }; const nora = (x, z) => [{ kind: 'decision', id: 'v1', name: 'Nora', label: 'le banc', realSecondsLeft: 12, x, z }];
  for (const [quoi, yaw, bord] of [['à droite', -Math.PI / 2, 'right'], ['à gauche', Math.PI / 2, 'left'], ['de biais derrière', Math.PI - 0.4, null]]) {
    const l = placeIndicators(nora(6, 6.4), { ...oeil, yaw }, VUE); assert.equal(l.length, 1, quoi); if (bord) assert.equal(l[0].edge, bord, quoi);
  }
  assert.equal(placeIndicators(nora(6, 6.4), { ...oeil, yaw: 0 }, VUE).length, 0, 'en face'); assert.equal(placeIndicators(nora(6, 6.4), { ...oeil, yaw: 0, pitch: -1 }, VUE).length, 0, 'en face, regard baissé');
});

test('fiche d’un client : chaque état de la simulation a un libellé', async () => {
  const { STATE_LABEL } = await S('ui/whocard.js'); const source = readFileSync(new URL('../../static/jeux/gym-tycoon/js/sim/visits.js', import.meta.url), 'utf8');
  const etats = new Set([...source.matchAll(/\bstate(?: =|:) '(\w+)'/g), ...source.matchAll(/case '(\w+)':/g)].map((m) => m[1])); etats.delete('gone');
  for (const f of ['counter.js', 'day.js']) for (const m of readFileSync(new URL(`../../static/jeux/gym-tycoon/js/sim/${f}`, import.meta.url), 'utf8').matchAll(/release\([^)]*'(\w+)'\)|v\.state = '(\w+)'/g)) etats.add(m[1] ?? m[2]);
  assert.ok(etats.size >= 11, [...etats].join()); for (const e of etats) assert.ok(STATE_LABEL[e], `état « ${e} » sans libellé`); assert.deepEqual(Object.keys(STATE_LABEL).filter((e) => !etats.has(e)), [], 'aucun libellé d’un état qui n’existe pas');
});
