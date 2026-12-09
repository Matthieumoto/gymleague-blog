<?php
/**
 * Outil « niveau au développé couché » : formulaire, zone de résultat, mentions. Le comportement est dans
 * assets/outils/niveau-developpe-couche.js ; le calcul dans assets/outils/lib/niveau-developpe-couche-calc.js.
 *
 * @var string $id    Identifiant de l'outil (clé de config « outils »)
 * @var string $label Libellé (config « outils »)
 */
$p = 'gl-outil-' . $id . '-';
?>
<section class="outil" data-outil-racine="<?= e($id) ?>" aria-labelledby="<?= e($p) ?>titre">
  <h3 class="outil-titre" id="<?= e($p) ?>titre"><?= e($label) ?></h3>
  <p class="outil-intro">Indique ton poids de corps et ta force au développé couché : l'outil te place sur l'échelle de Strength Level du tableau ci-dessus.</p>
  <noscript><p class="outil-noscript">Cet outil a besoin de JavaScript. Le tableau ci-dessus donne les mêmes repères : divise ton maximum par ton poids de corps et cherche le niveau le plus proche.</p></noscript>
  <div class="outil-corps" hidden>
    <form class="outil-form" novalidate>
      <fieldset class="outil-groupe">
        <legend>Sexe</legend>
        <div class="outil-segments">
          <label><input type="radio" name="sexe" value="homme" checked><span>Homme</span></label>
          <label><input type="radio" name="sexe" value="femme"><span>Femme</span></label>
        </div>
      </fieldset>
      <div class="outil-champ">
        <label for="<?= e($p) ?>poids">Poids de corps</label>
        <div class="outil-saisie">
          <input id="<?= e($p) ?>poids" name="poids" type="number" inputmode="decimal" min="30" max="250" step="any" autocomplete="off" aria-describedby="<?= e($p) ?>aide-poids">
          <span class="outil-unite" aria-hidden="true">kg</span>
        </div>
        <p class="outil-aide" id="<?= e($p) ?>aide-poids">Entre 30 et 250 kg.</p>
      </div>
      <fieldset class="outil-groupe">
        <legend>Ta force</legend>
        <div class="outil-segments">
          <label><input type="radio" name="mode" value="max" checked><span>Je connais mon max (1RM)</span></label>
          <label><input type="radio" name="mode" value="serie"><span>J'estime à partir d'une série</span></label>
        </div>
      </fieldset>
      <div class="outil-champs" data-mode="max">
        <div class="outil-champ">
          <label for="<?= e($p) ?>max">Maximum sur 1 répétition (1RM)</label>
          <div class="outil-saisie">
            <input id="<?= e($p) ?>max" name="max" type="number" inputmode="decimal" min="1" max="500" step="any" autocomplete="off" aria-describedby="<?= e($p) ?>aide-max">
            <span class="outil-unite" aria-hidden="true">kg</span>
          </div>
          <p class="outil-aide" id="<?= e($p) ?>aide-max">La charge la plus lourde soulevée une seule fois, barre comprise.</p>
        </div>
      </div>
      <div class="outil-champs" data-mode="serie" hidden>
        <div class="outil-champ">
          <label for="<?= e($p) ?>charge">Charge de la série</label>
          <div class="outil-saisie">
            <input id="<?= e($p) ?>charge" name="charge" type="number" inputmode="decimal" min="1" max="500" step="any" autocomplete="off" aria-describedby="<?= e($p) ?>aide-charge">
            <span class="outil-unite" aria-hidden="true">kg</span>
          </div>
          <p class="outil-aide" id="<?= e($p) ?>aide-charge">Barre comprise.</p>
        </div>
        <div class="outil-champ">
          <label for="<?= e($p) ?>reps">Répétitions réussies</label>
          <div class="outil-saisie">
            <input id="<?= e($p) ?>reps" name="reps" type="number" inputmode="numeric" min="1" max="10" step="1" autocomplete="off" aria-describedby="<?= e($p) ?>aide-reps">
            <span class="outil-unite" aria-hidden="true">rép.</span>
          </div>
          <p class="outil-aide" id="<?= e($p) ?>aide-reps">De 1 à 10, série menée près de l'échec.</p>
        </div>
      </div>
    </form>
    <div class="outil-sortie" role="status" aria-live="polite" aria-atomic="true"></div>
    <p class="outil-note">Le ratio est une simplification : il varie avec le poids de corps, surtout chez les femmes, comme l'explique la section « Ton poids de corps change le ratio ». Considère ton niveau comme une fourchette, pas comme une ligne.</p>
    <p class="outil-source">Sources des chiffres : seuils de Strength Level (Bench Press Standards) ; estimation du maximum par la formule de Brzycki (1993). Détails dans la liste des sources en bas de l'article.</p>
    <p class="outil-confidentialite">Calcul fait dans ton navigateur : rien n'est envoyé ni enregistré.</p>
  </div>
</section>
