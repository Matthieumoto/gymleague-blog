// L'histoire câblée (ui/story.js, fp/nightend.js, ui/waitctl.js) : l'intro ne joue que dans une partie vierge et rend la main au jeu ; la nuit tient
// jusqu'à l'écran du lendemain ; le bonnet, le mot de Marc et le carnet arrivent dans l'ordre ; la touche F s'arrête d'elle-même.
import './three-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03, menage } from './helpers.mjs';
import { installFakeDocument } from './helpers/fake-dom.mjs';

const DT = 1 / 60; const Q01 = [{ type: 'QuestDone', quest: 'Q01', day: 1 }];
// Partie neuve, au bout de Q01 : rideau, courant, appel ; propre : la salle est nettoyée, la mission est finie.
async function finDeNuit(propre = true) { const { Game } = await S('game.js'); const g = Game.fresh({ dev: true }); for (const a of ['curtain', 'breaker']) g.interact(a); g.answerCall(g.ringing().id, 'equipped'); g.nameHero('Samir'); if (propre) menage(g); g.events(); return g; }

async function monde(g, fn, { calme = false, plan = false, holdMode = 'hold', pageWaits = () => false } = {}) {
  const env = installFakeDocument(); try {
    const { createStory } = await S('ui/story.js'); const n = { rendu: [], sons: [], messages: [], sousTitres: [], places: [], regards: [], pages: 0, marques: 0, ruban: [], attente: [], vite: [], intros: [], laches: [], vue: plan ? 'plan' : 'fp', focus: 0, outils: [], caches: 0, bonnet: null, lendemain: 0 };
    const renderer = { holdNight: (on) => n.rendu.push(['nuit', on]), clearDrapes: () => n.rendu.push(['draps']), tool: { set: (t) => n.outils.push(t) }, story: { cap: (v) => { n.bonnet = v; }, page: (v) => { if (n.ruban.at(-1) !== v) n.ruban.push(v); } } };
    const hud = { flash: (t) => n.messages.push(t), subtitle: (t, o) => n.sousTitres.push([t, o.ms]), setWait: (w) => n.attente.push(w && `${w.before}${w.key}${w.after}`.replace(/\u00a0/g, ' ')), setFast: (on) => n.vite.push(on), setTool: (t) => n.outils.push(t), refocus: () => { n.focus += 1; }, markPage: (on = true) => { if (on) n.pages += 1; else n.marques += 1; } };
    const shell = { hud, audio: { play: (s) => n.sons.push(s), unlock() {}, soften() {} }, settings: { holdMode, keys: { interact: 'KeyE', wait: 'KeyF' } }, keyLabel: (c) => c.replace('Key', '') };
    const fp = { body: { x: 6, z: 5, yaw: 0, pitch: 0 }, teleport(p) { this.body = { ...this.body, ...p }; n.places.push(p); }, turnTo: (p) => n.regards.push(p) }; const input = { resume() {}, drop: (a) => n.laches.push(a) };
    let etape = null; const nuit = {}; const makeNextDay = (o) => { Object.assign(nuit, o); return { get active() { return etape !== null; }, get rising() { return etape === 'rise'; }, play() { n.lendemain += 1; etape = 'fall'; } }; }; const avance = (e) => { etape = e; if (e === 'dark') nuit.onDark(); if (e === null) nuit.onDone(); };
    const make = (o) => { const i = { active: true, phase: 'ask', head: { yaw: 0, pitch: 0 }, frame: (dt, p) => { i.images = (i.images ?? 0) + 1; i.suspendu = p.paused; if (i.panne) throw new Error('panne'); }, finish: () => { if (i.active) i.finir({ skipped: true }); }, finir: (r) => { i.active = false; o.onDone(r); }, o }; n.intros.push(i); return i; };
    const story = createStory({ game: g, renderer, shell, still: () => calme, input, fp, start: { x: 5.5, z: 2.65, yaw: 2, pitch: -0.2 }, isPlan: () => n.vue === 'plan', toFirst: () => { n.vue = 'fp'; }, onIntro: () => { n.caches += 1; }, pageWaits, root: n.page = env.doc.createElement('div'), make, makeNextDay });
    const image = (nb = 1, o = {}) => { for (let k = 0; k < nb; k += 1) story.frame(DT, { playing: true, actions: {}, busy: false, goal: 'idle', ...o }); }; return await fn({ story, n, image, avance, fp, g });
  } finally { env.restore(); }
}

test('intro : partie vierge seulement ; intro=non ne la coupe que sur l’hôte de développement', async () => {
  const { opensWithIntro } = await S('ui/story.js'); const { Game } = await S('game.js'); const neuve = Game.fresh().state; const q = (t) => new URLSearchParams(t); assert.equal(opensWithIntro(neuve, q(''), false), true); assert.equal(opensWithIntro(neuve, q('intro=non'), true), false); assert.equal(opensWithIntro(neuve, q('intro=non'), false), true, 'en ligne, l’adresse ne change rien'); assert.equal(opensWithIntro(neuve, q('intro=oui'), true), true);
  assert.equal(opensWithIntro((await finDeNuit()).state, q(''), false), false); assert.equal(opensWithIntro({ ...neuve, renov: null }, q(''), false), false, 'partie d’avant');
});

test('intro : le temps du jeu attend ; à la fin, le joueur est à la place de départ, la tête où elle était, et les avis retenus sont dits', async () => {
  const { Game } = await S('game.js'); const g = Game.fresh({ dev: true }); const avant = g.serialize();
  await monde(g, ({ story, n }) => {
    assert.equal(story.introFrame(DT), false); story.play(); assert.deepEqual([n.caches, n.outils], [1, [null, null]], 'ni flèches ni balai dans la rue'); assert.ok(g.pauses.has('intro')); assert.equal(story.introFrame(DT), true); assert.equal(n.intros[0].suspendu, false); g.pause('contexte'); story.introFrame(DT); assert.equal(n.intros[0].suspendu, true, 'carte graphique perdue'); g.resume('contexte');
    story.whenFree(() => n.messages.push('avis')); assert.deepEqual(n.messages, []); n.intros[0].head = { yaw: 0.1, pitch: -0.05 }; n.intros[0].finir({ skipped: false }); assert.deepEqual(n.places, [{ x: 5.5, z: 2.65, yaw: 2.1, pitch: -0.25 }]); assert.equal(g.pauses.size, 0); assert.deepEqual(n.messages, ['avis']); assert.equal(n.focus, 1); assert.equal(story.introFrame(DT), false);
    assert.equal(story.hushed('idle'), true, 'la carte attend une seconde'); for (let k = 0; k < 61; k += 1) story.frame(DT, { playing: true }); assert.equal(story.hushed('idle'), false);
  }); assert.equal(g.serialize(), avant);
});

test('revoir l’intro : en entier tant que rien n’a commencé, puis en noir ; le joueur reste où il était', async () => {
  const { Game } = await S('game.js'); await monde(Game.fresh({ dev: true }), ({ story, n }) => { story.replay(); assert.equal(n.intros[0].o.replay, 'full'); n.intros[0].finir({ skipped: true }); assert.deepEqual(n.places, [], 'passée : il reste où il était'); story.replay(); n.intros[1].finir({ skipped: false }); assert.equal(n.places.length, 1); });
  const g = await etatApresQ03(); const avant = g.serialize(); await monde(g, ({ story, n }) => { story.replay(); assert.equal(n.intros[0].o.replay, 'dark'); story.replay(); assert.equal(n.intros.length, 1, 'une seule à la fois'); n.intros[0].finir({ skipped: false }); assert.deepEqual(n.places, []); }); assert.equal(g.serialize(), avant, 'au caractère près');
});

test('fin de Q01 : fête, photo, noir, puis le matin ; la nuit tient, tout est fermé, l’affichage ne dit rien du jour 1', async () => {
  await monde(await finDeNuit(), ({ story, n, image, avance }) => {
    story.events(Q01); assert.deepEqual(n.rendu, [['nuit', true]]); assert.equal(story.locked, true); image(1); assert.equal(n.bonnet, false, 'pas de bonnet dans la nuit'); assert.deepEqual([story.moment.clock, story.moment.day, story.moment.cash, story.moment.phrase], ['', null, true, 'un soir d’octobre']);
    image(150, { goal: 'quest', photoDue: true }); assert.equal(story.hushed('quest'), false, 'la fête se voit'); image(30, { photoDue: true }); assert.equal(story.hushed('idle'), true); assert.equal(n.lendemain, 0); image(200, { photoOpen: true, busy: true }); assert.equal(n.lendemain, 0, 'le joueur regarde sa photo aussi longtemps qu’il veut'); image(1); assert.equal(n.lendemain, 1, 'photo fermée : le noir tombe');
    assert.equal(story.frozen, true); assert.deepEqual(story.actions({ forward: true }), {}); avance('dark'); assert.deepEqual(n.rendu, [['nuit', true], ['nuit', false], ['draps']]); assert.deepEqual([n.places[0].x, n.places[0].yaw, n.places[0].pitch], [6, Math.PI, -0.45]); assert.ok(Math.abs(n.places[0].z - 2.4) < 1e-3); image(1); assert.equal(n.bonnet, true); assert.equal(n.regards.length, 0, 'encore noir'); assert.equal(story.moment.clock, 'Avant l’ouverture');
    avance('rise'); image(1); assert.equal(n.regards[0].x, 6); assert.ok(Math.abs(n.regards[0].z - 0.52) < 1e-9, 'le regard descend jusqu’au bonnet, sans que l’invite le cache'); avance(null); assert.equal(story.locked, false); image(1); assert.equal(story.hushed('idle'), true); image(61); assert.equal(story.hushed('idle'), false, 'la carte suivante arrive');
  });
});

test('sans photo : le noir tombe deux secondes après la fête, jamais devant un écran, un geste ou le menu pause ; vue plan : retour en première personne', async () => {
  await monde(await finDeNuit(), ({ story, n, image, avance }) => {
    story.events(Q01); image(60, { goal: 'quest' }); image(110); assert.equal(n.lendemain, 0); image(600, { busy: true }); assert.equal(n.lendemain, 0); image(15); assert.equal(n.lendemain, 1); avance('dark'); assert.equal(n.vue, 'fp');
  }, { plan: true });
  await monde(await finDeNuit(), ({ story, n, image, avance, fp }) => { story.events(Q01); image(1, { photoOpen: true, busy: true }); image(1); avance('dark'); avance('rise'); image(5, { playing: false }); avance(null); image(5, { playing: false }); assert.equal(n.regards.length, 0, 'voile affiché : le regard attend'); image(1); assert.equal(n.regards.length, 1, 'il reprend la main sans bouger'); story.events(Q01); image(1, { photoOpen: true, busy: true }); image(1); avance('dark'); avance('rise'); fp.body.z = 5; image(5); assert.equal(n.regards.length, 1, 'il est déjà ailleurs'); });
});

test('le lendemain ne part ni d’un état comparé, ni d’une partie déjà ouverte ; un état remplacé en route relâche la nuit', async () => {
  const { nightEnds } = await S('fp/nightend.js'); const ouvert = await etatApresQ03(); assert.equal(nightEnds(ouvert.state, Q01), false, 'horloge lancée'); const g = await finDeNuit(); assert.equal(nightEnds(g.state, []), false); assert.equal(nightEnds(g.state, [{ type: 'QuestDone', quest: 'Q02' }]), false); assert.equal(nightEnds({ ...g.state, renov: null }, Q01), false);
  await monde(g, ({ story, n, image }) => { story.events(Q01); g.state = ouvert.state; image(400); assert.equal(n.lendemain, 0); assert.deepEqual(n.rendu, [['nuit', true], ['nuit', false]]); assert.equal(story.locked, false); });
});

test('bonnet : clés, mot de Marc avec le prénom, une seule fois ; la page du carnet s’annonce après, avec sa ligne la première fois seulement', async () => {
  const { SOUNDS } = await S('fp/audio.js'); await monde(await finDeNuit(), ({ story, n, image, avance }) => {
    story.events(Q01); image(1, { photoOpen: true, busy: true }); image(1); avance('dark'); avance('rise'); avance(null); image(300); assert.deepEqual(n.sons, [], 'le bonnet passe d’abord'); story.takeCap(); assert.deepEqual(n.sons, [SOUNDS.KEYS]); assert.deepEqual(n.sousTitres, [['(Dedans, des clés et un mot : « Ouvre ce soir si tu veux, Samir. Tu me diras combien il reste. Marc. »)', 7000]]); image(1); assert.equal(n.bonnet, false);
    story.takeCap(); assert.equal(n.sousTitres.length, 1); image(400); assert.equal(n.sons.length, 1, 'le mot se lit'); image(60); assert.deepEqual([n.sons.at(-1), n.messages, n.pages], [SOUNDS.PAPER, ['Le carnet : une page de plus.'], 1]);
    story.events([{ type: 'QuestDone', quest: 'Q02', day: 1 }]); image(60, { goal: 'quest' }); assert.equal(n.sons.length, 2, 'après la fête'); image(50); assert.equal(n.sons.length, 3); assert.equal(n.messages.length, 1); assert.equal(n.pages, 2, 'sans un mot, mais un carnet se montre près de l’heure'); story.events([{ type: 'QuestDone', quest: 'Q99', day: 1 }]); image(200); assert.equal(n.sons.length, 3, 'mission sans page');
  });
});

test('première nuit : pousser vers la rue plus d’une seconde, rideau levé, une seule fois', async () => {
  await monde(await finDeNuit(false), ({ n, image, fp }) => {
    Object.assign(fp.body, { x: 6, z: 0.3, yaw: Math.PI }); image(50, { actions: { forward: true } }); image(5); image(50, { actions: { forward: true } }); assert.deepEqual(n.messages, [], 'il a relâché'); image(30, { actions: { forward: true } }); assert.deepEqual(n.messages, ['Pas tout de suite.']); image(300, { actions: { forward: true } }); assert.equal(n.messages.length, 1);
  });
  const { pushesOut } = await S('fp/nightend.js'); const porte = { x0: 5, x1: 7 }; assert.equal(pushesOut({ x: 6, z: 0.3, yaw: 0 }, { back: true }, porte), true, 'à reculons'); assert.equal(pushesOut({ x: 6, z: 0.3, yaw: 0 }, { forward: true }, porte), false); assert.equal(pushesOut({ x: 9, z: 0.3, yaw: Math.PI }, { forward: true }, porte), false, 'contre la vitre'); assert.equal(pushesOut({ x: 6, z: 1, yaw: Math.PI }, { forward: true }, porte), false); assert.equal(pushesOut({ x: 6, z: 0.3, yaw: Math.PI / 2 }, { right: true }, porte), true, 'de côté');
  await monde(await finDeNuit(), ({ n, image, fp }) => { Object.assign(fp.body, { x: 6, z: 0.3, yaw: Math.PI }); image(200, { actions: { forward: true } }); assert.deepEqual(n.messages, [], 'le jour, plus rien'); });
});

test('touche F : l’invite après deux secondes sans rien, puis la touche ; quelqu’un arrive : le temps reprend son pas et il faut rappuyer', async () => {
  // Trop près du premier client pour que l'horloge défile d'un coup (sim/lull.js) : seule l'allure change.
  const presque = async () => { const g = await etatApresQ03(); g.state.t = 18 * 3600 + 10 * 60 + 10; return g; }; await monde(await etatApresQ03(), ({ story, n, image }) => { image(600); assert.deepEqual([story.lull, story.waiting, n.attente], [false, false, ['Tenir F : laisser passer le temps']], 'à 18 h 00, tout prêt : rien ne part seul'); story.wait('start'); image(29); assert.equal(story.lull, false); image(4); assert.equal(story.lull, true); });
  await monde(await presque(), ({ story, n, image, g }) => {
    image(110); assert.deepEqual(n.attente, []); image(20); assert.deepEqual(n.attente, ['Tenir F : laisser passer le temps']); story.wait('start'); image(1); assert.deepEqual([story.waiting, g.effectiveSpeed, n.vite], [true, 'wait', [true]]); assert.equal(n.attente.at(-1), null, 'la touche est tenue : l’invite s’efface');
    const { signals } = g; g.signals = () => [{ kind: 'counter', id: 'x' }]; image(1); assert.deepEqual([story.waiting, g.waiting, n.vite, n.laches], [false, false, [true, false], ['wait']]); g.signals = signals; story.wait('end'); image(370); assert.equal(story.waiting, false); assert.equal(n.attente.at(-1), 'Tenir F : laisser passer le temps'); image(1, { busy: true }); assert.equal(n.attente.at(-1), null, 'un écran est ouvert');
  });
  await monde(await presque(), ({ story, n, image }) => { image(370); assert.equal(n.attente.at(-1), 'F : laisser passer le temps'); story.wait('start'); image(1); assert.equal(n.attente.at(-1), 'F : arrêter'); story.wait('end'); image(1); assert.equal(story.waiting, false); }, { holdMode: 'toggle' });
  await monde(await finDeNuit(false), ({ story, n, image }) => { image(900); assert.deepEqual(n.attente, [], 'la nuit, l’horloge ne tourne pas'); story.wait('start'); assert.equal(story.waiting, false); assert.deepEqual(n.laches, ['wait']); });
});

test('partie ouverte ailleurs, session finie ou envoi refusé pendant l’intro : elle finit sur-le-champ, la carte reste seule', async () => {
  const { Game } = await S('game.js'); for (const images of [0, 5]) { const g = Game.fresh({ dev: true }); await monde(g, ({ story, n }) => { story.play(); for (let k = 0; k < images; k += 1) story.introFrame(DT); g.pause('halt'); assert.equal(story.introFrame(DT), true); assert.equal(story.intro, null); assert.equal(n.intros[0].images ?? 0, images, 'plus une image'); assert.deepEqual([...g.pauses], ['halt'], 'la partie, elle, reste arrêtée'); }); }
});

test('image impossible en pleine intro : elle s’arrête, le jeu revient, l’erreur est écrite', async (t) => {
  const { Game } = await S('game.js'); const ecrit = []; t.mock.method(console, 'error', (...a) => ecrit.push(a[0])); const g = Game.fresh({ dev: true }); await monde(g, ({ story, n }) => { story.play(); story.introFrame(DT); n.intros[0].panne = true; assert.equal(story.introFrame(DT), true); assert.equal(story.intro, null); assert.equal(g.pauses.size, 0); assert.equal(story.introFrame(DT), false); }); assert.deepEqual(ecrit, ['Gym Tycoon : intro interrompue']);
});

test('carnet posé : ruban orange tant qu’une page attend ; la page est sombre la première nuit, jusqu’au noir', async () => {
  let neuve = false; await monde(await finDeNuit(), ({ story, n, image, avance }) => { story.events(Q01); image(1); assert.deepEqual(n.ruban, [false]); assert.equal(n.page.dataset.night, 'true'); neuve = true; image(1); assert.deepEqual(n.ruban, [false, true]); image(1, { photoOpen: true, busy: true }); image(1); avance('dark'); image(1); assert.equal(n.page.dataset.night, 'false'); avance('rise'); avance(null); image(600); assert.deepEqual([n.pages, n.marques], [1, 0]); neuve = false; image(1); assert.deepEqual(n.ruban, [false, true, false]); assert.equal(n.marques, 1, 'page lue : la marque s’en va'); }, { pageWaits: () => neuve });
});
