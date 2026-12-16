<?php
declare(strict_types=1);

/**
 * API du profil (data/profil.json).
 *   GET  api/profil.php : renvoie le profil { prenom, nom, theme }
 *   POST api/profil.php : met à jour les champs envoyés et renvoie le profil complet
 *
 * Prénom et nom sont facultatifs (chaîne vide si non renseignés).
 * theme : "nuit" (par défaut) ou "jour".
 */

require __DIR__ . '/commun.php';

$methode = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($methode === 'GET') {
    repondre(200, lireProfil());
}

if ($methode === 'POST') {
    $corps = lireCorps();
    if (!is_array($corps)) {
        repondre(400, ['erreur' => 'Profil invalide.']);
    }

    // On ne change que les champs envoyés : le thème peut être enregistré seul.
    $profil = modifierJson(FICHIER_PROFIL, PROFIL_PAR_DEFAUT, function ($actuel) use ($corps) {
        $champs = array_intersect_key($corps, PROFIL_PAR_DEFAUT);
        return nettoyerProfil(array_merge(nettoyerProfil($actuel), $champs));
    });

    repondre(200, $profil);
}

repondre(405, ['erreur' => 'Méthode non autorisée.']);
