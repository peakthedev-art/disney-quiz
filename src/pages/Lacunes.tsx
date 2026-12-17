import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { NOMS_JEUX } from '../lib/films';
import { calculerLacunes, libelleEpoque } from '../lib/lacunes';
import { useDonnees } from '../lib/stockage';
import type { NumeroJeu } from '../types';

const NB_FILMS = 20;
const JEUX: NumeroJeu[] = [1, 2, 3, 4];

export function Lacunes() {
  const { scores } = useDonnees();
  const [filtre, setFiltre] = useState(0);
  const parties = useMemo(() => (filtre ? scores.filter((s) => s.jeu === filtre) : scores), [scores, filtre]);
  const { films, epoques } = useMemo(() => calculerLacunes(parties), [parties]);
  const pire = epoques.reduce<number | null>(
    (min, e) => (min === null || e.justes / e.questions < min ? e.justes / e.questions : min),
    null
  );

  return (
    <>
      <main className="container">
        <h1>Tes lacunes</h1>
        <p className="chapo">
          Les films et les époques qui te posent le plus de problèmes, d'après toutes tes parties. De quoi savoir quoi
          réviser.
        </p>

        <div className="filtre">
          <label htmlFor="filtre-lacunes">Afficher</label>
          <select id="filtre-lacunes" value={filtre} onChange={(e) => setFiltre(Number(e.target.value))}>
            <option value={0}>Tous les jeux</option>
            {JEUX.map((jeu) => (
              <option key={jeu} value={jeu}>
                Jeu {jeu} : {NOMS_JEUX[jeu].toLowerCase()}
              </option>
            ))}
          </select>
        </div>

        {parties.length === 0 ? (
          <p className="vide espace-haut">
            {filtre ? 'Aucune partie pour ce jeu pour l\'instant.' : "Aucune partie pour l'instant."}{' '}
            <Link to="/">Joue une partie</Link> pour découvrir tes points faibles.
          </p>
        ) : (
          <div className="lacunes-grille">
            <section className="bloc" aria-labelledby="titre-films">
              <h2 id="titre-films">Films à revoir</h2>
              {films.length === 0 ? (
                <p className="vide">Aucun film raté. Impressionnant !</p>
              ) : (
                <ol className="lacunes-films">
                  {films.slice(0, NB_FILMS).map((f) => (
                    <li key={f.film}>
                      <div className="lacune-titre">
                        <span className="film">{f.film}</span>
                        {f.annee !== null && <span className="lacune-annee">{f.annee}</span>}
                      </div>
                      <div className="lacune-detail">
                        <span>
                          Raté {f.rates} fois sur {f.vus}
                        </span>
                        {!filtre && (
                          <span className="lacune-jeux">
                            {JEUX.filter((j) => f.parJeu[j]).map((j) => (
                              <span key={j} className="pastille" title={`${f.parJeu[j]} erreur(s) au jeu ${j}`}>
                                Jeu {j}
                              </span>
                            ))}
                          </span>
                        )}
                      </div>
                      <span className="jauge" aria-hidden="true">
                        <span style={{ width: `${(f.rates / f.vus) * 100}%` }} />
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            <section className="bloc" aria-labelledby="titre-epoques">
              <h2 id="titre-epoques">Par époque</h2>
              <p className="lacune-note">Part de bonnes réponses selon l'année de sortie du film demandé.</p>
              <ul className="lacunes-epoques">
                {epoques.map((e) => {
                  const taux = e.justes / e.questions;
                  return (
                    <li key={e.epoque} className={taux === pire && epoques.length > 1 ? 'faible' : undefined}>
                      <div className="lacune-titre">
                        <span className="film">{libelleEpoque(e.epoque)}</span>
                        <span className="lacune-annee">{Math.round(taux * 100)} %</span>
                      </div>
                      <span className="jauge jauge-reussite" aria-hidden="true">
                        <span style={{ width: `${taux * 100}%` }} />
                      </span>
                      <span className="lacune-detail">
                        {e.justes} bonne{e.justes > 1 ? 's' : ''} réponse{e.justes > 1 ? 's' : ''} sur {e.questions}
                        {taux === pire && epoques.length > 1 ? ' · ton époque la plus faible' : ''}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        )}
      </main>

      <footer className="site-footer">
        <p>Tes parties sont gardées dans ce navigateur. Exporte-les depuis la page Profil pour les garder.</p>
      </footer>
    </>
  );
}
