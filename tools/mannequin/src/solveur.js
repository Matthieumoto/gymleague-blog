// Pose le squelette du mannequin : tronc par angles, bras et jambes par cinématique inverse à deux os.
// Repère : x vers la gauche du mannequin, y vers le haut, z vers l'avant. Mètres et radians.
import { Matrix4, Quaternion, Vector3 } from 'three';

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
/** Distance poignet → axe de la barre : le long de la main, puis vers la paume. */
const PRISE_LONG = 0.082;
const PRISE_PAUME = 0.027;
const ALLONGE_MAX = 0.9995;

export const v3 = (a) => (a.isVector3 ? a.clone() : new Vector3(...a));
const orthogonal = (v, axe) => v.clone().addScaledVector(axe, -v.dot(axe)).normalize();
const base = (a, b) => new Matrix4().makeBasis(a, b, a.clone().cross(b));
const rotation = (de, vers) => new Quaternion().setFromRotationMatrix(vers.clone().multiply(de.clone().transpose()));
const angle = (axe, a) => new Quaternion().setFromAxisAngle(axe, a);

/** Angle de q autour de l'axe, entre -π et π. */
function torsion(q, axe) {
  const a = 2 * Math.atan2(q.x * axe.x + q.y * axe.y + q.z * axe.z, q.w);
  return Math.atan2(Math.sin(a), Math.cos(a));
}

export class Solveur {
  /** @param {Record<string, import('three').Object3D>} os squelette au repos, racine à l'origine */
  constructor(os) {
    this.os = os;
    this.R = {};
    this.Q = {};
    for (const [nom, o] of Object.entries(os)) {
      this.R[nom] = o.getWorldPosition(new Vector3());
      this.Q[nom] = o.getWorldQuaternion(new Quaternion());
    }
    this.ordre = [];
    const visite = (o) => {
      if (os[o.name] === o) this.ordre.push(o.name);
      o.children.forEach(visite);
    };
    visite(os.bassin);
    this.debut();
  }

  debut() {
    this.D = {};
    this.P = {};
    this.depassement = 0;
  }

  parent(nom) {
    return this.os[nom].parent.name;
  }

  /** Place un os à partir de son parent, avec sa rotation monde (par rapport au repos). */
  pose(nom, D) {
    const p = this.parent(nom);
    this.D[nom] = D;
    if (this.D[p]) this.P[nom] = this.R[nom].clone().sub(this.R[p]).applyQuaternion(this.D[p]).add(this.P[p]);
  }

  /** Point attaché à un os, donné dans la position de repos. */
  point(nom, repos) {
    return v3(repos).sub(this.R[nom]).applyQuaternion(this.D[nom]).add(this.P[nom]);
  }

  /** Inclinaisons vers l'avant, chacune ajoutée à la précédente. epaules : { haut, avant }. */
  tronc({ bassin, incline = 0, lombes = 0, thorax = 0, cou = 0, tete = 0, haut = 0, avant = 0 }) {
    let a = incline;
    this.P.bassin = v3(bassin);
    this.D.bassin = angle(X, a);
    for (const [nom, plus] of [['lombes', lombes], ['thorax', thorax], ['cou', cou], ['tete', tete]]) {
      a += plus;
      this.pose(nom, angle(X, a));
    }
    for (const [c, s] of [['G', 1], ['D', -1]]) {
      const local = angle(Z, s * haut).multiply(angle(Y, -s * avant));
      this.pose(`clav${c}`, this.D.thorax.clone().multiply(local));
    }
  }

  deuxOs(S, cible, l1, l2, pole) {
    const d = cible.clone().sub(S);
    const max = (l1 + l2) * ALLONGE_MAX;
    let L = d.length();
    if (L > max) {
      this.depassement = Math.max(this.depassement, L - max);
      L = max;
    }
    const u = d.normalize();
    const p = orthogonal(v3(pole), u);
    const cos = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L);
    const a = Math.acos(Math.min(1, Math.max(-1, cos)));
    return {
      milieu: S.clone().addScaledVector(u, Math.cos(a) * l1).addScaledVector(p, Math.sin(a) * l1),
      bout: S.clone().addScaledVector(u, L),
      pole: p,
    };
  }

  /**
   * Bras. prise : centre de la barre dans la main ; axe : direction du pouce le long de la barre ;
   * coude : côté vers lequel pointe le coude ; poignet : flexion (+ vers la paume) ; ouvert : main ouverte.
   * Avec ancre (position fixe du poignet), la prise est déduite. Renvoie le centre de la prise.
   */
  bras(c, { prise, ancre, axe, coude, poignet = 0, ouvert = 0 }) {
    const s = c === 'G' ? 1 : -1;
    const [b0, b1, a0, m] = [`bras0${c}`, `bras1${c}`, `av0${c}`, `main${c}`];
    const R = this.R;
    const l1 = R[a0].distanceTo(R[b0]);
    const l2 = R[m].distanceTo(R[a0]);
    const pouce = v3(axe).normalize();
    const S = R[b0].clone().sub(R[`clav${c}`]).applyQuaternion(this.D[`clav${c}`]).add(this.P[`clav${c}`]);
    const G = v3(prise ?? ancre);

    const h0 = R[`doigt1${c}`].clone().sub(R[m]).normalize();
    const x0 = orthogonal(new Vector3(s, 0, 0), h0);
    let dir = G.clone().sub(S).normalize();
    let W;
    let h;
    let r;
    for (let i = 0; i < 12; i++) {
      h = orthogonal(dir, pouce).applyAxisAngle(pouce, -s * poignet);
      const paume = h.clone().cross(pouce).multiplyScalar(s);
      if (ancre) G.copy(v3(ancre)).addScaledVector(h, PRISE_LONG).addScaledVector(paume, PRISE_PAUME);
      W = G.clone().addScaledVector(h, -PRISE_LONG).addScaledVector(paume, -PRISE_PAUME);
      r = this.deuxOs(S, W, l1, l2, coude);
      dir = r.bout.clone().sub(r.milieu).normalize();
    }
    this.ecart = { ...this.ecart, [c]: r.bout.distanceTo(W) };

    const u0 = R[a0].clone().sub(R[b0]).normalize();
    const f0 = R[m].clone().sub(R[a0]).normalize();
    const u = r.milieu.clone().sub(S).normalize();
    const avant = r.pole.clone().negate();
    const Dbras = rotation(base(u0, orthogonal(Z, u0)), base(u, orthogonal(avant, u)));
    const Dav = rotation(base(f0, orthogonal(Z, f0)), base(dir, orthogonal(dir.dot(avant) > 0.999 ? u : avant, dir)));
    const Dmain = rotation(base(h0, x0), base(h, pouce));

    // La torsion de l'épaule se répartit sur deux os, celle de l'avant-bras sur quatre.
    const Dclav = this.D[`clav${c}`];
    const tb = torsion(Dclav.clone().invert().multiply(Dbras), u0);
    this.pose(b0, Dbras.clone().multiply(angle(u0, -tb * 0.5)));
    this.pose(b1, Dbras);
    this.pose(a0, Dav);
    let ta = torsion(Dav.clone().invert().multiply(Dmain), f0);
    if (s * ta < -1.2) ta += s * 2 * Math.PI;
    this.torsion = { ...this.torsion, [c]: s * ta };
    [['av1', 0.3], ['av2', 0.65], ['av3', 0.95]].forEach(([n, k]) => this.pose(n + c, Dav.clone().multiply(angle(f0, ta * k))));
    this.pose(m, Dmain);
    const plie = (n, a, axeRepos) => this.pose(n + c, this.D[this.parent(n + c)].clone().multiply(angle(axeRepos, a)));
    const k = 1 - ouvert;
    plie('doigt1', -1.35 * k, x0.clone().multiplyScalar(s));
    plie('doigt2', -1.75 * k, x0.clone().multiplyScalar(s));
    const pousse = h0.clone();
    plie('pouce1', s * 0.75 * k, pousse);
    plie('pouce2', s * 0.7 * k, pousse);
    return G;
  }

  /** Centre de l'articulation de l'épaule, après tronc(). */
  epaule(c = 'G') {
    const clav = `clav${c}`;
    return this.R[`bras0${c}`].clone().sub(this.R[clav]).applyQuaternion(this.D[clav]).add(this.P[clav]);
  }

  /** Jambe. pied : point du sol sous la cheville ; lacet : pointe vers l'extérieur ; talon : angle de montée ; genou : pôle. */
  jambe(c, { pied, lacet = 0.2, talon = 0, bascule = 0, genou }) {
    const s = c === 'G' ? 1 : -1;
    const [cu, ja, pi, or] = [`cuisse${c}`, `jambe${c}`, `pied${c}`, `orteils${c}`];
    const R = this.R;
    const sol = angle(Y, s * lacet).multiply(angle(X, bascule));
    const Dpied = sol.clone().multiply(angle(X, talon));
    const repos = new Vector3(R[pi].x, 0, R[pi].z);
    const pointe = v3(pied).add(R[or].clone().sub(repos).applyQuaternion(sol));
    const cheville = pointe.clone().add(R[pi].clone().sub(R[or]).applyQuaternion(Dpied));
    const H = R[cu].clone().sub(R.bassin).applyQuaternion(this.D.bassin).add(this.P.bassin);
    const l1 = R[ja].distanceTo(R[cu]);
    const l2 = R[pi].distanceTo(R[ja]);
    const pole = genou ? v3(genou) : new Vector3(s * Math.sin(lacet), 0, Math.cos(lacet));
    const r = this.deuxOs(H, cheville, l1, l2, pole);
    const u0 = R[ja].clone().sub(R[cu]).normalize();
    const f0 = R[pi].clone().sub(R[ja]).normalize();
    const u = r.milieu.clone().sub(H).normalize();
    const f = r.bout.clone().sub(r.milieu).normalize();
    this.pose(cu, rotation(base(u0, orthogonal(Z, u0)), base(u, orthogonal(r.pole, u))));
    const tibia = Math.abs(f.dot(r.pole)) > 0.98 ? u.clone().negate() : r.pole;
    this.pose(ja, rotation(base(f0, orthogonal(Z, f0)), base(f, orthogonal(tibia, f))));
    this.pose(pi, Dpied);
    this.pose(or, sol);
  }

  /** Écrit la pose dans le squelette. */
  fin() {
    const inv = new Quaternion();
    for (const nom of this.ordre) {
      const o = this.os[nom];
      const q = this.D[nom].clone().multiply(this.Q[nom]);
      const p = this.parent(nom);
      if (this.D[p]) {
        inv.copy(this.D[p]).multiply(this.Q[p]).invert();
        o.quaternion.copy(inv.multiply(q));
      } else {
        o.parent.getWorldQuaternion(inv).invert();
        o.quaternion.copy(inv.multiply(q));
        o.position.copy(o.parent.worldToLocal(this.P[nom].clone()));
      }
    }
  }
}
