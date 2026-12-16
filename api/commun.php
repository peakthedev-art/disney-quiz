<?php
declare(strict_types=1);

/**
 * Fonctions partagées par les API (scores, profil, données).
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

const FICHIER_SCORES = __DIR__ . '/../data/scores.json';
const FICHIER_PROFIL = __DIR__ . '/../data/profil.json';

const THEMES = ['nuit', 'jour'];
const PROFIL_PAR_DEFAUT = ['prenom' => '', 'nom' => '', 'theme' => 'nuit'];

function repondre(int $code, $donnees): void
{
    http_response_code($code);
    echo json_encode($donnees, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/** Corps JSON de la requête, ou null s'il est absent ou invalide. */
function lireCorps()
{
    return json_decode((string) file_get_contents('php://input'), true);
}

function ouvrir(string $fichier)
{
    $poignee = @fopen($fichier, 'c+');
    if ($poignee === false) {
        repondre(500, ['erreur' => 'Impossible d\'ouvrir data/' . basename($fichier) . ' (droits d\'écriture ?)']);
    }
    return $poignee;
}

function contenuJson($poignee, $parDefaut)
{
    rewind($poignee);
    $contenu = stream_get_contents($poignee);
    if ($contenu === false || trim($contenu) === '') {
        return $parDefaut;
    }
    $donnees = json_decode($contenu, true);
    return is_array($donnees) ? $donnees : $parDefaut;
}

/** Lit un fichier JSON (verrou partagé). */
function lireJson(string $fichier, $parDefaut)
{
    $poignee = ouvrir($fichier);
    flock($poignee, LOCK_SH);
    $donnees = contenuJson($poignee, $parDefaut);
    flock($poignee, LOCK_UN);
    fclose($poignee);
    return $donnees;
}

/**
 * Modifie un fichier JSON sous verrou exclusif : $modifier reçoit le contenu
 * actuel et renvoie le nouveau contenu, qui est écrit puis renvoyé.
 */
function modifierJson(string $fichier, $parDefaut, callable $modifier)
{
    $poignee = ouvrir($fichier);
    flock($poignee, LOCK_EX);
    $nouveau = $modifier(contenuJson($poignee, $parDefaut));
    ftruncate($poignee, 0);
    rewind($poignee);
    fwrite($poignee, json_encode($nouveau, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    fflush($poignee);
    flock($poignee, LOCK_UN);
    fclose($poignee);
    return $nouveau;
}

function ecrireJson(string $fichier, $donnees)
{
    return modifierJson($fichier, null, fn () => $donnees);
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

function lireProfil(): array
{
    return nettoyerProfil(lireJson(FICHIER_PROFIL, PROFIL_PAR_DEFAUT));
}

/* ---------- Parties ---------- */

/**
 * Valide et nettoie une partie. Renvoie null si invalide.
 * $importee : partie venant d'un export, on garde alors son identifiant et sa date.
 */
function nettoyerPartie($entree, bool $importee = false): ?array
{
    if (!is_array($entree)) {
        return null;
    }

    $jeu = $entree['jeu'] ?? null;
    $score = $entree['score'] ?? null;
    $total = $entree['total'] ?? null;

    if (!is_int($jeu) || $jeu < 1 || $jeu > 4) return null;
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
        // Champs optionnels des jeux 2, 3 et 4 : film choisi et bon film
        foreach (['choix', 'bonChoix'] as $cle) {
            if (isset($d[$cle]) && is_string($d[$cle])) {
                $ligne[$cle] = mb_substr($d[$cle], 0, 120);
            }
        }
        $details[] = $ligne;
    }

    $id = bin2hex(random_bytes(6));
    $date = date('c');
    if ($importee) {
        if (isset($entree['id']) && is_string($entree['id']) && preg_match('/^[a-f0-9]{6,32}$/', $entree['id'])) {
            $id = $entree['id'];
        }
        $horodatage = isset($entree['date']) && is_string($entree['date']) ? strtotime($entree['date']) : false;
        if ($horodatage === false) return null; // sans date valide, la partie ne peut pas être classée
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
