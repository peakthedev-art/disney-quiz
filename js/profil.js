'use strict';

/* ==========================================================================
   Page Profil
   - prénom et nom (facultatifs), enregistrés dans le fichier de données du joueur
   - thème jour / nuit, appliqué tout de suite et enregistré
   - export de toutes les données (profil + parties) en JSON
   - import d'un export (remplace les données actuelles)
   - réinitialisation : parties seules, ou tout
   ========================================================================== */

(() => {
  const $ = (sel) => document.querySelector(sel);

  const el = {
    titre: $('#titre-profil'),
    formIdentite: $('#form-identite'),
    prenom: $('#prenom'),
    nom: $('#nom'),
    btnEnregistrer: $('#btn-enregistrer'),
    statutIdentite: $('#statut-identite'),
    themes: [...document.querySelectorAll('input[name="theme"]')],
    statutTheme: $('#statut-theme'),
    resume: $('#resume-donnees'),
    btnExporter: $('#btn-exporter'),
    fichierImport: $('#fichier-import'),
    btnImporter: $('#btn-importer'),
    importProgres: $('#import-progres'),
    importEtape: $('#import-etape'),
    importPourcent: $('#import-pourcent'),
    importJauge: $('#import-jauge'),
    importBarre: $('#import-barre'),
    importMessage: $('#import-message'),
    importMessageTitre: $('#import-message-titre'),
    importMessageTexte: $('#import-message-texte'),
    btnEffacerParties: $('#btn-effacer-parties'),
    btnEffacerTout: $('#btn-effacer-tout'),
    statutDonnees: $('#statut-donnees'),
  };

  const TAILLE_MAX_IMPORT = 8 * 1024 * 1024; // même limite que le serveur (api/commun.php)

  let profil = { prenom: '', nom: '', theme: 'nuit' };

  function enMo(octets) {
    return `${formaterNombre(octets / 1024 / 1024)} Mo`;
  }

  /** Date du jour au format AAAA-MM-JJ, en heure locale. */
  function dateDuJour() {
    const d = new Date();
    const deux = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
  }

  /* ---------- Affichage ---------- */

  function statut(zone, message, erreur = false) {
    zone.textContent = message;
    zone.classList.toggle('statut-erreur', erreur);
  }

  function pluriel(n, mot) {
    return `${n} ${mot}${n > 1 ? 's' : ''}`;
  }

  function afficherProfil() {
    el.prenom.value = profil.prenom;
    el.nom.value = profil.nom;
    el.themes.forEach((radio) => {
      radio.checked = radio.value === profil.theme;
    });
    el.titre.textContent = profil.prenom ? `Le profil de ${profil.prenom}` : 'Ton profil';
    majBoutonEnregistrer();
  }

  /** Le bouton n'est actif que s'il y a une modification à enregistrer. */
  function majBoutonEnregistrer() {
    const modifie = el.prenom.value.trim() !== profil.prenom || el.nom.value.trim() !== profil.nom;
    el.btnEnregistrer.disabled = !modifie;
  }

  async function afficherResume() {
    try {
      const scores = await chargerScores();
      el.resume.textContent = scores.length
        ? `${scores.length} ${scores.length > 1 ? 'parties enregistrées' : 'partie enregistrée'}.`
        : 'Aucune partie enregistrée pour l\'instant.';
      el.resume.classList.remove('statut-erreur');
    } catch (erreur) {
      statut(el.resume, messageErreur(erreur), true);
    }
  }

  /* ---------- Identité ---------- */

  async function enregistrerIdentite(evenement) {
    evenement.preventDefault();
    el.btnEnregistrer.disabled = true;
    statut(el.statutIdentite, 'Enregistrement…');
    try {
      profil = await enregistrerProfil({ prenom: el.prenom.value, nom: el.nom.value });
      afficherProfil();
      statut(el.statutIdentite, 'Profil enregistré.');
    } catch (erreur) {
      statut(el.statutIdentite, messageErreur(erreur), true);
      majBoutonEnregistrer();
    }
  }

  /* ---------- Thème ---------- */

  async function changerTheme(evenement) {
    const theme = evenement.target.value;
    const precedent = profil.theme;
    appliquerTheme(theme); // tout de suite, sans attendre le serveur
    try {
      profil = await enregistrerProfil({ theme });
      statut(el.statutTheme, theme === 'jour' ? 'Thème jour activé.' : 'Thème nuit activé.');
    } catch (erreur) {
      appliquerTheme(precedent);
      profil.theme = precedent;
      afficherProfil();
      statut(el.statutTheme, messageErreur(erreur), true);
    }
  }

  /* ---------- Export ---------- */

  async function exporter() {
    try {
      const reponse = await fetch(URL_API_DONNEES, { cache: 'no-store' });
      const donnees = await lireJson(reponse, "Impossible d'exporter les données");
      const blob = new Blob([JSON.stringify(donnees, null, 2)], { type: 'application/json' });
      const lien = document.createElement('a');
      lien.href = URL.createObjectURL(blob);
      lien.download = `disney-quiz-${dateDuJour()}.json`;
      document.body.appendChild(lien);
      lien.click();
      lien.remove();
      setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
      statut(el.statutDonnees, `Export téléchargé : ${pluriel(donnees.scores.length, 'partie')} et ton profil.`);
    } catch (erreur) {
      statut(el.statutDonnees, messageErreur(erreur), true);
    }
  }

  /* ---------- Import ---------- */

  /**
   * Jauge d'import de 0 à 100 %. La valeur affichée rattrape la cible en douceur,
   * pour que chaque étape reste lisible même quand le fichier est petit.
   */
  const jauge = (() => {
    let affiche = 0;
    let cible = 0;
    let minuteur = null;
    const enAttente = [];

    function dessiner() {
      const valeur = Math.round(affiche);
      el.importBarre.style.width = `${valeur}%`;
      el.importPourcent.textContent = `${valeur} %`;
      el.importJauge.setAttribute('aria-valuenow', String(valeur));
    }

    function avancer() {
      if (affiche < cible) {
        affiche = Math.min(cible, affiche + Math.max(0.8, (cible - affiche) * 0.09));
        dessiner();
      }
      // Libère les étapes qui attendaient que l'affichage atteigne leur valeur
      for (let i = enAttente.length - 1; i >= 0; i--) {
        if (affiche >= enAttente[i].valeur) enAttente.splice(i, 1)[0].resoudre();
      }
      if (affiche >= cible && !enAttente.length) {
        clearInterval(minuteur);
        minuteur = null;
      }
    }

    return {
      demarrer() {
        affiche = 0;
        cible = 0;
        dessiner();
        el.importProgres.classList.remove('ok', 'ko');
        el.importProgres.hidden = false;
      },
      /** Fixe la cible ; renvoie une promesse résolue quand l'affichage l'atteint. */
      vers(valeur) {
        cible = Math.max(cible, Math.min(100, valeur));
        if (!minuteur) minuteur = setInterval(avancer, 16);
        return new Promise((resoudre) => enAttente.push({ valeur: cible, resoudre }));
      },
      etape(texte) {
        el.importEtape.textContent = texte;
      },
      terminer(etat) {
        clearInterval(minuteur);
        minuteur = null;
        enAttente.length = 0;
        el.importProgres.classList.add(etat);
      },
    };
  })();

  function messageImport(etat, titre, texte) {
    el.importMessage.className = `message-import ${etat}`;
    el.importMessageTitre.textContent = titre;
    el.importMessageTexte.textContent = texte;
    el.importMessage.hidden = false;
  }

  function cacherSuiviImport() {
    el.importProgres.hidden = true;
    el.importMessage.hidden = true;
  }

  /**
   * POST JSON avec suivi de l'envoi (fetch ne donne pas la progression de l'envoi).
   * En cas d'échec, erreur.refusee vaut true si le serveur a répondu par un refus
   * explicite : il valide tout avant d'écrire, donc rien n'a été modifié. Sinon
   * (coupure réseau, réponse illisible), on ne peut pas savoir si l'import a eu lieu.
   */
  function envoyerAvecProgression(url, corps, surProgression) {
    return new Promise((resoudre, rejeter) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', url);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) surProgression(e.loaded / e.total);
      });
      xhr.upload.addEventListener('load', () => surProgression(1));
      xhr.addEventListener('load', () => {
        let reponse = null;
        try {
          reponse = JSON.parse(xhr.responseText);
        } catch {
          // Un avertissement PHP peut précéder le JSON (serveur mal réglé) : on lit le message d'erreur final
          const debut = xhr.responseText.lastIndexOf('{"erreur"');
          try {
            if (debut >= 0) reponse = JSON.parse(xhr.responseText.slice(debut));
          } catch {
            /* réponse illisible : traitée plus bas */
          }
        }
        if (xhr.status >= 200 && xhr.status < 300 && reponse && typeof reponse.importees === 'number') {
          resoudre(reponse);
          return;
        }
        const erreur = new Error(
          reponse && reponse.erreur ? reponse.erreur : `Le serveur a répondu de façon inattendue (HTTP ${xhr.status}).`
        );
        // Un refus explicite du serveur ({ erreur }) garantit que rien n'a été écrit
        erreur.refusee = Boolean(reponse && reponse.erreur);
        rejeter(erreur);
      });
      xhr.addEventListener('error', () => rejeter(new TypeError('Serveur injoignable')));
      xhr.send(corps);
    });
  }

  async function importer() {
    const fichier = el.fichierImport.files[0];
    el.fichierImport.value = ''; // permet de rechoisir le même fichier plus tard
    if (!fichier) return;
    cacherSuiviImport();
    statut(el.statutDonnees, '');

    if (fichier.size > TAILLE_MAX_IMPORT) {
      messageImport(
        'ko',
        'Import impossible',
        `« ${fichier.name} » est trop volumineux (${enMo(fichier.size)}, maximum ${enMo(TAILLE_MAX_IMPORT)}).`
      );
      return;
    }

    let donnees;
    try {
      donnees = JSON.parse(await fichier.text());
    } catch {
      messageImport('ko', 'Import impossible', `« ${fichier.name} » n'est pas un fichier JSON valide.`);
      return;
    }

    if (!donnees || donnees.application !== 'disney-quiz' || !Array.isArray(donnees.scores)) {
      messageImport('ko', 'Import impossible', `« ${fichier.name} » n'est pas un export de Disney, quelle année ?`);
      return;
    }

    const nbParties = donnees.scores.length;
    const qui = donnees.profil && donnees.profil.prenom ? ` (profil de ${donnees.profil.prenom})` : '';
    const ok = confirm(
      `Importer « ${fichier.name} »${qui} ?\n\n` +
        `Il contient ${nbParties} ${nbParties > 1 ? 'parties' : 'partie'}. ` +
        'Ton profil et tes parties actuels seront remplacés.'
    );
    if (!ok) return;

    el.btnImporter.classList.add('occupe');
    el.fichierImport.disabled = true;
    jauge.demarrer();

    try {
      // 1. Préparation (0 → 10 %)
      jauge.etape('Préparation des données…');
      const corps = JSON.stringify({ action: 'importer', donnees });
      await jauge.vers(10);

      // 2. Envoi au serveur (10 → 70 %, suit l'envoi réel)
      jauge.etape('Envoi du fichier…');
      const requete = envoyerAvecProgression(URL_API_DONNEES, corps, (part) => jauge.vers(10 + part * 60));
      requete.catch(() => {}); // l'erreur éventuelle est traitée plus bas, à l'étape 3
      await jauge.vers(70);

      // 3. Enregistrement côté serveur (70 → 90 %)
      jauge.etape('Enregistrement des parties…');
      const [resultat] = await Promise.all([requete, jauge.vers(90)]);

      // 4. Mise à jour de la page (90 → 100 %)
      jauge.etape('Mise à jour de la page…');
      profil = resultat.profil;
      appliquerTheme(profil.theme);
      afficherProfil();
      await Promise.all([afficherResume(), jauge.vers(100)]);

      jauge.etape('Import terminé');
      jauge.terminer('ok');
      const n = resultat.importees;
      const k = resultat.ignorees;
      const ignorees = k
        ? ` ${k} ${k > 1 ? 'parties ignorées car invalides ou en double' : 'partie ignorée car invalide ou en double'}.`
        : '';
      const h = resultat.horsLimite || 0;
      const limite = h
        ? ` ${h} ${h > 1 ? 'parties les plus anciennes n\'ont pas été gardées' : 'partie la plus ancienne n\'a pas été gardée'} (1 000 parties au plus).`
        : '';
      const pour = profil.prenom ? ` Bon retour, ${profil.prenom} !` : '';
      messageImport(
        'ok',
        'Import réussi',
        `${n} ${n > 1 ? 'parties importées' : 'partie importée'} et profil restauré.${ignorees}${limite}${pour}`
      );
    } catch (erreur) {
      jauge.etape('Import interrompu');
      jauge.terminer('ko');
      const suite = erreur.refusee
        ? ' Tes données actuelles n\'ont pas été modifiées.'
        : ' Impossible de savoir si l\'import a été enregistré : recharge la page pour vérifier tes parties.';
      messageImport('ko', "L'import a échoué", `${messageErreur(erreur)}${suite}`);
      if (!erreur.refusee) afficherResume();
    } finally {
      el.btnImporter.classList.remove('occupe');
      el.fichierImport.disabled = false;
    }
  }

  /* ---------- Réinitialisation ---------- */

  async function reinitialiser(cible) {
    const message =
      cible === 'tout'
        ? 'Tout effacer ?\n\nTon profil (prénom, nom, thème) et toutes tes parties seront supprimés. Cette action est définitive.'
        : 'Effacer toutes tes parties ?\n\nTon historique et tes statistiques seront supprimés. Ton profil est conservé. Cette action est définitive.';
    if (!confirm(message)) return;

    cacherSuiviImport();
    statut(el.statutDonnees, 'Suppression…');
    try {
      const reponse = await fetch(URL_API_DONNEES, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reinitialiser', cible }),
      });
      const resultat = await lireJson(reponse, 'Impossible de réinitialiser les données');
      profil = resultat.profil;
      appliquerTheme(profil.theme);
      afficherProfil();
      await afficherResume();
      statut(el.statutDonnees, cible === 'tout' ? 'Toutes les données ont été effacées.' : 'Les parties ont été effacées.');
    } catch (erreur) {
      statut(el.statutDonnees, messageErreur(erreur), true);
    }
  }

  /* ---------- Démarrage ---------- */

  async function init() {
    try {
      profil = await chargerProfil();
      afficherProfil();
    } catch (erreur) {
      statut(el.statutIdentite, messageErreur(erreur), true);
    }
    afficherResume();
  }

  el.formIdentite.addEventListener('submit', enregistrerIdentite);
  el.prenom.addEventListener('input', majBoutonEnregistrer);
  el.nom.addEventListener('input', majBoutonEnregistrer);
  el.themes.forEach((radio) => radio.addEventListener('change', changerTheme));
  el.btnExporter.addEventListener('click', exporter);
  el.fichierImport.addEventListener('change', importer);
  el.btnEffacerParties.addEventListener('click', () => reinitialiser('scores'));
  el.btnEffacerTout.addEventListener('click', () => reinitialiser('tout'));

  init();
})();
