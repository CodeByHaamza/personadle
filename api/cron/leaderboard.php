<?php
/**
 * api/cron/leaderboard.php — Recalcul du leaderboard_cache
 *
 * Appelé par cron Hostinger :
 *   GET https://personadle.net/api/cron/leaderboard.php
 *   Header: X-Cron-Key: <CRON_SECRET>
 *
 * Fréquence recommandée : toutes les heures.
 * Sécurité : clé secrète en header (hash_equals), aucune info sensible en réponse.
 *
 * Note : 'ever' est exclu — l'API lit directement user_stats (temps réel,
 * pas de cache). Seuls day/week/month sont alimentés ici.
 */

require_once __DIR__ . '/../bootstrap.php';
require_once __DIR__ . '/../lib/leaderboard_metrics.php';

requireCronSecret();

$pdo   = pdo();
$start = microtime(true);
$paris = new DateTimeZone('Europe/Paris');
$now   = new DateTime('now', $paris);

$modes = ['all', ...PERSONADLE_MODES];

// 'ever' exclu : l'API le calcule live depuis user_stats, jamais depuis le cache.
$periods = [
    'day'   => personadle_leaderboard_period_start('day', $now),
    'week'  => personadle_leaderboard_period_start('week', $now),
    'month' => personadle_leaderboard_period_start('month', $now),
];

$metrics = ['wins', 'winrate', 'streak', 'perfect', 'games'];

$processed = 0;
$errors    = [];

// Les deux dimensions (migration 045). L'Expert a son propre classement : autre
// pool de tirage, autre barème, et un taux de victoire sans commune mesure — les
// mélanger n'aurait décrit ni l'un ni l'autre.
$dimensions = [false, true];

$cleanStmt = $pdo->prepare("
    DELETE FROM leaderboard_cache
    WHERE mode = ? AND period = ? AND is_expert = ? AND period_start != ?
");

foreach ($modes as $mode) {
    foreach ($periods as $period => $periodStart) {
        foreach ($dimensions as $expertOnly) {
            // Purger les entrées des périodes précédentes (ex: semaine passée).
            // L'API ne les lit plus (elle filtre sur period_start) : c'est du ménage.
            //
            // `is_expert` fait partie du filtre de purge : sans lui, le passage sur
            // une dimension effacerait les lignes périmées de L'AUTRE aussi, ce qui
            // marcherait par accident aujourd'hui (les deux sont recalculées dans la
            // foulée) mais casserait à la première exécution partielle.
            try {
                $cleanStmt->execute([$mode, $period, $expertOnly ? 1 : 0, $periodStart . ' 00:00:00']);
            } catch (Throwable $e) {
                $errors[] = "cleanup $mode/$period" . ($expertOnly ? '/expert' : '') . ': ' . $e->getMessage();
            }

            foreach ($metrics as $metric) {
                // `streak` n'existe pas en Expert (cf. leaderboard_metrics.php) :
                // rien à calculer, et surtout rien à écrire en cache — une ligne
                // vide y serait indiscernable d'un cache pas encore alimenté, et
                // l'API basculerait sur le fallback live à chaque appel.
                if ($expertOnly && $metric === 'streak') continue;

                try {
                    _recalculate($pdo, $mode, $period, $periodStart, $metric, $expertOnly);
                    $processed++;
                } catch (Throwable $e) {
                    $errors[] = "$mode/$period/$metric" . ($expertOnly ? '/expert' : '') . ': ' . $e->getMessage();
                }
            }
        }
    }
}

$elapsed = round((microtime(true) - $start) * 1000);
jsonSuccess([
    'processed'  => $processed,
    'errors'     => $errors,
    'elapsed_ms' => $elapsed,
    'ran_at'     => $now->format('Y-m-d H:i:s'),
]);

// ─────────────────────────────────────────────────────────────────────────────

/**
 * Recalcule et met à jour leaderboard_cache pour un combo (mode, period, metric).
 *
 * Utilise game_sessions filtré par period_start — les scores reflètent
 * l'activité réelle de la période (jour/semaine/mois en cours), pas les
 * totaux cumulatifs de user_stats.
 *
 * 'streak' calcule la vraie série de jours consécutifs (méthode des îlots,
 * api/lib/leaderboard_metrics.php) — identique au fallback live de
 * buildPeriodLeaderboardLive, puisque les deux appellent la même fonction.
 */
function _recalculate(PDO $pdo, string $mode, string $period, string $periodStart, string $metric, bool $expertOnly = false): void
{
    $modeFilter = ($mode === 'all') ? '' : 'AND gs.mode = :mode';
    // Littéral 0/1 issu d'un bool de la boucle ci-dessus, jamais d'une entrée
    // utilisateur : ce script n'est appelable qu'avec le secret de cron.
    $expertFilter = 'AND gs.is_expert = ' . ($expertOnly ? 1 : 0);

    // ── Le classement compte des PARTIES, volontairement ─────────────────────
    // ⚠️ 2.4, lot 16 : le cache ne compte plus que les PARTIES DU JOUR (is_daily),
    // vue par défaut du classement ; « toutes les parties » (la règle ci-dessous)
    // reste une vue au choix, calculée en direct — voir
    // PERSONADLE_LEADERBOARD_DEFAULT_SCOPE (api/lib/leaderboard_metrics.php).
    // Décision produit (Hamza) : « toutes les parties comptent » vaut aussi pour le
    // classement. 100 victoires jouées dans la journée valent 100 — compter des
    // jours distincts pénaliserait le joueur assidu, qui est précisément celui que
    // le classement doit récompenser. Les axes ratio et série donnent les autres
    // angles de lecture, chacun avec sa propre règle.
    //
    // Les formules vivent dans api/lib/leaderboard_metrics.php, partagées avec
    // api/leaderboard/index.php. Elles étaient auparavant recopiées ici, avec pour
    // seul garde-fou un commentaire « doit rester identique à ». Une divergence
    // ne se serait vue qu'en comparant deux périodes entre elles — jamais sur un
    // écran isolé, puisque ce cron alimente le cache que l'endpoint relit.
    $params = [':period_start' => $periodStart];
    if ($mode !== 'all') $params[':mode'] = $mode;

    if ($metric === 'streak') {
        // La série n'est pas une agrégation : elle a sa propre requête.
        $sql = 'SELECT s.* FROM ('
            . personadle_period_streak_scores_sql($modeFilter, '', ':period_start', $expertOnly)
            . ') s JOIN users su ON su.id = s.user_id ORDER BY s.score DESC, su.pseudo ASC LIMIT 500';
    } else {
        $prior     = personadle_leaderboard_prior($pdo, $mode, $expertOnly, true);
        $scoreExpr = personadle_period_score_expr($metric, $prior);
        if ($scoreExpr === null) return; // métrique inconnue : rien à recalculer

        // Seuil de participation : le lissage bayésien donnerait la moyenne du
        // site à un joueur sans partie. Cf. api/leaderboard/index.php.
        $participation = $metric === 'winrate' ? 'AND COUNT(*) >= 1' : '';

        $sql = "
            SELECT
                gs.user_id,
                ({$scoreExpr}) AS score
            FROM game_sessions gs
            JOIN users u ON u.id = gs.user_id AND u.is_deleted = 0
            WHERE gs.played_date >= :period_start
              -- Dimension du classement (migration 045). Les deux sont calculées et
              -- stockées séparément : sans ce filtre, les parties Expert gonfleraient
              -- le classement du mode normal.
              {$expertFilter}
              -- Le cache est la vue « parties du jour » (migration 058, 2.4 lot 16) :
              -- un Rejouer n'y fait pas monter. « Toutes les parties » est calculée
              -- en direct par l'API.
              AND gs.is_daily = 1
            {$modeFilter}
            GROUP BY gs.user_id
            HAVING score IS NOT NULL AND score > 0 {$participation}
            -- Ex æquo dans le même ordre que le calcul en direct (api/leaderboard/index.php) :
            -- sinon les rangs bougeaient d'une heure à l'autre, et les flèches ▲▼ avec.
            ORDER BY score DESC, u.pseudo ASC
            LIMIT 500
        ";
    }

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    $periodStartDt = $periodStart . ' 00:00:00';

    $insert = $pdo->prepare("
        INSERT INTO leaderboard_cache
            (user_id, mode, period, metric, is_expert, score, rank_position, period_start, updated_at)
        VALUES
            (:user_id, :mode, :period, :metric, :expert, :score, :rank, :period_start, NOW())
    ");

    // Une transaction par classement : sans elle, chaque ligne attend le disque
    // (4 min 15 pour 9 400 lignes sur la préprod), et un joueur qui ouvre la page
    // pendant le calcul lit un classement à moitié réécrit.
    // On vide avant de remplir : un joueur sorti du calcul (compte supprimé, 501e, ou
    // qui n'avait que des Rejouer avant la 2.4) garderait sinon son ancien rang.
    $pdo->beginTransaction();
    try {
        $pdo->prepare('DELETE FROM leaderboard_cache WHERE mode = ? AND period = ? AND metric = ? AND is_expert = ?')
            ->execute([$mode, $period, $metric, $expertOnly ? 1 : 0]);
        foreach ($rows as $i => $row) {
            $insert->execute([
                ':user_id'      => $row['user_id'],
                ':mode'         => $mode,
                ':period'       => $period,
                ':metric'       => $metric,
                ':expert'       => $expertOnly ? 1 : 0,
                ':score'        => $row['score'],
                ':rank'         => $i + 1,
                ':period_start' => $periodStartDt,
            ]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
}
