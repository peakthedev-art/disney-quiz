'use strict';

/* ==========================================================================
   Réglette des années (jeu 1)
   Une piste d'années glisse horizontalement sous un rond central fixe.
   L'année sous le rond est l'année choisie.

   Commandes :
   - souris / doigt : cliquer-glisser vers la gauche ou la droite (avec élan)
   - clic sur une année : la réglette s'y place
   - molette / pavé tactile horizontal
   - clavier : flèches (1 an), Page préc./suiv. (10 ans), Début / Fin, Entrée pour valider

   Utilisation :
     const regle = creerRegleAnnees(element, { min: 1930, max: 2026, depart: 2000, surValidation });
     regle.valeur();              // année choisie
     regle.deplacer(-1);          // une année plus tôt (boutons ‹ ›)
     regle.verrouiller(true);     // bloque les interactions
     regle.montrerResultat(choisie, bonne);
     regle.reinitialiser(2000);
   ========================================================================== */

function creerRegleAnnees(element, { min, max, depart, surValidation }) {
  const piste = element.querySelector('.regle-piste');
  const curseur = element.querySelector('.regle-curseur');
  const texteCurseur = element.querySelector('.regle-curseur-annee');
  const mouvementReduit = window.matchMedia('(prefers-reduced-motion: reduce)');

  let pas = 88;            // largeur d'une année en pixels (lue dans le CSS)
  let position = depart;   // année affichée sous le rond, peut être décimale pendant un glissement
  let verrouillee = false;
  let animation = null;
  let cibleAnimation = null; // année visée par l'animation en cours
  let finMolette = null;
  let minuteurCorrection = null;
  let marques = { ratee: null, bonne: null }; // années marquées pendant la correction

  /* ---------- Construction de la piste ---------- */

  function lirePas() {
    const valeur = parseFloat(getComputedStyle(element).getPropertyValue('--pas'));
    pas = Number.isFinite(valeur) && valeur > 0 ? valeur : 88;
  }

  // Les positions sont données par element.style (et non par un attribut style="…"),
  // ce que la Content-Security-Policy autorise sans 'unsafe-inline'.
  function construire() {
    const morceaux = [];
    for (let annee = min; annee <= max; annee++) {
      const etiquette = document.createElement('span');
      etiquette.className = annee % 10 === 0 ? 'regle-annee decennie' : 'regle-annee';
      etiquette.dataset.annee = String(annee);
      etiquette.textContent = String(annee);
      etiquette.style.left = `${(annee - min) * pas}px`;
      morceaux.push(etiquette);
    }
    // Graduations d'un quart d'année, entre la première et la dernière année
    const graduations = document.createElement('span');
    graduations.className = 'regle-graduations';
    graduations.style.left = '0';
    graduations.style.width = `${(max - min) * pas + 1}px`;
    morceaux.push(graduations);
    piste.replaceChildren(...morceaux);
    marquer();
  }

  /** Remet les marques rouge / verte de la correction (la piste a pu être reconstruite). */
  function marquer() {
    piste.querySelectorAll('.bonne, .ratee').forEach((n) => n.classList.remove('bonne', 'ratee'));
    for (const [classe, annee] of Object.entries(marques)) {
      const etiquette = annee === null ? null : piste.querySelector(`[data-annee="${annee}"]`);
      if (etiquette) etiquette.classList.add(classe);
    }
  }

  /* ---------- Affichage ---------- */

  const borner = (annee) => Math.min(max, Math.max(min, annee));

  function afficher() {
    piste.style.transform = `translateX(${-(position - min) * pas}px)`;
    const annee = Math.round(position);
    if (texteCurseur.textContent !== String(annee)) {
      texteCurseur.textContent = String(annee);
      element.setAttribute('aria-valuenow', String(annee));
      element.setAttribute('aria-valuetext', String(annee));
    }
  }

  /** Arrête tout mouvement en cours : animation, élan, ou aimantation après la molette. */
  function arreterAnimation() {
    if (animation) cancelAnimationFrame(animation);
    animation = null;
    cibleAnimation = null;
    clearTimeout(finMolette);
    finMolette = null;
  }

  /** Place la réglette sur une année, sans animation. */
  function placer(annee) {
    arreterAnimation();
    position = borner(annee);
    afficher();
  }

  /** Fait glisser la réglette jusqu'à une année, avec un ralenti en fin de course. */
  function animerVers(cible, { duree, apres } = {}) {
    arreterAnimation();
    cible = borner(cible);
    const debut = position;
    const distance = cible - debut;
    const total = duree ?? Math.min(900, 220 + Math.abs(distance) * 45);

    if (mouvementReduit.matches || distance === 0) {
      position = cible;
      afficher();
      if (apres) apres();
      return;
    }

    cibleAnimation = cible;
    const t0 = performance.now();
    const etape = (maintenant) => {
      const t = Math.min(1, (maintenant - t0) / total);
      const ralenti = 1 - Math.pow(1 - t, 3);
      position = debut + distance * ralenti;
      afficher();
      if (t < 1) {
        animation = requestAnimationFrame(etape);
      } else {
        animation = null;
        cibleAnimation = null;
        position = cible;
        afficher();
        if (apres) apres();
      }
    };
    animation = requestAnimationFrame(etape);
  }

  const aimanter = () => animerVers(Math.round(position));

  /* ---------- Glisser à la souris ou au doigt ---------- */

  let glisser = null; // { id, x0, position0, deplacement, echantillons }

  element.addEventListener('pointerdown', (e) => {
    if (verrouillee || (e.pointerType === 'mouse' && e.button !== 0)) return;
    arreterAnimation();
    glisser = {
      id: e.pointerId,
      x0: e.clientX,
      position0: position,
      deplacement: 0,
      echantillons: [{ x: e.clientX, t: e.timeStamp }],
      cible: e.target,
    };
    element.setPointerCapture(e.pointerId);
    element.classList.add('glisse');
    element.focus({ preventScroll: true });
  });

  element.addEventListener('pointermove', (e) => {
    if (!glisser || e.pointerId !== glisser.id) return;
    const dx = e.clientX - glisser.x0;
    glisser.deplacement = Math.max(glisser.deplacement, Math.abs(dx));
    // Tirer vers la gauche avance dans le temps (années plus récentes)
    position = borner(glisser.position0 - dx / pas);
    afficher();

    glisser.echantillons.push({ x: e.clientX, t: e.timeStamp });
    if (glisser.echantillons.length > 6) glisser.echantillons.shift();
  });

  function finirGlisser(e) {
    if (!glisser || e.pointerId !== glisser.id) return;
    const { deplacement, echantillons, cible } = glisser;
    glisser = null;
    element.classList.remove('glisse');

    // Simple clic sur une année : on y va directement
    if (deplacement < 5) {
      const annee = cible.closest && cible.closest('.regle-annee');
      if (annee) animerVers(Number(annee.dataset.annee));
      else aimanter();
      return;
    }

    // Élan : on prolonge le mouvement selon la vitesse du lâcher
    const premier = echantillons[0];
    const dernier = echantillons[echantillons.length - 1];
    const duree = dernier.t - premier.t;
    const vitesse = duree > 0 && e.timeStamp - dernier.t < 80 ? (dernier.x - premier.x) / duree : 0; // px/ms
    const elan = Math.max(-12, Math.min(12, (-vitesse * 260) / pas));
    animerVers(Math.round(position + elan));
  }

  element.addEventListener('pointerup', finirGlisser);
  element.addEventListener('pointercancel', finirGlisser);

  /* ---------- Molette / pavé tactile ---------- */

  element.addEventListener(
    'wheel',
    (e) => {
      if (verrouillee) return;
      // On ne capte que les gestes horizontaux (ou Maj + molette) pour laisser la page défiler
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (!delta) return;
      e.preventDefault();
      arreterAnimation();
      position = borner(position + delta / pas);
      afficher();
      cibleAnimation = Math.round(position); // année retenue si on valide avant l'aimantation
      finMolette = setTimeout(aimanter, 140);
    },
    { passive: false }
  );

  /* ---------- Clavier ---------- */

  element.addEventListener('keydown', (e) => {
    if (verrouillee) return;
    // Appuis rapides : on part de l'année visée, pas de la position intermédiaire
    const actuelle = cibleAnimation ?? Math.round(position);
    const sauts = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 };
    if (e.key in sauts) {
      e.preventDefault();
      deplacer(sauts[e.key], actuelle);
    } else if (e.key === 'Home') {
      e.preventDefault();
      animerVers(min);
    } else if (e.key === 'End') {
      e.preventDefault();
      animerVers(max);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      // Touche maintenue : on ne valide pas en rafale (voir aussi le gestionnaire global de js/common.js)
      if (!e.repeat && surValidation) surValidation();
    }
  });

  function deplacer(annees, depuis = Math.round(position)) {
    if (verrouillee) return;
    animerVers(depuis + annees, { duree: 180 });
  }

  /* ---------- Initialisation ---------- */

  element.setAttribute('aria-valuemin', String(min));
  element.setAttribute('aria-valuemax', String(max));

  lirePas();
  construire();
  afficher();

  // Le pas change sur petit écran : on reconstruit la piste si besoin
  window.addEventListener('resize', () => {
    const ancien = pas;
    lirePas();
    if (pas !== ancien) {
      construire();
      afficher();
    }
  });

  return {
    // Année visée : si la réglette est encore en mouvement (animation, élan, molette),
    // c'est l'année où elle va s'arrêter, pas la position intermédiaire.
    valeur: () => cibleAnimation ?? Math.round(position),

    deplacer(annees) {
      deplacer(annees, cibleAnimation ?? Math.round(position));
    },

    verrouiller(etat) {
      verrouillee = etat;
      if (etat) arreterAnimation();
      element.classList.toggle('verrouillee', etat);
      element.setAttribute('aria-disabled', String(etat));
      if (!etat) element.removeAttribute('aria-disabled');
    },

    /**
     * Montre la correction : le rond passe au vert si c'est juste.
     * Sinon il passe au rouge sur la réponse donnée, puis la réglette glisse
     * jusqu'à la bonne année et le rond devient vert.
     */
    montrerResultat(choisie, bonne) {
      placer(choisie);
      if (choisie === bonne) {
        curseur.classList.add('ok');
        return;
      }

      curseur.classList.add('ko');
      marques = { ratee: choisie, bonne };
      marquer();

      minuteurCorrection = setTimeout(() => {
        animerVers(bonne, {
          apres: () => {
            curseur.classList.remove('ko');
            curseur.classList.add('ok');
          },
        });
      }, 650);
    },

    reinitialiser(annee) {
      clearTimeout(minuteurCorrection);
      arreterAnimation();
      curseur.classList.remove('ok', 'ko');
      marques = { ratee: null, bonne: null };
      marquer();
      this.verrouiller(false);
      placer(annee);
    },
  };
}
