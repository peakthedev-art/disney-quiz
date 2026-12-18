import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useBlocker } from 'react-router-dom';
import { FILMS, NB_QUESTIONS } from '../lib/films';
import { enregistrerPartie } from '../lib/stockage';
import type { Detail, NumeroJeu } from '../types';
import { Resultat, type Sauvegarde } from './Resultat';

export interface Reponse {
  juste: boolean;
  detail: Omit<Detail, 'correct'>;
  texte: string;
}

export interface QuestionProps<Q> {
  question: Q;
  repondre: (reponse: Reponse) => void;
}

interface Props<Q> {
  jeu: NumeroJeu;
  titre: string;
  chapo: ReactNode;
  /** « Film », « Duel », « Question » : « Duel 3 sur 20 » */
  unite: string;
  texteSuivant: string;
  preparer: () => Q[];
  /** Affiche une question ; remonté à chaque question (état local remis à zéro) */
  Question: (props: QuestionProps<Q>) => ReactNode;
}

/**
 * Déroulé d'une partie, commun aux quatre jeux : présentation, questions
 * (compteur, points, progression, correction), puis écran de fin et enregistrement.
 * Quitter la page en cours de partie demande confirmation.
 */
export function Partie<Q>({ jeu, titre, chapo, unite, texteSuivant, preparer, Question }: Props<Q>) {
  const [ecran, setEcran] = useState<'intro' | 'quiz' | 'fin'>('intro');
  const [numeroPartie, setNumeroPartie] = useState(0);
  const [questions, setQuestions] = useState<Q[]>([]);
  const [index, setIndex] = useState(0);
  const [details, setDetails] = useState<Detail[]>([]);
  const [feedback, setFeedback] = useState<{ juste: boolean; texte: string } | null>(null);
  const [erreurIntro, setErreurIntro] = useState<string | null>(null);
  const [sauvegarde, setSauvegarde] = useState<Sauvegarde>({ etat: 'encours' });
  const zoneFeedback = useRef<HTMLDivElement>(null);
  const btnSuivant = useRef<HTMLButtonElement>(null);

  const points = details.filter((d) => d.correct).length;
  const enJeu = ecran === 'quiz' && details.length > 0;

  // Quitter en cours de partie (menu, retour, rechargement) ferait perdre la partie
  const blocage = useBlocker(enJeu);
  useEffect(() => {
    if (blocage.state !== 'blocked') return;
    if (confirm('Ta partie en cours sera perdue. Quitter quand même ?')) blocage.proceed();
    else blocage.reset();
  }, [blocage]);
  useEffect(() => {
    if (!enJeu) return;
    const avertir = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', avertir);
    return () => window.removeEventListener('beforeunload', avertir);
  }, [enJeu]);

  // Après une réponse : focus sur « Suivant », sans faire défiler toute la page
  useEffect(() => {
    if (!feedback) return;
    btnSuivant.current?.focus({ preventScroll: true });
    zoneFeedback.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [feedback]);

  function demarrer() {
    const nouvelles = preparer();
    if (nouvelles.length < NB_QUESTIONS) {
      setErreurIntro(`Pas assez de films pour préparer ${NB_QUESTIONS} questions différentes.`);
      setEcran('intro');
      return;
    }
    setQuestions(nouvelles);
    setIndex(0);
    setDetails([]);
    setFeedback(null);
    setNumeroPartie((n) => n + 1);
    setEcran('quiz');
    window.scrollTo({ top: 0 });
  }

  function repondre({ juste, detail, texte }: Reponse) {
    if (feedback) return;
    setDetails((d) => [...d, { ...detail, correct: juste }]);
    setFeedback({ juste, texte });
  }

  function suivant() {
    if (index + 1 < questions.length) {
      setIndex(index + 1);
      setFeedback(null);
      return;
    }
    setSauvegarde({ etat: 'encours' });
    enregistrerPartie({ jeu, score: points, total: questions.length, details }).then(
      (avertissement) => setSauvegarde(avertissement ? { etat: 'non-signee', texte: avertissement } : { etat: 'ok' }),
      (e: unknown) => setSauvegarde({ etat: 'erreur', texte: e instanceof Error ? e.message : String(e) })
    );
    setEcran('fin');
    window.scrollTo({ top: 0 });
  }

  return (
    <main className="container etroit">
      {ecran === 'intro' && (
        <section className="panneau">
          <h1>{titre}</h1>
          <p className="chapo">{chapo}</p>
          <p className={`statut${erreurIntro ? ' statut-erreur' : ''}`} role="status">
            {erreurIntro ?? `${FILMS.length} films dans la liste. Prêt ?`}
          </p>
          <button className="btn btn-primaire" type="button" onClick={demarrer} disabled={Boolean(erreurIntro)}>
            Commencer la partie
          </button>
        </section>
      )}

      {ecran === 'quiz' && (
        <section className="panneau">
          <div className="quiz-haut">
            <p>
              {unite} {index + 1} sur {questions.length}
            </p>
            <p>
              Points : <strong>{points}</strong>
            </p>
          </div>
          <div
            className="progression"
            role="progressbar"
            aria-label="Progression de la partie"
            aria-valuemin={0}
            aria-valuemax={questions.length}
            aria-valuenow={details.length}
          >
            <span style={{ width: `${(details.length / questions.length) * 100}%` }} />
          </div>

          <Question key={`${numeroPartie}-${index}`} question={questions[index]} repondre={repondre} />

          {feedback && (
            <div ref={zoneFeedback} className={`feedback ${feedback.juste ? 'ok' : 'ko'}`} role="status">
              <p>{feedback.texte}</p>
              <button ref={btnSuivant} className="btn btn-primaire" type="button" onClick={suivant}>
                {index === questions.length - 1 ? 'Voir mon résultat' : texteSuivant}
              </button>
            </div>
          )}
        </section>
      )}

      {ecran === 'fin' && (
        <Resultat
          key={numeroPartie}
          jeu={jeu}
          score={points}
          total={questions.length}
          details={details}
          sauvegarde={sauvegarde}
          onRejouer={demarrer}
        />
      )}
    </main>
  );
}
