<?php
/**
 * api/lib/holidays.php — le calendrier des fêtes d'un joueur, et l'objectif commun.
 *
 * Lu par GET /api/user/holidays (ligne « fête en cours » du profil) et par
 * GET /api/user/compendium (chapitre Fêtes). Les dates viennent du catalogue de badges :
 * rien n'est recopié ici, seule la paire badge/titre de chaque fête est déclarée.
 */

declare(strict_types=1);

require_once __DIR__ . '/condition_check.php';
require_once __DIR__ . '/validation.php'; // PERSONADLE_AVATAR_FRAMES

/** Fête → badge (il porte les dates) et titre. Mêmes identifiants que SEASONS (js/season.js). */
const PERSONADLE_HOLIDAYS = [
    'christmas'      => ['christmas_2026', 'jack_ho_ho_hee_ho'],
    'silent_night'   => ['silent_night', null],
    'first_dawn'     => ['first_dawn', null],
    'new_year'       => ['new_year_2027', 'joker_new_game_plus'],
    'community_goal' => ['power_of_bonds', null],
    'lunar_new_year' => ['lunar_new_year_2027', 'wonder_the_goat'],
    'valentine'      => ['valentine_2026', 'panther_heartbreaker'],
    'white_day'      => ['white_day', 'akihiko_three_times_over'],
    'easter'         => ['easter_2026', 'teddie_egg_hunter'],
    'golden_week'    => ['golden_week', 'ryuji_off_duty'],
    'tanabata'       => ['tanabata', 'yukari_make_a_wish'],
    'halloween'      => ['halloween', 'trick_or_hee_ho'],
];

/**
 * Les dates d'un badge de fête : celles en cours, sinon les prochaines, sinon (période
 * datée déjà finie) les dernières.
 *
 * @return array{0:string, 1:string}|null
 */
function personadle_holiday_dates(string $type, ?string $mode, DateTimeImmutable $today): ?array
{
    $period = match ($type) {
        'played_on_date'                                       => "$mode:$mode",
        'played_on_easter'                                     => 'easter',
        'played_in_period', 'played_between', 'community_goal' => $mode,
        default                                                => null,
    };
    $year  = (int) $today->format('Y');
    $range = personadle_period_in_year($period, $year);
    return $range !== null && $range[1] < $today->format('Y-m-d')
        ? personadle_period_in_year($period, $year + 1)
        : $range;
}

/**
 * Parties qui comptent pour l'objectif commun : une par joueur, par mode et par jour (normal
 * et Expert à part). Sans cette borne, un seul joueur le remplirait en rejouant.
 *
 * @param array{0:string, 1:string} $range
 */
function personadle_community_games(PDO $pdo, array $range): int
{
    $s = $pdo->prepare(
        'SELECT COUNT(DISTINCT user_id, played_date, mode, is_expert) FROM game_sessions WHERE played_date BETWEEN ? AND ?'
    );
    $s->execute($range);
    return (int) $s->fetchColumn();
}

/**
 * Fêtes en cours d'abord, puis les prochaines ; une fête finie n'apparaît que si le joueur
 * en a gardé quelque chose.
 *
 * @return list<array<string, mixed>>
 */
function personadle_holidays(PDO $pdo, int $userId, DateTimeImmutable $today): array
{
    $badgeSlugs = array_column(PERSONADLE_HOLIDAYS, 0);
    $titleSlugs = array_values(array_filter(array_column(PERSONADLE_HOLIDAYS, 1)));
    $marks      = static fn(array $list): string => implode(',', array_fill(0, count($list), '?'));

    $s = $pdo->prepare(
        'SELECT b.slug, b.condition_type, b.condition_mode, b.condition_value, bu.id IS NOT NULL AS owned
         FROM badges b LEFT JOIN badges_unlocked bu ON bu.badge_id = b.slug AND bu.user_id = ?
         WHERE b.slug IN (' . $marks($badgeSlugs) . ')'
    );
    $s->execute([$userId, ...$badgeSlugs]);
    $badges = array_column($s->fetchAll(PDO::FETCH_ASSOC), null, 'slug');

    $s = $pdo->prepare(
        'SELECT t.slug, t.image_path, t.condition_value, t.name_en, t.name_fr, t.name_es, t.name_de, t.name_it, t.name_pt,
                ut.id IS NOT NULL AS owned
         FROM titles t LEFT JOIN user_titles ut ON ut.title_id = t.id AND ut.user_id = ?
         WHERE t.slug IN (' . $marks($titleSlugs) . ')'
    );
    $s->execute([$userId, ...$titleSlugs]);
    $titles = array_column($s->fetchAll(PDO::FETCH_ASSOC), null, 'slug');

    $modesWon = $pdo->prepare(
        "SELECT COUNT(DISTINCT mode) FROM game_sessions WHERE user_id = ? AND result = 'win' AND played_date BETWEEN ? AND ?"
    );
    $played = $pdo->prepare('SELECT 1 FROM game_sessions WHERE user_id = ? AND played_date BETWEEN ? AND ? LIMIT 1');

    $day = $today->format('Y-m-d');
    $out = [];
    foreach (PERSONADLE_HOLIDAYS as $id => [$badgeSlug, $titleSlug]) {
        $b = $badges[$badgeSlug] ?? null;
        $range = $b === null ? null : personadle_holiday_dates((string) $b['condition_type'], $b['condition_mode'], $today);
        if ($b === null || $range === null) continue; // catalogue pas encore migré

        $t      = $titleSlug === null ? null : ($titles[$titleSlug] ?? null);
        $status = $day > $range[1] ? 'past' : ($day < $range[0] ? 'upcoming' : 'active');
        if ($status === 'past' && !$b['owned'] && !($t['owned'] ?? false)) continue;

        $won = 0;
        if ($t !== null && $status === 'active') {
            $modesWon->execute([$userId, ...$range]);
            $won = (int) $modesWon->fetchColumn();
        }
        $goal = null;
        if ($b['condition_type'] === 'community_goal') {
            $played->execute([$userId, ...$range]);
            $goal = [
                'count'  => $status === 'upcoming' ? 0 : personadle_community_games($pdo, $range),
                'target' => (int) $b['condition_value'],
                'joined' => (bool) $played->fetchColumn(),
            ];
        }
        $out[] = [
            'id'        => $id,
            'from'      => $range[0],
            'to'        => $range[1],
            'status'    => $status,
            'days_left' => $status === 'active' ? $today->setTime(0, 0)->diff(new DateTimeImmutable($range[1], $today->getTimezone()))->days + 1 : null,
            'badge'     => ['slug' => $badgeSlug, 'owned' => (bool) $b['owned']],
            'frame'     => array_search($badgeSlug, PERSONADLE_AVATAR_FRAMES, true) ?: null,
            'title'     => $t === null ? null : [
                'slug'         => $t['slug'],
                'image_path'   => $t['image_path'],
                'name'         => [
                    'en' => $t['name_en'], 'fr' => $t['name_fr'], 'es' => $t['name_es'],
                    'de' => $t['name_de'], 'it' => $t['name_it'], 'pt' => $t['name_pt'],
                ],
                'owned'        => (bool) $t['owned'],
                'modes_won'    => $won,
                'modes_needed' => (int) $t['condition_value'],
            ],
            'goal'      => $goal,
        ];
    }
    $order = ['active' => 0, 'upcoming' => 1, 'past' => 2];
    usort($out, static fn($a, $b) => [$order[$a['status']], $a['from'], $a['to']] <=> [$order[$b['status']], $b['from'], $b['to']]);
    return $out;
}

/**
 * L'avancement de l'objectif commun pour l'annonce Discord du matin (FR puis EN), ou null.
 * Annoncé le premier jour, chaque lundi, les trois derniers jours, et le lendemain de la fin.
 */
function personadle_goal_announcement(PDO $pdo, DateTimeImmutable $today): ?string
{
    $s = $pdo->query("SELECT condition_mode, condition_value FROM badges WHERE condition_type = 'community_goal'");
    foreach ($s->fetchAll(PDO::FETCH_ASSOC) as $b) {
        $range = personadle_dated_period($b['condition_mode']);
        if ($range === null) continue;
        $day   = $today->format('Y-m-d');
        $after = (new DateTimeImmutable($range[1]))->modify('+1 day')->format('Y-m-d');
        $last3 = (new DateTimeImmutable($range[1]))->modify('-2 days')->format('Y-m-d');
        if ($day < $range[0] || $day > $after) continue;
        if ($day !== $range[0] && $day < $last3 && $today->format('N') !== '1') continue;

        $target = (int) $b['condition_value'];
        $count  = personadle_community_games($pdo, $range);
        $fmt    = static fn(int $n, string $sep): string => number_format($n, 0, '', $sep);
        $fr     = $fmt($count, ' ') . ' / ' . $fmt($target, ' ');
        $en     = $fmt($count, ',') . ' / ' . $fmt($target, ',');
        $endFr  = (new DateTimeImmutable($range[1]))->format('d/m');
        $endEn  = (new DateTimeImmutable($range[1]))->format('M j');
        if ($count >= $target) {
            return "🇫🇷 **Objectif atteint, ensemble !** $fr parties. Tous ceux qui ont joué reçoivent le badge et son contour en ouvrant leur profil.\n"
                 . "🇬🇧 **Goal reached, together!** $en games. Everyone who played gets the badge and its frame by opening their profile.";
        }
        if ($day > $range[1]) {
            return "🇫🇷 L'objectif commun s'arrête là : $fr parties. Merci à tous ceux qui ont joué.\n"
                 . "🇬🇧 The community goal ends here: $en games. Thanks to everyone who played.";
        }
        return "🇫🇷 **Objectif commun** : $fr parties d'ici le $endFr. Une partie par mode et par jour compte, un badge et son contour pour tous si on y arrive.\n"
             . "🇬🇧 **Community goal**: $en games by $endEn. One game per mode per day counts, a badge and its frame for everyone if we make it.";
    }
    return null;
}
