'use strict';

/* ==========================================================================
   Jeu 4 : une année, trois films
   - une année est affichée, trois films de la même époque sont proposés
   - UN SEUL des trois films est sorti cette année-là, et les trois films ont trois années différentes
   - 1 point si on trouve le bon film, 0 sinon
   - deux questions d'une même partie n'ont jamais la même année
   Le déroulé de la partie (compteur, correction, résultat) est dans js/partie.js.
   ========================================================================== */

(() => {
  const NB_PROPOSITIONS = 3;

  /**
   * Pour chaque question, on tire une époque, puis un film cible et deux intrus de CETTE époque.
   * Les trois films ont toujours trois années différentes : la bonne réponse est donc unique.
   */
  function creerQuestions(liste, nb) {
    const parEpoque = grouperParEpoque(liste);
    const anneesVues = new Set();
    const questions = [];

    const intrusPossibles = (cible) =>
      parEpoque.get(cible.epoque).filter((f) => f.AnneeDeSortie !== cible.AnneeDeSortie);

    // Une cible est possible si son année n'a pas encore été posée
    // et si son époque contient assez d'AUTRES années pour les intrus.
    const ciblesPossibles = (films) =>
      films.filter(
        (f) => !anneesVues.has(f.AnneeDeSortie) && nbAnnees(intrusPossibles(f)) >= NB_PROPOSITIONS - 1
      );

    while (questions.length < nb) {
      const epoquesPossibles = [...parEpoque.keys()].filter((e) => ciblesPossibles(parEpoque.get(e)).length > 0);
      if (!epoquesPossibles.length) break;

      const epoque = auHasardPondere(epoquesPossibles, (e) => poidsEpoque(ciblesPossibles(parEpoque.get(e)).length));
      const cible = auHasard(ciblesPossibles(parEpoque.get(epoque)));
      const intrus = filmsAnneesDifferentes(intrusPossibles(cible), NB_PROPOSITIONS - 1);

      anneesVues.add(cible.AnneeDeSortie);
      questions.push({ annee: cible.AnneeDeSortie, bonne: cible, propositions: melanger([cible, ...intrus]) });
    }
    return questions;
  }

  let question = null;

  const cartes = creerCartes(NB_PROPOSITIONS, (i) => {
    const choisi = question.propositions[i];
    const juste = choisi === question.bonne;
    const texte = juste
      ? `Exact. ${question.bonne.nomDuFilm} est sorti en ${question.annee}. +1 point.`
      : `Raté. ${choisi.nomDuFilm} est sorti en ${choisi.AnneeDeSortie}. Le film de ${question.annee} était ${question.bonne.nomDuFilm}.`;

    const corrige = partie.repondre({
      juste,
      texte,
      detail: {
        film: `Année ${question.annee}`,
        reponse: choisi.AnneeDeSortie,
        bonneReponse: question.annee,
        choix: choisi.nomDuFilm,
        bonChoix: question.bonne.nomDuFilm,
      },
    });
    if (corrige) cartes.reveler(question.propositions, question.propositions.indexOf(question.bonne), i, 'Bonne réponse');
  });

  const partie = creerPartie({
    jeu: 4,
    unite: 'Question',
    texteSuivant: 'Question suivante',
    anneesMin: NB_PROPOSITIONS,
    preparer: creerQuestions,
    montrer(nouvelle) {
      question = nouvelle;
      $('#annee-cible').textContent = String(question.annee);
      cartes.afficher(question.propositions);
    },
  });
})();
