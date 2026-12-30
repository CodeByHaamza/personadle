<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/../../api/lib/metrics.php';
require_once __DIR__ . '/../../api/lib/game_session.php';
require_once __DIR__ . '/../../api/lib/streak_recovery.php';
require_once __DIR__ . '/../../api/lib/social_link_interaction.php';
require_once __DIR__ . '/../../api/lib/error_log.php';
require_once __DIR__ . '/../../api/lib/client_errors.php';
require_once __DIR__ . '/../../api/lib/admin_audit.php';
require_once __DIR__ . '/../../api/lib/deletion_requests.php';
require_once __DIR__ . '/../../api/lib/moderation.php';

/**
 * Tests d'INTÉGRATION sur la vraie base MariaDB (Docker).
 *
 * Vérifie les contraintes/comportements SQL critiques que les tests de logique
 * pure ne couvrent pas : unicité, CHECK, FK cascade, anti-doublon des sessions.
 *
 * - Se connecte au conteneur Docker (127.0.0.1:3307 par défaut, surchargeable
 *   par variables d'env DB_TEST_*).
 * - Chaque test tourne dans une TRANSACTION annulée en tearDown → aucune
 *   pollution de la base de dev.
 * - Si la base n'est pas joignable (pas de Docker, CI sans MySQL), tous les
 *   tests sont SKIPPÉS — la suite reste verte.
 *
 * Lancer :  make up  (DB en route)  puis  make test-php
 */
final class DatabaseIntegrationTest extends TestCase
{
    private static ?PDO $pdo = null;
    private static ?string $skipReason = null;

    public static function setUpBeforeClass(): void
    {
        if (!extension_loaded('pdo_mysql')) {
            self::$skipReason = 'extension pdo_mysql absente';
            return;
        }
        $host = getenv('DB_TEST_HOST') ?: '127.0.0.1';
        $port = getenv('DB_TEST_PORT') ?: '3307';
        $name = getenv('DB_TEST_NAME') ?: 'personadle_db';
        $user = getenv('DB_TEST_USER') ?: 'root';
        $pass = getenv('DB_TEST_PASS') ?: 'rootpassword';

        try {
            self::$pdo = new PDO(
                "mysql:host=$host;port=$port;dbname=$name;charset=utf8mb4",
                $user,
                $pass,
                [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_TIMEOUT => 3]
            );
        } catch (Throwable $e) {
            self::$skipReason = "DB injoignable ($host:$port) — lance `make up`";
        }
    }

    protected function setUp(): void
    {
        if (self::$skipReason !== null) {
            $this->markTestSkipped(self::$skipReason);
        }
        self::$pdo->beginTransaction();
    }

    protected function tearDown(): void
    {
        if (self::$pdo !== null && self::$pdo->inTransaction()) {
            self::$pdo->rollBack(); // annule toute écriture du test
        }
    }

    // ── Helpers ──────────────────────────────────────────────────────────────
    private function makeUser(string $suffix = ''): int
    {
        $rnd = substr(md5(uniqid('', true)), 0, 6);
        $code = strtoupper(substr($rnd, 0, 8) . 'TST'); // 8+ chars, unique
        $stmt = self::$pdo->prepare(
            'INSERT INTO users (email, pseudo, password_hash, friend_code, lang)
             VALUES (?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            "phpunit_{$rnd}{$suffix}@test.local",
            "phpunit_{$rnd}{$suffix}",
            'x',
            substr($code, 0, 8),
            'en',
        ]);
        return (int) self::$pdo->lastInsertId();
    }

    // ── Tests ────────────────────────────────────────────────────────────────


    public function testUserEmailIsUnique(): void
    {
        $rnd = substr(md5(uniqid('', true)), 0, 6);
        $email = "dup_{$rnd}@test.local";
        $ins = self::$pdo->prepare(
            'INSERT INTO users (email, pseudo, password_hash, friend_code, lang) VALUES (?, ?, "x", ?, "en")'
        );
        $ins->execute([$email, "pa_{$rnd}", strtoupper(substr($rnd, 0, 6) . 'AA')]);

        $this->expectException(PDOException::class);
        $ins->execute([$email, "pb_{$rnd}", strtoupper(substr($rnd, 0, 6) . 'BB')]); // même email
    }

    public function testUserPseudoIsUnique(): void
    {
        $rnd = substr(md5(uniqid('', true)), 0, 6);
        $pseudo = "dup_pseudo_{$rnd}";
        $ins = self::$pdo->prepare(
            'INSERT INTO users (email, pseudo, password_hash, friend_code, lang) VALUES (?, ?, "x", ?, "en")'
        );
        $ins->execute(["a_{$rnd}@test.local", $pseudo, strtoupper(substr($rnd, 0, 6) . 'CC')]);

        $this->expectException(PDOException::class);
        $ins->execute(["b_{$rnd}@test.local", $pseudo, strtoupper(substr($rnd, 0, 6) . 'DD')]);
    }

    public function testSocialLinkRequiresOrderedUserIds(): void
    {
        $u1 = $this->makeUser('a');
        $u2 = $this->makeUser('b');
        $hi = max($u1, $u2);
        $lo = min($u1, $u2);

        $this->expectException(PDOException::class); // chk_sl_order : user_a_id < user_b_id
        self::$pdo->prepare('INSERT INTO social_links (user_a_id, user_b_id, `rank`, xp) VALUES (?, ?, 1, 0)')
            ->execute([$hi, $lo]); // ordre inversé → CHECK échoue
    }

    public function testSocialLinkRankIsBounded(): void
    {
        $u1 = $this->makeUser('a');
        $u2 = $this->makeUser('b');

        $this->expectException(PDOException::class); // chk_sl_rank : 1..10
        self::$pdo->prepare('INSERT INTO social_links (user_a_id, user_b_id, `rank`, xp) VALUES (?, ?, 11, 0)')
            ->execute([min($u1, $u2), max($u1, $u2)]);
    }

    public function testUsersTableHasColumnsUsedByCode(): void
    {
        // Garde-fou anti-dérive : bdd_mysql.sql (schéma Docker) doit contenir les
        // colonnes que le code utilise — sinon login.php & co plantent en Fatal error.
        $cols = self::$pdo->query(
            "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users'"
        )->fetchAll(PDO::FETCH_COLUMN);

        foreach ([
            'is_admin', 'is_banned', 'pseudo_locked', 'streak_recovered_at',
            'global_streak', 'global_streak_record', 'global_streak_date',
        ] as $required) {
            $this->assertContains($required, $cols, "Colonne users.$required manquante (schéma périmé ?)");
        }
    }

    public function testLeaderboardCacheHasExpertDimension(): void
    {
        // Garde-fou anti-dérive (migration 045) : api/cron/leaderboard.php écrit
        // is_expert et api/leaderboard/index.php filtre dessus. La PR qui a introduit
        // la colonne avait mis à jour la migration mais pas bdd_mysql.sql : sur une
        // base neuve (Docker, CI, nouveau contributeur) le classement day/week/month
        // plantait en Fatal PDOException — le normal compris, pas seulement l'Expert.
        // Aucun test n'exerçait leaderboard_cache, celui-ci comble le trou.
        $cols = self::$pdo->query(
            "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'leaderboard_cache'"
        )->fetchAll(PDO::FETCH_COLUMN);
        $this->assertContains('is_expert', $cols, 'Colonne leaderboard_cache.is_expert manquante (schéma périmé ?)');

        $uq = self::$pdo->query(
            "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.STATISTICS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'leaderboard_cache'
               AND INDEX_NAME = 'uq_leaderboard' ORDER BY SEQ_IN_INDEX"
        )->fetchAll(PDO::FETCH_COLUMN);
        $this->assertContains('is_expert', $uq, 'uq_leaderboard doit inclure is_expert, sinon les deux dimensions s\'écrasent');

        // Et le chemin d'écriture du cron passe réellement : une ligne par dimension
        // pour le même (user, mode, period, metric, period_start).
        $userId = $this->makeUser('lb');
        $ins = self::$pdo->prepare(
            'INSERT INTO leaderboard_cache (user_id, mode, period, metric, is_expert, score, rank_position, period_start)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $ins->execute([$userId, 'all', 'week', 'wins', 0, 5, 1, '2026-09-14 00:00:00']);
        $ins->execute([$userId, 'all', 'week', 'wins', 1, 2, 1, '2026-09-14 00:00:00']);
        $n = self::$pdo->prepare('SELECT COUNT(*) FROM leaderboard_cache WHERE user_id = ?');
        $n->execute([$userId]);
        $this->assertSame(2, (int) $n->fetchColumn(), 'normal et Expert doivent coexister pour la même clé');
    }

    // ── Conditions du lot 2026-09-18 (migration 046) — api/lib/condition_check.php ──

    /** Insère une victoire pour `$target` dans `$mode` (dimension `$isExpert`). */
    private function winTarget(int $userId, string $mode, string $target, int $isExpert = 0, int $attempts = 2): void
    {
        self::$pdo->prepare(
            'INSERT INTO game_sessions
                 (user_id, mode, is_expert, client_session_id, played_date, target_name, result, attempts)
             VALUES (?, ?, ?, ?, CURDATE(), ?, ?, ?)'
        )->execute([$userId, $mode, $isExpert, bin2hex(random_bytes(8)) . '-' . bin2hex(random_bytes(2)), $target, 'win', $attempts]);
    }

    public function testTargetSetIsMetOnlyWhenEveryRequirementIsWon(): void
    {
        require_once __DIR__ . '/../../api/lib/condition_check.php';
        $u = $this->makeUser('ts');

        // Shujin Outlaws : l'AOA Wonder Shujin + Ren ET Wonder en Silhouette.
        $this->assertFalse(personadle_target_set_met(self::$pdo, $u, 'shujin_outlaws'));
        $this->winTarget($u, 'alloutattack', 'Wonder Shujin ( Nagisa Kamishiro )');
        $this->winTarget($u, 'silhouette', 'Ren Amamiya');
        $this->assertFalse(personadle_target_set_met(self::$pdo, $u, 'shujin_outlaws'), 'il manque Wonder en Silhouette');
        // Le trouver dans un AUTRE mode ne compte pas
        $this->winTarget($u, 'classic', 'Nagisa Kamishiro');
        $this->assertFalse(personadle_target_set_met(self::$pdo, $u, 'shujin_outlaws'), 'Classique ≠ Silhouette');
        // Un abandon sur la bonne cible ne compte pas non plus
        self::$pdo->prepare(
            'INSERT INTO game_sessions (user_id, mode, is_expert, client_session_id, played_date, target_name, result, attempts)
             VALUES (?, ?, 0, ?, CURDATE(), ?, ?, 5)'
        )->execute([$u, 'silhouette', bin2hex(random_bytes(8)), 'Nagisa Kamishiro', 'giveup']);
        $this->assertFalse(personadle_target_set_met(self::$pdo, $u, 'shujin_outlaws'), 'un give-up ne compte pas');
        $this->winTarget($u, 'silhouette', 'Nagisa Kamishiro');
        $this->assertTrue(personadle_target_set_met(self::$pdo, $u, 'shujin_outlaws'));

        // Une clé d'ensemble inconnue est fail-closed
        $this->assertFalse(personadle_target_set_met(self::$pdo, $u, 'ensemble_qui_nexiste_pas'));

        // La même victoire répétée ne compte qu'une fois (DISTINCT)
        $this->winTarget($u, 'alloutattack', 'Joker Starlight ( Ren Amamiya )');
        $this->winTarget($u, 'alloutattack', 'Joker Starlight ( Ren Amamiya )');
        $this->winTarget($u, 'alloutattack', 'Joker Starlight ( Ren Amamiya )');
        $this->assertFalse(personadle_target_set_met(self::$pdo, $u, 'starlight_trio'), '3 fois Joker ≠ le trio');
        $this->winTarget($u, 'alloutattack', 'Panther Starlight ( Ann Takamaki )');
        $this->winTarget($u, 'alloutattack', 'Mona Starlight ( Morgana )');
        $this->assertTrue(personadle_target_set_met(self::$pdo, $u, 'starlight_trio'));
    }

    public function testGoBeyondRequiresBothDimensionsAndEverySong(): void
    {
        require_once __DIR__ . '/../../api/lib/condition_check.php';
        $u = $this->makeUser('gb');
        foreach ([
            'Wonder ( Nagisa Kamishiro )', 'Wonder Chinese New Year ( Nagisa Kamishiro )',
            'Wonder Velvet ( Nagisa Kamishiro )', 'Wonder Summer ( Nagisa Kamishiro )',
            'Wonder Shujin ( Nagisa Kamishiro )',
        ] as $aoa) $this->winTarget($u, 'alloutattack', $aoa);
        $this->winTarget($u, 'classic', 'Nagisa Kamishiro');
        $this->winTarget($u, 'emoji', 'Nagisa Kamishiro');
        $this->winTarget($u, 'personae', 'Nagisa Kamishiro', 0);
        $songs = ['Ambitions and Visions', 'Arial Of The Soul', 'Fatal Desire', 'Last Strike',
                  'Seize the Light', 'Shadow Loop', 'Wake Up Your Hero', 'Wonder Light', 'Show Stealer'];
        foreach ($songs as $t) $this->winTarget($u, 'music', $t, 0);
        foreach (array_diff($songs, ['Arial Of The Soul', 'Show Stealer']) as $t) $this->winTarget($u, 'music', $t, 1);
        $this->assertFalse(personadle_target_set_met(self::$pdo, $u, 'wonder_go_beyond'), 'il manque Personae Expert et Show Stealer en Expert');

        $this->winTarget($u, 'personae', 'Nagisa Kamishiro', 1);
        $this->assertFalse(personadle_target_set_met(self::$pdo, $u, 'wonder_go_beyond'), 'il manque Show Stealer en Expert');
        $this->winTarget($u, 'music', 'Show Stealer', 1);
        $this->assertTrue(personadle_target_set_met(self::$pdo, $u, 'wonder_go_beyond'));
    }

    public function testPersona3TitlesOnlyCountExpertWins(): void
    {
        require_once __DIR__ . '/../../api/lib/condition_check.php';
        $u = $this->makeUser('p3');
        // En normal : les badges, jamais les titres.
        foreach (['classic', 'emoji', 'silhouette', 'alloutattack'] as $mode) $this->winTarget($u, $mode, 'Elizabeth', 0);
        $this->winTarget($u, 'alloutattack', 'Wonder SEES ( Nagisa Kamishiro )', 0);
        $this->assertTrue(personadle_target_set_met(self::$pdo, $u, 'beyond_the_velvet_door'));
        $this->assertFalse(personadle_target_set_met(self::$pdo, $u, 'elizabeth_expert'));
        $this->assertFalse(personadle_target_set_met(self::$pdo, $u, 'wonder_sees_expert'));
        $this->assertFalse(personadle_target_set_met(self::$pdo, $u, 'velvet_trial'), 'les jumelles manquent');

        $this->winTarget($u, 'classic', 'Elizabeth', 1);
        $this->winTarget($u, 'silhouette', 'Elizabeth', 1);
        $this->assertFalse(personadle_target_set_met(self::$pdo, $u, 'elizabeth_expert'), "il manque l'All-Out Attack");
        $this->winTarget($u, 'alloutattack', 'Elizabeth', 1);
        $this->winTarget($u, 'alloutattack', 'Wonder SEES ( Nagisa Kamishiro )', 1);
        $this->assertTrue(personadle_target_set_met(self::$pdo, $u, 'elizabeth_expert'));
        $this->assertTrue(personadle_target_set_met(self::$pdo, $u, 'wonder_sees_expert'));

        $this->winTarget($u, 'alloutattack', 'Caroline & Justine', 0);
        $this->assertFalse(personadle_target_set_met(self::$pdo, $u, 'velvet_trial'), 'les jumelles en Silhouette manquent');
        $this->winTarget($u, 'silhouette', 'Caroline & Justine', 0);
        $this->assertTrue(personadle_target_set_met(self::$pdo, $u, 'velvet_trial'));
    }

    public function testEveryTargetSetNameExistsInTheDailyPools(): void
    {
        // Les noms des ensembles sont des target_name EXACTS : un personnage renommé
        // dans un dataset rendrait le badge indébloquable en silence. Les pools
        // exportés (api/data/daily_pools.json) sont le reflet des datasets.
        require_once __DIR__ . '/../../api/lib/condition_check.php';
        $pools = json_decode(file_get_contents(__DIR__ . '/../../api/data/daily_pools.json'), true);
        $known = [
            'alloutattack' => $pools['alloutattack']['pool'],
            'classic'      => $pools['classic']['pool'],
            'emoji'        => $pools['emoji']['pool'],
            'silhouette'   => $pools['silhouette']['pool'],
            'music'        => $pools['music']['pool'],
            'personae'     => array_map(fn ($e) => $e['user'], $pools['personae']['pool']),
        ];
        foreach (PERSONADLE_TARGET_SETS as $key => $reqs) {
            foreach ($reqs as [$mode, , $names, $min]) {
                $this->assertArrayHasKey($mode, $known, "$key : mode inconnu $mode");
                $this->assertLessThanOrEqual(count($names), $min, "$key/$mode : minimum > nombre de noms");
                foreach ($names as $n) {
                    $this->assertContains($n, $known[$mode], "$key : « $n » n'existe pas dans le pool $mode");
                }
            }
        }
    }

    public function testExpertPerfectWinsCountOnlyExpertFirstTryWins(): void
    {
        require_once __DIR__ . '/../../api/lib/condition_check.php';
        $u = $this->makeUser('dw');
        $this->winTarget($u, 'classic', 'A', 1, 1);
        $this->winTarget($u, 'classic', 'B', 1, 1);
        $this->winTarget($u, 'classic', 'C', 1, 2); // Expert, 2 essais
        $this->winTarget($u, 'classic', 'D', 0, 1); // normal, 1 essai
        $this->winTarget($u, 'emoji',   'E', 1, 1); // autre mode
        $this->assertSame(2, personadle_count_expert_perfect_wins(self::$pdo, $u, 'classic'));
        $this->assertFalse(personadle_verify_condition(self::$pdo, $u, 'mode_expert_perfect_wins', 'classic', 3));
        $this->winTarget($u, 'classic', 'F', 1, 1);
        $this->assertTrue(personadle_verify_condition(self::$pdo, $u, 'mode_expert_perfect_wins', 'classic', 3));
    }

    /**
     * Ami accepté + lien social au rang voulu + avatars posés. `$mySrc`/`$theirSrc` :
     * portrait galerie d'origine (profiles.avatar_src, 052) quand l'avatar est recadré.
     */
    private function makeSameEnergyPair(
        string $myAvatar, ?string $theirAvatar, int $rank, ?string $mySrc = null, ?string $theirSrc = null
    ): array {
        $me = $this->makeUser('se1');
        $them = $this->makeUser('se2');
        self::$pdo->prepare('INSERT INTO friendships (requester_id, addressee_id, status) VALUES (?, ?, ?)')
            ->execute([$them, $me, 'accepted']); // je suis le DESTINATAIRE : les deux sens doivent marcher
        $stmt = self::$pdo->prepare('SELECT get_or_create_social_link(?, ?)');
        $stmt->execute([min($me, $them), max($me, $them)]);
        $linkId = (int) $stmt->fetchColumn();
        self::$pdo->prepare('UPDATE social_links SET `rank` = ? WHERE id = ?')->execute([$rank, $linkId]);
        // makeUser() ne crée pas de ligne profiles (register.php le fait en prod) : on la pose.
        $up = self::$pdo->prepare(
            'INSERT INTO profiles (user_id, avatar_data, avatar_src) VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE avatar_data = VALUES(avatar_data), avatar_src = VALUES(avatar_src)'
        );
        $up->execute([$me, $myAvatar, $mySrc]);
        $up->execute([$them, $theirAvatar, $theirSrc]);
        return [$me, $them];
    }

    public function testSameEnergySurvivesTheCropThanksToAvatarSrc(): void
    {
        require_once __DIR__ . '/../../api/lib/condition_check.php';
        $png = 'data:image/png;base64,iVBORw0KGgo=';

        // Les deux ont recadré leur portrait : avatar_data n'est plus qu'un PNG, mais
        // avatar_src dit qui est porté (052). C'était LE cas courant : la fenêtre de
        // recadrage s'ouvre dès qu'on choisit un portrait.
        [$me, $them] = $this->makeSameEnergyPair($png, $png, 5, '../img/avatar/chiesatonaka_revivale.jpg', '../img/avatar/Arai2.png');
        $this->assertSame([$them], personadle_same_energy_partners(self::$pdo, $me));
        $this->assertSame([$me], personadle_same_energy_partners(self::$pdo, $them));

        // Un seul recadré, l'autre porte le chemin galerie tel quel → mixte OK
        [$me2, $them2] = $this->makeSameEnergyPair($png, '../img/avatar/chie_satonaka_icon.jpg', 6, '../img/avatar/Arai.png');
        $this->assertSame([$them2], personadle_same_energy_partners(self::$pdo, $me2));

        // Recadré AVANT la 052 (avatar_src inconnu) : rien à faire côté serveur, le
        // joueur re-choisit son portrait une fois — limite documentée de la reprise.
        [$me3] = $this->makeSameEnergyPair($png, '../img/avatar/Arai.png', 6);
        $this->assertSame([], personadle_same_energy_partners(self::$pdo, $me3));
    }

    public function testSameEnergyNeedsRankFiveAndTheRightPairInEitherDirection(): void
    {
        require_once __DIR__ . '/../../api/lib/condition_check.php';
        // Moi en Arai, l'ami en Chie (version PQ), rang 5 → paire des deux côtés
        [$me, $them] = $this->makeSameEnergyPair('../img/avatar/Arai.png', '../img/avatar/chie_pq.jpg', 5);
        $this->assertSame([$them], personadle_same_energy_partners(self::$pdo, $me));
        $this->assertSame([$me], personadle_same_energy_partners(self::$pdo, $them), 'symétrique : l\'ami voit la paire aussi');
        $this->assertTrue(personadle_verify_condition(self::$pdo, $me, 'same_energy', null, null));

        // Rang 4 → non
        [$me4] = $this->makeSameEnergyPair('../img/avatar/Arai2.png', '../img/avatar/Chie.jpg', 4);
        $this->assertSame([], personadle_same_energy_partners(self::$pdo, $me4));

        // Les deux en Chie → non (il faut une Arai ET une Chie)
        [$me2] = $this->makeSameEnergyPair('../img/avatar/Chie.jpg', '../img/avatar/Chie2.jpg', 7);
        $this->assertSame([], personadle_same_energy_partners(self::$pdo, $me2));

        // Avatar personnalisé (data URL) ou absent → non
        [$me3] = $this->makeSameEnergyPair('data:image/png;base64,AAAA', '../img/avatar/Arai.png', 9);
        $this->assertSame([], personadle_same_energy_partners(self::$pdo, $me3));
        [$me5] = $this->makeSameEnergyPair('../img/avatar/Arai.png', null, 9);
        $this->assertSame([], personadle_same_energy_partners(self::$pdo, $me5));
    }

    public function testSameEnergyAvatarFilesExistInTheGallery(): void
    {
        require_once __DIR__ . '/../../api/lib/condition_check.php';
        foreach (PERSONADLE_SAME_ENERGY_AVATARS as $who => $files) {
            foreach ($files as $f) {
                $this->assertFileExists(__DIR__ . "/../../img/avatar/$f", "$who : $f absent de img/avatar/");
            }
        }
    }

    public function testMessagesTableHasChallengeColumns(): void
    {
        // Garde-fou anti-dérive : api/messages/index.php écrit/relit ces colonnes
        // (challenge_target ajoutée par migration 023 — défi à cible dédiée).
        $cols = self::$pdo->query(
            "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'messages'"
        )->fetchAll(PDO::FETCH_COLUMN);

        foreach ([
            'challenge_mode', 'challenge_score', 'challenge_date',
            'challenge_filters', 'challenge_target',
        ] as $required) {
            $this->assertContains($required, $cols, "Colonne messages.$required manquante (schéma périmé ?)");
        }
    }

    public function testCriticalTablesExist(): void
    {
        // Contrat de schéma : toute table utilisée par le code doit exister dans
        // bdd_mysql.sql (chargé par Docker). Garde-fou contre la dérive Docker↔code
        // (cf. social_link_rankup_notifs qui manquait → notif rank-up cassée).
        $tables = self::$pdo->query(
            "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE()"
        )->fetchAll(PDO::FETCH_COLUMN);

        $required = [
            'users', 'profiles', 'user_stats', 'game_sessions',
            'badges', 'badges_unlocked', 'titles', 'user_titles',
            'friendships', 'social_links', 'social_link_ranks',
            'social_link_interactions', 'social_link_rankup_notifs', 'leaderboard_cache',
            'messages', 'wallpapers', 'user_wallpapers', 'deletion_requests',
            'event_codes', 'event_codes_redeemed', 'rate_limits', 'error_log',
            'admin_audit_log',
        ];
        foreach ($required as $t) {
            $this->assertContains($t, $tables, "Table '$t' manquante (schéma Docker périmé ?)");
        }
    }

    public function testDeletingUserCascadesToStats(): void
    {
        $uid = $this->makeUser();
        self::$pdo->prepare('INSERT INTO user_stats (user_id, mode) VALUES (?, "classic")')->execute([$uid]);

        $count = fn() => (int) self::$pdo->query("SELECT COUNT(*) FROM user_stats WHERE user_id = $uid")->fetchColumn();
        $this->assertSame(1, $count());

        self::$pdo->prepare('DELETE FROM users WHERE id = ?')->execute([$uid]);
        $this->assertSame(0, $count(), 'ON DELETE CASCADE doit purger user_stats');
    }

    /**
     * Complète testDeletingUserCascadesToStats() : le hard delete admin
     * (DELETE /api/admin/users/:id) doit purger TOUTES les tables liées, pas
     * seulement user_stats — sinon des lignes orphelines subsistent (badges_unlocked,
     * profiles) après suppression "définitive" d'un compte.
     */
    public function testDeletingUserCascadesToProfileAndBadges(): void
    {
        $uid = $this->makeUser();
        self::$pdo->prepare('INSERT INTO profiles (user_id) VALUES (?)')->execute([$uid]);
        self::$pdo->prepare(
            "INSERT INTO badges_unlocked (user_id, badge_id) VALUES (?, 'true_hacker')"
        )->execute([$uid]);

        $profileCount = fn() => (int) self::$pdo
            ->query("SELECT COUNT(*) FROM profiles WHERE user_id = $uid")->fetchColumn();
        $badgeCount = fn() => (int) self::$pdo
            ->query("SELECT COUNT(*) FROM badges_unlocked WHERE user_id = $uid")->fetchColumn();

        $this->assertSame(1, $profileCount());
        $this->assertSame(1, $badgeCount());

        self::$pdo->prepare('DELETE FROM users WHERE id = ?')->execute([$uid]);

        $this->assertSame(0, $profileCount(), 'ON DELETE CASCADE doit purger profiles');
        $this->assertSame(0, $badgeCount(), 'ON DELETE CASCADE doit purger badges_unlocked');
    }

    /**
     * Vérifie la requête de purge de api/cron/purge-rate-limits.php : les fenêtres
     * expirées depuis plus d'1h sont supprimées, les fenêtres récentes/actives
     * sont conservées (sans DB, rate_limits grossirait indéfiniment).
     */
    public function testRateLimitsPurgeDeletesOldWindowsOnly(): void
    {
        $rndOld    = 'phpunit_old_' . bin2hex(random_bytes(4));
        $rndRecent = 'phpunit_recent_' . bin2hex(random_bytes(4));

        $ins = self::$pdo->prepare(
            'INSERT INTO rate_limits (rl_key, hits, window_start) VALUES (?, 1, ?)'
        );
        $ins->execute([$rndOld, time() - 7200]);    // 2h — au-delà de la marge de purge
        $ins->execute([$rndRecent, time() - 60]);   // 1 min — fenêtre encore active

        $cutoff = time() - 3600; // même marge que le cron (1h)
        self::$pdo->prepare('DELETE FROM rate_limits WHERE window_start < ?')->execute([$cutoff]);

        $stmt = self::$pdo->prepare('SELECT COUNT(*) FROM rate_limits WHERE rl_key = ?');
        $stmt->execute([$rndOld]);
        $this->assertSame(0, (int) $stmt->fetchColumn(), 'la fenêtre expirée aurait dû être purgée');

        $stmt->execute([$rndRecent]);
        $this->assertSame(1, (int) $stmt->fetchColumn(), 'la fenêtre active ne doit pas être purgée');
    }

    // ── personadle_record_game_session() — api/lib/game_session.php ──────────
    // (endpoint : POST /api/sessions)

    private function makeUserStats(int $userId, string $mode, array $overrides = []): void
    {
        $defaults = [
            'wins' => 0, 'giveups' => 0, 'games' => 0,
            'streak' => 0, 'streak_record' => 0, 'perfect_wins' => 0,
            'total_time_ms' => 0, 'last_played_at' => null,
        ];
        $row = array_merge($defaults, $overrides);
        self::$pdo->prepare(
            'INSERT INTO user_stats
                (user_id, mode, wins, giveups, games, streak, streak_record, perfect_wins, total_time_ms, last_played_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $userId, $mode, $row['wins'], $row['giveups'], $row['games'],
            $row['streak'], $row['streak_record'], $row['perfect_wins'],
            $row['total_time_ms'], $row['last_played_at'],
        ]);
    }

    public function testGenericUnlockConditionsCountNormalAndExpertTogether(): void
    {
        // Décision Hamza du 2026-09-19 : « une victoire Expert est une victoire ».
        // 20 perfects en normal + 5 en Expert = 25 → Kotone ; 30 victoires AOA + 10 Expert
        // = 40 → Take Your Heart ; record de série = le max des deux dimensions.
        require_once __DIR__ . '/../../api/lib/condition_check.php';
        $uid = $this->makeUser('ne');
        $this->makeUserStats($uid, 'alloutattack', ['wins' => 30, 'games' => 35, 'perfect_wins' => 20, 'streak_record' => 4, 'giveups' => 5]);
        self::$pdo->prepare(
            'INSERT INTO user_stats_expert (user_id, mode, wins, giveups, games, streak, streak_record, perfect_wins)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute([$uid, 'alloutattack', 10, 2, 12, 3, 9, 5]);

        $this->assertFalse(personadle_verify_condition(self::$pdo, $uid, 'perfect_wins', null, 26));
        $this->assertTrue(personadle_verify_condition(self::$pdo, $uid, 'perfect_wins', null, 25), '20 normal + 5 Expert');
        $this->assertTrue(personadle_verify_condition(self::$pdo, $uid, 'mode_wins', 'alloutattack', 40), '30 normal + 10 Expert');
        $this->assertFalse(personadle_verify_condition(self::$pdo, $uid, 'mode_wins', 'alloutattack', 41));
        $this->assertTrue(personadle_verify_condition(self::$pdo, $uid, 'wins_total', null, 40));
        $this->assertTrue(personadle_verify_condition(self::$pdo, $uid, 'mode_games', 'alloutattack', 47));
        $this->assertTrue(personadle_verify_condition(self::$pdo, $uid, 'giveups_total', null, 7));
        $this->assertTrue(personadle_verify_condition(self::$pdo, $uid, 'streak_record', null, 9), 'MAX des deux dimensions');
        $this->assertFalse(personadle_verify_condition(self::$pdo, $uid, 'streak_record', null, 10));
        // Un joueur sans ligne Expert : rien ne change pour lui.
        $solo = $this->makeUser('nx');
        $this->makeUserStats($solo, 'music', ['wins' => 3]);
        $this->assertSame(3, personadle_user_stat_for_mode(self::$pdo, $solo, 'music', 'wins'));
        $this->assertSame(0, personadle_user_stat_for_mode(self::$pdo, $solo, 'classic', 'wins'));
    }

    public function testServerReconciliationGrantsWhatIsDueWithoutTheClientAsking(): void
    {
        // Colonel-Maskou en prod (2026-09-19) : 363 perfects, 135 victoires Expert, 13 titres,
        // rang 10 — et ni Kotone, ni Shadows Converge, ni SEES, ni Same Soul : le client
        // ne savait pas évaluer ces conditions, donc ne demandait jamais l'unlock.
        require_once __DIR__ . '/../../api/lib/unlock_reconcile.php';
        $uid = $this->makeUser('rc');
        $this->makeUserStats($uid, 'classic', ['wins' => 60, 'games' => 70, 'perfect_wins' => 30, 'streak_record' => 3]);
        self::$pdo->prepare('INSERT INTO user_stats_expert (user_id, mode, wins, games, perfect_wins) VALUES (?, ?, ?, ?, ?)')
            ->execute([$uid, 'music', 55, 60, 10]);

        $granted = personadle_reconcile_titles(self::$pdo, $uid);
        $this->assertContains('kotone_not_a_princess', $granted, 'perfect_wins 25 (30 + 10)');
        $this->assertContains('shadows_converge', $granted, 'expert_wins_total 50 (55)');
        $this->assertContains('aigis_i_am_not_afraid', $granted, 'mode_wins classic 50 (60)');
        $this->assertNotContains('joker_looking_cool', $granted, 'joker_profile : déclaratif, jamais d\'office');
        $this->assertNotContains('yosuke_ride_the_wind', $granted, 'friends_count 5 : aucun ami');
        $this->assertNotContains('sees', $granted, 'titles_count 8 : pas encore, à ce premier passage');

        // Second passage : rien de nouveau à accorder (idempotent), et SEES ne tombe qu\'à
        // partir de 8 titres — on en pose 5 de plus à la main pour l\'atteindre.
        $this->assertSame([], personadle_reconcile_titles(self::$pdo, $uid));
        $ins = self::$pdo->prepare('INSERT IGNORE INTO user_titles (user_id, title_id) SELECT ?, id FROM titles WHERE slug = ?');
        foreach (['junes', 'investigation_team', 'naoya_first_awakening', 'maya_always_be_positive', 'take_your_heart'] as $slug) {
            $ins->execute([$uid, $slug]);
        }
        $this->assertSame(['sees'], personadle_reconcile_titles(self::$pdo, $uid), '3 + 5 = 8 titres → SEES');

        $c = self::$pdo->prepare('SELECT COUNT(*) FROM user_titles WHERE user_id = ?');
        $c->execute([$uid]);
        $this->assertSame(9, (int) $c->fetchColumn());
    }

    public function testPlayedOnDateComparesMonthAndDayAsIntegersAndIsReconciled(): void
    {
        // 2026-09-19 : DATE_FORMAT(played_date,'%m-%d') = ? tombait en « Illegal mix of
        // collations » sur la MariaDB de prod avec les préparées natives, et la
        // réconciliation la jouait pour tout le monde → GET /api/titles en 500 pour tous.
        require_once __DIR__ . '/../../api/lib/unlock_reconcile.php';
        $uid = $this->makeUser('pd');
        $this->insertSession($uid, 'classic', '2025-06-24', 'T', 'giveup', 8, 1000, false); // n'importe quelle année, même perdue
        $this->assertTrue(personadle_verify_condition(self::$pdo, $uid, 'played_on_date', '06-24', null));
        $this->assertFalse(personadle_verify_condition(self::$pdo, $uid, 'played_on_date', '06-25', null));
        $this->assertFalse(personadle_verify_condition(self::$pdo, $uid, 'played_on_date', 'juin', null), 'format MM-JJ obligatoire');
        $this->assertContains('tatsuya_dont_burn_out', personadle_reconcile_titles(self::$pdo, $uid));
    }

    public function testDateBadgeConditionsWorkAnyYear(): void
    {
        // Migration 053 : Pâques, Saint-Valentin, Tanabata, Golden Week, Jour Promis tombent
        // n'importe quelle année, depuis game_sessions — plus de code d'une année, plus de
        // drapeau posé par l'appareil.
        require_once __DIR__ . '/../../api/lib/condition_check.php';
        $uid = $this->makeUser('dt');

        // Pâques : dimanche 2024-03-31, lundi 2026-04-06 ; ni le samedi ni le mardi
        $this->assertSame('2024-03-31', personadle_easter_sunday(2024));
        $this->assertSame('2025-04-20', personadle_easter_sunday(2025));
        $this->assertSame('2026-04-05', personadle_easter_sunday(2026));
        $this->insertSession($uid, 'classic', '2026-04-04', 'X', 'win', 1, 500, false); // samedi
        $this->assertFalse(personadle_verify_condition(self::$pdo, $uid, 'played_on_easter', null, null));
        $this->insertSession($uid, 'classic', '2026-04-06', 'X', 'giveup', 8, 500, false); // lundi de Pâques
        $this->assertTrue(personadle_verify_condition(self::$pdo, $uid, 'played_on_easter', null, null));

        // Golden Week : fenêtre 04-29:05-05, n'importe quelle année
        $this->assertFalse(personadle_verify_condition(self::$pdo, $uid, 'played_in_period', '04-29:05-05', null));
        $this->insertSession($uid, 'music', '2023-05-05', 'X', 'win', 2, 500, false);
        $this->assertTrue(personadle_verify_condition(self::$pdo, $uid, 'played_in_period', '04-29:05-05', null));
        // Fenêtre qui enjambe le Nouvel An
        $this->assertFalse(personadle_verify_condition(self::$pdo, $uid, 'played_in_period', '12-24:01-02', null));
        $this->insertSession($uid, 'music', '2025-01-01', 'X', 'win', 2, 500, false);
        $this->assertTrue(personadle_verify_condition(self::$pdo, $uid, 'played_in_period', '12-24:01-02', null));

        // Jour Promis : les DEUX dates, pas forcément la même année ; le 1er janvier est déjà là
        $this->assertFalse(personadle_verify_condition(self::$pdo, $uid, 'played_on_all_dates', '12-31,01-01', null));
        $this->insertSession($uid, 'emoji', '2022-12-31', 'X', 'win', 2, 500, false);
        $this->assertTrue(personadle_verify_condition(self::$pdo, $uid, 'played_on_all_dates', '12-31,01-01', null));

        // Titres de fêtes : trois modes pendant la MÊME fête, pas un par an
        $v = $this->makeUser('ti');
        $title = fn(string $mode, int $n) => personadle_verify_condition(self::$pdo, $v, 'modes_won_in_period', $mode, $n);
        $this->insertSession($v, 'classic', '2025-02-14', 'X', 'win', 1, 500, false);
        $this->insertSession($v, 'emoji', '2026-02-14', 'X', 'win', 1, 500, false);
        $this->insertSession($v, 'music', '2026-02-14', 'X', 'win', 1, 500, true); // l'Expert compte
        $this->insertSession($v, 'personae', '2026-02-14', 'X', 'giveup', 8, 500, false);
        $this->assertTrue($title('02-14:02-14', 2));
        $this->assertFalse($title('02-14:02-14', 3), 'ni les autres années, ni les abandons');
        $this->assertFalse($title('easter', 1));
        $this->insertSession($v, 'music', '2026-04-06', 'X', 'win', 1, 500, false);
        $this->assertTrue($title('easter', 1));
        $this->assertTrue($title('2026-02-10:2026-02-14', 2));
        $this->assertFalse($title('2027-02-10:2027-02-14', 1));
        foreach (['', '12-24:01-02', 'noel', '2026-12-31:2026-12-20'] as $bad) $this->assertFalse($title($bad, 1), $bad);

        // Formats refusés (jamais true par accident)
        $this->assertFalse(personadle_verify_condition(self::$pdo, $uid, 'played_between', '12-20:12-31', null));
        $this->assertFalse(personadle_verify_condition(self::$pdo, $uid, 'played_in_period', 'avril', null));
        $this->assertFalse(personadle_verify_condition(self::$pdo, $uid, 'played_on_all_dates', '', null));
    }

    public function testStreakBadgesHonourTheGlobalStreakRecordThePlayerSees(): void
    {
        // « Reach a 30-day streak » : le joueur lit sa série globale (profil). Colonel-Maskou :
        // record global 19, meilleur mode 16 — le serveur ne regardait que le par-mode. Un
        // joueur à 30 jours globaux et 25 dans son meilleur mode se voyait refuser Raphael.
        require_once __DIR__ . '/../../api/lib/unlock_reconcile.php';
        $uid = $this->makeUser('gs');
        $this->makeUserStats($uid, 'classic', ['streak_record' => 25]);
        $this->makeUserStats($uid, 'music',   ['streak_record' => 12]);
        self::$pdo->prepare('UPDATE users SET global_streak_record = 30 WHERE id = ?')->execute([$uid]);

        $this->assertTrue(personadle_verify_condition(self::$pdo, $uid, 'streak_record', null, 30), 'la série globale compte');
        $this->assertFalse(personadle_verify_condition(self::$pdo, $uid, 'streak_record', null, 31));
        $granted = personadle_reconcile_badges(self::$pdo, $uid);
        $this->assertContains('raphael', $granted);    // 30
        $this->assertContains('pyro_spark', $granted); // 7
        $this->assertNotContains('surt', $granted);    // 90

        // Et l'inverse reste vrai : un record par mode supérieur au global compte aussi.
        $u2 = $this->makeUser('gs2');
        $this->makeUserStats($u2, 'emoji', ['streak_record' => 40]);
        $this->assertTrue(personadle_verify_condition(self::$pdo, $u2, 'streak_record', null, 30));
    }

    public function testDailyRewardCalendarReadsTheCatalogAndEventCodes(): void
    {
        // Le quotidien Discord annonce lui-même ce qui se gagne aujourd'hui (api/lib/event_calendar.php).
        require_once __DIR__ . '/../../api/lib/event_calendar.php';
        $slugs = fn(array $rs) => array_map(fn($r) => $r['slug'] . ':' . $r['phase'] . ':' . $r['how'], $rs);
        $day   = fn(string $d) => new DateTimeImmutable($d);

        $this->assertContains('valentine_2026:today:play', $slugs(personadle_rewards_for_date(self::$pdo, $day('2027-02-14'))), 'toute année');
        $this->assertContains('tanabata:today:play', $slugs(personadle_rewards_for_date(self::$pdo, $day('2026-07-07'))));
        $this->assertContains('tatsuya_dont_burn_out:today:play', $slugs(personadle_rewards_for_date(self::$pdo, $day('2026-06-24'))), 'les titres aussi');
        $this->assertContains('promised_day:today:play', $slugs(personadle_rewards_for_date(self::$pdo, $day('2026-12-31'))));
        $this->assertContains('promised_day:today:play', $slugs(personadle_rewards_for_date(self::$pdo, $day('2027-01-01'))));
        $this->assertContains('golden_week:first_day:play', $slugs(personadle_rewards_for_date(self::$pdo, $day('2026-04-29'))));
        $this->assertContains('golden_week:ongoing:play', $slugs(personadle_rewards_for_date(self::$pdo, $day('2026-05-02'))));
        $this->assertContains('golden_week:last_day:play', $slugs(personadle_rewards_for_date(self::$pdo, $day('2026-05-05'))));
        $this->assertContains('easter_2026:first_day:play', $slugs(personadle_rewards_for_date(self::$pdo, $day('2026-04-05'))), 'dimanche de Pâques 2026');
        $this->assertContains('easter_2026:last_day:play', $slugs(personadle_rewards_for_date(self::$pdo, $day('2026-04-06'))), 'lundi de Pâques');
        $this->assertSame([], personadle_rewards_for_date(self::$pdo, $day('2026-09-23')), 'un jour ordinaire : rien');

        // Fêtes 2026-2027 (059) : badge et titre annoncés, et seulement leur année
        $this->assertContains('christmas_2026:first_day:play', $slugs(personadle_rewards_for_date(self::$pdo, $day('2026-12-20'))));
        $this->assertContains('jack_ho_ho_hee_ho:last_day:play', $slugs(personadle_rewards_for_date(self::$pdo, $day('2026-12-31'))));
        $this->assertNotContains('christmas_2026:first_day:play', $slugs(personadle_rewards_for_date(self::$pdo, $day('2027-12-20'))));
        $this->assertContains('teddie_egg_hunter:first_day:play', $slugs(personadle_rewards_for_date(self::$pdo, $day('2027-03-28'))));
        $this->assertContains('panther_heartbreaker:today:play', $slugs(personadle_rewards_for_date(self::$pdo, $day('2028-02-14'))));
        $love = personadle_rewards_announcement(personadle_rewards_for_date(self::$pdo, $day('2027-02-14')));
        $this->assertStringContainsString("**Bourreau des cœurs** — gagne dans 3 modes aujourd'hui.", $love);
        $this->assertStringContainsString('**Heartbreaker** — win in 3 modes today.', $love);
        // Aucun jour de l'année ne dépasse la limite de Discord, et aucun texte n'est coupé
        for ($d = $day('2026-12-01'); $d < $day('2028-01-10'); $d = $d->modify('+1 day')) {
            foreach (personadle_rewards_fields(personadle_rewards_for_date(self::$pdo, $d)) as $field) {
                $this->assertLessThan(1024, mb_strlen($field['value']), $d->format('Y-m-d'));
            }
        }
        // Au-delà : une langue par champ
        $newYear = personadle_rewards_for_date(self::$pdo, $day('2027-01-01'));
        $fields  = personadle_rewards_fields([...$newYear, ...$newYear]);
        $this->assertCount(2, $fields);
        $this->assertStringStartsWith('🇫🇷', $fields[0]['value']);
        $this->assertStringStartsWith('🇬🇧', $fields[1]['value']);

        // Un code événement créé dans l'admin avec une date de début : annoncé ce jour-là avec
        // le code, rappelé le dernier jour, ignoré s'il est inactif ou permanent.
        self::$pdo->exec("DELETE FROM event_codes WHERE code IN ('TESTNOEL','TESTOFF')");
        self::$pdo->prepare('INSERT INTO event_codes (code, badge_id, start_date, end_date, is_permanent, is_active, description) VALUES (?, ?, ?, ?, 0, ?, ?)')
            ->execute(['TESTNOEL', 'christmas_2025', '2026-12-20', '2026-12-26', 1, 'test']);
        self::$pdo->prepare('INSERT INTO event_codes (code, badge_id, start_date, end_date, is_permanent, is_active, description) VALUES (?, ?, ?, ?, 0, ?, ?)')
            ->execute(['TESTOFF', 'christmas_2025', '2026-12-20', '2026-12-26', 0, 'inactif']);
        try {
            $start = personadle_rewards_for_date(self::$pdo, $day('2026-12-20'));
            $codes = array_values(array_filter($start, fn($r) => $r['how'] === 'code'));
            $this->assertCount(1, $codes, 'le code inactif n\'est pas annoncé');
            $this->assertSame('TESTNOEL', $codes[0]['code']);
            $this->assertSame('first_day', $codes[0]['phase']);
            $this->assertSame('12-26', $codes[0]['until']);
            $end = array_values(array_filter(personadle_rewards_for_date(self::$pdo, $day('2026-12-26')), fn($r) => $r['how'] === 'code'));
            $this->assertSame('ends_today', $end[0]['phase']);
            $this->assertSame([], array_filter(personadle_rewards_for_date(self::$pdo, $day('2026-12-23')), fn($r) => $r['how'] === 'code'), 'pas de rappel au milieu');

            $txt = personadle_rewards_announcement($start);
            $this->assertStringContainsString('`TESTNOEL`', $txt);
            $this->assertStringContainsString("jusqu'au 26 décembre", $txt);
            $this->assertStringContainsString('until December 26', $txt);

            // Badge et titre, puis titre seul (migration 057)
            $title = self::$pdo->query("SELECT slug, name_fr FROM titles WHERE name_fr <> '' ORDER BY id LIMIT 1")->fetch(PDO::FETCH_ASSOC);
            self::$pdo->prepare("UPDATE event_codes SET title_slug = ? WHERE code = 'TESTNOEL'")->execute([$title['slug']]);
            $kinds = fn(): array => array_column(array_filter(personadle_rewards_for_date(self::$pdo, $day('2026-12-20')), fn($r) => $r['how'] === 'code'), 'kind');
            $this->assertSame(['badge', 'title'], $kinds());
            self::$pdo->exec("UPDATE event_codes SET badge_id = NULL WHERE code = 'TESTNOEL'");
            $this->assertSame(['title'], $kinds());
            $this->assertStringContainsString('le titre **', personadle_rewards_announcement(personadle_rewards_for_date(self::$pdo, $day('2026-12-20'))));
        } finally {
            self::$pdo->exec("DELETE FROM event_codes WHERE code IN ('TESTNOEL','TESTOFF')");
        }

        $gw = personadle_rewards_announcement(personadle_rewards_for_date(self::$pdo, $day('2026-04-29')));
        $this->assertStringContainsString("d'ici le 5 mai", $gw);
        $this->assertStringContainsString('**Golden Week**', $gw);
        $this->assertSame('', personadle_rewards_announcement([]));
    }

    public function testReconciliationSurvivesAConditionThatThrows(): void
    {
        // Une condition qui plante (SQL refusé par la prod…) ne doit jamais rendre la liste
        // des titres/badges en 500 : elle est loguée et comptée comme non remplie.
        require_once __DIR__ . '/../../api/lib/unlock_reconcile.php';
        $boom = new class extends PDO {
            public function __construct() {} // pas de connexion : tout appel SQL explose
            public function prepare(string $query, array $options = []): PDOStatement|false
            {
                throw new PDOException('SQLSTATE[HY000]: General error: 1267 Illegal mix of collations');
            }
        };
        $this->assertFalse(personadle_condition_allows_unlock_safely($boom, 1, 'titles', 'x', 'played_on_date', '06-24', null));
    }

    public function testRecordGameSessionInsertsSessionAndUpdatesStats(): void
    {
        $uid   = $this->makeUser();
        $today = (new DateTime('now', new DateTimeZone('Europe/Paris')))->format('Y-m-d');

        $out = personadle_record_game_session(
            self::$pdo, $uid, 'classic', $today, 'Joker', 'win', 1, 4200, ['opus' => ['P5']]
        );

        $this->assertGreaterThan(0, $out['session_id']);
        $this->assertSame(1, $out['stats']['games']);
        $this->assertSame(1, $out['stats']['wins']);
        $this->assertSame(0, $out['stats']['giveups']);
        $this->assertSame(1, $out['stats']['streak'], 'première partie jouée → streak = 1');
        $this->assertSame(1, $out['stats']['perfect_wins'], 'victoire en 1 essai = parfaite');
        $this->assertSame(1, $out['global_streak']);

        // Vérifie que la ligne game_sessions a bien été persistée avec les filtres encodés.
        $stmt = self::$pdo->prepare(
            'SELECT active_filters FROM game_sessions WHERE user_id = ? AND mode = ? AND played_date = ?'
        );
        $stmt->execute([$uid, 'classic', $today]);
        $this->assertSame(['opus' => ['P5']], json_decode($stmt->fetchColumn(), true));
    }

    /**
     * La streak GLOBALE suit le jour de JEU (played_date), pas le jour de
     * réception. Partie d'hier synchronisée aujourd'hui (file hors ligne vidée
     * après minuit) puis partie du jour : 2 — et non 1 comme avant, où la partie
     * d'hier était datée d'aujourd'hui et la journée d'hier n'existait pas.
     */
    public function testGlobalStreakFollowsPlayedDateNotReceiptDate(): void
    {
        $uid       = $this->makeUser();
        $paris     = new DateTimeZone('Europe/Paris');
        $today     = (new DateTime('now', $paris))->format('Y-m-d');
        $yesterday = (new DateTime('yesterday', $paris))->format('Y-m-d');

        $late = personadle_record_game_session(
            self::$pdo, $uid, 'classic', $yesterday, 'Joker', 'win', 2, 1000, []
        );
        $this->assertSame(1, $late['global_streak']);

        $now = personadle_record_game_session(
            self::$pdo, $uid, 'emoji', $today, 'Teddie', 'win', 3, 1000, []
        );
        $this->assertSame(2, $now['global_streak'], 'hier (en retard) + aujourd\'hui = 2 jours consécutifs');

        $stmt = self::$pdo->prepare('SELECT global_streak, global_streak_date FROM users WHERE id = ?');
        $stmt->execute([$uid]);
        $row = $stmt->fetch();
        $this->assertSame(2, (int) $row['global_streak']);
        $this->assertSame($today, $row['global_streak_date']);

        // Une session d'hier qui arrive APRÈS celle du jour ne recule pas la date
        // et ne touche pas à la streak.
        $again = personadle_record_game_session(
            self::$pdo, $uid, 'music', $yesterday, 'Mass Destruction', 'win', 1, 1000, []
        );
        $this->assertSame(2, $again['global_streak']);
        $stmt->execute([$uid]);
        $this->assertSame($today, $stmt->fetch()['global_streak_date']);
    }

    /** Migration 041 : la suite des essais est persistée telle quelle, NULL si absente. */
    public function testRecordGameSessionStoresGuesses(): void
    {
        $uid   = $this->makeUser();
        $today = (new DateTime('now', new DateTimeZone('Europe/Paris')))->format('Y-m-d');

        $with = personadle_record_game_session(
            self::$pdo, $uid, 'classic', $today, 'Yu Narukami', 'win', 2, 900, [],
            false, '', ['Yosuke Hanamura', 'Yu Narukami']
        );
        $without = personadle_record_game_session(
            self::$pdo, $uid, 'emoji', $today, 'Teddie', 'giveup', 8, 0, []
        );

        $stmt = self::$pdo->prepare('SELECT guesses FROM game_sessions WHERE id = ?');
        $stmt->execute([$with['session_id']]);
        $this->assertSame(['Yosuke Hanamura', 'Yu Narukami'], json_decode($stmt->fetchColumn(), true));
        $stmt->execute([$without['session_id']]);
        $this->assertNull($stmt->fetchColumn(), 'sans liste envoyée, la colonne reste NULL');
    }


    // ── Upgrade giveup→win (décision produit 2026-07-17) ─────────────────────





    public function testWinAfterGiveupExtendsStreakFromHistory(): void
    {
        // Victoire hier + giveup aujourd'hui (streak cassée à 0), puis win
        // aujourd'hui → la streak recalculée depuis l'historique doit être 2
        // (hier win + aujourd'hui win), pas 1.
        $uid = $this->makeUser();
        $paris = new DateTimeZone('Europe/Paris');
        $today = (new DateTime('now', $paris))->format('Y-m-d');
        $yesterday = (new DateTime('yesterday', $paris))->format('Y-m-d');

        personadle_record_game_session(self::$pdo, $uid, 'classic', $yesterday, 'Morgana', 'win', 2, 1000, []);
        personadle_record_game_session(self::$pdo, $uid, 'classic', $today, 'Joker', 'giveup', 8, 1000, []);
        $out = personadle_record_game_session(self::$pdo, $uid, 'classic', $today, 'Joker', 'win', 2, 1000, []);

        $this->assertSame(2, $out['stats']['streak']);
        $this->assertSame(2, $out['stats']['streak_record']);
    }

    public function testRecordGameSessionBootstrapsMissingStatsRow(): void
    {
        // Aucune ligne user_stats préexistante pour ce (user, mode) — le garde-fou
        // INSERT IGNORE de personadle_record_game_session() doit la créer.
        $uid   = $this->makeUser();
        $today = (new DateTime('now', new DateTimeZone('Europe/Paris')))->format('Y-m-d');

        $stmt = self::$pdo->prepare('SELECT COUNT(*) FROM user_stats WHERE user_id = ? AND mode = ?');
        $stmt->execute([$uid, 'emoji']);
        $this->assertSame(0, (int) $stmt->fetchColumn());

        $out = personadle_record_game_session(self::$pdo, $uid, 'emoji', $today, 'Morgana', 'giveup', 0, 500, []);

        $this->assertSame(0, $out['stats']['wins']);
        $this->assertSame(1, $out['stats']['giveups']);
        $this->assertSame(0, $out['stats']['streak'], 'abandon → streak remise à 0');
    }


    // ── personadle_attempt_streak_recovery() — api/lib/streak_recovery.php ───
    // (endpoint : POST /api/user/recover-streak)

    public function testStreakRecoverySucceedsAndUpdatesStreakAndCooldown(): void
    {
        $uid = $this->makeUser();
        $this->makeUserStats($uid, 'classic', ['streak' => 1]);
        // 3 jours distincts joués → previous_streak=3 est dans la limite autorisée.
        $ins = self::$pdo->prepare(
            'INSERT INTO game_sessions (user_id, mode, played_date, target_name, result, attempts) VALUES (?, "classic", ?, "Joker", "win", 2)'
        );
        foreach (['2026-01-01', '2026-01-02', '2026-01-03'] as $d) {
            $ins->execute([$uid, $d]);
        }

        $out = personadle_attempt_streak_recovery(self::$pdo, $uid, 3);

        $this->assertSame(1, $out['modes_updated']);

        $stmt = self::$pdo->prepare('SELECT streak, streak_record FROM user_stats WHERE user_id = ? AND mode = "classic"');
        $stmt->execute([$uid]);
        $row = $stmt->fetch();
        $this->assertSame(3, (int) $row['streak']);
        $this->assertSame(3, (int) $row['streak_record']);

        $stmt = self::$pdo->prepare('SELECT streak_recovered_at, global_streak FROM users WHERE id = ?');
        $stmt->execute([$uid]);
        $urow = $stmt->fetch();
        $this->assertNotNull($urow['streak_recovered_at'], 'le cooldown doit être enregistré');
        $this->assertSame(3, (int) $urow['global_streak']);
    }

    public function testStreakRecoveryRejectsWhenCooldownActive(): void
    {
        $uid = $this->makeUser();
        $recentRecovery = (new DateTime('-10 days'))->format('Y-m-d H:i:s'); // < 60j
        self::$pdo->prepare('UPDATE users SET streak_recovered_at = ? WHERE id = ?')
            ->execute([$recentRecovery, $uid]);

        try {
            personadle_attempt_streak_recovery(self::$pdo, $uid, 2);
            $this->fail('devait lever PersonadleStreakRecoveryException (cooldown actif)');
        } catch (PersonadleStreakRecoveryException $e) {
            $this->assertSame(429, $e->status);
        }
    }

    public function testStreakRecoveryAllowsAfterCooldownExpires(): void
    {
        $uid = $this->makeUser();
        $oldRecovery = (new DateTime('-61 days'))->format('Y-m-d H:i:s'); // > 60j
        self::$pdo->prepare('UPDATE users SET streak_recovered_at = ? WHERE id = ?')
            ->execute([$oldRecovery, $uid]);
        $this->makeUserStats($uid, 'classic', ['streak' => 0]);
        self::$pdo->prepare(
            'INSERT INTO game_sessions (user_id, mode, played_date, target_name, result, attempts) VALUES (?, "classic", "2026-01-01", "Joker", "win", 2)'
        )->execute([$uid]);

        $out = personadle_attempt_streak_recovery(self::$pdo, $uid, 1);
        $this->assertSame(1, $out['modes_updated']);
    }

    public function testStreakRecoveryRejectsWhenExceedingDaysPlayed(): void
    {
        $uid = $this->makeUser();
        // Un seul jour distinct joué → max autorisé = 1
        self::$pdo->prepare(
            'INSERT INTO game_sessions (user_id, mode, played_date, target_name, result, attempts) VALUES (?, "classic", "2026-01-01", "Joker", "win", 2)'
        )->execute([$uid]);

        try {
            personadle_attempt_streak_recovery(self::$pdo, $uid, 5);
            $this->fail('devait lever PersonadleStreakRecoveryException (anti-triche)');
        } catch (PersonadleStreakRecoveryException $e) {
            $this->assertSame(400, $e->status);
        }
    }

    public function testStreakRecoveryThrowsWhenUserNotFound(): void
    {
        try {
            personadle_attempt_streak_recovery(self::$pdo, 999999999, 3);
            $this->fail('devait lever PersonadleStreakRecoveryException (user introuvable)');
        } catch (PersonadleStreakRecoveryException $e) {
            $this->assertSame(404, $e->status);
        }
    }

    // ── personadle_perform_social_link_interaction() — api/lib/social_link_interaction.php ──
    // (endpoint : POST /api/social-links/by-friend/:id/interact)

    public function testSocialLinkGetOrCreateLinkIsIdempotentAndCanonical(): void
    {
        $u1 = $this->makeUser('a');
        $u2 = $this->makeUser('b');

        $linkId1 = personadle_sl_get_or_create_link(self::$pdo, $u1, $u2);
        $linkId2 = personadle_sl_get_or_create_link(self::$pdo, $u2, $u1); // ordre inversé

        $this->assertSame($linkId1, $linkId2, 'même paire dans les deux sens → même lien, pas de doublon');
    }

    public function testSocialLinkInteractionAwardsSoloXp(): void
    {
        $u1 = $this->makeUser('a');
        $u2 = $this->makeUser('b');

        $out = personadle_perform_social_link_interaction(self::$pdo, $u1, $u2, 'visit_profile');

        $this->assertSame(5, $out['xp_gained']); // solo
        $this->assertFalse($out['is_mutual']);
        $this->assertSame(5, $out['new_xp']);
        $this->assertSame(1, $out['new_rank']);
        $this->assertFalse($out['ranked_up']);
    }

    public function testSocialLinkInteractionAwardsMutualBonusWhenBothActSameDay(): void
    {
        $u1 = $this->makeUser('a');
        $u2 = $this->makeUser('b');

        $first  = personadle_perform_social_link_interaction(self::$pdo, $u1, $u2, 'share_streak');
        $this->assertSame(15, $first['xp_gained']); // solo
        $this->assertFalse($first['is_mutual']);

        $second = personadle_perform_social_link_interaction(self::$pdo, $u2, $u1, 'share_streak');
        $this->assertSame(30, $second['xp_gained']); // mutuel
        $this->assertTrue($second['is_mutual']);

        // Total : 15 (solo initial de u1) relevé à 30 rétroactivement (+15) + 30 (u2) = 60
        $this->assertSame(60, $second['new_xp']);
    }

    public function testSocialLinkInteractionRejectsDuplicateSameDayAction(): void
    {
        $u1 = $this->makeUser('a');
        $u2 = $this->makeUser('b');

        personadle_perform_social_link_interaction(self::$pdo, $u1, $u2, 'compare_stats');

        $this->expectException(PersonadleAlreadyInteractedException::class);
        personadle_perform_social_link_interaction(self::$pdo, $u1, $u2, 'compare_stats');
    }

    public function testSocialLinkInteractionTriggersRankUpNotification(): void
    {
        $u1 = $this->makeUser('a');
        $u2 = $this->makeUser('b');
        $linkId = personadle_sl_get_or_create_link(self::$pdo, $u1, $u2);
        // Juste sous le seuil du rang 2 (100 xp) pour déclencher la montée de rang.
        self::$pdo->prepare('UPDATE social_links SET xp = 95, `rank` = 1 WHERE id = ?')->execute([$linkId]);

        $out = personadle_perform_social_link_interaction(self::$pdo, $u1, $u2, 'share_streak'); // +15 solo

        $this->assertSame(2, $out['new_rank']);
        $this->assertTrue($out['ranked_up']);

        $stmt = self::$pdo->prepare(
            'SELECT COUNT(*) FROM social_link_rankup_notifs WHERE recipient_id = ? AND partner_id = ? AND new_rank = 2'
        );
        $stmt->execute([$u2, $u1]);
        $this->assertSame(1, (int) $stmt->fetchColumn(), 'le partenaire doit être notifié de la montée de rang');
    }

    public function testSocialLinkInteractionRejectsUnknownActionType(): void
    {
        $u1 = $this->makeUser('a');
        $u2 = $this->makeUser('b');

        $this->expectException(InvalidArgumentException::class);
        personadle_perform_social_link_interaction(self::$pdo, $u1, $u2, 'not_a_real_action');
    }

    // ── personadle_log_error() — api/lib/error_log.php ────────────────────────
    // (observabilité prod — panel admin "🪵 Logs")

    public function testLogErrorPersistsToDatabase(): void
    {
        $uid = $this->makeUser();

        personadle_log_error(self::$pdo, 'error', 'Something broke', ['source' => 'phpunit'], $uid);

        $stmt = self::$pdo->prepare('SELECT level, message, context, user_id FROM error_log WHERE user_id = ?');
        $stmt->execute([$uid]);
        $row = $stmt->fetch();

        $this->assertNotFalse($row, 'la ligne error_log aurait dû être insérée');
        $this->assertSame('error', $row['level']);
        $this->assertSame('Something broke', $row['message']);
        $this->assertSame(['source' => 'phpunit'], json_decode($row['context'], true));
        $this->assertSame($uid, (int) $row['user_id']);
    }

    public function testLogErrorAllowsNullContextAndUser(): void
    {
        personadle_log_error(self::$pdo, 'warning', 'Anonymous warning');

        $stmt = self::$pdo->prepare('SELECT context, user_id FROM error_log WHERE message = ?');
        $stmt->execute(['Anonymous warning']);
        $row = $stmt->fetch();

        $this->assertNotFalse($row);
        $this->assertNull($row['context']);
        $this->assertNull($row['user_id']);
    }

    public function testLogErrorSetsUserIdToNullWhenUserIsDeleted(): void
    {
        // ON DELETE SET NULL : une ligne de log ne doit jamais bloquer/empêcher
        // la suppression d'un compte, ni pointer vers un user_id fantôme.
        $uid = $this->makeUser();
        personadle_log_error(self::$pdo, 'error', 'Will survive user deletion', [], $uid);

        self::$pdo->prepare('DELETE FROM users WHERE id = ?')->execute([$uid]);

        $stmt = self::$pdo->prepare('SELECT user_id FROM error_log WHERE message = ?');
        $stmt->execute(['Will survive user deletion']);
        $row = $stmt->fetch();

        $this->assertNotFalse($row, 'la ligne error_log doit survivre à la suppression du user');
        $this->assertNull($row['user_id']);
    }

    // ── personadle_log_admin_action() — api/lib/admin_audit.php ──────────────
    // (traçabilité admin — panel admin "📋 Audit")

    public function testLogAdminActionPersistsToDatabase(): void
    {
        $admin  = $this->makeUser('admin');
        $target = $this->makeUser('target');

        personadle_log_admin_action(self::$pdo, $admin, 'user.ban', 'user', (string) $target, ['reason' => 'spam']);

        $stmt = self::$pdo->prepare('SELECT admin_id, action, target_type, target_id, details FROM admin_audit_log WHERE admin_id = ?');
        $stmt->execute([$admin]);
        $row = $stmt->fetch();

        $this->assertNotFalse($row, 'la ligne admin_audit_log aurait dû être insérée');
        $this->assertSame($admin, (int) $row['admin_id']);
        $this->assertSame('user.ban', $row['action']);
        $this->assertSame('user', $row['target_type']);
        $this->assertSame((string) $target, $row['target_id']);
        $this->assertSame(['reason' => 'spam'], json_decode($row['details'], true));
    }

    public function testLogAdminActionAllowsNullDetails(): void
    {
        $admin = $this->makeUser('admin2');

        personadle_log_admin_action(self::$pdo, $admin, 'event_code.delete', 'event_code', 'SUMMER2026');

        $stmt = self::$pdo->prepare('SELECT details FROM admin_audit_log WHERE action = ?');
        $stmt->execute(['event_code.delete']);
        $row = $stmt->fetch();

        $this->assertNotFalse($row);
        $this->assertNull($row['details']);
    }

    public function testLogAdminActionSetsAdminIdToNullWhenAdminIsDeleted(): void
    {
        // ON DELETE SET NULL : une entrée d'audit ne doit jamais bloquer/empêcher
        // la suppression du compte admin, ni pointer vers un admin_id fantôme.
        $admin = $this->makeUser('admin3');
        personadle_log_admin_action(self::$pdo, $admin, 'user.grant_admin', 'user', '999');

        self::$pdo->prepare('DELETE FROM users WHERE id = ?')->execute([$admin]);

        $stmt = self::$pdo->prepare('SELECT admin_id FROM admin_audit_log WHERE action = ?');
        $stmt->execute(['user.grant_admin']);
        $row = $stmt->fetch();

        $this->assertNotFalse($row, "l'entrée d'audit doit survivre à la suppression de l'admin");
        $this->assertNull($row['admin_id']);
    }

    // ── Garde-fou badge_id d'event_codes (api/admin/event_codes.php POST, api/badges/index.php
    // redeem) — event_codes.badge_id n'a pas de FK vers badges.slug (PK = code), donc un slug
    // mal tapé à la création se serait créé sans erreur puis un redeem aurait "réussi" (200)
    // sans jamais débloquer le badge. Rejoue ici la requête EXACTE utilisée par les 2 endpoints
    // (même convention que BadgeWallpaperCatalogTest.php) plutôt que la logique en isolation.

    private function makeEventCode(string $code, string $badgeId): void
    {
        self::$pdo->prepare(
            'INSERT INTO event_codes (code, badge_id, is_permanent, is_active) VALUES (?, ?, 1, 1)'
        )->execute([$code, $badgeId]);
    }

    public function testEventCodeCreationGuardRejectsUnknownBadgeId(): void
    {
        // Copié depuis api/admin/event_codes.php::POST — le SELECT qui doit maintenant
        // bloquer la création si badge_id ne correspond à aucun slug de `badges`.
        $check = self::$pdo->prepare('SELECT slug FROM badges WHERE slug = ? LIMIT 1');
        $check->execute(['slug_qui_nexiste_pas']);

        $this->assertFalse($check->fetch(), 'un badge_id inexistant doit échouer la vérification de création');
    }

    public function testEventCodeCreationGuardAcceptsRealBadgeId(): void
    {
        $check = self::$pdo->prepare('SELECT slug FROM badges WHERE slug = ? LIMIT 1');
        $check->execute(['ace_detective']); // seedé dans bdd_mysql.sql

        $this->assertNotFalse($check->fetch(), 'ace_detective est seedé, la vérification doit passer');
    }

    public function testEventCodeRedeemGuardBlocksOrphanBadgeWithoutConsumingRedemption(): void
    {
        $uid = $this->makeUser();
        $this->makeEventCode('PHPUNIT_ORPHAN', 'slug_qui_nexiste_pas');

        // Reproduit api/badges/index.php::redeem — le garde-fou doit s'arrêter AVANT
        // toute écriture dans event_codes_redeemed (sinon le joueur "brûle" son unique
        // essai sur un code cassé sans jamais recevoir le badge). Ici on n'exécute
        // l'INSERT que si le garde-fou est franchi, exactement comme le endpoint.
        $badgeCheck = self::$pdo->prepare('SELECT slug FROM badges WHERE slug = ? LIMIT 1');
        $badgeCheck->execute(['slug_qui_nexiste_pas']);
        $badgeExists = (bool) $badgeCheck->fetch();
        $this->assertFalse($badgeExists);

        if ($badgeExists) {
            self::$pdo->prepare('INSERT INTO event_codes_redeemed (user_id, code) VALUES (?, ?)')
                ->execute([$uid, 'PHPUNIT_ORPHAN']);
        }

        $stmt = self::$pdo->prepare('SELECT id FROM event_codes_redeemed WHERE user_id = ? AND code = ?');
        $stmt->execute([$uid, 'PHPUNIT_ORPHAN']);
        $this->assertFalse($stmt->fetch(), 'un code orphelin ne doit jamais consommer la redemption du joueur');
    }

    public function testEventCodeRedeemUnlocksBadgeForValidBadgeId(): void
    {
        $uid = $this->makeUser();
        $this->makeEventCode('PHPUNIT_VALID', 'ace_detective');

        $badgeCheck = self::$pdo->prepare('SELECT slug FROM badges WHERE slug = ? LIMIT 1');
        $badgeCheck->execute(['ace_detective']);
        $this->assertNotFalse($badgeCheck->fetch());

        self::$pdo->prepare('INSERT INTO event_codes_redeemed (user_id, code) VALUES (?, ?)')
            ->execute([$uid, 'PHPUNIT_VALID']);
        self::$pdo->prepare('INSERT IGNORE INTO badges_unlocked (user_id, badge_id) VALUES (?, ?)')
            ->execute([$uid, 'ace_detective']);

        $stmt = self::$pdo->prepare('SELECT badge_id FROM badges_unlocked WHERE user_id = ?');
        $stmt->execute([$uid]);
        $this->assertSame('ace_detective', $stmt->fetchColumn());
    }

    // ── personadle_process_deletion_request() / personadle_process_due_deletion_requests()
    // — api/lib/deletion_requests.php (RGPD hard delete — panel admin "🗑️ RGPD")

    private function makeDeletionRequest(int $userId, ?string $requestedAt = null, ?string $processedAt = null): int
    {
        $stmt = self::$pdo->prepare(
            'INSERT INTO deletion_requests (user_id, requested_at, processed_at) VALUES (?, ?, ?)'
        );
        $stmt->execute([$userId, $requestedAt ?? date('Y-m-d H:i:s'), $processedAt]);
        return (int) self::$pdo->lastInsertId();
    }

    public function testProcessDeletionRequestHardDeletesUserAndMarksProcessed(): void
    {
        $uid = $this->makeUser();
        $reqId = $this->makeDeletionRequest($uid);

        personadle_process_deletion_request(self::$pdo, $reqId);

        $userStmt = self::$pdo->prepare('SELECT id FROM users WHERE id = ?');
        $userStmt->execute([$uid]);
        $this->assertFalse($userStmt->fetch(), 'le user aurait dû être hard-deleted');

        $reqStmt = self::$pdo->prepare('SELECT processed_at FROM deletion_requests WHERE id = ?');
        $reqStmt->execute([$reqId]);
        $row = $reqStmt->fetch();
        $this->assertNotFalse($row);
        $this->assertNotNull($row['processed_at'], 'la demande aurait dû être marquée traitée');
    }

    public function testProcessDeletionRequestRejectsAlreadyProcessed(): void
    {
        $uid   = $this->makeUser();
        $reqId = $this->makeDeletionRequest($uid, null, date('Y-m-d H:i:s'));

        $this->expectException(PersonadleDeletionRequestException::class);
        try {
            personadle_process_deletion_request(self::$pdo, $reqId);
        } catch (PersonadleDeletionRequestException $e) {
            $this->assertSame(404, $e->status);
            throw $e;
        }
    }

    public function testProcessDeletionRequestRejectsUnknownId(): void
    {
        $this->expectException(PersonadleDeletionRequestException::class);
        personadle_process_deletion_request(self::$pdo, 999999999);
    }

    public function testProcessDueDeletionRequestsOnlyProcessesRequestsOlderThanThreshold(): void
    {
        $uidOld = $this->makeUser('old');
        $uidNew = $this->makeUser('new');

        $oldTs = (new DateTime('-31 days'))->format('Y-m-d H:i:s');
        $newTs = (new DateTime('-5 days'))->format('Y-m-d H:i:s');

        $reqOld = $this->makeDeletionRequest($uidOld, $oldTs);
        $reqNew = $this->makeDeletionRequest($uidNew, $newTs);

        $result = personadle_process_due_deletion_requests(self::$pdo, 30);

        $this->assertSame(1, $result['deleted']);
        $this->assertSame(1, $result['pending']);
        $this->assertEmpty($result['errors']);

        $oldUserStmt = self::$pdo->prepare('SELECT id FROM users WHERE id = ?');
        $oldUserStmt->execute([$uidOld]);
        $this->assertFalse($oldUserStmt->fetch(), 'le compte échu (>30j) aurait dû être hard-deleted');

        $newUserStmt = self::$pdo->prepare('SELECT id FROM users WHERE id = ?');
        $newUserStmt->execute([$uidNew]);
        $this->assertNotFalse($newUserStmt->fetch(), 'le compte récent (<30j) ne doit pas être touché');

        $newReqStmt = self::$pdo->prepare('SELECT processed_at FROM deletion_requests WHERE id = ?');
        $newReqStmt->execute([$reqNew]);
        $this->assertNull($newReqStmt->fetch()['processed_at']);
    }

    // ── Mode Expert ─────────────────────────────────────────────────────────

    public function testExpertSessionCoexistsWithNormalSessionSameDay(): void
    {
        $uid   = $this->makeUser();
        $today = (new DateTime('now', new DateTimeZone('Europe/Paris')))->format('Y-m-d');

        personadle_record_game_session(self::$pdo, $uid, 'music', $today, 'Burn My Dread', 'win', 2, 5000, []);
        $out = personadle_record_game_session(
            self::$pdo, $uid, 'music', $today, 'Deep Breath Deep Breath', 'win', 7, 9000, [], true
        );

        $this->assertGreaterThan(0, $out['session_id']);
        $this->assertTrue($out['is_expert']);

        $st = self::$pdo->prepare('SELECT COUNT(*) FROM game_sessions WHERE user_id = ? AND mode = ?');
        $st->execute([$uid, 'music']);
        $this->assertSame(2, (int) $st->fetchColumn(), 'normal + Expert le même jour = 2 lignes');
    }

    public function testExpertSessionDoesNotTouchModeStats(): void
    {
        $uid   = $this->makeUser();
        $today = (new DateTime('now', new DateTimeZone('Europe/Paris')))->format('Y-m-d');

        $out = personadle_record_game_session(
            self::$pdo, $uid, 'music', $today, 'Deep Breath Deep Breath', 'win', 7, 9000, [], true
        );

        // user_stats n'agrège pas l'Expert : les compteurs du mode normal restent à zéro.
        $this->assertSame(0, $out['stats']['games']);
        $this->assertSame(0, $out['stats']['wins']);
        $this->assertSame(0, $out['stats']['streak']);

        // ... mais la journée compte bien comme jouée pour la streak globale.
        $this->assertSame(1, $out['global_streak']);
    }

    public function testExpertWinDoesNotUpgradeTheNormalGiveupOfTheSameDay(): void
    {
        $uid   = $this->makeUser();
        $today = (new DateTime('now', new DateTimeZone('Europe/Paris')))->format('Y-m-d');

        personadle_record_game_session(self::$pdo, $uid, 'music', $today, 'Burn My Dread', 'giveup', 3, 5000, []);
        personadle_record_game_session(
            self::$pdo, $uid, 'music', $today, 'Deep Breath Deep Breath', 'win', 7, 9000, [], true
        );

        $st = self::$pdo->prepare(
            'SELECT result FROM game_sessions WHERE user_id = ? AND mode = ? AND played_date = ? AND is_expert = 0'
        );
        $st->execute([$uid, 'music', $today]);
        $this->assertSame(
            'giveup',
            $st->fetchColumn(),
            'une victoire Expert ne doit pas transformer un abandon du mode normal en victoire'
        );
    }


    public function testExpertStatsByModeReadsTheExpertTableFedByEachGame(): void
    {
        // Migration 051 : les stats Expert vivent dans user_stats_expert (éditables
        // dans l'admin), alimentée à chaque partie Expert — plus un GROUP BY à la
        // volée. best_attempts et last_played_date restent lus dans game_sessions.
        $uid   = $this->makeUser();
        $today = new DateTime('now', new DateTimeZone('Europe/Paris'));
        $d0    = $today->format('Y-m-d');
        $d1    = (clone $today)->modify('-1 day')->format('Y-m-d');
        $d2    = (clone $today)->modify('-2 day')->format('Y-m-d');

        // 1 abandon puis 2 victoires consécutives en Expert, plus une partie normale
        // qui ne doit PAS être comptée.
        personadle_record_game_session(self::$pdo, $uid, 'music', $d2, 'C', 'giveup', 9, 1000, [], true);
        personadle_record_game_session(self::$pdo, $uid, 'music', $d1, 'B', 'win', 4, 2000, [], true);
        $out = personadle_record_game_session(self::$pdo, $uid, 'music', $d0, 'A', 'win', 6, 3000, [], true);
        personadle_record_game_session(self::$pdo, $uid, 'music', $d0, 'N', 'win', 1, 9999, []);

        // La réponse d'une partie Expert porte les stats Expert (et les normales inchangées).
        $this->assertSame(3, $out['expert_stats']['games']);
        $this->assertSame(2, $out['expert_stats']['wins']);
        $this->assertSame(0, $out['stats']['games'], 'les stats normales ne bougent pas sur une partie Expert');

        $stats = personadle_expert_stats_by_mode(self::$pdo, $uid);
        $this->assertCount(1, $stats);
        $this->assertSame('music', $stats[0]['mode']);
        $this->assertSame(3, $stats[0]['games'], 'la partie normale ne doit pas être comptée');
        $this->assertSame(2, $stats[0]['wins']);
        $this->assertSame(1, $stats[0]['giveups']);
        $this->assertSame(0, $stats[0]['perfect_wins'], 'aucune victoire Expert en un essai');
        $this->assertSame(4, $stats[0]['best_attempts'], "meilleure victoire = le moins d'essais");
        $this->assertSame(6000, $stats[0]['total_time_ms']);
        $this->assertSame(2, $stats[0]['streak'], "deux victoires consécutives jusqu'à aujourd'hui");
        $this->assertSame(2, $stats[0]['streak_record']);
        $this->assertSame($d0, $stats[0]['last_played_date']);

        // L'admin écrase la ligne (PATCH …/stats { is_expert: true }) : c'est CE chiffre
        // que le profil affiche ensuite — la table est la vérité, pas l'historique.
        self::$pdo->prepare('UPDATE user_stats_expert SET wins = 40, games = 41 WHERE user_id = ? AND mode = ?')
            ->execute([$uid, 'music']);
        $stats = personadle_expert_stats_by_mode(self::$pdo, $uid);
        $this->assertSame(40, $stats[0]['wins']);
        $this->assertSame(41, $stats[0]['games']);
    }

    public function testExpertStreakRecordIsTheLongestRunOfConsecutiveWinningDays(): void
    {
        $uid   = $this->makeUser();
        $today = new DateTime('now', new DateTimeZone('Europe/Paris'));
        $d = fn(int $back) => (clone $today)->modify("-{$back} day")->format('Y-m-d');
        // Victoires J-9, J-8, J-7 (série de 3), trou, J-4 (abandon), J-2, J-1 (série de 2)
        foreach ([9, 8, 7, 2, 1] as $back) {
            $this->insertSession($uid, 'classic', $d($back), "T{$back}", 'win', 2, 1000, true);
        }
        $this->insertSession($uid, 'classic', $d(4), 'G', 'giveup', 5, 1000, true);

        $this->assertSame(3, personadle_expert_streak_record(self::$pdo, $uid, 'classic'));
        $this->assertSame(0, personadle_expert_streak_record(self::$pdo, $uid, 'music'), 'aucune partie → 0');
    }

    public function testExpertStatsAreEmptyForAPlayerWhoNeverPlayedExpert(): void
    {
        $uid   = $this->makeUser();
        $today = (new DateTime('now', new DateTimeZone('Europe/Paris')))->format('Y-m-d');
        personadle_record_game_session(self::$pdo, $uid, 'music', $today, 'X', 'win', 1, 1000, []);

        $this->assertSame([], personadle_expert_stats_by_mode(self::$pdo, $uid));
    }

    /** Insertion directe — contourne l'agrégation pour composer un historique arbitraire. */
    private function insertSession(
        int $userId, string $mode, string $date, string $target,
        string $result, int $attempts, int $timeMs, bool $isExpert
    ): void {
        self::$pdo->prepare(
            'INSERT INTO game_sessions
                (user_id, mode, is_expert, played_date, target_name, result, attempts, time_ms, active_filters)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute([$userId, $mode, $isExpert ? 1 : 0, $date, $target, $result, $attempts, $timeMs, '[]']);
    }

    // ── Top 3 hebdo Discord (api/cron/discord_weekly.php) ───────────────────

    public function testWeeklyPodiumRanksByWinsThenFewerGamesAndKeepsExpertApart(): void
    {
        require_once __DIR__ . '/../../api/lib/weekly_podium.php';
        // Fenêtre dans le futur : la base de test est partagée avec les autres
        // tests, qui insèrent des parties « aujourd'hui ». Ici, seules nos lignes.
        $monday = '2100-01-04';
        $mk = function (string $suffix) {
            return $this->makeUser('wk' . $suffix);
        };
        [$a, $b, $c, $d, $e, $f, $g, $h] = array_map($mk, ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
        $pseudo = fn(int $uid): string => (string) self::$pdo->query("SELECT pseudo FROM users WHERE id = {$uid}")->fetchColumn();

        foreach ([1, 2, 3] as $i) $this->insertSession($a, 'classic', "2100-01-0{$i}", "A{$i}", 'win', 2, 1000, false); // AVANT lundi : hors fenêtre
        $this->insertSession($a, 'classic', '2100-01-04', 'A0', 'win', 2, 1000, false);
        $this->insertSession($a, 'emoji',   '2100-01-05', 'A4', 'win', 2, 1000, false);
        $this->insertSession($a, 'emoji',   '2100-01-05', 'A5', 'win', 2, 1000, false);
        $this->insertSession($a, 'emoji',   '2100-01-06', 'A6', 'giveup', 9, 1000, false); // A : 3 victoires / 4 parties
        foreach ([4, 5, 6] as $i) $this->insertSession($b, 'music', "2100-01-0{$i}", "B{$i}", 'win', 1, 1000, false); // B : 3 / 3
        $this->insertSession($c, 'classic', '2100-01-05', 'C1', 'win', 3, 1000, false);
        $this->insertSession($c, 'classic', '2100-01-06', 'C2', 'giveup', 9, 1000, false); // C : 1 / 2
        foreach ([1, 2, 3, 4, 5] as $i) $this->insertSession($d, 'classic', '2100-01-03', "D{$i}", 'win', 1, 1000, false); // dimanche d'avant
        $this->insertSession($e, 'classic', '2100-01-05', 'E1', 'win', 1, 1000, true);
        $this->insertSession($e, 'classic', '2100-01-06', 'E2', 'win', 1, 1000, true);     // Expert seulement
        $this->insertSession($f, 'classic', '2100-01-05', 'F1', 'giveup', 9, 1000, false); // aucune victoire
        foreach ([4, 5, 6, 7] as $i) $this->insertSession($g, 'classic', "2100-01-0{$i}", "G{$i}", 'win', 1, 1000, false);
        self::$pdo->exec("UPDATE users SET is_deleted = 1 WHERE id = {$g}");               // compte supprimé
        $this->insertSession($h, 'silhouette', '2100-01-05', 'H1', 'win', 1, 1000, false); // H : 1 / 1

        // Rejouer ne compte pas : même vue que le classement, vers lequel le message renvoie
        self::$pdo->exec("UPDATE game_sessions SET is_daily = 1 WHERE played_date >= '2100-01-01'");
        foreach ([1, 2, 3] as $i) $this->insertSession($h, 'silhouette', '2100-01-05', "R{$i}", 'win', 1, 1000, false);

        $normal = personadle_weekly_podium(self::$pdo, $monday, false);
        $this->assertSame(
            [[$pseudo($b), 3, 3], [$pseudo($a), 3, 4], [$pseudo($h), 1, 1]],
            array_map(fn($p) => [$p['pseudo'], $p['wins'], $p['games']], $normal),
            'B avant A (autant de victoires, moins de parties) ; H avant C ; D, F, G exclus ; E est Expert'
        );

        $expert = personadle_weekly_podium(self::$pdo, $monday, true);
        $this->assertSame([[$pseudo($e), 2, 2]], array_map(fn($p) => [$p['pseudo'], $p['wins'], $p['games']], $expert));

        $this->assertSame([], personadle_weekly_podium(self::$pdo, '2100-02-01', false), 'semaine vide → rien à poster');

        // Le badge du podium : aux trois de chaque tableau, à personne d'autre, rejouable
        $holders = fn(): array => array_map('intval', self::$pdo->query(
            "SELECT user_id FROM badges_unlocked WHERE badge_id = 'top_of_the_ranks' AND user_id >= {$a} ORDER BY user_id"
        )->fetchAll(PDO::FETCH_COLUMN));
        personadle_grant_podium_badge(self::$pdo, [...$normal, ...$expert]);
        $this->assertSame([$a, $b, $e, $h], $holders());
        personadle_grant_podium_badge(self::$pdo, [...$normal, ...$expert]);
        $this->assertSame([$a, $b, $e, $h], $holders());
        personadle_grant_podium_badge(self::$pdo, []);
    }

    public function testYearRecapSocialAndRankingPages(): void
    {
        require_once __DIR__ . '/../../api/lib/year_recap.php';
        [$me, $close, $far, $gone] = array_map(fn($s) => $this->makeUser('rc' . $s), ['a', 'b', 'c', 'd']);
        $link = self::$pdo->prepare("INSERT INTO friendships (requester_id, addressee_id, status, accepted_at) VALUES (?, ?, 'accepted', ?)");
        $link->execute([$me, $close, '2037-03-01 10:00:00']);
        $link->execute([$far, $me, '2036-03-01 10:00:00']);
        $link->execute([$me, $gone, '2037-04-01 10:00:00']);
        $bond = self::$pdo->prepare('INSERT INTO social_links (user_a_id, user_b_id, `rank`, xp) VALUES (?, ?, ?, ?)');
        $bond->execute([$me, $close, 7, 900]);
        $bond->execute([$me, $far, 3, 200]);
        $bond->execute([$me, $gone, 10, 5000]); // le plus fort, mais le compte est supprimé
        self::$pdo->exec("UPDATE users SET is_deleted = 1 WHERE id = {$gone}");
        $win = self::$pdo->prepare('INSERT INTO challenge_wins (user_id, mode, message_id, won_at) VALUES (?, ?, ?, ?)');
        foreach (['music', 'music', 'emoji'] as $i => $mode) $win->execute([$me, $mode, 900000 + $i, '2037-05-01 10:00:00']);
        $win->execute([$me, 'classic', 900009, '2036-12-31 10:00:00']);

        $pseudo = (string) self::$pdo->query("SELECT pseudo FROM users WHERE id = {$close}")->fetchColumn();
        $social = personadle_recap_social(self::$pdo, $me, '2037-01-01', '2037-12-31');
        $this->assertSame(2, $social['friends']);
        $this->assertSame(1, $social['friends_made']);
        $this->assertSame($pseudo, $social['best_friend']['pseudo']);
        $this->assertSame(7, $social['best_friend']['rank']);
        $this->assertSame([3, 'music', 0], [$social['challenges_won'], $social['challenge_mode'], $social['challenges_sent']]);
        // Lien toujours là, amitié rompue : on ne le montre plus
        self::$pdo->exec("DELETE FROM friendships WHERE requester_id = {$me} AND addressee_id = {$close}");
        $this->assertSame(3, personadle_recap_social(self::$pdo, $me, '2037-01-01', '2037-12-31')['best_friend']['rank']);

        // Classement : 2020 est passée, ses semaines comptent. $me 1er une semaine, 2e l'autre.
        foreach (['2020-03-02', '2020-03-03'] as $i => $day) $this->insertSession($me, 'classic', $day, "M{$i}", 'win', 1, 1000, false);
        foreach (['2020-03-02', '2020-03-09', '2020-03-10'] as $i => $day) $this->insertSession($close, 'classic', $day, "C{$i}", 'win', 1, 1000, false);
        $this->insertSession($me, 'classic', '2020-03-09', 'M9', 'win', 1, 1000, true); // Expert : à part
        $this->insertSession($gone, 'classic', '2020-03-02', 'G1', 'win', 1, 1000, false);
        $rank = fn(int $id) => personadle_recap_ranking(self::$pdo, $id, '2020-01-01', '2020-12-31');
        $this->assertSame(['position' => 2, 'total' => 2, 'best_week' => 1, 'podiums' => 1], $rank($me));
        $this->assertSame(['position' => 1, 'total' => 2, 'best_week' => 1, 'podiums' => 2], $rank($close));
        $this->assertNull($rank($far));
    }

    public function testYearRecapUsesParisYearsAndPortugueseTitles(): void
    {
        require_once __DIR__ . '/../../api/lib/year_recap.php';
        $this->assertSame(['2037-12-31 23:00:00', '2038-12-31 22:59:59'], personadle_recap_bounds_utc('2038-01-01', '2038-12-31'));

        $me    = $this->makeUser('rcy');
        $title = self::$pdo->query("SELECT id, name_en, name_pt FROM titles WHERE slug = 'yukari_make_a_wish'")->fetch(PDO::FETCH_ASSOC);
        // 0 h 20 à Paris le 1er janvier 2038 : encore le 31 décembre en UTC
        self::$pdo->exec("INSERT INTO badges_unlocked (user_id, badge_id, unlocked_at) VALUES ({$me}, 'new_year_2027', '2037-12-31 23:20:00')");
        self::$pdo->exec("INSERT INTO user_titles (user_id, title_id, unlocked_at) VALUES ({$me}, {$title['id']}, '2037-12-31 23:20:00')");

        $old = personadle_year_recap(self::$pdo, $me, 2037, 'pt');
        $new = personadle_year_recap(self::$pdo, $me, 2038, 'pt');
        $this->assertSame([0, 0, null], [$old['badges'], $old['titles'], $old['style']['rare_badge']]);
        $this->assertSame([1, 1, 'new_year_2027'], [$new['badges'], $new['titles'], $new['style']['rare_badge']['id']]);
        $this->assertNotSame($title['name_en'], $title['name_pt']);
        $this->assertSame($title['name_pt'], $new['style']['rare_title']['name']);
    }

    // ── Fêtes : calendrier, objectif commun, cadeaux, tenue portée (2.3.5) ───

    public function testHolidayCalendarFollowsThePlayer(): void
    {
        require_once __DIR__ . '/../../api/lib/holidays.php';
        $me  = $this->makeUser('hol');
        $at  = fn(string $d) => personadle_holidays(self::$pdo, $me, new DateTimeImmutable("$d 15:00:00", new DateTimeZone('Europe/Paris')));
        $get = fn(array $list, string $id) => array_column($list, null, 'id')[$id] ?? null;

        foreach (['classic', 'emoji', 'music'] as $i => $mode) $this->insertSession($me, $mode, '2026-12-22', "T{$i}", 'win', 1, 1000, false);
        $this->insertSession($me, 'personae', '2026-12-22', 'T9', 'giveup', 3, 1000, false);
        $this->insertSession($me, 'silhouette', '2026-12-19', 'T8', 'win', 1, 1000, false); // la veille

        $list = $at('2026-12-24');
        $this->assertSame(['christmas', 'silent_night'], array_values(array_intersect(array_column($list, 'id'), ['silent_night', 'christmas'])));
        $xmas = $get($list, 'christmas');
        $this->assertSame(['active', 8, 'jack_frost'], [$xmas['status'], $xmas['days_left'], $xmas['frame']]);
        $this->assertSame([3, 6, false], [$xmas['title']['modes_won'], $xmas['title']['modes_needed'], $xmas['title']['owned']]);
        $this->assertSame(1, $get($at('2026-12-31'), 'christmas')['days_left']);

        // Les fêtes annuelles passent à l'année suivante, Pâques comprise
        $this->assertSame(['2027-10-25', '2027-10-31', 'upcoming'], array_slice(array_values($get($list, 'halloween')), 1, 3));
        $this->assertSame('2027-03-28', $get($list, 'easter')['from']);
        // Une fête datée finie : visible seulement si on en a gardé quelque chose
        $this->assertNull($get($at('2027-01-20'), 'christmas'));
        self::$pdo->exec("INSERT INTO badges_unlocked (user_id, badge_id) VALUES ({$me}, 'christmas_2026')");
        $late = $at('2027-01-20');
        $this->assertSame('past', end($late)['status']);
    }

    public function testCommunityGoalCountsOneGamePerModeAndDayAndRewardsPlayers(): void
    {
        require_once __DIR__ . '/../../api/lib/holidays.php';
        [$a, $b, $idle] = array_map(fn($s) => $this->makeUser('goal' . $s), ['a', 'b', 'c']);
        $mode = '2091-01-01:2091-01-31';
        $met  = fn(int $id, int $target) => personadle_condition_allows_unlock(self::$pdo, $id, 'community_goal', $mode, $target);

        for ($i = 0; $i < 5; $i++) $this->insertSession($a, 'classic', '2091-01-10', "R{$i}", 'win', 1, 1000, false); // 5 replays = 1
        $this->insertSession($a, 'classic', '2091-01-10', 'X', 'win', 1, 1000, true); // Expert : à part
        $this->insertSession($b, 'emoji', '2091-01-31', 'Y', 'giveup', 4, 1000, false);
        $this->insertSession($b, 'emoji', '2091-02-01', 'Z', 'win', 1, 1000, false); // trop tard

        $this->assertSame(3, personadle_community_games(self::$pdo, ['2091-01-01', '2091-01-31']));
        $this->assertSame([true, true, false], [$met($a, 3), $met($b, 3), $met($idle, 3)]);
        $this->assertFalse($met($a, 4));
    }

    public function testCommunityGoalIsAnnouncedOnItsDays(): void
    {
        require_once __DIR__ . '/../../api/lib/holidays.php';
        $say = fn(string $d) => personadle_goal_announcement(self::$pdo, new DateTimeImmutable($d));
        foreach (['2027-01-14', '2027-01-16', '2027-02-16'] as $quiet) $this->assertNull($say($quiet), $quiet);
        foreach (['2027-01-15', '2027-01-18', '2027-02-12', '2027-02-14'] as $day) $this->assertStringContainsString('/ 9 000', (string) $say($day), $day);
        $this->assertStringContainsString("s'arrête là", (string) $say('2027-02-15'));
    }

    public function testFriendGiftsOpenOncePerYearAndWhiteDayOnlyAnswers(): void
    {
        require_once __DIR__ . '/../../api/lib/friend_gifts.php';
        require_once __DIR__ . '/../../api/lib/social_link_interaction.php';
        [$a, $b] = [$this->makeUser('gfa'), $this->makeUser('gfb')];
        $on   = fn(string $d) => new DateTimeImmutable("$d 12:00:00", new DateTimeZone('Europe/Paris'));
        $code = fn(int $from, int $to, string $action, string $d) => personadle_gift_refusal(self::$pdo, $from, $to, $action, $on($d))[0] ?? null;

        $this->assertSame(403, $code($a, $b, 'gift_chocolate', '2030-02-12'));
        $this->assertNull($code($a, $b, 'gift_chocolate', '2030-02-13'));
        $sent = personadle_perform_social_link_interaction(self::$pdo, $a, $b, 'gift_chocolate');
        $this->assertSame(25, $sent['xp_gained']);
        self::$pdo->exec("UPDATE social_link_interactions SET created_at = '2030-02-13 11:00:00' WHERE social_link_id = {$sent['link_id']}");

        $this->assertSame(409, $code($a, $b, 'gift_chocolate', '2030-02-14'), 'une fois par an, pas une fois par jour');
        $this->assertNull($code($b, $a, 'gift_chocolate', '2030-02-14'), 'l’autre peut offrir aussi');
        $this->assertNull($code($a, $b, 'gift_chocolate', '2031-02-14'));
        $this->assertNull($code($b, $a, 'gift_white_day', '2030-03-14'));
        $this->assertSame(403, $code($a, $b, 'gift_white_day', '2030-03-14'), 'rien reçu, rien à rendre');
        $this->assertSame(403, $code($b, $a, 'gift_white_day', '2030-02-14'));
    }

    public function testFullMoonRequestsAreReadFromTheNight(): void
    {
        require_once __DIR__ . '/../../api/lib/full_moon.php';
        $u     = $this->makeUser('moon');
        $today = (string) self::$pdo->query('SELECT CURDATE()')->fetchColumn();
        $count = fn(string $request, ?string $day = null) => personadle_moon_progress(self::$pdo, $u, $day ?? $today, $request);

        $this->winTarget($u, 'classic', 'Aigis', 0, 3);
        $this->winTarget($u, 'emoji', 'Aigis', 0, 4);                             // déjà trouvée, et un essai de trop
        $this->winTarget($u, 'alloutattack', 'Shadow Suit ( Mitsuru Kirijo )', 1); // une tenue compte pour qui la porte
        $this->winTarget($u, 'alloutattack', 'Elizabeth');
        $this->assertSame([2, 3, 3], [$count('sees'), $count('modes'), $count('swift')]);
        $this->assertSame(0, $count('modes', '2001-01-09'), 'une autre nuit ne compte pas');
    }

    public function testFullMoonRewardIsGivenOncePerNight(): void
    {
        require_once __DIR__ . '/../../api/lib/full_moon.php';
        require_once __DIR__ . '/../../api/lib/social_link_interaction.php';
        [$a, $b, $c] = [$this->makeUser('ma'), $this->makeUser('mb'), $this->makeUser('mc')];
        $on     = fn(string $d) => new DateTimeImmutable("$d 21:00:00", new DateTimeZone('Europe/Paris'));
        $refuse = fn(int $who, string $d) => personadle_moon_refusal(self::$pdo, $who, $who, $on($d))[0] ?? null;
        $won    = function (int $who, string $d): void {
            foreach (['Aigis', 'Koromaru', 'Ken Amada'] as $name) $this->winTarget($who, 'classic', $name);
            self::$pdo->prepare('UPDATE game_sessions SET played_date = ? WHERE user_id = ?')->execute([$d, $who]);
        };
        // 22 janvier 2027 : la requête du S.E.E.S.
        $this->assertSame(403, $refuse($a, '2027-01-22'), 'requête pas remplie');
        $won($a, '2027-01-22');
        $this->assertSame(403, $refuse($a, '2027-01-21'), 'la lune n’est pas pleine');
        $this->assertNull($refuse($a, '2027-01-22'));
        $this->assertNull($refuse($a, '2027-01-23'), 'encore à prendre le lendemain');
        $this->assertSame(403, $refuse($a, '2027-01-24'));

        $gain = personadle_perform_social_link_interaction(self::$pdo, $a, $b, 'full_moon');
        $this->assertSame([150, 150], [$gain['xp_gained'], $gain['new_xp']]);
        self::$pdo->exec("UPDATE social_link_interactions SET created_at = '2027-01-22 20:30:00' WHERE social_link_id = {$gain['link_id']}");
        $this->assertSame(409, $refuse($a, '2027-01-22'), 'un seul ami par pleine lune, quel qu’il soit');
        $this->assertSame(409, $refuse($a, '2027-01-23'));
        $this->assertSame($b, personadle_moon_claim(self::$pdo, $a, '2027-01-22')['friend_id'] ?? null);
        $this->assertNull(personadle_moon_claim(self::$pdo, $b, '2027-01-22'), 'recevoir n’empêche pas de choisir');

        // Ils se choisissent tous les deux : 200 chacun
        [$d, $e] = [$this->makeUser('md'), $this->makeUser('me')];
        personadle_perform_social_link_interaction(self::$pdo, $d, $e, 'full_moon');
        $this->assertSame(400, personadle_perform_social_link_interaction(self::$pdo, $e, $d, 'full_moon')['new_xp']);
        $this->assertNull(personadle_moon_claim(self::$pdo, $c, '2027-01-22'));

        // L'un le soir, l'autre le lendemain : 200 chacun aussi
        [$f, $g] = [$this->makeUser('mf'), $this->makeUser('mg')];
        $link    = personadle_perform_social_link_interaction(self::$pdo, $f, $g, 'full_moon')['link_id'];
        self::$pdo->exec("UPDATE social_link_interactions SET created_at = created_at - INTERVAL 1 DAY WHERE social_link_id = $link");
        $yesterday = (new DateTimeImmutable('yesterday', new DateTimeZone('Europe/Paris')))->format('Y-m-d');
        $late      = personadle_perform_social_link_interaction(self::$pdo, $g, $f, 'full_moon', personadle_moon_claim_window($yesterday));
        $this->assertSame([200, 400], [$late['xp_gained'], $late['new_xp']]);
    }

    public function testFullMoonRankingCountsDailyWinsThenFewestTries(): void
    {
        require_once __DIR__ . '/../../api/lib/full_moon.php';
        [$a, $b, $c, $gone] = [$this->makeUser('ra'), $this->makeUser('rb'), $this->makeUser('rc'), $this->makeUser('rd')];
        $this->winTarget($a, 'classic', 'Aigis', 0, 5);
        $this->winTarget($a, 'classic', 'Aigis', 1, 4);
        $this->winTarget($b, 'classic', 'Aigis', 0, 2);
        $this->winTarget($b, 'emoji', 'Aigis', 0, 2);
        $this->winTarget($c, 'classic', 'Aigis', 0, 1);
        $this->winTarget($gone, 'classic', 'Aigis', 0, 1);
        self::$pdo->exec("UPDATE users SET is_deleted = 1 WHERE id = $gone");
        self::$pdo->exec("UPDATE game_sessions SET played_date = '2027-01-22', is_daily = 1 WHERE user_id IN ($a, $b, $c, $gone)");
        // Des rejouées à la pelle ne font pas monter
        for ($i = 0; $i < 4; $i++) $this->winTarget($c, 'emoji', 'Koromaru', 0, 1);
        self::$pdo->exec("UPDATE game_sessions SET played_date = '2027-01-22' WHERE user_id = $c");

        $rows = array_column(personadle_moon_ranking(self::$pdo, '2027-01-22'), null, 'user_id');
        $this->assertSame([$b, $a, $c], array_values(array_intersect(array_keys($rows), [$a, $b, $c, $gone])));
        $this->assertSame([2, 9], [$rows[$a]['wins'], $rows[$a]['attempts']]);

        $board = personadle_moon_leaderboard(self::$pdo, '2027-01-22', $c, 1);
        $this->assertCount(1, $board['top']);
        $this->assertSame($c, $board['me']['user_id'] ?? null, 'sa ligne le suit hors du haut du tableau');
        $say = fn(string $d) => personadle_moon_announcement(self::$pdo, new DateTimeImmutable("$d 08:00", new DateTimeZone('Europe/Paris')));
        $this->assertStringContainsString('🥇', $say('2027-01-23')['value']);
        $this->assertNull($say('2027-01-20'));
        $this->assertStringContainsString('S.E.E.S.', $say('2027-01-21')['value'], 'la requête, dès la veille');
        $this->assertSame($say('2027-01-21')['value'], $say('2027-01-22')['value']);
        $this->assertNotSame($say('2027-01-21')['name'], $say('2027-01-22')['name']);
        $this->assertStringContainsString('+150 XP', $say('2028-07-06')['value'], 'même quand Tanabata a la parole');
    }

    public function testWornItemsCountDaysNotGames(): void
    {
        require_once __DIR__ . '/../../api/lib/worn_items.php';
        $me = $this->makeUser('worn');
        $title = (int) self::$pdo->query('SELECT id FROM titles ORDER BY id LIMIT 1')->fetchColumn();
        self::$pdo->prepare('INSERT INTO profiles (user_id, equipped_title_id, selected_badges, settings) VALUES (?, ?, ?, ?)
                             ON DUPLICATE KEY UPDATE equipped_title_id = VALUES(equipped_title_id), selected_badges = VALUES(selected_badges), settings = VALUES(settings)')
            ->execute([$me, $title, '["halloween","night_owl"]', '{"avatar_frame":"fireworks"}']);
        foreach (['2090-05-01', '2090-05-01', '2090-05-02', '2090-05-01'] as $day) personadle_log_worn_items(self::$pdo, $me, $day);
        self::$pdo->exec("UPDATE profiles SET settings = '{\"avatar_frame\":\"<script>\"}', equipped_title_id = NULL WHERE user_id = {$me}");
        personadle_log_worn_items(self::$pdo, $me, '2091-01-01');

        $rows = self::$pdo->query("SELECT year, kind, item, days FROM worn_items WHERE user_id = {$me} ORDER BY year, kind, item")->fetchAll(PDO::FETCH_NUM);
        $slug = (string) self::$pdo->query("SELECT slug FROM titles WHERE id = {$title}")->fetchColumn();
        $this->assertEquals([
            [2090, 'badge', 'halloween', 2], [2090, 'badge', 'night_owl', 2], [2090, 'frame', 'fireworks', 2], [2090, 'title', $slug, 2],
            [2091, 'badge', 'halloween', 1], [2091, 'badge', 'night_owl', 1],
        ], $rows);
    }

    // ── Migration 032 : toutes les parties comptent ─────────────────────────

    public function testEveryGameOfTheDayIsRecordedAndCounted(): void
    {
        $uid   = $this->makeUser();
        $today = (new DateTime('now', new DateTimeZone('Europe/Paris')))->format('Y-m-d');

        // Trois parties le même jour, dans le même mode : plus de plafond quotidien.
        personadle_record_game_session(self::$pdo, $uid, 'music', $today, 'A', 'win', 2, 1000, [], false, 'c1');
        personadle_record_game_session(self::$pdo, $uid, 'music', $today, 'B', 'win', 3, 1000, [], false, 'c2');
        $out = personadle_record_game_session(self::$pdo, $uid, 'music', $today, 'C', 'giveup', 8, 1000, [], false, 'c3');

        $this->assertSame(3, $out['stats']['games'], 'les replays doivent compter');
        $this->assertSame(2, $out['stats']['wins']);
        $this->assertSame(1, $out['stats']['giveups']);
    }

    public function testReplayingTheSameClientSessionIdIsRejected(): void
    {
        $uid   = $this->makeUser();
        $today = (new DateTime('now', new DateTimeZone('Europe/Paris')))->format('Y-m-d');

        personadle_record_game_session(self::$pdo, $uid, 'music', $today, 'A', 'win', 2, 1000, [], false, 'dup-1');

        // savePendingSession() rejoue sa file après un timeout sur une requête que le
        // serveur avait pourtant traitée : la clé d'idempotence doit l'absorber.
        $this->expectException(PersonadleDuplicateSessionException::class);
        personadle_record_game_session(self::$pdo, $uid, 'music', $today, 'A', 'win', 2, 1000, [], false, 'dup-1');
    }

    public function testStreakCountsDistinctDaysNotGames(): void
    {
        $uid   = $this->makeUser();
        $today = new DateTime('now', new DateTimeZone('Europe/Paris'));
        $d0 = $today->format('Y-m-d');
        $d1 = (clone $today)->modify('-1 day')->format('Y-m-d');

        personadle_record_game_session(self::$pdo, $uid, 'music', $d1, 'A', 'win', 1, 1000, [], false, 's1');
        $out = personadle_record_game_session(self::$pdo, $uid, 'music', $d0, 'B', 'win', 1, 1000, [], false, 's2');
        $this->assertSame(2, $out['stats']['streak'], 'deux jours consécutifs = streak 2');

        // Trois parties de plus aujourd'hui ne doivent PAS gonfler la streak : elle
        // mesure la régularité, pas le volume.
        foreach (['s3', 's4', 's5'] as $i => $cid) {
            $out = personadle_record_game_session(self::$pdo, $uid, 'music', $d0, "X$i", 'win', 1, 1000, [], false, $cid);
        }
        $this->assertSame(2, $out['stats']['streak']);
        $this->assertSame(5, $out['stats']['games']);
    }

    public function testAGiveupDoesNotBreakADayAlreadyWon(): void
    {
        $uid   = $this->makeUser();
        $today = (new DateTime('now', new DateTimeZone('Europe/Paris')))->format('Y-m-d');

        personadle_record_game_session(self::$pdo, $uid, 'music', $today, 'A', 'win', 1, 1000, [], false, 'g1');
        $out = personadle_record_game_session(self::$pdo, $uid, 'music', $today, 'B', 'giveup', 8, 1000, [], false, 'g2');

        // Le jour compte comme gagné dès qu'une partie l'est : abandonner un replay
        // ne doit pas effacer la victoire du matin.
        $this->assertSame(1, $out['stats']['streak']);
    }

    public function testAWinLaterInTheDayRepairsAStreakBrokenByAnEarlierGiveup(): void
    {
        $uid   = $this->makeUser();
        $today = (new DateTime('now', new DateTimeZone('Europe/Paris')))->format('Y-m-d');

        personadle_record_game_session(self::$pdo, $uid, 'music', $today, 'A', 'giveup', 8, 1000, [], false, 'r1');
        $out = personadle_record_game_session(self::$pdo, $uid, 'music', $today, 'B', 'win', 2, 1000, [], false, 'r2');

        $this->assertSame(1, $out['stats']['streak'], 'la journée est gagnée, donc la streak repart');
    }

    public function testGrantSocialLinkXpViaProcedureInsertsRankupNotifOnRankUp(): void
    {
        require_once __DIR__ . '/../../api/lib/social_link_xp_grant.php';

        $userA = $this->makeUser('a');
        $userB = $this->makeUser('b');

        $stmt = self::$pdo->prepare('SELECT get_or_create_social_link(?, ?) AS link_id');
        $stmt->execute([min($userA, $userB), max($userA, $userB)]);
        $linkId = (int) $stmt->fetchColumn();

        // XP requis pour le rang 2 (cf. social_link_ranks) : on force un gros
        // apport pour être certain de franchir un palier quel que soit le seuil.
        $result = personadle_grant_social_link_xp_via_procedure(self::$pdo, $linkId, 10000, $userB, $userA);

        $this->assertTrue($result['ranked_up']);
        $this->assertGreaterThan(1, $result['new_rank']);

        $notif = self::$pdo->prepare(
            'SELECT recipient_id, partner_id, new_rank FROM social_link_rankup_notifs WHERE recipient_id = ? ORDER BY id DESC LIMIT 1'
        );
        $notif->execute([$userB]);
        $row = $notif->fetch();

        $this->assertNotFalse($row);
        $this->assertSame($userA, (int) $row['partner_id']);
        $this->assertSame($result['new_rank'], (int) $row['new_rank']);
    }

    public function testGrantSocialLinkXpViaProcedureNoNotifWithoutRankUp(): void
    {
        require_once __DIR__ . '/../../api/lib/social_link_xp_grant.php';

        $userA = $this->makeUser('c');
        $userB = $this->makeUser('d');

        $stmt = self::$pdo->prepare('SELECT get_or_create_social_link(?, ?) AS link_id');
        $stmt->execute([min($userA, $userB), max($userA, $userB)]);
        $linkId = (int) $stmt->fetchColumn();

        // 1 XP ne franchit aucun palier depuis un lien tout neuf (rang 1, xp 0).
        $result = personadle_grant_social_link_xp_via_procedure(self::$pdo, $linkId, 1, $userB, $userA);

        $this->assertFalse($result['ranked_up']);

        $notif = self::$pdo->prepare('SELECT id FROM social_link_rankup_notifs WHERE recipient_id = ?');
        $notif->execute([$userB]);
        $this->assertFalse($notif->fetch());
    }

    // ── Modération avec messages (migration 042) — api/lib/moderation.php ────

    public function testBanStateCarriesReasonAndUntil(): void
    {
        $uid = $this->makeUser();
        self::$pdo->prepare("UPDATE users SET is_banned = 1, ban_reason = 'Triche', banned_at = NOW(),
                             banned_until = DATE_ADD(NOW(), INTERVAL 1 DAY) WHERE id = ?")->execute([$uid]);
        $row = self::$pdo->query("SELECT id, is_banned, ban_reason, banned_until FROM users WHERE id = $uid")->fetch();

        $state = personadle_ban_state(self::$pdo, $row);
        $this->assertNotNull($state);
        $this->assertSame('Triche', $state['reason']);
        $this->assertNotNull($state['until']);
    }

    public function testExpiredBanIsLiftedOnCheck(): void
    {
        $uid = $this->makeUser();
        self::$pdo->prepare("UPDATE users SET is_banned = 1, ban_reason = 'Échu', banned_at = NOW(),
                             banned_until = DATE_SUB(NOW(), INTERVAL 1 MINUTE) WHERE id = ?")->execute([$uid]);
        $row = self::$pdo->query("SELECT id, is_banned, ban_reason, banned_until FROM users WHERE id = $uid")->fetch();

        $this->assertNull(personadle_ban_state(self::$pdo, $row), 'un ban échu ne bloque plus');
        $after = self::$pdo->query("SELECT is_banned, ban_reason, banned_until FROM users WHERE id = $uid")->fetch();
        $this->assertSame(0, (int) $after['is_banned'], 'et il est levé en base');
        $this->assertNull($after['ban_reason']);
        $this->assertNull($after['banned_until']);
    }

    public function testPermanentBanNeverExpires(): void
    {
        $uid = $this->makeUser();
        self::$pdo->prepare("UPDATE users SET is_banned = 1, banned_until = NULL WHERE id = ?")->execute([$uid]);
        $row = self::$pdo->query("SELECT id, is_banned, ban_reason, banned_until FROM users WHERE id = $uid")->fetch();
        $state = personadle_ban_state(self::$pdo, $row);
        $this->assertNotNull($state);
        $this->assertNull($state['until']);
        $this->assertNull($state['reason']);
    }

    public function testMaintenanceStateFollowsSiteSettings(): void
    {
        personadle_set_site_setting(self::$pdo, 'maintenance_enabled', '0', null);
        // Le cache statique de personadle_site_setting() est par processus : on lit
        // via un état qui n'a pas encore été mis en cache dans ce test.
        $direct = self::$pdo->query("SELECT setting_value FROM site_settings WHERE setting_key = 'maintenance_enabled'")->fetchColumn();
        $this->assertSame('0', $direct);

        personadle_set_site_setting(self::$pdo, 'maintenance_enabled', '1', null);
        personadle_set_site_setting(self::$pdo, 'maintenance_message_fr', 'Migration', null);
        $direct = self::$pdo->query("SELECT setting_value FROM site_settings WHERE setting_key = 'maintenance_message_fr'")->fetchColumn();
        $this->assertSame('Migration', $direct, 'upsert : la valeur est remplacée, pas dupliquée');
        $count = (int) self::$pdo->query("SELECT COUNT(*) FROM site_settings WHERE setting_key = 'maintenance_enabled'")->fetchColumn();
        $this->assertSame(1, $count);

        personadle_set_site_setting(self::$pdo, 'maintenance_enabled', '0', null);
    }

    public function testActiveAnnouncementsRespectWindowAndFlag(): void
    {
        self::$pdo->exec("DELETE FROM announcements");
        self::$pdo->exec("INSERT INTO announcements (level, message_fr, is_active) VALUES ('info', 'Toujours', 1)");
        self::$pdo->exec("INSERT INTO announcements (level, message_fr, is_active) VALUES ('info', 'Inactive', 0)");
        self::$pdo->exec("INSERT INTO announcements (level, message_fr, is_active, starts_at) VALUES ('warning', 'Future', 1, DATE_ADD(NOW(), INTERVAL 1 DAY))");
        self::$pdo->exec("INSERT INTO announcements (level, message_fr, is_active, ends_at) VALUES ('warning', 'Passée', 1, DATE_SUB(NOW(), INTERVAL 1 DAY))");
        self::$pdo->exec("INSERT INTO announcements (level, message_fr, message_en, is_active) VALUES ('maintenance', 'Bientôt', 'Soon', 1)");

        $list = personadle_active_announcements(self::$pdo);
        $msgs = array_column($list, 'message_fr');
        $this->assertContains('Toujours', $msgs);
        $this->assertContains('Bientôt', $msgs);
        $this->assertNotContains('Inactive', $msgs);
        $this->assertNotContains('Future', $msgs);
        $this->assertNotContains('Passée', $msgs);
        $this->assertSame('maintenance', $list[0]['level'], 'la maintenance passe devant');
        self::$pdo->exec("DELETE FROM announcements");
    }

    /**
     * Erreurs JS des joueurs (api/client_errors.php) : une même empreinte n'est
     * « nouvelle » qu'une fois par fenêtre — c'est ce qui borne les écritures en
     * base et les alertes Discord quand 200 joueurs tombent sur le même bug.
     */
    public function testClientErrorFingerprintIsNewOncePerWindow(): void
    {
        $fp = 'test' . bin2hex(random_bytes(6));
        self::$pdo->prepare('DELETE FROM rate_limits WHERE rl_key = ?')->execute(['client-error-fp:' . $fp]);

        $this->assertTrue(personadle_client_error_is_new(self::$pdo, $fp, 3600));
        $this->assertFalse(personadle_client_error_is_new(self::$pdo, $fp, 3600), 'second joueur, même bug : pas nouveau');
        $this->assertFalse(personadle_client_error_is_new(self::$pdo, $fp, 3600));

        // Fenêtre écoulée : on la recule d'une heure, l'erreur redevient signalable.
        self::$pdo->prepare('UPDATE rate_limits SET window_start = window_start - 7200 WHERE rl_key = ?')
            ->execute(['client-error-fp:' . $fp]);
        $this->assertTrue(personadle_client_error_is_new(self::$pdo, $fp, 3600));

        self::$pdo->prepare('DELETE FROM rate_limits WHERE rl_key = ?')->execute(['client-error-fp:' . $fp]);
    }

    /** @return array<string,int|float> « nom{étiquettes} » => valeur */
    private function metrics(string $day): array
    {
        $flat = [];
        foreach (personadle_metrics_collect(self::$pdo, $day) as $name => $m) {
            foreach ($m['values'] as [$labels, $value]) {
                $flat[$name . '{' . implode(',', $labels) . '}'] = $value;
            }
        }
        return $flat;
    }

    public function testMetricsCountGamesAndPlayersPerParisDay(): void
    {
        $day    = '2031-05-10'; // loin de toute donnée réelle : la base de dev n'est pas vide
        $before = $this->metrics($day);
        $this->assertSame(0, $before['personadle_games{today,classic,normal}']);

        [$a, $b] = [$this->makeUser('ma'), $this->makeUser('mb')];
        $add = self::$pdo->prepare(
            'INSERT INTO game_sessions (user_id, mode, is_expert, played_date, target_name, result, attempts) VALUES (?, ?, ?, ?, ?, ?, 3)'
        );
        $add->execute([$a, 'classic', 0, $day, 'X', 'win']);
        $add->execute([$a, 'classic', 0, $day, 'X', 'giveup']);
        $add->execute([$a, 'music', 1, $day, 'X', 'win']);
        $add->execute([$b, 'classic', 0, '2031-05-09', 'X', 'win']);
        $add->execute([$b, 'classic', 0, '2031-05-04', 'X', 'win']);

        $m = $this->metrics($day);
        $this->assertSame(2, $m['personadle_games{today,classic,normal}']);
        $this->assertSame(1, $m['personadle_wins{today,classic,normal}']);
        $this->assertSame(1, $m['personadle_games{today,music,expert}']);
        $this->assertSame(0, $m['personadle_games{today,emoji,normal}']);
        $this->assertSame(1, $m['personadle_games{yesterday,classic,normal}']);
        $this->assertSame(1, $m['personadle_players{today}']);
        $this->assertSame(1, $m['personadle_players{yesterday}']);
        $this->assertSame(2, $m['personadle_players{7d}']);
        $this->assertSame($before['personadle_accounts{}'] + 2, $m['personadle_accounts{}']);
    }

    public function testMetricsLeaveOutACronThatNeverRan(): void
    {
        self::$pdo->exec('DELETE FROM error_log');
        $this->assertArrayNotHasKey('personadle_cron_age_seconds{discord_daily}', $this->metrics('2031-05-10'));

        $log = self::$pdo->prepare('INSERT INTO error_log (level, message, context) VALUES (?, ?, ?)');
        $log->execute(['info', 'Daily posted', '{"source":"cron-discord-daily"}']);
        $log->execute(['warning', 'Client JS: x is null', '{"source":"client"}']);
        $log->execute(['warning', 'Autre chose', null]);

        $m = $this->metrics('2031-05-10');
        $this->assertLessThan(60, $m['personadle_cron_age_seconds{discord_daily}']);
        $this->assertSame(1, $m['personadle_log_24h{client_js}']);
        $this->assertSame(1, $m['personadle_log_24h{warning}']);
        $this->assertSame(0, $m['personadle_log_24h{error}']);
    }
}
