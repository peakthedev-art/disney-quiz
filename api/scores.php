<?php
declare(strict_types=1);

/**
 * API des scores du joueur.
 *   GET  api/scores.php : renvoie la liste de ses parties
 *   POST api/scores.php : ajoute une partie (corps JSON) et renvoie l'entrée créée
 */

require __DIR__ . '/commun.php';

$methode = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($methode === 'GET') {
    repondre(200, lireDonnees()['scores']);
}

if ($methode === 'POST') {
    $partie = nettoyerPartie(lireCorps());
    if ($partie === null) {
        repondre(400, ['erreur' => 'Données de partie invalides.']);
    }

    modifierDonnees(function (array $donnees) use ($partie) {
        $donnees['scores'] = limiterParties([...$donnees['scores'], $partie]);
        return $donnees;
    });

    repondre(201, $partie);
}

header('Allow: GET, POST');
repondre(405, ['erreur' => 'Méthode non autorisée.']);
