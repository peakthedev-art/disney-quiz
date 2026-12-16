import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { Chiffres } from '../components/Chiffres';
import { NOMS_JEUX } from '../lib/films';
import { calculerStats, dateCourte, dateLongue, formaterNombre, noteSur20, trierParDate } from '../lib/format';
import { useDonnees } from '../lib/stockage';

const JEUX = [
  ['/jeu1', "Jeu 1 : devine l'année", "Un film s'affiche, fais glisser la réglette jusqu'à son année de sortie. 20 films par partie, 1 point par bonne réponse."],
  ['/jeu2', 'Jeu 2 : le plus récent', 'Deux films face à face, trouve celui qui est sorti en dernier. 20 duels par partie, 1 point par bonne réponse.'],
  ['/jeu3', 'Jeu 3 : le plus ancien', 'Deux films face à face, trouve celui qui est sorti en premier. 20 duels par partie, 1 point par bonne réponse.'],
  ['/jeu4', 'Jeu 4 : le bon film', "Une année s'affiche, trouve parmi 3 films celui qui est sorti cette année-là. 20 questions par partie."],
];

export function Accueil() {
  const { scores } = useDonnees();
  const stats = calculerStats(scores);
  const meilleure = stats.meilleurePartie;
  const dernieres = trierParDate(scores).slice(-10);

  return (
    <>
    <main className="container">
      <section className="hero">
        <div>
          <h1>Tu connais vraiment tes classiques Disney ?</h1>
          <p className="chapo">
            Quatre jeux pour tester ta mémoire des dates de sortie, des premiers classiques aux derniers Pixar. Chaque
            partie est notée sur 20 et gardée dans ton carnet.
          </p>
          <div className="actions">
            <a className="btn btn-primaire" href="#titre-jeux">
              Choisir un jeu
            </a>
            <Link className="btn btn-fantome" to="/historique">
              Voir l'historique
            </Link>
          </div>
        </div>

        <aside className="ticket">
          {meilleure ? (
            <>
              <p className="ticket-titre">Meilleure séance</p>
              <p className="ticket-note">
                <span>{formaterNombre(stats.meilleur)}</span>/20
              </p>
              <p className="ticket-pied">
                Jeu {meilleure.jeu} ({NOMS_JEUX[meilleure.jeu]}), {dateLongue(meilleure.date)}
              </p>
            </>
          ) : (
            <>
              <p className="ticket-titre">Aucune séance</p>
              <p className="ticket-note">
                <span>–</span>
              </p>
              <p className="ticket-pied">Ta première partie t'attend.</p>
            </>
          )}
        </aside>
      </section>

      <section className="bloc" aria-labelledby="titre-carnet">
        <h2 id="titre-carnet">Ton carnet</h2>
        <Chiffres stats={stats} />
        {scores.length ? (
          <figure className="courbe">
            <figcaption>Tes {dernieres.length > 1 ? `${dernieres.length} dernières notes` : 'dernière note'} sur 20</figcaption>
            <ol className="barres">
              {dernieres.map((s) => {
                const note = noteSur20(s);
                return (
                  <li key={s.id} title={`${formaterNombre(note)}/20 le ${dateLongue(s.date)}`}>
                    <div className="barre-zone">
                      <span className="val">{formaterNombre(note)}</span>
                      <span className="barre" style={{ '--h': `${(note / 20) * 100}%` } as CSSProperties} />
                    </div>
                    <span className="date">{dateCourte(s.date)}</span>
                  </li>
                );
              })}
            </ol>
          </figure>
        ) : (
          <>
            <p className="vide espace-haut">Ton carnet est vide. Choisis un jeu ci-dessous pour y inscrire ta première note.</p>
            <p className="vide">
              Tes parties sont gardées dans ce navigateur. Si tu en as une sauvegarde, importe-la depuis la{' '}
              <Link to="/profil">page Profil</Link>.
            </p>
          </>
        )}
      </section>

      <section className="bloc" aria-labelledby="titre-jeux">
        <h2 id="titre-jeux">Les jeux</h2>
        <div className="jeux">
          {JEUX.map(([href, titre, texte]) => (
            <Link key={href} className="jeu" to={href}>
              <h3>{titre}</h3>
              <p>{texte}</p>
              <span className="jeu-cta">Jouer maintenant</span>
            </Link>
          ))}
        </div>
      </section>
    </main>

    <footer className="site-footer">
      <p>Disney, quelle année ? Un projet de quiz sur les sorties des films Disney et Pixar.</p>
    </footer>
    </>
  );
}
