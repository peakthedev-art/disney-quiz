/* ==========================================================================
   Thème jour / nuit, appliqué AVANT l'affichage de la page (script dans <head>)
   pour éviter un flash de la mauvaise couleur.
   Le serveur renvoie le thème du profil dans le cookie dq_theme à chaque appel
   de l'API (api/commun.php) : on le lit ici, sans requête supplémentaire.
   ========================================================================== */

(function () {
  if (/(?:^|;\s*)dq_theme=jour(?:;|$)/.test(document.cookie)) {
    document.documentElement.dataset.theme = 'jour';
  }
})();
