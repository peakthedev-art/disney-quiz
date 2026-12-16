'use strict';

/* ==========================================================================
   Jeu 1 : devine l'année de sortie
   - films tirés au hasard dans data/films.json, dans un ordre aléatoire
   - on choisit l'année en faisant glisser une réglette (js/regle-annees.js)
   - 1 point si l'année est exacte, 0 sinon
   Le déroulé de la partie (compteur, correction, résultat) est dans js/partie.js.
   ========================================================================== */

(() => {
  const ANNEE_MIN = 1930;
  const ANNEE_MAX = new Date().getFullYear() + 1;
  const ANNEE_DEPART = 2000; // position de la réglette au début de chaque question (milieu des films)

  const el = {
    titre: $('#titre-film'),
    formulaire: $('#formulaire'),
    actions: $('.regle-actions'),
    regle: $('#regle'),
  };

  const regle = creerRegleAnnees(el.regle, {
    min: ANNEE_MIN,
    max: ANNEE_MAX,
    depart: ANNEE_DEPART,
    surValidation: () => el.formulaire.requestSubmit(),
  });

  function activerCommandes(actives) {
    // Après validation, les boutons laissent la place au message de correction
    el.actions.hidden = !actives;
    regle.verrouiller(!actives);
  }

  let filmEnCours = null;

  const partie = creerPartie({
    jeu: 1,
    unite: 'Film',
    texteSuivant: 'Film suivant',
    // Mélange aléatoire puis on garde les premiers : tirage et ordre aléatoires
    preparer: (films, nb) => melanger(films).slice(0, nb),
    montrer(film) {
      filmEnCours = film;
      el.titre.textContent = film.nomDuFilm;
      regle.reinitialiser(ANNEE_DEPART);
      activerCommandes(true);
      el.regle.focus({ preventScroll: true });
    },
  });

  el.formulaire.addEventListener('submit', (evenement) => {
    evenement.preventDefault();
    const film = filmEnCours;
    const reponse = regle.valeur();
    const bonne = film.AnneeDeSortie;
    const juste = reponse === bonne;

    const ecart = Math.abs(reponse - bonne);
    const texte = juste
      ? `Exact, il est sorti en ${bonne}. +1 point.`
      : `Raté. Il est sorti en ${bonne} (${pluriel(ecart, 'an')} d'écart, ${reponse > bonne ? 'trop récent' : 'trop ancien'}).`;

    if (!partie.repondre({ juste, detail: { film: film.nomDuFilm, reponse, bonneReponse: bonne }, texte })) return;
    activerCommandes(false);
    regle.montrerResultat(reponse, bonne);
  });

  $('#btn-annee-moins').addEventListener('click', () => regle.deplacer(-1));
  $('#btn-annee-plus').addEventListener('click', () => regle.deplacer(1));
})();
