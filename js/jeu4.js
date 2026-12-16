'use strict';

/* ==========================================================================
   Jeu 4 : une année, trois films
   - une année est affichée, trois films de la même époque sont proposés
   - UN SEUL des trois films est sorti cette année-là, et les trois films ont trois années différentes
   - 1 point si on trouve le bon film, 0 sinon
   - 20 questions, deux questions d'une même partie n'ont jamais la même année
   - note finale sur 20, affichée et enregistrée par js/resultat.js
   ========================================================================== */

(() => {
  const NB_QUESTIONS = 20;
  const NB_PROPOSITIONS = 3;

  const $ = (sel) => document.querySelector(sel);

  const ecrans = {
    intro: $('#ecran-intro'),
    quiz: $('#ecran-quiz'),
    fin: $('#ecran-fin'),
  };

  const cartes = [$('#carte-0'), $('#carte-1'), $('#carte-2')].map((bouton) => ({
    bouton,
    titre: bouton.querySelector('.carte-titre'),
    annee: bouton.querySelector('.carte-annee'),
    badge: bouton.querySelector('.carte-badge'),
  }));

  const el = {
    introStatut: $('#intro-statut'),
    btnCommencer: $('#btn-commencer'),
    compteur: $('#compteur'),
    points: $('#points-courants'),
    progression: $('#progression'),
    barre: $('#barre'),
    anneeCible: $('#annee-cible'),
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

  /* ---------- Préparation des questions ---------- */

  /**
   * Pour chaque question, on tire une époque au hasard, puis un film cible et deux
   * intrus de CETTE époque. Les trois films ont toujours trois années différentes :
   * la bonne réponse est donc unique. Deux questions n'ont jamais la même année.
   * Les trois propositions sont mélangées.
   */
  function creerQuestions(liste) {
    const parEpoque = grouperParEpoque(liste);
    const anneesVues = new Set();
    const resultatQuestions = [];

    const intrusPossibles = (cible) =>
      parEpoque.get(cible.epoque).filter((f) => f.AnneeDeSortie !== cible.AnneeDeSortie);

    // Une cible est possible si son année n'a pas encore été posée
    // et si son époque contient assez d'AUTRES années pour les intrus.
    const ciblesPossibles = (films) =>
      films.filter(
        (f) => !anneesVues.has(f.AnneeDeSortie) && nbAnnees(intrusPossibles(f)) >= NB_PROPOSITIONS - 1
      );

    while (resultatQuestions.length < NB_QUESTIONS) {
      const epoquesPossibles = [...parEpoque.keys()].filter(
        (e) => ciblesPossibles(parEpoque.get(e)).length > 0
      );
      if (!epoquesPossibles.length) break;

      // Époque tirée selon son nombre de films possibles : chaque film a la même chance
      const epoque = auHasardPondere(epoquesPossibles, (e) => ciblesPossibles(parEpoque.get(e)).length);
      const cible = auHasard(ciblesPossibles(parEpoque.get(epoque)));
      const intrus = filmsAnneesDifferentes(intrusPossibles(cible), NB_PROPOSITIONS - 1);

      anneesVues.add(cible.AnneeDeSortie);
      resultatQuestions.push({
        annee: cible.AnneeDeSortie,
        bonne: cible,
        propositions: melanger([cible, ...intrus]),
      });
    }
    return resultatQuestions;
  }

  async function init() {
    try {
      films = await chargerFilms();
      if (nbAnnees(films) < NB_PROPOSITIONS) {
        throw new Error('Il faut des films d\'au moins 3 années différentes dans films.json.');
      }
      el.introStatut.textContent = `${films.length} films dans la liste. Prêt ?`;
      el.btnCommencer.disabled = false;
    } catch (erreur) {
      el.introStatut.textContent = messageErreur(erreur);
      el.introStatut.classList.add('statut-erreur');
    }
  }

  function demarrer() {
    questions = creerQuestions(films);
    if (!questions.length) {
      el.introStatut.textContent = 'Impossible de préparer une partie avec cette liste de films.';
      el.introStatut.classList.add('statut-erreur');
      afficherEcran('intro');
      return;
    }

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
    const question = questions[index];
    repondu = false;

    el.compteur.textContent = `Question ${index + 1} sur ${questions.length}`;
    el.barre.style.width = `${(index / questions.length) * 100}%`;
    el.progression.setAttribute('aria-valuenow', String(index));
    el.anneeCible.textContent = String(question.annee);

    cartes.forEach((carte, i) => {
      carte.titre.textContent = question.propositions[i].nomDuFilm;
      carte.annee.hidden = true;
      carte.badge.hidden = true;
      carte.bouton.classList.remove('juste', 'faux', 'neutre');
      carte.bouton.removeAttribute('aria-disabled');
    });

    el.feedback.hidden = true;
    el.feedback.classList.remove('ok', 'ko');
    cartes[0].bouton.focus();
  }

  function choisir(i) {
    if (repondu) return;
    repondu = true;

    const question = questions[index];
    const choisi = question.propositions[i];
    const juste = choisi.AnneeDeSortie === question.annee;

    if (juste) points++;
    details.push({
      film: `Année ${question.annee}`,
      reponse: choisi.AnneeDeSortie,
      bonneReponse: question.annee,
      correct: juste,
      choix: choisi.nomDuFilm,
      bonChoix: question.bonne.nomDuFilm,
    });

    // On révèle l'année de chaque film proposé
    cartes.forEach((carte, j) => {
      const film = question.propositions[j];
      carte.annee.textContent = String(film.AnneeDeSortie);
      carte.annee.hidden = false;
      carte.bouton.setAttribute('aria-disabled', 'true');

      if (film === question.bonne) {
        carte.bouton.classList.add('juste');
        carte.badge.textContent = 'Bonne réponse';
        carte.badge.hidden = false;
      } else if (j === i) {
        carte.bouton.classList.add('faux');
        carte.badge.textContent = 'Ton choix';
        carte.badge.hidden = false;
      } else {
        carte.bouton.classList.add('neutre');
      }
    });

    el.points.textContent = String(points);
    el.barre.style.width = `${((index + 1) / questions.length) * 100}%`;

    el.feedbackTexte.textContent = juste
      ? `Exact. ${question.bonne.nomDuFilm} est sorti en ${question.annee}. +1 point.`
      : `Raté. ${choisi.nomDuFilm} est sorti en ${choisi.AnneeDeSortie}. Le film de ${question.annee} était ${question.bonne.nomDuFilm}.`;

    el.feedback.classList.add(juste ? 'ok' : 'ko');
    el.btnSuivant.textContent = index === questions.length - 1 ? 'Voir mon résultat' : 'Question suivante';
    el.feedback.hidden = false;
    el.btnSuivant.focus();
  }

  function suivant() {
    index++;
    if (index >= questions.length) {
      afficherEcran('fin');
      resultat.afficher({ jeu: 4, score: points, total: questions.length, details });
    } else {
      afficherQuestion();
    }
  }

  /* ---------- Événements ---------- */

  el.btnCommencer.addEventListener('click', demarrer);
  cartes.forEach((carte, i) => carte.bouton.addEventListener('click', () => choisir(i)));
  el.btnSuivant.addEventListener('click', suivant);
  resultat.surRejouer(demarrer);

  init();
})();
