<?php
/**
 * api/lib/metrics.php — les totaux exposés par GET /api/metrics, au format de Prometheus.
 *
 * Une mesure absente ne sort pas : un cron jamais passé n'a pas d'âge, et un zéro inventé
 * se lirait « il vient de passer ».
 */

declare(strict_types=1);

require_once __DIR__ . '/holidays.php';    // personadle_community_games()
require_once __DIR__ . '/social_link.php'; // personadle_paris_day_bounds_utc()
require_once __DIR__ . '/validation.php';  // PERSONADLE_MODES

/** Une clé non configurée ferme l'endpoint, même à qui envoie une clé vide. */
function personadle_metrics_key_ok(string $expected, string $given): bool
{
    return $expected !== '' && hash_equals($expected, $given);
}

/**
 * @param string|null $day Jour du jeu (Paris, AAAA-MM-JJ). Par défaut : aujourd'hui.
 * @return array<string, array{help:string, values:list<array{0:array<string,string>, 1:int|float}>}>
 */
function personadle_metrics_collect(PDO $pdo, ?string $day = null): array
{
    $day     ??= (new DateTimeImmutable('now', new DateTimeZone('Europe/Paris')))->format('Y-m-d');
    $before    = static fn(int $days): string => (new DateTimeImmutable($day))->modify("-$days day")->format('Y-m-d');
    $yesterday = $before(1);
    $row = static function (string $sql, array $params = []) use ($pdo): array {
        $s = $pdo->prepare($sql);
        $s->execute($params);
        return $s->fetch(PDO::FETCH_ASSOC) ?: [];
    };

    $out = [];
    $add = static function (string $name, string $help, int|float|string|null $value, array $labels = []) use (&$out): void {
        if ($value === null) return;
        $out[$name]['help']     = $help;
        $out[$name]['values'][] = [$labels, is_string($value) ? (float) $value : $value];
    };

    // ── Parties : aujourd'hui et hier, chaque mode sorti même à zéro ─────────
    $games = [];
    foreach ([$day, $yesterday] as $d) {
        foreach (PERSONADLE_MODES as $mode) {
            $games[$d][$mode] = [0 => ['n' => 0, 'wins' => 0], 1 => ['n' => 0, 'wins' => 0]];
        }
    }
    $s = $pdo->prepare(
        "SELECT played_date, mode, is_expert, COUNT(*) AS n, SUM(result = 'win') AS wins
         FROM game_sessions WHERE played_date IN (?, ?) GROUP BY played_date, mode, is_expert"
    );
    $s->execute([$day, $yesterday]);
    foreach ($s->fetchAll(PDO::FETCH_ASSOC) as $r) {
        if (!isset($games[$r['played_date']][$r['mode']])) continue;
        $games[$r['played_date']][$r['mode']][(int) $r['is_expert']] = ['n' => (int) $r['n'], 'wins' => (int) $r['wins']];
    }
    foreach ($games as $d => $modes) {
        foreach ($modes as $mode => $variants) {
            foreach ($variants as $expert => $c) {
                $labels = ['day' => $d === $day ? 'today' : 'yesterday', 'mode' => $mode, 'variant' => $expert ? 'expert' : 'normal'];
                $add('personadle_games', 'Parties enregistrées, par jour de Paris.', $c['n'], $labels);
                $add('personadle_wins', 'Parties gagnées, par jour de Paris.', $c['wins'], $labels);
            }
        }
    }

    // ── Joueurs ──────────────────────────────────────────────────────────────
    $players = $row(
        'SELECT COUNT(DISTINCT CASE WHEN played_date = ? THEN user_id END) AS today,
                COUNT(DISTINCT CASE WHEN played_date = ? THEN user_id END) AS yesterday,
                COUNT(DISTINCT CASE WHEN played_date > ? THEN user_id END) AS week,
                COUNT(DISTINCT user_id) AS month
         FROM game_sessions WHERE played_date > ? AND played_date <= ?',
        [$day, $yesterday, $before(7), $before(30), $day]
    );
    foreach (['today' => 'today', 'yesterday' => 'yesterday', 'week' => '7d', 'month' => '30d'] as $col => $window) {
        $add('personadle_players', 'Comptes ayant joué au moins une partie.', (int) $players[$col], ['window' => $window]);
    }
    [$from, $to] = personadle_paris_day_bounds_utc($day);
    $accounts = $row(
        'SELECT COUNT(*) AS n, COALESCE(SUM(created_at >= ? AND created_at < ?), 0) AS created FROM users WHERE is_deleted = 0',
        [$from, $to]
    );
    $add('personadle_accounts', 'Comptes existants.', (int) $accounts['n']);
    $add('personadle_accounts_created_today', 'Comptes créés aujourd\'hui.', (int) $accounts['created']);
    $add('personadle_badges_unlocked_today', 'Badges obtenus aujourd\'hui.', (int) $row(
        'SELECT COUNT(*) AS n FROM badges_unlocked WHERE unlocked_at >= ? AND unlocked_at < ?',
        [$from, $to]
    )['n']);

    // ── Journal des erreurs, 24 h ────────────────────────────────────────────
    $log = $row(
        "SELECT COALESCE(SUM(level = 'error'), 0) AS error,
                COALESCE(SUM(level = 'warning' AND message LIKE 'Client JS: %'), 0) AS client_js,
                COALESCE(SUM(level = 'warning' AND message LIKE 'Daily target mismatch%'), 0) AS target_mismatch,
                COALESCE(SUM(level = 'warning' AND message NOT LIKE 'Client JS: %' AND message NOT LIKE 'Daily target mismatch%'), 0) AS warning
         FROM error_log WHERE created_at > UTC_TIMESTAMP() - INTERVAL 24 HOUR"
    );
    foreach (['error', 'client_js', 'target_mismatch', 'warning'] as $kind) {
        $add('personadle_log_24h', 'Lignes du journal d\'erreurs sur 24 heures.', (int) $log[$kind], ['kind' => $kind]);
    }

    // ── Crons : depuis combien de temps le dernier passage réussi ────────────
    $help = 'Secondes depuis le dernier passage réussi.';
    $add('personadle_cron_age_seconds', $help, $row(
        'SELECT TIMESTAMPDIFF(SECOND, MAX(updated_at), UTC_TIMESTAMP()) AS age FROM leaderboard_cache'
    )['age'], ['cron' => 'leaderboard']);
    foreach (['discord_daily' => 'cron-discord-daily', 'discord_weekly' => 'cron-discord-weekly'] as $cron => $source) {
        $add('personadle_cron_age_seconds', $help, $row(
            "SELECT TIMESTAMPDIFF(SECOND, MAX(created_at), UTC_TIMESTAMP()) AS age FROM error_log
             WHERE level = 'info' AND JSON_UNQUOTE(JSON_EXTRACT(context, '$.source')) = ?",
            [$source]
        )['age'], ['cron' => $cron]);
    }
    $add('personadle_deletions_overdue', 'Demandes de suppression non traitées après 31 jours.', (int) $row(
        'SELECT COUNT(*) AS n FROM deletion_requests WHERE processed_at IS NULL AND requested_at < UTC_TIMESTAMP() - INTERVAL 31 DAY'
    )['n']);

    // ── Objectif commun ──────────────────────────────────────────────────────
    $goals = $pdo->query("SELECT slug, condition_mode, condition_value FROM badges WHERE condition_type = 'community_goal'");
    foreach ($goals ? $goals->fetchAll(PDO::FETCH_ASSOC) : [] as $g) {
        $range = explode(':', (string) $g['condition_mode']);
        if (count($range) !== 2) continue;
        $add('personadle_goal_games', 'Parties qui comptent pour l\'objectif commun.', personadle_community_games($pdo, [$range[0], $range[1]]), ['badge' => $g['slug']]);
        $add('personadle_goal_target', 'Parties à atteindre pour l\'objectif commun.', (int) $g['condition_value'], ['badge' => $g['slug']]);
    }

    // Hostinger change de version sans prévenir (MariaDB 11.8 → 12.3 en décembre 2026)
    $add('personadle_info', 'Versions servies ; la valeur vaut toujours 1.', 1, [
        'php'     => PHP_VERSION,
        'mariadb' => (string) $row('SELECT VERSION() AS v')['v'],
    ]);

    return $out;
}

/** @param array<string, array{help:string, values:list<array{0:array<string,string>, 1:int|float}>}> $metrics */
function personadle_metrics_render(array $metrics): string
{
    $text = '';
    foreach ($metrics as $name => $m) {
        $text .= "# HELP $name {$m['help']}\n# TYPE $name gauge\n";
        foreach ($m['values'] as [$labels, $value]) {
            $pairs = [];
            foreach ($labels as $k => $v) {
                $pairs[] = $k . '="' . strtr($v, ['\\' => '\\\\', '"' => '\\"', "\n" => '\\n']) . '"';
            }
            $text .= $name . ($pairs ? '{' . implode(',', $pairs) . '}' : '') . " $value\n";
        }
    }
    return $text;
}
