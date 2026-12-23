// Ouverture de la partie : écran de chargement, moteur 3D, fichiers, puis fondu. Rien ne bloque : un fichier manquant laisse place à son
// repli, et le joueur en est prévenu une seule fois.
import { createRenderer } from './render.js';
import { createLoadingScreen } from './loading.js';
import { createStill } from './motion.js';
import { loadSettings } from '../fp/settings.js';
import { qualityOf, QUALITIES } from './pbr-data.js';

const LATE = 'Ta connexion est lente : le reste du décor arrive pendant que tu joues.';
const MISSING = 'Une partie du décor n’a pas pu être chargée. Tu peux jouer quand même ; recharge la page plus tard pour la retrouver.';

// Qualité imposée par l'adresse (?qualite=bas) : essais automatiques seulement, sur l'hôte de développement et avec ?local=1.
export const testQuality = (params, local) => { const id = local ? params.get('qualite') : null; return id !== null && Object.hasOwn(QUALITIES, id) ? id : null; };
const storedQuality = () => { try { return loadSettings(globalThis.localStorage ?? null).quality; } catch { return loadSettings(null).quality; } };

// Renvoie { renderer, forced, start(dire) } : start(dire) lève l'écran de chargement et dit une fois ce qui manque ou tarde. Un fichier qui
// manque plus tard (machine achetée, client qui entre) est dit aussi, si rien ne l'a encore été.
// intro : la partie est vierge (fp/intro.js wantsIntro), son décor se prépare avec le reste.
export async function openScene({ canvas, game, root = document.body, forced = null, intro = false, create = createRenderer }) {
  const screen = createLoadingScreen({ root, still: createStill() }); const missing = []; let say = null; let told = false;
  function tell() { if (told || !say) return; told = true; console.error(`Gym Tycoon : ${missing.length} fichier(s) du décor manquant(s)`, missing); say(MISSING); }
  try {
    const renderer = create(canvas, game.plan(), { quality: qualityOf(forced ?? storedQuality()).id, intro, onError: (text) => { missing.push(text); tell(); } });
    const complete = await renderer.load(game.state, screen.set);
    return { renderer, forced, start(voice) { screen.finish(); say = voice; if (missing.length) tell(); else if (!complete) voice(LATE); } };
  } catch (error) { screen.el.remove(); throw error; }
}
