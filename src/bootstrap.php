<?php

declare(strict_types=1);

foreach ([
    'util', 'errors', 'frontmatter', 'validate_meta', 'html_scan', 'outils', 'faq', 'validate_body', 'validate_structure',
    'domain_policy', 'validate_article', 'placeholders', 'svg_validate', 'validate_assets', 'raster_clean',
    'photos', 'transform', 'content_fs', 'content', 'content_pages', 'content_checks', 'seo', 'render', 'sitemap',
    'accueil', 'manifest', 'indexnow', 'output_guard', 'output', 'config_check', 'static_files', 'redirects', 'muscles', 'exercices', 'builder', 'cli',
] as $module) {
    require_once __DIR__ . '/' . $module . '.php';
}
