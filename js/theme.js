/* ==========================================================================
   Thème jour / nuit, appliqué AVANT l'affichage de la page (script dans <head>)
   pour éviter un flash de la mauvaise couleur.
   La référence est le profil enregistré sur le serveur : js/common.js la relit ensuite et corrige
   si besoin. Ici on utilise la dernière valeur connue, gardée dans le navigateur.
   ========================================================================== */

(function () {
  try {
    if (localStorage.getItem('dq-theme') === 'jour') {
      document.documentElement.dataset.theme = 'jour';
    }
  } catch (e) {
    /* stockage indisponible : on reste en thème nuit */
  }
})();
