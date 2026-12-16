# Disney, quelle année ?

Quiz pour tester ses connaissances sur les années de sortie des films Disney et Pixar. Site statique (HTML, CSS, JS) avec une petite API PHP qui garde les données de chaque joueur.

## Lancer le projet en local

Il faut PHP 8.1 ou plus.

```bash
cd disney-quiz
npm run dev
```

Puis ouvre http://localhost:8000. La commande lance le serveur intégré de PHP avec `routeur.php`, qui ne sert que les fichiers du site, et les bons réglages (erreurs PHP masquées, requêtes jusqu'à 8 Mo).

Ouvrir `index.html` directement en double-clic ne fonctionne pas : le navigateur bloque la lecture des fichiers JSON et il n'y a plus de PHP pour sauvegarder.

## Un fichier de données par joueur

Il n'y a pas de compte. À la première visite, l'API crée un identifiant aléatoire gardé dans un cookie (`dq_joueur` : HttpOnly, SameSite=Strict, Secure en HTTPS, valable 400 jours). Les données du joueur sont dans **un seul fichier JSON** :

```json
{ "profil": { "prenom": "", "nom": "", "theme": "nuit" }, "scores": [ ... ] }
```

- Les fichiers sont dans `stockage/joueurs/`, nommés par l'empreinte SHA-256 de l'identifiant (jamais l'identifiant lui-même). Ils ne sont jamais servis ni versionnés.
- Le fichier n'est créé qu'au premier enregistrement (partie, profil ou import).
- Pour changer d'appareil ou de navigateur, le joueur exporte ses données depuis la page Profil puis les importe sur l'autre appareil.
- Un joueur garde ses 1 000 parties les plus récentes.

## Mise en production

1. **HTTPS obligatoire** (le cookie est alors marqué `Secure`).
2. **Dossier des données hors de la racine web** : définis la variable d'environnement `DQ_STOCKAGE` (par exemple `/var/lib/disney-quiz`). Sinon, `stockage/` est utilisé ; il est protégé par `.htaccess`, mais un dossier hors racine est plus sûr. PHP doit pouvoir y écrire.
3. **Apache** : `.htaccess` est fourni. Il force le HTTPS, ne sert que les fichiers du site (pages, `css/`, `js/`, `data/films.json`, les trois API), envoie les en-têtes de sécurité et règle PHP (module Apache). Il faut `mod_rewrite` et `mod_headers`, et `AllowOverride All`.
4. **PHP-FPM / CGI** : `.user.ini` désactive l'affichage des erreurs et monte `post_max_size` à 8 Mo. Dans `php.ini`, mets aussi `expose_php = Off`.
5. **Nginx** : `.htaccess` n'est pas lu. Équivalent minimal :

   ```nginx
   location = /                          { try_files /index.html =404; }
   location ~ ^/[a-z0-9-]+\.html$        { }
   location ~ ^/(css|js)/[a-z0-9-]+\.(css|js)$ { }
   location = /data/films.json           { }
   location ~ ^/api/(scores|profil|donnees)\.php$ { include fastcgi_params; fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name; fastcgi_pass php; }
   location / { return 404; }
   client_max_body_size 8m;
   ```

   Ajoute les mêmes en-têtes de sécurité que dans `.htaccess` (`add_header … always`).
6. Fichiers à ne **pas** déployer : `.git/`, `.claude/`, `sauvegardes/`, `README.md`, `package*.json`, `routeur.php`.

## Sécurité

- **Requêtes d'écriture** (POST) : corps `application/json` obligatoire (415 sinon), en-têtes `Origin` et `Sec-Fetch-Site` vérifiés (403 si la requête vient d'un autre site), taille vérifiée avant lecture (413 au-delà de 8 Mo ou de `post_max_size`). Avec le cookie SameSite=Strict, un autre site ne peut ni lire ni modifier les données d'un joueur.
- **Écriture atomique** : le JSON est encodé et vérifié, écrit dans un fichier temporaire puis renommé, sous verrou. Une panne laisse l'ancien fichier intact.
- **Fichier illisible** : l'API répond une erreur, en garde une copie (`.corrompu`) et n'écrit jamais par-dessus. Un import permet de repartir proprement.
- **Validation des parties** : 20 questions au plus, une ligne de détail par question, score égal au nombre de réponses justes, films et années vérifiés dans `films.json`. À l'import, les dates doivent être entre 2024 et aujourd'hui.
- **En-têtes** : Content-Security-Policy (scripts du site uniquement), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, pas de `X-Powered-By`.
- Tout texte venant des données est échappé avant affichage.
- Les polices viennent de Google Fonts : l'adresse IP des visiteurs est donc envoyée à Google.

## Époques

Chaque film de `data/films.json` a un champ `epoque` : 1 = 1935 à 1950, 2 = 1951 à 1960, 3 = 1961 à 1970, et ainsi de suite par décennie (9 = 2021 à 2030). Le champ `type` indique la catégorie : `animation`, `pixar`, `live-action` ou `suite-dvd`.

Les jeux 2, 3 et 4 tirent une époque à chaque question et ne proposent que des films de cette époque. L'époque est tirée selon son nombre de films : chaque film a la même chance d'apparaître, que son époque soit petite ou grande. Si un film est ajouté sans `epoque`, elle est calculée automatiquement à partir de l'année.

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
├── css/style.css       Style commun à toutes les pages
├── js/
│   ├── theme.js        Applique le thème jour/nuit avant l'affichage (chargé dans <head>)
│   ├── common.js       Chargement des données, profil/thème, tirages, statistiques, rendu partagé
│   ├── resultat.js     Écran de résultat partagé (note, anneau, récap, sauvegarde)
│   ├── index.js        Accueil
│   ├── jeu1.js         Jeu 1
│   ├── regle-annees.js Réglette des années du jeu 1 (glisser, élan, clavier)
│   ├── duel.js         Jeux 2 et 3 (duels)
│   ├── jeu4.js         Jeu 4
│   ├── historique.js   Historique
│   └── profil.js       Page Profil
├── api/
│   ├── commun.php      Joueur (cookie), lecture/écriture atomique, contrôles, validation
│   ├── entetes.php     En-têtes de sécurité
│   ├── scores.php      GET : parties du joueur, POST : ajouter une partie
│   ├── profil.php      GET : profil, POST : modifier prénom, nom ou thème
│   └── donnees.php     GET : export complet, POST : importer ou réinitialiser
├── data/films.json     Liste des films (nomDuFilm, AnneeDeSortie, epoque, type)
├── stockage/           Fichiers des joueurs (ignoré par git, jamais servi)
├── routeur.php         Routeur du serveur de dev (liste blanche des fichiers servis)
├── .htaccess           Règles Apache pour la production
└── .user.ini           Réglages PHP pour PHP-FPM
```

## Page Profil

- **Prénom et nom** : facultatifs, 40 caractères au plus.
- **Thème** : nuit (par défaut) ou jour. Le choix est enregistré dans le profil et appliqué à toutes les pages.
- **Exporter** : télécharge un fichier `disney-quiz-AAAA-MM-JJ.json` (date locale) avec le profil et toutes les parties.
- **Importer** : recharge un tel fichier (8 Mo au plus). Il remplace le profil et les parties actuels, tout ou rien ; les parties invalides ou en double sont ignorées. Une barre de 0 à 100 % suit l'import, puis un message dit s'il a réussi.
- **Réinitialiser** : efface les parties seules, ou tout (le fichier du joueur est supprimé). Une confirmation est demandée.

## Règles du jeu 1

- 20 films sont tirés au hasard dans `films.json`, dans un ordre aléatoire.
- Tu choisis l'année en faisant glisser une réglette (souris, doigt, molette horizontale, flèches du clavier ou boutons ‹ ›), qui part de 2000, puis tu valides. Si la réglette bouge encore, c'est l'année où elle s'arrête qui compte. Année exacte : 1 point, sinon 0.
- En cas d'erreur, la réglette glisse jusqu'à la bonne année.
- Note finale sur 20, enregistrée avec `jeu: 1`.

## Règles des jeux 2 et 3

- 20 duels de deux films de la même époque, avec deux années de sortie différentes. Un film n'apparaît qu'une fois par partie.
- Jeu 2 : clique sur le film le plus **récent**. Jeu 3 : sur le plus **ancien**. 1 point si c'est le bon, sinon 0. Les deux années sont révélées après chaque réponse.
- Le code est partagé dans `js/duel.js` (réglé par `data-jeu` et `data-sens` dans la page).

## Règles du jeu 4

- Une année s'affiche avec trois films de la même époque. Les trois films ont toujours trois années de sortie différentes : un seul est sorti cette année-là.
- Une époque doit donc contenir au moins trois années différentes pour être proposée.
- 20 questions par partie, avec une année différente à chaque question. Note sur 20 enregistrée avec `jeu: 4`.

## Ajouter des films

Ajoute un objet dans `data/films.json` :

```json
{ "nomDuFilm": "Titre du film", "AnneeDeSortie": 2001, "type": "animation" }
```

Évite de renommer un film déjà présent : les parties enregistrées gardent l'ancien titre, et les statistiques le compteraient comme un autre film.
