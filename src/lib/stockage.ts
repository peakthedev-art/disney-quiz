import { useSyncExternalStore } from 'react';
import type { Detail, Donnees, NumeroJeu, Partie, Profil } from '../types';
import { NB_QUESTIONS } from './films';
import { VERSION_SIGNEE, preparerExport, rattraperParties, signerPartie, texteFichier, verifierExport, type ContenuExport } from './signature';

/* ==========================================================================
   Données du joueur : profil et parties, gardés en JSON dans le navigateur
   (localStorage). Pour changer d'appareil, le joueur exporte puis importe un
   fichier JSON. Parties et exports sont signés par le serveur (voir signature.ts) :
   un fichier modifié à la main est refusé à l'import.
   ========================================================================== */

const CLE = 'disney-quiz';
export const APPLICATION = 'disney-quiz';
export const VERSION_EXPORT = VERSION_SIGNEE;
export const MAX_PARTIES = 1000;
export const TAILLE_MAX_IMPORT = 8 * 1024 * 1024;
export const LONGUEUR_MAX_NOM = 40;
const DATE_MIN_PARTIE = Date.parse('2024-01-01');

const PROFIL_PAR_DEFAUT: Profil = { prenom: '', nom: '', theme: 'nuit' };

/* ---------- Nettoyage ---------- */

/** Retire les caractères de contrôle et invisibles, puis les espaces autour. */
export function texteNettoye(valeur: unknown): string {
  return typeof valeur === 'string' ? valeur.replace(/[\p{Cc}\p{Cf}]/gu, '').trim() : '';
}

function nettoyerProfil(entree: unknown): Profil {
  const p = (entree && typeof entree === 'object' ? entree : {}) as Record<string, unknown>;
  return {
    prenom: texteNettoye(p.prenom).slice(0, LONGUEUR_MAX_NOM),
    nom: texteNettoye(p.nom).slice(0, LONGUEUR_MAX_NOM),
    theme: p.theme === 'jour' ? 'jour' : 'nuit',
  };
}

const estAnnee = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1900 && (v as number) <= 2100;

function nouvelId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (o) => o.toString(16).padStart(2, '0')).join('');
}

/** Valide une partie (enregistrée ou importée). Renvoie null si elle est invalide ou incohérente. */
function nettoyerPartie(entree: unknown): Partie | null {
  if (!entree || typeof entree !== 'object') return null;
  const p = entree as Record<string, unknown>;
  const jeu = p.jeu;
  if (jeu !== 1 && jeu !== 2 && jeu !== 3 && jeu !== 4) return null;
  if (p.total !== NB_QUESTIONS || !Number.isInteger(p.score)) return null;
  if (!Array.isArray(p.details) || p.details.length !== NB_QUESTIONS) return null;

  const details: Detail[] = [];
  for (const brut of p.details as unknown[]) {
    if (!brut || typeof brut !== 'object') return null;
    const d = brut as Record<string, unknown>;
    if (typeof d.film !== 'string' || !d.film || d.film.length > 240) return null;
    if (!estAnnee(d.reponse) || !estAnnee(d.bonneReponse)) return null;
    const ligne: Detail = { film: d.film, reponse: d.reponse, bonneReponse: d.bonneReponse, correct: d.reponse === d.bonneReponse };
    if (jeu !== 1) {
      if (typeof d.choix !== 'string' || typeof d.bonChoix !== 'string') return null;
      ligne.choix = d.choix.slice(0, 120);
      ligne.bonChoix = d.bonChoix.slice(0, 120);
    }
    details.push(ligne);
  }
  if (p.score !== details.filter((d) => d.correct).length) return null;

  const horodatage = typeof p.date === 'string' ? Date.parse(p.date) : NaN;
  if (!(horodatage >= DATE_MIN_PARTIE && horodatage <= Date.now() + 86_400_000)) return null;
  const id = typeof p.id === 'string' && /^[a-f0-9]{6,32}$/.test(p.id) ? p.id : nouvelId();

  const partie: Partie = { id, jeu: jeu as NumeroJeu, date: new Date(horodatage).toISOString(), score: p.score as number, total: NB_QUESTIONS, details };
  if (typeof p.sig === 'string' && /^[a-f0-9]{64}$/.test(p.sig)) partie.sig = p.sig;
  return partie;
}

/** Trie par date et garde les MAX_PARTIES parties les plus récentes. */
function limiterParties(parties: Partie[]): Partie[] {
  return [...parties].sort((a, b) => Date.parse(a.date) - Date.parse(b.date)).slice(-MAX_PARTIES);
}

/* ---------- Lecture et écriture ---------- */

let cache: Donnees | null = null;
const abonnes = new Set<() => void>();

function lire(): Donnees {
  if (cache) return cache;
  try {
    const brut = JSON.parse(localStorage.getItem(CLE) ?? 'null') as Partial<Donnees> | null;
    cache = {
      profil: nettoyerProfil(brut?.profil),
      scores: Array.isArray(brut?.scores) ? brut.scores.map(nettoyerPartie).filter((p): p is Partie => p !== null) : [],
    };
  } catch {
    cache = { profil: { ...PROFIL_PAR_DEFAUT }, scores: [] };
  }
  return cache;
}

/** Enregistre les données. Lève une erreur si le navigateur refuse (stockage plein ou désactivé). */
function ecrire(donnees: Donnees): void {
  try {
    localStorage.setItem(CLE, JSON.stringify(donnees));
  } catch {
    throw new Error("Ton navigateur a refusé d'enregistrer les données (stockage plein ou désactivé).");
  }
  cache = donnees;
  abonnes.forEach((f) => f());
}

function abonner(f: () => void) {
  abonnes.add(f);
  // Un autre onglet a modifié les données
  const surStockage = (e: StorageEvent) => {
    if (e.key === CLE) {
      cache = null;
      f();
    }
  };
  window.addEventListener('storage', surStockage);
  return () => {
    abonnes.delete(f);
    window.removeEventListener('storage', surStockage);
  };
}

/** Données du joueur, mises à jour à chaque modification. */
export function useDonnees(): Donnees {
  return useSyncExternalStore(abonner, lire);
}

export function lireDonnees(): Donnees {
  return lire();
}

/**
 * Fait signer la partie par le serveur puis l'enregistre. Si la signature échoue
 * (pas de connexion…), la partie est gardée sans signature (signée au prochain export) : renvoie
 * alors un avertissement. Lève une erreur si le navigateur refuse d'enregistrer.
 */
export async function enregistrerPartie(partie: Omit<Partie, 'id' | 'date' | 'sig'>): Promise<string | null> {
  let signee: Partie | null = null;
  let probleme: Error | null = null;
  try {
    signee = nettoyerPartie(await signerPartie(partie.jeu, partie.details));
  } catch (e) {
    probleme = e instanceof Error ? e : new Error(String(e));
  }
  const propre = signee ?? nettoyerPartie({ ...partie, id: nouvelId(), date: new Date().toISOString() });
  if (!propre) throw new Error('Partie invalide.');
  const donnees = lire();
  ecrire({ ...donnees, scores: limiterParties([...donnees.scores, propre]) });
  return signee ? null : `Elle n'a pas pu être signée tout de suite, elle le sera à ton prochain export. ${probleme?.message ?? ''}`.trim();
}

export function enregistrerProfil(champs: Partial<Profil>): Profil {
  const donnees = lire();
  const profil = nettoyerProfil({ ...donnees.profil, ...champs });
  ecrire({ ...donnees, profil });
  return profil;
}

export function effacerParties(): void {
  ecrire({ ...lire(), scores: [] });
}

export function toutEffacer(): void {
  localStorage.removeItem(CLE);
  cache = null;
  abonnes.forEach((f) => f());
}

/* ---------- Export et import ---------- */

/**
 * Prépare le fichier d'export signé. Les parties sans signature (jouées avant la
 * signature ou sans connexion) sont d'abord revérifiées et signées par le serveur,
 * puis enregistrées ainsi. Seules les parties signées et intactes vont dans le fichier.
 */
export async function exporter(): Promise<{ texte: string; gardees: number; exclues: number }> {
  const sansSignature = lire().scores.filter((p) => !p.sig);
  if (sansSignature.length) {
    const signees = await rattraperParties(sansSignature);
    if (signees.size) {
      const actuel = lire();
      ecrire({ ...actuel, scores: actuel.scores.map((p) => (signees.has(p.id) ? (nettoyerPartie(signees.get(p.id)) ?? p) : p)) });
    }
  }
  const { profil, scores } = lire();
  return preparerExport({ application: APPLICATION, version: VERSION_EXPORT, exporteLe: new Date().toISOString(), profil, scores });
}

const FICHIER_CORROMPU = 'Ce fichier est corrompu : il a été modifié depuis son export, il ne peut pas être importé.';

export type ModeImport = 'ajouter' | 'remplacer';

export interface BilanImport {
  mode: ModeImport;
  profil: Profil;
  importees: number;
  ignorees: number;
  dejaPresentes: number;
  horsLimite: number;
  total: number;
}

/**
 * Importe un export (texte JSON). Tout ou rien : en cas d'erreur, rien n'est modifié.
 * - ajouter : les parties rejoignent les actuelles (même identifiant = déjà présente) ; le profil est gardé
 * - remplacer : profil et parties viennent du fichier ; un prénom ou nom vide ne remplace pas l'actuel
 */
export async function importer(texte: string, mode: ModeImport): Promise<BilanImport> {
  let donnees: unknown;
  try {
    donnees = JSON.parse(texte);
  } catch {
    throw new Error("Ce fichier n'est pas un fichier JSON valide.");
  }
  const d = (donnees && typeof donnees === 'object' ? donnees : {}) as Record<string, unknown>;
  if (d.application !== APPLICATION || !Array.isArray(d.scores)) {
    throw new Error("Ce fichier n'est pas un export de Disney, quelle année ?");
  }
  if (Number.isInteger(d.version) && (d.version as number) > VERSION_EXPORT) {
    throw new Error("Ce fichier vient d'une version du site que celle-ci ne sait pas lire.");
  }
  if (d.version !== VERSION_EXPORT || !('signature' in d)) {
    throw new Error("Ce fichier n'est pas signé (ancienne version du site) : il ne peut pas être importé.");
  }

  // Le fichier doit être, octet pour octet, celui que le site a écrit…
  const contenu = d as unknown as ContenuExport;
  let identique = false;
  try {
    identique = typeof d.signature === 'string' && texteFichier(contenu, d.signature) === texte;
  } catch {
    identique = false;
  }
  // … et sa signature doit être valide
  if (!identique || !(await verifierExport(contenu, d.signature as string))) throw new Error(FICHIER_CORROMPU);

  const parId = new Map<string, Partie>();
  let ignorees = 0;
  for (const brut of d.scores) {
    const partie = nettoyerPartie(brut);
    if (!partie) throw new Error(FICHIER_CORROMPU);
    if (parId.has(partie.id)) ignorees++;
    else parId.set(partie.id, partie);
  }

  const actuel = lire();
  const fichier = nettoyerProfil(d.profil);
  let dejaPresentes = 0;
  let parties: Partie[];
  let profil: Profil;

  if (mode === 'ajouter') {
    const fusion = new Map(actuel.scores.map((p) => [p.id, p]));
    for (const [id, partie] of parId) {
      if (fusion.has(id)) dejaPresentes++;
      fusion.set(id, partie);
    }
    parties = [...fusion.values()];
    profil = {
      ...actuel.profil,
      prenom: actuel.profil.prenom || fichier.prenom,
      nom: actuel.profil.nom || fichier.nom,
    };
  } else {
    parties = [...parId.values()];
    profil = { ...fichier, prenom: fichier.prenom || actuel.profil.prenom, nom: fichier.nom || actuel.profil.nom };
  }

  const gardees = limiterParties(parties);
  ecrire({ profil, scores: gardees });

  return {
    mode,
    profil,
    importees: parId.size,
    ignorees,
    dejaPresentes,
    horsLimite: parties.length - gardees.length,
    total: gardees.length,
  };
}
