<?php
/**
 * api/lib/friend_gifts.php — un chocolat à la Saint-Valentin, sa réponse au White Day.
 *
 * Un cadeau est une interaction Social Link comme une autre (XP, bonus si elle est mutuelle),
 * avec deux règles de plus : il ne s'offre que pendant la fête, une fois par ami et par an, et
 * celui du White Day ne se rend qu'à un ami dont on a reçu un chocolat. Tout se lit dans
 * `social_link_interactions`, qui garde déjà qui a fait quoi et quand : pas de table à part.
 */

declare(strict_types=1);

require_once __DIR__ . '/social_link.php';

/** Action → premier et dernier jour, MM-JJ. Mêmes dates que js/season.js. */
const PERSONADLE_GIFTS = [
    'gift_chocolate' => ['02-13', '02-14'],
    'gift_white_day' => ['03-13', '03-14'],
];

/** Le cadeau qui s'offre ce jour-là, ou null. */
function personadle_gift_of_day(DateTimeImmutable $today): ?string
{
    $day = $today->format('m-d');
    foreach (PERSONADLE_GIFTS as $action => [$from, $to]) {
        if ($day >= $from && $day <= $to) return $action;
    }
    return null;
}

/**
 * Amis avec qui ce cadeau a déjà été échangé cette année.
 *
 * @return array{sent: list<int>, received: list<int>}
 */
function personadle_gifts_exchanged(PDO $pdo, int $userId, string $action, int $year): array
{
    [$from, $to] = PERSONADLE_GIFTS[$action];
    $s = $pdo->prepare(
        'SELECT i.initiator_id, sl.user_a_id, sl.user_b_id
         FROM social_link_interactions i JOIN social_links sl ON sl.id = i.social_link_id
         WHERE (sl.user_a_id = ? OR sl.user_b_id = ?) AND i.action_type = ?
           AND i.created_at >= ? AND i.created_at < ?'
    );
    $s->execute([
        $userId, $userId, $action,
        personadle_paris_day_bounds_utc("$year-$from")[0], personadle_paris_day_bounds_utc("$year-$to")[1],
    ]);
    $out = ['sent' => [], 'received' => []];
    foreach ($s->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $friend = (int) $r['user_a_id'] === $userId ? (int) $r['user_b_id'] : (int) $r['user_a_id'];
        $out[(int) $r['initiator_id'] === $userId ? 'sent' : 'received'][] = $friend;
    }
    return $out;
}

/**
 * Pourquoi ce cadeau est refusé : [code HTTP, message], ou null s'il peut partir.
 *
 * @return array{0:int, 1:string}|null
 */
function personadle_gift_refusal(PDO $pdo, int $userId, int $friendId, string $action, DateTimeImmutable $today): ?array
{
    if (personadle_gift_of_day($today) !== $action) return [403, 'This gift is not available today'];
    $year = (int) $today->format('Y');
    if (in_array($friendId, personadle_gifts_exchanged($pdo, $userId, $action, $year)['sent'], true)) {
        return [409, 'Gift already sent to this friend this year'];
    }
    if ($action === 'gift_white_day'
        && !in_array($friendId, personadle_gifts_exchanged($pdo, $userId, 'gift_chocolate', $year)['received'], true)
    ) {
        return [403, 'This friend did not send you chocolate'];
    }
    return null;
}
