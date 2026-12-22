// Ombre de contact des personnes : une tache douce sous chaque pied, plus une large sous le corps. Elle s'efface quand le pied se
// lève. Un seul appel de dessin pour tout le monde. Sans elle, les gens semblent posés au-dessus du sol.
import * as THREE from 'three';

const PER_PERSON = 3;                // deux pieds, un corps
const LIFT = 0.004;                  // m au-dessus du sol, plus haut que l'ombre des machines
const FOOT = Object.freeze({ long: 0.42, wide: 0.24, dark: 0.62, fade: 0.22, ankle: 0.085, toe: 0.02 });
const BODY = Object.freeze({ size: 1.25, dark: 0.34, low: 0.75, high: 1.5 });
const VERTEX = 'attribute float force; varying vec2 vAt; varying float vForce; void main() { vAt = position.xz * 2.0; vForce = force; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4( position, 1.0 ); }';
const FRAGMENT = 'varying vec2 vAt; varying float vForce; void main() { float r = 1.0 - min( 1.0, length( vAt ) ); gl_FragColor = vec4( 0.0, 0.0, 0.0, vForce * r * r * ( 3.0 - 2.0 * r ) ); }';
const smooth = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

export function createPeopleShade(max = 48) {
  const geometry = new THREE.PlaneGeometry(1, 1); geometry.rotateX(-Math.PI / 2); const force = new THREE.InstancedBufferAttribute(new Float32Array(max * PER_PERSON), 1); force.setUsage(THREE.DynamicDrawUsage); geometry.setAttribute('force', force);
  const material = new THREE.ShaderMaterial({ name: 'ombre-gens', vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geometry, material, max * PER_PERSON); mesh.name = 'ombre-gens'; mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const pose = new THREE.Object3D(); const [a, b] = [new THREE.Vector3(), new THREE.Vector3()]; let n = 0;
  function put(x, y, z, turn, wide, long, dark) { if (dark < 0.02 || n >= max * PER_PERSON) return; pose.position.set(x, y + LIFT, z); pose.rotation.y = turn; pose.scale.set(wide, 1, long); pose.updateMatrix(); mesh.setMatrixAt(n, pose.matrix); force.setX(n, dark); n += 1; }
  return {
    mesh,
    begin() { n = 0; },
    // bones : os de la personne (positions de l'image précédente) ; floor : hauteur du sol sous elle, par exemple la bande du tapis.
    add(bones, floor = 0) {
      for (const side of ['L', 'R']) {
        const foot = bones[`${side}Foot`]; const toe = bones[`${side}Toe0`]; if (!foot || !toe) continue; a.setFromMatrixPosition(foot.matrixWorld); b.setFromMatrixPosition(toe.matrixWorld);
        const rise = Math.max(0, Math.min(a.y - FOOT.ankle, b.y - FOOT.toe) - floor); put((a.x + b.x) / 2, floor, (a.z + b.z) / 2, Math.atan2(b.x - a.x, b.z - a.z), FOOT.wide, FOOT.long, FOOT.dark * (1 - smooth(rise / FOOT.fade)));
      }
      a.setFromMatrixPosition(bones.Pelvis.matrixWorld); put(a.x, floor, a.z, 0, BODY.size, BODY.size, BODY.dark * (1 - smooth((a.y - floor - BODY.low) / (BODY.high - BODY.low))));
    },
    end() { mesh.count = n; mesh.instanceMatrix.needsUpdate = true; force.needsUpdate = true; },
    dispose() { geometry.dispose(); material.dispose(); mesh.dispose(); },
  };
}
