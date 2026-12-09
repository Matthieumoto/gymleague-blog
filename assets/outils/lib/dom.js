// Aides DOM communes aux outils. Aucune valeur saisie n'est insérée en HTML : uniquement textContent.
// Pas de réseau, pas de stockage, pas d'eval.

const DELAI_SAISIE_MS = 300;

/** Crée un élément : options { classe, texte, attrs, props } puis enfants (nœuds ou textes). */
export function creer(balise, options = {}, ...enfants) {
  const element = document.createElement(balise);
  if (options.classe) element.className = options.classe;
  if (options.texte !== undefined) element.textContent = options.texte;
  for (const [nom, valeur] of Object.entries(options.attrs ?? {})) element.setAttribute(nom, valeur);
  for (const [nom, valeur] of Object.entries(options.props ?? {})) element.style.setProperty(nom, valeur);
  for (const enfant of enfants.flat()) {
    if (enfant !== null && enfant !== undefined) {
      element.append(typeof enfant === 'string' ? document.createTextNode(enfant) : enfant);
    }
  }
  return element;
}

/** Position en pourcentage (0 à 100) pour la variable CSS --pos. */
export function pourcent(fraction) {
  return String(Math.round(fraction * 1000) / 10);
}

/** Jauge horizontale : repères [{ position, etiquette, sousEtiquette, court }], zone facultative, épingle. */
export function creerJauge({ position, reperes, zone = null, etiquettePin = 'Toi', remplir = true }) {
  const piste = creer('div', { classe: 'outil-piste' });
  if (zone) {
    piste.append(creer('div', { classe: 'outil-zone', props: { '--debut': pourcent(zone.debut), '--fin': pourcent(zone.fin) } }));
  }
  if (remplir) piste.append(creer('div', { classe: 'outil-remplissage', props: { '--pos': pourcent(position) } }));
  const marques = reperes.map((repere) => creer(
    'span',
    { classe: 'outil-repere', props: { '--pos': pourcent(repere.position) } },
    creer('span', { classe: 'outil-repere-trait' }),
    creer(
      'span',
      { classe: 'outil-repere-texte' },
      repere.court
        ? [creer('span', { classe: 'outil-long', texte: repere.etiquette }), creer('span', { classe: 'outil-court', texte: repere.court })]
        : creer('span', { texte: repere.etiquette }),
      repere.sousEtiquette ? creer('span', { classe: 'outil-sous', texte: repere.sousEtiquette }) : null,
    ),
  ));
  const pin = creer(
    'span',
    { classe: 'outil-pin', props: { '--pos': pourcent(position) } },
    creer('span', { classe: 'outil-pin-etiquette', texte: etiquettePin }),
  );

  return creer('div', { classe: 'outil-jauge', attrs: { 'aria-hidden': 'true' } }, piste, marques, pin);
}

function valeurChamp(champ) {
  if (champ.validity?.badInput) return '?';
  return champ.value;
}

/** Valeurs du formulaire : champs visibles uniquement (un groupe masqué n'est pas lu). */
export function lireFormulaire(formulaire) {
  const valeurs = {};
  for (const champ of formulaire.elements) {
    if (!champ.name || champ.closest('[hidden]') || (champ.type === 'radio' && !champ.checked)) continue;
    valeurs[champ.name] = valeurApresType(champ);
  }
  return valeurs;
}

function valeurApresType(champ) {
  return champ.type === 'radio' ? champ.value : valeurChamp(champ);
}

function marquerErreurs(formulaire, noms) {
  for (const champ of formulaire.elements) {
    if (!champ.name || champ.type === 'radio') continue;
    if (noms.includes(champ.name)) champ.setAttribute('aria-invalid', 'true');
    else champ.removeAttribute('aria-invalid');
  }
}

/** Erreurs à corriger : un champ laissé vide n'est pas une erreur, il reste « à renseigner » (indice). */
function erreursAcorriger(erreurs, valeurs) {
  return erreurs.filter((e) => (valeurs[e.champ] ?? '').trim() !== '');
}

/**
 * Branche un outil : affiche le corps (masqué sans JavaScript), recalcule à la saisie (différé) et au
 * changement, jamais d'envoi du formulaire. config : { evaluer(valeurs), afficher(resultat) -> nœud,
 * indice (texte affiché tant que des champs sont vides) }.
 */
export function initialiser(id, config) {
  const racine = document.querySelector(`[data-outil-racine="${id}"]`);
  const formulaire = racine?.querySelector('form');
  const sortie = racine?.querySelector('[aria-live]');
  const corps = racine?.querySelector('.outil-corps');
  if (!racine || !formulaire || !sortie || !corps) return;

  const afficherMessage = (texte, classe) => sortie.replaceChildren(creer('p', { classe, texte }));
  const recalculer = () => {
    const valeurs = lireFormulaire(formulaire);
    const resultat = config.evaluer(valeurs);
    if (resultat.ok) {
      marquerErreurs(formulaire, []);
      sortie.replaceChildren(config.afficher(resultat));
      return;
    }
    const invalides = erreursAcorriger(resultat.erreurs, valeurs);
    marquerErreurs(formulaire, invalides.map((e) => e.champ));
    if (invalides.length === 0) {
      afficherMessage(config.indice, 'outil-indice');
      return;
    }
    sortie.replaceChildren(creer('ul', { classe: 'outil-erreurs' }, invalides.map((e) => creer('li', { texte: e.message }))));
  };

  let minuteur = null;
  formulaire.addEventListener('input', () => {
    clearTimeout(minuteur);
    minuteur = setTimeout(recalculer, DELAI_SAISIE_MS);
  });
  formulaire.addEventListener('change', () => {
    clearTimeout(minuteur);
    recalculer();
  });
  formulaire.addEventListener('submit', (evenement) => {
    evenement.preventDefault();
    clearTimeout(minuteur);
    recalculer();
  });

  corps.hidden = false;
  recalculer();
}

/** Affiche le groupe de champs dont data-mode correspond au mode choisi, masque les autres. */
export function brancherModes(formulaire, nomChamp) {
  const appliquer = () => {
    const choisi = formulaire.querySelector(`input[name="${nomChamp}"]:checked`)?.value;
    for (const groupe of formulaire.querySelectorAll('[data-mode]')) groupe.hidden = groupe.dataset.mode !== choisi;
  };
  formulaire.addEventListener('change', (evenement) => {
    if (evenement.target.name === nomChamp) appliquer();
  });
  appliquer();
}
