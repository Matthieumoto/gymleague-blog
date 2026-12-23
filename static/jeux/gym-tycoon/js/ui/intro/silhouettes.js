// Les deux garçons de l'intro. De vrais corps habillés, éclairés par les lampadaires (night-light.js) : ceux des passants de la rue, déjà
// prévus dans le poids du jeu, donc aucun fichier de plus. On ne voit jamais un visage : de près, le cadre s'arrête sous le menton (fp/intro.js,
// viewOf) ; de loin, la tête est au fond d'une capuche, sous une visière. Peau, cheveux et mains n'ont pas de couleur : l'ombre, et des gants.
// Leurs mains restent dans les poches, sauf pendant la poussée. Une ombre longue part de leurs pieds.
import * as THREE from 'three';
import { RECOLOR } from '../people-material.js';
import { aimLimbs } from './limbs.js';
import { hatOf } from './hats.js';
import { FINISH_GLSL, NIGHT_GLSL, lampUniform } from './night-light.js';

// body : dossier de assets/people/ ; look : people-model.js ; hat : hats.js ; nod : tête baissée (rad) ; shoes : teinte des chaussures ; gloves : gants de laine.
export const CAST = Object.freeze([
  Object.freeze({ body: 'homme-capuche', look: Object.freeze({ haut: 0x4a5049, bas: 0x2c2e34, taille: 1.03, carrure: 0.7 }), hat: 'under-hood', nod: 0.1, shoes: Object.freeze([0.9, 0.9, 0.95]), gloves: 0x59616e }),
  Object.freeze({ body: 'homme-capuche', look: Object.freeze({ haut: 0x64676c, bas: 0x4b5362, taille: 0.95, carrure: -0.45 }), hat: null, nod: 0.3, shoes: Object.freeze([2.6, 2.55, 2.4]), gloves: 0x434a5a }),
]);
const BODIES = Object.freeze([...new Set(CAST.map((c) => c.body))]);
const LIFT = 0.012;                  // m : l'ombre est posée juste au-dessus du trottoir
const WALKING = 0.15; const NEVER_FAR = 0;      // m par seconde ; distance donnée au corps : toujours sa version détaillée
const FADE = 0.35;

// centroid : au bord d'un triangle, un pixel à moitié couvert lirait l'image et la normale en dehors de lui ; une ligne de points clairs bordait les capuches.
const VERTEX = `
  #include <common>
  #include <morphtarget_pars_vertex>
  #include <skinning_pars_vertex>
  uniform mat3 uTurn; uniform mat4 uPlace; centroid varying vec2 vUv2; centroid varying vec3 vAt; centroid varying vec3 vNormal; centroid varying float vHigh;
  void main() { vUv2 = uv; vHigh = position.y; vec3 objectNormal = normal; vec3 transformed = position;
    #include <morphnormal_vertex>
    #include <morphtarget_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <skinning_vertex>
    vAt = ( uPlace * vec4( transformed, 1.0 ) ).xyz; vNormal = uTurn * objectNormal; gl_Position = projectionMatrix * modelViewMatrix * vec4( transformed, 1.0 ); }`;
// orm.webp : rouge = tissu du haut, bleu = tissu du bas, vert = rugosité. La tête occupe la moitié gauche de l'image (people-material.js).
const FRAGMENT = `
  uniform sampler2D map; uniform sampler2D orm; uniform sampler2D relief2; uniform vec3 uShoes; uniform vec3 uGloves; centroid varying vec2 vUv2; centroid varying vec3 vAt; centroid varying vec3 vNormal; centroid varying float vHigh;
  ${NIGHT_GLSL}
  ${RECOLOR}
  void main() {
    vec3 zones = texture2D( orm, vUv2 ).rgb; float cloth = clamp( max( zones.r, zones.b ), 0.0, 1.0 ); float head = step( vUv2.x, 0.5 ); float skin = ( 1.0 - cloth ) * max( head, 1.0 - smoothstep( 0.60, 0.68, zones.g ) );
    vec3 v = normalize( uEye - vAt ); vec3 n = normalize( vNormal ); if ( dot( n, v ) < 0.0 ) n = -n; vec2 bump = texture2D( relief2, vUv2 ).rg * 2.0 - 1.0; n = relief( n, vAt, vUv2, bump * mix( 1.5, 0.25, skin ) );
    vec3 tint = texture2D( map, vUv2 ).rgb; float shoe = ( 1.0 - cloth ) * ( 1.0 - skin ); tint = mix( tint, dot( tint, vec3( 0.3, 0.55, 0.15 ) ) * uShoes, shoe ); tint = reteindre( reteindre( tint, teinteHaut, clartes.x, zones.r ), teinteBas, clartes.y, zones.b );
    // Mains gantées de laine ; visage au fond de l'ombre, d'une seule teinte froide. Sous une lumière orange, un gris sombre se lirait comme une
    // peau : la lumière qui l'atteint est donc ramenée au gris.
    float wool = 0.72 + 0.28 * sin( vUv2.x * 1500.0 ) * sin( vUv2.y * 1500.0 ); tint = mix( tint, mix( uGloves * wool, vec3( 0.035, 0.0375, 0.043 ) * mix( 1.5, 0.45, smoothstep( 1.57, 1.70, vHigh ) ), head ), skin );
    // À contre-jour, la tête entière est dans l'ombre : le devant de la capuche et ce qu'elle cache reçoivent peu de lumière. Pas de liseré sur la
    // capuche : son ourlet, vu par la tranche, s'allumait en pointillés autour du visage.
    float shade = smoothstep( 1.34, 1.60, vHigh ); vec3 light = night( n, v, vAt, 0.75 * cloth * mix( 1.0, 0.2, shade ), mix( 1.0, mix( 0.26, 0.24, skin ), shade ) ); light = mix( light, vec3( dot( light, vec3( 0.2126, 0.7152, 0.0722 ) ) ), skin * head );
    gl_FragColor = vec4( guard( glass( haze( tint * light, vAt ) * uGain, vAt ) ), 1.0 );${FINISH_GLSL}
  }`;
// Ombre : chaque sommet glisse au sol le long du rayon du lampadaire. Profondeur du sol imposée : chaque pixel n'est assombri qu'une fois.
const SHADE_VERTEX = `
  #include <common>
  #include <morphtarget_pars_vertex>
  #include <skinning_pars_vertex>
  uniform mat4 uPlace; uniform vec3 uFrom; uniform float uGround; uniform mat4 uBack; uniform vec3 uFoot; varying float vFar;
  void main() { vec3 transformed = position;
    #include <morphtarget_vertex>
    #include <skinbase_vertex>
    #include <skinning_vertex>
    vec3 p = ( uPlace * vec4( transformed, 1.0 ) ).xyz; float k = ( uFrom.y - uGround ) / max( uFrom.y - p.y, 0.4 ); vec3 q = uFrom + ( p - uFrom ) * k; q.y = uGround; vFar = distance( q.xz, uFoot.xz );
    gl_Position = projectionMatrix * viewMatrix * uBack * vec4( q, 1.0 ); }`;
const SHADE_FRAGMENT = `
  uniform vec3 uFlat; uniform vec2 uSize; uniform vec3 uTint; uniform float uDeep; varying float vFar;
  void main() { vec2 ndc = gl_FragCoord.xy / uSize * 2.0 - 1.0; gl_FragDepth = clamp( 0.5 + 0.5 * ( uFlat.x * ndc.x + uFlat.y * ndc.y + uFlat.z ), 0.0, 1.0 ); gl_FragColor = vec4( uTint, uDeep * exp( -vFar * 0.16 ) ); }`;

// people : bibliothèque des corps (stage.people3d.people) ; parts : street.js. À attendre avant stage.compile. Renvoie { group, update, dispose }.
export async function createSilhouettes(people, parts) {
  await Promise.all([people.loadMoves(), ...BODIES.map((id) => people.load(id))]);
  const { group: street, track, shared, ground, lamps } = parts; const group = new THREE.Group(); group.name = 'silhouettes'; group.visible = false; street.add(group); const mine = []; const size = new THREE.Vector2(); const posts = lamps.slice(0, 3).map((l) => new THREE.Vector3(...l));
  const make = (o) => { const m = new THREE.ShaderMaterial({ fog: false, lights: false, ...o }); mine.push(m); return m; };
  const two = []; for (const c of CAST) two.push(await dress(c));

  async function dress({ body, look, hat, nod, shoes, gloves }) {
    const person = await people.create(body, look); const { corps } = person.parts; const { map, normalMap, roughnessMap, userData } = corps.material; const own = { ...shared, uTurn: { value: new THREE.Matrix3() }, uPlace: { value: new THREE.Matrix4() }, uLampsAt: lampUniform(lamps) };
    const cloth = make({ name: 'silhouette', vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide, uniforms: { ...own, uShoes: { value: new THREE.Vector3(...shoes) }, uGloves: { value: new THREE.Vector3(...new THREE.Color(gloves).toArray()) }, map: { value: map }, orm: { value: roughnessMap }, relief2: { value: normalMap }, ...userData.uniforms } });
    for (const o of Object.values(person.parts)) { o.material = cloth; o.frustumCulled = false; track(o); o.castShadow = true; } person.group.visible = true; group.add(person.group); person.group.updateMatrixWorld(true);
    const worn = hat ? hatOf(hat, { parts, lamps }) : null; if (worn) { person.group.add(worn.mesh); worn.mesh.updateMatrixWorld(true); person.bones.Head.attach(worn.mesh); mine.push(worn); }
    const limbs = aimLimbs(person, { nod }); person.play('attente', { fade: 0 }); const shade = shadeOf(person.parts['corps-leger']); return { person, limbs, shade, move: '' };
  }
  // Un second dessin du corps léger, aplati au sol. Le lampadaire est celui dont la lumière tombe le plus près.
  function shadeOf(source) {
    const material = make({ name: 'silhouette-ombre', vertexShader: SHADE_VERTEX, fragmentShader: SHADE_FRAGMENT, transparent: true, depthWrite: true, depthFunc: THREE.LessDepth, uniforms: { uPlace: { value: new THREE.Matrix4() }, uBack: { value: new THREE.Matrix4() }, uFrom: { value: posts[0].clone() }, uGround: { value: ground + LIFT }, uFoot: { value: new THREE.Vector3() }, uFlat: { value: new THREE.Vector3() }, uSize: { value: size }, uTint: { value: new THREE.Vector3(0.004, 0.005, 0.009) }, uDeep: { value: 0.76 } } });
    const mesh = new THREE.SkinnedMesh(source.geometry, material); mesh.name = 'silhouette-ombre'; mesh.bind(source.skeleton, source.bindMatrix); mesh.frustumCulled = false; mesh.renderOrder = 2; source.parent.add(mesh); if (source.morphTargetInfluences) mesh.morphTargetInfluences = source.morphTargetInfluences; const [inverse, vp, plane] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Vector4()]; const u = material.uniforms;
    mesh.onBeforeRender = (r, scene, camera) => {
      inverse.copy(street.matrixWorld).invert(); u.uPlace.value.multiplyMatrices(inverse, mesh.matrixWorld); u.uBack.value.copy(street.matrixWorld); u.uFoot.value.setFromMatrixPosition(u.uPlace.value); const near = posts.reduce((a, b) => (a.distanceToSquared(u.uFoot.value) <= b.distanceToSquared(u.uFoot.value) ? a : b)); u.uFrom.value.copy(near); u.uDeep.value = 0.76 * Math.exp(-0.05 * Math.max(0, near.distanceTo(u.uFoot.value) - 7));
      vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(street.matrixWorld).invert().transpose(); plane.set(0, 1, 0, -(ground + LIFT)).applyMatrix4(vp); u.uFlat.value.set(-plane.x / plane.z, -plane.y / plane.z, -plane.w / plane.z); const t = r.getRenderTarget(); if (t) size.set(t.width, t.height); else r.getDrawingBufferSize(size); material.uniformsNeedUpdate = true;
    };
    return mesh;
  }
  return {
    group, people: two.map((s) => s.person),
    // scene : fp/intro.js sceneAt() ; dt : s depuis la dernière image.
    update({ two: places, push, foot }, dt) {
      two.forEach((s, i) => {
        const p = places[i]; const { person } = s; const move = p.speed > WALKING ? 'marche' : i ? 'attente2' : 'attente'; person.group.position.set(p.x - 6, ground, -p.z); person.group.rotation.y = -p.yaw; s.limbs.release();
        person.play(move, { fade: s.move ? FADE : 0, speed: move === 'marche' ? person.moves.pace('marche', person.sex, p.speed, CAST[i].look.taille) : 1 }); s.move = move; person.update(dt, NEVER_FAR); person.group.updateMatrixWorld(true); s.limbs.apply(i === 0 ? { push, foot } : {}); person.group.updateMatrixWorld(true);
      });
    },
    dispose() { for (const s of two) { s.shade.removeFromParent(); s.person.dispose(); } for (const m of mine) m.dispose(); group.removeFromParent(); },
  };
}
