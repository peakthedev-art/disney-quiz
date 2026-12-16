import liste from '../data/films.json';
import type { Film, NumeroJeu } from '../types';

export const NB_QUESTIONS = 20;

export const NOMS_JEUX: Record<NumeroJeu, string> = {
  1: "Devine l'année",
  2: 'Le plus récent',
  3: 'Le plus ancien',
  4: 'Le bon film',
};

/** Époque d'une année : 1 = 1935 à 1950, 2 = 1951 à 1960, 3 = 1961 à 1970, etc. */
export function epoqueDe(annee: number): number {
  return annee <= 1950 ? 1 : Math.ceil((annee - 1950) / 10) + 1;
}

/** Liste des films, avec l'époque toujours déduite de l'année. */
export const FILMS: Film[] = liste.map((f) => ({ ...f, epoque: epoqueDe(f.AnneeDeSortie) }));

export function grouperParEpoque(films: Film[]): Map<number, Film[]> {
  const groupes = new Map<number, Film[]>();
  for (const film of films) {
    const groupe = groupes.get(film.epoque) ?? [];
    groupe.push(film);
    groupes.set(film.epoque, groupe);
  }
  return groupes;
}

export function auHasard<T>(tableau: T[]): T {
  return tableau[Math.floor(Math.random() * tableau.length)];
}

/** Élément tiré au hasard, avec une probabilité proportionnelle à son poids. */
export function auHasardPondere<T>(tableau: T[], poids: (element: T) => number): T {
  const poidsListe = tableau.map(poids);
  let tirage = Math.random() * poidsListe.reduce((a, b) => a + b, 0);
  for (let i = 0; i < tableau.length; i++) {
    tirage -= poidsListe[i];
    if (tirage < 0) return tableau[i];
  }
  return tableau[tableau.length - 1];
}

/**
 * Poids d'une époque selon son nombre de films : la racine carrée.
 * Les grandes époques sortent plus souvent, sans écraser les petites.
 */
export const poidsEpoque = (nombreDeFilms: number) => Math.sqrt(nombreDeFilms);

export function nbAnnees(films: Film[]): number {
  return new Set(films.map((f) => f.AnneeDeSortie)).size;
}

/** Mélange de Fisher-Yates sur une copie du tableau. */
export function melanger<T>(tableau: T[]): T[] {
  const copie = [...tableau];
  for (let i = copie.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copie[i], copie[j]] = [copie[j], copie[i]];
  }
  return copie;
}

/**
 * Tire `nombre` films ayant tous une année de sortie différente : on choisit des années
 * distinctes (chacune selon son nombre de films), puis un film au hasard dans chacune.
 */
export function filmsAnneesDifferentes(films: Film[], nombre: number): Film[] {
  const parAnnee = new Map<number, Film[]>();
  for (const film of films) {
    parAnnee.set(film.AnneeDeSortie, [...(parAnnee.get(film.AnneeDeSortie) ?? []), film]);
  }
  const restantes = [...parAnnee.keys()];
  const choisis: Film[] = [];
  while (choisis.length < nombre && restantes.length) {
    const annee = auHasardPondere(restantes, (a) => parAnnee.get(a)!.length);
    restantes.splice(restantes.indexOf(annee), 1);
    choisis.push(auHasard(parAnnee.get(annee)!));
  }
  return melanger(choisis);
}

/* ---------- Tirages des jeux ---------- */

/** Jeu 1 : films tirés au hasard, dans un ordre aléatoire. */
export function creerQuestionsJeu1(): Film[] {
  return melanger(FILMS).slice(0, NB_QUESTIONS);
}

/**
 * Jeux 2 et 3 : pour chaque duel, une époque puis deux films de cette époque,
 * d'années différentes. Un film n'est utilisé qu'une fois par partie.
 */
export function creerDuels(): [Film, Film][] {
  const reserve = grouperParEpoque(FILMS);
  const duels: [Film, Film][] = [];
  while (duels.length < NB_QUESTIONS) {
    const epoques = [...reserve.keys()].filter((e) => nbAnnees(reserve.get(e)!) >= 2);
    if (!epoques.length) break;
    const films = reserve.get(auHasardPondere(epoques, (e) => poidsEpoque(reserve.get(e)!.length)))!;
    const [premier, second] = filmsAnneesDifferentes(films, 2);
    reserve.set(premier.epoque, films.filter((f) => f !== premier && f !== second));
    duels.push([premier, second]);
  }
  return duels;
}

export interface QuestionJeu4 {
  annee: number;
  bonne: Film;
  propositions: Film[];
}

/**
 * Jeu 4 : une année, le film sorti cette année-là et deux intrus de la même époque.
 * Les trois films ont trois années différentes ; une année n'est posée qu'une fois.
 */
export function creerQuestionsJeu4(nbPropositions = 3): QuestionJeu4[] {
  const parEpoque = grouperParEpoque(FILMS);
  const anneesVues = new Set<number>();
  const questions: QuestionJeu4[] = [];

  const intrusPossibles = (cible: Film) =>
    parEpoque.get(cible.epoque)!.filter((f) => f.AnneeDeSortie !== cible.AnneeDeSortie);
  const ciblesPossibles = (films: Film[]) =>
    films.filter((f) => !anneesVues.has(f.AnneeDeSortie) && nbAnnees(intrusPossibles(f)) >= nbPropositions - 1);

  while (questions.length < NB_QUESTIONS) {
    const epoques = [...parEpoque.keys()].filter((e) => ciblesPossibles(parEpoque.get(e)!).length > 0);
    if (!epoques.length) break;
    const epoque = auHasardPondere(epoques, (e) => poidsEpoque(ciblesPossibles(parEpoque.get(e)!).length));
    const bonne = auHasard(ciblesPossibles(parEpoque.get(epoque)!));
    const intrus = filmsAnneesDifferentes(intrusPossibles(bonne), nbPropositions - 1);
    anneesVues.add(bonne.AnneeDeSortie);
    questions.push({ annee: bonne.AnneeDeSortie, bonne, propositions: melanger([bonne, ...intrus]) });
  }
  return questions;
}
