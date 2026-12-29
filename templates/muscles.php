<?php
/**
 * Accueil de la section Muscles.
 *
 * @var array<string, array<string, array>> $groups fichier => (slug => muscle)
 * @var array<string, string>               $labels fichier => titre du groupe
 */
?>
<div class="wrap">
  <header class="page-header">
    <p class="eyebrow">Muscles</p>
    <h1><?= e(MUSCLES_TITLE) ?></h1>
    <p class="lead">Choisis un muscle. Chaque page donne les exercices utiles, leur exécution, une séance type et ce que disent les études.</p>
  </header>
<?php foreach ($groups as $file => $muscles): ?>
  <section class="muscle-group" aria-labelledby="gl-<?= e($file) ?>">
    <h2 id="gl-<?= e($file) ?>"><?= e($labels[$file]) ?></h2>
    <ul class="muscle-grid">
<?php foreach ($muscles as $slug => $muscle): ?>
      <li class="muscle-card">
        <img src="/assets/muscles/<?= e((string) $slug) ?>-sm.webp" alt="" width="256" height="320" loading="lazy" decoding="async">
        <h3><a href="<?= e(MUSCLES_PATH . $slug) ?>/"><?= e($muscle['nom']) ?></a></h3>
        <p><?= e($muscle['accroche']) ?></p>
      </li>
<?php endforeach; ?>
    </ul>
  </section>
<?php endforeach; ?>
  <div class="rubrique-intro prose">
    <h2>Comment organiser ta semaine</h2>
    <p>Répartis les séries de chaque muscle sur deux jours plutôt qu'un seul. La page <a href="/fitness/combien-de-seances-par-semaine/">combien de séances par semaine</a> t'aide à fixer ton rythme.</p>
    <p>Ensuite, fais monter tes charges par paliers avec la <a href="/musculation/double-progression-musculation/">double progression</a>.</p>
    <p>Tu veux situer ton niveau muscle par muscle ? L'<a href="https://app.gymleague.fr/muscles/">application gratuite Gym League</a> calcule un score à partir de tes performances.</p>
    <p><small>Modèle anatomique adapté de <a href="https://www.z-anatomy.com/" rel="noopener noreferrer">Z-Anatomy</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.fr" rel="license noopener noreferrer">CC BY-SA 4.0</a>.</small></p>
  </div>
</div>
