/* ==========================================================================
   Réglette des années (jeu 1)
   Une piste d'années glisse horizontalement sous un rond central fixe.
   L'année sous le rond est l'année choisie.

   Commandes :
   - souris / doigt : cliquer-glisser (avec élan) ; clic sur une année : la réglette s'y place
   - molette / pavé tactile horizontal
   - clavier : flèches (1 an), Page préc./suiv. (10 ans), Début / Fin, Entrée pour valider

   Code impératif (animations à chaque frame) : le composant React <Regle> le branche
   sur ses éléments et l'arrête avec detruire().
   ========================================================================== */

interface Options {
  min: number;
  max: number;
  depart: number;
  surValidation: () => void;
}

export class RegleAnnees {
  private piste: HTMLElement;
  private curseur: HTMLElement;
  private texteCurseur: HTMLElement;
  private readonly mouvementReduit = window.matchMedia('(prefers-reduced-motion: reduce)');

  private pas = 88; // largeur d'une année en pixels (lue dans le CSS : --pas)
  private position: number; // année sous le rond, décimale pendant un glissement
  private verrouillee = false;
  private animation: number | null = null;
  private cibleAnimation: number | null = null; // année visée par le mouvement en cours
  private finMolette: number | undefined;
  private minuteurCorrection: number | undefined;
  private marques: Record<'ratee' | 'bonne', number | null> = { ratee: null, bonne: null };
  private glisser: {
    id: number;
    x0: number;
    position0: number;
    deplacement: number;
    echantillons: { x: number; t: number }[];
    cible: EventTarget | null;
  } | null = null;
  private readonly nettoyages: (() => void)[] = [];

  constructor(private readonly element: HTMLElement, private readonly options: Options) {
    this.piste = element.querySelector('.regle-piste')!;
    this.curseur = element.querySelector('.regle-curseur')!;
    this.texteCurseur = element.querySelector('.regle-curseur-annee')!;
    this.position = options.depart;

    element.setAttribute('aria-valuemin', String(options.min));
    element.setAttribute('aria-valuemax', String(options.max));

    this.ecouter(element, 'pointerdown', (e) => this.debutGlisser(e as PointerEvent));
    this.ecouter(element, 'pointermove', (e) => this.pendantGlisser(e as PointerEvent));
    this.ecouter(element, 'pointerup', (e) => this.finirGlisser(e as PointerEvent));
    this.ecouter(element, 'pointercancel', (e) => this.finirGlisser(e as PointerEvent));
    this.ecouter(element, 'wheel', (e) => this.molette(e as WheelEvent), { passive: false });
    this.ecouter(element, 'keydown', (e) => this.clavier(e as KeyboardEvent));
    // Le pas change sur petit écran : on reconstruit la piste si besoin
    this.ecouter(window, 'resize', () => {
      const ancien = this.pas;
      this.lirePas();
      if (this.pas !== ancien) {
        this.construire();
        this.afficher();
      }
    });

    this.lirePas();
    this.construire();
    this.afficher();
  }

  /* ---------- API ---------- */

  /** Année visée : si la réglette bouge encore, c'est l'année où elle va s'arrêter. */
  valeur(): number {
    return this.cibleAnimation ?? Math.round(this.position);
  }

  deplacer(annees: number): void {
    if (!this.verrouillee) this.animerVers(this.valeur() + annees, 180);
  }

  verrouiller(etat: boolean): void {
    this.verrouillee = etat;
    if (etat) this.arreterAnimation();
    this.element.classList.toggle('verrouillee', etat);
    if (etat) this.element.setAttribute('aria-disabled', 'true');
    else this.element.removeAttribute('aria-disabled');
  }

  /**
   * Correction : le rond passe au vert si c'est juste. Sinon il passe au rouge sur la réponse,
   * puis la réglette glisse jusqu'à la bonne année et le rond devient vert.
   */
  montrerResultat(choisie: number, bonne: number): void {
    this.placer(choisie);
    if (choisie === bonne) {
      this.curseur.classList.add('ok');
      return;
    }
    this.curseur.classList.add('ko');
    this.marques = { ratee: choisie, bonne };
    this.marquer();
    this.minuteurCorrection = window.setTimeout(() => {
      this.animerVers(bonne, undefined, () => {
        this.curseur.classList.remove('ko');
        this.curseur.classList.add('ok');
      });
    }, 650);
  }

  detruire(): void {
    clearTimeout(this.minuteurCorrection);
    this.arreterAnimation();
    this.nettoyages.forEach((f) => f());
  }

  /* ---------- Construction et affichage ---------- */

  private ecouter(cible: EventTarget, type: string, f: EventListener, options?: AddEventListenerOptions) {
    cible.addEventListener(type, f, options);
    this.nettoyages.push(() => cible.removeEventListener(type, f, options));
  }

  private lirePas() {
    const valeur = parseFloat(getComputedStyle(this.element).getPropertyValue('--pas'));
    this.pas = Number.isFinite(valeur) && valeur > 0 ? valeur : 88;
  }

  private construire() {
    const { min, max } = this.options;
    const morceaux: HTMLElement[] = [];
    for (let annee = min; annee <= max; annee++) {
      const etiquette = document.createElement('span');
      etiquette.className = annee % 10 === 0 ? 'regle-annee decennie' : 'regle-annee';
      etiquette.dataset.annee = String(annee);
      etiquette.textContent = String(annee);
      etiquette.style.left = `${(annee - min) * this.pas}px`;
      morceaux.push(etiquette);
    }
    // Graduations d'un quart d'année, entre la première et la dernière année
    const graduations = document.createElement('span');
    graduations.className = 'regle-graduations';
    graduations.style.left = '0';
    graduations.style.width = `${(max - min) * this.pas + 1}px`;
    morceaux.push(graduations);
    this.piste.replaceChildren(...morceaux);
    this.marquer();
  }

  /** Remet les marques rouge / verte de la correction (la piste a pu être reconstruite). */
  private marquer() {
    this.piste.querySelectorAll('.bonne, .ratee').forEach((n) => n.classList.remove('bonne', 'ratee'));
    for (const [classe, annee] of Object.entries(this.marques)) {
      if (annee !== null) this.piste.querySelector(`[data-annee="${annee}"]`)?.classList.add(classe);
    }
  }

  private borner(annee: number) {
    return Math.min(this.options.max, Math.max(this.options.min, annee));
  }

  private afficher() {
    this.piste.style.transform = `translateX(${-(this.position - this.options.min) * this.pas}px)`;
    const annee = String(Math.round(this.position));
    if (this.texteCurseur.textContent !== annee) {
      this.texteCurseur.textContent = annee;
      this.element.setAttribute('aria-valuenow', annee);
      this.element.setAttribute('aria-valuetext', annee);
    }
  }

  /** Arrête tout mouvement en cours : animation, élan, ou aimantation après la molette. */
  private arreterAnimation() {
    if (this.animation) cancelAnimationFrame(this.animation);
    this.animation = null;
    this.cibleAnimation = null;
    clearTimeout(this.finMolette);
  }

  private placer(annee: number) {
    this.arreterAnimation();
    this.position = this.borner(annee);
    this.afficher();
  }

  /** Fait glisser la réglette jusqu'à une année, avec un ralenti en fin de course. */
  private animerVers(cible: number, duree?: number, apres?: () => void) {
    this.arreterAnimation();
    cible = this.borner(cible);
    const debut = this.position;
    const distance = cible - debut;
    const total = duree ?? Math.min(900, 220 + Math.abs(distance) * 45);

    if (this.mouvementReduit.matches || distance === 0) {
      this.position = cible;
      this.afficher();
      apres?.();
      return;
    }

    this.cibleAnimation = cible;
    const t0 = performance.now();
    const etape = (maintenant: number) => {
      const t = Math.min(1, (maintenant - t0) / total);
      this.position = debut + distance * (1 - Math.pow(1 - t, 3));
      this.afficher();
      if (t < 1) {
        this.animation = requestAnimationFrame(etape);
      } else {
        this.animation = null;
        this.cibleAnimation = null;
        this.position = cible;
        this.afficher();
        apres?.();
      }
    };
    this.animation = requestAnimationFrame(etape);
  }

  private aimanter() {
    this.animerVers(Math.round(this.position));
  }

  /* ---------- Glisser à la souris ou au doigt ---------- */

  private debutGlisser(e: PointerEvent) {
    if (this.verrouillee || (e.pointerType === 'mouse' && e.button !== 0)) return;
    this.arreterAnimation();
    this.glisser = {
      id: e.pointerId,
      x0: e.clientX,
      position0: this.position,
      deplacement: 0,
      echantillons: [{ x: e.clientX, t: e.timeStamp }],
      cible: e.target,
    };
    this.element.setPointerCapture(e.pointerId);
    this.element.classList.add('glisse');
    this.element.focus({ preventScroll: true });
  }

  private pendantGlisser(e: PointerEvent) {
    const g = this.glisser;
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x0;
    g.deplacement = Math.max(g.deplacement, Math.abs(dx));
    // Tirer vers la gauche avance dans le temps (années plus récentes)
    this.position = this.borner(g.position0 - dx / this.pas);
    this.afficher();
    g.echantillons.push({ x: e.clientX, t: e.timeStamp });
    if (g.echantillons.length > 6) g.echantillons.shift();
  }

  private finirGlisser(e: PointerEvent) {
    const g = this.glisser;
    if (!g || e.pointerId !== g.id) return;
    this.glisser = null;
    this.element.classList.remove('glisse');

    // Simple clic sur une année : on y va directement
    if (g.deplacement < 5) {
      const annee = g.cible instanceof Element ? g.cible.closest<HTMLElement>('.regle-annee') : null;
      if (annee) this.animerVers(Number(annee.dataset.annee));
      else this.aimanter();
      return;
    }

    // Élan : on prolonge le mouvement selon la vitesse du lâcher
    const premier = g.echantillons[0];
    const dernier = g.echantillons[g.echantillons.length - 1];
    const duree = dernier.t - premier.t;
    const vitesse = duree > 0 && e.timeStamp - dernier.t < 80 ? (dernier.x - premier.x) / duree : 0; // px/ms
    const elan = Math.max(-12, Math.min(12, (-vitesse * 260) / this.pas));
    this.animerVers(Math.round(this.position + elan));
  }

  /* ---------- Molette et clavier ---------- */

  private molette(e: WheelEvent) {
    if (this.verrouillee) return;
    // On ne capte que les gestes horizontaux (ou Maj + molette) pour laisser la page défiler
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
    if (!delta) return;
    e.preventDefault();
    this.arreterAnimation();
    this.position = this.borner(this.position + delta / this.pas);
    this.afficher();
    this.cibleAnimation = Math.round(this.position); // année retenue si on valide avant l'aimantation
    this.finMolette = window.setTimeout(() => this.aimanter(), 140);
  }

  private clavier(e: KeyboardEvent) {
    if (this.verrouillee) return;
    const sauts: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 };
    if (e.key in sauts) {
      e.preventDefault();
      this.deplacer(sauts[e.key]);
    } else if (e.key === 'Home') {
      e.preventDefault();
      this.animerVers(this.options.min);
    } else if (e.key === 'End') {
      e.preventDefault();
      this.animerVers(this.options.max);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat) this.options.surValidation(); // touche maintenue : pas de validation en rafale
    }
  }
}
