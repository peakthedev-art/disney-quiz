'use strict';

/* ==========================================================================
   Jeux de duel (page duel.html) : deux films face à face
   - duel.html?jeu=2 : trouve le film le plus récent
   - duel.html?jeu=3 : trouve le film le plus ancien
   - deux films de la même époque, avec TOUJOURS deux années de sortie différentes
   - un film n'apparaît qu'une fois par partie
   - 1 point si on clique sur le bon film, 0 sinon
   Le déroulé de la partie (compteur, correction, résultat) est dans js/partie.js.
   ========================================================================== */

(() => {
  const JEUX = {
    2: {
      titre: 'Jeu 2 : le plus récent',
      consigne: 'Quel film est sorti le plus récemment ?',
      chapo: 'Clique sur celui qui est sorti en dernier.',
      libelle: 'Le plus récent',
      relation: 'après',
      gagne: (a, b) => a.AnneeDeSortie > b.AnneeDeSortie,
    },
    3: {
      titre: 'Jeu 3 : le plus ancien',
      consigne: 'Quel film est sorti en premier ?',
      chapo: 'Clique sur celui qui est sorti en premier.',
      libelle: 'Le plus ancien',
      relation: 'avant',
      gagne: (a, b) => a.AnneeDeSortie < b.AnneeDeSortie,
    },
  };

  const numero = new URLSearchParams(location.search).get('jeu') === '3' ? 3 : 2;
  const reglage = JEUX[numero];

  // La page sert aux deux jeux : on y met les textes du jeu demandé
  document.title = `Disney, quelle année ? ${reglage.titre.split(' :')[0]}`;
  $('#titre-jeu').textContent = reglage.titre;
  $('#chapo-jeu').prepend(`Deux films apparaissent face à face. ${reglage.chapo} `);
  $('#consigne').textContent = reglage.consigne;

  /**
   * Pour chaque duel, on tire une époque puis deux films de CETTE époque, d'années différentes.
   * Un film n'est utilisé qu'une fois par partie.
   */
  function creerDuels(liste, nb) {
    const reserve = grouperParEpoque(liste); // films encore disponibles, par époque
    const duels = [];

    while (duels.length < nb) {
      const epoquesPossibles = [...reserve.keys()].filter((e) => nbAnnees(reserve.get(e)) >= 2);
      if (!epoquesPossibles.length) break;

      const films = reserve.get(auHasardPondere(epoquesPossibles, (e) => poidsEpoque(reserve.get(e).length)));
      const [premier, second] = filmsAnneesDifferentes(films, 2);

      reserve.set(premier.epoque, films.filter((f) => f !== premier && f !== second));
      duels.push(melanger([premier, second])); // ordre gauche/droite aléatoire
    }
    return duels;
  }

  let duel = null;

  const cartes = creerCartes(2, (i) => {
    const choisi = duel[i];
    const autre = duel[1 - i];
    const juste = reglage.gagne(choisi, autre);
    const bon = juste ? choisi : autre; // le film qu'il fallait choisir

    const texte = juste
      ? `Bien vu. ${bon.nomDuFilm} (${bon.AnneeDeSortie}) est sorti ${reglage.relation} ${autre.nomDuFilm} (${autre.AnneeDeSortie}). +1 point.`
      : `Raté. ${bon.nomDuFilm} (${bon.AnneeDeSortie}) est sorti ${reglage.relation} ${choisi.nomDuFilm} (${choisi.AnneeDeSortie}).`;

    const corrige = partie.repondre({
      juste,
      texte,
      detail: {
        film: `${duel[0].nomDuFilm} ou ${duel[1].nomDuFilm}`,
        reponse: choisi.AnneeDeSortie,
        bonneReponse: bon.AnneeDeSortie,
        choix: choisi.nomDuFilm,
        bonChoix: bon.nomDuFilm,
      },
    });
    if (corrige) cartes.reveler(duel, juste ? i : 1 - i, i, reglage.libelle);
  });

  const partie = creerPartie({
    jeu: numero,
    unite: 'Duel',
    texteSuivant: 'Duel suivant',
    anneesMin: 2,
    preparer: creerDuels,
    montrer(nouveauDuel) {
      duel = nouveauDuel;
      cartes.afficher(duel);
    },
  });
})();
