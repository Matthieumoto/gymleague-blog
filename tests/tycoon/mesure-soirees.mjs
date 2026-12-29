// Mesure des soirées resserrées (règles R1 à R10) avec des joueurs simulés : durée réelle, plus courte journée, appels au joueur,
// économie, essais, blocages de quêtes, taille de la sauvegarde. Lancé à la main : ce n'est pas un test, rien n'est vérifié ici.
//   node tests/tycoon/mesure-soirees.mjs                       tout (environ 1 minute sur 10 cœurs)
//   node tests/tycoon/mesure-soirees.mjs --parties=durees,essais --graines=8 --jours=90 --sortie=/chemin/resultat.json
// Parties : durees, courte, appels, economie, essais, blocages, taille ; menage (à demander : le chiffon passé dans les creux, ou jamais).
// Seuls sim/, data/ et game.js sont lus.
// Autres options : --profils=bon,moyen ; --lot=lot_cardio ; --service=20 (s réelles par client) ; --gel=8 (dont panneau ouvert,
// horloge arrêtée) ; --essuie=1 (le joueur essuie les machines sales et libres dès que personne ne l'appelle, par les vraies commandes) ;
// --equipe=cleaner,cashier (embauchés dès que la caisse le permet, --cand=0, 1 ou 2) ;
// --parcelles=n (n parcelles au plus, la première dès qu'une machine ne tient plus, puis encore des machines) ; --absent=1 (dès l'équipe au complet, le joueur ne fait plus
// rien) ; --juge=1 (le vrai serveur juge les sauvegardes de la partie, avec GL_APP_DIR ; --fiches=0 ou 1 : fiches courtes) ; --propre=1 (machines propres chaque matin, sans geste : la borne haute de ce que le chiffon peut rapporter).
//
// Le joueur simulé est seul. Chaque geste lui prend un temps réel (marche et clic) pendant lequel l'horloge tourne et la file
// avance : c'est le cas défavorable. Dans le jeu, le panneau du comptoir arrête l'horloge (ui/sheets.js) : --gel=8 le reproduit,
// la soirée dure alors plus longtemps pour le joueur et la file attend moins.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { writeFileSync } from 'node:fs';
import { S } from './helpers.mjs';

const PAS = 1 / 6;                    // s réelle par pas : une seconde de jeu à ×1
const GESTES = Object.freeze({ comptoir: 12, decision: 8, fuite: 8, rideau: 8, viser: 1.5 });   // s réelles ; viser : rejoindre une pièce et la viser
const CIBLE_MIN = Object.freeze([13, 16]);
const MIN_REEL_S = 150;
const LIMITE_OCTETS = 1048576;        // max_bytes du serveur (includes/games.php)
const TRANCHES = Object.freeze([[1, 1], [2, 7], [8, 14], [15, 30], [31, 60], [61, 90]]);
const JOURS_CAISSE = Object.freeze([15, 30, 60, 90]);
const JOURS_TAILLE = Object.freeze([90, 120, 150]);
const MOINS_CHER = 90;                // €, la machine utile la moins chère du catalogue (couloir de portage)
const GRAINES_COURTES = 150; const JOURS_COURTS = 12;

const TROIS = Object.freeze(['treadmill_refurb', 'bench_2', 'carry_kit']);
const EQUIPEE = Object.freeze([...TROIS, 'dumbbell_set', 'treadmill_refurb', 'lat_pulldown_buy', 'treadmill_refurb', 'bench_2', 'carry_kit', 'treadmill_refurb', 'dumbbell_set', 'lat_pulldown_buy', 'bench_2', 'treadmill_refurb']);
// rate : un client sur n est congédié par erreur ; reserve : ce que le joueur garde en caisse (centimes) ; repond : il répond aux
// abonnés qui hésitent à renouveler.
const PROFILS = Object.freeze({
  bon: { nom: 'bon joueur, salle équipée', liste: EQUIPEE, reserve: 6000, rate: 0, repond: true },
  moyen: { nom: 'joueur moyen (1 client sur 5 raté)', liste: EQUIPEE, reserve: 15000, rate: 5, repond: true },
  trois: { nom: 'trois machines achetées', liste: TROIS, reserve: 6000, rate: 0, repond: true },
  rien: { nom: 'aucun achat', liste: [], reserve: 0, rate: 0, repond: true },
  debutant: { nom: 'débutant : trois machines, 1 sur 5 raté, aucune réponse', liste: TROIS, reserve: 6000, rate: 5, repond: false },
  mauvais: { nom: 'mauvais achats d’abord (pec deck, leg curl)', liste: ['pec_fly_buy', 'leg_curl_buy', ...TROIS], reserve: 0, rate: 5, repond: false },
});

// ---------- Partie simulée ----------
const M = isMainThread ? null : await charger();
async function charger() {
  const [{ Game }, { OFFERS }, { ARCHETYPES }, vis, { TERRAIN }, { CARDS }] = await Promise.all(['game.js', 'data/catalog.js', 'data/people.js', 'sim/visits.js', 'data/terrain.js', 'sim/cards.js'].map(S));
  TERRAIN.on = true;      // mesuré avant d'être allumé en ligne
  const { juger } = await import('./helpers/serveur.mjs');
  return { CARDS, juger, Game, OFFERS, ARCHETYPES, makePerson: vis.makePerson, resetPathCache: vis.resetPathCache };
}
const doit = (r, quoi) => { if (!r?.ok) throw new Error(`${quoi} : ${r?.message ?? 'refusé'}`); return r; };
const LOTS = Object.freeze({ lot_force: 'dumbbell_rack', lot_cardio: 'bike_upright', lot_hybrid: 'kettlebell_rack' });
const POSE = Object.freeze({ dumbbell_rack: [8, 6, 0], bike_upright: [8, 6, 0], kettlebell_rack: [8, 6, 0], lockers: [11.75, 5, 1], wc: [1.5, 8, 0] });

// Première place libre de la salle, sur un pas de 50 cm.
function placeLibre(g, def) {
  const { w, d } = g.site();
  for (let rot = 0; rot < 4; rot += 1) for (let x = 0.5; x <= w - 0.5; x += 0.5) for (let z = 1; z <= d - 0.5; z += 0.5) if (g.canPlace(def, x, z, rot).ok) return { x, z, rot };
  return null;
}
// Partie neuve jouée jusqu'à l'ouverture (Q01 à Q03 faites, 18 h, 235 €), par la façade seulement.
function ouvrir({ graine, lot = 'lot_force' }) {
  M.resetPathCache();
  const g = M.Game.fresh({ seed: graine, dev: true });
  const poser = (def) => { const inv = g.state.inventory.find((i) => i.def === def); const [x, z, rot] = POSE[def] ?? Object.values(placeLibre(g, def)); doit(g.place({ uid: inv.uid, x, z, rot }), def); };
  for (const id of ['curtain', 'breaker']) doit(g.interact(id), id);
  repondreAuxAppels(g); for (const z of g.renov().zones) doit(g.cleanZone(z.id, 100), z.id);
  doit(g.interact('trolley'), 'chariot'); doit(g.buy('bench_kit'), 'kit'); doit(g.place({ itemId: 'i1', x: 3, z: 5, rot: 0 }), 'banc');
  for (const o of [lot, 'lockers_mod', 'wc_kit']) doit(g.buy(o), o);
  for (const def of [LOTS[lot], 'lockers', 'wc']) poser(def);
  if (lot === 'lot_hybrid') poser('carry_lane');
  for (const id of ['water', 'clean_wc', 'clean_sink']) doit(g.interact(id), id);
  doit(g.paint('#ff6a13', 'Les Forges'), 'peinture'); doit(g.interact('hours'), 'horaires');
  if (g.state.cashCents !== 23500 || !g.running) throw new Error(`ouverture incohérente : ${g.state.cashCents}`);
  return g;
}
const repondreAuxAppels = (g) => { for (const c of g.state.calls.filter((x) => x.status === 'ringing')) g.answerCall(c.id, g.callView(c).answers[0].id); };

// Q06 à Q08 : ce que l'écran Avis propose (la personne à qui il a manqué quelque chose), et une nouvelle offre après un essai raté.
function missions(g) {
  const s = g.state; const actif = (q) => s.quests.active.includes(q);
  repondreAuxAppels(g);
  if (g.interactions().some((a) => a.id === 'ticket')) g.interact('ticket');
  const avis = s.reviews.filter((r) => r.visitId).reverse(); const vise = avis.find((r) => r.need && r.cause !== 'OK') ?? avis[0];
  if (!vise || !(actif('Q07') || actif('Q08'))) return;
  if (!vise.read) g.readReview(vise.id);
  if (!actif('Q08')) return;
  for (const r of avis) if (actif('Q08') && Object.values(s.visits).some((v) => v.retryOf === r.visitId && v.closed && v.day === s.day - 1)) g.compare(r.id);
  if (actif('Q08') && !(s.callbacks ?? []).some((c) => c.retryOf) && !(s.schedule ?? []).some((a) => a.callback?.retryOf)) g.proposeTrial(vise.id);
}
function acheter(g, p, suite) {
  while (suite.i < suite.liste.length && g.state.cashCents >= M.OFFERS[suite.liste[suite.i]].priceCents + p.reserve) {
    const id = suite.liste[suite.i]; suite.i += 1; const def = M.OFFERS[id].delivers[0]; const ou = placeLibre(g, def);
    if (!ou) { suite.pleins.push(id); suite.manque = true; continue; }
    if (!g.buy(id, `m${suite.i}`).ok) continue;
    doit(g.place({ uid: g.state.inventory.find((i) => i.def === def).uid, ...ou }), id); suite.dates.push(`${id}@J${g.state.day}`);
  }
}

// Une équipe, puis de la place : seulement avec --equipe et --parcelles. EXTRA : de quoi remplir les parcelles.
const EXTRA = Object.freeze(['treadmill_refurb', 'bench_2', 'rower_buy', 'dumbbell_set', 'cable_station_buy', 'treadmill_refurb', 'carry_kit', 'incline_bench_buy']);
function embaucher(g, p, suite, { equipe, cand }) {
  for (const [i, job] of equipe.entries()) { const cle = `e${i}`; if (suite.equipe.has(cle) || g.state.cashCents < M.OFFERS[`hire_${job}`].priceCents + p.reserve + 5000) continue;
    if (g.hire(job, cand, cle).ok) { suite.equipe.add(cle); suite.dates.push(`${job}@J${g.state.day}`); } }
}
function agrandir(g, p, suite, plus) {      // plus : combien de parcelles au plus ; à partir de deux, il achète dès qu'il peut
  const { lots, offer: offre } = g.grounds(); const lot = lots.find((l) => l.ready); if (lots.filter((l) => l.owned).length >= plus || !(suite.manque || plus > 1) || !lot || !offre || g.state.cashCents < offre.priceCents + p.reserve) return;
  if (!g.buyParcel(lot.id, `p${lot.id}`).ok) return; suite.dates.push(`${lot.id}@J${g.state.day}`); suite.manque = false; suite.liste = [...suite.liste, ...EXTRA];
}

// --- La soirée d'un joueur seul : un geste à la fois, le plus pressé d'abord ---
function servir(g, id, joueur) {
  const v = g.state.visitors[id]; if (!v || !['counter_wait', 'counter_return'].includes(v.state)) return;
  joueur.servis += 1;
  if (joueur.rate && joueur.servis % joueur.rate === 0) { g.serve(id, { type: 'dismiss' }); return; }
  if (g.counterInfo(id).offer === 'try_first' || !g.serve(id, { type: 'sell', payment: 'card' }).ok) g.serve(id, { type: 'trial' });
}
// Dans un creux : la machine commencée d'abord, puis la plus sale, une pièce à la fois. Un client qui s'installe entre-temps passe avant.
function essuyer(g, joueur) {
  const l = g.state.items.map((it) => ({ id: it.id, vue: g.wipe(it.id) })).filter((x) => x.vue.ok); if (!l.length) return null;
  const { id, vue } = l.reduce((a, b) => (b.vue.shown - b.vue.dirt > a.vue.shown - a.vue.dirt || (b.vue.shown - b.vue.dirt === a.vue.shown - a.vue.dirt && b.vue.dirt > a.vue.dirt) ? b : a));
  const { sec } = vue.pieces.find((p) => p.id === vue.next); const duree = sec + GESTES.viser;
  return { duree, faire: () => { if (g.wipePiece(id, vue.next).ok) { joueur.pieces += 1; joueur.chiffon += duree; } } };
}
function prochainGeste(g, sig, joueur) {
  if (joueur.absent) return null;
  const un = (kind) => sig.find((x) => x.kind === kind); const dec = un('decision'); const client = un('counter');
  if (dec) return { duree: GESTES.decision, faire: () => g.intervene(dec.id, g.decisionView(dec.id)?.choices.some((c) => c.id === 'rotate') ? 'rotate' : 'wait') };
  if (client) return { duree: joueur.service - joueur.gel, gel: joueur.gel, faire: () => servir(g, client.id, joueur) };
  const fuite = g.state.day === 1 && g.interactions().find((a) => a.id.startsWith('leak_'));
  if (fuite) return { duree: GESTES.fuite, faire: () => g.interact(fuite.id) };
  if (un('curtain')) return { duree: GESTES.rideau, faire: () => g.interact('curtain_down') };
  return joueur.essuie ? essuyer(g, joueur) : null;
}
function jouerSoir(g, joueur) {
  const s = g.state; const debut = s.t; const arrivees = (s.schedule ?? []).map((a) => a.t); const vus = new Set(); const appels = []; const mecontents = new Set();
  let t = 0; let geste = null; let libre = 0; let sansRien = 0; let pic = 0; let presents = 0; let perdusEntree = 0; let perdusRetour = 0; let vide = null; let comptoir = 0; let octets = 0;
  Object.assign(joueur, { pieces: 0, chiffon: 0 });
  const appel = (cle) => { if (!vus.has(cle)) { vus.add(cle); appels.push(t); } };
  while (s.phase !== 'closed') {
    g.advance(PAS); t += PAS;
    if (geste && t >= geste.fin) { geste.faire(); t += geste.gel ?? 0; geste = null; libre = t; }
    const sig = g.signals(); const file = sig.filter((x) => x.kind === 'counter').length;
    for (const x of sig) { if (x.kind === 'unhappy') mecontents.add(x.id); else { if (x.kind === 'counter' && !vus.has(`${x.id}${x.returning}`)) comptoir += 1; appel(`${x.id}${x.returning ?? ''}`); } }
    if (s.day === 1 && s.quests.flags.leakStarted) appel('fuite');
    if (!geste) { const n = prochainGeste(g, sig, joueur); if (n) { sansRien = Math.max(sansRien, t - libre); geste = { ...n, fin: t + n.duree }; } }
    for (const e of g.events()) { if (e.type === 'QueueAbandoned' && e.cause === 'COUNTER') perdusEntree += 1; if (e.type === 'SaleLost') perdusRetour += 1; }
    pic = Math.max(pic, file); const n = Object.keys(s.visitors).length; presents = Math.max(presents, n);
    if (vide === null && n === 0 && !s.schedule.length) vide = t;
    joueur.envoyer?.(s.t);
    if (joueur.peser && s.t % 300 === 0) octets = Math.max(octets, Buffer.byteLength(g.serialize()));
  }
  const bornes = [0, ...appels, t]; const vs = Object.values(s.visits).filter((v) => v.day === s.day); const notees = vs.filter((v) => v.score !== null);
  return { jour: s.day, min: t / 60, heureFin: s.t, derniere: Math.max(debut, ...arrivees), appels: appels.length, comptoir, ...plusLongTrou(bornes), sansRien, pic, presents, perdusEntree, perdusRetour,
    attenteVide: vide === null ? 0 : t - vide, mecontents: mecontents.size, entrees: notees.length, finies: notees.filter((v) => v.steps.every((x) => x.status !== 'missed')).length, sansCasier: notees.filter((v) => v.noLocker).length,
    salete: s.items.reduce((a, i) => a + i.dirt, 0) / s.items.length, pieces: joueur.pieces, chiffon: joueur.chiffon, octets, essais: notees.filter((v) => v.trial).map((v) => unEssai(g, v)) };
}
// Plus long moment entre deux appels, et où il tombe : avant le premier appel, après le dernier client, ou entre les deux.
function plusLongTrou(bornes) {
  const l = bornes.slice(1).map((x, i) => x - bornes[i]); const trou = Math.max(...l); const i = l.indexOf(trou);
  return { trou, trouOu: i === 0 ? 'debut' : i >= l.length - 2 ? 'fin' : 'milieu' };
}
function unEssai(g, v) {
  const p = g.state.people[v.personId]; const r = g.visitReason(v.id);
  return { type: p.archetype ?? p.id, jour: v.day, note: Math.round(v.score), veut: Boolean(v.willingToSign), signe: Boolean(v.contractSigned), cause: r?.kind === 'leave' ? r.cause : null, need: r?.need ?? null, aussi: r?.also ?? null, offert: Boolean(v.retryOf) };
}
function jouerPartie({ graine, profil, jours, service = GESTES.comptoir, gel = 0, propre = false, essuie = false, lot, equipe = [], cand = 1, parcelles = 0, absent = false, juge = false, fiches = null }) {
  if (fiches !== null) M.CARDS.on = fiches;
  const g = ouvrir({ graine, lot }); const p = PROFILS[profil]; const s = g.state; const joueur = { service, gel, essuie, rate: p.rate, servis: 0, peser: false }; const suite = { liste: p.liste, i: 0, dates: [], pleins: [], equipe: new Set() }; const soirs = [];
  // juge : la sauvegarde part toutes les deux heures de jeu et à la clôture, et le vrai serveur répond (GL_APP_DIR).
  const refus = []; let envois = []; let heure = -1; const envoyer = (cle) => { envois.push({ sorte: envois.length ? 'envoi' : 'base', etat: g.serialize(), quand: `J${s.day} ${cle}` }); };
  const poids = []; const juger = () => { const gros = envois.reduce((a, b) => (Buffer.byteLength(b.etat) > Buffer.byteLength(a.etat) ? b : a)); poids.push({ quand: gros.quand, octets: Buffer.byteLength(gros.etat), parts: Object.fromEntries(Object.entries(JSON.parse(gros.etat)).map(([k, v]) => [k, Buffer.byteLength(JSON.stringify(v))]).sort((a, b) => b[1] - a[1]).slice(0, 6)) }); const r = M.juger(envois); r.forEach((x, i) => { if (x) refus.push(`${envois[i].quand} : ${x}`); }); envois = envois.slice(-1).map((e) => ({ ...e, sorte: 'base' })); };
  if (juge) joueur.envoyer = (t) => { const h = Math.floor(t / 7200); if (h !== heure) { heure = h; envoyer(`${h * 2} h`); } };
  while (s.day <= jours) {
    missions(g); if (propre) for (const it of s.items) it.dirt = 0.05;
    if (s.day >= 2) { embaucher(g, p, suite, { equipe, cand }); if (parcelles) agrandir(g, p, suite, parcelles); acheter(g, p, suite); joueur.absent = absent && equipe.length > 0 && suite.equipe.size === equipe.length; if (p.repond) for (const c of g.pendingRenewals()) g.answerRenewal(c.contractId, 'renew'); }
    joueur.peser = JOURS_TAILLE.includes(s.day);
    const soir = jouerSoir(g, joueur); doit(g.closeCash(), 'clôture'); missions(g);
    if (joueur.peser) { const o = JSON.parse(g.serialize()); soir.parts = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Buffer.byteLength(JSON.stringify(v) ?? '')]).sort((a, b) => b[1] - a[1]).slice(0, 5)); }
    soirs.push({ ...soir, caisse: s.cashCents / 100, membres: s.activeMembers }); doit(g.nextDay(), 'jour suivant'); if (juge) { envoyer('matin'); if (s.day % 5 === 0 || s.day > jours) juger(); }
  }
  const contrats = Object.values(s.contracts);
  return { graine, profil, essuie, refus, poids, contrats: contrats.length, resilies: contrats.filter((c) => c.status === 'ended').length, soirs, achats: suite.dates, pleins: suite.pleins, q08: s.quests.done.Q08 ?? null };
}

// ---------- Plus courte journée : tout le monde refusé, vitesses au maximum, rideau dès que possible ----------
const DT_VITE = 0.05;
const COURSE = 2.6;                   // m/s, vitesse de course du joueur
function soireeVite(g) {
  let n = 0;
  while (g.state.phase !== 'closed') {
    g.setSpeed(g.calmAllowed() ? 'calm' : 'fast'); g.advance(DT_VITE); n += 1;
    for (const v of g.atCounter()) g.serve(v.id, { type: 'dismiss' });
    const w = g.waitingDecision(); if (w) g.intervene(w.id, 'wait');
    if (g.state.day === 1) for (const a of g.interactions()) if (a.id.startsWith('leak_')) g.interact(a.id);
    if (g.curtain().ready) g.interact('curtain_down');
  }
  return n * DT_VITE;
}
// Course la plus courte entre les gestes de Q01 à Q03, sans compter un seul clic : la préparation dure au moins cela.
function preparation(g) {
  const acces = Object.fromEntries(g.plan().access.map((a) => [a.id, a])); const reserve = { x: 1.375, z: 2.625 }; const wc = { x: 1.5, z: 9.35 }; const vitrine = { x: 6, z: 0.7 };
  const points = [g.spawn(), acces.curtain, acces.breaker, acces.pc, reserve, acces.pc, acces.water, wc, acces.pc, vitrine]; let m = 0;
  for (let i = 1; i < points.length; i += 1) { let de = points[i - 1]; const chemin = g.playerPath(de, points[i]) ?? [points[i]]; for (const q of chemin) { m += Math.hypot(q.x - de.x, q.z - de.z); de = q; } }
  return m / COURSE;
}
function jouerCourte({ graine, jours, depuis = 1 }) {
  const g = ouvrir({ graine }); const l = []; const prep = depuis === 1 ? preparation(g) : 0;
  if (depuis > 1) doit(g.devSkipTo(depuis), 'avance');
  while (g.state.day < depuis + jours) { l.push({ graine, jour: g.state.day, s: soireeVite(g), prep: g.state.day === 1 ? prep : 0, abonnes: g.state.activeMembers }); g.closeCash(); g.nextDay(); }
  return l;
}

// ---------- Un client seul dans une salle donnée : peut-il être satisfait ? ----------
const SALLES = Object.freeze({
  'départ (banc, haltères)': [['bench', 3, 5, 0], ['dumbbell_rack', 8, 6, 0]],
  '+ tapis': [['bench', 3, 5, 0], ['dumbbell_rack', 8, 6, 0], ['treadmill', 9, 2.5, 0]],
  '+ tapis, portage': [['bench', 3, 5, 0], ['dumbbell_rack', 8, 6, 0], ['treadmill', 9, 2.5, 0], ['carry_lane', 6, 7, 0]],
  'complète (+ tirage)': [['bench', 3, 5, 0], ['dumbbell_rack', 8, 6, 0], ['treadmill', 9, 2.5, 0], ['carry_lane', 6, 7, 0], ['lat_pulldown', 10, 8, 0]],
});
function clientSeul({ type, salle, sale }) {
  const g = ouvrir({ graine: 7 }); doit(g.devSkipTo(2), 'jour 2'); const s = g.state; const a = M.ARCHETYPES[type]; const id = 'seul';
  s.items = [...SALLES[salle], ['lockers', 11.75, 5, 1]].map(([def, x, z, rot], i) => ({ id: `t${i}`, def, stored: false, serviceable: true, x, z, rot, level: 1, wear: 0, dirt: sale ? 1 : 0.05, status: 'ok' }));
  s.people[id] = M.makePerson({ id, name: 'Seul', limitMin: a.limitMin, patienceMin: a.patienceMin, refMin: 12, acceptAlt: type !== 'runner_strict' && type !== 'upper', rotate: ['upper', 'hybrid'].includes(type), budgetCents: 4500, fidelity: 'moyen', writes: false, steps: a.steps, archetype: type });
  s.schedule = [{ t: s.t + 60, personId: id }]; s.callbacks = [];
  const soir = jouerSoir(g, { service: GESTES.comptoir, gel: 0, rate: 0, servis: 0 });
  return { type, salle, sale: Boolean(sale), ...soir.essais[0] };
}

// ---------- Blocages : quêtes Q05 à Q08 sous des politiques variées ----------
const toujours = () => true;
const POLITIQUES = Object.freeze({
  'servir tout, acheter un tapis': {},
  'tout refuser le premier soir': { refuse: (j) => j === 1 },
  'tout refuser pendant dix jours': { refuse: (j) => j <= 10 },
  'tout refuser, toujours': { refuse: toujours },
  'tout reporter': { decision: 'defer' },
  'ne jamais baisser le rideau': { rideau: false },
  'ne rien acheter': { achats: false },
  'refuser le premier soir, ni rideau ni achat': { refuse: (j) => j === 1, rideau: false, achats: false },
  'ne pas toucher à la fuite avant la clôture': { fuiteTard: true },
  'personne au comptoir le premier soir': { absent: (j) => j === 1 },
  'caisse vidée le premier soir, tout refusé': { refuse: (j) => j === 1, vider: true },
});
const JOURS_BLOCAGE = 30;
function soirPolitique(g, p) {
  const s = g.state; const fuite = () => { for (const a of g.interactions()) if (a.id.startsWith('leak_')) g.interact(a.id); };
  for (let i = 0; s.phase !== 'closed'; i += 1) {
    if (i > 40000) throw new Error('soirée sans fin');
    g.advance(PAS);
    if (!p.absent?.(s.day)) for (const v of g.atCounter()) { if (p.refuse?.(s.day)) g.serve(v.id, { type: 'dismiss' }); else if (g.counterInfo(v.id).offer === 'try_first' || !g.serve(v.id, { type: 'sell', payment: 'card' }).ok) g.serve(v.id, { type: 'trial' }); }
    const w = g.waitingDecision(); if (w) g.intervene(w.id, p.decision ?? (w.decisionInfo.canRotate ? 'rotate' : 'wait'));
    if (!p.fuiteTard && s.day === 1) for (let k = 0; k < 3; k += 1) fuite();
    if (p.rideau !== false && g.curtain().ready) g.interact('curtain_down');
  }
  for (let k = 0; k < 3; k += 1) fuite();
}
function blocage({ graine, politique }) {
  const p = POLITIQUES[politique]; const g = ouvrir({ graine }); const s = g.state;
  if (p.vider) for (const id of ['treadmill_refurb', 'carry_kit', 'dumbbell_set']) { const ou = placeLibre(g, M.OFFERS[id].delivers[0]); if (ou && g.buy(id).ok) g.place({ uid: s.inventory[0].uid, ...ou }); }
  while (s.day <= JOURS_BLOCAGE && !s.quests.done.Q08) {
    missions(g); if (s.day >= 2 && p.achats !== false && !s.ledger.some((e) => e.type === 'purchase' && e.day >= 2)) acheter(g, { reserve: 0 }, { liste: ['treadmill_refurb'], i: 0, dates: [], pleins: [] });
    soirPolitique(g, p); doit(g.closeCash(), 'clôture'); missions(g); doit(g.nextDay(), 'jour suivant');
  }
  const o = g.objective();
  return { politique, graine, ...Object.fromEntries(['Q05', 'Q06', 'Q07', 'Q08'].map((q) => [q, s.quests.done[q] ?? null])), reste: o ? `${o.quest}/${o.step}` : null, caisse: s.cashCents / 100 };
}

// ---------- Fils d'exécution : une tâche à la fois chacun, résultats dans l'ordre des tâches ----------
const TACHES = Object.freeze({ partie: jouerPartie, courte: jouerCourte, seul: clientSeul, blocage });
if (!isMainThread) parentPort.on('message', (m) => { if (m) parentPort.postMessage({ i: m.i, res: TACHES[m.quoi](m.args) }); else parentPort.close(); });
async function enParallele(taches) {
  const file = taches.map(([quoi, args], i) => ({ i, quoi, args })); const res = [];
  const ouvrier = () => new Promise((ok, ko) => {
    const w = new Worker(new URL(import.meta.url)); const suivant = () => { const t = file.shift(); w.postMessage(t ?? null); if (!t) ok(); };
    w.on('message', (m) => { res[m.i] = m.res; suivant(); }); w.on('error', ko); suivant();
  });
  await Promise.all(Array.from({ length: Math.min(taches.length, Math.max(1, availableParallelism() - 2)) }, ouvrier));
  return res;
}

// ---------- Résumés ----------
const somme = (l) => l.reduce((a, b) => a + b, 0);
const moyenne = (l) => somme(l) / (l.length || 1);
const quantile = (l, q) => [...l].sort((a, b) => a - b)[Math.round((l.length - 1) * q)] ?? NaN;
const rond = (x, d = 1) => Number(x.toFixed(d));
const part = (l, f) => (l.length ? `${Math.round(100 * l.filter(f).length / l.length)} %` : '-');
const heure = (t) => `${Math.floor(t / 3600)} h ${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}`;
const plusLongueSuite = (l, f) => l.reduce(([n, max], x) => { const k = f(x) ? n + 1 : 0; return [k, Math.max(max, k)]; }, [0, 0])[1];
const soirsDe = (parties, profil, [a, b]) => parties.filter((p) => p.profil === profil).flatMap((p) => p.soirs.filter((s) => s.jour >= a && s.jour <= b));
const titre = (t) => console.log(`\n### ${t}`);
const parTranche = (parties, f, tranches = TRANCHES) => console.table(Object.keys(PROFILS).filter((p) => parties.some((x) => x.profil === p)).flatMap((profil) => tranches.map((tr) => [tr, soirsDe(parties, profil, tr)]).filter(([, l]) => l.length).map(([[a, b], l]) => ({ profil, jours: a === b ? `J${a}` : `J${a}-${b}`, ...f(l) }))));

const VUES = Object.freeze({
  durees(parties) {
    titre('Durée réelle à ×1, en minutes (cible 13 à 16)');
    const [bas, haut] = CIBLE_MIN;
    parTranche(parties, (l) => { const m = l.map((s) => s.min); const courts = l.filter((s) => s.min < bas); return { soirs: l.length, p5: rond(quantile(m, 0.05)), mediane: rond(quantile(m, 0.5)), p95: rond(quantile(m, 0.95)), max: rond(Math.max(...m)), sous13: part(l, (s) => s.min < bas), dans: part(l, (s) => s.min >= bas && s.min <= haut), sur16: part(l, (s) => s.min > haut), derniere: heure(moyenne(l.map((s) => s.derniere))), derniereCourts: courts.length ? heure(moyenne(courts.map((s) => s.derniere))) : '-', fin: heure(moyenne(l.map((s) => s.heureFin))) }; });
  },
  appels(parties) {
    titre('Appels au joueur, par soir (moyennes ; temps en secondes réelles)');
    parTranche(parties, (l) => ({ appels: rond(moyenne(l.map((s) => s.appels))), comptoir: rond(moyenne(l.map((s) => s.comptoir))), trouMoyen: Math.round(moyenne(l.map((s) => s.trou))), trouMax: Math.round(Math.max(...l.map((s) => s.trou))), trouOu: ['debut', 'milieu', 'fin'].map((o) => part(l, (s) => s.trouOu === o)).join(' / '), sansRienMoyen: Math.round(moyenne(l.map((s) => s.sansRien))), picFile: rond(moyenne(l.map((s) => s.pic))), picFileMax: Math.max(...l.map((s) => s.pic)), perdusEntree: somme(l.map((s) => s.perdusEntree)), perdusRetour: somme(l.map((s) => s.perdusRetour)), servis: somme(l.map((s) => s.comptoir)), presents: rond(moyenne(l.map((s) => s.presents))), mecontents: rond(moyenne(l.map((s) => s.mecontents))), attenteVide: Math.round(moyenne(l.map((s) => s.attenteVide))) }));
  },
  economie(parties) {
    titre('Caisse en fin de journée, en euros : moyenne (plus basse, plus haute)');
    const profils = Object.keys(PROFILS).filter((p) => parties.some((x) => x.profil === p));
    console.table(profils.map((profil) => ({ profil, ...Object.fromEntries(JOURS_CAISSE.map((j) => { const c = soirsDe(parties, profil, [j, j]).map((s) => s.caisse); return [`J${j}`, c.length ? `${Math.round(moyenne(c))} (${Math.round(Math.min(...c))}, ${Math.round(Math.max(...c))})` : '-']; })), joursSous90: Math.max(...parties.filter((p) => p.profil === profil).map((p) => plusLongueSuite(p.soirs.filter((s) => s.jour >= 2 && s.jour <= 90), (s) => s.caisse < MOINS_CHER))), abonnesJ30: Math.round(moyenne(soirsDe(parties, profil, [30, 30]).map((s) => s.membres))), abonnesJ90: Math.round(moyenne(soirsDe(parties, profil, [90, 90]).map((s) => s.membres))), plusBas: Math.round(Math.min(...soirsDe(parties, profil, [1, 90]).map((s) => s.caisse))), finiesJ31a90: `${Math.round(100 * somme(soirsDe(parties, profil, [31, 90]).map((s) => s.finies)) / (somme(soirsDe(parties, profil, [31, 90]).map((s) => s.entrees)) || 1))} %` })));
    for (const p of parties.filter((x) => x.graine === parties[0].graine)) console.log(p.profil, '| achats', p.achats.join(' ') || 'aucun', '| sans place', p.pleins.join(' ') || 'aucun');
  },
  essais(parties) {
    titre('Essais dès le jour 2 : part qui veut signer (note ≥ 60 et budget), par type de client');
    const profils = Object.keys(PROFILS).filter((p) => parties.some((x) => x.profil === p)); const de = (p) => soirsDe(parties, p, [2, 90]).flatMap((s) => s.essais.filter((e) => !e.offert));
    const types = [...new Set(profils.flatMap((p) => de(p).map((e) => e.type)))].sort();
    console.table(types.map((type) => ({ type, ...Object.fromEntries(profils.map((p) => { const l = de(p).filter((e) => e.type === type); return [p, `${part(l, (e) => e.veut)} de ${l.length}`]; })) })));
    console.table(profils.map((p) => ({ profil: p, ...Object.fromEntries([[2, 7], [8, 14], [15, 30], [31, 60], [61, 90]].map(([a, b]) => [`J${a}-${b}`, part(de(p).filter((e) => e.jour >= a && e.jour <= b), (e) => e.veut)])) })));
    for (const p of profils) { const n = {}; for (const e of de(p)) if (!e.veut) n[`${e.cause}${e.need ? `:${e.need}` : ''}`] = (n[`${e.cause}${e.need ? `:${e.need}` : ''}`] ?? 0) + 1; console.log(p, 'raisons de départ', Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k, v]) => `${k} ${v}`).join(' · ')); }
  },
  seul(res) {
    titre('Client seul dans la salle : note, et signature si 60 ou plus');
    console.table(Object.keys(SALLES).flatMap((salle) => [false, true].map((sale) => ({ salle, etat: sale ? 'sale' : 'propre', ...Object.fromEntries(res.filter((r) => r.salle === salle && r.sale === sale).map((r) => [r.type, `${r.note}${r.veut ? ' signe' : ` ${r.cause}`}`])) }))));
  },
  taille(parties) {
    titre('Taille de la sauvegarde, en Ko, au plus haut de la soirée (limite 1 024)');
    console.table(Object.keys(PROFILS).filter((p) => parties.some((x) => x.profil === p)).flatMap((profil) => JOURS_TAILLE.map((j) => [j, soirsDe(parties, profil, [j, j])]).filter(([, l]) => l.length).map(([j, l]) => ({ profil, jour: j, moyenne: Math.round(moyenne(l.map((s) => s.octets)) / 1024), max: Math.round(Math.max(...l.map((s) => s.octets)) / 1024), auDessus: l.filter((s) => s.octets > LIMITE_OCTETS).length, parties: l.length, plusGros: Object.entries(l[0].parts).map(([k, v]) => `${k} ${Math.round(v / 1024)}`).join(' ') }))));
  },
  menage(parties) {
    titre('Ménage quotidien : jamais (non) ou dans chaque creux (oui), mêmes graines');
    const essais = (l) => l.flatMap((s) => s.essais.filter((e) => !e.offert)); const profils = Object.keys(PROFILS).filter((p) => parties.some((x) => x.profil === p));
    console.table(profils.flatMap((profil) => [false, true].map((essuie) => {
      const p = parties.filter((x) => x.profil === profil && x.essuie === essuie); const soirs = p.flatMap((x) => x.soirs).filter((s) => s.jour >= 2); const e = essais(soirs); const non = e.filter((x) => !x.veut); const caisse = (j) => { const c = soirsDe(p, profil, [j, j]).map((s) => s.caisse); return c.length ? Math.round(moyenne(c)) : '-'; };
      return { profil, chiffon: essuie ? 'oui' : 'non', ...Object.fromEntries(JOURS_CAISSE.map((j) => [`J${j}`, caisse(j)])), abonnesFin: Math.round(moyenne(p.map((x) => x.soirs.at(-1).membres))), signes: Math.round(moyenne(p.map((x) => x.contrats))), resilies: Math.round(moyenne(p.map((x) => x.resilies))), veulentSigner: part(e, (x) => x.veut), partisPourSale: part(non, (x) => x.cause === 'DIRTY'),
        salete: rond(moyenne(soirs.map((s) => s.salete)), 2), piecesParSoir: rond(moyenne(soirs.map((s) => s.pieces))), chiffonParSoir: `${Math.round(moyenne(soirs.map((s) => s.chiffon)))} s`, sansRienMoyen: Math.round(moyenne(soirs.map((s) => s.sansRien))), perdusComptoir: somme(soirs.map((s) => s.perdusEntree + s.perdusRetour)), minutes: rond(moyenne(soirs.map((s) => s.min))) };
    })));
  },
  courte(l) {
    titre('Plus courte journée : tout refuser, vitesses au maximum, rideau dès que possible (secondes réelles)');
    const ligne = (nom, x) => ({ quoi: nom, journees: x.length, min: rond(Math.min(...x.map((j) => j.s))), mediane: rond(quantile(x.map((j) => j.s), 0.5)), [`sous${MIN_REEL_S}`]: x.filter((j) => j.s < MIN_REEL_S).length });
    const un = l.filter((j) => j.jour === 1);
    console.table([ligne('soirée du jour 1', un), ligne('jour 1 avec sa préparation courue', un.map((j) => ({ ...j, s: j.s + j.prep }))), ligne('jours 2 et suivants, sans abonné', l.filter((j) => j.jour > 1 && j.jour < 20)), ligne('salle établie, J30 et suivants', l.filter((j) => j.jour >= 20))]);
    console.log('les plus courtes', JSON.stringify([...l].sort((a, b) => a.s - b.s).slice(0, 5).map((j) => ({ ...j, s: rond(j.s), prep: rond(j.prep) }))));
  },
  blocages(l) {
    titre(`Quêtes Q05 à Q08 : jour où chacune se finit (médiane), et parties qui restent en attente au jour ${JOURS_BLOCAGE}`);
    console.table(Object.keys(POLITIQUES).map((politique) => { const x = l.filter((r) => r.politique === politique); const restes = {}; for (const r of x) if (r.reste && !r.Q08) restes[r.reste] = (restes[r.reste] ?? 0) + 1;
      return { politique, parties: x.length, ...Object.fromEntries(['Q05', 'Q06', 'Q07', 'Q08'].map((q) => { const f = x.filter((r) => r[q] !== null).map((r) => r[q]); return [q, f.length ? `J${quantile(f, 0.5)} (${f.length})` : 'jamais']; })), Q08max: Math.max(0, ...x.map((r) => r.Q08 ?? 0)), attend: Object.entries(restes).map(([k, n]) => `${k} ×${n}`).join(' ') || '-', caisseMin: Math.round(Math.min(...x.map((r) => r.caisse))) }; }));
  },
});

// ---------- Programme ----------
async function principal() {
  const opt = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('='))); const parties = (opt.parties ?? 'durees,appels,economie,essais,taille,courte,blocages').split(',');
  const n = Number(opt.graines ?? 8); const jours = Number(opt.jours ?? 90); const profils = (opt.profils ?? Object.keys(PROFILS).join(',')).split(','); const graines = [5, 11, 23, 42, 77, 1812, 2024, 31337, 8, 101, 202, 303, 404, 505, 606, 707].slice(0, n); const sortie = {};
  const suivies = parties.filter((p) => ['durees', 'appels', 'economie', 'essais', 'taille'].includes(p));
  if (suivies.length) {
    sortie.parties = await enParallele(profils.flatMap((profil) => graines.map((graine) => ['partie', { graine, profil, lot: opt.lot, service: Number(opt.service ?? GESTES.comptoir), gel: Number(opt.gel ?? 0), propre: Boolean(opt.propre), essuie: Boolean(opt.essuie), equipe: opt.equipe ? opt.equipe.split(',') : [], cand: Number(opt.cand ?? 1), parcelles: Number(opt.parcelles ?? 0), absent: Boolean(opt.absent), juge: Boolean(opt.juge), fiches: opt.fiches === undefined ? null : opt.fiches === '1', jours: suivies.includes('taille') ? Math.max(jours, JOURS_TAILLE.at(-1)) : jours }])));
    for (const p of suivies) VUES[p](sortie.parties);
  }
  if (parties.includes('essais')) { const types = ['runner', 'runner_strict', 'bike', 'upper', 'hybrid', 'carry']; sortie.seul = await enParallele(Object.keys(SALLES).flatMap((salle) => types.flatMap((type) => [false, true].map((sale) => ['seul', { type, salle, sale }])))); VUES.seul(sortie.seul); }
  if (parties.includes('menage')) { sortie.menage = await enParallele(profils.flatMap((profil) => graines.flatMap((graine) => [false, true].map((essuie) => ['partie', { graine, profil, lot: opt.lot, service: Number(opt.service ?? GESTES.comptoir), gel: Number(opt.gel ?? 0), essuie, jours }])))); VUES.menage(sortie.menage); }
  if (parties.includes('courte')) { sortie.courte = (await enParallele([...Array.from({ length: GRAINES_COURTES }, (_, i) => ['courte', { graine: i + 1, jours: JOURS_COURTS }]), ...graines.map((graine) => ['courte', { graine, jours: 5, depuis: 30 }])])).flat(); VUES.courte(sortie.courte); }
  if (parties.includes('blocages')) { sortie.blocages = await enParallele(Object.keys(POLITIQUES).flatMap((politique) => Array.from({ length: 24 }, (_, i) => ['blocage', { graine: i + 1, politique }]))); VUES.blocages(sortie.blocages); }
  if (opt.sortie) writeFileSync(opt.sortie, JSON.stringify(sortie));
}
if (isMainThread) await principal();
