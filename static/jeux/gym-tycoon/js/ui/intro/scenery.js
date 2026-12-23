// Tout ce que l'intro montre et que le jeu n'a pas : notre côté de la rue, les deux garçons, le bonnet, les larmes. Créé une fois, avant la
// préparation des programmes de rendu (ou derrière un noir, pour « Revoir l'intro »), puis caché. Aucune lampe de plus, aucune règle : fp/intro.js
// dit quoi montrer, room.js reçoit les réglages de nuit et la hauteur du rideau.
import { atMost } from '../stage-load.js';
import { ROOM_ASLEEP, ROOM_NIGHT } from '../room-night.js';
import { sceneAt } from '../../fp/intro.js';
import { createOurSide } from './our-side.js';
import { CAST, createSilhouettes } from './silhouettes.js';
import { createStreetCap } from './cap.js';
import { createTears } from './tears.js';

const PATIENCE = Object.freeze({ loading: 1.5, black: 6 });      // s : corps en retard, attendus un peu avant d'ouvrir, puis derrière le noir ; au-delà, l'intro est sautée
const REHEARSED = Object.freeze([3, 8, 22, 31.35, 36, 47, 57, 65]);      // s : vues dessinées une fois pendant le chargement, pour qu'aucune image ne s'accroche ensuite
const SOFT = Object.freeze([22]);      // sans carte graphique, une image coûte cher : une seule vue
const GRASP = Object.freeze({ x: 6.32, up: 0.02, z: -0.14 });      // m : où la main tient le rideau
const OPEN = 1.1;                    // m : rideau à moitié levé

// tools : { stage, room, camera (première personne), pose(cadrage) : place la caméra, hand() : la main du joueur (tool.js), ou null ; shade(deux) : leurs formes
// sur les vitres blanchies (dirt-glass.js) ; empty() : cache les clients et rend
// de quoi les remettre }. Renvoie { fetch, prepare, start, set, stop, before, after }.
export function createScenery({ stage, room, camera, pose, hand = () => null, shade = () => {}, empty = () => () => {} }) {
  let gripping = false; let asleep = false; let refill = null; let made = null; let building = null; let on = false; let ready = false; let broken = false; let shown = null; const { people } = stage.people3d;
  // Demande les corps sans attendre : ils arrivent pendant que le reste se charge.
  function fetch() { for (const { body } of CAST) people.load(body).catch(() => {}); }
  async function build() {
    await room.ready; const { parts } = room.street; if (!room.streetOk || !parts.lamps.length) throw new Error('rue absente');
    const two = await createSilhouettes(people, parts); const cap = createStreetCap(parts); parts.group.add(cap.mesh, cap.spot); made = { side: createOurSide(parts), two, cap, tears: stage.soft || stage.level === 'bas' ? null : createTears(stage.renderer) }; made.tears?.rehearse();
  }
  const once = () => { building ??= build().then(() => true, (error) => { building = null; console.error('Gym Tycoon : intro impossible à préparer', error); return false; }); return building; };
  function show(yes) { if (!made) return; made.side.group.visible = yes && !shown?.inside; made.two.group.visible = yes && Boolean(shown?.pictured); if (!yes) made.cap.place({ shown: false, x: 0, y: 0, z: 0 }); }
  function set(scene, dt, { night = ROOM_NIGHT } = {}) { if (!made) return; shown = scene; on = true; asleep = Boolean(night.dark); room.setScene(night, scene.shutter); if (scene.pictured) made.two.update(scene, dt); shade(scene.inside && scene.pictured ? scene.two : null); made.cap.place({ ...scene.cap, shown: scene.cap.shown && scene.pictured }); show(true); grip(scene); }
  // La main du joueur tire la dernière lame, un peu à droite du milieu.
  function grip({ grip: yes, shutter }) { const h = hand(); if (!h || (!yes && !gripping)) return; gripping = yes; h.set(yes ? 'hand' : null); h.point(yes ? { x: GRASP.x, y: shutter + GRASP.up, z: GRASP.z } : null, { active: yes }); }
  function stop() { if (!on) return; grip({ grip: false, shutter: 0 }); on = false; show(false); shade(null); shown = null; room.setScene(null); room.lights.refresh(); made?.tears?.release(); }
  // Dessine l'intro une fois, cachée derrière l'écran de chargement : les formes et les images partent à la carte graphique maintenant.
  // Une panne ici (corps au squelette inattendu, refus de la carte graphique) ne coûte que l'intro : le jeu s'ouvre sans elle, comme si son décor manquait.
  function rehearse(draw) {
    if (!made || broken) return;
    try { for (const t of stage.soft ? SOFT : REHEARSED) { const s = sceneAt(t); set({ ...s, shutter: OPEN }, 0.05); pose(s.pose); draw(); } ready = true; } catch (err) { broken = true; console.error('Gym Tycoon : décor de l’intro en panne', err); after(); }
    stop();
  }
  function before() { if (!on || !shown) return; stage.renderer.toneMappingExposure = shown.eyes; if (asleep) refill = empty(); }
  function after() { refill?.(); refill = null; if (!broken && on && shown?.pictured) made.tears?.draw({ force: shown.tears, wipe: shown.wipe, time: shown.t }); }

  return {
    get ready() { return ready; }, get active() { return on; }, get parts() { return made; }, fetch, set, stop,
    // Pendant le chargement, avant stage.compile. Un corps en retard n'arrête pas l'ouverture : start() l'attendra encore.
    prepare: () => atMost(once(), PATIENCE.loading).then(() => Boolean(made)), rehearse,
    // Au clic sur « Commencer », ou « Revoir l'intro » : vrai quand tout est prêt, faux s'il faut s'en passer.
    async start(draw) { if (ready) return true; await atMost(once(), PATIENCE.black); if (!made || broken || stage.lost) return false; await stage.compile(camera); rehearse(draw); return ready; },
    asleep: ROOM_ASLEEP,
    // Juste avant et juste après le dessin de l'image.
    before, after,
    dispose() { stop(); if (!made) return; made.two.dispose(); made.side.dispose(); made.cap.dispose(); made.tears?.dispose(); made = null; },
  };
}
