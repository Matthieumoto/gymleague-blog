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
          <span>Par <a href="/a-propos/"><?= e($config['author']) ?></a></span>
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

  <section class="section comments" id="commentaires" aria-labelledby="gl-commentaires" data-page="<?= e($article['rubrique'] . '/' . $article['slug']) ?>">
    <div class="comments-inner">
      <h2 id="gl-commentaires">Commentaires</h2>
      <p class="comments-intro">Une question, un retour d'expérience ? Écris-le ici. Les liens sont refusés, et les messages suspects sont relus avant publication.</p>
      <div id="gl-comments-list" class="comments-list" aria-live="polite">
        <p class="comments-empty">Chargement des commentaires…</p>
      </div>
      <noscript><p class="comments-empty">Active JavaScript pour lire et écrire des commentaires.</p></noscript>
      <form id="gl-comment-form" class="comment-form" action="#" method="post" hidden>
        <h3 class="comment-form-title">Laisser un commentaire</h3>
        <p class="comment-field">
          <label for="gl-comment-name">Pseudo</label>
          <input id="gl-comment-name" name="name" type="text" maxlength="30" autocomplete="nickname" required>
        </p>
        <p class="comment-field">
          <label for="gl-comment-text">Ton message</label>
          <textarea id="gl-comment-text" name="text" rows="5" minlength="5" maxlength="1200" required></textarea>
        </p>
        <p class="comment-field comment-trap" aria-hidden="true">
          <label for="gl-comment-website">Ne pas remplir ce champ</label>
          <input id="gl-comment-website" name="website" type="text" tabindex="-1" autocomplete="off">
        </p>
        <p class="comment-note">Ni lien ni e-mail. Ton pseudo et ton message sont publics. Voir les <a href="/mentions-legales/#commentaires">données conservées</a>.</p>
        <p class="comment-actions">
          <button type="submit" class="button">Publier le commentaire</button>
          <span id="gl-comment-status" class="comment-status" role="status"></span>
        </p>
      </form>
    </div>
  </section>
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
