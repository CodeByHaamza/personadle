<div align="center">

# 🔧 Scripts

<img src="https://img.shields.io/badge/Node-CLI-339933?style=for-the-badge&logo=node.js&logoColor=white" alt="Node CLI">
<img src="https://img.shields.io/badge/qualité-i18n%20·%20data%20·%20seed-blue?style=for-the-badge" alt="Outils">

> **Outils CLI de dev : vérif i18n, validation des données, génération du seed, migrations.**

</div>

---

## 📜 Inventaire

| Script                  | Lancement                | Rôle                                                         |
| ----------------------- | ------------------------ | ------------------------------------------------------------ |
| `check-i18n.js`         | `npm run i18n:check`     | Clés manquantes/en surplus vs `lang/en.json` (source vérité) |
| `check-i18n-untranslated.js` | `npm run i18n:check-untranslated` | Repère les valeurs FR/ES/DE/IT identiques à l'anglais (copié-collé oublié) |
| `validate_characters.js`| `npm run data:check`     | Valide le schéma des personnages (opus, arcane, âges, emoji) |
| `validate_incoming.js`  | `node scripts/validate_incoming.js <dossier>` | Valide la convention d'ingestion (`incoming/<type>/<nom_snake_case>.<ext>`) avant d'intégrer un asset en base |
| `check-doc-numbers.js`  | `npm run docs:check` / `docs:fix` | Vérifie/corrige les chiffres cités en dur dans la doc (tests, tables SQL, clés i18n) — voir CLAUDE.md §8 |
| `gen_seed_dev.mjs`      | `node scripts/gen_seed_dev.mjs` | Génère `docker/mysql/init/03_seed_dev.sql` (19 faux joueurs) |
| `export-daily-pools.js` | `npm run pools:build` / `pools:check` | Exporte les pools de tirage vers `api/data/daily_pools.json` |
| `stamp_assets.js`       | `npm run assets:stamp` / `assets:check` | Pose le `?v=` des JS/CSS et le `CACHE_VERSION` de `sw.js`, avant une release |
| `apply_migrations.sh`   | sur le serveur           | Applique les migrations manquantes et les inscrit dans `schema_migrations` |
| `migrate.sh`            | `bash scripts/migrate.sh`| Applique les migrations SQL (`sql/migrations/`) en local     |
| `check_prod_schema.php` | `npm run schema:check-prod` | Compare la base réelle à `sql/bdd_mysql.sql`              |
| `smoke_test.sh`         | `bash scripts/smoke_test.sh` | Vérifie les endpoints clés après un déploiement          |
| `badge_thumbs.py`       | `python scripts/badge_thumbs.py` | Miniatures des badges, à relancer après un ajout     |
| `optimize_images.py`    | `python scripts/optimize_images.py` | Badges, titres et fonds d'écran en WebP, à la taille utile |
| `build_festive_art.mjs` | `node scripts/build_festive_art.mjs` | Rend les visuels de fêtes (`scripts/festive_art/`) |
| `avatar_census.js` · `sort_avatars_data.mjs` | `npm run avatars:sort` | Qui est sur chaque portrait, et leur ordre dans la galerie |
| `export_expert_lyrics.js` | `node scripts/export_expert_lyrics.js` | Paroles du mode Music Expert                    |
| `fetch_google_fonts.js` | `node scripts/fetch_google_fonts.js` | Rapatrie les polices et génère `css/fonts.css`    |
| `backfill_expert_streaks.php` | _ponctuel, déjà fait_ | Séries Expert reprises après la migration 051            |
| `resolve_changelog_conflict.py` | `npm run changelog:resolve` | Résout les conflits du changelog dev                |
| `clean_artifacts.js` · `download_phpunit.js` · `make_help.js` | via `make` | Aides du Makefile, portables sous Windows |
| `purge_git_history.sh`  | _manuel — voir l'en-tête_| Purge l'historique git (DESTRUCTIF, garde les AOA offline)   |

---

## 🌐 `check-i18n.js`

Compare chaque langue à `lang/en.json` (source de vérité).

```bash
npm run i18n:check
```

| Vérification        | Description                                                  |
| ------------------- | ------------------------------------------------------------ |
| **Clés manquantes** | Présentes dans `en.json` mais absentes d'une autre langue    |
| **Clés en surplus** | Présentes dans une traduction mais absentes de `en.json`     |
| **JSON invalide**   | Fichier malformé ou vide                                     |

```
✅ fr.json — all keys OK
⚠️  de.json — 2 missing keys: ui.challenge.expire_in, badges.helel.description
```

---

## 🎭 `validate_characters.js`

Valide `database/characters_clean.js` : champs requis, valeurs d'`opus`/`arcane`/`age` dans les
listes autorisées, présence des portraits sur disque, doublons d'emojis. **Erreurs** = build cassé,
**warnings** = à surveiller.

```bash
npm run data:check
```

---

## 🌱 `gen_seed_dev.mjs`

Génère le seed Docker des **19 faux joueurs Persona** (avatars, musiques, titres, badges, couleurs,
Social Links). Régénère `docker/mysql/init/03_seed_dev.sql`, rejoué à chaque `docker compose down -v && up`.

---

## ⚠️ `purge_git_history.sh`

Récupère le poids de l'historique git en gardant les AOA actuels (jeu offline préservé). Déjà joué deux
fois, en novembre et décembre 2026 (4 Go → 753 Mo).
**DESTRUCTIF** (réécrit l'histoire + force-push) — backups et confirmation requis. Voir l'en-tête du script.

---

## 📝 Règle i18n

`lang/en.json` = **source de vérité**. Toujours ajouter une clé en EN **d'abord**, puis dans les
5 autres langues. `npm run i18n:check` avant chaque commit. → [`lang/README.md`](../lang/README.md)
