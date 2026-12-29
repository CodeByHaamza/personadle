-- =============================================================================
-- PersonaDLE — Schéma MySQL 8.0
-- =============================================================================
-- MariaDB 10.6+ / MySQL 8.0.
-- Changements principaux :
--   BIGSERIAL    → BIGINT UNSIGNED AUTO_INCREMENT
--   BOOLEAN      → TINYINT(1)
--   DEFAULT NOW()→ DEFAULT CURRENT_TIMESTAMP
--   Inline FK    → FOREIGN KEY (...) REFERENCES ...
--   TEXT (avatar)→ MEDIUMTEXT (base64 peut dépasser 64 Ko)
-- =============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- Drop dans l'ordre inverse des dépendances
DROP TABLE IF EXISTS rate_limits;
DROP TABLE IF EXISTS challenge_wins;
DROP TABLE IF EXISTS social_link_rankup_notifs;
DROP TABLE IF EXISTS event_codes;
DROP TABLE IF EXISTS messages;
DROP TABLE IF EXISTS user_wallpapers;
DROP TABLE IF EXISTS wallpapers;
DROP VIEW  IF EXISTS v_social_links;
DROP VIEW  IF EXISTS v_global_stats;
DROP VIEW  IF EXISTS v_friends;
DROP TABLE IF EXISTS deletion_requests;
DROP TABLE IF EXISTS leaderboard_cache;
DROP TABLE IF EXISTS social_link_interactions;
DROP TABLE IF EXISTS social_links;
DROP TABLE IF EXISTS social_link_ranks;
DROP TABLE IF EXISTS friendships;
DROP TABLE IF EXISTS event_codes_redeemed;
DROP TABLE IF EXISTS badges_unlocked;
DROP TABLE IF EXISTS badges;
DROP TABLE IF EXISTS game_sessions;
DROP TABLE IF EXISTS user_stats;
DROP TABLE IF EXISTS worn_items;
DROP TABLE IF EXISTS user_titles;
DROP TABLE IF EXISTS profiles;
DROP TABLE IF EXISTS titles;
DROP TABLE IF EXISTS users;


-- =============================================================================
-- 1. USERS
-- =============================================================================
CREATE TABLE users (
    id                   BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
    email                VARCHAR(255)     NOT NULL,
    pseudo               VARCHAR(50)      NOT NULL,
    password_hash        VARCHAR(255)     NOT NULL,
    friend_code          CHAR(8)          NOT NULL,
    lang                 VARCHAR(5)       NOT NULL DEFAULT 'en',
    created_at           TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_login_at        TIMESTAMP        NULL,
    is_deleted           TINYINT(1)       NOT NULL DEFAULT 0,
    deleted_at           TIMESTAMP        NULL,
    -- ⚠️ PLUS LUES depuis la migration 056 : « se souvenir de moi » vit dans
    -- remember_tokens, un jeton par appareil (cf. plus bas). Gardées le temps
    -- d'une version, à retirer dans une migration ultérieure.
    remember_me_hash     VARCHAR(64)      NULL,
    remember_me_expires  DATETIME         NULL,
    -- Réinitialisation de mot de passe : hash sha256 du token envoyé par email + expiration
    reset_token_hash     VARCHAR(64)      NULL,
    reset_token_expires  DATETIME         NULL,
    -- Vaut 1 après le premier import JSON (une seule migration autorisée par compte)
    has_migrated         TINYINT(1)       NOT NULL DEFAULT 0,
    -- Droits admin (utilisé par requireAdmin / login.php / formatUser).
    is_admin             TINYINT(1)       NOT NULL DEFAULT 0,
    -- Modération : compte banni / pseudo verrouillé (api/admin/, login.php).
    is_banned            TINYINT(1)       NOT NULL DEFAULT 0,
    -- Ban avec message (migration 042) : raison VISIBLE par le joueur, note interne,
    -- date, échéance (NULL = définitif — un ban échu est levé au prochain login).
    ban_reason           VARCHAR(300)     NULL,
    ban_note             TEXT             NULL,
    banned_at            DATETIME         NULL,
    banned_until         DATETIME         NULL,
    -- Reset ciblé (migration 042) : le client vide son état local des modes si plus récent que son accusé.
    reset_local_state_at DATETIME         NULL,
    pseudo_locked        TINYINT(1)       NOT NULL DEFAULT 0,
    -- Date de la dernière récupération de streak Jack Frost (cooldown 60j, migration 013).
    streak_recovered_at  DATETIME         DEFAULT NULL,
    -- Streak GLOBALE (jours consécutifs joués, tous modes confondus) — autoritative.
    global_streak        INT              NOT NULL DEFAULT 0,
    global_streak_record INT              NOT NULL DEFAULT 0,
    global_streak_date   DATE             DEFAULT NULL,

    PRIMARY KEY (id),
    UNIQUE KEY uq_email           (email),
    UNIQUE KEY uq_pseudo          (pseudo),
    UNIQUE KEY uq_friend_code     (friend_code),
    INDEX      idx_remember_me    (remember_me_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- Pas d'index séparé sur pseudo : uq_pseudo ci-dessus l'indexe déjà (UNIQUE KEY).

-- « Se souvenir de moi » — un jeton PAR APPAREIL (migration 056). Le cookie
-- httpOnly garde le jeton brut, la base son hash SHA-256. Remplace l'ancien jeton
-- unique de `users`, qui déconnectait un appareil à chaque connexion d'un autre.
-- Logique : api/lib/remember_tokens.php.
CREATE TABLE remember_tokens (
    id           BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
    user_id      BIGINT UNSIGNED  NOT NULL,
    token_hash   VARCHAR(64)      NOT NULL,
    created_at   DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_used_at DATETIME         NULL,
    expires_at   DATETIME         NOT NULL,

    PRIMARY KEY (id),
    UNIQUE KEY uq_remember_token_hash (token_hash),
    KEY idx_remember_tokens_user (user_id),
    CONSTRAINT fk_remember_tokens_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- =============================================================================
-- 2. TITLES — Titres/rangs débloquables
--    Créé avant profiles (profiles y fait référence via equipped_title_id)
-- =============================================================================
CREATE TABLE titles (
    id              BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
    slug            VARCHAR(100)     NOT NULL,
    image_path      VARCHAR(150)     NULL,       -- chemin du banner visuel 16:4

    name_en         VARCHAR(100),
    name_fr         VARCHAR(100),
    name_es         VARCHAR(100),
    name_de         VARCHAR(100),
    name_it         VARCHAR(100),
    name_pt         VARCHAR(100),
    name_jp         VARCHAR(100),

    description_en  TEXT,
    description_fr  TEXT,
    description_es  TEXT,
    description_de  TEXT,
    description_it  TEXT,
    description_pt  TEXT,
    description_jp  TEXT,

    condition_type  VARCHAR(50),
    -- Colonnes identiques (et vérification partagée) pour `badges`/`wallpapers` plus
    -- bas — voir api/lib/condition_check.php pour la liste exhaustive des valeurs.
    -- 'wins_total' | 'streak_record' | 'mode_wins' | 'perfect_wins' | 'mode_games'
    -- 'games_total' | 'social_link_min_rank' | 'badges_count' | 'unique_days' | 'friends_count'
    -- 'giveups_total' | 'all_modes_won' | 'leaderboard_top' | 'weekly_clean_modes'
    -- 'classic_p1_wins' | 'emoji_p2_wins' | 'joker_profile' | 'manual'

    condition_mode  VARCHAR(30),
    -- NULL = global, sinon: 'classic' | 'emoji' | 'silhouette' | 'alloutattack' | 'personae' | 'music'

    condition_value INT,
    rarity          VARCHAR(20)      NOT NULL DEFAULT 'common',
    -- 'common' | 'rare' | 'epic' | 'legendary'

    PRIMARY KEY (id),
    UNIQUE KEY uq_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed : 11 titres visuels (calling cards)
INSERT INTO titles (slug, image_path, name_en, name_fr, name_es, name_de, name_it, name_pt, description_en, description_fr, description_es, description_de, description_it, description_pt, condition_type, condition_mode, condition_value, rarity) VALUES
('velvet_room_thou_art_i',
 'profile/titles/velvet_room_thou_art_i.webp',
 'Thou Art I',
 'Thou Art I',
 'Thou Art I',
 'Thou Art I',
 'Thou Art I',
 'Thou Art I',
 'Unlock 20 badges. The door of the Velvet Room opens to those who have gathered enough of themselves.',
 'Débloque 20 badges. La porte de la Velvet Room s''ouvre à qui a rassemblé assez de soi-même.',
 'Desbloquea 20 insignias. La puerta de la Velvet Room se abre a quien ha reunido suficiente de sí mismo.',
 'Schalte 20 Abzeichen frei. Die Tür des Velvet Room öffnet sich dem, der genug von sich selbst gesammelt hat.',
 'Sblocca 20 badge. La porta della Velvet Room si apre a chi ha raccolto abbastanza di sé.',
 'Desbloqueie 20 emblemas. A porta da Velvet Room se abre para quem reuniu o suficiente de si mesmo.',
 'badges_count',
 NULL,
 20,
 'legendary'),
('joker_looking_cool',
 'profile/titles/joker_looking_cool.webp',
 'Looking Cool',
 'Looking Cool',
 'Looking Cool',
 'Looking Cool',
 'Looking Cool',
 'Looking Cool',
 'Equip the All-Out Attack theme with a Persona 5 signature track. Style is a choice, and you made it.',
 'Équipe le thème All-Out Attack avec une musique emblématique de Persona 5. Le style est un choix, et tu l''as fait.',
 'Equipa el tema All-Out Attack con una canción emblemática de Persona 5. El estilo es una elección, y tú la hiciste.',
 'Rüste das All-Out-Attack-Design mit einem Persona-5-Titelsong aus. Stil ist eine Entscheidung, und du hast sie getroffen.',
 'Equipaggia il tema All-Out Attack con un brano simbolo di Persona 5. Lo stile è una scelta, e tu l''hai fatta.',
 'Equipe o tema All-Out Attack com uma música marcante de Persona 5. Estilo é uma escolha, e você a fez.',
 'joker_profile',
 NULL,
 0,
 'legendary'),
('makoto_yuki_memento_mori',
 'profile/titles/makoto_yuki_memento_mori.webp',
 'Memento Mori',
 'Memento Mori',
 'Memento Mori',
 'Memento Mori',
 'Memento Mori',
 'Memento Mori',
 'Play on 100 different days. Every day counts, because none of them comes back.',
 'Joue 100 jours différents. Chaque jour compte, parce qu''aucun ne revient.',
 'Juega 100 días distintos. Cada día cuenta, porque ninguno vuelve.',
 'Spiel an 100 verschiedenen Tagen. Jeder Tag zählt, denn keiner kommt zurück.',
 'Gioca in 100 giorni diversi. Ogni giorno conta, perché nessuno torna.',
 'Jogue em 100 dias diferentes. Cada dia conta, porque nenhum deles volta.',
 'unique_days',
 NULL,
 100,
 'epic'),
('aigis_i_am_not_afraid',
 'profile/titles/aigis_i_am_not_afraid.webp',
 'I Am Not Afraid',
 'Je N''''Ai Pas Peur',
 'No Tengo Miedo',
 'Ich Habe Keine Angst',
 'Non Ho Paura',
 'Não Tenho Medo',
 'Win 50 Classic games. Fear was a setting, and you turned it off.',
 'Gagne 50 parties en Classique. La peur était un réglage, et tu l''as coupé.',
 'Gana 50 partidas en Clásico. El miedo era un ajuste, y lo apagaste.',
 'Gewinne 50 Klassik-Runden. Angst war eine Einstellung, und du hast sie abgeschaltet.',
 'Vinci 50 partite in Classico. La paura era un''impostazione, e l''hai disattivata.',
 'Vença 50 partidas no Clássico. O medo era uma configuração, e você a desligou.',
 'mode_wins',
 'classic',
 50,
 'rare'),
('akechi_pancakes',
 'profile/titles/akechi_pancakes.webp',
 'Pancakes?',
 'Pancakes ?',
 '¿Panqueques?',
 'Pfannkuchen?',
 'Pancakes?',
 'Panquecas?',
 'Play 3 different modes within 7 days. One slip is all it takes to give yourself away.',
 'Joue 3 modes différents en 7 jours. Un seul mot de trop suffit à se trahir.',
 'Juega 3 modos distintos en 7 días. Basta un desliz para delatarse.',
 'Spiel 3 verschiedene Modi innerhalb von 7 Tagen. Ein Versprecher genügt, um sich zu verraten.',
 'Gioca 3 modalità diverse in 7 giorni. Basta una parola di troppo per tradirsi.',
 'Jogue 3 modos diferentes em 7 dias. Um deslize basta para se entregar.',
 'weekly_clean_modes',
 NULL,
 3,
 'epic'),
('yosuke_ride_the_wind',
 'profile/titles/yosuke_ride_the_wind.webp',
 'Ride the Wind',
 'Chevauche le Vent',
 'Cabalga el Viento',
 'Reite den Wind',
 'Cavalca il Vento',
 'Cavalgue o Vento',
 'Have 5 friends. Nobody rides the wind alone.',
 'Aie 5 amis. Personne ne chevauche le vent seul.',
 'Ten 5 amigos. Nadie cabalga el viento solo.',
 'Hab 5 Freunde. Niemand reitet den Wind allein.',
 'Avere 5 amici. Nessuno cavalca il vento da solo.',
 'Tenha 5 amigos. Ninguém cavalga o vento sozinho.',
 'friends_count',
 NULL,
 5,
 'rare'),
('adachi_boring_isnt_it',
 'profile/titles/adachi_boring_isnt_it.webp',
 'Boring, Isn''''t It?',
 'Ennuyeux, N''''est-ce Pas ?',
 '¿Aburrido, Verdad?',
 'Langweilig, Oder?',
 'Noioso, Vero?',
 'Chato, Não É?',
 'Give up 50 times. Some people just stop caring — and say so.',
 'Abandonne 50 fois. Certains cessent simplement de s''en soucier — et le disent.',
 'Ríndete 50 veces. Algunos simplemente dejan de importarles, y lo dicen.',
 'Gib 50 Mal auf. Manche hören einfach auf, sich zu kümmern — und sagen es.',
 'Arrenditi 50 volte. Alcuni smettono semplicemente di curarsene, e lo dicono.',
 'Desista 50 vezes. Algumas pessoas simplesmente param de se importar, e dizem isso.',
 'giveups_total',
 NULL,
 50,
 'common'),
('marie_i_remembered',
 'profile/titles/marie_i_remembered.webp',
 'I Remembered',
 'Je Me Suis Souvenu',
 'Lo Recordé',
 'Ich Erinnerte Mich',
 'Mi Sono Ricordato',
 'Eu Me Lembrei',
 'Unlock 15 badges. Piece by piece, the memories come back.',
 'Débloque 15 badges. Morceau par morceau, les souvenirs reviennent.',
 'Desbloquea 15 insignias. Pieza a pieza, los recuerdos vuelven.',
 'Schalte 15 Abzeichen frei. Stück für Stück kehren die Erinnerungen zurück.',
 'Sblocca 15 badge. Pezzo dopo pezzo, i ricordi tornano.',
 'Desbloqueie 15 emblemas. Peça por peça, as memórias voltam.',
 'badges_count',
 NULL,
 15,
 'rare'),
('yu_reach_out_to_the_truth',
 'profile/titles/yu_reach_out_to_the_truth.webp',
 'Reach Out to the Truth',
 'Toucher la Vérité',
 'Alcanza la Verdad',
 'Greife nach der Wahrheit',
 'Raggiungi la Verita',
 'Alcance a Verdade',
 'Win at least once in all six modes. The truth hides in the fog until you look everywhere.',
 'Gagne au moins une fois dans les six modes. La vérité se cache dans le brouillard tant qu''on n''a pas cherché partout.',
 'Gana al menos una vez en los seis modos. La verdad se esconde en la niebla hasta que miras en todas partes.',
 'Gewinne mindestens einmal in allen sechs Modi. Die Wahrheit versteckt sich im Nebel, bis du überall gesucht hast.',
 'Vinci almeno una volta in tutte le sei modalità. La verità si nasconde nella nebbia finché non guardi ovunque.',
 'Vença pelo menos uma vez em todos os seis modos. A verdade se esconde na névoa até que você procure em todo lugar.',
 'all_modes_won',
 NULL,
 1,
 'epic'),
('investigation_team',
 'profile/titles/investigation_team.webp',
 'Investigation Team',
 'Investigation Team',
 'Investigation Team',
 'Investigation Team',
 'Investigation Team',
 'Investigation Team',
 'Win 8 Personae games. Eight members, eight cases closed.',
 'Gagne 8 parties en Personae. Huit membres, huit affaires résolues.',
 'Gana 8 partidas en Personae. Ocho miembros, ocho casos cerrados.',
 'Gewinne 8 Personae-Runden. Acht Mitglieder, acht gelöste Fälle.',
 'Vinci 8 partite in Personae. Otto membri, otto casi chiusi.',
 'Vença 8 partidas no Personae. Oito membros, oito casos encerrados.',
 'mode_wins',
 'personae',
 8,
 'epic'),
('junes',
 'profile/titles/junes.webp',
 'Junes',
 'Junes',
 'Junes',
 'Junes',
 'Junes',
 'Junes',
 'Win 15 Music games. Every day''s great at your Junes.',
 'Gagne 15 parties en Musique. Every day''s great at your Junes.',
 'Gana 15 partidas en Música. Every day''s great at your Junes.',
 'Gewinne 15 Musik-Runden. Every day''s great at your Junes.',
 'Vinci 15 partite in Musica. Every day''s great at your Junes.',
 'Vença 15 partidas no Música. Every day''s great at your Junes.',
 'mode_wins',
 'music',
 15,
 'rare'),
('naoya_first_awakening',
 'profile/titles/naoya_first_awakening.webp',
 'The First Awakening',
 'Le Premier Éveil',
 'El Primer Despertar',
 'Das Erste Erwachen',
 'Il Primo Risveglio',
 'O Primeiro Despertar',
 'Win 15 Classic games with the Persona 1 filter. It all began in 1996, at St. Hermelin.',
 'Gagne 15 parties en Classique avec le filtre Persona 1. Tout a commencé en 1996, à St. Hermelin.',
 'Gana 15 partidas en Clásico con el filtro Persona 1. Todo empezó en 1996, en St. Hermelin.',
 'Gewinne 15 Klassik-Runden mit dem Persona-1-Filter. Alles begann 1996, an der St. Hermelin.',
 'Vinci 15 partite in Classico con il filtro Persona 1. Tutto è iniziato nel 1996, alla St. Hermelin.',
 'Vença 15 partidas no Clássico com o filtro Persona 1. Tudo começou em 1996, na St. Hermelin.',
 'classic_p1_wins',
 NULL,
 15,
 'rare'),
('maya_always_be_positive',
 'profile/titles/maya_always_be_positive.webp',
 'Always Be Positive',
 'Toujours Positif',
 'Siempre Positivo',
 'Immer Positiv',
 'Sempre Positivo',
 'Sempre Positiva',
 'Win 10 Emoji games with the Persona 2 filter. Let''s positive thinking!',
 'Gagne 10 parties en Emoji avec le filtre Persona 2. Let''s positive thinking !',
 'Gana 10 partidas en Emoji con el filtro Persona 2. Let''s positive thinking!',
 'Gewinne 10 Emoji-Runden mit dem Persona-2-Filter. Let''s positive thinking!',
 'Vinci 10 partite in Emoji con il filtro Persona 2. Let''s positive thinking!',
 'Vença 10 partidas no Emoji com o filtro Persona 2. Let''s positive thinking!',
 'emoji_p2_wins',
 NULL,
 10,
 'common'),
('shadows_converge',
 'profile/titles/shadows_converge.webp',
 'Shadows Converge',
 'Shadows Converge',
 'Shadows Converge',
 'Shadows Converge',
 'Shadows Converge',
 'Shadows Converge',
 'Win 50 games in Expert Mode, across all modes. Where the shadows gather, only the best remain.',
 'Gagne 50 parties en Mode Expert, tous modes confondus. Là où les ombres convergent, seuls les meilleurs restent.',
 'Gana 50 partidas en Modo Experto, sumando todos los modos. Donde convergen las sombras, solo quedan los mejores.',
 'Gewinne 50 Runden im Expertenmodus, über alle Modi hinweg. Wo die Schatten sich sammeln, bleiben nur die Besten.',
 'Vinci 50 partite in Modalità Esperto, in tutte le modalità. Dove le ombre convergono, restano solo i migliori.',
 'Vença 50 partidas no Modo Expert, somando todos os modos. Onde as sombras convergem, só os melhores permanecem.',
 'expert_wins_total',
 NULL,
 50,
 'legendary'),
('sees',
 'profile/titles/sees.webp',
 'S.E.E.S.',
 'S.E.E.S.',
 'S.E.E.S.',
 'S.E.E.S.',
 'S.E.E.S.',
 'S.E.E.S.',
 'A squad is not one person. Gather eight calling cards and the armband is yours.',
 'Une escouade, ce n''est pas une personne. Rassemble huit titres et le brassard est à toi.',
 'Un escuadrón no es una sola persona. Reúne ocho títulos y el brazalete es tuyo.',
 'Ein Trupp ist nicht eine Person. Sammle acht Titel, und die Armbinde gehört dir.',
 'Una squadra non è una persona sola. Raccogli otto titoli e la fascia è tua.',
 'Um esquadrão não é uma pessoa só. Reúna oito títulos e a braçadeira é sua.',
 'titles_count',
 NULL,
 8,
 'epic'),
('aigis_metis_same_soul',
 'profile/titles/aigis_metis_same_soul.webp',
 'We Share the Same Soul',
 'Nous partageons la même âme',
 'Compartimos la misma alma',
 'Wir teilen dieselbe Seele',
 'Condividiamo la stessa anima',
 'Compartilhamos a Mesma Alma',
 'Take one bond all the way to rank 10. Two machines learned what that costs.',
 'Mène un lien social jusqu''au rang 10. Deux machines ont appris ce que ça coûte.',
 'Lleva un vínculo hasta el rango 10. Dos máquinas aprendieron lo que cuesta.',
 'Bring eine Bindung bis Rang 10. Zwei Maschinen haben gelernt, was das kostet.',
 'Porta un legame fino al rango 10. Due macchine hanno imparato quanto costa.',
 'Leve um vínculo até o rank 10. Duas máquinas aprenderam o quanto isso custa.',
 'social_link_min_rank',
 NULL,
 10,
 'epic'),
('kotone_not_a_princess',
 'profile/titles/kotone_not_a_princess.webp',
 'I Am Not a Princess',
 'Je ne suis pas une princesse',
 'No soy una princesa',
 'Ich bin keine Prinzessin',
 'Non sono una principessa',
 'Não Sou uma Princesa',
 'Win 25 games without a single wrong guess. Nobody is rescuing you — you do the rescuing.',
 'Gagne 25 parties sans une seule erreur. Personne ne vient te sauver : c''est toi qui sauves.',
 'Gana 25 partidas sin un solo fallo. Nadie viene a salvarte: tú salvas.',
 'Gewinne 25 Runden ohne einen einzigen Fehlversuch. Niemand rettet dich — du rettest.',
 'Vinci 25 partite senza un solo errore. Nessuno viene a salvarti: salvi tu.',
 'Vença 25 partidas sem um único erro. Ninguém vem te salvar: quem salva é você.',
 'perfect_wins',
 NULL,
 25,
 'rare'),
('naoto_case_never_closed',
 'profile/titles/naoto_case_never_closed.webp',
 'The Case Is Never Closed',
 'L''''affaire n''''est jamais close',
 'El caso nunca se cierra',
 'Der Fall ist nie abgeschlossen',
 'Il caso non è mai chiuso',
 'O Caso Nunca Se Encerra',
 'Identify 25 silhouettes. A detective does not stop at the first confession.',
 'Identifie 25 silhouettes. Un détective ne s''arrête pas aux premiers aveux.',
 'Identifica 25 siluetas. Un detective no se detiene en la primera confesión.',
 'Erkenne 25 Silhouetten. Ein Detektiv hört nicht beim ersten Geständnis auf.',
 'Identifica 25 sagome. Un detective non si ferma alla prima confessione.',
 'Identifique 25 silhuetas. Um detetive não para na primeira confissão.',
 'mode_wins',
 'silhouette',
 25,
 'rare'),
('shinjiro_no_pity',
 'profile/titles/shinjiro_no_pity.webp',
 'Don''''t Need Your Pity',
 'J''''ai pas besoin de ta pitié',
 'No necesito tu lástima',
 'Spar dir dein Mitleid',
 'Non mi serve la tua pietà',
 'Não Preciso da Sua Pena',
 'Land 25 quick wins in Classic. No hints, no help, no pity.',
 'Décroche 25 victoires rapides en Classique. Pas d''indice, pas d''aide, pas de pitié.',
 'Consigue 25 victorias rápidas en Clásico. Sin pistas, sin ayuda, sin lástima.',
 'Hol dir 25 schnelle Siege im Klassik-Modus. Keine Hinweise, keine Hilfe, kein Mitleid.',
 'Ottieni 25 vittorie rapide in Classico. Niente indizi, niente aiuto, niente pietà.',
 'Consiga 25 vitórias rápidas no Clássico. Sem dicas, sem ajuda, sem pena.',
 'mode_wins_under_attempts',
 'classic',
 25,
 'epic'),
('take_your_heart',
 'profile/titles/take_your_heart.webp',
 'Take Your Heart',
 'Je prends ton cœur',
 'Te robaré el corazón',
 'Ich nehme dein Herz',
 'Ti rubo il cuore',
 'Vou Roubar Seu Coração',
 'Win 40 All-Out Attack rounds. The calling card is only the beginning.',
 'Gagne 40 parties en All-Out Attack. La carte de visite n''est qu''un début.',
 'Gana 40 partidas de All-Out Attack. La tarjeta de presentación es solo el principio.',
 'Gewinne 40 All-Out-Attack-Runden. Die Visitenkarte ist erst der Anfang.',
 'Vinci 40 partite in All-Out Attack. Il biglietto da visita è solo l''inizio.',
 'Vença 40 partidas de All-Out Attack. O cartão de visita é só o começo.',
 'mode_wins',
 'alloutattack',
 40,
 'legendary'),
('tatsuya_dont_burn_out',
 'profile/titles/tatsuya_dont_burn_out.webp',
 'Some Things Don''''t Burn Out',
 'Certaines choses ne s''''éteignent pas',
 'Algunas cosas no se apagan',
 'Manches erlischt nie',
 'Certe cose non si spengono',
 'Algumas Coisas Não Se Apagam',
 'Play on 24 June, any year — the day Innocent Sin came out. A flame kept alight since 1999.',
 'Joue un 24 juin, n''importe quelle année — le jour de la sortie d''Innocent Sin. Une flamme entretenue depuis 1999.',
 'Juega un 24 de junio, cualquier año: el día en que salió Innocent Sin. Una llama encendida desde 1999.',
 'Spiel an einem 24. Juni, egal welches Jahr — dem Erscheinungstag von Innocent Sin. Eine Flamme, die seit 1999 brennt.',
 'Gioca un 24 giugno, in qualsiasi anno — il giorno di uscita di Innocent Sin. Una fiamma accesa dal 1999.',
 'Jogue em um 24 de junho, de qualquer ano: o dia em que Innocent Sin foi lançado. Uma chama acesa desde 1999.',
 'played_on_date',
 '06-24',
 NULL,
 'legendary'),
('wonder_go_beyond',
 'profile/titles/wonder_go_beyond.webp',
 'Go Beyond',
 'Go Beyond',
 'Go Beyond',
 'Go Beyond',
 'Go Beyond',
 'Go Beyond',
 'Everything Wonder: five of his All-Out Attacks (classic, Chinese New Year, Velvet, Summer and Shujin), himself in Classic and Emoji, Jánošík in Personae (normal and Expert), and every P5X song in Music (normal and Expert). Nothing left to find.',
 'Tout Wonder : cinq de ses All-Out Attack (la classique, Nouvel An chinois, Velvet, été et Shujin), lui en Classique et en Émoji, Jánošík en Personae (normal et Expert), et toutes les musiques de P5X en Music (normal et Expert). Plus rien à trouver.',
 'Todo Wonder: cinco de sus All-Out Attack (el clásico, Año Nuevo chino, Velvet, verano y Shujin), él mismo en Clásico y Emoji, Jánošík en Personae (normal y Experto), y todas las canciones de P5X en Music (normal y Experto). Ya no queda nada por encontrar.',
 'Alles über Wonder: fünf seiner All-Out Attacks (Klassisch, Chinesisches Neujahr, Velvet, Sommer und Shujin), er selbst in Klassik und Emoji, Jánošík in Personae (normal und Experte), und jeder P5X-Song in Music (normal und Experte). Nichts bleibt zu finden.',
 'Tutto Wonder: cinque dei suoi All-Out Attack (classico, Capodanno cinese, Velvet, estate e Shujin), lui in Classico ed Emoji, Jánošík in Personae (normale ed Esperto), e ogni canzone di P5X in Music (normale ed Esperto). Niente più da trovare.',
 'Tudo de Wonder: cinco dos seus All-Out Attack (o clássico, Ano-Novo chinês, Velvet, verão e Shujin), ele mesmo no Clássico e no Emoji, Jánošík no Personae (normal e Expert), e todas as músicas de P5X no Música (normal e Expert). Não sobra nada para encontrar.',
 'targets_found',
 'wonder_go_beyond',
 NULL,
 'legendary'),

-- Lot du 2026-09-23 (migration 054). Persona 2 est une duologie où le même duo
-- revient d'un jeu à l'autre : le titre demande littéralement de LES RETROUVER.
('tatsuya_maya_deja_vu',
 'profile/titles/tatsuya_maya_deja_vu.webp',
 'Déjà Vu',
 'Déjà Vu',
 'Déjà Vu',
 'Déjà Vu',
 'Déjà Vu',
 'Déjà Vu',
 'Find Tatsuya Suou and Maya Amano in both Classic and Silhouette. The same two, twice — as Persona 2 would have it.',
 'Trouve Tatsuya Suou et Maya Amano en Classique ET en Silhouette. Les deux mêmes, deux fois — comme Persona 2 l''entend.',
 'Encuentra a Tatsuya Suou y Maya Amano en Clásico Y en Silueta. Los dos mismos, dos veces — como manda Persona 2.',
 'Finde Tatsuya Suou und Maya Amano in Klassik UND in Silhouette. Dieselben zwei, zweimal — ganz wie Persona 2 es will.',
 'Trova Tatsuya Suou e Maya Amano in Classico E in Silhouette. Gli stessi due, due volte — come vuole Persona 2.',
 'Encontra Tatsuya Suou e Maya Amano no Clássico E na Silhueta. Os mesmos dois, duas vezes — como manda Persona 2.',
 'targets_found',
 'p2_deja_vu',
 NULL,
 'epic'),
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
 'rare'),
-- 2.4, Persona 3 (migration 061).
('elizabeth_shall_we_proceed',
 'profile/titles/elizabeth_shall_we_proceed.webp',
 'Shall We Proceed?',
 'Si nous commencions ?',
 '¿Procedemos?',
 'Fangen wir an?',
 'Vogliamo procedere?',
 'Vamos prosseguir?',
 'Find Elizabeth in Expert, in Classic, Silhouette and All-Out Attack. She has a list of requests. You were on it.',
 'Trouve Elizabeth en Expert, en Classique, Silhouette et All-Out Attack. Elle a une liste de requêtes. Tu étais dessus.',
 'Encuentra a Elizabeth en Experto, en Clásico, Silueta y All-Out Attack. Tiene una lista de peticiones. Tú estabas en ella.',
 'Finde Elizabeth im Expertenmodus in Klassik, Silhouette und All-Out Attack. Sie hat eine Liste mit Anliegen. Du standest darauf.',
 'Trova Elizabeth in Esperto, in Classico, Silhouette e All-Out Attack. Ha una lista di richieste. Tu eri su quella lista.',
 'Encontra Elizabeth no Expert, no Clássico, Silhueta e All-Out Attack. Ela tem uma lista de pedidos. Tu estavas nela.',
 'targets_found',
 'elizabeth_expert',
 NULL,
 'epic'),
('wonder_take_it_back',
 'profile/titles/wonder_take_it_back.webp',
 'I''ll Take It Back',
 'Je le reprendrai',
 'Lo recuperaré',
 'Ich hole es mir zurück',
 'Me lo riprenderò',
 'Vou recuperá-lo',
 'Find Wonder in his S.E.E.S. uniform in Expert All-Out Attack. A borrowed uniform, a stolen desire, one shot to get it back.',
 'Trouve Wonder en tenue du SEES en All-Out Attack Expert. Un uniforme emprunté, un désir volé, un seul coup pour le reprendre.',
 'Encuentra a Wonder con el uniforme de S.E.E.S. en All-Out Attack Experto. Un uniforme prestado, un deseo robado, un solo disparo para recuperarlo.',
 'Finde Wonder in S.E.E.S.-Uniform in All-Out Attack im Expertenmodus. Eine geliehene Uniform, ein gestohlenes Verlangen, ein Schuss, um es zurückzuholen.',
 'Trova Wonder in uniforme S.E.E.S. in All-Out Attack Esperto. Un''uniforme in prestito, un desiderio rubato, un solo colpo per riprenderlo.',
 'Encontra Wonder com o uniforme do S.E.E.S. em All-Out Attack Expert. Um uniforme emprestado, um desejo roubado, um só tiro para o recuperar.',
 'targets_found',
 'wonder_sees_expert',
 NULL,
 'rare');


-- =============================================================================
-- 3. PROFILES
-- =============================================================================
CREATE TABLE profiles (
    user_id             BIGINT UNSIGNED  NOT NULL,
    avatar_data         MEDIUMTEXT,                       -- base64 (canvas crop)
    -- Portrait de la galerie d'origine (../img/avatar/<fichier>) ou NULL : survit
    -- au recadrage, qui remplace avatar_data par un PNG base64. C'est lui que lit
    -- toute logique « qui porte-t-il ? » (badge Same Energy) — migration 052.
    avatar_src          VARCHAR(120)     NULL,
    avatar_border_color VARCHAR(7)       NOT NULL DEFAULT '#ffffff',
    wallpaper_id        VARCHAR(100),
    profile_music_id    VARCHAR(100),
    selected_badges     JSON,                             -- max 4 badge IDs
    equipped_title_id   BIGINT UNSIGNED  NULL,
    -- Mode favori CHOISI par le joueur (clé canonique de mode ou NULL) — visible
    -- sur le profil public, d'où une colonne et non une clé de `settings`
    -- (migration 040). Le « Best Mode Overall » est calculé à l'affichage.
    favorite_mode       VARCHAR(20)      NULL,
    settings            JSON             NULL,
    updated_at          TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP
                                                  ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (user_id),
    FOREIGN KEY (user_id)           REFERENCES users(id)  ON DELETE CASCADE,
    FOREIGN KEY (equipped_title_id) REFERENCES titles(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- =============================================================================
-- 4. USER_TITLES — Titres débloqués par utilisateur
-- =============================================================================
CREATE TABLE user_titles (
    id          BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
    user_id     BIGINT UNSIGNED  NOT NULL,
    title_id    BIGINT UNSIGNED  NOT NULL,
    unlocked_at TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    UNIQUE KEY uq_user_title (user_id, title_id),
    FOREIGN KEY (user_id)  REFERENCES users(id)  ON DELETE CASCADE,
    FOREIGN KEY (title_id) REFERENCES titles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_user_titles_user ON user_titles(user_id);


-- =============================================================================
-- 5. USER_STATS — Statistiques par mode et par joueur
-- =============================================================================
CREATE TABLE user_stats (
    id              BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
    user_id         BIGINT UNSIGNED  NOT NULL,
    mode            VARCHAR(30)      NOT NULL,
    -- 'classic' | 'emoji' | 'silhouette' | 'alloutattack' | 'personae' | 'music'

    wins            INT              NOT NULL DEFAULT 0,
    giveups         INT              NOT NULL DEFAULT 0,
    games           INT              NOT NULL DEFAULT 0,
    streak          INT              NOT NULL DEFAULT 0,
    streak_record   INT              NOT NULL DEFAULT 0,
    perfect_wins    INT              NOT NULL DEFAULT 0,
    total_time_ms   BIGINT           NOT NULL DEFAULT 0,
    last_played_at  TIMESTAMP        NULL,
    first_played_at TIMESTAMP        NULL,

    PRIMARY KEY (id),
    UNIQUE KEY uq_user_mode (user_id, mode),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_user_stats_user ON user_stats(user_id);
CREATE INDEX idx_user_stats_mode ON user_stats(mode, wins DESC);

-- ── Pendant Expert de user_stats (migration 051) ─────────────────────────────
-- Une ligne par (joueur, mode) pour les parties Expert, alimentée par
-- personadle_record_game_session(), lue par GET /api/user/:id/stats
-- (expert_by_mode) et éditable dans l'admin (PATCH …/stats { is_expert: true }).
-- Table séparée : tous les lecteurs de user_stats supposent « mode normal ».
CREATE TABLE user_stats_expert (
    user_id         BIGINT UNSIGNED  NOT NULL,
    mode            VARCHAR(30)      NOT NULL,
    wins            INT              NOT NULL DEFAULT 0,
    giveups         INT              NOT NULL DEFAULT 0,
    games           INT              NOT NULL DEFAULT 0,
    streak          INT              NOT NULL DEFAULT 0,
    streak_record   INT              NOT NULL DEFAULT 0,
    perfect_wins    INT              NOT NULL DEFAULT 0,
    total_time_ms   BIGINT           NOT NULL DEFAULT 0,
    last_played_at  TIMESTAMP        NULL,
    first_played_at TIMESTAMP        NULL,

    PRIMARY KEY (user_id, mode),
    CONSTRAINT fk_user_stats_expert_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- =============================================================================
-- 6. GAME_SESSIONS — Historique de chaque partie jouée
-- =============================================================================
CREATE TABLE game_sessions (
    id              BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
    user_id         BIGINT UNSIGNED  NOT NULL,
    mode            VARCHAR(30)      NOT NULL,
    is_expert       TINYINT(1)       NOT NULL DEFAULT 0,  -- 1 = partie en Mode Expert (migration 031)
    is_daily        TINYINT(1)       NOT NULL DEFAULT 0,  -- 1 = 1re partie du jour du mode/dimension (migration 058)
    client_session_id CHAR(36)       NULL,                -- clé d'idempotence client (migration 032)
    played_date     DATE             NOT NULL,   -- date Paris (Europe/Paris)
    target_name     VARCHAR(200)     NOT NULL,
    result          VARCHAR(10)      NOT NULL,   -- 'win' | 'giveup'
    attempts        INT              NOT NULL,
    time_ms         INT,
    active_filters  JSON,                        -- ["P3","P5","P5R"]
    guesses         JSON,                        -- suite des essais, le bon en dernier si gagné (migration 041)
    created_at      TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    -- Anti-doublon : plus de plafond d'une partie par jour depuis la migration 032
    -- (toutes les parties comptent, seule la streak reste journalière). Le garde-fou
    -- est désormais la clé d'idempotence générée par le client : rejouer une session
    -- déjà enregistrée est rejeté, en jouer une nouvelle ne l'est pas.
    UNIQUE KEY uq_session_client_id (client_session_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_game_sessions_user_mode ON game_sessions(user_id, mode);
CREATE INDEX idx_game_sessions_date      ON game_sessions(played_date);
CREATE INDEX idx_game_sessions_target    ON game_sessions(mode, played_date, target_name);
CREATE INDEX idx_game_sessions_user_mode_expert ON game_sessions(user_id, mode, is_expert);
CREATE INDEX idx_session_per_day ON game_sessions(user_id, mode, played_date, is_expert);
CREATE INDEX idx_game_sessions_daily ON game_sessions(is_daily, played_date);


-- =============================================================================
-- 7. BADGES — Catalogue des badges (source de vérité)
-- =============================================================================
CREATE TABLE badges (
    slug            VARCHAR(100)    NOT NULL PRIMARY KEY,
    name_en         VARCHAR(200)    NOT NULL,
    name_fr         VARCHAR(200)    NOT NULL DEFAULT '',
    name_es         VARCHAR(200)    NOT NULL DEFAULT '',
    name_de         VARCHAR(200)    NOT NULL DEFAULT '',
    name_it         VARCHAR(200)    NOT NULL DEFAULT '',
    category        ENUM('achievement','streak','event','secret','social') NOT NULL DEFAULT 'achievement',
    rarity          ENUM('common','rare','epic','legendary') NOT NULL DEFAULT 'common',
    image_path      VARCHAR(255)    NOT NULL DEFAULT '',
    condition_en    VARCHAR(500)    NOT NULL DEFAULT '',
    -- condition_type/mode/value : mêmes colonnes structurées que `titles` (voir plus
    -- bas) — condition_en reste du texte d'affichage UI, condition_type/value est ce
    -- que api/lib/condition_check.php vérifie réellement côté serveur.
    condition_type  VARCHAR(50)     NULL,
    condition_mode  VARCHAR(30)     NULL,
    condition_value INT             NULL,
    is_secret       TINYINT(1)      NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- 9. BADGES_UNLOCKED
-- =============================================================================
CREATE TABLE badges_unlocked (
    id          BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
    user_id     BIGINT UNSIGNED  NOT NULL,
    badge_id    VARCHAR(100)     NOT NULL,   -- correspond aux IDs dans badgesData.js
    unlocked_at TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    UNIQUE KEY uq_user_badge (user_id, badge_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_badges_user ON badges_unlocked(user_id);


-- =============================================================================
-- 8bis. EXPERT_UNLOCKS_GRANTED — déblocage manuel d'un Mode Expert par un admin
-- =============================================================================
-- La porte d'entrée du Mode Expert (api/lib/expert_unlocks.php) calcule le
-- déblocage depuis `game_sessions`. Cette table est le second chemin : un admin
-- peut accorder l'accès à un mode sans que le joueur ait rempli la condition.
--
-- Pourquoi une table plutôt que de fausses parties dans `game_sessions` :
-- celles-ci compteraient dans les stats, les classements et les badges. Un geste
-- d'admin ne doit rien fabriquer qui ressemble à du jeu réel.
--
-- C'est un OU avec la condition calculée, jamais un remplacement : retirer la
-- ligne ne retire pas l'accès à un joueur qui l'a gagné par ailleurs.
-- Voir migration 035.
-- =============================================================================
CREATE TABLE expert_unlocks_granted (
    id          BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
    user_id     BIGINT UNSIGNED  NOT NULL,
    mode        VARCHAR(30)      NOT NULL,   -- validé côté PHP contre personadle_expert_conditions()
    granted_by  BIGINT UNSIGNED  NULL,       -- NULL si l'admin a depuis supprimé son compte
    granted_at  TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    -- Rend l'endpoint admin naturellement idempotent : accorder deux fois est un no-op.
    UNIQUE KEY uq_expert_grant (user_id, mode),
    CONSTRAINT fk_expert_grant_user  FOREIGN KEY (user_id)    REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_expert_grant_admin FOREIGN KEY (granted_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- =============================================================================
-- 9. EVENT_CODES_REDEEMED
-- =============================================================================
CREATE TABLE event_codes_redeemed (
    id          BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
    user_id     BIGINT UNSIGNED  NOT NULL,
    code        VARCHAR(50)      NOT NULL,
    redeemed_at TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    UNIQUE KEY uq_user_code (user_id, code),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Catalogue des codes événement (migration 011 ; api/admin/event_codes + redeem).
-- Un code accorde un badge, un titre (migration 057), ou les deux.
CREATE TABLE event_codes (
    code         VARCHAR(50)   NOT NULL,
    badge_id     VARCHAR(100)  NULL,
    title_slug   VARCHAR(100)  NULL,
    start_date   DATE          NULL,
    end_date     DATE          NULL,
    is_permanent TINYINT(1)    NOT NULL DEFAULT 0,
    is_active    TINYINT(1)    NOT NULL DEFAULT 1,
    description  VARCHAR(255)  NULL,
    created_at   TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (code),
    INDEX idx_event_codes_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Défis d'ami RELEVÉS, en ajout seul (migration 054 ; badge Chord Progression).
--
-- La donnée existe aussi dans `messages` (status='beaten'), mais pas de façon
-- durable : un joueur peut supprimer ses messages, et un badge gagné se
-- reperdrait quand il range sa boîte (CLAUDE.md §7). Écrite par le serveur au
-- moment où il valide la transition accepted → beaten, seul endroit où il SAIT.
CREATE TABLE challenge_wins (
    id          BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
    user_id     BIGINT UNSIGNED  NOT NULL,
    mode        VARCHAR(30)      NOT NULL,
    is_expert   TINYINT(1)       NOT NULL DEFAULT 0,
    -- Volontairement SANS clé étrangère : le message peut disparaître alors que
    -- le fait reste acquis. Une cascade réintroduirait le problème résolu ici.
    message_id  BIGINT UNSIGNED  NULL,
    won_at      TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    UNIQUE KEY uq_challenge_win (user_id, message_id),
    KEY idx_challenge_wins_user_mode (user_id, mode),
    CONSTRAINT fk_cw_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Rate-limiting persistant (helper rateLimit() dans bootstrap.php).
-- Partagé entre instances, contrairement à sys_get_temp_dir().
CREATE TABLE rate_limits (
    rl_key       VARCHAR(191) NOT NULL,
    hits         INT          NOT NULL DEFAULT 0,
    window_start INT          NOT NULL,
    PRIMARY KEY (rl_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- =============================================================================
-- 10. FRIENDSHIPS
-- =============================================================================
CREATE TABLE friendships (
    id              BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
    requester_id    BIGINT UNSIGNED  NOT NULL,
    addressee_id    BIGINT UNSIGNED  NOT NULL,
    status          VARCHAR(15)      NOT NULL DEFAULT 'pending',
    -- 'pending' | 'accepted' | 'blocked'
    created_at      TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    accepted_at     TIMESTAMP        NULL,
    seen_at         TIMESTAMP        NULL,

    PRIMARY KEY (id),
    UNIQUE KEY uq_friendship (requester_id, addressee_id),
    CONSTRAINT chk_not_self CHECK (requester_id != addressee_id),
    FOREIGN KEY (requester_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (addressee_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_friendships_requester ON friendships(requester_id, status);
CREATE INDEX idx_friendships_addressee ON friendships(addressee_id, status);


-- =============================================================================
-- 11. SOCIAL_LINK_RANKS — Seuils XP et noms des rangs
-- =============================================================================
CREATE TABLE social_link_ranks (
    `rank`      INT         NOT NULL,
    name_en     VARCHAR(50),
    name_fr     VARCHAR(50),
    name_es     VARCHAR(50),
    name_de     VARCHAR(50),
    name_it     VARCHAR(50),
    name_jp     VARCHAR(50),
    xp_required INT         NOT NULL,
    reward_en   TEXT,

    PRIMARY KEY (`rank`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO social_link_ranks (`rank`, name_en, name_fr, name_es, name_de, name_it, xp_required, reward_en) VALUES
(1,  'Stranger',           'Inconnu',            'Desconocido',         'Unbekannter',          'Sconosciuto',         0,    'Friendship begins'),
(2,  'Acquaintance',       'Connaissance',        'Conocido',            'Bekannter',            'Conoscente',          100,  'Can compare stats'),
(3,  'Companion',          'Compagnon',           'Compañero',           'Gefährte',             'Compagno',            250,  'Can share daily scores'),
(4,  'Ally',               'Allié',               'Aliado',              'Verbündeter',          'Alleato',             450,  'Can send challenges'),
(5,  'Confidant',          'Confident',           'Confidente',          'Vertrauter',           'Confidente',          700,  'Shared streak counter unlocked'),
(6,  'Trusted Ally',       'Allié Fidèle',        'Aliado de Confianza', 'Treuer Verbündeter',   'Alleato Fidato',      1000, 'Profile visits give bonus XP'),
(7,  'True Ally',          'Vrai Allié',          'Verdadero Aliado',    'Wahrer Verbündeter',   'Vero Alleato',        1350, 'Streak sharing gives double XP'),
(8,  'Bond',               'Lien',                'Vínculo',             'Verbindung',           'Legame',              1750, 'Special profile frame unlocked'),
(9,  'Unbreakable Bond',   'Lien Indestructible', 'Vínculo Inquebrantable','Unzerbrechliche Verbindung','Legame Indistruttibile',2200,'Almost there…'),
(10, 'True Confidant',     'True Confidant',      'Verdadero Confidente','Wahrer Vertrauter',    'Vero Confidente',     2700, 'True Confidant badge generated with both avatars');


-- =============================================================================
-- 12. SOCIAL_LINKS — Rang Social Link entre deux amis (symétrique)
--     Convention: user_a_id = MIN(id_a, id_b) — garantit l'unicité
-- =============================================================================
CREATE TABLE social_links (
    id                  BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
    user_a_id           BIGINT UNSIGNED  NOT NULL,   -- toujours < user_b_id
    user_b_id           BIGINT UNSIGNED  NOT NULL,
    `rank`              INT              NOT NULL DEFAULT 1,
    xp                  INT              NOT NULL DEFAULT 0,
    created_at          TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_interaction_at TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP
                                                  ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    UNIQUE KEY uq_social_link (user_a_id, user_b_id),
    CONSTRAINT chk_sl_order   CHECK (user_a_id < user_b_id),
    CONSTRAINT chk_sl_rank    CHECK (`rank` >= 1 AND `rank` <= 10),
    FOREIGN KEY (user_a_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (user_b_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_social_links_a ON social_links(user_a_id);
CREATE INDEX idx_social_links_b ON social_links(user_b_id);


-- =============================================================================
-- 13. SOCIAL_LINK_INTERACTIONS — Log des actions XP
-- =============================================================================
CREATE TABLE social_link_interactions (
    id              BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
    social_link_id  BIGINT UNSIGNED  NOT NULL,
    initiator_id    BIGINT UNSIGNED  NOT NULL,
    action_type     VARCHAR(50)      NOT NULL,
    -- 'share_streak' | 'share_score' | 'visit_profile'
    -- 'play_same_day' | 'compare_stats' | 'send_challenge'
    xp_gained       INT              NOT NULL,
    is_mutual       TINYINT(1)       NOT NULL DEFAULT 0,
    created_at      TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    FOREIGN KEY (social_link_id) REFERENCES social_links(id) ON DELETE CASCADE,
    FOREIGN KEY (initiator_id)   REFERENCES users(id)        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_sli_social_link ON social_link_interactions(social_link_id);
CREATE INDEX idx_sli_date        ON social_link_interactions(created_at);
CREATE INDEX idx_sli_initiator   ON social_link_interactions(initiator_id);


-- =============================================================================
-- 14. (removed: SOCIAL_LINK_BADGES — Badge True Confidant replaced by rank10-effect)
-- =============================================================================
-- CREATE TABLE social_link_badges was here; removed in migration 012_remove_tcb


-- =============================================================================
-- 15. LEADERBOARD_CACHE — Classements précalculés (recalcul périodique)
-- =============================================================================
CREATE TABLE leaderboard_cache (
    id              BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
    user_id         BIGINT UNSIGNED  NOT NULL,
    mode            VARCHAR(30)      NOT NULL,   -- 'all' ou nom de mode
    period          VARCHAR(15)      NOT NULL,   -- 'day' | 'week' | 'month' | 'ever'
    metric          VARCHAR(20)      NOT NULL DEFAULT 'wins',  -- 'wins' | 'winrate' | 'streak' | 'perfect' | 'games'
    is_expert       TINYINT(1)       NOT NULL DEFAULT 0,  -- dimension du classement (migration 045) : 1 = Mode Expert
    period_start    DATETIME,                    -- '2000-01-01 00:00:00' pour 'ever'
    score           DECIMAL(8,1)     NOT NULL,
    rank_position   INT,
    updated_at      TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP
                                              ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    -- is_expert fait partie de la clé (migration 045) : sans lui, le cron écraserait
    -- la ligne normale d'un joueur avec sa ligne Expert à chaque passage.
    UNIQUE KEY uq_leaderboard (user_id, mode, period, metric, period_start, is_expert),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_leaderboard_ranking ON leaderboard_cache(mode, period, metric, is_expert, period_start, score DESC);


-- =============================================================================
-- 16. DELETION_REQUESTS — Log RGPD
-- =============================================================================
CREATE TABLE deletion_requests (
    id              BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
    user_id         BIGINT UNSIGNED  NOT NULL,
    -- Pas de FK : l'utilisateur peut déjà être supprimé (log de traçabilité)
    requested_at    TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    processed_at    TIMESTAMP        NULL,
    deletion_type   VARCHAR(20)      NOT NULL DEFAULT 'full',

    PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- =============================================================================
-- 16b. SOCIAL_LINK_RANKUP_NOTIFS — Notifs de rank-up pour les 2 joueurs
-- (migration sql/migrations/009 ; utilisé par api/social-links + api/admin/social_links)
-- =============================================================================
CREATE TABLE social_link_rankup_notifs (
    id           BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
    recipient_id BIGINT UNSIGNED  NOT NULL,
    partner_id   BIGINT UNSIGNED  NOT NULL,
    new_rank     INT              NOT NULL,
    created_at   TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    seen_at      TIMESTAMP        NULL DEFAULT NULL,

    PRIMARY KEY (id),
    INDEX idx_recipient_unseen (recipient_id, seen_at),
    FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (partner_id)   REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- =============================================================================
-- VUES
-- =============================================================================

-- Amis d'un utilisateur (dans les deux sens)
CREATE VIEW v_friends AS
    SELECT f.id, f.requester_id AS user_id, f.addressee_id AS friend_id, f.status, f.accepted_at
    FROM friendships f WHERE f.status = 'accepted'
    UNION ALL
    SELECT f.id, f.addressee_id AS user_id, f.requester_id AS friend_id, f.status, f.accepted_at
    FROM friendships f WHERE f.status = 'accepted';

-- Stats globales (tous modes) par joueur
CREATE VIEW v_global_stats AS
    SELECT user_id,
           SUM(wins)          AS total_wins,
           SUM(giveups)       AS total_giveups,
           SUM(games)         AS total_games,
           MAX(streak_record) AS best_streak,
           SUM(perfect_wins)  AS total_perfect_wins,
           SUM(total_time_ms) AS total_time_ms
    FROM user_stats
    GROUP BY user_id;

-- Social Links d'un utilisateur (dans les deux sens)
CREATE VIEW v_social_links AS
    SELECT sl.id, sl.user_a_id AS user_id, sl.user_b_id AS friend_id,
           sl.`rank`, sl.xp, sl.created_at, sl.last_interaction_at
    FROM social_links sl
    UNION ALL
    SELECT sl.id, sl.user_b_id AS user_id, sl.user_a_id AS friend_id,
           sl.`rank`, sl.xp, sl.created_at, sl.last_interaction_at
    FROM social_links sl;


-- =============================================================================
-- 17. WALLPAPERS — Catalogue des fonds d'écran
-- =============================================================================
-- Les fichiers image restent des assets statiques.
-- Cette table référence uniquement les IDs et leurs conditions de déblocage.
CREATE TABLE wallpapers (
    id                  VARCHAR(64)         NOT NULL PRIMARY KEY,
    name                VARCHAR(200)        NOT NULL DEFAULT '',
    game                VARCHAR(16),
    is_default          TINYINT(1)          NOT NULL DEFAULT 0,
    unlock_condition    VARCHAR(255)        NULL,
    -- condition_type/mode/value : voir la table `badges` plus haut — même principe,
    -- unlock_condition reste du texte d'affichage UI.
    condition_type      VARCHAR(50)         NULL,
    condition_mode      VARCHAR(30)         NULL,
    condition_value     INT                 NULL,
    image_path          VARCHAR(255)        NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- 18. USER_WALLPAPERS — Wallpapers débloqués par utilisateur
-- =============================================================================
-- Ne contient QUE les wallpapers débloqués (pas les defaults).
-- Côté API : wallpapers disponibles = is_default=1 + user_wallpapers de l'user
CREATE TABLE user_wallpapers (
    user_id             BIGINT UNSIGNED     NOT NULL,
    wallpaper_id        VARCHAR(64)         NOT NULL,
    unlocked_at         TIMESTAMP           NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, wallpaper_id),
    CONSTRAINT fk_uw_user      FOREIGN KEY (user_id)      REFERENCES users(id)      ON DELETE CASCADE,
    CONSTRAINT fk_uw_wallpaper FOREIGN KEY (wallpaper_id) REFERENCES wallpapers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Jours où chacun porte un titre, un badge ou un contour, par année (migration 059)
CREATE TABLE worn_items (
    user_id   BIGINT UNSIGNED   NOT NULL,
    year      SMALLINT UNSIGNED NOT NULL,
    kind      VARCHAR(10)       NOT NULL,   -- 'title' | 'badge' | 'frame'
    item      VARCHAR(100)      NOT NULL,   -- slug
    days      SMALLINT UNSIGNED NOT NULL DEFAULT 1,
    last_day  DATE              NOT NULL,

    PRIMARY KEY (user_id, year, kind, item),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- 19. MESSAGES — Messages et défis entre amis
-- =============================================================================
CREATE TABLE messages (
    id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    sender_id       BIGINT UNSIGNED NOT NULL,
    receiver_id     BIGINT UNSIGNED NOT NULL,
    type            VARCHAR(20)     NOT NULL DEFAULT 'message',
    content         TEXT            NULL,
    challenge_mode    VARCHAR(30)     NULL,
    challenge_score   INT             NULL,
    challenge_date    DATE            NULL,
    challenge_filters TEXT            NULL,
    challenge_target  VARCHAR(200)    NULL,  -- cible aléatoire dédiée au défi (migration 023) ; NULL = cible du jour (anciens défis)
    -- L'Expert est une DIMENSION du défi, pas un type de message à part (même
    -- raisonnement que game_sessions.is_expert). Sans cette colonne, un défi créé
    -- en normal s'imposait comme cible en Expert et une victoire Expert validait
    -- le défi normal — d'où les gardes qui neutralisaient les défis en Expert
    -- jusqu'à la migration 037.
    challenge_is_expert TINYINT(1)    NOT NULL DEFAULT 0,
    status            VARCHAR(20)     NOT NULL DEFAULT 'unread',
    created_at      TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_msg_sender   FOREIGN KEY (sender_id)   REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_msg_receiver FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_messages_receiver    ON messages(receiver_id, status, created_at DESC);
CREATE INDEX idx_messages_sender      ON messages(sender_id);
CREATE INDEX idx_messages_sender_type ON messages(sender_id, type, status, created_at DESC);
-- Anti-doublon de défi : interrogé à chaque envoi, donc sur le chemin critique.
CREATE INDEX idx_messages_challenge_dedup
    ON messages(sender_id, receiver_id, challenge_date, challenge_is_expert, status);


-- =============================================================================
-- 20. ERROR_LOG — Observabilité applicative (erreurs backend capturées)
-- =============================================================================
-- =============================================================================
-- MODÉRATION AVEC MESSAGES, ANNONCES, MAINTENANCE (migration 042)
-- =============================================================================

-- Avertissement / message de l'équipe à un joueur, vu une fois (read_at).
CREATE TABLE user_notices (
    id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id    BIGINT UNSIGNED NOT NULL,
    admin_id   BIGINT UNSIGNED NULL,
    type       VARCHAR(20)     NOT NULL DEFAULT 'warning',   -- 'warning' | 'info'
    message    TEXT            NOT NULL,
    created_at TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at    DATETIME        NULL,
    INDEX idx_user_notices_pending (user_id, read_at),
    CONSTRAINT fk_user_notices_user  FOREIGN KEY (user_id)  REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_user_notices_admin FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Carnet interne de l'admin sur un joueur — jamais exposé au joueur.
CREATE TABLE admin_notes (
    id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id    BIGINT UNSIGNED NOT NULL,
    admin_id   BIGINT UNSIGNED NULL,
    note       TEXT            NOT NULL,
    created_at TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_admin_notes_user (user_id, created_at),
    CONSTRAINT fk_admin_notes_user  FOREIGN KEY (user_id)  REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_admin_notes_admin FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Annonce globale (bandeau sur toutes les pages), FR + EN, fenêtre optionnelle.
CREATE TABLE announcements (
    id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    level      VARCHAR(20)     NOT NULL DEFAULT 'info',      -- 'info' | 'warning' | 'maintenance'
    message_fr TEXT            NOT NULL,
    message_en TEXT            NULL,                          -- NULL = message_fr partout
    starts_at  DATETIME        NULL,                          -- NULL = tout de suite
    ends_at    DATETIME        NULL,                          -- NULL = jusqu'à désactivation
    is_active  TINYINT(1)      NOT NULL DEFAULT 1,
    created_by BIGINT UNSIGNED NULL,
    created_at TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_announcements_active (is_active, starts_at, ends_at),
    CONSTRAINT fk_announcements_admin FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Réglages du site (maintenance_enabled, maintenance_message_fr/en, maintenance_until).
CREATE TABLE site_settings (
    setting_key   VARCHAR(60)     NOT NULL PRIMARY KEY,
    setting_value TEXT            NULL,
    updated_by    BIGINT UNSIGNED NULL,
    updated_at    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_site_settings_admin FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE error_log (
    id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    level      VARCHAR(20)     NOT NULL DEFAULT 'error',
    -- 'error' | 'warning' | 'info'
    message    TEXT            NOT NULL,
    context    JSON            NULL,
    -- Détails structurés : { "source": "...", "file": "...", "line": ..., "trace": "..." }
    user_id    BIGINT UNSIGNED NULL,
    -- Utilisateur authentifié au moment de l'erreur, si connu. NULL si anonyme
    -- ou inconnu — ON DELETE SET NULL pour ne jamais bloquer une suppression
    -- de compte à cause d'une ligne de log historique.
    created_at TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_error_log_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_error_log_created ON error_log(created_at DESC);
CREATE INDEX idx_error_log_level   ON error_log(level, created_at DESC);


-- =============================================================================
-- 21. ADMIN_AUDIT_LOG — Traçabilité des actions admin (qui a fait quoi)
-- =============================================================================
CREATE TABLE admin_audit_log (
    id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    admin_id    BIGINT UNSIGNED NULL,
    -- Admin ayant effectué l'action. NULL si son compte est supprimé depuis
    -- — ON DELETE SET NULL pour ne jamais bloquer une suppression de compte.
    action      VARCHAR(60)     NOT NULL,
    -- ex: 'user.ban', 'user.unban', 'user.grant_admin', 'user.delete',
    --     'badge.grant', 'badge.revoke', 'title.grant', 'title.revoke',
    --     'wallpaper.grant', 'wallpaper.revoke', 'event_code.create',
    --     'event_code.update', 'event_code.delete', 'social_link.update',
    --     'social_link.delete', 'user_stats.overwrite',
    --     'challenge.set_status', 'challenge.delete',
    --     'streak.set', 'streak.recover', 'streak.reset_cooldown'
    target_type VARCHAR(40)     NOT NULL,
    -- ex: 'user', 'badge', 'title', 'wallpaper', 'event_code', 'social_link',
    --     'message' (défi piloté depuis l'onglet Défis du panel admin)
    target_id   VARCHAR(100)    NOT NULL,
    -- id numérique ou code/slug selon la cible, toujours stocké en texte
    details     JSON            NULL,
    -- Détails structurés de la mutation (avant/après, champs modifiés…)
    created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_admin_audit_log_admin FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_admin_audit_log_created ON admin_audit_log(created_at DESC);
CREATE INDEX idx_admin_audit_log_target  ON admin_audit_log(target_type, target_id);
CREATE INDEX idx_admin_audit_log_admin   ON admin_audit_log(admin_id, created_at DESC);


-- =============================================================================
-- SEED CATALOGUES (badges, wallpapers, event_codes) — folded from migrations 007/011
-- =============================================================================
INSERT IGNORE INTO badges (slug, name_en, category, rarity, image_path, condition_en, condition_type, condition_mode, condition_value, is_secret) VALUES

-- ── Achievement badges ──────────────────────────────────────────────────────
('ace_detective',       'Ace Detective',              'achievement', 'rare',      'profile/badges/images/Badges_Ace_Detective.webp',         'Win 10 games', 'wins_total', NULL, 10, 0),
('ace_defective',       'Ace Defective',              'achievement', 'common',    'profile/badges/images/Badges_Ace_Defective.webp',         'Give up 10 times', 'giveups_total', NULL, 10, 0),
('shadow_slayer',       'Shadow Slayer',              'achievement', 'common',    'profile/badges/images/Badges_Shadow_Slayer.webp',         'Win 5 games in Silhouette mode', 'mode_wins', 'silhouette', 5, 0),
('music_master',        'Music Master',               'achievement', 'rare',      'profile/badges/images/Badges_Music.webp',                 'Win 20 games in Music mode', 'mode_wins', 'music', 20, 0),
('burn_my_dread',       'Memento Mori',               'achievement', 'rare',      'profile/badges/images/Badges_Burn_My_Dread_Silver.webp',  'Find ''Burn My Dread'' in Music mode', 'manual', NULL, NULL, 0),
('into_the_fog',        'Unsolved Case',              'achievement', 'common',    'profile/badges/images/Badges_something_wrong.webp',       'Turn your back on the truth in the final investigation', 'manual', NULL, NULL, 0),
('velvet_headache',     'Velvet Headache',            'achievement', 'rare',      'profile/badges/images/Badges_velvet_headache.webp',       'Find Wonder (Velvet) and Caroline & Justine in All-Out Attack', 'manual', NULL, NULL, 0),
('first_win',           'First Victory',              'achievement', 'common',    'profile/badges/images/Badges_Fisrt_Win.webp',             'Win your first game', 'wins_total', NULL, 1, 0),
('p1_p2_fan',           'Echoes of the Past',         'achievement', 'rare',      'profile/badges/images/Badges_P1_P2_Fan.webp',             'Win 15 games in Classic mode', 'mode_wins', 'classic', 15, 0),
('velvet_master',       'Velvet Master',              'achievement', 'rare',      'profile/badges/images/Badges_Velvet_master.webp',         'Win 10 games in Personae mode', 'mode_wins', 'personae', 10, 0),
('chinese_new_year',    'Chinese New Year Achievement','achievement','common',    'profile/badges/images/Chinesse_new_year.webp',            'Find Wonder and Rin (CNY) in All-Out Attack', 'manual', NULL, NULL, 0),
('twin_blade',          'Twin Blade',                 'achievement', 'common',    'profile/badges/images/Badge_Twin_Blade.webp',             'Find a Personae of Yosuke and Yusuke', 'manual', NULL, NULL, 0),
('persona_q_explorer',  'Cinema Explorer',            'achievement', 'rare',      'profile/badges/images/Badges_Persona_Q.webp',            'Find all 4 Persona Q exclusive characters in Silhouette mode', 'manual', NULL, NULL, 0),
('crimson_legacy',      'Crimson Legacy',             'achievement', 'epic',      'profile/badges/images/Badge_Picaro.webp',                 'Find all 12 Picaro Personas', 'manual', NULL, NULL, 1),
('hippocampus_reload',  'Hippocampus Reload',         'achievement', 'rare',      'profile/badges/images/Badges_Zotomayo.webp',             'Find the ZUTOMAYO x P3R Mashup in Music mode', 'manual', NULL, NULL, 0),
('truth_duality',       'Truth & Duality',            'achievement', 'rare',      'profile/badges/images/Badges_Truth_Duality.webp',         'Find both Crow and Black Mask in All-Out Attack mode', 'manual', NULL, NULL, 0),
('one_shot',            'Critical Strike',            'achievement', 'rare',      'profile/badges/images/Badge_One_Shot.webp',              'Guess correctly on the very first try', 'manual', NULL, NULL, 0),
('aoa_vision',          'Piercing the Fog',           'achievement', 'rare',      'profile/badges/images/Badge_Midnight_Vision.webp',       'Guess the All-Out Attack on the very first try', 'manual', NULL, NULL, 0),
('emoji_decoder',       'Emoji Decoder',              'achievement', 'common',    'profile/badges/images/Badge_Emoji_Decoder.webp',         'Win 10 games in Emoji mode', 'mode_wins', 'emoji', 10, 0),
('navigator',           'Eye of the Navigator',       'achievement', 'rare',      'profile/badges/images/Badge_Navigator.webp',             'Use the hint 50 times in Classic mode', 'manual', NULL, NULL, 0),
('velvet_regular',      'Velvet Regular',             'achievement', 'epic',      'profile/badges/images/Badge_Velvet_Regular.webp',        'Play on 50 unique days', 'unique_days', NULL, 50, 0),
('song_of_orpheus',    'Song of Orpheus',            'achievement', 'epic',      'profile/badges/images/Badge_Song_Of_Orpheus.webp',       'Win 25 games in Expert Mode', 'expert_wins_total', NULL, 25, 0),
('strega',              'Apostles of the Fall',       'achievement', 'rare',      'profile/badges/images/Badge_Strega.webp',                'Find Hypnos (Takaya), Moros (Jin) and Medea (Chidori) in Personae mode', 'manual', NULL, NULL, 0),
('twin_fist',           'Twin Fist',                  'achievement', 'rare',      'profile/badges/images/Badge_Twin_Fist.webp',             'Find Makoto Nijima''s and Akihiko''s personas + their All-Out Attacks', 'manual', NULL, NULL, 0),
('twin_spear',          'Twin Spear',                 'achievement', 'rare',      'profile/badges/images/Badge_Twin_Spear.webp',            'Find Kotone''s and Ken''s personas + their All-Out Attacks', 'manual', NULL, NULL, 0),
('tradition_modernite', 'Chronological Convergence',  'achievement', 'epic',      'profile/badges/images/Badge_Tradition_Modernite.webp',   'Find Naoto''s & Futaba''s personas + Secret Base & When Mother Was There', 'manual', NULL, NULL, 0),
('shapeshifter',        'The Formless Soul',          'achievement', 'epic',      'profile/badges/images/Badge_Shapshifter.webp',           'Guess the same character in 3 different modes (cumulative)', 'manual', NULL, NULL, 0),
('ideal_reality',       'Gentle Illusion',            'achievement', 'common',    'profile/badges/images/Badge_Ideal_Reality.webp',         'Give up when the target is ''Our Light'' in Music mode', 'manual', NULL, NULL, 0),
('false_spring',        'A Gentle Reprieve',          'achievement', 'common',    'profile/badges/images/Badge_False_Spring.webp',          'Refuse the sacrifice and await the end at Ryoji''s side', 'manual', NULL, NULL, 0),
('for_real',            'For Real',                   'achievement', 'rare',      'profile/badges/images/Badges_for_real.webp',              'Find Ryuji''s All-Out Attack in AOA mode and his persona in Personae mode', 'manual', NULL, NULL, 0),
('night_owl',           'Phantom of the Night',       'achievement', 'common',    'profile/badges/images/Badge_Night_Owl.webp',             'Play between midnight and 5 AM (Paris time)', 'manual', NULL, NULL, 0),
('nyx_hour',            'Nyx Hour',                   'achievement', 'rare',      'profile/badges/images/Badge_Nyx_Hour.webp',              'Play between midnight and 12:30 AM (Paris time)', 'manual', NULL, NULL, 0),
('stylist',             'Breathtaking Aesthetics',    'achievement', 'epic',      'profile/badges/images/Badge_stylist.webp',               'Customize your profile: avatar + UI color + profile music + equipped title', 'manual', NULL, NULL, 0),
('denial_of_self',      'Denial of Self',             'achievement', 'epic',      'profile/badges/images/Badge_Denial_Of_Self.webp',        'Win 10 Expert games in each of the 6 modes', 'expert_modes_mastered', NULL, 10, 0),

-- ── Streak badges ────────────────────────────────────────────────────────────
('pyro_spark',          'The Ignition',               'streak',      'common',    'profile/badges/images/Badge_Pyro_Spark.webp',            'Reach a 7-day streak', 'streak_record', NULL, 7, 0),
('raphael',             'The Divine Blaze',           'streak',      'rare',      'profile/badges/images/Badge_Raphael.webp',               'Reach a 30-day streak', 'streak_record', NULL, 30, 0),
('surt',                'Ragnarök''s Dawn',           'streak',      'epic',      'profile/badges/images/Badge_Surt.webp',                  'Reach a 90-day streak', 'streak_record', NULL, 90, 0),
('lucifer',             'Crest of the Morning Star',  'streak',      'epic',      'profile/badges/images/Badge_Lucifer.webp',               'Reach a 120-day streak', 'streak_record', NULL, 120, 0),
('helel',               'The Eternal Zenith',         'streak',      'legendary', 'profile/badges/images/Badge_Helel.webp',                 'Reach a 365-day streak', 'streak_record', NULL, 365, 0),
('reborn_phoenix',      'Phoenix Reborn',             'streak',      'rare',      'profile/badges/images/Badge_Reborn_Phenix.webp',         'Restore your streak after losing it (grace period)', 'manual', NULL, NULL, 0),

-- ── Social badges ────────────────────────────────────────────────────────────
('take_the_pose',       'Take The Pose',              'social',      'common',    'profile/badges/images/Badges_Take_The_Pose.webp',         'Share your profile with others', 'manual', NULL, NULL, 0),
('best_bro',            'Best Bro',                   'social',      'common',    'profile/badges/images/Badges_Best_bro.webp',              'Have 2 or more friends', 'friends_count', NULL, 2, 0),
('data_mining',         'Data Mining',                'social',      'common',    'profile/badges/images/Badge_Data_Mining.webp',           'Visit 5 different user profiles', 'manual', NULL, NULL, 0),
('leblanc_meeting',     'Leblanc Meeting',            'social',      'rare',      'profile/badges/images/Badge_Leblanc_Meeting.webp',       '3 or more friends logged in the same day as you', 'manual', NULL, NULL, 0),

-- ── Event badges ─────────────────────────────────────────────────────────────
('rentree',             'Spring Awakening',           'event',       'common',    'profile/badges/images/Badges_Rentré.webp',                'Log in on April 1st', 'manual', NULL, NULL, 0),
('sport',               'Athletic Spirit',            'event',       'common',    'profile/badges/images/Badges_Sport.webp',                 'Redeem code SPORT between April 6th and May 1st, 2025', 'manual', NULL, NULL, 0),
('christmas_2025',      'Christmas 2025',             'event',       'common',    'profile/badges/images/Badges_Christmas_2025.webp',        'Redeem code during Christmas 2025', 'manual', NULL, NULL, 0),
('new_years_2026',      'New Year''s 2026',           'event',       'common',    'profile/badges/images/Badges_New_Years_2026.webp',        'Redeem code during New Year 2026', 'manual', NULL, NULL, 0),
('chinese_new_year_2026','Happy Chinese New Year 2026','event',      'common',    'profile/badges/images/Badges_Chiness_New_Year.webp',     'Type the Chinese New Year code during the 2026 celebration', 'manual', NULL, NULL, 0),
('valentine_2026',      'Valentine''s Day',           'event',       'common',    'profile/badges/images/Badges_St_Valentin.webp',           'Play on February 14th', 'played_on_date', '02-14', NULL, 0),
('easter_2026',         'Easter',                     'event',       'common',    'profile/badges/images/Badges_Paques.webp',                'Play on Easter Sunday or Monday', 'played_on_easter', NULL, NULL, 0),
('golden_week',         'Golden Week',                'event',       'common',    'profile/badges/images/Badge_Golden_Week.webp',           'Play between April 29 and May 5', 'played_in_period', '04-29:05-05', NULL, 0),
('tanabata',            'Tanabata',                   'event',       'common',    'profile/badges/images/Badge_Tanabata.webp',              'Play on July 7th', 'played_on_date', '07-07', NULL, 0),
('promised_day',        'The Promised Day',           'event',       'rare',      'profile/badges/images/Badge_Promised_Day.webp',          'Play on December 31st AND January 1st', 'played_on_all_dates', '12-31,01-01', NULL, 0),

-- ── Secret badges ────────────────────────────────────────────────────────────
('true_hacker',         'True Hacker',                'secret',      'rare',      'profile/badges/images/Badges_True_Hacker.webp',           '???', 'manual', NULL, NULL, 1),
('tae_takemi',          'Tae Takemi Fan',             'secret',      'rare',      'profile/badges/images/Badges_Tae_Takemi.webp',            '???', 'manual', NULL, NULL, 1),
('arati',               'Arati''s Blessing',          'secret',      'rare',      'profile/badges/images/Badges_Arati.webp',                 '???', 'manual', NULL, NULL, 1),
('gyotre',              'Gyotre',                     'secret',      'rare',      'profile/badges/images/Badge_Gyotre.webp',                '???', 'manual', NULL, NULL, 1),
('dzulian',             'The First Contractor',       'secret',      'epic',      'profile/badges/images/Badge_Dzulian.webp',                '???', 'manual', NULL, NULL, 1),
('chef',                'Master Chef',                'secret',      'rare',      'profile/badges/images/Badges_Chef.webp',                  '???', 'manual', NULL, NULL, 1),
('github_contributor',  'Phantom Coder',              'secret',      'common',    'profile/badges/images/Badges_Github_Morgana.webp',        '???', 'manual', NULL, NULL, 1),
('cafe_leblanc',        'Café Leblanc',               'secret',      'common',    'profile/badges/images/Badge_Cafe_Leblanc.webp',         '???', 'manual', NULL, NULL, 1),
('lobster',             'Artistic Lobster',           'secret',      'rare',      'profile/badges/images/Badges_Lobster.webp',               '???', 'manual', NULL, NULL, 1),
('hifumi_archives',     'The Grandmaster''s Tome',    'secret',      'rare',      'profile/badges/images/Badge_Hifumi_Archives.webp',       '???', 'manual', NULL, NULL, 1),
('report',              'The Priestess''s Audit',     'secret',      'rare',      'profile/badges/images/Badge_Report.webp',                '???', 'manual', NULL, NULL, 1),
-- Lot du 2026-09-18 (migration 046) : quatre conditions vérifiées depuis game_sessions/social_links, aucun 'manual'.
('starlight_festival',    'Starlight Festival',         'achievement', 'rare',      'profile/badges/images/Badge_Starlight_Festival.webp',    'Find Joker, Panther and Mona in their Starlight outfits in All-Out Attack', 'targets_found', 'starlight_trio', NULL, 0),
('shujin_outlaws',        'Shujin Outlaws',             'achievement', 'rare',      'profile/badges/images/Badge_Shujin_Outlaws.webp',        'Find Wonder''s Shujin All-Out Attack, then Ren and Wonder in Silhouette mode', 'targets_found', 'shujin_outlaws', NULL, 0),
('absolute_authority',    'Absolute Authority',         'achievement', 'rare',      'profile/badges/images/Badge_Absolute_Authority.webp',    'Find Mitsuru Kirijo and Makoto Niijima in Classic mode', 'targets_found', 'absolute_authority', NULL, 0),
('dont_waste_your_breath','Don''t Waste Your Breath',   'achievement', 'epic',      'profile/badges/images/Badge_Dont_Waste_Your_Breath.webp', 'Win 5 Classic Expert games on the very first guess', 'mode_expert_perfect_wins', 'classic', 5, 0),
('same_energy',           'Same Energy',                'social',      'epic',      'profile/badges/images/Badge_Same_Energy.webp',           'Reach Social Link rank 5 with a friend while one of you wears Motoha Arai and the other Chie Satonaka', 'same_energy', NULL, NULL, 0),
-- Lot du 2026-09-23 (migration 054) — contenu 2.3.
('chord_progression',       'Chord Progression',            'social',      'epic',      'profile/badges/images/Badge_Chord_Progression.webp',           'Beat 10 friend challenges in Music mode', 'mode_challenge_wins', 'music', 10, 0),
('birds_different_feather', 'Birds of a Different Feather',  'achievement', 'rare',      'profile/badges/images/Badge_Birds_Of_A_Different_Feather.webp', 'Find Goro Akechi and Kira Kitazato in Silhouette, and Crow and Messa in All-Out Attack', 'targets_found', 'birds_different_feather', NULL, 0),
('memento_vivere_mori',     'Memento Vivere, Memento Mori',  'achievement', 'legendary', 'profile/badges/images/Badge_Memento_Vivere_Memento_Mori.webp',  'Find Makoto Yuki and Kotone Shiomi in every mode, and their four themes in Music', 'targets_found', 'memento_vivere_mori', NULL, 0),
('her_own_orpheus',         'Her Own Orpheus',               'secret',      'epic',      'profile/badges/images/Badge_Kotone_Orpheus.webp',              '???', 'manual', NULL, NULL, 1),
-- Lot du 2026-12-23 (migration 059) — badges de fêtes, toutes les années.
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
('hee_ho_friend', 'Hee-Ho, Friend!', 'secret', 'common', 'profile/badges/images/Badge_Hee_Ho_Friend.webp', '???', 'manual', NULL, NULL, 1),
-- 2.4, Persona 3 (migration 061).
('three_evokers', 'Three Evokers', 'achievement', 'rare', 'profile/badges/images/Badge_Three_Evokers.webp', 'Find Wonder in his S.E.E.S. uniform, Makoto Yuki and Kotone Shiomi in All-Out Attack', 'targets_found', 'three_evokers', NULL, 0),
('velvet_trial', 'Velvet Trial', 'achievement', 'rare', 'profile/badges/images/Badge_Velvet_Trial.webp', 'Find Elizabeth and Caroline & Justine in All-Out Attack and in Silhouette', 'targets_found', 'velvet_trial', NULL, 0),
('beyond_the_velvet_door', 'Beyond the Velvet Door', 'achievement', 'epic', 'profile/badges/images/Badge_Beyond_The_Velvet_Door.webp', 'Find Elizabeth in Classic, Emoji, Silhouette and All-Out Attack', 'targets_found', 'beyond_the_velvet_door', NULL, 0);

INSERT IGNORE INTO wallpapers (id, game, is_default, unlock_condition, condition_type, condition_mode, condition_value, name, image_path) VALUES
('kamoshida_palace',       'P5', 0, 'Play at least 1 game in each of the 6 modes',                     'all_modes_won',        NULL,     NULL, 'Kamoshida''s Palace',    'profile/Wallpaper/unlockable/kamoshida_palace.webp'),
('madarame_wallpaper',     'P5', 0, 'Set a custom avatar AND have at least 1 friend',                   'friends_count',        NULL,     1,    'Madarame''s Palace',     'profile/Wallpaper/unlockable/madarame_wallpaper.webp'),
('yukiko_dungeons',        'P4', 0, 'Play 3 consecutive days with P4 filter active',                    'manual',               NULL,     NULL, 'Yukiko''s Dungeons',     'profile/Wallpaper/unlockable/yukiko_dungeons.webp'),
('kanji_dungeons',         'P4', 0, 'Send a challenge to a friend and have them accept it',             'manual',               NULL,     NULL, 'Kanji''s Dungeons',      'profile/Wallpaper/unlockable/kanji_dungeons.webp'),
('rise_dungeons',          'P4', 0, 'Play 30 total games in Music mode',                               'mode_games',           'music',  30,   'Rise''s Dungeons',       'profile/Wallpaper/unlockable/rise_dungeons.webp'),
('mitsuo_dungeons',        'P4', 0, 'Complete 75 total games across all modes',                         'games_total',          NULL,     75,   'Mitsuo''s Dungeons',     'profile/Wallpaper/unlockable/mitsuo_dungeons.webp'),
('dark_shopping_district', 'P4', 0, 'Have a Social Link at rank 5 or higher',                          'social_link_min_rank', NULL,     5,    'Dark Shopping District', 'profile/Wallpaper/unlockable/dark_shopping_district.webp');

INSERT IGNORE INTO event_codes (code, badge_id, start_date, end_date, is_permanent, is_active, description) VALUES
  ('XMAS2025',    'christmas_2025',        '2025-12-01', '2025-12-31', 0, 0, 'Christmas 2025'),
  ('NEWYEAR2026', 'new_years_2026',        '2025-12-31', '2026-01-31', 0, 0, 'New Year 2026'),
  ('VALENTINE2026','valentine_2026',       '2026-02-14', '2026-03-01', 0, 0, 'Valentine 2026'),
  ('EASTER2026',  'easter_2026',           '2026-04-01', '2026-04-10', 0, 0, 'Easter 2026'),
  ('CHINESNY2026','chinese_new_year_2026', '2026-02-01', '2026-03-01', 0, 0, 'Chinese New Year 2026'),
  ('SPORT',       'sport',                 '2025-04-06', '2025-05-01', 0, 0, 'Sport 2025'),
  ('ALIBABA',     'true_hacker',           NULL, NULL, 1, 1, 'Secret — Hamza'),
  ('DEATHQUEEN',  'tae_takemi',            NULL, NULL, 1, 1, 'Secret — Tae Takemi'),
  ('ARATI',       'arati',                 NULL, NULL, 1, 1, 'Secret — Arati'),
  ('DZULIAN',     'dzulian',               NULL, NULL, 1, 1, 'Secret — Dzulian'),
  ('GOURMET',     'chef',                  NULL, NULL, 1, 1, 'Secret — Chef'),
  ('LOBSTER',     'lobster',               NULL, NULL, 1, 1, 'Secret — Lobster'),
  ('GYOTRE',      'gyotre',                NULL, NULL, 1, 1, 'Secret — Gyotre'),
  ('IAMNOTAPRINCESS', 'her_own_orpheus',   NULL, NULL, 1, 1, 'Secret 2.3 — Kotone (annonce Discord)');


-- =============================================================================
-- FONCTIONS / PROCÉDURES STOCKÉES
-- =============================================================================

DELIMITER //

-- Fonction : obtenir ou créer le social_link entre deux utilisateurs
-- Convention : user_a_id = LEAST(id1, id2), user_b_id = GREATEST(id1, id2)
CREATE FUNCTION get_or_create_social_link(id1 BIGINT UNSIGNED, id2 BIGINT UNSIGNED)
RETURNS BIGINT UNSIGNED
DETERMINISTIC
MODIFIES SQL DATA
BEGIN
    DECLARE a_id    BIGINT UNSIGNED;
    DECLARE b_id    BIGINT UNSIGNED;
    DECLARE link_id BIGINT UNSIGNED DEFAULT NULL;

    SET a_id = LEAST(id1, id2);
    SET b_id = GREATEST(id1, id2);

    SELECT id INTO link_id
    FROM social_links
    WHERE user_a_id = a_id AND user_b_id = b_id
    LIMIT 1;

    IF link_id IS NULL THEN
        INSERT INTO social_links (user_a_id, user_b_id) VALUES (a_id, b_id);
        SET link_id = LAST_INSERT_ID();
    END IF;

    RETURN link_id;
END //


-- Procédure : ajouter de l'XP et mettre à jour le rang si nécessaire
-- Utilisation : CALL add_social_link_xp(link_id, xp_amount, @new_xp, @new_rank, @ranked_up);
CREATE PROCEDURE add_social_link_xp(
    IN  p_link_id    BIGINT UNSIGNED,
    IN  p_xp_amount  INT,
    OUT p_new_xp     INT,
    OUT p_new_rank   INT,
    OUT p_ranked_up  TINYINT(1)
)
BEGIN
    DECLARE v_current_xp   INT;
    DECLARE v_current_rank INT;
    DECLARE v_updated_xp   INT;
    DECLARE v_updated_rank INT;

    SELECT xp, `rank` INTO v_current_xp, v_current_rank
    FROM social_links WHERE id = p_link_id;

    SET v_updated_xp = v_current_xp + p_xp_amount;

    SELECT MAX(r.`rank`) INTO v_updated_rank
    FROM social_link_ranks r
    WHERE r.xp_required <= v_updated_xp;

    IF v_updated_rank IS NULL THEN SET v_updated_rank = 1; END IF;

    SET p_ranked_up = IF(v_updated_rank > v_current_rank, 1, 0);

    UPDATE social_links
    SET xp = v_updated_xp,
        `rank` = v_updated_rank,
        last_interaction_at = NOW()
    WHERE id = p_link_id;

    SET p_new_xp   = v_updated_xp;
    SET p_new_rank = v_updated_rank;
END //

DELIMITER ;

SET FOREIGN_KEY_CHECKS = 1;
