<?php
/**
 * Outil « double progression » : calcule la prochaine séance et tient un journal local avec graphique.
 * Comportement : assets/outils/double-progression.js ; calcul : assets/outils/lib/double-progression-calc.js.
 *
 * @var string $id    Identifiant de l'outil (clé de config « outils »)
 * @var string $label Libellé (config « outils »)
 */
$p = 'gl-outil-' . $id . '-';
?>
<section class="outil" data-outil-racine="<?= e($id) ?>" aria-labelledby="<?= e($p) ?>titre">
  <h3 class="outil-titre" id="<?= e($p) ?>titre"><?= e($label) ?></h3>
  <p class="outil-intro">Entre ta fourchette de répétitions, ta charge et ce que tu as réussi : l'outil applique la règle de la section précédente et te dit quoi viser à la prochaine séance.</p>
  <noscript><p class="outil-noscript">Cet outil a besoin de JavaScript. La règle est écrite dans la section précédente : si toutes tes séries atteignent le haut de ta fourchette, ajoute un palier et repars du bas ; sinon garde la charge et vise une répétition de plus sur ta série la plus faible.</p></noscript>
  <div class="outil-corps" hidden>
    <form class="outil-form" novalidate>
      <div class="outil-ligne">
        <div class="outil-champ">
          <label for="<?= e($p) ?>repmin">Bas de la fourchette</label>
          <div class="outil-saisie">
            <input id="<?= e($p) ?>repmin" name="repMin" type="number" inputmode="numeric" min="1" max="50" step="1" value="8" autocomplete="off">
            <span class="outil-unite" aria-hidden="true">rép.</span>
          </div>
        </div>
        <div class="outil-champ">
          <label for="<?= e($p) ?>repmax">Haut de la fourchette</label>
          <div class="outil-saisie">
            <input id="<?= e($p) ?>repmax" name="repMax" type="number" inputmode="numeric" min="1" max="50" step="1" value="12" autocomplete="off">
            <span class="outil-unite" aria-hidden="true">rép.</span>
          </div>
        </div>
      </div>
      <div class="outil-ligne">
        <div class="outil-champ">
          <label for="<?= e($p) ?>series">Nombre de séries</label>
          <div class="outil-saisie">
            <input id="<?= e($p) ?>series" name="series" type="number" inputmode="numeric" min="1" max="8" step="1" value="3" autocomplete="off">
            <span class="outil-unite" aria-hidden="true">séries</span>
          </div>
        </div>
        <div class="outil-champ">
          <label for="<?= e($p) ?>charge">Charge utilisée</label>
          <div class="outil-saisie">
            <input id="<?= e($p) ?>charge" name="charge" type="number" inputmode="decimal" min="0.5" max="500" step="any" autocomplete="off">
            <span class="outil-unite" aria-hidden="true">kg</span>
          </div>
        </div>
      </div>
      <div class="outil-champ">
        <label for="<?= e($p) ?>pas">Plus petit palier de charge que tu peux ajouter</label>
        <div class="outil-saisie">
          <input id="<?= e($p) ?>pas" name="pas" type="number" inputmode="decimal" min="0.25" max="50" step="any" value="2.5" autocomplete="off" aria-describedby="<?= e($p) ?>aide-pas">
          <span class="outil-unite" aria-hidden="true">kg</span>
        </div>
        <p class="outil-aide" id="<?= e($p) ?>aide-pas">Par exemple 2,5 kg avec des disques de 1,25 kg de chaque côté, ou 5 kg sur une machine à plaques.</p>
      </div>
      <fieldset class="outil-groupe">
        <legend>Répétitions réussies, série par série</legend>
        <div class="outil-reps" data-reps></div>
      </fieldset>
    </form>
    <div class="outil-sortie" role="status" aria-live="polite" aria-atomic="true"></div>

    <form class="outil-form outil-enregistrer" novalidate aria-labelledby="<?= e($p) ?>titre-journal">
      <h4 class="outil-sous-titre" id="<?= e($p) ?>titre-journal">Garder cette séance dans ton journal</h4>
      <div class="outil-ligne">
        <div class="outil-champ">
          <label for="<?= e($p) ?>nom">Exercice</label>
          <input class="outil-texte" id="<?= e($p) ?>nom" name="nom" type="text" maxlength="40" autocomplete="off" list="<?= e($p) ?>exercices" placeholder="Développé couché">
          <datalist id="<?= e($p) ?>exercices"></datalist>
        </div>
        <div class="outil-champ">
          <label for="<?= e($p) ?>date">Date</label>
          <input class="outil-texte" id="<?= e($p) ?>date" name="date" type="date" autocomplete="off">
        </div>
      </div>
      <div class="outil-actions">
        <button type="submit" class="outil-bouton">Enregistrer la séance</button>
      </div>
    </form>
    <p class="outil-statut" role="status" aria-live="polite" aria-atomic="true"></p>

    <div class="outil-historique" data-historique hidden>
      <h4 class="outil-sous-titre">Ta progression</h4>
      <div class="outil-ligne">
        <div class="outil-champ">
          <label for="<?= e($p) ?>filtre">Exercice</label>
          <select class="outil-texte" id="<?= e($p) ?>filtre" data-filtre></select>
        </div>
        <div class="outil-champ">
          <label for="<?= e($p) ?>metrique">Courbe</label>
          <select class="outil-texte" id="<?= e($p) ?>metrique" data-metrique></select>
        </div>
      </div>
      <div data-graphique></div>
      <div class="outil-tableau" data-tableau tabindex="0" role="region" aria-label="Séances enregistrées, tableau défilant"></div>
      <div class="outil-actions">
        <button type="button" class="outil-bouton outil-bouton-discret" data-effacer>Effacer mon journal</button>
      </div>
    </div>

    <p class="outil-note">C'est une convention d'entraîneur, pas une règle démontrée : aucune étude ne compare la « double progression » complète à une autre méthode. Le seul repère chiffré vient de l'ACSM (2009) : une hausse de charge de 2 à 10 %. Détails et sources dans l'article.</p>
    <p class="outil-source">Sources : ACSM, 2009 et 2026 ; Plotkin et coll., 2022 (références dans l'article).</p>
    <p class="outil-confidentialite">Ton journal reste dans ce navigateur (stockage local de cet appareil). Rien n'est envoyé : ni tes charges, ni tes répétitions, ni le nom de tes exercices. Vider les données du site efface le journal. L'outil envoie seulement un événement d'usage anonyme (« outil utilisé », « séance enregistrée »), sans aucune valeur saisie.</p>
  </div>
</section>
