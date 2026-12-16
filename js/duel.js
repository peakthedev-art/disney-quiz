'use strict';

/* ==========================================================================
   Jeux de duel : deux films face à face
   - jeu 2 : trouve le film le plus récent  (jeu2.html, data-sens="recent")
   - jeu 3 : trouve le film le plus ancien  (jeu3.html, data-sens="ancien")
   La page choisit le jeu via les attributs de sa balise script :
     <script src="js/duel.js" data-jeu="2" data-sens="recent"></script>
   - 20 duels de deux films tirés dans data/films.json, toujours de la même époque
   - les deux films d'un duel ont TOUJOURS une année de sortie différente
   - 1 point si on clique sur le bon film, 0 sinon
   - note finale sur 20, affichée et enregistrée par js/resultat.js
   ========================================================================== */

(() => {
  const NB_DUELS = 20;

  const reglages = document.currentScript.dataset;
  const NUMERO_JEU = Number(reglages.jeu);
  const CHERCHE_ANCIEN = reglages.sens === 'ancien';
  const LIBELLE = CHERCHE_ANCIEN ? 'Le plus ancien' : 'Le plus récent';
  const RELATION = CHERCHE_ANCIEN ? 'avant' : 'après';

  const $ = (sel) => document.querySelector(sel);

  const ecrans = {
    intro: $('#ecran-intro'),
    quiz: $('#ecran-quiz'),
    fin: $('#ecran-fin'),
  };

  const cartes = [$('#carte-0'), $('#carte-1')].map((bouton) => ({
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
    feedback: $('#feedback'),
    feedbackTexte: $('#feedback-texte'),
    btnSuivant: $('#btn-suivant'),
  };

  const resultat = initialiserResultat();

  let films = [];
  let duels = [];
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

  /* ---------- Préparation des duels ---------- */

  /** Vrai si la liste contient au moins deux années de sortie différentes. */
  function aDeuxAnnees(liste) {
    return new Set(liste.map((f) => f.AnneeDeSortie)).size >= 2;
  }

  /**
   * Pour chaque duel, on tire une époque au hasard puis deux films de CETTE époque.
   * Un film n'est utilisé qu'une fois par partie, et deux films de même année
   * ne sont jamais associés.
   */
  function creerDuels(liste) {
    const reserve = grouperParEpoque(liste); // films encore disponibles, par époque
    const resultatDuels = [];

    while (resultatDuels.length < NB_DUELS) {
      const epoquesPossibles = [...reserve.keys()].filter((e) => aDeuxAnnees(reserve.get(e)));
      if (!epoquesPossibles.length) break;

      const films = reserve.get(auHasard(epoquesPossibles));
      const premier = auHasard(films);
      const second = auHasard(films.filter((f) => f.AnneeDeSortie !== premier.AnneeDeSortie));

      reserve.set(premier.epoque, films.filter((f) => f !== premier && f !== second));
      resultatDuels.push(melanger([premier, second])); // ordre gauche/droite aléatoire
    }
    return resultatDuels;
  }

  async function init() {
    try {
      films = await chargerFilms();
      const annees = new Set(films.map((f) => f.AnneeDeSortie));
      if (annees.size < 2) {
        throw new Error('Il faut au moins deux films avec des années différentes dans films.json.');
      }
      el.introStatut.textContent = `${films.length} films dans la liste. Prêt ?`;
      el.btnCommencer.disabled = false;
    } catch (erreur) {
      el.introStatut.textContent = messageErreur(erreur);
      el.introStatut.classList.add('statut-erreur');
    }
  }

  function demarrer() {
    duels = creerDuels(films);
    index = 0;
    points = 0;
    details = [];

    el.points.textContent = '0';
    el.progression.setAttribute('aria-valuemax', String(duels.length));
    afficherEcran('quiz');
    afficherDuel();
  }

  /* ---------- Un duel ---------- */

  function afficherDuel() {
    const duel = duels[index];
    repondu = false;

    el.compteur.textContent = `Duel ${index + 1} sur ${duels.length}`;
    el.barre.style.width = `${(index / duels.length) * 100}%`;
    el.progression.setAttribute('aria-valuenow', String(index));

    cartes.forEach((carte, i) => {
      carte.titre.textContent = duel[i].nomDuFilm;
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

    const duel = duels[index];
    const choisi = duel[i];
    const autre = duel[1 - i];
    const juste = CHERCHE_ANCIEN
      ? choisi.AnneeDeSortie < autre.AnneeDeSortie
      : choisi.AnneeDeSortie > autre.AnneeDeSortie;
    const bon = juste ? choisi : autre; // le film qu'il fallait choisir
    const indexBon = juste ? i : 1 - i;

    if (juste) points++;
    details.push({
      film: `${duel[0].nomDuFilm} ou ${duel[1].nomDuFilm}`,
      reponse: choisi.AnneeDeSortie,
      bonneReponse: bon.AnneeDeSortie,
      correct: juste,
      choix: choisi.nomDuFilm,
      bonChoix: bon.nomDuFilm,
    });

    // On révèle l'année des deux films
    cartes.forEach((carte, j) => {
      carte.annee.textContent = String(duel[j].AnneeDeSortie);
      carte.annee.hidden = false;
      carte.bouton.setAttribute('aria-disabled', 'true');

      if (j === indexBon) {
        carte.bouton.classList.add('juste');
        carte.badge.textContent = LIBELLE;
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
    el.barre.style.width = `${((index + 1) / duels.length) * 100}%`;

    el.feedbackTexte.textContent = juste
      ? `Bien vu. ${bon.nomDuFilm} (${bon.AnneeDeSortie}) est sorti ${RELATION} ${autre.nomDuFilm} (${autre.AnneeDeSortie}). +1 point.`
      : `Raté. ${bon.nomDuFilm} (${bon.AnneeDeSortie}) est sorti ${RELATION} ${choisi.nomDuFilm} (${choisi.AnneeDeSortie}).`;

    el.feedback.classList.add(juste ? 'ok' : 'ko');
    el.btnSuivant.textContent = index === duels.length - 1 ? 'Voir mon résultat' : 'Duel suivant';
    el.feedback.hidden = false;
    el.btnSuivant.focus();
  }

  function suivant() {
    index++;
    if (index >= duels.length) {
      afficherEcran('fin');
      resultat.afficher({ jeu: NUMERO_JEU, score: points, total: duels.length, details });
    } else {
      afficherDuel();
    }
  }

  /* ---------- Événements ---------- */

  el.btnCommencer.addEventListener('click', demarrer);
  cartes.forEach((carte, i) => carte.bouton.addEventListener('click', () => choisir(i)));
  el.btnSuivant.addEventListener('click', suivant);
  resultat.surRejouer(demarrer);

  init();
})();
