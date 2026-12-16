'use strict';

(async function () {
  const zoneChiffres = document.getElementById('chiffres');
  const zoneSeances = document.getElementById('seances');
  const listeRates = document.getElementById('rates');
  const filtre = document.getElementById('filtre-jeu');

  let tousLesScores = [];

  function rendreSeances(scores) {
    return trierParDate(scores, 'decroissant')
      .map((s) => {
        const details = Array.isArray(s.details) ? s.details : [];
        return `
          <details class="seance">
            <summary>
              <span>${dateLongue(s.date)}</span>
              <span class="seance-jeu">Jeu ${s.jeu} · ${echapper(NOMS_JEUX[s.jeu] || '')}</span>
              <span class="seance-note">${s.score}<small>/${s.total}</small></span>
            </summary>
            ${details.length
              ? `<ul class="recap">${rendreRecap(details, s.jeu)}</ul>`
              : '<p class="vide seance-vide">Aucun détail enregistré pour cette partie.</p>'}
          </details>`;
      })
      .join('');
  }

  /** Classement des films dont l'année est le plus souvent ratée, sur toutes les parties du jeu 1. */
  function rendreRates(scores) {
    const bilan = new Map();

    for (const s of scores.filter((p) => p.jeu === 1)) {
      for (const d of Array.isArray(s.details) ? s.details : []) {
        const entree = bilan.get(d.film) || { vus: 0, rates: 0, annee: d.bonneReponse };
        entree.vus++;
        if (!d.correct) entree.rates++;
        bilan.set(d.film, entree);
      }
    }

    const classement = [...bilan.entries()]
      .filter(([, b]) => b.rates > 0)
      .sort((a, b) => b[1].rates - a[1].rates || b[1].rates / b[1].vus - a[1].rates / a[1].vus)
      .slice(0, 6);

    if (!classement.length) {
      return '<li class="annee">Rien à signaler pour l\'instant. Joue quelques parties du jeu 1 pour voir apparaître tes points faibles.</li>';
    }

    return classement
      .map(([film, b]) => `
        <li>
          <span class="film">${echapper(film)}</span>
          <span class="annee">Raté ${b.rates} fois sur ${b.vus}, sorti en ${Number(b.annee)}</span>
        </li>`)
      .join('');
  }

  /** Chiffres et parties du jeu choisi dans le filtre (les films ratés ne dépendent pas du filtre). */
  function afficher() {
    const jeu = Number(filtre.value);
    const scores = jeu ? tousLesScores.filter((s) => s.jeu === jeu) : tousLesScores;

    zoneChiffres.innerHTML = rendreChiffres(calculerStats(scores));

    if (!scores.length) {
      zoneSeances.innerHTML = jeu
        ? '<p class="vide">Aucune partie pour ce jeu pour l\'instant.</p>'
        : '<p class="vide">Aucune partie pour l\'instant. <a href="index.html#titre-jeux">Choisis un jeu</a> pour remplir ton historique.</p>';
      return;
    }
    zoneSeances.innerHTML = rendreSeances(scores);
  }

  try {
    tousLesScores = await chargerScores();
    listeRates.innerHTML = rendreRates(tousLesScores);
    filtre.addEventListener('change', afficher);
    afficher();
  } catch (erreur) {
    zoneChiffres.innerHTML = blocErreur(erreur);
    zoneSeances.innerHTML = '';
    listeRates.innerHTML = '';
  }
})();
