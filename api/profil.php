<?php
declare(strict_types=1);

/**
 * API du profil du joueur.
 *   GET  api/profil.php : renvoie le profil { prenom, nom, theme }
 *   POST api/profil.php : met à jour les champs envoyés et renvoie le profil complet
 *
 * Prénom et nom sont facultatifs (chaîne vide si non renseignés, 40 caractères au plus).
 * theme : "nuit" (par défaut) ou "jour".
 */

require __DIR__ . '/commun.php';

$methode = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($methode === 'GET') {
    repondre(200, lireDonnees()['profil']);
}

if ($methode === 'POST') {
    $champs = champsProfil(lireCorps());
    if ($champs === null) {
        repondre(400, ['erreur' => 'Profil invalide.']);
    }

    // On ne change que les champs envoyés : le thème peut être enregistré seul.
    $donnees = modifierDonnees(function (array $donnees) use ($champs) {
        $donnees['profil'] = nettoyerProfil(array_merge($donnees['profil'], $champs));
        return $donnees;
    });

    repondre(200, $donnees['profil']);
}

header('Allow: GET, POST');
repondre(405, ['erreur' => 'Méthode non autorisée.']);
