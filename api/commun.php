<?php
declare(strict_types=1);

/**
 * Fonctions partagées par les API (scores, profil, données).
 *
 * Chaque joueur a son propre fichier JSON { profil, scores }, retrouvé grâce à
 * un identifiant aléatoire gardé dans un cookie (HttpOnly, SameSite=Strict).
 * Les fichiers sont rangés dans stockage/joueurs/ (ou dans le dossier donné par
 * la variable d'environnement DQ_STOCKAGE, à placer hors de la racine web en production).
 *
 * Ce fichier ne doit pas être appelé directement : routeur.php et .htaccess le bloquent.
 */

// Jamais d'erreur PHP mélangée au JSON (elle révélerait aussi des chemins du serveur).
// Les avertissements émis AVANT ce script (post_max_size dépassé…) dépendent de php.ini :
// voir .user.ini, .htaccess et la commande « npm run dev » dans package.json.
ini_set('display_errors', '0');
ini_set('log_errors', '1');

require_once __DIR__ . '/entetes.php';

envoyerEntetesSecurite();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

const COOKIE_JOUEUR = 'dq_joueur';
const COOKIE_THEME = 'dq_theme';        // lu par js/theme.js pour afficher le bon thème sans attendre
const DUREE_COOKIE = 400 * 24 * 3600;   // durée maximale acceptée par les navigateurs
const DATE_MIN_PARTIE = '2024-01-01';   // une partie importée plus ancienne est refusée
const THEMES = ['nuit', 'jour'];
const PROFIL_PAR_DEFAUT = ['prenom' => '', 'nom' => '', 'theme' => 'nuit'];
const LONGUEUR_MAX_NOM = 40;            // aussi maxlength="40" dans profil.html

// Limites contre le remplissage du disque (par adresse IP, sur une heure glissante)
const FENETRE_DEBIT = 3600;
const MAX_NOUVEAUX_JOUEURS = 20;        // fichiers de joueur créés
const MAX_IMPORTS = 30;
const ESPACE_LIBRE_MIN = 200 * 1024 * 1024; // en dessous, plus aucune écriture
const INACTIVITE_MAX = DUREE_COOKIE;    // un fichier non modifié depuis plus longtemps est supprimé

function repondre(int $code, $donnees): never
{
    http_response_code($code);
    echo json_encode($donnees, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/** Réglages partagés avec le JavaScript (data/config.json). */
function config(string $cle)
{
    static $config = null;
    if ($config === null) {
        $config = json_decode((string) @file_get_contents(__DIR__ . '/../data/config.json'), true);
        if (!is_array($config)) {
            error_log('disney-quiz : data/config.json illisible');
            repondre(500, ['erreur' => 'Configuration du site illisible.']);
        }
    }
    return $config[$cle];
}

/* ---------- Contrôle des requêtes ---------- */

/** Valeur d'une option php.ini de taille (« 8M », « 2G »…) en octets ; 0 = illimité. */
function octets(string $valeur): int
{
    $valeur = trim($valeur);
    if ($valeur === '') return 0;
    $nombre = (int) $valeur;
    return match (strtolower(substr($valeur, -1))) {
        'g' => $nombre * 1024 ** 3,
        'm' => $nombre * 1024 ** 2,
        'k' => $nombre * 1024,
        default => $nombre,
    };
}

/** Taille maximale d'un corps de requête, en tenant compte de post_max_size. */
function limiteCorps(): int
{
    $limitePhp = octets((string) ini_get('post_max_size'));
    $limite = (int) config('tailleMaxImport');
    return $limitePhp > 0 ? min($limite, $limitePhp) : $limite;
}

function enMo(int $octets): string
{
    return str_replace('.', ',', (string) round($octets / 1024 / 1024, 1)) . ' Mo';
}

function estHttps(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
}

/** Hôte en minuscules, sans le port par défaut du schéma. */
function hoteNormalise(string $hote, string $schema): string
{
    $hote = strtolower($hote);
    $defaut = $schema === 'https' ? ':443' : ':80';
    return str_ends_with($hote, $defaut) ? substr($hote, 0, -strlen($defaut)) : $hote;
}

/**
 * Si DQ_HOTES est défini (ex. « quiz.exemple.fr,www.quiz.exemple.fr »), toute requête
 * adressée à un autre nom d'hôte est refusée (protection contre le DNS rebinding).
 */
function verifierHote(): void
{
    $autorises = array_filter(array_map('trim', explode(',', strtolower((string) getenv('DQ_HOTES')))));
    if (!$autorises) return;
    $hote = preg_replace('/:\d+$/', '', strtolower((string) ($_SERVER['HTTP_HOST'] ?? '')));
    if (!in_array($hote, $autorises, true)) {
        repondre(421, ['erreur' => 'Hôte non autorisé.']);
    }
}

/**
 * Les requêtes qui modifient des données doivent venir du site lui-même :
 * - corps JSON obligatoire (un autre site ne peut pas l'envoyer sans autorisation CORS) ;
 * - Origin identique au site (schéma, hôte et port) et Sec-Fetch-Site cohérent ;
 * - taille vérifiée AVANT de lire le corps.
 */
function verifierEcriture(): void
{
    $longueur = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($longueur > limiteCorps()) {
        repondre(413, ['erreur' => 'Les données envoyées sont trop volumineuses (' . enMo($longueur)
            . ', maximum ' . enMo(limiteCorps()) . ').']);
    }

    $type = strtolower(trim(explode(';', (string) ($_SERVER['CONTENT_TYPE'] ?? ''))[0]));
    if ($type !== 'application/json') {
        repondre(415, ['erreur' => 'Les données doivent être envoyées en JSON.']);
    }

    $site = $_SERVER['HTTP_SEC_FETCH_SITE'] ?? null;
    if ($site !== null && !in_array($site, ['same-origin', 'none'], true)) {
        repondre(403, ['erreur' => 'Requête refusée : elle ne vient pas de ce site.']);
    }

    $origine = $_SERVER['HTTP_ORIGIN'] ?? null;
    if ($origine !== null) {
        $schema = estHttps() ? 'https' : 'http';
        $attendue = $schema . '://' . hoteNormalise((string) ($_SERVER['HTTP_HOST'] ?? ''), $schema);
        $morceaux = parse_url($origine);
        $recue = null;
        if (isset($morceaux['scheme'], $morceaux['host'])) {
            $schemaRecu = strtolower($morceaux['scheme']);
            $hoteRecu = $morceaux['host'] . (isset($morceaux['port']) ? ':' . $morceaux['port'] : '');
            $recue = $schemaRecu . '://' . hoteNormalise($hoteRecu, $schemaRecu);
        }
        if ($recue !== $attendue) {
            repondre(403, ['erreur' => 'Requête refusée : elle ne vient pas de ce site.']);
        }
    }
}

/** Corps JSON de la requête, ou null s'il est absent ou invalide. */
function lireCorps()
{
    verifierEcriture();
    $max = limiteCorps();
    $brut = file_get_contents('php://input', false, null, 0, $max + 1);
    if ($brut === false || strlen($brut) > $max) {
        repondre(413, ['erreur' => 'Les données envoyées sont trop volumineuses.']);
    }
    return json_decode($brut, true);
}

verifierHote();

/* ---------- Identité du joueur (cookies) ---------- */

function optionsCookie(bool $httpOnly): array
{
    return [
        'expires' => time() + DUREE_COOKIE,
        'path' => '/',
        'secure' => estHttps(),
        'httponly' => $httpOnly,
        'samesite' => 'Strict',
    ];
}

/**
 * Identifiant du joueur : lu dans le cookie, ou créé au premier passage.
 * Le cookie est prolongé à chaque visite.
 */
function idJoueur(): string
{
    static $id = null;
    if ($id !== null) return $id;

    $cookie = $_COOKIE[COOKIE_JOUEUR] ?? '';
    $id = is_string($cookie) && preg_match('/^[a-f0-9]{32}$/', $cookie) ? $cookie : bin2hex(random_bytes(16));
    setcookie(COOKIE_JOUEUR, $id, optionsCookie(true));
    return $id;
}

/** Thème du joueur, lisible par js/theme.js avant l'affichage de la page. */
function envoyerTheme(array $profil): void
{
    setcookie(COOKIE_THEME, $profil['theme'], optionsCookie(false));
}

/* ---------- Stockage ---------- */

function dossierStockage(): string
{
    return rtrim(getenv('DQ_STOCKAGE') ?: __DIR__ . '/../stockage', '/');
}

function dossierJoueurs(): string
{
    return dossierStockage() . '/joueurs';
}

/** Le nom du fichier est une empreinte de l'identifiant, jamais l'identifiant lui-même. */
function fichierJoueur(): string
{
    return dossierJoueurs() . '/' . hash('sha256', idJoueur()) . '.json';
}

function creerDossier(string $dossier): void
{
    if (!is_dir($dossier) && !@mkdir($dossier, 0700, true) && !is_dir($dossier)) {
        error_log('disney-quiz : impossible de créer ' . $dossier);
        repondre(500, ['erreur' => 'Le stockage des données est indisponible.']);
    }
}

/**
 * Exécute $action sous un verrou exclusif unique pour tout le stockage.
 * Un seul verrou (pas un fichier .lock par joueur) : rien ne s'accumule sur le disque,
 * et une suppression ne peut pas croiser une écriture. Les écritures sont très courtes.
 */
function sousVerrou(callable $action)
{
    creerDossier(dossierJoueurs());
    $verrou = @fopen(dossierStockage() . '/.verrou', 'c');
    if ($verrou === false || !flock($verrou, LOCK_EX)) {
        repondre(500, ['erreur' => 'Le stockage des données est indisponible.']);
    }
    try {
        return $action();
    } finally {
        flock($verrou, LOCK_UN);
        fclose($verrou);
    }
}

/**
 * Limite par adresse IP sur une heure glissante ($type : « nouveaux » ou « imports »).
 * À appeler sous verrou. Répond 429 si la limite est atteinte.
 */
function compterDebit(string $type, int $maximum): void
{
    $dossier = dossierStockage() . '/debit';
    creerDossier($dossier);
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? 'inconnue');
    $fichier = $dossier . '/' . hash('sha256', $ip . '|' . $type) . '.json';

    $maintenant = time();
    $instants = json_decode((string) @file_get_contents($fichier), true);
    $instants = array_values(array_filter(
        is_array($instants) ? $instants : [],
        fn ($t) => is_int($t) && $t > $maintenant - FENETRE_DEBIT
    ));
    if (count($instants) >= $maximum) {
        repondre(429, ['erreur' => 'Trop de demandes depuis ta connexion. Réessaie dans une heure.']);
    }
    $instants[] = $maintenant;
    @file_put_contents($fichier, json_encode($instants));
    @chmod($fichier, 0600);
}

/** Refuse d'écrire quand le disque est presque plein. */
function verifierEspaceLibre(): void
{
    $libre = @disk_free_space(dossierStockage());
    if ($libre !== false && $libre < ESPACE_LIBRE_MIN) {
        error_log('disney-quiz : espace disque insuffisant');
        repondre(507, ['erreur' => 'Le serveur manque de place : tes données n\'ont pas pu être enregistrées.']);
    }
}

/**
 * Ménage occasionnel (une écriture sur 200) : fichiers de joueurs inactifs depuis plus
 * de 400 jours (le cookie a expiré), compteurs de débit périmés, copies corrompues anciennes.
 */
function menageOccasionnel(): void
{
    if (random_int(1, 200) !== 1) return;
    $maintenant = time();
    foreach (glob(dossierJoueurs() . '/*.json*') ?: [] as $fichier) {
        $age = $maintenant - (int) @filemtime($fichier);
        $limite = str_ends_with($fichier, '.corrompu') ? 30 * 86400 : INACTIVITE_MAX;
        if ($age > $limite) @unlink($fichier);
    }
    foreach (glob(dossierStockage() . '/debit/*.json') ?: [] as $fichier) {
        if ($maintenant - (int) @filemtime($fichier) > FENETRE_DEBIT) @unlink($fichier);
    }
}

function donneesParDefaut(): array
{
    return ['profil' => PROFIL_PAR_DEFAUT, 'scores' => []];
}

/**
 * Données du joueur. Si le fichier est illisible, on le met de côté (copie .corrompu)
 * et on répond une erreur avec le code « donnees-illisibles » : on n'écrit jamais
 * par-dessus des données qu'on n'a pas pu lire. Avec $tolerant, renvoie null à la place.
 */
function lireDonnees(bool $tolerant = false): ?array
{
    $fichier = fichierJoueur();
    if (!is_file($fichier)) {
        envoyerTheme(PROFIL_PAR_DEFAUT);
        return donneesParDefaut();
    }

    $contenu = @file_get_contents($fichier);
    $donnees = $contenu === false ? null : json_decode($contenu, true);

    if (!is_array($donnees) || !isset($donnees['scores']) || !is_array($donnees['scores'])) {
        $copie = $fichier . '.corrompu';
        if (!is_file($copie) && @copy($fichier, $copie)) @chmod($copie, 0600);
        if ($tolerant) return null;
        error_log('disney-quiz : fichier joueur illisible, copie dans ' . $copie);
        repondre(500, [
            'erreur' => 'Tes données sont illisibles sur le serveur. Depuis la page Profil, importe une sauvegarde '
                . 'ou repars de zéro avec « Tout effacer ».',
            'code' => 'donnees-illisibles',
        ]);
    }

    $resultat = [
        'profil' => nettoyerProfil($donnees['profil'] ?? []),
        'scores' => array_values(array_filter($donnees['scores'], 'is_array')),
    ];
    envoyerTheme($resultat['profil']);
    return $resultat;
}

/**
 * Modifie les données du joueur sous verrou. $modifier reçoit les données actuelles
 * (ou null si $tolerant et que le fichier est illisible) et renvoie les nouvelles.
 * L'écriture est atomique : JSON encodé et vérifié, écrit dans un fichier temporaire,
 * puis renommé. Une panne en cours d'écriture laisse l'ancien fichier intact.
 * Un nouveau fichier de joueur compte dans la limite de créations par IP.
 */
function modifierDonnees(callable $modifier, bool $tolerant = false): array
{
    return sousVerrou(function () use ($modifier, $tolerant) {
        verifierEspaceLibre();
        $fichier = fichierJoueur();
        if (!is_file($fichier)) {
            compterDebit('nouveaux', MAX_NOUVEAUX_JOUEURS);
        }

        $nouveau = $modifier(lireDonnees($tolerant));

        try {
            $json = json_encode($nouveau, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
            $dossier = dossierJoueurs();
            $temporaire = @tempnam($dossier, '.ecriture-');
            if ($temporaire === false || @file_put_contents($temporaire, $json) !== strlen($json)) {
                if ($temporaire !== false) @unlink($temporaire);
                throw new RuntimeException('écriture impossible dans ' . $dossier);
            }
            @chmod($temporaire, 0600);
            if (!@rename($temporaire, $fichier)) {
                @unlink($temporaire);
                throw new RuntimeException('renommage impossible vers ' . $fichier);
            }
        } catch (Throwable $e) {
            error_log('disney-quiz : ' . $e->getMessage());
            repondre(500, ['erreur' => 'Les données n\'ont pas pu être enregistrées. Rien n\'a été modifié.']);
        }

        envoyerTheme($nouveau['profil']);
        menageOccasionnel();
        return $nouveau;
    });
}

/** Efface toutes les données du joueur, copie corrompue comprise (sous le même verrou). */
function supprimerDonnees(): void
{
    sousVerrou(function () {
        $fichier = fichierJoueur();
        foreach ([$fichier, $fichier . '.corrompu'] as $f) {
            if (is_file($f) && !@unlink($f)) {
                repondre(500, ['erreur' => 'Les données n\'ont pas pu être effacées.']);
            }
        }
    });
    envoyerTheme(PROFIL_PAR_DEFAUT);
}

/* ---------- Profil ---------- */

/**
 * Texte d'une ligne : caractères de contrôle et de mise en forme invisibles retirés
 * (U+202E qui inverse le texte, U+200B invisible…), espaces regroupés.
 */
function texteNettoye($valeur): string
{
    if (!is_string($valeur) || !mb_check_encoding($valeur, 'UTF-8')) return '';
    $sansControle = preg_replace('/[\p{Cc}\p{Cf}]/u', '', $valeur) ?? '';
    return trim(preg_replace('/\s+/u', ' ', $sansControle) ?? '');
}

/** Profil complet et valide. Les champs absents ou invalides reprennent leur valeur par défaut. */
function nettoyerProfil($entree): array
{
    $entree = is_array($entree) ? $entree : [];
    return [
        'prenom' => mb_substr(texteNettoye($entree['prenom'] ?? ''), 0, LONGUEUR_MAX_NOM),
        'nom' => mb_substr(texteNettoye($entree['nom'] ?? ''), 0, LONGUEUR_MAX_NOM),
        'theme' => in_array($entree['theme'] ?? null, THEMES, true) ? $entree['theme'] : 'nuit',
    ];
}

/**
 * Champs de profil envoyés pour une mise à jour, ou null si la demande est invalide
 * (pas un objet, champ du mauvais type ou trop long, thème inconnu, aucun champ connu).
 */
function champsProfil($corps): ?array
{
    if (!is_array($corps) || array_is_list($corps)) return null;
    $champs = [];
    foreach (['prenom', 'nom'] as $cle) {
        if (!array_key_exists($cle, $corps)) continue;
        if (!is_string($corps[$cle]) || mb_strlen(texteNettoye($corps[$cle])) > LONGUEUR_MAX_NOM) return null;
        $champs[$cle] = $corps[$cle];
    }
    if (array_key_exists('theme', $corps)) {
        if (!in_array($corps['theme'], THEMES, true)) return null;
        $champs['theme'] = $corps['theme'];
    }
    return $champs ?: null;
}

/* ---------- Parties ---------- */

/** Films de data/films.json : [ nom => ['annee' => …, 'epoque' => …] ]. */
function filmsConnus(): array
{
    static $films = null;
    if ($films !== null) return $films;
    $liste = json_decode((string) @file_get_contents(__DIR__ . '/../data/films.json'), true);
    $films = [];
    foreach (is_array($liste) ? $liste : [] as $film) {
        if (isset($film['nomDuFilm'], $film['AnneeDeSortie']) && is_string($film['nomDuFilm']) && is_int($film['AnneeDeSortie'])) {
            $films[$film['nomDuFilm']] = ['annee' => $film['AnneeDeSortie'], 'epoque' => $film['epoque'] ?? null];
        }
    }
    return $films;
}

function estAnnee($v): bool
{
    return is_int($v) && $v >= 1900 && $v <= 2100;
}

/** « A ou B » → [A, B] si A et B sont deux films connus différents, sinon null. */
function filmsDuDuel(string $texte, array $films): ?array
{
    $position = -1;
    while (($position = mb_strpos($texte, ' ou ', $position + 1)) !== false) {
        $a = mb_substr($texte, 0, $position);
        $b = mb_substr($texte, $position + 4);
        if ($a !== $b && isset($films[$a], $films[$b])) return [$a, $b];
    }
    return null;
}

/**
 * Vérifie qu'une ligne de détail correspond à une vraie question du jeu.
 * $vus garde les films (ou années) déjà utilisés dans la partie : aucun ne revient.
 */
function questionValide(int $jeu, array $d, array $films, array &$vus): bool
{
    $annee = fn ($nom) => $films[$nom]['annee'] ?? null;
    $epoque = fn ($nom) => $films[$nom]['epoque'] ?? null;

    if ($jeu === 1) {
        if ($annee($d['film']) !== $d['bonneReponse'] || isset($vus[$d['film']])) return false;
        $vus[$d['film']] = true;
        return true;
    }

    [$choix, $bon] = [$d['choix'], $d['bonChoix']];
    if ($annee($choix) !== $d['reponse'] || $annee($bon) !== $d['bonneReponse'] || $epoque($choix) !== $epoque($bon)) {
        return false;
    }

    if ($jeu === 4) {
        // « Année N », N = année du bon film ; un autre film proposé a forcément une autre année
        $cle = 'annee-' . $d['bonneReponse'];
        if ($d['film'] !== 'Année ' . $d['bonneReponse'] || isset($vus[$cle])) return false;
        if ($choix !== $bon && $d['reponse'] === $d['bonneReponse']) return false;
        $vus[$cle] = true;
        return true;
    }

    // Jeux 2 et 3 : deux films différents, de la même époque, d'années différentes,
    // jamais revus dans la partie ; le bon film est le plus récent (jeu 2) ou le plus ancien (jeu 3).
    $duel = filmsDuDuel($d['film'], $films);
    if ($duel === null || !in_array($bon, $duel, true) || !in_array($choix, $duel, true)) return false;
    [$a, $b] = $duel;
    if ($annee($a) === $annee($b) || $epoque($a) !== $epoque($b) || isset($vus[$a]) || isset($vus[$b])) return false;
    $plusRecent = $annee($a) > $annee($b) ? $a : $b;
    $plusAncien = $plusRecent === $a ? $b : $a;
    if ($bon !== ($jeu === 2 ? $plusRecent : $plusAncien)) return false;
    $vus[$a] = $vus[$b] = true;
    return true;
}

/**
 * Valide et nettoie une partie. Renvoie null si elle est invalide ou incohérente :
 * - exactement nbQuestions lignes de détail (une par question) ;
 * - le score est le nombre de réponses justes ;
 * - jeux 2, 3 et 4 : film choisi et bon film obligatoires.
 * Partie jouée ($importee = false) : chaque question est comparée à films.json
 * (films réels, bonnes années, même époque, bon film attendu, pas de doublon).
 * Partie importée : on garde son identifiant et sa date (entre 2024 et aujourd'hui).
 * Les films ne sont pas comparés à la liste, qui a pu changer depuis l'export.
 */
function nettoyerPartie($entree, bool $importee = false): ?array
{
    if (!is_array($entree)) return null;

    $jeu = $entree['jeu'] ?? null;
    $score = $entree['score'] ?? null;
    $total = $entree['total'] ?? null;
    $brut = $entree['details'] ?? null;

    if (!is_int($jeu) || $jeu < 1 || $jeu > 4) return null;
    if ($total !== (int) config('nbQuestions') || !is_int($score)) return null;
    if (!is_array($brut) || !array_is_list($brut) || count($brut) !== $total) return null;

    $films = $importee ? null : filmsConnus();
    $vus = [];
    $details = [];
    foreach ($brut as $d) {
        if (!is_array($d)) return null;
        $film = $d['film'] ?? null;
        $bonne = $d['bonneReponse'] ?? null;
        $reponse = $d['reponse'] ?? null;
        if (!is_string($film) || $film === '' || mb_strlen($film) > 240) return null;
        if (!estAnnee($bonne) || !estAnnee($reponse)) return null;

        $ligne = ['film' => $film, 'reponse' => $reponse, 'bonneReponse' => $bonne, 'correct' => $reponse === $bonne];
        if ($jeu !== 1) {
            $choix = $d['choix'] ?? null;
            $bonChoix = $d['bonChoix'] ?? null;
            if (!is_string($choix) || !is_string($bonChoix) || mb_strlen($choix) > 120 || mb_strlen($bonChoix) > 120) return null;
            $ligne['choix'] = $choix;
            $ligne['bonChoix'] = $bonChoix;
        }
        if ($films !== null && !questionValide($jeu, $ligne, $films, $vus)) return null;
        $details[] = $ligne;
    }

    if ($score !== count(array_filter($details, fn ($l) => $l['correct']))) return null;

    $id = bin2hex(random_bytes(6));
    $date = date('c');
    if ($importee) {
        if (isset($entree['id']) && is_string($entree['id']) && preg_match('/^[a-f0-9]{6,32}$/', $entree['id'])) {
            $id = $entree['id'];
        }
        $horodatage = isset($entree['date']) && is_string($entree['date']) ? strtotime($entree['date']) : false;
        if ($horodatage === false || $horodatage < strtotime(DATE_MIN_PARTIE) || $horodatage > time() + 86400) {
            return null;
        }
        $date = date('c', $horodatage);
    }

    return [
        'id' => $id,
        'jeu' => $jeu,
        'date' => $date,
        'score' => $score,
        'total' => $total,
        'details' => $details,
    ];
}

/** Trie par date et garde les maxParties parties les plus récentes. */
function limiterParties(array $parties): array
{
    usort($parties, fn ($a, $b) => strtotime($a['date']) <=> strtotime($b['date']));
    $max = (int) config('maxParties');
    return count($parties) > $max ? array_slice($parties, -$max) : $parties;
}
