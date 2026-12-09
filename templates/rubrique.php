<?php
/**
 * Page de rubrique.
 *
 * @var array  $config
 * @var array  $rubrique key, label, description
 * @var string $cards    HTML des cartes (vide si aucun article)
 */
?>
<div class="wrap">
  <header class="page-header">
    <p class="eyebrow">Rubrique</p>
    <h1><?= e($rubrique['label']) ?></h1>
    <p class="lead"><?= e($rubrique['description']) ?></p>
  </header>
<?php if ($cards === ''): ?>
  <p class="empty">Premiers articles bientôt.</p>
<?php else: ?>
  <div class="card-grid">
<?= $cards ?>

  </div>
<?php endif; ?>
</div>
