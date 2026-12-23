// Ombre du joueur : sa vraie silhouette, au sol et sur les murs, avec les mêmes os que son reflet. Le corps léger du héros ne se dessine que dans
// les cartes d'ombre des lampes : rien à l'écran, un seul appel de dessin par carte refaite. Il est un peu rentré, pour que le reflet du héros
// ne se fasse pas d'ombre à lui-même.
const INSET = Object.freeze({ sweat: 0.012, other: 0.02 });      // m vers l'intérieur ; ce corps léger porte le sweat, plus épais que les autres tenues
const UPRIGHT = Object.freeze({ low: 1.3, high: 2.15 });      // m : plus bas il est assis, plus haut c'est une caméra de l'intro ; ni l'un ni l'autre ne fait l'ombre d'un homme debout
const ARM = /^R(UpperArm|Forearm|Hand|Finger)/;

// Les triangles du bras droit passent à la fin : outil en main, le joueur voit déjà ce bras, qui ne doit pas recevoir l'ombre de son double.
export function armLast(index, skinIndex, skinWeight, names) {
  const isArm = names.map((n) => ARM.test(n)); const share = (v) => { let s = 0; for (let k = 0; k < 4; k += 1) if (isArm[skinIndex.getComponent(v, k)]) s += skinWeight.getComponent(v, k); return s; };
  const body = []; const arm = []; for (let i = 0; i < index.length; i += 3) { const t = [index[i], index[i + 1], index[i + 2]]; (t.every((v) => share(v) > 0.35) ? arm : body).push(...t); } return { index: [...body, ...arm], body: body.length };
}

// person : objet de people3d.createPerson pour le héros ; son corps arrive plus tard.
export function createHeroShadow(person) {
  let mesh = null; let body = 0; let whole = 0; let holding = false; let gone = false; let quit = () => {};
  person.userData.ready.then(() => {
    const p = person.userData.person; const far = p?.parts?.['corps-leger']; if (gone || !far || !p.hero) return; mesh = far; const g = mesh.geometry; const { index, body: n } = armLast(g.index.array, g.attributes.skinIndex, g.attributes.skinWeight, mesh.skeleton.bones.map((b) => b.name)); g.setIndex(index); body = n; whole = index.length;
    const shrink = () => { const { position, normal } = g.attributes; for (let i = 0; i < position.array.length; i += 1) position.array[i] -= normal.array[i] * (p.hero.look.tenue === 'sweat' ? INSET.sweat : INSET.other); position.needsUpdate = true; }; shrink(); quit = p.hero.watch((shaped) => { if (shaped) shrink(); });
    mesh.name = 'ombre-joueur'; mesh.layers.set(0); mesh.visible = true; mesh.castShadow = true; mesh.receiveShadow = false; mesh.frustumCulled = false;
    // Dans une image ordinaire, il n'a aucun triangle.
    mesh.onBeforeShadow = () => g.setDrawRange(0, holding ? body : whole); mesh.onBeforeRender = () => g.setDrawRange(0, -1);
  });
  return { get mesh() { return mesh; }, update(held, eye = 1.65) { holding = held; if (mesh) mesh.visible = eye > UPRIGHT.low && eye < UPRIGHT.high; }, dispose() { gone = true; quit(); } };
}
