<?php
declare(strict_types=1);

/**
 * En-têtes de sécurité, envoyés par l'API et par routeur.php (serveur de dev).
 * En production sous Apache, .htaccess envoie les mêmes en-têtes pour les pages :
 * toute modification ici doit y être reportée.
 *
 * Les polices viennent de Google Fonts (style-src et font-src). Aucun style en ligne
 * n'est généré : pas besoin de 'unsafe-inline'.
 */

const POLITIQUE_CSP = "default-src 'self'; "
    . "script-src 'self'; "
    . "style-src 'self' https://fonts.googleapis.com; "
    . "font-src https://fonts.gstatic.com; "
    . "img-src 'self' data:; "
    . "connect-src 'self'; "
    . "object-src 'none'; "
    . "base-uri 'self'; "
    . "form-action 'self'; "
    . "frame-ancestors 'none'";

function envoyerEntetesSecurite(): void
{
    header_remove('X-Powered-By');
    header('Content-Security-Policy: ' . POLITIQUE_CSP);
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('Referrer-Policy: same-origin');
    header('Cross-Origin-Opener-Policy: same-origin');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()');
}
