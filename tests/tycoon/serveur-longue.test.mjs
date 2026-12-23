// Corps et réputation, jeu et serveur ensemble (docs/jeux/etat-v2.md §4 règles 20 et 21) : mêmes tables, et la vraie validation PHP admet chaque état
// d'une partie honnête, neuve ou commencée avant ces blocs. Lancer avec GL_APP_DIR=<dépôt de l'app>.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { S, clubEquipe, ouvrirParFacade } from './helpers.mjs';
import { juger, constantes } from './helpers/serveur.mjs';

const SEC = 1000; const banc = (g) => g.state.items.find((i) => i.def === 'bench' && !i.stored)?.id;
const serie = (g, id, q = 1, load = 'advised') => { if (!g.startSet(id, { load }).ok) return null; let r; for (let i = 0; i < 8 && g.currentSet(); i += 1) r = g.rep(q); return r?.end ?? null; };
const refus = (envois) => juger(envois).map((r, i) => r && `envoi ${i} : ${r}`).filter(Boolean).slice(0, 5);

test('parité : tables du corps et de la réputation, jeu = serveur', async () => {
  const t = await S('data/training.js'); const r = await S('data/reputation.js'); const b = await S('sim/body.js'); const tr = await S('sim/training.js'); const st = await S('sim/state.js');
  const c = constantes(['GL_TYCOON_STATS', 'GL_TYCOON_STAT_START', 'GL_TYCOON_STAT_MAX', 'GL_TYCOON_GAIN_BASE', 'GL_TYCOON_GAIN_CEILING', 'GL_TYCOON_BODY_DOSE', 'GL_TYCOON_REPS', 'GL_TYCOON_LOAD_MAX', 'GL_TYCOON_LOAD_GAIN', 'GL_TYCOON_LOADS', 'GL_TYCOON_CATCH_UP', 'GL_TYCOON_BODY_STEPS', 'GL_TYCOON_OUTFITS', 'GL_TYCOON_HAIRCUTS', 'GL_TYCOON_FRISE', 'GL_TYCOON_GIFTS', 'GL_TYCOON_POINTS', 'GL_TYCOON_SOURCES', 'GL_TYCOON_WALL_NAMES', 'GL_TYCOON_SEEN', 'GL_TYCOON_BODY_KEYS', 'GL_TYCOON_SALLE_KEYS', 'GL_TYCOON_SOIR_KEYS']);
  assert.deepEqual(c.GL_TYCOON_STATS, [...t.STATS]); assert.deepEqual([c.GL_TYCOON_STAT_START, c.GL_TYCOON_STAT_MAX], [t.STAT_START * 100, t.STAT_MAX * 100]); assert.deepEqual([c.GL_TYCOON_GAIN_BASE, c.GL_TYCOON_GAIN_CEILING, c.GL_TYCOON_REPS], [t.GAIN.base, t.GAIN.ceiling, t.REPS]);
  assert.deepEqual(c.GL_TYCOON_BODY_DOSE, t.DOSE.map((d) => [d.reps / t.REPS, d.effect])); const s = st.createState(); s.body = { ...b.freshBody(), force: 10000, endurance: 10000, mobilite: 10000 };
  assert.deepEqual(c.GL_TYCOON_LOAD_MAX, Object.fromEntries(Object.values(t.EXERCISES).map((e) => [e.def, tr.loadsOf(s, e)[2].value])), 'plus lourde charge proposée à 100 de force');
  assert.equal(c.GL_TYCOON_LOAD_GAIN, Math.max(...t.LOADS.map((l) => l.gain))); assert.deepEqual(c.GL_TYCOON_LOADS, Object.fromEntries(Object.values(t.EXERCISES).map(({ def, load: l }) => [def, [l.of, l.at, l.per, l.step, l.min]]))); assert.equal(c.GL_TYCOON_CATCH_UP, r.CATCH_UP);
  assert.deepEqual(c.GL_TYCOON_BODY_STEPS, r.BODY_STEPS.map((x) => x.sum)); assert.deepEqual(c.GL_TYCOON_OUTFITS, Object.fromEntries(r.OUTFITS_HERO.map((o) => [o.id, o.palier]))); assert.deepEqual(c.GL_TYCOON_HAIRCUTS, Object.fromEntries(r.HAIRCUTS.map((o) => [o.id, o.palier])));
  assert.deepEqual(c.GL_TYCOON_FRISE, [...r.FRISE]); assert.deepEqual(c.GL_TYCOON_GIFTS, Object.fromEntries(r.GIFTS.filter((g) => g.def).map((g) => [`n${g.n}`, g.def]))); assert.deepEqual(c.GL_TYCOON_SOURCES, [...r.SOURCES]); assert.equal(c.GL_TYCOON_WALL_NAMES, r.WALL_NAMES.length); assert.deepEqual(c.GL_TYCOON_SEEN, [...r.SEEN_IDS]);
  assert.deepEqual(c.GL_TYCOON_POINTS, { avis: r.POINTS.reviews * r.POINTS.avis, propre: r.POINTS.propre, devant: r.POINTS.shows * r.POINTS.devant, palier: r.POINTS.palier });
  const { freshLongue } = await S('sim/reputation.js'); const l = freshLongue(3); assert.deepEqual(Object.keys(s.body).sort(), [...c.GL_TYCOON_BODY_KEYS].sort()); assert.deepEqual(Object.keys(l.salle).sort(), [...c.GL_TYCOON_SALLE_KEYS].sort()); assert.deepEqual(Object.keys(l.salle.soir).sort(), [...c.GL_TYCOON_SOIR_KEYS].sort());
});

test('contrat : les champs, les seuils et la dose écrits dans etat-v2.md sont ceux du jeu', async () => {
  const texte = readFileSync(new URL('../../docs/jeux/etat-v2.md', import.meta.url), 'utf8'); const r = await S('data/reputation.js'); const regle = (n) => texte.split('\n').find((l) => l.startsWith(`${n}. **`)) ?? assert.fail(`règle ${n} introuvable au §4`);
  assert.match(regle(20), /5,1 séries/); assert.ok(texte.includes(r.FRISE.join(', ')), 'les quarante seuils'); assert.ok(texte.includes(r.BODY_STEPS.map((s) => s.sum).join(', ')), 'les paliers du corps'); for (const g of r.GIFTS.filter((x) => x.def)) assert.ok(regle(21).includes(`\`n${g.n}\` (\`${g.def}\`)`), g.def);
});

// Une partie suivie d'un bout à l'autre : un envoi après chaque série, au milieu et à la fin de chaque soirée, à la clôture et au matin.
function suivre(g, envois, jours, { series = 6, qualite = 1, charge = 'heavy' } = {}) {
  const envoi = () => envois.push({ sorte: 'envoi', etat: g.serialize(), depuis: 60 * SEC, partie: envois.partie });
  envois.partie ??= 400 * SEC;
  for (let j = 0; j < jours; j += 1) {
    const s = g.state; let n = 0; const machines = () => g.trainable().filter((m) => m.ok);
    const exercer = () => { const m = machines()[n % Math.max(1, machines().length)]; if (m && serie(g, m.itemId, qualite, charge)) { n += 1; envois.partie += 20 * SEC; envoi(); } };
    while (n < Math.floor(series / 2) && machines().length) exercer();
    let pas = 0; s.quests.flags.clockRunning = true;
    while (s.phase !== 'closed' && pas < 60000) {
      g.advance(1 / 6); pas += 1; if (pas % 1500 === 0) envoi(); if (pas === 2000) exercer();
      for (const v of g.atCounter()) if (!g.serve(v.id, { type: 'sell', payment: 'card' }).ok) g.serve(v.id, { type: 'trial' });
      const w = g.waitingDecision(); if (w) g.intervene(w.id, 'wait'); if (s.quests.flags.leakStarted && !s.quests.flags.leakFixed) for (const a of ['leak_close', 'leak_clean', 'leak_open']) g.interact(a); if (g.curtain().ready) g.interact('curtain_down');
    }
    envois.partie += 200 * SEC; envoi(); while (n < series && machines().length) exercer(); assert.equal(g.closeCash().ok, true); envoi(); for (const it of g.state.inventory) { const p = placeLibre(g, it.def); if (p) g.place({ uid: it.uid, ...p }); } if (g.photoStep()) g.markSeen(g.photoStep().id); assert.equal(g.nextDay().ok, true); envoi();
  }
}
const placeLibre = (g, def) => { for (let rot = 0; rot < 4; rot += 1) for (let x = 1; x < 12; x += 0.5) for (let z = 4.5; z < 10; z += 0.5) if (g.canPlace(def, x, z, rot).ok) return { x, z, rot }; return null; };

test('partie neuve : la vraie validation du serveur admet la création puis chaque envoi de douze jours, six séries parfaites par jour à la charge du dessus', async () => {
  const { Game } = await S('game.js'); const g = Game.fresh({ seed: 77, dev: true }); const envois = [{ sorte: 'creation', etat: g.serialize() }];
  ouvrirParFacade(g);
  suivre(g, envois, 12); assert.deepEqual(refus(envois), []); assert.ok(envois.length > 100); assert.ok(g.reputation().level >= 9, `niveau ${g.reputation().level}`); assert.ok(g.state.ledger.some((e) => e.type === 'gift')); assert.ok(g.state.longue.perso.vus.length >= 3);
});

test('partie commencée avant : reprise au jour 20, blocs ajoutés, cadeaux du lendemain, dix jours de plus, puis l’ancien jeu qui la rouvre', async () => {
  const { Game, devFastForward } = await S('game.js'); const v = await clubEquipe({ seed: 5 }); v.state.longue = null; v.state.body = null; devFastForward(v.state, 20); const vieille = JSON.parse(v.serialize()); delete vieille.longue; assert.equal(vieille.ledger.some((e) => e.type === 'gift'), false);
  const envois = [{ sorte: 'base', etat: JSON.stringify(vieille) }, { sorte: 'envoi', etat: JSON.stringify(vieille) }]; const g = Game.restore(JSON.stringify(vieille), { dev: true }); envois.push({ sorte: 'envoi', etat: g.serialize() }); envois.partie = 20 * 200 * SEC;
  suivre(g, envois, 10); assert.deepEqual(refus(envois), []); assert.ok(g.reputation().level >= 9); assert.ok(banc(g));
  // L'ancien jeu garde les blocs qu'il ne connaît pas et les renvoie tels quels : rien ne le bloque.
  const ancien = JSON.parse(g.serialize()); const { salle } = ancien.longue; const suite = await (async () => { const h = Game.restore(JSON.stringify(ancien), { dev: true }); devFastForward(h.state, h.state.day + 2); return JSON.parse(h.serialize()); })();
  const garde = { ...suite, body: ancien.body, longue: { ...ancien.longue, salle }, ledger: suite.ledger.filter((e) => e.type !== 'gift' || ancien.ledger.some((x) => x.id === e.id)) }; garde.inventory = suite.inventory.filter((i) => i.offer !== null || ancien.inventory.some((x) => x.uid === i.uid));
  assert.deepEqual(refus([{ sorte: 'base', etat: JSON.stringify(ancien) }, { sorte: 'envoi', etat: JSON.stringify(garde) }]), []);
});

test('un client modifié est refusé : force inventée, points inventés, machine offerte sans niveau', async () => {
  const g = await clubEquipe({ seed: 9 }); const { devFastForward } = await S('game.js'); devFastForward(g.state, 6); const base = g.serialize(); const triche = (f) => { const s = JSON.parse(base); f(s); return juger([{ sorte: 'base', etat: base }, { sorte: 'envoi', etat: JSON.stringify(s) }])[1]; };
  assert.equal(triche(() => {}), null); assert.match(triche((s) => { s.body.force = 6000; }), /^400 body /); assert.match(triche((s) => { s.longue.salle.finies += 5000; }), /^400 longue /); assert.match(triche((s) => { s.longue.salle.frise = 30; }), /^400 longue /); assert.match(triche((s) => { s.longue.salle.finies -= 1; }), /^4\d\d longue/);
  assert.match(triche((s) => { s.ledger.push({ id: 'gift:n12', type: 'gift', ref: 'n12', period: null, day: s.day, t: 0, cents: 0, note: '', def: 'bike_upright' }); s.inventory.push({ uid: 'inv99', def: 'bike_upright', offer: null }); }), /^400 ledger_rule /);
  // Relecture : séances que personne n'a faites, compteurs gonflés, charge hors de portée, cadeau revendu.
  assert.match(triche((s) => { s.body.series = 1000000; }), /^422 body_rate /); assert.match(triche((s) => { s.body.charges = { bench: 87.5 }; s.body.series = 5; }), /^400 body /); assert.match(triche((s) => { s.body.force = 900; }), /^400 body /); assert.match(triche((s) => { s.longue.salle.heros = 9; }), /^400 longue /);
  assert.match(triche((s) => { s.longue.salle.finies = 120; s.longue.salle.frise = 10; }), /^400 longue /);
});
