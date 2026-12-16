'use strict';

/* ==========================================================================
   En-tête commun à toutes les pages (marque + menu)
   À placer en première ligne du <body> : <script src="js/entete.js"></script>
   Le script s'exécute pendant la lecture de la page et se remplace par l'en-tête :
   pas de saut d'affichage. Pour ajouter une page au menu, c'est ici uniquement.
   ========================================================================== */

(() => {
  const LIENS = [
    ['index.html', 'Accueil'],
    ['jeu1.html', 'Jeu 1'],
    ['duel.html?jeu=2', 'Jeu 2'],
    ['duel.html?jeu=3', 'Jeu 3'],
    ['jeu4.html', 'Jeu 4'],
    ['historique.html', 'Historique'],
    ['profil.html', 'Profil'],
  ];

  const page = (location.pathname.split('/').pop() || 'index.html') + location.search;
  const actuelle = LIENS.some(([href]) => href === page) ? page : page.replace(/\?.*$/, '');

  const entete = document.createElement('header');
  entete.className = 'site-header';
  entete.innerHTML = `
    <div class="container">
      <a class="marque" href="index.html">Disney, quelle année ?</a>
      <nav class="nav" aria-label="Navigation principale">
        ${LIENS.map(([href, texte]) =>
          `<a href="${href}"${href === actuelle ? ' aria-current="page"' : ''}>${texte}</a>`
        ).join('')}
      </nav>
    </div>`;
  document.currentScript.replaceWith(entete);
})();
