// Passants proches de la rue : les corps légers des clients (people-model.js), qui marchent sur le trottoir d'en face, éclairés comme la
// rue et vus à travers la vitre. Les silhouettes simples de street.js restent pour le fond : un corps n'est prêté qu'à qui passe devant.
// Fichiers : ceux de trois clients, chargés après l'ouverture de la partie et partagés avec la salle.
import * as THREE from 'three';
import { GLSL } from './street-shader.js';
import { RECOLOR } from './people-material.js';
import { lookOf } from './people-look.js';

// Le premier a le corps de Marc, déjà chargé pour son visage au téléphone et jamais vu dans la salle : deux corps de plus seulement.
export const CAST = Object.freeze([Object.freeze({ id: 'passant-3', model: 'homme-mur' }), Object.freeze({ id: 'passant-8', model: 'femme-mure' }), Object.freeze({ id: 'passant-5', model: 'homme-capuche' })]);
const NEAR = Object.freeze({ x: 19, z: 14, slack: 2 });      // m : partie du trajet vue de près, et marge pour ne pas changer deux fois
const AWAY = 99;                     // m : distance donnée au personnage, qui choisit alors sa version légère
const CUT = 0.34;                    // seuil de découpe des mèches
const SPOT = Object.freeze({ wide: 0.95, dark: 0.42 });       // tache sombre sous les pieds

const VERTEX = `
  #include <common>
  #include <skinning_pars_vertex>
  uniform mat3 uTurn; uniform mat4 uPlace; varying vec2 vUv2; varying vec3 vAt; varying vec3 vNormal; varying float vHigh;
  void main() {
    vUv2 = uv; vHigh = position.y; vec3 objectNormal = normal; vec3 transformed = position;
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <skinning_vertex>
    vAt = ( uPlace * vec4( transformed, 1.0 ) ).xyz; vNormal = uTurn * objectNormal; gl_Position = projectionMatrix * modelViewMatrix * vec4( transformed, 1.0 );
  }`;
// Même lumière que les objets mobiles de la rue (tools/blender/rue.py, lumiere_mobile) : le ciel d'en haut, un peu de tout le reste.
const FRAGMENT = `
  uniform sampler2D map; uniform sampler2D orm; varying vec2 vUv2; varying vec3 vAt; varying vec3 vNormal; varying float vHigh; uniform vec3 teintCheveux;
  ${GLSL.COMMON}
  ${RECOLOR}
  void main() {
    vec4 seen = texture2D( map, vUv2 ); vec3 n = normalize( vNormal ); vec3 v = normalize( uEye - vAt ); if ( dot( n, v ) < 0.0 ) n = -n; vec3 tint = seen.rgb;
    #ifdef HAIR
      if ( seen.a < ${CUT.toFixed(2)} ) discard; tint *= teintCheveux;
    #else
      vec3 zones = texture2D( orm, vUv2 ).rgb; tint = reteindre( reteindre( tint, teinteHaut, clartes.x, zones.r ), teinteBas, clartes.y, zones.b );
    #endif
    float low = clamp( vHigh / 0.5, 0.35, 1.0 ); vec3 light = uSky * ( 0.36 + 0.30 * n.y ) * low + uSun * 0.05 + uLamps * ( 0.13 + 0.15 * max( n.y, 0.0 ) ) + uShops * 0.10; float rim = pow( 1.0 - clamp( dot( n, v ), 0.0, 1.0 ), 4.0 );
    gl_FragColor = vec4( guard( glass( haze( tint * light + ( 0.012 + 0.05 * rim ) * light, vAt ) * uGain, vAt ) ), 1.0 );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <dithering_fragment>
  }`;
const SPOT_VERTEX = 'varying vec2 vSpot; void main() { vSpot = position.xz * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';
const SPOT_FRAGMENT = 'varying vec2 vSpot; void main() { float r = 1.0 - min( 1.0, length( vSpot ) ); gl_FragColor = vec4( 0.0, 0.0, 0.0, DARK * r * r * ( 3.0 - 2.0 * r ) ); }';

// people : bibliothèque de people-model.js ; shared : grandeurs de la rue ; track : prépare un objet au dessin (street.js) ; ground : hauteur du trottoir.
export function createStreetPeople({ people, shared, track, group, ground }) {
  const pool = []; let dead = false; let out = false; const plane = new THREE.PlaneGeometry(1, 1); plane.rotateX(-Math.PI / 2); const dark = new THREE.ShaderMaterial({ name: 'rue-gens-sol', vertexShader: SPOT_VERTEX, fragmentShader: SPOT_FRAGMENT.replace('DARK', SPOT.dark.toFixed(2)), transparent: true, depthWrite: false });
  const make = (own, defines) => new THREE.ShaderMaterial({ name: defines ? 'rue-gens-cheveux' : 'rue-gens', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { ...shared, uTurn: { value: new THREE.Matrix3() }, uPlace: { value: new THREE.Matrix4() }, ...own }, defines: defines ?? {}, side: THREE.DoubleSide, fog: false, lights: false });

  async function add({ id, model }) {
    const look = lookOf(id, { model }); const person = await people.create(model, { haut: look.haut, bas: look.bas, cheveux: look.cheveux }); if (dead) { person.dispose(); return; }
    const { map, roughnessMap, userData } = person.parts['corps-leger'].material; const own = { map: { value: map }, orm: { value: roughnessMap }, ...userData.uniforms }; const materials = [make(own)]; person.parts['corps-leger'].material = materials[0];
    if (person.parts.cheveux) { materials.push(make({ ...own, map: { value: person.parts.cheveux.material.map } }, { HAIR: '' })); person.parts.cheveux.material = materials[1]; }
    for (const o of Object.values(person.parts)) { track(o); o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.35); o.boundingBox = null; } const spot = new THREE.Mesh(plane, dark); spot.scale.setScalar(SPOT.wide); spot.position.y = 0.012; spot.renderOrder = 2; person.group.add(spot);
    person.play('marche', { fade: 0, at: pool.length * 0.37 }); person.group.visible = false; group.add(person.group); pool.push({ person, materials, owner: null });
  }
  const ready = Promise.all(CAST.map((c) => add(c).catch(() => undefined))).then(() => undefined);
  const inFront = (p, slack) => Math.abs(p.x) < NEAR.x + slack && p.z < NEAR.z + slack;

  return {
    ready,
    // Ils sortent : à appeler quand leurs programmes de rendu sont prêts, sinon l'image s'arrête à leur premier passage.
    start() { out = true; },
    // walker : numéro du passant ; at : { x, z, dx, dz, size, speed }. Vrai si un corps lui est prêté : sa silhouette simple est alors à cacher.
    lend(walker, at, dt) {
      const slot = out && pool.length ? pool[walker % pool.length] : null; if (!slot || (slot.owner !== null && slot.owner !== walker)) return false; const near = inFront(at, slot.owner === walker ? NEAR.slack : 0); slot.owner = near ? walker : null; slot.person.group.visible = near; if (!near) return false;
      const { person } = slot; const { group: g } = person; g.position.set(at.x, ground, at.z); g.rotation.y = Math.atan2(-at.dx, -at.dz); g.scale.setScalar(at.size); person.play('marche', { speed: person.moves.pace('marche', person.sex, at.speed, at.size) }); person.update(dt, AWAY); g.updateMatrixWorld(true);
      return true;
    },
    // Range tous les corps (qualité basse).
    rest() { for (const s of pool) { s.owner = null; s.person.group.visible = false; } },
    get count() { return pool.filter((s) => s.owner !== null).length; },
    dispose() { dead = true; for (const { person, materials } of pool.splice(0)) { person.group.removeFromParent(); person.dispose(); for (const m of materials) m.dispose(); } plane.dispose(); dark.dispose(); },
  };
}
