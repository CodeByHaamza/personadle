/**
 * ambience.test.js — la neige et les pétales des thèmes de fêtes (js/ambience.js)
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { setAmbience } from "../js/ambience.js";
import { THEME_AMBIENCE, THEME_COLORS } from "../profile/theme.js";

beforeEach(() => {
  setAmbience(null);
  document.body.innerHTML = "";
  // jsdom n'a pas de canvas : un contexte qui accepte tout suffit, on ne juge pas le dessin
  HTMLCanvasElement.prototype.getContext = () =>
    new Proxy({}, { get: () => () => ({}), set: () => true });
  window.matchMedia = vi.fn(() => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  }));
});

describe("setAmbience", () => {
  it("pose un seul décor, invisible aux lecteurs d'écran, puis l'enlève", () => {
    setAmbience("snow");
    setAmbience("petals");
    const layers = document.querySelectorAll(".ambience-layer");
    expect(layers).toHaveLength(1);
    expect(layers[0].getAttribute("aria-hidden")).toBe("true");
    setAmbience(null);
    expect(document.querySelector(".ambience-layer")).toBeNull();
  });
});

describe("redimensionnement", () => {
  it("garde les flocons en place quand la barre d'adresse mobile se replie", () => {
    const random = vi.spyOn(Math, "random");
    window.innerWidth = 390;
    window.innerHeight = 800;
    setAmbience("snow");
    random.mockClear();
    window.dispatchEvent(new Event("resize"));
    expect(random).not.toHaveBeenCalled();
    random.mockRestore();
  });
});

describe("THEME_AMBIENCE", () => {
  it("ne vise que des thèmes qui existent", () => {
    for (const id of Object.keys(THEME_AMBIENCE)) expect(THEME_COLORS).toHaveProperty(id);
  });
});
