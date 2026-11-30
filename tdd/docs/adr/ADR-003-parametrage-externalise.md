# ADR-003 — Externalisation et validation du paramétrage

**Statut :** proposé
**Date :** 25/11/2026
**Décidé par :** équipe projet

---

## Contexte

Plusieurs valeurs qui pilotent les calculs et les affichages doivent pouvoir
changer **sans modifier l'application** :

- `REQ-108` — le découpage météo (communes, secteurs d'altitude, stations) et ses
  limites se paramètrent **au déploiement**, pour respecter les quotas des sources
  (`R-03`, `CR-001/Q38`).
- `REQ-115` — les paliers de VMA (`R-20`), les valeurs par défaut du profil
  (`R-17`), le seuil d'équivalence des scores (`R-12`) et l'âge maximal de chaque
  type de donnée (`R-07`) se paramètrent sans modifier l'application
  (`CR-001/Q21, Q26, Q33`).

Vérification attendue par le CDC dans les deux cas : *modification d'un
paramètre, puis vérification de son effet*.

Les specs et ADR ajoutent des paramètres absents de la liste de `REQ-115`, qu'il convient de **séparer en deux catégories** :

**1. Paramètres métier** (règles/seuils fonctionnels exposés dans le catalogue en base et modifiables par l'administrateur dans l'UI dédiée — choix assumé des développeurs) :

| Domaine | Paramètres | Source |
|---|---|---|
| `CALC` | pourcentage de VMA de l'allure, fenêtre des pluies récentes, distance maximale d'un point d'eau au tracé | `SPEC-ARCH-05`, `SPEC-CALC-01`/`05`/`06` ; plus rayon « proches » / pondérations éventuels après recette (`ADR-008`) |
| `GPX` | nombre maximal de points d'une trace, tolérance d'écart et tolérance de distance (hypothèses 10 m et 2 %, à confirmer à la recette) | `SPEC-GPX-03` (`tdd/specs/export-gpx.md`) |
| `METEO` | âges maximaux de fraîcheur (prévisions, données marines, vigilances officielles, état des sentiers, points d'eau si source externe), durée de conservation de l'historique des pluies | `REQ-115`, `SPEC-METEO-05` (cas limite 4, `AC-6`), `SPEC-METEO-06` (`tdd/specs/sources-meteo.md`) |
| `TRAIL` | correspondance palier VMA → plage de durée cible | `SPEC-TRAIL-04` (`AC-2`, `tdd/specs/trail.md`) |
| `AUTH` (`RGPD`) | durée de conservation des données personnelles post-suppression *(ajoutée au catalogue métier une fois `ZO-26` tranchée)* | `ADR-002`, `ADR-004`, CDC §11 (`ZO-26`) |

**2. Paramètres techniques d'architecture et d'exploitation** (maintenus hors base PostgreSQL et hors UI administrateur : variables d'environnement / configuration statique validée par `Zod` au démarrage, prise d'effet au redémarrage) :

| Domaine | Paramètres | Source |
|---|---|---|
| `ARCH` / `METEO` | plafonds et marge de sécurité des quotas des sources externes | `SPEC-ARCH-05` (`AC-4`/`CASE-ARCH-19`), `ADR-005` |
| `AUTH` / `MAIL` | seuil d'échecs et durée de blocage, durée d'inactivité d'une session, durée de validité du lien de réinitialisation, configuration du serveur SMTP | `SPEC-AUTH-02`/`03`/`04` (`REQ-114`), `ADR-004` |
| `TRAIL` (`ADR-007`) | distance maximale d'un point saisi au référentiel, tolérance de position d'une jonction sur un tracé, nombre maximal de chemins explorés | `ADR-007` |
| `CARTO` (`ADR-006`) | adresse des tuiles, attribution et zoom maximal des fonds de carte | `ADR-006` (`web/src/config/` via variables Vite + `Zod`) |
| `IA` (`ADR-009`) | `ia.active`, `ia.delai_attente`, `OLLAMA_BASE_URL`, `OLLAMA_MODEL` | `SPEC-CALC-07`, `ADR-009` |

Le découpage météo a une nature différente des autres paramètres : ce sont des
**emprises géographiques** avec plages d'altitude, et non des valeurs scalaires.
`SPEC-METEO-02` impose deux règles sur ce découpage :

- AC-3 — un découpage dont deux zones se chevauchent (même point, position et
  altitude) est **refusé au démarrage** ;
- AC-5 — une zone retirée alors qu'un spot ou un critère de sécurité la désigne
  **ne bloque pas** le démarrage ; la référence invalide est signalée à l'équipe
  (mode de signalement laissé ouvert par la spec).

Contraintes transverses : coût nul et exécution locale (`REQ-102`, `REQ-111`),
calculs déterministes et reproductibles (`REQ-107`, `R-05`).

## Options envisagées

### Option A — Constantes dans le code

| | |
|---|---|
| Ce qu'elle apporte | Aucune infrastructure ; valeurs typées et vérifiées à la compilation. |
| Ce qu'elle coûte | Toute modification exige de changer le code et de redéployer : **contraire à `REQ-108` et `REQ-115`**. |
| Ce qu'elle rend difficile plus tard | Ajuster une valeur après la recette sans intervention de l'équipe. |

### Option B — Fichier de configuration versionné (YAML), lu et validé au démarrage

| | |
|---|---|
| Ce qu'elle apporte | Conforme à `REQ-108`/`REQ-115` ; relu en revue Git ; validation complète au démarrage (refus bloquant possible). |
| Ce qu'elle coûte | Modifier une valeur exige d'éditer un fichier sur le poste et de redémarrer : réservé à l'équipe technique. |
| Ce qu'elle rend difficile plus tard | Laisser le client ajuster lui-même un seuil ; savoir quelle valeur s'appliquait à une date donnée (dépend de l'historique Git du poste). |

### Option C — Paramètres scalaires en base, modifiables dans l'espace d'administration ; découpage météo en fichier GeoJSON lu au démarrage

| | |
|---|---|
| Ce qu'elle apporte | Le client ajuste lui-même les valeurs, sans redémarrer ni intervention de l'équipe ; effet immédiat ; historique des modifications en base. Le découpage géographique garde un fichier éditable dans un outil SIG libre et la validation au démarrage exigée par `SPEC-METEO-02`. |
| Ce qu'elle coûte | Un écran d'administration supplémentaire, une table de paramètres et une table d'historique, une validation à l'enregistrement ; deux mécanismes à maintenir (base pour les scalaires, fichier pour les zones). |
| Ce qu'elle rend difficile plus tard | Modifier le découpage météo depuis l'écran (il reste un acte de déploiement). |

### Option D — Tout en base, découpage météo compris

| | |
|---|---|
| Ce qu'elle apporte | Un seul mécanisme. |
| Ce qu'elle coûte | Saisie de polygones dans un écran (lourde, sujette à erreur) ; le refus « au démarrage » de `SPEC-METEO-02` AC-3 devient un refus à l'enregistrement ; s'écarte du « au déploiement » de `REQ-108`. |
| Ce qu'elle rend difficile plus tard | Faire relire le découpage en revue de code. |

## Décision

Nous retenons l'**option C** pour les **paramètres scalaires métier** (en base
PostgreSQL, modifiables par l'administrateur dans l'espace d'administration avec
validation `Zod`, historique et effet immédiat — **choix d'architecture assumé
par l'équipe de développement bien que non spécifié dans le CDC**), et une
**configuration statique / variables d'environnement validées par `Zod` au
démarrage** pour les **paramètres techniques d'exploitation** ainsi que pour le
**découpage météo en GeoJSON** (avec prise d'effet au redémarrage). Le contour
de référence de La Réunion (`ADR-002`, `ADR-007`) reste un référentiel statique
versionné dans le dépôt, hors paramétrage dynamique.

### Paramètres scalaires métier (base PostgreSQL + UI administrateur)

1. **Stockage.** Une table de paramètres : clé, domaine, valeur typée, unité,
   bornes de validité, libellé. Le catalogue couvre `REQ-115` et les paramètres
   **métier** des specs (tableau § 1 du contexte). Les paramètres techniques
   d'exploitation (tableau § 2 : quotas, `AUTH`, `SMTP`, fonds de carte, routage
   `ADR-007`, options et API Ollama `ADR-009`) en sont exclus et résident en
   configuration statique / variables d'environnement validées par `Zod` au
   démarrage (`SPEC-ARCH-05`).
2. **Valeurs initiales (seed provisoire, à valider à la recette).** Chargées par
   un script d'amorçage (seed) versionné dans le dépôt (aucune valeur métier en
   dur dans le code ; démarrage refusé si un paramètre du catalogue est absent
   de la base). Les valeurs provisoires retenues à l'initialisation sont :

   | Catégorie | Clé / Paramètre | Valeur provisoire | Statut / Source |
   |---|---|---|---|
   | Métier (`ADR-003` seed) | Paliers de VMA (`R-20`) ↔ plages de durée cible (`SPEC-TRAIL-04`) | Paliers continus croissants + plages associées | À arrêter à la recette client (`CR-001/§6`) |
   | Métier (`ADR-003` seed) | Valeurs par défaut du profil (`R-17` : âge, poids, taille, VMA) | Plages plausibles + défauts cohérents | À confirmer à la recette (`SPEC-CALC-02`) |
   | Métier (`ADR-003` seed) | Seuil d'équivalence trail/pêche (`R-12`), fenêtre pluies (`R-10`), âges maximaux (`R-07`) | À proposer au dossier de recette | `REQ-115`, `SPEC-METEO-06`, `SPEC-COMP-03` |
   | Métier (`ADR-003` seed) | Distance max point d'eau–tracé (`SPEC-CALC-05`) | À proposer au dossier de recette | `SPEC-REF-03`, `SPEC-CALC-05` |
   | Métier (`ADR-003` seed) | Plafond et tolérances GPX (`SPEC-GPX-03`) | Hypothèses `10 m` et `2 %` + plafond points | À confirmer à la recette (`ADR-010`) |
   | Technique (env/config `Zod`) | Blocage connexion (`REQ-114`, `SPEC-AUTH-04`) | `5 échecs` / `15 minutes` (robustesse `8 caractères`) | Provisoire (`ADR-004`), hors UI admin |
   | Technique (env/config `Zod`) | Session & lien réinitialisation (`ADR-004`) | `7 jours` (inactivité) / `30 minutes` (lien) | Provisoire (`ADR-004`), hors UI admin |
   | Technique (env/config `Zod`) | Quotas sources (`SPEC-ARCH-05` AC-4, `ADR-005`) | Plafonds par source + marge de sécurité (ex. `90 %`) | Externalisé au déploiement (`ADR-005`) |
   | Technique (env/config `Zod`) | Routage `ADR-007` | Distance max point saisi, tolérance jonction, max chemins | Externalisé au déploiement (`ADR-007`) |
   | Technique (env/config `Zod`) | Explications IA Ollama (`ADR-009`) | `ia.active = false`, `ia.delai_attente = 4 000 ms`, `OLLAMA_BASE_URL`, `OLLAMA_MODEL` | Externalisé par variables d'env (`ADR-009`) |

3. **Modification et validation croisée.** Écran réservé au rôle administrateur
   (contrôle d'accès : `ADR-004`). Validation `Zod` à l'enregistrement : type,
   bornes, cohérence entre paramètres :
   - paliers de VMA strictement croissants et sans trou, en correspondance
     bijective avec les plages de durée cible de `SPEC-TRAIL-04` (`AC-2`), et
     `VMA par défaut` (`SPEC-CALC-02`) appartenant à un palier valide ;
   - valeurs strictement positives pour les âges maximaux, durées, tolérances,
     seuils et plafonds (`SPEC-ARCH-05` cas limite 3).
   Une valeur invalide est refusée avec le motif ; l'ancienne valeur reste en
   vigueur.
4. **Historique.** Chaque modification enregistre auteur, date, ancienne valeur,
   nouvelle valeur et motif, sur le modèle des forçages (`R-08`, `ADR-002` :
   référence `auteur_id` en `ON DELETE SET NULL` avec repli technique non
   personnel « compte supprimé » après suppression d'un compte ex-administrateur).
5. **Prise d'effet.** Immédiate : les calculs et affichages suivants utilisent la
   nouvelle valeur. Un calcul en cours garde le jeu de valeurs lu à son début.
   Les moteurs de calcul reçoivent les paramètres en **entrée explicite**
   (`ADR-008`), ce qui garde le calcul reproductible (`REQ-107`) : même entrée,
   mêmes paramètres, même résultat.

### Découpage météo

6. **Format.** Un fichier GeoJSON versionné (FeatureCollection) ; chaque zone
   porte : identifiant stable, nom, type (`commune`, `secteur_altitude`,
   `station`), emprise, altitude minimale et maximale éventuelles. Une limite
   d'altitude appartient au secteur supérieur (`SPEC-METEO-02`, cas limite 1).
7. **Prise d'effet.** Au redémarrage de l'application (`REQ-108` : « au
   déploiement » ; scénario « Modification du découpage au déploiement » de
   `SPEC-METEO-02`).
8. **Validation au démarrage — bloquante (`server/src/domain/`).** Fichier
   illisible, zone mal formée, identifiant dupliqué, plage d'altitude vide ou
   inversée (`altitude minimale >= altitude maximale`), ou deux zones qui se
   recouvrent (`server/src/domain/`, zéro I/O selon `SPEC-ARCH-05` et
   `ADR-002` : intersection des intérieurs d'emprises de surface > 0 **et** des
   plages d'altitude semi-ouvertes `[min, max[` ; une frontière 2D partagée sans
   surface commune n'est pas un chevauchement et est départagée par ordre
   lexicographique d'`identifiant`, `ADR-002`) : l'application refuse de
   démarrer et donne le motif et les zones en cause (`SPEC-METEO-02` AC-3).
9. **Validation au démarrage — non bloquante.** Toute référence à une zone
   absente du découpage (secteur de pluie d'un spot, zone d'un critère de
   sécurité du panel pilote) est signalée **dans le journal de démarrage** et
   dans **un rapport fichier** listant chaque élément concerné. Le démarrage
   continue ; les conséquences relèvent des référentiels (`SPEC-REF-02` et
   `SPEC-REF-05`, cas limites 6) et de l'historique des pluies (`SPEC-METEO-05`,
   cas limite 5) (`SPEC-METEO-02` AC-5).

## Raisons

- L'option A est écartée : elle contredit directement `REQ-108` et `REQ-115`.
- Entre B et C, l'équipe de développement choisit de permettre à
  l'administrateur client d'ajuster lui-même les valeurs **métier**, sans
  intervention de l'équipe technique ni redémarrage, ce qu'un fichier sur le
  poste ne permet pas. Ce choix n'est pas spécifié dans le CDC et est assumé
  comme décision d'architecture des développeurs (voir « Conséquences
  acceptées »).
- Les paramètres purement **techniques et d'exploitation** (quotas, `AUTH`,
  `SMTP`, fonds de carte, routage `ADR-007`, connexion Ollama `ADR-009`) sont
  isolés hors base et hors UI administrateur (configuration statique /
  variables d'environnement validées par `Zod` au démarrage, `SPEC-ARCH-05`)
  afin de ne pas exposer de réglages d'infrastructure dans l'espace client.
- L'historique en base répond au besoin de reproductibilité de `REQ-107` : on sait
  quelle valeur s'appliquait à une date donnée, ce qu'un fichier modifié en place
  ne garantit pas.
- Le découpage météo est séparé (rejet de D) parce que sa nature (géométries) et
  ses règles (`REQ-108` « au déploiement », refus « au démarrage » de
  `SPEC-METEO-02` AC-3) diffèrent ; GeoJSON est un format ouvert, éditable dans
  des outils libres, sans coût (`REQ-102`).
- Le journal plus un rapport fichier suffisent au signalement de `SPEC-METEO-02`
  AC-5 : le découpage ne change qu'au déploiement, donc l'équipe est présente pour
  le lire ; aucun écran supplémentaire.

## Conséquences acceptées

- **Écart assumé avec le CDC (choix des développeurs).** Le CDC (§ parties
  prenantes, `REQ-021`, `REQ-022`, `REQ-023` phrase 2) et le CR-001 (`Q42`)
  limitent l'administrateur à l'état des sentiers et aux alertes (borne actée
  dans `SPEC-ADMIN-01` `AC-3`, au statut `validée`). L'ajout d'un écran de
  réglage des paramètres scalaires métier en base repose sur **un choix assumé
  par l'équipe de développement**, bien que non spécifié dans le CDC ; cet ADR
  en porte explicitement la trace.
- **Nouvelle spec et extension `SPEC-ADMIN-01`.** L'écran des paramètres métier
  n'est couvert par aucune des specs `SPEC-ADMIN-01` à `04` : une spec dédiée
  (`SPEC-ADMIN-05`) est à rédiger et la portée de `SPEC-ADMIN-01` (`validée`)
  devra être étendue lors du prochain cycle `ADMIN`.
- **Le client agit sur des valeurs de sécurité.** Âges maximaux des données,
  paliers de VMA et seuil d'équivalence (`R-12`, intervenant dans `SPEC-COMP-03`
  après primauté du double défavorable dans `SPEC-COMP-02`) influent sur ce qui
  est affiché comme sûr, favorable ou recommandé en priorité. Les bornes de
  validité et contrôles croisés fixés dans le catalogue (`Zod`) sont le
  garde-fou ; une valeur hors bornes est refusée.
- **Paramètres techniques isolés hors UI administrateur.** Seuil et durée de
  blocage (`AUTH`), durées de session et de lien, serveur `SMTP`, plafonds de
  quotas, fonds de carte, paramètres de routage (`ADR-007`) et configuration
  Ollama (`ADR-009`) ne sont pas modifiables depuis l'espace d'administration ;
  ils relèvent des variables d'environnement / configuration statique au
  démarrage (`SPEC-ARCH-05`).
- **Trois supports distincts et cohérents** : base PostgreSQL pour les scalaires
  métier (effet immédiat), fichier GeoJSON pour le découpage météo (validation au
  démarrage), et variables d'environnement / configuration statique `Zod` pour
  les paramètres techniques d'exploitation (prise d'effet au redémarrage). Le
  contour de référence de La Réunion reste statique dans le dépôt (`ADR-002`).
- **Dépendances** : stack, Zod et conteneurisation (`ADR-001`) ; SGBD
  (`ADR-002`) ; rôle administrateur et contrôle d'accès (`ADR-004`) ; fraîcheur,
  quotas et découpage météo (`ADR-005`) ; découpage du graphe au démarrage
  (`ADR-007`) ; passage des paramètres en entrée explicite des moteurs
  (`ADR-008`) ; option IA (`ADR-009`) ; tolérances de simplification GPX
  (`ADR-010`) ; stratégie de tests (`ADR-011`) ; validation Zod sans `any`
  (`ADR-012`).
- **Tests** : chaque paramètre du catalogue doit avoir un test « modification →
  effet » (vérification de `REQ-108` et `REQ-115`, `SPEC-ARCH-05` `AC-1`/`AC-4`,
  `CASE-ARCH-16` et `CASE-ARCH-19`), plus les cas de refus (valeur hors bornes,
  chevauchement de zones, `CASE-ARCH-17`) et le signalement des références
  invalides (`CASE-ARCH-18`) — le contrat détaillé selon le mode de prise
  d'effet et la matrice associée relèvent des audits d'`ADR-011` et `ADR-012`.

## Ce qui nous ferait revenir dessus

- Le client revient sur sa demande de régler lui-même ces paramètres : on
  revient à l'option B (fichier, équipe technique seule).
- Le découpage météo doit changer souvent ou être ajusté par le client (par
  exemple pour suivre les quotas en cours d'exploitation) : on reconsidère
  l'option D.
- Une modification de paramètre à chaud produit des résultats incohérents au sein
  d'une même réponse (par exemple trail et pêche évalués avec deux jeux de valeurs
  dans le comparateur) malgré le jeu de valeurs figé au début du calcul.
