// Outil « suivi au développé couché » : câblage DOM. Calcul : lib/suivi-developpe-couche-calc.js ; exports : lib/*export.js.
// Le tableau est enregistré dans le navigateur (localStorage) ; CSV et PDF sont fabriqués localement. Aucune valeur saisie
// n'est envoyée : seuls des événements d'usage anonymes partent vers Ahrefs Analytics.
import {
  evaluerSaisie, normaliserEntree, serie, resume, parDateDecroissante, valeur, estimerUnRM, METRIQUES, REPS_MAX_ESTIMATION, formaterNombre,
} from './lib/suivi-developpe-couche-calc.js';
import { csvSuivi, documentPdfSuivi, nomFichier } from './lib/suivi-developpe-couche-export.js';
import { construirePdf } from './lib/export.js';
import { telechargerCsv, telechargerPdf } from './lib/telechargement.js';
import { creer, initialiser } from './lib/dom.js';
import { creerJournal } from './lib/journal.js';
import { creerGraphique, courbePdf } from './lib/graphique-dom.js';
import { evenement } from './lib/mesure.js';
import { dateIsoLocale, formaterDate } from './lib/commun.js';

const ID = 'suivi-developpe-couche';
const INDICE = 'Renseigne la charge et les répétitions pour voir le 1RM estimé de cette série.';
const racine = document.querySelector(`[data-outil-racine="${ID}"]`);
if (racine) demarrer(racine);

function demarrer(r) {
  const formulaire = r.querySelector('.outil-form');
  const statut = r.querySelector('.outil-statut');
  const historique = r.querySelector('[data-historique]');
  const choixMetrique = r.querySelector('[data-metrique]');
  const aujourdhui = () => dateIsoLocale(new Date());
  const journal = creerJournal({ cle: 'gl-outil-suivi-developpe-couche-v1', normaliser: (b) => normaliserEntree(b, aujourdhui()) });
  const dire = (texte) => { statut.textContent = texte; };

  const dateChamp = formulaire.elements.date;
  dateChamp.value = aujourdhui();
  dateChamp.max = aujourdhui();

  // Aperçu du 1RM estimé, recalculé à la saisie (le bloc [aria-live] du formulaire).
  const evaluerApercu = (valeurs) => evaluerSaisie({ ...valeurs, date: valeurs.date || aujourdhui() }, aujourdhui());
  const afficherApercu = ({ entree }) => {
    const un = estimerUnRM(entree.charge, entree.reps);
    const texte = un === null
      ? `Au-delà de ${REPS_MAX_ESTIMATION} répétitions, la formule de Brzycki n'est pas fiable : aucun 1RM n'est estimé, la série reste enregistrée.`
      : `1RM estimé pour cette série : ${formaterNombre(un, 1)} kg (formule de Brzycki). Volume : ${formaterNombre(entree.charge * entree.reps * entree.series, 1)} kg.`;
    return creer('span', { texte });
  };
  initialiser(ID, { evaluer: evaluerApercu, afficher: afficherApercu, indice: INDICE });

  formulaire.addEventListener('submit', (evt) => {
    evt.preventDefault();
    const r2 = evaluerSaisie(Object.fromEntries(new FormData(formulaire)), aujourdhui());
    if (!r2.ok) {
      const premier = r2.erreurs[0];
      dire(premier.message);
      formulaire.elements[premier.champ]?.focus();
      return;
    }
    const { persistant } = journal.ajouter(r2.entree);
    evenement('outil_suivi_developpe_couche_serie_ajoutee');
    dire(persistant ? 'Série ajoutée à ton tableau, sur cet appareil.' : 'Série gardée en mémoire seulement : le stockage de ce navigateur est indisponible, elle disparaîtra à la fermeture de la page.');
    formulaire.elements.reps.value = '';
    rendreHistorique();
  });

  function rendreHistorique() {
    const entrees = journal.lire();
    historique.hidden = entrees.length === 0;
    if (entrees.length === 0) return;
    if (choixMetrique.options.length === 0) {
      choixMetrique.replaceChildren(...Object.entries(METRIQUES).map(([k, m]) => creer('option', { texte: m.label, attrs: { value: k } })));
      choixMetrique.value = 'e1rm';
    }
    const meta = METRIQUES[choixMetrique.value];
    const decimales = choixMetrique.value === 'ratio' ? 2 : 1;
    const points = serie(entrees, choixMetrique.value);
    r.querySelector('[data-graphique]').replaceChildren(
      points.length > 0
        ? creerGraphique(points, { unite: meta.unite, titre: meta.label, decimales })
        : creer('p', { classe: 'outil-indice', texte: choixMetrique.value === 'ratio' ? 'Le ratio demande un poids de corps et au plus 10 répétitions.' : 'Pas de valeur pour cette courbe (le 1RM n\'est estimé que jusqu\'à 10 répétitions).' }),
    );
    r.querySelector('[data-resume]').replaceChildren(construireResume(entrees));
    r.querySelector('[data-tableau]').replaceChildren(construireTableau(entrees));
  }

  function construireResume(entrees) {
    const s = resume(entrees);
    const tuiles = [['Séries notées', String(s.nombre)], ['Période', `${formaterDate(s.premiere, true)} → ${formaterDate(s.derniere, true)}`]];
    if (s.meilleur) tuiles.push(['Meilleur 1RM estimé', `${formaterNombre(s.meilleur.valeur, 1)} kg`]);
    if (s.dernier) tuiles.push(['Dernier 1RM estimé', `${formaterNombre(s.dernier.valeur, 1)} kg`]);
    return creer('dl', { classe: 'outil-tuiles' }, tuiles.map(([t, v]) => creer('div', { classe: 'outil-tuile' }, creer('dt', { texte: t }), creer('dd', { classe: 'outil-tuile-valeur', texte: v }))));
  }

  function construireTableau(entrees) {
    const lignes = parDateDecroissante(entrees).map((e) => {
      const supprimer = creer('button', { classe: 'outil-lien', texte: 'Supprimer', attrs: { type: 'button', 'aria-label': `Supprimer la série du ${formaterDate(e.date)} (${formaterNombre(e.charge, 2)} kg × ${e.reps})` } });
      supprimer.addEventListener('click', () => { journal.supprimer(e.id); dire('Série supprimée.'); rendreHistorique(); });
      const un = valeur(e, 'e1rm');
      return creer('tr', {},
        creer('td', { texte: formaterDate(e.date) }), creer('td', { texte: formaterNombre(e.charge, 2) }),
        creer('td', { texte: `${e.reps} × ${e.series}` }), creer('td', { texte: un === null ? '—' : formaterNombre(un, 1) }),
        creer('td', {}, supprimer));
    });
    return creer('table', {},
      creer('caption', { classe: 'outil-sr', texte: 'Séries enregistrées, de la plus récente à la plus ancienne' }),
      creer('thead', {}, creer('tr', {}, ...['Date', 'Charge (kg)', 'Rép. × séries', '1RM estimé (kg)', ''].map((t) => creer('th', { texte: t, attrs: { scope: 'col' } })))),
      creer('tbody', {}, ...lignes));
  }

  choixMetrique.addEventListener('change', rendreHistorique);

  r.querySelector('[data-csv]').addEventListener('click', () => {
    const entrees = journal.lire();
    if (entrees.length === 0) return;
    telechargerCsv(nomFichier('csv', aujourdhui()), csvSuivi(entrees));
    evenement('outil_suivi_developpe_couche_export_csv');
    dire('Fichier CSV préparé sur ton appareil.');
  });
  r.querySelector('[data-pdf]').addEventListener('click', () => {
    const entrees = journal.lire();
    if (entrees.length === 0) return;
    const metrique = serie(entrees, choixMetrique.value).length > 0 ? choixMetrique.value : 'charge';
    telechargerPdf(nomFichier('pdf', aujourdhui()), construirePdf(documentPdfSuivi(entrees, metrique, aujourdhui(), courbePdf)));
    evenement('outil_suivi_developpe_couche_export_pdf');
    dire('Fichier PDF préparé sur ton appareil.');
  });

  const effacer = r.querySelector('[data-effacer]');
  let confirmation = null;
  effacer.addEventListener('click', () => {
    if (confirmation === null) {
      effacer.textContent = 'Confirmer : tout effacer';
      confirmation = setTimeout(() => { effacer.textContent = 'Effacer mon tableau'; confirmation = null; }, 6000);
      return;
    }
    clearTimeout(confirmation);
    confirmation = null;
    effacer.textContent = 'Effacer mon tableau';
    journal.vider();
    dire('Tableau effacé de cet appareil.');
    rendreHistorique();
  });

  if (!journal.persistant) dire('Le stockage de ce navigateur est indisponible : le tableau ne sera pas conservé entre deux visites.');
  rendreHistorique();
}
