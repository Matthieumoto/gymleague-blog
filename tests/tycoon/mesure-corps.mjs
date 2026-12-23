// Mesure du corps et de la réputation : un joueur simulé tient la salle trente jours, avec et sans entraînement. Courbes des trois forces, des paliers,
// de la réputation, des entrées par soir et de la caisse ; blocages. Lancé à la main : rien n'est vérifié ici.
//   node tests/tycoon/mesure-corps.mjs [--graines=20] [--jours=30] [--sortie=/chemin/resultat.json] [--php=1]
// --php=1 : chaque partie passe aussi par la vraie validation du serveur (GL_APP_DIR), un envoi toutes les cinq minutes réelles et à chaque étape.
// Joueur : un geste à la fois (service 12 s, décision 8 s), machines achetées dès que la caisse le permet, cadeaux posés, chiffon dans les creux. Série :
// avant le premier client, dans un creux devant les clients, puis après le rideau ; justesse moyenne 0,85.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { writeFileSync } from 'node:fs';
import { S, ouvrirParFacade } from './helpers.mjs';

const PAS = 1 / 6;                                        // s réelle : une seconde de jeu à ×1
const GESTE = Object.freeze({ service: 12, decision: 8, rideau: 8, chiffon: 6, serie: 22 });
const ACHATS = Object.freeze(['treadmill_refurb', 'bench_2', 'carry_kit', 'dumbbell_set', 'treadmill_refurb', 'lat_pulldown_buy', 'bench_2', 'treadmill_refurb', 'dumbbell_set', 'leg_curl_buy', 'pec_fly_buy']);
const PROFILS = Object.freeze({ sans: { nom: 'sans entraînement', series: 0 }, trois: { nom: 'trois séries par jour', series: 3 }, six: { nom: 'six séries par jour', series: 6 }, seul: { nom: 'trois séries, aucun achat', series: 3, achats: false }, temoin: { nom: 'témoin : le jeu d’avant, sans réputation ni corps', series: 0, temoin: true } });
const JOURS_VUS = Object.freeze([1, 3, 5, 7, 10, 15, 20, 25, 30]);

async function jouer({ graine, profil, jours, php }) {
  const { Game } = await S('game.js'); const { OFFERS } = await S('data/catalog.js'); (await S('sim/visits.js')).resetPathCache(); const p = PROFILS[profil]; const g = Game.fresh({ seed: graine, dev: true }); if (p.temoin) { g.state.longue = null; g.state.body = null; } const envois = [{ sorte: 'creation', etat: g.serialize() }]; let reel = 0; let vu = 0;
  const envoi = () => { if (php) { envois.push({ sorte: 'envoi', etat: g.serialize(), depuis: Math.round((reel - vu) * 1000), partie: Math.round(reel * 1000) }); vu = reel; } };
  let h = graine * 7919 + 13; const u = () => { h = (h * 16807) % 2147483647; return h / 2147483647; }; const q = () => { const x = u(); return x < 0.68 ? 1 : x < 0.9 ? 0.65 : 0.2; };
  const libre = (def) => { for (let rot = 0; rot < 4; rot += 1) for (let x = 0.5; x <= 11.5; x += 0.5) for (let z = 1; z <= 9.5; z += 0.5) if (g.canPlace(def, x, z, rot).ok) return { x, z, rot }; return null; };
  const poser = () => { for (const it of [...g.state.inventory]) { const ou = libre(it.def); if (ou) g.place({ uid: it.uid, ...ou }); } };
  reel += 420; ouvrirParFacade(g); envoi(); let i = 0; let interrompues = 0; const l = [];
  const faibles = () => { const f = Object.fromEntries(g.body().stats.map((x) => [x.id, x.value])); return g.trainable().filter((m) => m.ok).sort((a, b) => Object.entries(a.gains).reduce((s, [k, v]) => s + v * f[k], 0) - Object.entries(b.gains).reduce((s, [k, v]) => s + v * f[k], 0)); };
  while (g.state.day <= jours) {
    const s = g.state; const jour = { jour: s.day, faites: 0, devant: 0 }; let geste = null; let t = 0; let prochaine = 0;
    const appels = () => { for (const c of s.calls.filter((x) => x.status === 'ringing')) g.answerCall(c.id, g.callView(c).answers[0].id); if (g.interactions().some((a) => a.id === 'ticket')) g.interact('ticket'); };
    appels(); if (s.day >= 2 && p.achats !== false) while (i < ACHATS.length && s.cashCents >= OFFERS[ACHATS[i]].priceCents + 6000) { if (!libre(OFFERS[ACHATS[i]].delivers[0])) { i += 1; continue; } if (!g.buy(ACHATS[i], `m${i}`).ok) break; i += 1; poser(); } poser();
    for (const c of g.pendingRenewals()) g.answerRenewal(c.contractId, 'renew'); if (s.day === 2 && g.objective()?.step === 'review') { const r = s.reviews.find((x) => x.visitId); if (r) g.readReview(r.id); }
    const commencer = () => { const m = faibles()[0]; if (!m || !g.startSet(m.itemId).ok) return false; jour.faites += 1; if (g.watchers()) jour.devant += 1; prochaine = t + GESTE.serie / 8; return true; };
    const finir = () => { if (g.lastSet?.reason === 'wanted') interrompues += 1; envoi(); };
    while (s.phase !== 'closed') {
      const enCours = Boolean(g.currentSet()); g.advance(PAS); t += PAS; reel += PAS; if (enCours && !g.currentSet()) finir(); if (g.currentSet()) { if (t >= prochaine) { if (g.rep(q()).end) finir(); prochaine = t + GESTE.serie / 8; } continue; }
      if (geste && t >= geste.fin) { geste.faire(); geste = null; } if (geste) continue; const sig = g.signals(); const un = (k) => sig.find((x) => x.kind === k); const client = un('counter'); const dec = un('decision');
      const fuite = s.day === 1 && g.interactions().find((a) => a.id.startsWith('leak_')); const faire = (sec, f) => { geste = { fin: t + sec, faire: f }; };
      if (dec) faire(GESTE.decision, () => g.intervene(dec.id, g.decisionView(dec.id)?.choices.some((c) => c.id === 'rotate') ? 'rotate' : 'wait'));
      else if (client) faire(GESTE.service, () => { if (!s.visitors[client.id]) return; if (g.counterInfo(client.id).offer === 'try_first' || !g.serve(client.id, { type: 'sell', payment: 'card' }).ok) g.serve(client.id, { type: 'trial' }); });
      else if (fuite) faire(GESTE.decision, () => g.interact(fuite.id)); else if (un('curtain')) faire(GESTE.rideau, () => g.interact('curtain_down'));
      else if (jour.faites < p.series - 1 && (jour.faites === 0 ? !Object.keys(s.visitors).length : g.watchers() > 0) && commencer()) continue;
      else { const sale = s.items.map((it) => ({ id: it.id, w: g.wipe(it.id) })).filter((x) => x.w.ok).sort((a, b) => b.w.dirt - a.w.dirt)[0]; if (sale) faire(GESTE.chiffon, () => g.wipePiece(sale.id, sale.w.next)); }
      if (php && s.t % 1800 === 0) envoi();
    }
    while (jour.faites < p.series && g.oneMoreSet() && commencer()) { while (g.currentSet()) g.rep(q()); reel += GESTE.serie; finir(); }
    if (g.photoStep()) g.markSeen(g.photoStep().id); if (!g.closeCash().ok) throw new Error(`clôture J${s.day}`); appels(); envoi(); const vs = Object.values(s.visits).filter((v) => v.day === s.day && v.score !== null); const r = g.reputation(); const b = g.body();
    l.push({ ...jour, min: t / 60, entrees: vs.length, curieux: Object.values(s.visits).filter((v) => v.day === s.day && /^e/.test(v.personId)).length, finies: vs.filter((v) => v.steps.every((x) => x.status !== 'missed')).length, caisse: s.cashCents / 100, membres: s.activeMembers, points: r.points, niveau: r.level, voies: r.sources, soir: r.tonight.total,
      force: b.stats[0].value, endurance: b.stats[1].value, mobilite: b.stats[2].value, palier: b.palier, forme: b.look.forme, bras: b.look.bras, tenue: b.look.tenue, juste: g.cashCheck() });
    if (!g.nextDay().ok) throw new Error(`jour suivant J${s.day}`); reel += 20; envoi();
  }
  let refus = []; if (php) { const { juger } = await import('./helpers/serveur.mjs'); refus = juger(envois).map((x, k) => x && `${k} : ${x}`).filter(Boolean).slice(0, 3); }
  return { graine, profil, jours: l, interrompues, envois: envois.length, refus, octets: Buffer.byteLength(g.serialize()) };
}

if (!isMainThread) { parentPort.on('message', async (t) => { try { parentPort.postMessage({ ok: true, r: await jouer({ ...workerData, ...t }) }); } catch (e) { parentPort.postMessage({ ok: false, t, erreur: e.stack }); } }); } else {
  const opt = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('='))); const graines = Number(opt.graines ?? 20); const jours = Number(opt.jours ?? 30); const taches = Object.keys(PROFILS).filter((x) => !opt.profils || opt.profils.split(',').includes(x)).flatMap((profil) => Array.from({ length: graines }, (_, k) => ({ graine: 101 + k * 37, profil })));
  const faits = []; const erreurs = []; let k = 0; await Promise.all(Array.from({ length: Math.min(taches.length, Math.max(1, availableParallelism() - 1)) }, () => new Promise((fin) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { jours, php: opt.php === '1' } }); const suivante = () => { if (k >= taches.length) { w.terminate(); fin(); return; } w.postMessage(taches[k]); k += 1; }; w.on('message', (m) => { if (m.ok) faits.push(m.r); else erreurs.push(m); suivante(); }); suivante();
  })));
  const moy = (l) => l.reduce((a, x) => a + x, 0) / (l.length || 1); const n1 = (x) => x.toFixed(1).replace('.', ',');
  for (const [profil, p] of Object.entries(PROFILS)) {
    const l = faits.filter((f) => f.profil === profil); if (!l.length) continue; console.log(`\n${p.nom} (${l.length} parties)`); console.log('jour | force endur. mobil. | palier (min-max) forme | niveau (min-max) points | entrées dont curieux finies | caisse (min-max) | membres | durée');
    for (const j of JOURS_VUS.filter((x) => x <= jours)) { const d = l.map((f) => f.jours[j - 1]); const c = (key) => d.map((x) => x[key]); const bornes = (key) => `${n1(moy(c(key)))} (${Math.min(...c(key))}-${Math.max(...c(key))})`; console.log(`J${j} | ${n1(moy(c('force')))} ${n1(moy(c('endurance')))} ${n1(moy(c('mobilite')))} | ${bornes('palier')} ${n1(moy(c('forme')) * 100)} % | ${bornes('niveau')} ${n1(moy(c('points')))} | ${n1(moy(c('entrees')))} ${n1(moy(c('curieux')))} ${n1(moy(c('finies')))} | ${Math.round(moy(c('caisse')))} € (${Math.round(Math.min(...c('caisse')))}-${Math.round(Math.max(...c('caisse')))}) | ${n1(moy(c('membres')))} | ${n1(moy(c('min')))} min`); }
    const f = l.map((x) => x.jours.at(-1)); const v = (key) => n1(moy(f.map((x) => x.voies[key]))); console.log(`voies à J${jours} : finies ${v('finies')}, avis ${v('avis')}, propre ${v('propre')}, héros ${v('heros')} ; séries interrompues ${n1(moy(l.map((x) => x.interrompues)))} ; caisse = registre ${l.every((x) => x.jours.every((d) => d.juste))} ; ${n1(moy(l.map((x) => x.octets)) / 1024)} Ko ; envois ${l.reduce((a, x) => a + x.envois, 0)}, refus ${l.flatMap((x) => x.refus).length} ${JSON.stringify(l.flatMap((x) => x.refus).slice(0, 3))}`);
  }
  if (erreurs.length) console.log('ERREURS', erreurs.slice(0, 5)); if (opt.sortie) writeFileSync(opt.sortie, JSON.stringify(faits));
}
