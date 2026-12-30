/**
 * profile/year_recap/year_recap.js — la visionneuse de « Ton année » (profil).
 *
 * La carte d'entrée se montre du 20 décembre au 31 janvier (recapSeason()), ou toute
 * l'année avec `?recap=2026` — c'est le lien que donne le bot Discord. Les données
 * viennent du serveur, à l'ouverture seulement : rien n'est demandé tant que le joueur
 * n'a pas cliqué.
 *
 * Un onglet par sujet, chacun dans son jeu. Chaque page est un canvas animé : l'image
 * téléchargée est la page posée, la vidéo les enchaîne toutes (recap_video.js).
 */

import { openModal, closeModal } from "../../js/modal.js";
import { copyPngToClipboard } from "../share-card.js";
import { normalizeAvatarPath } from "../profile-format.js";
import { equippedFrame, frameSrc } from "../frames.js";
import { buildPages } from "./recap_data.js";
import { recapSeason } from "./recap_season.js";
import { drawPage, FONTS, H, W } from "./recap_draw.js";
import { STILL } from "./recap_motion.js";
import { recordRecap, videoType } from "./recap_video.js";
import { SITE_URL } from "../../js/share_result.js";

/**
 * Aucun réseau n'accepte d'image par lien : on la copie, puis on ouvre la publication
 * pré-remplie. Sur téléphone, c'est « Partager » qui envoie le fichier (Instagram, TikTok…).
 */
const SOCIALS = {
  X: (text) => `https://x.com/intent/post?text=${text}`,
  Bluesky: (text) => `https://bsky.app/intent/compose?text=${text}`,
  WhatsApp: (text) => `https://wa.me/?text=${text}`,
  Reddit: (text) => `https://www.reddit.com/submit?type=TEXT&title=${text}`,
};

const MODAL_ID = "yearRecapModal";
/** À l'écran et en vidéo : 720 × 1280 suffit et reste fluide. L'image sort en pleine taille. */
const LIVE_W = 720;
const LIVE_H = 1280;

const t = (key, vars) => window.i18n?.t?.(key, vars) ?? key;

/** Image prête à peindre, ou null : un portrait manquant ne doit pas casser la carte. */
function loadImage(src) {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Année demandée par l'URL (?recap=2026), sinon la saison en cours, sinon null. */
export function recapYear(search = window.location.search, season = recapSeason()) {
  const asked = new URLSearchParams(search).get("recap");
  return /^20\d{2}$/.test(asked || "") ? Number(asked) : season;
}

function buildModal() {
  const el = document.createElement("div");
  el.id = MODAL_ID;
  el.className = "modal hidden year-recap";
  el.innerHTML = `
    <div class="yr-stage">
      <button type="button" class="yr-close" data-yr="close">✕</button>
      <canvas class="yr-canvas" width="${LIVE_W}" height="${LIVE_H}" role="img"></canvas>
      <button type="button" class="yr-nav yr-nav--prev" data-yr="prev">‹</button>
      <button type="button" class="yr-nav yr-nav--next" data-yr="next">›</button>
    </div>
    <div class="yr-tools">
      <div class="yr-tabs" role="group"></div>
      <div class="yr-actions">
        <button type="button" class="share-btn yr-video" data-yr="video">🎬 <span></span></button>
        <button type="button" class="share-btn" data-yr="download">⬇ <span></span></button>
        <button type="button" class="share-btn" data-yr="copy">📋 <span></span></button>
        <button type="button" class="share-btn" data-yr="share" hidden>📤 <span></span></button>
      </div>
      <div class="yr-social" role="group"></div>
      <div class="yr-video-ready" hidden>
        <button type="button" class="share-btn yr-video" data-yr="videoShare">📤 <span></span></button>
        <button type="button" class="share-btn yr-video" data-yr="videoDownload">⬇ <span></span></button>
      </div>
      <div class="yr-recording" hidden>
        <progress max="1" value="0"></progress>
        <button type="button" class="share-btn" data-yr="cancel"></button>
      </div>
      <p class="yr-status" role="status"></p>
    </div>`;
  document.body.appendChild(el);
  return el;
}

function saveBlob(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
const shareable = (file) => !!navigator.canShare?.({ files: [file] });

/** Ouvre la visionneuse sur un bilan déjà chargé. */
export async function showYearRecap(recap, profile, onClose = () => {}) {
  document.getElementById(MODAL_ID)?.remove();
  const el = buildModal();
  const $ = (sel) => el.querySelector(sel);
  const canvas = $(".yr-canvas");
  const ctx = canvas.getContext("2d");
  const status = $(".yr-status");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pages = buildPages(recap, {
    pseudo: profile.pseudo || "—",
    lang: window.i18n?.getCurrentLang?.() || "en",
    t,
  });

  const LABELS = {
    download: "download",
    copy: "copy",
    share: "share",
    video: "video",
    videoShare: "video_share",
    videoDownload: "video_download",
  };
  for (const [name, key] of Object.entries(LABELS))
    $(`[data-yr="${name}"] span`).textContent = t(`recap.${key}`);
  $('[data-yr="cancel"]').textContent = t("recap.cancel");
  for (const name of ["close", "prev", "next"])
    $(`[data-yr="${name}"]`).setAttribute("aria-label", t(`recap.${name}`));
  $('[data-yr="video"]').hidden = !videoType();

  const tabs = $(".yr-tabs");
  tabs.setAttribute("aria-label", t("recap.tabs"));
  tabs.replaceChildren(
    ...pages.map((page, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `yr-tab yr-tab--${page.theme}`;
      b.textContent = `${page.icon} ${page.tab}`;
      b.addEventListener("click", () => show(i));
      return b;
    })
  );

  const social = $(".yr-social");
  social.setAttribute("aria-label", t("recap.social"));
  social.replaceChildren(
    ...Object.keys(SOCIALS).map((name) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "share-btn";
      b.dataset.yr = "social";
      b.dataset.network = name;
      b.textContent = name;
      return b;
    })
  );
  const caption = `${t("recap.social_text", {
    year: recap.year,
    wins: recap.wins,
    days: recap.days,
  })} #PersonaDLE ${SITE_URL}`;

  const look = pages.find((page) => page.worn)?.worn;
  const friendAvatar = pages.find((page) => page.duo)?.duo.avatar;
  const [avatar, face, frame, emblem, banner, friend, pins] = await Promise.all([
    loadImage(normalizeAvatarPath(profile.avatar)),
    loadImage(pages.at(-1).portrait),
    loadImage(frameSrc(equippedFrame(profile.badges))),
    loadImage(pages.find((page) => page.emblem)?.emblem),
    loadImage(look?.banner),
    // Une image d'un autre domaine empêcherait d'exporter le canvas
    loadImage(
      /^(https?:)?\/\//.test(friendAvatar || "") ? null : normalizeAvatarPath(friendAvatar)
    ).then((img) => img ?? loadImage(normalizeAvatarPath(null))),
    Promise.all((look?.pins ?? []).map(loadImage)),
    ...FONTS.map((f) => document.fonts?.load?.(f, "Aé0").catch(() => null)),
  ]);
  const images = {
    avatar,
    portrait: face,
    frame,
    emblem,
    banner,
    friend,
    pins: pins.filter(Boolean),
  };

  // ── Lecture ──
  let index = 0;
  let since = 0;
  let raf = 0;
  let recording = null;
  const previous = document.createElement("canvas");
  previous.width = LIVE_W;
  previous.height = LIVE_H;

  const tick = (now) => {
    drawPage(ctx, pages[index], images, (now - since) / 1000, previous);
    raf = requestAnimationFrame(tick);
  };
  const mark = (i) => {
    [...tabs.children].forEach((b, k) => b.setAttribute("aria-current", String(k === i)));
    const tab = tabs.children[i];
    tabs.scrollTo({ left: tab.offsetLeft - (tabs.clientWidth - tab.offsetWidth) / 2 });
  };
  function show(i) {
    if (recording) return;
    cancelAnimationFrame(raf);
    previous.getContext("2d").drawImage(canvas, 0, 0);
    index = i;
    const page = pages[index];
    canvas.dataset.theme = page.theme;
    canvas.setAttribute(
      "aria-label",
      [
        page.kicker,
        page.big,
        page.label,
        page.note,
        ...(page.worn?.names ?? []),
        ...(page.stats ?? []).map((s) => `${s.label} : ${s.value}`),
      ]
        .filter(Boolean)
        .join(". ")
    );
    mark(index);
    $('[data-yr="prev"]').disabled = index === 0;
    $('[data-yr="next"]').disabled = index === pages.length - 1;
    status.textContent = "";
    if (still) {
      drawPage(ctx, page, images);
      return;
    }
    since = performance.now();
    raf = requestAnimationFrame(tick);
  }
  const go = (step) => {
    const next = Math.min(pages.length - 1, Math.max(0, index + step));
    if (next !== index) show(next);
  };

  // ── Image : la page posée, en 1080 × 1920 ──
  const imageCanvas = () => {
    const cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    drawPage(cv.getContext("2d"), pages[index], images, STILL);
    return cv;
  };
  const imageFile = () =>
    new Promise((resolve) =>
      imageCanvas().toBlob(
        (blob) =>
          resolve(
            new File([blob], `PersonaDLE_${recap.year}_${index + 1}.png`, { type: "image/png" })
          ),
        "image/png"
      )
    );
  const share = async (file) => {
    try {
      await navigator.share({ files: [file], title: `PersonaDLE ${recap.year}`, text: caption });
    } catch {
      /* partage annulé par le joueur : rien à dire */
    }
  };

  // ── Vidéo ──
  let video = null;
  const setRecording = (on) => {
    el.classList.toggle("is-recording", on);
    $(".yr-recording").hidden = !on;
    $(".yr-actions").hidden = on;
    $(".yr-social").hidden = on;
    $(".yr-video-ready").hidden = on || !video;
    for (const b of el.querySelectorAll(".yr-tab, .yr-nav")) b.disabled = on;
  };
  const makeVideo = async () => {
    cancelAnimationFrame(raf);
    recording = new AbortController();
    const { signal } = recording;
    setRecording(true);
    try {
      let shown = -1;
      const blob = await recordRecap(pages, images, {
        canvas,
        signal,
        onProgress: (ratio, page) => {
          $("progress").value = ratio;
          if (page === shown) return;
          shown = page;
          mark(page);
          status.textContent = t("recap.video_progress", { percent: Math.round(ratio * 100) });
        },
      });
      const ext = blob.type.includes("mp4") ? "mp4" : "webm";
      video = new File([blob], `PersonaDLE_${recap.year}.${ext}`, { type: blob.type });
    } catch (e) {
      if (e.name !== "AbortError") console.warn("[Recap] vidéo", e?.message || e);
      recording = null;
      setRecording(false);
      // show() vide la ligne d'état : le message d'erreur vient donc après
      if (el.isConnected) show(index);
      if (!signal.aborted) status.textContent = t("recap.video_error");
      return;
    }
    recording = null;
    setRecording(false);
    $('[data-yr="videoShare"]').hidden = !shareable(video);
    show(pages.length - 1);
    status.textContent = t("recap.video_ready");
  };

  const onKey = (e) => {
    if (e.key === "ArrowRight") go(1);
    if (e.key === "ArrowLeft") go(-1);
  };
  const cleanup = () => {
    recording?.abort();
    cancelAnimationFrame(raf);
    document.removeEventListener("keydown", onKey);
    if (el.isConnected) onClose();
    el.remove();
  };
  const actions = {
    prev: () => go(-1),
    next: () => go(1),
    close: () => {
      closeModal(MODAL_ID);
      cleanup();
    },
    download: async () => {
      const file = await imageFile();
      saveBlob(file, file.name);
    },
    copy: async () => {
      const ok = await copyPngToClipboard(imageCanvas().toDataURL("image/png"));
      if (!ok) await actions.download();
      status.textContent = t(ok ? "recap.copied" : "recap.copy_failed");
    },
    social: async ({ network }) => {
      // Copier AVANT d'ouvrir : le presse-papiers refuse une page qui n'a plus le focus
      const ok = await copyPngToClipboard(imageCanvas().toDataURL("image/png"));
      window.open(SOCIALS[network](encodeURIComponent(caption)), "_blank", "noopener");
      if (!ok) await actions.download();
      status.textContent = t(ok ? "recap.social_paste" : "recap.copy_failed");
    },
    share: async () => share(await imageFile()),
    video: makeVideo,
    videoShare: () => share(video),
    videoDownload: () => saveBlob(video, video.name),
    cancel: () => recording?.abort(),
  };
  el.addEventListener("click", (e) => {
    const data = e.target.closest("[data-yr]")?.dataset;
    if (data) actions[data.yr](data);
    else if (e.target === el && !recording) actions.close();
  });
  // Balayage sur téléphone
  let startX = null;
  canvas.addEventListener("pointerdown", (e) => (startX = e.clientX));
  canvas.addEventListener("pointerup", (e) => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
  });
  document.addEventListener("keydown", onKey);
  $('[data-yr="share"]').hidden = !shareable(new File([""], "a.png", { type: "image/png" }));

  openModal(MODAL_ID, { onClose: cleanup });
  show(0);
}

/**
 * Montre la carte d'entrée si c'est la saison, et la câble.
 * @param {() => object} getProfile  le profil courant (profile-page.js le REMPLACE après
 *                                   un pull cloud : une référence serait périmée)
 * @param {() => void} [onBadge]     le bilan vient d'accorder son badge. Appelé à la
 *                                   fermeture : l'annonce ne doit pas couvrir le bilan.
 */
export function initYearRecap(getProfile, onBadge = () => {}) {
  const card = document.getElementById("yearRecapCard");
  const btn = document.getElementById("openYearRecap");
  const year = recapYear();
  if (!card || !btn || !year) return;

  const label = () => {
    document.getElementById("yearRecapTitle").textContent = t("recap.card_title", { year });
  };
  label();
  // Le compte peut imposer sa langue après coup (cloud-sync) sans émettre d'événement :
  // setLang() pose toujours <html lang>, c'est lui qu'on suit.
  new MutationObserver(label).observe(document.documentElement, { attributeFilter: ["lang"] });
  card.hidden = false;

  btn.addEventListener("click", async () => {
    btn.disabled = true;
    try {
      const { recap, badge_unlocked: isNew } = await window._personadleApi.user.yearRecap(year);
      if (!recap.games) {
        document.getElementById("yearRecapTitle").textContent = t("recap.empty", { year });
        return;
      }
      await showYearRecap(recap, getProfile(), isNew ? onBadge : undefined);
    } catch (e) {
      console.warn("[Recap]", e?.message || e);
      document.getElementById("yearRecapTitle").textContent = t("recap.error");
    } finally {
      btn.disabled = false;
    }
  });

  // Lien de l'invitation de l'accueil (js/recap_invite.js) : le bilan s'ouvre tout seul
  if (new URLSearchParams(window.location.search).get("open") === "1")
    Promise.resolve(window._authReady).then(() => window._currentUser && btn.click());
}
