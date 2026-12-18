<?php
/**
 * Page d'article.
 *
 * @var array  $config
 * @var array  $article
 * @var string $body          Corps de l'article, outils injectés (HTML de confiance)
 * @var array  $rubrique      key, label, description
 * @var string $related_cards HTML des cartes "Dans la même rubrique" (vide si aucune)
 */
$rubriqueUrl = '/' . $rubrique['key'] . '/';
?>
<div class="wrap">
  <nav class="breadcrumb" aria-label="Fil d'Ariane">
    <ol>
      <li><a href="/">Accueil</a> <span aria-hidden="true">›</span></li>
      <li><a href="<?= e($rubriqueUrl) ?>"><?= e($rubrique['label']) ?></a> <span aria-hidden="true">›</span></li>
      <li aria-current="page"><?= e($article['title']) ?></li>
    </ol>
  </nav>

  <article class="article">
    <div class="article-inner">
      <header class="article-header">
        <p class="eyebrow"><?= e($rubrique['label']) ?></p>
        <h1><?= e($article['title']) ?></h1>
<?php if (!empty($article['sponsored'])): ?>
        <p class="article-meta"><span><strong>Article sponsorisé</strong> : contenu payé par un annonceur, liens commerciaux.</span></p>
<?php endif; ?>
        <p class="article-meta">
          <span>Publié le <time datetime="<?= e($article['date']) ?>"><?= e(french_date($article['date'])) ?></time></span>
          <span>Mis à jour le <time datetime="<?= e($article['updated']) ?>"><?= e(french_date($article['updated'])) ?></time></span>
          <span><?= (int) $article['reading_minutes'] ?> min de lecture</span>
        </p>
      </header>
      <figure class="cover">
        <img src="<?= e($article['image']) ?>" alt="<?= e($article['image_alt']) ?>" width="1200" height="675">
      </figure>
      <div class="prose">
<?= $body ?>

      </div>
      <p class="article-meta article-author">Par <a href="/a-propos/" rel="author"><?= e($config['author']) ?></a></p>
    </div>
  </article>
<?php if ($related_cards !== ''): ?>

  <section class="section related" aria-labelledby="gl-meme-rubrique">
    <p class="eyebrow"><?= e($rubrique['label']) ?></p>
    <h2 id="gl-meme-rubrique">Dans la même rubrique</h2>
    <div class="card-grid">
<?= $related_cards ?>

    </div>
  </section>
<?php endif; ?>
</div>
