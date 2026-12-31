-- ════════════════════════════════════════════════════════════════════════════
-- 062 — Émoji : les victoires enregistrées avec un essai de trop (2.4)
--
-- Du 2 septembre 2026 au soir jusqu'à la 2.4.0, le compteur d'Émoji partait de 1 et la bonne
-- réponse l'incrémentait aussi. Toutes les victoires portent un essai de trop, et aucune
-- n'a pu compter comme « du premier coup ». La colonne `guesses` (la liste des réponses) le
-- confirme : attempts = longueur + 1 partout en Émoji, attempts = longueur dans les autres modes.
--
-- Corrige `attempts`, puis ajoute à perfect_wins ce qui manquait. Badges, titres et classement
-- suivent tout seuls : le serveur les recalcule d'après ces deux colonnes.
--
-- Laissés de côté : les abandons (leur compte ne sert nulle part), le 2 septembre (l'ancien et le
-- nouveau code s'y mélangent), les lignes où attempts vaut déjà la longueur de la liste, et le
-- rattrapage manuel du 2026-09-27 09:07:29, qui n'est pas passé par le navigateur.
--
-- ⚠️ NE S'APPLIQUE QU'UNE FOIS : retirer un essai deux fois fausserait tout. La migration
-- s'inscrit donc elle-même dans schema_migrations, dans la même transaction, et ne trouve
-- plus rien à corriger ensuite.
-- ════════════════════════════════════════════════════════════════════════════

SET time_zone = '+00:00';
CREATE TABLE IF NOT EXISTS schema_migrations (
  version     VARCHAR(255) NOT NULL PRIMARY KEY,
  applied_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
START TRANSACTION;

CREATE TEMPORARY TABLE tmp_emoji_062 (PRIMARY KEY (id)) AS
SELECT id, user_id, is_expert, attempts = 2 AS first_try
FROM game_sessions
WHERE mode = 'emoji' AND result = 'win' AND attempts >= 2
  AND played_date >= '2026-09-03'
  AND created_at < '2026-12-30 22:46:00'
  AND created_at <> '2026-09-27 09:07:29'
  AND (guesses IS NULL OR attempts > JSON_LENGTH(guesses))
  AND NOT EXISTS (SELECT 1 FROM schema_migrations WHERE version = '062_emoji_attempts_repair');

UPDATE game_sessions gs JOIN tmp_emoji_062 t ON t.id = gs.id SET gs.attempts = gs.attempts - 1;

UPDATE user_stats s
JOIN (SELECT user_id, SUM(first_try) AS n FROM tmp_emoji_062 WHERE is_expert = 0 GROUP BY user_id) t
  ON t.user_id = s.user_id
SET s.perfect_wins = s.perfect_wins + t.n
WHERE s.mode = 'emoji';

UPDATE user_stats_expert s
JOIN (SELECT user_id, SUM(first_try) AS n FROM tmp_emoji_062 WHERE is_expert = 1 GROUP BY user_id) t
  ON t.user_id = s.user_id
SET s.perfect_wins = s.perfect_wins + t.n
WHERE s.mode = 'emoji';

INSERT IGNORE INTO schema_migrations (version) VALUES ('062_emoji_attempts_repair');

SELECT COUNT(*) AS victoires_corrigees, SUM(first_try) AS du_premier_coup, COUNT(DISTINCT user_id) AS joueurs
FROM tmp_emoji_062;

COMMIT;
DROP TEMPORARY TABLE tmp_emoji_062;
