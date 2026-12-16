'use strict';

/* ==========================================================================
   Page Profil
   - prénom et nom (facultatifs), enregistrés dans le fichier de données du joueur
   - thème jour / nuit, appliqué tout de suite et enregistré
   - export de toutes les données (profil + parties) en JSON
   - import d'un export : ajouté aux parties actuelles, ou à leur place
   - réinitialisation : parties seules, ou tout
   - si les données sont illisibles sur le serveur : un seul message, avec les
     deux façons d'en sortir (importer une sauvegarde, repartir de zéro)
   ========================================================================== */

(() => {
  const el = {
    titre: $('#titre-profil'),
    alerte: $('#alerte-donnees'),
    btnRepartir: $('#btn-repartir'),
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
    tailleMaxImport: $('#taille-max-import'),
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

  let profil = { prenom: '', nom: '', theme: 'nuit' };
  let config = null;

  /* ---------- Affichage ---------- */

  function statut(zone, message, erreur = false) {
    zone.textContent = message;
    zone.classList.toggle('statut-erreur', erreur);
  }

  /**
   * Erreur d'une action. Si les données sont illisibles, c'est l'alerte en haut de page
   * qui l'explique (une seule fois) ; sinon le message s'affiche dans la zone de l'action.
   */
  function signalerErreur(zone, erreur) {
    if (donneesIllisibles(erreur)) {
      el.alerte.hidden = false;
      // Seul un import en mode « remplacer » peut repartir d'une sauvegarde
      document.querySelector('input[name="mode-import"][value="remplacer"]').checked = true;
      statut(zone, '');
      return;
    }
    statut(zone, messageErreur(erreur), true);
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

  function afficherResume(scores) {
    el.resume.textContent = scores.length
      ? `${pluriel(scores.length, 'partie enregistrée', 'parties enregistrées')}.`
      : "Aucune partie enregistrée pour l'instant.";
    el.resume.classList.remove('statut-erreur');
  }

  /** Recharge profil et parties en un seul appel. */
  async function rafraichir() {
    try {
      const donnees = await chargerDonnees();
      profil = donnees.profil;
      appliquerTheme(profil.theme);
      afficherProfil();
      afficherResume(donnees.scores);
      el.alerte.hidden = true;
    } catch (erreur) {
      signalerErreur(el.resume, erreur);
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
      signalerErreur(el.statutIdentite, erreur);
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
      signalerErreur(el.statutTheme, erreur);
    }
  }

  /* ---------- Export ---------- */

  async function exporter() {
    try {
      const donnees = await chargerDonnees();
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
      signalerErreur(el.statutDonnees, erreur);
    }
  }

  /* ---------- Import ---------- */

  /** Jauge d'import : elle suit l'envoi réel, puis attend la réponse du serveur. */
  function jauge(pourcent, etape) {
    const valeur = Math.round(pourcent);
    el.importBarre.style.width = `${valeur}%`;
    el.importPourcent.textContent = `${valeur} %`;
    el.importJauge.setAttribute('aria-valuenow', String(valeur));
    if (etape) el.importEtape.textContent = etape;
  }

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
   * explicite { erreur } : il valide tout avant d'écrire, donc rien n'a été modifié.
   * Sinon (coupure réseau, réponse illisible), on ne peut pas savoir si l'import a eu lieu.
   */
  function envoyerAvecProgression(url, corps, surProgression) {
    return new Promise((resoudre, rejeter) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', url);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) surProgression(e.loaded / e.total);
      });
      xhr.addEventListener('load', () => {
        let reponse = null;
        try {
          reponse = JSON.parse(xhr.responseText);
        } catch {
          /* réponse illisible : traitée plus bas */
        }
        if (xhr.status >= 200 && xhr.status < 300 && reponse && typeof reponse.importees === 'number') {
          resoudre(reponse);
          return;
        }
        const erreur = new Error(
          reponse && reponse.erreur ? reponse.erreur : `Le serveur a répondu de façon inattendue (HTTP ${xhr.status}).`
        );
        erreur.refusee = Boolean(reponse && reponse.erreur);
        erreur.code = reponse && reponse.code ? reponse.code : null;
        rejeter(erreur);
      });
      xhr.addEventListener('error', () => rejeter(new TypeError('Serveur injoignable')));
      xhr.send(corps);
    });
  }

  function bilanImport(r) {
    const phrases = [
      r.mode === 'ajouter'
        ? `${pluriel(r.importees, 'partie ajoutée', 'parties ajoutées')}, tu en as maintenant ${r.total}.`
        : `${pluriel(r.importees, 'partie importée', 'parties importées')}.`,
    ];
    if (r.dejaPresentes) phrases.push(`${pluriel(r.dejaPresentes, 'partie était', 'parties étaient')} déjà là.`);
    if (r.ignorees) {
      phrases.push(`${pluriel(r.ignorees, 'partie ignorée car invalide ou en double', 'parties ignorées car invalides ou en double')}.`);
    }
    if (r.horsLimite) {
      const anciennes = pluriel(r.horsLimite, "ancienne partie n'a pas été gardée", "anciennes parties n'ont pas été gardées");
      phrases.push(`${anciennes} (${config.maxParties.toLocaleString('fr-FR')} au plus).`);
    }
    if (r.profilModifie) phrases.push('Ton profil a été mis à jour.');
    if (r.profil.prenom) phrases.push(`Bon retour, ${r.profil.prenom} !`);
    return phrases.join(' ');
  }

  async function importer() {
    const fichier = el.fichierImport.files[0];
    el.fichierImport.value = ''; // permet de rechoisir le même fichier plus tard
    if (!fichier) return;
    cacherSuiviImport();
    statut(el.statutDonnees, '');

    if (fichier.size > config.tailleMaxImport) {
      messageImport(
        'ko',
        'Import impossible',
        `« ${fichier.name} » est trop volumineux (${enMo(fichier.size)}, maximum ${enMo(config.tailleMaxImport)}).`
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
    if (!donnees || donnees.application !== config.application || !Array.isArray(donnees.scores)) {
      messageImport('ko', 'Import impossible', `« ${fichier.name} » n'est pas un export de Disney, quelle année ?`);
      return;
    }

    const mode = document.querySelector('input[name="mode-import"]:checked').value;
    const qui = donnees.profil && donnees.profil.prenom ? ` (profil de ${donnees.profil.prenom})` : '';
    const effet =
      mode === 'ajouter'
        ? 'Ses parties seront ajoutées aux tiennes. Ton profil actuel est conservé.'
        : 'Tes parties actuelles seront remplacées par les siennes, ainsi que ton thème. Un prénom vide dans le fichier n\'efface pas le tien.';
    if (!confirm(`Importer « ${fichier.name} »${qui} ?\n\nIl contient ${pluriel(donnees.scores.length, 'partie')}. ${effet}`)) {
      return;
    }

    el.btnImporter.classList.add('occupe');
    el.fichierImport.disabled = true;
    el.importProgres.classList.remove('ok', 'ko');
    el.importProgres.hidden = false;
    jauge(0, 'Envoi du fichier…');

    try {
      const corps = JSON.stringify({ action: 'importer', mode, donnees });
      const resultat = await envoyerAvecProgression(URL_API_DONNEES, corps, (part) => {
        jauge(part * 90, part < 1 ? 'Envoi du fichier…' : 'Enregistrement des parties…');
      });
      jauge(100, 'Import terminé');
      el.importProgres.classList.add('ok');
      messageImport('ok', 'Import réussi', bilanImport(resultat));
      await rafraichir();
    } catch (erreur) {
      el.importEtape.textContent = 'Import interrompu';
      el.importProgres.classList.add('ko');
      const suite = erreur.refusee
        ? ' Tes données actuelles n\'ont pas été modifiées.'
        : ' Impossible de savoir si l\'import a été enregistré : recharge la page pour vérifier tes parties.';
      const conseil = donneesIllisibles(erreur) ? ' Choisis « Remplacer mes parties » pour repartir de ce fichier.' : '';
      messageImport('ko', "L'import a échoué", `${messageErreur(erreur)}${suite}${conseil}`);
      if (!erreur.refusee) rafraichir();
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
      await lireJson(
        await envoyerJson(URL_API_DONNEES, { action: 'reinitialiser', cible }),
        'Impossible de réinitialiser les données'
      );
      await rafraichir();
      statut(el.statutDonnees, cible === 'tout' ? 'Toutes les données ont été effacées.' : 'Les parties ont été effacées.');
    } catch (erreur) {
      signalerErreur(el.statutDonnees, erreur);
    }
  }

  /* ---------- Démarrage ---------- */

  async function init() {
    try {
      config = await chargerConfig();
      el.tailleMaxImport.textContent = enMo(config.tailleMaxImport);
    } catch (erreur) {
      statut(el.statutDonnees, messageErreur(erreur), true);
    }
    await rafraichir();
  }

  el.formIdentite.addEventListener('submit', enregistrerIdentite);
  el.prenom.addEventListener('input', majBoutonEnregistrer);
  el.nom.addEventListener('input', majBoutonEnregistrer);
  el.themes.forEach((radio) => radio.addEventListener('change', changerTheme));
  el.btnExporter.addEventListener('click', exporter);
  el.fichierImport.addEventListener('change', importer);
  el.btnEffacerParties.addEventListener('click', () => reinitialiser('scores'));
  el.btnEffacerTout.addEventListener('click', () => reinitialiser('tout'));
  el.btnRepartir.addEventListener('click', () => reinitialiser('tout'));

  init();
})();
