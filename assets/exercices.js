// Remplace l'image fixe d'un exercice par le mannequin animé, seulement quand il approche de l'écran.
(() => {
  'use strict';

  const MARGE = '200px';
  const VITESSE_LENTE = 0.4;

  function brancher(figure, lecteur, calme) {
    const commandes = figure.querySelector('.lecteur-commandes');
    const lecture = commandes.querySelector('[data-action="lecture"]');
    const ralenti = commandes.querySelector('[data-action="ralenti"]');
    let joue = !calme;
    const jouer = (etat) => {
      joue = etat;
      lecteur.lecture(joue);
      lecture.textContent = joue ? 'Pause' : 'Lire';
    };
    if (calme) lecteur.pose(1);
    jouer(joue);
    lecture.addEventListener('click', () => jouer(!joue));
    ralenti.addEventListener('click', () => {
      const lent = ralenti.getAttribute('aria-pressed') !== 'true';
      ralenti.setAttribute('aria-pressed', String(lent));
      lecteur.vitesse(lent ? VITESSE_LENTE : 1);
    });
    commandes.querySelectorAll('[data-vue]').forEach((bouton) => {
      bouton.addEventListener('click', () => lecteur.vue(Number(bouton.dataset.vue)));
    });
    commandes.hidden = false;
  }

  async function animer(figure) {
    const scene = figure.querySelector('.lecteur-scene');
    const image = scene.querySelector('img');
    const canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', image.alt);
    canvas.style.visibility = 'hidden';
    scene.append(canvas);
    try {
      const { creer } = await import(figure.dataset.moteur);
      const lecteur = await creer(canvas, figure.dataset.lecteur, { corps: figure.dataset.corps });
      canvas.style.visibility = '';
      image.hidden = true;
      image.style.display = 'none';
      brancher(figure, lecteur, window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (erreur) {
      // Sans WebGL ou sans réseau, l'image fixe reste en place.
      canvas.remove();
      console.warn('Lecteur 3D indisponible', erreur);
    }
  }

  const figures = document.querySelectorAll('[data-lecteur]');
  if (!('IntersectionObserver' in window) || navigator.connection?.saveData) return;
  const observateur = new IntersectionObserver((entrees) => {
    entrees.filter((entree) => entree.isIntersecting).forEach((entree) => {
      observateur.unobserve(entree.target);
      animer(entree.target);
    });
  }, { rootMargin: MARGE });
  figures.forEach((figure) => observateur.observe(figure));
})();
