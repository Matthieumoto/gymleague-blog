// Décision d'entrée dans le jeu (pure, testée). Ne crée JAMAIS de partie vide par défaut.
// session : { error } | { authenticated }   server : { error } | { exists }   local : inspectLocal(...)   handled : empreintes déjà traitées
export function decideEntry({ session, server, local, handled = [] }) {
  if (!session || session.error) return { action: 'retry', reason: 'session' };
  if (!session.authenticated) return { action: 'login' };
  if (!server || server.error) return { action: 'retry', reason: 'load' };
  const offered = local?.usable && !handled.includes(local.usable.hash) ? local.usable : null;
  if (server.exists) return offered ? { action: 'compare', local: offered } : { action: 'resume' };
  return offered ? { action: 'import_choice', local: offered } : { action: 'new' };
}

// Heure affichée dans l'état de synchronisation : « 18 h 42 ».
export function clockLabel(ms, timeZone) {
  const d = new Date(ms);
  const parts = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', hour12: false, ...(timeZone ? { timeZone } : {}) }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t)?.value ?? '00';
  return `${get('hour')} h ${get('minute')}`;
}

export function statusLabel({ status, savedAt, retryInMs }, timeZone) {
  switch (status) {
    case 'syncing': return 'Synchronisation…';
    case 'saved': return `Enregistré à ${clockLabel(savedAt, timeZone)}`;
    case 'offline': return `Hors connexion · changements en attente${retryInMs ? ` (nouvel essai dans ${Math.round(retryInMs / 1000)} s)` : ''}`;
    case 'conflict': return 'Partie ouverte ailleurs';
    case 'expired': return 'Session expirée · changements non enregistrés';
    case 'missing': return 'Partie introuvable sur le compte';
    case 'rejected': return 'Enregistrement refusé';
    default: return 'Connecté';
  }
}
