<?php

declare(strict_types=1);

// Contrôle de lisibilité d'un article : phrases courtes et petits paragraphes.
// Usage : php tools/lisibilite.php content/articles/<rubrique>/<slug>.html [...]
// Code de sortie 1 si une règle n'est pas respectée.

const MAX_WORDS_PER_SENTENCE = 22;
const MAX_AVERAGE_WORDS = 15;
const MAX_SENTENCES_PER_BLOCK = 3;
const MAX_WORDS_PER_BLOCK = 55;

/** @return list<string> */
function readable_blocks(string $html): array
{
    $body = preg_replace('~<ol class="sources">.*?</ol>~s', '', $html) ?? $html;
    preg_match_all('~<(p|li)\b[^>]*>(.*?)</\1>~s', $body, $matches);

    return array_map(
        static fn(string $inner): string => trim(html_entity_decode(strip_tags($inner), ENT_QUOTES | ENT_HTML5, 'UTF-8')),
        $matches[2]
    );
}

/** @return list<string> */
function sentences(string $block): array
{
    return preg_split('~(?<=[.!?…])\s+(?=\p{Lu}|\d)~u', $block, -1, PREG_SPLIT_NO_EMPTY) ?: [];
}

function count_words(string $text): int
{
    return (int) preg_match_all('~[\p{L}\p{N}]+(?:[’\'.,\-][\p{L}\p{N}]+)*~u', $text);
}

/** @return array{average: float, problems: list<string>} */
function check_readability(string $html): array
{
    $problems = [];
    $lengths = [];
    foreach (readable_blocks($html) as $block) {
        $parts = sentences($block);
        foreach ($parts as $sentence) {
            $words = count_words($sentence);
            $lengths[] = $words;
            if ($words > MAX_WORDS_PER_SENTENCE) {
                $problems[] = "phrase de {$words} mots : {$sentence}";
            }
        }
        if (count($parts) > MAX_SENTENCES_PER_BLOCK || count_words($block) > MAX_WORDS_PER_BLOCK) {
            $problems[] = 'bloc trop long (' . count($parts) . ' phrases, ' . count_words($block) . ' mots) : ' . mb_substr($block, 0, 80) . '…';
        }
    }
    $average = $lengths === [] ? 0.0 : array_sum($lengths) / count($lengths);
    if ($average > MAX_AVERAGE_WORDS) {
        $problems[] = sprintf('moyenne de %.1f mots par phrase (maximum %d)', $average, MAX_AVERAGE_WORDS);
    }

    return ['average' => $average, 'problems' => $problems];
}

$files = array_slice($argv, 1);
if ($files === []) {
    fwrite(STDERR, "Usage : php tools/lisibilite.php <article.html> [...]\n");
    exit(2);
}
$failed = false;
foreach ($files as $file) {
    if (!is_file($file)) {
        fwrite(STDERR, "Fichier introuvable : {$file}\n");
        exit(2);
    }
    $result = check_readability((string) file_get_contents($file));
    $failed = $failed || $result['problems'] !== [];
    printf("%s : %.1f mots par phrase, %d problème(s)\n", basename($file), $result['average'], count($result['problems']));
    foreach ($result['problems'] as $problem) {
        echo "  - {$problem}\n";
    }
}
exit($failed ? 1 : 0);
