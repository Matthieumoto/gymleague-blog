<?php

declare(strict_types=1);

// FAQ d'un article : section « Questions fréquentes » en fin de corps, balisée <h2 id="faq">, avec une question
// par <h3> (terminée par « ? ») suivie de sa réponse. Le build valide la section et en tire le JSON-LD FAQPage.

const FAQ_ID = 'faq';
const MIN_FAQ_QUESTIONS = 3;
const MAX_FAQ_QUESTIONS = 6;
const MIN_FAQ_ANSWER_WORDS = 15;
const MAX_FAQ_ANSWER_WORDS = 120;
const MAX_FAQ_QUESTION_LENGTH = 120;

function faq_plain_text(string $html): string
{
    $text = preg_replace('~<[^>]*>~', ' ', $html) ?? '';
    $text = html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8');

    return trim((string) preg_replace('/\s+/u', ' ', $text));
}

/**
 * Questions et réponses de la FAQ du corps, ou null sans section <h2 id="faq">.
 *
 * @return list<array{question: string, answer: string}>|null
 */
function extract_faq(string $body): ?array
{
    if (preg_match('~<h2\s+id="' . FAQ_ID . '"\s*>.*?</h2>~is', $body, $head, PREG_OFFSET_CAPTURE) !== 1) {
        return null;
    }
    $section = substr($body, $head[0][1] + strlen($head[0][0]));
    $end = preg_match('~<h2[\s>]~i', $section, $next, PREG_OFFSET_CAPTURE) === 1 ? $next[0][1] : strlen($section);
    $section = substr($section, 0, $end);
    $parts = preg_split('~(<h3(?:\s[^>]*)?>.*?</h3>)~is', $section, -1, PREG_SPLIT_DELIM_CAPTURE) ?: [];
    $items = [];
    for ($i = 1; $i < count($parts); $i += 2) {
        $items[] = ['question' => faq_plain_text($parts[$i]), 'answer' => faq_plain_text($parts[$i + 1] ?? '')];
    }

    return $items;
}

/** @param list<array> $tags Résultat de scan_tags du corps @return list<array> */
function faq_errors(string $body, array $tags, string $file, bool $required): array
{
    $heads = array_filter($tags, static fn(array $tag): bool => $tag['name'] === 'h2' && !$tag['closing'] && ($tag['attrs']['id'] ?? '') === FAQ_ID);
    if (count($heads) > 1) {
        return [make_error($file, 'faq', 'une seule section <h2 id="faq"> par article')];
    }
    $items = extract_faq($body);
    if ($items === null) {
        return $required ? [make_error($file, 'faq', 'section <h2 id="faq">Questions fréquentes</h2> obligatoire (' . MIN_FAQ_QUESTIONS . ' à ' . MAX_FAQ_QUESTIONS . ' questions en <h3>, chacune suivie de sa réponse)')] : [];
    }
    $errors = [];
    $count = count($items);
    if ($count < MIN_FAQ_QUESTIONS || $count > MAX_FAQ_QUESTIONS) {
        $errors[] = make_error($file, 'faq', "{$count} question(s) : {$count} <h3> trouvé(s), il en faut de " . MIN_FAQ_QUESTIONS . ' à ' . MAX_FAQ_QUESTIONS);
    }
    $seen = [];
    foreach ($items as $item) {
        $question = $item['question'];
        $key = mb_strtolower($question);
        if (!str_ends_with($question, '?') || mb_strlen($question) > MAX_FAQ_QUESTION_LENGTH) {
            $errors[] = make_error($file, 'faq', "question « {$question} » : une vraie question de lecteur, terminée par « ? », " . MAX_FAQ_QUESTION_LENGTH . ' caractères au plus');
        }
        if (isset($seen[$key])) {
            $errors[] = make_error($file, 'faq', "question en double « {$question} »");
        }
        $seen[$key] = true;
        $words = count_words($item['answer']);
        if ($words < MIN_FAQ_ANSWER_WORDS || $words > MAX_FAQ_ANSWER_WORDS) {
            $errors[] = make_error($file, 'faq', "réponse à « {$question} » : {$words} mots (de " . MIN_FAQ_ANSWER_WORDS . ' à ' . MAX_FAQ_ANSWER_WORDS . ')');
        }
    }

    return $errors;
}

/** Bloc JSON-LD FAQPage (tableau prêt pour json_ld), ou null sans FAQ. */
function jsonld_faq(array $article): ?array
{
    $items = $article['faq'] ?? [];
    if ($items === []) {
        return null;
    }

    return [
        '@context' => 'https://schema.org',
        '@type' => 'FAQPage',
        'mainEntity' => array_map(static fn(array $item): array => [
            '@type' => 'Question',
            'name' => $item['question'],
            'acceptedAnswer' => ['@type' => 'Answer', 'text' => $item['answer']],
        ], $items),
    ];
}
