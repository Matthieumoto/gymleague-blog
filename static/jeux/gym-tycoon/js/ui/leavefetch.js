// Page qui se ferme : le navigateur ne laisse partir que 64 Ko (« keepalive »). Une partie plus lourde part serrée, à une adresse propre à Gym Tycoon ;
// le reste passe tel quel. Un départ manqué est renvoyé par sync.js, avec la même clé, par l'adresse ordinaire.
import { deflate } from './shrink.js';

export const LEAVE_MAX = 60000;      // sous les 65 536 octets du navigateur, avec de la marge
const PLAIN = 'sync.php'; const SHRUNK = 'sync-tycoon.php';

export function leaveFetch(send = globalThis.fetch.bind(globalThis)) {
  return (url, options = {}) => {
    if (!options.keepalive || typeof options.body !== 'string' || !url.endsWith(`/${PLAIN}`)) return send(url, options);
    const bytes = new TextEncoder().encode(options.body); if (bytes.length <= LEAVE_MAX) return send(url, options);
    const body = deflate(bytes); if (body.length > LEAVE_MAX) return send(url, { ...options, keepalive: false });      // peut encore passer si l'onglet est seulement caché
    return send(url.slice(0, -PLAIN.length) + SHRUNK, { ...options, body, headers: { ...options.headers, 'Content-Type': 'application/octet-stream' } });
  };
}
