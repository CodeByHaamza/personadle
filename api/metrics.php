<?php
/**
 * GET /api/metrics — les chiffres du site, au format texte de Prometheus.
 *
 *   Header: X-Metrics-Key: <METRICS_KEY>
 *
 * Lu toutes les deux minutes par le Prometheus du serveur maison, pour le tableau Grafana.
 * L'hébergement mutualisé ne peut faire tourner ni l'un ni l'autre : c'est la maison qui vient
 * lire. Uniquement des totaux — aucun pseudo, aucun identifiant de compte.
 *
 * Sa propre clé, et pas CRON_SECRET : le serveur maison lit, il n'a pas à pouvoir déclencher
 * une suppression de comptes. METRICS_KEY absente ou vide = endpoint fermé.
 */

declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
require_once __DIR__ . '/lib/metrics.php';

// bootstrap.php ouvre une session de 30 jours à chaque requête sans cookie : à une lecture
// toutes les deux minutes, plus de 20 000 fichiers de session s'accumuleraient.
session_destroy();
header_remove('Set-Cookie');

if ($_SERVER['REQUEST_METHOD'] !== 'GET') jsonError('Method not allowed', 405);

if (!personadle_metrics_key_ok(
    defined('METRICS_KEY') ? (string) METRICS_KEY : '',
    (string) ($_SERVER['HTTP_X_METRICS_KEY'] ?? '')
)) {
    jsonError('Forbidden', 403);
}

$body = personadle_metrics_render(personadle_metrics_collect(pdo()));

header('Content-Type: text/plain; version=0.0.4; charset=utf-8');
header('Cache-Control: no-store');
echo $body;
