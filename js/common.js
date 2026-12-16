'use strict';

/* ==========================================================================
   Fonctions partagées par toutes les pages
   ========================================================================== */

const URL_FILMS = 'data/films.json';
const URL_API_SCORES = 'api/scores.php';
const URL_API_PROFIL = 'api/profil.php';
const URL_API_DONNEES = 'api/donnees.php';

/* ---------- Profil et thème ---------- */

async function chargerProfil() {
  const reponse = await fetch(URL_API_PROFIL, { cache: 'no-store' });
  return lireJson(reponse, 'Impossible de lire le profil');
}

/** Enregistre les champs donnés ({ prenom, nom, theme }) et renvoie le profil complet. */
async function enregistrerProfil(champs) {
  const reponse = await fetch(URL_API_PROFIL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(champs),
  });
  return lireJson(reponse, "Impossible d'enregistrer le profil");
}

/** Applique le thème ("jour" ou "nuit") et le mémorise pour le prochain chargement (js/theme.js). */
function appliquerTheme(theme) {
  if (theme === 'jour') document.documentElement.dataset.theme = 'jour';
  else delete document.documentElement.dataset.theme;
  try {
    localStorage.setItem('dq-theme', theme === 'jour' ? 'jour' : 'nuit');
  } catch {
    /* stockage indisponible : le thème sera relu depuis le profil */
  }
}

// À chaque page, on aligne le thème sur data/profil.json (source de vérité).
chargerProfil()
  .then((profil) => appliquerTheme(profil.theme))
  .catch(() => {});

/* ---------- Accès aux données ---------- */

async function lireJson(reponse, messageErreur) {
  if (!reponse.ok) {
    throw new Error(`${messageErreur} (HTTP ${reponse.status}).`);
  }
  try {
    return await reponse.json();
  } catch {
    throw new Error(`${messageErreur} : réponse invalide. Lance le projet avec le serveur PHP (voir README).`);
  }
}

async function chargerFilms() {
  const reponse = await fetch(URL_FILMS, { cache: 'no-store' });
  const films = await lireJson(reponse, 'Impossible de charger la liste des films');
  if (!Array.isArray(films)) throw new Error('Le fichier films.json doit contenir une liste.');
  return films
    .filter((f) => f && typeof f.nomDuFilm === 'string' && Number.isInteger(f.AnneeDeSortie))
    .map((f) => ({
      ...f,
      // Si un film a été ajouté sans époque, on la calcule à partir de l'année.
      epoque: Number.isInteger(f.epoque) ? f.epoque : epoqueDe(f.AnneeDeSortie),
    }));
}

/**
 * Époque d'une année : 1 = 1935 à 1950, 2 = 1951 à 1960, 3 = 1961 à 1970, etc.
 */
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

/** Nombre d'années de sortie différentes dans une liste de films. */
function nbAnnees(films) {
  return new Set(films.map((f) => f.AnneeDeSortie)).size;
}

/**
 * Tire au hasard `nombre` films ayant tous une année de sortie différente :
 * on choisit d'abord des années distinctes, puis un film au hasard pour chacune
 * (une année avec beaucoup de films n'est donc pas favorisée).
 * Renvoie null s'il n'y a pas assez d'années différentes.
 */
function filmsAnneesDifferentes(films, nombre) {
  const parAnnee = new Map();
  for (const film of films) {
    if (!parAnnee.has(film.AnneeDeSortie)) parAnnee.set(film.AnneeDeSortie, []);
    parAnnee.get(film.AnneeDeSortie).push(film);
  }
  if (parAnnee.size < nombre) return null;
  return melanger([...parAnnee.keys()])
    .slice(0, nombre)
    .map((annee) => auHasard(parAnnee.get(annee)));
}

async function chargerScores() {
  const reponse = await fetch(URL_API_SCORES, { cache: 'no-store' });
  const scores = await lireJson(reponse, 'Impossible de lire les scores');
  if (!Array.isArray(scores)) throw new Error('Format de scores inattendu.');
  return scores;
}

async function enregistrerScore(partie) {
  const reponse = await fetch(URL_API_SCORES, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(partie),
  });
  return lireJson(reponse, "Impossible d'enregistrer le score");
}

/** Message d'erreur lisible, avec un conseil si la page est ouverte sans serveur. */
function messageErreur(erreur) {
  if (location.protocol === 'file:') {
    return 'La page est ouverte directement depuis un fichier. Lance le serveur PHP (php -S localhost:8000) puis ouvre http://localhost:8000.';
  }
  if (erreur instanceof TypeError) {
    return 'Le serveur est injoignable. Vérifie que le serveur PHP est bien lancé.';
  }
  return erreur && erreur.message ? erreur.message : 'Une erreur inattendue est survenue.';
}

function blocErreur(erreur) {
  return `<p class="vide statut-erreur">${echapper(messageErreur(erreur))}</p>`;
}

/* ---------- Utilitaires ---------- */

/** Mélange de Fisher-Yates sur une copie du tableau. */
function melanger(tableau) {
  const copie = [...tableau];
  for (let i = copie.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copie[i], copie[j]] = [copie[j], copie[i]];
  }
  return copie;
}

function echapper(texte) {
  return String(texte)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formaterNombre(n) {
  return Number(n.toFixed(1)).toLocaleString('fr-FR');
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

/* ---------- Statistiques ---------- */

function noteSur20(partie) {
  return partie.total ? (partie.score * 20) / partie.total : 0;
}

function calculerStats(scores) {
  const parties = [...scores].sort((a, b) => new Date(a.date) - new Date(b.date));
  const n = parties.length;
  if (!n) {
    return { parties: 0, moyenne: null, meilleur: null, meilleurePartie: null, dernier: null, dernierePartie: null, reussite: null };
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
    dernierePartie: parties[n - 1],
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
      const type = jeu || (d.bonChoix ? 2 : 1);
      let info;

      if (type === 4) {
        const complement = !ok && d.choix ? `, tu as choisi ${echapper(d.choix)} (${d.reponse})` : '';
        info = `Sorti en ${d.bonneReponse} : <strong>${echapper(d.bonChoix || '')}</strong>${complement}`;
      } else if (type === 2 || type === 3) {
        const complement = !ok && d.choix ? `, tu as choisi ${echapper(d.choix)} (${d.reponse})` : '';
        info = `${type === 3 ? 'Plus ancien' : 'Plus récent'} : <strong>${echapper(d.bonChoix || '')}</strong> (${d.bonneReponse})${complement}`;
      } else {
        const complement = !ok && d.reponse != null ? `, tu as répondu ${d.reponse}` : '';
        info = `Sorti en <strong>${d.bonneReponse}</strong>${complement}`;
      }

      return `
        <li class="${ok ? 'ok' : 'ko'}">
          <span class="verdict">${ok ? 'Juste' : 'Faux'}</span>
          <span class="film">${echapper(d.film)}</span>
          <span class="annee">${info}</span>
        </li>`;
    })
    .join('');
}
