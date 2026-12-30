<?php
/**
 * api/lib/leaderboard_metrics.php — SOURCE UNIQUE des formules de classement.
 *
 * Pourquoi ce fichier existe : `api/leaderboard/index.php` et
 * `api/cron/leaderboard.php` calculaient les MÊMES expressions SQL chacun de leur
 * côté, avec un commentaire « doit rester identique à » pour tout garde-fou. Une
 * divergence y serait passée inaperçue longtemps : le cron alimente le cache lu
 * par l'endpoint, donc un écart ne se voit qu'en comparant deux périodes entre
 * elles — jamais sur un écran isolé.
 *
 * Les deux appellent désormais ces fonctions.
 */

/**
 * Nombre de parties fictives ajoutées à chaque joueur pour lisser le ratio.
 *
 * C'est le « C » de la moyenne bayésienne (wins + C·m) / (games + C). Concrètement :
 * chaque joueur démarre avec 20 parties imaginaires jouées au taux moyen du site.
 *   - 1 victoire sur 1 partie → tiré vers la moyenne, ne peut pas être premier ;
 *   - 200 parties → les 20 fictives ne pèsent presque plus, le vrai taux ressort.
 *
 * C'est ce qui « pousse à un grand nombre de parties » sans jamais récompenser le
 * volume pour lui-même : jouer plus ne monte le ratio que si on gagne.
 *
 * Choix de la moyenne bayésienne plutôt que la borne de Wilson (ROADMAP.md) :
 * un classement dont personne ne comprend le calcul est perçu comme truqué.
 */
const PERSONADLE_RATIO_PRIOR_GAMES = 20;

/**
 * Ce que compte le classement PAR DÉFAUT (2.4, lot 16, migration 058).
 *
 *  - 'daily' : la première partie de chaque mode, chaque jour (game_sessions.is_daily)
 *    — tout le monde à armes égales, un Rejouer ne fait pas monter ;
 *  - 'all'   : toutes les parties, Rejouer compris — la règle d'avant.
 *
 * 'daily' confirmé par Hamza le 2026-12-25.
 *
 * Les deux vues restent servies (`?scope=`) ; seul le choix par défaut se règle
 * ici. Le cron met en cache la vue 'daily' ; la vue 'all' par période est
 * calculée en direct (bornée par la période, donc légère).
 */
const PERSONADLE_LEADERBOARD_DEFAULT_SCOPE = 'daily';

/**
 * Premier jour (heure de Paris) de la période en cours, 'Y-m-d' — null si inconnue.
 *
 * Partagé par le cron, qui l'écrit dans `leaderboard_cache.period_start`, et par
 * l'API, qui ne lit que ces lignes-là : entre minuit et le passage du cron, le
 * cache contient encore la veille.
 */
function personadle_leaderboard_period_start(string $period, ?DateTimeInterface $now = null): ?string
{
    $paris = DateTimeImmutable::createFromInterface($now ?? new DateTimeImmutable())
        ->setTimezone(new DateTimeZone('Europe/Paris'));

    return match ($period) {
        'day'   => $paris->format('Y-m-d'),
        'week'  => $paris->modify('monday this week')->format('Y-m-d'),
        'month' => $paris->format('Y-m-01'),
        default => null,
    };
}

/**
 * Taux de victoire moyen du site (le « m » de la formule), entre 0 et 1.
 *
 * Calculé sur les données réelles et non figé en dur : le lissage suit la
 * population de joueurs au lieu de la supposer. Une valeur figée deviendrait
 * fausse dès que la difficulté ou le public change.
 *
 * Repli à 0.5 quand il n'y a pas encore de partie (base neuve) : sans repli, la
 * formule diviserait par zéro et le classement entier disparaîtrait.
 *
 * @param string $mode 'all' ou un mode précis — la moyenne d'un mode difficile
 *                     ne doit pas servir de référence à un mode facile.
 * @param bool   $dailyOnly parties du jour seulement : la moyenne doit porter sur les
 *                     mêmes parties que les scores qu'elle lisse.
 */
function personadle_leaderboard_prior(PDO $pdo, string $mode, bool $expertOnly = false, bool $dailyOnly = false): float
{
    $where  = ['1=1'];
    $params = [];
    if ($mode !== 'all') {
        $where[]  = 'mode = ?';
        $params[] = $mode;
    }
    $where[]  = 'is_expert = ?';
    $params[] = $expertOnly ? 1 : 0;
    if ($dailyOnly) $where[] = 'is_daily = 1';

    $sql = 'SELECT AVG(CASE WHEN result = ? THEN 1 ELSE 0 END) FROM game_sessions WHERE '
        . implode(' AND ', $where);
    $stmt = $pdo->prepare($sql);
    $stmt->execute(array_merge(['win'], $params));

    $avg = $stmt->fetchColumn();
    if ($avg === null || $avg === false) return 0.5;

    $avg = (float) $avg;
    // Un taux à 0 ou 1 rendrait le lissage inopérant dans un sens ou dans l'autre.
    return max(0.01, min(0.99, $avg));
}

/**
 * Fragment SQL du ratio lissé, en POURCENTAGE (0–100, une décimale).
 *
 * Le pourcentage plutôt que la fraction : c'est ce que le front affiche déjà, et
 * `leaderboard_cache.score` est un DECIMAL(8,1) — une fraction y perdrait toute
 * sa précision au stockage.
 *
 * @param string $winsExpr  expression comptant les victoires
 * @param string $gamesExpr expression comptant les parties
 * @param float  $prior     taux moyen du site (personadle_leaderboard_prior)
 */
function personadle_ratio_expr(string $winsExpr, string $gamesExpr, float $prior): string
{
    $c = PERSONADLE_RATIO_PRIOR_GAMES;
    // %F force le point décimal quel que soit la locale — un « , » casserait le SQL.
    $m = sprintf('%.6F', $prior);

    return "ROUND((({$winsExpr}) + {$c} * {$m}) / (({$gamesExpr}) + {$c}) * 100, 1)";
}

/**
 * Expression de score pour une période (day/week/month), agrégée sur game_sessions.
 *
 * Renvoie null pour 'streak' : une série ne se calcule pas avec une simple
 * agrégation, il lui faut sa propre requête (personadle_period_streak_sql).
 * L'ancien code renvoyait le nombre de victoires en guise de série — un affichage
 * faux, assumé « approximation » en commentaire.
 */
function personadle_period_score_expr(string $metric, float $prior): ?string
{
    $wins = "SUM(CASE WHEN gs.result = 'win' THEN 1 ELSE 0 END)";

    return match ($metric) {
        'wins'    => $wins,
        'winrate' => personadle_ratio_expr($wins, 'COUNT(*)', $prior),
        'perfect' => "SUM(CASE WHEN gs.result = 'win' AND gs.attempts = 1 THEN 1 ELSE 0 END)",
        'games'   => 'COUNT(*)',
        'streak'  => null,
        default   => null,
    };
}

/**
 * Expression de score pour 'ever', agrégée sur user_stats.
 *
 * `streak` + mode 'all' lit `users.global_streak_record` et NON `MAX(us.streak_record)` :
 * la streak du joueur est GLOBALE (CLAUDE.md §7 — une seule série, tous modes
 * confondus, calculée sur les jours distincts). Prendre le maximum des records
 * par mode affichait le meilleur d'un seul mode, systématiquement inférieur ou
 * égal à la vraie série, et incohérent avec ce que le joueur lit sur son profil.
 */
function personadle_ever_score_expr(string $metric, string $mode, float $prior): ?string
{
    $all = $mode === 'all';

    return match ($metric) {
        'wins'    => $all ? 'SUM(us.wins)' : 'us.wins',
        'winrate' => personadle_ratio_expr(
            $all ? 'SUM(us.wins)'  : 'us.wins',
            $all ? 'SUM(us.games)' : 'us.games',
            $prior
        ),
        'streak'  => $all ? 'MAX(u.global_streak_record)' : 'us.streak_record',
        'perfect' => $all ? 'SUM(us.perfect_wins)' : 'us.perfect_wins',
        'games'   => $all ? 'SUM(us.games)' : 'us.games',
        default   => null,
    };
}

/**
 * Expression de score « depuis toujours » pour l'EXPERT, agrégée sur game_sessions.
 *
 * Pourquoi une fonction séparée de personadle_ever_score_expr() : celle-ci lit
 * `user_stats`, une table que le Mode Expert **n'alimente pas** du tout
 * (api/lib/game_session.php — décision de la migration 031). Un classement Expert
 * « depuis toujours » basé dessus n'afficherait donc que des zéros. La seule
 * source qui connaisse les parties Expert est `game_sessions`.
 *
 * Conséquence assumée sur la métrique `streak` : elle n'existe pas ici et la
 * fonction renvoie null. Une série se compte en jours consécutifs et l'Expert
 * n'est pas un rendez-vous quotidien — c'est un mode qu'on ouvre quand on a
 * débloqué la porte. Afficher une « série Expert » inviterait à jouer l'Expert
 * tous les jours pour ne pas la perdre, ce qui n'est pas ce que ce mode raconte.
 * L'appelant bascule alors sur un classement vide plutôt que d'inventer un
 * chiffre — l'erreur exacte que la métrique `streak` des périodes avait faite en
 * renvoyant le nombre de victoires « en approximation ».
 */
function personadle_ever_expert_score_expr(string $metric, float $prior): ?string
{
    $wins = "SUM(CASE WHEN gs.result = 'win' THEN 1 ELSE 0 END)";

    return match ($metric) {
        'wins'    => $wins,
        'winrate' => personadle_ratio_expr($wins, 'COUNT(*)', $prior),
        'perfect' => "SUM(CASE WHEN gs.result = 'win' AND gs.attempts = 1 THEN 1 ELSE 0 END)",
        'games'   => 'COUNT(*)',
        'streak'  => null, // voir docblock — volontairement absente en Expert
        default   => null,
    };
}

/**
 * Requête « plus longue série de jours consécutifs » à l'intérieur d'une fenêtre.
 *
 * Méthode des îlots (gaps and islands) : pour chaque joueur, on numérote ses
 * journées jouées puis on soustrait ce numéro à la date. Des jours consécutifs
 * donnent tous la même valeur — donc un groupe — et la taille du plus grand
 * groupe est la plus longue série.
 *
 * Les journées sont DÉDOUBLONNÉES d'abord : depuis la migration 032 un joueur
 * peut enregistrer plusieurs parties le même jour, et sans `DISTINCT` chacune
 * compterait comme une journée de série.
 *
 * Renvoie du SQL avec deux placeholders positionnels attendus dans cet ordre :
 * la date de début de fenêtre, puis à nouveau la date de début (sous-requête du
 * COUNT). L'appelant fournit `$modeFilter` et `$friendsFilter` déjà construits.
 *
 * Nécessite les fonctions fenêtre — MariaDB 10.2+ / MySQL 8.0+. La prod tourne
 * en MariaDB 10.6.
 */
function personadle_period_streak_scores_sql(
    string $modeFilter,
    string $friendsFilter,
    string $dateParam = '?',
    bool $expertOnly = false
): string {
    // `u.` est requis par $friendsFilter, qui filtre sur u.id.
    // La dimension est un littéral 0/1 calculé ici, jamais une entrée utilisateur :
    // l'appelant ne transmet qu'un bool, déjà validé en amont.
    $expert = $expertOnly ? 1 : 0;

    return "
        SELECT
            jours.user_id,
            MAX(taille)        AS score,
            SUM(nb_parties)    AS total_games
        FROM (
            SELECT
                ilots.user_id,
                COUNT(*)           AS taille,
                SUM(ilots.parties) AS nb_parties
            FROM (
                SELECT
                    d.user_id,
                    d.parties,
                    -- Jours consécutifs → même valeur de `groupe`.
                    DATE_SUB(
                        d.played_date,
                        INTERVAL ROW_NUMBER() OVER (PARTITION BY d.user_id ORDER BY d.played_date) DAY
                    ) AS groupe
                FROM (
                    SELECT gs.user_id, gs.played_date, COUNT(*) AS parties
                    FROM game_sessions gs
                    JOIN users u ON u.id = gs.user_id
                    WHERE gs.played_date >= {$dateParam}
                      AND u.is_deleted = 0
                      AND gs.is_expert = {$expert}
                      {$modeFilter}
                      {$friendsFilter}
                    GROUP BY gs.user_id, gs.played_date
                ) d
            ) ilots
            GROUP BY ilots.user_id, ilots.groupe
        ) jours
        GROUP BY jours.user_id
        HAVING score > 0
    ";
}

/**
 * Même série, sous la forme attendue par personadle_leaderboard_page_sql() :
 * id, pseudo, score, total_games, dans l'ordre du classement.
 *
 * Séparée du calcul brut ci-dessus pour que le cron (qui ne stocke que
 * `user_id` + `score`) et l'endpoint partagent exactement la même définition de
 * « série ».
 */
function personadle_period_streak_sql(string $modeFilter, string $friendsFilter, bool $expertOnly = false): string
{
    $core = personadle_period_streak_scores_sql($modeFilter, $friendsFilter, '?', $expertOnly);

    return "
        SELECT
            u.id,
            u.pseudo,
            streaks.score,
            streaks.total_games
        FROM ({$core}) streaks
        JOIN users u ON u.id = streaks.user_id
        ORDER BY streaks.score DESC, u.pseudo ASC
    ";
}

/**
 * Une page de classement : les scores d'abord, les profils ensuite.
 *
 * `$scoresSql` renvoie (id, pseudo, score, total_games), déjà trié. Le profil
 * n'est joint qu'aux joueurs de la page. Avant, `avatar_data` (157 Ko en moyenne,
 * une image en base64) était dans le GROUP BY : la base recopiait l'avatar pour
 * CHAQUE partie du joueur, et « depuis toujours » mettait 40 s sur une copie de
 * la prod (85 000 parties, 2026-12-25).
 *
 * $limit et $offset sont des entiers déjà bornés, jamais des chaînes de $_GET.
 */
function personadle_leaderboard_page_sql(string $scoresSql, int $limit, int $offset): string
{
    return "
        SELECT
            page.id,
            page.pseudo,
            pu.friend_code,
            pp.avatar_data,
            pp.avatar_border_color,
            pp.selected_badges,
            page.score,
            page.total_games
        FROM ({$scoresSql} LIMIT {$limit} OFFSET {$offset}) page
        JOIN users pu ON pu.id = page.id
        LEFT JOIN profiles pp ON pp.user_id = page.id
        ORDER BY page.score DESC, page.pseudo ASC
    ";
}
