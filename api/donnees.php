<?php
declare(strict_types=1);

/**
 * Toutes les données de l'utilisateur : profil + parties.
 *   GET  api/donnees.php : export complet
 *        { application, version, exporteLe, profil, scores }
 *   POST api/donnees.php { "action": "importer", "donnees": <export> }
 *        remplace le profil et les parties par ceux de l'export
 *   POST api/donnees.php { "action": "reinitialiser", "cible": "scores" | "profil" | "tout" }
 *        efface les parties, le profil, ou les deux
 */

require __DIR__ . '/commun.php';

const APPLICATION = 'disney-quiz';
const VERSION_EXPORT = 1;

$methode = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($methode === 'GET') {
    repondre(200, [
        'application' => APPLICATION,
        'version' => VERSION_EXPORT,
        'exporteLe' => date('c'),
        'profil' => lireProfil(),
        'scores' => lireJson(FICHIER_SCORES, []),
    ]);
}

if ($methode !== 'POST') {
    repondre(405, ['erreur' => 'Méthode non autorisée.']);
}

$corps = lireCorps();
$action = is_array($corps) ? ($corps['action'] ?? null) : null;

if ($action === 'reinitialiser') {
    $cible = $corps['cible'] ?? null;
    if (!in_array($cible, ['scores', 'profil', 'tout'], true)) {
        repondre(400, ['erreur' => 'Cible de réinitialisation inconnue.']);
    }
    if ($cible === 'scores' || $cible === 'tout') ecrireJson(FICHIER_SCORES, []);
    if ($cible === 'profil' || $cible === 'tout') ecrireJson(FICHIER_PROFIL, PROFIL_PAR_DEFAUT);
    repondre(200, ['profil' => lireProfil(), 'scores' => lireJson(FICHIER_SCORES, [])]);
}

if ($action === 'importer') {
    $donnees = $corps['donnees'] ?? null;
    if (!is_array($donnees) || ($donnees['application'] ?? null) !== APPLICATION) {
        repondre(400, ['erreur' => 'Ce fichier n\'est pas un export de Disney, quelle année ?']);
    }
    if (!isset($donnees['scores']) || !is_array($donnees['scores']) || !array_is_list($donnees['scores'])) {
        repondre(400, ['erreur' => 'Le fichier ne contient pas de liste de parties.']);
    }

    // Chaque partie est revalidée ; les parties invalides ou en double sont ignorées.
    $parties = [];
    $ignorees = 0;
    foreach ($donnees['scores'] as $brute) {
        $partie = nettoyerPartie($brute, true);
        if ($partie === null || isset($parties[$partie['id']])) {
            $ignorees++;
            continue;
        }
        $parties[$partie['id']] = $partie;
    }
    $parties = array_values($parties);
    usort($parties, fn ($a, $b) => strcmp($a['date'], $b['date']));

    $profil = nettoyerProfil($donnees['profil'] ?? []);
    ecrireJson(FICHIER_SCORES, $parties);
    ecrireJson(FICHIER_PROFIL, $profil);

    repondre(200, [
        'profil' => $profil,
        'importees' => count($parties),
        'ignorees' => $ignorees,
    ]);
}

repondre(400, ['erreur' => 'Action inconnue.']);
