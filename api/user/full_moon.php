<?php
/**
 * GET /api/user/full_moon → la soirée de pleine lune : requête du mois, avancement, classement
 *
 * Public : un visiteur lit la requête et le classement, `me` reste null.
 * `?brief=1` : classement vide, pour la vérification faite à chaque visite de l'accueil.
 *
 * Succès : 200 { date, status, next, request: { key, needed }, xp: { solo, mutual },
 *                me: { count, claim } | null, ranking: { top, me, players } }
 *          — api/lib/full_moon.php
 * Erreurs : 405
 */

require_once __DIR__ . '/../bootstrap.php';
require_once __DIR__ . '/../lib/full_moon.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonError('Method Not Allowed', 405);
}
$userId = empty($_SESSION['user_id']) ? null : requireAuth();
$moon   = personadle_moon_state(new DateTimeImmutable('now', new DateTimeZone('Europe/Paris')));
[$request, $needed] = personadle_moon_request($moon['k']);
$open = $moon['status'] !== 'upcoming';

jsonSuccess([
    'date'    => $moon['date'],
    'status'  => $moon['status'],
    'next'    => $moon['next'],
    'request' => ['key' => $request, 'needed' => $needed],
    'xp'      => PERSONADLE_SL_XP_TABLE['full_moon'],
    'me'      => $userId === null ? null : [
        'count' => $open ? min($needed, personadle_moon_progress(pdo(), $userId, $moon['date'], $request)) : 0,
        'claim' => $open ? personadle_moon_claim(pdo(), $userId, $moon['date']) : null,
    ],
    'ranking' => $open && empty($_GET['brief'])
        ? personadle_moon_leaderboard(pdo(), $moon['date'], $userId)
        : ['top' => [], 'me' => null, 'players' => 0],
]);
