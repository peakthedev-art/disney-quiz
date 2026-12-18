import type { Detail, NumeroJeu, Partie, Profil } from '../types';

/* ==========================================================================
   Signature des parties et des exports, faite par le serveur (api/signature.ts)
   avec une clé secrète. Le navigateur ne connaît pas la clé : il calcule
   seulement des empreintes SHA-256 et demande au serveur de signer ou vérifier.
   ========================================================================== */

const URL_API = '/api/signature';
export const VERSION_SIGNEE = 2;

/** Mise en forme d'une partie avant empreinte : identique à canonPartie dans api/signature.ts. */
function canonPartie(p: Partie): string {
  return JSON.stringify([
    'partie',
    p.id,
    p.jeu,
    p.date,
    p.score,
    p.total,
    p.details.map((d) => [d.film, d.reponse, d.bonneReponse, d.correct, d.choix ?? null, d.bonChoix ?? null]),
  ]);
}

async function empreinte(texte: string): Promise<string> {
  const octets = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texte));
  return Array.from(new Uint8Array(octets), (o) => o.toString(16).padStart(2, '0')).join('');
}

async function appeler<T>(corps: object): Promise<T> {
  let reponse: Response;
  try {
    reponse = await fetch(URL_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corps),
    });
  } catch {
    throw new Error('Impossible de joindre le serveur de signature (pas de connexion ?).');
  }
  const donnees = (await reponse.json().catch(() => null)) as (T & { erreur?: string }) | null;
  if (!reponse.ok || !donnees) throw new Error(donnees?.erreur ?? `Le serveur de signature a répondu ${reponse.status}.`);
  return donnees;
}

/** Fait vérifier et signer une partie qui vient d'être jouée. Le serveur fixe sa date et son identifiant. */
export async function signerPartie(jeu: NumeroJeu, details: Detail[]): Promise<Partie> {
  const { partie } = await appeler<{ partie: Partie }>({ action: 'partie', jeu, details });
  return partie;
}

const TAILLE_LOT_RATTRAPAGE = 50;

/**
 * Fait signer les parties jouées avant la signature (ou sans connexion), si elles
 * correspondent à la liste des films. Renvoie les parties signées, par identifiant.
 */
export async function rattraperParties(parties: Partie[]): Promise<Map<string, Partie>> {
  const signees = new Map<string, Partie>();
  for (let i = 0; i < parties.length; i += TAILLE_LOT_RATTRAPAGE) {
    const lot = parties.slice(i, i + TAILLE_LOT_RATTRAPAGE).map(({ id, jeu, date, details }) => ({ id, jeu, date, details }));
    const { parties: reponse } = await appeler<{ parties: (Partie | null)[] }>({ action: 'rattrapage', parties: lot });
    for (const partie of reponse) if (partie) signees.set(partie.id, partie);
  }
  return signees;
}

/* ---------- Fichier d'export ---------- */

export interface ContenuExport {
  application: string;
  version: number;
  exporteLe: string;
  profil: Profil;
  scores: Partie[];
}

/**
 * Texte exact du fichier exporté. Les clés sont toujours écrites dans le même ordre :
 * à l'import, le fichier doit être identique, octet pour octet, à ce texte.
 */
export function texteFichier(c: ContenuExport, signature: string): string {
  const ordonne = {
    application: c.application,
    version: c.version,
    exporteLe: c.exporteLe,
    profil: { prenom: c.profil.prenom, nom: c.profil.nom, theme: c.profil.theme },
    scores: c.scores.map((p) => ({
      id: p.id,
      jeu: p.jeu,
      date: p.date,
      score: p.score,
      total: p.total,
      details: p.details.map((d) =>
        d.choix === undefined
          ? { film: d.film, reponse: d.reponse, bonneReponse: d.bonneReponse, correct: d.correct }
          : { film: d.film, reponse: d.reponse, bonneReponse: d.bonneReponse, correct: d.correct, choix: d.choix, bonChoix: d.bonChoix }
      ),
      sig: p.sig,
    })),
    signature,
  };
  return JSON.stringify(ordonne, null, 2);
}

async function empreintes(c: ContenuExport) {
  const meta = await empreinte(JSON.stringify(['export', c.application, c.version, c.exporteLe, c.profil.prenom, c.profil.nom, c.profil.theme]));
  const parties = await Promise.all(c.scores.map(async (p) => [await empreinte(canonPartie(p)), p.sig ?? ''] as [string, string]));
  return { meta, parties };
}

/**
 * Prépare un export signé. Seules les parties signées par le serveur et intactes
 * sont gardées ; les autres sont comptées dans « exclues ».
 */
export async function preparerExport(c: ContenuExport): Promise<{ texte: string; gardees: number; exclues: number }> {
  const signees = { ...c, scores: c.scores.filter((p) => p.sig) };
  const { meta, parties } = await empreintes(signees);
  const { valides, signature } = await appeler<{ valides: number[]; signature: string }>({ action: 'export', meta, parties });
  const contenu = { ...signees, scores: valides.map((i) => signees.scores[i]) };
  return { texte: texteFichier(contenu, signature), gardees: valides.length, exclues: c.scores.length - valides.length };
}

/** Fait vérifier par le serveur la signature d'un fichier importé (déjà relu et remis en forme). */
export async function verifierExport(c: ContenuExport, signature: string): Promise<boolean> {
  const { meta, parties } = await empreintes(c);
  const { valide } = await appeler<{ valide: boolean }>({ action: 'verifier', meta, parties, signature });
  return valide;
}
