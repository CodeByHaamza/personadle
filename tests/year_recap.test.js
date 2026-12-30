/**
 * year_recap.test.js — « Ton année » (profile/year_recap/)
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildPages,
  favorites,
  MODE_STYLE,
  themeForOpus,
} from "../profile/year_recap/recap_data.js";
import { recapSeason } from "../profile/year_recap/recap_season.js";
import { recapYear } from "../profile/year_recap/year_recap.js";
import { THEMES } from "../profile/year_recap/recap_draw.js";
import { FX, MOTION } from "../profile/year_recap/recap_motion.js";
import { timeline } from "../profile/year_recap/recap_video.js";
import { MODES } from "../js/gameCore.js";

const recap = (over = {}) => ({
  year: 2026,
  first_date: "2026-07-14",
  games: 300,
  wins: 240,
  perfects: 12,
  expert_wins: 3,
  time_ms: 57 * 3600 * 1000,
  days: 90,
  longest_run: 21,
  by_month: [0, 0, 0, 0, 0, 0, 10, 20, 30, 10, 10, 10],
  modes: [{ mode: "alloutattack", games: 100, wins: 80, expert_games: 0, expert_wins: 0 }],
  targets: [{ name: "Aigis", n: 6 }],
  song: null,
  badges: 5,
  titles: 2,
  rank: { position: 4, total: 100 },
  ...over,
});
// Rend « clé|variables » : on vérifie ce qui est demandé, pas la traduction
const t = (key, vars) => (vars ? `${key}|${Object.values(vars).join(",")}` : key);
const pages = (over) => buildPages(recap(over), { pseudo: "Hamza", lang: "en", t });

describe("recapSeason", () => {
  it.each([
    ["2026-12-19", null],
    ["2026-12-20", 2026],
    ["2026-12-31", 2026],
    ["2027-01-01", 2026],
    ["2027-01-31", 2026],
    ["2027-02-01", null],
  ])("%s → %s", (day, year) => expect(recapSeason(day)).toBe(year));
});

describe("recapYear", () => {
  it("le lien du bot l'emporte sur la saison, une valeur fantaisiste non", () => {
    expect(recapYear("?recap=2026", null)).toBe(2026);
    expect(recapYear("?recap=abc", null)).toBeNull();
    expect(recapYear("", 2027)).toBe(2027);
  });
});

describe("buildPages", () => {
  it("un onglet par sujet, les modes joués dans l'ordre du site, la carte en dernier", () => {
    const modes = [
      { mode: "music", games: 4, wins: 1 },
      { mode: "classic", games: 2, wins: 2 },
    ];
    const list = pages({ modes });
    expect(list.map((p) => p.theme).slice(0, -1)).toEqual([
      "velvet",
      "p3",
      "p1",
      "p5x",
      "p4",
      "p2",
      "p5",
    ]);
    expect(list[2]).toMatchObject({ tab: "Classic", big: "2", meter: 1 });
    expect(list[3].meter).toBe(0.25);
    expect(list.at(-1)).toMatchObject({ final: true, big: "Hamza", theme: "p3" });
    expect(list.at(-1).stats).toHaveLength(6);
    for (const p of list) expect(p.icon && p.tab, p.theme).toBeTruthy();
  });

  it("le compteur finit exactement sur le chiffre affiché", () => {
    for (const p of pages()) if (p.count) expect(p.count.fmt(p.count.to)).toBe(p.big);
  });

  it("le temps est en heures, puis en minutes sous une heure", () => {
    expect(pages().at(-1).stats[3].value).toBe("57 h");
    expect(pages({ time_ms: 42 * 60000 }).at(-1).stats[3].value).toBe("42 min");
  });

  it("une petite année ne montre que ce qui existe", () => {
    const small = pages({
      wins: 0,
      perfects: 0,
      expert_wins: 0,
      time_ms: 0,
      targets: [],
      badges: 0,
      titles: 0,
      days: 1,
      longest_run: 1,
    });
    expect(small.map((p) => p.icon)).toEqual(["🦋", "📅", "💥", "✨"]);
    expect(small.at(-1).label).toBe("");
  });

  it("ne donne jamais un rang peu flatteur", () => {
    const board = (ranking, over) => pages({ ranking, ...over }).find((p) => p.icon === "🏆");
    const base = { position: 12, total: 300, best_week: null, podiums: 0 };
    expect(board(base)).toMatchObject({ big: "#12", label: "recap.ranking_label|300" });
    expect(board(base).note).toContain("rank_note");
    expect(board(base, { rank: { position: 90, total: 100 } }).note).toBe("");
    expect(board({ ...base, podiums: 2 }).note).toBe("recap.ranking_podiums_many|2");
    // Loin sur l'année, mais une belle semaine : c'est elle qu'on raconte
    expect(board({ ...base, position: 250, best_week: 4 })).toMatchObject({
      big: "#4",
      label: "recap.ranking_week",
    });
    expect(board({ ...base, position: 250, best_week: 40 })).toBeUndefined();
    expect(board(null)).toBeUndefined();
  });

  const style = (over = {}) => ({
    rare_badge: { id: "raphael", name: "Raphael", pct: 3.2 },
    rare_title: { name: "Shadows Converge", pct: 0.4 },
    title: { name: "Thou Art I", image: "profile/titles/velvet_room_thou_art_i.webp" },
    pinned: ["raphael", "inconnu", "first_dawn"],
    custom_pct: 71,
    ...over,
  });
  const icon = (list, i) => list.find((p) => p.icon === i);

  it("montre le badge le plus rare, avec la part de joueurs qui l'ont", () => {
    const rare = icon(pages({ style: style() }), "💎");
    expect(rare.emblem).toContain("Badge_");
    expect(rare.label).toBe("recap.rare_label|3");
    expect(rare.note).toBe("recap.rare_title|Shadows Converge,< 1");
    // La moitié des joueurs l'a : ce n'est pas une rareté
    const common = { id: "raphael", name: "Raphael", pct: 60 };
    expect(icon(pages({ style: style({ rare_badge: common }) }), "💎")).toBeUndefined();
    expect(icon(pages({ style: style({ rare_badge: null }) }), "💎")).toBeUndefined();
  });

  it("montre ce que le joueur porte, et ignore un badge disparu du catalogue", () => {
    const page = icon(pages({ style: style() }), "🎨");
    expect(page.big).toBe("71%");
    expect(page.worn.pins).toHaveLength(2);
    expect(page.worn.banner).toBe("../profile/titles/velvet_room_thou_art_i.webp");
    expect(page.count.fmt(page.count.to)).toBe(page.big);
    const bare = style({ title: null, pinned: [], custom_pct: 14 });
    expect(icon(pages({ style: bare }), "🎨").note).toBe("recap.style_low");
    expect(icon(pages({ style: style({ custom_pct: 0 }) }), "🎨")).toBeUndefined();
  });

  const social = (over = {}) => ({
    friends: 8,
    friends_made: 3,
    best_friend: { pseudo: "Aigis_fan", rank: 7, avatar: "img/avatar/Aigis.webp" },
    challenges_won: 14,
    challenges_sent: 9,
    challenge_mode: "music",
    ...over,
  });

  it("amitié : le lien le plus fort, ou le nombre d'amis, ou rien", () => {
    const page = (over) => icon(pages({ social: social(over) }), "🤝");
    expect(page()).toMatchObject({ big: "Aigis_fan", label: "recap.friends_bond|7" });
    expect(page().duo.bond).toBe(0.7);
    expect(page({ best_friend: null })).toMatchObject({ big: "8", duo: null });
    expect(page({ friends: 0, best_friend: null })).toBeUndefined();
  });

  it("défis : relevés d'abord, lancés sinon", () => {
    const page = (over) => icon(pages({ social: social(over) }), "⚔️");
    expect(page()).toMatchObject({ big: "14", note: "recap.challenges_note|Music" });
    const sent = page({ challenges_won: 0, challenge_mode: null });
    expect(sent.label).toContain("challenges_sent_many");
    expect(page({ challenges_won: 0, challenges_sent: 0 })).toBeUndefined();
  });

  it("expert : seulement ce qui a été gagné en Expert", () => {
    const modes = [
      { mode: "classic", games: 50, wins: 40, expert_games: 10, expert_wins: 2 },
      { mode: "music", games: 20, wins: 15, expert_games: 5, expert_wins: 4 },
    ];
    const page = icon(pages({ modes, expert_wins: 6 }), "⚡");
    expect(page).toMatchObject({ big: "6", meter: 0.4, note: "recap.expert_note|Music,2" });
    expect(icon(pages(), "⚡")).toBeUndefined();
  });

  it("chaque clé demandée existe en anglais", () => {
    const en = JSON.parse(readFileSync("lang/en.json", "utf8")).recap;
    const asked = new Set();
    const spy = (k) => (asked.add(k), k);
    for (const st of [style(), style({ title: null, custom_pct: 14 })])
      buildPages(recap({ style: st }), { pseudo: "x", lang: "en", t: spy });
    for (const n of [1, 5]) {
      buildPages(
        recap({
          song: { name: "x", n },
          days: n,
          wins: n,
          perfects: n,
          badges: n,
          titles: 0,
          targets: [{ name: "Aigis", n }],
          modes: MODES.map((m) => ({ mode: m.key, games: n, wins: n })),
        }),
        { pseudo: "x", lang: "en", t: spy }
      );
      for (const best_friend of [null, social().best_friend])
        for (const challenges_won of [0, n])
          buildPages(
            recap({
              expert_wins: n,
              modes: [{ mode: "classic", games: n, wins: n, expert_games: n, expert_wins: n }],
              social: social({
                best_friend,
                friends: n,
                friends_made: n,
                challenges_won,
                challenges_sent: n,
              }),
              ranking: { position: challenges_won ? 1 : 90, total: 100, best_week: 2, podiums: n },
            }),
            { pseudo: "x", lang: "en", t: spy }
          );
    }
    asked.delete("badges.raphael.name");
    for (const key of asked) expect(en, key).toHaveProperty(key.replace("recap.", ""));
  });
});

describe("styles", () => {
  it("chaque style sait se dessiner et s'animer", () => {
    expect(Object.keys(FX).sort()).toEqual(Object.keys(THEMES).sort());
    expect(Object.keys(MOTION).sort()).toEqual(Object.keys(THEMES).sort());
  });

  it("chaque mode du site a son style", () => {
    expect(Object.keys(MODE_STYLE)).toEqual(MODES.map((m) => m.key));
    for (const { theme } of Object.values(MODE_STYLE)) expect(THEMES).toHaveProperty(theme);
  });

  it("la vidéo la plus longue reste sous 46 secondes", () => {
    expect(timeline(18).total).toBeLessThan(46);
    expect(timeline(18).starts).toHaveLength(18);
  });

  it("l'opus du personnage donne le style, la Velvet Room sinon", () => {
    expect(themeForOpus("P3R")).toBe("p3");
    expect(themeForOpus("P5X")).toBe("p5x");
    expect(themeForOpus("PQ")).toBe("velvet");
    expect(favorites([]).theme).toBe("velvet");
  });
});
