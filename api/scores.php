<?php
declare(strict_types=1);

/**
 * API des scores.
 *   GET  api/scores.php : renvoie la liste des parties (data/scores.json)
 *   POST api/scores.php : ajoute une partie (corps JSON) et renvoie l'entrée créée
 */

require __DIR__ . '/commun.php';

$methode = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($methode === 'GET') {
    repondre(200, lireJson(FICHIER_SCORES, []));
}

if ($methode === 'POST') {
    $partie = nettoyerPartie(lireCorps());
    if ($partie === null) {
        repondre(400, ['erreur' => 'Données de partie invalides.']);
    }

    modifierJson(FICHIER_SCORES, [], function (array $scores) use ($partie) {
        $scores[] = $partie;
        return $scores;
    });

    repondre(201, $partie);
}

repondre(405, ['erreur' => 'Méthode non autorisée.']);
