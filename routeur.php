<?php
declare(strict_types=1);

/**
 * Routeur du serveur de développement PHP (npm run dev) :
 *   php -S localhost:8000 routeur.php
 *
 * Ne sert QUE les fichiers du site : pages HTML, css/, js/, data/films.json,
 * data/config.json, favicon.svg et les trois API. Tout le reste (.git, stockage/,
 * README, package.json, api/commun.php…) répond 404.
 * À garder identique à la liste blanche de .htaccess (production Apache).
 */

require __DIR__ . '/api/entetes.php';

$chemin = rawurldecode((string) parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH));
if ($chemin === '/' || $chemin === '') {
    $chemin = '/index.html';
}

const API = ['/api/scores.php', '/api/profil.php', '/api/donnees.php'];
const TYPES = [
    'html' => 'text/html; charset=utf-8',
    'css' => 'text/css; charset=utf-8',
    'js' => 'text/javascript; charset=utf-8',
    'json' => 'application/json; charset=utf-8',
    'svg' => 'image/svg+xml',
];

if (in_array($chemin, API, true)) {
    require __DIR__ . $chemin;
    return;
}

$autorise = preg_match('#^/[a-z0-9-]+\.html$#', $chemin)
    || preg_match('#^/(css|js)/[a-z0-9-]+\.(css|js)$#', $chemin)
    || in_array($chemin, ['/data/films.json', '/data/config.json', '/favicon.svg'], true);

$fichier = __DIR__ . $chemin;
envoyerEntetesSecurite();

if (!$autorise || !is_file($fichier)) {
    http_response_code(404);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Page introuvable.';
    return;
}

$extension = strtolower(pathinfo($fichier, PATHINFO_EXTENSION));
header('Content-Type: ' . (TYPES[$extension] ?? 'application/octet-stream'));
// no-cache : le navigateur garde le fichier mais revalide ; 304 s'il n'a pas changé
$modifie = (int) filemtime($fichier);
header('Cache-Control: no-cache');
header('Last-Modified: ' . gmdate('D, d M Y H:i:s', $modifie) . ' GMT');
$depuis = strtotime((string) ($_SERVER['HTTP_IF_MODIFIED_SINCE'] ?? ''));
if ($depuis !== false && $depuis >= $modifie) {
    http_response_code(304);
    return;
}
header('Content-Length: ' . filesize($fichier));
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'HEAD') {
    readfile($fichier);
}
