// La vraie validation du serveur (PHP du dépôt de l'app, GL_APP_DIR), sans base ni réseau : on lui donne des états sauvegardés, elle répond ce qu'elle
// répondrait à une synchronisation. Sans GL_APP_DIR ou sans PHP, les tests échouent : jamais ignorés.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

// Une ligne par envoi : { sorte: 'creation' | 'envoi', etat (texte), depuis (ms depuis le dernier envoi), partie (ms depuis le début) }. « envoi » se compare
// au dernier état accepté de la même suite, « base » le pose sans le juger. Répond une ligne par envoi : null, ou « code http + code métier + message ».
const JUGE = String.raw`
error_reporting(E_ALL & ~E_DEPRECATED); set_error_handler(function ($n, $m) { if (error_reporting() & $n) { throw new ErrorException($m, 0, $n); } return false; });
require $argv[1]; $old = null;
while (($l = fgets(STDIN)) !== false) {
  $q = json_decode($l, true, 8, JSON_THROW_ON_ERROR); $err = null;
  try {
    if ($q['sorte'] === 'base') { $old = json_decode($q['etat'], true); echo "null\n"; continue; }
    if (strlen($q['etat']) > 1048576) { throw new GlGameError(413, 'too_big', (string)strlen($q['etat'])); }
    $new = gl_games_validate_state('gym_tycoon', $q['etat']);
    if ($q['sorte'] === 'creation') { gl_games_tycoon_assert_v2_write([], $new); gl_games_tycoon_assert_fresh($new); } else { gl_games_assert_tycoon_delta($old, $new, $q['depuis'], $q['partie']); }
    $old = json_decode($q['etat'], true);
  } catch (GlGameError $e) { $err = $e->http . ' ' . $e->codeName . ' ' . $e->getMessage(); } catch (Throwable $t) { $err = get_class($t) . ' ' . $t->getMessage(); }
  echo json_encode($err, JSON_UNESCAPED_UNICODE), "\n";
}`;
function dossier() { const d = process.env.GL_APP_DIR; if (!d) assert.fail('GL_APP_DIR n’est pas défini : impossible de lire les règles du serveur.'); const f = join(d, 'includes', 'games_ops.php'); if (!existsSync(f)) assert.fail(`Fichier introuvable : ${f}`); return f; }
function php(code, args, input = '') { const r = spawnSync('php', ['-r', code, '--', ...args], { input, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }); if (r.error || r.status !== 0) assert.fail(`PHP n’a pas pu juger : ${r.error?.message ?? (r.stderr || r.stdout)}`); return r.stdout; }

// envois : [{ sorte, etat, depuis, partie }] → [null | texte du refus], dans l'ordre.
export const juger = (envois) => php(JUGE, [dossier()], envois.map((e) => JSON.stringify({ depuis: 86400000, partie: 864000000, ...e })).join('\n') + '\n').trim().split('\n').map((l) => JSON.parse(l));
export const constantes = (noms) => JSON.parse(php('require $argv[1]; echo json_encode(array_combine(array_slice($argv, 2), array_map("constant", array_slice($argv, 2))));', [dossier(), ...noms]));
