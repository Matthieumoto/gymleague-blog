<?php

declare(strict_types=1);

// Commentaires (server/api-commentaires/) : validation, liens refusés, relecture, limites, modération, stockage.

require_once __DIR__ . '/../server/api-commentaires/lib.php';

const CM_PAGE = 'musculation/double-progression-musculation';

function cm_payload(array $extra = []): array
{
    return array_merge(['page' => CM_PAGE, 'name' => 'Julie', 'text' => 'Super article, merci pour les exemples chiffrés.', 'website' => '', 'elapsed' => 6000], $extra);
}

test('commentaires : un commentaire propre est publié et visible, sans empreinte ni identifiant', function (): void {
    [$status, $store, $comment] = cm_submit(cm_empty_store(), cm_payload(), '1.2.3.4', 1000);
    assert_same(200, $status);
    assert_same('published', $comment['status']);
    $public = cm_public($store, CM_PAGE);
    assert_same(1, count($public));
    assert_same(['name', 'text', 'at'], array_keys($public[0]));
    assert_not_contains('1.2.3.4', json_encode($store));
    assert_same([], cm_public($store, 'fitness/autre-article'));
});

test('commentaires : entrées invalides refusées sans rien écrire', function (): void {
    $bad = [
        ['page' => '../etc/passwd'], ['page' => 'blog/x'], ['page' => 'musculation/'], ['name' => 'a'], ['name' => '<b>x</b>'],
        ['name' => str_repeat('a', 31)], ['name' => " x\ny"], ['text' => 'ok'], ['text' => str_repeat('a ', 700)],
        ['text' => "zero\u{200B}width contenu"], ['text' => "ctrl\x07char contenu"], ['text' => ['x']], ['name' => 12],
    ];
    foreach ($bad as $extra) {
        [$status, $store] = cm_submit(cm_empty_store(), cm_payload($extra), 'ip', 1000);
        assert_same(400, $status, json_encode($extra));
        assert_same([], $store['comments']);
    }
});

test('commentaires : tous les liens et adresses sont refusés, même déguisés', function (): void {
    $links = [
        'Va voir https://exemple.com', 'regarde http://x.fr/a', 'www.exemple.fr super', 'ecris-moi a moi@exemple.com', 'mon site : exemple.com',
        'exemple . com', 'exemple[dot]com', 'exemple (point) fr', 'bit.ly/abc', 'mailto:x', 'EXEMPLE.COM', 'site.ru/promo', 't.me/chaine', '//cdn.example',
    ];
    foreach ($links as $text) {
        [$status] = cm_submit(cm_empty_store(), cm_payload(['text' => "Bonjour, {$text} voilà"]), 'ip', 1000);
        assert_same(422, $status, $text);
    }
    [$status] = cm_submit(cm_empty_store(), cm_payload(['name' => 'site.com']), 'ip', 1000);
    assert_same(422, $status);
    // Pas de faux positif sur du texte normal.
    foreach (['Merci. Très utile, à bientôt.', 'J\'ai fait 3.5 séries puis 4,5 kg de plus', 'Ok.Super mais pas clair : pourquoi 8 à 12 répétitions ?', 'Je fais 10 000 pas.Merci'] as $text) {
        [$status] = cm_submit(cm_empty_store(), cm_payload(['text' => $text]), 'ip', 1000);
        assert_same(200, $status, $text);
    }
});

test('commentaires : un message insultant ou suspect attend la relecture, invisible du public', function (): void {
    foreach (['Quel connard cet auteur', 'T4 gueule', 'c.o.n.n.a.r.d', 'espèce de pu-te', 'va te faire ntm sérieux', 'QUEL ARTICLE ABSOLUMENT NUL SERIEUSEMENT', 'aaaaaa bbbbbbbbb aaaaaaaaaa mmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmm'] as $text) {
        [$status, $store, $comment] = cm_submit(cm_empty_store(), cm_payload(['text' => $text]), 'ip', 1000);
        assert_same(202, $status, $text);
        assert_same('pending', $comment['status']);
        assert_same([], cm_public($store, CM_PAGE));
    }
    [$status, $store] = cm_submit(cm_empty_store(), cm_payload(['text' => 'Combien de séries pour les pectoraux ? Merci d\'avance.']), 'ip', 1000);
    assert_same(200, $status);
});

test('commentaires : pot de miel, envoi trop rapide, doublon et limites de débit', function (): void {
    [$status, $store, $comment] = cm_submit(cm_empty_store(), cm_payload(['website' => 'http://spam']), 'ip', 1000);
    assert_same(200, $status);
    assert_same([], $store['comments']);
    assert_same('pending', $comment['status']);
    assert_same(429, cm_submit(cm_empty_store(), cm_payload(['elapsed' => 500]), 'ip', 1000)[0]);
    assert_same(429, cm_submit(cm_empty_store(), cm_payload(['elapsed' => '9000']), 'ip', 1000)[0]);
    [, $store] = cm_submit(cm_empty_store(), cm_payload(), '1.1.1.1', 1000);
    assert_same(409, cm_submit($store, cm_payload(['name' => 'Autre']), '2.2.2.2', 1100)[0]);
    $store = cm_empty_store();
    foreach (range(1, CM_PER_IP_10MIN) as $n) {
        [$status, $store] = cm_submit($store, cm_payload(['text' => "Commentaire numéro {$n} bien distinct"]), '1.1.1.1', 1000 + $n);
        assert_same(200, $status);
    }
    assert_same(429, cm_submit($store, cm_payload(['text' => 'Un de trop pour cette adresse']), '1.1.1.1', 1100)[0]);
    assert_same(200, cm_submit($store, cm_payload(['text' => 'Une autre adresse peut écrire']), '9.9.9.9', 1100)[0]);
    assert_same(200, cm_submit($store, cm_payload(['text' => 'Dix minutes plus tard, de nouveau possible']), '1.1.1.1', 1000 + 700)[0]);
});

test('commentaires : modération (publier, masquer, supprimer) et empreintes périmées', function (): void {
    [, $store, ] = cm_submit(cm_empty_store(), cm_payload(['text' => 'Quel connard cet auteur']), 'ip', 1000);
    $id = array_key_first($store['comments']);
    [$status, $store] = cm_moderate($store, $id, 'approve');
    assert_same(200, $status);
    assert_same(1, count(cm_public($store, CM_PAGE)));
    [, $store] = cm_moderate($store, $id, 'hide');
    assert_same([], cm_public($store, CM_PAGE));
    assert_same(404, cm_moderate($store, 'zzzzzzzzzzzz', 'hide')[0]);
    assert_same(400, cm_moderate($store, $id, 'explode')[0]);
    [, $store] = cm_moderate($store, $id, 'delete');
    assert_same([], $store['comments']);
    [, $store] = cm_submit(cm_empty_store(), cm_payload(), 'ip', 1000);
    $pruned = cm_prune($store, 1000 + 90000);
    assert_same([], $pruned['rate']);
});

test('commentaires : stockage gardé par « exit », écriture atomique sous verrou, fichier abîmé jamais écrasé', function (): void {
    $file = sys_get_temp_dir() . '/cm-test-' . bin2hex(random_bytes(4)) . '.php';
    try {
        [$status] = cm_update($file, static fn(array $store): array => [...array_slice(cm_submit($store, cm_payload(), 'ip', 1000), 0, 2), null]);
        assert_same(200, $status);
        assert_true(str_starts_with((string) file_get_contents($file), CM_GUARD), 'garde exit absente');
        assert_same(1, count(cm_public(cm_read($file), CM_PAGE)));
        file_put_contents($file, 'contenu abîmé');
        $threw = false;
        try {
            cm_read($file);
        } catch (RuntimeException) {
            $threw = true;
        }
        assert_true($threw, 'un fichier illisible doit lever une exception');
        assert_same('contenu abîmé', file_get_contents($file));
    } finally {
        @unlink($file);
        @unlink($file . '.lock');
    }
});

test('commentaires : le gabarit de l\'article contient l\'espace commentaires et charge son script', function (): void {
    $plan = plan_with_article(article_text());
    $html = implode("\n", $plan['files']);
    assert_contains('id="commentaires"', $html);
    assert_contains('data-page="', $html);
    assert_contains('/assets/commentaires.js?v=', $html);
    assert_contains('/assets/commentaires.css?v=', $html);
});

test('commentaires : réponse signée Gym League et file d\'actions de Claude', function (): void {
    [, $store] = cm_submit(cm_empty_store(), cm_payload(['text' => 'Quel connard cet auteur']), 'ip', 1000);
    $id = array_key_first($store['comments']);
    $queue = sys_get_temp_dir() . '/cm-queue-' . bin2hex(random_bytes(4)) . '.php';
    try {
        file_put_contents($queue, CM_GUARD . json_encode([
            ['id' => $id, 'action' => 'reply', 'reply' => 'Merci pour ta question, voir /nutrition/ pour la suite.'],
            ['id' => 'inconnu', 'action' => 'delete'], ['action' => 'hide'], 'n\'importe quoi',
        ]));
        [$next, $read] = cm_apply_queue($queue, $store, 2000);
        assert_true($read);
        $public = cm_public($next, CM_PAGE);
        assert_same(1, count($public));
        assert_same('Merci pour ta question, voir /nutrition/ pour la suite.', $public[0]['reply']['text']);
        assert_same(2000, $public[0]['reply']['at']);
        [, $next] = cm_moderate($next, $id, 'unreply');
        assert_true(!isset(cm_public($next, CM_PAGE)[0]['reply']));
        assert_same(400, cm_moderate($store, $id, 'reply', '')[0]);
        file_put_contents($queue, CM_GUARD . '[]');
        assert_same(false, cm_apply_queue($queue, $store, 2000)[1]);
    } finally {
        @unlink($queue);
    }
});

test('commentaires : pseudos réservés au propriétaire, commentaire du propriétaire publié', function (): void {
    foreach (['Matthieu', 'matthieu', 'M4tthieu', 'MATTHIEU_admin', 'Admin', 'Gym League', 'gym-league', 'Mathieu', 'Modo'] as $name) {
        assert_same(403, cm_submit(cm_empty_store(), cm_payload(['name' => $name]), 'ip', 1000)[0], $name);
    }
    assert_same(200, cm_submit(cm_empty_store(), cm_payload(['name' => 'Julie']), 'ip', 1000)[0]);
    [$status, $store] = cm_owner_post(cm_empty_store(), CM_PAGE, 'Bonjour à tous, posez vos questions ici.', 1000);
    assert_same(200, $status);
    $public = cm_public($store, CM_PAGE);
    assert_same('Matthieu', $public[0]['name']);
    assert_same(true, $public[0]['owner']);
    assert_same(400, cm_owner_post(cm_empty_store(), 'blog/x', 'texte', 1000)[0]);
});
