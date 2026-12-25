<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/../../api/lib/year_recap.php';
require_once __DIR__ . '/../../api/lib/validation.php';
require_once __DIR__ . '/../../api/lib/holiday_voices.php';
require_once __DIR__ . '/../../api/lib/event_calendar.php';

/** « Ton année », contours d'avatar et répliques de fêtes : la part qui ne touche pas la base. */
final class YearRecapTest extends TestCase
{
    public function testLongestRunCrossesMonthsAndRestartsAfterAGap(): void
    {
        $this->assertSame(0, personadle_longest_run([]));
        $this->assertSame(1, personadle_longest_run(['2026-07-14']));
        $this->assertSame(3, personadle_longest_run(['2026-08-30', '2026-08-31', '2026-09-01', '2026-09-03']));
        // Passage à l'heure d'hiver (25 octobre 2026) : une journée de 25 h reste une journée
        $this->assertSame(3, personadle_longest_run(['2026-10-24', '2026-10-25', '2026-10-26']));
    }

    public function testYearIsBoundedToWhatExists(): void
    {
        $now = new DateTimeImmutable('2027-01-02');
        $this->assertSame(2027, personadle_recap_year(null, $now));
        $this->assertSame(2026, personadle_recap_year('2026', $now));
        foreach (['2025', '2028', '26', "2026'", '-1'] as $bad) {
            $this->assertNull(personadle_recap_year($bad, $now), $bad);
        }
    }

    public function testPublicFrameNeedsItsBadgeAndNeverLeaksOtherSettings(): void
    {
        $this->assertSame('holly_wreath', personadle_public_avatar_frame('{"avatar_frame":"holly_wreath","sound_volume":1}'));
        $this->assertNull(personadle_public_avatar_frame('{"avatar_frame":"jack_frost"}'));
        $this->assertSame('jack_frost', personadle_public_avatar_frame('{"avatar_frame":"jack_frost"}', ['christmas_2026']));
        foreach ([null, '', 'x', '[]', '{"avatar_frame":"none"}', '{"avatar_frame":"<img>"}', '{"avatar_frame":["holly_wreath"]}', '{"avatar_frame":0}'] as $raw) {
            $this->assertNull(personadle_public_avatar_frame($raw));
        }
    }

    public function testProfileTouchesIgnoreDefaults(): void
    {
        $this->assertSame([], personadle_profile_touches([], []));
        $this->assertSame([], personadle_profile_touches([
            'avatar_src' => null, 'has_avatar' => 0, 'avatar_border_color' => '#FFFFFF', 'wallpaper_id' => 'all_out',
            'profile_music_id' => '', 'selected_badges' => '[]', 'equipped_title_id' => null,
            // Un contour dont on n'a pas le badge ne compte pas
            'settings' => '{"avatar_frame":"jack_frost"}',
        ], []));
        $this->assertCount(PERSONADLE_PROFILE_TOUCHES, personadle_profile_touches([
            'has_avatar' => 1, 'avatar_border_color' => '#e53946', 'wallpaper_id' => 'velvet_room',
            'profile_music_id' => 'x', 'selected_badges' => '["raphael"]', 'equipped_title_id' => 3,
            'settings' => '{"avatar_frame":"holly_wreath"}',
        ], []));
    }

    public function testAnnouncementNamesTheFrameThatComesWithTheBadge(): void
    {
        $text = personadle_rewards_announcement([[
            'kind' => 'badge', 'slug' => 'silent_night', 'name_en' => 'Silent Night', 'name_fr' => 'Douce nuit',
            'how' => 'play', 'code' => null, 'phase' => 'first_day', 'until' => '12-26',
        ]]);
        $this->assertStringContainsString("contour d'avatar **Bonnet de Noël**", $text);
        $this->assertStringContainsString('avatar frame **Santa Hat**', $text);
    }

    public function testMovableHolidays(): void
    {
        $this->assertStringContainsString('lunaire', personadle_holiday_line(new DateTimeImmutable('2027-02-06'))['titre']);
        $this->assertStringContainsString('œufs', personadle_holiday_line(new DateTimeImmutable('2027-03-28'))['titre']);
        $this->assertNull(personadle_holiday_line(new DateTimeImmutable('2028-02-06')));
    }

    public function testHolidayVoicesExistInTheDailyRotation(): void
    {
        $daily = (string) file_get_contents(__DIR__ . '/../../api/cron/discord-daily.php');
        foreach (['2026-12-24', '2026-12-25', '2026-12-28', '2026-12-31', '2027-01-01', '2027-02-06', '2027-02-14', '2027-03-14', '2027-03-28', '2027-04-29', '2027-07-07', '2027-10-31'] as $d) {
            $line = personadle_holiday_line(new DateTimeImmutable($d));
            $this->assertNotNull($line, $d);
            // Une voix absente de la rotation ferait retomber le jour sur la réplique ordinaire
            $this->assertMatchesRegularExpression("/'nom'\\s+=> '" . preg_quote($line['nom'], '/') . "'/", $daily);
        }
        $this->assertNull(personadle_holiday_line(new DateTimeImmutable('2026-12-26')));
    }

    public function testNewYearLinksToTheYearThatJustEnded(): void
    {
        $this->assertSame(2026, personadle_holiday_line(new DateTimeImmutable('2026-12-31'))['recap']);
        $this->assertSame(2026, personadle_holiday_line(new DateTimeImmutable('2027-01-01'))['recap']);
        $this->assertSame('https://x/profile/profile.html?recap=2026', personadle_recap_url('https://x/', 2026));
    }
}
