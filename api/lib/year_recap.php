<?php
/**
 * api/lib/year_recap.php — « Ton année » : le bilan annuel d'un joueur.
 *
 * Tout vient de `game_sessions` (une ligne par partie, datée à Paris) : ce sont les
 * parties enregistrées sur le compte. Les stats importées d'avant les comptes vivent
 * dans `user_stats` sans date, elles ne peuvent donc pas être rangées dans une année ;
 * `first_date` est renvoyée pour que la carte dise depuis quand elle compte.
 *
 * Lecture seule. Une seule donnée d'un AUTRE joueur sort d'ici : le pseudo et l'avatar du
 * meilleur ami, et seulement vers le joueur lui-même (`$own`). Pour le reste, le classement par
 * jours joués et la rareté ne renvoient qu'un rang, un effectif ou un pourcentage.
 */

declare(strict_types=1);

require_once __DIR__ . '/validation.php';
require_once __DIR__ . '/social_link.php'; // personadle_paris_day_bounds_utc()

/** Première année où le jeu a eu des comptes. */
const PERSONADLE_RECAP_FIRST_YEAR = 2026;

/** Badge accordé à qui ouvre son bilan. Jamais « le plus rare » : tout lecteur vient de l'avoir. */
const PERSONADLE_RECAP_BADGE = 'velvet_memories';

/** L'année demandée, ou null si elle est hors bornes (futur, avant les comptes). */
function personadle_recap_year(?string $raw, DateTimeImmutable $now): ?int
{
    $current = (int) $now->format('Y');
    if ($raw === null || $raw === '') return $current;
    if (!preg_match('/^\d{4}$/', $raw)) return null;
    $year = (int) $raw;
    return $year >= PERSONADLE_RECAP_FIRST_YEAR && $year <= $current ? $year : null;
}

/**
 * Plus longue suite de jours consécutifs. Pure.
 *
 * @param list<string> $dates 'AAAA-MM-JJ', triées, sans doublon
 */
function personadle_longest_run(array $dates): int
{
    $best = 0;
    $run  = 0;
    $prev = null;
    foreach ($dates as $d) {
        $run  = $prev !== null && (new DateTimeImmutable($prev))->modify('+1 day')->format('Y-m-d') === $d ? $run + 1 : 1;
        $best = max($best, $run);
        $prev = $d;
    }
    return $best;
}

/**
 * Ce que le joueur a réglé sur son profil, parmi sept touches. Pure.
 *
 * @param array<string, mixed> $p      ligne de `profiles`
 * @param list<string>         $badges badges débloqués
 * @return list<string>
 */
function personadle_profile_touches(array $p, array $badges): array
{
    $pinned = json_decode((string) ($p['selected_badges'] ?? 'null'), true);
    return array_keys(array_filter([
        'avatar' => !empty($p['avatar_src']) || !empty($p['has_avatar']),
        // Blanc = défaut de la base, noir = défaut du navigateur
        'color'  => !in_array(strtolower((string) ($p['avatar_border_color'] ?? '')), ['', '#ffffff', '#000000'], true),
        'frame'  => personadle_public_avatar_frame($p['settings'] ?? null, $badges) !== null,
        'theme'  => !in_array($p['wallpaper_id'] ?? null, [null, '', 'all_out'], true),
        'music'  => !empty($p['profile_music_id']),
        'badges' => is_array($pinned) && $pinned !== [],
        'title'  => !empty($p['equipped_title_id']),
    ]));
}

/** Nombre de touches que compte personadle_profile_touches(). */
const PERSONADLE_PROFILE_TOUCHES = 7;

/**
 * Première et dernière seconde de la période, en UTC comme les horodatages de la base. Les
 * années du bilan sont celles de Paris : un badge gagné le 1er janvier à 0 h 20 est déjà de
 * la nouvelle année, alors que la base le date du 31 décembre.
 *
 * @return array{0:string, 1:string} à comparer avec BETWEEN
 */
function personadle_recap_bounds_utc(string $from, string $to): array
{
    $after = new DateTimeImmutable(personadle_paris_day_bounds_utc($to)[1]);
    return [personadle_paris_day_bounds_utc($from)[0], $after->modify('-1 second')->format('Y-m-d H:i:s')];
}

/**
 * Collection et style : le badge et le titre les plus rares gagnés dans l'année, ce que le
 * joueur porte aujourd'hui, et la part de son profil qu'il a personnalisée.
 *
 * « Porté aujourd'hui » et non « le plus porté » : la base ne garde pas l'historique.
 *
 * @return array<string, mixed>
 */
function personadle_recap_style(PDO $pdo, int $userId, string $lang, string $from, string $to): array
{
    $one = static function (string $sql, array $params) use ($pdo): ?array {
        $s = $pdo->prepare($sql);
        $s->execute($params);
        return $s->fetch(PDO::FETCH_ASSOC) ?: null;
    };
    $name    = in_array($lang, ['fr', 'es', 'de', 'it'], true) ? "name_$lang" : 'name_en';
    // `badges` n'a pas de colonne portugaise, `titles` si
    $titleName = $lang === 'pt' ? 'name_pt' : $name;
    $players = max(1, (int) ($one('SELECT COUNT(*) AS n FROM users WHERE is_deleted = 0', [])['n'] ?? 1));
    $bounds  = [$userId, ...personadle_recap_bounds_utc($from, $to)];

    $badge = $one(
        "SELECT b.slug, COALESCE(NULLIF(b.$name, ''), b.name_en) AS name, COUNT(*) AS holders
         FROM badges_unlocked mine
         JOIN badges b ON b.slug = mine.badge_id
         JOIN badges_unlocked bu ON bu.badge_id = mine.badge_id
         JOIN users u ON u.id = bu.user_id AND u.is_deleted = 0
         WHERE mine.user_id = ? AND mine.unlocked_at BETWEEN ? AND ? AND mine.badge_id <> ?
         GROUP BY b.slug, name ORDER BY holders, b.slug LIMIT 1",
        [...$bounds, PERSONADLE_RECAP_BADGE]
    );
    $title = $one(
        "SELECT COALESCE(NULLIF(t.$titleName, ''), t.name_en) AS name, COUNT(*) AS holders
         FROM user_titles mine
         JOIN titles t ON t.id = mine.title_id
         JOIN user_titles ut ON ut.title_id = mine.title_id
         JOIN users u ON u.id = ut.user_id AND u.is_deleted = 0
         WHERE mine.user_id = ? AND mine.unlocked_at BETWEEN ? AND ?
         GROUP BY t.id, name ORDER BY holders, t.id LIMIT 1",
        $bounds
    );
    $profile = $one(
        "SELECT p.avatar_src, p.avatar_data IS NOT NULL AS has_avatar, p.avatar_border_color, p.wallpaper_id,
                p.profile_music_id, p.selected_badges, p.equipped_title_id, p.settings,
                COALESCE(NULLIF(t.$titleName, ''), t.name_en) AS title_name, t.image_path AS title_image
         FROM profiles p LEFT JOIN titles t ON t.id = p.equipped_title_id WHERE p.user_id = ?",
        [$userId]
    ) ?? [];
    $s = $pdo->prepare('SELECT badge_id FROM badges_unlocked WHERE user_id = ?');
    $s->execute([$userId]);
    $owned = $s->fetchAll(PDO::FETCH_COLUMN);

    $pinned = json_decode((string) ($profile['selected_badges'] ?? 'null'), true);
    $share  = static fn(array $r): float => round(100 * (int) $r['holders'] / $players, 2);
    return [
        'rare_badge' => $badge ? ['id' => $badge['slug'], 'name' => $badge['name'], 'pct' => $share($badge)] : null,
        'rare_title' => $title ? ['name' => $title['name'], 'pct' => $share($title)] : null,
        'title'      => !empty($profile['title_name']) ? ['name' => $profile['title_name'], 'image' => $profile['title_image'] ?: null] : null,
        'pinned'     => is_array($pinned) ? array_slice(array_values(array_intersect($pinned, $owned)), 0, 4) : [],
        'custom_pct' => (int) round(100 * count(personadle_profile_touches($profile, $owned)) / PERSONADLE_PROFILE_TOUCHES),
    ];
}

/**
 * Amitié et défis de l'année.
 *
 * @return array<string, mixed>
 */
function personadle_recap_social(PDO $pdo, int $userId, string $from, string $to): array
{
    $one = static function (string $sql, array $params) use ($pdo): ?array {
        $s = $pdo->prepare($sql);
        $s->execute($params);
        return $s->fetch(PDO::FETCH_ASSOC) ?: null;
    };
    [$start, $end] = personadle_recap_bounds_utc($from, $to);

    $friends = $one(
        "SELECT COUNT(*) AS total, COALESCE(SUM(f.accepted_at BETWEEN ? AND ?), 0) AS made
         FROM friendships f
         JOIN users u ON u.id = IF(f.requester_id = ?, f.addressee_id, f.requester_id) AND u.is_deleted = 0
         WHERE f.status = 'accepted' AND (f.requester_id = ? OR f.addressee_id = ?)",
        [$start, $end, $userId, $userId, $userId]
    );
    // Le lien le plus fort, par XP : le rang plafonne à 10. Un ami retiré n'y a plus sa place.
    $best = $one(
        "SELECT u.pseudo, sl.`rank`, COALESCE(p.avatar_data, p.avatar_src) AS avatar
         FROM social_links sl
         JOIN users u ON u.id = IF(sl.user_a_id = ?, sl.user_b_id, sl.user_a_id) AND u.is_deleted = 0
         JOIN friendships f ON f.status = 'accepted'
              AND ((f.requester_id = sl.user_a_id AND f.addressee_id = sl.user_b_id)
                OR (f.requester_id = sl.user_b_id AND f.addressee_id = sl.user_a_id))
         LEFT JOIN profiles p ON p.user_id = u.id
         WHERE sl.user_a_id = ? OR sl.user_b_id = ?
         ORDER BY sl.xp DESC, sl.id LIMIT 1",
        [$userId, $userId, $userId]
    );
    $won = $one(
        'SELECT COUNT(*) AS n FROM challenge_wins WHERE user_id = ? AND won_at BETWEEN ? AND ?',
        [$userId, $start, $end]
    );
    $mode = $one(
        'SELECT mode FROM challenge_wins WHERE user_id = ? AND won_at BETWEEN ? AND ?
         GROUP BY mode ORDER BY COUNT(*) DESC, mode LIMIT 1',
        [$userId, $start, $end]
    );
    $sent = $one(
        "SELECT COUNT(*) AS n FROM messages WHERE sender_id = ? AND type = 'challenge' AND created_at BETWEEN ? AND ?",
        [$userId, $start, $end]
    );
    return [
        'friends'         => (int) ($friends['total'] ?? 0),
        'friends_made'    => (int) ($friends['made'] ?? 0),
        'best_friend'     => $best ? ['pseudo' => (string) $best['pseudo'], 'rank' => (int) $best['rank'], 'avatar' => $best['avatar']] : null,
        'challenges_won'  => (int) ($won['n'] ?? 0),
        'challenges_sent' => (int) ($sent['n'] ?? 0),
        'challenge_mode'  => $mode['mode'] ?? null,
    ];
}

/**
 * Classement de l'année et des semaines, par victoires en mode normal : la même mesure que
 * la page Classement. Ex æquo = même place. La semaine en cours ne compte pas encore.
 *
 * @return array{position:int, total:int, best_week:?int, podiums:int}|null null sans victoire
 */
function personadle_recap_ranking(PDO $pdo, int $userId, string $from, string $to): ?array
{
    $players = "SELECT gs.user_id, SUM(gs.result = 'win') AS wins
                FROM game_sessions gs JOIN users u ON u.id = gs.user_id AND u.is_deleted = 0
                WHERE gs.is_expert = 0 AND gs.played_date BETWEEN ? AND ?";
    $s = $pdo->prepare(
        "SELECT * FROM (
             SELECT user_id, RANK() OVER (ORDER BY wins DESC) AS position, COUNT(*) OVER () AS total
             FROM ($players GROUP BY gs.user_id HAVING wins > 0) AS par_joueur
         ) AS classes WHERE user_id = ?"
    );
    $s->execute([$from, $to, $userId]);
    $year = $s->fetch(PDO::FETCH_ASSOC);
    if (!$year) return null;

    $lastSunday = (new DateTimeImmutable('now', new DateTimeZone('Europe/Paris')))
        ->modify('Monday this week')->modify('-1 day')->format('Y-m-d');
    $s = $pdo->prepare(
        "SELECT MIN(position) AS best, COALESCE(SUM(position <= 3), 0) AS podiums FROM (
             SELECT user_id, RANK() OVER (PARTITION BY semaine ORDER BY wins DESC) AS position
             FROM (" . str_replace('SELECT gs.user_id,', 'SELECT gs.user_id, YEARWEEK(gs.played_date, 3) AS semaine,', $players) . "
                   GROUP BY gs.user_id, semaine HAVING wins > 0) AS par_semaine
         ) AS classes WHERE user_id = ?"
    );
    $s->execute([$from, min($to, $lastSunday), $userId]);
    $weeks = $s->fetch(PDO::FETCH_ASSOC) ?: [];
    return [
        'position'  => (int) $year['position'],
        'total'     => (int) $year['total'],
        'best_week' => isset($weeks['best']) ? (int) $weeks['best'] : null,
        'podiums'   => (int) ($weeks['podiums'] ?? 0),
    ];
}

/**
 * @return array<string, mixed> le bilan ; `games` = 0 quand le joueur n'a rien joué
 */
function personadle_year_recap(PDO $pdo, int $userId, int $year, string $lang = 'en', bool $own = false): array
{
    $from = "$year-01-01";
    $to   = "$year-12-31";
    $rows = static function (string $sql, array $params) use ($pdo): array {
        $s = $pdo->prepare($sql);
        $s->execute($params);
        return $s->fetchAll(PDO::FETCH_ASSOC);
    };
    $mine = [$userId, $from, $to];

    // Par mode, normal et Expert confondus (l'Expert a son propre total).
    $modes = array_map(static fn($r) => [
        'mode'  => (string) $r['mode'],
        'games' => (int) $r['games'],
        'wins'  => (int) $r['wins'],
        'expert_games' => (int) $r['expert_games'],
        'expert_wins'  => (int) $r['expert_wins'],
    ], $rows(
        "SELECT mode, COUNT(*) AS games, SUM(result = 'win') AS wins,
                SUM(is_expert = 1) AS expert_games, SUM(is_expert = 1 AND result = 'win') AS expert_wins
         FROM game_sessions WHERE user_id = ? AND played_date BETWEEN ? AND ?
         GROUP BY mode ORDER BY games DESC, wins DESC, mode",
        $mine
    ));

    $t = $rows(
        "SELECT COUNT(*) AS games, SUM(result = 'win') AS wins,
                SUM(result = 'win' AND attempts = 1) AS perfects,
                SUM(is_expert = 1 AND result = 'win') AS expert_wins,
                SUM(COALESCE(time_ms, 0)) AS time_ms, MIN(played_date) AS first_date
         FROM game_sessions WHERE user_id = ? AND played_date BETWEEN ? AND ?",
        $mine
    )[0];

    $days    = array_column($rows(
        'SELECT DISTINCT played_date FROM game_sessions
         WHERE user_id = ? AND played_date BETWEEN ? AND ? ORDER BY played_date',
        $mine
    ), 'played_date');
    $byMonth = array_fill(0, 12, 0);
    foreach ($days as $d) $byMonth[(int) substr((string) $d, 5, 2) - 1]++;

    // Personnages trouvés. En musique la cible est un titre : à part.
    $targets = $rows(
        "SELECT target_name AS name, COUNT(*) AS n
         FROM game_sessions
         WHERE user_id = ? AND played_date BETWEEN ? AND ? AND result = 'win' AND mode <> 'music'
         GROUP BY target_name ORDER BY n DESC, name LIMIT 400",
        $mine
    );
    $song = $rows(
        "SELECT target_name AS name, COUNT(*) AS n
         FROM game_sessions
         WHERE user_id = ? AND played_date BETWEEN ? AND ? AND result = 'win' AND mode = 'music'
         GROUP BY target_name ORDER BY n DESC, name LIMIT 1",
        $mine
    );

    $bounds = [$userId, ...personadle_recap_bounds_utc($from, $to)];
    $badges = $rows('SELECT COUNT(*) AS n FROM badges_unlocked WHERE user_id = ? AND unlocked_at BETWEEN ? AND ?', $bounds);
    $titles = $rows('SELECT COUNT(*) AS n FROM user_titles WHERE user_id = ? AND unlocked_at BETWEEN ? AND ?', $bounds);

    // Rang par JOURS joués, pas par parties : rejouer cinquante fois un même soir ne
    // dit rien de l'assiduité. `total` = joueurs ayant joué au moins un jour.
    $rank = $rows(
        'SELECT COUNT(*) AS total, COALESCE(SUM(d > ?), 0) AS ahead FROM (
             SELECT COUNT(DISTINCT gs.played_date) AS d
             FROM game_sessions gs JOIN users u ON u.id = gs.user_id AND u.is_deleted = 0
             WHERE gs.played_date BETWEEN ? AND ? GROUP BY gs.user_id
         ) AS par_joueur',
        [count($days), $from, $to]
    )[0];

    return [
        'year'        => $year,
        'first_date'  => $t['first_date'],
        'games'       => (int) $t['games'],
        'wins'        => (int) $t['wins'],
        'perfects'    => (int) $t['perfects'],
        'expert_wins' => (int) $t['expert_wins'],
        'time_ms'     => (int) $t['time_ms'],
        'days'        => count($days),
        'longest_run' => personadle_longest_run($days),
        'by_month'    => $byMonth,
        'modes'       => $modes,
        'targets'     => array_map(static fn($r) => ['name' => (string) $r['name'], 'n' => (int) $r['n']], $targets),
        'song'        => $song ? ['name' => (string) $song[0]['name'], 'n' => (int) $song[0]['n']] : null,
        'badges'      => (int) $badges[0]['n'],
        'titles'      => (int) $titles[0]['n'],
        'style'       => personadle_recap_style($pdo, $userId, $lang, $from, $to),
        // Réservé au joueur lui-même : un ami y est nommé, et ces calculs coûtent plus cher
        'social'      => $own ? personadle_recap_social($pdo, $userId, $from, $to) : null,
        'ranking'     => $own ? personadle_recap_ranking($pdo, $userId, $from, $to) : null,
        'rank'        => $days ? ['position' => (int) $rank['ahead'] + 1, 'total' => (int) $rank['total']] : null,
    ];
}
