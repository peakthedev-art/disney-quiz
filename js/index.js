'use strict';

(async function () {
  const ticket = document.getElementById('ticket');
  const carnet = document.getElementById('carnet');

  function rendreTicket(stats) {
    if (!stats.parties) {
      ticket.innerHTML = `
        <p class="ticket-titre">Aucune séance</p>
        <p class="ticket-note"><span>–</span></p>
        <p class="ticket-pied">Ta première partie t'attend.</p>`;
      return;
    }
    const meilleure = stats.meilleurePartie;
    ticket.innerHTML = `
      <p class="ticket-titre">Meilleure séance</p>
      <p class="ticket-note"><span>${formaterNombre(stats.meilleur)}</span>/20</p>
      <p class="ticket-pied">Jeu ${meilleure.jeu} (${echapper(NOMS_JEUX[meilleure.jeu] || '')}), ${dateLongue(meilleure.date)}</p>`;
  }

  function rendreHistogramme(scores) {
    const dernieres = trierParDate(scores).slice(-10);
    const barres = dernieres
      .map((s) => {
        const note = noteSur20(s);
        return `
          <li title="${formaterNombre(note)}/20 le ${dateLongue(s.date)}">
            <div class="barre-zone">
              <span class="val">${formaterNombre(note)}</span>
              <span class="barre" data-hauteur="${((note / 20) * 100).toFixed(1)}"></span>
            </div>
            <span class="date">${dateCourte(s.date)}</span>
          </li>`;
      })
      .join('');

    return `
      <figure class="courbe">
        <figcaption>Tes ${dernieres.length > 1 ? dernieres.length + ' dernières notes' : 'dernière note'} sur 20</figcaption>
        <ol class="barres">${barres}</ol>
      </figure>`;
  }

  try {
    const scores = await chargerScores();
    const stats = calculerStats(scores);
    rendreTicket(stats);

    if (!scores.length) {
      carnet.innerHTML = `
        ${rendreChiffres(stats)}
        <p class="vide espace-haut">Ton carnet est vide. Choisis un jeu ci-dessous pour y inscrire ta première note.</p>
        <p class="vide">Tes parties sont liées à ce navigateur. Si tu en as une sauvegarde, importe-la depuis la <a href="profil.html#titre-donnees">page Profil</a>.</p>`;
      return;
    }

    carnet.innerHTML = rendreChiffres(stats) + rendreHistogramme(scores);
    // Hauteur des barres par element.style (la CSP n'autorise pas les attributs style="…")
    carnet.querySelectorAll('.barre[data-hauteur]').forEach((barre) => {
      barre.style.setProperty('--h', `${barre.dataset.hauteur}%`);
    });
  } catch (erreur) {
    ticket.innerHTML = `
      <p class="ticket-titre">${donneesIllisibles(erreur) ? 'Données illisibles' : 'Hors ligne'}</p>
      <p class="ticket-note"><span>–</span></p>
      <p class="ticket-pied">Scores indisponibles</p>`;
    carnet.innerHTML = blocErreur(erreur);
  }
})();
