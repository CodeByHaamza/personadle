/**
 * full_moon.test.js — la fenêtre des soirées de pleine lune (js/full_moon.js).
 * Le parcours réel, serveur compris : tests-e2e/full_moon.spec.js.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { autoStage, initFullMoon, linesFor, openFullMoon, showFullMoon } from "../js/full_moon.js";

const en = JSON.parse(readFileSync("lang/en.json", "utf8"));

const state = (over = {}) => ({
  date: "2027-01-22",
  status: "active",
  next: "2027-02-21",
  request: { key: "sees", needed: 3 },
  xp: { solo: 150, mutual: 200 },
  me: { count: 0, claim: null },
  ranking: { top: [], me: null, players: 0 },
  ...over,
});
const done = { count: 3, claim: null };
const claimed = { count: 3, claim: { friend_id: 2, pseudo: "Junpei", xp: 150 } };
const row = (rank, over = {}) => ({
  user_id: rank,
  rank,
  wins: 12 - rank,
  attempts: rank,
  pseudo: `J${rank}`,
  avatar_data: null,
  ...over,
});
const friends = [{ friend_id: 2, pseudo: "<b>Junpei</b>", avatar_data: "../img/avatar/a.webp" }];
const $ = (sel) => document.querySelector(sel);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  document.body.innerHTML = "";
  window.matchMedia = vi.fn(() => ({ matches: true })); // sans animation : le texte est posé d'un coup
  window.i18n = {
    t: (key, vars = {}) =>
      key
        .split(".")
        .reduce((o, k) => o?.[k], en)
        ?.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k]),
  };
});
afterEach(() => vi.useRealTimers());

describe("ce qu'Elizabeth a à dire", () => {
  it.each([
    ["la requête, au premier passage", {}, "intro", ["say_intro", "say_sees", "say_reward"]],
    ["la récompense", { me: done }, "done", ["say_done"]],
    ["rien d'elle-même une fois l'ami choisi", { me: claimed }, null, ["say_claimed"]],
    ["la récompense, encore le lendemain", { me: done, status: "after" }, "done", ["say_done"]],
    ["la fin de la nuit à qui n'a pas fini", { status: "after" }, null, ["say_after"]],
    ["la date, avant la pleine lune", { status: "upcoming" }, null, ["say_upcoming"]],
    ["l'invitation à un visiteur", { me: null }, null, ["say_intro", "say_sees", "say_guest"]],
  ])("%s", (_name, over, stage, lines) => {
    expect(autoStage(state(over))).toBe(stage);
    expect(linesFor(state(over), { friends: 1 })).toEqual(lines);
  });

  it("ne répète pas toute l'histoire, et prévient qui n'a pas d'ami", () => {
    expect(linesFor(state(), { known: true })).toEqual(["say_progress"]);
    expect(linesFor(state({ me: done }), { friends: 0 })).toEqual(["say_alone"]);
  });

  it("a un texte pour chaque requête du serveur", () => {
    const php = readFileSync("api/lib/full_moon.php", "utf8");
    const block = php.match(/PERSONADLE_MOON_REQUESTS = \[([\s\S]*?)\];/)[1];
    const keys = [...block.matchAll(/'(\w+)'\s*=>/g)].map((m) => m[1]);
    expect(keys).toHaveLength(3);
    for (const key of keys)
      for (const kind of ["say", "goal"]) expect(en.moon[`${kind}_${key}`]).toBeTruthy();
  });
});

describe("la fenêtre", () => {
  it("montre la requête seulement quand elle a fini de parler", () => {
    showFullMoon(state());
    expect($(".moon-typed").textContent).toBe(en.moon.say_intro);
    expect($(".moon-quest")).toBeNull();
    $(".moon-say").click();
    $(".moon-say").click();
    expect($(".moon-typed").textContent).toBe(en.moon.say_reward);
    expect($(".moon-quest")).not.toBeNull();
    $(".moon-say").click();
    expect(document.querySelectorAll(".moon-quest")).toHaveLength(1);
    $(".moon-close").click();
    expect($("#fullMoon")).toBeNull();
  });

  it("classe les joueurs et ajoute sa propre ligne quand on est plus bas", () => {
    const top = [row(1), row(2)];
    showFullMoon(state({ me: claimed, ranking: { top, me: row(30), players: 40 } }));
    const lines = [...document.querySelectorAll(".moon-rows li")];
    expect(lines.map((li) => li.querySelector(".moon-place").textContent)).toEqual([
      "1",
      "2",
      "30",
    ]);
    expect(lines[0].textContent).toContain("1 try");
    expect(lines[2].className).toContain("is-me");
  });

  it("verse l'XP à l'ami choisi, et n'interprète jamais un pseudo", async () => {
    const interactByFriend = vi.fn(async () => ({ xp_gained: 150, new_rank: 2, ranked_up: true }));
    window._personadleApi = { socialLink: { interactByFriend } };
    showFullMoon(state({ me: done }), friends);
    expect($(".moon-give").disabled).toBe(true);
    expect($(".moon-friend b")).toBeNull();
    $(".moon-friend").click();
    $(".moon-give").click();
    await vi.waitFor(() => expect($(".moon-burst")).not.toBeNull());
    expect(interactByFriend).toHaveBeenCalledExactlyOnceWith(2, "full_moon");
    expect($(".moon-claim")).toBeNull();
    expect($(".moon-typed").textContent).toContain("rank 2");
  });

  it("dit pourquoi quand le serveur refuse", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const interactByFriend = vi.fn(() =>
      Promise.reject(Object.assign(new Error(), { status: 409 }))
    );
    window._personadleApi = { socialLink: { interactByFriend } };
    showFullMoon(state({ me: done }), friends);
    $(".moon-friend").click();
    $(".moon-give").click();
    await vi.waitFor(() => expect($(".moon-error").textContent).toBe(en.moon.error_done));
    expect($(".moon-give").disabled).toBe(true);
  });
});

describe("initFullMoon", () => {
  const fullMoon = vi.fn();
  beforeEach(() => {
    fullMoon.mockReset().mockResolvedValue(state());
    window._personadleApi = { user: { fullMoon }, friends: { list: vi.fn() } };
    // La feuille de style n'arrive jamais sous jsdom : posée d'avance
    document.head.innerHTML = '<link id="fullMoonCss">';
  });

  it("n'interroge même pas le serveur un soir ordinaire", async () => {
    vi.useFakeTimers({ now: new Date("2027-01-10T20:00:00Z") });
    await initFullMoon();
    expect(fullMoon).not.toHaveBeenCalled();
  });

  it.each([
    ["le soir venu", "2027-01-22"],
    ["même quand une autre fête a le décor", "2028-07-06"],
  ])("s'ouvre une seule fois %s", async (_name, date) => {
    fullMoon.mockResolvedValue(state({ date }));
    vi.useFakeTimers({ now: new Date(`${date}T20:00:00Z`) });
    const open = initFullMoon();
    await vi.advanceTimersByTimeAsync(3000);
    await open;
    expect($("#fullMoon")).not.toBeNull();
    expect(localStorage.getItem("fullMoonSeen")).toBe(`${date}:intro`);
    $(".moon-close").click();
    fullMoon.mockClear();
    await initFullMoon();
    expect($("#fullMoon")).toBeNull();
    expect(fullMoon.mock.calls, "le classement n'est pas chargé pour rien").toEqual([
      [{ brief: true }],
    ]);
  });

  it("rappelle la récompense tant qu'aucun ami ne l'a reçue", async () => {
    const { list } = window._personadleApi.friends;
    fullMoon.mockResolvedValue(state({ me: done, status: "after" }));
    vi.useFakeTimers({ now: new Date("2027-01-23T10:00:00Z") });
    const visit = async (friendList) => {
      list.mockResolvedValue({ friends: friendList });
      const open = initFullMoon();
      await vi.advanceTimersByTimeAsync(3000);
      await open;
      const shown = !!$("#fullMoon");
      $(".moon-close")?.click();
      return shown;
    };
    expect(await visit([])).toBe(true);
    expect(await visit([]), "sans ami, une fois suffit").toBe(false);
    expect(await visit(friends), "un ami ajouté entre-temps").toBe(true);
    expect(await visit(friends), "fermée sans choisir").toBe(true);
  });

  it("suit une partie finie ailleurs entre les deux lectures", async () => {
    vi.useFakeTimers({ now: new Date("2027-01-22T20:00:00Z") });
    window._personadleApi.friends.list.mockResolvedValue({ friends });
    fullMoon.mockResolvedValueOnce(state()).mockResolvedValueOnce(state({ me: done }));
    let open = initFullMoon();
    await vi.advanceTimersByTimeAsync(3000);
    await open;
    expect(localStorage.getItem("fullMoonSeen")).toBe("2027-01-22:done");
    $(".moon-close").click();

    fullMoon
      .mockResolvedValueOnce(state({ me: done }))
      .mockResolvedValueOnce(state({ me: claimed }));
    open = initFullMoon();
    await vi.advanceTimersByTimeAsync(3000);
    await open;
    expect($("#fullMoon"), "récompense donnée ailleurs").toBeNull();
  });

  // En dernier : l'ouverture à la main vaut pour toute la vie de la page
  it("ne revient pas toute seule quand le joueur vient de l'ouvrir et de la fermer", async () => {
    fullMoon.mockResolvedValue(state({ date: "2027-01-22" }));
    vi.useFakeTimers({ now: new Date("2027-01-22T20:00:00Z") });
    const auto = initFullMoon();
    await openFullMoon();
    expect($("#fullMoon")).not.toBeNull();
    $(".moon-close").click();
    await vi.advanceTimersByTimeAsync(3000);
    await auto;
    expect($("#fullMoon")).toBeNull();
  });
});
