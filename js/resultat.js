'use strict';

/* ==========================================================================
   Écran de résultat commun à tous les jeux
   Construit l'écran dans <section id="ecran-fin">, affiche la note, l'anneau animé,
   le récap, et enregistre la partie.
   Utilisation (fait par js/partie.js) :
     const resultat = initialiserResultat();
     resultat.surRejouer(demarrer);
     resultat.afficher({ jeu: 1, score, total, details });
     resultat.nonEnregistree();  // vrai si la partie affichée n'est pas (encore) enregistrée
   ========================================================================== */

function initialiserResultat() {
  const CIRCONFERENCE = 2 * Math.PI * 52;
  const reduireMouvement = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ecran = document.getElementById('ecran-fin');

  ecran.innerHTML = `
    <h1 tabindex="-1">Séance terminée</h1>
    <div class="fin-haut">
      <div class="anneau">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle class="fond" cx="60" cy="60" r="52"></circle>
          <circle class="progres" cx="60" cy="60" r="52" transform="rotate(-90 60 60)"></circle>
        </svg>
        <p class="anneau-note">
          <span class="note-finale" aria-hidden="true">0</span><small class="note-total" aria-hidden="true">/20</small>
          <span class="note-lue visuellement-cache"></span>
        </p>
      </div>
      <div class="fin-texte">
        <p class="message-fin"></p>
        <p class="statut statut-sauvegarde" role="status"></p>
        <div class="actions">
          <button class="btn btn-primaire btn-rejouer" type="button">Rejouer</button>
          <a class="btn btn-fantome" href="index.html">Retour à l'accueil</a>
          <button class="btn btn-fantome btn-reessayer" type="button" hidden>Réessayer l'enregistrement</button>
        </div>
      </div>
    </div>
    <h2>Ton récap</h2>
    <ul class="recap"></ul>`;

  const el = {
    titre: ecran.querySelector('h1'),
    noteFinale: ecran.querySelector('.note-finale'),
    noteTotal: ecran.querySelector('.note-total'),
    noteLue: ecran.querySelector('.note-lue'),
    anneau: ecran.querySelector('.progres'),
    message: ecran.querySelector('.message-fin'),
    statut: ecran.querySelector('.statut-sauvegarde'),
    btnRejouer: ecran.querySelector('.btn-rejouer'),
    btnReessayer: ecran.querySelector('.btn-reessayer'),
    recap: ecran.querySelector('.recap'),
  };

  let partie = null;
  let enregistree = false;
  let enCours = false;

  function messageFinal(note) {
    if (note >= 18) return 'Mémoire de cinémathèque. Tu connais ton Disney sur le bout des doigts.';
    if (note >= 14) return "Très solide. Quelques films t'ont échappé.";
    if (note >= 9) return 'Pas mal du tout. Il reste des classiques à réviser.';
    if (note >= 4) return 'Un début honorable. Rejoue pour progresser.';
    return "Une séance de rattrapage s'impose.";
  }

  function animerNote(cible) {
    if (reduireMouvement || cible === 0) {
      el.noteFinale.textContent = String(cible);
      return;
    }
    const duree = 1000;
    const debut = performance.now();
    function etape(maintenant) {
      const t = Math.min((maintenant - debut) / duree, 1);
      el.noteFinale.textContent = String(Math.round(cible * t));
      if (t < 1) requestAnimationFrame(etape);
    }
    requestAnimationFrame(etape);
  }

  async function sauvegarder() {
    if (enregistree || enCours || !partie) return;
    enCours = true;
    el.statut.classList.remove('statut-erreur');
    el.statut.textContent = 'Enregistrement du score…';
    el.btnReessayer.hidden = true;

    try {
      await enregistrerScore(partie);
      enregistree = true;
      el.statut.textContent = 'Score enregistré dans ton historique.';
    } catch (erreur) {
      afficherErreur(el.statut, erreur);
      el.statut.prepend("Le score n'a pas pu être enregistré. ");
      el.btnReessayer.hidden = donneesIllisibles(erreur);
    } finally {
      enCours = false;
    }
  }

  function afficher(nouvellePartie) {
    partie = nouvellePartie;
    enregistree = false;

    const { score, total, details } = partie;

    el.noteTotal.textContent = `/${total}`;
    el.noteLue.textContent = `Note finale : ${score} sur ${total}`;
    el.message.textContent = messageFinal((score * 20) / total);
    el.recap.innerHTML = rendreRecap(details, partie.jeu);

    // L'anneau part de vide, puis se remplit à la frame suivante pour déclencher la transition.
    el.anneau.style.strokeDasharray = String(CIRCONFERENCE);
    el.anneau.style.strokeDashoffset = String(CIRCONFERENCE);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        el.anneau.style.strokeDashoffset = String(CIRCONFERENCE * (1 - score / total));
      });
    });
    animerNote(score);

    // Le bouton qui avait le focus vient d'être masqué : on le place sur le titre de l'écran
    el.titre.focus({ preventScroll: true });

    sauvegarder();
  }

  el.btnReessayer.addEventListener('click', sauvegarder);

  return {
    afficher,
    nonEnregistree: () => Boolean(partie && !enregistree && !enCours),
    surRejouer(fonction) {
      el.btnRejouer.addEventListener('click', () => {
        if (
          this.nonEnregistree() &&
          !confirm("Cette partie n'a pas été enregistrée. Si tu rejoues, elle sera perdue.\n\nRejouer quand même ?")
        ) {
          return;
        }
        fonction();
      });
    },
  };
}
