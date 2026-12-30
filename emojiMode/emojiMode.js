// === IMPORTS ===
import { personas as originalPersonas } from "../database/personas.js";
import { portraitsMap } from "../database/portraitsMap.js";
import { characters } from "../database/characters_clean.js";
import { updateProfileStats } from "../profile/profileStats.js";

// Shared game utilities
import {
  parisDateKey,
  msUntilNextParisMidnight,
  showConfettiExplosion,
  revealNextLink,
  setupRulesModal,
  checkResetOnLoad,
  showWrongMini,
  buildGameSession,
  savePendingSession,
  getDailyTarget,
  getDailyTargetWithin,
  showChallengeButton,
  initChallengeButton,
  showCommunityStats,
  applyDarkModeOverrides,
  enableGiveUpButton,
  expertContext,
  setupExpertToggle,
  setGiveUpEnabled,
  startGame,
  isGameLogged,
  markGameLogged,
  currentGameId,
  characterMatchesActiveOpus,
  updateCounterElement,
  resolveChallengeTarget,
  isChallengePlay,
} from "../js/gameCore.js";

// Collapsible opus filter panel (shared across all modes)
import { initFilterMenu } from "../js/filterMenu.js";
import { createMidGameGuard } from "../js/filter_guard.js";
import { closeAutocompleteList, removeFromAutocomplete } from "../js/autocomplete.js";
import { checkChallengeCompletion } from "../js/challenge-result.js";
import { trackUniqueDay } from "../profile/badges/badgesManager.js";
import { checkUnlocksAfterGame } from "../js/unlock-notify.js";

// ─────────────────────────────────────────────────────────────────────────────
// CONSTANTS & STATE
// ─────────────────────────────────────────────────────────────────────────────

const modeName = "Emoji";

// ─────────────────────────────────────────────────────────────────────────────
// MODE EXPERT — un émoji ment
// ─────────────────────────────────────────────────────────────────────────────
//
// Le mode normal révèle les émojis un par un, tous authentiques. L'Expert garde
// exactement la même révélation progressive, mais **un seul** des émojis affichés
// est un leurre emprunté à un autre personnage, à une position quelconque.
//
// Le joueur ne sait pas lequel ment, ni s'il l'a déjà vu. C'est ce doute qui fait
// la difficulté : sans lui, montrer les mêmes émojis serait simplement le mode
// normal avec moins d'essais.
const EXPERT = expertContext({
  prefix: "emojiExpert",
  statsKey: modeName,
  hashMode: modeName,
});

/** Personnages jouables : ceux qui ont des émojis. Hissé au niveau module —
 *  displayedEmojis() en a besoin pour puiser un leurre chez un autre personnage,
 *  et c'est une simple dérivation de `characters`, sans état. */
const ALL_EMOJI_CHARS = characters.filter((c) => c.emoji);

/** Minimum attempts before the Give-Up button activates.
 *  5 en Expert, aligné sur les autres modes Expert. */
const GIVE_UP_THRESHOLD = EXPERT.isExpert ? 5 : 8;

/** All specific opus codes available in Emoji mode. */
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

let activeOpus = [...ALL_OPUS];

// Mutable list of names fed to the autocomplete (splice to remove guessed)
let personas = [...originalPersonas];

let gameOver = false;

/** Cibles possibles d'un défi : persos AVEC données emoji, cible du jour exclue. Calculé au clic. */
const challengePool = () =>
  characters.filter((c) => c.emoji && c.nom !== target?.nom).map((c) => c.nom);
let sessionStartTime = Date.now();
let attempts = 0;
let target = null;

// Guard against double-binding autocomplete listeners after filter changes
let autocompleteBound = false;

// Portée de l'enregistrement : une PARTIE, plus une journée (cf. startGame/
// isGameLogged, js/gameCore.js). 50 parties dans la soirée comptent 50 fois ;
// seule la streak reste journalière, et elle se calcule ailleurs.
const STATS_SCOPE = EXPERT.statsKey;

// Scopée Expert comme tout le reste de l'état : partagée, ouvrir une variante un
// nouveau jour marquait la journée comme faite pour l'AUTRE, qui restituait alors
// la partie terminée de la veille sans jamais tirer la cible du jour.
const LAST_PLAYED_KEY = EXPERT.key("lastPlayedDate_Emoji");

// ─────────────────────────────────────────────────────────────────────────────
// FILTER / CHARACTER POOL
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns the array of character objects that match the current opus filters.
 * @returns {Object[]}
 */
function filterCharacterPool() {
  return characters.filter((c) => characterMatchesActiveOpus(c, activeOpus));
}

/**
 * Cible du jour, dans les filtres actifs du joueur (voir getDailyTargetWithin).
 * Tirée parmi les personnages à émojis, comme le serveur.
 */
function dailyEmojiCharacter() {
  return getDailyTargetWithin(
    ALL_EMOJI_CHARS,
    ALL_EMOJI_CHARS.filter((c) => characterMatchesActiveOpus(c, activeOpus)),
    EXPERT.hashMode,
    (c) => c?.nom
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// AUTOCOMPLETE
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Attaches an autocomplete dropdown to `element`.
 * Re-attaching after a filter change replaces the element's listeners by
 * cloning the node (avoids listener accumulation).
 *
 * @param {HTMLInputElement} element     - The text input to enhance
 * @param {string[]}         sourceArray - Current list of guessable names
 */
function initializeAutocomplete(element, sourceArray) {
  // Reset listeners by replacing the element with a clean clone
  if (autocompleteBound) {
    const clone = element.cloneNode(true);
    element.parentNode.replaceChild(clone, element);
    element = clone;
  }

  let currentFocus = -1;

  // Pattern ARIA combobox : rend la liste de suggestions perceptible par un
  // lecteur d'écran (elle était jusqu'ici purement visuelle/souris+clavier).
  element.setAttribute("role", "combobox");
  element.setAttribute("aria-autocomplete", "list");
  element.setAttribute("aria-expanded", "false");
  element.setAttribute("aria-controls", "autocomplete-list");

  element.addEventListener("input", function () {
    const val = this.value.trim();
    closeAutocompleteList(null, element);
    if (!val) return;

    const list = document.createElement("DIV");
    list.setAttribute("id", "autocomplete-list");
    list.setAttribute("class", "autocomplete-items");
    list.setAttribute("role", "listbox");
    this.parentNode.appendChild(list);
    element.setAttribute("aria-expanded", "true");

    // Build sorted matches (first-name start > last-name start > contains)
    const matches = [];
    for (let i = 0; i < sourceArray.length; i++) {
      const displayName = sourceArray[i];
      const lowerName = displayName.toLowerCase();
      const lowerVal = val.toLowerCase();
      if (!lowerName.includes(lowerVal)) continue;

      const [firstName, lastName] = displayName.split(" ");
      let priority = 3;
      if (firstName?.toLowerCase().startsWith(lowerVal)) priority = 1;
      else if (lastName?.toLowerCase().startsWith(lowerVal)) priority = 2;
      matches.push({ name: displayName, priority });
    }

    matches.sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name));

    matches.forEach(({ name: displayName }, idx) => {
      const imageName = portraitsMap[displayName] || displayName.split(" ")[0];
      const portraitName = encodeURIComponent(imageName);

      const matchIndex = displayName.toLowerCase().indexOf(val.toLowerCase());
      const before = displayName.substring(0, matchIndex);
      const match = displayName.substring(matchIndex, matchIndex + val.length);
      const after = displayName.substring(matchIndex + val.length);

      const option = document.createElement("DIV");
      option.className = "list-options";
      option.id = `autocomplete-option-${idx}`;
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", "false");
      option.innerHTML = `
        <img src="../database/portraits/${portraitName}.webp" alt="${displayName} portrait"
             onerror="this.src='../database/portraits/unknown.webp'" />
        <span title="${displayName}">
          ${before}<strong style="color:#6bbf59">${match}</strong>${after}
        </span>
        <input type='hidden' value='${displayName}'>
      `;

      option.addEventListener("click", function () {
        element.value = this.getElementsByTagName("input")[0].value;
        closeAutocompleteList(null, element);
        document.getElementById("guessButton")?.click();
      });

      list.appendChild(option);
    });

    currentFocus = -1;
  });

  // Keyboard navigation: ↑ ↓ to browse, Enter to confirm
  element.addEventListener("keydown", function (e) {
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

  function updateActive(items) {
    removeActive(items);
    if (currentFocus >= items.length) currentFocus = 0;
    if (currentFocus < 0) currentFocus = items.length - 1;
    items[currentFocus].classList.add("autocomplete-active");
    items[currentFocus].setAttribute("aria-selected", "true");
    element.setAttribute("aria-activedescendant", items[currentFocus].id);
    items[currentFocus].scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  function removeActive(items) {
    for (let item of items) {
      item.classList.remove("autocomplete-active");
      item.setAttribute("aria-selected", "false");
    }
  }

  document.addEventListener("click", (e) => closeAutocompleteList(e.target, element));
  autocompleteBound = true;
}

// ─────────────────────────────────────────────────────────────────────────────
// UI HELPERS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Émojis affichés pour la cible : les vrais en mode normal, un leurre glissé
 * parmi eux en Expert.
 *
 * **Stable par partie, pas par jour** : le leurre et sa position sont tirés avec
 * `getDailyTarget` seedé sur l'identifiant de la partie. Un tirage aléatoire à
 * chaque rendu se re-roulerait à chaque rechargement et le joueur identifierait
 * l'intrus en rafraîchissant ; à l'inverse, seedé sur la date ou sur la cible,
 * il restait figé d'un Replay à l'autre — perçu, à raison, comme « c'est
 * toujours le premier qui change ».
 *
 * Le leurre vient d'un AUTRE personnage — pas d'un émoji inventé : un intrus
 * plausible est plus dur à repérer qu'un symbole hors sujet.
 *
 * @returns {string[]} liste à afficher (longueur inchangée)
 */
function displayedEmojis() {
  const vrais = target?.emoji ?? [];
  if (!EXPERT.isExpert || vrais.length === 0) return vrais;

  // Émojis des autres personnages, dédoublonnés et privés de ceux de la cible :
  // un « leurre » que la cible possède déjà ne mentirait pas.
  const siens = new Set(vrais);
  const candidats = [
    ...new Set(ALL_EMOJI_CHARS.filter((c) => c.nom !== target.nom).flatMap((c) => c.emoji ?? [])),
  ]
    .filter((e) => !siens.has(e))
    .sort(); // ordre stable : le hash indexe une liste, elle ne doit pas bouger

  if (candidats.length === 0) return vrais;

  // Graine = l'identifiant de la PARTIE (gameCore.js), pas la date ni la cible :
  // stable tant que la partie dure — donc increvable au rechargement, sinon le
  // joueur repérerait l'intrus en rafraîchissant — mais re-tiré à chaque Replay.
  // Deux parties sur le même personnage n'ont donc ni le même leurre ni la même
  // position.
  const graine = currentGameId(STATS_SCOPE);
  const leurre = getDailyTarget(candidats, `${EXPERT.hashMode}Decoy_${graine}`);
  const slot = getDailyTarget(
    vrais.map((_, i) => String(i)),
    `${EXPERT.hashMode}Slot_${graine}`
  );

  const sortie = [...vrais];
  sortie[Number(slot)] = leurre;
  return sortie;
}

/**
 * Reveals emoji hints one by one: the first is free, each wrong guess unveils the next.
 */
function updateEmojiHint() {
  const displayZone = document.getElementById("emojiDisplay");
  displayZone.innerHTML = "";
  displayedEmojis()
    .slice(0, attempts + 1)
    .forEach((e) => {
      const span = document.createElement("span");
      span.textContent = e;
      span.classList.add("emoji-unit");
      displayZone.appendChild(span);
    });
}

/**
 * `attemptsEmoji` garde son format d'origine : essais + 1 (le premier émoji est
 * offert). Une partie commencée avant la 2.4 reprend donc au bon compte.
 */
function saveAttempts() {
  localStorage.setItem(EXPERT.key("attemptsEmoji"), attempts + 1);
}

/** Updates the give-up counter display and activates it at the threshold. */
function updateCounters() {
  updateCounterElement("giveUpCounter", attempts, GIVE_UP_THRESHOLD);
}

// enableGiveUpButton() est maintenant importée de gameCore.js (identique dans tous les modes).

// ─────────────────────────────────────────────────────────────────────────────
// GAME LOGIC
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Validates a guess against the current target.
 * On correct guess (or forceReveal): reveals all emojis, shows victory UI.
 * On wrong guess: reveals one more emoji, increments attempt counter.
 *
 * @param {string}  name         - Guessed character name
 * @param {boolean} [forceReveal=false] - True when Give Up is triggered
 * @param {boolean} [restoring=false] - True when a finished game is redrawn after a reload
 */
function checkEmojiGuess(name, forceReveal = false, restoring = false) {
  const displayZone = document.getElementById("emojiDisplay");
  const winMessage = document.getElementById("winMessage");
  const victoryBox = document.getElementById("victoryBox");
  const victoryPortrait = document.getElementById("victoryPortrait");
  const textbar = document.getElementById("textbar");
  const wrongList = document.getElementById("wrongGuessList");

  const guess = characters.find((c) => c.nom.toLowerCase() === name.toLowerCase());
  if (!guess) {
    winMessage.textContent = (window.i18n || { t: (k, v) => k }).t("modes.emoji.not_in_database", {
      name,
    });
    return;
  }

  // `attempts` compte les RÉPONSES DONNÉES, la bonne comprise — c'est ce que font
  // les 5 autres modes, et c'est ce que le serveur attend : une partie « parfaite »
  // s'y définit par `attempts === 1` (api/lib/condition_check.php).
  // L'incrément ne vivait ici que dans la branche « mauvaise réponse » : une
  // victoire au premier essai envoyait donc `attempts = 0`, faussant le badge
  // Critical Strike, la métrique « victoires parfaites » du classement, et le
  // score transmis avec un défi lancé depuis l'Émoji.
  // Exclu sur `forceReveal` (abandon) : aucune réponse n'a été donnée. Exclu aussi
  // à la restauration : chaque F5 après une victoire ajoutait un essai.
  if (!forceReveal && !restoring) {
    attempts++;
    saveAttempts();
  }

  if (guess.nom.toLowerCase() === target.nom.toLowerCase() || forceReveal) {
    // Reveal all emojis
    displayZone.innerHTML = "";
    target.emoji.forEach((e) => {
      const span = document.createElement("span");
      span.textContent = e;
      span.classList.add("emoji-unit");
      displayZone.appendChild(span);
    });

    localStorage.setItem(EXPERT.key("emojiGameOver"), "true");
    localStorage.setItem(EXPERT.key("emojiForceReveal"), String(forceReveal));

    // Show character portrait in victory box
    const imageName = portraitsMap[target.nom] || target.nom.split(" ")[0];
    victoryPortrait.src = `../database/portraits/${encodeURIComponent(imageName)}.webp`;
    victoryPortrait.alt = target.nom;

    winMessage.textContent = forceReveal
      ? (window.i18n || { t: (k, v) => k }).t("modes.emoji.giveup_reveal", { name: target.nom })
      : (window.i18n || { t: (k, v) => k }).t("modes.emoji.correct", { name: target.nom });

    victoryBox.style.display = "flex";
    showConfettiExplosion();
    revealNextLink({
      prevHref: "../classiqueMode/classiqueMode.html",
      nextHref: "../allOutAttackMode/allOutAttack.html",
    });
    // Capturé AVANT checkChallengeCompletion (qui consomme activeChallenge) :
    // une partie de défi à cible dédiée ne se logge pas en session quotidienne.
    const wasChallengePlay = isChallengePlay("emoji");
    // Visible AUSSI en Expert : la garde `!EXPERT.isExpert` qui était ici est un
    // reste d'avant les défis Expert (PR #85), retiré en 2.1 — cf. modeMusic.js.
    // Et AUSSI après un abandon (2.2) : le nombre d'essais consommés devient le
    // score à battre. Le bouton est déjà monté depuis l'arrivée sur la page
    // (initChallengeButton) ; cet appel ne fait que fixer le score réel.
    showChallengeButton("emoji", attempts, challengePool);
    checkChallengeCompletion("emoji", attempts, !forceReveal);
    showCommunityStats(modeName, target.nom);

    // 🎭 SHAPESHIFTER — track character per mode (write into personaUserProfile.characterModeMap)
    // `wasChallengePlay` est capturé plus haut, AVANT que checkChallengeCompletion
    // ne consomme le défi : un défi ami n'entre pas dans la carte, le serveur ne
    // l'enregistrant pas en session (`condition_check.php` : « elle ne compte pas
    // — voulu »). L'y mettre ferait croire au client qu'une condition est remplie
    // quand elle ne l'est pas. Signalé en production le 2026-09-25.
    if (!forceReveal && target.nom && !wasChallengePlay) {
      const _pShape = JSON.parse(localStorage.getItem("personaUserProfile") || "{}");
      if (!_pShape.characterModeMap) _pShape.characterModeMap = {};
      if (!_pShape.characterModeMap[target.nom]) _pShape.characterModeMap[target.nom] = [];
      if (!_pShape.characterModeMap[target.nom].includes("emoji")) {
        _pShape.characterModeMap[target.nom].push("emoji");
      }
      localStorage.setItem("personaUserProfile", JSON.stringify(_pShape));
    }

    if (!forceReveal) {
      const _pEmo = JSON.parse(localStorage.getItem("personaUserProfile") || "{}");
      if (attempts === 1 && !_pEmo.hasWonFirstTry) {
        _pEmo.hasWonFirstTry = true;
        localStorage.setItem("personaUserProfile", JSON.stringify(_pEmo));
      }
      trackUniqueDay(_pEmo, () =>
        localStorage.setItem("personaUserProfile", JSON.stringify(_pEmo))
      );
    }

    if (!restoring && !wasChallengePlay && !isGameLogged(STATS_SCOPE)) {
      const timeSpent = Math.floor((Date.now() - sessionStartTime) / 1000);
      const result = forceReveal ? "giveup" : "win";
      if (!EXPERT.isExpert) updateProfileStats({ result, mode: modeName, timeSpent });
      savePendingSession(
        buildGameSession({
          mode: modeName,
          targetName: target.nom,
          isExpert: EXPERT.isExpert,
          result,
          attempts,
          timeMs: timeSpent * 1000,
          clientSessionId: markGameLogged(STATS_SCOPE),
        })
      );
    }

    textbar.disabled = true;
    document.getElementById("guessButton").disabled = true;
    setGiveUpEnabled(false);
    gameOver = true;
    localStorage.setItem(EXPERT.key("emojiWin"), "true");
    if (!EXPERT.isExpert) checkUnlocksAfterGame(modeName);
  } else {
    // Wrong guess: show mini portrait (l'incrément a lieu plus haut, avant le
    // branchement, pour que la victoire au premier essai compte bien 1 et non 0)
    const imageName = portraitsMap[guess.nom] || guess.nom.split(" ")[0];
    showWrongMini(
      `../database/portraits/${encodeURIComponent(imageName)}.webp`,
      guess.nom,
      wrongList
    );
    updateEmojiHint();
    updateCounters();
    if (attempts >= GIVE_UP_THRESHOLD) enableGiveUpButton();
  }

  removeFromAutocomplete(personas, name);
}

// ─────────────────────────────────────────────────────────────────────────────
// RESET
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Clears all game state and picks a fresh target from the current filter pool.
 * Called by the Replay button, daily reset, and filter changes.
 */
/**
 * Nouvelle partie. `random` : Rejouer et changement de filtres tirent au hasard
 * dans le pool filtré ; le reset quotidien (nouveau jour, minuit, retour d'onglet)
 * tire la cible DU JOUR, seedée joueur + jour + mode — la même que celle que
 * l'anti-triche serveur recalcule (api/lib/daily_target.php). Avant, tous les
 * chemins tiraient au hasard : la cible seedée ne servait qu'à la toute première
 * partie d'un appareil, et chaque partie suivante était signalée « Daily target
 * mismatch ».
 */
function resetGame(random = false) {
  const nav = document.getElementById("modeNavigationContainer");
  if (nav) nav.style.display = "none";

  sessionStartTime = Date.now();
  localStorage.setItem(LAST_PLAYED_KEY, parisDateKey());
  // Nouvelle cible = nouvelle partie. Le réarmement vit ici et non dans le seul
  // handler Replay : resetGame() est AUSSI le chemin du reset de minuit, du retour
  // d'onglet et du changement de filtres — trois chemins où il était oublié, donc
  // où `isGameLogged()` restait vrai avec l'identifiant de la veille et où la
  // partie n'était plus jamais enregistrée.
  // Exception : un filtre qui laisse la même cible avant le premier essai. Le leurre
  // Expert est tiré de l'identifiant de la partie : un autre leurre donnerait l'intrus.
  const untouched = attempts === 0 && !gameOver ? target?.nom : null;
  const gameKey = `gameId_${STATS_SCOPE}`;
  const sameGame = localStorage.getItem(gameKey);
  startGame(STATS_SCOPE);
  // Sinon le rechargement suivant prenait la nouvelle cible pour une partie finie :
  // réponse affichée, et une victoire que personne n'avait jouée.
  ["emojiGameOver", "emojiForceReveal", "emojiWin"].forEach((k) =>
    localStorage.removeItem(EXPERT.key(k))
  );

  document.getElementById("emojiDisplay").innerHTML = "";
  document.getElementById("winMessage").textContent = "";
  document.getElementById("victoryBox").style.display = "none";
  const wrongList = document.getElementById("wrongGuessList");
  if (wrongList) wrongList.innerHTML = "";

  const textbar = document.getElementById("textbar");
  textbar.disabled = false;
  textbar.value = "";
  document.getElementById("guessButton").disabled = false;
  setGiveUpEnabled(false);

  const pool = filterCharacterPool();
  // Mutate the shared personas array so the autocomplete stays in sync
  personas.length = 0;
  personas.push(...pool.map((c) => c.nom));

  gameOver = false;
  attempts = 0;
  if (random) {
    const _prevEmoji = target;
    const _emojiCandidates =
      pool.length > 1 && _prevEmoji ? pool.filter((c) => c.nom !== _prevEmoji.nom) : pool;
    target = _emojiCandidates[Math.floor(Math.random() * _emojiCandidates.length)] || pool[0];
  } else {
    // Même tirage qu'à la première visite, dans les filtres du joueur : c'est
    // ce que le serveur attend.
    target = dailyEmojiCharacter();
  }
  if (sameGame && untouched && target?.nom === untouched) localStorage.setItem(gameKey, sameGame);
  if (target) localStorage.setItem(EXPERT.key("targetEmoji"), JSON.stringify(target));
  saveAttempts();

  updateEmojiHint();
  updateCounters();
}

// ─────────────────────────────────────────────────────────────────────────────
// DARK MODE (emoji-specific elements)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Applies inline dark-mode styles to elements specific to Emoji mode.
 */
function applyDarkModeStyles() {
  applyDarkModeOverrides([
    {
      selector: ".emoji-hint-zone",
      styles: {
        background: "rgba(20, 20, 20, 0.7)",
        boxShadow: "0 0 12px rgba(255, 255, 255, 0.2)",
      },
    },
    {
      id: "victoryBox",
      styles: { backgroundColor: "#1a1a1a", color: "#90ee90", border: "3px solid #4caf50" },
    },
  ]);
}

// ─────────────────────────────────────────────────────────────────────────────
// BOOTSTRAP — DOMContentLoaded
// ─────────────────────────────────────────────────────────────────────────────

document.addEventListener("DOMContentLoaded", async () => {
  if (window.__i18nReady) await window.__i18nReady;
  applyDarkModeStyles();
  setupRulesModal();
  setupExpertToggle(EXPERT, "emojiMode.html");

  const textbar = document.getElementById("textbar");
  const guessButton = document.getElementById("guessButton");
  const giveUpButton = document.getElementById("giveUpButton");
  const resetButton = document.getElementById("resetButton");

  // ── Filtre opus — panneau déroulant ──
  const _filterApi = initFilterMenu("filters_Emoji", ALL_OPUS, (newActive) => {
    activeOpus = newActive;
    if (newActive.length === 0) return;
    resetGame(midGameGuard.drawsAtRandom());
  });
  activeOpus = _filterApi.getActive();
  // Changer de filtre ou cliquer Rejouer en cours de partie = abandon, après
  // avertissement (2.4, lot 12, js/filter_guard.js) : sinon on esquivait une cible
  // ratée sans que l'abandon compte.
  const midGameGuard = createMidGameGuard({
    scope: STATS_SCOPE,
    modeKey: "emoji",
    sessionMode: modeName,
    isExpert: EXPERT.isExpert,
    getState: () => ({
      attempts,
      gameOver,
      targetName: target?.nom ?? null,
      filters: activeOpus,
      startedAt: sessionStartTime,
    }),
  });
  _filterApi.setBeforeChange(midGameGuard.beforeFilterChange);

  // ── Build initial character pool ──
  const poolInit = filterCharacterPool();
  personas = poolInit.map((c) => c.nom);

  // ── Restore or create target / attempts ──
  // Daily target uses seeded RNG (per player + day), drawn among characters
  // with emoji data and kept within the player's active opus filters.
  const _rawEmoji = localStorage.getItem(EXPERT.key("targetEmoji"));
  let _savedEmoji = null;
  try {
    if (_rawEmoji && _rawEmoji !== "undefined") _savedEmoji = JSON.parse(_rawEmoji);
  } catch {}
  target = _savedEmoji || dailyEmojiCharacter();

  // Défi à cible dédiée (2026-07-17) : jouer la cible du défi, pas celle du
  // jour. Persistée dans targetEmoji (état wipé à l'acceptation) → un refresh
  // mi-défi reprend la même cible. Idempotent si déjà persistée.
  // Défi à cible dédiée : résolue contre le pool RÉELLEMENT jouable de cette page
  // (dimension comprise). resolveChallengeTarget() et non un `find()` nu : quand
  // la cible restait introuvable, le mode retombait EN SILENCE sur la cible du
  // jour alors qu'isChallengePlay() restait vrai — partie qui ne comptait ni
  // comme défi (mauvaise cible) ni comme partie quotidienne (jamais enregistrée),
  // et défi bloqué `accepted` côté serveur. Le helper purge le défi et prévient.
  const _challengeChar = resolveChallengeTarget("emoji", ALL_EMOJI_CHARS);
  if (_challengeChar) target = _challengeChar;

  attempts = Math.max(0, (parseInt(localStorage.getItem(EXPERT.key("attemptsEmoji"))) || 1) - 1);
  localStorage.setItem(EXPERT.key("targetEmoji"), JSON.stringify(target));
  saveAttempts();

  // Bind autocomplete (single bind; personas mutated on wrong guess)
  initializeAutocomplete(textbar, personas);

  updateEmojiHint();
  updateCounters();
  if (attempts >= GIVE_UP_THRESHOLD) enableGiveUpButton();

  // Restore finished game state
  const restoredGameOver = localStorage.getItem(EXPERT.key("emojiGameOver")) === "true";
  if (restoredGameOver && target?.nom) {
    const wasGiveUp = localStorage.getItem(EXPERT.key("emojiForceReveal")) === "true";
    checkEmojiGuess(target.nom, wasGiveUp, true);
  }

  // « Défier un ami » dès l'arrivée (retour joueur 2.2), score « par » tant que
  // la partie n'est pas finie. Au rechargement, checkEmojiGuess() ci-dessus
  // tourne AVANT que l'auth ait posé _currentUser, donc son showChallengeButton
  // est un no-op : c'est cet appel, qui attend l'auth, qui remonte le bouton —
  // c'était le « bouton qui disparaît » signalé.
  initChallengeButton("emoji", challengePool, restoredGameOver ? attempts : null);

  // ── Guess button ──
  guessButton.addEventListener("click", () => {
    if (gameOver) return;
    const guess = textbar.value.trim();
    if (!guess) return;
    checkEmojiGuess(guess);
    textbar.value = "";
  });

  // ── Give Up button ──
  giveUpButton.addEventListener("click", () => {
    if (attempts < GIVE_UP_THRESHOLD || gameOver) return;
    checkEmojiGuess(target.nom, true);
  });

  // ── Replay button ──
  resetButton.addEventListener("click", () => {
    if (!midGameGuard.beforeReplay()) return;
    localStorage.removeItem(EXPERT.key("targetEmoji"));
    localStorage.removeItem(EXPERT.key("attemptsEmoji"));
    // Le réarmement de l'enregistrement est dans resetGame() — commun aux quatre
    // chemins de nouvelle partie (Replay, minuit, retour d'onglet, filtres).
    resetGame(midGameGuard.drawsAtRandom());
  });

  // ── Daily reset ──
  checkResetOnLoad(EXPERT.key("lastPlayedDate_Emoji"), STATS_SCOPE, () => {
    localStorage.removeItem(EXPERT.key("targetEmoji"));
    localStorage.removeItem(EXPERT.key("attemptsEmoji"));
    resetGame();
  });

  // Emoji mode uses msUntilNextParisMidnight directly for a reschedulable reset
  const scheduleDailyReset = () => {
    clearTimeout(window.__emojiResetTimer);
    window.__emojiResetTimer = setTimeout(() => {
      localStorage.setItem(LAST_PLAYED_KEY, parisDateKey());
      resetGame();
      location.reload();
    }, msUntilNextParisMidnight() + 500);
  };

  scheduleDailyReset();

  // Si l'onglet était en arrière-plan et qu'on revient sur un nouveau jour,
  // reset immédiat. Sinon, reprogramme simplement l'alarme.
  // NOTE : window "focus" supprimé — il se déclenche à chaque clic sur la page
  // et provoquait des rechargements intempestifs.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    const stored = localStorage.getItem(LAST_PLAYED_KEY);
    if (stored && stored !== parisDateKey()) {
      // Nouveau jour détecté pendant que l'onglet était en arrière-plan
      localStorage.setItem(LAST_PLAYED_KEY, parisDateKey());
      resetGame();
      location.reload();
    } else {
      scheduleDailyReset();
    }
  });
});
