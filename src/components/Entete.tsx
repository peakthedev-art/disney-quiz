import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';

const LIENS: [string, string][] = [
  ['/', 'Accueil'],
  ['/jeu1', 'Jeu 1'],
  ['/jeu2', 'Jeu 2'],
  ['/jeu3', 'Jeu 3'],
  ['/jeu4', 'Jeu 4'],
  ['/historique', 'Historique'],
  ['/lacunes', 'Lacunes'],
  ['/profil', 'Profil'],
];

/** En-tête du site. Sur petit écran, le menu se replie derrière un bouton burger. */
export function Entete() {
  const [ouvert, setOuvert] = useState(false);
  const entete = useRef<HTMLElement>(null);
  const { pathname } = useLocation();

  // On referme le menu en changeant de page
  useEffect(() => setOuvert(false), [pathname]);

  // … avec Échap (focus rendu au bouton) ou un clic en dehors
  useEffect(() => {
    if (!ouvert) return;
    const clavier = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOuvert(false);
      entete.current?.querySelector<HTMLButtonElement>('.burger')?.focus();
    };
    const clic = (e: PointerEvent) => {
      if (!entete.current?.contains(e.target as Node)) setOuvert(false);
    };
    document.addEventListener('keydown', clavier);
    document.addEventListener('pointerdown', clic);
    return () => {
      document.removeEventListener('keydown', clavier);
      document.removeEventListener('pointerdown', clic);
    };
  }, [ouvert]);

  return (
    <header ref={entete} className="site-header">
      <div className="container">
        <Link className="marque" to="/">
          Disney, quelle année ?
        </Link>
        <button
          className="burger"
          type="button"
          aria-expanded={ouvert}
          aria-controls="menu-principal"
          aria-label={ouvert ? 'Fermer le menu' : 'Ouvrir le menu'}
          onClick={() => setOuvert((o) => !o)}
        >
          <span aria-hidden="true" />
        </button>
        <nav id="menu-principal" className={`nav${ouvert ? ' ouvert' : ''}`} aria-label="Navigation principale">
          {LIENS.map(([href, texte]) => (
            <NavLink key={href} to={href} end>
              {texte}
            </NavLink>
          ))}
        </nav>
      </div>
    </header>
  );
}
