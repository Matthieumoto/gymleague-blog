<?php
/**
 * Outil « protéines par jour » : formulaire, zone de résultat, mentions. Le comportement est dans
 * assets/outils/proteines-par-jour.js ; le calcul dans assets/outils/lib/proteines-par-jour-calc.js.
 *
 * @var string $id    Identifiant de l'outil (clé de config « outils »)
 * @var string $label Libellé (config « outils »)
 */
$p = 'gl-outil-' . $id . '-';
?>
<section class="outil" data-outil-racine="<?= e($id) ?>" aria-labelledby="<?= e($p) ?>titre">
  <h3 class="outil-titre" id="<?= e($p) ?>titre"><?= e($label) ?></h3>
  <p class="outil-intro">Indique ton poids de corps : l'outil calcule les grammes par jour pour chaque repère du tableau, puis la dose par repas.</p>
  <noscript><p class="outil-noscript">Cet outil a besoin de JavaScript. Le tableau ci-dessus donne les mêmes grammes pour 60, 70, 80 et 90 kg : multiplie ton poids par chaque repère pour les autres poids.</p></noscript>
  <div class="outil-corps" hidden>
    <form class="outil-form" novalidate>
      <div class="outil-champ">
        <label for="<?= e($p) ?>poids">Poids de corps</label>
        <div class="outil-saisie">
          <input id="<?= e($p) ?>poids" name="poids" type="number" inputmode="decimal" min="30" max="250" step="any" autocomplete="off" aria-describedby="<?= e($p) ?>aide-poids">
          <span class="outil-unite" aria-hidden="true">kg</span>
        </div>
        <p class="outil-aide" id="<?= e($p) ?>aide-poids">Ton poids actuel, entre 30 et 250 kg.</p>
      </div>
      <fieldset class="outil-groupe">
        <legend>Repas par jour</legend>
        <div class="outil-segments">
          <label><input type="radio" name="repas" value="3"><span>3 repas</span></label>
          <label><input type="radio" name="repas" value="4" checked><span>4 repas</span></label>
          <label><input type="radio" name="repas" value="5"><span>5 repas</span></label>
        </div>
      </fieldset>
    </form>
    <div class="outil-sortie" role="status" aria-live="polite" aria-atomic="true"></div>
    <p class="outil-note">Ces repères décrivent l'adulte en bonne santé et ne remplacent pas l'avis d'un médecin ou d'un diététicien, en particulier en cas de maladie rénale. La dose par repas est calculée à partir du repère de Morton (1,6 g/kg).</p>
    <p class="outil-source">Sources des chiffres : ANSES via sante.fr (0,83 g/kg) ; prise de position de l'ISSN, Jäger et coll., 2017 (1,4 à 2,0 g/kg par jour ; 0,25 g/kg ou 20 à 40 g par repas) ; Morton et coll., 2018 (1,6 g/kg). Détails dans la liste des sources en bas de l'article.</p>
    <p class="outil-confidentialite">Calcul fait dans ton navigateur : rien n'est envoyé ni enregistré.</p>
  </div>
</section>
