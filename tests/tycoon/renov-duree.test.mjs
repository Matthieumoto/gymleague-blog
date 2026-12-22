// J3a, quantité de travail : tout le ménage prend 2 min 30 à 4 min, marche comprise. Trois joueurs simulés frottent vraiment chaque zone : ils visent
// la tache la plus proche, la visée glisse à une vitesse humaine, ils marchent quand elle est trop loin. Aucun masque de rendu ici.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const DT = 1 / 30; const MAILLES = 48; const PLEIN = 0.8;                 // s par pas ; mailles par côté ; part du rayon nettoyée en un passage
const MARCHE = 1.5;                                                       // m/s (data/config.js player.walkSpeed)
const PORTEE = Object.freeze({ glass: 1.5, floor: 2.1 });                 // m au sol : au-delà, il s'approche
const GESTE = Object.freeze({ sheet: 1.2, web: 0.7 });                    // s : lever les yeux, viser
// vitesse de la visée (m/s) sur le sol et sur la vitre ; hesite : s perdues à chaque saut vers une tache éloignée.
const JOUEURS = Object.freeze({ rapide: { floor: 3.2, glass: 1.9, hesite: 0.2 }, normal: { floor: 2.2, glass: 1.3, hesite: 0.35 }, lent: { floor: 1.5, glass: 0.9, hesite: 0.6 } });
const long = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Frotte une zone jusqu'au seuil. b : z au sol, hauteur sur la vitre. Renvoie { t (s), pos (où il finit) }.
function frotte(zone, pos, joueur, { rayon, seuil }) {
  const r = zone.rect; const debout = zone.kind === 'glass'; const b0 = debout ? r.y0 : r.z0; const h = (debout ? r.y1 : r.z1) - b0; const w = r.x1 - r.x0; const n = MAILLES;
  const sale = Array.from({ length: n * n }, (_, k) => ({ a: r.x0 + ((k % n) + 0.5) * (w / n), b: b0 + (Math.floor(k / n) + 0.5) * (h / n) })); const total = sale.length;
  let taches = sale; let p = { ...pos }; const vise = { a: p.x, b: debout ? 1.4 : p.z }; let but = null; let arret = 0; let t = 0; const ecart = (q) => Math.hypot(q.a - vise.a, q.b - vise.b);
  while (taches.length / total > 1 - seuil / 100) {
    t += DT; assert.ok(t < 300, `${zone.id} : sans fin`);
    const proche = taches.reduce((x, q) => (ecart(q) < ecart(x) ? q : x)); const d = debout ? Math.abs(proche.a - p.x) : Math.hypot(proche.a - p.x, proche.b - p.z);
    if (d > PORTEE[zone.kind] * 0.55) { const k = Math.min(1, (MARCHE * DT) / d); p = { x: p.x + (proche.a - p.x) * k, z: debout ? p.z : p.z + (proche.b - p.z) * k }; }
    if (d > PORTEE[zone.kind]) continue;
    if (but && Math.hypot(but.a - proche.a, but.b - proche.b) > 1.2) arret = joueur.hesite; but = proche;
    if (arret > 0) { arret -= DT; continue; }
    const l = ecart(proche); const k = l ? Math.min(1, (joueur[zone.kind] * DT) / l) : 0; vise.a += (proche.a - vise.a) * k; vise.b += (proche.b - vise.b) * k;
    taches = taches.filter((q) => ecart(q) > rayon * PLEIN);
  }
  return { t, pos: p };
}
async function menageComplet(joueur) {
  const { ZONES, STROKE_R, ZONE_DONE } = await S('data/renov.js'); const { Game } = await S('game.js'); const { DRAPE_HOLD_SEC } = await S('sim/renov.js'); const g = Game.fresh({ dev: true });
  const marche = (a, b) => { let d = 0; let de = a; for (const q of g.playerPath(a, b) ?? [b]) { d += long(de, q); de = q; } return d / MARCHE; };
  let pos = { x: 1.6, z: 1.1 }; let t = 0;                                // il vient de raccrocher, au bureau
  for (const kind of ['sheet', 'web', 'glass', 'floor']) {
    let reste = ZONES.filter((z) => z.kind === kind);
    while (reste.length) {
      const z = reste.reduce((a, b) => (long(b.stand, pos) < long(a.stand, pos) ? b : a)); reste = reste.filter((x) => x !== z); t += marche(pos, z.stand); pos = z.stand;
      if (z.rect) { const f = frotte(z, pos, joueur, { rayon: STROKE_R[z.tool], seuil: ZONE_DONE }); t += f.t; pos = f.pos; } else t += GESTE[kind] + (kind === 'sheet' ? DRAPE_HOLD_SEC : z.sec);
    }
  }
  return t;
}

test('tout nettoyer prend entre 2 min 20 et 4 min : joueur rapide, normal ou lent', async () => {
  const s = Object.fromEntries(await Promise.all(Object.entries(JOUEURS).map(async ([nom, j]) => [nom, Math.round(await menageComplet(j))]))); const dit = JSON.stringify(s);
  for (const v of Object.values(s)) assert.ok(v >= 140 && v <= 240, dit); assert.ok(s.normal >= 150 && s.normal <= 220, dit); assert.ok(s.rapide < s.normal && s.normal < s.lent, dit);
});

test('nettoyage assisté : la somme des durées des zones reste sous 2 min 15, sans la marche', async () => {
  const { ZONES } = await S('data/renov.js'); const s = ZONES.reduce((a, z) => a + z.sec, 0); assert.ok(s > 60 && s < 135, `${s} s`);
});
