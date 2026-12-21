<?php

declare(strict_types=1);

// Mini cadre autonome pour tests/security/*.php : aucun réseau, code de sortie non nul si un contrôle échoue.

$GLOBALS['sec_failures'] = 0;

function check(bool $ok, string $label): void
{
    echo ($ok ? 'OK     ' : 'ECHEC  ') . $label . "\n";
    if (!$ok) {
        $GLOBALS['sec_failures']++;
    }
}

function sec_done(): never
{
    exit($GLOBALS['sec_failures'] === 0 ? 0 : 1);
}
