<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/../../api/lib/full_moon.php';
require_once __DIR__ . '/../../api/lib/holiday_voices.php';

/**
 * Soirées de pleine lune : le calendrier et les requêtes, sans base.
 * L'avancement, la récompense et le classement sont dans DatabaseIntegrationTest.
 */
final class FullMoonTest extends TestCase
{
    /** Même liste dans tests/season.test.js : la page et le serveur doivent tomber d'accord. */
    private const MOONS = [
        '2026-12-24', '2027-01-22', '2027-02-21', '2027-03-22', '2027-04-21', '2027-05-20', '2027-06-19',
        '2027-07-18', '2027-08-17', '2027-09-16', '2027-10-15', '2027-11-14', '2027-12-13', '2028-01-12',
    ];

    private static function state(string $day): array
    {
        return personadle_moon_state(new DateTimeImmutable("$day 12:00", new DateTimeZone('Europe/Paris')));
    }

    public function testFullMoonsMatchThePage(): void
    {
        $moons = [];
        for ($d = new DateTimeImmutable('2027-01-01'); $d < new DateTimeImmutable('2028-01-01'); $d = $d->modify('+1 day')) {
            $moons[personadle_full_moon_near($d->format('Y-m-d'))['date']] = true;
        }
        $this->assertSame(self::MOONS, array_keys($moons));
        $this->assertSame('2040-12-18', personadle_full_moon_near('2040-12-20')['date']);
    }

    public function testTheNightOpensThenStaysOneDayForTheReward(): void
    {
        foreach ([
            ['2027-01-21', 'upcoming', '2027-01-22', '2027-02-21'],
            ['2027-01-22', 'active',   '2027-01-22', '2027-02-21'],
            ['2027-01-23', 'after',    '2027-01-22', '2027-02-21'],
            ['2027-01-24', 'upcoming', '2027-02-21', '2027-03-22'],
            ['2027-12-14', 'after',    '2027-12-13', '2028-01-12'],
        ] as [$day, $status, $date, $next]) {
            $moon = self::state($day);
            $this->assertSame([$status, $date, $next], [$moon['status'], $moon['date'], $moon['next']], $day);
        }
    }

    public function testRequestsTakeTurnsAndHoldForTheWholeNight(): void
    {
        $keys = array_map(static fn(string $d): string => personadle_moon_request(self::state($d)['k'])[0], array_slice(self::MOONS, 1, 6));
        $this->assertSame(['sees', 'modes', 'swift', 'sees', 'modes', 'swift'], $keys);
        $this->assertSame(self::state('2027-01-22')['k'], self::state('2027-01-23')['k'], 'le lendemain, même requête');
    }

    public function testEveryCostumeOfASeesMemberCounts(): void
    {
        $pools = json_decode((string) file_get_contents(__DIR__ . '/../../api/data/daily_pools.json'), true);
        $names = [...$pools['silhouette']['pool'], ...$pools['alloutattack']['pool']];
        $costumes = array_values(array_filter($names, static fn(string $n): bool => str_contains($n, 'P4AU') || str_contains($n, 'P3FES')));
        $this->assertGreaterThanOrEqual(9, count($costumes));
        foreach ($costumes as $name) $this->assertCount(1, personadle_moon_sees_among([$name]), $name);

        $this->assertSame(['Aigis'], personadle_moon_sees_among(['Aigis', 'Aigis (P4AU)', 'Tenue ( Aigis )']), 'une seule fois');
        $this->assertSame([], personadle_moon_sees_among(['Wonder SEES ( Nagisa Kamishiro )', 'Joker']));
        $this->assertSame([], personadle_moon_sees_among([]));
    }

    public function testElizabethAnnouncesTheNightOnDiscord(): void
    {
        $line = static fn(string $d): ?array => personadle_holiday_line(new DateTimeImmutable($d));
        foreach (['2027-01-21' => 'Demain', '2027-01-22' => 'pleine'] as $day => $word) {
            $this->assertSame('Elizabeth', $line($day)['nom'] ?? null);
            $this->assertStringContainsString($word, $line($day)['titre']);
        }
        $this->assertNull($line('2027-01-20'));
        $this->assertNull($line('2027-01-23'));
    }
}
