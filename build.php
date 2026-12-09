<?php

declare(strict_types=1);

require __DIR__ . '/src/bootstrap.php';

install_strict_error_handler();
exit(run_cli(array_slice($argv, 1), __DIR__));
