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
ini_set('display_errors', '0');
ini_set('log_errors', '1');

require_once __DIR__ . '/entetes.php';

envoyerEntetesSecurite();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

const NB_QUESTIONS = 20;              // questions par partie, dans tous les jeux
const MAX_PARTIES = 1000;             // parties gardées par joueur (les plus récentes)
const MAX_CORPS = 8 * 1024 * 1024;    // taille maximale d'une requête (import compris)
const DATE_MIN_PARTIE = '2024-01-01'; // une partie importée plus ancienne est refusée
const COOKIE_JOUEUR = 'dq_joueur';
const DUREE_COOKIE = 400 * 24 * 3600; // durée maximale acceptée par les navigateurs

const THEMES = ['nuit', 'jour'];
const PROFIL_PAR_DEFAUT = ['prenom' => '', 'nom' => '', 'theme' => 'nuit'];

function repondre(int $code, $donnees): never
{
    http_response_code($code);
    echo json_encode($donnees, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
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
    return $limitePhp > 0 ? min(MAX_CORPS, $limitePhp) : MAX_CORPS;
}

function enMo(int $octets): string
{
    return str_replace('.', ',', (string) round($octets / 1024 / 1024, 1)) . ' Mo';
}

/**
 * Les requêtes qui modifient des données doivent venir du site lui-même :
 * - corps JSON obligatoire (un autre site ne peut pas l'envoyer sans autorisation CORS) ;
 * - en-têtes Origin et Sec-Fetch-Site cohérents avec le site ;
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
        $morceaux = parse_url($origine);
        $hoteOrigine = isset($morceaux['host'])
            ? strtolower($morceaux['host'] . (isset($morceaux['port']) ? ':' . $morceaux['port'] : ''))
            : null;
        $hote = strtolower((string) ($_SERVER['HTTP_HOST'] ?? ''));
        // Le port par défaut peut figurer d'un côté et pas de l'autre
        $sansPortParDefaut = fn ($h) => preg_replace('/:(80|443)$/', '', (string) $h);
        if ($hoteOrigine === null || $sansPortParDefaut($hoteOrigine) !== $sansPortParDefaut($hote)) {
            repondre(403, ['erreur' => 'Requête refusée : elle ne vient pas de ce site.']);
        }
    }
}

/** Corps JSON de la requête, ou null s'il est absent ou invalide. */
function lireCorps()
{
    verifierEcriture();
    $brut = file_get_contents('php://input', false, null, 0, MAX_CORPS + 1);
    if ($brut === false || strlen($brut) > MAX_CORPS) {
        repondre(413, ['erreur' => 'Les données envoyées sont trop volumineuses.']);
    }
    return json_decode($brut, true);
}

/* ---------- Identité du joueur (cookie) ---------- */

function estHttps(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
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

    setcookie(COOKIE_JOUEUR, $id, [
        'expires' => time() + DUREE_COOKIE,
        'path' => '/',
        'secure' => estHttps(),
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
    return $id;
}

/* ---------- Fichier de données du joueur ---------- */

function dossierJoueurs(): string
{
    $racine = getenv('DQ_STOCKAGE') ?: __DIR__ . '/../stockage';
    return rtrim($racine, '/') . '/joueurs';
}

/** Le nom du fichier est une empreinte de l'identifiant, jamais l'identifiant lui-même. */
function fichierJoueur(): string
{
    return dossierJoueurs() . '/' . hash('sha256', idJoueur()) . '.json';
}

function donneesParDefaut(): array
{
    return ['profil' => PROFIL_PAR_DEFAUT, 'scores' => []];
}

/**
 * Données du joueur. Si le fichier est illisible, on le met de côté et on répond
 * une erreur : on n'écrit jamais par-dessus des données qu'on n'a pas pu lire.
 */
function lireDonnees(): array
{
    $fichier = fichierJoueur();
    if (!is_file($fichier)) {
        return donneesParDefaut();
    }

    $contenu = @file_get_contents($fichier);
    $donnees = $contenu === false ? null : json_decode($contenu, true);

    if (!is_array($donnees) || !isset($donnees['scores']) || !is_array($donnees['scores'])) {
        $copie = $fichier . '.corrompu';
        if (!is_file($copie)) @copy($fichier, $copie);
        error_log('disney-quiz : fichier joueur illisible, copie dans ' . $copie);
        repondre(500, ['erreur' => 'Tes données sont illisibles sur le serveur. Elles ont été mises de côté '
            . 'et rien n\'a été écrasé. Signale-le à l\'administrateur du site.']);
    }

    return [
        'profil' => nettoyerProfil($donnees['profil'] ?? []),
        'scores' => array_values(array_filter($donnees['scores'], 'is_array')),
    ];
}

/**
 * Modifie les données du joueur sous verrou exclusif.
 * L'écriture est atomique : le JSON est encodé et vérifié, écrit dans un fichier
 * temporaire, puis renommé. Une panne en cours d'écriture laisse l'ancien fichier intact.
 */
function modifierDonnees(callable $modifier, bool $remplacer = false): array
{
    $dossier = dossierJoueurs();
    if (!is_dir($dossier) && !@mkdir($dossier, 0700, true) && !is_dir($dossier)) {
        error_log('disney-quiz : impossible de créer ' . $dossier);
        repondre(500, ['erreur' => 'Le stockage des données est indisponible.']);
    }

    $fichier = fichierJoueur();
    $verrou = @fopen($fichier . '.lock', 'c');
    if ($verrou === false || !flock($verrou, LOCK_EX)) {
        repondre(500, ['erreur' => 'Le stockage des données est indisponible.']);
    }

    try {
        // $remplacer : les données actuelles ne sont pas lues (import), ce qui permet aussi
        // de repartir d'un fichier illisible, dont une copie a déjà été mise de côté.
        $nouveau = $modifier($remplacer ? donneesParDefaut() : lireDonnees());
        $json = json_encode($nouveau, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);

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
        return $nouveau;
    } catch (Throwable $e) {
        error_log('disney-quiz : ' . $e->getMessage());
        repondre(500, ['erreur' => 'Les données n\'ont pas pu être enregistrées. Rien n\'a été modifié.']);
    } finally {
        flock($verrou, LOCK_UN);
        fclose($verrou);
    }
}

/** Efface toutes les données du joueur. */
function supprimerDonnees(): void
{
    $fichier = fichierJoueur();
    if (is_file($fichier) && !@unlink($fichier)) {
        repondre(500, ['erreur' => 'Les données n\'ont pas pu être effacées.']);
    }
    @unlink($fichier . '.lock');
}

/* ---------- Profil ---------- */

function texteCourt($valeur, int $max): string
{
    if (!is_string($valeur)) return '';
    $propre = trim(preg_replace('/\s+/u', ' ', $valeur) ?? '');
    return mb_substr($propre, 0, $max);
}

/** Profil complet et valide. Les champs absents ou invalides reprennent leur valeur par défaut. */
function nettoyerProfil($entree): array
{
    $entree = is_array($entree) ? $entree : [];
    return [
        'prenom' => texteCourt($entree['prenom'] ?? '', 40),
        'nom' => texteCourt($entree['nom'] ?? '', 40),
        'theme' => in_array($entree['theme'] ?? null, THEMES, true) ? $entree['theme'] : 'nuit',
    ];
}

/**
 * Champs de profil envoyés pour une mise à jour, ou null si la demande est invalide
 * (pas un objet, champ du mauvais type, thème inconnu, aucun champ connu).
 */
function champsProfil($corps): ?array
{
    if (!is_array($corps) || array_is_list($corps)) return null;
    $champs = [];
    foreach (['prenom', 'nom'] as $cle) {
        if (!array_key_exists($cle, $corps)) continue;
        if (!is_string($corps[$cle]) || mb_strlen($corps[$cle]) > 200) return null;
        $champs[$cle] = $corps[$cle];
    }
    if (array_key_exists('theme', $corps)) {
        if (!in_array($corps['theme'], THEMES, true)) return null;
        $champs['theme'] = $corps['theme'];
    }
    return $champs ?: null;
}

/* ---------- Parties ---------- */

/** Année de sortie de chaque film de data/films.json : [ nom => année ]. */
function anneesDesFilms(): array
{
    static $annees = null;
    if ($annees !== null) return $annees;
    $films = json_decode((string) @file_get_contents(__DIR__ . '/../data/films.json'), true);
    $annees = [];
    foreach (is_array($films) ? $films : [] as $film) {
        if (isset($film['nomDuFilm'], $film['AnneeDeSortie']) && is_string($film['nomDuFilm']) && is_int($film['AnneeDeSortie'])) {
            $annees[$film['nomDuFilm']] = $film['AnneeDeSortie'];
        }
    }
    return $annees;
}

function estAnnee($v): bool
{
    return is_int($v) && $v >= 1900 && $v <= 2100;
}

/**
 * Valide et nettoie une partie. Renvoie null si elle est invalide ou incohérente :
 * - une ligne de détail par question (total = nombre de détails, 20 au plus) ;
 * - le score est le nombre de réponses justes ;
 * - jeux 2, 3 et 4 : film choisi et bon film obligatoires.
 * Partie jouée ($importee = false) : chaque film doit exister dans films.json, avec la bonne année.
 * Partie importée : on garde son identifiant et sa date (entre 2024 et aujourd'hui). Les films
 * ne sont pas comparés à la liste, qui a pu changer depuis l'export.
 */
function nettoyerPartie($entree, bool $importee = false): ?array
{
    if (!is_array($entree)) return null;

    $jeu = $entree['jeu'] ?? null;
    $score = $entree['score'] ?? null;
    $total = $entree['total'] ?? null;
    $brut = $entree['details'] ?? null;

    if (!is_int($jeu) || $jeu < 1 || $jeu > 4) return null;
    if (!is_int($total) || $total < 1 || $total > NB_QUESTIONS) return null;
    if (!is_int($score) || !is_array($brut) || !array_is_list($brut) || count($brut) !== $total) return null;

    $films = $importee ? null : anneesDesFilms();
    $details = [];
    foreach ($brut as $d) {
        if (!is_array($d)) return null;
        $film = $d['film'] ?? null;
        $bonne = $d['bonneReponse'] ?? null;
        $reponse = $d['reponse'] ?? null;
        if (!is_string($film) || $film === '' || mb_strlen($film) > 240) return null;
        if (!estAnnee($bonne) || ($reponse !== null && !estAnnee($reponse))) return null;

        $ligne = ['film' => $film, 'reponse' => $reponse, 'bonneReponse' => $bonne, 'correct' => $reponse === $bonne];

        if ($jeu === 1) {
            if ($reponse === null) return null;
            if ($films !== null && ($films[$film] ?? null) !== $bonne) return null;
        } else {
            $choix = $d['choix'] ?? null;
            $bonChoix = $d['bonChoix'] ?? null;
            if (!is_string($choix) || !is_string($bonChoix) || mb_strlen($choix) > 120 || mb_strlen($bonChoix) > 120) return null;
            if ($films !== null && (($films[$bonChoix] ?? null) !== $bonne || ($films[$choix] ?? null) !== $reponse)) return null;
            $ligne['choix'] = $choix;
            $ligne['bonChoix'] = $bonChoix;
        }
        $details[] = $ligne;
    }

    $justes = count(array_filter($details, fn ($l) => $l['correct']));
    if ($score !== $justes) return null;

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

/** Garde les MAX_PARTIES parties les plus récentes, dans l'ordre chronologique. */
function limiterParties(array $parties): array
{
    return count($parties) > MAX_PARTIES ? array_slice($parties, -MAX_PARTIES) : $parties;
}
