export type NumeroJeu = 1 | 2 | 3 | 4;
export type Theme = 'nuit' | 'jour';

export interface Film {
  nomDuFilm: string;
  AnneeDeSortie: number;
  /** 1 = 1935 à 1950, 2 = 1951 à 1960, 3 = 1961 à 1970… */
  epoque: number;
  /** Informatif : animation, pixar, live-action, suite-dvd */
  type: string;
}

/** Une question jouée. Jeux 2 à 4 : choix = film cliqué, bonChoix = film attendu. */
export interface Detail {
  film: string;
  reponse: number;
  bonneReponse: number;
  correct: boolean;
  choix?: string;
  bonChoix?: string;
}

export interface Partie {
  id: string;
  jeu: NumeroJeu;
  date: string;
  score: number;
  total: number;
  details: Detail[];
  /** Signature du serveur (absente si la partie n'a pas pu être signée : elle ne sera pas exportée) */
  sig?: string;
}

export interface Profil {
  prenom: string;
  nom: string;
  theme: Theme;
}

export interface Donnees {
  profil: Profil;
  scores: Partie[];
}
