'use strict';

/* ==========================================================================
   Jeu 1 : devine l'année de sortie
   - 20 films tirés au hasard dans data/films.json, dans un ordre aléatoire
   - 1 point si l'année est exacte, 0 sinon
   - note finale sur 20, affichée et enregistrée par js/resultat.js
   ========================================================================== */

(() => {
  const NB_QUESTIONS = 20;
  const ANNEE_MIN = 1900;
  const ANNEE_MAX = new Date().getFullYear() + 1;

  const $ = (sel) => document.querySelector(sel);

  const ecrans = {
    intro: $('#ecran-intro'),
    quiz: $('#ecran-quiz'),
    fin: $('#ecran-fin'),
  };

  const el = {
    introStatut: $('#intro-statut'),
    btnCommencer: $('#btn-commencer'),
    compteur: $('#compteur'),
    points: $('#points-courants'),
    progression: $('#progression'),
    barre: $('#barre'),
    titre: $('#titre-film'),
    formulaire: $('#formulaire'),
    reponse: $('#reponse'),
    btnValider: $('#btn-valider'),
    erreurSaisie: $('#erreur-saisie'),
    feedback: $('#feedback'),
    feedbackTexte: $('#feedback-texte'),
    btnSuivant: $('#btn-suivant'),
  };

  const resultat = initialiserResultat();

  let films = [];
  let questions = [];
  let index = 0;
  let points = 0;
  let details = [];
  let repondu = false;

  /* ---------- Navigation entre écrans ---------- */

  function afficherEcran(nom) {
    Object.entries(ecrans).forEach(([cle, section]) => {
      section.hidden = cle !== nom;
    });
    window.scrollTo({ top: 0 });
  }

  /* ---------- Démarrage ---------- */

  async function init() {
    try {
      films = await chargerFilms();
      if (!films.length) throw new Error('La liste de films est vide.');
      el.introStatut.textContent = `${films.length} films dans la liste. Prêt ?`;
      el.btnCommencer.disabled = false;
    } catch (erreur) {
      el.introStatut.textContent = messageErreur(erreur);
      el.introStatut.classList.add('statut-erreur');
    }
  }

  function demarrer() {
    // Mélange aléatoire puis on garde les 20 premiers : tirage et ordre aléatoires.
    questions = melanger(films).slice(0, NB_QUESTIONS);
    index = 0;
    points = 0;
    details = [];

    el.points.textContent = '0';
    el.progression.setAttribute('aria-valuemax', String(questions.length));
    afficherEcran('quiz');
    afficherQuestion();
  }

  /* ---------- Une question ---------- */

  function afficherQuestion() {
    const film = questions[index];
    repondu = false;

    el.compteur.textContent = `Film ${index + 1} sur ${questions.length}`;
    el.barre.style.width = `${(index / questions.length) * 100}%`;
    el.progression.setAttribute('aria-valuenow', String(index));
    el.titre.textContent = film.nomDuFilm;

    el.reponse.value = '';
    el.reponse.disabled = false;
    el.btnValider.hidden = false;
    el.erreurSaisie.hidden = true;
    el.feedback.hidden = true;
    el.feedback.classList.remove('ok', 'ko');
    el.reponse.focus();
  }

  function pluriel(n, mot) {
    return `${n} ${mot}${n > 1 ? 's' : ''}`;
  }

  function valider(evenement) {
    evenement.preventDefault();
    if (repondu) return;

    const brut = el.reponse.value.trim();
    const reponse = Number(brut);

    if (brut === '' || !Number.isInteger(reponse) || reponse < ANNEE_MIN || reponse > ANNEE_MAX) {
      el.erreurSaisie.textContent = `Entre une année complète entre ${ANNEE_MIN} et ${ANNEE_MAX}.`;
      el.erreurSaisie.hidden = false;
      el.reponse.focus();
      return;
    }

    const film = questions[index];
    const bonne = film.AnneeDeSortie;
    const juste = reponse === bonne;

    repondu = true;
    if (juste) points++;
    details.push({ film: film.nomDuFilm, reponse, bonneReponse: bonne, correct: juste });

    el.points.textContent = String(points);
    el.barre.style.width = `${((index + 1) / questions.length) * 100}%`;
    el.erreurSaisie.hidden = true;
    el.reponse.disabled = true;
    el.btnValider.hidden = true;

    if (juste) {
      el.feedbackTexte.textContent = `Exact, il est sorti en ${bonne}. +1 point.`;
    } else {
      const ecart = Math.abs(reponse - bonne);
      const sens = reponse > bonne ? 'trop récent' : 'trop ancien';
      el.feedbackTexte.textContent =
        `Raté. Il est sorti en ${bonne} (${pluriel(ecart, 'an')} d'écart, ${sens}).`;
    }

    el.feedback.classList.add(juste ? 'ok' : 'ko');
    el.btnSuivant.textContent = index === questions.length - 1 ? 'Voir mon résultat' : 'Film suivant';
    el.feedback.hidden = false;
    el.btnSuivant.focus();
  }

  function suivant() {
    index++;
    if (index >= questions.length) {
      afficherEcran('fin');
      resultat.afficher({ jeu: 1, score: points, total: questions.length, details });
    } else {
      afficherQuestion();
    }
  }

  /* ---------- Événements ---------- */

  el.btnCommencer.addEventListener('click', demarrer);
  el.formulaire.addEventListener('submit', valider);
  el.btnSuivant.addEventListener('click', suivant);
  resultat.surRejouer(demarrer);

  init();
})();
