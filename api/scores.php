<?php
declare(strict_types=1);

/**
 * API des scores.
 *   GET  api/scores.php : renvoie la liste des parties (data/scores.json)
 *   POST api/scores.php : ajoute une partie (corps JSON) et renvoie l'entrée créée
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

const FICHIER_SCORES = __DIR__ . '/../data/scores.json';

function repondre(int $code, $donnees): void
{
    http_response_code($code);
    echo json_encode($donnees, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function lireScores($poignee): array
{
    rewind($poignee);
    $contenu = stream_get_contents($poignee);
    if ($contenu === false || trim($contenu) === '') {
        return [];
    }
    $donnees = json_decode($contenu, true);
    return is_array($donnees) ? $donnees : [];
}

/** Valide et nettoie une partie envoyée par le navigateur. Renvoie null si invalide. */
function nettoyerPartie($entree): ?array
{
    if (!is_array($entree)) {
        return null;
    }

    $jeu = $entree['jeu'] ?? null;
    $score = $entree['score'] ?? null;
    $total = $entree['total'] ?? null;

    if (!is_int($jeu) || $jeu < 1 || $jeu > 3) return null;
    if (!is_int($total) || $total < 1 || $total > 50) return null;
    if (!is_int($score) || $score < 0 || $score > $total) return null;

    $details = [];
    $brut = isset($entree['details']) && is_array($entree['details']) ? $entree['details'] : [];
    foreach (array_slice($brut, 0, 50) as $d) {
        if (!is_array($d)) continue;
        $film = isset($d['film']) && is_string($d['film']) ? mb_substr($d['film'], 0, 120) : null;
        $bonne = $d['bonneReponse'] ?? null;
        $reponse = $d['reponse'] ?? null;
        if ($film === null || !is_int($bonne)) continue;
        $reponse = is_int($reponse) ? $reponse : null;
        $ligne = [
            'film' => $film,
            'reponse' => $reponse,
            'bonneReponse' => $bonne,
            'correct' => $reponse === $bonne,
        ];
        // Champs optionnels du jeu 2 : film choisi et film réellement le plus récent
        foreach (['choix', 'bonChoix'] as $cle) {
            if (isset($d[$cle]) && is_string($d[$cle])) {
                $ligne[$cle] = mb_substr($d[$cle], 0, 120);
            }
        }
        $details[] = $ligne;
    }

    return [
        'id' => bin2hex(random_bytes(6)),
        'jeu' => $jeu,
        'date' => date('c'),
        'score' => $score,
        'total' => $total,
        'details' => $details,
    ];
}

$methode = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($methode === 'GET') {
    $poignee = @fopen(FICHIER_SCORES, 'c+');
    if ($poignee === false) {
        repondre(500, ['erreur' => 'Impossible d\'ouvrir data/scores.json (droits d\'écriture ?)']);
    }
    flock($poignee, LOCK_SH);
    $scores = lireScores($poignee);
    flock($poignee, LOCK_UN);
    fclose($poignee);
    repondre(200, $scores);
}

if ($methode === 'POST') {
    $corps = json_decode((string) file_get_contents('php://input'), true);
    $partie = nettoyerPartie($corps);
    if ($partie === null) {
        repondre(400, ['erreur' => 'Données de partie invalides.']);
    }

    $poignee = @fopen(FICHIER_SCORES, 'c+');
    if ($poignee === false) {
        repondre(500, ['erreur' => 'Impossible d\'ouvrir data/scores.json (droits d\'écriture ?)']);
    }

    flock($poignee, LOCK_EX);
    $scores = lireScores($poignee);
    $scores[] = $partie;
    ftruncate($poignee, 0);
    rewind($poignee);
    fwrite($poignee, json_encode($scores, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    fflush($poignee);
    flock($poignee, LOCK_UN);
    fclose($poignee);

    repondre(201, $partie);
}

repondre(405, ['erreur' => 'Méthode non autorisée.']);
