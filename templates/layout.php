<?php
/**
 * Gabarit commun.
 *
 * @var array  $config
 * @var array  $page        Données SEO (voir make_page_record)
 * @var string $content     HTML du contenu principal (déjà échappé)
 * @var string $css_version
 * @var array  $asset_versions Empreintes courtes des assets (chemin => 10 caractères)
 * @var bool   $hasGame     Vrai si la sortie contient jeu/index.html : lien « Jouer » avant « Espace membre » ; « Espace membre » toujours présent en dernier
 * @var bool   $hasGames    Vrai si la sortie contient jeux/index.html : le lien devient « Jeux » vers /jeux/
 */
$siteName = $config['site_name'];
?>
<!DOCTYPE html>
<html lang="<?= e($config['lang']) ?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= e($page['title']) ?></title>
<meta name="description" content="<?= e($page['description']) ?>">
<?php if ($page['path'] === '/' && !empty($config['linkavista_verification'])): ?>
<meta name="linkavista" content="<?= e($config['linkavista_verification']) ?>">
<?php endif; ?>
<link rel="canonical" href="<?= e($page['canonical']) ?>">
<meta name="color-scheme" content="light">
<meta name="theme-color" content="#ffffff">
<meta property="og:locale" content="<?= e($config['locale']) ?>">
<meta property="og:site_name" content="<?= e($siteName) ?>">
<meta property="og:type" content="<?= e($page['og_type']) ?>">
<meta property="og:title" content="<?= e($page['title']) ?>">
<meta property="og:description" content="<?= e($page['description']) ?>">
<meta property="og:url" content="<?= e($page['canonical']) ?>">
<?php if ($page['og_image'] !== null): ?>
<meta property="og:image" content="<?= e($page['og_image']) ?>">
<?php endif; ?>
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="<?= e($page['title']) ?>">
<meta name="twitter:description" content="<?= e($page['description']) ?>">
<?php if ($page['og_image'] !== null): ?>
<meta name="twitter:image" content="<?= e($page['og_image']) ?>">
<?php endif; ?>
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/style.css?v=<?= e($css_version) ?>">
<?php foreach ($page['assets']['styles'] as $stylesheet): ?>
<link rel="stylesheet" href="/<?= e($stylesheet) ?>?v=<?= e($asset_versions[$stylesheet] ?? '') ?>">
<?php endforeach; ?>
<?php foreach ($page['assets']['scripts'] as $script): ?>
<script type="module" src="/<?= e($script) ?>?v=<?= e($asset_versions[$script] ?? '') ?>"></script>
<?php endforeach; ?>
<?php foreach ($page['jsonld'] as $block): ?>
<script type="application/ld+json"><?= $block ?></script>
<?php endforeach; ?>
<script src="https://analytics.ahrefs.com/analytics.js" data-key="l0WkQNMLZ4bGXZs4jHpgfA" async></script>
</head>
<body>
<a class="skip-link" href="#gl-contenu">Aller au contenu</a>
<header class="site-header">
  <div class="wrap header-inner">
    <a class="logo" href="/" aria-label="<?= e($siteName) ?>, accueil"><?= e($siteName) ?></a>
<?php /* Case à cocher habillée en menu burger sur téléphone : ouvre le menu sans JavaScript. Masquée sur grand écran. */ ?>
    <input class="nav-toggle" type="checkbox" id="gl-menu" aria-label="Afficher le menu" aria-controls="gl-nav" autocomplete="off">
    <nav id="gl-nav" aria-label="Rubriques">
      <ul class="nav-list">
        <li><a href="/blog/"<?= $page['path'] === '/blog/' ? ' aria-current="page"' : ($page['section'] === 'blog' ? ' aria-current="true"' : '') ?>>Blog</a></li>
<?php foreach ($config['rubriques'] as $key => $rubrique):
    $current = $page['path'] === "/{$key}/" ? ' aria-current="page"' : ($page['section'] === $key ? ' aria-current="true"' : '');
?>
        <li><a href="/<?= e((string) $key) ?>/"<?= $current ?>><?= e($rubrique['label']) ?></a></li>
<?php endforeach; ?>
<?php if (!empty($hasMuscles)): ?>
        <li><a href="/muscles/"<?= $page['path'] === '/muscles/' ? ' aria-current="page"' : ($page['section'] === 'muscles' ? ' aria-current="true"' : '') ?>>Muscles</a></li>
<?php endif; ?>
<?php if (!empty($hasExercises)): ?>
        <li><a href="/exercices/"<?= $page['path'] === '/exercices/' ? ' aria-current="page"' : ($page['section'] === 'exercices' ? ' aria-current="true"' : '') ?>>Exercices</a></li>
<?php endif; ?>
<?php /* « Jouer » : Mes jeux, sur l'espace membre. On s'y connecte, puis on choisit son jeu. */ ?>
<?php if (!empty($hasGames) || !empty($hasGame)): ?>
        <li class="nav-game"><a href="https://app.gymleague.fr/mes-jeux.php">Jouer</a></li>
<?php endif; ?>
        <li class="nav-member"><a href="https://app.gymleague.fr">Espace membre</a></li>
      </ul>
    </nav>
  </div>
</header>
<main id="gl-contenu" tabindex="-1">
<?= $content ?>

</main>
<footer class="site-footer">
  <div class="wrap footer-inner">
    <nav aria-label="Pied de page">
      <ul class="footer-list">
        <li><a href="/blog/">Blog</a></li>
<?php foreach ($config['rubriques'] as $key => $rubrique): ?>
        <li><a href="/<?= e((string) $key) ?>/"><?= e($rubrique['label']) ?></a></li>
<?php endforeach; ?>
<?php if (!empty($hasMuscles)): ?>
        <li><a href="/muscles/">Muscles</a></li>
<?php endif; ?>
<?php if (!empty($hasExercises)): ?>
        <li><a href="/exercices/">Exercices</a></li>
<?php endif; ?>
<?php if (!empty($hasGames) || !empty($hasGame)): ?>
        <li><a href="https://app.gymleague.fr/mes-jeux.php">Jouer</a></li>
<?php endif; ?>
<?php foreach ($config['footer_pages'] as $slug => $label): ?>
        <li><a href="/<?= e((string) $slug) ?>/"><?= e($label) ?></a></li>
<?php endforeach; ?>
      </ul>
    </nav>
    <p class="copyright">© <?= e($siteName) ?></p>
  </div>
</footer>
</body>
</html>
