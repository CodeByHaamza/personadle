-- ════════════════════════════════════════════════════════════════════════════
-- 059 — Badges de fêtes « Silent Night » (24-26 déc.) et « First Dawn » (1er-3 janv.), « Velvet Memories »
--       cinq badges de jeu (Red String, Calling Card, Top of the Ranks, Awakening, Wild Card),
--       puis les fêtes 2026-2027 : cinq badges (Noël 2026, Nouvel An 2027, Année de la Chèvre,
--       White Day, Halloween) et neuf titres, un par fête ; l'objectif commun (Power of Bonds),
--       un badge secret (Hee-Ho, Friend!) et la table `worn_items`.
--
-- Badges de DATE, comme Golden Week (migration 053) : ils se gagnent chaque année et
-- le serveur les vérifie dans game_sessions. Conséquence utile : jouée APRÈS Noël,
-- cette migration récompense quand même ceux qui ont joué du 24 au 26 — la
-- réconciliation accorde le badge à leur prochaine visite du profil.
--
-- « Velvet Memories » se gagne en ouvrant « Ton année » : accordé par la route du bilan
-- (api/user/year_recap.php), donc fermé partout ailleurs (type `recap_opened`).
--
-- « Top of the Ranks » est accordé par le cron du dimanche (api/cron/discord_weekly.php).
-- Les quatre autres se vérifient dans l'historique : ceux qui ont déjà rempli la condition
-- reçoivent le badge à leur prochaine visite du profil.
--
-- Les fêtes n'ont pas de code : la date suffit, et une mise en ligne tardive ne prive personne.
-- `played_between` porte l'année (souvenir de 2026 ou de 2027) ; `modes_won_in_period` donne le
-- titre à qui gagne dans 3 ou 6 modes pendant la fête.
--
-- « Power of Bonds » (type `community_goal`) : avoir joué du 15 janvier au 14 février 2027, et
-- 9 000 parties à nous tous, une par joueur, mode et jour. Pour changer l'objectif sans migration :
--   UPDATE badges SET condition_value = 2000 WHERE slug = 'power_of_bonds';
--
-- `worn_items` compte les jours où chacun porte un titre, un badge ou un contour, pour le bilan
-- 2027. Jouer la migration AVANT le 1er janvier : ce qui n'est pas compté ne se rattrape pas.
--
-- `christmas_2025` et `new_years_2026` ne bougent pas : ce sont des souvenirs datés.
--
-- Numéro 059 : 057 et 058 sont pris par la suite de la 2.4 (feat/v2_4_suite).
-- Idempotente : `INSERT IGNORE` et `IF NOT EXISTS`, rejouable sans effet de bord.
-- Après l'avoir jouée : INSERT IGNORE INTO schema_migrations (version) VALUES ('059_badges_festive');
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS worn_items (
    user_id   BIGINT UNSIGNED   NOT NULL,
    year      SMALLINT UNSIGNED NOT NULL,
    kind      VARCHAR(10)       NOT NULL,   -- 'title' | 'badge' | 'frame'
    item      VARCHAR(100)      NOT NULL,   -- slug
    days      SMALLINT UNSIGNED NOT NULL DEFAULT 1,
    last_day  DATE              NOT NULL,

    PRIMARY KEY (user_id, year, kind, item),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO badges
    (slug, name_en, category, rarity, image_path, condition_en, condition_type, condition_mode, condition_value, is_secret)
VALUES
('silent_night',            'Silent Night',                 'event',       'common',    'profile/badges/images/Badge_Silent_Night.webp',          'Play between December 24 and 26', 'played_in_period', '12-24:12-26', NULL, 0),
('first_dawn',              'First Dawn',                   'event',       'common',    'profile/badges/images/Badge_First_Dawn.webp',            'Play between January 1 and 3', 'played_in_period', '01-01:01-03', NULL, 0),
('velvet_memories',         'Velvet Memories',              'event',       'common',    'profile/badges/images/Badge_Velvet_Memories.webp',       'Open your year recap', 'recap_opened', NULL, NULL, 0),
('red_string',               'Red String',                   'social',        'rare',       'profile/badges/images/Badge_Red_String.webp', 'Reach Social Link rank 7 with a friend', 'social_link_min_rank', NULL, 7, 0),
('calling_card',             'Calling Card',                 'social',        'rare',       'profile/badges/images/Badge_Calling_Card.webp', 'Beat 10 friend challenges, in any mode', 'challenge_wins_total', NULL, 10, 0),
('top_of_the_ranks',         'Top of the Ranks',             'achievement',   'epic',       'profile/badges/images/Badge_Top_Of_The_Ranks.webp', 'Finish a week in the top 3, in normal or Expert', 'weekly_podium', NULL, NULL, 0),
('awakening',                'Awakening',                    'achievement',   'rare',       'profile/badges/images/Badge_Awakening.webp', 'Win 1 Expert game in each of the 6 modes', 'expert_modes_mastered', NULL, 1, 0),
('wild_card',                'Wild Card',                    'achievement',   'rare',       'profile/badges/images/Badge_Wild_Card.webp', 'Win in all 6 modes on the same day', 'modes_won_same_day', NULL, 6, 0),
('christmas_2026', 'Christmas 2026', 'event', 'rare', 'profile/badges/images/Badge_Christmas_2026.webp', 'Play between December 20 and 31, 2026', 'played_between', '2026-12-20:2026-12-31', NULL, 0),
('new_year_2027', 'New Year 2027', 'event', 'rare', 'profile/badges/images/Badge_New_Year_2027.webp', 'Play between January 1 and 10, 2027', 'played_between', '2027-01-01:2027-01-10', NULL, 0),
('lunar_new_year_2027', 'Year of the Goat', 'event', 'rare', 'profile/badges/images/Badge_Lunar_New_Year_2027.webp', 'Play between February 6 and 20, 2027', 'played_between', '2027-02-06:2027-02-20', NULL, 0),
('white_day', 'White Day', 'event', 'common', 'profile/badges/images/Badge_White_Day.webp', 'Play on March 14', 'played_on_date', '03-14', NULL, 0),
('halloween', 'Halloween', 'event', 'common', 'profile/badges/images/Badge_Halloween.webp', 'Play between October 25 and 31', 'played_in_period', '10-25:10-31', NULL, 0),
('power_of_bonds', 'Power of Bonds', 'event', 'rare', 'profile/badges/images/Badge_Power_Of_Bonds.webp', 'Play between January 15 and February 14, 2027, and reach the community goal together', 'community_goal', '2027-01-15:2027-02-14', 9000, 0),
('hee_ho_friend', 'Hee-Ho, Friend!', 'secret', 'common', 'profile/badges/images/Badge_Hee_Ho_Friend.webp', '???', 'manual', NULL, NULL, 1);

INSERT IGNORE INTO titles
    (slug, image_path, name_en, name_fr, name_es, name_de, name_it, name_pt, description_en, description_fr, description_es, description_de, description_it, description_pt, condition_type, condition_mode, condition_value, rarity)
VALUES
('jack_ho_ho_hee_ho',
 'profile/titles/jack_ho_ho_hee_ho.webp',
 'Ho Ho Hee-Ho!',
 'Ho Ho Hee-Ho!',
 'Ho Ho Hee-Ho!',
 'Ho Ho Hee-Ho!',
 'Ho Ho Hee-Ho!',
 'Ho Ho Hee-Ho!',
 'Win in all 6 modes between December 20 and 31, 2026. Santa has reindeer. You have a snowman with opinions.',
 'Gagne dans les 6 modes entre le 20 et le 31 décembre 2026. Le Père Noël a des rennes. Toi, tu as un bonhomme de neige qui a des opinions.',
 'Gana en los 6 modos entre el 20 y el 31 de diciembre de 2026. Papá Noel tiene renos. Tú tienes un muñeco de nieve con opiniones.',
 'Gewinne zwischen dem 20. und 31. Dezember 2026 in allen 6 Modi. Der Weihnachtsmann hat Rentiere. Du hast einen Schneemann mit Meinung.',
 'Vinci in tutte e 6 le modalità tra il 20 e il 31 dicembre 2026. Babbo Natale ha le renne. Tu hai un pupazzo di neve con delle opinioni.',
 'Vence nos 6 modos entre 20 e 31 de dezembro de 2026. O Pai Natal tem renas. Tu tens um boneco de neve com opiniões.',
 'modes_won_in_period',
 '2026-12-20:2026-12-31',
 6,
 'epic'),
('joker_new_game_plus',
 'profile/titles/joker_new_game_plus.webp',
 'New Game +',
 'New Game +',
 'New Game +',
 'New Game +',
 'New Game +',
 'New Game +',
 'Win in all 6 modes between January 1 and 10, 2027. Same you, same stats, one more year to spend them.',
 'Gagne dans les 6 modes entre le 1er et le 10 janvier 2027. Même toi, mêmes stats, une année de plus pour t''en servir.',
 'Gana en los 6 modos entre el 1 y el 10 de enero de 2027. Mismo tú, mismas estadísticas, un año más para usarlas.',
 'Gewinne zwischen dem 1. und 10. Januar 2027 in allen 6 Modi. Dasselbe Du, dieselben Werte, ein Jahr mehr dafür.',
 'Vinci in tutte e 6 le modalità tra il 1° e il 10 gennaio 2027. Stesso te, stesse statistiche, un anno in più per usarle.',
 'Vence nos 6 modos entre 1 e 10 de janeiro de 2027. O mesmo tu, os mesmos atributos, mais um ano para os usar.',
 'modes_won_in_period',
 '2027-01-01:2027-01-10',
 6,
 'epic'),
('wonder_the_goat',
 'profile/titles/wonder_the_goat.webp',
 'The G.O.A.T.',
 'The G.O.A.T.',
 'The G.O.A.T.',
 'The G.O.A.T.',
 'The G.O.A.T.',
 'The G.O.A.T.',
 'Win in all 6 modes between February 6 and 20, 2027. It is the Year of the Goat. You took it personally.',
 'Gagne dans les 6 modes entre le 6 et le 20 février 2027. C''est l''année de la Chèvre. Tu l''as pris personnellement.',
 'Gana en los 6 modos entre el 6 y el 20 de febrero de 2027. Es el Año de la Cabra. Te lo tomaste como algo personal.',
 'Gewinne zwischen dem 6. und 20. Februar 2027 in allen 6 Modi. Es ist das Jahr der Ziege. Du hast es persönlich genommen.',
 'Vinci in tutte e 6 le modalità tra il 6 e il 20 febbraio 2027. È l''anno della Capra. L''hai presa sul personale.',
 'Vence nos 6 modos entre 6 e 20 de fevereiro de 2027. É o Ano da Cabra. Levaste isso a peito.',
 'modes_won_in_period',
 '2027-02-06:2027-02-20',
 6,
 'epic'),
('panther_heartbreaker',
 'profile/titles/panther_heartbreaker.webp',
 'Heartbreaker',
 'Bourreau des cœurs',
 'Rompecorazones',
 'Herzensbrecher',
 'Rubacuori',
 'Quebra-corações',
 'Win in 3 different modes on February 14. Chocolates received: many. Answers given: none.',
 'Gagne dans 3 modes différents le 14 février. Chocolats reçus : beaucoup. Réponses données : aucune.',
 'Gana en 3 modos distintos el 14 de febrero. Bombones recibidos: muchos. Respuestas dadas: ninguna.',
 'Gewinne am 14. Februar in 3 verschiedenen Modi. Erhaltene Pralinen: viele. Gegebene Antworten: keine.',
 'Vinci in 3 modalità diverse il 14 febbraio. Cioccolatini ricevuti: molti. Risposte date: nessuna.',
 'Vence em 3 modos diferentes a 14 de fevereiro. Chocolates recebidos: muitos. Respostas dadas: nenhuma.',
 'modes_won_in_period',
 '02-14:02-14',
 3,
 'rare'),
('akihiko_three_times_over',
 'profile/titles/akihiko_three_times_over.webp',
 'Three Times Over',
 'Rendu au triple',
 'Devuelto por tres',
 'Dreifach zurück',
 'Reso il triplo',
 'Devolvido a triplicar',
 'Win in 3 different modes on March 14. On White Day you give back three times what you got. You trained for this.',
 'Gagne dans 3 modes différents le 14 mars. Au White Day, on rend le triple de ce qu''on a reçu. Tu t''es entraîné pour ça.',
 'Gana en 3 modos distintos el 14 de marzo. En el White Day se devuelve el triple de lo recibido. Has entrenado para esto.',
 'Gewinne am 14. März in 3 verschiedenen Modi. Am White Day gibt man das Dreifache zurück. Dafür hast du trainiert.',
 'Vinci in 3 modalità diverse il 14 marzo. Al White Day si restituisce il triplo di ciò che si è ricevuto. Ti sei allenato per questo.',
 'Vence em 3 modos diferentes a 14 de março. No White Day devolve-se o triplo do que se recebeu. Treinaste para isto.',
 'modes_won_in_period',
 '03-14:03-14',
 3,
 'rare'),
('teddie_egg_hunter',
 'profile/titles/teddie_egg_hunter.webp',
 'Egg Hunter',
 'Chasse aux œufs',
 'Caza de huevos',
 'Eierjagd',
 'Caccia alle uova',
 'Caça aos ovos',
 'Win in 3 different modes on Easter Sunday and Monday. Teddie hid them. Teddie also ate three. Do not ask.',
 'Gagne dans 3 modes différents le dimanche et le lundi de Pâques. Teddie les a cachés. Il en a aussi mangé trois. Ne pose pas de questions.',
 'Gana en 3 modos distintos el domingo y el lunes de Pascua. Teddie los escondió. También se comió tres. No preguntes.',
 'Gewinne am Ostersonntag und Ostermontag in 3 verschiedenen Modi. Teddie hat sie versteckt. Drei hat er gegessen. Frag nicht.',
 'Vinci in 3 modalità diverse tra la domenica e il lunedì di Pasqua. Teddie le ha nascoste. Ne ha anche mangiate tre. Non chiedere.',
 'Vence em 3 modos diferentes no domingo e na segunda de Páscoa. O Teddie escondeu-os. Também comeu três. Não perguntes.',
 'modes_won_in_period',
 'easter',
 3,
 'rare'),
('ryuji_off_duty',
 'profile/titles/ryuji_off_duty.webp',
 'Off Duty',
 'En congé',
 'De vacaciones',
 'Dienstfrei',
 'Fuori servizio',
 'De folga',
 'Win in all 6 modes during Golden Week, April 29 to May 5. A whole week with no Palace, no exams, no plan.',
 'Gagne dans les 6 modes pendant la Golden Week, du 29 avril au 5 mai. Une semaine entière sans Palais, sans examens, sans programme.',
 'Gana en los 6 modos durante la Golden Week, del 29 de abril al 5 de mayo. Una semana sin Palacios, sin exámenes, sin planes.',
 'Gewinne während der Golden Week, 29. April bis 5. Mai, in allen 6 Modi. Eine Woche ohne Palast, ohne Prüfungen, ohne Plan.',
 'Vinci in tutte e 6 le modalità durante la Golden Week, dal 29 aprile al 5 maggio. Una settimana senza Palazzi, senza esami, senza piani.',
 'Vence nos 6 modos durante a Golden Week, de 29 de abril a 5 de maio. Uma semana sem Palácios, sem exames, sem planos.',
 'modes_won_in_period',
 '04-29:05-05',
 6,
 'rare'),
('yukari_make_a_wish',
 'profile/titles/yukari_make_a_wish.webp',
 'Make a Wish',
 'Fais un vœu',
 'Pide un deseo',
 'Wünsch dir was',
 'Esprimi un desiderio',
 'Pede um desejo',
 'Win in 3 different modes on July 7. Others hang their wish on the bamboo. You fire yours straight at the star.',
 'Gagne dans 3 modes différents le 7 juillet. Les autres accrochent leur vœu au bambou. Toi, tu le tires droit sur l''étoile.',
 'Gana en 3 modos distintos el 7 de julio. Otros cuelgan su deseo del bambú. Tú lo disparas directo a la estrella.',
 'Gewinne am 7. Juli in 3 verschiedenen Modi. Andere hängen ihren Wunsch an den Bambus. Du schießt deinen direkt auf den Stern.',
 'Vinci in 3 modalità diverse il 7 luglio. Gli altri appendono il desiderio al bambù. Tu lo scocchi dritto verso la stella.',
 'Vence em 3 modos diferentes a 7 de julho. Outros penduram o desejo no bambu. Tu disparas o teu direto à estrela.',
 'modes_won_in_period',
 '07-07:07-07',
 3,
 'rare'),
('trick_or_hee_ho',
 'profile/titles/trick_or_hee_ho.webp',
 'Trick or Hee-Ho!',
 'Un sort ou Hee-Ho !',
 '¡Truco o Hee-Ho!',
 'Süßes oder Hee-Ho!',
 'Dolcetto o Hee-Ho!',
 'Doce ou Hee-Ho!',
 'Win in all 6 modes between October 25 and 31. Jack-o''-Lantern brings the light. You take the candy.',
 'Gagne dans les 6 modes entre le 25 et le 31 octobre. Jack-o''-Lantern apporte la lumière. Toi, tu récoltes les bonbons.',
 'Gana en los 6 modos entre el 25 y el 31 de octubre. Jack-o''-Lantern pone la luz. Tú te llevas los caramelos.',
 'Gewinne zwischen dem 25. und 31. Oktober in allen 6 Modi. Jack-o''-Lantern bringt das Licht. Du holst die Süßigkeiten.',
 'Vinci in tutte e 6 le modalità tra il 25 e il 31 ottobre. Jack-o''-Lantern porta la luce. Tu raccogli i dolcetti.',
 'Vence nos 6 modos entre 25 e 31 de outubro. O Jack-o''-Lantern traz a luz. Tu ficas com os doces.',
 'modes_won_in_period',
 '10-25:10-31',
 6,
 'rare');
