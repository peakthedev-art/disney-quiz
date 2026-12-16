import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Partie, type QuestionProps } from '../components/Partie';
import { creerQuestionsJeu1 } from '../lib/films';
import { pluriel } from '../lib/format';
import { RegleAnnees } from '../lib/regle';
import type { Film } from '../types';

/* Jeu 1 : devine l'année de sortie avec la réglette. 1 point si l'année est exacte. */

const ANNEE_MIN = 1930;
const ANNEE_MAX = new Date().getFullYear() + 1;
const ANNEE_DEPART = 2000; // milieu des films

function QuestionAnnee({ question: film, repondre }: QuestionProps<Film>) {
  const formulaire = useRef<HTMLFormElement>(null);
  const zoneRegle = useRef<HTMLDivElement>(null);
  const regle = useRef<RegleAnnees | null>(null);
  const [repondu, setRepondu] = useState(false);

  useEffect(() => {
    const instance = new RegleAnnees(zoneRegle.current!, {
      min: ANNEE_MIN,
      max: ANNEE_MAX,
      depart: ANNEE_DEPART,
      surValidation: () => formulaire.current?.requestSubmit(),
    });
    regle.current = instance;
    zoneRegle.current!.focus({ preventScroll: true });
    return () => instance.detruire();
  }, []);

  function valider(e: FormEvent) {
    e.preventDefault();
    const r = regle.current;
    if (!r || repondu) return;
    const reponse = r.valeur();
    const bonne = film.AnneeDeSortie;
    const juste = reponse === bonne;
    const ecart = Math.abs(reponse - bonne);

    setRepondu(true);
    r.verrouiller(true);
    r.montrerResultat(reponse, bonne);
    repondre({
      juste,
      detail: { film: film.nomDuFilm, reponse, bonneReponse: bonne },
      texte: juste
        ? `Exact, il est sorti en ${bonne}. +1 point.`
        : `Raté. Il est sorti en ${bonne} (${pluriel(ecart, 'an')} d'écart, ${reponse > bonne ? 'trop récent' : 'trop ancien'}).`,
    });
  }

  return (
    <>
      <div className="pellicule">
        <h2>{film.nomDuFilm}</h2>
      </div>

      <form ref={formulaire} onSubmit={valider} noValidate>
        <p id="consigne-annee" className="regle-consigne">
          En quelle année est-il sorti ? Fais glisser la réglette.
        </p>

        {/* La piste glisse, le rond central reste fixe */}
        <div ref={zoneRegle} className="regle" role="slider" tabIndex={0} aria-labelledby="consigne-annee">
          <div className="regle-piste" />
          <div className="regle-curseur" aria-hidden="true">
            <span className="regle-curseur-annee" />
          </div>
        </div>

        {!repondu && (
          <div className="regle-actions">
            <button className="btn btn-fantome btn-pas" type="button" aria-label="Une année plus tôt" onClick={() => regle.current?.deplacer(-1)}>
              ‹
            </button>
            <button className="btn btn-primaire" type="submit">
              Valider
            </button>
            <button className="btn btn-fantome btn-pas" type="button" aria-label="Une année plus tard" onClick={() => regle.current?.deplacer(1)}>
              ›
            </button>
          </div>
        )}
      </form>
    </>
  );
}

export function Jeu1() {
  return (
    <Partie
      jeu={1}
      titre="Jeu 1 : devine l'année"
      chapo="20 films sont tirés au hasard. Pour chacun, fais glisser la réglette jusqu'à son année de sortie et valide. Une bonne réponse vaut 1 point, une mauvaise 0. Tu obtiens une note sur 20 à la fin."
      unite="Film"
      texteSuivant="Film suivant"
      preparer={creerQuestionsJeu1}
      Question={QuestionAnnee}
    />
  );
}
