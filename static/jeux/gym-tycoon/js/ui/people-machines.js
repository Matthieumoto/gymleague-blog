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
  poulie(g, part) { const bar = find(g, 'barre'); const at = part('barre'); if (bar && at) bar.position.set(bar.position.x, at[0], at[1]); },
  rameur(g, part) { const [bar, seat] = [find(g, 'poignee'), find(g, 'siege')]; const at = part('poignee'); if (bar && at) bar.position.set(bar.position.x, at[0], at[1]); const z = part('siege'); if (seat && Number.isFinite(z)) seat.position.z = z; turn(g, 'volant', 'x', part('volant') ?? 0); },
  incline(g, part) { const bar = find(g, 'barre'); const at = part('barre'); if (bar && at) bar.position.set(bar.position.x, at[0], at[1]); },
  legcurl(g, part) { turn(g, 'bras', 'x', part('bras') ?? 0); },
});
// Pièces attachées à une autre : une fois la barre à sa place, le câble la rejoint et la pile monte de la moitié de ce qui est tiré. Refait après
// chaque mélange avec la pose de repos (rigs.js) : le câble ne se décroche jamais. Longueurs : extras des fichiers .glb (tools/blender/).
function stretch(cable, y, z, hook) { const [dy, dz] = [y - cable.position.y, z - cable.position.z]; const far = Math.hypot(dy, dz); cable.rotation.x = Math.atan2(-dz, -dy); cable.scale.y = Math.max(0.01, (far - hook) / cable.userData.longueur); return far; }
const TIES = Object.freeze({
  rower(g) { const [bar, line] = [find(g, 'poignee'), find(g, 'chaine')]; if (!bar || !line?.userData.longueur) return; stretch(line, bar.position.y, bar.position.z, line.userData.etrier ?? 0); bar.rotation.x = line.rotation.x; },
  cable_station(g) {
    const [bar, line, stack, back] = ['barre', 'cable_avant', 'pile_mobile', 'cable'].map((n) => find(g, n)); if (!bar || !line?.userData.longueur) return; const hook = line.userData.etrier ?? 0;
    const far = stretch(line, bar.position.y, bar.position.z, hook); bar.rotation.x = line.rotation.x; const rise = Math.max(0, (far - hook - line.userData.longueur) / 2);
    if (stack) { stack.userData.rest ??= stack.position.y; stack.position.y = stack.userData.rest + rise; } if (back?.userData.longueur) back.scale.y = 1 - rise / back.userData.longueur;
  },
});
export const tieParts = (def, group) => { if (Object.hasOwn(TIES, def ?? '')) TIES[def](group); };
// Mouvement joué sur chaque machine du catalogue.
export const MOVE_OF = Object.freeze({ bench: 'developpe', treadmill: 'course', bike_upright: 'velo', pec_fly: 'pecs', lat_pulldown: 'tirage', leg_curl: 'legcurl', cable_station: 'poulie', rower: 'rameur', pullup_bar: 'traction', incline_bench: 'incline', dumbbell_rack: 'curl', kettlebell_rack: 'swing', carry_lane: 'portage' });
export const syncMachine = (move, group, part) => { if (Object.hasOwn(PILOTS, move)) PILOTS[move](group, part); };
