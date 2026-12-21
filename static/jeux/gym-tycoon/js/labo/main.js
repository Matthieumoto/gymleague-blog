// Labo matières : page de développement, réservée à la machine locale. Ailleurs, seul le message du HTML reste affiché et rien
// n'est chargé.
import { isLocalHost } from './plan.js';

if (isLocalHost(window.location.hostname)) {
  const { start } = await import('./app.js');
  await start();
}
