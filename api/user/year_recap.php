<?php
/**
 * GET /api/user/year_recap?year=2026              → le bilan du joueur connecté
 * GET /api/user/year_recap?year=2026&code=ABCD1234 → celui d'un autre (ou &pseudo=…)
 *
 * Ouvrir SON bilan accorde le badge `velvet_memories` ; `badge_unlocked` est vrai la première
 * fois. Lire celui d'un autre n'accorde rien, ni à lui ni au lecteur.
 *
 * Public avec code/pseudo, comme le profil et le Compendium : mêmes totaux, rangés
 * par année. C'est ce que lit la commande /annee du bot Discord.
 *
 * Succès : 200 { user: { pseudo, friend_code, lang }, recap: {…}, badge_unlocked } — api/lib/year_recap.php
 * Erreurs : 400 année hors bornes · 401 ni session ni code · 404 joueur inconnu · 429 trop d'appels
 */

require_once __DIR__ . '/../bootstrap.php';
require_once __DIR__ . '/../lib/year_recap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonError('Method Not Allowed', 405);
}

// Public et coûteux (le rang compte les jours de tous les joueurs) : borné par IP.
rateLimit('year-recap:' . getClientIp(), 60, 15 * 60);

$pdo  = pdo();
$year = personadle_recap_year(
    isset($_GET['year']) ? (string) $_GET['year'] : null,
    new DateTimeImmutable('now', new DateTimeZone('Europe/Paris'))
);
if ($year === null) jsonError('Invalid year', 400);

$code   = trim((string) ($_GET['code'] ?? ''));
$pseudo = trim((string) ($_GET['pseudo'] ?? ''));
[$column, $value] = match (true) {
    $code !== ''   => ['friend_code', $code],
    $pseudo !== '' => ['pseudo', $pseudo],
    default        => ['id', requireAuth()],
};

$stmt = $pdo->prepare("SELECT id, pseudo, friend_code, lang FROM users WHERE {$column} = ? AND is_deleted = 0 LIMIT 1");
$stmt->execute([$value]);
$user = $stmt->fetch();
if (!$user) jsonError('User not found', 404);

$own   = $column === 'id';
$recap = personadle_year_recap($pdo, (int) $user['id'], $year, (string) $user['lang'], $own);
$new   = false;
if ($own && $recap['games'] > 0) {
    $grant = $pdo->prepare('INSERT IGNORE INTO badges_unlocked (user_id, badge_id) SELECT ?, slug FROM badges WHERE slug = ?');
    $grant->execute([(int) $user['id'], PERSONADLE_RECAP_BADGE]);
    $new = $grant->rowCount() > 0;
}

jsonSuccess([
    'user'  => ['pseudo' => $user['pseudo'], 'friend_code' => $user['friend_code'], 'lang' => $user['lang']],
    'recap' => $recap,
    'badge_unlocked' => $new,
]);
