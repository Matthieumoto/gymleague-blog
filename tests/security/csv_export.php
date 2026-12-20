<?php

declare(strict_types=1);

// php tests/security/csv_export.php : neutralisation des formules dans l'export CSV.

require __DIR__ . '/harness.php';
require __DIR__ . '/../../growth/src/lib.php';

foreach (['=HYPERLINK("http://x","a")', '+1+1', '-2+3', '@SUM(A1)', "\t=1", "\r=1"] as $cell) {
    $out = csv_safe($cell);
    check(is_string($out) && $out[0] === "'" && substr($out, 1) === $cell, 'préfixé : ' . json_encode($cell));
}
foreach (['Club Atlas', 'a=b', '12', 'non disponible', ''] as $cell) {
    check(csv_safe($cell) === $cell, 'inchangé : ' . json_encode($cell));
}
check(csv_safe(42) === 42 && csv_safe(null) === null, 'valeurs non texte inchangées');
sec_done();
