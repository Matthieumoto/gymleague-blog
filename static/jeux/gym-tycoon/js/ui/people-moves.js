// Mouvements des personnages, partie pure : durée, vitesse, place sur la machine, course des pièces mobiles, prise des mains.
// Données calculées avec les animations (assets/people/mouvements.json) : aucune cote n'est recopiée ici.

const finite = (v, d) => (Number.isFinite(v) ? v : d);

// Valeur d'une pièce à l'instant t : échantillons réguliers sur la durée, interpolés. Une valeur peut être un nombre ou une liste.
export function sampleAt(samples, t, duration, loop = true) {
  if (!Array.isArray(samples) || samples.length === 0) return null;
  const n = samples.length - 1; if (n === 0 || !(duration > 0)) return samples[0];
  const k = finite(t, 0) / duration; const u = (loop ? k - Math.floor(k) : Math.min(1, Math.max(0, k))) * n; const i = Math.min(n - 1, Math.floor(u)); const f = u - i; const [a, b] = [samples[i], samples[i + 1]];
  return Array.isArray(a) ? a.map((v, j) => v + (b[j] - v) * f) : a + (b - a) * f;
}

export function createMoves(data) {
  const all = { ...data?.mouvements }; const info = (name, sexe) => (Object.hasOwn(all, name) ? all[name][sexe] ?? null : null);
  return {
    get names() { return Object.keys(all); }, info,
    // Mouvements arrivés après les autres (people-model.js, loadLate) : ceux déjà là ne changent pas.
    add(more) { for (const [name, m] of Object.entries(more ?? {})) if (!Object.hasOwn(all, name)) all[name] = m; },
    // Où poser le personnage dans le repère de la machine : [x, y, z, lacet]. Nul pour les mouvements libres.
    place: (name, sexe) => info(name, sexe)?.place ?? [0, 0, 0, 0],
    part: (name, sexe, part, t) => { const m = info(name, sexe); return m ? sampleAt(m.pieces?.[part], t, m.duree, m.boucle) : null; },
    // Vitesse de lecture pour avancer à `speed` m/s sans que les pieds glissent. `size` : taille du personnage.
    pace: (name, sexe, speed, size = 1) => { const v = info(name, sexe)?.vitesse; return v > 0 ? finite(speed, 0) / (v * size) : 1; },
    grip: (sexe, side) => data?.prises?.[sexe]?.[side] ?? null,
  };
}
