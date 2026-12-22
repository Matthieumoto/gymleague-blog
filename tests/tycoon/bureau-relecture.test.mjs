// J1c, constats de relecture du PC : fenêtre « Comparer » utilisable, double clic sans effet, visages gardés, une seule annonce par
// achat, attributs écrits seulement s'ils changent, avis de l'étape en tête, étape fêtée dans la barre de menus, icône du jour.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { S, etatApresQ03, clubEquipe } from './helpers.mjs';
import { bureau, kitDemande, meme } from './helpers/bureau.mjs';

const THREE_URL = new URL('../../static/jeu/vendor/three/three.module.js', import.meta.url).href;
registerHooks({ resolve: (spec, ctx, next) => (spec === 'three' ? { url: THREE_URL, format: 'module', shortCircuit: true } : next(spec, ctx)) });
const NB = '\u00a0';
const css = readFileSync(new URL('../../static/jeux/gym-tycoon/js/ui/pc/pc.css', import.meta.url), 'utf8');
const pas = (o) => ({ need: 'run', min: 20, status: 'missed', cause: 'NONE', ...o });
const visite = (id, personId, day, o = {}) => ({ id, personId, day, t0: 61200, steps: [pas()], closed: true, score: 40, waitSec: 0, ...o });
const avis = (id, personId, visitId, o = {}) => ({ id, personId, visitId, day: 2, rating: 2, text: 'Pas de tapis de course.', need: 'run', cause: 'NONE', ...o });

test('Avis, « Comparer » : la ligne de retour n’est pas un calque ; le fond d’écran garde sa classe pour lui seul', async () => {
  const g = await etatApresQ03(); const s = g.state;
  s.visits.v0 = visite('v0', 'lucie', 1); s.visits.v9 = visite('v9', 'lucie', 3, { steps: [pas({ status: 'done', cause: null })], retryOf: 'v0', score: 82 });
  s.reviews.push(avis('r1', 'lucie', 'v0', { read: true })); s.quests.active = ['Q08']; s.quests.step.Q08 = 'recover';
  await bureau(g, (t) => {
    t.icone('reviews').click(); t.bouton('reviews', 'Comparer').click();
    // Classes posées en calque plein cadre par la feuille de style : aucune ne doit servir dans une fenêtre.
    const calques = [...css.matchAll(/^([^{@/]+)\{[^}]*position: absolute; inset: 0;/gm)].flatMap((m) => m[1].match(/\.[\w-]+/g) ?? []).map((c) => c.slice(1));
    assert.ok(calques.includes('pc-back')); for (const c of calques) meme(t.win('reviews').querySelector(`.${c}`), null, `calque ${c} dans la fenêtre`);
    assert.ok(t.win('reviews').querySelector('.pc-return')); assert.match(css, /\.pc-return \{/); assert.equal(t.$$('.pc-back').length, 1);
  });
});

test('double clic : clôturer la caisse ne passe pas au jour suivant, « Laisser partir » ne fait partir qu’une personne', async () => {
  const g = await clubEquipe({ seed: 1812 }); g.state.quests.flags.clockRunning = true; let n = 0; const { beginDay } = await S('sim/day.js'); beginDay(g.state); while (g.state.phase !== 'closed' && n++ < 60000) g.advance(1 / 6);
  await bureau(g, (t) => {
    t.icone('today').click(); const grand = () => t.win('today').querySelector('.pc-big'); grand().fire('click', { detail: 1 }); assert.deepEqual(g.state.closedDays, [1]);
    grand().fire('click', { detail: 2 }); assert.equal(g.state.day, 1, 'deuxième clic du double clic'); assert.equal(t.sheets.kind, 'pc');
    assert.match(grand().textContent, /Caisse clôturée/); assert.equal(grand().getAttribute('aria-disabled'), 'true'); grand().fire('click', { detail: 1 }); assert.equal(g.state.day, 1, 'le temps de lire : rien ne part');
    t.timers.run(1000); assert.equal(grand().textContent, 'Passer au jour suivant'); assert.ok(grand().classList.contains('goal-btn')); grand().fire('click', { detail: 1 }); assert.equal(g.state.day, 2);
  });
  const h = await etatApresQ03(); let liste = ['nora', 'malik'].map((p, i) => ({ contractId: `c${i}`, personId: p, name: p, lastDay: 33 })); h.pendingRenewals = () => liste; h.answerRenewal = (id) => { liste = liste.filter((r) => r.contractId !== id); return { ok: true, message: 'Parti.' }; };
  await bureau(h, (t) => {
    t.icone('today').click(); t.bouton('today', 'Laisser partir').fire('click', { detail: 1 }); t.bouton('today', 'Laisser partir').fire('click', { detail: 2 }); assert.equal(liste.length, 1);
    t.bouton('today', 'Laisser partir').click(); assert.equal(liste.length, 0, 'au clavier (detail 0), le bouton répond');
  });
});

test('visages : 60 avis redessinés ne redemandent aucun rendu ; la mémoire en garde plus que la sauvegarde n’a d’avis', async () => {
  const { MAX_FACES } = await S('ui/thumbs.js'); const { PURGE } = await S('sim/purge.js'); assert.ok(MAX_FACES > PURGE.reviews, `${MAX_FACES} visages pour ${PURGE.reviews} avis`);
  const g = await etatApresQ03(); const s = g.state; let demandes = 0; const { h } = await S('ui/dom.js');
  for (let i = 0; i < PURGE.reviews; i += 1) { s.people[`p${i}`] = { id: `p${i}`, name: `P${i}` }; s.visits[`v${i}`] = visite(`v${i}`, `p${i}`, 1); s.reviews.push(avis(`r${i}`, `p${i}`, `v${i}`)); }
  await bureau(g, (t) => {
    t.icone('reviews').click(); assert.equal(demandes, PURGE.reviews); const premier = t.win('reviews').querySelector('.face');
    t.pc.draw(); t.bouton('reviews', 'Ouvrir').click(); assert.equal(demandes, PURGE.reviews, 'aucun nouveau rendu'); meme(t.win('reviews').querySelector('.face'), premier);
    t.win('reviews').querySelector('.pc-win-close').click(); t.timers.run(300); t.dockIcone('reviews').click(); assert.equal(demandes, 2 * PURGE.reviews, 'fenêtre fermée : rien n’est gardé');
  }, { face: () => { demandes += 1; return h('span', { class: 'face' }); } });
});

test('vignettes : libérer une scène libère aussi ses lumières (donc leur carte d’ombre)', async () => {
  const { release } = await S('ui/thumbs.js'); const THREE = await import(THREE_URL); const scene = new THREE.Scene(); const vus = [];
  const sun = new THREE.DirectionalLight(); sun.shadow.dispose = () => vus.push('ombre'); const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()); m.geometry.addEventListener('dispose', () => vus.push('forme')); m.material.addEventListener('dispose', () => vus.push('matière'));
  scene.add(sun, m); release(scene); assert.deepEqual(vus.sort(), ['forme', 'matière', 'ombre']);
});

test('achat au PC : une seule phrase, avec l’article et le montant ; le HUD derrière se tait', async () => {
  await bureau(await kitDemande(), (t) => {
    const dit = () => t.$$('[role="status"]').at(-1).textContent; t.icone('catalog').click(); t.image(0); t.carte('bench_kit').querySelector('button').click();
    assert.equal(dit(), `Kit du banc : acheté, 180,00${NB}€ dépensés.`); t.image(10); t.image(26); assert.equal(dit(), `Kit du banc : acheté, 180,00${NB}€ dépensés.`, 'le montant n’efface pas l’article'); assert.equal(t.$('.fp-amount').hidden, false, 'le montant se voit toujours');
    t.game.state.cashCents += 4200; t.image(5000); assert.equal(dit(), `42,00${NB}€ encaissés`, 'un autre mouvement s’annonce');
  });
  const { installFakeDocument, fakeTimers } = await import('./helpers/fake-dom.mjs'); const env = installFakeDocument();
  try {
    const { createStatusView } = await S('fp/status.js'); const v = createStatusView({ timers: fakeTimers() }); v.set({ cashCents: 1000, now: 0 }); v.set({ cashCents: 2000, now: 10, quiet: true }); assert.equal(v.live.textContent, '', 'un écran couvre la salle'); v.set({ cashCents: 3000, now: 900, quiet: false }); assert.match(v.live.textContent, /encaissés/);
  } finally { env.restore(); }
});

test('barre de menus : au repos, aucun attribut réécrit d’une image à l’autre', async () => {
  await bureau(await kitDemande(), (t) => {
    t.icone('catalog').click(); t.image(0); const step = t.$('.pc-step'); let n = 0; const set = step.setAttribute.bind(step); step.setAttribute = (k, v) => { n += 1; set(k, v); };
    for (let i = 1; i < 60; i += 1) t.image(i * 16); assert.equal(n, 0); assert.match(step.getAttribute('aria-label'), /ouvrir Catalogue/); assert.equal(step.getAttribute('aria-disabled'), 'false');
  });
});

test('Avis : celui que l’étape vise passe en tête et y reste ; la fenêtre remonte jusqu’à lui', async () => {
  const g = await etatApresQ03(); const s = g.state; const gens = ['nora', 'malik', 'lucie', 'sami'];
  gens.forEach((p, i) => { s.visits[`v${i}`] = visite(`v${i}`, p, 1); s.reviews.push(avis(`r${i}`, p, `v${i}`, { read: true, cause: 'OK', need: null })); }); Object.assign(s.reviews[0], { cause: 'NONE', need: 'run' });
  s.quests.active = ['Q08']; s.quests.step.Q08 = 'propose'; g.run = (fn) => fn();
  await bureau(g, (t) => {
    const ordre = () => t.$$('.pc-review').map((r) => r.getAttribute('data-review')); t.icone('reviews').click(); assert.deepEqual(ordre(), ['r0', 'r3', 'r2', 'r1']); assert.ok(t.$$('.pc-review')[0].querySelector('.goal-btn'));
    const corps = t.win('reviews').querySelector('.pc-win-body'); corps.scrollTop = 300; t.pc.draw(); assert.equal(corps.scrollTop, 300, 'même étape : le défilement ne bouge pas');
    t.bouton('reviews', 'Proposer un essai').click(); assert.deepEqual(ordre(), ['r0', 'r3', 'r2', 'r1']); s.quests.step.Q08 = 'attente'; t.pc.draw(); assert.deepEqual(ordre()[0], 'r0', 'rien ne saute après le clic');
    s.callbacks = []; s.visits.v9 = visite('v9', 'sami', 3, { retryOf: 'v3' }); s.quests.step.Q08 = 'recover'; t.pc.draw(); assert.equal(ordre()[0], 'r3'); assert.equal(corps.scrollTop, 0, 'nouvel avis visé : on remonte');
  });
});

test('étape finie au PC : la barre de menus la coche, puis montre la suivante', async () => {
  await bureau(await kitDemande(), (t) => {
    t.icone('catalog').click(); t.image(0); const step = t.$('.pc-step'); assert.equal(step.dataset.done, 'false'); t.carte('bench_kit').querySelector('button').click(); t.image(16);
    assert.equal(step.dataset.done, 'true'); assert.match(step.textContent, /Achète le kit du banc/); assert.ok(step.querySelector('.pc-step-tick')); assert.doesNotMatch(step.textContent, /sur 3/, 'une coche, pas un compte');
    t.timers.run(1700); t.image(1716); assert.equal(step.dataset.done, 'false'); assert.match(step.textContent, /Place le banc dans la salle.*3 sur 3/s);
  });
});

test('mission finie au PC : la carte entière s’efface pendant la fête, puis revient avec la suite', async () => {
  const g = await etatApresQ03();
  await bureau(g, (t) => {
    t.image(0); const carte = t.$('.pc-goal'); assert.equal(carte.dataset.out, 'false'); g.state.quests.active = []; t.image(16); assert.equal(carte.dataset.out, 'true'); assert.equal(t.$('.fp-done').hidden, false);
    t.timers.run(3000); t.image(3016); assert.equal(carte.dataset.out, 'false'); assert.match(css, /\.pc-goal\[data-out="true"\]/);
  });
});

test('Aujourd’hui : l’icône de la fenêtre suit le jour, avec le numéro seul', async () => {
  const g = await etatApresQ03();
  await bureau(g, (t) => { t.icone('today').click(); const mark = () => t.win('today').querySelector('.pc-win-mark').querySelector('text').textContent; assert.equal(mark(), '1'); g.state.day = 2; t.pc.draw(); assert.equal(mark(), '2'); assert.equal(t.icone('today').querySelector('text').textContent, 'J2'); });
});

test('écran du PC dans la salle : le bureau « Fonte » en petit, aux couleurs du club, éteint sans courant, redessiné au changement', async () => {
  const { installFakeDocument } = await import('./helpers/fake-dom.mjs'); const env = installFakeDocument(); const faits = [];
  const g = new Proxy({}, { get: (o, k) => (k in o ? o[k] : (...a) => { faits.push([k, ...a, o.fillStyle]); return { addColorStop() {} }; }), set: (o, k, v) => { o[k] = v; return true; } });
  const create = env.doc.createElement; env.doc.createElement = (tag) => Object.assign(create(tag), tag === 'canvas' ? { getContext: () => g } : {});
  try {
    const { createScreen } = await S('ui/materials.js'); const { APP_COLORS } = await S('ui/pc/icons.js'); const screen = createScreen(); const look = { name: 'Les Forges', color: '#7657a3', on: true };
    assert.equal(screen.show(look), true); const couleurs = new Set(faits.map((f) => f.at(-1))); for (const c of ['#7657a3', '#eef0f3', ...Object.values(APP_COLORS)]) assert.ok(couleurs.has(c), c);
    assert.ok(faits.some((f) => f[0] === 'fillText' && f[1] === 'LES FORGES')); const n = faits.length; assert.equal(screen.show({ ...look }), false); assert.equal(faits.length, n, 'rien de neuf : rien à dessiner');
    assert.equal(screen.show({ ...look, name: 'Le Hangar' }), true); faits.length = 0; assert.equal(screen.show({ ...look, on: false }), true); assert.equal(faits.some((f) => f[0] === 'fillText'), false, 'éteint'); assert.equal(screen.show({ ...look, name: 'Autre', on: false }), false);
  } finally { env.restore(); }
});
