import { useEffect, useRef } from 'react';
import type { Film } from '../types';

interface Props {
  film: Film;
  /** Après la réponse : juste ou faux pour la carte choisie, neutre pour les autres */
  etat: 'juste' | 'faux' | 'neutre' | null;
  badge?: string;
  focus?: boolean;
  onChoisir: () => void;
}

/** Carte de film cliquable des jeux 2, 3 et 4. L'année n'apparaît qu'après la réponse. */
export function CarteFilm({ film, etat, badge, focus, onChoisir }: Props) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (focus) ref.current?.focus({ preventScroll: true });
  }, [focus]);

  return (
    <button
      ref={ref}
      className={`carte-film${etat ? ` ${etat}` : ''}`}
      type="button"
      aria-disabled={etat ? true : undefined}
      onClick={() => {
        if (!etat) onChoisir();
      }}
    >
      <span className="carte-titre">{film.nomDuFilm}</span>
      {etat && <span className="carte-annee">{film.AnneeDeSortie}</span>}
      {(etat === 'juste' || etat === 'faux') && badge && <span className="carte-badge">{badge}</span>}
    </button>
  );
}
