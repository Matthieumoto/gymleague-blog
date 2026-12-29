<?php
/**
 * Page de rubrique.
 *
 * @var array  $config
 * @var array  $rubrique key, label, description ; facultatifs : intro (paragraphes), lien (page du site) et app (page de l'application) : chemin, texte
 * @var list<array{url: string, title: string, why: string}> $selection articles conseillés, déjà publiés
 * @var string $cards    HTML des cartes (vide si aucun article)
 */
?>
<div class="wrap">
  <header class="page-header">
    <p class="eyebrow">Rubrique</p>
    <h1><?= e($rubrique['label']) ?></h1>
    <p class="lead"><?= e($rubrique['description']) ?></p>
  </header>
<?php if (!empty($rubrique['intro'])): ?>
  <div class="rubrique-intro prose">
<?php foreach ($rubrique['intro'] as $paragraph): ?>
    <p><?= e($paragraph) ?></p>
<?php endforeach; ?>
<?php if ($selection !== []): ?>
    <h2>Par où commencer</h2>
    <ul>
<?php foreach ($selection as $item): ?>
      <li><a href="<?= e($item['url']) ?>"><?= e($item['title']) ?></a><br><?= e($item['why']) ?></li>
<?php endforeach; ?>
    </ul>
<?php endif; ?>
<?php if (!empty($rubrique['lien'])): ?>
    <p>Tu cherches un exercice précis ? <a href="<?= e($rubrique['lien']['chemin']) ?>"><?= e($rubrique['lien']['texte']) ?></a>.</p>
<?php endif; ?>
<?php if (!empty($rubrique['app'])): ?>
    <p>Dans l'application gratuite : <a href="https://app.gymleague.fr<?= e($rubrique['app']['chemin']) ?>"><?= e($rubrique['app']['texte']) ?></a>.</p>
<?php endif; ?>
  </div>
<?php endif; ?>
<?php if ($cards === ''): ?>
  <p class="empty">Premiers articles bientôt.</p>
<?php else: ?>
<?php if (!empty($rubrique['intro'])): ?>
  <h2 class="rubrique-all">Tous les articles</h2>
<?php endif; ?>
  <div class="card-grid">
<?= $cards ?>

  </div>
<?php endif; ?>
</div>
