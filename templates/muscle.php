<?php
/**
 * Page d'un muscle.
 *
 * @var array  $config
 * @var string $slug
 * @var array  $muscle     données de donnees/muscles/
 * @var array  $neighbours muscles du même groupe (slug => muscle)
 * @var list<array{0: string, 1: string}> $sources url, référence
 * @var list<array> $links articles liés
 * @var string $date       AAAA-MM-JJ
 * @var array<string, array{slug: string, exercise: array}> $sheets fiches du blog, par nom de fichier dans l'application
 * @var string $player     lecteur 3D du premier exercice (HTML), vide sans fiche
 */
?>
<div class="wrap">
  <nav class="breadcrumb" aria-label="Fil d'Ariane">
    <ol>
      <li><a href="/">Accueil</a> <span aria-hidden="true">›</span></li>
      <li><a href="<?= e(MUSCLES_PATH) ?>">Muscles</a> <span aria-hidden="true">›</span></li>
      <li aria-current="page"><?= e($muscle['nom']) ?></li>
    </ol>
  </nav>

  <article class="article">
    <div class="article-inner">
      <header class="article-header">
        <p class="eyebrow">Muscles</p>
        <h1><?= e($muscle['h1']) ?></h1>
        <p class="article-meta">
          <span>Par <a href="/a-propos/" rel="author"><?= e($config['author']) ?></a></span>
          <span>Mis à jour le <time datetime="<?= e($date) ?>"><?= e(french_date($date)) ?></time></span>
        </p>
      </header>
      <div class="prose">
        <p><mark><?= e($muscle['reponse']) ?></mark></p>
        <figure class="muscle-figure"><img src="/assets/muscles/<?= e($slug) ?>.webp" alt="Corps humain avec la zone « <?= e($muscle['nom']) ?> » mise en évidence" width="840" height="1050"></figure>

<?= $player ?>
        <h2>Les exercices utiles</h2>
        <table>
          <thead><tr><th>Exercice</th><th>Pourquoi</th><th>Exécution</th></tr></thead>
          <tbody>
<?php foreach ($muscle['exercices'] as [$sheet, $name, $why, $how]): ?>
            <tr><td><?php if ($sheet !== null): ?><a href="<?= e(isset($sheets[$sheet]) ? EXERCISES_PATH . $sheets[$sheet]['slug'] . '/' : MUSCLES_APP_URL . "/exercices/{$sheet}.php") ?>"><?= e($name) ?></a><?php else: ?><?= e($name) ?><?php endif; ?></td><td><?= e($why) ?></td><td><?= e($how) ?></td></tr>
<?php endforeach; ?>
          </tbody>
        </table>

        <h2><?= e($muscle['etude']['question']) ?></h2>
<?php foreach ($muscle['etude']['textes'] as $paragraph): ?>
        <p><?= e($paragraph) ?></p>
<?php endforeach; ?>

        <h2>Exemple de séance</h2>
        <table>
          <thead><tr><th>Exercice</th><th>Séries × répétitions</th><th>Repos</th></tr></thead>
          <tbody>
<?php foreach ($muscle['seance'] as [$name, $sets, $rest]): ?>
            <tr><td><?= e($name) ?></td><td><?= e($sets) ?></td><td><?= e($rest) ?></td></tr>
<?php endforeach; ?>
          </tbody>
        </table>
        <p>C'est un exemple de Gym League, pas un programme testé en étude. Quand tu atteins le haut de la fourchette sur toutes les séries, monte la charge : c'est la <a href="/musculation/double-progression-musculation/">double progression</a>.</p>
<?php if (in_array('volume', $muscle['sources'], true)): ?>
        <p>Ajoute des séries au fil des semaines si tu récupères bien. Une analyse regroupant plusieurs essais relie un plus grand nombre de séries par semaine à un gain de muscle plus grand.</p>
<?php endif; ?>

        <h2>À quoi sert ce muscle</h2>
<?php foreach ($muscle['role'] as $paragraph): ?>
        <p><?= e($paragraph) ?></p>
<?php endforeach; ?>

        <h2>Les erreurs qui freinent</h2>
        <ul>
<?php foreach ($muscle['erreurs'] as [$error, $fix]): ?>
          <li><strong><?= e($error) ?>.</strong> <?= e($fix) ?></li>
<?php endforeach; ?>
        </ul>

        <h2>Où te situes-tu ?</h2>
        <p><?= e($muscle['repere']) ?> Ce barème est un repère interne, pas une norme scientifique.</p>
        <p><a href="<?= e(muscle_app_url($slug)) ?>">Voir le détail du score <?= e(mb_strtolower($muscle['nom'])) ?> dans l'application</a>.</p>

        <h2 id="faq">Questions fréquentes</h2>
<?php foreach ($muscle['faq'] as [$question, $answer]): ?>
        <h3><?= e($question) ?></h3>
        <p><?= e($answer) ?></p>
<?php endforeach; ?>

        <h2>À lire ensuite</h2>
        <ul>
<?php foreach ($links as $article): ?>
          <li><a href="<?= e(article_path($article)) ?>"><?= e($article['title']) ?></a></li>
<?php endforeach; ?>
<?php foreach ($neighbours as $key => $other): ?>
          <li><a href="<?= e(MUSCLES_PATH . $key) ?>/"><?= e($other['h1']) ?></a></li>
<?php endforeach; ?>
        </ul>

        <h2>Sources</h2>
        <p>Résumés lus sur PubMed. Cette page ne remplace pas l'avis d'un professionnel de santé.</p>
        <ol class="sources">
<?php foreach ($sources as [$url, $reference]): ?>
          <li><a href="<?= e($url) ?>" rel="noopener noreferrer"><?= e($reference) ?></a></li>
<?php endforeach; ?>
        </ol>
      </div>
    </div>
  </article>
</div>
