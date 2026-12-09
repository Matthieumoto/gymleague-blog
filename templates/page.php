<?php
/**
 * Page statique (mentions légales, à propos).
 *
 * @var array $config
 * @var array $page slug, title, description, body
 */
?>
<div class="wrap">
  <article class="article">
    <div class="article-inner">
      <header class="article-header">
        <p class="eyebrow"><?= e($config['site_name']) ?></p>
        <h1><?= e($page['title']) ?></h1>
      </header>
      <div class="prose">
<?= $page['body'] ?>

      </div>
    </div>
  </article>
</div>
