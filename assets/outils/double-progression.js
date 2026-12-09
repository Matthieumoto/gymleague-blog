// Outil « double progression » : câblage DOM. Le calcul est dans lib/double-progression-calc.js.
// Le journal est enregistré dans le navigateur (localStorage) ; rien n'est envoyé. Seuls des événements d'usage
// anonymes partent vers Ahrefs Analytics, sans aucune valeur saisie.
import {
  evaluer, normaliserEntree, serie, exercices, metrique, METRIQUES, LIMITES, LONGUEUR_NOM_MAX, formaterNombre,
} from './lib/double-progression-calc.js';
import { creer, initialiser } from './lib/dom.js';
import { creerJournal } from './lib/journal.js';
import { creerGraphique } from './lib/graphique-dom.js';
import { evenement } from './lib/mesure.js';
import { dateIsoLocale, formaterDate } from './lib/commun.js';

const ID = 'double-progression';
const INDICE = 'Renseigne ta charge et les répétitions de chaque série pour voir quoi viser.';
const racine = document.querySelector(`[data-outil-racine="${ID}"]`);
if (racine) demarrer(racine);

function demarrer(r) {
  const formulaire = r.querySelector('.outil-form');
  const conteneurReps = r.querySelector('[data-reps]');
  const formEnregistrer = r.querySelector('.outil-enregistrer');
  const statut = r.querySelector('.outil-statut');
  const historique = r.querySelector('[data-historique]');
  const filtre = r.querySelector('[data-filtre]');
  const choixMetrique = r.querySelector('[data-metrique]');
  const champSeries = formulaire.elements.series;
  const aujourdhui = () => dateIsoLocale(new Date());
  const journal = creerJournal({ cle: 'gl-outil-double-progression-v1', normaliser: (b) => normaliserEntree(b, aujourdhui()) });
  let dernier = null;
  let champRepsPrecedent = [];

  const dire = (texte) => { statut.textContent = texte; };

  // Champs de répétitions : un par série, recréés quand le nombre de séries change, valeurs déjà saisies conservées.
  function construireChampsReps() {
    const n = Number(champSeries.value);
    if (!Number.isInteger(n) || n < LIMITES.series.min || n > LIMITES.series.max) {
      conteneurReps.replaceChildren();
      return;
    }
    const anciennes = [...conteneurReps.querySelectorAll('input')].map((i) => i.value);
    champRepsPrecedent = anciennes.length > 0 ? anciennes : champRepsPrecedent;
    const champs = [];
    for (let i = 1; i <= n; i += 1) {
      const id = `gl-outil-${ID}-rep${i}`;
      champs.push(creer(
        'div',
        { classe: 'outil-champ outil-champ-rep' },
        creer('label', { texte: `Série ${i}`, attrs: { for: id } }),
        creer('input', {
          classe: 'outil-texte',
          attrs: { id, name: `rep${i}`, type: 'number', inputmode: 'numeric', min: '1', max: String(LIMITES.reps.max), step: '1', autocomplete: 'off', value: champRepsPrecedent[i - 1] ?? '' },
        }),
      ));
    }
    conteneurReps.replaceChildren(...champs);
  }
  champSeries.addEventListener('change', construireChampsReps); // avant initialiser : les champs existent au recalcul
  construireChampsReps();

  const evaluerFormulaire = (valeurs) => {
    const n = Number(valeurs.series);
    const reps = Number.isInteger(n) ? Array.from({ length: Math.min(n, LIMITES.series.max) }, (_, i) => valeurs[`rep${i + 1}`] ?? '') : [];
    const resultat = evaluer({ ...valeurs, reps });
    dernier = resultat.ok ? resultat : null;
    return resultat;
  };

  const phrase = {
    augmenter: (res) => `Toutes tes séries atteignent le haut de la fourchette. Prochaine séance : ${formaterNombre(res.chargeSuivante, 2)} kg, en visant ${res.objectifReps} répétitions par série.`,
    garder: (res) => `Garde ${formaterNombre(res.charge, 2)} kg. Vise ${res.objectifReps} répétition${res.objectifReps > 1 ? 's' : ''} sur ta série la plus faible (${res.faible} aujourd'hui), sans perdre les autres.`,
    alleger: (res) => `Une série passe sous le bas de la fourchette (${res.faible} pour ${res.repMin} visées) : la charge est trop lourde pour cette plage. Prochaine séance : ${formaterNombre(res.chargeSuivante, 2)} kg, ou refais ${formaterNombre(res.charge, 2)} kg en visant le bas de la fourchette.`,
  };
  const titre = { augmenter: 'Monte la charge', garder: 'Garde la charge', alleger: 'Charge trop lourde' };

  function afficher(res) {
    evenement('outil_double_progression_utilise', { unique: true });
    const enfants = [
      creer('p', { classe: 'outil-etiquette', texte: 'Prochaine séance' }),
      creer('p', { classe: 'outil-grand', texte: titre[res.decision] }),
      creer('p', { classe: 'outil-detail', texte: phrase[res.decision](res) }),
    ];
    if (res.decision === 'augmenter' || res.decision === 'alleger') {
      const message = res.repere.dansRepere
        ? `Ce palier représente ${formaterNombre(res.repere.pourcentage, 1)} % de ta charge, dans le repère de l'ACSM (2 à 10 %).`
        : `Ce palier représente ${formaterNombre(res.repere.pourcentage, 1)} % de ta charge, hors du repère de l'ACSM (2 à 10 %) : ${res.repere.pourcentage > 10 ? 'un palier plus petit (disques fractionnés) rendrait la hausse plus progressive' : 'un palier plus grand serait plus cohérent avec ce repère'}.`;
      enfants.push(creer('p', { classe: 'outil-detail', texte: message }));
    }
    const appliquer = creer('button', { classe: 'outil-bouton outil-bouton-discret', texte: 'Préparer la séance suivante', attrs: { type: 'button' } });
    appliquer.addEventListener('click', () => {
      formulaire.elements.charge.value = String(res.chargeSuivante);
      for (const champ of conteneurReps.querySelectorAll('input')) champ.value = '';
      champRepsPrecedent = [];
      formulaire.elements.rep1?.focus();
      formulaire.dispatchEvent(new Event('change', { bubbles: true }));
    });
    enfants.push(creer('div', { classe: 'outil-actions' }, appliquer));
    return creer('div', { classe: 'outil-resultat' }, ...enfants);
  }

  initialiser(ID, { evaluer: evaluerFormulaire, afficher, indice: INDICE });

  // Journal
  const dateChamp = formEnregistrer.elements.date;
  dateChamp.value = aujourdhui();
  dateChamp.max = aujourdhui();

  formEnregistrer.addEventListener('submit', (evt) => {
    evt.preventDefault();
    if (!dernier) { dire('Renseigne d\'abord ta charge et tes répétitions ci-dessus.'); return; }
    const entree = normaliserEntree({
      nom: formEnregistrer.elements.nom.value, date: dateChamp.value, charge: dernier.charge,
      reps: dernier.reps, repMin: dernier.repMin, repMax: dernier.repMax,
    }, aujourdhui());
    if (!entree) { dire(`Indique le nom de l'exercice (${LONGUEUR_NOM_MAX} caractères au plus) et une date qui n'est pas dans le futur.`); formEnregistrer.elements.nom.focus(); return; }
    const { persistant } = journal.ajouter(entree);
    evenement('outil_double_progression_enregistre');
    dire(persistant ? 'Séance enregistrée dans ton journal, sur cet appareil.' : 'Séance gardée en mémoire seulement : le stockage de ce navigateur est indisponible, elle disparaîtra à la fermeture de la page.');
    rendreHistorique(entree.nom);
  });

  function remplirSelect(select, options, valeur) {
    select.replaceChildren(...options.map(([v, texte]) => creer('option', { texte, attrs: { value: v } })));
    select.value = options.some(([v]) => v === valeur) ? valeur : options[0][0];
  }

  function rendreHistorique(exerciceChoisi) {
    const entrees = journal.lire();
    r.querySelector('datalist').replaceChildren(...exercices(entrees).map((nom) => creer('option', { attrs: { value: nom } })));
    historique.hidden = entrees.length === 0;
    if (entrees.length === 0) return;
    const noms = exercices(entrees);
    remplirSelect(filtre, noms.map((n) => [n, n]), exerciceChoisi ?? filtre.value);
    if (choixMetrique.options.length === 0) remplirSelect(choixMetrique, Object.entries(METRIQUES).map(([k, m]) => [k, m.label]), 'charge');
    const nom = filtre.value;
    const meta = METRIQUES[choixMetrique.value];
    const points = serie(entrees, nom, choixMetrique.value);
    r.querySelector('[data-graphique]').replaceChildren(points.length > 0 ? creerGraphique(points, { unite: meta.unite, titre: `${meta.label} : ${nom}`, decimales: 1 }) : creer('p', { classe: 'outil-indice', texte: 'Pas encore de données pour cet exercice.' }));
    r.querySelector('[data-tableau]').replaceChildren(construireTableau(entrees.filter((e) => e.nom === nom)));
  }

  function construireTableau(liste) {
    const lignes = [...liste].sort((a, b) => b.date.localeCompare(a.date)).map((e) => {
      const supprimer = creer('button', { classe: 'outil-lien', texte: 'Supprimer', attrs: { type: 'button', 'aria-label': `Supprimer la séance du ${formaterDate(e.date)} (${formaterNombre(e.charge, 2)} kg)` } });
      supprimer.addEventListener('click', () => {
        journal.supprimer(e.id);
        dire('Séance supprimée.');
        rendreHistorique(e.nom);
      });
      return creer('tr', {}, creer('td', { texte: formaterDate(e.date) }), creer('td', { texte: formaterNombre(e.charge, 2) }), creer('td', { texte: e.reps.join(' / ') }), creer('td', { texte: formaterNombre(metrique(e, 'volume'), 1) }), creer('td', {}, supprimer));
    });
    return creer('table', {}, creer('caption', { classe: 'outil-sr', texte: 'Séances enregistrées, de la plus récente à la plus ancienne' }),
      creer('thead', {}, creer('tr', {}, ...['Date', 'Charge (kg)', 'Répétitions', 'Volume (kg)', ''].map((t) => creer('th', { texte: t, attrs: { scope: 'col' } })))),
      creer('tbody', {}, ...lignes));
  }

  filtre.addEventListener('change', () => rendreHistorique(filtre.value));
  choixMetrique.addEventListener('change', () => rendreHistorique(filtre.value));

  const effacer = r.querySelector('[data-effacer]');
  let confirmation = null;
  effacer.addEventListener('click', () => {
    if (confirmation === null) {
      effacer.textContent = 'Confirmer : tout effacer';
      confirmation = setTimeout(() => { effacer.textContent = 'Effacer mon journal'; confirmation = null; }, 6000);
      return;
    }
    clearTimeout(confirmation);
    confirmation = null;
    effacer.textContent = 'Effacer mon journal';
    journal.vider();
    dire('Journal effacé de cet appareil.');
    rendreHistorique();
  });

  if (!journal.persistant) dire('Le stockage de ce navigateur est indisponible : le journal ne sera pas conservé entre deux visites.');
  rendreHistorique();
}
