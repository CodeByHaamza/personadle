import { test, expect, request as pwRequest } from "@playwright/test";
import { csrfHeader } from "./helpers/csrf.js";
import { gotoSettled } from "./helpers/page.js";

/**
 * tests-e2e/full_moon.spec.js — une soirée de pleine lune entière, vraie pile.
 *
 * Elizabeth donne sa requête, le joueur la remplit, choisit un ami, et le lien prend l'XP une
 * seule fois. La pile doit croire que c'est ce soir : FULL_MOON_TODAY=1 (posé par la CI ; en
 * local, `FULL_MOON_TODAY=1 docker compose up -d php`).
 */

const BASE = process.env.PLAYWRIGHT_BASE_URL || "http://localhost:8080";

async function player(name) {
  const rnd = Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 6);
  const api = await pwRequest.newContext({ baseURL: BASE });
  let user;
  // moderation.spec.js ferme le site (503) quelques centaines de ms : on rejoue
  await expect(async () => {
    const res = await api.post("/api/auth/register", {
      data: {
        pseudo: `${name}_${rnd}`,
        email: `e2e_${name}_${rnd}@example.com`,
        password: "e2e-password-123",
        lang: "fr",
      },
    });
    expect(res.ok()).toBeTruthy();
    user = (await res.json()).user;
  }).toPass({ timeout: 15_000 });
  const send = async (method, url, data) =>
    api[method](url, { data, headers: await csrfHeader(api) });
  return { api, user, send };
}

const moonOf = async (p) => (await p.api.get("/api/user/full_moon")).json();

test("un visiteur lit la requête et le classement sans compte", async () => {
  const api = await pwRequest.newContext({ baseURL: BASE });
  const moon = await (await api.get("/api/user/full_moon")).json();
  expect(moon.me).toBeNull();
  expect(["swift", "sees", "modes"]).toContain(moon.request.key);
  expect(moon.next > moon.date).toBe(true);
});

test("la requête, l'ami choisi, l'XP une seule fois", async ({ browser }) => {
  const a = await player("Aigis");
  test.skip((await moonOf(a)).status !== "active", "relancer la pile avec FULL_MOON_TODAY=1");
  const b = await player("Junpei");
  const asked = await a.send("post", "/api/friends/", { friend_code: b.user.friend_code });
  const { friendship_id } = await asked.json();
  await b.send("patch", `/api/friends/${friendship_id}`, { action: "accept" });

  const claim = () =>
    a.send("post", `/api/social-links/by-friend/${b.user.id}/interact`, {
      action_type: "full_moon",
    });
  expect((await claim()).status(), "requête pas encore remplie").toBe(403);

  const ctx = await browser.newContext({ storageState: await a.api.storageState(), baseURL: BASE });
  // L'invitation au bilan annuel passe devant du 20 décembre au 31 janvier : déjà vue ici
  await ctx.addInitScript(() => localStorage.setItem("recapInviteSeen", "9999"));
  const page = await ctx.newPage();
  await gotoSettled(page, "/index.html?season=full_moon");
  await expect(page.locator(".moon-say")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".moon-quest"), "elle parle d'abord").toHaveCount(0);
  for (let i = 0; i < 5; i++) await page.locator(".moon-say").click();
  await expect(page.locator(".moon-bar .is-lit")).toHaveCount(0);
  await page.locator(".moon-close").click();
  await expect(page.locator("#fullMoon")).toHaveCount(0);

  // Quatre modes, trois membres du S.E.E.S., deux essais : les trois requêtes sont remplies
  const { date } = await moonOf(a);
  for (const [mode, target_name] of [
    ["classic", "Aigis"],
    ["emoji", "Fuuka Yamagishi"],
    ["silhouette", "Koromaru"],
    ["alloutattack", "Yukari Takeba"],
  ]) {
    const res = await a.send("post", "/api/sessions", {
      mode,
      target_name,
      result: "win",
      attempts: 2,
      time_ms: 20_000,
      played_date: date,
      client_session_id: crypto.randomUUID(),
    });
    expect(res.ok(), await res.text()).toBeTruthy();
  }

  await gotoSettled(page, "/index.html?season=full_moon");
  await expect(page.locator(".moon-say")).toBeVisible({ timeout: 15_000 });
  await page.locator(".moon-say").click();
  await expect(page.locator(".moon-rows .is-me .moon-score")).toContainText("4/12");
  await page.locator(".moon-friend", { hasText: b.user.pseudo }).click();
  await page.locator(".moon-give").click();
  await expect(page.locator(".moon-burst")).toContainText("+150 XP");
  await expect(page.locator(".moon-claim")).toHaveCount(0);

  expect((await moonOf(a)).me.claim).toMatchObject({ friend_id: b.user.id, xp: 150 });
  expect((await claim()).status(), "une fois par pleine lune").toBe(409);
  const { friends } = await (await a.api.get("/api/friends")).json();
  expect(friends[0].social_link_xp).toBe(150);
  // L'ami l'apprend par sa Boîte
  const inbox = await (await b.api.get("/api/messages/")).json();
  expect(JSON.stringify(inbox)).toContain("full_moon");

  // Plus rien à dire : la fenêtre ne revient pas d'elle-même
  await gotoSettled(page, "/index.html?season=full_moon");
  await page.waitForTimeout(4000);
  await expect(page.locator("#fullMoon")).toHaveCount(0);
  await ctx.close();
});
