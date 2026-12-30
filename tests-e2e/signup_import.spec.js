import { test, expect, request as pwRequest } from "@playwright/test";
import { csrfHeader } from "./helpers/csrf.js";

/**
 * L'import du profil local à l'inscription (POST /api/user/migrate).
 *
 * Le navigateur envoie ce qu'il veut : les parties passées sont acceptées (un visiteur
 * peut en avoir des semaines en file), mais pas ce qu'aucun visiteur ne peut avoir.
 */

const BASE = process.env.PLAYWRIGHT_BASE_URL || "http://localhost:8080";
const day = (offset) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(
    new Date(Date.now() + offset * 86_400_000)
  );

test("ni partie à venir, ni Expert, ni essais négatifs, ni badge réservé à un code", async () => {
  const ctx = await pwRequest.newContext({ baseURL: BASE });
  const pseudo = `imp_${Date.now().toString(36)}`;
  const reg = await ctx.post("/api/auth/register", {
    data: { email: `e2e_${pseudo}@test.local`, pseudo, password: "test1234" },
  });
  expect(reg.ok(), `register : ${reg.status()}`).toBeTruthy();

  const game = (mode, played_date, extra = {}) => ({
    mode,
    played_date,
    target_name: "Joker",
    result: "win",
    attempts: 1,
    time_ms: 1000,
    ...extra,
  });
  const res = await ctx.post("/api/user/migrate", {
    data: {
      profile: { badges: ["true_hacker", "ace_detective"] },
      pendingSessions: [
        game("classic", day(-20)),
        game("music", day(0)),
        game("emoji", day(3)),
        game("silhouette", day(0), { is_expert: true }),
        game("personae", day(0), { attempts: -100 }),
      ],
    },
    headers: await csrfHeader(ctx),
  });
  expect(res.ok(), `migrate : ${res.status()} ${await res.text()}`).toBeTruthy();
  expect(await res.json()).toMatchObject({ migrated_sessions: 2, skipped_sessions: 3 });

  const badges = await (await ctx.get("/api/badges")).json();
  const has = (slug) => !!badges.find((b) => b.slug === slug)?.is_unlocked;
  expect(has("ace_detective"), "un badge ordinaire est importé").toBe(true);
  expect(has("true_hacker"), "un badge de code ne l'est pas").toBe(false);
  await ctx.dispose();
});
