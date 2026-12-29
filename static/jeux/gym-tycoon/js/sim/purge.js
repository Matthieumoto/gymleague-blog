// Purge des données anciennes : appelée au passage au jour suivant et par la migration. Règles : docs/jeux/etat-v2.md §5.
// Elle ne touche jamais au registre de caisse. Les objets gardés restent les mêmes (les visiteurs présents pointent toujours sur leur visite).
export const PURGE = Object.freeze({ reviews: 60, thoughts: 200, reportDays: 14, personDays: 30 });      // reportDays : rapports du soir et comptes du jour

const idSet = (list, key) => new Set(list.map((x) => x?.[key]).filter((x) => x !== null && x !== undefined));
const pickKeys = (obj, keep) => Object.fromEntries(Object.entries(obj ?? {}).filter(([id]) => keep.has(id)));

// Visites qu'un avis doit pouvoir montrer : celle d'un essai prévu (rappel) et, Q08 en cours, celle qu'on compare au retour.
function reviewedVisitAnchors(state) {
  const anchors = idSet(state.callbacks ?? [], 'retryOf');
  if (state.quests?.active?.includes('Q08')) for (const v of Object.values(state.visits ?? {})) if (v.retryOf) anchors.add(v.retryOf);
  return anchors;
}

// Avis : les 60 plus récents, plus ceux qu'un rappel ou une quête active cite.
export function keptReviews(state) {
  const all = state.reviews ?? [];
  const recent = new Set(all.slice(-PURGE.reviews));
  const cited = reviewedVisitAnchors(state);
  return all.filter((r) => recent.has(r) || (r.visitId && cited.has(r.visitId)));
}

// Visites : jour courant et veille, visites citées par un avis gardé, un rappel, une promesse ou une visite gardée (retryOf).
// Le retour d'une première visite gardée reste aussi, pour que la comparaison de Q08 marche quel que soit le jour.
export function keptVisits(state, reviews) {
  const all = Object.values(state.visits ?? {});
  const cited = new Set([...idSet(reviews, 'visitId'), ...idSet(state.callbacks ?? [], 'retryOf'), ...idSet(Object.values(state.promises ?? {}), 'visitId'), ...Object.keys(state.visitors ?? {})]);
  const promised = new Set(Object.keys(state.promises ?? {}));
  const anchored = new Set(all.filter((v) => v.day >= state.day - 1 || cited.has(v.id) || promised.has(v.promiseId)).map((v) => v.id));
  const keep = new Set(anchored);
  for (const v of all) {
    if (anchored.has(v.id) && v.retryOf) keep.add(v.retryOf);
    if (v.retryOf && anchored.has(v.retryOf)) keep.add(v.id);
  }
  return pickKeys(state.visits, keep);
}

// Dernier jour de visite connu de chaque personne (champ gardé, sinon visites encore dans le journal).
function lastVisitDays(state) {
  const last = new Map();
  const note = (id, day) => { if (Number.isFinite(day) && day > (last.get(id) ?? -Infinity)) last.set(id, day); };
  for (const p of Object.values(state.people ?? {})) note(p.id, p.lastVisitDay);
  for (const v of Object.values(state.visits ?? {})) note(v.personId, v.day);
  return last;
}

// Personnes qui peuvent encore revenir au club ou être servies : contrat en cours, rappel, promesse, avis gardé (un essai peut
// lui être proposé), emploi du temps du jour, visiteur présent. Leur fiche reste complète.
function reachablePeople(state, reviews) {
  const running = Object.values(state.contracts ?? {}).filter((c) => c.status !== 'ended');
  return new Set([
    ...idSet(running, 'personId'), ...idSet(state.callbacks ?? [], 'personId'), ...idSet(reviews, 'personId'),
    ...idSet(Object.values(state.promises ?? {}), 'personId'), ...idSet(state.schedule ?? [], 'personId'), ...idSet(Object.values(state.visitors ?? {}), 'personId'),
  ]);
}

// Personnes : liées à un contrat en cours, un rappel, un avis, une promesse, ou venues il y a moins de 30 jours.
// Un contrat terminé ne retient plus la personne : sinon chaque ancien abonné resterait à vie et la sauvegarde grossirait sans fin
// (rien ne relit la fiche d'un ancien abonné ; hasAccess tolère une personne absente). Une visite gardée retient aussi sa personne.
// Une personne gardée qui ne peut plus revenir perd ses pensées en cache (la carte « qui est-ce » ne montre que des visiteurs présents).
export function keptPeople(state, reviews, visits) {
  const reachable = reachablePeople(state, reviews);
  const linked = new Set([...reachable, ...idSet(Object.values(visits), 'personId')]);
  const last = lastVisitDays(state);
  const recent = (id) => state.day - (last.get(id) ?? -Infinity) < PURGE.personDays;
  const people = pickKeys(state.people, new Set(Object.keys(state.people ?? {}).filter((id) => linked.has(id) || recent(id))));
  for (const p of Object.values(people)) {
    if (last.has(p.id)) p.lastVisitDay = last.get(p.id);                 // garde la date même quand ses visites partent du journal
    if (Array.isArray(p.visits)) p.visits = p.visits.filter((id) => visits[id]);   // aucune référence vers une visite purgée
    if (!reachable.has(p.id) && p.thoughts?.length) p.thoughts = [];
  }
  return people;
}

// Champs de déroulé d'une visite close d'un jour passé (trajet, chronologie, décision en cours) : plus rien ne les relit.
// La comparaison de Q08, les avis et la proposition d'essai lisent programme, attente, score, causes, t0 et retryOf, qui restent.
export const TRANSIENT_VISIT_FIELDS = Object.freeze(['x', 'z', 'path', 'pathI', 'target', 'timeline', 'decisionInfo', 'timer', 'queuedAt', 'leaveBy', 'counterWait', 'stepIdx', 'askPlayer', 'stationId']);
export const TRANSIENT = new Set(TRANSIENT_VISIT_FIELDS);
export function compactVisits(state, visits) {
  const done = (v) => v.closed && v.day < state.day && !state.visitors?.[v.id];
  return Object.fromEntries(Object.entries(visits).map(([id, v]) => [id, done(v) ? Object.fromEntries(Object.entries(v).filter(([k]) => !TRANSIENT.has(k))) : v]));
}

function keptReport(report) {
  const days = Object.keys(report ?? {}).map(Number).sort((a, b) => a - b).slice(-PURGE.reportDays);
  return Object.fromEntries(days.map((d) => [d, report[d]]));
}

// Applique la purge sur l'état et renvoie le nombre d'entrées retirées par collection.
export function purgeState(state) {
  const before = { visits: Object.keys(state.visits ?? {}).length, people: Object.keys(state.people ?? {}).length, reviews: (state.reviews ?? []).length, thoughts: (state.thoughts ?? []).length };
  const reviews = keptReviews(state);
  const visits = compactVisits(state, keptVisits(state, reviews));
  const people = keptPeople(state, reviews, visits);
  state.reviews = reviews; state.visits = visits; state.people = people;
  state.thoughts = (state.thoughts ?? []).slice(-PURGE.thoughts);
  if (state.report) state.report = keptReport(state.report);
  if (state.dayStats) state.dayStats = keptReport(state.dayStats);
  return { visits: before.visits - Object.keys(visits).length, people: before.people - Object.keys(people).length, reviews: before.reviews - reviews.length, thoughts: before.thoughts - state.thoughts.length };
}
