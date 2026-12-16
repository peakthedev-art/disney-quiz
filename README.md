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
- Le thème est aussi recopié dans un petit cookie `dq_theme` (lisible par JavaScript, sans donnée personnelle) : `js/theme.js` l'applique avant l'affichage, sans requête au serveur.
- **Garde-fous contre le remplissage du disque** : 20 nouveaux joueurs au plus par adresse IP et par heure, 30 imports par heure (429 au-delà) ; écriture refusée s'il reste moins de 200 Mo libres (507) ; de temps en temps, l'API supprime les joueurs inactifs depuis 400 jours (la durée du cookie) et les vieilles copies `.corrompu`. Les écritures passent par un seul verrou global (`stockage/.verrou`), pas de fichier `.lock` par joueur.

## Réglages partagés

`data/config.json` contient les réglages utilisés à la fois par l'API PHP et par le JavaScript : nom de l'application et version des exports, nombre de questions par partie (20), nombre maximal de parties gardées (1 000) et taille maximale d'un import (8 Mo). Si tu montes `tailleMaxImport`, monte aussi `post_max_size` (voir `.user.ini`, `.htaccess` et le script `dev` de `package.json`).

## Mise en production

1. **HTTPS obligatoire** (le cookie est alors marqué `Secure`).
2. **Noms d'hôte autorisés** (facultatif) : la variable `DQ_HOTES` (par exemple `quiz.exemple.fr,www.quiz.exemple.fr`) fait refuser par l'API toute requête adressée à un autre nom (421).
3. **Dossier des données hors de la racine web** : définis la variable d'environnement `DQ_STOCKAGE` (par exemple `/var/lib/disney-quiz`). Sinon, `stockage/` est utilisé ; il est protégé par `.htaccess`, mais un dossier hors racine est plus sûr. PHP doit pouvoir y écrire.
4. **Apache** : `.htaccess` est fourni. Il force le HTTPS, ne sert que les fichiers du site (pages, `css/`, `js/`, `data/films.json`, `data/config.json`, `favicon.svg`, les trois API), envoie les en-têtes de sécurité et règle PHP (module Apache). Il faut `mod_rewrite` et `mod_headers`, et `AllowOverride All`.
5. **PHP-FPM / CGI** : `.user.ini` désactive l'affichage des erreurs et monte `post_max_size` à 8 Mo. Dans `php.ini`, mets aussi `expose_php = Off`.
6. **Nginx** : `.htaccess` n'est pas lu. Équivalent minimal :

   ```nginx
   location = /                          { try_files /index.html =404; }
   location ~ ^/[a-z0-9-]+\.html$        { }
   location ~ ^/(css|js)/[a-z0-9-]+\.(css|js)$ { }
   location ~ ^/data/(films|config)\.json$ { }
   location = /favicon.svg               { }
   location ~ ^/api/(scores|profil|donnees)\.php$ { include fastcgi_params; fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name; fastcgi_pass php; }
   location / { return 404; }
   client_max_body_size 8m;
   ```

   Ajoute les mêmes en-têtes de sécurité que dans `.htaccess` (`add_header … always`).
7. Fichiers à ne **pas** déployer : `.git/`, `.claude/`, `sauvegardes/`, `README.md`, `package.json`, `routeur.php`.

## Sécurité

- **Requêtes d'écriture** (POST) : corps `application/json` obligatoire (415 sinon), en-têtes `Origin` (schéma, hôte et port) et `Sec-Fetch-Site` vérifiés (403 si la requête vient d'un autre site), taille vérifiée avant lecture (413 au-delà de 8 Mo ou de `post_max_size`). Avec le cookie SameSite=Strict, un autre site ne peut ni lire ni modifier les données d'un joueur.
- **Écriture atomique** : le JSON est encodé et vérifié, écrit dans un fichier temporaire puis renommé, sous verrou. Une panne laisse l'ancien fichier intact.
- **Fichier illisible** : l'API répond une erreur (`code: "donnees-illisibles"`), en garde une copie `.corrompu` (lisible par le seul serveur, droits 0600) et n'écrit jamais par-dessus. Les jeux ne démarrent pas ; la page Profil propose d'importer une sauvegarde (mode « Remplacer ») ou de tout effacer, ce qui supprime aussi la copie.
- **Validation des parties** : exactement 20 questions, une ligne de détail par question, score égal au nombre de réponses justes. Pour une partie jouée, chaque question est vérifiée dans `films.json` : bon film et bonne année, deux films différents de la même époque pour les duels, texte « A ou B » ou « Année N » attendu, aucun film ni année réutilisé. À l'import, les dates doivent être entre 2024 et aujourd'hui.
- **Noms** : les caractères de contrôle et invisibles (`\p{Cc}`, `\p{Cf}`) sont retirés, puis 40 caractères au plus (même limite que le champ du formulaire).
- **En-têtes** : Content-Security-Policy (scripts et styles du site uniquement, sans `'unsafe-inline'` : le JavaScript ne génère jamais d'attribut `style="…"` et passe par `element.style`), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, pas de `X-Powered-By`.
- Tout texte venant des données est échappé avant affichage.
- Les polices viennent de Google Fonts : l'adresse IP des visiteurs est donc envoyée à Google. Pour le RGPD, mieux vaut héberger les polices avec le site (fichiers `.woff2` dans `css/`), puis retirer `fonts.googleapis.com` et `fonts.gstatic.com` de la CSP.
- **Règles à garder synchronisées** : la liste blanche des fichiers servis est dans `routeur.php` et `.htaccess` ; la CSP dans `api/entetes.php` et `.htaccess` ; la taille des requêtes dans `data/config.json`, `.user.ini`, `.htaccess` et `package.json`. Chaque fichier le rappelle en commentaire.

## Époques

Chaque film de `data/films.json` a un champ `epoque` : 1 = 1935 à 1950, 2 = 1951 à 1960, 3 = 1961 à 1970, et ainsi de suite par décennie (9 = 2021 à 2030). Le champ `type` indique la catégorie : `animation`, `pixar`, `live-action` ou `suite-dvd`. Il est informatif : aucun jeu ne s'en sert pour l'instant.

Les jeux 2, 3 et 4 tirent une époque à chaque question et ne proposent que des films de cette époque. L'époque est tirée selon la racine carrée de son nombre de films : les grandes époques sortent plus souvent, sans écraser les petites. Si un film est ajouté sans `epoque`, elle est calculée à partir de l'année (un avertissement s'affiche dans la console si le champ ne correspond pas à l'année).

## Structure

```
disney-quiz/
├── index.html          Accueil : ticket de la meilleure note, chiffres, histogramme, liste des jeux
├── jeu1.html           Jeu 1 : devine l'année de sortie
├── duel.html           Jeux 2 et 3 (duel.html?jeu=2 : le plus récent, ?jeu=3 : le plus ancien)
├── jeu4.html           Jeu 4 : trouve le film sorti une année donnée
├── historique.html     Toutes les parties, détail des réponses, films les plus ratés
├── profil.html         Profil (prénom, nom), thème jour/nuit, export/import/réinitialisation
├── css/style.css       Style commun à toutes les pages
├── js/
│   ├── theme.js        Applique le thème jour/nuit avant l'affichage (chargé dans <head>)
│   ├── entete.js       Menu du site, commun à toutes les pages
│   ├── common.js       Chargement des données, profil/thème, tirages, statistiques, rendu partagé
│   ├── partie.js       Déroulé d'une partie commun aux jeux, cartes de film des jeux 2 à 4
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
├── data/config.json    Réglages communs à l'API et au JavaScript
├── favicon.svg         Icône du site
├── stockage/           Fichiers des joueurs (ignoré par git, jamais servi)
├── routeur.php         Routeur du serveur de dev (liste blanche des fichiers servis)
├── .htaccess           Règles Apache pour la production
└── .user.ini           Réglages PHP pour PHP-FPM
```

## Page Profil

- **Prénom et nom** : facultatifs, 40 caractères au plus.
- **Thème** : nuit (par défaut) ou jour. Le choix est enregistré dans le profil et appliqué à toutes les pages.
- **Exporter** : télécharge un fichier `disney-quiz-AAAA-MM-JJ.json` (date locale) avec le profil et toutes les parties.
- **Importer** : recharge un tel fichier (8 Mo au plus), tout ou rien ; les parties invalides ou en double sont ignorées.
  - « Ajouter à mes parties » (par défaut) : les parties du fichier rejoignent les tiennes (une partie déjà présente, même identifiant, n'est pas doublée) ; ton profil est gardé.
  - « Remplacer mes parties » : profil et parties viennent du fichier ; un prénom ou un nom vide dans le fichier ne fait pas disparaître le tien. C'est aussi la façon de repartir d'une sauvegarde si tes données sont illisibles.
  - La barre suit l'envoi réel du fichier, puis un message résume l'import (parties ajoutées, déjà présentes, ignorées, hors limite).
- **Réinitialiser** : efface les parties seules, ou tout (le fichier du joueur est supprimé). Une confirmation est demandée.

## Règles du jeu 1

- 20 films sont tirés au hasard dans `films.json`, dans un ordre aléatoire.
- Tu choisis l'année en faisant glisser une réglette (souris, doigt, molette horizontale, flèches du clavier ou boutons ‹ ›), qui part de 2000, puis tu valides. Si la réglette bouge encore, c'est l'année où elle s'arrête qui compte. Année exacte : 1 point, sinon 0.
- En cas d'erreur, la réglette glisse jusqu'à la bonne année.
- Note finale sur 20, enregistrée avec `jeu: 1`.

## Règles des jeux 2 et 3

- 20 duels de deux films de la même époque, avec deux années de sortie différentes. Un film n'apparaît qu'une fois par partie.
- Jeu 2 : clique sur le film le plus **récent**. Jeu 3 : sur le plus **ancien**. 1 point si c'est le bon, sinon 0. Les deux années sont révélées après chaque réponse.
- Une seule page, `duel.html`, sert aux deux jeux : `?jeu=2` ou `?jeu=3` choisit le sens (code dans `js/duel.js`).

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
