import type { Detail, NumeroJeu, Partie } from '../types';
import { FILMS, epoqueDe } from './films';

/* ==========================================================================
   Lacunes : films et époques que le joueur rate le plus, pour les quatre jeux.

   Ce que « rater un film » veut dire selon le jeu :
   - jeu 1 : la mauvaise année a été donnée pour ce film
   - jeux 2 et 3 : le film était dans un duel perdu (les deux films du duel comptent)
   - jeu 4 : le film était celui de l'année demandée, et il n'a pas été trouvé
   ========================================================================== */

export interface BilanFilm {
  film: string;
  annee: number | null;
  vus: number;
  rates: number;
  /** Nombre d'erreurs par jeu, pour savoir où le film pose problème */
  parJeu: Partial<Record<NumeroJeu, number>>;
}

export interface BilanEpoque {
  epoque: number;
  questions: number;
  justes: number;
}

const ANNEES = new Map(FILMS.map((f) => [f.nomDuFilm, f.AnneeDeSortie]));

/** Années de 1935 à 1950, 1951 à 1960… pour une époque. */
export function libelleEpoque(epoque: number): string {
  if (epoque === 1) return '1935-1950';
  const debut = 1951 + (epoque - 2) * 10;
  return `${debut}-${debut + 9}`;
}

/** Films concernés par une question. */
function filmsDeLaQuestion(jeu: NumeroJeu, d: Detail): string[] {
  if (jeu === 1) return [d.film];
  if (jeu === 4) return d.bonChoix ? [d.bonChoix] : [];
  // Duel « A ou B » : le bon film, et l'autre retrouvé à partir du texte
  const bon = d.bonChoix;
  if (!bon) return [];
  if (d.film.startsWith(`${bon} ou `)) return [bon, d.film.slice(bon.length + 4)];
  if (d.film.endsWith(` ou ${bon}`)) return [d.film.slice(0, -(bon.length + 4)), bon];
  return [bon];
}

export function calculerLacunes(scores: Partie[]): { films: BilanFilm[]; epoques: BilanEpoque[] } {
  const films = new Map<string, BilanFilm>();
  const epoques = new Map<number, BilanEpoque>();

  for (const partie of scores) {
    for (const d of partie.details) {
      const epoque = epoqueDe(d.bonneReponse);
      const e = epoques.get(epoque) ?? { epoque, questions: 0, justes: 0 };
      e.questions++;
      if (d.correct) e.justes++;
      epoques.set(epoque, e);

      for (const nom of filmsDeLaQuestion(partie.jeu, d)) {
        const f = films.get(nom) ?? { film: nom, annee: ANNEES.get(nom) ?? null, vus: 0, rates: 0, parJeu: {} };
        f.vus++;
        if (!d.correct) {
          f.rates++;
          f.parJeu[partie.jeu] = (f.parJeu[partie.jeu] ?? 0) + 1;
        }
        films.set(nom, f);
      }
    }
  }

  return {
    films: [...films.values()]
      .filter((f) => f.rates > 0)
      .sort((a, b) => b.rates - a.rates || b.rates / b.vus - a.rates / a.vus || a.film.localeCompare(b.film)),
    epoques: [...epoques.values()].sort((a, b) => a.epoque - b.epoque),
  };
}
