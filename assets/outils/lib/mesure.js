// Mesure d'usage : un événement Ahrefs Analytics par action, sans aucune donnée saisie.
// Ahrefs charge window.AhrefsAnalytics ; sans lui (bloqueur, hors ligne), l'appel ne fait rien.
// Les noms d'événements doivent être créés dans Ahrefs (Tracked events > Custom event) pour apparaître.

const dejaEnvoyes = new Set();

/** Envoie un événement. `unique` : une seule fois par chargement de page (ex. première utilisation). */
export function evenement(nom, { unique = false } = {}) {
  if (unique && dejaEnvoyes.has(nom)) return false;
  const ahrefs = globalThis.AhrefsAnalytics;
  if (!ahrefs || typeof ahrefs.sendEvent !== 'function') return false;
  try {
    ahrefs.sendEvent(nom);
  } catch {
    return false;
  }
  dejaEnvoyes.add(nom);
  return true;
}
