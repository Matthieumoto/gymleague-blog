<?php
/**
 * Accueil.
 *
 * @var array  $config
 * @var string $cards     HTML des cartes des dernières publications
 * @var array  $rubriques Liste de blocs : key, label, description, count
 */
?>
<div class="wrap">
  <section class="hero">
    <p class="eyebrow"><?= e($config['tagline']) ?></p>
    <h1><?= e($config['site_name']) ?></h1>
    <p class="lead"><?= e($config['home_intro']) ?></p>
  </section>

  <section class="section" aria-labelledby="gl-dernieres">
    <p class="eyebrow">À lire</p>
    <h2 id="gl-dernieres">Dernières publications</h2>
<?php if ($cards === ''): ?>
    <p class="empty">Premiers articles bientôt.</p>
<?php else: ?>
    <div class="card-grid">
<?= $cards ?>

    </div>
<?php endif; ?>
  </section>

  <section class="section" aria-labelledby="gl-rubriques">
    <p class="eyebrow">Explorer</p>
    <h2 id="gl-rubriques">Rubriques</h2>
    <div class="rubrique-grid">
<?php foreach ($rubriques as $rubrique): ?>
      <article class="rubrique-block">
        <h3><a href="/<?= e($rubrique['key']) ?>/"><?= e($rubrique['label']) ?></a></h3>
        <p><?= e($rubrique['description']) ?></p>
        <p class="rubrique-count"><?= (int) $rubrique['count'] ?> article<?= $rubrique['count'] > 1 ? 's' : '' ?></p>
      </article>
<?php endforeach; ?>
    </div>
  </section>
</div>
