<?php
/**
 * Carte d'article (listes) : image, rubrique, titre, date.
 *
 * @var array $config
 * @var array $article
 * @var int   $level   Niveau du titre (2 ou 3)
 */
$url = "/{$article['rubrique']}/{$article['slug']}/";
$label = $config['rubriques'][$article['rubrique']]['label'];
?>
<article class="card">
  <div class="card-media">
    <img src="<?= e($url . $article['image']) ?>" alt="<?= e($article['image_alt']) ?>" width="800" height="450" loading="lazy" decoding="async">
  </div>
  <div class="card-body">
    <p class="card-rubrique"><?= e($label) ?><?= empty($article['sponsored']) ? '' : ' · Article sponsorisé' ?></p>
    <h<?= $level ?> class="card-title"><a href="<?= e($url) ?>"><?= e($article['title']) ?></a></h<?= $level ?>>
    <p class="card-date"><time datetime="<?= e($article['date']) ?>"><?= e(french_date($article['date'])) ?></time></p>
  </div>
</article>
