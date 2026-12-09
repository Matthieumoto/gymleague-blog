// Journal local d'un outil : liste d'entrées enregistrée dans le stockage du navigateur (localStorage).
// Rien n'est envoyé hors de l'appareil. Le stockage est injecté pour pouvoir tester sans navigateur.
// Les données lues sont toujours revalidées : un stockage modifié à la main ne peut pas casser l'outil.

export const MAX_ENTREES = 500;
const VERSION = 1;

function stockageDuNavigateur() {
  try {
    const test = '__gl_test__';
    globalThis.localStorage.setItem(test, '1');
    globalThis.localStorage.removeItem(test);
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

/**
 * @param {object} options
 * @param {string} options.cle       Clé de stockage (une par outil).
 * @param {(brut: unknown) => object|null} options.normaliser  Renvoie l'entrée propre ou null si invalide.
 * @param {Storage|null} [options.stockage]  Par défaut localStorage ; null si indisponible.
 */
/** Un stockage plus gros est traité comme vide (500 entrées tiennent bien en dessous). */
const TAILLE_MAX_CARACTERES = 1_000_000;

export function creerJournal({ cle, normaliser, stockage = stockageDuNavigateur(), max = MAX_ENTREES }) {
  let memoire = [];
  let persistant = stockage !== null;

  function lireStockage() {
    if (!persistant) return memoire;
    try {
      const texte = stockage.getItem(cle);
      if (texte && texte.length > TAILLE_MAX_CARACTERES) return [];
      const donnees = texte ? JSON.parse(texte) : null;
      if (!donnees || donnees.version !== VERSION || !Array.isArray(donnees.entrees)) return [];
      return donnees.entrees.map(normaliser).filter((e) => e !== null).slice(-max);
    } catch {
      return [];
    }
  }

  function ecrire(entrees) {
    memoire = entrees;
    if (!persistant) return true;
    try {
      stockage.setItem(cle, JSON.stringify({ version: VERSION, entrees }));
      return true;
    } catch {
      // Quota dépassé ou stockage refusé : on garde la session en mémoire et on le dit.
      persistant = false;
      return false;
    }
  }

  return {
    /** Vrai tant que les entrées sont réellement conservées entre deux visites. */
    get persistant() { return persistant; },
    lire: lireStockage,
    /** Ajoute une entrée déjà normalisée. L'entrée est toujours gardée (en mémoire au minimum) ; `persistant` dit si elle survivra à la fermeture de la page. */
    ajouter(entree) {
      const entrees = [...lireStockage(), entree].slice(-max);
      ecrire(entrees);
      return { ok: true, persistant };
    },
    supprimer(id) {
      ecrire(lireStockage().filter((e) => e.id !== id));
    },
    vider() {
      ecrire([]);
    },
  };
}

/** Identifiant local d'une entrée (pas un secret : sert seulement à la supprimer). */
export function nouvelId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}
