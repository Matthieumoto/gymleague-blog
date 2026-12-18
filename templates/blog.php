<?php
/**
 * Blog : tous les articles, paginés.
 *
 * @var array  $config
 * @var array  $blogPage {number, path, articles, total}
 * @var string $cards    HTML des cartes (titres h2)
 */
$number = $blogPage['number'];
$total = $blogPage['total'];
?>
<div class="wrap">
  <header class="page-header">
    <p class="eyebrow">Blog</p>
    <h1><?= $number > 1 ? 'Blog, page ' . (int) $number : 'Tous les articles' ?></h1>
    <p class="lead">Musculation, fitness et nutrition : chaque article cite ses sources.</p>
    <ul class="blog-rubriques">
<?php foreach ($config['rubriques'] as $key => $rubrique): ?>
      <li><a href="/<?= e((string) $key) ?>/"><?= e($rubrique['label']) ?></a></li>
<?php endforeach; ?>
    </ul>
  </header>

<?php if ($cards === ''): ?>
  <p class="empty">Premiers articles bientôt.</p>
<?php else: ?>
  <div class="card-grid">
<?= $cards ?>

  </div>
<?php endif; ?>
<?php if ($total > 1): ?>

  <nav class="pagination" aria-label="Pagination">
<?php if ($number > 1): ?>
    <a rel="prev" href="<?= e(blog_page_path($number - 1)) ?>">Précédent</a>
<?php endif; ?>
<?php for ($n = 1; $n <= $total; $n++): ?>
<?php if ($n === $number): ?>
    <span aria-current="page"><?= $n ?></span>
<?php else: ?>
    <a href="<?= e(blog_page_path($n)) ?>"><?= $n ?></a>
<?php endif; ?>
<?php endfor; ?>
<?php if ($number < $total): ?>
    <a rel="next" href="<?= e(blog_page_path($number + 1)) ?>">Suivant</a>
<?php endif; ?>
  </nav>
<?php endif; ?>
</div>
