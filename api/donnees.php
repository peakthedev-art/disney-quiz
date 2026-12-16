<?php
declare(strict_types=1);

/**
 * Toutes les données du joueur : profil + parties.
 *   GET  api/donnees.php : export complet
 *        { application, version, exporteLe, profil, scores }
 *   POST api/donnees.php { "action": "importer", "mode": "ajouter" | "remplacer", "donnees": <export> }
 *        ajouter   : les parties du fichier s'ajoutent aux parties actuelles (doublons ignorés)
 *        remplacer : les parties du fichier remplacent les parties actuelles
 *        Dans les deux cas, un prénom ou un nom vide dans le fichier n'efface pas l'actuel.
 *   POST api/donnees.php { "action": "reinitialiser", "cible": "scores" | "tout" }
 *        efface les parties, ou tout (le fichier du joueur est supprimé)
 */

require __DIR__ . '/commun.php';

$methode = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($methode === 'GET') {
    $donnees = lireDonnees();
    repondre(200, [
        'application' => config('application'),
        'version' => config('versionExport'),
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
    if ($cible === 'tout') {
        supprimerDonnees();
        repondre(200, donneesParDefaut());
    }
    if ($cible !== 'scores') {
        repondre(400, ['erreur' => 'Cible de réinitialisation inconnue.']);
    }
    repondre(200, modifierDonnees(fn (array $donnees) => ['profil' => $donnees['profil'], 'scores' => []]));
}

if ($action === 'importer') {
    $mode = $corps['mode'] ?? 'remplacer';
    $export = $corps['donnees'] ?? null;
    if (!in_array($mode, ['ajouter', 'remplacer'], true)) {
        repondre(400, ['erreur' => 'Mode d\'import inconnu.']);
    }
    if (!is_array($export) || ($export['application'] ?? null) !== config('application')) {
        repondre(400, ['erreur' => 'Ce fichier n\'est pas un export de Disney, quelle année ?']);
    }
    $version = $export['version'] ?? null;
    if (!is_int($version) || $version < 1 || $version > config('versionExport')) {
        repondre(400, ['erreur' => 'Ce fichier vient d\'une version du site que celle-ci ne sait pas lire.']);
    }
    if (!isset($export['scores']) || !is_array($export['scores']) || !array_is_list($export['scores'])) {
        repondre(400, ['erreur' => 'Le fichier ne contient pas de liste de parties.']);
    }

    // Chaque partie est revalidée ; les parties invalides ou en double sont ignorées.
    $importees = [];
    $ignorees = 0;
    foreach ($export['scores'] as $brute) {
        $partie = nettoyerPartie($brute, true);
        if ($partie === null || isset($importees[$partie['id']])) {
            $ignorees++;
            continue;
        }
        $importees[$partie['id']] = $partie;
    }
    $profilFichier = nettoyerProfil($export['profil'] ?? []);

    $bilan = [];
    // Tout est validé avant d'écrire, et l'écriture est atomique : soit tout change, soit rien.
    // En mode « remplacer », un fichier actuel illisible n'empêche pas l'import (une copie est gardée).
    sousVerrou(fn () => compterDebit('imports', MAX_IMPORTS));
    $resultat = modifierDonnees(function (?array $actuel) use ($mode, $importees, $profilFichier, &$bilan) {
        $actuel ??= donneesParDefaut();
        $parties = $importees;
        $dejaLa = 0;
        if ($mode === 'ajouter') {
            foreach ($actuel['scores'] as $p) {
                if (isset($parties[$p['id'] ?? ''])) {
                    $dejaLa++;
                    continue; // la partie du fichier est la même que celle déjà enregistrée
                }
                $parties[] = $p;
            }
        }
        $avantLimite = count($parties);
        $parties = limiterParties(array_values($parties));

        // Profil : celui du fichier, sans effacer un prénom ou un nom déjà renseigné ;
        // en mode « ajouter », le thème actuel est conservé.
        $profil = $mode === 'ajouter' ? $actuel['profil'] : $profilFichier;
        foreach (['prenom', 'nom'] as $cle) {
            if ($profil[$cle] === '') $profil[$cle] = $profilFichier[$cle] !== '' ? $profilFichier[$cle] : $actuel['profil'][$cle];
        }

        $bilan = [
            'horsLimite' => $avantLimite - count($parties),
            'dejaPresentes' => $dejaLa,
            'profilModifie' => $profil !== $actuel['profil'],
        ];
        return ['profil' => $profil, 'scores' => $parties];
    }, $mode === 'remplacer');

    repondre(200, [
        'profil' => $resultat['profil'],
        'mode' => $mode,
        'importees' => count($importees) - $bilan['dejaPresentes'],
        'ignorees' => $ignorees,
        'dejaPresentes' => $bilan['dejaPresentes'],
        'horsLimite' => $bilan['horsLimite'],
        'total' => count($resultat['scores']),
        'profilModifie' => $bilan['profilModifie'],
    ]);
}

repondre(400, ['erreur' => 'Action inconnue.']);
