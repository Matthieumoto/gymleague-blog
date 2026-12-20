<?php

declare(strict_types=1);

// php tests/security/reserved_name.php : pseudos réservés et lettres d'autres alphabets.

require __DIR__ . '/harness.php';
require __DIR__ . '/../../server/api-commentaires/lib.php';

$cases = [
    'Matthieu' => 'latin',
    "\u{043C}\u{0430}tthieu" => 'м et а cyrilliques',
    "matt\u{04BB}ieu" => 'һ cyrillique',
    "\u{0430}dm\u{0456}n" => 'admin cyrillique',
    "gym\u{04CF}eague" => 'ӏ cyrillique',
    "\u{03B1}dmin" => 'α grec',
    "\u{FF2D}\u{FF41}tthieu" => 'pleine largeur',
    "\u{0430}dmin" => 'а cyrillique + latin',
    'M4tth1eu' => 'leet',
];
foreach ($cases as $name => $label) {
    check(cm_name_reserved((string) $name), "réservé : {$label}");
}
foreach (['Julien', 'Sophie', 'Дмитрий', 'Alexandre'] as $name) {
    check(!cm_name_reserved($name), "non réservé : {$name}");
}
sec_done();
