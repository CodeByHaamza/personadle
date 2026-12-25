<?php
/**
 * api/lib/worn_items.php — ce que chacun porte, compté en jours joués (table `worn_items`).
 *
 * Sert au bilan annuel : « ton titre le plus porté ». On ne peut pas le retrouver après coup,
 * le profil ne garde que la tenue du moment. Une ligne par joueur, année et objet.
 */

declare(strict_types=1);

require_once __DIR__ . '/validation.php';

/** Compte la tenue du jour. Rappelée dans la même journée, elle n'ajoute que ce qui a changé. */
function personadle_log_worn_items(PDO $pdo, int $userId, string $day): void
{
    $s = $pdo->prepare(
        'SELECT p.selected_badges, p.settings, t.slug AS title
         FROM profiles p LEFT JOIN titles t ON t.id = p.equipped_title_id WHERE p.user_id = ?'
    );
    $s->execute([$userId]);
    $p = $s->fetch(PDO::FETCH_ASSOC);
    if (!$p) return;

    $items = $p['title'] === null ? [] : [['title', $p['title']]];
    foreach (array_slice((array) json_decode((string) $p['selected_badges'], true), 0, 4) as $badge) {
        if (is_string($badge)) $items[] = ['badge', $badge];
    }
    $frame = ((array) json_decode((string) $p['settings'], true))['avatar_frame'] ?? null;
    if (is_string($frame) && array_key_exists($frame, PERSONADLE_AVATAR_FRAMES)) $items[] = ['frame', $frame];

    // `days` avant `last_day` : MariaDB applique les affectations dans l'ordre
    $up = $pdo->prepare(
        'INSERT INTO worn_items (user_id, year, kind, item, days, last_day) VALUES (?, ?, ?, ?, 1, ?)
         ON DUPLICATE KEY UPDATE days = days + (last_day < VALUES(last_day)), last_day = GREATEST(last_day, VALUES(last_day))'
    );
    foreach ($items as [$kind, $item]) $up->execute([$userId, (int) substr($day, 0, 4), $kind, $item, $day]);
}
