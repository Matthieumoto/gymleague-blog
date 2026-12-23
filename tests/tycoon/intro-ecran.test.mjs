// L'intro à l'écran (contrat docs/jeux/J3B-HISTOIRE.md, H8 à H19, H60 à H62) : écran d'avant, « Passer », gestes, pause, sous-titres, « Revoir »,
// décor en retard. Faux document, faux moteur : aucune image.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
import { FakeTarget, installFakeDocument } from './helpers/fake-dom.mjs';

const DT = 1 / 60; const tour = () => new Promise((ok) => setImmediate(ok));
const REGLAGES = Object.freeze({ fov: 75, headBob: true, sensitivity: 1, invertY: false, holdMode: 'hold', keys: { interact: 'KeyE', pause: 'Escape' } });
async function monte(t, o = {}) {
  const { doc, restore } = installFakeDocument(); t.after(restore); const { createIntro } = await S('ui/intro/intro.js'); const { COPY } = await S('data/intro.js'); const win = new FakeTarget(); const j = { fins: [], gestes: 0, scenes: [], vues: [], sons: [], tenu: [], arrets: 0, demarrages: 0 };
  const renderer = { setFp: (v) => j.vues.push(v), intro: { asleep: { dark: true }, start: async () => { j.demarrages += 1; if (o.panne) throw new Error('panne'); return o.pret ?? true; }, set: (s, dt, n) => j.scenes.push([s, n]), stop: () => { j.arrets += 1; } } };
  const audio = { play: (n, x) => j.sons.push([n, x]), loop: () => ({ set() {}, stop() {} }), muffle() {}, hold: (on) => j.tenu.push(on), setListener() {} };
  const intro = createIntro({ renderer, audio, settings: () => ({ ...REGLAGES, ...o.reglages }), still: () => Boolean(o.calme), onDone: (r) => j.fins.push(r), gesture: () => { j.gestes += 1; }, covered: () => Boolean(j.carte), replay: o.replay ?? null, root: doc.body, doc, win });
  const ecran = () => doc.body.children.find((c) => c.id === 'intro'); const texte = (c) => ecran().querySelector(c).textContent; const boutons = () => ecran().querySelectorAll('button').filter((b) => !b.hidden && !b.parentNode.parentNode.hidden).map((b) => b.textContent); const clic = (nom) => ecran().querySelectorAll('button').find((b) => b.textContent === nom).click();
  const passe = (s, n = Math.round(s / DT)) => { for (let i = 0; i < n && intro.active; i += 1) intro.frame(DT); }; const jusqua = (sec) => { for (let i = 0; i < 9000 && intro.active && intro.t < sec; i += 1) intro.frame(DT); };
  const lance = async () => { clic(COPY.start); await tour(); passe(0.4); }; return { intro, j, win, doc, COPY, ecran, texte, boutons, clic, passe, jusqua, lance, touche: (code, x) => win.fire('keydown', { code, ...x }), lache: (code) => win.fire('keyup', { code }) };
}

test('écran d’avant : la phrase, deux boutons, « Commencer » d’abord ; rien ne joue avant', async (t) => {
  const m = await monte(t); assert.equal(m.texte('#intro-panel-text'), m.COPY.warn); assert.equal(m.texte('.intro-beta'), 'Bêta'); assert.deepEqual(m.ecran().querySelector('.intro-choices').children.map((b) => b.textContent), [m.COPY.start, m.COPY.skip]); assert.equal(m.doc.activeElement.textContent, m.COPY.start);
  m.passe(2); assert.equal(m.intro.t, 0); assert.equal(m.j.demarrages, 0); assert.equal(m.j.gestes, 0, 'ni son ni souris avant un geste'); const e = m.touche('Enter'); assert.equal(e.defaultPrevented, false, 'le bouton prend Entrée de lui-même'); await m.lance(); assert.equal(m.j.gestes, 1); assert.equal(m.intro.phase, 'play'); m.passe(1); assert.ok(m.intro.t > 0.9);
});

test('passer : Entrée seulement, une fois la première seconde passée ; un noir, la phrase, puis le jeu, une seule fois', async (t) => {
  const m = await monte(t); await m.lance(); m.passe(0.3); m.touche('Enter'); assert.equal(m.intro.phase, 'play', 'l’Entrée de « Commencer »'); m.passe(1); m.touche('Enter', { repeat: true }); assert.equal(m.intro.phase, 'play', 'appui répété'); m.touche('Enter'); assert.equal(m.intro.phase, 'told'); m.passe(0.3); assert.equal(m.ecran().querySelector('.intro-told').hidden, true, 'd’abord le noir'); m.passe(0.3); assert.equal(m.texte('.intro-told'), m.COPY.skipped);
  assert.deepEqual(m.j.fins, []); m.passe(7); assert.deepEqual(m.j.fins, [{ skipped: true }]); assert.equal(m.j.arrets, 1); assert.equal(m.intro.active, false); m.intro.finish(); assert.equal(m.j.fins.length, 1);
});

test('passer, puis abréger la phrase d’un appui ; le bouton fait comme la touche', async (t) => {
  const m = await monte(t); await m.lance(); m.passe(1); m.ecran().querySelector('.intro-skip').click(); assert.equal(m.intro.phase, 'told'); m.touche('Space'); assert.equal(m.intro.active, true, 'le même appui n’abrège pas'); m.lache('Space'); m.passe(1); m.touche('Space'); assert.equal(m.intro.active, false); const n = await monte(t); n.clic(n.COPY.skip); assert.equal(n.intro.phase, 'told', 'depuis l’écran d’avant'); assert.equal(n.j.demarrages, 0); n.passe(7); assert.deepEqual(n.j.fins, [{ skipped: true }]);
});

test('Espace, E, un clic ou le doigt ailleurs ne passent jamais', async (t) => {
  const m = await monte(t); await m.lance(); for (const sec of [2, 9, 17, 23, 30, 36, 42, 47, 53, 62]) { m.jusqua(sec); for (const f of [() => { m.touche('Space'); m.passe(0.1); m.lache('Space'); }, () => { m.win.fire('pointerdown', { clientX: 3, clientY: 3 }); m.passe(0.1); m.win.fire('pointerup', {}); }, () => { m.touche('KeyE'); m.lache('KeyE'); }]) f(); assert.equal(m.intro.phase, 'play', `${sec} s`); }
});

test('passer à dix moments : toujours la même fin, la salle est rendue', async (t) => {
  for (const sec of [1, 6, 18, 26, 32, 38, 44, 52, 57, 74]) { const m = await monte(t); await m.lance(); m.jusqua(sec); m.touche('Enter'); m.passe(8); assert.deepEqual(m.j.fins, [{ skipped: true }], `${sec} s`); assert.equal(m.j.arrets, 1); assert.equal(m.doc.body.classList.contains('intro-on'), false); for (const type of ['keydown', 'keyup', 'pointerdown', 'pointermove', 'mousedown']) assert.equal(m.win.count(type), 0, type); }
});

test('gestes : un seul appui pour le bonnet, même bref ; le rideau se tient, et s’arrête quand on lâche', async (t) => {
  const m = await monte(t); await m.lance(); m.jusqua(34.2); m.passe(0.5); assert.equal(m.ecran().querySelector('.intro-ask').hidden, false); assert.equal(m.texte('.intro-ask-text'), 'Ramasser ton bonnet'); assert.equal(m.texte('.intro-key'), 'E'); m.touche('KeyE'); m.lache('KeyE'); m.passe(2); assert.ok(m.intro.t > 35.5); assert.ok(m.j.vues.at(-1).y < 1.2, 'il s’est baissé');
  m.jusqua(56.6); m.passe(0.2); assert.match(m.texte('.intro-ask-text'), /^Baisser le rideau \(maintenir\)$/); m.win.fire('pointerdown', { clientX: 1, clientY: 1 }); m.passe(0.6); const la = m.intro.t; assert.ok(la > 57); m.win.fire('pointerup', {}); m.passe(0.5); assert.ok(m.intro.t - la < 0.05); assert.ok(m.j.scenes.at(-1)[0].shutter > 0.1); m.touche('Space'); m.passe(1.6); m.lache('Space'); assert.ok(m.intro.t > 58.3);
});

test('gestes, réglage « basculer » : l’appui du bonnet ne lance ni le rideau ni les yeux, et un appui dans le vide non plus', async (t) => {
  const m = await monte(t, { reglages: { holdMode: 'toggle' } }); await m.lance(); const appuie = () => { m.touche('KeyE'); m.lache('KeyE'); }; m.jusqua(34.2); m.passe(0.3); appuie(); m.passe(0.1); assert.ok(m.intro.t > 34.2, 'le bonnet n’attend plus'); m.jusqua(45); appuie(); m.jusqua(56.6); m.passe(1); assert.ok(m.intro.t < 56.65, `parti seul : ${m.intro.t}`); assert.equal(m.texte('.intro-ask-text'), 'Baisser le rideau');
  appuie(); m.passe(1.9); assert.ok(m.intro.t > 58.3, 'un seul appui le baisse jusqu’en bas'); m.jusqua(71.4); m.passe(1); assert.ok(m.intro.t < 71.45, 'les yeux attendent aussi'); appuie(); m.passe(1.5); assert.ok(m.intro.t > 72.8);
});

test('touche d’action réglée sur Entrée : Espace fait les gestes, l’invite le dit, Entrée passe toujours ; un nom long s’écrit à côté de l’anneau', async (t) => {
  for (const code of ['Enter', 'NumpadEnter']) { const m = await monte(t, { reglages: { keys: { interact: code, pause: 'Escape' } } }); await m.lance(); m.jusqua(34.2); m.passe(0.2); assert.equal(m.texte('.intro-key'), 'Espace'); assert.equal(m.ecran().querySelector('.intro-key').dataset.long, 'true'); m.touche('Space'); m.passe(0.1); m.lache('Space'); assert.ok(m.intro.t > 34.25); assert.equal(m.intro.phase, 'play'); m.touche(code); assert.equal(m.intro.phase, 'told'); }
  const e = await monte(t); await e.lance(); e.jusqua(34.2); e.passe(0.1); assert.equal(e.ecran().querySelector('.intro-key').dataset.long, 'false');
});

test('carte devant l’intro (partie ouverte ailleurs, carte graphique perdue) : les touches et la souris sont à elle, puis l’intro reprend', async (t) => {
  const m = await monte(t); await m.lance(); m.jusqua(12); m.j.carte = true; for (const code of ['Enter', 'Escape', 'KeyE', 'Space']) { const e = m.touche(code); assert.equal(e.defaultPrevented, false, `${code} va au bouton de la carte`); } m.win.fire('pointerdown', { clientX: 1, clientY: 1 }); assert.deepEqual([m.intro.phase, m.intro.halted], ['play', false]); m.j.carte = false; m.passe(1); m.touche('Enter'); assert.equal(m.intro.phase, 'told');
});

test('décor en panne au clic : comme absent, la phrase puis le jeu ; en revoyant l’intro, retour au jeu', async (t) => {
  const ecrit = []; t.mock.method(console, 'error', (...a) => ecrit.push(a[0])); const m = await monte(t, { panne: true }); m.clic(m.COPY.start); await tour(); assert.equal(m.intro.phase, 'told'); m.passe(8); assert.deepEqual(m.j.fins, [{ skipped: true }]); const n = await monte(t, { panne: true, replay: 'dark' }); await tour(); assert.deepEqual(n.j.fins, [{ skipped: true }]); assert.equal(ecrit.length, 2);
});

test('gestes, réglage « basculer » : un appui lance, un autre arrête ; aucune mention de maintien', async (t) => {
  const m = await monte(t, { reglages: { holdMode: 'toggle' } }); await m.lance(); m.jusqua(56.6); m.passe(0.1); assert.equal(m.texte('.intro-ask-text'), 'Baisser le rideau'); m.touche('KeyE'); m.lache('KeyE'); m.passe(0.5); const la = m.intro.t; assert.ok(la > 57); m.touche('KeyE'); m.lache('KeyE'); m.passe(0.4); assert.ok(m.intro.t - la < 0.05);
});

test('pause : Échap, souris perdue ou page cachée ; tout s’arrête, son compris, puis reprend ou passe', async (t) => {
  const m = await monte(t); await m.lance(); m.jusqua(12); m.touche('Escape'); const la = m.intro.t; assert.equal(m.intro.halted, true); assert.deepEqual(m.j.tenu, [true]); m.passe(3); assert.equal(m.intro.t, la); assert.equal(m.texte('#intro-panel-text'), m.COPY.paused); assert.deepEqual(m.ecran().querySelector('.intro-choices').children.map((b) => b.textContent), ['Reprendre', m.COPY.skip]); const e = m.touche('Enter'); assert.equal(e.defaultPrevented, false); assert.equal(m.intro.phase, 'play', 'Entrée va au bouton');
  m.clic('Reprendre'); assert.equal(m.j.gestes, 2, 'la souris est redemandée'); m.passe(0.5); assert.ok(m.intro.t > la + 0.4); m.doc.pointerLockElement = {}; m.doc.fire('pointerlockchange'); m.doc.pointerLockElement = null; m.doc.fire('pointerlockchange'); assert.equal(m.intro.halted, true, 'souris perdue'); m.win.fire('pointerdown', { clientX: 1, clientY: 1 }); assert.equal(m.intro.halted, false, 'un clic reprend');
  m.doc.visibilityState = 'hidden'; m.doc.fire('visibilitychange'); assert.equal(m.intro.halted, true); m.clic(m.COPY.skip); assert.equal(m.intro.phase, 'told'); assert.equal(m.j.tenu.at(-1), false, 'le son revient'); m.passe(8); assert.equal(m.j.fins.length, 1);
});

test('capture de la souris refusée : l’intro joue quand même, la souris et les flèches tournent la tête', async (t) => {
  const m = await monte(t); await m.lance(); m.doc.fire('pointerlockchange'); m.passe(2); assert.equal(m.intro.halted, false); const avant = m.j.vues.at(-1).yaw; m.win.fire('pointermove', { pointerType: 'mouse', movementX: 120, movementY: 0 }); m.passe(0.05); assert.ok(m.j.vues.at(-1).yaw > avant + 0.15); m.passe(8); const b = m.j.vues.at(-1).yaw; m.touche('ArrowLeft'); m.passe(0.4); m.lache('ArrowLeft'); assert.ok(m.j.vues.at(-1).yaw < b);
});

test('sous-titres : qui parle est écrit devant ; un bruit n’a pas de nom ; annoncés à voix haute', async (t) => {
  const { LINES, WHO } = await S('data/intro.js'); const m = await monte(t); await m.lance(); const l = m.ecran().querySelector('.intro-line'); assert.equal(l.getAttribute('aria-live'), 'polite'); for (const x of LINES) { m.jusqua(x.t + 0.2); assert.equal(l.hidden, false, x.text); assert.equal(m.texte('.intro-line'), `${x.who ? WHO[x.who] : ''}${x.text}`); } m.jusqua(79); assert.equal(l.hidden, true);
});

test('fin : 80 s, la salle rendue, aucune phrase ; la caméra finit sur la pose de départ', async (t) => {
  const m = await monte(t); await m.lance(); m.touche('KeyE'); m.passe(81); assert.deepEqual(m.j.fins, [{ skipped: false }]); const v = m.j.vues.at(-1); assert.ok(Math.abs(v.x - 5.536) < 0.001 && Math.abs(v.z - 2.65) < 0.001 && Math.abs(v.yaw - 2.0944) < 0.001 && Math.abs(v.pitch + 0.2) < 0.001 && Math.abs(v.y - 1.65) < 0.001); const souffles = m.j.sons.filter(([n]) => n === 'breath').length; assert.ok(souffles > 15 && souffles < 45, `${souffles} souffles`);
});

test('décor pas arrivé : la phrase, comme après « Passer »', async (t) => {
  const m = await monte(t, { pret: false }); m.clic(m.COPY.start); await tour(); assert.equal(m.intro.phase, 'told'); m.passe(1); assert.equal(m.texte('.intro-told'), m.COPY.skipped); m.passe(7); assert.deepEqual(m.j.fins, [{ skipped: true }]); assert.equal(m.j.scenes.length, 0);
});

test('revoir, partie commencée : sans écran d’avant, noir à 51 s, textes jusqu’à 71,3 s, aucun geste au rideau', async (t) => {
  const m = await monte(t, { replay: 'dark' }); await tour(); m.passe(0.4); assert.equal(m.intro.phase, 'play'); assert.equal(m.j.gestes, 1); m.jusqua(34.2); m.passe(3); m.jusqua(58); assert.equal(m.ecran().querySelector('.intro-ask').hidden, true); assert.equal(m.ecran().querySelector('.intro-black').style.opacity, '1'); assert.deepEqual(m.j.scenes.at(-1)[1], { night: { dark: true } }); assert.equal(m.j.scenes.at(-1)[0].pictured, false); m.jusqua(68.5); assert.match(m.texte('.intro-line'), /Laisse\. Viens\./); m.passe(5); assert.deepEqual(m.j.fins, [{ skipped: false }]); assert.ok(m.intro.t >= 71.3 && m.intro.t < 71.5);
  const n = await monte(t, { replay: 'full' }); await tour(); n.passe(2); n.touche('Enter'); assert.deepEqual(n.j.fins, [{ skipped: true }], 'passée : retour au jeu, sans phrase');
});

test('règles du projet : modules de l’intro sans innerHTML ni console.log, 400 lignes au plus', async () => {
  const { readFileSync, readdirSync } = await import('node:fs'); const { fileURLToPath } = await import('node:url'); const js = fileURLToPath(new URL('../../static/jeux/gym-tycoon/js/', import.meta.url)); for (const f of [...readdirSync(`${js}ui/intro`).map((n) => `ui/intro/${n}`), 'fp/intro.js', 'fp/sounds-intro.js', 'ui/room-night.js', 'ui/story-props.js', 'ui/render.js', 'ui/room.js']) { const code = readFileSync(js + f, 'utf8'); assert.doesNotMatch(code, /innerHTML|\beval\(|console\.log|insertAdjacentHTML|Math\.random/, f); assert.ok(code.split('\n').length <= 400, f); }
});
