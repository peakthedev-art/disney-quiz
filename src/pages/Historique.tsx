import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Chiffres } from '../components/Chiffres';
import { Recap } from '../components/Recap';
import { NOMS_JEUX } from '../lib/films';
import { calculerStats, dateLongue, trierParDate } from '../lib/format';
import { useDonnees } from '../lib/stockage';
import type { NumeroJeu, Partie } from '../types';

/** Films dont l'année est le plus souvent ratée au jeu 1. */
function filmsRates(scores: Partie[]) {
  const bilan = new Map<string, { vus: number; rates: number; annee: number }>();
  for (const s of scores) {
    if (s.jeu !== 1) continue;
    for (const d of s.details) {
      const entree = bilan.get(d.film) ?? { vus: 0, rates: 0, annee: d.bonneReponse };
      entree.vus++;
      if (!d.correct) entree.rates++;
      bilan.set(d.film, entree);
    }
  }
  return [...bilan.entries()]
    .filter(([, b]) => b.rates > 0)
    .sort((a, b) => b[1].rates - a[1].rates || b[1].rates / b[1].vus - a[1].rates / a[1].vus)
    .slice(0, 6);
}

export function Historique() {
  const { scores } = useDonnees();
  const [filtre, setFiltre] = useState(0);
  const rates = useMemo(() => filmsRates(scores), [scores]);
  const affichees = filtre ? scores.filter((s) => s.jeu === filtre) : scores;

  return (
    <>
      <main className="container">
        <h1>Historique</h1>
        <p className="chapo">
          Toutes tes parties, de la plus récente à la plus ancienne. Ouvre une partie pour revoir chaque réponse.
        </p>

        <div className="filtre">
          <label htmlFor="filtre-jeu">Afficher</label>
          <select id="filtre-jeu" value={filtre} onChange={(e) => setFiltre(Number(e.target.value))}>
            <option value={0}>Tous les jeux</option>
            {([1, 2, 3, 4] as NumeroJeu[]).map((jeu) => (
              <option key={jeu} value={jeu}>
                Jeu {jeu} : {NOMS_JEUX[jeu].toLowerCase()}
              </option>
            ))}
          </select>
        </div>

        <div className="bloc">
          <Chiffres stats={calculerStats(affichees)} />
        </div>

        <div className="historique-grille">
          <section aria-labelledby="titre-parties">
            <h2 id="titre-parties">Tes parties</h2>
            <div className="seances">
              {affichees.length === 0 ? (
                <p className="vide">
                  {filtre ? (
                    "Aucune partie pour ce jeu pour l'instant."
                  ) : (
                    <>
                      Aucune partie pour l'instant. <Link to="/">Choisis un jeu</Link> pour remplir ton historique.
                    </>
                  )}
                </p>
              ) : (
                trierParDate(affichees, 'decroissant').map((s) => (
                  <details key={s.id} className="seance">
                    <summary>
                      <span>{dateLongue(s.date)}</span>
                      <span className="seance-jeu">
                        Jeu {s.jeu} · {NOMS_JEUX[s.jeu]}
                      </span>
                      <span className="seance-note">
                        {s.score}
                        <small>/{s.total}</small>
                      </span>
                    </summary>
                    <Recap details={s.details} jeu={s.jeu} />
                  </details>
                ))
              )}
            </div>
          </section>

          <section aria-labelledby="titre-rates">
            <h2 id="titre-rates">Films les plus ratés au jeu 1</h2>
            <ul className="rates">
              {rates.length === 0 ? (
                <li className="annee">
                  Rien à signaler pour l'instant. Joue quelques parties du jeu 1 pour voir apparaître tes points faibles.
                </li>
              ) : (
                rates.map(([film, b]) => (
                  <li key={film}>
                    <span className="film">{film}</span>
                    <span className="annee">
                      Raté {b.rates} fois sur {b.vus}, sorti en {b.annee}
                    </span>
                  </li>
                ))
              )}
            </ul>
          </section>
        </div>
      </main>

      <footer className="site-footer">
        <p>Tes parties sont gardées dans ce navigateur. Exporte-les depuis la page Profil pour les garder.</p>
      </footer>
    </>
  );
}
