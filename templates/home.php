<?php
/**
 * Accueil (landing).
 *
 * @var array      $config
 * @var int        $articleCount Nombre total d'articles publiés
 * @var ?array     $featured  Article à la une (le plus récent)
 * @var string     $cards     HTML des cartes des publications suivantes
 * @var list<array> $tools    Outils reliés à un article : id, label, url, article_title
 * @var array      $rubriques Blocs : key, label, description, count
 * @var bool       $hasGame   Vrai si /jeu/ existe
 * @var array      $photos    Photos par emplacement (hero, appli, pourquoi, rubriques) : src, srcset, width, height, alt, credit, credit_url
 */
$photo = static function (string $slot, string $sizes, string $class, bool $priority = false) use ($photos): string {
    $p = $photos[$slot] ?? null;
    if ($p === null) {
        return '';
    }
    $loading = $priority ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"';

    return '<img class="' . e($class) . '" src="' . e($p['src']) . '" srcset="' . e($p['srcset']) . '" sizes="' . e($sizes)
        . '" width="' . (int) $p['width'] . '" height="' . (int) $p['height'] . '" alt="' . e($p['alt']) . '" ' . $loading . '>';
};
$heroPhoto = $photo('hero', '(min-width: 1024px) 50vw, 100vw', 'hero-photo', true);
?>
<div class="wrap">
  <section class="hero-landing" aria-labelledby="gl-accueil-titre">
    <div class="hero-texte">
      <p class="eyebrow"><?= e($config['tagline']) ?></p>
      <h1 id="gl-accueil-titre">Progresse en salle, chiffres à l'appui</h1>
      <p class="lead">Gym League réunit une application gratuite pour suivre tes séances, des outils de calcul, un jeu et des articles qui citent leurs sources.</p>
      <p class="cta-groupe">
        <a class="cta" href="https://app.gymleague.fr">Ouvrir l'application</a>
        <a class="cta-secondaire" href="/blog/">Lire le blog</a>
      </p>
    </div>
<?php if ($heroPhoto !== ''): ?>
    <div class="hero-media"><?= $heroPhoto ?></div>
<?php endif; ?>
  </section>

  <ul class="stats" aria-label="Gym League en chiffres">
    <li><strong><?= (int) $articleCount ?></strong> articles, chacun avec ses sources</li>
<?php if ($tools !== []): ?>
    <li><strong><?= count($tools) ?></strong> outil<?= count($tools) > 1 ? 's' : '' ?> gratuit<?= count($tools) > 1 ? 's' : '' ?>, calcul dans ton navigateur</li>
<?php endif; ?>
    <li><strong>1</strong> application gratuite pour suivre tes séances</li>
  </ul>

  <section class="section" aria-labelledby="gl-dernieres">
    <p class="eyebrow">À lire</p>
    <h2 id="gl-dernieres">Dernières publications</h2>
<?php if ($featured === null): ?>
    <p class="empty">Premiers articles bientôt.</p>
<?php else:
    $featuredUrl = "/{$featured['rubrique']}/{$featured['slug']}/";
?>
    <article class="a-la-une">
      <div class="a-la-une-media">
        <img src="<?= e($featuredUrl . $featured['image']) ?>" alt="<?= e($featured['image_alt']) ?>" width="800" height="450" decoding="async">
      </div>
      <div class="a-la-une-corps">
        <p class="card-rubrique"><?= e($config['rubriques'][$featured['rubrique']]['label']) ?><?= empty($featured['sponsored']) ? '' : ' · Article sponsorisé' ?></p>
        <h3 class="a-la-une-titre"><a href="<?= e($featuredUrl) ?>"><?= e($featured['title']) ?></a></h3>
        <p><?= e($featured['description']) ?></p>
        <p class="card-date"><time datetime="<?= e($featured['date']) ?>"><?= e(french_date($featured['date'])) ?></time> · <?= (int) $featured['reading_minutes'] ?> min de lecture</p>
      </div>
    </article>
<?php if ($cards !== ''): ?>
    <div class="card-grid">
<?= $cards ?>

    </div>
<?php endif; ?>
    <p class="voir-tout"><a href="/blog/">Tous les articles du blog</a></p>
<?php endif; ?>
  </section>

<?php if ($tools !== []): ?>
  <section class="section" aria-labelledby="gl-outils">
    <p class="eyebrow">Outils gratuits</p>
    <h2 id="gl-outils">Calcule, puis progresse</h2>
    <p class="lead">Chaque outil se trouve dans l'article qui explique ses repères. Le calcul se fait dans ton navigateur : rien n'est envoyé.</p>
    <ul class="outil-grid">
<?php foreach ($tools as $tool): ?>
      <li class="outil-carte">
        <h3><?= e($tool['label']) ?></h3>
        <p class="outil-article">Dans l'article : <?= e($tool['article_title']) ?></p>
        <a class="cta-secondaire" href="<?= e($tool['url']) ?>">Utiliser l'outil<span class="visually-hidden"> : <?= e($tool['label']) ?></span></a>
      </li>
<?php endforeach; ?>
    </ul>
  </section>

<?php endif; ?>
  <section class="section bloc-appli" aria-labelledby="gl-appli">
    <div class="bloc-texte">
      <p class="eyebrow">L'application</p>
      <h2 id="gl-appli">Suis tes séances, vois où tu progresses</h2>
      <p>Tu enregistres tes séances, tu obtiens un score et un rang pour chaque muscle, et tu te compares au classement ou à tes amis. Le but est simple : savoir si tu progresses vraiment, muscle par muscle.</p>
      <p>Les profils sont privés par défaut et tu choisis ce que les autres voient. Le service est réservé aux personnes de 15 ans ou plus.</p>
      <p class="cta-groupe">
        <a class="cta" href="https://app.gymleague.fr">Ouvrir l'application</a>
        <a class="cta-secondaire" href="https://app.gymleague.fr/simulateur.php">Essayer le simulateur de rang</a>
      </p>
    </div>
<?php $appPhoto = $photo('appli', '(min-width: 1024px) 40vw, 100vw', 'bloc-photo'); if ($appPhoto !== ''): ?>
    <div class="bloc-media"><?= $appPhoto ?></div>
<?php endif; ?>
  </section>

<?php if ($hasGame): ?>
  <section class="section bloc-jeu" aria-labelledby="gl-jeu">
    <div class="bloc-media">
      <img class="bloc-affiche" src="/jeu/affiche.png" alt="Capture du jeu Bench Clicker : un personnage fait du développé couché dans un garage" width="750" height="1000" loading="lazy" decoding="async">
    </div>
    <div class="bloc-texte">
      <p class="eyebrow">Le jeu</p>
      <h2 id="gl-jeu">Bench Clicker, le développé couché dans ton navigateur</h2>
      <p>Clique pour pousser la barre, ajoute des disques, engage un coach et fais évoluer ta salle. Ta partie est enregistrée sur ton compte Gym League gratuit, et un classement facultatif te permet de te comparer avec un pseudo.</p>
      <p class="cta-groupe"><a class="cta" href="https://app.gymleague.fr/mes-jeux.php">Jouer</a><?php if (!empty($hasGames)): ?> <a href="/jeux/">Tous les jeux</a><?php endif; ?></p>
    </div>
  </section>

<?php endif; ?>
  <section class="section" aria-labelledby="gl-rubriques">
    <p class="eyebrow">Explorer</p>
    <h2 id="gl-rubriques">Rubriques</h2>
    <div class="rubrique-grid">
<?php foreach ($rubriques as $rubrique): ?>
      <article class="rubrique-block">
<?= $photo($rubrique['key'], '(min-width: 1024px) 22rem, 100vw', 'rubrique-photo') ?>
        <h3><a href="/<?= e($rubrique['key']) ?>/"><?= e($rubrique['label']) ?></a></h3>
        <p><?= e($rubrique['description']) ?></p>
        <p class="rubrique-count"><?= (int) $rubrique['count'] ?> article<?= $rubrique['count'] > 1 ? 's' : '' ?></p>
      </article>
<?php endforeach; ?>
    </div>
  </section>

  <section class="section pourquoi" aria-labelledby="gl-pourquoi">
    <div class="bloc-texte">
      <p class="eyebrow">Pourquoi Gym League</p>
      <h2 id="gl-pourquoi">Des repères chiffrés, des sources, et un outil pour mesurer</h2>
      <p>Quand on s'entraîne, on veut savoir si on avance. Les conseils ne manquent pas, les chiffres vérifiables sont plus rares. J'ai créé Gym League pour réunir au même endroit des repères sourcés et de quoi mesurer sa progression.</p>
      <p>Les articles sont rédigés avec l'aide d'outils d'intelligence artificielle, à partir de sources citées en bas de chaque page, puis relus. L'application, les outils et le jeu sont gratuits.</p>
      <p class="signature">— <?= e($config['author']) ?>, <a href="/a-propos/">en savoir plus sur le site</a></p>
    </div>
<?php $whyPhoto = $photo('pourquoi', '(min-width: 1024px) 40vw, 100vw', 'bloc-photo'); if ($whyPhoto !== ''): ?>
    <div class="bloc-media"><?= $whyPhoto ?></div>
<?php endif; ?>
  </section>
<?php
$credits = [];
foreach ($photos as $p) {
    $credits[$p['credit_url']] = $p['credit'];
}
if ($credits !== []): ?>

  <p class="credits">Photos :
<?php $i = 0; foreach ($credits as $url => $name): ?>
    <a href="<?= e((string) $url) ?>" rel="noopener"><?= e($name) ?></a><?= ++$i < count($credits) ? ',' : '.' ?>
<?php endforeach; ?>
  </p>
<?php endif; ?>
</div>
