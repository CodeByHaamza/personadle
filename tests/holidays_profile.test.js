/**
 * holidays_profile.test.js — la carte « fête en cours » du profil et le cadeau entre amis
 */

import { existsSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  HOLIDAY_ICON,
  holidayRange,
  holidayThumb,
  renderHolidayCard,
} from "../profile/holidays.js";
import { getBadgeById } from "../profile/badges/badgesData.js";
import { giftButton, loadGifts, sendGift } from "../profile/friends/friends.js";

const en = JSON.parse(readFileSync("lang/en.json", "utf8"));
const christmas = {
  id: "christmas",
  from: "2026-12-20",
  to: "2026-12-31",
  status: "active",
  days_left: 8,
  badge: { slug: "christmas_2026", owned: true },
  frame: "jack_frost",
  title: {
    image_path: "profile/titles/jack_ho_ho_hee_ho.webp",
    name: { en: "Ho Ho Hee-Ho!" },
    owned: false,
    modes_won: 4,
    modes_needed: 6,
  },
  goal: null,
};

beforeEach(() => {
  document.documentElement.lang = "en";
  document.body.innerHTML = '<div id="holidayCard" hidden><div id="holidayList"></div></div>';
  window.i18n = {
    t: (key, vars = {}) => {
      const v = key.split(".").reduce((o, k) => o?.[k], en);
      return v == null ? key : v.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k]);
    },
  };
});

describe("carte des fêtes", () => {
  const card = () => document.getElementById("holidayCard");

  it("montre ce qui est gagné et ce qui reste à faire", () => {
    renderHolidayCard([christmas]);
    expect(card().hidden).toBe(false);
    expect(card().textContent).toContain("8 days left");
    expect(card().textContent).toContain("✓ Badge and frame unlocked");
    expect(card().textContent).toContain("Title “Ho Ho Hee-Ho!”: 4 of 6 modes won");
    expect(card().querySelector(".holiday-bar i").style.width).toBe("66.7%");
  });

  it("montre l'objectif commun, sans dépasser la barre", () => {
    renderHolidayCard([
      {
        ...christmas,
        id: "community_goal",
        days_left: 1,
        title: null,
        goal: { count: 3300, target: 3000, joined: true },
      },
    ]);
    expect(card().textContent).toContain("Last day!");
    expect(card().textContent).toContain("3,300 of 3,000 games");
    expect(card().querySelector(".holiday-bar i").style.width).toBe("100%");
  });

  it("reste cachée quand rien n'est en cours", () => {
    renderHolidayCard([{ ...christmas, status: "upcoming", days_left: null }]);
    expect(card().hidden).toBe(true);
  });

  it("nomme et illustre chaque fête que le serveur peut rendre", () => {
    const php = readFileSync("api/lib/holidays.php", "utf8");
    const ids = [...php.matchAll(/^ {4}'(\w+)'\s+=> \['/gm)].map((m) => m[1]);
    expect(ids).toHaveLength(12);
    // La miniature existe : ajouter une fête sans la générer laisserait une image cassée
    const slugs = [...php.matchAll(/^ {4}'\w+'\s+=> \['(\w+)'/gm)].map((m) => m[1]);
    // jsdom perd le « / » final de BADGE_IMG_BASE, pas le navigateur (cf. tests-e2e/holidays.spec.js)
    const missing = slugs
      .map((slug) => holidayThumb(getBadgeById(slug).img.replace(/images\/?/, "images/")))
      .filter(
        (src) =>
          !/thumbs\/\w+\.webp$/.test(src) ||
          !existsSync(`profile/${src.replace(/^.*?badges/, "badges")}`)
      );
    expect(missing).toEqual([]);
    expect(Object.keys(HOLIDAY_ICON).sort()).toEqual([...ids].sort());
    expect(Object.keys(en.holidays.name).sort()).toEqual([...ids].sort());
  });

  it("n'écrit qu'une date pour une fête d'un jour", () => {
    expect(holidayRange({ from: "2027-02-14", to: "2027-02-14" }, "en")).toBe("February 14, 2027");
    expect(holidayRange(christmas, "en")).toMatch(/^December 20\s–\s31, 2026$/);
  });
});

describe("cadeau entre amis", () => {
  const friend = { friend_id: 7, pseudo: "<b>Yu" };
  const gift = (over) => ({
    action: "gift_chocolate",
    icon: "🍫",
    sent: [],
    received: [],
    ...over,
  });

  it("n'existe pas hors saison, et échappe le pseudo", () => {
    expect(giftButton(friend, null)).toBe("");
    expect(giftButton(friend, gift())).toContain("🍫");
    expect(giftButton(friend, gift())).not.toContain("<b>");
  });

  it("se désactive une fois envoyé", () => {
    expect(giftButton(friend, gift({ sent: [7] }))).toContain("disabled");
  });

  it("ne propose de répondre qu'à qui a offert un chocolat", () => {
    const white = gift({ action: "gift_white_day", icon: "🎁" });
    expect(giftButton(friend, white)).toBe("");
    expect(giftButton(friend, { ...white, received: [7] })).toContain("🎁");
  });
});

describe("envoyer un cadeau", () => {
  let answer;
  const button = () => {
    const btn = document.createElement("button");
    Object.assign(btn.dataset, { friendId: "7", pseudo: "Yu" });
    return btn;
  };

  beforeEach(async () => {
    history.replaceState(null, "", "/?season=valentine");
    window.showToast = vi.fn();
    window._showSocialLinkRankUp = vi.fn();
    window._personadleApi = {
      socialLink: {
        gifts: vi.fn(async () => ({ action: "gift_chocolate", sent: [], received: [] })),
        interactByFriend: vi.fn(() => new Promise((resolve) => (answer = resolve))),
      },
    };
    await loadGifts();
  });

  afterEach(() => {
    sessionStorage.clear();
    history.replaceState(null, "", "/");
  });

  it("réussit même si le sondage des 30 s recharge les cadeaux pendant l'envoi", async () => {
    const sending = sendGift(button());
    window._personadleApi.socialLink.gifts = () => new Promise(() => {}); // réponse jamais arrivée
    loadGifts();
    answer({ xp_gained: 25, ranked_up: false });
    await sending;
    expect(window.showToast).toHaveBeenCalledTimes(1);
    expect(window.showToast.mock.calls[0][0]).toContain("25");
    expect(window._showSocialLinkRankUp).not.toHaveBeenCalled();
  });

  it("montre la montée de rang à celui qui offre", async () => {
    const sending = sendGift(button());
    answer({ xp_gained: 40, ranked_up: true, new_rank: 7 });
    await sending;
    expect(window._showSocialLinkRankUp).toHaveBeenCalledWith(7, null, expect.anything());
  });
});
