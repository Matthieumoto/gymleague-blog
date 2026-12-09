// Tenue sur les matériaux du pratiquant : couleurs, métal, éclat. Réutilise les matériaux existants (aucun n'est créé ici).
// Sans import three.js : les matériaux peuvent être de simples objets en test.

// Pièces de tenue : clé du matériau dans le pratiquant.
export const LOOK_PARTS = Object.freeze(['shirt', 'trim', 'shorts', 'stripe', 'sock', 'sockStripe', 'chest', 'cap', 'capBand']);
const METAL_PARTS = new Set(['shirt', 'trim', 'shorts', 'sock', 'cap']);
const ROUGH_MATTE = 0.78;
const ROUGH_METAL = 0.34;
const ROUGH_SHINY = 0.3;
const SHINY_GLOW = 0.45;

// Couleur de chaque pièce ; une pièce sans couleur propre prend celle de son voisin (casquette = haut, bande = haut).
function colorsOf(look) {
  const cap = look.cap ?? look.shirt;
  return {
    shirt: look.shirt, trim: look.trim, shorts: look.shorts, stripe: look.stripe, sock: look.sock,
    sockStripe: look.sockStripe ?? look.sock, chest: look.chest ?? look.shirt, cap, capBand: look.capBand ?? cap,
  };
}

// Pose la tenue ; renvoie quelles pièces sont visibles. Réinitialise toujours métal, rugosité et éclat.
export function applyLook(M, look) {
  const colors = colorsOf(look);
  const metal = look.metal ?? 0;
  const shiny = new Set(look.shiny ?? []);
  LOOK_PARTS.forEach((key) => {
    const m = M[key];
    m.color.set(colors[key]);
    m.metalness = METAL_PARTS.has(key) ? metal : 0;
    m.roughness = shiny.has(key) ? ROUGH_SHINY : (metal > 0 && METAL_PARTS.has(key) ? ROUGH_METAL : ROUGH_MATTE);
    m.emissive.set(shiny.has(key) ? colors[key] : '#000000');
    m.emissiveIntensity = shiny.has(key) ? SHINY_GLOW : 0;
  });
  return {
    sleeves: Boolean(look.sleeves), sockHigh: Boolean(look.sockHigh), sockStripes: look.sockStripe != null,
    cap: look.cap != null, chest: look.chest != null,
  };
}
