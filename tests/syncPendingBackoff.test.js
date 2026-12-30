import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { api } from "../js/api.js";
import { savePendingSession } from "../js/gameCore.js";

/**
 * syncPendingBackoff.test.js — La file de sessions ne s'auto-entretient plus.
 *
 * Bug de production du 2026-09-02, vu dans la console d'un joueur : des dizaines
 * de `429 Too many session submissions` à la suite, puis des `503`.
 *
 * `syncPending()` remettait en file toute erreur non-409/400 **et continuait la
 * boucle**. Sur un 429, l'élément suivant repartait donc immédiatement, en
 * re-déclenchant un 429, et ainsi de suite jusqu'au bout de la file — puis tout
 * était réécrit en file et rejoué au chargement suivant. Une file un peu grosse
 * suffisait à s'y enfermer : la console noyée, et **aucune** session ne passait.
 *
 * Un 429 veut dire « arrête », pas « essaie le suivant ».
 */

/** Remplit la file locale avec `n` sessions distinctes. */
function queue(n) {
  const items = Array.from({ length: n }, (_, i) => ({
    mode: "music",
    target_name: `T${i}`,
    result: "win",
    attempts: 1,
    time_ms: 1000,
    client_session_id: `cid-${i}`,
  }));
  localStorage.setItem("pendingSessions", JSON.stringify(items));
  return items;
}

const readQueue = () => JSON.parse(localStorage.getItem("pendingSessions") || "[]");

/** Réponse fetch minimale. */
const reply = (status, body = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

beforeEach(() => {
  localStorage.clear();
  api.stats._syncLock = false;
  vi.restoreAllMocks();
});

afterEach(() => {
  localStorage.clear();
  api.stats._syncLock = false;
});

describe("syncPending — partie ajoutée pendant l'envoi", () => {
  it("la garde pour le passage suivant au lieu de l'écraser", async () => {
    queue(1);
    let finish;
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise((r) => (finish = () => r(reply(201)))))
    );
    const running = api.stats.syncPending();
    await vi.waitFor(() => expect(finish).toBeTypeOf("function"));

    localStorage.setItem(
      "pendingSessions",
      JSON.stringify([...readQueue(), { mode: "music", client_session_id: "cid-late" }])
    );
    finish();
    await running;
    expect(readQueue().map((s) => s.client_session_id)).toEqual(["cid-late"]);
    vi.unstubAllGlobals();
  });
});

describe("syncPending — plafond par passage", () => {
  it("n'envoie pas plus de 5 sessions d'un coup", async () => {
    // Le rate limit de POST /api/sessions (90 / 15 min) est PARTAGÉ avec les
    // parties en cours. Vider une grosse file d'un seul élan consommait presque
    // tout le quota : les parties suivantes du joueur partaient en 429, étaient
    // remises en file, et le retard grossissait. En pratique il n'enregistrait
    // plus qu'UNE partie par fenêtre de 15 min.
    // Coût par partie terminée = 1 + BATCH. Avec 90 requêtes / 15 min, BATCH = 5
    // laisse 15 parties par fenêtre — le rythme d'un joueur qui enchaîne. Un
    // plafond de 20 n'en laissait que 4 et le renvoyait dans le mur des 429.
    queue(60);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(201)));

    await api.stats.syncPending();

    expect(fetch).toHaveBeenCalledTimes(5);
    expect(readQueue()).toHaveLength(55);
  });

  it("conserve l'ordre : le lot suivant reprend là où on s'est arrêté", async () => {
    queue(8);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(201)));

    await api.stats.syncPending();

    expect(readQueue().map((s) => s.client_session_id)).toEqual(["cid-5", "cid-6", "cid-7"]);
  });

  it("garde le reliquat non tenté quand le lot est interrompu par un 429", async () => {
    // Interruption au 3ᵉ du lot : le reste du lot ET tous les différés doivent
    // survivre, aucun ne doit être perdu.
    queue(60);
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(reply(201))
        .mockResolvedValueOnce(reply(201))
        .mockResolvedValue(reply(429, { message: "Too many session submissions." }))
    );

    await api.stats.syncPending();

    expect(fetch).toHaveBeenCalledTimes(3);
    expect(readQueue()).toHaveLength(58); // 60 - 2 envoyées avec succès
  });
});

describe("syncPending — arrêt sur 429 / 5xx", () => {
  it("s'arrête au premier 429 au lieu de vider la file en la rejouant", async () => {
    queue(5);
    // 1ʳᵉ passe, puis limitation.
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(reply(201))
      .mockResolvedValue(reply(429, { message: "Too many session submissions." }));
    vi.stubGlobal("fetch", fetchMock);

    await api.stats.syncPending();

    // 2 appels seulement : le succès, puis le 429 qui interrompt.
    expect(fetchMock).toHaveBeenCalledTimes(2);
    // Les 4 non-envoyées sont conservées telles quelles, sans avoir été tentées.
    expect(readQueue().map((s) => s.client_session_id)).toEqual([
      "cid-1",
      "cid-2",
      "cid-3",
      "cid-4",
    ]);
  });

  it("s'arrête aussi sur une erreur serveur (503)", async () => {
    queue(4);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(reply(503, { message: "Database unavailable" }))
    );

    await api.stats.syncPending();

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(readQueue()).toHaveLength(4);
  });

  it.each([401, 403])("s'arrête sur un %i : visiteur ou session expirée", async (status) => {
    queue(5);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(status)));
    await api.stats.syncPending();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(readQueue()).toHaveLength(5);
  });

  it("une partie Expert verrouillée laisse passer les suivantes et va en fin de file", async () => {
    // Hors ligne, la partie Expert peut précéder la victoire normale qui l'ouvre
    const items = queue(4);
    items[0].is_expert = items[2].is_expert = true;
    localStorage.setItem("pendingSessions", JSON.stringify(items));
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(reply(403, { error: "locked", code: "expert_locked" }))
        .mockResolvedValueOnce(reply(201))
        .mockResolvedValueOnce(reply(503))
    );
    await api.stats.syncPending();
    expect(fetch, "cid-2, même créneau que cid-0, attend son tour").toHaveBeenCalledTimes(3);
    expect(readQueue().map((s) => s.client_session_id)).toEqual(["cid-3", "cid-0", "cid-2"]);
  });

  it("vide la file quand tout passe", async () => {
    queue(3);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(201)));

    await api.stats.syncPending();

    expect(fetch).toHaveBeenCalledTimes(3);
    expect(readQueue()).toEqual([]);
  });

  it("écarte définitivement un 409 et un 400 sans interrompre la file", async () => {
    // 409 = déjà enregistrée côté serveur, 400 = donnée invalide : les rejouer
    // indéfiniment ne servirait à rien. Ce sont les SEULS cas où l'on jette.
    queue(3);
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(reply(409))
        .mockResolvedValueOnce(reply(400))
        .mockResolvedValueOnce(reply(201))
    );

    await api.stats.syncPending();

    expect(fetch).toHaveBeenCalledTimes(3);
    expect(readQueue()).toEqual([]);
  });
});

/**
 * Le serveur tient la première partie REÇUE d'un mode pour celle du jour (is_daily).
 * Un envoi lent ne doit donc jamais être doublé par la partie suivante.
 */
describe("savePendingSession — un seul envoi à la fois", () => {
  const game = (id, extra = {}) => ({
    mode: "music",
    played_date: "2026-12-30",
    is_expert: true, // pas de statistiques de la communauté : seuls les envois sont comptés
    client_session_id: id,
    ...extra,
  });
  const sent = () => fetch.mock.calls.map(([, o]) => JSON.parse(o.body).client_session_id);

  beforeEach(() => (window._personadleApi = api));
  afterEach(() => {
    window._personadleApi = undefined;
    vi.unstubAllGlobals();
  });

  it("la partie suivante attend la réponse de la première", async () => {
    const answers = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise((r) => answers.push(() => r(reply(201)))))
    );
    const first = savePendingSession(game("a"));
    const second = savePendingSession(game("b"));
    await vi.waitFor(() => expect(answers).toHaveLength(1));
    expect(sent()).toEqual(["a"]);

    answers[0]();
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    answers[1]();
    await Promise.all([first, second]);
    expect(sent()).toEqual(["a", "b"]);
    expect(readQueue()).toEqual([]);
  });

  it("visiteur sans compte : une seule requête refusée, même avec une longue file", async () => {
    queue(8);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(401)));
    await savePendingSession(game("a"));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(readQueue()).toHaveLength(9);
  });

  it("les parties du même mode et du même jour passent devant le reste de la file", async () => {
    queue(8);
    localStorage.setItem("pendingSessions", JSON.stringify([...readQueue(), game("matin")]));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(201)));
    await savePendingSession(game("soir"));
    expect(sent().slice(0, 2)).toEqual(["matin", "soir"]);
  });
});
