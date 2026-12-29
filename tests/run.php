<?php

declare(strict_types=1);

// Usage : php tests/run.php   (code de sortie 0 si tout passe)

require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/lib.php';
require __DIR__ . '/support.php';

install_strict_error_handler();

require __DIR__ . '/unit_tests.php';
require __DIR__ . '/unit_body_tests.php';
require __DIR__ . '/integration_tests.php';
require __DIR__ . '/security_tests.php';
require __DIR__ . '/output_tests.php';
require __DIR__ . '/quality_tests.php';
require __DIR__ . '/hardening_tests.php';
require __DIR__ . '/outils_tests.php';
require __DIR__ . '/review_fixes_tests.php';
require __DIR__ . '/editorial_tests.php';
require __DIR__ . '/static_tests.php';
require __DIR__ . '/indexnow_tests.php';
require __DIR__ . '/redirects_tests.php';
require __DIR__ . '/seo_tests.php';
require __DIR__ . '/muscles_tests.php';
require __DIR__ . '/exercices_tests.php';
require __DIR__ . '/sponsorise_tests.php';
require __DIR__ . '/jeu_scores_tests.php';
require __DIR__ . '/accueil_tests.php';
require __DIR__ . '/photos_tests.php';
require __DIR__ . '/faq_tests.php';
require __DIR__ . '/commentaires_tests.php';

exit(run_registered_tests());
