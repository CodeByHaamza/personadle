<?php
/**
 * api/lib/full_moon.php — les soirées de pleine lune : la requête d'Elizabeth, sa récompense
 * et le classement de la nuit.
 *
 * Une fois par mois, le jour de la pleine lune (heure de Paris). Rien n'est stocké à part :
 *   - la date se calcule (personadle_full_moon_near(), même calcul que js/season.js) ;
 *   - l'avancement et le classement se lisent dans `game_sessions` ;
 *   - la récompense est une interaction Social Link comme une autre (`full_moon`), une seule par
 *     joueur et par pleine lune, vers l'ami de son choix. Elle reste à prendre le lendemain :
 *     finir à 23 h 58 ne doit rien faire perdre.
 *
 * Lu par GET /api/user/full_moon, POST /api/social-links/by-friend/:id/interact et l'annonce
 * Discord du matin.
 */

declare(strict_types=1);

require_once __DIR__ . '/social_link.php';
require_once __DIR__ . '/discord_webhook.php';

/** Les requêtes, une par pleine lune à tour de rôle : nom → combien il en faut. */
const PERSONADLE_MOON_REQUESTS = [
    'swift' => 3, // parties gagnées en trois essais ou moins
    'sees'  => 3, // membres du S.E.E.S. différents, tous modes confondus
    'modes' => 4, // modes différents gagnés
];
const PERSONADLE_MOON_SWIFT_ATTEMPTS = 3;
const PERSONADLE_MOON_SEES = [
    'Makoto Yuki', 'Kotone Shiomi', 'Yukari Takeba', 'Junpei Iori', 'Akihiko Sanada', 'Mitsuru Kirijo',
    'Fuuka Yamagishi', 'Aigis', 'Ken Amada', 'Koromaru', 'Shinjiro Aragaki',
];

/**
 * Pleine lune la plus proche d'une date, en jour de Paris, et son numéro de lunaison.
 * Formule de Meeus (Astronomical Algorithms, ch. 49), juste à quelques minutes près.
 *
 * @return array{date:string, k:int}
 */
function personadle_full_moon_near(string $date): array
{
    $noon = strtotime("$date 12:00:00 UTC");
    $k    = (int) round(($noon / 86400 + 2440587.5 - 2451550.09766) / 29.530588861 - 0.5);
    $n    = $k + 0.5;
    $rad  = M_PI / 180;
    $sun  = (2.5534 + 29.1053567 * $n) * $rad;
    $moon = (201.5643 + 385.81693528 * $n) * $rad;
    $lat  = (160.7108 + 390.67050284 * $n) * $rad;
    $jd   = 2451550.09766 + 29.530588861 * $n
        - 0.40614 * sin($moon) + 0.17302 * sin($sun) + 0.01614 * sin(2 * $moon) + 0.01043 * sin(2 * $lat)
        + 0.00734 * sin($moon - $sun) - 0.00515 * sin($moon + $sun) + 0.00209 * sin(2 * $sun)
        - 0.00111 * sin($moon - 2 * $lat);
    // 0,0008 jour : l'écart entre le temps des astronomes et celui des horloges
    $at = (new DateTimeImmutable('@' . (int) round(($jd - 0.0008 - 2440587.5) * 86400)))->setTimezone(new DateTimeZone('Europe/Paris'));
    return ['date' => $at->format('Y-m-d'), 'k' => $k];
}

/**
 * Où on en est : `active` le jour même, `after` le lendemain, `upcoming` le reste du mois.
 * `date` est la pleine lune en cours (ou la prochaine), `next` celle d'après.
 *
 * FULL_MOON_TODAY (config.php, jamais en prod) fait de chaque jour une pleine lune, pour essayer.
 *
 * @return array{date:string, k:int, status:string, next:string}
 */
function personadle_moon_state(DateTimeImmutable $today): array
{
    $day   = $today->format('Y-m-d');
    $shift = static fn(string $from, int $days): string => (new DateTimeImmutable($from))->modify("$days days")->format('Y-m-d');
    $moon  = personadle_full_moon_near($day);
    if (defined('FULL_MOON_TODAY') && FULL_MOON_TODAY) $moon['date'] = $day;
    if ($day > $shift($moon['date'], 1)) $moon = personadle_full_moon_near($shift($moon['date'], 30));

    return $moon + [
        'status' => match (true) {
            $day === $moon['date'] => 'active',
            $day > $moon['date']   => 'after',
            default                => 'upcoming',
        },
        'next'   => personadle_full_moon_near($shift($moon['date'], 30))['date'],
    ];
}

/** La requête d'une lunaison : [nom, combien il en faut]. @return array{0:string, 1:int} */
function personadle_moon_request(int $k): array
{
    $keys = array_keys(PERSONADLE_MOON_REQUESTS);
    $key  = $keys[$k % count($keys)];
    return [$key, PERSONADLE_MOON_REQUESTS[$key]];
}

/**
 * Les membres du S.E.E.S. parmi des noms de cibles. Une variante porte le nom avant la parenthèse
 * (« Junpei Iori (P4AU) », « Aigis ( P3FES ) ») ou dedans (« Tenue ( Porteur ) ») : on lit les deux.
 *
 * @param list<string> $names
 * @return list<string>
 */
function personadle_moon_sees_among(array $names): array
{
    $who = array_merge(...array_map(static fn(string $n): array => array_map('trim', explode('(', rtrim($n, ' )'))), $names));
    return array_values(array_intersect(PERSONADLE_MOON_SEES, $who));
}

/** Avancement d'un joueur sur une requête, dans les parties gagnées ce jour-là. */
function personadle_moon_progress(PDO $pdo, int $userId, string $date, string $request): int
{
    if ($request === 'sees') {
        $s = $pdo->prepare("SELECT DISTINCT target_name FROM game_sessions WHERE user_id = ? AND played_date = ? AND result = 'win'");
        $s->execute([$userId, $date]);
        return count(personadle_moon_sees_among($s->fetchAll(PDO::FETCH_COLUMN)));
    }
    $s = $pdo->prepare(
        $request === 'modes'
            ? "SELECT COUNT(DISTINCT mode) FROM game_sessions WHERE user_id = ? AND played_date = ? AND result = 'win'"
            : "SELECT COUNT(*) FROM game_sessions WHERE user_id = ? AND played_date = ? AND result = 'win' AND attempts <= "
                . PERSONADLE_MOON_SWIFT_ATTEMPTS
    );
    $s->execute([$userId, $date]);
    return (int) $s->fetchColumn();
}

/**
 * Quand la récompense d'une pleine lune peut être donnée : la nuit et le lendemain, bornes UTC.
 *
 * @return array{0:string, 1:string}
 */
function personadle_moon_claim_window(string $date): array
{
    $tomorrow = (new DateTimeImmutable($date))->modify('+1 day')->format('Y-m-d');
    return [personadle_paris_day_bounds_utc($date)[0], personadle_paris_day_bounds_utc($tomorrow)[1]];
}

/**
 * L'ami déjà choisi par ce joueur pour cette pleine lune, ou null.
 *
 * @return array{friend_id:int, pseudo:string, xp:int}|null
 */
function personadle_moon_claim(PDO $pdo, int $userId, string $date): ?array
{
    $s = $pdo->prepare(
        "SELECT u.id AS friend_id, u.pseudo, i.xp_gained AS xp
         FROM social_link_interactions i
         JOIN social_links sl ON sl.id = i.social_link_id
         JOIN users u ON u.id = IF(sl.user_a_id = i.initiator_id, sl.user_b_id, sl.user_a_id)
         WHERE i.initiator_id = ? AND i.action_type = 'full_moon' AND i.created_at >= ? AND i.created_at < ?
         LIMIT 1"
    );
    $s->execute([$userId, ...personadle_moon_claim_window($date)]);
    $r = $s->fetch(PDO::FETCH_ASSOC);
    return $r ? ['friend_id' => (int) $r['friend_id'], 'pseudo' => (string) $r['pseudo'], 'xp' => (int) $r['xp']] : null;
}

/**
 * Pourquoi l'XP de pleine lune est refusée : [code HTTP, message], ou null.
 * À appeler DANS la transaction du versement : la ligne du joueur est verrouillée, sinon deux
 * demandes simultanées vers deux amis passeraient toutes les deux. Celle de l'ami aussi, dans
 * l'ordre des id : deux amis qui se choisissent au même instant se bloqueraient l'un l'autre
 * (le message envoyé à l'ami a besoin de sa ligne).
 *
 * @return array{0:int, 1:string}|null
 */
function personadle_moon_refusal(PDO $pdo, int $userId, int $friendId, DateTimeImmutable $today): ?array
{
    $moon = personadle_moon_state($today);
    if ($moon['status'] === 'upcoming') return [403, 'The moon is not full'];
    $pdo->prepare('SELECT id FROM users WHERE id IN (?, ?) ORDER BY id FOR UPDATE')->execute([$userId, $friendId]);
    if (personadle_moon_claim($pdo, $userId, $moon['date']) !== null) return [409, 'Request already rewarded'];
    [$request, $needed] = personadle_moon_request($moon['k']);
    return personadle_moon_progress($pdo, $userId, $moon['date'], $request) < $needed ? [403, 'Request not completed'] : null;
}

/**
 * Le classement d'une nuit. Seules comptent les parties du jour (une par mode, Expert à part :
 * douze au plus) : rejouer aide pour la requête, jamais ici. À égalité, le moins d'essais, puis
 * celui qui a fini le premier.
 *
 * @return list<array{user_id:int, rank:int, wins:int, attempts:int}>
 */
function personadle_moon_ranking(PDO $pdo, string $date): array
{
    $s = $pdo->prepare(
        "SELECT gs.user_id, COUNT(*) AS wins, SUM(gs.attempts) AS attempts
         FROM game_sessions gs JOIN users u ON u.id = gs.user_id
         WHERE gs.is_daily = 1 AND gs.played_date = ? AND gs.result = 'win' AND u.is_deleted = 0 AND u.is_banned = 0
         GROUP BY gs.user_id
         ORDER BY wins DESC, attempts ASC, MAX(gs.id) ASC"
    );
    $s->execute([$date]);
    $out = [];
    foreach ($s->fetchAll(PDO::FETCH_ASSOC) as $i => $r) {
        $out[] = ['user_id' => (int) $r['user_id'], 'rank' => $i + 1, 'wins' => (int) $r['wins'], 'attempts' => (int) $r['attempts']];
    }
    return $out;
}

/**
 * Les premiers du classement avec leur pseudo et leur avatar, plus la ligne du joueur s'il est
 * plus bas. Les avatars ne sont lus que pour ces lignes-là : ils pèsent lourd en base.
 *
 * @return array{top: list<array<string, mixed>>, me: array<string, mixed>|null, players: int}
 */
function personadle_moon_leaderboard(PDO $pdo, string $date, ?int $userId, int $limit = 10): array
{
    $all  = personadle_moon_ranking($pdo, $date);
    $top  = array_slice($all, 0, $limit);
    $mine = $userId === null ? null : (array_values(array_filter($all, static fn($r) => $r['user_id'] === $userId))[0] ?? null);
    $rows = $mine !== null && $mine['rank'] > $limit ? [...$top, $mine] : $top;

    $who = [];
    if ($rows !== []) {
        $s = $pdo->prepare(
            'SELECT u.id, u.pseudo, p.avatar_data, p.avatar_border_color
             FROM users u LEFT JOIN profiles p ON p.user_id = u.id
             WHERE u.id IN (' . implode(',', array_fill(0, count($rows), '?')) . ')'
        );
        $s->execute(array_column($rows, 'user_id'));
        $who = array_column($s->fetchAll(PDO::FETCH_ASSOC), null, 'id');
    }
    $full = static fn(array $r): array => $r + [
        'pseudo'              => $who[$r['user_id']]['pseudo'],
        'avatar_data'         => $who[$r['user_id']]['avatar_data'],
        'avatar_border_color' => $who[$r['user_id']]['avatar_border_color'] ?? '#ffffff',
    ];
    return ['top' => array_map($full, $top), 'me' => $mine === null ? null : $full($mine), 'players' => count($all)];
}

/**
 * Le champ 🌕 du quotidien Discord : la requête la veille et le jour même, le podium le lendemain.
 * Il part quelle que soit la voix du jour : une fête peut avoir pris celle d'Elizabeth.
 *
 * @return array{name:string, value:string}|null
 */
function personadle_moon_announcement(PDO $pdo, DateTimeImmutable $today): ?array
{
    $moon = personadle_moon_state($today);
    if ($moon['status'] === 'after') {
        $top = personadle_moon_leaderboard($pdo, $moon['date'], null, 3)['top'];
        if ($top === []) return null;
        $lines = array_map(
            static fn(array $r): string => sprintf(
                '%s **%s** — %d/12 · %d essai%s / tr%s',
                ['🥇', '🥈', '🥉'][$r['rank'] - 1],
                personadle_discord_escape($r['pseudo']),
                $r['wins'], $r['attempts'], $r['attempts'] > 1 ? 's' : '', $r['attempts'] > 1 ? 'ies' : 'y'
            ),
            $top
        );
        $next = new DateTimeImmutable($moon['next']);
        return [
            'name'  => '🌕 Classement de la pleine lune / Full moon ranking',
            'value' => implode("\n", $lines)
                . "\n-# Prochaine pleine lune le " . $next->format('d/m') . ' / Next full moon ' . $next->format('M j'),
        ];
    }
    if ($moon['status'] !== 'active' && $moon['date'] !== $today->modify('+1 day')->format('Y-m-d')) return null;

    // Les mêmes mots que sur le site
    $goal = static fn(string $lang): string => json_decode(
        (string) file_get_contents(__DIR__ . "/../../lang/$lang.json"),
        true
    )['moon']['goal_' . personadle_moon_request($moon['k'])[0]];
    $xp = PERSONADLE_SL_XP_TABLE['full_moon']['solo'];
    return [
        'name'  => $moon['status'] === 'active'
            ? '🌕 La requête, jusqu\'à minuit / The request, until midnight'
            : '🌔 La requête de demain / Tomorrow\'s request',
        'value' => "🇫🇷 {$goal('fr')}\n🇬🇧 *{$goal('en')}*\n-# +{$xp} XP de Social Link avec l'ami de votre choix / Social Link XP with the friend of your choice",
    ];
}
