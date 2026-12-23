// Noms écrits par le joueur : le prénom du héros, l'enseigne de la salle. Le jeu nettoie ce qu'on tape ; le serveur ne nettoie rien et n'admet que
// ce que cleanName rend inchangé (includes/games_tycoon_names.php du dépôt de l'app, même liste de plages, comparée par le test de parité).
export const NAME_MAX = 28;                  // points de code, comme le serveur : « 💪 » compte pour un
export const DEFAULT_CLUB = 'Les Forges';    // nom du quartier, donc de la salle tant que le joueur n'en choisit pas un autre
const HERO_VERSION = 1;

// Points de code refusés, bornes comprises : contrôles, inversion du sens, signes invisibles (braille vide compris), usage privé, demi-codes. Écrits à
// la main : les catégories Unicode ne sont pas les mêmes d'un navigateur à l'autre, ni dans PHP.
export const NAME_FORBIDDEN = Object.freeze([
  [0x0000, 0x001f], [0x007f, 0x009f], [0x00ad, 0x00ad], [0x034f, 0x034f], [0x061c, 0x061c], [0x115f, 0x1160], [0x17b4, 0x17b5], [0x180b, 0x180f],
  [0x200b, 0x200c], [0x200e, 0x200f], [0x2028, 0x202e], [0x2060, 0x206f], [0x2800, 0x2800], [0x3164, 0x3164], [0xd800, 0xf8ff], [0xfeff, 0xfeff],
  [0xffa0, 0xffa0], [0xfff0, 0xffff], [0xe0000, 0xe0fff], [0xf0000, 0x10ffff],
].map(Object.freeze));
const allowed = (char) => { const c = char.codePointAt(0); return !NAME_FORBIDDEN.some(([from, to]) => c >= from && c <= to); };

const SPACES = /\s+/gu;
const EDGES = /^[\s\u200d\ufe00-\ufe0f]+|[\s\u200d]+$/gu;              // espaces et liants d'emoji restés seuls au bord, quel que soit leur ordre
const UNSEEN = /[\s\p{M}\u200d\ufe00-\ufe0f]/gu;                         // ce qui ne se voit pas tout seul
const PILED = /\p{M}{3}/u;                                               // trois accents empilés débordent de la ligne
const MESSAGES = Object.freeze({ empty: 'Écris un nom.', long: `${NAME_MAX} caractères au plus.`, chars: 'Un caractère de ce nom ne peut pas servir ici.' });
const refused = (code) => Object.freeze({ ok: false, code, message: MESSAGES[code] });
const tidy = (raw) => String(raw ?? '').normalize('NFC').replace(SPACES, ' ').replace(EDGES, '');

// Longueur telle que la règle la compte (compteur sous un champ).
export const nameLength = (raw) => Array.from(tidy(raw)).length;

// Texte saisi → { ok: true, name }, ou { ok: false, code: 'empty' | 'long' | 'chars', message }. Trop long : refusé, jamais coupé en silence.
export function cleanName(raw) {
  const name = tidy(raw); const points = Array.from(name);
  if (!points.every(allowed)) return refused('chars');
  if (!name.replace(UNSEEN, '')) return refused('empty');
  if (PILED.test(name)) return refused('chars');
  return points.length > NAME_MAX ? refused('long') : Object.freeze({ ok: true, name });
}

// Prénom du héros, seule donnée que l'histoire sauvegarde : hero vaut null, ou { v: 1, name }. Champ vidé : null.
export function nameHero(state, text) {
  const read = cleanName(text); if (!read.ok && read.code !== 'empty') return { ok: false, code: read.code, message: read.message };
  state.hero = read.ok ? { v: HERO_VERSION, name: read.name } : null;
  return { ok: true, message: '' };
}

// Nom d'une partie d'avant la règle : gardé s'il passe, sinon débarrassé de ses signes refusés et coupé, sinon remplacé.
export function repairName(raw, fallback) {
  if (typeof raw !== 'string') return fallback;
  const read = cleanName(raw); if (read.ok) return read.name;
  const kept = cleanName(Array.from(tidy(raw)).filter(allowed).slice(0, NAME_MAX).join('')); return kept.ok ? kept.name : fallback;
}
// Enseigne, façade et prénom, ensemble : le serveur juge les trois, un seul oublié bloquerait chaque envoi. Rien à réparer : le même objet revient.
export function repairNames(state) {
  const clubName = repairName(state.clubName, DEFAULT_CLUB); const { paint = null, hero = null } = state;
  const sign = paint?.name ? repairName(paint.name, clubName) : paint?.name; const first = repairName(hero?.name, null);
  const heroOk = hero === null || (first !== null && first === hero.name && hero.v === HERO_VERSION && Object.keys(hero).length === 2);
  if (clubName === state.clubName && sign === paint?.name && heroOk) return state;
  return { ...state, clubName, ...(paint && { paint: { ...paint, name: sign } }), hero: first === null ? null : { v: HERO_VERSION, name: first } };
}
