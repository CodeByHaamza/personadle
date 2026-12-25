import { describe, it, expect } from "vitest";
import { maskTerms, expertContext } from "../js/gameCore.js";
import { expertLyrics } from "../musicsMode/database/expert_lyrics.js";
import { songs } from "../musicsMode/database/songs.js";
import { personaeCharacters } from "../personaeMode/database/personaeCharacters.js";
import dailyPools from "../api/data/daily_pools.json";
import { getDailyTarget } from "../js/gameCore.js";
import {
  answerEntry,
  expertWielders,
  expertLoreEntries,
} from "../personaeMode/database/expert_lore/wielders.js";
import loreEn from "../personaeMode/database/expert_lore/en.json";
import loreFr from "../personaeMode/database/expert_lore/fr.json";
import loreEs from "../personaeMode/database/expert_lore/es.json";
import loreDe from "../personaeMode/database/expert_lore/de.json";
import loreIt from "../personaeMode/database/expert_lore/it.json";
import lorePt from "../personaeMode/database/expert_lore/pt.json";

const LORE = { en: loreEn, fr: loreFr, es: loreEs, de: loreDe, it: loreIt, pt: lorePt };
const loadLore = (lang) => LORE[lang];

const LANGS = ["en", "fr", "es", "de", "it", "pt"];

// Une fuite, c'est le terme présent en tant que MOT — pas en sous-chaîne : « Christ »
// dans « Christianity » n'en est pas une, et maskTerms() ne le masque pas non plus.
// Comparaison sans diacritiques : « Minthé » EST une fuite de « Minthe » (le joueur
// lit la réponse), et ce test la laissait passer tant qu'il comparait à l'accent près.
const fold = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const containsWord = (text, term) =>
  new RegExp(
    `(^|[^\\w'])${fold(term).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\w'])`,
    "i"
  ).test(fold(text));
const entries = (lore) => Object.entries(lore).filter(([k]) => !k.startsWith("_"));

// ─────────────────────────────────────────────────────────────────────────────
// maskTerms — utilitaire partagé par les deux modes Expert
// ─────────────────────────────────────────────────────────────────────────────
describe("maskTerms", () => {
  it("masque le terme quel que soit la casse", () => {
    expect(maskTerms(["Burn My Dread"], "Never gonna burn my dread")).toBe("Never gonna [?]");
  });

  it("tolère la ponctuation interne du terme", () => {
    expect(maskTerms(["Dance!"], "I want to dance tonight")).toBe("I want to [?] tonight");
  });

  it("ne coupe jamais au milieu d'un mot", () => {
    expect(maskTerms(["Mask"], "Beneath the Masked ball")).toBe("Beneath the Masked ball");
    expect(maskTerms(["Eros"], "Erosion of the soul")).toBe("Erosion of the soul");
  });

  it("masque plusieurs termes en une passe", () => {
    expect(maskTerms(["Hades", "Pluto"], "Hades, whom Rome called Pluto")).toBe(
      "[?], whom Rome called [?]"
    );
  });

  it("masque les noms courts — « Io » doit pouvoir être caché", () => {
    expect(maskTerms(["Io"], "Io was a priestess of Hera")).toBe("[?] was a priestess of Hera");
    expect(maskTerms(["Io"], "Ionian sea"), "pas de coupe en milieu de mot").toBe("Ionian sea");
  });

  it("masque un terme suivi d'un possessif — l'apostrophe est une frontière", () => {
    // L'apostrophe comptait comme lettre : « Io » n'était PAS masqué dans « Io's »,
    // et la fiche donnait la réponse dès la première ligne. Les fiches de lore
    // anglaises sont pleines de « Hades' realm » / « Io's transformation ».
    expect(maskTerms(["Io"], "Io's transformation into a heifer")).toBe(
      "[?]'s transformation into a heifer"
    );
    expect(maskTerms(["Hades"], "Hades' realm of the dead")).toBe("[?]' realm of the dead");
  });

  it("ne coupe toujours pas au milieu d'un mot après ce changement", () => {
    expect(maskTerms(["Io"], "Ionian sea")).toBe("Ionian sea");
    expect(maskTerms(["Mask"], "Beneath the Masked ball")).toBe("Beneath the Masked ball");
  });

  it("ignore les termes d'une seule lettre", () => {
    expect(maskTerms(["a"], "a persona named a")).toBe("a persona named a");
  });

  it("accepte un token personnalisé", () => {
    expect(maskTerms(["Venus"], "Venus rose from the foam", "[nom]")).toBe(
      "[nom] rose from the foam"
    );
  });

  it("laisse le texte intact quand aucun terme ne matche", () => {
    const t = "You'll never see it coming";
    expect(maskTerms(["Last Surprise"], t)).toBe(t);
  });

  it("masque une forme accentuée du terme — « Minthé » par « Minthe »", () => {
    // Signalé en 2.2 : la fiche FR de Minthe (Mio Natsukawa) s'ouvrait sur
    // « Minthé est une naïade… », et l'accent suffisait à faire rater le masque.
    expect(maskTerms(["Minthe"], "Minthé est une naïade des enfers")).toBe(
      "[?] est une naïade des enfers"
    );
    expect(maskTerms(["Moros"], "in der Wurzel des Wortes «morös».")).toBe(
      "in der Wurzel des Wortes «[?]»."
    );
  });

  it("masque aussi dans l'autre sens — terme accentué, texte sans accent", () => {
    expect(maskTerms(["Minthé"], "Minthe is a naiad")).toBe("[?] is a naiad");
  });

  it("garde le reste du texte accentué intact autour du masque", () => {
    expect(maskTerms(["Hades"], "Hadès prit Minthé — Perséphone l'apprit")).toBe(
      "[?] prit Minthé — Perséphone l'apprit"
    );
  });

  it("accepte un accent saisi en deux points de code (forme décomposée)", () => {
    const decomposed = "Minthé est une naïade"; // e + accent aigu combinant
    expect(maskTerms(["Minthe"], decomposed)).toBe("[?] est une naïade");
  });

  it("une lettre accentuée est une lettre, pas une frontière de mot", () => {
    // « Io » ne doit pas être masqué dans « Ioé… » : avant le repli, « é » n'était
    // pas dans \w et comptait donc comme une frontière.
    expect(maskTerms(["Io"], "Ioé ne veut rien dire")).toBe("Ioé ne veut rien dire");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Paroles (mode Music Expert)
// ─────────────────────────────────────────────────────────────────────────────
describe("expert_lyrics", () => {
  it("chaque clé correspond à un titre exact de songs.js", () => {
    const titres = new Set(songs.map((s) => s.titre));
    expect(Object.keys(expertLyrics).filter((t) => !titres.has(t))).toEqual([]);
  });

  it("chaque chanson a au moins 2 vers (sinon pas de révélation progressive)", () => {
    expect(
      Object.entries(expertLyrics)
        .filter(([, v]) => v.length < 2)
        .map(([t]) => t)
    ).toEqual([]);
  });

  it("aucun vers vide ou non trimmé", () => {
    for (const [titre, vers] of Object.entries(expertLyrics)) {
      for (const v of vers) {
        expect(v, titre).toBe(v.trim());
        expect(v.length, titre).toBeGreaterThan(0);
      }
    }
  });

  it("les données sont brutes — le titre n'y est jamais pré-masqué", () => {
    for (const [titre, vers] of Object.entries(expertLyrics)) {
      for (const v of vers) expect(v, titre).not.toContain("[?]");
    }
  });

  it("aucun vers masqué ne laisse fuiter le titre", () => {
    for (const [titre, vers] of Object.entries(expertLyrics)) {
      const base = titre.replace(/\s*\(.*?\)\s*/g, " ").trim();
      if (base.length < 4) continue;
      for (const v of vers) {
        expect(containsWord(maskTerms([titre, base], v), base), `${titre} — "${v}"`).toBe(false);
      }
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Pool Expert Music — accord client ⇄ serveur
// ─────────────────────────────────────────────────────────────────────────────
describe("pool music_expert", () => {
  // Reproduit EXPERT_SONGS de musicsMode/modeMusic.js. Le mode lui-même n'est pas
  // importable en test (son DOMContentLoaded lit window.location au chargement),
  // mais c'est bien cette expression-là qui doit rester alignée sur le serveur.
  const clientPool = songs.filter((s) => expertLyrics[s.titre]).map((s) => s.titre);
  const serverPool = dailyPools.music_expert.pool;

  it("le pool client est identique au pool serveur, ordre compris", () => {
    // L'index du tirage est hash % pool.length : une divergence d'ordre ou de
    // contenu fait viser deux cibles différentes au client et au serveur, et
    // api/sessions.php logue alors CHAQUE partie Expert en anti_cheat.
    expect(clientPool).toEqual(serverPool);
  });

  it("ne contient que des chansons ayant des paroles", () => {
    for (const titre of serverPool) {
      expect(expertLyrics[titre], titre).toBeDefined();
      expect(expertLyrics[titre].length, titre).toBeGreaterThan(1);
    }
  });

  it("exclut bien les instrumentales du pool normal", () => {
    const exclues = dailyPools.music.pool.filter((t) => !serverPool.includes(t));
    expect(exclues.length).toBeGreaterThan(0);
    for (const titre of exclues) expect(expertLyrics[titre], titre).toBeUndefined();
  });

  it("la cible quotidienne Expert a toujours des paroles à révéler", () => {
    const pool = songs.filter((s) => expertLyrics[s.titre]);
    for (let d = 1; d <= 28; d++) {
      const date = `2026-09-${String(d).padStart(2, "0")}`;
      const cible = getDailyTarget(pool, "MusicExpert", date, "42");
      expect(expertLyrics[cible.titre], date).toBeDefined();
    }
  });

  it("Expert et Music normal ne tirent pas la même chanson tous les jours", () => {
    const pool = songs.filter((s) => expertLyrics[s.titre]);
    let identiques = 0;
    for (let d = 1; d <= 28; d++) {
      const date = `2026-09-${String(d).padStart(2, "0")}`;
      if (
        getDailyTarget(pool, "MusicExpert", date, "42").titre ===
        getDailyTarget(songs, "Music", date, "42").titre
      ) {
        identiques++;
      }
    }
    // Une collision occasionnelle est normale (pools qui se recouvrent) ; une
    // égalité systématique voudrait dire que la clé de hash n'a pas été différenciée
    // — et jouer le mode normal, où l'audio est donné, offrirait l'Expert du jour.
    expect(identiques).toBeLessThan(5);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Lore (mode Personae Expert) — Persona 2 (IS + EP) et Persona 3
// ─────────────────────────────────────────────────────────────────────────────
describe("expert_lore", () => {
  it.each(LANGS)("%s : chaque clé correspond à une persona existante", (lang) => {
    const noms = new Set(personaeCharacters.map((p) => p.persona));
    expect(
      entries(loadLore(lang))
        .map(([k]) => k)
        .filter((k) => !noms.has(k))
    ).toEqual([]);
  });

  it("couvre exactement les mêmes personas dans toutes les langues", () => {
    const [ref, ...rest] = LANGS.map((l) =>
      entries(loadLore(l))
        .map(([k]) => k)
        .sort()
    );
    for (const other of rest) expect(other).toEqual(ref);
  });

  it("couvre tout le roster Persona 2", () => {
    const p2 = personaeCharacters
      .filter((p) => p.opus.every((o) => o.startsWith("P2")))
      .map((p) => p.persona);
    const couverts = entries(loadLore("en")).map(([k]) => k);
    expect(p2.filter((n) => !couverts.includes(n))).toEqual([]);
  });

  // Variantes cosmétiques : même dessin, même mythe, donc même fiche que l'entrée de
  // base — les inclure rendrait la réponse ambiguë (rien dans le texte ne distingue
  // « Orpheus » de « Orpheus Picaro »). Elles restent hors du contenu Expert, donc
  // hors du tirage. `Orpheus ( Male )` porte la fiche de la famille Orpheus.
  const VARIANTES_P3_EXCLUES = [
    "Orpheus ( Female )",
    "Orpheus Picaro",
    "Orpheus Picaro ( Female )",
    "Orpheus Telos",
    "Thanatos Picaro",
    "Messiah Picaro",
    "Athena Picaros",
  ];

  it("couvre tout le roster Persona 3, variantes cosmétiques exclues", () => {
    const p3 = personaeCharacters
      .filter((p) => p.opus.every((o) => o.startsWith("P3")))
      .map((p) => p.persona)
      .filter((n) => !VARIANTES_P3_EXCLUES.includes(n));
    const couverts = entries(loadLore("en")).map(([k]) => k);
    expect(p3.filter((n) => !couverts.includes(n))).toEqual([]);
  });

  it("tout le roster est couvert, aux variantes cosmétiques près", () => {
    // Garde-fou de complétude : depuis le lot P5X/Trinity Souls, les 6 jeux sont
    // couverts. Ajouter une persona sans écrire sa fiche la rendrait injouable en
    // Expert (aucun texte à afficher) — ce test échoue avant que ça arrive.
    const couverts = new Set(entries(loadLore("en")).map(([k]) => k));
    const estVariante = (n) => /Picaro|Picaros|Telos|\( Female \)/.test(n);
    const manquants = personaeCharacters
      .map((p) => p.persona)
      .filter((n) => !couverts.has(n) && !estVariante(n));
    expect(manquants).toEqual([]);
  });

  it("les variantes cosmétiques n'ont volontairement pas de fiche", () => {
    const couverts = entries(loadLore("en")).map(([k]) => k);
    expect(VARIANTES_P3_EXCLUES.filter((n) => couverts.includes(n))).toEqual([]);
  });

  it.each(LANGS)("%s : texte de longueur jouable et mask non vide", (lang) => {
    for (const [nom, { text, mask }] of entries(loadLore(lang))) {
      const mots = text.split(/\s+/).length;
      expect(mots, `${nom} (${lang})`).toBeGreaterThan(50);
      expect(mots, `${nom} (${lang})`).toBeLessThan(140);
      expect(mask.length, `${nom} (${lang})`).toBeGreaterThan(0);
    }
  });

  it.each(LANGS)("%s : le texte brut ne contient aucun masque pré-appliqué", (lang) => {
    for (const [nom, { text }] of entries(loadLore(lang))) {
      expect(text, `${nom} (${lang})`).not.toContain("[?]");
    }
  });

  it.each(LANGS)("%s : aucun texte masqué ne laisse fuiter le nom de la persona", (lang) => {
    for (const [nom, { text, mask }] of entries(loadLore(lang))) {
      const masque = maskTerms(mask, text);
      for (const terme of [nom, ...mask]) {
        if (terme.length < 2) continue;
        expect(containsWord(masque, terme), `${nom} (${lang}) — terme "${terme}"`).toBe(false);
      }
    }
  });

  it("chaque fiche a au moins un manieur acceptable", () => {
    // Sans manieur résoluble, la fiche serait injouable : le joueur devine un
    // personnage, pas un nom de persona.
    for (const [nom] of entries(loadLore("en"))) {
      expect(expertWielders(nom, personaeCharacters), nom).not.toHaveLength(0);
    }
  });

  it("une fiche accepte les manieurs de toutes les variantes de la persona", () => {
    // Décision produit 2026-08-15 : rien dans le texte ne distingue « Orpheus » de
    // « Orpheus Picaro », donc refuser Kotone parce que la fiche est keyée sur
    // l'entrée masculine serait perçu comme un bug.
    expect(expertWielders("Orpheus ( Male )", personaeCharacters).sort()).toEqual([
      "Aigis",
      "Kotone Shiomi",
      "Makoto Yuki",
    ]);
    expect(expertLoreEntries("Orpheus ( Male )", personaeCharacters)).toHaveLength(5);
  });

  it("une fiche accepte les manieurs des homonymes de jeux différents", () => {
    // « Hermes » est porté par Junpei Iori (P3) et Jun Kurosu (P2IS) — deux entrées
    // distinctes (dessins différents), mais une seule et même figure mythologique,
    // donc une seule fiche et deux réponses justes.
    expect(expertWielders("Hermes", personaeCharacters).sort()).toEqual([
      "Jun Kurosu",
      "Junpei Iori",
    ]);
    expect(expertWielders("Prometheus", personaeCharacters).sort()).toEqual([
      "Baofu",
      "Futaba Sakura",
    ]);
  });

  it("révèle la persona du personnage répondu, pas celle tirée au sort", () => {
    // Signalé le 2026-12-25 : répondre Yosuke sur « Susano-o » affichait le dessin
    // de celui de Masao Inaba, parce que l'entrée tirée était la sienne.
    const image = (tiree, reponse) =>
      answerEntry(
        personaeCharacters.find((p) => p.image === tiree),
        personaeCharacters,
        reponse
      ).image;
    expect(image("Inaba_Susano-o", "Yosuke Hanamura")).toBe("Susano-o");
    expect(image("Susano-o", "Masao Inaba")).toBe("Inaba_Susano-o");
    expect(image("Hermes", "Jun Kurosu")).toBe("Jun_Hermes");
    expect(image("Jun_Hermes", "junpei iori")).toBe("Hermes");
    expect(image("Prometheus", "Baofu")).toBe("Baofu_Prometheus");
    expect(image("Baofu_Prometheus", "Futaba Sakura")).toBe("Prometheus");
    // La forme de base avant ses variantes (Picaro, Telos)
    expect(image("Orpheus_M", "Kotone Shiomi")).toBe("Orpheus_F");
    // L'entrée tirée reste prioritaire dès que la réponse la porte
    expect(image("Orpheus_M", "Aigis")).toBe("Orpheus_M");
    expect(image("Orpheus_Telos", "Kotone Shiomi")).toBe("Orpheus_Telos");
    // Abandon : pas de réponse, on montre l'entrée tirée
    expect(image("Inaba_Susano-o", null)).toBe("Inaba_Susano-o");
  });

  it("toute réponse acceptée révèle une persona que ce personnage porte vraiment", () => {
    for (const tiree of personaeCharacters) {
      for (const nom of expertWielders(tiree.persona, personaeCharacters)) {
        expect(
          answerEntry(tiree, personaeCharacters, nom).user,
          `${tiree.image} / ${nom}`
        ).toContain(nom);
      }
    }
  });

  it("ne ramasse pas une persona simplement homographe au début du nom", () => {
    // Le préfixe exige un espace : « Hermes » ne doit pas attraper « Trismegistus »
    // ni quoi que ce soit qui commence par les mêmes lettres.
    const noms = expertLoreEntries("Hermes", personaeCharacters).map((p) => p.persona);
    expect(noms.every((n) => n === "Hermes")).toBe(true);
  });

  it.each(LANGS)(
    "%s : chaque fiche se nomme, pour que la révélation montre quelque chose",
    (lang) => {
      // Le texte doit citer la persona sous AU MOINS une de ses formes (le FR dit
      // « Maïa », l'EN « Maia ») : sans ça, rien n'est masqué pendant la partie et la
      // révélation de fin (victoire ou abandon) n'affiche rien de nouveau.
      for (const [nom, { text, mask }] of entries(loadLore(lang))) {
        const cite = mask.some((m) => text.toLowerCase().includes(m.toLowerCase()));
        expect(cite, `${nom} (${lang}) : aucune forme du nom dans le texte`).toBe(true);
        expect(maskTerms(mask, text), `${nom} (${lang})`).not.toBe(text);
      }
    }
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// Plomberie Expert partagée (js/gameCore.js)
// ─────────────────────────────────────────────────────────────────────────────
describe("expertContext", () => {
  const stub = (search) => {
    delete window.location;
    window.location = { search };
  };

  it("mode normal : clés historiques intactes", () => {
    stub("");
    const ctx = expertContext({
      prefix: "classicExpert",
      statsKey: "Classic",
      hashMode: "Classic",
    });
    expect(ctx.isExpert).toBe(false);
    // Une partie normale en cours ne doit jamais être perdue par ce câblage.
    expect(ctx.key("target")).toBe("target");
    expect(ctx.statsKey).toBe("Classic");
    expect(ctx.hashMode).toBe("Classic");
  });

  it("mode Expert : clés cloisonnées et hash distinct", () => {
    stub("?expert=1");
    const ctx = expertContext({
      prefix: "classicExpert",
      statsKey: "Classic",
      hashMode: "Classic",
    });
    expect(ctx.isExpert).toBe(true);
    expect(ctx.key("target")).toBe("classicExpert_target");
    expect(ctx.statsKey).toBe("ClassicExpert");
    // Le hash DOIT différer, sinon jouer le mode normal d'abord — où l'indice est
    // bien plus généreux — donne la réponse de l'Expert du jour.
    expect(ctx.hashMode).toBe("ClassicExpert");
  });

  it("n'active pas l'Expert sur une autre valeur du paramètre", () => {
    for (const s of ["?expert=0", "?expert=true", "?expert", "?other=1"]) {
      stub(s);
      expect(expertContext({ prefix: "x", statsKey: "X", hashMode: "X" }).isExpert, s).toBe(false);
    }
  });

  it("les clés de hash Expert correspondent à celles attendues par le serveur", () => {
    // api/lib/daily_target.php code ces chaînes en dur. Une divergence ferait viser
    // deux cibles différentes au client et au serveur, et chaque partie Expert
    // partirait en anti_cheat sans que rien ne se voie côté joueur.
    stub("?expert=1");
    const attendu = {
      Classic: "ClassicExpert",
      Silhouette: "SilhouetteExpert",
      AllOutAttack: "AllOutAttackExpert",
      Music: "MusicExpert",
    };
    for (const [normal, expert] of Object.entries(attendu)) {
      expect(expertContext({ prefix: "p", statsKey: normal, hashMode: normal }).hashMode).toBe(
        expert
      );
    }
  });
});
