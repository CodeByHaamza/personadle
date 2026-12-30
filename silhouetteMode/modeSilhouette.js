// === IMPORTS ===
import { silhouetteCharacters as originalCharacters } from "./database/silhouetteCharacters.js";
import { portraitsMapSilhouette as portraitsMap } from "./database/portraitsMapSilhouette.js";
import { personas } from "./database/persona.js";
import { updateProfileStats } from "../profile/profileStats.js";

// Shared game utilities
import {
  showConfettiExplosion,
  revealNextLink,
  setupRulesModal,
  setupDailyReset,
  checkResetOnLoad,
  showWrongMini,
  buildGameSession,
  savePendingSession,
  getDailyTargetWithin,
  showChallengeButton,
  initChallengeButton,
  showCommunityStats,
  applyDarkModeOverrides,
  resolveChallengeTarget,
  isChallengePlay,
  setGiveUpEnabled,
  startGame,
  isGameLogged,
  parisDateKey,
  markGameLogged,
  expertContext,
  setupExpertToggle,
} from "../js/gameCore.js";

// Collapsible opus filter panel (shared across all modes)
import { initFilterMenu } from "../js/filterMenu.js";
import { createMidGameGuard } from "../js/filter_guard.js";
import { checkChallengeCompletion } from "../js/challenge-result.js";
import { trackUniqueDay } from "../profile/badges/badgesManager.js";
import { checkUnlocksAfterGame } from "../js/unlock-notify.js";
import { closeAllAutocompleteLists } from "../js/autocomplete.js";
import { blackenToDataURL } from "../js/silhouette_mask.js";

// ─────────────────────────────────────────────────────────────────────────────
// CONSTANTS & STATE
// ─────────────────────────────────────────────────────────────────────────────

const modeName = "silhouette";

// ─────────────────────────────────────────────────────────────────────────────
// MODE EXPERT — la silhouette n'apparaît qu'en flash
// ─────────────────────────────────────────────────────────────────────────────
//
// Même page que le mode normal, distinguée par `?expert=1`. L'image reste
// invisible en permanence : le joueur déclenche lui-même un flash (bouton), ce
// qui lui laisse le temps de se préparer à regarder — un flash automatique au
// moment du guess se serait joué pendant qu'il tape.
//
// Économie des flashs : 1 crédit au départ (sinon la première tentative est à
// l'aveugle totale), +1 par erreur. La durée grandit avec le nombre d'essais,
// c'est elle qui rend la partie jouable au fil des erreurs.
//
// Le dézoom progressif du mode normal n'a aucun sens ici (l'image n'est jamais
// affichée durablement) : le zoom est figé à 1, silhouette entière.
const EXPERT = expertContext({
  prefix: "silhouetteExpert",
  statsKey: modeName,
  hashMode: "Silhouette",
});

const FLASH_BASE_MS = 120;
const FLASH_STEP_MS = 60;
/** Durée d'un flash après `attempts` essais : 120, 180, 240… ms. */
const flashDurationMs = (attempts) => FLASH_BASE_MS + FLASH_STEP_MS * attempts;

// Portée de l'enregistrement : une PARTIE, plus une journée (cf. startGame/
// isGameLogged, js/gameCore.js). 50 parties dans la soirée comptent 50 fois ;
// seule la streak reste journalière, et elle se calcule ailleurs.
const STATS_SCOPE = EXPERT.statsKey;
// Pas de copie en variable : `isGameLogged()` est lu à chaque usage. Un cache
// capturé au chargement du module ne voyait pas le réarmement fait plus tard par
// checkResetOnLoad() (nouveau jour), et bloquait l'enregistrement de la journée.
let sessionStartTime = Date.now();

/** All specific opus codes available in Silhouette mode. */
const ALL_OPUS = [
  "P1",
  "P2IS",
  "P2EP",
  "P3",
  "P3FES",
  "P3P",
  "P3R",
  "P4",
  "P4G",
  "P4AU",
  "P4D",
  "P5",
  "P5R",
  "P5S",
  "P5T",
  "P5X",
  "PQ",
  "PQ2",
  "PTS",
];

let activeFilters = [...ALL_OPUS];

let filteredCharacters = [];
let target = null;
let attempts = 0;
const maxAttempts = 5; // Give Up unlocks after this many wrong guesses
const INITIAL_ZOOM = EXPERT.isExpert ? 1 : 1.8;
let currentZoom = INITIAL_ZOOM; // Initial zoom level (decreases on each wrong guess)
const maxZoomOut = 1;
let gameOver = false;

/** Cibles possibles d'un défi : pool filtré de la page, cible du jour exclue. Calculé au clic. */
const challengePool = () =>
  filteredCharacters.filter((c) => c.nom !== target?.nom).map((c) => c.nom);
let currentPickToken = 0; // Anti-race-condition token for image preloading
// URL de l'image NON noircie, révélée seulement en fin de partie. Tant qu'elle
// n'est pas posée sur l'élément, l'originale n'existe nulle part dans le DOM.
let revealSrc = null;

// ─────────────────────────────────────────────────────────────────────────────
// DOM ELEMENT REFERENCES (safe to resolve at module scope since module loads
// after the HTML parser, but <script type="module"> defers automatically)
// ─────────────────────────────────────────────────────────────────────────────

const textbar = document.getElementById("textbar");
const silhouetteImg = document.getElementById("silhouetteImage");
// Anti-triche : le drag natif du navigateur ignore le filtre CSS (brightness(0))
// et peut être déposé hors de .silhouette-box (overflow: hidden), révélant le
// personnage à deviner. draggable="false" (HTML) + user-drag: none (CSS) suffisent
// dans la plupart des navigateurs ; ce preventDefault() couvre les cas restants.
silhouetteImg?.addEventListener("dragstart", (e) => e.preventDefault());
const guessBtn = document.getElementById("guessButton");
const resetBtn = document.getElementById("resetButton");
const giveUpBtn = document.getElementById("giveUpButton");
const giveUpCounter = document.getElementById("giveUpCounter");
const wrongList = document.getElementById("wrongGuessList");
const silhouetteBox = document.querySelector(".silhouette-box");
const flashBtn = document.getElementById("flashButton");
const flashCounter = document.getElementById("flashCounter");

// Initially hidden while the first image loads
silhouetteImg.style.visibility = "hidden";
silhouetteImg.style.transform = `scale(${currentZoom})`;
silhouetteImg.style.transition = "none";

// ─────────────────────────────────────────────────────────────────────────────
// FILTER / CHARACTER POOL
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns the subset of characters matching the active opus filters.
 * @returns {Object[]}
 */
function getFilteredCharacters() {
  return originalCharacters.filter((c) => {
    const op = Array.isArray(c.opus) ? c.opus : [c.opus];
    return op.some((o) => activeFilters.includes(o));
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// SILHOUETTE IMAGE HELPERS
// ─────────────────────────────────────────────────────────────────────────────

/** Applies CSS scale transform to the silhouette image. */
function applyZoom(zoomFactor) {
  silhouetteImg.style.transform = `scale(${zoomFactor})`;
}

/**
 * Affiche/masque le voile de chargement de la boîte silhouette.
 *
 * `visibility: hidden` cachait déjà l'image pendant son décodage, mais laissait
 * une boîte vide : au premier chargement (cache froid) le joueur voyait un cadre
 * gris, puis la silhouette apparaître d'un coup. Le voile occupe ce temps mort.
 */
function setLoading(loading) {
  silhouetteBox?.classList.toggle("is-loading", loading);
}

// ─────────────────────────────────────────────────────────────────────────────
// FLASH (Mode Expert)
// ─────────────────────────────────────────────────────────────────────────────

let flashCredits = 0;
let flashTimer = null;

/**
 * Masque ou révèle l'image en Expert. `opacity` et non `visibility` : celle-ci
 * sert déjà au chargement (pickCharacter), les deux se marcheraient dessus.
 */
function setFlashVisible(visible) {
  silhouetteImg.style.opacity = visible ? "1" : "0";
}

/**
 * Personnages dont le premier flash est déjà parti aujourd'hui. Changer de filtre avant
 * le premier essai peut ramener la cible du jour : elle revient sans flash gratuit.
 */
const FLASHED_KEY = `flashed_${STATS_SCOPE}`;

function flashedToday() {
  try {
    const seen = JSON.parse(localStorage.getItem(FLASHED_KEY));
    return seen?.day === parisDateKey() ? seen.names : [];
  } catch {
    return [];
  }
}

function saveFlashCredits() {
  localStorage.setItem(EXPERT.key("silhouetteFlashes"), String(flashCredits));
}

function updateFlashButton() {
  if (!flashBtn) return;
  if (flashCounter) flashCounter.textContent = `(${flashCredits})`;
  const usable = flashCredits > 0 && !gameOver;
  flashBtn.setAttribute("aria-disabled", usable ? "false" : "true");
  flashBtn.classList.toggle("disabled", !usable);
}

/** Un flash : la silhouette apparaît pendant flashDurationMs(attempts), puis disparaît. */
function triggerFlash() {
  if (!EXPERT.isExpert || gameOver || flashCredits <= 0) return;
  flashCredits--;
  saveFlashCredits();
  localStorage.setItem(
    FLASHED_KEY,
    JSON.stringify({ day: parisDateKey(), names: [...flashedToday(), target.nom] })
  );
  updateFlashButton();

  clearTimeout(flashTimer);
  setFlashVisible(true);
  flashTimer = setTimeout(() => {
    if (!gameOver) setFlashVisible(false);
  }, flashDurationMs(attempts));
}

/**
 * Picks a random character (avoiding the last 5) and loads their silhouette.
 * Uses a token to cancel in-flight loads if pickCharacter() is called again.
 */
function pickCharacter(random = false) {
  filteredCharacters = getFilteredCharacters();
  if (filteredCharacters.length === 0) {
    console.error("❌ No characters available after filtering.");
    return;
  }

  // Défi à cible dédiée (2026-07-17) : elle prime sur le tirage du jour ET sur
  // le random du Replay tant que le défi est actif.
  // Défi à cible dédiée : résolue contre le pool RÉELLEMENT jouable de cette page
  // (dimension comprise). resolveChallengeTarget() et non un `find()` nu : quand
  // la cible restait introuvable, le mode retombait EN SILENCE sur la cible du
  // jour alors qu'isChallengePlay() restait vrai — partie qui ne comptait ni
  // comme défi (mauvaise cible) ni comme partie quotidienne (jamais enregistrée),
  // et défi bloqué `accepted` côté serveur. Le helper purge le défi et prévient.
  const _challengeChar = resolveChallengeTarget("silhouette", originalCharacters);

  if (_challengeChar) {
    target = _challengeChar;
  } else if (random) {
    const _prev = target;
    const _candidates =
      filteredCharacters.length > 1 && _prev
        ? filteredCharacters.filter((c) => c.nom !== _prev.nom)
        : filteredCharacters;
    target = _candidates[Math.floor(Math.random() * _candidates.length)] || filteredCharacters[0];
  } else {
    // Cible du jour dans les filtres du joueur (voir getDailyTargetWithin).
    target = getDailyTargetWithin(
      originalCharacters,
      filteredCharacters,
      EXPERT.hashMode,
      (c) => c?.nom
    );
  }

  currentZoom = INITIAL_ZOOM;
  // Purge avant tout chargement : sans ça, un Replay dont l'image n'a pas encore
  // fini de charger révélerait celle de la partie PRÉCÉDENTE si le joueur
  // abandonne dans l'intervalle.
  revealSrc = null;
  if (EXPERT.isExpert) {
    const isDaily = !random && !_challengeChar;
    flashCredits = isDaily && flashedToday().includes(target.nom) ? 0 : 1;
    saveFlashCredits();
    setFlashVisible(false);
    updateFlashButton();
  }

  // Hide image during load to prevent flash
  setLoading(true);
  silhouetteImg.style.visibility = "hidden";
  silhouetteImg.style.transition = "none";
  silhouetteImg.style.transform = `scale(${currentZoom})`;
  silhouetteImg.style.filter = "brightness(0)";
  silhouetteImg.src = "";

  const myToken = ++currentPickToken;

  const tempImage = new Image();
  tempImage.onload = () => {
    if (myToken !== currentPickToken) return; // superseded by a newer pick
    // Anti-triche : c'est la version noircie DANS SES PIXELS qui entre dans le
    // DOM, jamais l'originale — sinon « clic droit → Copier l'image » rend le
    // personnage à deviner (cf. js/silhouette_mask.js). L'originale est gardée
    // de côté pour la révélation de fin de partie.
    revealSrc = tempImage.src;
    silhouetteImg.src = blackenToDataURL(tempImage) ?? tempImage.src;
    // Trace de la cible réellement affichée (tests E2E, débogage) : la source est
    // une data-URL noircie, impossible à relire.
    silhouetteImg.dataset.target = target.image;
    silhouetteImg.alt = "Silhouette";
    silhouetteImg.style.visibility = "visible";
    silhouetteImg.style.transition = "transform 0.3s ease-out";
    setLoading(false);
  };
  tempImage.onerror = () => {
    if (myToken !== currentPickToken) return;
    console.error(`❌ Image not found for ${target.nom}`);
    // Le voile doit tomber même sur échec, sinon il tourne indéfiniment sur une
    // boîte qui ne recevra jamais d'image.
    setLoading(false);
  };
  tempImage.src = `./database/img/${encodeURIComponent(target.image)}.webp`;

  localStorage.setItem(EXPERT.key("silhouetteTarget"), JSON.stringify(target));
  localStorage.setItem(EXPERT.key("silhouetteAttempts"), attempts);
  localStorage.setItem(EXPERT.key("silhouetteGameOver"), "false");
}

// ─────────────────────────────────────────────────────────────────────────────
// AUTOCOMPLETE
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Attaches an autocomplete dropdown that:
 *  - Filters out already-guessed characters (via `_guessed` flag)
 *  - Filters by the active opus filters
 *  - Shows codename + optional real name for characters like "Crow (Akechi)"
 *
 * @param {HTMLInputElement} input        - The text input to enhance
 * @param {string[]}         personasList - Sorted list of all guessable names
 */
function initializeAutocomplete(input, personasList) {
  let currentFocus = -1;

  // Pattern ARIA combobox : rend la liste de suggestions perceptible par un
  // lecteur d'écran (elle était jusqu'ici purement visuelle/souris+clavier).
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-expanded", "false");
  input.setAttribute("aria-controls", "autocomplete-list");

  input.addEventListener("input", function () {
    closeAllAutocompleteLists();
    const val = this.value.trim();
    if (!val) {
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      return;
    }

    const list = document.createElement("DIV");
    list.setAttribute("id", "autocomplete-list");
    list.setAttribute("class", "autocomplete-items");
    list.setAttribute("role", "listbox");
    this.parentNode.appendChild(list);
    input.setAttribute("aria-expanded", "true");

    const lowerVal = val.toLowerCase();
    const matches = [];

    for (let i = 0; i < personasList.length; i++) {
      const displayName = personasList[i];
      const lowerName = displayName.toLowerCase();

      const character = originalCharacters.find(
        (c) => c.nom.trim().toLowerCase() === displayName.trim().toLowerCase()
      );

      // Skip already-guessed characters and those outside active filters
      if (
        !character ||
        character._guessed ||
        !lowerName.includes(lowerVal) ||
        !character.opus.some((o) => activeFilters.includes(o))
      )
        continue;

      const [firstName, lastName] = displayName.split(" ");
      let priority = 3;
      if (firstName?.toLowerCase().startsWith(lowerVal)) priority = 1;
      else if (lastName?.toLowerCase().startsWith(lowerVal)) priority = 2;
      matches.push({ name: displayName, priority });
    }

    matches.sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name));

    matches.forEach(({ name: nom }, idx) => {
      const imageName = portraitsMap[nom] || nom.split(" ")[0];
      const portraitName = encodeURIComponent(imageName);
      // Characters like "Crow (Akechi)" show the real name in parentheses
      const parenthesized = nom.includes("(") ? nom.split("(")[1].replace(")", "") : "";
      // …mais un homonyme suffixé d'un code d'opus (« Junpei Iori (P4AU) ») n'a pas
      // de « vrai nom » à révéler : c'est la MÊME personne dans un autre jeu. On le
      // rend en pastille d'opus plutôt qu'en sous-titre italique, pour que le joueur
      // comprenne qu'il choisit une version, pas un autre personnage.
      const opusTag = ALL_OPUS.includes(parenthesized) ? parenthesized : "";
      const realName = opusTag ? "" : parenthesized;

      const option = document.createElement("DIV");
      option.className = "list-options";
      option.id = `autocomplete-option-${idx}`;
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", "false");
      option.innerHTML = `
        <img src="../database/portraits/${portraitName}.webp" alt="${nom}">
        <span style="display: flex; flex-direction: column;">
          <span class="codename">${nom.split(" (")[0]}</span>
          ${realName ? `<span class="realname">(${realName})</span>` : ""}
          ${opusTag ? `<span class="opus-tag">${opusTag}</span>` : ""}
        </span>
        <input type='hidden' value='${nom}'>
      `;

      option.addEventListener("click", function () {
        input.value = this.querySelector("input").value;
        handleGuess();
        closeAllAutocompleteLists();
        input.setAttribute("aria-expanded", "false");
        input.removeAttribute("aria-activedescendant");
      });

      list.appendChild(option);
    });

    currentFocus = -1;
  });

  input.addEventListener("keydown", function (e) {
    const items = document.querySelectorAll("#autocomplete-list .list-options");
    if (!items.length) return;

    if (e.key === "ArrowDown") {
      currentFocus++;
      updateActive(items);
    } else if (e.key === "ArrowUp") {
      currentFocus--;
      updateActive(items);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (currentFocus > -1) items[currentFocus].click();
      else items[0]?.click();
    }
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest("#autocomplete-list") && e.target !== input) {
      closeAllAutocompleteLists();
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
    }
  });

  function updateActive(items) {
    items.forEach((i) => {
      i.classList.remove("autocomplete-active");
      i.setAttribute("aria-selected", "false");
    });
    if (currentFocus >= items.length) currentFocus = 0;
    if (currentFocus < 0) currentFocus = items.length - 1;
    items[currentFocus].classList.add("autocomplete-active");
    items[currentFocus].setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", items[currentFocus].id);
    items[currentFocus].scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// VICTORY / DEFEAT
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Ends the game, reveals the character's full image, and displays the result.
 * On a win: checks the Persona Q Explorer badge, shows confetti.
 * On a loss (forceReveal): just reveals the answer.
 *
 * @param {boolean} [force=false] - True when the player gives up
 */
function showVictory(force = false) {
  gameOver = true;
  textbar.disabled = true;
  guessBtn.disabled = true;
  setGiveUpEnabled(false);

  // Reveal full image (remove brightness filter and reset zoom)
  clearTimeout(flashTimer);
  setFlashVisible(true);
  updateFlashButton();
  silhouetteImg.style.transform = "scale(1)";
  silhouetteImg.style.filter = "none";
  // La partie est finie : c'est le seul moment où l'image d'origine a le droit
  // d'entrer dans le DOM. Avant, `src` porte la version noircie (anti-triche).
  // Fallback sur le chemin du dataset si `revealSrc` n'a pas été renseigné —
  // partie restaurée depuis localStorage avant tout chargement d'image.
  silhouetteImg.src = revealSrc ?? `./database/img/${encodeURIComponent(target.image)}.webp`;

  // Build result message
  document.querySelectorAll(".victory-message").forEach((e) => e.remove());
  const message = document.createElement("div");
  message.className = "victory-box";
  message.innerHTML = force
    ? `<span class="failure-text">${(window.i18n || { t: (k, v) => k }).t("modes.silhouette.giveup_reveal", { name: target.nom })}</span>`
    : `<span class="success-text">${(window.i18n || { t: (k, v) => k }).t("modes.silhouette.correct", { name: target.nom })}</span>`;
  silhouetteBox.insertAdjacentElement("afterend", message);

  // Capturé AVANT checkChallengeCompletion (qui consomme activeChallenge) :
  // une partie de défi à cible dédiée ne se logge pas en session quotidienne.
  const wasChallengePlay = isChallengePlay("silhouette");

  if (!force) {
    if (!isGameLogged(STATS_SCOPE) && !wasChallengePlay) {
      const timeSpent = Math.floor((Date.now() - sessionStartTime) / 1000);
      if (!EXPERT.isExpert) updateProfileStats({ result: "win", mode: modeName, timeSpent });
      savePendingSession(
        buildGameSession({
          mode: modeName,
          targetName: target.nom,
          result: "win",
          attempts,
          timeMs: timeSpent * 1000,
          isExpert: EXPERT.isExpert,
          clientSessionId: markGameLogged(STATS_SCOPE),
        })
      );
    }

    // ── Badge: Persona Q Explorer ──────────────────────────────────────────
    const pqCharacters = ["Rei", "Zen", "Hikari", "Nagi"];
    if (pqCharacters.includes(target.nom)) {
      const profile = JSON.parse(localStorage.getItem("personaUserProfile")) || {};
      if (!profile.foundPQCharacters) profile.foundPQCharacters = [];
      if (!profile.foundPQCharacters.includes(target.nom)) {
        profile.foundPQCharacters.push(target.nom);
        localStorage.setItem("personaUserProfile", JSON.stringify(profile));
        console.log(`🎬 PQ progress: ${profile.foundPQCharacters.length}/4`);
      }
    }

    // 🎭 SHAPESHIFTER — track character per mode (write into personaUserProfile.characterModeMap)
    // Un défi ami n'entre PAS dans la carte : le serveur ne l'enregistre pas en
    // session (`condition_check.php` : « elle ne compte pas — voulu »), donc l'y
    // mettre ferait croire au client qu'une condition est remplie quand elle ne
    // l'est pas. Signalé en production le 2026-09-25.
    if (target.nom && !wasChallengePlay) {
      const _pShape = JSON.parse(localStorage.getItem("personaUserProfile") || "{}");
      if (!_pShape.characterModeMap) _pShape.characterModeMap = {};
      if (!_pShape.characterModeMap[target.nom]) _pShape.characterModeMap[target.nom] = [];
      if (!_pShape.characterModeMap[target.nom].includes("silhouette")) {
        _pShape.characterModeMap[target.nom].push("silhouette");
      }
      localStorage.setItem("personaUserProfile", JSON.stringify(_pShape));
    }

    const _pSil = JSON.parse(localStorage.getItem("personaUserProfile") || "{}");
    // `attempts` vaut 1 sur une victoire au premier essai : les modes incrementent
    // AVANT de tester la victoire. Le test portait sur 0, donc ce badge n'etait
    // jamais decerne (corrige en 2.1).
    if (attempts === 1 && !_pSil.hasWonFirstTry) {
      _pSil.hasWonFirstTry = true;
      localStorage.setItem("personaUserProfile", JSON.stringify(_pSil));
    }
    trackUniqueDay(_pSil, () => localStorage.setItem("personaUserProfile", JSON.stringify(_pSil)));
    showConfettiExplosion();
    if (!EXPERT.isExpert) {
      let winCount = parseInt(localStorage.getItem("silhouetteWins") || "0");
      localStorage.setItem("silhouetteWins", winCount + 1);
    }
  }

  checkChallengeCompletion("silhouette", attempts, !force);
  if (!EXPERT.isExpert) showCommunityStats(modeName, target.nom);
  revealNextLink({
    prevHref: "../allOutAttackMode/allOutAttack.html",
    nextHref: "../personaeMode/personae.html",
  });
  // Victoire OU abandon (2.2) : le nombre d'essais devient le score à battre.
  // Le bouton est monté depuis l'arrivée (initChallengeButton) ; ici on fixe le
  // score réel et il rejoint la navigation révélée juste au-dessus.
  showChallengeButton("silhouette", attempts, challengePool);

  localStorage.setItem(EXPERT.key("silhouetteGameOver"), "true");
  localStorage.setItem(EXPERT.key("silhouetteForceReveal"), String(force));
  if (!EXPERT.isExpert) checkUnlocksAfterGame(modeName);
}

// ─────────────────────────────────────────────────────────────────────────────
// WRONG GUESS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Marks a character as guessed and shows their portrait in the wrong-guess list.
 * @param {string} name - The guessed character name (lowercased)
 */
function showWrong(name) {
  const char = originalCharacters.find((c) => c.nom.toLowerCase() === name.toLowerCase());
  if (!char || char._guessed) return;
  char._guessed = true;

  const imageName = portraitsMap[char.nom] || char.nom.split(" ")[0];
  showWrongMini(`../database/portraits/${encodeURIComponent(imageName)}.webp`, char.nom, wrongList);
}

// ─────────────────────────────────────────────────────────────────────────────
// GAME FLOW
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Processes one guess:
 *  - Increments attempt counter and updates the give-up counter
 *  - On correct: calls showVictory()
 *  - On wrong: calls showWrong() and zooms out the silhouette
 */
function handleGuess() {
  if (gameOver) return;
  const guess = textbar.value.trim().toLowerCase();
  if (!guess) return;

  attempts++;
  localStorage.setItem(EXPERT.key("silhouetteAttempts"), attempts);
  giveUpCounter.textContent = `(${attempts} / ${maxAttempts})`;

  if (attempts >= maxAttempts) {
    setGiveUpEnabled(true);
    giveUpCounter.classList.add("activated");
  }

  if (guess === target.nom.toLowerCase()) {
    showVictory();
  } else if (EXPERT.isExpert) {
    // Expert : pas de dézoom (image jamais affichée durablement) — l'erreur
    // recharge un flash, et allonge tous les suivants via flashDurationMs().
    showWrong(guess);
    flashCredits++;
    saveFlashCredits();
    updateFlashButton();
  } else {
    showWrong(guess);
    if (currentZoom > maxZoomOut) {
      currentZoom = Math.max(maxZoomOut, currentZoom - 0.2);
      applyZoom(currentZoom);
    }
  }

  textbar.value = "";
  textbar.dispatchEvent(new Event("input")); // refresh autocomplete filter
}

/**
 * Give Up: reveals the answer and logs a giveup stat.
 * Only active after `maxAttempts` wrong guesses.
 */
function giveUp() {
  if (attempts < maxAttempts || gameOver) return;

  // Stats logged AVANT showVictory(true) — celle-ci appelle checkBadgesAfterGame() en
  // interne (fin de showVictory()) : si on l'appelait avant d'écrire stats.giveups ici,
  // le check tournait toujours sur le compteur d'AVANT ce give-up (ex: ace_defective,
  // 10 give-ups, restait bloqué à "9" tant qu'on ne revisitait pas le profil plus tard).
  // Défi à cible dédiée : le give-up compte pour le défi (perdu) mais ne se
  // logge pas en session quotidienne (showVictory(true) transmet la défaite
  // au défi via checkChallengeCompletion).
  if (!isGameLogged(STATS_SCOPE) && !isChallengePlay("silhouette")) {
    const timeSpent = Math.floor((Date.now() - sessionStartTime) / 1000);
    if (!EXPERT.isExpert) updateProfileStats({ result: "giveup", mode: modeName, timeSpent });
    savePendingSession(
      buildGameSession({
        mode: modeName,
        targetName: target.nom,
        result: "giveup",
        attempts,
        timeMs: timeSpent * 1000,
        isExpert: EXPERT.isExpert,
        clientSessionId: markGameLogged(STATS_SCOPE),
      })
    );
  }

  showVictory(true);
}

/**
 * Resets all game state and picks a new character. N'arme PAS l'enregistrement :
 * au chargement, elle peut redonner la cible du jour déjà comptée (cible effacée par
 * un défi). Pour une vraie nouvelle partie (filtre, Rejouer, nouveau jour) : newRound().
 */
function resetGame(random = false) {
  const nav = document.getElementById("modeNavigationContainer");
  if (nav) nav.style.display = "none";

  localStorage.removeItem(EXPERT.key("silhouetteForceReveal"));

  gameOver = false;
  attempts = 0;
  giveUpCounter.textContent = `(0 / ${maxAttempts})`;
  giveUpCounter.classList.remove("activated");
  setGiveUpEnabled(false);
  textbar.disabled = false;
  guessBtn.disabled = false;
  wrongList.innerHTML = "";
  textbar.value = "";

  // Remove old victory/defeat messages
  document.querySelectorAll(".victory-message, .victory-box").forEach((e) => e.remove());

  // Reset _guessed flags so all characters are available again
  originalCharacters.forEach((c) => {
    c._guessed = false;
  });

  pickCharacter(random);
}

// ─────────────────────────────────────────────────────────────────────────────
// FILTER BUTTONS (silhouette-specific wiring)
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// DARK MODE (silhouette-specific element)
// ─────────────────────────────────────────────────────────────────────────────

function applyDarkModeStyles() {
  applyDarkModeOverrides([
    { selector: ".silhouette-box", styles: { backgroundColor: "#222", border: "3px solid #888" } },
  ]);
}

// ─────────────────────────────────────────────────────────────────────────────
// BOOTSTRAP — DOMContentLoaded
// ─────────────────────────────────────────────────────────────────────────────

document.addEventListener("DOMContentLoaded", async () => {
  if (window.__i18nReady) await window.__i18nReady;
  setupRulesModal();
  setupExpertToggle(EXPERT, "silhouette.html");
  // ── Filtre opus — panneau déroulant ──
  const _filterApi = initFilterMenu("silhouetteActiveFilters", ALL_OPUS, (newActive) => {
    activeFilters = newActive;
    if (newActive.length === 0) return;
    newRound(midGameGuard.drawsAtRandom());
  });
  activeFilters = _filterApi.getActive();
  // Changer de filtre ou cliquer Rejouer en cours de partie = abandon, après
  // avertissement (2.4, lot 12, js/filter_guard.js) : sinon on esquivait une cible
  // ratée sans que l'abandon compte.
  const midGameGuard = createMidGameGuard({
    scope: STATS_SCOPE,
    modeKey: "silhouette",
    sessionMode: modeName,
    isExpert: EXPERT.isExpert,
    getState: () => ({
      attempts,
      gameOver,
      targetName: target?.nom ?? null,
      filters: activeFilters,
      startedAt: sessionStartTime,
    }),
  });
  _filterApi.setBeforeChange(midGameGuard.beforeFilterChange);
  applyDarkModeStyles();

  guessBtn.addEventListener("click", handleGuess);
  giveUpBtn.addEventListener("click", giveUp);
  if (EXPERT.isExpert) flashBtn?.addEventListener("click", triggerFlash);

  // Nouvelle partie : Rejouer tire au hasard, le reset quotidien tire la cible
  // DU JOUR (seedée joueur + jour + mode, celle que l'anti-triche serveur
  // recalcule). Le reset quotidien cliquait sur « Rejouer » et tirait donc au
  // hasard : deux appareils, deux personnages, et chaque partie signalée
  // « Daily target mismatch ».
  const newRound = (random) => {
    localStorage.removeItem(EXPERT.key("silhouetteTarget"));
    localStorage.removeItem(EXPERT.key("silhouetteAttempts"));
    localStorage.removeItem(EXPERT.key("silhouetteGameOver"));
    startGame(STATS_SCOPE);
    sessionStartTime = Date.now();
    resetGame(random);
  };
  resetBtn.addEventListener("click", () => {
    if (midGameGuard.beforeReplay()) newRound(midGameGuard.drawsAtRandom());
  });

  // Bind autocomplete to the sorted persona name list
  initializeAutocomplete(
    textbar,
    personas.sort((a, b) => a.localeCompare(b))
  );

  // ── Restore session ──
  const stored = localStorage.getItem(EXPERT.key("silhouetteTarget"));
  const storedAttempts = parseInt(localStorage.getItem(EXPERT.key("silhouetteAttempts"))) || 0;
  const storedGameOver = localStorage.getItem(EXPERT.key("silhouetteGameOver")) === "true";

  if (stored) {
    try {
      target = JSON.parse(stored);
      filteredCharacters = getFilteredCharacters();
      currentZoom = EXPERT.isExpert
        ? INITIAL_ZOOM
        : Math.max(maxZoomOut, INITIAL_ZOOM - 0.2 * storedAttempts);
      attempts = storedAttempts;

      // Expert : les crédits de flash survivent au rechargement, sinon un F5 par
      // essai rendrait la partie gratuite. 1 par défaut (partie d'avant le mode).
      if (EXPERT.isExpert) {
        const savedFlashes = localStorage.getItem(EXPERT.key("silhouetteFlashes"));
        flashCredits = savedFlashes === null ? 1 : parseInt(savedFlashes, 10) || 0;
        setFlashVisible(storedGameOver);
      }

      setLoading(true);
      silhouetteImg.style.visibility = "hidden";
      silhouetteImg.style.transition = "none";
      silhouetteImg.style.transform = `scale(${currentZoom})`;
      silhouetteImg.alt = "Silhouette";
      silhouetteImg.style.filter = storedGameOver ? "none" : "brightness(0)";

      // Anti-triche, même règle qu'au tirage : une partie EN COURS restaurée
      // après un F5 ne doit pas remettre l'image d'origine dans le DOM. On la
      // précharge hors écran, on la noircit, et c'est le résultat qui est posé.
      // Partie déjà terminée : la réponse est acquise, l'originale est légitime.
      const _restoreSrc = `./database/img/${encodeURIComponent(target.image)}.webp`;
      revealSrc = _restoreSrc;

      // Même jeton que pickCharacter() : quand le reset quotidien (ci-dessous)
      // tire la cible du jour pendant que l'image d'HIER charge encore, c'est
      // l'image d'hier qui finissait par s'afficher — « je vois Akechi, taper
      // Akechi ne marche pas, et l'abandon révèle quelqu'un d'autre » (retour
      // joueur, 2.2). Une image dépassée par un nouveau tirage n'est plus posée.
      const _restoreToken = ++currentPickToken;
      const _restored = new Image();
      _restored.onload = () => {
        if (_restoreToken !== currentPickToken) return; // supplanté par un nouveau tirage
        silhouetteImg.src = storedGameOver
          ? _restoreSrc
          : (blackenToDataURL(_restored) ?? _restoreSrc);
        silhouetteImg.dataset.target = target.image;
        silhouetteImg.style.visibility = "visible";
        silhouetteImg.style.transition = "transform 0.3s ease-out";
        setLoading(false);
      };
      // Une cible restaurée peut pointer sur une image supprimée depuis (renommage
      // de dataset) : sans ça, le voile tournerait pour toujours.
      _restored.onerror = () => {
        if (_restoreToken !== currentPickToken) return;
        setLoading(false);
      };
      _restored.src = _restoreSrc;

      giveUpCounter.textContent = `(${attempts} / ${maxAttempts})`;
      if (attempts >= maxAttempts) {
        setGiveUpEnabled(true);
        giveUpCounter.classList.add("activated");
      }

      if (storedGameOver) {
        showVictory(localStorage.getItem(EXPERT.key("silhouetteForceReveal")) === "true");
      }
    } catch (e) {
      resetGame();
    }
  } else {
    resetGame();
  }

  updateFlashButton();

  // « Défier un ami » dès l'arrivée (retour joueur 2.2), score « par » tant que
  // la partie n'est pas finie. Au rechargement, showVictory() ci-dessus tourne
  // AVANT que l'auth ait posé _currentUser (no-op) : c'est cet appel, qui
  // attend l'auth, qui remonte le bouton — le « bouton qui disparaît ».
  initChallengeButton("silhouette", challengePool, storedGameOver ? attempts : null);

  // ── Daily reset ──
  checkResetOnLoad(EXPERT.key("lastPlayedDate_Silhouette"), STATS_SCOPE, () => {
    newRound(false);
  });
  setupDailyReset(() => newRound(false));
});
