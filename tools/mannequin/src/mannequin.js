// Lecteur 3D des fiches d'exercices. Chargé à la demande par assets/exercices.js.
import {
  AmbientLight, CircleGeometry, Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, PCFShadowMap,
  PerspectiveCamera, Scene, ShadowMaterial, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { DUREE, EXERCICES, avancement } from './exercices.js';
import { Solveur } from './solveur.js';

const COULEURS = { 0: 0xc9cbd1, 1: 0xffb482, 2: 0xf4560a };
const NEUTRE = 0xb7bac2;
const NOYAU = 0x8d9099;
const DPR_MAX = 2;

export async function creer(canvas, slug, { corps, fixe = false }) {
  const ex = EXERCICES[slug];
  if (!ex) throw new Error(`Exercice inconnu : ${slug}`);
  const rendu = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: fixe });
  let gltf;
  try {
    gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(corps);
  } catch (erreur) {
    rendu.dispose();
    throw erreur;
  }
  rendu.outputColorSpace = SRGBColorSpace;
  rendu.shadowMap.enabled = true;
  rendu.shadowMap.type = PCFShadowMap;
  const scene = new Scene();

  const os = {};
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (o.isBone) os[o.name] = o;
    if (!o.isMesh) return;
    const nom = o.material.name;
    const niveau = ex.muscles[nom] ?? 0;
    o.material = new MeshStandardMaterial({ color: new Color({ neutre: NEUTRE, noyau: NOYAU }[nom] ?? COULEURS[niveau]), roughness: 0.62, metalness: 0 });
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false;
  });
  scene.add(gltf.scene);
  const solveur = new Solveur(os);
  const objets = ex.materiel();
  scene.add(...Object.values(objets));

  scene.add(new HemisphereLight(0xffffff, 0xb9bcc6, 1.7), new AmbientLight(0xffffff, 0.25));
  const cle = new DirectionalLight(0xffffff, 2.6);
  cle.position.set(1.8, 3.6, 2.4);
  cle.castShadow = true;
  cle.shadow.mapSize.set(1024, 1024);
  Object.assign(cle.shadow.camera, { left: -1.6, right: 1.6, top: 2.2, bottom: -1.6, near: 0.5, far: 9 });
  cle.shadow.normalBias = 0.012;
  const contre = new DirectionalLight(0xffffff, 1.3);
  contre.position.set(-2.4, 2.2, -2.6);
  scene.add(cle, contre);
  const sol = new Mesh(new CircleGeometry(2.4, 48), new ShadowMaterial({ opacity: 0.16 }));
  sol.rotation.x = -Math.PI / 2;
  sol.receiveShadow = true;
  scene.add(sol);

  const camera = new PerspectiveCamera(30, 1, 0.1, 30);
  const commandes = new OrbitControls(camera, canvas);
  commandes.enablePan = false;
  commandes.enableZoom = false;
  commandes.enableDamping = true;
  commandes.maxPolarAngle = 1.62;
  canvas.style.touchAction = 'pan-y';

  let t = 0;
  let vitesse = 1;
  let joue = !fixe;
  let visible = true;
  let boucle = 0;
  let aRedessiner = true;
  commandes.addEventListener('change', () => { aRedessiner = true; });
  let avant = 0;

  function vue(az = ex.camera.az, el = ex.camera.el) {
    const [a, e] = [(az * Math.PI) / 180, (el * Math.PI) / 180];
    const large = camera.aspect < 1 ? 1 / camera.aspect ** 0.55 : 1;
    const d = ex.camera.d * 1.08 * large;
    commandes.target.set(...ex.camera.cible);
    camera.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(d).add(commandes.target);
    commandes.update();
  }
  function pose(u) {
    solveur.debut();
    ex.pose(solveur, objets, u);
    solveur.fin();
  }
  function dessine() {
    commandes.update();
    rendu.render(scene, camera);
  }
  function taille() {
    const { clientWidth: l, clientHeight: h } = canvas;
    if (!l || !h) return;
    rendu.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_MAX));
    rendu.setSize(l, h, false);
    camera.aspect = l / h;
    camera.updateProjectionMatrix();
  }
  function image(ms) {
    boucle = requestAnimationFrame(image);
    const dt = Math.min(0.1, (ms - avant) / 1000);
    avant = ms;
    if (!visible) return;
    if (joue) {
      t = (t + dt * vitesse) % DUREE;
      pose(avancement(t));
      dessine();
      return;
    }
    // En pause : on ne redessine que si l'angle de vue change.
    commandes.update();
    if (!aRedessiner) return;
    aRedessiner = false;
    rendu.render(scene, camera);
  }

  taille();
  vue();
  pose(0);
  dessine();
  const observateurs = [];
  if (!fixe) {
    const r = new ResizeObserver(() => { taille(); dessine(); });
    r.observe(canvas);
    const i = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    i.observe(canvas);
    observateurs.push(r, i);
    boucle = requestAnimationFrame(image);
  }
  return {
    pose: (u) => { pose(u); dessine(); },
    vue: (az, el) => { vue(az, el); dessine(); },
    lecture: (etat) => { joue = etat; },
    vitesse: (v) => { vitesse = v; },
    solveur,
    fermer: () => {
      cancelAnimationFrame(boucle);
      observateurs.forEach((o) => o.disconnect());
      rendu.dispose();
    },
  };
}
export { EXERCICES, Vector3 };
