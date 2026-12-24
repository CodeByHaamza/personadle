<?php
/**
 * GET /api/user/holidays → le calendrier des fêtes du joueur connecté
 *
 * Succès : 200 { today, holidays: [{ id, from, to, status, days_left, badge, frame, title, goal }] }
 *          — api/lib/holidays.php
 * Erreurs : 401 pas de session · 405
 */

require_once __DIR__ . '/../bootstrap.php';
require_once __DIR__ . '/../lib/holidays.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonError('Method Not Allowed', 405);
}
$userId = requireAuth();
$today  = new DateTimeImmutable('now', new DateTimeZone('Europe/Paris'));

jsonSuccess(['today' => $today->format('Y-m-d'), 'holidays' => personadle_holidays(pdo(), $userId, $today)]);
