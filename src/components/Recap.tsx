import type { Detail, NumeroJeu } from '../types';

/**
 * Lignes de récap d'une partie.
 * jeu 1 : année de sortie / jeux 2 et 3 : film le plus récent ou le plus ancien / jeu 4 : film d'une année
 */
export function Recap({ details, jeu }: { details: Detail[]; jeu: NumeroJeu }) {
  return (
    <ul className="recap">
      {details.map((d, i) => {
        const choix = !d.correct && d.choix ? `, tu as choisi ${d.choix} (${d.reponse})` : '';
        let info;
        if (jeu === 4) {
          info = (
            <>
              Sorti en {d.bonneReponse} : <strong>{d.bonChoix}</strong>
              {choix}
            </>
          );
        } else if (jeu === 2 || jeu === 3) {
          info = (
            <>
              {jeu === 3 ? 'Plus ancien' : 'Plus récent'} : <strong>{d.bonChoix}</strong> ({d.bonneReponse})
              {choix}
            </>
          );
        } else {
          info = (
            <>
              Sorti en <strong>{d.bonneReponse}</strong>
              {d.correct ? '' : `, tu as répondu ${d.reponse}`}
            </>
          );
        }

        return (
          <li key={i} className={`${d.correct ? 'ok' : 'ko'}${jeu === 1 ? '' : ' long'}`}>
            <span className="verdict">{d.correct ? 'Juste' : 'Faux'}</span>
            <span className="film">{d.film}</span>
            <span className="annee">{info}</span>
          </li>
        );
      })}
    </ul>
  );
}
