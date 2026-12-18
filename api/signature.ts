import films from '../src/data/films.json' with { type: 'json' };

/* ==========================================================================
   Fonction serveur Vercel : signe les parties et les exports avec une clé
   secrète (variable d'environnement CLE_SIGNATURE), jamais envoyée au navigateur.

   POST /api/signature, corps JSON avec une « action » :
   - partie   : { jeu, details } → vérifie la partie avec la liste des films,
                la date et l'identifiant sont fixés ici, renvoie la partie signée
   - rattrapage : { parties: [{ id, jeu, date, details }] } → signe les parties jouées
                avant la signature, si elles correspondent à la liste des films (sinon null)
   - export   : { meta, parties: [[empreinte, sig]] } → signe l'export avec les seules
                parties dont la signature est valide
   - verifier : { meta, parties, signature } → dit si un fichier exporté est intact

   Les empreintes (SHA-256) sont calculées par le navigateur avec la même mise en
   forme que canonPartie ci-dessous (voir src/lib/signature.ts) : le fichier
   entier ne transite jamais.
   ========================================================================== */

declare const process: { env: Record<string, string | undefined> };

const NB_QUESTIONS = 20;
const TAILLE_MAX_CORPS = 512 * 1024;
const MAX_PARTIES = 1000;
const HEX64 = /^[a-f0-9]{64}$/;
const MAX_RATTRAPAGE = 50;
const DATE_MIN_PARTIE = Date.parse('2024-01-01');

interface Detail {
  film: string;
  reponse: number;
  bonneReponse: number;
  correct: boolean;
  choix?: string;
  bonChoix?: string;
}

interface Partie {
  id: string;
  jeu: 1 | 2 | 3 | 4;
  date: string;
  score: number;
  total: number;
  details: Detail[];
}

const ANNEE_DU_FILM = new Map<string, number>(films.map((f) => [f.nomDuFilm, f.AnneeDeSortie]));

/** Même mise en forme que dans src/lib/signature.ts : les deux doivent rester identiques. */
export function canonPartie(p: Partie): string {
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

/* ---------- Cryptographie (Web Crypto, disponible dans Node) ---------- */

const encodeur = new TextEncoder();
const enHex = (octets: ArrayBuffer) => Array.from(new Uint8Array(octets), (o) => o.toString(16).padStart(2, '0')).join('');
const deHex = (hex: string) => new Uint8Array(hex.match(/../g)!.map((o) => parseInt(o, 16)));

async function empreinte(texte: string): Promise<string> {
  return enHex(await crypto.subtle.digest('SHA-256', encodeur.encode(texte)));
}

function cleHmac(cle: string) {
  return crypto.subtle.importKey('raw', encodeur.encode(cle), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

async function signer(cle: CryptoKey, texte: string): Promise<string> {
  return enHex(await crypto.subtle.sign('HMAC', cle, encodeur.encode(texte)));
}

/** Comparaison en temps constant (crypto.subtle.verify). */
async function signatureValide(cle: CryptoKey, texte: string, sig: unknown): Promise<boolean> {
  return typeof sig === 'string' && HEX64.test(sig) && crypto.subtle.verify('HMAC', cle, deHex(sig), encodeur.encode(texte));
}

const texteExport = (meta: string, empreintes: string[]) => ['export', meta, ...empreintes].join('\n');

/* ---------- Vérification d'une partie jouée ---------- */

const estAnnee = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1900 && (v as number) <= 2100;
const estTitre = (v: unknown): v is string => typeof v === 'string' && ANNEE_DU_FILM.has(v);

/** Refait la partie à partir de la liste des films : renvoie null si une question est incohérente. */
function verifierPartie(jeu: unknown, brut: unknown): Omit<Partie, 'id' | 'date'> | null {
  if (jeu !== 1 && jeu !== 2 && jeu !== 3 && jeu !== 4) return null;
  if (!Array.isArray(brut) || brut.length !== NB_QUESTIONS) return null;

  const details: Detail[] = [];
  const dejaPoses = new Set<string>();
  for (const entree of brut as unknown[]) {
    if (!entree || typeof entree !== 'object') return null;
    const d = entree as Record<string, unknown>;
    if (typeof d.film !== 'string' || dejaPoses.has(d.film) || !estAnnee(d.reponse)) return null;
    dejaPoses.add(d.film);

    if (jeu === 1) {
      if (!estTitre(d.film)) return null;
      const annee = ANNEE_DU_FILM.get(d.film)!;
      details.push({ film: d.film, reponse: d.reponse, bonneReponse: annee, correct: d.reponse === annee });
      continue;
    }

    if (!estTitre(d.choix) || !estTitre(d.bonChoix)) return null;
    const choix = d.choix;
    const bonChoix = d.bonChoix;
    const anneeChoix = ANNEE_DU_FILM.get(choix)!;
    const anneeBonne = ANNEE_DU_FILM.get(bonChoix)!;
    if (d.reponse !== anneeChoix) return null;

    if (jeu === 4) {
      if (d.film !== `Année ${anneeBonne}`) return null;
    } else {
      // Duel : « A ou B », le bon choix est le plus récent (jeu 2) ou le plus ancien (jeu 3)
      const [a, b] = d.film.split(' ou ');
      if (!estTitre(a) || !estTitre(b) || `${a} ou ${b}` !== d.film) return null;
      if (![a, b].includes(choix) || ![a, b].includes(bonChoix)) return null;
      const autre = bonChoix === a ? b : a;
      const anneeAutre = ANNEE_DU_FILM.get(autre)!;
      if (jeu === 2 ? anneeBonne <= anneeAutre : anneeBonne >= anneeAutre) return null;
    }
    details.push({ film: d.film, reponse: anneeChoix, bonneReponse: anneeBonne, correct: choix === bonChoix, choix, bonChoix });
  }
  return { jeu, score: details.filter((d) => d.correct).length, total: NB_QUESTIONS, details };
}

/* ---------- Actions ---------- */

function listeSignee(entree: unknown): [string, unknown][] | null {
  if (!Array.isArray(entree) || entree.length > MAX_PARTIES) return null;
  if (!entree.every((e) => Array.isArray(e) && e.length === 2 && typeof e[0] === 'string' && HEX64.test(e[0]))) return null;
  return entree as [string, unknown][];
}

type Resultat = { statut: number; corps: unknown };
const erreur = (statut: number, message: string): Resultat => ({ statut, corps: { erreur: message } });

/** Traite une demande ; séparé de POST pour servir aussi en local (vite.config.ts). */
export async function traiter(corps: unknown, cleSecrete: string | undefined): Promise<Resultat> {
  if (!cleSecrete || cleSecrete.length < 32) return erreur(500, 'Clé de signature absente du serveur.');
  if (!corps || typeof corps !== 'object') return erreur(400, 'Demande invalide.');
  const c = corps as Record<string, unknown>;
  const cle = await cleHmac(cleSecrete);

  if (c.action === 'partie') {
    const verifiee = verifierPartie(c.jeu, c.details);
    if (!verifiee) return erreur(422, 'Partie incohérente : elle ne correspond pas à la liste des films.');
    const id = enHex(crypto.getRandomValues(new Uint8Array(6)).buffer);
    const partie: Partie = { id, jeu: verifiee.jeu, date: new Date().toISOString(), score: verifiee.score, total: verifiee.total, details: verifiee.details };
    const sig = await signer(cle, await empreinte(canonPartie(partie)));
    return { statut: 200, corps: { partie: { ...partie, sig } } };
  }

  if (c.action === 'rattrapage') {
    if (!Array.isArray(c.parties) || c.parties.length > MAX_RATTRAPAGE) return erreur(400, 'Demande invalide.');
    const signees: ((Partie & { sig: string }) | null)[] = [];
    for (const brut of c.parties as unknown[]) {
      const p = (brut && typeof brut === 'object' ? brut : {}) as Record<string, unknown>;
      const horodatage = typeof p.date === 'string' ? Date.parse(p.date) : NaN;
      const verifiee = verifierPartie(p.jeu, p.details);
      if (!verifiee || typeof p.id !== 'string' || !/^[a-f0-9]{6,32}$/.test(p.id) || !(horodatage >= DATE_MIN_PARTIE && horodatage <= Date.now())) {
        signees.push(null);
        continue;
      }
      const partie: Partie = { id: p.id, jeu: verifiee.jeu, date: new Date(horodatage).toISOString(), score: verifiee.score, total: verifiee.total, details: verifiee.details };
      signees.push({ ...partie, sig: await signer(cle, await empreinte(canonPartie(partie))) });
    }
    return { statut: 200, corps: { parties: signees } };
  }

  if (c.action === 'export') {
    const parties = listeSignee(c.parties);
    if (typeof c.meta !== 'string' || !HEX64.test(c.meta) || !parties) return erreur(400, 'Demande invalide.');
    const valides: number[] = [];
    for (const [i, [emp, sig]] of parties.entries()) {
      if (await signatureValide(cle, emp, sig)) valides.push(i);
    }
    const signature = await signer(cle, texteExport(c.meta, valides.map((i) => parties[i][0])));
    return { statut: 200, corps: { valides, signature } };
  }

  if (c.action === 'verifier') {
    const parties = listeSignee(c.parties);
    if (typeof c.meta !== 'string' || !HEX64.test(c.meta) || !parties) return erreur(400, 'Demande invalide.');
    let valide = await signatureValide(cle, texteExport(c.meta, parties.map(([emp]) => emp)), c.signature);
    for (const [emp, sig] of parties) {
      if (!valide) break;
      valide = await signatureValide(cle, emp, sig);
    }
    return { statut: 200, corps: { valide } };
  }

  return erreur(400, 'Action inconnue.');
}

/** cleLocale : passée par vite.config.ts en local ; sur Vercel, la clé vient de l'environnement. */
export async function POST(requete: Request, cleLocale?: unknown): Promise<Response> {
  const texte = await requete.text();
  let resultat: Resultat;
  if (texte.length > TAILLE_MAX_CORPS) {
    resultat = erreur(413, 'Demande trop volumineuse.');
  } else {
    let corps: unknown = null;
    try {
      corps = JSON.parse(texte);
    } catch {
      /* corps invalide, refusé par traiter */
    }
    resultat = await traiter(corps, typeof cleLocale === 'string' ? cleLocale : process.env.CLE_SIGNATURE);
  }
  return new Response(JSON.stringify(resultat.corps), {
    status: resultat.statut,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
