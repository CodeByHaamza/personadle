/**
 * recap_invite.test.js — l'invitation à ouvrir « Ton année » sur l'accueil (js/recap_invite.js)
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initRecapInvite, inviteYear, screenIsBusy, showRecapInvite } from "../js/recap_invite.js";

const user = { friend_code: "ABCD1234", created_at: "2026-03-02 10:00:00" };
const recap = { year: 2026, games: 300, wins: 240, days: 90, perfects: 0 };
const card = () => document.getElementById("recapInvite");

beforeEach(() => {
  document.body.innerHTML = "";
  localStorage.clear();
  window.i18n = { t: (key) => key };
});
afterEach(() => {
  vi.useRealTimers();
  delete window._currentUser;
  delete window._personadleApi;
});

describe("inviteYear", () => {
  it("propose l'année de la saison à un joueur inscrit cette année-là ou avant", () => {
    expect(inviteYear(user, 2026, 0)).toBe(2026);
    expect(inviteYear({ ...user, created_at: "2025-01-01 00:00:00" }, 2026, 2025)).toBe(2026);
  });

  it.each([
    ["un invité", null, 2026, 0],
    ["hors saison", user, null, 0],
    ["déjà vue", user, 2026, 2026],
    ["un compte créé après", { ...user, created_at: "2027-01-03 09:00:00" }, 2026, 0],
  ])("ne propose rien : %s", (_, who, season, seen) => {
    expect(inviteYear(who, season, seen)).toBeNull();
  });
});

describe("showRecapInvite", () => {
  it("mène au bilan ouvert, et ne montre que les chiffres non nuls", () => {
    showRecapInvite(recap);
    expect(card().querySelector("a").getAttribute("href")).toContain(
      "profile/profile.html?recap=2026&open=1"
    );
    expect(card().querySelectorAll("li")).toHaveLength(2);
    expect(card().getAttribute("role")).toBe("dialog");
  });

  it("se ferme par « Plus tard », par Échap et par un clic à côté", () => {
    showRecapInvite(recap);
    card().querySelector("button").click();
    expect(card()).toBeNull();
    showRecapInvite(recap);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(card()).toBeNull();
    showRecapInvite(recap);
    card().click();
    expect(card()).toBeNull();
  });
});

describe("initRecapInvite", () => {
  const start = async (yearRecap) => {
    vi.useFakeTimers({ now: new Date("2027-01-05T12:00:00Z") });
    window._currentUser = user;
    window._personadleApi = { user: { yearRecap } };
    const done = initRecapInvite();
    await vi.advanceTimersByTimeAsync(0);
    document.getElementById("recapInviteCss")?.onload?.();
    return done;
  };

  it("lit le bilan par code ami (le badge reste à gagner), puis une seule fois par année", async () => {
    const yearRecap = vi.fn().mockResolvedValue({ recap });
    const done = start(yearRecap);
    await vi.advanceTimersByTimeAsync(1600);
    await done;
    expect(yearRecap).toHaveBeenCalledWith(2026, "ABCD1234");
    expect(card()).not.toBeNull();
    expect(localStorage.getItem("recapInviteSeen")).toBe("2026");
    card().remove();
    await initRecapInvite();
    expect(yearRecap).toHaveBeenCalledTimes(1);
    expect(card()).toBeNull();
  });

  it("se tait sans partie cette année-là, et le bilan pourra être proposé plus tard", async () => {
    await start(vi.fn().mockResolvedValue({ recap: { ...recap, games: 0 } }));
    expect(card()).toBeNull();
    expect(localStorage.getItem("recapInviteSeen")).toBeNull();
  });

  it("attend que l'autre fenêtre se ferme", async () => {
    document.body.innerHTML = '<div id="other" aria-modal="true"></div>';
    const other = document.getElementById("other");
    other.getClientRects = () => [{}]; // jsdom ne met rien en page
    expect(screenIsBusy()).toBe(true);
    const done = start(vi.fn().mockResolvedValue({ recap }));
    await vi.advanceTimersByTimeAsync(5000);
    expect(card()).toBeNull();
    other.remove();
    await vi.advanceTimersByTimeAsync(1100);
    await done;
    expect(card()).not.toBeNull();
  });

  // Vécu en 2.4 : la fenêtre passait par-dessus un défi reçu, impossible à accepter
  it.each(["cn-overlay", "cr-overlay", "sl-rankup-overlay", "streak-recovery-overlay"])(
    "compte #%s parmi les fenêtres ouvertes",
    (id) => {
      document.body.innerHTML = `<div id="${id}"></div>`;
      expect(screenIsBusy()).toBe(false);
      document.getElementById(id).getClientRects = () => [{}];
      expect(screenIsBusy()).toBe(true);
    }
  );
});
