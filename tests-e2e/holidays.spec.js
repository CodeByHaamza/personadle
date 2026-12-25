import { test, expect, request as pwRequest } from "@playwright/test";
import { gotoSettled } from "./helpers/page.js";

/**
 * tests-e2e/holidays.spec.js — la fête en cours, vraie pile.
 *
 *   - la carte du profil s'affiche : la session n'est connue qu'après coup, une carte
 *     initialisée trop tôt restait cachée sans aucune erreur ;
 *   - dix clics sur la mascotte donnent le badge, côté serveur ;
 *   - une page de mode a sa guirlande, et rien d'autre.
 *
 * Le calendrier est simulé pour la carte et `?season=` force le décor : le test passe toute
 * l'année. Les dates elles-mêmes sont testées par DatabaseIntegrationTest.
 */

const BASE = process.env.PLAYWRIGHT_BASE_URL || "http://localhost:8080";

async function signedInContext(browser) {
  const rnd = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const api = await pwRequest.newContext({ baseURL: BASE });
  // moderation.spec.js ferme le site (503) quelques centaines de ms : on rejoue
  await expect(async () => {
    const res = await api.post("/api/auth/register", {
      data: {
        pseudo: `E2E_fete_${rnd}`.slice(0, 20),
        email: `e2e_fete_${rnd}@example.com`,
        password: "e2e-password-123",
      },
    });
    expect(res.ok()).toBeTruthy();
  }).toPass({ timeout: 15_000 });
  return browser.newContext({ storageState: await api.storageState(), baseURL: BASE });
}

test("le profil montre la fête en cours une fois la session connue", async ({ browser }) => {
  const ctx = await signedInContext(browser);
  const page = await ctx.newPage();
  await page.route("**/api/user/holidays", async (route) => {
    const real = await (await route.fetch()).json();
    // L'objet vient du serveur, on ne force que « c'est aujourd'hui »
    const holidays = real.holidays.map((h) =>
      h.id === "halloween" ? { ...h, status: "active", days_left: 2 } : { ...h, status: "upcoming" }
    );
    await route.fulfill({ json: { ...real, holidays } });
  });
  await gotoSettled(page, "/profile/profile.html");
  await expect(page.locator("#holidayCard")).toBeVisible();
  await expect(page.locator(".holiday-block")).toHaveCount(1);
  await expect(page.locator('[data-holiday="halloween"] .holiday-line')).toHaveCount(2);
  const images = page.locator("#holidayCard img");
  await images.first().scrollIntoViewIfNeeded();
  await expect
    .poll(() => images.evaluateAll((l) => l.every((i) => i.complete && i.naturalWidth > 0)))
    .toBe(true);
  await ctx.close();
});

test("dix clics sur la mascotte donnent le badge secret", async ({ browser }) => {
  const ctx = await signedInContext(browser);
  const page = await ctx.newPage();
  await gotoSettled(page, "/index.html?season=christmas");
  const mascot = page.locator(".season-mascot");
  await expect(mascot).toBeVisible();
  // Le saut anime la mascotte en continu : on vise l'élément, pas sa position
  for (let i = 0; i < 10; i++) await mascot.dispatchEvent("click");
  await expect(mascot).toHaveText("Hee-Ho!");
  await expect(async () => {
    const body = await (await ctx.request.get("/api/badges")).json();
    const badges = Array.isArray(body) ? body : body.badges;
    expect(Number(badges.find((b) => b.slug === "hee_ho_friend").is_unlocked)).toBe(1);
  }).toPass({ timeout: 10_000 });
  await ctx.close();
});

test("une page de mode n'a que la guirlande", async ({ page }) => {
  await gotoSettled(page, "/emojiMode/emojiMode.html?season=halloween");
  await expect(page.locator(".season-garland")).toHaveCount(1);
  await expect(page.locator(".season-mascot")).toHaveCount(0);
});
