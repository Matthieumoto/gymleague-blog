// Fait bouger les pièces d'une machine au rythme de la personne qui s'en sert. Les noms de pièces sont ceux des modèles .glb.
// part(nom) : valeur de la pièce à l'instant de l'animation (people-moves.js).
const find = (group, name) => { group.userData.parts ??= {}; group.userData.parts[name] ??= group.getObjectByName(name) ?? null; return group.userData.parts[name]; };
const turn = (group, name, axis, angle) => { const o = find(group, name); if (o) o.rotation[axis] = angle; };

const PILOTS = Object.freeze({
  developpe(g, part) { const bar = find(g, 'barre'); const at = part('barre'); if (bar && at) bar.position.set(bar.position.x, at[0], at[1]); },
  velo(g, part) { const a = part('pedalier') ?? 0; turn(g, 'pedalier', 'x', a); turn(g, 'pedale_d', 'x', -a); turn(g, 'pedale_g', 'x', -a); turn(g, 'volant', 'x', a * 3); },
  pecs(g, part) {
    const a = part('bras') ?? 0; turn(g, 'bras_d', 'y', a); turn(g, 'bras_g', 'y', -a); const stack = find(g, 'pile_mobile'); const rise = part('pile') ?? 0;
    if (stack) { stack.userData.rest ??= stack.position.y; stack.position.y = stack.userData.rest + rise; }
    const cable = find(g, 'cable'); const long = cable?.userData.longueur; if (long) cable.scale.y = 1 - rise / long;
  },
  tirage(g, part) { const a = part('bras') ?? 0; turn(g, 'bras_d', 'x', a); turn(g, 'bras_g', 'x', a); },
  legcurl(g, part) { turn(g, 'bras', 'x', part('bras') ?? 0); },
});
// Mouvement joué sur chaque machine du catalogue.
export const MOVE_OF = Object.freeze({ bench: 'developpe', treadmill: 'course', bike_upright: 'velo', pec_fly: 'pecs', lat_pulldown: 'tirage', leg_curl: 'legcurl', dumbbell_rack: 'curl', kettlebell_rack: 'swing', carry_lane: 'portage' });
export const syncMachine = (move, group, part) => { if (Object.hasOwn(PILOTS, move)) PILOTS[move](group, part); };
