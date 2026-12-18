<?php

declare(strict_types=1);

// FAQ des articles : section obligatoire, bornes, JSON-LD FAQPage.

function body_without_faq(): string
{
    return str_replace(valid_faq(), '', valid_body());
}

test('faq : un article sans section FAQ est refusé, un article sponsorisé non', function (): void {
    assert_has_error(article_plan_errors([], body_without_faq()), 'section <h2 id="faq">');
    assert_no_errors(article_plan_errors(['sponsorise' => 'oui'], body_without_faq()));
});

test('faq : 3 à 6 questions, terminées par un point d\'interrogation, réponses de 15 à 120 mots', function (): void {
    $answer = 'Voici une réponse de test claire et directe, assez longue pour dépasser le minimum de quinze mots exigé par le générateur.';
    $faq = static fn(string $items): string => str_replace(valid_faq(), '<h2 id="faq">Questions fréquentes</h2>' . $items, valid_body());
    $item = static fn(string $q, string $a): string => "<h3>{$q}</h3><p>{$a}</p>";
    assert_has_error(article_plan_errors([], $faq($item('Une ?', $answer) . $item('Deux ?', $answer))), '2 question(s)');
    $seven = '';
    foreach (range(1, 7) as $n) {
        $seven .= $item("Question {$n} ?", $answer);
    }
    assert_has_error(article_plan_errors([], $faq($seven)), '7 question(s)');
    $noMark = $item('Une affirmation', $answer) . $item('Deux ?', $answer) . $item('Trois ?', $answer);
    assert_has_error(article_plan_errors([], $faq($noMark)), 'terminée par');
    $short = $item('Une ?', 'Trop court.') . $item('Deux ?', $answer) . $item('Trois ?', $answer);
    assert_has_error(article_plan_errors([], $faq($short)), 'mots (de 15 à 120)');
    $twice = $item('Une ?', $answer) . $item('Une ?', $answer) . $item('Trois ?', $answer);
    assert_has_error(article_plan_errors([], $faq($twice)), 'en double');
});

test('faq : une seule section par article', function (): void {
    $body = valid_body() . '<h2 id="faq">Encore</h2>';
    assert_has_error(article_plan_errors([], str_replace('<h2>Sources</h2>', '<h2 id="faq">Encore</h2><h2>Sources</h2>', $body)), 'id « faq » en double');
});

test('faq : extraction et JSON-LD FAQPage dans la page de l\'article', function (): void {
    $items = extract_faq(valid_body());
    assert_same(3, count($items));
    assert_same('Première question de test ?', $items[0]['question']);
    $plan = plan_with_article(article_text());
    assert_no_errors($plan['errors']);
    $html = implode("\n", $plan['files']);
    assert_contains('"@type":"FAQPage"', $html);
    assert_contains('Première question de test ?', $html);
});
