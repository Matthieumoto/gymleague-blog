// J1c, PC du bureau (ui/pc/) : le bureau et ses applications sous un faux DOM, avec la vraie façade Game. Icônes, Dock, fenêtres,
// clavier, pastilles, et toutes les commandes qui existaient dans les onglets : achats, pose, avis, essai, comparer, clôture, jour
// suivant, renouvellements, nom et couleur, réglages. Aucune règle ne change : on compare toujours l'état de la partie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03, clubEquipe } from './helpers.mjs';
import { installFakeDocument, fakeTimers } from './helpers/fake-dom.mjs';

const PAGE = { width: 1280, height: 720, rem: 16 };
const APPS = ['today', 'catalog', 'stock', 'reviews', 'money', 'style', 'settings'];

// Même élément (sans imprimer tout l'arbre en cas d'écart).
const nom = (e) => (e ? `${e.tagName} ${e.className} « ${(e.getAttribute('aria-label') ?? e.textContent).slice(0, 40)} »` : String(e));
const meme = (a, b, quoi = 'même élément') => assert.ok(a === b, `${quoi} : ${nom(a)} au lieu de ${nom(b)}`);

// Bureau monté comme dans app.js : hôte des écrans (ui/sheets.js), retours notés, minuteurs à la main.
async function bureau(game, fn, { page = PAGE, still = false, open = true } = {}) {
  const env = installFakeDocument(); const timers = fakeTimers();
  try {
    const { createDesktop } = await S('ui/pc/desktop.js'); const { createSheets } = await S('ui/sheets.js'); const { createSettingsForm } = await S('fp/pause-menu.js'); const { DEFAULT_SETTINGS } = await S('fp/settings.js'); const { plainFace } = await S('fp/face.js');
    const log = { dit: [], poses: [], ferme: 0, sons: 0, reglages: [], images: 0 }; let n = 0; let taille = page; let sheets = null;
    const pc = createDesktop({ game, timers, still: () => still, win: null, page: () => taille, rid: () => `op${n += 1}`, face: plainFace, machine: (def) => { log.images += 1; const e = env.doc.createElement('span'); e.className = 'thumb'; e.setAttribute('data-def', def); return e; },
      say: (r, action) => { log.dit.push([action, r?.ok, r?.message ?? null]); return r; }, sound: () => { log.sons += 1; }, onLeave: () => sheets.close(), onClosed: () => { log.ferme += 1; }, startPlacing: (p) => { log.poses.push(p); sheets.close({ instant: true }); },
      settingsForm: () => createSettingsForm({ settings: DEFAULT_SETTINGS, prefix: 'pc', onSettingChange: (k, v) => log.reglages.push([k, v]) }) });
    const root = env.doc.createElement('div'); root.hidden = true; sheets = createSheets({ game, root, say: (r) => r, pc }); env.doc.body.append(pc.el, root);
    const $ = (sel) => pc.el.querySelector(sel); const $$ = (sel) => pc.el.querySelectorAll(sel);
    const desk = $('.pc-desk'); const dock = $('.pc-dock'); const win = (id) => $(`.pc-win[data-app="${id}"]`);
    const t = { env, timers, pc, sheets, root, log, game, $, $$, desk, dock, win,
      icone: (id) => desk.querySelector(`[data-app="${id}"]`), dockIcone: (id) => dock.querySelector(`[data-app="${id}"]`),
      bouton: (id, texte) => win(id).querySelectorAll('button').find((b) => b.textContent.includes(texte)), carte: (id) => win('catalog').querySelector(`[data-offer="${id}"]`),
      image: (now = 0) => pc.update({ now, clock: '17 h 30', objective: game.objective() }), redimensionne: (p) => { taille = p; }, focus: () => env.doc.activeElement };
    if (open) sheets.open('pc');
    return await fn(t);
  } finally { env.restore(); }
}
async function kitDemande() { const { Game } = await S('game.js'); const g = Game.fresh({ dev: true }); g.interact('curtain'); g.interact('breaker'); g.answerCall(g.ringing().id, 'equipped'); g.interact('trolley'); return g; }

test('PC : il prend toute la page, arrête le temps, et se referme avant de rendre la main', async () => {
  await bureau(await kitDemande(), (t) => {
    assert.deepEqual([t.sheets.kind, t.sheets.closable, t.game.paused, t.pc.covers, t.pc.el.hidden, t.root.hidden], ['pc', true, true, true, false, true]);
    assert.deepEqual([t.pc.el.getAttribute('role'), t.pc.el.getAttribute('aria-modal'), t.pc.el.getAttribute('aria-label')], ['dialog', 'true', 'PC du bureau']);
    assert.deepEqual([t.desk.querySelectorAll('.pc-icon').map((b) => b.getAttribute('data-app')), t.dock.querySelectorAll('.pc-icon').length], [APPS, 7]); assert.equal(t.$('.fp-monitor-screen').children.length, 0, 'aucune fenêtre au départ');
    t.image(); assert.match(t.$('.pc-bar').textContent, /Les Forges.*Bureau.*Jour 1, 17 h 30.*600,00.*Se lever/s); assert.equal(t.$('.pc-step').hidden, true, 'la carte de mission suffit');
    const stand = t.$('.fp-monitor-stand'); assert.match(stand.textContent, /Se lever.*Échap/); stand.click();
    assert.deepEqual([t.sheets.kind, t.game.paused, t.pc.covers, t.pc.el.hidden, t.log.ferme], [null, false, false, false, 0], 'le bureau s’efface d’abord');
    t.timers.run(200); assert.deepEqual([t.pc.el.hidden, t.log.ferme], [true, 1], 'puis la caméra peut se lever');
  });
});

test('PC : l’étape montre où cliquer : pastille orange, nom surligné, bouton de la mission, rappel dans la barre de menus', async () => {
  await bureau(await kitDemande(), (t) => {
    meme(t.focus(), t.icone('catalog'), 'focus sur l’application de l’étape'); assert.equal(t.icone('catalog').dataset.goal, 'true'); assert.equal(t.icone('catalog').getAttribute('aria-label'), 'Catalogue, objectif en cours');
    assert.equal(t.desk.querySelectorAll('.pc-badge').filter((b) => !b.hidden).length, 1); assert.equal(t.icone('stock').dataset.goal, 'false');
    t.image(); const ouvrir = t.$('.pc-goal').querySelector('.goal-btn'); assert.equal(ouvrir.textContent, 'Ouvrir Catalogue'); assert.match(t.$('.pc-goal').textContent, /Le banc bleu.*Achète le kit du banc/s);
    ouvrir.click(); assert.ok(t.win('catalog')); t.image(); const rappel = t.$('.pc-step'); assert.equal(rappel.hidden, false); assert.match(rappel.textContent, /Achète le kit du banc.*2 sur 3/s); assert.match(rappel.getAttribute('aria-label'), /ouvrir Catalogue/);
    t.win('catalog').querySelector('.pc-win-close').click(); t.timers.run(300); t.image(); assert.equal(rappel.hidden, true); meme(t.focus(), t.dockIcone('catalog'), 'fermer rend le focus à l’icône');
  });
});

test('PC : étape hors du PC : ni bouton, ni pastille, focus sur Aujourd’hui ; journée libre', async () => {
  const g = await etatApresQ03();
  await bureau(g, (t) => {
    t.image(); assert.equal(t.$('.pc-goal').querySelector('.goal-btn').hidden, true); assert.equal(t.desk.querySelectorAll('.pc-badge').filter((b) => !b.hidden).length, 0); meme(t.focus(), t.icone('today'));
    t.icone('money').click(); t.image(); assert.equal(t.$('.pc-step').getAttribute('aria-disabled'), 'true'); t.$('.pc-step').click(); assert.equal(t.pc.windows.length, 1, 'le rappel n’ouvre rien');
    g.state.quests.active = []; t.image(); assert.equal(t.$('.fp-done').hidden, false, 'fin de mission fêtée aussi au PC'); t.timers.run(3000); assert.match(t.$('.pc-goal').textContent, /Journée libre/); assert.equal(t.$('.pc-step').hidden, true);
  });
});

test('PC : plusieurs fenêtres, premier plan, réduire, agrandir, rouvrir ; la session les garde', async () => {
  await bureau(await etatApresQ03(), (t) => {
    for (const id of APPS) t.dockIcone(id).click(); assert.equal(t.$('.fp-monitor-screen').children.length, 7);
    const actives = () => t.$$('.pc-win').filter((w) => w.dataset.active === 'true').map((w) => w.getAttribute('data-app')); assert.deepEqual(actives(), ['settings']);
    for (const w of t.$$('.pc-win')) { assert.equal(w.getAttribute('role'), 'region'); assert.ok(w.getAttribute('aria-label').length > 3); assert.ok(w.querySelector('.pc-win-body').textContent.length > 10, 'jamais vide'); }
    t.win('catalog').fire('pointerdown', { button: 0 }); assert.deepEqual(actives(), ['catalog']); t.image(); assert.equal(t.$('.pc-active').textContent, 'Catalogue');
    t.dockIcone('catalog').click(); assert.equal(t.$$('.pc-win').length, 7, 'pas de deuxième fenêtre');
    t.win('catalog').querySelector('.pc-win-min').click(); assert.deepEqual(actives(), ['settings']); t.timers.run(300); assert.equal(t.win('catalog').hidden, true); meme(t.focus(), t.dockIcone('catalog')); assert.match(t.dockIcone('catalog').getAttribute('aria-label'), /ouverte/);
    t.icone('catalog').click(); assert.equal(t.win('catalog').hidden, false); assert.deepEqual(actives(), ['catalog']);
    const zoom = t.win('catalog').querySelector('.pc-win-zoom'); zoom.click(); assert.equal(t.win('catalog').dataset.max, 'true'); assert.match(zoom.textContent, /Rétablir/); assert.equal(t.win('catalog').style.width, '79rem'); zoom.click(); assert.equal(t.win('catalog').style.width, '64rem');
    t.sheets.close(); t.timers.run(400); t.sheets.open('pc'); assert.equal(t.$$('.pc-win').length, 7, 'on se rassoit : les fenêtres sont là'); meme(t.focus(), t.dockIcone('today'), 'des fenêtres couvrent le bureau : focus au Dock');
  });
});

test('PC : déplacer au pointeur, borné ; double-clic agrandit ; un clic sur un bouton ne déplace pas', async () => {
  await bureau(await etatApresQ03(), (t) => {
    t.icone('today').click(); const w = t.win('today'); const tete = w.querySelector('.pc-win-head'); assert.equal(w.style.translate, '15rem 3.5rem');
    tete.fire('pointerdown', { button: 0, clientX: 300, clientY: 80, pointerId: 1 }); tete.fire('pointermove', { clientX: 460, clientY: 112 }); assert.equal(w.style.translate, '25rem 5.5rem'); assert.equal(w.dataset.drag, 'true');
    tete.fire('pointermove', { clientX: 9000, clientY: -900 }); assert.equal(w.style.translate, '45.5rem 3.25rem', 'reste à l’écran'); tete.fire('pointerup'); tete.fire('pointermove', { clientX: 0, clientY: 0 }); assert.equal(w.style.translate, '45.5rem 3.25rem', 'relâchée');
    tete.fire('pointerdown', { button: 2, clientX: 0, clientY: 0 }); tete.fire('pointermove', { clientX: 90, clientY: 90 }); assert.equal(w.style.translate, '45.5rem 3.25rem', 'bouton gauche seulement');
    tete.fire('dblclick'); assert.equal(w.dataset.max, 'true');
  });
});

test('PC au clavier : Tab tourne dans le PC, flèches dans les icônes et le Dock, flèches et Entrée sur une fenêtre', async () => {
  await bureau(await kitDemande(), (t) => {
    const tab = (shiftKey = false) => t.focus().fire('keydown', { key: 'Tab', shiftKey }); const vus = []; const depart = t.focus();
    t.image(); assert.equal(t.pc.el.dataset.calm, 'true'); tab(); assert.equal(t.pc.el.dataset.calm, 'false', 'le contour de focus paraît à la première touche');
    for (let i = 0; i < 40 && t.focus() !== depart; i += 1) { vus.push(t.focus()); tab(); }
    meme(t.focus(), depart, 'la boucle se referme'); assert.ok(vus.every((e) => t.pc.el.contains(e))); assert.ok(vus.includes(t.$('.fp-monitor-stand')) && vus.includes(t.dockIcone('today'))); assert.ok(vus.length <= 5, 'un seul arrêt par groupe d’icônes');
    const touche = (key) => t.focus().fire('keydown', { key }); touche('Home'); meme(t.focus(), t.icone('today')); touche('ArrowRight'); meme(t.focus(), t.icone('catalog')); touche('ArrowDown'); meme(t.focus(), t.icone('reviews')); touche('ArrowUp'); touche('ArrowLeft'); meme(t.focus(), t.icone('today')); touche('End'); meme(t.focus(), t.icone('settings'));
    t.dockIcone('today').focus(); touche('Home'); touche('ArrowRight'); meme(t.focus(), t.dockIcone('catalog')); t.focus().click();
    const tete = t.win('catalog').querySelector('.pc-win-head'); meme(t.focus(), tete, 'une fenêtre qui s’ouvre prend le focus'); assert.match(tete.getAttribute('aria-label'), /flèches pour la déplacer/);
    const avant = t.win('catalog').style.translate; touche('ArrowLeft'); assert.notEqual(t.win('catalog').style.translate, avant); touche('Enter'); assert.equal(t.win('catalog').dataset.max, 'true');
    tab(); assert.ok(t.win('catalog').contains(t.focus())); assert.equal(t.focus().getAttribute('role'), 'tab'); touche('ArrowRight'); assert.equal(t.focus().textContent, 'Cardio', 'le focus suit le rayon choisi'); assert.equal(t.focus().getAttribute('aria-selected'), 'true');
    touche('ArrowLeft'); tab(); tab(); tab(); tab(); assert.match(t.focus().getAttribute('aria-label') ?? '', /^Acheter, Kit du banc, 180 euros/); tab(true); assert.match(t.focus().textContent, /Fermer/);
  });
});

test('Catalogue : acheter le kit, la carte le dit, la caisse suit, l’étape suivante montre Stock et salle', async () => {
  await bureau(await kitDemande(), (t) => {
    t.icone('catalog').click(); const kit = t.carte('bench_kit'); assert.equal(kit.getAttribute('data-wanted'), 'true'); const acheter = kit.querySelector('button'); assert.ok(acheter.classList.contains('goal-btn'), 'une seule offre demandée : bouton orange');
    t.image(0); acheter.focus(); acheter.click(); assert.equal(t.game.state.cashCents, 42000); assert.deepEqual(t.log.dit.at(-1).slice(0, 2), ['buy', true]);
    const fait = t.carte('bench_kit').querySelector('button'); assert.equal(fait.textContent, 'Acheté'); assert.equal(fait.getAttribute('aria-disabled'), 'true'); meme(t.focus(), fait, 'le focus reste sur la carte'); fait.click(); assert.equal(t.game.state.cashCents, 42000, 'un deuxième clic ne paie rien');
    t.image(10); assert.match(t.$('.fp-amount').textContent, /180,00/); assert.equal(t.$('.fp-amount').hidden, false); assert.match(t.$$('[role="status"]').at(-1).textContent, /180,00|acheté/);
    t.timers.run(1000); assert.match(t.carte('bench_kit').textContent, /Déjà acheté/); meme(t.carte('bench_kit').querySelector('button'), null);
    assert.equal(t.icone('stock').dataset.goal, 'true'); assert.equal(t.icone('catalog').dataset.goal, 'false'); assert.equal(t.icone('stock').querySelector('.pc-badge').textContent, '1');
    t.image(3000); t.$('.pc-step').click(); assert.ok(t.win('stock'), 'le rappel ouvre la bonne application');
    const placer = t.bouton('stock', 'Placer'); assert.ok(placer.classList.contains('goal-btn')); placer.click();
    assert.deepEqual(t.log.poses, [{ itemId: 'i1', def: 'bench', rot: 0 }]); assert.deepEqual([t.pc.el.hidden, t.sheets.kind, t.log.ferme], [true, null, 1], 'le PC disparaît d’un coup : la machine est en main');
  });
});

test('Catalogue : trop cher, déjà acheté, un seul lot ; images gardées ; rayons ; refus de la simulation dit tel quel', async () => {
  const g = await etatApresQ03(); g.state.flags.catalogOpen = true;
  await bureau(g, (t) => {
    t.icone('catalog').click(); assert.equal(t.$$('.pc-card').length, 15); assert.match(t.carte('treadmill_new').textContent, /Il manque 55,00/); meme(t.carte('treadmill_new').querySelector('button'), null); assert.match(t.carte('lot_cardio').textContent, /Un seul lot par club/);
    const images = t.log.images; const ordre = t.$$('.pc-card').map((c) => c.getAttribute('data-offer')); t.carte('treadmill_refurb').querySelector('button').click(); t.timers.run(1000);
    assert.deepEqual(t.$$('.pc-card').map((c) => c.getAttribute('data-offer')), ordre, 'rien ne bouge'); assert.equal(t.log.images, images, 'aucune image redemandée'); assert.match(t.carte('treadmill_refurb').textContent, /1 en stock.*Il manque 85,00/s); assert.equal(g.state.inventory.length, 1);
    t.bouton('catalog', 'Services').click(); assert.deepEqual(t.$$('.pc-card').map((c) => c.getAttribute('data-offer')).sort(), ['lockers_mod', 'wc_kit']); t.bouton('catalog', 'Tout').click();
    g.buy = () => ({ ok: false, message: 'Caisse insuffisante.' }); const b = t.$$('.pc-card').map((c) => c.querySelector('button')).find(Boolean); assert.ok(b); { const offre = b.getAttribute('data-key'); const libelle = b.textContent; b.click(); assert.deepEqual(t.log.dit.at(-1), ['buy', false, 'Caisse insuffisante.']); assert.equal(t.$(`[data-key="${offre}"]`).textContent, libelle, 'refusé : rien n’est acheté'); assert.match(t.$$('[role="status"]').at(-1).textContent, /Caisse insuffisante/); }
  });
});

test('Catalogue : rien à vendre au tout début, une phrase et une icône', async () => {
  const { Game } = await S('game.js'); await bureau(Game.fresh({ dev: true }), (t) => { t.icone('catalog').click(); assert.match(t.win('catalog').textContent, /Aucune offre pour l’instant/); t.icone('stock').click(); assert.match(t.win('stock').textContent, /Kit de remise en service requis/); assert.match(t.win('stock').textContent, /La salle est vide/); });
});

test('Stock et salle : déplacer, ranger, revendre, livraison de demain ; mêmes commandes qu’avant', async () => {
  const g = await etatApresQ03();
  await bureau(g, (t) => {
    t.icone('stock').click(); const caisse = g.state.cashCents; const casiers = g.state.items.find((i) => i.def === 'lockers');
    t.win('stock').querySelector(`[data-key="sell:${casiers.id}"]`).click(); assert.equal(g.state.cashCents, caisse + 3000); assert.equal(g.state.items.some((i) => i.def === 'lockers'), false); assert.equal(t.log.dit.at(-1)[0], 'sell');
    const rack = g.state.items.find((i) => i.def === 'dumbbell_rack'); t.win('stock').querySelector(`[data-key="store:${rack.id}"]`).click(); assert.equal(g.state.inventory.length, 1); assert.equal(t.dockIcone('stock').querySelector('.pc-badge').textContent, '1');
    g.state.orders.push({ uid: 'o1', def: 'treadmill', deliverDay: 2 }); t.pc.draw(); assert.match(t.win('stock').textContent, /Livraison demain.*Tapis de course/s);
    const banc = g.state.items.find((i) => i.def === 'bench'); t.win('stock').querySelector(`[data-key="move:${banc.id}"]`).click(); assert.deepEqual(t.log.poses, [{ itemId: banc.id, def: 'bench', rot: banc.rot }]);
  });
});

test('Avis : ouvrir, proposer un essai, comparer puis revenir à la liste', async () => {
  const g = await etatApresQ03(); const s = g.state; const pas = (o) => ({ need: 'run', min: 20, status: 'missed', cause: 'NONE', ...o });
  s.visits.v0 = { id: 'v0', personId: 'lucie', day: 1, t0: 61200, steps: [pas()], closed: true, score: 40, waitSec: 0 }; s.reviews.push({ id: 'r1', personId: 'lucie', visitId: 'v0', day: 2, rating: 2, text: 'Pas de tapis.', need: 'run', cause: 'NONE' }, { id: 'r2', personId: 'nora', visitId: null, day: 2, rating: null, text: 'Demande d’essai.' });
  s.quests.active = ['Q07']; s.quests.step.Q07 = 'review'; g.run = (fn) => fn();
  await bureau(g, (t) => {
    t.icone('reviews').click(); assert.match(t.win('reviews').textContent, /Lucie/); assert.equal(t.$('.pc-stars').getAttribute('aria-label'), '2 étoiles sur 5'); assert.equal(t.$$('.pc-review').length, 2);
    const ouvrir = t.bouton('reviews', 'Ouvrir'); assert.ok(ouvrir.classList.contains('goal-btn')); ouvrir.click(); assert.equal(s.reviews[0].read, true); assert.equal(t.log.dit.at(-1)[0], 'readReview');
    s.quests.active = ['Q08']; s.quests.step.Q08 = 'propose'; t.pc.draw(); const essai = t.bouton('reviews', 'Proposer un essai gratuit'); assert.ok(essai.classList.contains('goal-btn')); essai.click(); assert.equal(s.callbacks[0].retryOf, 'v0');
    assert.match(t.win('reviews').textContent, /Essai prévu/); meme(t.bouton('reviews', 'Proposer'), undefined); t.bouton('reviews', 'Comparer').click(); assert.deepEqual(t.log.dit.at(-1), ['compare', false, 'Le retour n’a pas encore eu lieu.']);
    s.callbacks = []; s.visits.v9 = { id: 'v9', personId: 'lucie', day: 3, steps: [pas({ status: 'done', cause: null })], retryOf: 'v0', closed: true, score: 82, waitSec: 60 }; s.quests.step.Q08 = 'recover'; t.pc.draw();
    const comparer = t.bouton('reviews', 'Comparer'); assert.ok(comparer.classList.contains('goal-btn')); assert.equal(t.icone('reviews').dataset.goal, 'true'); comparer.click();
    assert.equal(s.quests.flags.firstRecovery, true); assert.match(t.win('reviews').textContent, /Première visite et retour de Lucie.*0 sur 1.*1 sur 1.*Le retour s’est mieux passé/s);
    t.bouton('reviews', 'Avis').click(); assert.equal(t.$$('.pc-review').length, 2); t.bouton('reviews', 'Comparer').click(); t.sheets.close(); t.timers.run(300); t.sheets.open('pc'); assert.equal(t.$$('.pc-review').length, 2, 'on revient à la liste en se rasseyant');
  });
});

test('Aujourd’hui : clôturer ouvre Finances à droite, puis le jour suivant referme le PC ; caisse juste', async () => {
  const g = await clubEquipe({ seed: 1812 }); g.state.quests.flags.clockRunning = true; let n = 0; const { beginDay } = await S('sim/day.js'); beginDay(g.state); while (g.state.phase !== 'closed' && n++ < 60000) g.advance(1 / 6);
  await bureau(g, (t) => {
    assert.match(t.icone('today').getAttribute('aria-label'), /caisse à clôturer/); t.icone('today').click(); const avant = g.state.cashCents; t.bouton('today', 'Clôturer la caisse').click();
    assert.ok(g.state.closedDays.includes(1)); assert.ok(g.state.cashCents < avant); assert.ok(g.cashCheck()); assert.match(t.win('money').textContent, /Jour 1, caisse clôturée.*Frais fixes.*Repartis avant badge.*Fonds de départ/s); assert.equal(t.win('money').style.translate, '43.5rem 3.5rem');
    t.bouton('today', 'Passer au jour suivant').click(); assert.equal(g.state.day, 2); assert.equal(t.sheets.kind, null); t.timers.run(300); assert.equal(t.pc.el.hidden, true);
    t.sheets.open('pc'); assert.equal(t.icone('today').querySelector('text').textContent, 'J2'); assert.match(t.win('today').textContent, /La caisse se clôture quand tous les clients sont sortis/); g.state.phase = 'closing'; t.pc.draw(); assert.match(t.win('today').textContent, /Les portes sont fermées/);
  });
});

test('Aujourd’hui : renouvellements à demander, une réponse par ligne', async () => {
  const g = await etatApresQ03(); let liste = [{ contractId: 'c1', personId: 'nora', name: 'Nora', lastDay: 33 }, { contractId: 'c2', personId: 'malik', name: 'Malik', lastDay: 33 }]; const recu = []; g.pendingRenewals = () => liste; g.answerRenewal = (id, a) => { recu.push([id, a]); liste = liste.filter((r) => r.contractId !== id); return { ok: true, message: 'Nora reste.' }; };
  await bureau(g, (t) => {
    assert.equal(t.icone('today').querySelector('.pc-badge').textContent, '2'); t.icone('today').click(); const lignes = () => t.win('today').querySelectorAll('[data-contract]'); assert.equal(lignes().length, 2); assert.match(lignes()[0].textContent, /Nora.*jour 33/s); assert.ok(t.win('today').querySelector('ul[aria-label="Renouvellements à demander"]'));
    t.bouton('today', 'Renouveler').click(); assert.equal(lignes().length, 1); t.bouton('today', 'Laisser partir').click(); assert.deepEqual(recu, [['c1', 'renew'], ['c2', 'release']]); assert.equal(lignes().length, 0); assert.equal(t.icone('today').querySelector('.pc-badge').hidden, true); assert.equal(t.log.dit.at(-1)[0], 'renewal');
  });
});

test('Style : aperçu direct, nom vide refusé, enregistrer repeint l’enseigne et le fond d’écran', async () => {
  const g = await etatApresQ03();
  await bureau(g, (t) => {
    t.icone('style').click(); const champ = () => t.win('style').querySelector('.pc-input'); const enseigne = () => t.$('.pc-sign'); assert.equal(enseigne().textContent, 'LES FORGES'); assert.equal(champ().getAttribute('maxlength'), '28');
    champ().value = 'Le Hangar'; champ().fire('input'); t.win('style').querySelector('[aria-label="Violet"]').click(); assert.deepEqual([enseigne().textContent, enseigne().style.background, enseigne().style.color], ['LE HANGAR', '#7657a3', '#ffffff']); assert.equal(g.state.clubName, 'Les Forges', 'rien n’est changé avant Enregistrer');
    t.pc.draw(); assert.equal(champ().value, 'Le Hangar', 'le brouillon survit à un nouveau dessin'); assert.equal(champ().fire('keydown', { key: 'p' }).stopped, true, 'une touche du jeu tapée dans le nom ne ferme rien'); assert.equal(champ().fire('keydown', { key: 'Escape' }).stopped, false);
    t.bouton('style', 'Enregistrer').click(); assert.deepEqual([g.state.clubName, g.state.paint.color], ['Le Hangar', '#7657a3']); assert.match(t.$('.pc-back').textContent, /LE HANGAR/); t.image(); assert.equal(t.$('.pc-club').textContent, 'Le Hangar');
    champ().value = '  '; champ().fire('input'); champ().fire('keydown', { key: 'Enter' }); assert.deepEqual(t.log.dit.at(-1), ['paint', false, 'Donne un nom à ta salle.']); assert.equal(g.state.clubName, 'Le Hangar'); meme(t.focus(), champ());
    const libre = t.win('style').querySelector('input[type="color"]'); libre.value = '#123456'; libre.fire('input'); assert.equal(enseigne().style.background, '#123456'); assert.equal(t.$('.pc-swatch-free').dataset.on, 'true');
  });
});

test('Réglages : les mêmes que le menu pause, avec leurs propres identifiants ; un seul formulaire pour la session', async () => {
  await bureau(await etatApresQ03(), (t) => {
    t.icone('settings').click(); const guides = t.win('settings').querySelector('#pc-set-guides'); assert.ok(guides); meme(t.$('#fp-set-guides'), null); guides.checked = false; guides.fire('change'); assert.deepEqual(t.log.reglages, [['guides', false]]);
    t.pc.draw(); meme(t.win('settings').querySelector('#pc-set-guides'), guides); assert.match(t.win('settings').textContent, /Fonte/);
    t.win('settings').querySelector('.pc-win-close').click(); t.timers.run(300); meme(t.win('settings'), null);
  });
});

test('PC : animations réduites, tout est immédiat ; petite page, fenêtres agrandies et Dock seul', async () => {
  await bureau(await etatApresQ03(), (t) => {
    t.icone('today').click(); assert.equal(t.win('today').dataset.move, 'none'); t.win('today').querySelector('.pc-win-min').click(); assert.equal(t.win('today').hidden, true); t.sheets.close(); assert.deepEqual([t.pc.el.hidden, t.log.ferme], [true, 1]);
  }, { still: true });
  await bureau(await etatApresQ03(), (t) => {
    assert.deepEqual([t.pc.el.dataset.compact, t.desk.hidden], ['true', true]); meme(t.focus(), t.dockIcone('today')); t.dockIcone('catalog').click(); assert.equal(t.win('catalog').style.width, '39rem'); assert.equal(t.win('catalog').querySelector('.pc-win-zoom').hidden, true);
    for (let i = 0; i < 12; i += 1) { t.focus().fire('keydown', { key: 'Tab' }); assert.equal(t.desk.contains(t.focus()), false, 'une icône masquée ne prend pas le focus'); }
  }, { page: { width: 640, height: 360, rem: 16 } });
});

test('PC ouvert depuis la vue plan : au clavier, le focus revient au bouton ; à la souris, il reste libre', async () => {
  for (const clavier of [true, false]) await bureau(await etatApresQ03(), (t) => {
    const b = t.env.doc.createElement('button'); t.env.doc.body.append(b); b.focus(); t.sheets.open('pc'); assert.ok(t.pc.el.contains(t.focus())); if (clavier) t.focus().fire('keydown', { key: 'ArrowRight' });
    const dedans = t.focus(); t.sheets.close(); t.timers.run(300); meme(t.focus(), clavier ? b : dedans);
  }, { open: false });
});

test('PC : aucune donnée nouvelle dans la sauvegarde, dispose nettoie tout', async () => {
  const g = await etatApresQ03(); const avant = g.serialize();
  await bureau(g, (t) => { for (const id of APPS) t.dockIcone(id).click(); t.image(5); t.sheets.close(); t.timers.run(5000); assert.equal(g.serialize(), avant); t.pc.dispose(); meme(t.env.doc.body.querySelector('.pc'), null); assert.equal(t.timers.size, 0); });
});
