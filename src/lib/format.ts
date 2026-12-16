import type { Partie } from '../types';

/** « 1 partie », « 3 parties ». Le pluriel irrégulier se donne en troisième argument. */
export function pluriel(n: number, singulier: string, plurielMot = `${singulier}s`): string {
  return `${n.toLocaleString('fr-FR')} ${n > 1 ? plurielMot : singulier}`;
}

export function formaterNombre(n: number): string {
  return Number(n.toFixed(1)).toLocaleString('fr-FR');
}

export function enMo(octets: number): string {
  return `${formaterNombre(octets / 1024 / 1024)} Mo`;
}

export function dateCourte(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

export function dateLongue(iso: string): string {
  const d = new Date(iso);
  const jour = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  const heure = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return `${jour} à ${heure}`;
}

/** Date du jour au format AAAA-MM-JJ, en heure locale. */
export function dateDuJour(): string {
  const d = new Date();
  const deux = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
}

/* ---------- Statistiques ---------- */

export function noteSur20(partie: Partie): number {
  return partie.total ? (partie.score * 20) / partie.total : 0;
}

/** Parties triées par date ; à la même seconde, l'ordre d'enregistrement départage. */
export function trierParDate(scores: Partie[], sens: 'croissant' | 'decroissant' = 'croissant'): Partie[] {
  const signe = sens === 'croissant' ? 1 : -1;
  return scores
    .map((s, i) => ({ s, i }))
    .sort((a, b) => signe * (Date.parse(a.s.date) - Date.parse(b.s.date) || a.i - b.i))
    .map(({ s }) => s);
}

export interface Stats {
  parties: number;
  moyenne: number;
  meilleur: number;
  meilleurePartie: Partie | null;
  dernier: number;
  reussite: number;
}

export function calculerStats(scores: Partie[]): Stats {
  const parties = trierParDate(scores);
  const n = parties.length;
  if (!n) return { parties: 0, moyenne: 0, meilleur: 0, meilleurePartie: null, dernier: 0, reussite: 0 };

  const notes = parties.map(noteSur20);
  const idxMeilleur = notes.indexOf(Math.max(...notes));
  const bonnes = parties.reduce((somme, p) => somme + p.score, 0);
  const total = parties.reduce((somme, p) => somme + p.total, 0);

  return {
    parties: n,
    moyenne: notes.reduce((a, b) => a + b, 0) / n,
    meilleur: notes[idxMeilleur],
    meilleurePartie: parties[idxMeilleur],
    dernier: notes[n - 1],
    reussite: total ? (bonnes / total) * 100 : 0,
  };
}
