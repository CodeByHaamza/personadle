<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/../../api/lib/metrics.php';

/** GET /api/metrics : la clé et le format texte. Les requêtes sont dans DatabaseIntegrationTest. */
final class MetricsTest extends TestCase
{
    public function testAnUnsetKeyClosesTheEndpointEvenForAnEmptyHeader(): void
    {
        $this->assertFalse(personadle_metrics_key_ok('', ''));
        $this->assertFalse(personadle_metrics_key_ok('', 'x'));
        $this->assertFalse(personadle_metrics_key_ok('secret', ''));
        $this->assertFalse(personadle_metrics_key_ok('secret', 'Secret'));
        $this->assertTrue(personadle_metrics_key_ok('secret', 'secret'));
    }

    public function testRendersThePrometheusTextFormat(): void
    {
        $text = personadle_metrics_render([
            'a_total' => ['help' => 'Un total.', 'values' => [[[], 3], [['m' => "x\"y\\z\n"], 1.5]]],
        ]);
        $this->assertSame(
            "# HELP a_total Un total.\n# TYPE a_total gauge\na_total 3\na_total{m=\"x\\\"y\\\\z\\n\"} 1.5\n",
            $text
        );
    }
}
