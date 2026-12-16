<?php
declare(strict_types=1);

/**
 * Toutes les données du joueur : profil + parties.
 *   GET  api/donnees.php : export complet
 *        { application, version, exporteLe, profil, scores }
 *   POST api/donnees.php { "action": "importer", "donnees": <export> }
 *        remplace le profil et les parties par ceux de l'export (tout ou rien)
 *   POST api/donnees.php { "action": "reinitialiser", "cible": "scores" | "profil" | "tout" }
 *        efface les parties, le profil, ou les deux
 */

require __DIR__ . '/commun.php';

const APPLICATION = 'disney-quiz';
const VERSION_EXPORT = 1;

$methode = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($methode === 'GET') {
    $donnees = lireDonnees();
    repondre(200, [
        'application' => APPLICATION,
        'version' => VERSION_EXPORT,
        'exporteLe' => date('c'),
        'profil' => $donnees['profil'],
        'scores' => $donnees['scores'],
    ]);
}

if ($methode !== 'POST') {
    header('Allow: GET, POST');
    repondre(405, ['erreur' => 'Méthode non autorisée.']);
}

$corps = lireCorps();
$action = is_array($corps) ? ($corps['action'] ?? null) : null;

if ($action === 'reinitialiser') {
    $cible = $corps['cible'] ?? null;
    if (!in_array($cible, ['scores', 'profil', 'tout'], true)) {
        repondre(400, ['erreur' => 'Cible de réinitialisation inconnue.']);
    }
    if ($cible === 'tout') {
        supprimerDonnees();
        repondre(200, donneesParDefaut());
    }
    $donnees = modifierDonnees(function (array $donnees) use ($cible) {
        if ($cible === 'scores') $donnees['scores'] = [];
        if ($cible === 'profil') $donnees['profil'] = PROFIL_PAR_DEFAUT;
        return $donnees;
    });
    repondre(200, $donnees);
}

if ($action === 'importer') {
    $export = $corps['donnees'] ?? null;
    if (!is_array($export) || ($export['application'] ?? null) !== APPLICATION) {
        repondre(400, ['erreur' => 'Ce fichier n\'est pas un export de Disney, quelle année ?']);
    }
    if (!isset($export['scores']) || !is_array($export['scores']) || !array_is_list($export['scores'])) {
        repondre(400, ['erreur' => 'Le fichier ne contient pas de liste de parties.']);
    }

    // Chaque partie est revalidée ; les parties invalides ou en double sont ignorées.
    $parties = [];
    $ignorees = 0;
    foreach ($export['scores'] as $brute) {
        $partie = nettoyerPartie($brute, true);
        if ($partie === null || isset($parties[$partie['id']])) {
            $ignorees++;
            continue;
        }
        $parties[$partie['id']] = $partie;
    }
    $parties = array_values($parties);
    usort($parties, fn ($a, $b) => strcmp($a['date'], $b['date']));

    $horsLimite = max(0, count($parties) - MAX_PARTIES);
    $parties = limiterParties($parties);
    $profil = nettoyerProfil($export['profil'] ?? []);

    // Tout est validé avant d'écrire, et l'écriture est atomique : soit tout est remplacé, soit rien.
    modifierDonnees(fn () => ['profil' => $profil, 'scores' => $parties], true);

    repondre(200, [
        'profil' => $profil,
        'importees' => count($parties),
        'ignorees' => $ignorees,
        'horsLimite' => $horsLimite,
    ]);
}

repondre(400, ['erreur' => 'Action inconnue.']);
