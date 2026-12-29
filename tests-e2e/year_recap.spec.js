import { test, expect, request as pwRequest } from "@playwright/test";
import { statSync } from "node:fs";
import { csrfHeader } from "./helpers/csrf.js";
import { gotoSettled } from "./helpers/page.js";

/**
 * tests-e2e/year_recap.spec.js — « Ton année » et le contour d'avatar, vraie pile.
 *
 *   - le lien du bot (?recap=<année>) montre la carte d'entrée même hors saison ;
 *   - la visionneuse s'ouvre, avance au clavier et par onglets, télécharge une image et
 *     une vidéo, se ferme à Échap ;
 *   - le bilan compte les parties réellement enregistrées ;
 *   - un contour choisi dans l'atelier survit au rechargement et se voit chez un visiteur.
 *
 * Pré-requis : stack Docker (make up). Comptes frais à chaque run.
 */

const BASE = process.env.PLAYWRIGHT_BASE_URL || "http://localhost:8080";
const parisDay = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
const YEAR = parisDay().slice(0, 4);

/** moderation.spec.js ferme le site (503) quelques centaines de ms : on rejoue. */
async function call(ctx, method, url, options) {
  let res;
  for (let attempt = 0; attempt < 30; attempt++) {
    res = await ctx[method](url, options);
    if (res.status() !== 503) return res;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return res;
}

async function registerUser(suffix) {
  const rnd = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const ctx = await pwRequest.newContext({ baseURL: BASE });
  const pseudo = `E2E_${suffix}_${rnd}`.slice(0, 20);
  const res = await call(ctx, "post", "/api/auth/register", {
    data: { pseudo, email: `e2e_${suffix}_${rnd}@example.com`, password: "e2e-password-123" },
  });
  expect(res.ok(), `register(${suffix}) doit réussir`).toBeTruthy();
  return { ctx, pseudo, friendCode: (await res.json()).user.friend_code };
}

async function play(user, mode, target) {
  const res = await call(user.ctx, "post", "/api/sessions", {
    data: {
      mode,
      played_date: parisDay(),
      target_name: target,
      result: "win",
      attempts: 1,
      time_ms: 60_000,
      client_session_id: crypto.randomUUID(),
    },
    headers: await csrfHeader(user.ctx),
  });
  expect(res.ok()).toBeTruthy();
}

test.describe("Ton année", () => {
  let u;
  test.beforeAll(async () => {
    u = await registerUser("recap");
    await play(u, "classic", "Aigis");
    await play(u, "emoji", "Aigis");
  });
  test.afterAll(async () => {
    await u?.ctx?.dispose();
  });

  test("l'API compte les parties de l'année, et rien pour un inconnu", async () => {
    const own = await (await call(u.ctx, "get", `/api/user/year_recap?year=${YEAR}`)).json();
    expect(own.recap).toMatchObject({ games: 2, wins: 2, perfects: 2, days: 1, longest_run: 1 });
    expect(own.recap.targets[0]).toEqual({ name: "Aigis", n: 2 });
    expect((await call(u.ctx, "get", "/api/user/year_recap?year=1999")).status()).toBe(400);
    const anon = await pwRequest.newContext({ baseURL: BASE });
    expect((await call(anon, "get", `/api/user/year_recap?year=${YEAR}`)).status()).toBe(401);
    expect(
      (await call(anon, "get", `/api/user/year_recap?year=${YEAR}&pseudo=${u.pseudo}`)).status()
    ).toBe(200);
    // Amis, défis et classement : pour soi seulement
    expect(own.recap.social).toMatchObject({ friends: 0, best_friend: null, challenges_won: 0 });
    expect(own.recap.ranking).toMatchObject({ position: expect.any(Number) });
    const seen = await call(anon, "get", `/api/user/year_recap?year=${YEAR}&pseudo=${u.pseudo}`);
    expect((await seen.json()).recap).toMatchObject({ social: null, ranking: null });
    await anon.dispose();
  });

  test("l'accueil invite une fois, sans donner le badge, et le bouton ouvre le bilan", async ({
    browser,
  }) => {
    const v = await registerUser("invite");
    await play(v, "classic", "Aigis");
    const ctx = await browser.newContext({ storageState: await v.ctx.storageState() });
    const page = await ctx.newPage();
    // En pleine saison, quel que soit le jour où la suite tourne
    await page.clock.setFixedTime(new Date(`${YEAR}-12-27T12:00:00Z`));
    await gotoSettled(page, "/index.html");
    const invite = page.locator("#recapInvite");
    await expect(invite).toBeVisible({ timeout: 15_000 });
    await expect(invite).toContainText(YEAR);
    const badges = await (await call(v.ctx, "get", "/api/badges")).json();
    expect(Number(badges.find((b) => b.slug === "velvet_memories").is_unlocked)).toBe(0);

    await invite.locator("a").click();
    await expect(page.locator("#yearRecapModal")).toBeVisible({ timeout: 15_000 });
    await gotoSettled(page, "/index.html");
    await page.waitForTimeout(2500);
    await expect(invite).toHaveCount(0);
    await ctx.close();
    await v.ctx.dispose();
  });

  test("ouvrir SON bilan donne le badge, une fois ; le lire chez un autre ou le réclamer, non", async () => {
    const reader = await registerUser("lecteur");
    const url = `/api/user/year_recap?year=${YEAR}`;
    const owned = async (user) =>
      (await (await call(user.ctx, "get", "/api/badges")).json()).some(
        (b) => b.slug === "velvet_memories" && Number(b.is_unlocked) === 1
      );

    const other = await call(reader.ctx, "get", `${url}&pseudo=${u.pseudo}`);
    expect((await other.json()).badge_unlocked).toBe(false);
    // Sans une seule partie, pas de bilan, donc pas de badge
    expect((await (await call(reader.ctx, "get", url)).json()).badge_unlocked).toBe(false);
    const forced = await call(reader.ctx, "post", "/api/badges/unlock", {
      data: { badge_id: "velvet_memories" },
      headers: await csrfHeader(reader.ctx),
    });
    expect(forced.status()).toBe(403);
    expect(await owned(reader)).toBe(false);

    await play(reader, "classic", "Aigis");
    expect((await (await call(reader.ctx, "get", url)).json()).badge_unlocked).toBe(true);
    expect((await (await call(reader.ctx, "get", url)).json()).badge_unlocked).toBe(false);
    expect(await owned(reader)).toBe(true);
    await reader.ctx.dispose();
  });

  test("le lien du bot ouvre la carte, la visionneuse se conduit au clavier et télécharge", async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const ctx = await browser.newContext({
      storageState: await u.ctx.storageState(),
      acceptDownloads: true,
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const page = await ctx.newPage();
    await gotoSettled(page, `/profile/profile.html?recap=${YEAR}`);
    await expect(page.locator("#yearRecapCard")).toBeVisible();
    await expect(page.locator("#yearRecapTitle")).toContainText(YEAR);

    await page.click("#openYearRecap");
    const modal = page.locator("#yearRecapModal");
    await expect(modal).toBeVisible();
    await expect(page.locator(".yr-canvas")).toHaveAttribute("aria-label", new RegExp(YEAR));

    await page.keyboard.press("ArrowRight");
    await expect(page.locator(".yr-tab").nth(1)).toHaveAttribute("aria-current", "true");
    // Classic et Emoji joués : chacun son onglet, dans son jeu
    await page.click(".yr-tab--p1");
    await expect(page.locator(".yr-canvas")).toHaveAttribute("data-theme", "p1");
    await expect(page.locator(".yr-tab--p5x")).toHaveCount(0);
    await page.locator(".yr-tab").last().click();
    await expect(page.locator('[data-yr="next"]')).toBeDisabled();

    const [file] = await Promise.all([
      page.waitForEvent("download"),
      page.click('[data-yr="download"]'),
    ]);
    expect(file.suggestedFilename()).toMatch(/^PersonaDLE_\d{4}_\d+\.png$/);

    // Un réseau : la publication s'ouvre pré-remplie, l'image est prête à coller
    await page.evaluate(() => {
      window.open = (url) => (window.__opened = url);
    });
    await page.click('[data-network="Bluesky"]');
    await expect.poll(() => page.evaluate(() => window.__opened)).toContain("bsky.app");
    expect(decodeURIComponent(await page.evaluate(() => window.__opened))).toContain(
      "personadle.net"
    );

    // La vidéo se fabrique dans le navigateur, puis se propose au téléchargement
    await page.click('[data-yr="video"]');
    await expect(page.locator(".yr-recording")).toBeVisible();
    await expect(page.locator('[data-yr="videoDownload"]')).toBeVisible({ timeout: 50_000 });
    const [clip] = await Promise.all([
      page.waitForEvent("download"),
      page.click('[data-yr="videoDownload"]'),
    ]);
    expect(clip.suggestedFilename()).toMatch(/^PersonaDLE_\d{4}\.(mp4|webm)$/);
    expect(statSync(await clip.path()).size).toBeGreaterThan(200_000);

    await page.keyboard.press("Escape");
    await expect(modal).toHaveCount(0);
    await ctx.close();
  });
});

test("un contour choisi survit au rechargement et se voit chez un visiteur", async ({
  browser,
}) => {
  const u = await registerUser("frame");
  const ctx = await browser.newContext({ storageState: await u.ctx.storageState() });
  const page = await ctx.newPage();
  await gotoSettled(page, "/profile/profile.html");
  await page.click("#openAtelierBtn");
  await page.click('.atelier-tab[data-pane="border"]');
  // Verrouillé : le clic explique, sans rien poser
  await page.click('[data-frame="blue_flame"]');
  await expect(page.locator(".frame-lock-hint")).toContainText("🔒");
  await expect(page.locator(".avatar-wrap .avatar-frame")).toHaveCount(0);
  await page.click('[data-frame="holly_wreath"]');
  await expect(page.locator("#saveStatus")).toHaveAttribute("data-state", "saved", {
    timeout: 15_000,
  });

  await expect
    .poll(async () => {
      const r = await call(u.ctx, "get", `/api/user/public?code=${u.friendCode}`);
      return (await r.json()).profile.avatar_frame;
    })
    .toBe("holly_wreath");
  await gotoSettled(page, "/profile/profile.html");
  await expect(page.locator(".avatar-frame").first()).toHaveAttribute("src", /holly_wreath/);

  const guest = await browser.newPage();
  await gotoSettled(guest, `/profile/profile.html?view=${u.friendCode}`);
  await expect(guest.locator(".avatar-frame").first()).toHaveAttribute("src", /holly_wreath/);
  await guest.close();
  await ctx.close();
  await u.ctx.dispose();
});
