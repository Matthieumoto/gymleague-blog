<?php
/**
 * Outil « tableau de progression au développé couché » : journal local, graphique, export CSV et PDF.
 * Comportement : assets/outils/suivi-developpe-couche.js ; calcul : assets/outils/lib/suivi-developpe-couche-calc.js.
 *
 * @var string $id    Identifiant de l'outil (clé de config « outils »)
 * @var string $label Libellé (config « outils »)
 */
$p = 'gl-outil-' . $id . '-';
?>
<section class="outil" data-outil-racine="<?= e($id) ?>" aria-labelledby="<?= e($p) ?>titre">
  <h3 class="outil-titre" id="<?= e($p) ?>titre"><?= e($label) ?></h3>
  <p class="outil-intro">Note chaque série de travail : l'outil trace ta charge, ton volume et ton 1RM estimé, puis exporte tout en CSV ou en PDF. Aucun compte, aucune inscription.</p>
  <noscript><p class="outil-noscript">Cet outil a besoin de JavaScript. En attendant, le tableau vierge ci-dessus fonctionne sur papier : une ligne par série de travail, avec la date, la charge, les répétitions et le nombre de séries.</p></noscript>
  <div class="outil-corps" hidden>
    <form class="outil-form" novalidate>
      <div class="outil-ligne">
        <div class="outil-champ">
          <label for="<?= e($p) ?>date">Date</label>
          <input class="outil-texte" id="<?= e($p) ?>date" name="date" type="date" autocomplete="off">
        </div>
        <div class="outil-champ">
          <label for="<?= e($p) ?>charge">Charge</label>
          <div class="outil-saisie">
            <input id="<?= e($p) ?>charge" name="charge" type="number" inputmode="decimal" min="1" max="500" step="any" autocomplete="off" aria-describedby="<?= e($p) ?>aide-charge">
            <span class="outil-unite" aria-hidden="true">kg</span>
          </div>
        </div>
      </div>
      <p class="outil-aide" id="<?= e($p) ?>aide-charge">Barre comprise (20 kg pour une barre olympique standard).</p>
      <div class="outil-ligne">
        <div class="outil-champ">
          <label for="<?= e($p) ?>reps">Répétitions par série</label>
          <div class="outil-saisie">
            <input id="<?= e($p) ?>reps" name="reps" type="number" inputmode="numeric" min="1" max="30" step="1" autocomplete="off">
            <span class="outil-unite" aria-hidden="true">rép.</span>
          </div>
        </div>
        <div class="outil-champ">
          <label for="<?= e($p) ?>series">Séries identiques</label>
          <div class="outil-saisie">
            <input id="<?= e($p) ?>series" name="series" type="number" inputmode="numeric" min="1" max="10" step="1" value="3" autocomplete="off">
            <span class="outil-unite" aria-hidden="true">séries</span>
          </div>
        </div>
      </div>
      <div class="outil-champ">
        <label for="<?= e($p) ?>poids">Poids de corps (facultatif)</label>
        <div class="outil-saisie">
          <input id="<?= e($p) ?>poids" name="poids" type="number" inputmode="decimal" min="30" max="250" step="any" autocomplete="off" aria-describedby="<?= e($p) ?>aide-poids">
          <span class="outil-unite" aria-hidden="true">kg</span>
        </div>
        <p class="outil-aide" id="<?= e($p) ?>aide-poids">Sert à calculer le ratio 1RM ÷ poids de corps de l'article sur les niveaux.</p>
      </div>
      <div class="outil-apercu" role="status" aria-live="polite" aria-atomic="true"></div>
      <div class="outil-actions">
        <button type="submit" class="outil-bouton">Ajouter à mon tableau</button>
      </div>
    </form>
    <p class="outil-statut" role="status" aria-live="polite" aria-atomic="true"></p>

    <div class="outil-historique" data-historique hidden>
      <h4 class="outil-sous-titre">Ta progression</h4>
      <div class="outil-champ">
        <label for="<?= e($p) ?>metrique">Courbe affichée</label>
        <select class="outil-texte" id="<?= e($p) ?>metrique" data-metrique></select>
      </div>
      <div data-resume class="outil-resume"></div>
      <div data-graphique></div>
      <div class="outil-tableau" data-tableau tabindex="0" role="region" aria-label="Séries enregistrées, tableau défilant"></div>
      <div class="outil-actions">
        <button type="button" class="outil-bouton" data-csv>Télécharger en CSV</button>
        <button type="button" class="outil-bouton" data-pdf>Télécharger en PDF</button>
        <button type="button" class="outil-bouton outil-bouton-discret" data-effacer>Effacer mon tableau</button>
      </div>
    </div>

    <p class="outil-note">Le 1RM est estimé avec la formule de Brzycki (1993) de 1 à 10 répétitions : au-delà, l'estimation se dégrade et l'outil n'en calcule pas. C'est une estimation, pas une mesure, et rien ne garantit qu'elle monte.</p>
    <p class="outil-source">Source : formule de Brzycki (1993), détaillée dans l'article.</p>
    <p class="outil-confidentialite">Ton tableau reste dans ce navigateur (stockage local de cet appareil) : vider les données du site l'efface, et il ne passe pas d'un appareil à l'autre. Rien n'est envoyé : les fichiers CSV et PDF sont fabriqués sur ton appareil. L'outil envoie seulement un événement d'usage anonyme (« série ajoutée », « export CSV », « export PDF »), sans aucune valeur saisie.</p>
  </div>
</section>
