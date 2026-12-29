<?php
/**
 * Fiche d'un exercice.
 *
 * @var array  $config
 * @var string $slug
 * @var array  $exercise données de donnees/exercices/
 * @var array<string, string> $names muscle => nom
 * @var array<string, array>  $near  exercices proches (slug => données)
 * @var list<array{0: string, 1: string}> $sources
 * @var string $date
 * @var string $player lecteur 3D (HTML)
 */
$muscleLinks = static fn(array $slugs): string => implode(', ', array_map(static fn(string $key): string => '<a href="' . e(MUSCLES_PATH . $key) . '/">' . e(mb_strtolower($names[$key])) . '</a>', $slugs));
?>
<div class="wrap">
  <nav class="breadcrumb" aria-label="Fil d'Ariane">
    <ol>
      <li><a href="/">Accueil</a> <span aria-hidden="true">›</span></li>
      <li><a href="<?= e(EXERCISES_PATH) ?>">Exercices</a> <span aria-hidden="true">›</span></li>
      <li aria-current="page"><?= e($exercise['nom']) ?></li>
    </ol>
  </nav>

  <article class="article">
    <div class="article-inner">
      <header class="article-header">
        <p class="eyebrow">Exercices</p>
        <h1><?= e($exercise['nom']) ?> : le mouvement en 3D</h1>
        <p class="article-meta">
          <span>Par <a href="/a-propos/" rel="author"><?= e($config['author']) ?></a></span>
          <span>Mis à jour le <time datetime="<?= e($date) ?>"><?= e(french_date($date)) ?></time></span>
        </p>
      </header>
      <div class="prose">
        <p><mark><?= e($exercise['reponse']) ?></mark></p>
<?= $player ?>

        <table class="fiche-exercice">
          <tbody>
            <tr><th scope="row">Muscles principaux</th><td><?= $muscleLinks($exercise['principaux']) ?></td></tr>
<?php if ($exercise['secondaires'] !== []): ?>
            <tr><th scope="row">Muscles qui aident</th><td><?= $muscleLinks($exercise['secondaires']) ?></td></tr>
<?php endif; ?>
            <tr><th scope="row">Matériel</th><td><?= e($exercise['materiel']) ?></td></tr>
          </tbody>
        </table>

        <h2>Comment faire, étape par étape</h2>
        <ol>
<?php foreach ($exercise['etapes'] as $step): ?>
          <li><?= e($step) ?></li>
<?php endforeach; ?>
        </ol>
        <div class="positions">
          <figure><img src="/assets/exercices/<?= e($slug) ?>-1.webp" alt="<?= e($exercise['nom']) ?>, position de départ" width="800" height="800" loading="lazy" decoding="async"><figcaption>Départ</figcaption></figure>
          <figure><img src="/assets/exercices/<?= e($slug) ?>-2.webp" alt="<?= e($exercise['nom']) ?>, fin du mouvement" width="800" height="800" loading="lazy" decoding="async"><figcaption>Bout du mouvement</figcaption></figure>
        </div>

        <h2>Les erreurs à éviter</h2>
        <ul>
<?php foreach ($exercise['erreurs'] as [$error, $fix]): ?>
          <li><strong><?= e($error) ?>.</strong> <?= e($fix) ?></li>
<?php endforeach; ?>
        </ul>

        <h2 id="faq">Questions fréquentes</h2>
<?php foreach ($exercise['faq'] as [$question, $answer]): ?>
        <h3><?= e($question) ?></h3>
        <p><?= e($answer) ?></p>
<?php endforeach; ?>

        <h2>Suivre ta progression</h2>
        <p>Quand tu atteins le haut de ta fourchette de répétitions, monte un peu la charge : c'est la <a href="/musculation/double-progression-musculation/">double progression</a>. Pour situer ton niveau, regarde <a href="<?= e(MUSCLES_APP_URL . "/exercices/{$exercise['app']}.php") ?>">le barème <?= e(mb_strtolower($exercise['nom'])) ?> dans l'application Gym League</a>.</p>

        <h2>Exercices proches</h2>
        <ul>
<?php foreach ($near as $key => $other): ?>
          <li><a href="<?= e(EXERCISES_PATH . $key) ?>/"><?= e($other['nom']) ?></a></li>
<?php endforeach; ?>
        </ul>
<?php if ($sources !== []): ?>

        <h2>Sources</h2>
        <ol class="sources">
<?php foreach ($sources as [$url, $reference]): ?>
          <li><a href="<?= e($url) ?>" rel="noopener noreferrer"><?= e($reference) ?></a></li>
<?php endforeach; ?>
        </ol>
<?php endif; ?>
        <p><small>Cette page ne remplace pas l'avis d'un professionnel de santé. Arrête l'exercice en cas de douleur.</small></p>
      </div>
    </div>
  </article>
</div>
