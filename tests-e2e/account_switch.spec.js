import { test, expect, request as pwRequest } from "@playwright/test";
import { gotoSettled } from "./helpers/page.js";

/**
 * Deux comptes sur le même navigateur, une partie ouverte dans un autre onglet : celle
 * du premier ne doit jamais être finie, ni comptée, par le second.
 */

const BASE = process.env.PLAYWRIGHT_BASE_URL || "http://localhost:8080";

async function register(suffix) {
  const ctx = await pwRequest.newContext({ baseURL: BASE });
  const pseudo = `sw${suffix}_${Date.now().toString(36)}`;
  const res = await ctx.post("/api/auth/register", {
    data: { email: `e2e_${pseudo}@test.local`, pseudo, password: "test1234" },
  });
  expect(res.ok(), `register : ${res.status()}`).toBeTruthy();
  await ctx.dispose();
  return pseudo;
}

async function login(page, pseudo) {
  await page.locator('[data-open-modal="loginModal"]').first().click();
  await page.locator("#loginEmail").fill(pseudo);
  await page.locator("#loginPassword").fill("test1234");
  await page.locator('#loginForm button[type="submit"]').click();
}

const cible = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("target") || "null")?.nom ?? null);
const essais = (page) => page.evaluate(() => Number(localStorage.getItem("attempts") || 0));
const compte = (page) => page.evaluate(() => localStorage.getItem("playerUserId"));

test("la partie entamée suit son compte, l'autre repart de sa propre cible", async ({
  context,
}) => {
  const [a, b] = [await register("a"), await register("b")];
  const profil = await context.newPage();
  await gotoSettled(profil, "/profile/profile.html");
  await login(profil, a);
  await expect.poll(() => compte(profil)).not.toBeNull();
  const idA = await compte(profil);

  const jeu = await context.newPage();
  await gotoSettled(jeu, "/classiqueMode/classiqueMode.html");
  const visee = await cible(jeu);
  await jeu.locator("#textbar").fill(["Yukari Takeba", "Junpei Iori"].find((n) => n !== visee));
  await jeu.locator("#guessButton").click();
  await expect.poll(() => essais(jeu)).toBe(1);

  const logout = async () => {
    await profil.evaluate(() => document.querySelector('[data-action="logout"]').click());
    await expect.poll(() => compte(profil)).toBeNull();
  };

  // Le même compte revient : sa partie est toujours entamée
  await logout();
  await login(profil, a);
  await expect.poll(() => compte(profil)).toBe(idA);
  expect(await essais(jeu)).toBe(1);
  expect(await cible(jeu)).toBe(visee);

  // Un autre compte : l'onglet de jeu se recharge sur une partie neuve
  await logout();
  const recharge = jeu.waitForEvent("load");
  await login(profil, b);
  await recharge;
  await jeu.waitForLoadState("networkidle");
  expect(await compte(jeu)).not.toBe(idA);
  expect(await essais(jeu)).toBe(0);
  await expect(jeu.locator("#textbar")).toBeEnabled();
  await expect(jeu.locator("#output")).toBeEmpty();
});
