/**
 * avatar_frames.test.js — profile/frames.js
 *
 * La liste des contours existe deux fois (navigateur et serveur) : un contour ajouté
 * d'un seul côté serait visible chez soi et invisible chez les amis, sans erreur.
 */

import { readFileSync, existsSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AVATAR_FRAMES,
  applyFrame,
  currentFrame,
  equippedFrame,
  renderFramePicker,
  saveFrame,
} from "../profile/frames.js";

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = `<div class="avatar-wrap"></div><div id="choices"></div>`;
});

describe("catalogue des contours", () => {
  it("le serveur connaît les mêmes contours, débloqués par les mêmes badges", () => {
    const php = readFileSync("api/lib/validation.php", "utf8");
    const list = /PERSONADLE_AVATAR_FRAMES = \[([^\]]+)\]/.exec(php)[1];
    const server = Object.fromEntries(
      [...list.matchAll(/'(\w+)'\s*=> (?:'(\w+)'|null)/g)].map(([, id, badge]) => [
        id,
        badge ?? null,
      ])
    );
    expect(server).toEqual(Object.fromEntries(AVATAR_FRAMES.map((f) => [f.id, f.badge])));
  });

  it("chaque badge cité existe au catalogue, chaque contour a un nom", () => {
    const sql = readFileSync("sql/bdd_mysql.sql", "utf8");
    const { frames } = JSON.parse(readFileSync("lang/en.json", "utf8"));
    for (const f of AVATAR_FRAMES) {
      if (f.badge) expect(sql, f.badge).toContain(`('${f.badge}',`);
      expect(frames).toHaveProperty(f.id);
    }
  });

  it("chaque contour a son image", () => {
    for (const f of AVATAR_FRAMES)
      expect(existsSync(`profile/frames/${f.file}`), f.file).toBe(true);
  });

  it("chaque contour bouge, sauf si le joueur préfère l'immobile", () => {
    for (const f of AVATAR_FRAMES)
      expect(readFileSync(`profile/frames/${f.file}`, "utf8"), f.file).toMatch(
        /prefers-reduced-motion:no-preference[^<]*@keyframes/
      );
  });
});

describe("choix du contour", () => {
  it("s'ajoute aux réglages sans effacer les autres", () => {
    localStorage.setItem("personaSettings", JSON.stringify({ sound_volume: 0.3 }));
    expect(saveFrame("jack_frost")).toEqual({ sound_volume: 0.3, avatar_frame: "jack_frost" });
    expect(currentFrame()).toBe("jack_frost");
  });

  it("un id inconnu revient à « none »", () => {
    expect(saveFrame("../../evil").avatar_frame).toBe("none");
  });

  it("se pose une seule fois, puis se retire", () => {
    const wrap = document.querySelector(".avatar-wrap");
    applyFrame(wrap, "shimenawa");
    applyFrame(wrap, "fireworks");
    expect(wrap.querySelectorAll(".avatar-frame")).toHaveLength(1);
    expect(wrap.querySelector(".avatar-frame").src).toContain("fireworks.svg");
    applyFrame(wrap, null);
    expect(wrap.querySelector(".avatar-frame")).toBeNull();
    expect(wrap.classList.contains("has-frame")).toBe(false);
  });

  it("un contour verrouillé n'est jamais porté, même écrit à la main dans les réglages", () => {
    saveFrame("santa_hat");
    expect(equippedFrame([])).toBe("none");
    expect(equippedFrame(["silent_night"])).toBe("santa_hat");
  });

  it("la rangée propose « aucun » en premier et dit lequel est actif", () => {
    saveFrame("holly_wreath");
    const onPick = vi.fn();
    const box = document.getElementById("choices");
    renderFramePicker(box, "a.png", [], onPick);
    expect(box.querySelectorAll("button")).toHaveLength(AVATAR_FRAMES.length + 1);
    expect(box.firstElementChild.dataset.frame).toBe("none");
    expect(box.querySelector('[aria-pressed="true"]').dataset.frame).toBe("holly_wreath");
    box.firstElementChild.click();
    expect(onPick).toHaveBeenCalledWith("none");
  });

  it("toucher un contour verrouillé dit comment l'obtenir, sans le poser", () => {
    const onPick = vi.fn();
    const box = document.getElementById("choices");
    renderFramePicker(box, "a.png", [], onPick);
    box.querySelector('[data-frame="blue_flame"]').click();
    expect(onPick).not.toHaveBeenCalled();
    expect(box.querySelector(".frame-lock-hint").textContent).toContain("raphael");
    renderFramePicker(box, "a.png", ["raphael"], onPick);
    box.querySelector('[data-frame="blue_flame"]').click();
    expect(onPick).toHaveBeenCalledWith("blue_flame");
  });
});
