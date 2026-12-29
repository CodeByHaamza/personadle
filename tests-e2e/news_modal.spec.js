/**
 * Fenêtre « Nouveautés » sur téléphone, en français (le titre le plus long).
 * Vécu avant la 2.4 : la croix était poussée hors de l'écran, le sélecteur de langue recouvrait
 * le titre, et le lien vers la page complète des versions longues était coupé.
 */
import { test, expect } from "@playwright/test";
import { gotoSettled } from "./helpers/page.js";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test("on peut la fermer, et chaque version montre tout son contenu", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("lang", "fr"));
  await gotoSettled(page, "/index.html");
  await page.locator(".news-btn").first().click();
  await expect(page.locator("#newsModal .version-title:visible").first()).toContainText("2.4");

  const items = page.locator("#newsModal .version-item");
  for (let i = 0; i < (await items.count()); i++) {
    await items.nth(i).locator(".version-header").click();
    const content = items.nth(i).locator(".version-content");
    await expect
      .poll(() => content.evaluate((el) => el.scrollHeight - el.clientHeight), {
        message: `version n°${i + 1} coupée`,
      })
      .toBeLessThanOrEqual(1);
  }

  // Un vrai clic : échoue si la croix est hors de l'écran ou recouverte
  await page.locator("#closeNews").click();
  await expect(page.locator("#newsModal")).toBeHidden();
});
