'use strict';

/* ==========================================================================
   Écran de résultat commun à tous les jeux
   Affiche la note, l'anneau animé, le récap, et enregistre la partie.
   Utilisation :
     const resultat = initialiserResultat();
     resultat.surRejouer(demarrer);
     resultat.afficher({ jeu: 1, score, total, details });
   ========================================================================== */

function initialiserResultat() {
  const CIRCONFERENCE = 2 * Math.PI * 52;
  const reduireMouvement = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (sel) => document.querySelector(sel);

  const el = {
    noteFinale: $('#note-finale'),
    noteTotal: $('#note-total'),
    anneau: $('#anneau-progres'),
    message: $('#message-fin'),
    statut: $('#statut-sauvegarde'),
    btnRejouer: $('#btn-rejouer'),
    btnReessayer: $('#btn-reessayer'),
    recap: $('#recap'),
  };

  let partie = null;
  let enregistree = false;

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
    if (enregistree || !partie) return;

    el.statut.classList.remove('statut-erreur');
    el.statut.textContent = 'Enregistrement du score…';
    el.btnReessayer.hidden = true;

    try {
      await enregistrerScore(partie);
      enregistree = true;
      el.statut.textContent = 'Score enregistré dans ton historique.';
    } catch (erreur) {
      el.statut.classList.add('statut-erreur');
      el.statut.textContent = `Le score n'a pas pu être enregistré. ${messageErreur(erreur)}`;
      el.btnReessayer.hidden = false;
    }
  }

  function afficher(nouvellePartie) {
    partie = nouvellePartie;
    enregistree = false;

    const { score, total, details } = partie;

    el.noteTotal.textContent = `/${total}`;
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

    sauvegarder();
  }

  el.btnReessayer.addEventListener('click', sauvegarder);

  return {
    afficher,
    surRejouer(fonction) {
      el.btnRejouer.addEventListener('click', fonction);
    },
  };
}
