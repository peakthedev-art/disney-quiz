import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Detail, NumeroJeu } from '../types';
import { Recap } from './Recap';

const CIRCONFERENCE = 2 * Math.PI * 52;

function messageFinal(note: number): string {
  if (note >= 18) return 'Mémoire de cinémathèque. Tu connais ton Disney sur le bout des doigts.';
  if (note >= 14) return "Très solide. Quelques films t'ont échappé.";
  if (note >= 9) return 'Pas mal du tout. Il reste des classiques à réviser.';
  if (note >= 4) return 'Un début honorable. Rejoue pour progresser.';
  return "Une séance de rattrapage s'impose.";
}

/** Enregistrement de la partie : signature par le serveur puis stockage dans le navigateur. */
export type Sauvegarde =
  | { etat: 'encours' }
  | { etat: 'ok' }
  | { etat: 'non-signee'; texte: string }
  | { etat: 'erreur'; texte: string };

function texteSauvegarde(s: Sauvegarde): string {
  if (s.etat === 'encours') return 'Enregistrement du score…';
  if (s.etat === 'ok') return 'Score enregistré dans ton historique.';
  if (s.etat === 'non-signee') return `Score enregistré dans ton historique. ${s.texte}`;
  return `Le score n'a pas pu être enregistré. ${s.texte}`;
}

interface Props {
  jeu: NumeroJeu;
  score: number;
  total: number;
  details: Detail[];
  sauvegarde: Sauvegarde;
  onRejouer: () => void;
}

/** Écran de fin commun à tous les jeux : note animée, anneau, message et récap. */
export function Resultat({ jeu, score, total, details, sauvegarde, onRejouer }: Props) {
  const titre = useRef<HTMLHeadingElement>(null);
  const [noteAffichee, setNoteAffichee] = useState(0);
  const [rempli, setRempli] = useState(false);

  useEffect(() => {
    // Le bouton qui avait le focus a disparu : on le place sur le titre de l'écran
    titre.current?.focus({ preventScroll: true });

    const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setRempli(true)); // déclenche la transition de l'anneau
    });
    if (reduit || score === 0) {
      setNoteAffichee(score);
      return () => cancelAnimationFrame(frame);
    }
    const debut = performance.now();
    let compteur = 0;
    const etape = (maintenant: number) => {
      const t = Math.min((maintenant - debut) / 1000, 1);
      setNoteAffichee(Math.round(score * t));
      if (t < 1) compteur = requestAnimationFrame(etape);
    };
    compteur = requestAnimationFrame(etape);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(compteur);
    };
  }, [score]);

  return (
    <section className="panneau">
      <h1 ref={titre} tabIndex={-1}>
        Séance terminée
      </h1>
      <div className="fin-haut">
        <div className="anneau">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle className="fond" cx="60" cy="60" r="52" />
            <circle
              className="progres"
              cx="60"
              cy="60"
              r="52"
              transform="rotate(-90 60 60)"
              style={{
                strokeDasharray: CIRCONFERENCE,
                strokeDashoffset: rempli ? CIRCONFERENCE * (1 - score / total) : CIRCONFERENCE,
              }}
            />
          </svg>
          <p className="anneau-note">
            <span className="note-finale" aria-hidden="true">
              {noteAffichee}
            </span>
            <small className="note-total" aria-hidden="true">
              /{total}
            </small>
            <span className="visuellement-cache">
              Note finale : {score} sur {total}
            </span>
          </p>
        </div>
        <div className="fin-texte">
          <p className="message-fin">{messageFinal((score * 20) / total)}</p>
          <p className={`statut${sauvegarde.etat === 'erreur' || sauvegarde.etat === 'non-signee' ? ' statut-erreur' : ''}`} role="status">
            {texteSauvegarde(sauvegarde)}
          </p>
          <div className="actions">
            <button className="btn btn-primaire" type="button" onClick={onRejouer}>
              Rejouer
            </button>
            <Link className="btn btn-fantome" to="/">
              Retour à l'accueil
            </Link>
          </div>
        </div>
      </div>
      <h2>Ton récap</h2>
      <Recap details={details} jeu={jeu} />
    </section>
  );
}
