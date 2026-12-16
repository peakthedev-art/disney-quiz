'use strict';

/* ==========================================================================
   Déroulé d'une partie, commun aux quatre jeux
   - écran d'intro : chargement des films et de la configuration, vérification
     que les données du joueur sont lisibles (sinon on ne laisse pas jouer pour rien)
   - questions : compteur, points, barre de progression, correction, « Suivant »
   - écran de fin : js/resultat.js
   - quitter la page en cours de partie (ou avant l'enregistrement) demande confirmation

   Chaque jeu ne fournit que ce qui lui est propre :
     const partie = creerPartie({
       jeu: 2,
       unite: 'Duel',                    // « Duel 3 sur 20 »
       texteSuivant: 'Duel suivant',
       anneesMin: 2,                     // années différentes nécessaires dans films.json
       preparer: (films, nb) => [...],   // nb questions
       montrer: (question) => {...},     // affiche une question
     });
     partie.repondre({ juste, detail, texte }); // corrige la question en cours

   Pages qui l'utilisent : jeu1.html, duel.html (jeux 2 et 3), jeu4.html.
   ========================================================================== */

function creerPartie({ jeu, unite, texteSuivant, anneesMin = 1, preparer, montrer }) {
  const ecrans = { intro: $('#ecran-intro'), quiz: $('#ecran-quiz'), fin: $('#ecran-fin') };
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
  let nbQuestions = 20;
  let questions = [];
  let index = 0;
  let points = 0;
  let details = [];
  let repondu = false;
  let enJeu = false;

  function afficherEcran(nom) {
    Object.entries(ecrans).forEach(([cle, section]) => {
      section.hidden = cle !== nom;
    });
    window.scrollTo({ top: 0 });
  }

  function progression(fait) {
    el.barre.style.width = `${(fait / questions.length) * 100}%`;
    el.progression.setAttribute('aria-valuenow', String(fait));
  }

  async function init() {
    try {
      // chargerProfil vérifie au passage que les données du joueur sont lisibles
      const [liste, config] = await Promise.all([chargerFilms(), chargerConfig(), chargerProfil()]);
      films = liste;
      nbQuestions = config.nbQuestions;
      if (nbAnnees(films) < anneesMin) {
        throw new Error(`Il faut des films d'au moins ${anneesMin} années différentes dans films.json.`);
      }
      el.introStatut.textContent = `${films.length} films dans la liste. Prêt ?`;
      el.btnCommencer.disabled = false;
    } catch (erreur) {
      afficherErreur(el.introStatut, erreur);
    }
  }

  function demarrer() {
    questions = preparer(films, nbQuestions);
    // Une partie fait toujours nbQuestions questions (le serveur refuse les autres)
    if (questions.length < nbQuestions) {
      el.introStatut.textContent = `Pas assez de films pour préparer ${nbQuestions} questions différentes.`;
      el.introStatut.classList.add('statut-erreur');
      el.btnCommencer.disabled = true;
      afficherEcran('intro');
      return;
    }
    index = 0;
    points = 0;
    details = [];
    enJeu = true;

    el.points.textContent = '0';
    el.progression.setAttribute('aria-valuemax', String(questions.length));
    afficherEcran('quiz');
    afficherQuestion();
  }

  function afficherQuestion() {
    repondu = false;
    el.compteur.textContent = `${unite} ${index + 1} sur ${questions.length}`;
    progression(index);
    el.feedback.hidden = true;
    el.feedback.classList.remove('ok', 'ko');
    montrer(questions[index], index);
  }

  /** Corrige la question en cours. Renvoie false si elle a déjà été corrigée. */
  function repondre({ juste, detail, texte }) {
    if (repondu) return false;
    repondu = true;

    if (juste) points++;
    details.push({ ...detail, correct: juste });

    el.points.textContent = String(points);
    progression(index + 1);
    el.feedbackTexte.textContent = texte;
    el.feedback.classList.add(juste ? 'ok' : 'ko');
    el.btnSuivant.textContent = index === questions.length - 1 ? 'Voir mon résultat' : texteSuivant;
    el.feedback.hidden = false;
    // Sans faire défiler toute la page : le compteur (collant) reste visible
    el.btnSuivant.focus({ preventScroll: true });
    el.feedback.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return true;
  }

  function suivant() {
    index++;
    if (index >= questions.length) {
      enJeu = false;
      afficherEcran('fin');
      resultat.afficher({ jeu, score: points, total: questions.length, details });
    } else {
      afficherQuestion();
    }
  }

  // Quitter (menu, retour, rechargement, « Retour à l'accueil ») ferait perdre la partie
  window.addEventListener('beforeunload', (e) => {
    if ((enJeu && details.length > 0) || resultat.nonEnregistree()) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  el.btnCommencer.addEventListener('click', demarrer);
  el.btnSuivant.addEventListener('click', suivant);
  resultat.surRejouer(demarrer);
  init();

  return { repondre };
}

/**
 * Cartes de film cliquables des jeux 2, 3 et 4 (#carte-0, #carte-1…).
 *   const cartes = creerCartes(3, (i) => ...);   // appelé au clic sur la carte i
 *   cartes.afficher(films);                       // nouvelle question
 *   cartes.reveler(films, indexBon, indexChoisi, 'Bonne réponse');
 */
function creerCartes(nombre, surChoix) {
  const cartes = Array.from({ length: nombre }, (_, i) => {
    const bouton = document.getElementById(`carte-${i}`);
    bouton.innerHTML = `
      <span class="carte-titre"></span>
      <span class="carte-annee" hidden></span>
      <span class="carte-badge" hidden></span>`;
    bouton.addEventListener('click', () => surChoix(i));
    return {
      bouton,
      titre: bouton.querySelector('.carte-titre'),
      annee: bouton.querySelector('.carte-annee'),
      badge: bouton.querySelector('.carte-badge'),
    };
  });

  return {
    afficher(films) {
      cartes.forEach((carte, i) => {
        carte.titre.textContent = films[i].nomDuFilm;
        carte.annee.hidden = true;
        carte.badge.hidden = true;
        carte.bouton.classList.remove('juste', 'faux', 'neutre');
        carte.bouton.removeAttribute('aria-disabled');
      });
      cartes[0].bouton.focus({ preventScroll: true });
    },

    /** Révèle l'année de chaque film et marque le bon film et le choix du joueur. */
    reveler(films, indexBon, indexChoisi, libelleBon) {
      cartes.forEach((carte, j) => {
        carte.annee.textContent = String(films[j].AnneeDeSortie);
        carte.annee.hidden = false;
        carte.bouton.setAttribute('aria-disabled', 'true');
        if (j === indexBon) {
          carte.bouton.classList.add('juste');
          carte.badge.textContent = libelleBon;
          carte.badge.hidden = false;
        } else if (j === indexChoisi) {
          carte.bouton.classList.add('faux');
          carte.badge.textContent = 'Ton choix';
          carte.badge.hidden = false;
        } else {
          carte.bouton.classList.add('neutre');
        }
      });
    },
  };
}
