-- ════════════════════════════════════════════════════════════════════════════
-- 061 — Contenu Persona 3 : trois badges et deux titres, tous vérifiés dans game_sessions
--
--   three_evokers, velvet_trial, beyond_the_velvet_door        (badges)
--   elizabeth_shall_we_proceed, wonder_take_it_back            (titres, en Expert)
--
-- Les cibles sont dans PERSONADLE_TARGET_SETS (api/lib/condition_check.php) : ceux qui les
-- ont déjà trouvées reçoivent la récompense à leur prochaine visite du profil.
--
-- Go Beyond : Wonder a désormais une sixième All-Out Attack (SEES). La condition ne change
-- pas — un titre ne se durcit pas après coup — mais son texte disait « ses cinq », il nomme
-- maintenant les cinq demandées.
--
-- Rejouable : INSERT IGNORE, et REPLACE ne trouve plus rien au second passage.
-- Après l'avoir jouée : INSERT IGNORE INTO schema_migrations (version) VALUES ('061_persona_3_badges_titles');
-- ════════════════════════════════════════════════════════════════════════════

INSERT IGNORE INTO badges
  (slug, name_en, category, rarity, image_path, condition_en, condition_type, condition_mode, condition_value, is_secret)
VALUES
('three_evokers', 'Three Evokers', 'achievement', 'rare', 'profile/badges/images/Badge_Three_Evokers.webp', 'Find Wonder in his S.E.E.S. uniform, Makoto Yuki and Kotone Shiomi in All-Out Attack', 'targets_found', 'three_evokers', NULL, 0),
('velvet_trial', 'Velvet Trial', 'achievement', 'rare', 'profile/badges/images/Badge_Velvet_Trial.webp', 'Find Elizabeth and Caroline & Justine in All-Out Attack and in Silhouette', 'targets_found', 'velvet_trial', NULL, 0),
('beyond_the_velvet_door', 'Beyond the Velvet Door', 'achievement', 'epic', 'profile/badges/images/Badge_Beyond_The_Velvet_Door.webp', 'Find Elizabeth in Classic, Emoji, Silhouette and All-Out Attack', 'targets_found', 'beyond_the_velvet_door', NULL, 0);

INSERT IGNORE INTO titles
  (slug, image_path, name_en, name_fr, name_es, name_de, name_it, name_pt,
   description_en, description_fr, description_es, description_de, description_it, description_pt,
   condition_type, condition_mode, condition_value, rarity)
VALUES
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

UPDATE titles SET
    description_en = REPLACE(description_en, 'his five All-Out Attacks', 'five of his All-Out Attacks (classic, Chinese New Year, Velvet, Summer and Shujin)'),
    description_fr = REPLACE(description_fr, 'ses cinq All-Out Attack', 'cinq de ses All-Out Attack (la classique, Nouvel An chinois, Velvet, été et Shujin)'),
    description_es = REPLACE(description_es, 'sus cinco All-Out Attack', 'cinco de sus All-Out Attack (el clásico, Año Nuevo chino, Velvet, verano y Shujin)'),
    description_de = REPLACE(description_de, 'seine fünf All-Out Attacks', 'fünf seiner All-Out Attacks (Klassisch, Chinesisches Neujahr, Velvet, Sommer und Shujin)'),
    description_it = REPLACE(description_it, 'i suoi cinque All-Out Attack', 'cinque dei suoi All-Out Attack (classico, Capodanno cinese, Velvet, estate e Shujin)'),
    description_pt = REPLACE(description_pt, 'seus cinco All-Out Attack', 'cinco dos seus All-Out Attack (o clássico, Ano-Novo chinês, Velvet, verão e Shujin)')
  WHERE slug = 'wonder_go_beyond';

-- ── Contrôle (à lancer à la main après application) ─────────────────────────
-- SELECT slug, condition_mode FROM badges WHERE condition_mode IN ('three_evokers','velvet_trial','beyond_the_velvet_door'); -- 3 lignes
-- SELECT slug, condition_mode, name_fr FROM titles WHERE condition_mode IN ('elizabeth_expert','wonder_sees_expert');        -- 2 lignes
-- SELECT description_fr FROM titles WHERE slug = 'wonder_go_beyond';                                                       -- « cinq de ses … »
