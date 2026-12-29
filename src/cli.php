<?php

declare(strict_types=1);

const EXIT_OK = 0;
const EXIT_INVALID_CONTENT = 1;
const EXIT_RUNTIME_ERROR = 2;

const SITE_TIMEZONE = 'Europe/Paris';
const USAGE = <<<'TXT'
Usage : php build.php [--check] [--allow-placeholders] [--allow-untrusted-domains] [--content=DOSSIER] [--out=DOSSIER]

  (sans option)          régénère dist/ de façon atomique (dist.new puis échange)
  --check                valide le contenu sans rien écrire
  --allow-placeholders   tolère [À COMPLÉTER, TODO, lorem, [SOURCE, XXX (aperçu local seulement)
  --allow-untrusted-domains
                         rétrograde en avertissements les liens externes vers un domaine absent de
                         trusted_source_domains et de reviewed_domains (config.php) ; les hôtes non ASCII
                         ou illisibles restent des erreurs
  --content=DIR          dossier de contenu (défaut : content/)
  --out=DIR              dossier de sortie (défaut : dist/ ; sinon sous tests/.tmp/ ou le dossier temporaire système)

Codes de sortie : 0 succès, 1 contenu invalide, 2 erreur d'exécution ou d'usage.
TXT;

/** Transforme les avertissements et notices PHP en exceptions (aucune erreur silencieuse). */
function install_strict_error_handler(): void
{
    set_error_handler(static function (int $severity, string $message, string $file, int $line): bool {
        if ((error_reporting() & $severity) === 0) {
            return false;
        }
        throw new ErrorException($message, 0, $severity, $file, $line);
    });
}

/**
 * @param list<string> $args Arguments sans le nom du script
 * @return array{check: bool, help: bool, allow_placeholders: bool, allow_untrusted_domains: bool, content: ?string, out: ?string, unknown: list<string>}
 */
function parse_cli_args(array $args): array
{
    $options = [
        'check' => false, 'help' => false, 'allow_placeholders' => false, 'allow_untrusted_domains' => false,
        'content' => null, 'out' => null, 'unknown' => [],
    ];
    foreach ($args as $arg) {
        if ($arg === '--check') {
            $options['check'] = true;
        } elseif ($arg === '--allow-placeholders') {
            $options['allow_placeholders'] = true;
        } elseif ($arg === '--allow-untrusted-domains') {
            $options['allow_untrusted_domains'] = true;
        } elseif ($arg === '--help' || $arg === '-h') {
            $options['help'] = true;
        } elseif (str_starts_with($arg, '--content=')) {
            $options['content'] = substr($arg, 10);
        } elseif (str_starts_with($arg, '--out=')) {
            $options['out'] = substr($arg, 6);
        } else {
            $options['unknown'][] = $arg;
        }
    }

    return $options;
}

function absolute_from_cwd(string $path): string
{
    return str_starts_with($path, '/') ? $path : (getcwd() ?: '.') . '/' . $path;
}

function print_line(string $line, bool $toStderr = false): void
{
    fwrite($toStderr ? STDERR : STDOUT, $line . "\n");
}

/** Date du jour (AAAA-MM-JJ) à Paris. */
function today_in_site_timezone(): string
{
    return (new DateTimeImmutable('now', new DateTimeZone(SITE_TIMEZONE)))->format('Y-m-d');
}

/**
 * Point d'entrée : retourne le code de sortie.
 *
 * @param list<string> $args
 * @param ?string $today Date du jour injectée (tests) ; défaut : horloge réelle
 */
function run_cli(array $args, string $projectDir, ?string $today = null): int
{
    $options = parse_cli_args($args);
    if ($options['help'] || $options['unknown'] !== []) {
        foreach ($options['unknown'] as $unknown) {
            print_line("Option inconnue : {$unknown}", true);
        }
        print_line(USAGE, $options['help']);

        return $options['help'] ? EXIT_OK : EXIT_RUNTIME_ERROR;
    }
    try {
        return execute_build($options, $projectDir, $today ?? today_in_site_timezone());
    } catch (Throwable $error) {
        print_line('[ERREUR] ' . $error->getMessage(), true);

        return EXIT_RUNTIME_ERROR;
    }
}

function execute_build(array $options, string $projectDir, string $today): int
{
    $config = require $projectDir . '/config.php';
    $paths = [
        'project' => $projectDir,
        'content' => $options['content'] !== null ? absolute_from_cwd($options['content']) : $projectDir . '/content',
        'redirects' => $projectDir . '/redirects.php',
    ];
    $musclesDir = $projectDir . '/donnees/muscles';
    $paths['muscles'] = $options['content'] === null ? $musclesDir : muscles_dir_for_content($musclesDir, $paths['content']);
    $exercisesDir = $projectDir . '/donnees/exercices';
    $paths['exercices'] = $paths['muscles'] === '' ? '' : $exercisesDir;
    $target = null;
    if (!$options['check']) {
        $outDir = $options['out'] !== null ? absolute_from_cwd($options['out']) : $projectDir . '/dist';
        $target = assert_safe_output_dir($outDir, $projectDir, $paths['content']);
    }
    $plan = plan_site($paths, $config, [
        'today' => $today,
        'allow_placeholders' => $options['allow_placeholders'],
        'allow_untrusted_domains' => $options['allow_untrusted_domains'],
    ]);
    foreach ($plan['warnings'] as $warning) {
        print_line('[AVERTISSEMENT] ' . str_replace($projectDir . '/', '', $warning), true);
    }
    if ($plan['errors'] !== []) {
        return report_errors($plan['errors'], $projectDir);
    }
    $summary = count($plan['site']['articles']) . ' article(s), ' . count($plan['site']['pages']) . ' page(s)';
    if ($target === null) {
        print_line("OK : contenu valide ({$summary}). Rien n'a été écrit.");

        return EXIT_OK;
    }
    write_site($plan['files'], $target);
    print_line('OK : ' . count($plan['files']) . " fichiers écrits dans {$target} ({$summary}).");

    return EXIT_OK;
}

/** @param list<array> $errors */
function report_errors(array $errors, string $projectDir): int
{
    foreach ($errors as $error) {
        print_line(format_error($error, $projectDir), true);
    }
    print_line(count($errors) . ' erreur(s) : rien n\'a été écrit.', true);

    return EXIT_INVALID_CONTENT;
}
