/**
 * js/full_moon.js — la fenêtre des soirées de pleine lune : Elizabeth donne sa requête, verse
 * l'XP à l'ami choisi, et montre le classement de la nuit.
 *
 * S'ouvre d'elle-même sur l'accueil une fois pour la requête, puis à chaque visite tant que la
 * récompense attend un ami (rien d'autre ne la rappelle le lendemain), et à la demande en cliquant sur Elizabeth (js/season.js). Tout est décidé par le
 * serveur : api/lib/full_moon.php.
 */

import { closeModal, openModal } from "./modal.js";
import { screenIsBusy } from "./recap_invite.js";
import { fullMoonNear, seasonToday } from "./season.js";
import { parisDateKey, prefersReducedMotion, shiftDateKey, siteRootPrefix } from "./gameCore.js";

const MODAL_ID = "fullMoon";
const SEEN_KEY = "fullMoonSeen";
/** Après la fenêtre du bilan annuel (1500 ms), qui passe devant. */
const FIRST_LOOK_MS = 2200;
const RETRY_MS = 1000;
const LETTER_MS = 22;

const t = (key, vars) => window.i18n?.t?.(`moon.${key}`, vars) ?? key;
const lang = () => document.documentElement.lang || "en";
const dayLabel = (key) =>
  new Date(`${key}T12:00:00Z`).toLocaleDateString(lang(), { day: "numeric", month: "long" });

function avatarUrl(data) {
  if (!data) return `${siteRootPrefix()}img/default_avatar.png`;
  if (/^(data:|https?:)/.test(data)) return data;
  return siteRootPrefix() + data.replace(/^(\.{1,2}\/)+/, "");
}

const isComplete = ({ me, request }) => !!me && me.count >= request.needed;

/** Ce que l'ouverture automatique a encore à dire à ce joueur, ou null. */
export function autoStage(state) {
  if (!state.me || state.me.claim || state.status === "upcoming") return null;
  if (isComplete(state)) return "done";
  return state.status === "active" ? "intro" : null;
}

/** Les répliques d'Elizabeth : clés de `moon.*`, dans l'ordre. `friends` : nombre d'amis. */
export function linesFor(state, { known = false, friends = 0 } = {}) {
  const { status, me, request } = state;
  if (status === "upcoming") return ["say_upcoming"];
  if (me?.claim) return ["say_claimed"];
  if (isComplete(state)) return [friends ? "say_done" : "say_alone"];
  if (status === "after") return ["say_after"];
  if (!me) return ["say_intro", `say_${request.key}`, "say_guest"];
  return known ? ["say_progress"] : ["say_intro", `say_${request.key}`, "say_reward"];
}

function ensureCss() {
  if (document.getElementById("fullMoonCss")) return Promise.resolve();
  return new Promise((resolve) => {
    const link = document.createElement("link");
    link.id = "fullMoonCss";
    link.rel = "stylesheet";
    link.href = `${siteRootPrefix()}css/full_moon.css`;
    link.onload = link.onerror = resolve;
    document.head.appendChild(link);
  });
}

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

const face = ({ avatar_data, avatar_border_color }) => {
  const img = el("img", "moon-face");
  img.alt = "";
  img.loading = "lazy";
  img.src = avatarUrl(avatar_data);
  img.style.borderColor = avatar_border_color || "#fff";
  img.onerror = () => {
    img.onerror = null;
    img.src = avatarUrl(null);
  };
  return img;
};

/**
 * Fait parler Elizabeth, une réplique à la fois. Un clic finit la phrase, le suivant passe à
 * l'autre. Les lecteurs d'écran reçoivent la phrase entière d'un coup.
 */
function speak(box, lines, onEnd) {
  const typed = box.querySelector(".moon-typed");
  const spoken = box.querySelector(".moon-spoken");
  const next = box.querySelector(".moon-next");
  let index = -1;
  let timer = 0;
  let shown = 0;
  const finish = () => {
    clearInterval(timer);
    timer = 0;
    typed.textContent = lines[index];
    box.classList.remove("is-talking");
    next.hidden = index === lines.length - 1;
    if (next.hidden) onEnd?.();
  };
  const advance = () => {
    if (timer) return finish();
    if (index >= lines.length - 1) return;
    index++;
    shown = 0;
    spoken.textContent = lines[index];
    if (prefersReducedMotion()) return finish();
    box.classList.add("is-talking");
    next.hidden = false;
    timer = setInterval(() => {
      typed.textContent = lines[index].slice(0, ++shown);
      if (shown >= lines[index].length) finish();
    }, LETTER_MS);
  };
  box.onclick = advance;
  advance();
  return () => clearInterval(timer);
}

function questSection(state) {
  const { me, request, status, xp } = state;
  const section = el("section", "moon-quest");
  section.append(el("h3", "", t("quest_title")), el("p", "moon-goal", t(`goal_${request.key}`)));
  if (me) {
    const bar = el("div", "moon-bar");
    bar.setAttribute("role", "img");
    bar.setAttribute("aria-label", `${me.count} / ${request.needed}`);
    for (let i = 0; i < request.needed; i++) bar.append(el("span", i < me.count ? "is-lit" : ""));
    section.append(bar);
  }
  section.append(el("p", "moon-reward", t("reward", { solo: xp.solo, mutual: xp.mutual })));
  if (!me && status === "active") section.append(el("p", "moon-note", t("guest_note")));
  return section;
}

/** Le choix de l'ami : une rangée d'avatars, puis un bouton qui le nomme. */
function claimSection(state, friends, onClaimed) {
  const section = el("section", "moon-claim");
  const list = el("div", "moon-friends");
  const give = el("button", "moon-give", t("choose"));
  const error = el("p", "moon-error");
  give.type = "button";
  give.disabled = true;
  error.setAttribute("role", "alert");
  let chosen = null;
  for (const friend of friends) {
    const chip = el("button", "moon-friend");
    chip.type = "button";
    chip.setAttribute("aria-pressed", "false");
    chip.append(face(friend), el("span", "", friend.pseudo));
    chip.addEventListener("click", () => {
      chosen = friend;
      list.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b === chip));
      give.disabled = false;
      give.textContent = t("give", { name: friend.pseudo, xp: state.xp.solo });
    });
    list.append(chip);
  }
  give.addEventListener("click", async () => {
    give.disabled = true;
    error.textContent = "";
    try {
      const res = await window._personadleApi.socialLink.interactByFriend(
        chosen.friend_id,
        "full_moon"
      );
      onClaimed(chosen, res);
    } catch (e) {
      console.warn("[Full moon]", e?.message || e);
      error.textContent = t(e?.status === 409 ? "error_done" : "error");
      give.disabled = e?.status === 409;
    }
  });
  section.append(el("h3", "", t("choose_title")), list, give, error);
  return section;
}

function rankingSection({ ranking, status, next }) {
  const section = el("section", "moon-ranking");
  section.append(el("h3", "", t("ranking_title")));
  if (!ranking.top.length) {
    section.append(el("p", "moon-note", t("ranking_empty")));
  } else {
    const list = el("ol", "moon-rows");
    const row = (r) => {
      const li = el("li", r.user_id === ranking.me?.user_id ? "is-me" : "");
      const score = el("span", "moon-score");
      score.append(
        el("strong", "", `${r.wins}/12`),
        r.attempts === 1 ? t("one_try") : t("tries", { n: r.attempts })
      );
      li.append(el("b", "moon-place", r.rank), face(r), el("span", "moon-name", r.pseudo), score);
      return li;
    };
    list.append(...ranking.top.map(row));
    if (ranking.me && ranking.me.rank > ranking.top.length) {
      const mine = row(ranking.me);
      mine.classList.add("is-apart");
      list.append(mine);
    }
    section.append(list);
  }
  section.append(
    el("p", "moon-note", t(status === "after" ? "ranking_closed" : "ranking_rule")),
    el("p", "moon-note", t("next", { date: dayLabel(next) }))
  );
  return section;
}

/** Les cartes d'Elizabeth s'envolent autour du montant gagné. */
function celebrate(root, xp) {
  const burst = el("div", "moon-burst");
  burst.setAttribute("aria-hidden", "true");
  burst.append(el("strong", "", `+${xp} XP`));
  for (let i = 0; i < 12; i++) {
    const card = el("span");
    card.style.setProperty("--a", `${i * 30}deg`);
    burst.append(card);
  }
  root.append(burst);
  setTimeout(() => burst.remove(), 2600);
}

/** Construit et ouvre la fenêtre. */
export function showFullMoon(state, friends = [], { known = false } = {}) {
  document.getElementById(MODAL_ID)?.remove();
  const root = el("div", "moon hidden");
  root.id = MODAL_ID;
  root.tabIndex = -1;
  root.setAttribute("aria-label", t("title"));
  root.innerHTML = `
    <div class="moon-sky" aria-hidden="true"><i class="moon-disc"></i></div>
    <div class="moon-stage">
      <img class="moon-elizabeth" alt="" src="${siteRootPrefix()}allOutAttackMode/database/img/Elizabeth_Battle.webp">
      <div class="moon-panel">
        <button type="button" class="moon-say">
          <span class="moon-who">Elizabeth</span>
          <span class="moon-spoken" aria-live="polite"></span>
          <span class="moon-typed" aria-hidden="true"></span>
          <span class="moon-next" aria-hidden="true">▼</span>
        </button>
        <div class="moon-details"></div>
      </div>
    </div>
    <button type="button" class="moon-close">✕</button>`;
  const say = root.querySelector(".moon-say");
  const details = root.querySelector(".moon-details");
  root.querySelector(".moon-close").setAttribute("aria-label", t("close"));

  let hush = () => {};
  const talk = (keys, vars, onEnd) => {
    hush();
    hush = speak(
      say,
      keys.map((key) => t(key, vars)),
      onEnd
    );
  };

  const vars = {
    date: dayLabel(state.date),
    name: state.me?.claim?.pseudo,
    xp: state.me?.claim?.xp,
  };
  const claimable = isComplete(state) && !state.me.claim && friends.length > 0;
  const fill = () => {
    if (state.status !== "upcoming") details.append(questSection(state));
    if (claimable) {
      const claim = claimSection(state, friends, (friend, res) => {
        claim.remove();
        celebrate(root, res.xp_gained);
        const given = { name: friend.pseudo, xp: res.xp_gained, rank: res.new_rank };
        talk([res.ranked_up ? "say_ranked" : "say_claimed"], given);
      });
      details.append(claim);
    }
    if (state.status !== "upcoming") details.append(rankingSection(state));
  };
  // Ni la requête ni le classement avant qu'elle ait fini de parler
  talk(linesFor(state, { known, friends: friends.length }), vars, () => {
    if (!details.childElementCount) fill();
  });

  const remove = () => {
    hush();
    root.remove();
  };
  root.querySelector(".moon-close").addEventListener("click", () => {
    closeModal(MODAL_ID);
    remove();
  });
  document.body.appendChild(root);
  openModal(MODAL_ID, { onClose: remove });
  root.focus({ preventScroll: true });
}

function seen() {
  try {
    return localStorage.getItem(SEEN_KEY) || "";
  } catch {
    return null; // rien à retenir : mieux vaut se taire que revenir à chaque visite
  }
}

/** Les amis à qui donner la récompense ; aucune requête quand il n'y a rien à donner. */
const friendsToReward = async (state) =>
  autoStage(state) === "done" ? ((await window._personadleApi.friends.list()).friends ?? []) : [];

/** Sans ami, la récompense attend : « alone » ne s'ouvre qu'une fois, jusqu'au premier ami. */
const stageFor = (state, friends) => {
  const stage = autoStage(state);
  return stage === "done" && !friends.length ? "alone" : stage;
};

/** La feuille de style doit déjà être là (ensureCss). */
function show(state, friends) {
  const known = (seen() ?? "").startsWith(state.date);
  const stage = stageFor(state, friends);
  if (stage) {
    try {
      localStorage.setItem(SEEN_KEY, `${state.date}:${stage}`);
    } catch {
      // stockage refusé : la fenêtre s'ouvre quand même, à la demande
    }
  }
  showFullMoon(state, friends, { known });
}

/** Le joueur l'a ouverte lui-même : elle ne revient plus toute seule sur cette page. */
let openedByHand = false;

/** À la demande : clic sur Elizabeth. */
export async function openFullMoon() {
  openedByHand = true;
  try {
    const state = await window._personadleApi.user.fullMoon();
    const friends = await friendsToReward(state);
    await ensureCss();
    show(state, friends);
  } catch (e) {
    console.warn("[Full moon]", e?.message || e);
  }
}

/** Les amis à proposer si la fenêtre a du nouveau à dire, null s'il faut se taire. */
async function friendsIfNews(state) {
  const last = seen();
  if (!autoStage(state) || last === null) return null;
  const friends = await friendsToReward(state);
  const stage = stageFor(state, friends);
  return stage !== "done" && last === `${state.date}:${stage}` ? null : friends;
}

/** À appeler sur l'accueil une fois le joueur connu. */
export async function initFullMoon() {
  const today = parisDateKey();
  // La date, et pas le décor : un 7 juillet de pleine lune garde celui de Tanabata
  const tonight = [today, shiftDateKey(today, -1)].includes(fullMoonNear(today));
  if (!tonight && seasonToday()?.id !== "full_moon") return;
  try {
    const brief = await window._personadleApi.user.fullMoon({ brief: true });
    if (!(await friendsIfNews(brief))) return;
    await new Promise((r) => setTimeout(r, FIRST_LOOK_MS));
    // Avant la boucle : rien ne doit pouvoir s'ouvrir entre « l'écran est libre » et la fenêtre
    await ensureCss();
    // Le classement et ses avatars ne sont chargés que pour une fenêtre qui s'ouvre
    const state = await window._personadleApi.user.fullMoon();
    // Revérifié : une partie finie ailleurs a pu changer l'étape entre-temps
    const friends = await friendsIfNews(state);
    if (!friends) return;
    while (screenIsBusy()) await new Promise((r) => setTimeout(r, RETRY_MS));
    if (openedByHand) return;
    show(state, friends);
  } catch (e) {
    console.warn("[Full moon]", e?.message || e);
  }
}
