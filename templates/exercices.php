<?php
/**
 * Accueil de la section Exercices.
 *
 * @var array<string, array<string, array>> $groups fichier => (slug => exercice)
 * @var array<string, string>               $labels fichier => titre du groupe
 * @var array<string, string>               $names  muscle => nom
 */
?>
<div class="wrap">
  <header class="page-header">
    <p class="eyebrow">Exercices</p>
    <h1><?= e(EXERCISES_TITLE) ?></h1>
    <p class="lead">Choisis un exercice. Le mannequin fait le mouvement, et les muscles qui travaillent s'allument en orange.</p>
  </header>
<?php foreach ($groups as $file => $exercises): ?>
  <section class="muscle-group" aria-labelledby="gl-<?= e($file) ?>">
    <h2 id="gl-<?= e($file) ?>"><?= e($labels[$file]) ?></h2>
    <ul class="muscle-grid">
<?php foreach ($exercises as $slug => $exercise): ?>
      <li class="muscle-card">
        <img src="/assets/exercices/<?= e((string) $slug) ?>-2.webp" alt="" width="800" height="800" loading="lazy" decoding="async">
        <h3><a href="<?= e(EXERCISES_PATH . $slug) ?>/"><?= e($exercise['nom']) ?></a></h3>
        <p><?= e(implode(', ', array_map(static fn(string $key): string => $names[$key], $exercise['principaux']))) ?></p>
      </li>
<?php endforeach; ?>
    </ul>
  </section>
<?php endforeach; ?>
  <div class="rubrique-intro prose">
    <h2>Par où commencer</h2>
    <p>Choisis un exercice par grand geste : pousser, tirer, plier les jambes. Apprends-le avec une charge légère, puis monte par paliers avec la <a href="/musculation/double-progression-musculation/">double progression</a>.</p>
    <p>Tu veux partir du muscle plutôt que du mouvement ? Passe par les <a href="/muscles/">exercices muscle par muscle</a>.</p>
    <p><small>Modèle anatomique adapté de <a href="https://www.z-anatomy.com/" rel="noopener noreferrer">Z-Anatomy</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.fr" rel="license noopener noreferrer">CC BY-SA 4.0</a>.</small></p>
  </div>
</div>
