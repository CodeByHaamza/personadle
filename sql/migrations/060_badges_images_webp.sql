-- ════════════════════════════════════════════════════════════════════════════
-- 060 — Les images de badges passent de PNG à WebP
--
-- Les fichiers PNG (jusqu'à 8 Mo, affichés en 80 px) sont remplacés par des .webp de même
-- nom : `badges.image_path` doit suivre. Lu par l'admin et l'écran des cadeaux ; la page
-- profil, elle, lit profile/badges/badgesData.js et n'attend pas cette migration.
-- Les fonds d'écran déblocables étaient déjà en .webp : leur chemin ne change pas.
--
-- À jouer juste APRÈS le `git pull` (avant, elle pointerait vers des fichiers absents).
-- Rejouable : au second passage, plus aucune ligne ne finit par .png.
-- Après l'avoir jouée : INSERT IGNORE INTO schema_migrations (version) VALUES ('060_badges_images_webp');
-- ════════════════════════════════════════════════════════════════════════════

UPDATE badges
   SET image_path = CONCAT(LEFT(image_path, CHAR_LENGTH(image_path) - 4), '.webp')
 WHERE image_path LIKE 'profile/badges/images/%.png';
