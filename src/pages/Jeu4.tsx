import { useState } from 'react';
import { CarteFilm } from '../components/CarteFilm';
import { Partie, type QuestionProps } from '../components/Partie';
import { creerQuestionsJeu4, type QuestionJeu4 } from '../lib/films';

/* Jeu 4 : une année, trois films de la même époque (trois années différentes),
   un seul est sorti cette année-là. */

function QuestionAnnee({ question, repondre }: QuestionProps<QuestionJeu4>) {
  const [choisi, setChoisi] = useState<number | null>(null);
  const { annee, bonne, propositions } = question;

  function choisir(i: number) {
    const film = propositions[i];
    const juste = film === bonne;
    setChoisi(i);
    repondre({
      juste,
      texte: juste
        ? `Exact. ${bonne.nomDuFilm} est sorti en ${annee}. +1 point.`
        : `Raté. ${film.nomDuFilm} est sorti en ${film.AnneeDeSortie}. Le film de ${annee} était ${bonne.nomDuFilm}.`,
      detail: {
        film: `Année ${annee}`,
        reponse: film.AnneeDeSortie,
        bonneReponse: annee,
        choix: film.nomDuFilm,
        bonChoix: bonne.nomDuFilm,
      },
    });
  }

  return (
    <>
      <h2 id="consigne" className="consigne">
        Quel film est sorti en…
      </h2>
      <div className="pellicule">
        <p className="annee-cible">{annee}</p>
      </div>
      <div className="trio" role="group" aria-labelledby="consigne">
        {propositions.map((film, i) => (
          <CarteFilm
            key={film.nomDuFilm}
            film={film}
            etat={choisi === null ? null : i !== choisi ? 'neutre' : film === bonne ? 'juste' : 'faux'}
            badge={film === bonne ? 'Bonne réponse' : 'Ton choix'}
            focus={i === 0}
            onChoisir={() => choisir(i)}
          />
        ))}
      </div>
    </>
  );
}

export function Jeu4() {
  return (
    <Partie
      jeu={4}
      titre="Jeu 4 : le bon film"
      chapo="Une année s'affiche et trois films de la même époque te sont proposés, avec trois années de sortie différentes. Un seul est sorti cette année-là. Une bonne réponse vaut 1 point, une mauvaise 0. 20 questions par partie, note sur 20 à la fin."
      unite="Question"
      texteSuivant="Question suivante"
      preparer={() => creerQuestionsJeu4()}
      Question={QuestionAnnee}
    />
  );
}
