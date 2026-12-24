# Changelog technique — PersonaDLE v2.3

> Destiné aux développeurs (contributeurs, mainteneurs). Détail précis par commit :
> fichiers touchés, décisions d'architecture, angles morts connus.
>
> Le fichier `PersonaDLE 2.3/PersonaDLE_Update.html` reste le changelog **joueur** —
> highlights uniquement, langage non technique. Toute modification notable doit être
> ajoutée ici (règle CLAUDE.md §9), et seulement reportée dans le HTML joueur si elle
> est réellement visible/parlante côté joueur.
>
> Les entrées de la v2.2 (livrée) et des versions antérieures restent dans leurs
> dossiers respectifs — elles ne sont pas recopiées ici.

---

## Périmètre de la version

La 2.3 est **la mise à jour Kotone Shiomi** : son ajout dans P5X sert de fil rouge, et
la page Nouveautés porte sa palette (Pink Ribbon) à la place du rouge Phantom Thieves
de la 2.2.

Découpage en lots — une branche, une PR vers `develop` par ligne :

| Lot | Branche | Contenu |
|---|---|---|
| 0 | `chore/open-2-3` | Ouverture de la version (ce document) |
| 1 | `fix/classic_age_60_plus` | Tranche d'âge `60+` absente du barème de comparaison |
| 2 | `fix/settings_modal_save_visible` | Bouton « Sauvegarder » hors champ dans les paramètres |
| 3 | `feat/aoa_p5x_variants` | All-Out Attack Luce Notte et Soy Pioneer |
| 4 | `feat/avatars_gallery_p5x` | Nouveaux portraits de la galerie |
| 5 | `fix/classic_elisabeth_thanatos` | Elisabeth devient utilisatrice de persona |
| 6 | `feat/avatars_animated_tab` | Onglet « Animés » de la galerie + 6 portraits animés |
| ~~7~~ | ~~`feat/avatar_frames`~~ | ~~Contours de profil ornementés~~ — **abandonné** |
| 8 | `feat/social_link_xp_uncapped` | XP de Social Link sans plafond |
| 9 | `feat/leaderboard_friendship_tab` | Onglet Amitié du classement |
| 10 | `feat/badges_reorder_dnd` | Réordonnancement des badges au glisser-déposer |
| 11 | `feat/badge_inspect` | Inspection d'un badge sans l'équiper |
| 12 | `feat/admin_unlock_picker` | Sélection et retrait de déblocages côté admin |
| 13 | `feat/changelog_2_3_pink_ribbon` | Remplissage de la page Nouveautés |
| 14 | `feat/badges_pin_ux` | Badges épinglés : clic vers la fiche, aperçu du déplacement |
| 15 | `feat/aoa_kotone_p5x` | All-Out Attack de Kotone (P5X) et nouveau portrait |
| 16 | `fix/badge_modal_prod` | Le détail d'un badge reprend la modale de la production |
| 17 | `feat/badge_cafe_leblanc` | Badge secret Ko-fi |
| 18 | `perf/aoa_reencode_hd` | Les 33 animations AOA en 1080p au calibre des autres |

---

## 2026-12-23 — 2.3.5 : « Ton année », contours débloquables, fêtes

Mise à jour mineure (décision Hamza) : un bilan de l'année animé, dans le style des jeux
Persona, et de quoi décorer le profil à chaque fête.

### « Ton année » (`profile/year_recap/`)

- `GET /api/user/year_recap?year=` (`api/lib/year_recap.php`) : sa propre année avec la
  session, celle d'un joueur avec `pseudo` ou `code` (même visibilité que `public.php`).
  Années acceptées : 2026 à l'année en cours. Aucune table : tout vient de `game_sessions`,
  `badges_unlocked` et `user_titles`.
- Un onglet par sujet, un jeu par onglet (`recap_data.js` → `MODE_STYLE`) : pas de sélecteur
  de style, le mode choisit. Aucune page pour un chiffre nul, aucun rang au-delà du top 50 %.
- `recap_draw.js` peint, `recap_motion.js` anime. Tout dépend du seul temps `t` : l'écran,
  l'image (page posée, 1080 × 1920) et la vidéo passent par la même fonction. Les décors
  fixes sont mis en cache, seule la couche vivante se recalcule (~2,5 ms par image).
- `recap_video.js` filme le canvas (`captureStream` + `MediaRecorder`) : MP4 si le
  navigateur sait faire, WebM sinon, 8,5 Mo visés pour passer la limite de Discord. En temps
  réel, sans son, rien n'est envoyé au serveur.
- `prefers-reduced-motion` : pages posées d'emblée. La vidéo reste animée, elle est demandée.
- Pages Rareté et Style (`personadle_recap_style()`) : badge et titre les plus rares gagnés
  dans l'année, en part des comptes actifs ; titre et badges portés **aujourd'hui** ; part du
  profil personnalisée, sur sept touches. « Le plus porté » n'est pas calculable pour 2026 : la
  base ne gardait aucun historique. `worn_items` compte à partir de cette version, pour le bilan 2027. Pas de page Rareté au-delà de 50 % de joueurs.
- Pages Amitié, Défis, Expert et Classement (`personadle_recap_social()`, `personadle_recap_ranking()`).
  Amis, défis et classement ne sortent que pour **son propre** bilan : lire celui d'un autre
  renvoie `null`, sinon on publierait le pseudo de son meilleur ami. Le lien le plus fort se
  prend par XP, et disparaît si l'amitié est rompue ou le compte supprimé. Le classement
  suit la page du même nom (victoires en mode normal, ex æquo à la même place) ; la semaine
  en cours n'y compte pas.
- Dix-huit pages au plus : la vidéo est plafonnée à 45 s, chaque page dure un peu moins.
- Coût mesuré en local (5 775 parties) : 10 ms pour le bilan complet, dont 4,7 ms de classement.
- Réseaux (X, Bluesky, WhatsApp, Reddit) : aucun n'accepte d'image par lien, on la copie puis
  on ouvre la publication pré-remplie. Sur téléphone, le partage natif envoie le fichier.
- La carte d'entrée se montre du 20 décembre au 31 janvier, ou avec `?recap=2026`.
- Le bilan ne connaît que les parties enregistrées sur le compte : les parties en invité et
  celles d'avant l'inscription n'y sont pas. La première page donne la date de départ.

### Contours d'avatar débloquables (`profile/frames.js`)

- Vingt-cinq contours animés, trois libres, neuf sans rapport avec une fête. Les autres viennent **avec un badge** : pas de mécanique ni
  de table en plus, une date, une série ou un code événement suffisent. Le choix est rangé
  dans `profiles.settings.avatar_frame`.
- Le serveur ne montre un contour que si le badge est en base (`PERSONADLE_AVATAR_FRAMES`,
  comparé à la liste JS par `tests/avatar_frames.test.js`). L'annonce Discord du jour le cite.
- **Bug corrigé au passage** : la modale ⚙ remplaçait l'objet `settings` entier et effaçait
  tout réglage qu'elle n'affiche pas.

### Badges (migration 059)

`velvet_memories` s'obtient en ouvrant **son** bilan, dès qu'il compte une partie. La route
`year_recap.php` l'accorde elle-même. Le type `recap_opened` répond toujours faux ailleurs :
ni `/badges/unlock` ni la réconciliation ne peuvent le donner.

`silent_night` (24-26 décembre) et `first_dawn` (1-3 janvier), en `played_in_period` : ils
reviennent chaque année et s'accordent côté serveur. La réconciliation des déblocages les
donne aussi à ceux qui ont joué ces jours-là avant la mise en ligne.

Cinq badges sans rapport avec les fêtes, dessinés dans `scripts/festive_art/scenes.mjs` :

| Badge | Condition | Type |
|---|---|---|
| `red_string` | rang 7 de Social Link avec un ami | `social_link_min_rank` |
| `calling_card` | 10 défis d'amis relevés | `challenge_wins_total` (nouveau) |
| `awakening` | 1 victoire Expert dans chacun des 6 modes | `expert_modes_mastered` |
| `wild_card` | victoire dans les 6 modes le même jour | `modes_won_same_day` (nouveau) |
| `top_of_the_ranks` | top 3 d'une semaine, normal ou Expert | `weekly_podium` (nouveau) |

`top_of_the_ranks` est donné par le cron du dimanche (`discord_weekly.php`), avant l'envoi à
Discord. Sans ce cron, personne ne le reçoit, et les podiums passés ne comptent pas. Les
quatre autres sont rétroactifs, par la réconciliation des déblocages.

### Fêtes de décembre 2026 à fin 2027

Une règle pour toutes (demande Hamza : badge, titre et contour par fête) : **jouer** pendant la
fête donne le badge, le badge donne le contour, **gagner dans plusieurs modes** donne le titre
(3 modes pour une fête d'un ou deux jours, 6 au-delà).

| Fête | Dates | Badge | Contour | Titre |
|---|---|---|---|---|
| Noël 2026 | 20-31 déc. 2026 | `christmas_2026` | `jack_frost` | `jack_ho_ho_hee_ho` |
| Nouvel An 2027 | 1-10 janv. 2027 | `new_year_2027` | `daruma` | `joker_new_game_plus` |
| Nouvel An lunaire | 6-20 févr. 2027 | `lunar_new_year_2027` | `lanterns` | `wonder_the_goat` |
| Saint-Valentin | 14 févr. | `valentine_2026` (existant) | `valentine` | `panther_heartbreaker` |
| White Day | 14 mars | `white_day` | `white_ribbon` | `akihiko_three_times_over` |
| Pâques | dimanche et lundi | `easter_2026` (existant) | `easter` | `teddie_egg_hunter` |
| Golden Week | 29 avril-5 mai | `golden_week` (existant) | `sakura` | `ryuji_off_duty` |
| Tanabata | 7 juillet | `tanabata` (existant) | `tanabata` | `yukari_make_a_wish` |
| Halloween | 25-31 oct. | `halloween` | `pumpkins` | `trick_or_hee_ho` |

- **Pas de code événement** : la date se vérifie dans `game_sessions`, donc une mise en ligne après
  Noël récompense quand même ceux qui ont joué. Un code oublié ou publié trop tard aurait privé
  tout le monde. Les trois premières fêtes portent leur année et ne reviendront pas, les autres si.
- Rétroactif aussi pour les fêtes annuelles : qui a gagné dans 3 modes au Tanabata 2026 a son titre.
- Types `played_between` (période datée) et `modes_won_in_period` (modes différents gagnés pendant la
  **même** fête ; l'Expert compte). Une période à cheval sur le Nouvel An est refusée.
- `jack_frost` et `lanterns` passent aux badges de cette année : leurs anciens badges dépendaient de
  codes expirés, personne ne pouvait plus les obtenir.
- L'annonce du matin dit quoi faire pour le titre, et prend un champ d'embed par langue au-delà de
  1024 caractères (`personadle_rewards_fields()`) au lieu de couper le texte.
- Les noms français des titres viennent de la base : ils s'annonçaient en anglais.
- Halloween : badge, contour et titre autour de l'artwork de Jack-o'-Lantern (*Jack Bros.*), fourni
  par Hamza comme celui de Jack Frost.
- Visuels dans `scripts/festive_art/holidays.mjs`, avec les personnages détourés que le jeu affiche.
- Pour 2028 : ajouter les trois lignes datées (Noël, Nouvel An, Nouvel An lunaire).

### Décor de saison (accueil et profil)

Demande Hamza : l'accueil et le profil s'habillent pendant la fête. `js/season.js` choisit la
saison d'après la date de Paris et pose trois couches **derrière** le contenu : une guirlande, une
animation (`js/ambience.js`, déplacé depuis `profile/`), et une mascotte à droite du logo de
l'accueil. Neuf saisons, aux dates des badges, la veille en plus pour les fêtes d'un seul jour.

| Saison | Animation | Mascotte |
|---|---|---|
| Noël | neige | Jack Frost |
| Nouvel An | feux d'artifice | daruma |
| Nouvel An lunaire 2027 | lanternes | chèvre |
| Saint-Valentin | cœurs | Morgana |
| White Day | cœurs blancs | Crow |
| Pâques | œufs | Teddie |
| Golden Week | pétales de cerisier | Ryuji |
| Tanabata | étoiles et étoiles filantes | Yukari |
| Halloween | chauves-souris | Jack-o'-Lantern |

- **Aperçu** : `?season=halloween` sur l'accueil ou le profil, gardé pour l'onglet ; `?season=off`
  l'arrête. Rien n'est débloqué par l'aperçu, le serveur ne lit que les dates des parties.
- Le thème animé choisi par le joueur passe avant l'animation de saison.
- Réglage « Décor des fêtes » (`anim_seasonal`, actif par défaut), appliqué sans recharger.
  Image fixe avec `prefers-reduced-motion`, hormis les guirlandes qui suivent la même règle en SVG.
- Hors saison, `season.js` ne charge ni l'animation ni aucune image.
- Le Nouvel An lunaire est daté 2027 (chèvre) : à refaire en 2028 avec son badge.

### Vivre la fête : neuf ajouts

- **Fête en cours sur le profil** (`profile/holidays.js`, `GET /api/user/holidays`) : ce qu'il y a à
  gagner, l'avancement (« 4 modes gagnés sur 6 ») et les jours restants. Carte masquée hors fête.
  Les dates viennent du catalogue de badges ; `api/lib/holidays.php` ne déclare que la paire
  badge/titre de chaque fête. Appelée après la synchronisation du profil : avant, la session n'est
  pas connue et la carte resterait cachée.
  Elle affiche des miniatures (`profile/badges/thumbs/`, mêmes noms que la 2.4) : les originaux
  coûtaient 300 Ko à chaque visite du profil.
- **Calendrier des fêtes** : septième chapitre du Compendium, avec les mêmes données. Une fête datée
  et finie n'y reste que si le joueur en a gardé quelque chose.
- **Objectif commun** (`power_of_bonds`, type `community_goal`) : 9 000 parties à tous entre le
  15 janvier et le 14 février 2027. Une partie par joueur, par mode et par jour compte (normal et
  Expert à part), sinon un seul joueur le remplirait en rejouant. Badge et contour `bond_threads`
  pour tous ceux qui ont joué. L'annonce Discord du matin donne l'avancement le premier jour, chaque
  lundi, les trois derniers jours et le lendemain. La prod fait 277 parties par jour en décembre 2026,
  soit 8 600 sur la même durée : il faut un petit effort. L'objectif se règle en base :
  `UPDATE badges SET condition_value = 8000 WHERE slug = 'power_of_bonds';`
- **Cadeaux entre amis** (`api/lib/friend_gifts.php`, `GET /api/social-links/gifts`) : un chocolat les
  13 et 14 février (25 XP de Social Link, 50 si c'est réciproque), à rendre les 13 et 14 mars (40, puis 60). Une fois
  par ami et par an ; le White Day n'est ouvert qu'à qui a reçu un chocolat. Le serveur refuse hors
  dates, l'aperçu `?season=valentine` ne montre que le bouton. L'ami le lit dans sa boîte
  (`messages.type = 'gift'`).
- **Ce que chacun porte** (`worn_items`, `api/lib/worn_items.php`) : badges épinglés, titre et contour,
  comptés une fois par **jour joué**. Un échec d'écriture n'empêche jamais d'enregistrer la partie.
  Ne sert à rien d'autre que le bilan 2027. Effacé avec le compte (clé étrangère en cascade).
- **Mascotte cliquable** : elle saute et parle ; au dixième clic, badge secret `hee_ho_friend`.
  Déclaratif, comme les autres badges `manual` : le serveur ne peut pas vérifier des clics.
- **Victoire de saison** : les confettis prennent les emojis de la fête.
- **Résultat partagé** : la première ligne finit par l'emoji de la fête du jour joué.
- **Guirlande sur les six pages de mode**, sans animation ni mascotte, pour ne pas gêner le jeu.

### Thèmes et wallpapers

- Thèmes `silent_night` (neige) et `first_dawn` (pétales), `js/ambience.js` : immobile
  avec `prefers-reduced-motion`, en pause quand l'onglet est caché.
- Visuels générés par `node scripts/build_festive_art.mjs` (Playwright). Jack Frost n'est pas
  redessiné : artwork de *Jack Bros.*, et l'image de Noël déjà au catalogue pour le badge.

### Discord

`api/lib/holiday_voices.php` : douze répliques écrites pour les fêtes de l'année remplacent
celle de la rotation. Pâques se calcule, le Nouvel An lunaire a sa table (jusqu'en 2030).

### Relecture du lot et du code voisin

Dans ce lot :
- `api/user/year_recap.php` : route publique coûteuse, maintenant bornée par IP (60 appels / 15 min).
- `year_recap.js` : le message « vidéo impossible » était effacé aussitôt par `show()`.
- `profile-page.js` : les contours se redessinent quand un badge arrive (`badgesRendered`) ou
  que l'avatar change ; il fallait recharger la page.
- `ambience.js` : un resize garde les particules en place (la barre d'adresse mobile en
  déclenche un à chaque défilement).
- `profile.html` : le script anti-flash ignorait les deux nouveaux thèmes. Sa table est une
  copie de `THEME_COLORS` ; `theme.test.js` compare désormais les deux.
- Le crayon d'édition passe à gauche quand un contour est porté : il couvrait Jack Frost.

- `year_recap.php` : badges, titres, amis et défis suivent l'année **de Paris**. Bornés en UTC, ceux
  gagnés le 1er janvier entre minuit et 1 h tombaient dans le bilan de l'année d'avant.
- `year_recap.php` : les titres sortent en portugais (`titles` a `name_pt`, `badges` non).
- `friends.js` : offrir un cadeau pendant le sondage des 30 s affichait un échec alors qu'il était
  parti ; et celui qui offre voit maintenant son rang monter, le serveur ne prévenant que l'ami.

Déjà sur `develop` :
- `client_errors.php` : le texte venu du navigateur reste dans des blocs de code. Un visiteur
  pouvait faire publier un lien cliquable dans le salon staff.
- `share_result.js` : après un abandon, la réponse était partagée comme une ligne toute verte.
- `gameCore.js` / `bottomNav.js` : la pastille « Jouer » suit la partie finie sur la page même
  (événement `personadle:game-logged`) ; la feuille fermée est `inert`, hors du parcours clavier.

### Angles morts connus

- Le contour se voit sur le profil, le profil public et les cartes à partager, pas encore
  dans la liste d'amis ni au classement.
- Safari n'enregistre pas toujours un canvas : sans `MediaRecorder` compatible, le bouton
  vidéo disparaît.
- Seules les fêtes ont leur miniature ici. Le script vient avec le lot 11 de la 2.4 : le relancer
  après la fusion pour les autres badges.

## 2026-11-09 — CLAUDE.md et les specs d'outillage sortent du dépôt public

Décision Hamza : le guide de l'assistant (`CLAUDE.md`) n'a pas à être public. Il contient
des alias SSH, le nom de la base de prod, et des procédures d'exploitation. Il reste en
**local**, ignoré par git, avec une copie privée dans
`personadle-discord/docs/CLAUDE.personadle.md`. Les deux specs de `docs/superpowers/`
(déjà dans `.gitignore`, mais suivies d'avant) sortent avec lui. La réécriture
d'historique qui suit les retire aussi des commits passés.

`scripts/check-doc-numbers.js` saute les points de synchro de `CLAUDE.md` quand le
fichier est absent (CI, clone neuf), et continue de le tenir à jour sur le poste du
mainteneur. Vérifié dans les deux cas avec `npm run docs:check`. Les références
« cf. CLAUDE.md §… » dans la doc restent ; elles désignent le guide privé.

Au passage : la migration 056 est cochée dans `TODO.md`, et `develop` rattrape le commit
de merge de la release 2.3.4.

---

## 2026-11-09 — Release 2.3.4

Correctifs nés d'un signalement joueur (quête Expert figée, déconnexions) et de l'audit
du même jour : #243 (série en cours dans l'infobulle Expert, filtre AOA), #244 (« se
souvenir de moi » par appareil, **migration 056**), #245 (notes internes plus servies,
« Première partie », profil public traduit), #247 (grille des stats sans demi-ligne vide).
#246 épingle PHPStan et Psalm, dont la version « latest » mettait toute la CI au rouge.

- `CACHE_VERSION` v106 → v107 : `js/gameCore.js`, `css/global.css`, `lang/*.json`, les
  pages de profil et `allOutAttackMode/modeAllOutAttack.js` changent.
- Ligne 2.3.4 dans le README ; les quatre correctifs visibles ajoutés au changelog joueur,
  en FR et en EN.
- **Migration 056 à jouer avant le `git pull` Hostinger**, puis à rejouer juste après (elle
  est rejouable) pour reprendre les jetons émis entre-temps par l'ancien code.
- `schema:check-prod` passé le 2026-11-09 avant la release : aucune dérive.

---

## 2026-11-09 — 2.3.4 : plus de demi-ligne vide dans la grille des stats du profil

Capture d'un joueur (profil, thème Velvet Room, mode sombre) : « Temps joué » et « Série
actuelle » occupaient chacune **une demi-ligne, l'autre moitié vide** (« la boîte se coupe
en plein milieu »). La grille fait 2 colonnes ; la tuile pleine largeur « Première partie »
tombait après un nombre impair de demi-tuiles, et la série, ajoutée en dernier, restait
seule. Même défaut dans la vue du profil d'un autre joueur.

`pairStatTiles()` (`profile/profile-format.js`, pure) : une tuile pleine largeur qui arrive
pendant qu'une demi-tuile attend sa voisine glisse juste après celle-ci ; une demi-tuile
restée seule à la fin passe en pleine largeur. Utilisée par `profile-page.js` et
`profile-view.js` ; `buildStreakItem()` accepte la largeur décidée (`forceFull`), la règle
du palier 5+ restant la valeur par défaut.

Rendu mesuré en local (1280 px) : 4 rangées de deux tuiles et une pleine largeur, aucun
trou ; mobile inchangé (une colonne). `tests/profileFormat.test.js` (+6) rejoue l'ordre
exact de la capture.

---

## 2026-11-09 — CI : PHPStan et Psalm épinglés

Le job « PHP Lint & Tests » est passé au rouge sur **toutes** les PR du jour, y compris
la PR Dependabot #242, qui ne touche aucun fichier PHP. `develop` était vert le 2026-10-21.
La cause : `ci.yml` téléchargeait `releases/latest`. Psalm a sorti sa version majeure 7
(7.0.4 le 2026-11-06, 7.2.0 le 2026-11-09), et son analyse de taint signale désormais du
code inchangé (`TaintedHeader` sur `api/auth/request-reset.php`, et `UndefinedConstant` pour
les constantes définies seulement dans `api/config.php`).

Épinglés : PHPStan **2.2.2** (la version qui passe sur le code actuel) et Psalm **6.20.10**
(dernière 6.x). L'arbitrage laissé ouvert dans `TODO.md` est tranché. Monter de version se
fera dans une PR dédiée, où les nouvelles détections se lisent et se corrigent une par une
plutôt que de bloquer une PR qui n'a rien à voir.

---

## 2026-11-09 — 2.3.4 : notes internes plus servies, « Première partie », profil public traduit

Trois petits correctifs trouvés pendant l'audit du 2026-11-09.

### Le site servait les notes internes du dépôt

Le webroot Hostinger est un clone git : tout le dépôt y arrive. Relevé sur la prod :
`/CLAUDE.md`, `/TODO.md`, `/DEPLOY.md`, `/AMELIORATIONS.md`, `/ROADMAP.md`,
`/expert_mode_content.md`, `/nom`, `/version-all.sh` → **200**. (`.git`, `api/config.php`,
`sql/`, `scripts/` étaient déjà bloqués.) Rien de secret au sens strict — le dépôt est
public — mais procédures d'exploitation, alias SSH et nom de la base n'ont rien à faire
sur le site.

`.htaccess` : `<FilesMatch "(?i)\.(md|sh)$|^nom$|^(?!robots\.txt$|license\.txt$).*\.txt$">`
→ `Require all denied`. Le front ne charge aucun de ces fichiers (le changelog joueur est
un `.html`). Vérifié sur l'Apache de la stack Docker : les notes passent en **403**,
`robots.txt`, `LICENSE.txt`, `sitemap.xml`, les pages et le changelog joueur restent en 200.
`tests/htaccess_fichiers_internes.test.js` applique les vraies règles `<FilesMatch>` du
fichier à 19 noms (bloqués / servis).

### « Première partie — » sur son propre profil

Capture d'un joueur à 256 parties : « First played — ». La date n'était posée qu'à la
**création d'un profil local vierge** (`profile-page.js`) ; la déconnexion vide ce profil,
et un nouvel appareil n'en a pas. Le profil public, lui, lisait déjà
`MIN(played_date)` côté serveur.

`GET /api/user/:id` renvoie désormais `first_game_date` (même requête que
`api/user/public.php`, fusionnée avec le `COUNT(DISTINCT played_date)` déjà présent) et
`pullProfileFromCloud()` la pose dans `stats.firstPlayed`. Absente ou `null` (backend
antérieur, aucune partie) : la valeur locale reste. Vérifié contre l'API locale (null sans
partie, puis la bonne date avec deux parties insérées).

### Profil d'un autre joueur : fonds d'écran en anglais

En français : « 7 wallpapers unlocked » (anglais codé en dur) sous « Fonds d'écran à
débloquer » — le titre de SON propre profil. Nouvelles clés `profile.wallpapers_view_title`,
`profile.wallpapers_view_count` (`{{count}}`), `profile.view_nothing_yet`, 6 langues ; la
vue remplace le titre de la carte. `tests/profile_view_i18n.test.js`.

Non retenu : « ← Mon profil » affiché à un visiteur déconnecté. Un invité a bien sa
propre page profil, le lien n'est pas faux.

### Reste à reproduire

Signalé par Hamza : sur le profil d'un ami « avec style et couleur », le fond ne se voit
pas et la carte s'arrête à mi-page. Non reproduit en local (les thèmes ne changent que la
couleur d'accent) : il faut le pseudo concerné ou une capture.

---

## 2026-11-09 — 2.3.4 : « Se souvenir de moi » par appareil, fin des déconnexions silencieuses

Même signalement que la quête Expert (ci-dessous) : « deux fois, j'ai été déconnecté
automatiquement ; les modes s'étaient remis à zéro, je les ai rejoués sans m'en rendre
compte, puis je me suis reconnecté ».

### La cause

Un **seul** jeton « se souvenir de moi » par compte (`users.remember_me_hash`) :

- chaque connexion l'**écrasait** → se connecter sur le téléphone invalidait le PC ;
- chaque restauration de session le **faisait tourner** → deux onglets qui restauraient en
  même temps (les 6 modes ouverts d'un coup, par exemple) : le premier rotait, le second
  présentait l'ancien jeton, ne trouvait rien et **effaçait le cookie**.

Sur Hostinger, la session PHP expire vite (fichiers de session nettoyés par l'hébergeur) :
c'est donc le jeton qui maintient la connexion, et le perdre déconnecte. En invité, la
graine du tirage passe de l'id du compte à un id anonyme (`getPlayerSeedId()`) : **autres
cibles du jour**, d'où les modes « remis à zéro ». Ces parties d'invité sont ensuite
versées dans le compte à la reconnexion (file `pendingSessions`), avec une cible que
l'anti-triche ne reconnaît pas.

### Le correctif

Table `remember_tokens` (migration **056**), une ligne par appareil, logique dans
`api/lib/remember_tokens.php` :

| Règle | Pourquoi |
|---|---|
| Un jeton par connexion « se souvenir de moi », 30 jours | un appareil ne touche plus aux autres |
| Rotation seulement au-delà de **24 h**, l'ancien reste valable **2 min** | deux onglets simultanés ne se déconnectent plus |
| « Se déconnecter » ne révoque que **cet** appareil | le téléphone reste connecté quand on quitte le PC |
| Changer de mot de passe révoque **tous** les appareils | geste de sécurité |
| Au plus **10** appareils par compte, les plus anciens sautent | pas de table qui gonfle |
| Dates calculées par la base (`NOW() + INTERVAL ?`) | fuseau PHP et fuseau MariaDB n'ont plus à coïncider |

La migration **recopie les jetons encore valides** de `users` : les joueurs connectés au
déploiement ne sont pas déconnectés. Les colonnes `users.remember_me_*` restent (plus
lues, vidées au changement de mot de passe), à retirer dans une version ultérieure.
Décocher « se souvenir de moi » ne mémorise rien sur cet appareil, mais ne révoque plus
ceux des autres.

### Vérifié

- `tests/php/RememberTokensTest.php` (10) : deux appareils coexistent, pas de rotation
  d'un jeton récent, rotation + fenêtre de grâce, révocation d'un seul appareil / de tous,
  jeton expiré, compte supprimé, jeton malformé, plafond de 10, **reprise des anciens
  jetons par la migration** (le test applique la 056 sur la base, rejouable).
- `PasswordResetTest` : le changement de mot de passe révoque tous les appareils.
- Parcours HTTP réel sur la stack Docker (deux contextes de navigateur, session PHP
  supprimée pour simuler l'hébergeur) : PC encore connecté après la connexion du
  téléphone ; deux onglets simultanés connectés ; déconnexion du PC sans effet sur le
  téléphone.
- PHPUnit complet (418) · PHPStan niveau 5 sans erreur.

### Release

**Jouer la 056 AVANT le `git pull` Hostinger** (checklist « Bloquant release » de
`TODO.md`) : sans la table, la restauration échoue en silence (`user: null`) et tout
joueur dont la session PHP a expiré est déconnecté.

---

## 2026-11-09 — 2.3.4 : la quête Expert « 15 d'affilée » avance de nouveau

Signalement joueur (Zaiko2302) : en All-Out Attack et en Musique, la quête « Gagne 15
parties d'affilée du premier coup » **n'avançait plus**. Ses pistes : un changement de
filtre en Musique, et deux déconnexions automatiques.

### Ce que disaient ses données (lecture seule en prod, 2026-11-09)

| Mode | Série en cours | Record | Affiché |
|---|---|---|---|
| All-Out Attack | **11** | 12 | 12 / 15, figé depuis le 20/10 |
| Musique | **3** | 5 | 5 / 15 |
| Personae | 3 | 15 | débloqué |

Il progressait, **l'affichage ne bougeait pas**.

### Cause 1 — l'infobulle montrait le record, pas la série en cours

Depuis le 2026-09-01, `personadle_count_consecutive_perfects()` renvoie le **maximum
historique**, à juste titre : un déblocage doit être définitif (cf. CLAUDE.md §7,
« Condition de déblocage non monotone »). Mais `personadle_expert_progress()` s'en
servait aussi comme `current`, donc comme progression affichée. Après une série cassée,
le compteur restait figé jusqu'à ce que la nouvelle série **dépasse** l'ancienne. Le test
`testProgressNeverGoesBackwards` protégeait ce comportement comme une qualité.

**Correctif** : `personadle_consecutive_perfect_runs()` rend `['current', 'best']` en un
seul balayage. `personadle_expert_progress()` renvoie `current` (série en cours, peut
retomber à 0) **et** `best` (record, seul juge du déblocage). Pour les deux autres types
(cumul à vie, meilleure journée), `best = current`.

Côté client (`buildExpertTooltip`, `js/gameCore.js`) : la barre et le compteur suivent
`current` ; une ligne « Record : N d'affilée » s'ajoute quand `best > current` ; un rappel
dit que **toutes les parties comptent, Rejouer compris** (décision Hamza du 2026-11-09 :
la règle reste, on l'affiche). Un serveur sans `best` (front servi avant l'API) affiche la
progression reçue, sans record. L'admin (onglet Expert) montre aussi le record.

### Cause 2 — en All-Out Attack, la partie relancée par un filtre n'était jamais enregistrée

Le rappel d'`initFilterMenu()` recopiait `resetGame()` à la main… sans `startGame()`.
Après une partie terminée, la nouvelle partie gardait l'identifiant de la précédente :
`isGameLogged()` restait vrai, et sa victoire ne partait **jamais** (ni session, ni
stats, ni série, ni quête). Il appelle désormais `resetGame()` (cible du jour re-tirée
dans le nouveau pool, comme avant), qui arme une nouvelle partie. Les cinq autres modes
passaient déjà par leur reset.

### Cause 3 — les déconnexions : lot à part

Un seul jeton « se souvenir de moi » par compte, roté à chaque restauration : un
deuxième appareil (ou deux onglets) déconnecte l'autre, et en invité la cible du jour
change. Corrigé dans l'entrée ci-dessus (migration 056).

### Fichiers

- `api/lib/condition_check.php` — `personadle_consecutive_perfect_runs()` ;
  `personadle_count_consecutive_perfects()` en devient un raccourci (`best`), inchangé
  pour les badges et titres.
- `api/lib/expert_unlocks.php` — `current` / `best`, déblocage sur `best`.
- `js/gameCore.js`, `css/global.css` — infobulle (`.expert-tooltip-best`, `.expert-tooltip-hint`).
- `allOutAttackMode/modeAllOutAttack.js` — le filtre passe par `resetGame()`.
- `lang/*.json` — `ui.expert_best_run`, `ui.expert_cond_consecutive_hint` (6 langues).
- `admin/admin.js`, `js/api.js`, `api/user/expert_status.php` — `best` affiché et documenté.

### Tests

- `tests/expert_serie_en_cours.test.js` (6) — barre sur la série en cours, record seulement
  s'il dépasse, rappel Rejouer, rien de tout ça sur une condition cumulative, compatibilité
  sans `best`.
- `tests/filter_change_rearms_game.test.js` (7) — dans les 6 modes, le filtre passe par le
  reset du mode ; AOA ne re-tire plus la cible à la main.
- `tests/php/ExpertUnlocksTest.php` — `testProgressNeverGoesBackwards` remplacé par
  `testProgressShowsTheCurrentRunButNeverLosesTheRecord` ; séries en cours / record ;
  `best = current` sur les conditions cumulatives.

### Angle mort connu

Changer de filtre **pendant** une partie l'abandonne sans l'enregistrer, dans les six
modes : on peut esquiver une partie ratée et garder sa série. C'est l'« étape B
anti-triche » (avertissement + partie comptée comme abandonnée), prévue en 2.4.

---

## 2026-10-21 — Hotfix sécurité : PHP2Shell mitigé, et une fuite d'identifiants fermée

Deux failles critiques du **moteur** PHP sont publiées ce jour (PHP2Shell, CVE-2026-109618 et
CVE-2026-109619) : deux *use-after-free* exploitables en **exécution de code à distance non
authentifiée**. Elles sont atteintes pendant que PHP parse la requête, donc **avant** qu'une
seule ligne de `api/` ne s'exécute — notre code n'y change rien. Cloudflare a observé des
tentatives dès 07:43 UTC, soit avant même la publication du correctif à 14:00 UTC.

En auditant la prod pour mesurer l'exposition, on a trouvé **une seconde fuite, sans rapport
et plus grave** : les identifiants de la base de production étaient servis en clair.

### Pourquoi une règle `.htaccess` et pas une mise à jour de PHP

Les correctifs sont dans PHP 8.2.35 / 8.3.36 / 8.4.27 / 8.5.12. Relevé sur le serveur le jour
même : **aucune version proposée par Hostinger n'est à jour** — 8.2.34, 8.3.35, 8.4.26 et
8.5.11, toutes buildées le 30/09. Changer de version dans hPanel ne corrige donc rien, et
monter en 8.3 rouvrirait au passage le bug de collation de la 2.2.6 (§7 du CLAUDE.md).

Un `.user.ini` ne servirait à rien non plus : l'hébergeur a vidé `user_ini.filename`, les
fichiers ne sont **jamais lus**. Vérifié avant d'en écrire un.

`session.upload_progress.enabled` est déjà à `Off` en prod, ce qui atténue une partie de la
109618 — mais Sansec est explicite : ce réglage seul ne suffit pas, la fuite mémoire fonctionne
même sans `session_start()`.

Reste donc un seul levier : **tous les exploits connus passent par une requête
`multipart/form-data`**. Audit du dépôt : **zéro** `$_FILES`, **zéro** `FormData`, **zéro**
`enctype` sur 2157 fichiers suivis — tout passe en JSON via `js/api.js`. Refuser le multipart
ne coûte aucune fonctionnalité.

### Le piège qui a failli rendre la mitigation inutile

La première version de la règle était un `RewriteRule ... [F]` dans le `.htaccess` de la
racine. Mesure avant correction :

| Requête | Attendu | Obtenu |
|---|---|---|
| `POST` multipart sur `/` | 403 | 403 ✅ |
| `POST` multipart sur `/api/auth/login` | 403 | **400** ❌ |

Un 400 signifie que **PHP a parsé le corps de la requête** : la mitigation était contournée
exactement là où elle compte. Cause : les règles `mod_rewrite` d'un `.htaccess` de sous-dossier
**écrasent** celles du parent, elles ne s'héritent pas. `api/` a le sien — comme 13 de ses
sous-dossiers. La règle de la racine ne couvrait donc que la racine, c'est-à-dire le seul
endroit où aucun PHP ne tourne.

Corrigé par un filtre `SetEnvIfNoCase` + `Require not env`, qui relève de l'autorisation et
**s'hérite**, lui, dans tous les sous-dossiers. La règle `rewrite` est conservée en second
rideau, et doublée dans `api/.htaccess` au cas où LiteSpeed traiterait l'héritage autrement.
Dupliquer la règle dans les 14 `.htaccess` a été écarté : le quinzième dossier l'oublierait en
silence, exactement le piège déjà documenté au §7.

### La fuite d'identifiants (trouvée en auditant, sans rapport avec la CVE)

`git status` du webroot de prod — le webroot est un clone git, donc tout fichier étranger s'y
voit — a sorti un seul fichier hors git : `api/config.php.bak-20260909`.

`GET https://personadle.net/api/config.php.bak-20260909` renvoyait **HTTP 200** et le source
PHP en clair : `DB_NAME`, `DB_USER` et le mot de passe de la base de **production**. Aucun
exploit nécessaire, juste l'URL.

Cause : `api/.htaccess` ne refuse que les noms **exacts** `^(config|bootstrap)\.php$`. Une
copie ne matche pas, et un `.php` que PHP n'exécute pas est du code source en texte brut.

- **Fuite fermée immédiatement** : fichier déplacé hors du webroot vers
  `~/backups_hors_web/` (déplacé et non supprimé — la fuite s'arrête, le backup est conservé).
  L'URL renvoie 404, le site répond normalement.
- **Correction de fond** : une règle de la racine refuse désormais le **motif** et non un nom
  précis — tout nom contenant `.php.` ou terminé par un suffixe de sauvegarde
  (`.bak`, `.old`, `.orig`, `.save`, `.swp`, `~`…, avec une queue numérique optionnelle).
  Vérifié : sur 2157 fichiers suivis, **0** matche cette règle, donc aucun asset servi ne peut
  être refusé par erreur.

### Vérification

Matrice de requêtes réelles contre la stack Docker (Apache), pas une lecture du fichier :

| Requête | Attendu | Obtenu |
|---|---|---|
| `GET /` | 200 | 200 |
| `GET /css/global.css` · `/js/api.js` | 200 | 200 |
| `POST` JSON `/api/auth/login` | 401 | 401 |
| `GET /api/titles/` | 401 | 401 |
| `POST` multipart `/` | 403 | 403 |
| `POST` multipart `/api/auth/login` | 403 | 403 |
| `POST` multipart `/api/user/stats` | 403 | 403 |
| `POST` multipart `/api/friends/` | 403 | 403 |
| `GET` leurres `config.php.bak-20260909`, `config.php.old`, `api.js.bak`, `gameCore.js~` | 403 | 403 |

Le log Apache confirme le point essentiel : `authz_core ... client denied by server
configuration`, donc le refus tombe **avant** l'invocation de PHP, pas dedans.

E2E : **316 passés, 1 échec**, sur base vierge. L'échec (`profile_atelier.spec.js:459`, copie
presse-papiers) est **pré-existant** — la même suite sans la modification, sur base vierge
également, échoue sur exactement le même test. Il passe isolé : c'est l'écriture presse-papiers
qui réclame le focus du document, perdu sous charge parallèle.

### Angles morts connus

- **La mitigation n'est pas un correctif.** Tant qu'Hostinger n'aura pas déployé 8.2.35, le
  moteur reste vulnérable ; on ne ferme que le chemin d'exploitation connu. À surveiller avec
  `ssh hostinger-personadle php -v`, et **retirer les deux règles multipart** une fois la
  version patchée servie — sinon elles produiront un 403 incompréhensible le jour où on
  ajoutera un vrai upload.
- **Le mot de passe de la base a été exposé** pendant une durée inconnue (fichier daté du
  2026-09-09). Aucune trace d'intrusion : `git status` du webroot est propre, aucun `.php`
  modifié depuis 10 jours, aucun fichier déposé. `DB_HOST` vaut `localhost`, donc la base n'est
  pas joignable de l'extérieur sans un autre point d'appui. **La rotation du mot de passe reste
  à faire** (hPanel + `api/config.php`) : décision de Hamza, hors périmètre de ce hotfix.
- **Les logs d'accès ne sont pas lisibles en SSH** sur le mutualisé (§10) : impossible de
  confirmer ou d'exclure des tentatives par les logs. L'intégrité a donc été établie autrement,
  par l'état git du webroot.
- La suite E2E **n'est pas idempotente** entre deux exécutions sans `docker compose down -v` :
  les tests écrivent en base et un second run voit des badges déjà accordés. Et l'enchaîner
  trop souvent déclenche le rate-limit du `globalSetup` (429, table `rate_limits`). Constaté en
  établissant la baseline, à traiter dans son propre lot.
---

## 2026-09-30 — Hotfix 2.3.3 : le bouton Rejouer avait disparu de Classique

Signalé par Hamza : en Classique, gagné ou perdu, normal ou Expert, plus aucun moyen de
relancer une partie. **Régression introduite par la 2.3.2**, par le correctif `hidden`
lui-même.

### Ce qui s'est passé

`modeClassique.js` ajoutait `.hidden` à `.input-row` dans ses **trois** fins de partie. Or
`#resetButton` — le bouton Rejouer — vit **dans** cette rangée.

Tant que `.hidden` n'était défini nulle part globalement, ces lignes ne faisaient rien et
personne ne les avait remarquées. La règle `[hidden], .hidden { display: none !important }`
livrée en 2.3.2 les a rendues vraies.

Deux aggravations :

- **rien ne retire jamais la classe** — une fois masquée, la rangée ne revient pas de la
  partie : le joueur est bloqué jusqu'au rechargement complet de la page ;
- **aucun des cinq autres modes** ne masque sa rangée de saisie. Classique était le seul, et
  seulement par du code mort.

### Pourquoi la vérification de la 2.3.2 ne l'a pas vu

Le rayon d'action de la règle avait pourtant été mesuré page par page sur la production
avant de l'écrire — mais sur des pages **fraîchement chargées**. L'état « partie terminée »
n'est jamais atteint par un simple `goto` : la régression était hors de portée de la mesure.

C'est une lacune de méthode, pas de malchance : une règle CSS globale doit être éprouvée sur
les **états** de l'application, pas seulement sur ses pages au chargement.

### Le correctif

Les trois lignes retirées. Sans effet fonctionnel : le code neutralise déjà les contrôles
juste au-dessus (`textbar.disabled`, `pointer-events: none` sur Valider, Give Up grisé).
Masquer la rangée en plus n'apportait rien et coûtait le Rejouer. Classique se comporte de
nouveau comme les cinq autres modes.

### Vérifications

- `tests-e2e/classic_replay_button.spec.js` — **nouveau**. Joue une partie jusqu'à
  l'abandon, puis vérifie que Rejouer est visible, **réellement cliquable**
  (`elementFromPoint`, parce qu'un bouton « visible » peut être recouvert ou à zéro pixel),
  et qu'un clic relance bien une partie. Deux largeurs, plus le parcours complet.
- `CACHE_VERSION` v105 → **v106**. Le JS est servi en *network-first*, donc le correctif
  arrivait de toute façon ; le bump est là par principe de release.

### Angle mort connu, pas corrigé ici

`prod_smoke.sh` (serveur maison) a trouvé un **débordement horizontal de 14 px sur la page
profil** à 390 px, et 13 px à 480 px. Réel, antérieur, sans rapport avec ce hotfix — traité
séparément pour que ce lot ne contienne que la régression.

---
## 2026-09-27 — Release 2.3.2

Sortie de ce qui s'était accumulé sur `develop` depuis la 2.3.1. **Aucune migration à
jouer** : la prod est déjà à la 055, et ce lot n'ajoute aucun fichier SQL. `schema:check-prod`
passé avant le merge — « aucune dérive : colonnes et contraintes UNIQUE conformes ».

### Contenu

- **Classique sur téléphone** — Indice et Abandon côte à côte, le champ de réponse remonte de
  170 px (le correctif de la 2.3.1 n'en avait réglé que 46).
- **`[hidden]` et `.hidden` enfin honorés** — le bouton « Supprimer mon compte » en double sur
  la page profil, et une pastille de notification vide sur l'icône Amis, sur les huit pages.
- **Discord** — le quotidien passe de 8 à **39 voix** ; le récap du dimanche montre les
  portraits du podium et les trois amitiés les plus fortes ; les deux crons savent poster dans
  un salon forum, avec repli automatique.
- Documentation : la conversion d'un salon texte en forum est impossible (Discord la refuse),
  et l'index des commandes d'exploitation.

### Cache

`CACHE_VERSION` v104 → **v105**. Le service worker sert le CSS et le JS en *network-first*,
donc la feuille corrigée arrivait de toute façon ; le bump est là pour les images et les sons,
qui sont en *cache-first* — et parce qu'un joueur déjà venu est le seul que ça concerne.

### Ce que la release NE contient pas

Les commandes `/statut`, `/annonce`, `/sync` et le passage du salon du quotidien en lecture
seule ne sont **pas** dans ce lot : ils vivent dans le dépôt `personadle-discord` et sur le
serveur maison, déjà déployés. Seuls les crons Discord sont hébergés ici.

---
## 2026-09-27 — Ce qui est marqué caché est enfin caché

Retour de Hamza : « en bas de la page profil il y a le bouton pour supprimer le profil, il
doit être dans réglages ». Il **y est** depuis le 2026-09-16 — le bouton de la page n'est
qu'un relais, marqué `hidden`. Il était simplement **repeint**.

### La cause, et pourquoi elle a frappé deux fois

`[hidden]` n'est `display: none` que dans la feuille du **navigateur**. N'importe quelle règle
d'auteur posant un `display` la bat, même une règle qui ne visait pas cet élément. Et `.hidden`
n'était défini **nulle part globalement** : `compendium.css`, `friends/friends.css`,
`leaderboard.css` et `settings-modal.css` l'avaient chacun rustiné dans leur coin — quatre
correctifs locaux pour une règle manquante, et `leaderboard.css` portait même un commentaire
décrivant le piège.

Deux bugs mesurés en production, même cause :

| | Où | Depuis quand c'est visible |
|---|---|---|
| `#deleteAccountBtn` « Supprimer mon compte » | page profil, **≤ 480 px** | `.btn-danger { display: flex }` dans la media query de cible tactile |
| `#navFriendsBadge` pastille rouge **vide** 21×15 px | icône Amis de la barre du bas, **les 8 pages**, toutes largeurs | `.nav-badge { display: flex }` contre un `.hidden` inexistant |

Le second n'avait été signalé par personne et touchait pourtant **tous les joueurs sur toutes
les pages** : une pastille de notification vide, en permanence.

### Le correctif

Une règle, dans `css/global.css` §0, avant tout le reste :

```css
[hidden],
.hidden {
  display: none !important;
}
```

`!important` est assumé : c'est la seule façon de gagner contre une règle d'auteur plus
spécifique, et c'est exactement ce que font normalize.css et HTML5 Boilerplate pour cette
raison précise.

**Le rayon d'action a été mesuré avant d'écrire la règle**, page par page sur la production :
**9 éléments concernés, tous les 9 sont ces deux bugs**. Après injection de la règle, 0 élément
fantôme sur les 9 pages, et le **nombre d'éléments interactifs est identique partout** — rien
de légitime ne disparaît. La page profil raccourcit de 88 px : le bouton et sa marge.

Vérifié aussi que la règle ne casse rien : les **13** endroits du code qui écrivent un `display`
inline (`victoryBox`, `quoteHint`, `rulesModal`…) n'utilisent pas `.hidden`, ils partent d'un
`style="display:none"`. Un `!important` sur `.hidden` les aurait figés — ce n'est pas le cas.

### Vérifications

- `tests-e2e/hidden_is_hidden.spec.js` — **nouveau**. 36 cas (9 pages × 4 largeurs) qui
  interdisent la **classe entière** de bug plutôt que de nommer les deux coupables : aucun
  élément portant `.hidden` ou `[hidden]` ne doit se peindre. Un futur `display:` posé sans y
  penser sur un sélecteur large le fera échouer, et c'est le but. Plus un cas nommé pour le
  bouton de suppression, à cinq largeurs, qui vérifie aussi qu'il **reste dans le DOM** — il
  porte la logique de suppression et sert de relais aux ⚙ Paramètres.
- 390 et 480 px sont dans la liste parce que c'est là que le bouton apparaissait ; 481 px y est
  pour que le test distingue les deux côtés de la borne.
- Aucun test unitaire ne pouvait attraper ça : la classe était bien posée, le DOM était juste,
  c'est la peinture qui désobéissait. Il fallait un vrai navigateur et une vraie cascade.

### Le doublon, précisément

Hamza a précisé : « il est dans le modal mais aussi en bas de la page profil, donc en double,
faut garder que celui dans modal ». C'est exactement ce que fait ce correctif — et rien de plus :
le bouton de la page était déjà `hidden`, il redevient invisible ; celui de la modale
(`#smDeleteAccount`) ne change pas.

**Le relais reste dans le DOM à dessein.** La modale ⚙ Paramètres ne refait pas la logique de
suppression : elle appelle `window._personadleDanger.deleteAccount`, qui fait
`deleteAccountBtn.click()` (`profile/profile-page.js:1053`). C'est le seul risque du correctif,
donc il a été contrôlé contre la production plutôt que supposé : avec la règle appliquée, le
relais **reçoit toujours le clic**, et le comportement est **identique** avec et sans elle. Un
`.click()` sur un élément en `display: none` fonctionne. Un test E2E garde cet invariant — si
quelqu'un remplace un jour le relais par un vrai bouton, il échouera.

Mesuré aussi, pour être sûr qu'on ne retire pas la capacité : dans la modale, en mobile
(390×844, 390×667, 360×640), « Supprimer mon compte » est bien atteignable après défilement du
panneau — non recouvert par le pied collant, et `elementFromPoint` renvoie le bouton lui-même.

### Notes

- **Pas de bump de `CACHE_VERSION`** : le service worker sert le CSS en *network-first* avec
  `cache: "reload"` (cf. `sw.js`), donc la feuille corrigée arrive sans purge de cache.
- Les quatre règles `.hidden` locales sont **gardées** : redondantes, plus précises, et encore
  vraies si une page cessait un jour de charger `global.css`. Les deux commentaires qui
  affirmaient que « `.hidden` n'est pas une classe utilitaire globale » sont corrigés — ils
  seraient devenus trompeurs.
- Prettier voulait reformater `global.css` au passage (l'alignement des tokens de couleur n'y
  avait jamais été soumis). Reformatage écarté : du bruit sans rapport dans un correctif.

---
## 2026-09-26 — Classique : Indice et Abandon côte à côte sur mobile

Retour de Hamza : « la correction visuelle (pas besoin de scroller pour la réponse en
Classique) ne s'affiche pas pour les autres, mais moi ça marche ».

### Ce n'était pas un problème de cache

Première hypothèse, écartée par la mesure : la prod sert bien le bon CSS
(`padding-top: 60px`, `Cache-Control: no-cache`), `sw.js` est en v104, et le service
worker est en *network-first* sur le CSS avec `cache: "reload"`, `skipWaiting()` et
`clients.claim()`. Le correctif de la 2.3.1 est donc **déjà actif pour tout le monde**.

⚠️ Au passage, un relevé initial donnait `padding-top: 70px` et un champ de réponse
introuvable : l'URL interrogée était `classique.html`, qui n'existe pas — le fichier est
`classiqueMode.html`. C'était la page 404 qui était mesurée. Toute mesure de mise en page
doit vérifier qu'elle tape la bonne URL avant de conclure.

### Le vrai coupable : 154 px, pas 46

Le correctif de la 2.3.1 ne valait que **46 px** (`padding-top` 96 → 60). L'essentiel de
l'écart était ailleurs.

`.hint-giveup-row` (global.css §8) est une rangée `flex` en `flex-wrap: wrap`, et
**Classique est le seul mode à y mettre deux blocs** — les cinq autres n'ont que le bloc
Abandon, d'où l'absence du symptôme ailleurs.

Mesuré en production à 390 px : chaque bloc fait **229 px** de large, soit 478 px avec le
gap pour 380 px disponibles → la rangée passe à la ligne et occupe **292 px** de haut au
lieu de 136. Le champ de réponse démarrait à 894 px, contre 748 px en Émoji : Classique
était le mode où il fallait scroller le plus loin pour répondre.

Et ce ne sont pas les images qui débordent (173 px) mais le `padding: 12px 20px` de
`.link-wrapper` (global.css:165), qui ajoute 40 px de large à chaque bloc.

### Le correctif

Rogner ce padding et descendre l'image de 70 à 60 px : bloc à 176 px, deux blocs + gap =
364 px, ça tient jusqu'à 375 px de large. Le sélecteur `.hint-giveup-row` n'existe que dans
`classiqueMode.html`, donc la règle ne peut rien casser ailleurs.

**Gain mesuré : 170 px.** Le champ de réponse passe de 894 à 724 px — Classique devient le
mode où il est le plus haut, **devant** Émoji (748 px). La cible tactile reste à 160×80 px,
loin au-dessus des 48 px de CLAUDE.md §7, et aucun débordement horizontal n'apparaît.

### Ce qui n'est pas réglé, et pourquoi

Il reste **129 px de scroll à 390×844**. Ils viennent de `.personadle-box` (313 px) et du
logo, partagés par les six modes. Aucun des six ne tient sur un écran de téléphone
aujourd'hui — Émoji, le meilleur, demandait déjà 152 px de scroll avant ce lot. Les toucher
serait une refonte du gabarit commun, pas un correctif, et changerait les six modes d'un
coup.

### Vérifications

Docker Desktop étant à l'arrêt, la suite E2E n'a pas pu tourner localement. La preuve a été
faite autrement, et plus directement : **la prod EST l'état non corrigé**. Les invariants du
test, exécutés contre elle puis contre elle avec le correctif injecté :

| | 360 px | 390 px | 412 px | 480 px | écart vs Émoji |
|---|---|---|---|---|---|
| prod telle quelle | échec | échec | échec | échec | 146 px (seuil ≤24) |
| prod + correctif | OK | OK | OK | OK | −24 px |

- `tests-e2e/classic_mobile_layout.spec.js` — second `describe` ajouté : côte à côte, ordre
  gauche→droite, pas de débordement horizontal, cible tactile ≥48 px, et le champ de réponse
  jamais plus bas que dans un mode de référence. Le seuil est relatif à Émoji et non figé à
  « 724 px », qui casserait au premier changement de contenu.
## 2026-09-26 — Discord : le quotidien peut vivre dans un salon forum

Première pièce du remaniement validée par Hamza. Un fil par jour sous l'annonce :
aujourd'hui un score posté par un joueur se perd entre deux messages du bot ; dans un fil,
il **répond** à quelque chose. C'est la seule idée de la liste qui ne demandait aucune
ligne de code — le webhook accepte déjà `thread_name`.

### Le piège : le type du salon est une dépendance invisible

Un webhook ne peut **pas** poster dans un salon forum sans `thread_name`, et ne peut pas
poster dans un salon texte **avec** : Discord renvoie 400 dans les deux cas. Le jour où
`🎲┃daily-personadle` est converti, un cron qui l'ignore s'arrête net — et le rendez-vous
quotidien devient muet sans que personne ne soit prévenu. Déjà vécu du 9 au 19 septembre
pour une autre raison (clé fausse) : dix jours de silence.

Donc pas de simple paramètre, mais un **repli automatique dans les deux sens** :
`personadle_discord_post_thread()` essaie la forme attendue et, sur un 400, réessaie
l'autre **une fois**. Le salon peut être converti — ou reconverti — sans toucher au code.
`DISCORD_DAILY_FORUM` n'économise plus qu'un aller-retour dans le cas courant, et le cron
fonctionne même si la constante ment.

Quand le repli sert, un `warning` le dit dans Admin → Logs : sinon la constante resterait
fausse indéfiniment et chaque envoi coûterait deux appels en silence.

Ce qui n'est **pas** réessayé : 401, 404, 429, 500. Ceux-là ne sont pas un problème de
type de salon, et réessayer ne ferait que doubler l'échec en brouillant le log.

### Le weekly aussi, et c'est ce qui aurait cassé

`DISCORD_WEEKLY_WEBHOOK` est **absent du `config.php` de prod** (vérifié) : le récap du
dimanche part donc dans le salon du quotidien, par le repli prévu. Convertir ce salon en
forum aurait tué le rendez-vous hebdomadaire — et une fois par semaine, c'est long à
remarquer. Le weekly passe par le même helper, avec un nom de fil par semaine ISO
(`🏆 Semaine 39/2026 — top 3`).

Il ne suit la constante que s'il n'a pas de webhook à lui : le jour où Hamza lui donne son
propre salon, les deux réglages redeviennent indépendants.

### Nom des fils

La **date d'abord** (`🎲 26/09/2026 — Yukari Takeba`) : dans un forum on cherche le jour,
pas le personnage — le nom de la voix est déjà dans le message. Tronqué à 100 caractères,
la limite de Discord, sans quoi c'est la requête entière qui est refusée à 6 h du matin.

### Corrigé au passage

Le commentaire de rotation du quotidien parlait encore de « 8 jours » et d'un « cycle de
48 jours » — faux depuis le passage à 39 voix (117 jours). La contrainte « jamais un
multiple de 7 » y est maintenant écrite, puisque c'est elle qui a dicté le nombre.

### Vérifications

- `tests/php/DiscordForumThreadTest.php` — **nouveau**, 12 cas. Le poster est injecté,
  donc les deux sens du repli sont réellement exercés : c'est de la logique qu'on ne
  déclenche jamais à la main, il faudrait convertir un vrai salon Discord pour la voir
  passer. Couvre aussi 204 (succès sans `?wait=true`), le double échec qui doit remonter,
  et un `thread_name` déjà présent dans le payload qui ne doit pas gagner.
- **32 tests verts** (Discord + weekly) exécutés sur PHP 8.2.33.

⚠️ Docker Desktop étant à l'arrêt, la suite PHP complète n'a pas pu tourner localement, et
elle n'a **pas** été lancée sur le serveur de production : `DatabaseIntegrationTest` s'y
connecterait à la base de prod. C'est la CI qui la couvre.

### ⚠️ Rectification du même jour : la conversion est impossible

Cette entrée disait « convertir `🎲┃daily-personadle` en salon forum (Discord : Modifier le
salon → Type) ». **Ça n'existe pas.** Vérifié contre l'API :

```
PATCH /channels/1547307604462538783  {"type": 15}
→ 400  code 50035  "type": "Value must be one of (0, 5)."
```

Un salon texte ne peut devenir que **texte (0) ou annonces (5)**. Un forum se crée, il ne se
convertit pas — ce qui impliquerait un salon neuf, donc un **nouveau webhook**, une nouvelle
valeur de `DISCORD_DAILY_WEBHOOK` en production, et l'abandon de l'historique du salon actuel.

**Décision de Hamza :** on garde le salon, mais **en lecture seule** — on suit le rendez-vous,
on en parle ailleurs. Appliqué côté Discord : `@everyone` privé d'écriture **et de fils**
(ouvrir un fil est une façon d'écrire dans le salon), `👑 Fondateur` explicitement autorisé.
Le trou trouvé au passage : le rôle Membres était déjà privé d'écriture, mais pas `@everyone`
— un arrivant qui n'avait pas encore accepté les règles pouvait donc écrire.

Le réglage vit dans `setup/permissions_fix.mjs` du dépôt `personadle-discord`, pas dans un
appel d'API perdu : posé à la main, il serait effacé au prochain passage de ce script.

**Le code de ce lot reste en place et n'est pas à défaire** : il se replie tout seul sur un
salon texte (un seul appel HTTP), ne coûte rien, et servira tel quel si un vrai salon forum
est créé un jour. Vérifié en production le 2026-09-26 : **un webhook n'est pas soumis aux
surcharges de permission du salon** — message de test envoyé par le webhook du quotidien dans
le salon verrouillé (HTTP 200) puis supprimé (HTTP 204). Le rendez-vous quotidien ne risque
rien.

Rien à faire côté `api/config.php` : `DISCORD_DAILY_FORUM` reste absent, donc faux, ce qui est
désormais la bonne valeur.

---
## 2026-09-26 — Discord : 39 voix au quotidien, portraits et amitiés à l'hebdo

Deux demandes de Hamza sur le bot.

### Le quotidien passe de 8 à 39 voix

Les huit d'origine brisent le quatrième mur **dans les jeux** — Velvet Room et mascottes —
ce qui justifiait qu'elles s'adressent au joueur. Le cast principal n'a pas ce privilège :
plutôt que de le leur prêter, ils parlent **comme à quelqu'un qui joue à côté d'eux**.

31 voix ajoutées, 3 répliques chacune, FR et EN, chacune accrochée à ce qui rend le
personnage reconnaissable — le baseball de Junpei, les crises de rire de Yukiko, le chou
d'Adachi, les vingt minutes que Yusuke passe à contempler **sans répondre**, le jardinage
de Haru qui finit en menace polie.

**Joker parle**, ainsi que Makoto Yuki et Kotone Shiomi. Je les avais d'abord écrits en
didascalies au motif qu'ils sont des protagonistes muets — c'est une convention de jeu, pas
une règle, et Hamza a tranché. Koromaru garde les siennes : c'est un chien.

**39 voix** : la contrainte du fichier interdit tout multiple de 7, sinon « jour de l'année
% 7 » fige une voix par jour de la semaine et le joueur du lundi n'en voit qu'une, à vie.
39 laisse un reste de 4. Cycle complet de 117 jours, chaque personnage parle ~9 fois par an.

**Les 39 avatars ont été contrôlés un par un contre la production.** Discord télécharge
l'image lui-même : un chemin faux donne une pastille vide, sans la moindre erreur. Au
passage, le premier contrôle renvoyait `000` partout — c'était la boucle de test qui
traînait des retours chariot Windows, pas les URL.

### L'hebdomadaire montre les portraits et les amitiés

Demande : « dans le weekly on fait le top 3 des joueurs, si ils ont une pdp on l'affiche,
et les meilleurs amis pareil, avec un message qui change ».

**Le piège est le stockage des portraits.** Un portrait recadré vit en **base64** dans
`profiles.avatar_data` (`data:image/png;base64,…`), et Discord va CHERCHER l'image à une
adresse — il ne sait rien faire d'une data-URL. Seuls les portraits de galerie non recadrés
laissent un chemin exploitable.

Mesuré en production : **43 profils sur 328** ont une adresse utilisable, soit 13 %. Le
portrait est donc **un bonus, jamais la structure** : le podium reste entièrement lisible en
texte, et un encart illustré s'ajoute uniquement pour les joueurs qui en ont un. Aucun
encart vide, aucune image cassée — c'est ce que Discord afficherait sinon.

`personadle_weekly_avatar_url()` refuse tout ce qui n'est pas un fichier de la galerie :
data-URL, URL externe, remontée de dossier, nom hors liste blanche. Ces valeurs viennent de
la base, donc d'une saisie utilisateur passée par l'API — elles ne doivent pas devenir une
adresse qu'on demande à Discord d'aller chercher.

**Les amitiés ne sont pas bornées à la semaine**, contrairement aux victoires. Une amitié se
construit dans la durée ; un classement hebdomadaire des liens ne dirait que « qui a joué
ensemble ces sept jours ». C'est donc le classement de tous les temps, trié par XP comme la
page Amitié — le rang plafonne à 10 et donnerait des dizaines d'ex æquo.

**Le mot d'accueil de Margaret tourne** sur 7 phrases. Le nombre n'est pas neutre : s'il
divisait 52 sans reste, la même phrase retomberait sur la même semaine chaque année et le
rendez-vous deviendrait un calendrier fixe. 52 = 7 × 7 + 3, la rotation dérive. Un test
l'impose plutôt que de compter sur la vigilance.

### Vérifications

- `tests/php/WeeklyDigestTest.php` — **nouveau**, 16 cas / 38 assertions. Dont la remontée
  de dossier, l'URL externe, le pseudo en Markdown qui détournerait la mise en forme, et le
  fait que 52 ne soit pas divisible par le nombre de phrases.
- **395 tests PHPUnit** verts, syntaxe PHP validée dans le conteneur.
- Chacune des 39 voix contrôlée : 3 répliques **complètes** (titre, FR, EN, relance). Une
  réplique amputée passerait sinon en production sans erreur.
- Aucune réplique ne dépasse 165 caractères — au-delà, c'est illisible sur téléphone.

### Laissé de côté

Sojiro, Dojima et Elizabeth n'ont **pas d'avatar** dans `img/avatar/`. Ils ne sont pas dans
le casting : leur coller le portrait d'un autre aurait été pire que leur absence.

---
## 2026-09-25 — La page Classique démarrait 46 px plus bas que les cinq autres

« Sur l'écran d'ami, la page Classique n'a pas la nouvelle taille adaptée, obligé de
scroller » (Hamza).

### Ce que la mesure dit

Classique est le **seul** mode à porter deux badges fixes en haut à droite : la bascule
dark mode, partagée par toutes les pages, et la bascule daltonien qui lui est propre. Ils
étaient **empilés** — dark mode 10→50, daltonien 60→108 — obligeant la page à réserver
`padding-top: 96px` sous 900 px.

Relevé à 390 px, avant :

| | Classique | Émoji (référence) |
|---|---|---|
| `padding-top` | **96 px** | 50 px |
| Haut du logo | **106 px** | 60 px |

Soit 46 px de décalage, et le bouton « Give up » repoussé hors de l'écran.

### Le correctif

Les deux badges partagent désormais la **même rangée**. La bande réservée retombe à une
hauteur de badge : `padding-top` passe à 60 px, et le logo démarre à 70 px.

Il reste 10 px d'écart avec les autres modes, et c'est délibéré : la bascule daltonien fait
48 px de haut (cible tactile, CLAUDE.md §7) quand celle du dark mode en fait 40. Les rogner
pour gagner ces 10 px se paierait au doigt.

### Trois règles qui se contredisaient

Le premier correctif n'a rien changé, et la mesure l'a dit tout de suite : le badge restait
à 60→108. `#daltonianToggle` est déclaré **trois fois** dans `classique.css` — la règle de
base, puis une par media query (481–900 px et ≤ 480 px), les deux dernières repinçant
`top: 60px`. Une règle ajoutée avant elles était simplement écrasée.

Ce sont donc les **deux règles qui s'appliquent réellement** qui ont été corrigées, et
aucune quatrième n'a été ajoutée : trois endroits qui se contredisent, c'est précisément
comment on en arrive là.

### La marge droite dépend de la plage

La bascule dark mode ne fait pas la même largeur partout — ~93 px sous 480 px, jusqu'à
201 px entre 481 et 900 (elle porte un libellé). Une marge unique laissait donc les deux
badges se chevaucher dans la plage haute. D'où `right: 112px` sous 480 px et `right: 225px`
au-dessus, mesurés et non estimés.

### Vérifications

- Géométrie relevée à **360, 390, 480, 768, 899 et 1280 px** : plus aucun chevauchement,
  entre badges comme avec le logo, à aucune largeur. Le desktop ne bouge pas.
- `tests-e2e/classic_mobile_layout.spec.js` — **nouveau**. Il mesure des rectangles plutôt
  que de comparer des captures : ce qui compte n'est pas que le rendu soit identique au
  pixel, mais que rien ne se chevauche et que le haut de page reste comparable aux autres
  modes. Une capture de référence casserait au moindre changement de contenu.
- Le haut de page est comparé au **mode Émoji** et non à une constante : si le gabarit
  commun change un jour, le test suit au lieu de se mettre à mentir.
- Les 5 cas **échouent sans le correctif**, vérifié en le retirant.

### Défaut voisin, non corrigé

À **899 px** exactement, la page déborde horizontalement (`scrollWidth > clientWidth`).
Vérifié en revenant au fichier d'origine : **ce défaut préexiste**, il n'est pas causé par
ce lot. Il n'est pas traité ici pour ne pas mélanger deux corrections dans un même
changement — mais il est réel, et cette largeur est la borne haute de la media query.

---
## 2026-09-25 — Un défi Expert se gagnait tout seul, et les portraits animés de Kotone mouraient au recadrage

Deux signalements de Hamza le soir de la sortie. Sans rapport l'un avec l'autre, mais le
même mécanisme de fond : **une règle écrite pour un cas particulier, restée en place quand
le cas s'est élargi.**

### 1. « Je fais Expert en Musique, puis un défi ami — et je réussis direct »

Accepter un défi efface l'état du mode pour que le joueur reparte de zéro sur la cible
dédiée. `installActiveChallenge()` le faisait avec :

```js
(MODE_STATE_KEYS[modeKey] ?? []).forEach((k) => localStorage.removeItem(k));
```

Or `MODE_STATE_KEYS` ne liste que la dimension **normale**. Un défi **Expert** n'effaçait
donc rien de la partie Expert du jour : la page, qui restaure `…GameOver` au chargement,
retrouvait `"true"` et affichait la victoire **avant que le joueur ait joué une note**.

Signalé sur le mode Musique ; le défaut touchait **les six modes**.

`MODE_STATE_KEYS_EXPERT` et `modeStateKeys(modeKey, isExpert)` répondent maintenant à la
question « quelles clés pour quelle dimension ».

**Pourquoi la table est écrite en toutes lettres plutôt que dérivée.** Cinq modes bâtissent
leur clé Expert par `expertContext().key()`, qui rend `prefixExpert_nom`. Le mode Musique,
lui, ne passe pas par là : il construit `` `${KEY_PREFIX}Target` `` avec
`KEY_PREFIX = "musicExpert"` — donc sans underscore, et sans répéter « music ». Aucune
règle unique ne couvre les six, et la dérivation « astucieuse » aurait produit
`musicExpertmusicTarget` : une clé inexistante, donc un effacement **silencieusement
inopérant** — exactement le bug, en croyant l'avoir corrigé.

Le risque d'une table en dur, c'est la dérive. `tests/challenge_expert_state.test.js` relit
donc les fichiers de mode et vérifie que **chaque clé listée y est réellement construite**.
Sans ce test, une clé mal orthographiée ne casserait rien de visible : le `removeItem`
porterait sur une clé absente, et le bug reviendrait à l'identique.

### 2. Les portraits animés de Kotone ne s'animaient pas

« Les pdp de Kotone ont du mal à s'animer, comme Makoto qui marche très bien. »

Le recadrage dessine le portrait dans un `<canvas>`, qui n'en retient qu'une image fixe :
un portrait animé qui y entre en ressort **mort**. Le garde-fou qui décide de l'y envoyer
testait :

```js
if (src.toLowerCase().endsWith(".gif")) return;
```

Les portraits animés de Kotone sont des **WebP** animés. Ils passaient donc par le canvas
et y perdaient leur animation, pendant que ceux de Makoto (`Yuki.gif`) l'échappaient et
bougeaient parfaitement. La différence que Hamza a vue est exactement celle-là.

Le plus notable : **le dépôt savait déjà que cette règle était fausse.** Vingt lignes plus
haut, le commentaire de la pastille ANIM le dit noir sur blanc — « l'ancienne règle « le nom
finit par .gif » était fausse des deux côtés : elle ratait les WebP animés de Kotone ». La
pastille avait été corrigée pour lire `ANIMATED_AVATARS` ; le garde-fou du recadrage, lui,
était resté sur l'extension.

Les deux chemins qui mènent au canvas passent désormais par `isAnimatedAvatar()` : la
sélection d'un portrait, **et** le bouton « Ajuster le cadrage » — qui avait le même défaut
et aurait figé sans prévenir ce que le joueur était venu chercher.

Le prédicat vit dans `avatars_data.js`, à côté de la liste qu'il interroge, et non dans
`profile-page.js` : ce dernier touche au DOM dès l'import (`canvas.getContext`), donc rien
d'exporté depuis là n'est testable seul.

`ANIMATED_AVATARS` est généré en relisant l'en-tête des fichiers : il dit ce qui bouge
réellement, pas ce que l'extension laisse croire.

### Vérifications

- **Le correctif du défi Expert a été temporairement annulé** pour vérifier que les tests
  échouent bien sans lui : 2 échecs, puis 9/9 une fois rétabli. Un test vert des deux côtés
  ne prouve rien.
- 9 cas pour les dimensions de défi, 7 pour les portraits animés — dont un qui vérifie
  qu'un portrait **fixe** reste recadrable : interdire le recadrage partout « au cas où »
  supprimerait la fonctionnalité pour la quasi-totalité de la galerie.
- **1548 tests** verts.

### Fichiers touchés

- `js/gameCore.js` — `MODE_STATE_KEYS_EXPERT`, `modeStateKeys()`, effacement par dimension.
- `profile/avatars_data.js` — `isAnimatedAvatar()`.
- `profile/profile-page.js` — les deux chemins vers le canvas.
- `tests/challenge_expert_state.test.js`, `tests/animated_avatar_crop.test.js` — **nouveaux**.

---
## 2026-09-25 — Le serveur tranche les déblocages, et la carte locale cesse de mentir

Signalé en production par **Colonel-Maskou** le soir de la sortie : animation de déblocage
pour *Memento Vivere, Memento Mori* et pour le titre *Déjà Vu* **sans avoir rempli la
condition**, puis badge impossible à équiper. Sa description est exactement le symptôme :
« débloqué, finalement non, finalement oui, finalement bug ».

### L'état réel, mesuré en base

La base était saine : **ni le badge ni le titre n'étaient accordés**, et le serveur avait
raison de refuser.

| Condition | Ce que le serveur voit dans `game_sessions` |
|---|---|
| `memento_vivere_mori` | classic **2/2** ✓ · emoji **1/2** · silhouette **1/2** · AOA **1/2** · personae **1/2** · musiques ✓✓ |
| `p2_deja_vu` | classic **0/2** · silhouette **0/2** |

Sa seule victoire Tatsuya est en **Personae**. Il avait donc raison de dire qu'il n'avait
jamais fait la condition de Déjà Vu.

### Deux défauts, qui se combinaient

**1. `characterModeMap` comptait des parties que le serveur ne compte pas.**

Cette carte ne vit que dans le `localStorage` du joueur — elle n'existe dans aucune colonne
de `profiles`, n'est jamais synchronisée, jamais recalée. Le serveur, lui, décide depuis
`game_sessions`, où **une partie de défi n'est jamais enregistrée** : `condition_check.php`
le dit explicitement, « elle ne compte pas — voulu ».

Or **quatre modes sur cinq** l'écrivaient quand même sur un défi :

| Mode | Avant |
|---|---|
| Classique | ✅ déjà dans le bloc `!wasChallengePlay` |
| Émoji | ❌ gardé contre l'abandon, pas contre le défi |
| Silhouette | ❌ hors du garde-fou |
| Personae | ❌ aucun garde-fou |
| All-Out Attack | ❌ `checkSpecialBadges()` est appelée **avant** le garde-fou de session |

Les cinq sont désormais alignés sur une seule règle : **la carte n'enregistre que ce que le
serveur enregistrerait.**

**2. Le client s'accordait le badge sans attendre la réponse.**

```js
profile.badges.push(badge.id);          // il se l'accorde
showBadgeNotification(badge);            // il fête
api.badges.unlock(id).catch(() => {});   // et jette le refus
```

Le `.catch(() => {})` avalait le 403. L'animation avait déjà joué, le badge était déjà dans
le profil local, et le refus n'atteignait personne. Au `pullProfileFromCloud` suivant — le
backend fait autorité — le badge disparaissait ; au rejeu, la condition locale repassait
mais `_seenBadgeAnimIds` bloquait l'animation. D'où la valse décrite par le joueur.

C'est la règle du CLAUDE.md §7 qui sautait : *« le client ne décide pas de ce qui existe »*.

### Ce qui change

`checkAndUnlockBadges()` devient asynchrone : la condition locale ne fait plus que
**proposer**, le serveur accorde. Les candidats sont soumis **un par un**, pour qu'un badge
refusé n'emporte pas ceux de la même fournée qui sont réellement gagnés.

La distinction qui compte :

| Réponse | Décision | Pourquoi |
|---|---|---|
| Succès | accordé | — |
| **401** | accordé en local | Pas connecté : aucun interlocuteur, pas un refus |
| **4xx** | **retiré** | Le serveur a regardé et dit non |
| 5xx / réseau | gardé en local | On n'a pas pu demander : punir une connexion instable ferait perdre des badges gagnés |

Pas d'API (hors ligne, hors bridge) : comportement local d'origine conservé.

### Une course ouverte par l'attente, refermée

Attendre le serveur insère un aller-retour réseau entre la lecture du profil et son
écriture. La sauvegarde **relit** donc le profil et n'y fusionne que les badges accordés,
au lieu de réécrire l'objet lu au départ — sinon un badge gagné effacerait les stats de fin
de partie écrites entre-temps.

### Les titres : un trou plus discret

`titles-ui.js` attendait **déjà** le serveur correctement — il porte même le commentaire
d'un bug identique signalé plus tôt. Mais il décidait lui-même d'avoir affaire à un invité :

```js
let confirmed = !api?.titles?.unlock || !window._currentUser;
```

Sur une page de mode, l'authentification n'est pas toujours résolue quand la vérification
tourne : un joueur **connecté** passait pour un invité, et son titre s'annonçait sans que
personne n'ait rien demandé. C'est maintenant le serveur qui dit s'il nous connaît — son
**401** vaut « pas de compte », et l'acquis local tient, pour une raison vérifiée.

### Les cartes déjà polluées : rien à migrer

Elles ne s'auto-réparent pas, et c'est sans conséquence : leur seul effet résiduel est une
requête refusée, silencieuse. Vérifié que `characterModeMap` ne sert **qu'aux conditions** —
aucun affichage de progression ne s'en nourrit. Une migration coûterait plus qu'elle ne
rapporte.

### Écriture morte retirée dans le mode Musique

`modeMusic.js` écrivait dans une clé `localStorage` **`characterModeMap` à part**, que rien
ne lit : les conditions lisent `profile.characterModeMap`. La brancher aurait été pire que
l'effacer — la part musicale des ensembles est délibérément vérifiée par le seul serveur
(le titre d'une chanson n'est pas un nom de personnage), et l'ajouter au client aurait
recréé la divergence qu'on venait de corriger.

### Fichiers touchés

- `profile/badges/badgesManager.js` — `serveurAccordeBadge()`, `checkAndUnlockBadges()`
  asynchrone, sauvegarde par fusion.
- `profile/titles-ui.js` — plus de `window._currentUser`, 401 distingué d'un refus.
- `emojiMode/`, `silhouetteMode/`, `personaeMode/`, `allOutAttackMode/` — garde-fou de défi.
- `musicsMode/modeMusic.js` — écriture morte retirée.
- `tests/badgesManager.test.js` — **7 cas ajoutés**, dont les deux qui échouaient sur le
  défaut réel avant correction.
- `tests/titles_reconcile.test.js` — le test « invité » vérifiait que le client ne
  *demandait pas* ; il vérifie désormais qu'un **401 n'empêche pas** l'acquis local. La
  garantie utile est la même, la raison est vérifiée au lieu d'être devinée.
- `tests/dataMiningBadge.test.js` — attente de la promesse.

### Vérifications

- Les deux tests posés avant le correctif échouaient bien sur le vrai défaut
  (`expected [ 'ace_defective' ] to not include 'ace_defective'`), et passent après.
- **1532 tests** verts.
- Les cinq modes contrôlés un par un, accolades comptées, pour vérifier que le garde-fou est
  réellement **ouvert** au moment de l'écriture — un premier repérage à vue avait manqué le
  mode Émoji.

---
## 2026-09-25 — Le bandeau 2.3 du modal « Nouveautés » gagne ses couches

Retour Hamza : « le bandeau de la 2.3 est encore trop simple, la 2.0 et la 2.2 sont
magnifiques ».

En comparant les trois, la différence n'est pas une affaire de goût mais de **densité**.
La 2.0 empile un dégradé sombre, **dix orbes animés** et un liseré orange. La 2.3 avait un
dégradé plat, quatre pétales et deux notes — moins de la moitié des couches, d'où
l'impression d'inachevé.

Rien n'est retiré, rien ne change de palette, le contenu n'est pas touché. On ajoute :

| Couche | Ce qu'elle raconte |
|---|---|
| Trame diagonale | L'écran « THAT'S A WRAP! » de son All-Out Attack |
| Lueur en haut à droite | La lune de la Dark Hour |
| Ombre basse | Assoit le bandeau, évite l'aplat |
| Liseré du bas | Le brassard S.E.E.S. — cramoisi, liseré clair, trame de couture |
| Balayage lent | Un ruban de lumière qui traverse, toutes les 7 s |
| Filigrane `XXII` | Son arcane. Assez pâle pour ne se voir qu'au second regard |
| 8 pétales (au lieu de 4) | Tailles et vitesses irrégulières |
| 3 papillons de Nyx | Le seul bleu d'un bandeau tout rose |

Le bleu n'est pas une fantaisie : le commentaire du survol l'affirmait déjà — c'est cette
note froide qui empêche l'ensemble d'être mièvre. Elle bouge désormais.

### Deux défauts attrapés en regardant, pas en relisant le code

- **Le filigrane passait derrière la flèche de dépliage.** À `right: 14px`, les deux se
  superposaient et se lisaient comme un seul bloc illisible. Il est à 56 px.
- **Sous 600 px, le titre passe sur deux lignes** et vient occuper la place du filigrane,
  qui se retrouvait derrière le texte au lieu d'être derrière le vide. Un filigrane qu'on
  remarque n'en est plus un : il disparaît sous cette largeur.

### Le mode sombre devait recevoir les mêmes couches

`body.darkmode .pink-ribbon-theme .version-header` redéfinit `background` en entier : sans
y reporter l'empilement, la règle l'écrasait et le bandeau redevenait en sombre exactement
l'aplat qu'on venait de quitter en clair. La lueur de lune y est baissée de 0,30 à 0,18 —
sur du foncé, la même valeur produit un halo laiteux.

### Pourquoi le diff de `index.html` ne fait que 2 lignes

`index.html` n'est **pas** au format Prettier sur `develop`. Un `prettier --write` dessus
reformatait 400 lignes sans rapport et noyait la modification réelle. Le fichier n'a donc
reçu que son édition ciblée : quatre pétales et les trois papillons. Tout le reste est dans
`css/index.css`.

### Vérifications

Rendu capturé dans un vrai navigateur en **1280 px clair, 1280 px sombre et 390 px** —
c'est là, et pas dans le code, que les deux défauts ci-dessus sont apparus. Le décor animé
est entièrement neutralisé sous `prefers-reduced-motion` : il ne porte aucune information.

---

## 2026-09-25 — « Sun » et les graphiques d'allègement dans le changelog joueur

Deux manques signalés par Hamza sur la page 2.3 : la musique ajoutée au mode Musique n'y
figurait nulle part, et le travail d'optimisation n'y était pas montré.

### « Sun » n'était listé que côté dev

La piste avait son entrée dans ce fichier depuis le 2026-09-24, mais **pas** dans la page
joueur — alors que la règle (CLAUDE.md §9) veut que tout nouveau contenu y soit listé. Elle
a maintenant sa section, avec la précision qui compte pour le joueur : instrumentale, donc
jouable en Musique mais **pas** en Mode Expert, où l'on devine par les paroles.

**Présentation reprise de la 2.2** (demande Hamza) : la liste à puces d'origine est
remplacée par la carte `music-group` — pochette de l'opus, code, piste et interprète. Le CSS
n'a pas eu à être écrit : il était déjà dans la page, hérité du squelette 2.2, y compris sa
règle mobile qui empile la pochette au-dessus des pistes. Seul le balisage manquait. Pour
une instrumentale, la colonne de l'interprète porte « Instrumental » — le mot s'écrit
pareil en français et en anglais, il n'a donc pas besoin d'être dupliqué par langue.

### Trois graphiques, en CSS pur

Pas de bibliothèque de graphiques : ce serait ajouter des dizaines de kilo-octets de
JavaScript à une page dont le sujet est précisément le poids téléchargé. Les barres sont
dimensionnées par une variable CSS `--pct`.

| Mesure | 2.2 | 2.3 |
|---|---|---|
| Ouvrir sa page de profil | 125,6 Mo | **13,5 Mo** |
| Une partie d'All-Out Attack, au pire | 80,2 Mo | **3,2 Mo** |
| Toutes les animations du mode | 1 782 Mo | **397 Mo** |

Ce sont des relevés, pas des estimations : les deux premiers viennent du `transferSize` de
l'API Performance sur un écran de 390 px, le troisième d'un `ls` sur le dossier.

### Deux choses qui auraient cloché sans y regarder

- **Le chiffre est écrit à côté de sa barre, pas seulement dessiné.** Un graphique qui
  serait la seule source de la mesure ne dirait rien à un lecteur d'écran.
- **Les valeurs étaient hors des blocs de langue.** Un lecteur anglais aurait lu
  « 1 782 Mo » — virgule et unité françaises. Le script d'i18n bascule n'importe quel
  élément portant l'attribut, y compris un `span` : chaque valeur existe donc en deux
  versions, `1 782 Mo` et `1,782 MB`.

### Vérifications

Rendu dans un vrai navigateur en 1280 px et 390 px. Contrôlé que les barres ont une largeur
**réelle** et proportionnelle (706 px → 76 px pour 10,7 %, → 28 px pour 4 %, → 157 px pour
22,3 %) : une animation figée à zéro aurait donné trois cadres vides sans lever la moindre
erreur. Contrôlé aussi qu'une seule unité est visible à la fois — FR et EN ne s'empilent
pas. Aucune erreur console. L'animation des barres est neutralisée sous
`prefers-reduced-motion`.

---
## 2026-09-25 — Le détail d'un badge reprend la modale de la production

Retour Hamza : la 2.3 a ajouté des façons de consulter un badge (l'œil de l'atelier, le
clic sur un badge épinglé), mais elles ouvraient **une autre fenêtre** que celle qui tourne
en prod. C'est celle de la prod qui reste.

### Deux fenêtres pour la même information

La prod affiche déjà une `.badge-zoom-modal` — au déblocage d'un badge, sur le profil
public (`profile-view.js`) et sur la carte de partage (`share-card.js`). Le lot
`feat/badge_inspect` en avait dessiné une seconde (`.badge-inspect__*`), plus sobre. Selon
le chemin emprunté, le même badge s'affichait donc dans deux habillages différents.

Ce n'était pas un oubli mais une mauvaise décision : j'avais écrit une fiche neuve sans
regarder ce que la prod montrait déjà. Le défaut ne se voit qu'en comparant deux écrans —
exactement le genre de chose qu'une revue attrape et pas un test.

### Une seule implémentation

`ouvrirFiche()` produit désormais le balisage de prod, et `showBadgeZoom()`
(`badgesManager.js`) **passe par elle** au lieu d'avoir sa propre copie :

| Chemin | Avant | Après |
|---|---|---|
| Déblocage d'un badge | `showBadgeZoom()`, copie locale | `ouvrirFiche()` |
| Œil de l'atelier (2.3) | `.badge-inspect__card` | `ouvrirFiche()` |
| Clic sur un badge épinglé (2.3) | `.badge-inspect__card` | `ouvrirFiche()` |

`profile-view.js` et `share-card.js` gardent leur propre `showBadgeZoom` : elles tournent
sur d'autres pages, avec leurs propres listes de badges, et produisent **déjà** ce
balisage. Les unifier demanderait de leur faire importer `badgesManager`, ce qui coûte plus
que ça ne rapporte tant qu'elles ne divergent pas.

### Ce que le balisage de prod ne savait pas dire

La prod n'ouvrait cette modale qu'après un déblocage, donc **toujours sur un badge obtenu**.
L'œil rend consultable un badge verrouillé, état qu'aucune de ses lignes n'exprimait : sans
rien, un badge non gagné s'afficherait exactement comme un badge gagné.

Deux ajouts, aussi discrets que possible plutôt qu'une section de plus :

- `🔒` devant la condition ;
- `.badge-zoom-content img.is-locked` — l'image en niveaux de gris, comme sa carte dans la
  grille.

Le reste est identique : conteneur, croix, ordre image / titre / condition / description,
et la classe `.show` posée à la frame suivante pour l'animation d'entrée.

Ce qui est conservé du lot 2.3, parce que la prod n'en avait pas besoin et que ces chemins
si : `role="dialog"`, `aria-modal`, le focus posé sur la croix, la fermeture à Échap (qui
arrête sa propagation pour ne pas refermer AUSSI la modale des badges derrière), et la
croix activable au clavier.

`construireFiche()` ne bouge pas : un badge secret verrouillé continue de ne montrer ni son
nom ni sa condition. Sans cette règle, l'œil serait devenu un moyen commode de lire toutes
les réponses.

### Fichiers touchés

- `profile/badges/badge_inspect.js` — `ouvrirFiche()` rend le balisage de prod.
- `profile/badges/badgesManager.js` — `showBadgeZoom()` délègue ; sa copie de la modale
  disparaît.
- `profile/badges/badges.css` — les règles `.badge-inspect` / `.badge-inspect__*` sont
  retirées (≈ 70 lignes), remplacées par la seule `img.is-locked`. Le bouton œil
  (`.badge-inspect-btn`) reste : c'est un élément de la grille, pas de la modale.
- `tests/badgeInspect.test.js` — sélecteurs mis à jour, **2 cas ajoutés** : le balisage est
  bien celui de prod et plus aucune classe `badge-inspect__` n'existe ; le cadenas
  n'apparaît que sur un badge verrouillé.
- `tests-e2e/badge_inspect.spec.js`, `tests-e2e/badges_reorder.spec.js` — sélecteurs.

### Vérifications

- 8 scénarios E2E des deux fichiers verts, `npm test` à 1520.
- Rendu comparé à l'écran, en 1280 px et 390 px, dans les deux états : badge débloqué
  depuis la rangée épinglée, badge **verrouillé** depuis l'œil de l'atelier.
- Le test « emploie la modale de PRODUCTION » échoue si une fiche maison revient : il
  vérifie l'absence de toute classe `badge-inspect__`, pas seulement la présence de
  `.badge-zoom-modal`.

---

## 2026-09-25 — Badge secret « Café Leblanc », au bout du lien Ko-fi

Demande de Hamza : un badge caché, sur le modèle de `github_contributor`, accordé au clic
du bouton Ko-fi de l'accueil. Image livrée : `kofiBadges_fumee.png`.

### Ce qu'il récompense, et ce qu'il ne peut pas récompenser

**Ko-fi ne dit rien au jeu de ce qui se passe chez lui.** Aucun retour, aucun webhook, rien
à recouper : le site voit un clic sur un lien sortant, pas un don. Le badge récompense donc
la **visite**, et son texte le dit ainsi — « You were curious enough to push open the door
of my cafe. The coffee's on the house — and thanks for stopping by. »

C'est exactement la formulation demandée (« tu as eu la curiosité de consulter mon café »),
et ce n'est pas un détail de style : un texte qui remercierait d'un *don* affirmerait au
joueur une chose que personne n'a vérifiée, et qu'un simple clic suffit à obtenir. Un test
interdit d'y glisser plus tard « donation », « support », « paid », « purchase » ou
« contribution ».

Rareté `common`, comme `github_contributor` : c'est le même geste, un clic.

### La chaîne, de bout en bout

| Étape | Où |
|---|---|
| Le clic pose `visitedKofi` dans le profil local | `index.html`, `onclick` inline du lien |
| Le catalogue client lit le drapeau | `badgesData.js`, `check(stats, profile)` |
| Le serveur accorde | `badges.condition_type = 'manual'` |

`manual` est ce que le serveur accepte sur simple demande. C'est déjà le régime de
`github_contributor`, et le seul possible ici : il n'existe aucune trace côté serveur qui
permettrait de vérifier quoi que ce soit. À noter que ça ne contredit pas la règle « le
client ne décide pas de ce qui existe » — le serveur reste seul à écrire, et un badge non
`manual` demandé sans condition remplie est toujours refusé en 403.

Le drapeau vit dans le `localStorage`, donc un vidage du cache le perd. Sans effet : une
fois le badge accordé côté serveur, il est acquis (règle de monotonie, cf. CLAUDE.md §7).

### Image

`kofiBadges_fumee.png` → `Badge_Cafe_Leblanc.webp` : 500 × 500, transparence conservée,
**334 Ko → 22 Ko** (`libwebp` q=82). Le WebP est le format des badges depuis la 2.3.

### Fichiers touchés

- `profile/badges/images/Badge_Cafe_Leblanc.webp` — **nouveau**.
- `profile/badges/badgesData.js` — l'entrée, posée juste après `github_contributor` pour
  que les deux badges « lien de l'accueil » se lisent ensemble.
- `sql/migrations/055_badge_cafe_leblanc.sql` — **nouvelle**, `INSERT IGNORE`.
- `sql/bdd_mysql.sql` — la même ligne dans le seed. Sans elle,
  `tests/badgesCatalogParity.test.js` échoue, et c'est son rôle : un badge présent d'un seul
  côté donne soit un 404 à l'unlock, soit un badge en base que personne ne peut gagner.
- `index.html` — le lien Ko-fi reçoit `id="kofiLink"`, `rel="noopener"` et le `onclick` qui
  pose le drapeau, calqué sur le lien GitHub juste au-dessus.
- `lang/en.json` + les 5 autres — nom, condition et description. Le **nom reste
  « Café Leblanc » dans toutes les langues** et le badge entre dans la liste `KEEP_ORIGINAL`
  de `tests/badgesI18n.test.js` : Leblanc est le nom du café de P5, un lieu, pas une
  expression. Cette liste existe pour que « VO assumée » soit une décision et non un
  fourre-tout d'oublis — un test vérifie que le nom est bien identique partout.
- `tests/badge_cafe_leblanc.test.js` — **nouveau**, 5 cas.
- `tests-e2e/badge_cafe_leblanc.spec.js` — **nouveau**, 2 scénarios.
- `PersonaDLE_Update.html` — le badge est listé (cinq badges, plus quatre), avec son image
  et un `???` : sa condition est le jeu lui-même.

### Vérifications

- **Migration jouée pour de vrai** contre la base de dev : 73 → 74 badges, accent conservé
  (`HEX(name_en)` donne bien `C3A9` pour le `é`), et rejeu sans effet — toujours 74.
- E2E : le clic pose le drapeau, puis le serveur accorde le badge. Le scénario **négatif**
  est là aussi — sans le clic, le serveur n'accorde rien. Sans lui, un badge accordé à tout
  le monde passerait le premier scénario au vert sans rien prouver.
- Tests unitaires : le badge refuse un profil vide, refuse le drapeau du badge GitHub, et
  refuse une valeur seulement « vraie » (`"true"`, `1`, `[]`, `{}`) — le drapeau vient du
  `localStorage`, où tout peut arriver après désérialisation.
- La navigation vers ko-fi.com est interceptée en E2E : pas de dépendance réseau, et on ne
  martèle pas leur site à chaque passage de CI.

### À faire avant la release

La **055** est à jouer en production, comme la 054.

---


## 2026-09-25 — Les 33 animations All-Out Attack en 1080p repassent au calibre des autres

Le mode All-Out Attack pesait **1,74 Go** d'animations pour 80 personnages. La cause n'était
pas le nombre de fichiers mais deux calibres d'encodage cohabitant sans raison :

| Largeur | Fichiers | Poids | Moyenne |
|---|---|---|---|
| 800 px | 44 | 256 Mo | 5,8 Mo |
| **1920 px** | **31** (+2 en 1280) | **1 512 Mo** | **48 Mo** |

Les 44 fichiers en 800 px sont tout le roster P5X — Wonder, Joker Starlight, Luce, Soy, et
la Kotone du lot précédent. Les 31 autres datent d'avant et sortent en 1080p.

### Pourquoi 800 px n'est pas un compromis ici

`.aoa-gif-zone` fait `max-width: 700px` avec `padding: 20px` : **l'image est affichée à
660 px**, et à ~370 px sur mobile. Les fichiers 1080p étaient donc réduits d'un facteur 3
par le navigateur, après avoir été téléchargés en entier.

Mesures faites sur Koromaru (le plus lourd, 80,2 Mo), SSIM contre l'original aux deux
tailles réelles d'affichage :

| Source | Rendu 660 px | Rendu 1320 px (retina 2×) |
|---|---|---|
| 800 px | **0,979** | 0,879 |
| 1280 px | 0,982 | 0,907 |

Sur un écran standard, l'écart est invisible — vérifié aussi à l'œil, les deux images côte
à côte. **Sur un écran retina, il est mesurable** : le navigateur agrandit alors une source
de 800 px jusqu'à 1320.

La matrice qualité montre que le levier est la résolution, pas la compression :

| Réglage | Poids | SSIM retina |
|---|---|---|
| 800 px q=65 | 2,54 Mo | 0,879 |
| 800 px q=80 | 3,56 Mo | 0,884 |
| 800 px q=90 | 7,17 Mo | 0,892 |
| 1280 px q=65 | 8,36 Mo | 0,907 |

Monter la qualité à 800 px coûte +180 % de poids pour +0,013 de SSIM : sans intérêt.

**Le choix de 800 px q=65 n'est donc pas « dégrader pour gagner de la place », c'est
aligner 33 exceptions sur le niveau que les 44 autres servent déjà** — y compris tout le
contenu récent. Avant ce lot, un joueur téléchargeait 80 Mo pour Koromaru et 5,8 Mo pour
Wonder, sans qu'aucune raison ne le justifie.

### Résultat

| | Avant | Après |
|---|---|---|
| Animations AOA | 1 782 Mo | **397 Mo** |
| Pire cas pour une partie | 80,2 Mo | **3,2 Mo** |
| Moyenne des 33 réencodées | 45,8 Mo | **2,6 Mo** |
| Arbre de travail du dépôt | 2,5 Go | **1,2 Go** |

### Comment, et ce qui a été vérifié à chaque fichier

`ffmpeg -vf scale=800:-2:flags=lanczos -c:v libwebp -q:v 65`, avec un contrôle par fichier
que **le nombre d'images est conservé** : un réencodage qui perd des images casse
l'animation sans rien signaler. Le script refuse d'écraser l'original si le compte diffère.
33 fichiers traités, **0 échec**.

Vérifications d'ensemble après coup :

- les 80 fichiers sont des conteneurs RIFF/WEBP valides, portent un chunk `ANIM` et au
  moins deux images `ANMF` — donc réellement animés, pas des images fixes ;
- `tests/content_aoa_skins_2_3.test.js` passe : chaque entrée du roster a bien ses trois
  fichiers, et l'animation est animée ;
- plus aucun fichier au-dessus de 800 px.

### ⚠️ À faire avant la release

**Reverser les 33 fichiers sur R2.** En production le mode lit le CDN, pas le dépôt : sans
téléversement, le jeu continue de fonctionner mais sert toujours les 1080p, et le gain
joueur — le vrai intérêt du lot — n'existe pas. Aucune casse en cas d'oubli, juste un
bénéfice qui n'arrive pas.

### Ce qui n'est PAS fait, et pourquoi

Les anciennes versions restent dans l'historique git : `.git` ne diminue pas, seul l'arbre
de travail s'allège. Purger l'historique (les ~1,3 Go de vieux `.gif` et les ~1,5 Go de
`.webp` HD) demande une réécriture, donc un force-push, donc **un reclonage du webroot
Hostinger** dont le `git pull` automatique casserait. À faire en une seule fois, et jamais
la même semaine qu'une release.

---
## 2026-09-25 — Une seule Kotone en All-Out Attack, rangée dans P3P

Décision de Hamza, qui revient sur celle de l'entrée précédente : l'ancienne animation
disparaît, la version *Persona 5: The Phantom X* devient **la** Kotone du mode, et elle
reste dans la catégorie **P3P**.

### Pourquoi c'était discutable, et pourquoi il a raison

L'entrée précédente en gardait deux, sur le modèle d'« Aigis ( P3FES ) ». La différence,
c'est qu'Aigis a deux apparences distinctes : la P3FES est reconnaissable. Kotone, non —
c'est le même personnage, le même uniforme, la même naginata, dans deux moteurs différents.
Deux entrées sous « Kotone Shiomi » et « Kotone Shiomi ( P5X ) », avec **le même portrait**
depuis que le portrait P5X a remplacé l'ancien partout, auraient surtout produit une paire
que rien ne distingue à l'œil au moment de répondre.

### Ce que ça change

| | Avant ce correctif | Après |
|---|---|---|
| Entrées | `Kotone Shiomi` (P3P) + `Kotone Shiomi ( P5X )` (P5X) | **`Kotone Shiomi`** (P3P) |
| `gif` | `Kotone` + `Kotone_P5X` | **`Kotone`** |
| Pool `alloutattack` | 78 | **77** |

### Les fichiers gardent le nom `Kotone`

Un personnage, un fichier — ici comme sur le CDN (demande de Hamza). Les trois assets du
lot précédent sont donc **renommés** et écrasent ceux de l'ancienne animation :

| Fichier | Avant | Après |
|---|---|---|
| `allOutAttack/Kotone.webp` | 67 Mo, 1920 × 1080 | **2,4 Mo**, 800 × 450 |
| `img/Kotone.webp` | rendu P3P pleine hauteur, 640 × 1947 | buste P5X, 640 × 680 |
| `img/Kotone_Battle.webp` | illustration P3P | render P5X à la naginata |

Les 67 Mo étaient le calibre des entrées P3, dix fois plus lourdes que celles de P5X
(cf. entrée précédente). Les anciennes versions restent dans l'historique git ; c'est
l'arbre de travail qui s'allège.

> ### ⚠️ Conséquence directe sur le déploiement
>
> `Kotone.webp` **existe déjà sur R2, avec l'ANCIENNE animation** (vérifié : 200). Le
> téléversement n'est donc pas un ajout mais un **écrasement**, et son oubli ne se voit
> pas : en production, le mode servirait l'ancienne vidéo, sans erreur ni image manquante.
>
> C'est le prix assumé du nom unique. Un nom neuf aurait donné une image qui ne charge
> pas — visible immédiatement — mais deux fichiers pour un personnage.
>
> À vérifier après téléversement : le poids servi par le CDN doit être de ~2,4 Mo, pas
> de 67 Mo.

### Détails

- `aoaCharacters.js` — l'entrée P3P garde `gif: "Kotone"`, le bloc de collaboration P5X
  est retiré.
- `portraitsMap.js` — la ligne suffixée saute, `"Kotone Shiomi"` pointe toujours sur
  `Kotone`.
- `personas_allOut.js` — le nom suffixé saute, donc n'est plus proposé à la saisie.
- `api/data/daily_pools.json` — régénéré, `alloutattack` 78 → **77**.
- `PersonaDLE_Update.html` — la section ne parle plus de trois *attaques* ajoutées mais de
  trois nouvelles **animations** : celle de Kotone en remplace une, les deux autres non. La
  carte porte le badge `P3P` (celui du filtre, comme les autres cartes) et non `P3P × P5X`.

### Inchangé

Le portrait P5X reste celui de Kotone dans tout le jeu, et les modes Classique, Émoji,
Silhouette et Personae ne sont pas concernés : ils ont leurs propres entrées Kotone, qui
n'ont jamais été dupliquées.

---
## 2026-09-25 — Les badges épinglés se consultent, et on voit où ils tombent

Deux retours de Hamza sur la rangée de badges de la page profil, tous deux sur le
même geste : **« si je clique sur un badge sélectionné, je devrais quand même voir
le détail »** et **« quand je déplace les badges c'est pas intuitif, je veux le badge
transparent là où il sera, ça fait trop vide »**.

### Cliquer un badge épinglé ouvre sa fiche

Le clic sur une case épinglée ne faisait **rien du tout** : `renderBadgesPreview()`
posait bien un `dataset.badgeId` sur l'image, mais aucun gestionnaire. Pour relire la
condition d'un de ses propres badges, il fallait rouvrir l'atelier, retrouver le badge
dans la grille et cliquer son œil.

Le rappel est branché dans `initBadgeReorder()` et nulle part ailleurs, parce que c'est
le seul endroit qui sait distinguer un **clic** d'un **glissement** : les deux
commencent par le même `pointerdown`, et seul le seuil de 6 px les sépare. Un
`click` posé à côté se déclencherait aussi à la fin d'un déplacement.

`badgesManager.js` gagne `ficheBadge(profile, id)`, partagé avec l'œil de la grille :
les deux chemins ouvrent désormais la **même** fiche (`ouvrirFiche()` de
`badge_inspect.js`) à partir de la même construction, au lieu de deux copies destinées
à diverger au premier champ ajouté. Ce helper compare les identifiants en chaîne — ils
arrivent du DOM (`dataset`) alors que `badgesList` les porte en nombre.

Entrée et Espace ouvrent la fiche au clavier, comme le clic.

### L'aperçu : le badge reste dans la rangée, à sa future place

La première version (lot 10) sortait le badge saisi du regard — opacité, léger
agrandissement — et faisait s'écarter la case survolée. Résultat : un trou, et une
intention à deviner.

Les cases se **réorganisent maintenant en direct** dans le DOM dès que le pointeur
passe sur un voisin. Le badge saisi reste affiché, estompé et cerclé de pointillés,
exactement là où il atterrira. La rangée montre à tout instant l'ordre qu'elle aura si
on relâche — plus de trou. Conséquence assumée : pendant le geste, l'ordre du DOM ne
correspond plus à `profile.selectedBadges` ; c'est le DOM qui fait foi au relâchement,
et un glissement annulé se répare par un simple rendu (d'où le `onOrdreChange` même
quand l'ordre n'a pas changé — sinon la rangée resterait dans son état d'aperçu).

### Deux pièges rencontrés, et pourquoi ils ne se voyaient pas

**1. Une case animée ment sur sa position.** Le décalage des voisins est animé par un
`transform` (technique FLIP : on mesure avant, on remet chaque case à son ancienne
place, on relâche à la frame suivante). Or `getBoundingClientRect()` **inclut** les
transformations : pendant la transition, une case répondait encore depuis son ancien
emplacement, le badge saisi « retombait » dessus, et la rangée oscillait d'un
mouvement de souris à l'autre.

Le code ne relit donc plus les positions à chaque mouvement : il relève les
**emplacements** une fois au début du geste et demande au DOM qui occupe le n-ième.
C'est aussi plus juste conceptuellement — pendant un glissement, ce sont les occupants
qui changent de place, pas les emplacements, dont ni le nombre ni la taille ne bougent.

**2. Déplacer l'élément saisi lui fait perdre le pointeur.** Réorganiser le DOM
déplace le badge saisi, ce qui **relâche implicitement la capture du pointeur**. Le
`pointerup` arrivait alors sur le badge survolé, et les écouteurs posés sur la case
saisie ne le voyaient jamais : glissement perdu, rien de sauvegardé, **aucune erreur**.
Les écouteurs `pointermove`/`pointerup`/`pointercancel` vont donc sur la fenêtre, et
la capture explicite disparaît (elle ne servait qu'à compenser ce que la fenêtre fait
déjà mieux).

Ces deux bugs ne se voyaient qu'à la **souris** : au doigt, la capture est implicite,
et le test tactile passait. Sans le test souris déjà présent, la régression partait en
production sur le geste le plus courant.

### Fichiers touchés

- `profile/badges/badges_reorder.js` — `onClic`, aperçu en direct, `emplacements()` /
  `emplacementSous()` en remplacement de `caseSous()`, `animerDecalages()` (FLIP),
  écoute au niveau fenêtre.
- `profile/badges/badgesManager.js` — `ficheBadge()` partagé, branchement du clic.
- `profile/badges/badges.css` — `.pin-slot--dragging` (transparence + pointillés) à la
  place du soulèvement, `.pinned-slots--dragging` estompe les voisins et neutralise la
  case « + » pour qu'elle ne passe pas pour une destination.
- `tests/badgesReorder.test.js` — 9 cas de plus (19 au total) : clic contre glissement,
  micro-tremblement sous le seuil, ✕ non capté, ordre du DOM **pendant** le geste,
  traversée de plusieurs cases, retour à la place de départ, badge unique, clavier.
- `tests-e2e/badges_reorder.spec.js` — 2 scénarios de plus : la fiche s'ouvre depuis la
  rangée sans rien modifier, et le badge est bien visible/estompé à sa future place
  **pointeur encore enfoncé**.

### Angles morts connus

- Les emplacements sont relevés au début du geste : un défilement de page à la molette
  **pendant** un glissement les périme. Le geste cesse alors de suivre jusqu'au
  relâchement, qui reste correct. `touch-action: none` empêche déjà le cas tactile.
- La case « + » est estompée mais pas une cible : déposer dessus revient à ne rien
  faire, ce qui est le comportement attendu, mais rien ne le dit explicitement.

---

## 2026-09-25 — Kotone Shiomi entre en All-Out Attack, et change de portrait partout

> **Révisé le jour même** — la décision « deux entrées » ci-dessous a été annulée par
> Hamza. Voir l'entrée « Une seule Kotone en All-Out Attack » plus haut. Le reste de
> cette entrée (encodage, portrait, carte du changelog) reste valable.

Elle est arrivée en jeu la veille : *Persona 5: The Phantom X* version 4.10 l'ajoute en
personnage **5 étoiles**, avec son propre All-Out Attack et le remix jazz de
« Wiping All Out ». C'est la mise à jour dont la 2.3 porte le nom, donc elle passe
**en tête** de la page Nouveautés, devant Luce Notte et Soy Pioneer.

### Une entrée de plus, pas un remplacement

L'animation existante (`Kotone.webp`, opus `P3P`) est son All-Out Attack **de Persona 3** :
naginata, décor bleu, style Reload. Celle du lot est une autre attaque, dans un autre jeu.
Les deux restent devinables séparément, comme tous les skins depuis `Wonder Summer`.

Reste le nom, qui est ce que le joueur tape. Contrairement aux Phantom Idols, **une unité
de collaboration n'a pas de nom de code** — vérifié avant d'en inventer un : la presse et
les guides ne la désignent que par « Kotone Shiomi » (le nom « Wiping All Out » est celui
du morceau, pas de l'unité). Son nom étant déjà pris par son entrée P3P, les deux sont
séparées par le suffixe d'opus, sur le modèle d'**« Aigis ( P3FES ) »** — même personnage,
autre jeu, autre attaque :

| Entrée | `gif` | Opus |
|---|---|---|
| `Kotone Shiomi` (existante) | `Kotone` | `P3P` |
| **`Kotone Shiomi ( P5X )`** | `Kotone_P5X` | `P5X` |

### Le nouveau portrait remplace l'ancien partout

Demande de Hamza : le portrait P5X devient celui de Kotone **dans tout le jeu**, pas
seulement sur sa nouvelle entrée. Il écrase donc les deux fichiers existants :

- `database/portraits/Kotone.webp` — mode Classique, Émoji et lignes d'essai du mode
  Silhouette (tous passent par `database/portraitsMap.js`, qui la mappe sur `Kotone`) ;
- `allOutAttackMode/database/img/Kotone.webp` — l'entrée P3P du mode All-Out Attack.

L'ancien était le rendu officiel P3P pleine hauteur (640 × 1947) ; le nouveau est un buste
(640 × 680). Les portraits n'ont **pas** de format imposé dans ce dépôt — ils vont de
832 × 652 à 1000 × 1451 — donc rien à recadrer. La silhouette (`Kotone_silhouette`) n'est
pas touchée : c'est une image dérivée, pas un portrait.

### Encodage de l'animation

Source : la vidéo de présentation 5 étoiles livrée par Hamza, 1920 × 1080, 60 fps, 6,1 s.

Réencodée sur le **calage des entrées P5X** (`Luce_Notte`, `Soy_Pioneer`) : 800 × 450,
20 fps, `libwebp` q=65 — et surtout pas sur celui des entrées P3, qui datent d'avant et
pèsent 70 à 80 Mo pièce en 1080p (`Kotone.webp` fait 67 Mo à lui seul).

| Fichier | Dimensions | Images | Poids |
|---|---|---|---|
| `Luce_Notte.webp` (2.3) | 800 × 450 | 132 | 4,9 Mo |
| `Soy_Pioneer.webp` (2.3) | 800 × 450 | 149 | 5,7 Mo |
| **`Kotone_P5X.webp`** | 800 × 450 | 107 | **2,4 Mo** |

Les 0,8 première seconde sont coupées : la vidéo source commence sur la boîte de dialogue
d'un boss (« Accept the consequence of your resistance! »), qui n'a rien à faire dans
l'image à deviner et aurait bouclé en plein milieu de l'attaque.

### Fichiers touchés

- `allOutAttackMode/database/allOutAttack/Kotone_P5X.webp` — l'animation. *(Renommée en
  `Kotone.webp` par l'entrée suivante, comme les deux fichiers ci-dessous.)*
- `allOutAttackMode/database/img/Kotone_P5X.webp` et `Kotone_P5X_Battle.webp` — le portrait
  et l'illustration de fin (`Kotone_p5x_render.webp` livré).
- `allOutAttackMode/database/img/Kotone.webp`, `database/portraits/Kotone.webp` —
  **remplacés** par le nouveau portrait.
- `aoaCharacters.js`, `portraitsMap.js`, `personas_allOut.js` — les trois tables. Les deux
  dernières sont celles dont l'oubli ne lève rien : sans `portraitsMap` pas de portrait,
  sans `personas_allOut` le personnage n'est jamais proposé à la saisie, donc injouable.
- `api/data/daily_pools.json` — régénéré : `alloutattack` 77 → **78**.
- `PersonaDLE 2.3/PersonaDLE_Update.html` — section AOA passée de deux à trois attaques,
  Kotone en première position, carte `.aoa-card-kotone` : rose de l'écran « THAT'S A
  WRAP! », brassard S.E.E.S. en bas de carte, papillons de Nyx en bleu (le seul froid de
  la carte, en contrepoint). Couleurs fixées dans les **deux** thèmes, comme Notte et
  Pioneer — le sujet de la carte est justement cet aplat rose saturé.

### Vérifications

- Autocomplétion du mode contrôlée dans un vrai navigateur : les deux Kotone sont
  proposées, chacune avec **son** portrait, aucune requête en échec.
- `tests/content_aoa_skins_2_3.test.js` (garde-fou général du lot 3) passe : les trois
  fichiers existent pour tout le roster, aucun nom ni `gif` en double, et l'animation est
  réellement animée — chunk `ANIM` présent, 107 images `ANMF`.
- Carte du changelog rendue à 1280 px et à 390 px, les trois images chargent.

### ⚠️ À faire avant la release

L'animation doit être **téléversée sur R2** (`allOutAttack/`). En production, le mode ne lit
pas le fichier du dépôt : `cdn()` bascule sur le CDN Cloudflare. *(Elle s'appelle
`Kotone.webp` depuis l'entrée suivante, qui écrase donc l'ancienne — voir l'avertissement
de déploiement qui s'y trouve.)*

Vérifié à l'instant sur le CDN — et `Luce_Notte.webp` **manque toujours** :

| Fichier | CDN |
|---|---|
| `Soy_Pioneer.webp` | 200 |
| `Kotone.webp` | 200 |
| `Luce_Notte.webp` | **404** |
| `Kotone.webp` (nouvelle animation) | à écraser |

---
## 2026-09-24 — L'entrée 2.3 du modal « Nouveautés »

Demande Hamza. C'est le seul endroit où un joueur découvre ce qui a changé sans
quitter l'accueil, et il ne renvoie vers la page complète qu'ensuite.

### Thème Pink Ribbon

`.pink-ribbon-theme`, sur le modèle des thèmes existants (`velvet-theme`,
`cny-theme`…) : le rose du ruban de Kotone (#c9184a → #7a0e3c), et **le bleu du
papillon de Nyx en liseré au survol** — seule note froide d'une palette
entièrement rose, et ce qui l'empêche d'être mièvre. Mode sombre inclus.

Même palette que `PersonaDLE 2.3/PersonaDLE_Update.html`, pour que le joueur qui
clique « Voir le changelog complet » reste dans le même univers.

### Contenu

Sept points, dans les **six langues** — ce que le joueur VOIT, pas la liste des
commits. Les correctifs d'outillage n'y sont pas ; en revanche la perte des
badges épinglés sur un second appareil y figure, parce qu'un joueur a pu la
subir sans comprendre.

Placée en TÊTE de l'accordéon, comme chaque version l'a été avant elle.

### Vérification

Rendu contrôlé en navigateur, **clair et sombre** : l'entrée s'ouvre, les
7 puces s'affichent, 12 blocs par langue (titre + date + contenu), structure
équilibrée (267 `div`).

---

## 2026-09-24 — Le classement des amitiés a son podium

Retour Hamza : « le top 3 est trop petit, on devait faire comme pour les autres
rankings ».

### J'avais tranché dans le mauvais sens

Le lot 9 n'avait **pas** de podium, délibérément — j'avais écrit qu'« un top 3 en
marches vient récompenser des individus, et ce classement n'en récompense
aucun ».

C'était un raisonnement sur le principe, pas sur ce que le joueur voit. À
l'écran, l'écart de traitement avec les autres classements saute aux yeux : deux
dimensions ont un podium, la troisième non, sans raison apparente. Et une amitié
au sommet mérite la même mise en avant qu'un joueur.

### Ce qui a été fait

`renderBondsPodium()` — même forme que le podium des joueurs (2 — 1 — 3, la
première marche plus haute, mêmes couleurs de médaille) mais **deux visages par
carte**, le lien au centre, les deux pseudos et l'XP.

Écrit à part de `renderPodium()` plutôt que paramétré, pour la même raison que
`renderBonds()` : une carte d'amitié n'a pas le même contenu, et fondre les deux
aurait demandé une branche à chaque ligne.

### Un défaut attrapé en capturant à 390 px

J'avais dimensionné les visages en **supposant** que les cartes passaient en
colonne sous 480 px. Elles n'y passent pas : le podium garde ses trois colonnes,
une carte fait alors ~95 px de contenu, et deux avatars de 50 px **débordaient
par-dessus ses bordures**.

Corrigé à 30 px (38 px sur la première marche), cœur et pseudos réduits en
proportion. Le test E2E mesure désormais les rectangles : aucun visage ne doit
sortir de sa carte. Invisible en test unitaire — jsdom ne calcule pas les tailles.

### Fichiers touchés

- `profile/leaderboard/leaderboard.js` — `renderBondsPodium()` + branchement
- `profile/leaderboard/leaderboard.css` — podium d'amitiés, desktop et mobile
- `tests-e2e/leaderboard_bonds.spec.js` — +2 cas : 3 marches et 6 visages, la
  première plus grande que la deuxième, et aucun débordement à 390 px

---

## 2026-09-24 — « Sun » (Persona 3 Portable) entre en mode Musique

Piste fournie par Hamza. Titre confirmé sur la source (« Persona 3 Portable:
Sun ») plutôt que déduit du nom de fichier : un titre approximatif serait une
mauvaise réponse dans un jeu de devinette.

### Instrumentale : jouable en Musique, PAS en Expert

`vocalist: ""`, comme *Aria Of The Soul*. Le mode Expert fait deviner une chanson
par ses **paroles** (`musicsMode/database/expert_lyrics.js`) : une piste sans
paroles y serait une cible impossible à trouver.

Rien à faire pour l'exclure — le pool Expert se dérive des paroles
(`songs.filter((s) => expertLyrics[s.titre])` dans `scripts/export-daily-pools.js`),
donc une chanson sans entrée dans `expert_lyrics.js` en sort d'elle-même.
Vérifié après régénération : `music` 99 → **100**, `music_expert` inchangé à
**78**.

C'est la règle déjà notée pour `expert_mode_content.md` : les instrumentales sont
des absences VOULUES du contenu Expert, pas des oublis.

### Vérification

Fichier servi en `audio/mpeg` (200, 812 Ko) et **décodé par le navigateur**
(34 s) — un mp3 corrompu passerait les tests unitaires sans broncher et ne se
verrait qu'en jouant.

### Angle mort repéré au passage — à traiter à part

`musicsMode/database/musicTitles.js` a **18 entrées de retard** sur `songs.js`
(Danger Zone, Soul Phrase, Time, Wait and See… et Sun). Sans conséquence pour le
joueur : `modeMusic.js` lit `songs.js` directement, et c'est lui qui alimente la
saisie.

Mais **deux tests** s'appuient dessus, dont un qui affirme littéralement
« est devinable (présente dans musicTitles.js) » — l'affirmation porte sur un
fichier que le jeu ne lit pas. Deux sources de vérité dont une dérive depuis
longtemps, et un test qui vérifie la mauvaise. À nettoyer dans son propre lot :
soit `musicTitles.js` disparaît, soit il est généré depuis `songs.js`.

### Fichiers touchés

- `musicsMode/database/music/song/Sun.mp3` — la piste
- `musicsMode/database/songs.js` — l'entrée, commentée sur le pourquoi du
  `vocalist` vide
- `api/data/daily_pools.json` — régénéré (`npm run pools:build`)

---

## 2026-09-24 — `musicTitles.js` supprimé : une seule liste de chansons

Repéré en ajoutant « Sun ».

### Le problème

`musicsMode/database/musicTitles.js` doublait la liste des chansons et avait fini
avec **18 entrées de retard** sur `songs.js` — Danger Zone, Soul Phrase, Time,
Wait and See, et d'autres livrées depuis longtemps.

Sans conséquence pour le joueur : `modeMusic.js` construit son autocomplétion
depuis `originalSongs` (c'est-à-dire `songs.js`), et n'a jamais lu l'autre
fichier. Personne ne pouvait donc voir la dérive.

Mais **deux tests** s'appuyaient dessus, dont un qui affirmait littéralement
« est devinable (présente dans musicTitles.js) ». L'affirmation portait sur un
fichier que le jeu ne lit pas : une chanson pouvait être « devinable » selon le
test et absente du jeu, ou l'inverse.

### Le correctif

Les deux tests consultent désormais `songs.js` — ce que le jeu lit réellement —
et `musicTitles.js` est supprimé. Rien d'autre ne l'importait (vérifié sur tout
le dépôt, `.js`, `.html`, `.json`, `.mjs`).

Deux garde-fous ajoutés dans `tests/contentP4AU.test.js` :

- **`songs.js` est la seule liste de chansons du dépôt** — le fichier ne doit pas
  réapparaître. Une liste parallèle finit toujours par diverger en silence.
- **Aucun titre en double** — le titre est la CLÉ : la réponse du joueur, l'entrée
  d'`expertLyrics`, le nom dans les ensembles de badges. Deux entrées de même
  titre rendraient le comportement dépendant de laquelle est trouvée en premier.

### Fichiers touchés

- `musicsMode/database/musicTitles.js` — **supprimé**
- `tests/contentP4AU.test.js` — cible corrigée, +2 garde-fous
- `tests/unlocks_wonder_shujin.test.js` — cible corrigée

---

## 2026-09-24 — Ouvrir son profil coûtait 125 Mo sur mobile

Mesuré en vérifiant le poids des portraits animés du lot 6 — qui, eux, ne
posaient aucun problème.

### Ce qui se passait

Sur un écran de 390 px, ouvrir `/profile/profile.html` transférait **125,6 Mo** :

| Dossier | Images | Transféré |
|---|---|---|
| `profile/badges/images` | 61 | **85,9 Mo** |
| `profile/Wallpaper/unlockable` | 7 | 28,5 Mo |
| `img/avatar` | 110 | 11,1 Mo |

La grille de la modale des badges est rendue dans le DOM **dès le chargement de
la page**, et son `<img>` n'avait pas `loading="lazy"` — contrairement à celui de
la rangée des badges épinglés, juste au-dessus dans le même fichier. Les 73
images partaient donc alors que la modale était **fermée**, et qu'elle ne serait
peut-être jamais ouverte.

Sur un forfait mobile, consulter son profil coûtait plus de 100 Mo. Invisible en
développement : le cache local et la fibre l'effacent complètement.

### Le correctif

`loading="lazy"` et `decoding="async"` sur la grille. **125,6 Mo → 13,5 Mo.**

Les badges se chargent à l'ouverture de la modale, au fur et à mesure du
défilement : 30 images pour le premier écran au lieu de 73 d'un coup.

`tests-e2e/profile_payload.spec.js` mesure ce que le **navigateur** dit avoir
transféré (`transferSize`) : zéro octet de badge tant que la modale est fermée,
et des images qui arrivent bien — non cassées — dès qu'on l'ouvre.

### Le vrai problème, lui, reste entier

Les badges sont des **PNG 2048×2048** affichés en 96 px. Cinq exemples :

```
Chinesse_new_year.png       2048x2048   7834 Ko
Badges_Best_bro.png         2048x2048   6682 Ko
Badges_velvet_headache.png  2048x2048   6667 Ko
```

Ré-encodés en WebP 256×256 (qualité 88), ces cinq fichiers passent de **33,7 Mo
à 173 Ko**, soit 99,5 % de moins, pour un rendu identique à l'écran — 256 px
couvre largement l'affichage en 96 px, écrans haute densité compris.

Ouvrir la modale des badges coûte encore 47,6 Mo pour 30 images.

**Non fait ici** : c'est un changement de 61 fichiers visuels, avec les
`image_path` en base à suivre, et ça se décide avant une release, pas pendant.
À traiter dans son propre lot.

### Fichiers touchés

- `profile/badges/badgesManager.js` — deux attributs sur la grille
- `tests-e2e/profile_payload.spec.js` — nouveau

---

## 2026-09-24 — Le badge d'un code événement se choisit dans une liste

La création d'un code événement demandait le **slug du badge dans un champ
libre**. Une faute de frappe ne se voit nulle part : le code est créé, il
apparaît actif dans le panneau, et il ne donnera jamais rien. Le joueur qui le
saisit reçoit « Code mal configuré — contacte un admin », et personne ne sait
pourquoi tant qu'on n'a pas relu la ligne en base.

C'est exactement le garde-fou que `api/badges/index.php` avait dû se donner : il
refuse la redemption **sans la consommer** quand le `badge_id` ne correspond à
rien. Autant empêcher l'erreur à la source.

### Ce qui change

Un bouton « Choisir… » ouvre la liste des 73 badges, avec image, nom, catégorie
et slug, et un filtre qui cherche dans les trois. Le catalogue est celui que
`admin/catalogs.js` charge déjà pour les onglets de détail utilisateur : rien de
nouveau à aller chercher.

Le champ reste affiché, en lecture seule, plutôt que remplacé par un `<select>` :
il montre le **slug exact** qui partira en base, ce qu'un admin doit pouvoir
relire. Et la création refuse désormais de partir sans badge choisi.

### Le piège de mise en page

Le bouton se retrouvait **sous** le champ de la colonne suivante, donc
inatteignable au clic — `min-width: auto` est la valeur par défaut d'un enfant de
flex : le champ refusait de descendre sous sa taille intrinsèque, la rangée
débordait de sa cellule de grille. `min-width: 0` règle le cas. Trouvé en
essayant le panneau pour de vrai ; aucun test unitaire ne l'aurait vu.

### Fichiers touchés

- `admin/badge_picker.js` — nouveau, `filtrerBadges()` + la modale
- `admin/event-codes.js` — bouton de choix, champ en lecture seule, garde-fou
- `admin/admin.css` — le sélecteur
- `tests/adminBadgePicker.test.js` — 9 cas sur le filtre (nom, slug, catégorie,
  sous-chaîne, ordre conservé, entrées incomplètes)

`admin/` reste hors périmètre i18n (outil interne, français, CLAUDE.md §5).

---

## 2026-09-24 — La page Nouveautés 2.3 est remplie

La palette **Pink Ribbon** était déjà en place (ouverture de la version) ; il
manquait le contenu des lots livrés depuis.

Trois sections ajoutées, toutes bilingues (`data-i18n-block`) :

- **🏅 Quatre badges et un titre** — chaque entrée avec son image, son nom et sa
  condition exacte, règle Hamza du 2026-09-19 : tout nouveau contenu est listé
  explicitement, pas de section « sans spoiler ». Le badge secret affiche
  « ??? — condition dévoilée sur le Discord à la sortie ».
- **🤝 Le classement des amitiés** — la troisième dimension du classement, et
  l'XP de Social Link qui ne se cache plus au rang 10.
- **🎖️ Vos badges, dans votre ordre** — réordonnancement et inspection, chacun
  présenté par le problème qu'il résout plutôt que par la fonctionnalité.

Deux correctifs ajoutés à la section Corrections, parce qu'ils sont visibles du
joueur : les fiches de lore qui donnaient la réponse, et surtout la perte des
badges épinglés sur un second appareil — celui-là, un joueur a pu le subir sans
comprendre.

### Un défaut trouvé en regardant la page

**Quatre images cassées** dans la grille des 146 portraits, déjà en ligne :
`baofu_p2_3`, `baofu_p2_4`, `akihiko_sanada_p3_3` et `koromaru_p3_3`. Ces
portraits ont été RÉIDENTIFIÉS après coup (les deux « Baofu » sont Zenkichi
Hasegawa, les deux médaillons sont Persona Q) : les fichiers ont été renommés et
déplacés dans la galerie, mais la page Nouveautés pointait encore les anciens
noms. Corrigé, avec les bons noms ET les bonnes légendes.

Deux styles de carte ajoutés au passage : `badge-card.rarity-legendary` — Memento
Vivere est le premier badge de cette rareté, seules les cartes de TITRE en
avaient un — et `badge-card.rarity-secret`.

### Vérification

Page ouverte dans un navigateur : **aucune image manquante**, 4 cartes de badge
et 1 carte de titre, les images de badge décodées, 24 blocs `fr` pour 24 blocs
`en`, structure équilibrée (76 `div`, 11 commentaires).

---

## 2026-09-24 — Réordonner ses badges épinglés

`profile.selectedBadges` est un tableau ORDONNÉ depuis toujours, et
`renderBadgesPreview()` le rend dans cet ordre. Le joueur n'avait simplement
aucun moyen d'en changer : l'ordre était celui dans lequel il avait épinglé, et
le corriger demandait de tout dépingler pour recommencer. Aucune migration n'a
donc été nécessaire — c'est le même champ.

### Pointer Events, pas glisser-déposer HTML5

L'API `dragstart`/`dragover`/`drop` **ne se déclenche pas au doigt** : sur mobile
elle ne fait rien du tout. Le jeu est très joué sur mobile — le dépôt a une suite
E2E entière à 390 px. Les Pointer Events couvrent souris, doigt et stylet avec le
même code, et le test tactile de ce lot est là précisément pour empêcher un
retour en arrière.

### Ce qui a demandé du soin

- **Le ✕ ne doit pas être avalé.** Un glissement ne démarre qu'après un seuil de
  6 px : en deçà, c'est un clic, et dépingler reste dépingler. Sans ce seuil, le
  ✕ serait devenu un jeu d'adresse.
- **Le navigateur rend les `<img>` déplaçables nativement.** Un appui sur l'image
  démarre son propre glisser, qui annule nos événements (`pointercancel`). Le
  réordonnancement marchait au clavier et pas à la souris, sans rien signaler.
  Neutralisé en CSS (`-webkit-user-drag`, `pointer-events: none` sur l'image) et
  par l'attribut `draggable="false"`.
- **Le clavier.** Les flèches gauche/droite déplacent le badge qui a le focus. Un
  réordonnancement au seul glissement aurait été inaccessible, alors que la
  rangée est atteignable en tabulation. Effet de bord utile : le `tabindex` rend
  aussi le ✕ atteignable au doigt via `:focus-within`.

### Le bug que ce lot a fait sortir

Le test E2E épinglait trois badges par l'API puis ouvrait la page — qui n'en
affichait aucun. Le serveur les avait, jusqu'à ce que la page les efface : c'est
ainsi qu'a été trouvé le bug de perte de données corrigé plus haut.

### Fichiers touchés

- `profile/badges/badges_reorder.js` — nouveau, `deplacerBadge()` + branchement
- `profile/badges/badgesManager.js` — branché après chaque rendu de la rangée
- `profile/badges/badges.css` — case déplaçable, cible, glisser natif neutralisé
- `tests/badgesReorder.test.js` — 10 cas sur `deplacerBadge()`, dont l'invariant
  « aucun badge perdu » vérifié sur TOUS les couples d'index, y compris hors bornes
- `tests-e2e/badges_reorder.spec.js` — souris, doigt, clavier, et le ✕ intact

### Deux pièges rencontrés dans les tests eux-mêmes

- `page.mouse` travaille en coordonnées de **fenêtre** : la rangée est sous la
  ligne de flottaison, le pointeur ne la touchait jamais. Le test accusait le code.
- Le contexte Playwright a besoin de `hasTouch: true`, sinon les événements
  tactiles ne partent pas du tout.

---

## 2026-09-24 — Ouvrir une page effaçait les choix de profil du serveur

### Le bug

`_syncLocalProfileToCloud()` (js/auth.js) poussait les champs de présentation —
avatar, couleur de bordure, wallpaper, musique, **badges épinglés**, titre équipé
— vers la base à **chaque chargement de page, sur toutes les pages**, et **avant
tout pull**.

Sur un appareil dont le profil local est vide, elle envoyait donc
`selected_badges: []`, `avatar_border_color: '#ffffff'` et le reste par défaut.
Le serveur perdait les choix du joueur.

Ce n'est pas un cas de laboratoire : c'est un **second appareil**, un navigateur
neuf, un cache vidé, une fenêtre privée. Reproduit en local — badges épinglés en
base, ouverture de la page profil sur un navigateur neuf, badges effacés en moins
de trois secondes, sans la moindre action du joueur.

Et c'est silencieux : aucune erreur, aucun signe. Le joueur constate juste, un
jour, que ses badges sont dépinglés.

### Comment il a été trouvé

Par accident, en écrivant le test E2E du réordonnancement des badges : le scénario
épinglait trois badges par l'API puis ouvrait la page, et la page ne les
affichait pas. Le serveur les avait bien — jusqu'à ce que la page les efface.

### Le correctif

La fonction lit désormais le profil du serveur **d'abord**, et ne propose que les
champs qu'il n'a pas encore, avec une vraie valeur en local. Le serveur gagne
toujours ; le local ne fait que combler les trous.

La raison d'être de cette fonction reste couverte : un joueur qui a personnalisé
son profil **avant** de créer son compte retrouve ses choix à la connexion. La
retirer purement et simplement aurait été jeter le bébé avec l'eau du bain.

Cas particulier assumé : `#ffffff` est la valeur par défaut du serveur, pas un
choix. Une couleur locale peut donc la remplacer — sans quoi la migration d'une
bordure ne marcherait jamais.

Si le serveur est injoignable, **rien n'est poussé** : pousser à l'aveugle est
exactement ce qui causait le problème.

### Fichiers touchés

- `js/auth.js` — `_syncLocalProfileToCloud()` réécrite, `_valeurUtile()`
- `tests-e2e/profile_no_overwrite.spec.js` — nouveau, les deux côtés : le serveur
  n'est plus écrasé, et la migration d'un profil local marche toujours

---

## 2026-09-24 — Consulter la fiche d'un badge sans l'épingler

Dans la grille, un clic sur un badge l'ÉPINGLE ou le DÉPINGLE. Le seul moyen d'en
lire la condition et la description était la bulle d'info **au survol** — et le
survol n'existe pas au doigt.

Sur mobile, un joueur qui voulait simplement savoir à quoi correspond un badge
n'avait donc qu'une option : le toucher, donc modifier ses badges épinglés pour
lire une phrase. Un œil sur chaque carte ouvre la fiche, et ne touche à rien.

### Ce qu'une fiche montre, et surtout ce qu'elle ne montre pas

Un badge **secret encore verrouillé** n'affiche ni son nom, ni sa condition, ni sa
description — « ??? » partout. Sans ça, l'œil serait devenu un moyen commode de
lire toutes les réponses, soit l'inverse exact de ce que « secret » veut dire.

Un badge verrouillé mais **non secret**, lui, montre sa condition : c'est tout
l'intérêt de la fiche, savoir ce qu'il reste à faire. Son image est grisée — la
fiche dit quoi faire, elle ne donne pas le visuel comme s'il était déjà gagné.

### Le piège

L'œil vit SUR la carte, qui porte un `onclick` qui épingle. Il arrête donc la
propagation de `click` **et** de `pointerdown`. Deux tests tiennent les deux
bouts : l'œil n'épingle jamais, et un clic sur la carte épingle toujours — le
second existe pour que le correctif du premier ne neutralise pas le comportement
normal.

Autre détail : le bouton reste **visible en permanence sans pointeur fin**
(`@media (hover: none)`). Une opacité 0 par défaut l'aurait rendu introuvable
exactement dans le cas d'usage qui a motivé le lot.

### Fichiers touchés

- `profile/badges/badge_inspect.js` — nouveau, `construireFiche()` + panneau
- `profile/badges/badgesManager.js` — branché après les clics de carte
- `profile/badges/badges.css` — l'œil et la fiche
- `lang/*.json` — 3 clés × 6 langues
- `tests/badgeInspect.test.js` — 16 cas, dont le secret verrouillé et
  l'échappement du contenu
- `tests-e2e/badge_inspect.spec.js` — l'œil n'épingle pas, la carte épingle
  toujours, Échap ferme la fiche sans fermer la modale derrière

---

## 2026-09-24 — Huit fiches de lore Expert donnaient la réponse

### Ce qui fuitait

La fiche anglaise de **Terpsichore**, en mode Personae Expert, se terminait par :

> « Her name survives in English as *terpsichorean*, meaning anything pertaining
> to dance. »

La réponse, à deux lettres près, en clair, dans le mode dont tout l'intérêt est
de ne pas la donner. Même défaut pour **Moros / « morose »** en cinq langues et
pour Terpsichore en français et en allemand : **huit fiches**.

`maskTerms()` (js/gameCore.js) masque des **mots entiers** — sa frontière de fin
est `(?=$|[^\w])`. Un mot dérivé du nom passe donc à travers : les lettres en
plus font échouer la frontière. À l'inverse, l'allemand « morös » était déjà
masqué, parce qu'il se replie exactement sur « moros » (foldText retire le
tréma) et reste un mot entier.

### Pourquoi ça a dormi si longtemps

Le test E2E `expert-personae.spec.js` ne regarde que **la cible du jour**. La
fuite n'était donc visible que le jour où le tirage tombait sur Terpsichore —
elle a attendu que la CI tombe dessus, le 2026-09-24, sur une branche qui n'avait
rien à voir (l'onglet « Animés »).

### Correctif

Les mots dérivés entrent dans la liste `mask` de leur fiche : `terpsichorean`
(en), `terpsichoréen` (fr), `terpsichoreisch` (de), `morose` (en/fr), `moroso`
(es/it/pt). La phrase reste lisible, le mot devient `▮▮▮`.

Non touchés, et volontairement : `terpsicoreo` (es), `tersicoreo` (it),
`terpsicoreano` (pt) ne contiennent pas littéralement le nom.

### Le test qui manquait

`tests/expertLoreMasking.test.js` audite les **936 fiches des six langues**, tous
les jours, masquage appliqué.

La règle demandait un peu de soin : une recherche de sous-chaîne nue produit des
faux positifs — « Nella » (it) contient « Ella », « inúmeros » (pt) contient
« Eros », et aucun des deux ne donne quoi que ce soit. Le critère retenu est
donc : **le nom fuit s'il apparaît à une position non précédée d'une lettre**.
C'est ce qui sépare un dérivé (`terpsichore|an`, le nom ouvre le mot) d'une
coïncidence de fin (`N|ella`).

Le même critère remplace la comparaison naïve du test E2E, qui aurait échoué les
jours où la cible s'appelle Ella ou Eros — un deuxième piège de calendrier, resté
invisible pour la même raison que le premier.

Trois garde-fous en plus : chaque fiche doit avoir au moins un terme à masquer,
le masquage doit laisser une trace visible quand il agit (sinon les deux premiers
tests passeraient au vert pour de mauvaises raisons), et la règle elle-même est
vérifiée sur les trois cas réels.

### Fichiers touchés

- `personaeMode/database/expert_lore/{en,fr,de,es,it,pt}.json` — 8 termes ajoutés
- `tests/expertLoreMasking.test.js` — nouveau, 5 cas
- `tests-e2e/expert-personae.spec.js` — critère aligné
## 2026-09-23 — L'XP de Social Link ne se cache plus au rang 10

### Ce qui était en cause

Le **serveur n'a jamais plafonné l'XP**. `add_social_link_xp` (procédure stockée) et
son équivalent PHP `personadle_sl_add_xp()` font tous deux `xp = xp + montant`, sans
borne ; seul le RANG s'arrête à 10, parce qu'il vaut
`MAX(rank WHERE xp_required <= xp)` et que la table `social_link_ranks` s'arrête à
2 700. Vérifié en base : un lien poussé à 7 700 XP reste au rang 10 sans rien perdre.

Le plafond était donc purement **visuel**. Une fois le rang 10 atteint,
`_renderGauge()` remplaçait le compteur par « ✨ MAX — True Confidant » et masquait le
bloc « comment gagner de l'XP ». Deux amitiés de 2 700 et de 50 000 XP s'affichaient à
l'identique, et le jeu disait à ceux qui jouent le plus ensemble qu'ils n'avaient plus
rien à gagner — alors que c'est cette XP qui départagera les amitiés dans le classement
Amitié (lot 9).

### Ce qui change

- Le total d'XP reste affiché au rang 10 : « ✨ MAX — True Confidant · 7 700 XP ».
- Une ligne dorée annonce l'XP gagnée **au-delà** du seuil : « +5 000 XP au-delà du
  rang 10 ». Absente tant qu'on vient juste d'atteindre le rang.
- Le mémo « comment gagner de l'XP » ne disparaît plus au rang 10.
- Les nombres passent par `toLocaleString()` : « 7 700 » et non « 7700 ». Le séparateur
  de milliers varie selon la langue, le coder en dur l'aurait faux dans cinq cas sur six.

Le rang reste borné à 1-10 : rien n'est touché côté serveur, aucune migration.

### Défaut de fond corrigé au passage

Le helper `t(cle, repli, vars)` de `js/social-link.js` interpolait `{{variable}}` dans
la **traduction** mais pas dans le **texte de repli**. Sans i18n chargé — ce qui arrive,
la jauge pouvant se rendre avant — ou avec une clé manquante dans une langue, le joueur
lisait littéralement « +{{xp}} XP au-delà du rang 10 ». `social.howto_done_today`
portait déjà ce défaut depuis la 2.1.

C'est le test qui l'a trouvé, pas la relecture : la première version du cas attendait
« 5000 » et a reçu « +{{xp}}XPbeyondrank10 ».

### Fichiers touchés

- `js/social-link.js` — `fmtXp()`, XP au-delà du seuil, mémo conservé, repli interpolé
- `css/social-link.css` — `.sl-xp-beyond` (or, comme les autres marqueurs de rang max)
- `lang/*.json` — `social.xp_beyond_max` × 6 langues
- `tests/social-link.test.js` — 6 cas : total affiché, ligne « au-delà » présente puis
  absente au seuil exact, mémo conservé, barre pleine et rang figé à 10, et le repli
  qui n'affiche jamais `{{`

---

## 2026-09-24 — Le classement gagne une dimension « Social Link »

Une troisième pastille à côté de Normal et Expert — et la seule qui change la
**nature** de la ligne : on n'y classe plus des joueurs mais des **amitiés**. Un
rang y décrit une relation, pas une performance.

### Pourquoi l'XP et pas le rang

Le rang s'arrête à 10 (2 700 XP) et beaucoup de paires actives y sont déjà : les
départager par le rang donnerait des dizaines d'ex æquo. L'XP, elle, n'a jamais
été plafonnée côté serveur — c'est le lot 8 qui l'a rendue visible, et c'est ici
qu'elle sert. Sur la base de dev, les rangs 2 à 5 sont tous au rang 10 et ne se
distinguent que par 30 XP d'écart.

### Ce qui est exposé, et ce qui ne l'est pas

Pseudo et avatar des deux joueurs — exactement ce qu'un profil public montre
déjà. **Pas de code ami** : il sert à ajouter quelqu'un, il n'a rien à faire dans
une liste publique (le classement normal ne le donne qu'aux utilisateurs
authentifiés, et c'est déjà une exception). Un test E2E le verrouille.

Les liens à **0 XP sont exclus** : sans ça le classement se remplirait de paires
qui viennent de s'ajouter et n'ont rien fait ensemble. Jointure stricte sur
`is_deleted = 0` des deux côtés — un lien qui n'a plus ses deux joueurs n'est
plus une amitié.

### Choix d'implémentation

- **`renderBonds()` est une fonction séparée**, pas `renderLeaderboard()`
  paramétré : la ligne n'a ni la même structure (deux avatars, deux pseudos, un
  lien au centre) ni le même sens. Fondre les deux en branches aurait rendu les
  deux illisibles.
- **Pas de podium.** Un top 3 en marches récompense des individus ; ce classement
  n'en récompense aucun.
- **Les filtres sans objet sont MASQUÉS**, pas grisés : un groupe grisé laisse
  croire qu'il s'appliquera peut-être.
- Le bandeau de filtres dit ce que le classement range au lieu de rappeler
  « tous les modes · tout temps · victoires », qui serait faux ici.

### Un défaut trouvé en vérifiant dans le navigateur

Les groupes de filtres restaient affichés alors que la classe `hidden` était bien
posée : **`.hidden` n'est pas une classe utilitaire globale** sur cette page —
seules `.modal.hidden` et `.lb-pagination.hidden` existaient. La classe était
appliquée et ne peignait rien. Une règle `.lb-filter-group.hidden` explicite
règle le cas. Invisible en test unitaire : jsdom ne calcule pas les styles.

### Fichiers touchés

- `api/leaderboard/index.php` — `buildBondsLeaderboard()`, branche `view=bonds`
- `js/api.js` — paramètre `view` optionnel
- `profile/leaderboard/leaderboard.js` — état `bonds`, `renderBonds()`, `fmtXp()`,
  bandeau dédié, masquage des filtres
- `profile/leaderboard/leaderboard.html` — la pastille
- `profile/leaderboard/leaderboard.css` — pastille rose, ligne d'amitié, mobile
- `lang/*.json` — 5 clés × 6 langues
- `tests-e2e/leaderboard_bonds.spec.js` — tri par XP, aucun code ami, lien à 0 XP
  exclu, paires affichées, filtres masqués puis rendus au retour sur Normal

---

## 2026-09-23 — Onglet « Animés » dans la galerie de portraits

Six portraits animés de Kotone Shiomi et Theodore entrent dans la galerie, et la
galerie gagne un filtre **Tous / Animés**.

### Ce qui a changé de direction

Ce lot était d'abord conçu comme des **portraits à débloquer** : un pack Kotone accordé
par un rituel (jouer les six modes avec elle pour cible, porter son titre), une table
`avatars`, une table `user_avatars`, un `condition_type` dédié et une réconciliation
serveur. Tout cela est retiré — décision Hamza du 2026-09-23 : l'idée elle-même n'est
pas bonne. Un portrait de profil n'est pas une récompense, c'est un moyen d'expression ;
en verrouiller une partie punit surtout le joueur qui arrive après.

Il ne reste donc **aucune logique de déblocage** : les six portraits sont dans
`img/avatar/` comme les 351 autres, disponibles dès la première connexion.

### Le filtre, et pourquoi il ne se lit pas dans l'extension

La galerie compte 357 portraits dont 19 qui bougent. Sans filtre, celui qui vient
chercher un portrait animé doit tout parcourir en guettant les pastilles.

Le point délicat est de savoir **lesquels bougent**. L'ancienne pastille « GIF » se
contentait de regarder si le nom finissait par `.gif` — faux des deux côtés : elle
ratait les six WebP animés de Kotone, et aurait étiqueté un `.gif` fixe. La galerie
contient par ailleurs une douzaine de `.webp` parfaitement immobiles.

`scripts/sort_avatars_data.mjs` relit donc les premiers kilo-octets de chaque fichier
et en déduit `ANIMATED_AVATARS`, exporté par `profile/avatars_data.js` :

- **WebP** — conteneur RIFF portant un chunk `ANIM`/`ANMF` ;
- **GIF** — l'extension d'application `NETSCAPE`, ou au moins deux blocs d'extension de
  contrôle graphique (donc deux images).

La liste est **générée**, jamais écrite à la main : un portrait animé importé demain y
entre tout seul au prochain `npm run avatars:sort`.

### Fichiers touchés

- `scripts/avatar_census.js` — les 6 fichiers rattachés à Kotone Shiomi et Theodore (P3)
- `scripts/sort_avatars_data.mjs` — `estAnime()` + émission de `ANIMATED_AVATARS`
- `profile/avatars_data.js` — régénéré (357 portraits, 19 animés)
- `profile/profile.html` — la barre de filtre dans le volet Avatar de l'atelier
- `profile/profile-page.js` — filtrage par groupe, pastille `ANIM` lue dans la liste
- `profile/profile-page.css` — les onglets de filtre (`min-height: 0`, cf. §7)
- `lang/*.json` — 3 clés × 6 langues
- `tests/avatars_gallery.test.js` — 4 cas : la liste doit être **exactement** l'ensemble
  des fichiers qui bougent sur le disque. La vérification relit les octets au lieu
  d'importer la fonction du générateur — sinon elle confirmerait seulement que le
  générateur est d'accord avec lui-même.
- `tests-e2e/avatars_animated_filter.spec.js` — un compte neuf les voit tous, le filtre
  réduit la grille, le WebP animé se décode, et le choix est bien persisté côté serveur

### Angle mort connu

Les six fichiers pèsent 1,8 Mo à eux seuls (les deux Theodore en font 1 Mo). Ils sont
chargés en `loading="lazy"` comme le reste de la galerie, donc seulement quand on
défile jusqu'à eux, mais l'onglet « Animés » les met tous les six au premier écran. À
surveiller si d'autres animés arrivent.

---

## 2026-09-24 — Quatre badges, un titre, et une table pour les défis relevés

Visuels fournis par Hamza. Conditions arrêtées avec lui le 2026-09-23.

| Slug | Condition | Rareté |
|---|---|---|
| `chord_progression` | 10 défis d'ami relevés en mode Musique | epic |
| `birds_different_feather` | Akechi + Kitazato en Silhouette, Crow + Messa en All-Out Attack | rare |
| `memento_vivere_mori` | Makoto et Kotone dans les 6 modes + leurs 4 thèmes | **legendary** |
| `her_own_orpheus` | secret — code `IAMNOTAPRINCESS`, dévoilé à l'annonce Discord | epic |
| `tatsuya_maya_deja_vu` *(titre)* | Tatsuya et Maya en Classique ET en Silhouette | epic |

`memento_vivere_mori` est le deuxième badge **legendary** du catalogue, après
`wonder_go_beyond` côté titres : c'est son pendant Persona 3.

### Pourquoi une table `challenge_wins`

Le badge Chord Progression compte des défis relevés. La donnée existe déjà dans
`messages` (`type='challenge'`, `status='beaten'`) — mais elle n'y est pas
**durable** : `DELETE /api/messages/:id` autorise un joueur à supprimer ses
messages. Compter les lignes vivantes ferait reperdre le badge à qui range sa
boîte de réception, ce que la règle de monotonie interdit (CLAUDE.md §7).

`game_sessions` ne pouvait pas servir non plus : aucune colonne n'y dit qu'une
partie venait d'un défi, et la session est enregistrée par un appel séparé de
celui qui marque le défi relevé.

D'où une table minuscule, **en ajout seul**, écrite dans `api/messages/index.php`
au moment exact où le serveur valide la transition `accepted → beaten`. C'est le
seul endroit où il *sait* : il y vérifie déjà que seul le destinataire peut
marquer un défi relevé, et depuis quel état. Rien n'est cru sur parole du client.
Sa clé unique `(user_id, message_id)` absorbe un PATCH rejoué par la file de
relance. Pas de clé étrangère vers `messages` : le message peut disparaître, le
fait reste acquis — une cascade réintroduirait le problème qu'on résout.

### Deux défauts trouvés PAR les tests

**1. `targetSetMet()` accordait les ensembles inconnus.** Le helper client
faisait `(TARGET_SETS[cle] || []).every(...)` — et `[].every()` vaut `true`. Un
badge dont l'ensemble n'était pas encore déclaré côté client se débloquait donc
tout seul, sur un profil vierge. Les deux nouveaux badges `targets_found` se sont
allumés immédiatement, et `badgesConditions.test.js` (« aucun badge ne se
débloque sur un profil VIERGE ») l'a signalé. Le helper est désormais fermé.

Un test l'affirmait pourtant explicitement (`unlocks_wonder_shujin.test.js`,
« aucune exigence → vrai côté client, le serveur refuse »). Deux tests se
contredisaient ; le principe anti-« always true » l'emporte, et pour une raison
concrète : côté joueur, l'ancien comportement voulait dire voir le badge
s'allumer en fin de partie puis disparaître au rechargement.

**2. Une apostrophe cassait le miroir client ↔ serveur.** `It's Going Down Now`
avait d'abord été écrit entre guillemets doubles en PHP. L'extracteur de
`unlocks_wonder_shujin.test.js` ne lit que les chaînes à apostrophes simples :
l'apostrophe non échappée lui faisait avaler tout le texte suivant, et les cibles
d'après passaient pour absentes. Écrite `'It's Going Down Now'`, tout rentre
dans l'ordre — et le commentaire sur place explique pourquoi.

### Nouveau garde-fou : les cibles doivent être TIRABLES

`ConditionVocabularyTest::testEveryTargetSetNameCanActuallyBeDrawn` confronte
chaque nom de `PERSONADLE_TARGET_SETS` à `api/data/daily_pools.json`.

Une faute de frappe dans un nom de cible ne casse rien de visible : le badge se
contente de n'être jamais accordé, à personne, pour toujours. Ni la
réconciliation ni le test de catalogue ne le verraient — ce dernier **sème** les
sessions avec les noms du set, donc il confirme seulement que le set est d'accord
avec lui-même. Ici on repart de ce que le jeu peut réellement tirer. Le test
couvre les cinq ensembles, les anciens compris (242 assertions).

Il refuse aussi un ensemble qui exigerait plus de cibles qu'il n'en nomme.

### Nouveau `condition_type` : `mode_challenge_wins`

`condition_value` défis relevés dans `condition_mode`. Comme tout nouveau type :
un `case` serveur, une entrée au vocabulaire, et un cas de semis dans
`BadgeWallpaperCatalogTest` — qui prouve que le badge est bien accordé par la
réconciliation au seuil exact (CLAUDE.md §7).

### Fichiers touchés

- `sql/migrations/054_badges_titles_2_3.sql` — table + 4 badges + 1 titre + code
- `sql/bdd_mysql.sql` — miroir (rejoué sur base vierge, puis 054 par-dessus : no-op)
- `api/lib/condition_check.php` — 3 ensembles, `mode_challenge_wins`, vocabulaire
- `api/messages/index.php` — écriture dans `challenge_wins` sur `beaten`
- `profile/badges/badgesData.js` — 4 entrées, 3 ensembles clients, helper fermé
- `profile/badges/images/` + `profile/titles/` — 5 visuels
- `lang/*.json` — 4 badges × nom/condition/description × 6 langues
- `tests/php/` — catalogue (73 badges, 23 titres), vocabulaire, semis du nouveau type
- `tests/` — parité, i18n, conditions, miroir client ↔ serveur

### Nom du badge secret

D'abord nommé « Soul Phrase », refusé par Hamza : c'est l'**opening de Persona 3
Portable**, pas un nom disponible. Renommé **« Her Own Orpheus »**, qui décrit ce
que montre l'image — Kotone avec SA version d'Orpheus, distincte de celle de
Makoto — et ne reprend le titre d'aucune chanson.

Contrairement à « Soul Phrase », ce nom se traduit : il sort donc de
`KEEP_ORIGINAL` dans `badgesI18n.test.js` et a ses six traductions.

Code du badge : **`IAMNOTAPRINCESS`** (choisi par Hamza).

---

## 2026-09-22 — Le bouton « Sauvegarder » des paramètres était hors champ, et le panneau ne défilait plus

Signalé par **Gyotre** : « quand on modifie nos paramètres depuis notre profil, on ne voit
pas le bouton sauvegarder ». En creusant, **deux** défauts distincts, dont le second est
plus grave que celui rapporté.

### Défaut 1 — le bouton sortait par le bas

`.sm-panel` est un conteneur défilant (`max-height: 88vh`) et `.sm-save` en était le dernier
enfant. **Sur la page profil uniquement**, la zone de danger est montée en plus — elle
dépend de `window._personadleDanger`, que seule cette page pose — ce qui allonge le panneau
au point de pousser le bouton sous la ligne de flottaison. D'où un bug invisible depuis
l'accueil, où la même modale tient à l'écran.

Correctif : `.sm-save` et `.sm-save-status` passent dans un `.sm-footer` **collant**
(`position: sticky; bottom: 0`), dernier enfant du panneau.

### Défaut 2 — le panneau ne défilait pas du tout

Trouvé en corrigeant le premier. Le bloc « Identité Persona 5 », en bas de
`css/settings-modal.css`, redéclare `.sm-panel { overflow: hidden }` — **même sélecteur,
même spécificité, déclaré après** le `overflow-y: auto` du bloc principal. Il gagnait donc.

Mesuré dans Chromium, profil connecté, fenêtre 1280 × 720 :

| Mesure | Avant | Après |
|---|---|---|
| `overflow-y` calculé | `hidden` | `auto` |
| Hauteur visible / contenu | 690 px / **1054 px** | idem |
| Contenu inatteignable | **364 px** | 0 |
| Bas de la zone de danger | **213 px sous** le bord du panneau | atteignable |

Sans barre de défilement ni molette ni tactile, **« Réinitialiser le profil » et
« Supprimer mon compte » étaient inaccessibles** sur une fenêtre de cette hauteur. Seul
`scrollTop` en JS passait encore — ce qui rendait le défaut invisible à tout test qui
défile par script plutôt qu'à la molette.

Correctif : `overflow: hidden` → `overflow-x: hidden`. Seul l'axe horizontal a besoin d'être
coupé, pour la diagonale décorative `::before` (top/right négatifs) ; verticalement, un
dépassement au-dessus du bord haut n'est de toute façon pas atteignable au défilement.

### Défaut 3 — le pied laissait une bande de 27 px

Constaté à la capture d'écran, puis mesuré. Un élément collant est borné par son **bloc
conteneur** — la content box du panneau —, pas par le bord du panneau : tant que `.sm-panel`
gardait `padding-bottom: 26px`, le pied s'arrêtait 27 px au-dessus du bord et le contenu
défilait visiblement dans cette bande. Une marge négative n'y change rien, la contrainte
étant le bloc conteneur. Le `padding-bottom` a donc été **déplacé du panneau vers le pied**.

### Défaut 4 — la classe `hidden` de l'indicateur n'existait pas

`_save()` pose et retire `hidden` sur `#smStatus` depuis toujours, mais **aucune règle ne la
définissait** : ni dans `settings-modal.css`, ni dans `global.css`, qui ne connaît que
`.modal.hidden` et `.sm-danger.hidden`. L'indicateur était donc toujours dans le flux, vide,
et une assertion « il est visible » ne prouvait rien. Dans un pied collant, cette bande coûte
de la hauteur utile à chaque ouverture. Ajout de `.sm-save-status.hidden { display: none }`
— le pied passe de 132 px à 85 px, soit ~47 px rendus au contenu.

### Détails techniques

- `js/settings-modal.js` — `.sm-footer` enveloppe le bouton et l'indicateur. Il doit rester
  le **dernier** enfant de `.sm-panel`, sinon il recouvrirait la zone de danger au lieu de
  flotter au-dessus du contenu qui défile.
- `css/settings-modal.css` — `.sm-footer` (collant, marges latérales négatives pour couvrir
  la largeur du scrollport, fond opaque, suivi en dark mode et dans la requête média 480 px),
  `padding-bottom` déplacé, `overflow-x`, `.sm-save-status.hidden`.
- `tests/settings_modal.test.js` — 2 cas de **structure** (le pied existe et contient les
  deux éléments ; il reste le dernier enfant, après la zone de danger). jsdom ne calcule
  aucune mise en page : ces cas ne prouvent rien sur la visibilité, et le commentaire le dit.
- `tests-e2e/settings_modal.spec.js` — **nouveau fichier**, 5 scénarios, c'est lui qui prouve
  le correctif : visible sans défiler depuis le profil (720 px, zone de danger vérifiée
  présente pour que le test garde son sens), reste visible après défilement dans les deux
  sens, mobile 390 × 844 avec clic réel qui enregistre, défilement **à la molette** jusqu'à
  la zone de danger, et le contre-cas depuis l'accueil. Plus une assertion géométrique :
  le bas du pied ne doit pas être à plus de 2 px du bas du panneau.

### Vérifications

- Les 5 scénarios E2E **échouent tous sur `develop`** (fix retiré par `git stash`) —
  `expect(locator).toBeInViewport() failed` sur chacun. Les 2 cas jsdom aussi.
- Rendu contrôlé en capture : diagonale P5 toujours clippée, coins arrondis intacts, bordure
  haute rouge en place, zone de danger atteignable à la molette.
- `npm run lint` ✅ · suites Vitest ✅ · E2E local ✅ (stack Docker).

### Angles morts connus

- Le bloc « Identité Persona 5 » redéclare `.sm-panel` et `.sm-title` en fin de fichier avec
  des `!important` — il reste un piège à cascade. Il n'est pas refondu ici : ce serait un
  autre lot, et le commentaire ajouté sur place explique au moins pourquoi `overflow` ne
  doit plus être touché.
- Le seuil de 720 px de hauteur est celui testé. Plus bas (fenêtre très courte, mobile en
  paysage), le pied reste collant mais la zone de contenu se réduit d'autant.
---
## 2026-09-22 — L'âge « 60+ » manquait au barème de comparaison du mode Classique

Signalé par Hamza, capture à l'appui : cible Bunkichi (`80+`), essai Mutatsu (`60+`)
affiché **en rouge**, alors que Shuji Ikutsuki (`21-40`) et Naoya Todou (`15-20`)
sortaient bien en orange avec une flèche vers le haut sur la même grille.

Le mode Classique a deux sources de vérité sur l'âge qui ne se parlaient pas :

- `VALID_AGES` (`scripts/validate_characters.js`) décide quelles tranches un personnage
  a le droit de porter — et contient `60+` depuis toujours ;
- le barème de `convertAgeToValue()` (`classiqueMode/modeClassique.js`) décide lesquelles
  savent se comparer — et ne l'avait **jamais** reçue.

Une tranche hors barème renvoie `-1`, et `compareAttribute()` traite `-1` comme « tranche
non reconnue » → `status: "wrong"`, donc rouge sans flèche. Mutatsu est le **seul**
personnage du jeu sur 184 à porter `60+` : le trou est resté invisible jusqu'à ce qu'une
partie tombe sur lui.

### Détails techniques

- `classiqueMode/modeClassique.js` — `"60+": 65` ajouté au barème (entre `40+` → 50 et
  `80+` → 85), et le commentaire de `convertAgeToValue()` dit désormais explicitement que
  ce barème doit couvrir toute tranche de `VALID_AGES` sauf `Unknown`.
- `tests/modeComparisons.test.js` — 3 cas ajoutés. Le scénario exact rapporté, mais
  surtout **deux garde-fous de classe** plutôt que le seul cas vécu :
  - `covers every canonical bracket the schema validator allows` importe `VALID_AGES` et
    échoue en nommant la tranche fautive dès qu'une tranche acceptée par le schéma n'est
    pas au barème ;
  - `keeps the brackets strictly ordered` vérifie que les valeurs sont strictement
    croissantes et sans doublon — une future tranche mal placée inverserait des flèches
    sans rien casser d'autre.

`Unknown` reste volontairement hors barème : une tranche non ordonnable ne peut pas
produire de flèche. L'égalité stricte la couvre déjà en amont (`value === targetVal`).

### Angles morts connus

- `convertAgeToValue()` est le **seul** barème d'âge du dépôt — vérifié par recherche sur
  tout le code JS, PHP, JSON et HTML. Il n'existe pas de miroir PHP côté anti-triche :
  `api/lib/daily_target.php` recalcule la cible du jour, pas la comparaison d'attributs.
- Les grilles déjà affichées chez un joueur ne sont pas recalculées : la correction vaut
  pour les parties suivantes.

---

## 2026-09-22 — Deux All-Out Attack P5X : Luce Notte et Soy Pioneer

Les deux tenues 5 étoiles livrées par Hamza dans `New Data.zip`. Chacune est une entrée
**à part**, la tenue de base restant devinable séparément — comme tous les skins depuis
`Wonder Summer`.

### Noms : « Notte » et « Pioneer », pas ceux des fichiers source

Les fichiers livrés se contredisaient. Vérifié avant d'écrire la donnée, parce que c'est
le nom que le joueur tape dans l'autocomplétion :

| Personnage | Dossier livré | Fichiers | Nom retenu | Source |
|---|---|---|---|---|
| Shoki Ikenami | `Luce Night` | `Luce_Notte_full_appearance`, `Shoki's_Notte_Mask` | **Luce Notte** | lufel.net → « Shoki·Notte » |
| Shun Kano | `Soy Pioneer` | `Shun's_Pioneer_Mask` **mais** `Soy_Frontier_full_appearance` | **Soy Pioneer** | lufel.net → « Shun·Pioneer » |

« Night » est une traduction de *Notte*, et « Frontier » un nom de datamine antérieur (le
wiki décrit encore la tenue sous ce nom) que l'un des fichiers porte encore. Un cas de test
interdit explicitement le retour en arrière sur ces deux noms.

### Assets

Trois fichiers par personnage, dont l'absence ne lève **rien** au build :

- `database/allOutAttack/<gif>.webp` — l'animation floutée à deviner ;
- `database/img/<gif>.webp` — le portrait masqué (autocomplétion, lignes d'essai) ;
- `database/img/<gif>_Battle.webp` — l'illustration révélée en fin de partie.

Les masques et illustrations viennent du zip tels quels. Les animations sont réencodées
depuis les mp4 de présentation, **calées sur les entrées de base** des deux mêmes
personnages (`Luce.webp`, `Soy.webp`) : 800 × 450, ~20 fps, `libwebp` q=65.

| Fichier | Dimensions | Images | Poids |
|---|---|---|---|
| `Luce.webp` (existant) | 800 × 450 | 126 | 4,8 Mo |
| `Soy.webp` (existant) | 800 × 450 | 153 | 4,7 Mo |
| `Luce_Notte.webp` | 800 × 450 | 132 | 4,9 Mo |
| `Soy_Pioneer.webp` | 800 × 450 | 149 | 5,7 Mo |

Soy Pioneer sort 1 Mo au-dessus de sa base à qualité égale (contenu plus détaillé). Baisser
sa qualité pour gagner ce méga aurait créé un écart de rendu entre deux fichiers voisins :
les deux restent bien sous le lot 2.2 (`Berry_Summer` 8,5 Mo, `Bui_Cosmic` 8,7 Mo), ce qui
suffit au regard du poids du dépôt (cf. ROADMAP).

### Détails techniques

- `allOutAttackMode/database/aoaCharacters.js` — section « Skins 2.3 », entrées ajoutées
  **en fin de liste** pour ne pas décaler les index existants.
- `allOutAttackMode/database/portraitsMap.js`, `personas_allOut.js` — les deux tables que
  l'oubli rend silencieux : sans `portraitsMap` pas de portrait, sans `personas_allOut` le
  personnage n'est jamais proposé à la saisie, donc injouable.
- `api/data/daily_pools.json` — régénéré (`npm run pools:build`) : `alloutattack` passe à 77
  entrées, les deux nouveaux noms y figurent avec leur opus.
- `tests/content_aoa_skins_2_3.test.js` — **nouveau**. L'essentiel est un garde-fou
  *général*, pas une vérification des deux seules entrées du lot : les trois fichiers
  existent pour **tout** le roster, chaque nom est dans `portraitsMap` en pointant sur son
  propre `gif`, aucun nom ni `gif` en double, et chaque animation est réellement animée
  (chunk `ANIM` du conteneur RIFF lu à la main, pour ne pas ajouter de décodeur d'image aux
  dépendances de test).
- `PersonaDLE 2.3/PersonaDLE_Update.html` — deux cartes thématiques `.aoa-card-notte` et
  `.aoa-card-pioneer`, sur le principe de `Wonder Shujin` en 2.2 : la carte emprunte la
  palette de l'attaque. Notte en nuit vénitienne (vitrail violet, or, cramoisi, perles du
  masque) ; Pioneer en plein jour western (trame de BD bleue, ceinturon de cuir clouté,
  étoiles de shérif). Les deux fixent leurs couleurs dans les **deux** thèmes : une carte
  Pioneer qui basculerait en sombre perdrait le blanc du costume, qui est le sujet.

### Vérifications

- Garde-fou d'assets testé **en retirant un fichier** : il échoue en nommant le fichier
  manquant, il ne se contente pas de passer.
- Les six assets servis en 200 `image/webp` par la stack Docker.
- Conduit dans le navigateur : les deux noms sortent à l'autocomplétion du mode, chacun avec
  son portrait effectivement chargé (`naturalWidth > 0`), zéro erreur d'image.
- Cartes du changelog rendues en capture, aucune image cassée, aucune requête en erreur.
- `npm test` ✅ · `npm run data:check` ✅ · `npm run pools:check` ✅ · `npm run lint` ✅.

### Angles morts connus

- Les animations portent les filigranes de la chaîne source (« Faz » + un identifiant en bas
  de cadre). **C'est le cas de tout le roster existant** — `Luce.webp` les porte déjà aux
  mêmes positions. Les retirer sur deux entrées sur plus de cent aurait créé l'incohérence,
  pas l'inverse ; un nettoyage se ferait sur l'ensemble ou pas du tout.
- Le mode masque la réponse par un flou CSS (`INITIAL_BLUR = 20`, `BLUR_STEP = 3`), pas en
  cuisant l'effet dans les pixels — le piège « un filtre CSS ne cache rien » de CLAUDE.md §7
  vaut donc ici aussi. Préexistant à ce lot, non traité : ce serait le pendant de
  `js/silhouette_mask.js` pour une image animée, soit un lot à soi seul.
- Ajouter deux entrées change le modulo du tirage quotidien : la cible du jour de
  `alloutattack` n'est plus la même qu'avant le lot. Inhérent à tout ajout de contenu.
---
## 2026-09-22 — 31 portraits de profil importés et rangés

Le dossier `NEW PFP` livré par Hamza. La galerie passe de **204 à 235** portraits.

### Renommage : les noms livrés ne pouvaient pas rester

Les fichiers arrivaient sous leur nom de téléchargement : emoji (`ᯓ𔘓`, `★☆`, `♡゙᷐ᩧ`),
espaces multiples, `(1)`/`(2)`, diacritiques combinants. Au-delà de la règle snake_case
(CLAUDE.md §4), ces noms **échouent à la liste blanche du serveur**
(`personadle_validate_avatar`, `api/lib/validation.php`, regex
`^[A-Za-z0-9_-]+\.(gif|png|jpe?g|webp|avif)$`). Un avatar refusé reste **local** : jamais
persisté sur le compte, écrasé au prochain `pullProfileFromCloud`, absent sur un autre
appareil — et sans le moindre message. C'est exactement le défaut que
`tests/avatars_gallery.test.js` documente depuis l'import de septembre.

Format retenu : `<personnage>_<opus>[_n].jpg`.

### Identification : à l'œil, pas au nom de fichier

Chaque portrait a été identifié **visuellement** (planche-contact numérotée) plutôt que
déduit du nom livré, qui est souvent approximatif. Ce qui a changé le classement :

- `#shokiikenami … (1).jpg` est Shoki dans sa tenue **Notte** (masque cramoisi et or), pas
  sa tenue de base → `shoki_ikenami_notte_p5x.jpg`, cohérent avec le lot All-Out Attack ;
- `sophia.jpg` est **Sophia de P5 Strikers** (le cœur sur la tête) — confirmé contre son
  entrée du dataset (`opus: ["P5S"]`, arcane Hope, persona Pithos) → groupe P5, que ce
  groupe couvre déjà (P5 / P5R / P5S) ;
- `summer_araka_sakai.jpg` → « araka » est une coquille pour **Ayaka** Sakai ;
- `Wonder And Joker Matching 1_2` : vérifié contre `img/avatar/Wonder.jpg` — mêmes cheveux
  roux, mêmes yeux rouges, c'est bien Wonder.

### Répartition

| Groupe | Nombre |
|---|---|
| P5X | 25 |
| P3 (Kotone Shiomi) | 4 |
| P4 (Rise Kujikawa) | 1 |
| P5 (Sophia) | 1 |

### Makoto Yuki puis Kotone Shiomi, en tête du groupe P3

Deux demandes de Hamza en cours de lot : regrouper **tous** les portraits de Kotone d'un
seul bloc — anciens et nouveaux mêlés, pas un tas par lot —, puis faire de même pour Makoto
Yuki et placer les deux protagonistes en **tête** du groupe P3, Makoto d'abord.

Le groupe s'ouvre donc sur les **5** portraits de Makoto Yuki (`makoto_yuki.jpg`,
`Yuki.gif`, `Yuki.jpeg`, `yuki.jpg`, `Yuki2.gif`) puis les **9** de Kotone
(`Kotone.jpeg`, `Kotone2.jpeg`, `Kotone3.jpeg`, `kotone_pdp.jpg`, `kotone_shiomi.jpg`
livrés en 2.0-2.2, plus les 4 de ce lot, crossover compris). Le reste du groupe suit,
inchangé. La galerie se parcourt à l'œil : un joueur cherche un personnage, pas le lot qui
a livré l'image.

Le réordonnancement passe par un script qui **réécrit** le bloc P3 puis compare l'avant et
l'après : il refuse d'écrire si un fichier a disparu ou est apparu. Un avatar retiré de la
liste devient injouable sans que rien ne le signale.

Deux exclusions, l'une et l'autre volontaires :

- **`kotone_pq.jpg` et `makoto_yuki_pq2.jpg` restent dans le groupe PQ.** Ce groupe est un
  roster **complet** en style Persona Q — chaque personnage y a son entrée, de
  `makoto_yuki_pq2` à `crow_pq2`. Les en sortir y ferait deux trous. Même raison pour
  `pfp_makoto.gif` et `Yuki_Zutomayo.jpeg`, qui restent dans SPECIAL (détournements et
  crossovers). À dire si tu préfères l'inverse.
- **`kotone_montagne_p5x.jpg` reste en P5X** : Kotone **Montagne** (Mont) est une autre
  personne que Kotone Shiomi, malgré le prénom commun. La regrouper serait une erreur de
  contenu, pas un rangement.

### Corrections d'identification et de classement (2026-09-23)

Quatre reprises signalées par Hamza en relisant la galerie — trois erreurs de ma part :

- **`baofu_p2_3/4` ne sont pas Baofu mais Zenkichi Hasegawa** (P5 Strikers). Les deux
  personnages ont les cheveux longs, des lunettes sans monture et une barbe de trois jours ;
  je les avais rattachés au mauvais. Renommés `zenkichi_hasegawa_p5s_2/3.jpg` et passés du
  groupe P2 au groupe P5. Baofu retombe à 2 portraits, Zenkichi monte à 3.
- **`akihiko_sanada_p3_3` et `koromaru_p3_3` sont des médaillons ronds de Persona Q.** Le
  groupe PQ se range par STYLE, pas par jeu d'origine du personnage (décision Hamza du
  2026-09-18) : ils y passent, renommés `akihiko_sanada_pq.jpg` et `koromaru_pq.jpg`.
- **Aigis devient protagoniste de P3**, juste après Kotone : elle est l'héroïne de P3FES
  « The Answer ». Elle quitte donc le cast principal.
- **Ordre des secondaires de P3** : Elisabeth, Theodore, Metis, Ryoji, Takaya, Jin, Chidori.

Le garde-fou du tri a d'ailleurs **refusé d'écrire** au premier essai, en signalant quatre
portraits « perdus » — c'étaient les renommages et les deux déplacements. La règle était trop
grossière : elle traitait toute sortie de groupe comme un oubli. Elle distingue désormais
trois mouvements, et n'en bloque qu'un :

| Mouvement | Traitement |
|---|---|
| Ajout dans un groupe | signalé |
| Sortie d'un groupe, réapparition dans un autre | signalé (déplacement légitime) |
| Sortie de la liste alors que le fichier est **toujours sur le disque** | **bloqué** — c'est l'oubli qui rend un portrait injouable en silence |

Une sortie accompagnée d'une disparition du disque est un renommage volontaire ; le test de
galerie vérifie de son côté qu'aucun orphelin ne traîne.

### Galerie réordonnée : protagoniste → cast principal → secondaires

Demande Hamza. Chaque groupe s'ouvre désormais sur son ou ses protagonistes, puis le cast
principal, puis les personnages secondaires, et **les portraits d'un même personnage se
suivent** — la galerie se parcourt à l'œil, on y cherche quelqu'un, pas le lot qui a livré
l'image.

Le blocage : `avatars_data.js` ne connaissait que des noms de fichiers. Rien n'y disait QUI
était sur l'image, et aucune heuristique sur le nom ne tient (`Yuki.gif`, `makoto_yuki.jpg`
et `pfp_makoto.gif` sont la même personne ; `Makoto.jpg` en est une autre). D'où
`scripts/avatar_census.js`, qui porte le roster de chaque jeu — personnage, rôle, fichiers —
et devient la source de l'ordre.

- `npm run avatars:census` — combien de portraits par personnage, du moins fourni au mieux
  fourni, plus la liste des personnages de cast principal qui n'en ont **aucun**.
- `npm run avatars:sort` — régénère `avatars_data.js` depuis ce roster. Le script compare
  l'avant et l'après groupe par groupe et **refuse d'écrire** si un portrait a disparu, est
  apparu, ou a changé de jeu.

Un portrait ajouté sans être inscrit au roster ressort en « NON RECENSÉ » : c'est voulu,
c'est le rappel qu'il lui manque son personnage.

**Exception : le groupe PQ ne se trie pas par rôle.** Son ordre est figé P3 → P4 → P5
(protagoniste d'abord dans chaque jeu), décision Hamza du 2026-09-18, et
`tests/avatars_gallery.test.js` le verrouille par un cas **exact**. Premier jet du tri :
ce test est passé au rouge en remontant Yu Narukami et Joker en tête du groupe. Le roster
porte donc un champ `section` qui signale un ordre figé, et le script ne retrie pas ces
groupes-là.

### État de la galerie après ce lot

235 portraits, 79 personnages recensés, 11 images SPECIAL (détournements et crossovers, sans
roster par conception).

| Groupe | Portraits | Personnages | Moyenne |
|---|---|---|---|
| P1 | 11 | 7 | 1,6 |
| P2 | 9 | 5 | 1,8 |
| P3 | 44 | 15 | 2,9 |
| P4 | 38 | 12 | 3,2 |
| P5 | 46 | 15 | 3,1 |
| P5X | 50 | 24 | 2,1 |
| PQ | 26 | 26 | 1,0 |

**20 personnages n'ont qu'un seul portrait**, dont cinq du cast principal : Eriko Kirishima
et Yukino Mayuzumi (P1), Lisa Silverman (P2), Sophia (P5), et Akihiko Sanada (1 seul en P3).
**31 personnages de cast principal n'en ont aucun** — la liste vit dans `ABSENTS`
(`scripts/avatar_census.js`), à raccourcir au fur et à mesure.

### Détails techniques

- `img/avatar/` — 31 fichiers ajoutés, copiés par un script qui **refuse de tourner** si le
  nombre de sources ne correspond pas au mapping, si deux destinations portent le même nom,
  ou si l'une écraserait un avatar existant. Écraser silencieusement un portrait de la 2.0
  aurait été invisible jusqu'à ce qu'un joueur le remarque.
- `profile/avatars_data.js` — les 31 entrées dans leurs groupes, avec le pourquoi du
  classement de Sophia et du crossover Kotone en commentaire sur place.
- `PersonaDLE 2.3/PersonaDLE_Update.html` — la grille complète des 31 vignettes avec leur
  personnage, groupée par jeu (règle « tout nouveau contenu est listé », CLAUDE.md §9). Le
  HTML est **généré** depuis une liste, pas tapé : 31 chemins à la main, ce sont 31 chances
  de faire une faute qui ne casse rien au build et laisse juste une case vide.

### Vérifications

- `tests/avatars_gallery.test.js` était **rouge avant** (31 orphelins nommés) et passe après
  — c'est lui qui couvre l'existence sur disque, l'absence d'orphelin, l'absence de doublon
  entre groupes, et la liste blanche serveur. Aucun test nouveau n'était nécessaire.
- Les 31 chemins de la grille du changelog vérifiés un par un contre `img/avatar/` : zéro
  manquant, zéro doublon.
- Conduit dans le navigateur : l'atelier du profil affiche **235** portraits, zéro image
  cassée, zéro 404 sur `/img/avatar/`, les nouveaux rendus dans leurs bons groupes.
- Grille du changelog rendue : 31 vignettes chargées, rangées alignées.

### Angles morts connus

- Les portraits **animés** de Kotone (dossier `Kotone PFP`) ne sont pas ici : ils forment le
  pack déblocable du lot 6. Seuls les portraits libres vivent dans `avatars_data.js`.
- Les fichiers restent des `.jpg` tels que livrés, sans réencodage — poids total ~3,1 Mo
  pour 31 fichiers, du même ordre que la galerie existante.

---

## 2026-09-22 — Elisabeth devient utilisatrice de persona en mode Classique

Demande Hamza. Les deux datasets se contredisaient : le mode **Personae** enregistre depuis
la 2.1 qu'Elisabeth manie **Thanatos** dans P4AU — entrée fusionnée avec Makoto Yuki et
Kotone Shiomi, cf. CLAUDE.md §4 « personas multi-wielders » — tandis que le mode
**Classique** la donnait encore en `personaUser: false`, `persona: "NONE"`.

C'est le Classique qui perdait : c'est lui que le joueur voit dans sa grille de comparaison,
et il affirmait le contraire de ce que le jeu enregistre ailleurs.

### Ce qui ne change pas

`arcane` reste `["NONE"]` et `age` reste `"Unknown"` — décision Hamza, seuls `personaUser` et
`persona` bougent. **Theodore n'est pas touché** : il n'apparaît pas dans P4AU et ne manie
aucune persona. C'est la moitié du lot qu'il serait le plus facile de « corriger » par
symétrie un jour, d'où un cas de test qui le dit explicitement.

### Détails techniques

- `database/characters_clean.js` — `personaUser: true`, `persona: "Thanatos"`, avec le
  pourquoi en commentaire sur place plutôt que seulement ici.
- `tests/content_velvet_persona_users.test.js` — **nouveau**. Quatre cas : Elisabeth manie
  Thanatos ; le mode Personae la compte bien parmi les manieurs de cette entrée (si elle en
  disparaissait, le Classique affirmerait seul quelque chose que plus rien ne soutient) ;
  Theodore reste non-utilisateur ; ni l'un ni l'autre ne gagne d'arcane ou d'âge.

### Pourquoi pas un invariant général

L'idée d'exiger que tout `personaUser: true` du Classique ait une entrée correspondante en
mode Personae a été mesurée avant d'être écartée : **19 personnages** seraient en faute
aujourd'hui (Ryoji Mochizuki, Izanami, les Shadows de boss — Kamoshida/Asmodeus,
Madarame/Azazel, Shido/Samael…). Ce sont des exclusions **légitimes** — un Shadow de boss
n'a pas à être devinable en mode Personae. Un tel test serait rouge à tort dès sa création.

### Angles morts connus

- Le tirage quotidien n'est pas affecté : `personaUser`/`persona` n'entrent pas dans
  `api/data/daily_pools.json`, seuls les noms et opus y figurent (`npm run pools:check` ✅).
- Les grilles déjà affichées chez un joueur ne sont pas recalculées.

---

## 2026-09-22 — Ouverture de la v2.3

Création du dossier de version, comme le veut CLAUDE.md §9 : c'est ce point de
synchronisation qui avait manqué à la 2.1, dont les entrées s'étaient accumulées dans
le dossier de la 2.0 jusqu'au 2026-08-20.

### Détails techniques

- `PersonaDLE_Update_Documentation/PersonaDLE 2.3/DEV_CHANGELOG.md` — ce fichier.
- `PersonaDLE_Update_Documentation/PersonaDLE 2.3/PersonaDLE_Update.html` — squelette
  du changelog joueur, généré depuis celui de la 2.2 : mêmes composants (bandeau de
  progression, bouton retour, cartes All-Out Attack, révélation au scroll), palette
  **Pink Ribbon**. Le rouge `#e63946` devient `#e8447e` partout, et cinq tokens
  `--kotone-*` sont posés sur `:root` (+ leur redéfinition `.darkmode`) pour que le
  thème de la prochaine version ne soit qu'un remplacement de ces lignes plutôt qu'une
  chasse aux littérales. Le frontmatter porte un ruban animé (`.kotone-ribbon`),
  décoratif donc `aria-hidden`, et neutralisé sous `prefers-reduced-motion`.
- `.gitignore` — bloc de liste blanche pour `PersonaDLE 2.3`, sur le modèle exact des
  blocs 2.0 → 2.2. Sans lui, les deux fichiers ci-dessus sont ignorés **en silence** :
  le dossier parent est exclu par `PersonaDLE_Update_Documentation/*`.
- `CLAUDE.md` §9 — la version en cours de développement passe de 2.2 à 2.3.

### Hygiène de branches faite au passage

- PR #172 (`docs/discord-daily-morning-social-link-2-3`) mergée sur `develop` : le cron
  Discord quotidien passe à 06:00 UTC et la piste « Social Link sans plafond » entre au
  ROADMAP. Elle traînait ouverte depuis le 2026-09-21 et portait déjà du travail 2.3.
- `hotfix/titles-500-played-on-date` supprimée : zéro commit d'avance sur `develop`,
  donc déjà intégrée (elle avait été livrée en 2.2.6).
- `develop` contient l'intégralité de `main` (v2.2.8) — vérifié par `git rev-list`.

### Angles morts connus

- Les PR Dependabot #170 (prettier 3.9.6 → 3.9.8) et #171 (jsdom 29.1.1 → 30.1.0)
  restent ouvertes. La montée majeure de jsdom touche l'environnement de test de
  l'intégralité des suites Vitest : à traiter dans son propre lot, pas en passant.
- La page Nouveautés n'a pas encore son entrée `version-item` dans le modal de
  `index.html` — c'est volontaire, elle s'ajoute **à la sortie** de la version.
