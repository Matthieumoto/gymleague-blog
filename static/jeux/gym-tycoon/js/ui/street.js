// Rue vue par la vitrine : une petite rue de ville française en vraie 3D (assets/rue/, faite par tools/blender/rue.py), éclairée par une
// lumière précalculée que l'heure pèse, de 17 h à 20 h. La parallaxe est donc juste où que le joueur se tienne.
// Repère : origine au pied de la vitrine, au niveau du sol de la salle ; +z vers la rue, +y vers le haut. Aucune lampe de la scène
// n'éclaire la rue, aucune ombre n'est calculée. Les platanes sont dessinés par le jeu (street-trees.js). 10 appels de dessin au plus, et 3 par passant proche (street-people.js). La vitre elle-même : street-glass.js.
import * as THREE from 'three';
import { ASSETS_BASE, qualityOf } from './pbr.js';
import { GLSL } from './street-shader.js';
import { HOURS, streetLight } from './street-time.js';
import { LEVELS, loadPictures, loadShapes, makeTextures, streetBytes } from './street-load.js';
import { createCar, createWalkers } from './street-life.js';
import { createStreetPeople } from './street-people.js';
import { createTrees } from './street-trees.js';
import { createRoomView } from './street-glass.js';

export { HOURS, roomDaylight } from './street-time.js';
export const STREET_URL = `${ASSETS_BASE}rue/`;
const ROAD = -0.115;                 // m : hauteur de la voie sous les roues
const PAVEMENT = -0.02;
const GUARD = 0.55;                  // part des noirs rendue à la nuit sous la tonalité Neutral (voir street-shader.js)
const LIFE = Object.freeze({ bas: 3, moyen: 6, haut: 7 });      // passants
const vec = (v = [0, 0, 0]) => ({ value: new THREE.Vector3(...v) }); const num = (v = 0) => ({ value: v }); const set = (u, v) => u.value.set(v[0], v[1], v[2]);

// Dôme du ciel, vu de l'intérieur, du zénith à un peu sous l'horizon.
function skyDome() { const g = new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.56); g.scale(-1, 1, 1); return g; }

// Renvoie { mesh, ready, memory, setHour, setDay, setQuality, update, dispose, … }. Poser mesh au pied de la vitrine, au milieu.
// day : clarté générale (1 = juste) ; hour : heure décimale ; url : dossier des fichiers ; calm() : animations réduites, plus de vent dans les arbres.
export function createStreet(renderer, { url = STREET_URL, hour = HOURS.min, day = 1, quality = 'moyen', calm = () => false, onError = () => {} } = {}) {
  const group = new THREE.Group(); group.name = 'rue'; let q = qualityOf(quality).id; let light = streetLight(hour); let pictures = null; let textures = null; let dead = false; let time = 0; let still = false; let empty = false;
  const blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); blank.needsUpdate = true;
  const shared = {
    uSky: vec(), uSun: vec(), uLamps: vec(), uShops: vec(), uZenith: vec(), uHorizon: vec(), uHaze: vec(), uGain: vec([day, day, day]), uDensity: num(), uLit: num(), uGlow: num(), uEye: vec(), uTime: num(), uWind: num(1), uUv: num(1), uFull: { value: new THREE.Vector4(1, 1, 1, 1) },
    uLayers: { value: null }, uLight: { value: blank }, uCut: { value: blank }, uSkies: { value: blank }, uDusk: num(), uSkyGain: vec([1, 1, 1]), uFar: num(1.6), uBeam: num(),
    uRoom: { value: null }, uRoomMin: vec([-3, 0, -5]), uRoomMax: vec([3, 3, 0]), uRoomEye: vec([0, 1.5, -2.5]), uMirror: num(), uReflect: num(1), uGuard: num(1), uFilm: num(0), uOpen: vec(),
  };
  const room = createRoomView(renderer, shared, [group]); room.setQuality(q);
  const make = (name, vertexShader, fragmentShader, own = {}, options = {}) => new THREE.ShaderMaterial({ name, vertexShader, fragmentShader, uniforms: { ...shared, uTurn: { value: new THREE.Matrix3() }, uPlace: { value: new THREE.Matrix4() }, uPaint: vec([1, 1, 1]), uWheel: num(), ...own }, fog: false, lights: false, ...options });
  const solid = make('rue', GLSL.VERTEX, GLSL.FRAGMENT);
  // Feuillage et ferronneries : l'opacité sert seulement à choisir les échantillons couverts. Elle n'est pas écrite dans l'image, sinon
  // le fond blanc de la page éclaircirait le bord de chaque feuille.
  const cut = { vertex: GLSL.VERTEX, fragment: GLSL.FRAGMENT, options: { defines: { CUT: '' }, side: THREE.DoubleSide, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } };
  const leaves = make('rue-decoupes', cut.vertex, cut.fragment, {}, cut.options); let trees = null;
  const painted = make('rue-voiture', GLSL.VERTEX, GLSL.FRAGMENT, {}, { defines: { PAINTED: '' } }); const walker = make('rue-passants', GLSL.VERTEX, GLSL.FRAGMENT, {}, { defines: { WALKER: '' } });
  const heaven = make('rue-ciel', GLSL.SKY_VERTEX, GLSL.SKY_FRAGMENT, {}, { depthWrite: false });
  const glow = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const halo = make('rue-halos', GLSL.HALO_VERTEX, GLSL.HALO_FRAGMENT, { uScale: num(700) }, { ...glow, blendDst: THREE.OneFactor }); const trail = make('rue-voiture-sol', GLSL.TRAIL_VERTEX, GLSL.TRAIL_FRAGMENT, {}, glow);
  const materials = [solid, leaves, painted, walker, heaven, halo, trail]; const inverse = new THREE.Matrix4(); const eye = new THREE.Vector3();

  // Avant chaque dessin (vue du joueur ou reflet d'un miroir) : place de l'œil dans la rue, et place de l'objet s'il bouge.
  function track(o) {
    o.onBeforeRender = (r, scene, camera) => {
      const u = o.material.uniforms; inverse.copy(group.matrixWorld).invert(); shared.uEye.value.copy(eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse)); u.uPlace.value.multiplyMatrices(inverse, o.matrixWorld); u.uTurn.value.setFromMatrix4(u.uPlace.value);
      if (o.material === halo) u.uScale.value = (r.getRenderTarget()?.height ?? r.domElement.height) * camera.projectionMatrix.elements[5] * 0.5;
      shared.uGuard.value = r.toneMapping === THREE.NeutralToneMapping ? GUARD : 0; o.material.uniformsNeedUpdate = true;
    };
    o.castShadow = false; o.receiveShadow = false; return o;
  }
  const dome = track(new THREE.Mesh(skyDome(), heaven)); dome.frustumCulled = false; dome.renderOrder = 1; group.add(dome);
  let held = false; const car = createCar(); const vehicle = new THREE.Group(); vehicle.visible = false; group.add(vehicle); let walkers = null; let crowd = null; let close = null; let lamps = [];

  function paint() {
    const l = light; for (const [u, v] of [['uSky', l.sky], ['uSun', l.sun], ['uLamps', l.lamps], ['uShops', l.shops], ['uZenith', l.zenith], ['uHorizon', l.horizon], ['uHaze', l.haze], ['uSkyGain', l.skyGain]]) set(shared[u], v);
    shared.uDensity.value = l.density; shared.uLit.value = l.lit; shared.uGlow.value = l.glow; shared.uDusk.value = l.dusk; shared.uReflect.value = l.mirror; if (shared.uMirror.value > 0) shared.uMirror.value = l.mirror; shared.uBeam.value = Math.min(1, l.glow * 1.2); halo.visible = l.glow > 0.01; for (const o of group.children) if (o.material === halo) o.visible = halo.visible && q !== 'bas';
  }
  function dress() {
    const old = textures; textures = makeTextures(renderer, pictures, q); shared.uLayers.value = textures.layers; shared.uLight.value = textures.light; shared.uCut.value = textures.cut; shared.uSkies.value = textures.skies;
    if (old) for (const t of Object.values(old)) t.dispose();
  }
  // Passants : une silhouette articulée par le programme de rendu, un seul appel de dessin.
  function people(geometry) {
    if (crowd) { group.remove(crowd); crowd.dispose(); } walkers = createWalkers(LIFE[q]); const n = walkers.people.length; crowd = track(new THREE.InstancedMesh(geometry, walker, n)); crowd.name = 'passants'; crowd.frustumCulled = false; crowd.visible = !empty;
    const fill = (name, size, value) => geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(walkers.people.flatMap(value)), size)); fill('pace', 4, (p) => [p.pace, p.phase, p.bag, p.tone]); fill('top', 3, (p) => p.top); fill('low', 3, (p) => p.low); group.add(crowd); stroll();
  }
  const pose = new THREE.Object3D();
  function stroll(dt = 0) { if (!crowd || empty) return; if (q === 'bas') close?.rest(); walkers.people.forEach((p, i) => { const a = walkers.place(p, time); const real = q !== 'bas' && close?.lend(i, a, dt); pose.position.set(a.x, PAVEMENT, a.z); pose.rotation.y = a.turn; pose.scale.setScalar(real ? 0 : a.size); pose.updateMatrix(); crowd.setMatrixAt(i, pose.matrix); }); crowd.instanceMatrix.needsUpdate = true; }
  function drive(p) { vehicle.visible = Boolean(p); if (!p) return; vehicle.position.set(p.x, ROAD, p.z); vehicle.rotation.y = p.turn; set(painted.uniforms.uPaint, p.paint); painted.uniforms.uWheel.value = p.wheel; }

  function assemble({ head, geometries }) {
    lamps = head.lampes; shared.uFull.value.set(...head.plein); shared.uUv.value = 1 / head.uvParCarreau; const add = (name, material, parent = group) => { const o = track(new THREE.Mesh(geometries[name], material)); o.name = `rue-${name}`; parent.add(o); return o; };
    add('fixe', solid); add('decoupes', leaves); const body = add('voiture', painted, vehicle); body.frustumCulled = true;
    const floor = new THREE.PlaneGeometry(22, 9); floor.rotateX(-Math.PI / 2); floor.translate(-4, 0.02, 0); const ground = track(new THREE.Mesh(floor, trail)); ground.renderOrder = 2; vehicle.add(ground);
    const points = new THREE.BufferGeometry(); points.setAttribute('position', new THREE.Float32BufferAttribute(head.lampes.flat(), 3)); const lights = track(new THREE.Points(points, halo)); lights.renderOrder = 2; group.add(lights); people(geometries.passant);
    trees = createTrees({ make, track, cut, lamps, quality: q, anisotropy: Math.min(8, renderer.capabilities?.getMaxAnisotropy?.() ?? 1) }); if (trees) { group.add(...trees.meshes); materials.push(...trees.materials); }
  }
  paint();
  const ready = Promise.all([loadShapes(url), loadPictures(url)]).then(([shapes, images]) => { if (dead) return; pictures = images; dress(); assemble(shapes); paint(); }).catch((error) => { onError(`Rue illisible : ${url}`, error); });

  return {
    mesh: group, ready,
    // Octets en mémoire vidéo des textures (calcul).
    get memory() { return (textures ? streetBytes(q) : 0) + (trees?.memory ?? 0) + room.memory; },
    get hour() { return light.hour; }, get light() { return light; },
    // Heure décimale, de 17 à 20 ; à appeler aussi souvent que l'horloge du jeu avance.
    setHour(h) { const next = streetLight(h); if (next.hour === light.hour) return; light = next; paint(); },
    // Reflet de la salle dans la vitre : { scene, box (murs, Box3 du monde), eye (Vector3 du monde), prepare (facultatif, voir street-glass.js) }.
    // À redemander quand la salle change.
    setRoom({ scene, box, eye, prepare }) { group.updateWorldMatrix(true, false); room.setRoom({ scene, box, eye, prepare, origin: new THREE.Vector3().setFromMatrixPosition(group.matrixWorld) }); },
    renewReflection() { room.renew(); },
    // Passants proches en vrais corps : people = bibliothèque de people-model.js (people3d.people). À appeler une fois la partie ouverte ;
    // rend une promesse. Sans cet appel, ou en qualité basse, les silhouettes simples restent seules. compile() : prépare leurs programmes
    // avant qu'ils ne se montrent.
    setPeople(people, compile = null) { close?.dispose(); const next = createStreetPeople({ people, shared, track, group, ground: PAVEMENT }); close = next; return next.ready.then(() => compile?.()).then(() => next.start()); },
    get closeWalkers() { return close?.count ?? 0; },
    // Bandes de vigilance dépolies sur la vitre, de 0 (aucune) à 1.
    setFilm(k) { shared.uFilm.value = k; },
    // Porte vitrée ouverte : milieu (m, repère de la rue), demi-largeur ouverte et hauteur ; à cet endroit la vitre ne reflète plus rien.
    setOpening(middle, half, top) { shared.uOpen.value.set(middle, half, top); },
    // Clarté générale et teinte : setDay(1) = juste ; setDay(0.5) assombrit toute la rue.
    setDay(k, color = 0xffffff) { const c = new THREE.Color(color); set(shared.uGain, [c.r * k, c.g * k, c.b * k]); },
    setQuality(id) { const next = qualityOf(id).id; if (next === q || !LEVELS[next]) return; q = next; room.setQuality(q); if (!pictures) return; dress(); trees?.setQuality(q); if (crowd) people(crowd.geometry); paint(); },
    // Avance la rue de dt secondes : feuillage, passants, voiture.
    update(dt) { room.update(); if (still) return; time += dt; shared.uTime.value = time; shared.uWind.value = calm() ? 0 : 1; if (empty) return; stroll(dt); drive(car.update(dt, { held })); },
    // Une livraison s'arrête devant la porte (street-van.js) : clear, aucune voiture ne passe ; hold(on), aucune ne part tant qu'elle est là.
    traffic: { get clear() { return !vehicle.visible; }, hold(on) { held = Boolean(on); } },
    // Rue vide : ni passants, ni voiture (la première nuit et l'intro).
    setEmpty(on) { empty = Boolean(on); if (crowd) crowd.visible = !empty; if (empty) { close?.rest(); vehicle.visible = false; } },
    // Pour ce qui se pose dans la rue avec sa lumière : les immeubles de notre côté, les deux garçons, la fenêtre de Marc (ui/intro/, story-props.js), la camionnette (street-van.js).
    parts: { group, track, make, solid, leaves, trail, shared, ground: PAVEMENT, road: ROAD, get lamps() { return lamps; } },
    // Fige ou relance la vie de la rue (écran de pause, réglage « animations réduites »).
    setStill(on) { still = Boolean(on); },
    // Fait passer la voiture tout de suite, à `meters` mètres du départ (captures, tests).
    sendCar(meters = 0) { car.start(meters); drive(car.update(0)); },
    dispose() { dead = true; room.dispose(); trees?.dispose(); close?.dispose(); crowd?.dispose(); group.traverse((o) => { o.geometry?.dispose(); }); for (const m of materials) m.dispose(); if (textures) for (const t of Object.values(textures)) t.dispose(); blank.dispose(); },
  };
}
