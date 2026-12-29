<?php
/**
 * Lecteur 3D d'un exercice. Sans JavaScript, il reste l'image de fin de mouvement.
 *
 * @var string $slug
 * @var array  $exercise
 * @var string $engine moteur (adresse versionnée)
 * @var string $body   corps 3D (adresse versionnée)
 * @var bool   $lazy   image sous le premier écran
 */
?>
        <figure class="lecteur" data-lecteur="<?= e($exercise['app']) ?>" data-moteur="<?= e($engine) ?>" data-corps="<?= e($body) ?>">
          <div class="lecteur-scene">
            <img src="/assets/exercices/<?= e($slug) ?>-2.webp" alt="<?= e($exercise['nom']) ?> : mannequin anatomique en plein mouvement, muscles sollicités en orange" width="800" height="800"<?= $lazy ? ' loading="lazy" decoding="async"' : ' fetchpriority="high"' ?>>
          </div>
          <div class="lecteur-commandes" hidden>
            <button type="button" data-action="lecture">Pause</button>
            <button type="button" data-action="ralenti" aria-pressed="false">Ralenti</button>
            <span class="lecteur-vues" role="group" aria-label="Angle de vue">
              <button type="button" data-vue="0">Face</button>
              <button type="button" data-vue="90">Profil</button>
              <button type="button" data-vue="180">Dos</button>
            </span>
          </div>
          <figcaption><strong><?= e($exercise['nom']) ?>.</strong> Orange vif : muscles principaux. Orange clair : muscles qui aident. Fais glisser pour tourner autour.<br><small>Modèle anatomique adapté de <a href="https://www.z-anatomy.com/" rel="noopener noreferrer">Z-Anatomy</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.fr" rel="license noopener noreferrer">CC BY-SA 4.0</a>.</small></figcaption>
        </figure>
