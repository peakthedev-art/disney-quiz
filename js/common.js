'use strict';

/* ==========================================================================
   Fonctions partagées par toutes les pages
   ========================================================================== */

const URL_FILMS = 'data/films.json';
const URL_CONFIG = 'data/config.json'; // réglages partagés avec l'API PHP
const URL_API_SCORES = 'api/scores.php';
const URL_API_PROFIL = 'api/profil.php';
const URL_API_DONNEES = 'api/donnees.php';

const NOMS_JEUX = {
  1: "Devine l'année",
  2: 'Le plus récent',
  3: 'Le plus ancien',
  4: 'Le bon film',
};

const $ = (sel) => document.querySelector(sel);

/* ---------- Clavier ---------- */

// Une touche Entrée maintenue ne doit pas déclencher les boutons en rafale (« Suivant »,
// cartes…) : on ignore ses répétitions automatiques sur toute la page.
// La réglette du jeu 1 teste aussi e.repeat pour sa propre validation (js/regle-annees.js) :
// les deux sont nécessaires, l'un ne remplace pas l'autre.
document.addEventListener(
  'keydown',
  (e) => {
    if (e.repeat && e.key === 'Enter') e.preventDefault();
  },
  true
);

/* ---------- Accès aux données ---------- */

/**
 * Lit une réponse JSON. En cas d'erreur, l'API renvoie { erreur, code? } :
 * le message est repris tel quel et le code est gardé dans erreur.code.
 */
async function lireJson(reponse, messageErreur) {
  if (!reponse.ok) {
    let corps = null;
    try {
      corps = await reponse.json();
    } catch {
      /* pas de JSON : message générique */
    }
    const erreur = new Error(
      corps && corps.erreur ? `${messageErreur} : ${corps.erreur}` : `${messageErreur} (HTTP ${reponse.status}).`
    );
    erreur.code = corps && corps.code ? corps.code : null;
    throw erreur;
  }
  try {
    return await reponse.json();
  } catch {
    throw new Error(`${messageErreur} : le serveur a renvoyé une réponse illisible.`);
  }
}

function envoyerJson(url, corps) {
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corps),
  });
}

let promesseConfig = null;

/** Réglages du site (data/config.json) : nombre de questions, limites d'import… */
function chargerConfig() {
  promesseConfig ??= fetch(URL_CONFIG)
    .then((r) => lireJson(r, 'Impossible de lire la configuration'))
    .catch((erreur) => {
      promesseConfig = null; // on pourra réessayer
      throw erreur;
    });
  return promesseConfig;
}

async function chargerFilms() {
  const films = await lireJson(await fetch(URL_FILMS), 'Impossible de charger la liste des films');
  if (!Array.isArray(films)) throw new Error('Le fichier films.json doit contenir une liste.');
  return films
    .filter((f) => f && typeof f.nomDuFilm === 'string' && Number.isInteger(f.AnneeDeSortie))
    .map((f) => {
      // L'époque se déduit de l'année : on la calcule si elle manque, et on signale
      // (sans bloquer) une époque saisie à la main qui contredirait l'année.
      const epoque = epoqueDe(f.AnneeDeSortie);
      if (Number.isInteger(f.epoque) && f.epoque !== epoque) {
        console.warn(`films.json : « ${f.nomDuFilm} » (${f.AnneeDeSortie}) devrait être en époque ${epoque}.`);
      }
      return { ...f, epoque };
    });
}

async function chargerProfil() {
  return lireJson(await fetch(URL_API_PROFIL, { cache: 'no-store' }), 'Impossible de lire le profil');
}

/** Enregistre les champs donnés ({ prenom, nom, theme }) et renvoie le profil complet. */
async function enregistrerProfil(champs) {
  return lireJson(await envoyerJson(URL_API_PROFIL, champs), "Impossible d'enregistrer le profil");
}

async function chargerScores() {
  const scores = await lireJson(await fetch(URL_API_SCORES, { cache: 'no-store' }), 'Impossible de lire les scores');
  if (!Array.isArray(scores)) throw new Error('Format de scores inattendu.');
  return scores;
}

async function enregistrerScore(partie) {
  return lireJson(await envoyerJson(URL_API_SCORES, partie), "Impossible d'enregistrer le score");
}

/** Profil et parties en un seul appel (c'est aussi le format de l'export). */
async function chargerDonnees() {
  return lireJson(await fetch(URL_API_DONNEES, { cache: 'no-store' }), 'Impossible de lire tes données');
}

/** Applique le thème ("jour" ou "nuit"). Le serveur le mémorise dans le cookie lu par js/theme.js. */
function appliquerTheme(theme) {
  if (theme === 'jour') document.documentElement.dataset.theme = 'jour';
  else delete document.documentElement.dataset.theme;
}

/* ---------- Erreurs ---------- */

/** Message d'erreur lisible, avec un conseil si la page est ouverte sans serveur. */
function messageErreur(erreur) {
  if (location.protocol === 'file:') {
    return 'La page est ouverte directement depuis un fichier. Lance le serveur (npm run dev) puis ouvre http://localhost:8000.';
  }
  if (erreur instanceof TypeError) {
    return 'Le serveur est injoignable. Vérifie ta connexion internet puis réessaie.';
  }
  return erreur && erreur.message ? erreur.message : 'Une erreur inattendue est survenue.';
}

function donneesIllisibles(erreur) {
  return Boolean(erreur && erreur.code === 'donnees-illisibles');
}

/**
 * Affiche une erreur dans une zone. Si les données du joueur sont illisibles,
 * on ajoute un lien vers la page Profil, la seule où il peut en sortir.
 */
function afficherErreur(zone, erreur) {
  zone.classList.add('statut-erreur');
  if (donneesIllisibles(erreur)) {
    zone.innerHTML = `Tes données sont illisibles sur le serveur. <a href="profil.html#titre-donnees">Importe une sauvegarde ou repars de zéro</a> depuis la page Profil.`;
  } else {
    zone.textContent = messageErreur(erreur);
  }
}

function blocErreur(erreur) {
  const zone = document.createElement('p');
  zone.className = 'vide';
  afficherErreur(zone, erreur);
  return zone.outerHTML;
}

/* ---------- Films et tirages ---------- */

/** Époque d'une année : 1 = 1935 à 1950, 2 = 1951 à 1960, 3 = 1961 à 1970, etc. */
function epoqueDe(annee) {
  return annee <= 1950 ? 1 : Math.ceil((annee - 1950) / 10) + 1;
}

/** Regroupe les films par époque : Map { epoque => [films] }. */
function grouperParEpoque(films) {
  const groupes = new Map();
  for (const film of films) {
    if (!groupes.has(film.epoque)) groupes.set(film.epoque, []);
    groupes.get(film.epoque).push(film);
  }
  return groupes;
}

/** Élément tiré au hasard dans un tableau (undefined s'il est vide). */
function auHasard(tableau) {
  return tableau[Math.floor(Math.random() * tableau.length)];
}

/** Élément tiré au hasard, avec une probabilité proportionnelle à son poids. */
function auHasardPondere(tableau, poids) {
  const poidsListe = tableau.map(poids);
  let tirage = Math.random() * poidsListe.reduce((a, b) => a + b, 0);
  for (let i = 0; i < tableau.length; i++) {
    tirage -= poidsListe[i];
    if (tirage < 0) return tableau[i];
  }
  return tableau[tableau.length - 1];
}

/**
 * Poids d'une époque selon son nombre de films disponibles : la racine carrée.
 * Compromis entre « chaque époque autant » (les 4 films des années 50 reviendraient
 * sans cesse) et « chaque film autant » (75 % des questions tomberaient entre 1991 et 2020).
 */
function poidsEpoque(nombreDeFilms) {
  return Math.sqrt(nombreDeFilms);
}

/** Nombre d'années de sortie différentes dans une liste de films. */
function nbAnnees(films) {
  return new Set(films.map((f) => f.AnneeDeSortie)).size;
}

/**
 * Tire au hasard `nombre` films ayant tous une année de sortie différente :
 * on choisit des années distinctes (chacune selon son nombre de films, pour que
 * chaque film ait à peu près la même chance), puis un film au hasard dans chacune.
 * Renvoie null s'il n'y a pas assez d'années différentes.
 */
function filmsAnneesDifferentes(films, nombre) {
  const parAnnee = new Map();
  for (const film of films) {
    if (!parAnnee.has(film.AnneeDeSortie)) parAnnee.set(film.AnneeDeSortie, []);
    parAnnee.get(film.AnneeDeSortie).push(film);
  }
  if (parAnnee.size < nombre) return null;
  const restantes = [...parAnnee.keys()];
  const choisis = [];
  while (choisis.length < nombre) {
    const annee = auHasardPondere(restantes, (a) => parAnnee.get(a).length);
    restantes.splice(restantes.indexOf(annee), 1);
    choisis.push(auHasard(parAnnee.get(annee)));
  }
  return melanger(choisis);
}

/** Mélange de Fisher-Yates sur une copie du tableau. */
function melanger(tableau) {
  const copie = [...tableau];
  for (let i = copie.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copie[i], copie[j]] = [copie[j], copie[i]];
  }
  return copie;
}

/* ---------- Textes et formats ---------- */

function echapper(texte) {
  return String(texte)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** « 1 partie », « 3 parties ». Le pluriel irrégulier se donne en troisième argument. */
function pluriel(n, singulier, plurielMot = `${singulier}s`) {
  return `${n.toLocaleString('fr-FR')} ${n > 1 ? plurielMot : singulier}`;
}

function formaterNombre(n) {
  return Number(n.toFixed(1)).toLocaleString('fr-FR');
}

function enMo(octets) {
  return `${formaterNombre(octets / 1024 / 1024)} Mo`;
}

function dateCourte(iso) {
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

function dateLongue(iso) {
  const d = new Date(iso);
  const jour = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  const heure = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return `${jour} à ${heure}`;
}

/** Date du jour au format AAAA-MM-JJ, en heure locale. */
function dateDuJour() {
  const d = new Date();
  const deux = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
}

/* ---------- Statistiques ---------- */

function noteSur20(partie) {
  return partie.total ? (partie.score * 20) / partie.total : 0;
}

/**
 * Parties triées par date (« croissant » ou « decroissant »).
 * À la même seconde, l'ordre d'enregistrement départage : la dernière enregistrée
 * est la plus récente.
 */
function trierParDate(scores, sens = 'croissant') {
  const signe = sens === 'croissant' ? 1 : -1;
  return scores
    .map((s, i) => ({ s, i }))
    .sort((a, b) => signe * (new Date(a.s.date) - new Date(b.s.date) || a.i - b.i))
    .map(({ s }) => s);
}

function calculerStats(scores) {
  const parties = trierParDate(scores);
  const n = parties.length;
  if (!n) {
    return { parties: 0, moyenne: null, meilleur: null, meilleurePartie: null, dernier: null, reussite: null };
  }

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

/* ---------- Rendu HTML partagé ---------- */

function rendreChiffres(stats) {
  const vide = stats.parties === 0;
  const note = (v) => (vide ? '–' : `${formaterNombre(v)}<small>/20</small>`);
  return `
    <dl class="chiffres">
      <div><dt>Parties jouées</dt><dd>${stats.parties}</dd></div>
      <div><dt>Moyenne</dt><dd>${note(stats.moyenne)}</dd></div>
      <div><dt>Meilleure note</dt><dd>${note(stats.meilleur)}</dd></div>
      <div><dt>Dernière note</dt><dd>${note(stats.dernier)}</dd></div>
      <div><dt>Bonnes réponses</dt><dd>${vide ? '–' : `${Math.round(stats.reussite)}<small> %</small>`}</dd></div>
    </dl>`;
}

/**
 * Lignes de récap d'une partie.
 * jeu 1 : année de sortie / jeu 2 : film le plus récent / jeu 3 : film le plus ancien
 * jeu 4 : film d'une année donnée
 */
function rendreRecap(details, jeu) {
  return details
    .map((d) => {
      const ok = d.correct;
      const choix = !ok && d.choix ? `, tu as choisi ${echapper(d.choix)} (${Number(d.reponse)})` : '';
      let info;

      if (jeu === 4) {
        info = `Sorti en ${Number(d.bonneReponse)} : <strong>${echapper(d.bonChoix)}</strong>${choix}`;
      } else if (jeu === 2 || jeu === 3) {
        info = `${jeu === 3 ? 'Plus ancien' : 'Plus récent'} : <strong>${echapper(d.bonChoix)}</strong> (${Number(d.bonneReponse)})${choix}`;
      } else {
        const reponse = !ok && d.reponse != null ? `, tu as répondu ${Number(d.reponse)}` : '';
        info = `Sorti en <strong>${Number(d.bonneReponse)}</strong>${reponse}`;
      }

      return `
        <li class="${ok ? 'ok' : 'ko'}${jeu === 1 ? '' : ' long'}">
          <span class="verdict">${ok ? 'Juste' : 'Faux'}</span>
          <span class="film">${echapper(d.film)}</span>
          <span class="annee">${info}</span>
        </li>`;
    })
    .join('');
}
