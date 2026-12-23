// Regard du héros dans le grand miroir : il croise celui du joueur. Le reflet vise l'image de l'œil du joueur, son symétrique par rapport
// à la glace. Module pur ; repère de la simulation (x à droite, y vertical, z s'éloigne de la façade), glace dans un plan z constant.
export const SELF_GAZE = Object.freeze({ near: 3, facing: 0.95 });      // m de la glace ; radians : au-delà, le joueur ne se voit plus

const within = (v, lo, hi) => v >= lo && v <= hi;
const turned = (yaw) => Math.abs(Math.atan2(Math.sin(yaw), Math.cos(yaw)));

// eye : { x, y, z, yaw } du joueur ; glass : { x0, x1, y0, y1, z }, la salle étant du côté z < glass.z. Renvoie le point à regarder, ou
// null : trop loin, tourné ailleurs, ou à côté de la glace (l'œil ne s'y reflète pas).
export function mirrorGaze(eye, glass) {
  if (!eye || !glass) return null;
  const away = glass.z - eye.z;
  if (!(away > 0 && away <= SELF_GAZE.near) || turned(eye.yaw ?? 0) > SELF_GAZE.facing) return null;
  if (!within(eye.x, glass.x0, glass.x1) || !within(eye.y, glass.y0, glass.y1)) return null;
  return { x: eye.x, y: eye.y, z: glass.z + away };
}

// Le regard tombe-t-il sur la glace, d'aussi loin que ce soit ? look : { eye, dir }, ou null.
export function seesGlass(look, glass) {
  if (!look || !glass || !(look.dir.z > 0)) return false;
  const k = (glass.z - look.eye.z) / look.dir.z;
  return k > 0 && within(look.eye.x + look.dir.x * k, glass.x0, glass.x1) && within(look.eye.y + look.dir.y * k, glass.y0, glass.y1);
}
