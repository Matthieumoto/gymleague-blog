<?php
/**
 * Outil « où en es-tu cette semaine » : formulaire, zone de résultat, mentions. Le comportement est dans
 * assets/outils/seances-semaine.js ; le calcul dans assets/outils/lib/seances-semaine-calc.js.
 *
 * @var string $id    Identifiant de l'outil (clé de config « outils »)
 * @var string $label Libellé (config « outils »)
 */
$p = 'gl-outil-' . $id . '-';
?>
<section class="outil" data-outil-racine="<?= e($id) ?>" aria-labelledby="<?= e($p) ?>titre">
  <h3 class="outil-titre" id="<?= e($p) ?>titre"><?= e($label) ?></h3>
  <p class="outil-intro">Indique ta semaine type : l'outil la compare aux repères de l'OMS et de l'ACSM des tableaux de l'article.</p>
  <noscript><p class="outil-noscript">Cet outil a besoin de JavaScript. Les tableaux de l'article donnent les mêmes repères : compare-y tes minutes d'endurance et tes jours de renforcement.</p></noscript>
  <div class="outil-corps" hidden>
    <form class="outil-form" novalidate>
      <fieldset class="outil-groupe">
        <legend>Ton niveau en musculation</legend>
        <div class="outil-segments">
          <label><input type="radio" name="niveau" value="novice" checked><span>Novice</span></label>
          <label><input type="radio" name="niveau" value="intermediaire"><span>Intermédiaire</span></label>
          <label><input type="radio" name="niveau" value="avance"><span>Avancé</span></label>
        </div>
      </fieldset>
      <div class="outil-champs">
        <div class="outil-champ">
          <label for="<?= e($p) ?>moderee">Endurance modérée</label>
          <div class="outil-saisie">
            <input id="<?= e($p) ?>moderee" name="moderee" type="number" inputmode="numeric" min="0" max="3000" step="1" value="0" autocomplete="off" aria-describedby="<?= e($p) ?>aide-moderee">
            <span class="outil-unite" aria-hidden="true">min</span>
          </div>
          <p class="outil-aide" id="<?= e($p) ?>aide-moderee">Par semaine, par exemple de la marche rapide.</p>
        </div>
        <div class="outil-champ">
          <label for="<?= e($p) ?>soutenue">Endurance soutenue</label>
          <div class="outil-saisie">
            <input id="<?= e($p) ?>soutenue" name="soutenue" type="number" inputmode="numeric" min="0" max="3000" step="1" value="0" autocomplete="off" aria-describedby="<?= e($p) ?>aide-soutenue">
            <span class="outil-unite" aria-hidden="true">min</span>
          </div>
          <p class="outil-aide" id="<?= e($p) ?>aide-soutenue">Par semaine, par exemple de la course. 1 minute soutenue compte comme 2 minutes modérées.</p>
        </div>
        <div class="outil-champ">
          <label for="<?= e($p) ?>jours">Renforcement musculaire</label>
          <div class="outil-saisie">
            <input id="<?= e($p) ?>jours" name="jours" type="number" inputmode="numeric" min="0" max="7" step="1" value="0" autocomplete="off" aria-describedby="<?= e($p) ?>aide-jours">
            <span class="outil-unite" aria-hidden="true">jours</span>
          </div>
          <p class="outil-aide" id="<?= e($p) ?>aide-jours">Jours par semaine, de 0 à 7.</p>
        </div>
      </div>
    </form>
    <div class="outil-sortie" role="status" aria-live="polite" aria-atomic="true"></div>
    <p class="outil-note">Pour combiner endurance modérée et soutenue, l'outil compte 1 minute soutenue comme 2 minutes modérées. Les repères de l'OMS visent la santé ; ceux de l'ACSM concernent les séances de musculation. Ce sont des points de départ, pas une prescription.</p>
    <p class="outil-source">Sources des chiffres : lignes directrices de l'OMS, 2020 (Bull et coll.) ; prise de position de l'ACSM, 2009. Détails dans la liste des sources en bas de l'article.</p>
    <p class="outil-confidentialite">Calcul fait dans ton navigateur : rien n'est envoyé ni enregistré.</p>
  </div>
</section>
