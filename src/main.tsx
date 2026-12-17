import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Navigate, Outlet, RouterProvider, createBrowserRouter, useLocation } from 'react-router-dom';
import { Entete } from './components/Entete';
import { lireDonnees, useDonnees } from './lib/stockage';
import { Accueil } from './pages/Accueil';
import { Duel } from './pages/Duel';
import { Historique } from './pages/Historique';
import { Jeu1 } from './pages/Jeu1';
import { Jeu4 } from './pages/Jeu4';
import { Lacunes } from './pages/Lacunes';
import { Profil } from './pages/Profil';
import type { Theme } from './types';
import './styles.css';

function appliquerTheme(theme: Theme) {
  if (theme === 'jour') document.documentElement.dataset.theme = 'jour';
  else delete document.documentElement.dataset.theme;
}

// Avant le premier affichage : pas de flash du mauvais thème
appliquerTheme(lireDonnees().profil.theme);

// Une touche Entrée maintenue ne doit pas déclencher les boutons en rafale (« Suivant », cartes…)
document.addEventListener(
  'keydown',
  (e) => {
    if (e.repeat && e.key === 'Enter') e.preventDefault();
  },
  true
);

function Mise() {
  const { profil } = useDonnees();
  const { pathname } = useLocation();
  useEffect(() => {
    appliquerTheme(profil.theme);
  }, [profil.theme]);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);
  return (
    <>
      <Entete />
      <Outlet />
    </>
  );
}

const routeur = createBrowserRouter([
  {
    element: <Mise />,
    children: [
      { path: '/', element: <Accueil /> },
      { path: '/jeu1', element: <Jeu1 /> },
      { path: '/jeu2', element: <Duel jeu={2} /> },
      { path: '/jeu3', element: <Duel jeu={3} /> },
      { path: '/jeu4', element: <Jeu4 /> },
      { path: '/historique', element: <Historique /> },
      { path: '/lacunes', element: <Lacunes /> },
      { path: '/profil', element: <Profil /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);

createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <RouterProvider router={routeur} />
  </StrictMode>
);
