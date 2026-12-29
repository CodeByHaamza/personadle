/**
 * js/ambience.js — l'animation de fond : thèmes de fêtes du profil et décor de saison.
 *
 * Un seul canvas, DERRIÈRE le contenu et insensible au clic. Sobre par construction :
 *   - prefers-reduced-motion : une image fixe, aucune boucle ;
 *   - onglet caché : la boucle s'arrête ;
 *   - peu de particules, densité liée à la surface de l'écran, plafonnée.
 *
 * Le thème choisi par le joueur passe avant la saison : setAmbience() d'abord,
 * setSeasonAmbience() seulement s'il n'y en a pas.
 */

import { prefersReducedMotion } from "./gameCore.js";

const rnd = (min, max) => min + Math.random() * (max - min);
const pick = (...list) => list[Math.floor(Math.random() * list.length)];
/** Path2D construit au premier dessin : il n'existe pas partout où ce module est importé. */
const shape = (d) => {
  let path;
  return () => (path ??= new Path2D(d));
};
const HEART = shape("M0 9 C-14 -1 -9 -12 0 -5 C9 -12 14 -1 0 9Z");
const BAT = shape(
  "M0 -4 L3 -9 L5 -4 Q14 -12 27 -7 Q21 -3 21 4 Q15 0 12 6 Q7 2 0 11 Q-7 2 -12 6 Q-15 0 -21 4 Q-21 -3 -27 -7 Q-14 -12 -5 -4 L-3 -9Z"
);
const EGG = shape("M0 -13 C8 -13 11 0 11 4 A11 10 0 0 1 -11 4 C-11 0 -8 -13 0 -13Z");
const ZIGZAG = shape("M-10 2 L-6 -2 L-2 2 L2 -2 L6 2 L10 -2");
const PETAL = shape("M0 -9 C8 -5 7 6 1 9 L0 7 L-1 9 C-7 6 -8 -5 0 -9Z");
const STAR = shape("M0 -10 L2 -2 L10 0 L2 2 L0 10 L-2 2 L-10 0 L-2 -2Z");
const LANTERN = shape("M-9 -11 H9 L12 -4 L9 12 H-9 L-12 -4Z");

const heart = (fill, stroke) => ({
  tint:
    fill === "#fff"
      ? ["rgba(70,130,200,.34)", "rgba(190,225,255,.2)"]
      : ["rgba(150,10,70,.42)", "rgba(255,120,170,.28)"],
  density: 26000,
  make: () => ({ k: rnd(0.7, 1.9), vy: rnd(-46, -18), sway: rnd(10, 34), tilt: 0.25, fill }),
  draw(ctx, p) {
    ctx.scale(p.k, p.k);
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = p.fill;
    ctx.strokeStyle = stroke;
    ctx.fill(HEART());
    ctx.stroke(HEART());
  },
});

/**
 * `sky` : ciel opaque, quand un thème de profil choisit cette animation.
 * `tint` : voile posé sur le fond habituel du site, quand c'est le décor de saison.
 * `disc` (facultatif) : un astre fixe, peint par-dessus.
 * `make` rend une particule : vx, vy (px/s, négatif = monte), sway (balancement),
 * spin (rotation continue, rad/s) ou tilt (bercement, rad). `move` (facultatif) la replace.
 */
const KINDS = {
  snow: {
    sky: ["rgba(6,16,48,.92)", "rgba(28,68,132,.82)", "rgba(168,205,240,.75)"],
    tint: ["rgba(6,20,64,.62)", "rgba(60,120,200,.3)"],
    density: 7000,
    make: () => ({ r: rnd(1.2, 4.8), vy: rnd(18, 56), sway: rnd(10, 32) }),
    draw(ctx, p) {
      ctx.globalAlpha = 0.45 + p.r / 8;
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(0, 0, p.r, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  petals: {
    sky: ["rgba(58,36,112,.9)", "rgba(196,64,111,.8)", "rgba(255,190,110,.78)"],
    density: 16000,
    make: () => ({
      r: rnd(4, 9),
      vy: rnd(16, 42),
      sway: rnd(24, 60),
      spin: rnd(0.4, 1.8),
      color: pick("#ffd76a", "#ffb7c9", "#fff1d0"),
    }),
    draw(ctx, p) {
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  fireworks: {
    tint: ["rgba(14,8,54,.72)", "rgba(120,40,110,.4)"],
    density: 90000,
    make: () => ({ vy: 0, sway: 0, color: pick("#ffd23f", "#ff5a7a", "#6fd0ff", "#fff1c0") }),
    // Chaque tir part d'un autre endroit, dans les deux tiers hauts de l'écran
    move(p, t, w, h) {
      const shot = Math.floor(t / 4);
      if (p.shot === shot) return;
      p.shot = shot;
      p.x = Math.random() * w;
      p.y = rnd(0.08, 0.66) * h;
    },
    draw(ctx, p, t) {
      // Quatre secondes : une fusée monte, éclate, retombe
      const u = (t % 4) / 4;
      ctx.strokeStyle = ctx.fillStyle = p.color;
      ctx.lineWidth = 3;
      if (u < 0.25) {
        ctx.globalAlpha = u * 3;
        ctx.fillRect(-1.5, (0.25 - u) * 520, 3, 16);
        return;
      }
      const v = (u - 0.25) / 0.75;
      const far = 95 * (1 - (1 - v) ** 3);
      ctx.globalAlpha = 1 - v ** 3;
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const r = far * (i % 2 ? 0.62 : 1);
        const fall = v * v * 34;
        ctx.moveTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8 + fall * 0.7);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r + fall);
      }
      ctx.stroke();
    },
  },
  lanterns: {
    tint: ["rgba(60,4,20,.68)", "rgba(210,70,20,.36)"],
    density: 42000,
    make: () => ({ k: rnd(0.7, 1.7), vy: rnd(-30, -12), sway: rnd(8, 26), tilt: 0.12 }),
    draw(ctx, p, t) {
      ctx.scale(p.k, p.k);
      ctx.fillStyle = "#ffb02e";
      ctx.globalAlpha = 0.16 + 0.06 * Math.sin(t * 3);
      ctx.beginPath();
      ctx.arc(0, 0, 25, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = "#ff6a2a";
      ctx.fill(LANTERN());
      ctx.fillStyle = "#ffe08a";
      ctx.fillRect(-6, 4, 12, 7);
    },
  },
  hearts: heart("#ff3d7c", "#fff"),
  white_hearts: heart("#fff", "#4a86cc"),
  eggs: {
    tint: ["rgba(110,190,150,.42)", "rgba(255,225,130,.26)"],
    density: 34000,
    make: () => ({
      k: rnd(0.7, 1.5),
      vy: rnd(16, 38),
      sway: rnd(10, 30),
      tilt: 0.5,
      color: pick("#ff9ac4", "#7cc8ff", "#ffe066", "#b79bff"),
    }),
    draw(ctx, p) {
      ctx.scale(p.k, p.k);
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = p.color;
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.fill(EGG());
      ctx.stroke(ZIGZAG());
    },
  },
  sakura: {
    tint: ["rgba(90,170,225,.38)", "rgba(255,170,200,.3)"],
    density: 15000,
    make: () => ({
      k: rnd(0.6, 1.3),
      vx: rnd(8, 26),
      vy: rnd(20, 48),
      sway: rnd(16, 44),
      spin: rnd(0.3, 1.5),
      color: pick("#ffc4d8", "#ffe1ec", "#ff9dbf"),
    }),
    draw(ctx, p) {
      ctx.scale(p.k, p.k);
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = p.color;
      ctx.fill(PETAL());
    },
  },
  stars: {
    tint: ["rgba(6,8,52,.78)", "rgba(70,60,170,.46)"],
    density: 11000,
    // Une sur vingt est une étoile filante
    make: () =>
      Math.random() < 0.05
        ? { comet: true, vx: 420, vy: 190, sway: 0 }
        : { k: rnd(0.25, 0.95), vy: 0, sway: 0, color: pick("#fff", "#ffe9a8", "#bcd0ff") },
    draw(ctx, p, t) {
      if (p.comet) {
        // Visible une seconde et demie sur neuf
        if (t % 9 > 1.5) return;
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = "#fff6c9";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-84, -38);
        ctx.stroke();
        return;
      }
      ctx.scale(p.k, p.k);
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t * 1.8);
      ctx.fillStyle = p.color;
      ctx.fill(STAR());
    },
  },
  // La Dark Hour : ciel vert et lune énorme, des poussières qui montent
  moon: {
    disc: "radial-gradient(circle at 84% 24%, #fffbe0 0, #f6e58c 74px, #cfd873 118px, rgba(180,220,110,.34) 122px, rgba(120,210,130,.12) 230px, transparent 340px)",
    tint: ["rgba(2,26,30,.86)", "rgba(8,74,62,.62)"],
    density: 15000,
    make: () => ({ r: rnd(0.8, 2.6), vy: rnd(-22, -7), sway: rnd(8, 26) }),
    draw(ctx, p, t) {
      ctx.globalAlpha = 0.35 + 0.3 * Math.sin(t * 1.6);
      ctx.fillStyle = "#e9ffb8";
      ctx.beginPath();
      ctx.arc(0, 0, p.r, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  bats: {
    tint: ["rgba(74,18,120,.66)", "rgba(255,122,20,.62)"],
    density: 30000,
    make: () => {
      const k = rnd(0.7, 2);
      return { k, vx: pick(-1, 1) * rnd(30, 52) * k, vy: 0, sway: 0, bob: rnd(10, 34) };
    },
    draw(ctx, p, t) {
      ctx.translate(0, Math.sin(t * 1.3) * p.bob);
      ctx.scale(p.k * (0.72 + 0.28 * Math.sin(t * 11)), p.k);
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = "#12061f";
      ctx.strokeStyle = "rgba(255,170,80,.8)";
      ctx.fill(BAT());
      ctx.stroke(BAT());
    },
  },
};

/** Au-delà du bord avant de rentrer par l'autre : la plus grande particule y tient. */
const EDGE = 50;

let _stop = null;
let _theme = null;
let _season = null;

/** L'animation du thème de profil affiché, ou rien si le thème n'en a pas. */
export function setAmbience(kind) {
  _theme = KINDS[kind]?.sky ? kind : null;
  _render();
}

/** L'animation du décor de saison, posée sur le fond habituel du site. */
export function setSeasonAmbience(kind) {
  _season = KINDS[kind]?.tint ? kind : null;
  _render();
}

function _render() {
  const kind = _theme ?? _season;
  const key = kind && `${kind}:${_theme ? "sky" : "tint"}`;
  document.body.classList.toggle("has-ambience", !!kind);
  if ((_stop?.key ?? null) === key) return;
  _stop?.();
  _stop = null;
  if (!kind) return;
  const def = KINDS[kind];

  const canvas = document.createElement("canvas");
  canvas.className = "ambience-layer";
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    canvas.remove();
    return;
  }

  let w = 0;
  let h = 0;
  let parts = [];
  let raf = 0;
  let last = 0;
  const still = prefersReducedMotion();

  const paint = (now) => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, w, h);
    for (const p of parts) {
      p.y += p.vy * dt;
      p.x += (p.vx ?? 0) * dt;
      if (p.y > h + EDGE || p.y < -EDGE) {
        p.y = p.vy > 0 ? -EDGE : h + EDGE;
        p.x = Math.random() * w;
      }
      if (p.x > w + EDGE || p.x < -EDGE) {
        p.x = p.vx > 0 ? -EDGE : w + EDGE;
        p.y = Math.random() * h;
      }
      const t = now / 1000 + p.phase;
      def.move?.(p, t, w, h);
      ctx.save();
      ctx.translate(p.x + Math.sin(t * 0.7) * p.sway, p.y);
      ctx.rotate(p.tilt ? Math.sin(t * 1.4) * p.tilt : t * (p.spin ?? 0));
      def.draw(ctx, p, t);
      ctx.restore();
    }
    raf = still || document.hidden ? 0 : requestAnimationFrame(paint);
  };
  const resize = () => {
    w = canvas.width = window.innerWidth;
    h = canvas.height = window.innerHeight;
    const layers = [def.disc, `linear-gradient(${(_theme ? def.sky : def.tint).join(",")})`];
    canvas.style.background = layers.filter(Boolean).join(",");
    // On garde les particules en place : sur mobile, la barre d'adresse qui se replie
    // déclenche un resize, et tout retirer ferait sauter la neige à chaque défilement.
    const n = Math.min(160, Math.round((w * h) / def.density));
    parts = parts.filter((p) => p.x <= w + EDGE).slice(0, n);
    while (parts.length < n)
      parts.push({
        ...def.make(),
        x: Math.random() * w,
        y: Math.random() * h,
        phase: Math.random() * 100,
      });
    if (!raf) paint(performance.now());
  };
  const wake = () => {
    if (document.hidden || raf || still) return;
    last = 0;
    raf = requestAnimationFrame(paint);
  };
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", wake);
  resize();

  _stop = () => {
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    document.removeEventListener("visibilitychange", wake);
    canvas.remove();
  };
  _stop.key = key;
}
