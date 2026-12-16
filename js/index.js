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
    ticket.innerHTML = `
      <p class="ticket-titre">Meilleure séance</p>
      <p class="ticket-note"><span>${formaterNombre(stats.meilleur)}</span>/20</p>
      <p class="ticket-pied">Jeu ${stats.meilleurePartie.jeu}, ${dateLongue(stats.meilleurePartie.date)}</p>`;
  }

  function rendreHistogramme(scores) {
    const dernieres = [...scores]
      .sort((a, b) => new Date(a.date) - new Date(b.date))
      .slice(-10);

    const barres = dernieres
      .map((s) => {
        const note = noteSur20(s);
        return `
          <li title="${formaterNombre(note)}/20 le ${dateLongue(s.date)}">
            <div class="barre-zone">
              <span class="val">${formaterNombre(note)}</span>
              <span class="barre" style="--h:${((note / 20) * 100).toFixed(1)}%"></span>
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
        <p class="vide" style="margin-top:1.2rem">Ton carnet est vide. Choisis un jeu ci-dessous pour y inscrire ta première note.</p>`;
      return;
    }

    carnet.innerHTML = rendreChiffres(stats) + rendreHistogramme(scores);
  } catch (erreur) {
    ticket.innerHTML = `
      <p class="ticket-titre">Hors ligne</p>
      <p class="ticket-note"><span>–</span></p>
      <p class="ticket-pied">Scores indisponibles</p>`;
    carnet.innerHTML = blocErreur(erreur);
  }
})();
