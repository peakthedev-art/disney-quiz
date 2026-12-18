# Disney, quelle année ?

Quiz pour tester ses connaissances sur les années de sortie des films Disney et Pixar.
Application React + TypeScript construite avec Vite. Pas de base de données : une seule fonction serveur (Vercel) signe les parties et les exports.

## Lancer le projet

Il faut Node.js 20 ou plus.

```bash
npm install
cp .env.example .env   # puis mets une clé dans CLE_SIGNATURE (ex. : openssl rand -hex 32)
npm run dev
```

Puis ouvre http://localhost:8000.

- `npm run build` : vérifie les types et construit le site dans `dist/`
- `npm run preview` : sert le site construit, pour le vérifier avant de le mettre en ligne

## Mise en ligne (Vercel)

Vercel détecte Vite : commande de build `npm run build`, dossier de sortie `dist`.
La clé de signature se règle dans Vercel : Settings → Environment Variables, `CLE_SIGNATURE` (au moins 32 caractères). Sans elle, les parties ne sont pas signées et l'export échoue. Changer la clé rend invalides tous les fichiers et parties signés avant.

`vercel.json` renvoie toutes les adresses (sauf `/api/`) vers l'application (`/jeu1`, `/profil`…) et ajoute les en-têtes de sécurité (Content-Security-Policy sans `'unsafe-inline'`, `X-Frame-Options`, etc.).

## Données

- **Films** : `src/data/films.json`, intégré au site au moment du build.
- **Joueur** : profil (prénom, nom, thème) et parties sont gardés en JSON dans le navigateur (`localStorage`, clé `disney-quiz`). Rien n'est stocké sur le serveur.
- Pour changer d'appareil ou garder une sauvegarde, la page Profil permet d'**exporter** un fichier `disney-quiz-AAAA-MM-JJ.json` et de l'**importer** ailleurs :
  - « Ajouter à mes parties » : les parties du fichier rejoignent les tiennes, sans doublon ; ton profil est gardé.
  - « Remplacer mes parties » : profil et parties viennent du fichier ; un prénom vide n'efface pas le tien.
  - Les exports d'avant la signature (version 1, ancien site PHP) sont refusés.
- **Signature** (`api/signature.ts`, clé secrète `CLE_SIGNATURE` côté serveur) :
  - en fin de partie, le serveur revérifie chaque réponse avec la liste des films, fixe la date et signe la partie ;
  - à l'export, les parties sans signature (jouées avant la signature ou sans connexion) sont revérifiées de la même façon et signées si elles sont cohérentes ; puis le serveur signe le fichier, avec les seules parties signées et intactes (une partie dont la signature ne correspond plus est exclue) ;
  - à l'import, le fichier doit être identique octet pour octet à celui exporté et sa signature valide, sinon il est déclaré corrompu.
  - Limite : la signature empêche de modifier un fichier, pas de jouer avec la liste des films sous les yeux.
- Un joueur garde ses 1 000 parties les plus récentes. Les parties importées sont vérifiées (20 questions, score cohérent, dates plausibles) ; les invalides sont ignorées.

## Ajouter des films

Ajoute un objet dans `src/data/films.json` :

```json
{ "nomDuFilm": "Titre du film", "AnneeDeSortie": 2001, "epoque": 7, "type": "animation" }
```

- `epoque` : 1 = 1935 à 1950, 2 = 1951 à 1960, 3 = 1961 à 1970, et ainsi de suite par décennie. Le site la recalcule toujours à partir de l'année.
- `type` : `animation`, `pixar`, `live-action` ou `suite-dvd`. Informatif, aucun jeu ne s'en sert.
- Évite de renommer un film déjà présent : les parties enregistrées gardent l'ancien titre.

## Les jeux

Chaque partie fait 20 questions, notée sur 20.

- **Jeu 1, devine l'année** (`/jeu1`) : un film s'affiche, on choisit son année avec une réglette (glisser, molette horizontale, flèches, Page préc./suiv., boutons ‹ ›), puis on valide.
- **Jeu 2, le plus récent** et **Jeu 3, le plus ancien** (`/jeu2`, `/jeu3`) : deux films de la même époque, d'années différentes ; un film n'apparaît qu'une fois par partie.
- **Jeu 4, le bon film** (`/jeu4`) : une année et trois films de la même époque, aux années toutes différentes ; un seul est sorti cette année-là. Une année n'est posée qu'une fois par partie.

Les jeux 2, 3 et 4 tirent une époque à chaque question, pondérée par la racine carrée de son nombre de films : les grandes époques sortent plus souvent, sans écraser les petites.

## Structure

```
disney-quiz/
├── index.html              Page unique (Vite)
├── vercel.json             Réécritures et en-têtes de sécurité pour Vercel
├── .env.example            Modèle du .env (clé de signature, jamais commitée)
├── api/signature.ts        Fonction serveur : signe et vérifie parties et exports
├── public/favicon.svg
└── src/
    ├── main.tsx            Routes, thème, en-tête commun
    ├── styles.css          Style de tout le site
    ├── types.ts            Types partagés (Film, Partie, Profil…)
    ├── data/films.json     Liste des films
    ├── lib/
    │   ├── films.ts        Époques, tirages des quatre jeux
    │   ├── format.ts       Nombres, dates, statistiques
    │   ├── stockage.ts     Données du joueur (localStorage), export / import
    │   ├── signature.ts    Empreintes et appels à la fonction de signature
    │   ├── lacunes.ts      Films ratés et réussite par époque
    │   └── regle.ts        Réglette des années du jeu 1
    ├── components/
    │   ├── Partie.tsx      Déroulé d'une partie, commun aux quatre jeux
    │   ├── Resultat.tsx    Écran de fin (note, anneau, récap)
    │   ├── CarteFilm.tsx   Carte de film des jeux 2 à 4
    │   ├── Recap.tsx, Chiffres.tsx, Entete.tsx, Evolution.tsx
    └── pages/
        ├── Accueil.tsx, Jeu1.tsx, Duel.tsx (jeux 2 et 3), Jeu4.tsx
        └── Historique.tsx, Lacunes.tsx, Profil.tsx
```

Les polices viennent de Google Fonts : l'adresse IP des visiteurs est envoyée à Google. Pour le RGPD, il vaudra mieux les héberger avec le site.
