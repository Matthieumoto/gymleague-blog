// Parité des noms (règle 19, docs/jeux/etat-v2.md §4) entre le jeu (js/sim/names.js) et le serveur de l'app (includes/games_tycoon_names.php).
// Ici, c'est PHP lui-même qui juge : le fichier se charge seul, sans base ni configuration. Le serveur doit admettre exactement ce que cleanName
// rend inchangé. Lancer avec GL_APP_DIR=<dossier du dépôt de l'app>, comme parite.test.mjs ; sans lui ou sans PHP, les tests échouent, jamais ignorés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { S } from './helpers.mjs';

const NOMS_PHP = join('includes', 'games_tycoon_names.php');
const CONTRAT = new URL('../../docs/jeux/etat-v2.md', import.meta.url);
const JUGE = 'require $argv[1]; $noms = json_decode(stream_get_contents(STDIN), true, 4, JSON_THROW_ON_ERROR); '
  + 'echo json_encode(["max" => GL_TYCOON_NAME_MAX, "plages" => GL_TYCOON_NAME_FORBIDDEN, "intl" => class_exists("Normalizer"), "verdicts" => array_map("gl_games_tycoon_name_ok", $noms)]);';

/** Règle du serveur et verdict de PHP pour chaque texte : { max, plages, intl, verdicts }. */
function serveur(textes = []) {
  const dossier = process.env.GL_APP_DIR; if (!dossier) assert.fail(`GL_APP_DIR n'est pas défini : impossible de lire ${NOMS_PHP} du dépôt de l'app.`);
  const fichier = join(dossier, NOMS_PHP); if (!existsSync(fichier)) assert.fail(`Fichier introuvable : ${fichier} (GL_APP_DIR = ${dossier}).`);
  const php = spawnSync('php', ['-r', JUGE, '--', fichier], { input: JSON.stringify(textes), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (php.error || php.status !== 0) assert.fail(`PHP n'a pas pu juger les noms : ${php.error?.message ?? (php.stderr || php.stdout)}`);
  return JSON.parse(php.stdout);
}
// Écritures attribuées en entier depuis longtemps : latin, cyrillique, devanagari, kana, chinois, coréen, emojis. Node et PHP n'ont pas la même
// version d'Unicode : un signe trop récent n'est pas encore un accent pour l'un des deux.
const BLOCS = Object.freeze([[0x20, 0x7e], [0xa0, 0x24f], [0x400, 0x52f], [0x900, 0x97f], [0x3041, 0x3096], [0x4e00, 0x9fff], [0xac00, 0xd7a3], [0x1f300, 0x1f5ff]]);
const lisible = (texte) => JSON.stringify(texte).replace(/[^ -~]/gu, (c) => `\\u{${c.codePointAt(0).toString(16)}}`);

/** Textes dont le verdict diffère (dix au plus) : le serveur admet exactement ce que le jeu laisse inchangé. */
async function desaccords(textes) {
  const { cleanName } = await S('sim/names.js'); const { verdicts } = serveur(textes); assert.equal(verdicts.length, textes.length);
  return textes.filter((t, i) => { const r = cleanName(t); return verdicts[i] !== (r.ok && r.name === t); }).slice(0, 10).map(lisible);
}

test('parité des noms : longueur et plages refusées, sim/names.js = games_tycoon_names.php = contrat', async () => {
  const { NAME_MAX, NAME_FORBIDDEN } = await S('sim/names.js'); const { max, plages, intl } = serveur();
  assert.equal(max, NAME_MAX); assert.deepEqual(plages, NAME_FORBIDDEN.map((plage) => [...plage]), 'mêmes bornes, même ordre');
  assert.ok(intl, 'extension intl absente de ce PHP : la forme NFC n’est pas vérifiée côté serveur');
  const regle = readFileSync(CONTRAT, 'utf8').split('\n').find((l) => l.startsWith('19. **Noms**')) ?? assert.fail('docs/jeux/etat-v2.md : règle 19 introuvable au §4.');
  assert.match(regle, new RegExp(`1 à ${NAME_MAX} points de code`));
});

test('parité des noms : même verdict de part et d’autre de chaque borne, seul, au début, au milieu et à la fin', async () => {
  const { NAME_FORBIDDEN } = await S('sim/names.js'); const bornes = [...NAME_FORBIDDEN.flatMap(([a, b]) => [a - 1, a, b, b + 1]), 0x20, 0xa0, 0x301, 0x1680, 0x2009, 0x200d, 0x3000, 0xfe00, 0xfe0f, 0xfe10];
  const signes = bornes.filter((c) => c >= 0 && c <= 0x10ffff).map((c) => String.fromCodePoint(c)).filter((c) => c.isWellFormed());
  assert.deepEqual(await desaccords(signes.flatMap((c) => [c, `${c}Sam`, `Sa${c}m`, `Sam${c}`, `x${c.repeat(2)}`, `x${c.repeat(3)}`, `${c} ${c}`, `A${c.repeat(2)}B`, `A${c}`.repeat(14), `A${c}`.repeat(15)])), []);
});

test('parité des noms : sur 20 000 textes au hasard, même verdict, et tout nom nettoyé ou réparé par le jeu est admis', async () => {
  const { cleanName, repairName } = await S('sim/names.js'); let graine = 19; const r = () => { graine = (graine * 1103515245 + 12345) % 2147483648; return graine / 2147483648; };
  const sac = [' ', ' ', '\u00a0', '\u2009', '\u3000', '\u0301', '\u0323', '\u0308', '\u200d', '\ufe0f', '\u2800', '\u200b', '\u202e', '\u2066', '\n', '&', '<', '$', 'é', 'e', 'Z', '💪', '👩', '🏽', 'ا', 'ش', '漢', 'ก', 'ั', 'ᄒ', 'ᅡ', '\ue000', '\u0085', '\u180e', '\ufeff'];
  const pris = (liste) => liste[Math.floor(r() * liste.length)];
  const signe = () => { if (r() < 0.4) return pris(sac); const [a, b] = r() < 0.5 ? BLOCS[0] : pris(BLOCS); return String.fromCodePoint(a + Math.floor(r() * (b - a + 1))); };
  const textes = Array.from({ length: 20000 }, () => Array.from({ length: 1 + Math.floor(r() * 32) }, signe).join(''));
  assert.deepEqual(await desaccords(textes), []);
  const admis = textes.map(cleanName).filter((c) => c.ok).map((c) => c.name); assert.ok(admis.length > 3000, `${admis.length} noms gardés`);
  const envoyes = [...admis, ...textes.map((t) => repairName(t, 'Les Forges'))]; const { verdicts } = serveur(envoyes);
  assert.deepEqual(envoyes.filter((_, i) => !verdicts[i]).slice(0, 10).map(lisible), [], 'le jeu enverrait un nom que le serveur refuse');
});
