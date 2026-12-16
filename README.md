# Disney, quelle année ?

Quiz pour tester ses connaissances sur les années de sortie des films Disney et Pixar.

## Lancer le projet

Il faut PHP 8 ou plus (pour écrire les scores dans `data/scores.json`).

```bash
cd disney-quiz
php -S localhost:8000
```

Puis ouvre http://localhost:8000 dans ton navigateur.

Ouvrir `index.html` directement en double-clic ne fonctionne pas : le navigateur bloque la lecture des fichiers JSON et il n'y a plus de PHP pour sauvegarder.

## Époques

Chaque film de `data/films.json` a un champ `epoque` : 1 = 1935 à 1950, 2 = 1951 à 1960, 3 = 1961 à 1970, et ainsi de suite par décennie (9 = 2021 à 2030). Le champ `type` indique la catégorie : `animation`, `pixar`, `live-action` ou `suite-dvd`. Les jeux 2, 3 et 4 tirent une époque au hasard à chaque question et ne proposent que des films de cette époque. Si un film est ajouté sans `epoque`, elle est calculée automatiquement à partir de l'année.

## Structure

```
disney-quiz/
├── index.html          Accueil : ticket de la meilleure note, chiffres, histogramme, liste des jeux
├── jeu1.html           Jeu 1 : devine l'année de sortie
├── jeu2.html           Jeu 2 : trouve le film le plus récent
├── jeu3.html           Jeu 3 : trouve le film le plus ancien
├── jeu4.html           Jeu 4 : trouve le film sorti une année donnée
├── historique.html     Toutes les parties, détail des réponses, films les plus ratés
├── profil.html         Profil (prénom, nom), thème jour/nuit, export/import/réinitialisation
├── css/
│   └── style.css       Style commun à toutes les pages
├── js/
│   ├── theme.js        Applique le thème jour/nuit avant l'affichage (chargé dans <head>)
│   ├── common.js       Chargement des données, profil/thème, statistiques, rendu partagé
│   ├── resultat.js     Écran de résultat partagé (note, anneau, récap, sauvegarde)
│   ├── index.js        Logique de l'accueil
│   ├── jeu1.js         Logique du jeu 1
│   ├── regle-annees.js Réglette des années du jeu 1 (glisser, élan, clavier)
│   ├── duel.js         Logique des jeux 2 et 3 (duels)
│   ├── jeu4.js         Logique du jeu 4
│   ├── historique.js   Logique de l'historique
│   └── profil.js       Logique de la page Profil
├── api/
│   ├── commun.php      Fonctions partagées (lecture/écriture JSON verrouillée, validation)
│   ├── scores.php      GET : lire les scores, POST : ajouter une partie
│   ├── profil.php      GET : lire le profil, POST : modifier prénom, nom ou thème
│   └── donnees.php     GET : export complet, POST : importer ou réinitialiser
└── data/
    ├── films.json      Liste des films (nomDuFilm, AnneeDeSortie, epoque, type)
    ├── profil.json     Profil { prenom, nom, theme } (tout est facultatif)
    └── scores.json     Parties enregistrées
```

## Page Profil

- **Prénom et nom** : facultatifs, enregistrés dans `data/profil.json`.
- **Thème** : nuit (par défaut) ou jour. Le choix est enregistré dans le profil et appliqué à toutes les pages.
- **Exporter** : télécharge un fichier `disney-quiz-AAAA-MM-JJ.json` avec le profil et toutes les parties.
- **Importer** : recharge un tel fichier. Il remplace le profil et les parties actuels ; les parties invalides ou en double sont ignorées.
- **Réinitialiser** : efface les parties seules, ou tout (profil + parties). Une confirmation est demandée.

## Règles du jeu 1

- 20 films sont tirés au hasard dans `films.json`, dans un ordre aléatoire.
- Tu choisis l'année de sortie en faisant glisser une réglette d'années (souris, doigt, molette horizontale, flèches du clavier ou boutons ‹ ›), puis tu valides. Année exacte : 1 point, sinon 0.
- En cas d'erreur, la réglette glisse jusqu'à la bonne année.
- La note finale est sur 20 et la partie est enregistrée dans `data/scores.json`.

## Règles du jeu 2

- 20 duels de deux films tirés dans `films.json`. Un film n'apparaît qu'une fois par partie.
- Les deux films d'un duel sont de la même époque (champ `epoque`), avec une année de sortie différente.
- Tu cliques sur le film le plus récent : 1 point si c'est le bon, sinon 0. Les deux années sont révélées après chaque réponse.
- Note finale sur 20, enregistrée dans `data/scores.json` avec `jeu: 2`.

## Règles du jeu 3

- Exactement comme le jeu 2, mais il faut cliquer sur le film le plus **ancien**.
- Le code est partagé avec le jeu 2 dans `js/duel.js` (réglé par `data-sens="ancien"` dans `jeu3.html`).
- Note finale sur 20, enregistrée dans `data/scores.json` avec `jeu: 3`.

## Règles du jeu 4

- Une année s'affiche (par exemple 2007) avec trois films proposés, tous de la même époque (champ `epoque`). Les trois films ont toujours trois années de sortie différentes : un seul est sorti cette année-là.
- Tu cliques sur le bon film : 1 point, sinon 0. Les années des trois films sont révélées après chaque réponse.
- 20 questions par partie, avec une année différente à chaque question. Note sur 20 enregistrée avec `jeu: 4`.

## Ajouter des films

Ajoute un objet dans `data/films.json` :

```json
{ "nomDuFilm": "Titre du film", "AnneeDeSortie": 2001 }
```
