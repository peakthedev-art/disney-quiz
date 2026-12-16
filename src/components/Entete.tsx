import { Link, NavLink } from 'react-router-dom';

const LIENS: [string, string][] = [
  ['/', 'Accueil'],
  ['/jeu1', 'Jeu 1'],
  ['/jeu2', 'Jeu 2'],
  ['/jeu3', 'Jeu 3'],
  ['/jeu4', 'Jeu 4'],
  ['/historique', 'Historique'],
  ['/profil', 'Profil'],
];

export function Entete() {
  return (
    <header className="site-header">
      <div className="container">
        <Link className="marque" to="/">
          Disney, quelle année ?
        </Link>
        <nav className="nav" aria-label="Navigation principale">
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
