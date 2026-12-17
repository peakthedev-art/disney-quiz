import { useState } from 'react';
import { CarteFilm } from '../components/CarteFilm';
import { Partie, type QuestionProps } from '../components/Partie';
import { creerDuels } from '../lib/films';
import type { Film } from '../types';

/* Jeux 2 et 3 : deux films de la même époque, d'années différentes.
   Jeu 2 : trouver le plus récent. Jeu 3 : le plus ancien. */

const JEUX = {
  2: {
    titre: 'Jeu 2 : le plus récent',
    chapo: 'Clique sur celui qui est sorti en dernier.',
    consigne: 'Quel film est sorti le plus récemment ?',
    libelle: 'Le plus récent',
    relation: 'après',
    gagne: (a: Film, b: Film) => a.AnneeDeSortie > b.AnneeDeSortie,
  },
  3: {
    titre: 'Jeu 3 : le plus ancien',
    chapo: 'Clique sur celui qui est sorti en premier.',
    consigne: 'Quel film est sorti en premier ?',
    libelle: 'Le plus ancien',
    relation: 'avant',
    gagne: (a: Film, b: Film) => a.AnneeDeSortie < b.AnneeDeSortie,
  },
} as const;

type Reglage = (typeof JEUX)[2 | 3];

/** Composant de question d'un duel, réglé pour le jeu 2 ou 3. */
function creerQuestionDuel(reglage: Reglage) {
  return function QuestionDuel({ question: duel, repondre }: QuestionProps<[Film, Film]>) {
    const [choisi, setChoisi] = useState<number | null>(null);
    const indexBon = reglage.gagne(duel[0], duel[1]) ? 0 : 1;

    function choisir(i: number) {
      const film = duel[i];
      const autre = duel[1 - i];
      const bon = duel[indexBon];
      const juste = i === indexBon;
      setChoisi(i);
      repondre({
        juste,
        texte: juste
          ? `Bien vu. ${bon.nomDuFilm} (${bon.AnneeDeSortie}) est sorti ${reglage.relation} ${autre.nomDuFilm} (${autre.AnneeDeSortie}). +1 point.`
          : `Raté. ${bon.nomDuFilm} (${bon.AnneeDeSortie}) est sorti ${reglage.relation} ${film.nomDuFilm} (${film.AnneeDeSortie}).`,
        detail: {
          film: `${duel[0].nomDuFilm} ou ${duel[1].nomDuFilm}`,
          reponse: film.AnneeDeSortie,
          bonneReponse: bon.AnneeDeSortie,
          choix: film.nomDuFilm,
          bonChoix: bon.nomDuFilm,
        },
      });
    }

    const carte = (i: number) => (
      <CarteFilm
        film={duel[i]}
        etat={choisi === null ? null : i !== choisi ? 'neutre' : i === indexBon ? 'juste' : 'faux'}
        badge={i === indexBon ? reglage.libelle : 'Ton choix'}
        focus={i === 0}
        onChoisir={() => choisir(i)}
      />
    );

    return (
      <>
        <h2 id="consigne" className="consigne">
          {reglage.consigne}
        </h2>
        <div className="duel" role="group" aria-labelledby="consigne">
          {carte(0)}
          <span className="ou" aria-hidden="true">
            ou
          </span>
          {carte(1)}
        </div>
      </>
    );
  };
}

const QUESTIONS = { 2: creerQuestionDuel(JEUX[2]), 3: creerQuestionDuel(JEUX[3]) };

export function Duel({ jeu }: { jeu: 2 | 3 }) {
  const reglage = JEUX[jeu];
  return (
    <Partie
      key={jeu}
      jeu={jeu}
      titre={reglage.titre}
      chapo={`Deux films apparaissent face à face. ${reglage.chapo} Une bonne réponse vaut 1 point, une mauvaise 0. Les deux films sont de la même époque mais n'ont jamais la même année de sortie. 20 duels par partie, note sur 20 à la fin.`}
      unite="Duel"
      texteSuivant="Duel suivant"
      preparer={creerDuels}
      Question={QUESTIONS[jeu]}
    />
  );
}
