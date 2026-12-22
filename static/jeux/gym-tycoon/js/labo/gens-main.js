// Labo personnages : page de développement, réservée à la machine locale.
import { isLocalHost } from './plan.js';

if (isLocalHost(window.location.hostname)) {
  const { start } = await import('./gens-app.js');
  await start();
}
