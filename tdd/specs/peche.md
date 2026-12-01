# Spécifications — Pêche

**Domaine :** `PECHE`

Sources : `tdd/docs/cdc/cahier-des-charges-v1.md` (v1.3) — exigences `REQ-024`, `REQ-025` ; `REQ-031` (facette affichage sur le spot consulté ; capacité → `METEO` `SPEC-METEO-03`) ; règles `R-10` (estimation de la clarté et cas indisponible ; historique interne des pluies → `SPEC-METEO-05`), `R-18` (recommandation jour même et prévisions 3 jours — cadrage transverse `ARCH`), `R-19` (clause vigilance officielle majeure sur la zone du spot — alerte prioritaire et non-favorabilité ; détection → `SPEC-METEO-06`), `R-07` / `REQ-103` (effet métier sur la recommandation d'une donnée indisponible ou périmée → `SPEC-PECHE-02`, détection → `SPEC-METEO-06`) ; prérequis de domaine `R-16` (compte authentifié → `tdd/specs/comptes-profil.md`) et `REQ-109` / contrainte 6 (fonctionnement uniquement connecté → `SPEC-ARCH-06` dans `tdd/specs/architecture.md`) ; références `REQ-026` (réalisation UI de l'affichage des alertes en cours ; garantie et gestion → `ADMIN`), `REQ-027` (affichage de l'invitation réglementaire sur alertes littoral ; création → `ADMIN`), `REQ-032` (référentiel des spots → `REF`), `REQ-104` (facette affichage de la date de mise à jour sur chaque information externe présentée ; repli sans date inventée → `SPEC-METEO-06`), `R-11` (réalisation UI de l'affichage des alertes en cours sur page spot et recommandation ; gestion et garantie → `ADMIN`), contrainte 4 (territoire La Réunion uniquement — cadrage transverse `ARCH` / `REF`), contrainte 10 (réglementation du littoral signalée par des alertes — affichage de l'invitation `REQ-027` ; création → `ADMIN`).

Pré-requis commun à toutes les spécifications du domaine : l'utilisateur est connecté avec un compte authentifié (`R-16` → `tdd/specs/comptes-profil.md`, aucune consultation sans compte) et dispose d'une connexion internet active (`REQ-109`, contrainte 6 → `SPEC-ARCH-06` dans `tdd/specs/architecture.md` : hors connexion, l'écran général d'absence de connexion s'affiche).

---

## SPEC-PECHE-01 — Saisie du créneau et du point de départ

**Exigence :** REQ-025 (avec R-18, R-16, contrainte 4 ; en appui : REQ-026, REQ-027, REQ-032, REQ-103, REQ-104, R-07, R-11, R-19 clause vigilance, contrainte 10)
**Renvois :** évaluation des critères et calcul de recommandation REQ-024 → `SPEC-PECHE-02` ; fiche spot et prévisions 3 jours REQ-031 → `SPEC-PECHE-03` ; référentiel des spots REQ-032 → `SPEC-REF-02`, `SPEC-REF-06` (`tdd/specs/referentiels.md`) ; rattachement zonal et fraîcheur / indisponibilité R-03, R-07, REQ-103, REQ-104 → `SPEC-METEO-02`, `SPEC-METEO-06` (`tdd/specs/sources-meteo.md`) ; création et gestion des alertes REQ-026, REQ-027, R-11 → `SPEC-ADMIN-03`, `SPEC-ADMIN-04` (`tdd/specs/administration.md`) ; score comparatif REQ-028 → `SPEC-COMP-01`, `SPEC-COMP-02` (`tdd/specs/comparateur.md`) ; authentification R-16 → `tdd/specs/comptes-profil.md` ; fonctionnement connecté REQ-109 → `SPEC-ARCH-06` (`tdd/specs/architecture.md`)
**Statut :** revue IA faite
**Version :** v5 (30/11/2026)

### Règle

> Pour obtenir une recommandation de spot de pêche, l'utilisateur saisit son créneau disponible et son point de départ. La recommandation porte sur le jour même. Le créneau est le temps passé sur place ; le trajet n'en fait pas partie. La distance entre le point de départ et chaque spot entre dans la recommandation.

### Portée

- Couvre la saisie du créneau disponible et du point de départ (`REQ-025`).
- Couvre le fait que la recommandation est bornée au jour même (`REQ-025`, `R-18`).
- Couvre la définition du créneau comme temps passé sur place, trajet en plus (`REQ-025`).
- Couvre la prise en compte de la distance point de départ → spot dans la recommandation, sur la base de la position précise de chaque spot du référentiel interne (`REQ-025`, `REQ-032`), comme critère entrant dans la recommandation sans filtre dur d'exclusion automatique *(choix de modélisation d'équipe validé le 30/11/2026)*.
- Ne propose que des spots du référentiel interne situés à La Réunion (`REQ-032`, contrainte 4).
- Couvre, dans toute recommandation qui propose un spot, la réalisation UI de l'affichage des alertes en cours rattachées à ce spot (`REQ-026`, `R-11`), y compris les alertes réglementaires du littoral (présence de la Réserve naturelle marine, risque requin) qui invitent à vérifier la réglementation locale sur place (`REQ-027`, contrainte 10) ; ne couvre pas la création, la modification ni le retrait des alertes → domaine `ADMIN` (`SPEC-ADMIN-03`, `SPEC-ADMIN-04`).
- Couvre, dans toute recommandation proposant un spot situé dans une zone météo en vigilance officielle majeure (`R-19`, dernière phrase), la réalisation UI de l'affichage de l'alerte prioritaire `R-19` ; le rattachement du spot à sa zone météo par sa `position précise` relève de `SPEC-METEO-02` / `SPEC-REF-06`, la détection et l'indisponibilité/péremption des vigilances relèvent de `SPEC-METEO-06` (cas limite 5 : l'absence de vigilance n'est jamais présentée comme confirmée), et l'effet sur l'évaluation/recommandation (aucune sortie jugée favorable) relève de `SPEC-PECHE-02`.
- Couvre, sur l'écran de recommandation, la réalisation UI de l'affichage de la date de mise à jour de chaque information externe présentée (météo et données marines — `REQ-104`, et, si affichées, vigilances officielles `R-19` *(extension d'équipe validée le 30/11/2026 hors lettre stricte de `REQ-104`, alignée sur `SPEC-METEO-06`)*) ainsi que le repli d'affichage en cas d'indisponibilité ou de péremption selon `SPEC-METEO-06` (`R-07`, `REQ-103` : date de la dernière donnée connue si elle existe, aucune date inventée sinon) ; ne couvre pas la détection d'indisponibilité, la nomenclature de message ni le paramétrage de l'âge maximal → `SPEC-METEO-06` / `SPEC-ARCH-05` (`REQ-103`, `REQ-115`), et ne couvre pas l'effet métier sur le calcul/classement → `SPEC-PECHE-02`.
- Ne couvre pas l'accès par un utilisateur non authentifié → domaine `AUTH` (`R-16`, `tdd/specs/comptes-profil.md`) ; ne couvre pas l'écran général d'absence de connexion → `SPEC-ARCH-06` (`REQ-109`).
- Ne couvre pas le chargement ni l'import du référentiel des spots de pêche → `SPEC-REF-02`, `SPEC-REF-04` (`REQ-032`).
- Ne couvre pas l'évaluation des critères météo / marins des spots → `SPEC-PECHE-02`.
- Ne couvre pas le score comparatif trail / pêche ni le scénario comparateur `R-19` → `SPEC-COMP-01`, `SPEC-COMP-02` (`REQ-028`, `R-12`, `R-19`).
- Ne couvre pas la pêche en bateau et en kayak → hors périmètre (CDC §6).
- Ne couvre pas une recommandation pour un autre jour que le jour même → hors périmètre (CDC §6 ; `R-18`).

### Scénarios nominaux

```gherkin
Scénario : Recommandation de pêche pour le jour même
  Étant donné un utilisateur authentifié (R-16)
  Et des spots de pêche présents dans le référentiel interne à La Réunion (REQ-032, contrainte 4)
  Quand l'utilisateur saisit son créneau disponible et son point de départ
  Alors l'application produit une recommandation portant sur le jour même (REQ-025, R-18)
  Et le créneau saisi représente le temps passé sur place, trajet en plus (REQ-025)
  Et la distance entre le point de départ et chaque spot entre dans la recommandation (REQ-025)
  Et chaque information externe affichée sur la recommandation indique sa date de mise à jour (REQ-104)

Scénario : Affichage des alertes en cours dans la recommandation de spot
  Étant donné un utilisateur authentifié (R-16)
  Et un spot de pêche du référentiel interne proposé dans une recommandation
  Et une ou plusieurs alertes en cours qui lui sont rattachées (dont une alerte réglementaire du littoral : présence de la Réserve naturelle marine ou risque requin)
  Quand la recommandation est affichée
  Alors les alertes en cours rattachées au spot proposé sont affichées (REQ-026, R-11)
  Et toute alerte réglementaire du littoral invite à vérifier la réglementation locale sur place (REQ-027, contrainte 10)

Scénario : Alerte prioritaire de vigilance officielle majeure dans une recommandation de spot
  Étant donné un utilisateur authentifié (R-16)
  Et un spot de pêche du référentiel interne situé dans une zone météo en vigilance officielle majeure (SPEC-METEO-02, SPEC-REF-06, R-19)
  Quand la recommandation présente ce spot
  Alors une alerte prioritaire de vigilance officielle majeure s'affiche (R-19, détection → SPEC-METEO-06)
  Et aucune sortie sur ce spot n'est présentée comme favorable (R-19, SPEC-PECHE-02)
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Recommandation de pêche hors du jour même | Non couverte : la recommandation porte sur le jour même (`REQ-025`, `R-18` ; CDC §6 hors périmètre) |
| 2 | Spot absent du référentiel interne ou hors de La Réunion | Non proposé : seuls les spots du référentiel interne (`REQ-032`) situés à La Réunion (contrainte 4) sont proposés |
| 3 | Référentiel des spots vide (aucun spot à La Réunion) | Aucun spot recommandé ; message explicite sans spot inventé (`REQ-032`, contrainte 4) |
| 4 | Aucune alerte en cours rattachée au spot proposé | Pas d'alerte administrateur affichée pour ce spot (`REQ-026`) |
| 5 | Spot proposé situé dans une zone en vigilance officielle majeure (`R-19`) | L'alerte prioritaire `R-19` s'affiche et le spot n'est jamais présenté comme favorable (détection → `SPEC-METEO-06`, rattachement par `position précise` → `SPEC-METEO-02` / `SPEC-REF-06`, éligibilité/classement → `SPEC-PECHE-02`) |
| 6 | Information externe indisponible ou périmée lors de l'affichage de la recommandation (`R-07`, `REQ-103`, `REQ-104`) | Affichage selon `SPEC-METEO-06` : date de la dernière information connue si elle existe, aucune date inventée si aucune donnée antérieure n'a été reçue ; pour les vigilances officielles (`R-19`), l'absence de vigilance n'est jamais présentée comme confirmée (`SPEC-METEO-06` cas limite 5) (effet calcul/classement → `SPEC-PECHE-02`) |
| 7 | Utilisateur non authentifié (`R-16`) | Accès refusé : aucune consultation ni recommandation sans compte authentifié (`R-16` → domaine `AUTH`) |

### Ce qui n'est pas défini

- *30/11/2026* — Pondération exacte de la distance face aux critères `REQ-024` (la distance entre dans la recommandation sans filtre dur d'exclusion automatique : principe validé le 30/11/2026, `REQ-025` ; pondération chiffrée à arrêter à la recette / `ADR-008`).
- *30/11/2026* — Calage horaire du créneau disponible : *(décision d'équipe validée le 30/11/2026, Option A, hors lettre stricte de `REQ-025`)* si seule une durée sur place est saisie sans heure de début, le créneau évalué est calé par défaut à compter de l'heure courante pour le jour même (par analogie avec `REQ-001` / `SPEC-TRAIL-01`) ; l'utilisateur peut également indiquer en option une heure de début ultérieure dans la journée (ex. 16 h – 18 h), le créneau restant le temps passé sur place (« trajet en plus », `REQ-025`). *(Le détail UI exact de saisie et l'articulation éventuelle avec le temps de trajet restent à arrêter à la recette.)*
- *24/11/2026* — Format UI exact de saisie du créneau disponible et du point de départ (au-delà de : créneau disponible sur place et point de départ selon `REQ-025`).
- *25/11/2026* — Comportement si le créneau disponible ou le point de départ ne sont pas saisis (`REQ-025` les suppose saisis, sans modalité d'erreur ni de blocage).

### Critères d'acceptation

- [ ] AC-1 — Après saisie d'un créneau disponible et d'un point de départ, la recommandation produite porte sur le jour même (`REQ-025`, `R-18`) (`CASE-PECHE-01`).
- [ ] AC-2 — Le créneau utilisé représente le temps passé sur place, trajet en plus (`REQ-025`) (`CASE-PECHE-01`).
- [ ] AC-3 — La distance entre le point de départ et chaque spot du référentiel interne situé à La Réunion entre dans la recommandation (`REQ-025`, `REQ-032`, contrainte 4) (`CASE-PECHE-01`).
- [ ] AC-4 — Dans toute recommandation qui propose un spot, les alertes en cours qui lui sont rattachées sont affichées (`REQ-026`, `R-11`), et les alertes réglementaires du littoral (présence de la Réserve naturelle marine, risque requin) invitent à vérifier la réglementation locale sur place (`REQ-027`, contrainte 10) (`CASE-PECHE-01`).
- [ ] AC-5 — Chaque information externe affichée sur l'écran de recommandation (météo, données marines et, si affichées, vigilances officielles `R-19` *(extension d'équipe validée le 30/11/2026 hors lettre stricte de `REQ-104`, alignée sur `SPEC-METEO-06`)*) indique sa date de mise à jour (`REQ-104`) ; en cas d'indisponibilité ou de péremption, l'affichage suit `SPEC-METEO-06` (date de la dernière donnée connue si elle existe, aucune date inventée sinon ; `R-07`, `REQ-103`) (`CASE-PECHE-01`).
- [ ] AC-6 — Si un spot figurant dans une recommandation est situé dans une zone en vigilance officielle majeure (`R-19`, rattachée via `position précise` selon `SPEC-METEO-02` / `SPEC-REF-06`), l'alerte prioritaire `R-19` s'affiche sur la recommandation (détection → `SPEC-METEO-06`) ; l'effet de non-favorabilité est vérifié par `SPEC-PECHE-02` `AC-8` (`CASE-PECHE-01`).
- [ ] AC-7 — Si le référentiel ne contient aucun spot à La Réunion, aucun spot n'est proposé ni inventé et un message explicite s'affiche (`REQ-032`, contrainte 4) (`CASE-PECHE-01`).
- [ ] AC-8 — Un utilisateur non authentifié ne peut pas accéder à la recommandation (`R-16` ; coordination `SPEC-AUTH-02` `AC-3`) (`CASE-PECHE-01`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Précondition « utilisateur authentifié » | Acceptée | CDC `R-16` : toute utilisation exige un compte authentifié |
| Cas « demande pour un autre jour » formulé comme parcours UI | Refusée / reformulée | Le CDC exclut la recommandation hors jour même ; il ne décrit pas d'écran de saisie d'une autre date |
| Heure de début / rôle de la durée | Révisée (v2) | Requalifiée en hypothèse d'équipe hors lettre stricte de `REQ-025`, à valider à la recette (saisie d'un créneau ultérieur dans le jour même réservée) |
| Audit CDC v1.3 (`ANOM-PECHE-01`, `02`, `04`, `05`, `06`, `07`, `09`) | Acceptée (v2, 26/11/2026) | Retrait du lien sommaire, ajout prérequis domaine `R-16`/`REQ-109`, en-tête et renvois complétés, qualification filtre dur et heure courante, couverture `R-19`, repli `R-07`/`REQ-104` via `SPEC-METEO-06`, cas limites référentiel vide et non authentifié |
| Audit v2 (`ANOM-PECHE-V2-01` à `03`) | Acceptée (v3, 26/11/2026) | Renvoi `AC-6` vers `SPEC-PECHE-02` `AC-8` sans double propriété d'AC, mention vigilances `R-19` qualifiée extension `REQ-104` et invariant `SPEC-METEO-06` cas limite 5, coordination `SPEC-AUTH-02` `AC-3` sur `AC-8` |
| Décision d'équipe du 30/11/2026 : Option A sur le calage du créneau (durée calée à l'heure courante par défaut, heure de début ultérieure optionnelle dans le jour même) et absence de filtre dur d'exclusion par distance | Acceptée (v4) | Cohérence avec `REQ-025`, `R-18` et `REQ-001` ; format UI exact et pondération chiffrée restent en attente recette / `ADR-008`. |
| Décision d'équipe du 30/11/2026 : extension `REQ-104` aux vigilances officielles `R-19` (`AC-5`) | Acceptée (v5) | Alignement sur `SPEC-METEO-06` cas limite 5 et `SPEC-PECHE-02`. |

---

## SPEC-PECHE-02 — Identification des spots aux meilleures conditions

**Exigence :** REQ-024 (avec R-10, R-16, R-18, contrainte 4 ; en appui : REQ-025 en entrée, REQ-026, REQ-027, REQ-032, REQ-102, REQ-103, REQ-104, R-07, R-11, R-19 clause vigilance, contrainte 2, contrainte 10)
**Renvois :** saisie du créneau, distance et affichage UI recommandation REQ-025, REQ-026, REQ-027, REQ-104 → `SPEC-PECHE-01` ; fiche spot et prévisions 3 jours REQ-031 → `SPEC-PECHE-03` ; catalogue des sources gratuites et calcul astronomique interne solunaire REQ-102, REQ-113, contrainte 2 → `SPEC-METEO-01` ; découpage météo par position précise et zones R-03, REQ-108 → `SPEC-METEO-02` ; constitution et conservation de l'historique des pluies récentes R-10 → `SPEC-METEO-05` ; détection fraîcheur/indisponibilité et nomenclature R-07, REQ-103, REQ-104 → `SPEC-METEO-06` (`tdd/specs/sources-meteo.md`) ; référentiel des spots (position précise, secteur de pluie) REQ-032, R-10 → `SPEC-REF-02`, `SPEC-REF-06` (`tdd/specs/referentiels.md`) ; comparateur (distinction double défavorable REQ-028 / R-19) → `SPEC-COMP-01`, `SPEC-COMP-02` (`tdd/specs/comparateur.md`) ; gestion des alertes → `SPEC-ADMIN-03`, `SPEC-ADMIN-04` (`tdd/specs/administration.md`) ; authentification R-16 → `tdd/specs/comptes-profil.md` ; fonctionnement connecté REQ-109 → `SPEC-ARCH-06` (`tdd/specs/architecture.md`)
**Statut :** revue IA faite
**Version :** v5 (30/11/2026)

### Règle

> L'application identifie les spots de pêche aux meilleures conditions selon le vent, la houle, la marée, le solunaire, la pluie et la clarté estimée de l'eau, et indique les critères qui l'expliquent. Elle ne distingue pas les techniques de pêche. Un critère sans source gratuite est retiré du calcul et ce retrait est signalé. La clarté de l'eau est estimée à partir des pluies récentes sur les bassins versants côtiers et présentée comme une estimation. Les pluies récentes proviennent d'un historique que l'application constitue en conservant les données reçues des sources météo. Si cette donnée manque, la clarté est affichée comme indisponible, sans estimation.

### Portée

- Couvre la réception en entrée du créneau disponible du jour même et de la distance depuis le point de départ saisis dans `SPEC-PECHE-01` (`REQ-025`).
- Couvre l'identification des spots du référentiel situés à La Réunion aux meilleures conditions selon : vent, houle, marée, solunaire, pluie, clarté estimée (`REQ-024`, `REQ-032`, contrainte 4). *(Décision d'équipe actée dans `SPEC-METEO-01` v1.3 : le solunaire repose sur un calcul astronomique interne à coût nul documenté au catalogue `REQ-113`, dont l'évaluation pour un spot relève de `SPEC-PECHE-02` ; le retrait signalé `REQ-024` s'applique si aucune source gratuite ni méthode documentée n'était disponible.)*
- Couvre l'indication des critères qui expliquent la recommandation (`REQ-024`).
- Couvre l'absence de distinction de technique de pêche (`REQ-024` ; CDC §6 hors périmètre).
- Couvre le retrait signalé d'un critère sans source gratuite (`REQ-024`, catalogue → `SPEC-METEO-01`).
- Couvre l'estimation de la clarté à partir du cumul interne des pluies récentes (`SPEC-METEO-05`) sur le `secteur de pluie` désigné par chaque spot (`SPEC-REF-02`, hypothèse de modélisation pour les « bassins versants côtiers » de `R-10`, distincte de la `position précise` utilisée pour les prévisions `REQ-031` et vigilances `R-19` selon `SPEC-METEO-02` et `SPEC-REF-06`), sa présentation explicite comme une estimation, et le cas « indisponible » sans estimation ni valeur injectée dans le calcul si la donnée de pluie manque ou si le secteur de pluie manque/est invalide (`R-10`, `SPEC-REF-02` cas limites 3 et 6).
- L'évaluation des critères de `REQ-024` (susceptibles de varier dans le temps) porte sur le créneau disponible du jour même saisi par l'utilisateur (`REQ-025`, `R-18`). *(Décision d'équipe validée le 30/11/2026, Option A, hors lettre stricte de `REQ-025` : si seule une durée sur place est saisie sans heure de début, le créneau est calé par défaut à compter de l'heure courante, avec possibilité optionnelle d'indiquer une heure de début ultérieure dans la journée ; voir « Ce qui n'est pas défini »).*
- Lorsque cette identification propose des spots à l'utilisateur, la réalisation UI de l'affichage des alertes en cours rattachées (dont les alertes réglementaires du littoral — présence de la Réserve naturelle marine, risque requin — invitant à vérifier la réglementation locale sur place — `REQ-026`, `REQ-027`, `R-11`, contrainte 10) est couverte via `SPEC-PECHE-01` (`AC-4`) ; la création, la modification et le retrait des alertes relèvent du domaine `ADMIN` (`SPEC-ADMIN-03`, `SPEC-ADMIN-04`).
- Couvre l'application de la clause de vigilance officielle majeure de `R-19` (dernière phrase) aux spots situés dans une zone météo en vigilance officielle majeure (rattachement par `position précise` → `SPEC-METEO-02`, `SPEC-REF-06` ; détection → `SPEC-METEO-06`) : aucune sortie sur un tel spot n'est jugée favorable, et l'alerte prioritaire `R-19` s'affiche dans la recommandation via `SPEC-PECHE-01` (sans créer de grille de verdict trail à trois niveaux propre à la pêche, et sans couvrir le comparateur → `SPEC-COMP-02`). En cas d'indisponibilité ou de péremption de la source des vigilances officielles sur la zone du spot (`R-07`, `REQ-103`), le signalement suit `SPEC-METEO-06` (cas limite 5 : l'absence de vigilance n'est jamais présentée comme confirmée et aucun statut « sans vigilance » n'est inventé).
- Couvre l'affichage de la date de mise à jour sur toute information externe présentée pour expliquer les critères de recommandation (météo et données marines — `REQ-104`, et, si affichées, vigilances officielles `R-19` *(extension d'équipe validée le 30/11/2026 hors lettre stricte de `REQ-104`, alignée sur `SPEC-METEO-06`)*), ainsi que l'effet métier d'une donnée cataloguée momentanément indisponible ou périmée (météo, données marines, clarté `R-10`) sur le calcul, le classement et le signalement de la recommandation (`R-07`, `REQ-103`, délégation de `SPEC-METEO-06`) ; ne couvre pas la collecte, la détection d'indisponibilité/péremption, la nomenclature de message ni le paramétrage de l'âge maximal → `SPEC-METEO-06` / `SPEC-ARCH-05` (`REQ-103`, `REQ-113`, `REQ-115`).
- Ne couvre pas l'accès par un utilisateur non authentifié → domaine `AUTH` (`R-16`, `tdd/specs/comptes-profil.md`) ; ne couvre pas l'écran général d'absence de connexion → `SPEC-ARCH-06` (`REQ-109`).
- Ne couvre pas le chargement du référentiel des spots (position précise, secteur de pluie) → `SPEC-REF-02`, `SPEC-REF-04`, `SPEC-REF-06` (`REQ-032`).
- Ne couvre pas la constitution ni la conservation de l'historique interne des pluies récentes à partir des données reçues des sources météo → `SPEC-METEO-05` (`R-10` phrase 2) et `SPEC-METEO-01` (catalogue des sources : `REQ-113`).
- Ne couvre pas la règle du comparateur « aucune sortie si trail et pêche sont défavorables » (`REQ-028`) → `SPEC-COMP-02` (le cas pêche où tous les spots sont défavorables reste propre à `PECHE`).
- Ne couvre pas la mesure directe de la clarté de l'eau → hors périmètre (CDC §6).
- Ne couvre pas la carte précise des zones réglementées en mer → hors périmètre (CDC §6).

### Scénarios nominaux

```gherkin
Scénario : Spots recommandés avec critères expliqués
  Étant donné un utilisateur authentifié (R-16) ayant saisi un créneau et un point de départ (SPEC-PECHE-01)
  Et des spots de pêche dans le référentiel interne à La Réunion (REQ-032, contrainte 4)
  Et des sources gratuites disponibles (et/ou méthode astronomique interne pour le solunaire, SPEC-METEO-01) pour les critères retenus
  Quand l'application calcule la recommandation de pêche
  Alors elle identifie les spots aux meilleures conditions selon le vent, la houle, la marée, le solunaire, la pluie et la clarté estimée de l'eau
  Et elle indique les critères qui expliquent cette identification
  Et elle ne distingue pas les techniques de pêche
  Et chaque information externe affichée pour expliquer ces critères indique sa date de mise à jour (REQ-104)

Scénario : Clarté estimée à partir des pluies récentes
  Étant donné un utilisateur authentifié (R-16)
  Et un spot de pêche du référentiel interne rattaché à un secteur de pluie (REQ-032, SPEC-REF-02)
  Et que l'historique interne des pluies récentes est disponible (SPEC-METEO-05)
  Quand l'application évalue la clarté de l'eau pour ce spot
  Alors la clarté est présentée comme une estimation fondée sur les pluies récentes sur les bassins versants côtiers (R-10)

Scénario : Vigilance officielle majeure sur la zone d'un spot
  Étant donné un utilisateur authentifié (R-16)
  Et un spot de pêche situé dans une zone météo en vigilance officielle majeure (SPEC-METEO-02, SPEC-REF-06, SPEC-METEO-06)
  Quand l'application évalue ce spot pour la recommandation
  Alors aucune sortie sur ce spot n'est jugée favorable (R-19)
  Et si ce spot est présenté dans la recommandation, l'alerte prioritaire R-19 s'affiche (SPEC-PECHE-01)
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Un critère (ex. houle ou marée) n'a pas de source gratuite dans le catalogue (`SPEC-METEO-01`) | Ce critère est retiré du calcul et le retrait est signalé (`REQ-024`) |
| 2 | La donnée de pluie manque pour estimer la clarté ou le spot n'a pas de secteur de pluie valide (`SPEC-REF-02` cas limites 3 et 6) | La clarté est affichée comme indisponible ; aucune estimation ni valeur de remplacement n'est produite ni injectée dans le calcul/classement `REQ-024` (`R-10`, `R-07`) |
| 3 | Un spot n'est pas dans le référentiel interne ou est hors de La Réunion | Il n'est pas proposé (CDC §6 ; `REQ-032`, contrainte 4) |
| 4 | Source cataloguée (vent, houle, marée, pluie) momentanément indisponible ou périmée sur un spot ou sa zone (`R-07`, `REQ-103`) | Aucune valeur de remplacement n'est inventée (`R-07`) ; le signalement suit `SPEC-METEO-06` (spot ou zone nommée, date de dernière donnée connue si elle existe et aucune date inventée sinon, `REQ-104`). *(Décision retenue le 30/11/2026, Option A : distinct du retrait permanent « sans source gratuite » de `REQ-024`, le critère indisponible/périmé est provisoirement écarté du calcul pour les éléments affectés avec signalement explicite, sans bloquer le reste du classement.)* |
| 5 | Vigilance officielle majeure sur la zone d'un spot (`R-19`) | Aucune sortie sur ce spot n'est jugée favorable et l'alerte prioritaire `R-19` s'affiche si le spot figure dans la recommandation (`SPEC-PECHE-01`) ; *(décision retenue le 30/11/2026, Option A)* le spot reste affiché dans le classement avec son alerte prioritaire `R-19` et un statut explicitement non favorable |
| 5 bis | Source des vigilances officielles indisponible ou périmée sur la zone d'un spot (`R-07`, `REQ-103`, `R-19`) | Signalement explicite selon `SPEC-METEO-06` (cas limite 5, avec date de la dernière donnée connue si elle existe et aucune date inventée sinon) ; l'absence de vigilance n'est jamais présentée comme confirmée et aucun statut « sans vigilance » n'est inventé |
| 6 | Tous les critères `REQ-024` sont sans source gratuite | Tous les critères sont retirés et le retrait est signalé (`REQ-024`) ; aucune évaluation météo/marine n'est inventée et *(décision retenue le 30/11/2026 par prudence)* aucune recommandation qualifiée n'est produite (message explicite d'absence totale de sources météo/marines) |
| 7 | Tous les spots du référentiel présentent des conditions défavorables | *(Décision retenue le 30/11/2026)* Classement informatif mentionnant explicitement les critères défavorables de chaque spot et précisant qu'aucun spot n'est favorable ; distinct du double défavorable comparateur `REQ-028` (`SPEC-COMP-02`) |
| 8 | Utilisateur non authentifié (`R-16`) | Accès refusé : aucune évaluation ni recommandation sans compte authentifié (`R-16` → domaine `AUTH`) |

### Ce qui n'est pas défini

- *24/11/2026* — Pondération et seuils qui définissent « meilleures conditions » à partir des critères listés (`REQ-024` les nomme sans formule).
- *26/11/2026* — Liste concrète des sources gratuites externes retenues pour le vent, la houle, la marée et la pluie (`REQ-024` impose le retrait si absente ; le catalogue relève de `SPEC-METEO-01`, `REQ-113`). Pour le solunaire, `SPEC-METEO-01` (v1.3) acte un calcul astronomique interne à coût nul documenté au catalogue, dont l'application au spot relève de `SPEC-PECHE-02`.
- *24/11/2026* — Fenêtre exacte des « pluies récentes » (durée) pour `R-10` (non chiffrée dans le CDC).
- *30/11/2026* — Mode de croisement temporel et calage horaire des critères de `REQ-024` : *(décision d'équipe validée le 30/11/2026, Option A, hors lettre stricte de `REQ-025`)* si seule une durée sur place est saisie, les critères sont évalués sur cette durée à compter de l'heure courante pour le jour même ; l'utilisateur peut indiquer en option une heure de début ultérieure dans la journée (`SPEC-PECHE-01`, `R-18`).
- *30/11/2026* — Effet sur le classement `REQ-024` lorsqu'une source cataloguée est momentanément indisponible ou périmée sur tout ou partie des spots (`R-07`, `REQ-103`, distinct du retrait permanent « sans source gratuite » de `REQ-024`) : décision retenue le 30/11/2026 (Option A) = exclusion provisoire du critère concerné pour les éléments affectés avec signalement explicite (`SPEC-METEO-06`), sans valeur inventée.
- *30/11/2026* — Effet d'une vigilance officielle majeure (`R-19`) sur l'éligibilité et le classement `REQ-024` : décision retenue le 30/11/2026 (Option A) = maintien du spot dans le classement avec alerte prioritaire `R-19` et statut explicitement non favorable (`SPEC-PECHE-01` `AC-6`).
- *30/11/2026* — Cas limites vides : décisions retenues le 30/11/2026 = (1) si tous les critères `REQ-024` sont retirés faute de source gratuite, aucune recommandation qualifiée n'est produite (message explicite, par prudence) ; (2) si tous les spots présentent des conditions défavorables, classement informatif mentionnant les critères défavorables et indiquant qu'aucun spot n'est favorable (distinct de `REQ-028` dans `SPEC-COMP-02`).

### Critères d'acceptation

- [ ] AC-1 — L'identification des spots s'appuie sur les critères listés dans `REQ-024` (vent, houle, marée, solunaire, pluie, clarté estimée) et affiche les critères qui l'expliquent (`CASE-PECHE-02`).
- [ ] AC-2 — Aucune segmentation par technique de pêche n'apparaît (`CASE-PECHE-02`).
- [ ] AC-3 — Un critère sans source gratuite (`SPEC-METEO-01`) est absent du calcul et ce retrait est signalé à l'utilisateur (`CASE-PECHE-02`).
- [ ] AC-4 — Si la donnée de pluie manque (ou si le spot n'a pas de secteur de pluie valide, `SPEC-REF-02`), la clarté s'affiche « indisponible » sans valeur inventée ni injectée dans le calcul ou le classement (`R-10`, `R-07`) (`CASE-PECHE-02`).
- [ ] AC-5 — Lorsque la donnée de pluie est disponible, la clarté de l'eau est présentée comme une estimation fondée sur les pluies récentes sur les bassins versants côtiers, sans être présentée comme une mesure directe (`R-10` ; CDC §6) (`CASE-PECHE-02`).
- [ ] AC-6 — Toute information externe affichée pour expliquer les critères de recommandation (météo, données marines et, si affichées, vigilances officielles `R-19` *(extension d'équipe validée le 30/11/2026 hors lettre stricte de `REQ-104`, alignée sur `SPEC-METEO-06`)*) indique sa date de mise à jour (`REQ-104`) ; en cas d'indisponibilité ou de péremption, la date de la dernière donnée connue est affichée si elle existe et aucune date n'est inventée sinon (`R-07`, `REQ-103`, `SPEC-METEO-06`) (`CASE-PECHE-02`).
- [ ] AC-7 — Lorsqu'une source cataloguée (vent, houle, marée, pluie) est momentanément indisponible ou périmée sur un spot ou sa zone, aucune valeur de remplacement n'est inventée dans le calcul `REQ-024` et l'indisponibilité est signalée explicitement (`R-07`, `REQ-103`, `SPEC-METEO-06`) (`CASE-PECHE-02`).
- [ ] AC-8 — En cas de vigilance officielle majeure sur la zone d'un spot (rattachée via `position précise` selon `SPEC-METEO-02` / `SPEC-REF-06`), aucune sortie sur ce spot n'est jugée favorable (`R-19`) et l'alerte prioritaire `R-19` s'affiche si le spot est présenté dans la recommandation (`SPEC-PECHE-01`) (`CASE-PECHE-02`).
- [ ] AC-9 — Un utilisateur non authentifié ne peut pas déclencher l'évaluation ni obtenir une recommandation de spots (`R-16` ; coordination `SPEC-AUTH-02` `AC-3`) (`CASE-PECHE-01`, couverture opérationnelle `401` sur `POST /api/peche/recommandation` ; hors assertions du CASE unitaire `CASE-PECHE-02`).
- [ ] AC-10 — Si la source des vigilances officielles est indisponible ou périmée sur la zone d'un spot, l'indisponibilité est signalée explicitement selon `SPEC-METEO-06` (cas limite 5) sans jamais présenter l'absence de vigilance comme confirmée ni inventer de statut « sans vigilance » (`R-07`, `REQ-103`, `R-19`) (`CASE-PECHE-02`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| AC « uniquement sur les critères REQ-024 » | Refusée / reformulée | `REQ-025` fait aussi entrer la distance dans la recommandation ; « uniquement » était une extrapolation |
| Exigence SPEC-02 citant la distance (REQ-025) | Refusée / retirée | La distance est couverte par `SPEC-PECHE-01` |
| Audit CDC v1.3 (`ANOM-PECHE-01`, `02`, `04`, `06`, `07`, `08`, `09`, `AJOUT-V-01`, `AJOUT-V-02`) | Acceptée (v2, 26/11/2026) | Effet métier `R-07`/`REQ-103` (distinct de « sans source gratuite » `REQ-024`) et repli `REQ-104` via `SPEC-METEO-06`, clause vigilance `R-19` sans grille trail, qualification heure courante, sync solunaire `SPEC-METEO-01` v1.3, citation `R-10` nettoyée, renvois `SPEC-METEO-05`/`SPEC-REF-02`/`SPEC-PECHE-01`/`SPEC-COMP-02`, cas vides et `R-16` |
| Audit v2 (`ANOM-PECHE-V2-02`, `04`, `AJOUT-V-PECHE-01`) | Acceptée (v3, 26/11/2026) | Cas limite `5 bis` et `AC-10` dédiés à l'indisponibilité des vigilances `R-19` sans amalgame avec `REQ-024`, extension `REQ-104` qualifiée, clause `Portée` + `AC-9` `R-16`, `Renvois` `AUTH`/`ARCH` et `REQ-102`/contrainte 2 en `Exigence` |
| Décision d'équipe du 30/11/2026 : Option A sur le calage horaire du créneau (durée calée à l'heure courante par défaut, heure de début ultérieure optionnelle dans le jour même) | Acceptée (v4) | Alignement sur `SPEC-PECHE-01` (`v4`) et `REQ-025` / `R-18`. |
| Décision d'équipe du 30/11/2026 : exclusion provisoire d'un critère momentanément indisponible/périmé (`cas limite 4`), maintien des spots sous `R-19` avec alerte et statut non favorable (`cas limite 5`), absence de recommandation qualifiée si 0 source `REQ-024` (`cas limite 6`), classement informatif si tous défavorables (`cas limite 7`) et extension `REQ-104` vigilances (`AC-6`) | Acceptée (v5) | Continuité de classement sans valeur inventée ni contradiction avec `AC-8`, prudence si 0 source météo/marine et alignement sur `SPEC-METEO-06`. |

---

## SPEC-PECHE-03 — Prévisions météo consultables pour un spot

**Exigence :** REQ-031 (avec R-18, R-16, contrainte 4 ; en appui : REQ-026, REQ-027, REQ-032, REQ-103, REQ-104, R-07, R-11, R-19 clause vigilance, contrainte 10)
**Renvois :** contenu 3 jours, extension données marines et heures passées du jour même REQ-031 → `SPEC-METEO-03` ; rattachement spot → zone par position précise R-03, REQ-032, REQ-108 → `SPEC-METEO-02`, `SPEC-REF-06` ; détection fraîcheur/indisponibilité et dates REQ-103, REQ-104, R-07 → `SPEC-METEO-06` (`tdd/specs/sources-meteo.md`) ; référentiel des spots REQ-032 → `SPEC-REF-02` (`tdd/specs/referentiels.md`) ; gestion des alertes REQ-026, REQ-027, R-11 → `SPEC-ADMIN-03`, `SPEC-ADMIN-04` (`tdd/specs/administration.md`) ; recommandation pêche et critères → `SPEC-PECHE-01`, `SPEC-PECHE-02` ; authentification R-16 → `tdd/specs/comptes-profil.md` ; fonctionnement connecté REQ-109 → `SPEC-ARCH-06` (`tdd/specs/architecture.md`)
**Statut :** revue IA faite
**Version :** v4 (30/11/2026)

### Règle

> L'application affiche les prévisions météo des 3 prochains jours, du jour même au surlendemain, heure par heure et par jour, pour le spot de pêche consulté. La recommandation d'activité reste bornée au jour même ; les prévisions des jours suivants restent consultables.

### Portée

- Couvre l'affichage des prévisions sur 3 jours (jour même au surlendemain), heure par heure et par jour, pour un spot de pêche consulté du référentiel interne situé à La Réunion (`REQ-031`, `REQ-032`, contrainte 4 ; contenu des prévisions et traitement des heures passées du jour même → `SPEC-METEO-03`).
- Le spot consulté est rattaché à sa zone du découpage météo (`REQ-108`) par sa `position précise` (`REQ-032` → `SPEC-METEO-02`, `SPEC-REF-06`), distincte du `secteur de pluie` (`SPEC-REF-02`) utilisé pour estimer la clarté `R-10`.
- Couvre la distinction entre recommandation (jour même) et consultation des prévisions (3 jours) (`R-18`).
- Couvre la réalisation UI de l'affichage des alertes en cours rattachées au spot de pêche consulté (`REQ-026`, `R-11`), y compris les alertes réglementaires du littoral (présence de la Réserve naturelle marine, risque requin) qui invitent à vérifier la réglementation locale sur place (`REQ-027`, contrainte 10) ; ne couvre pas la création, la modification ni le retrait des alertes → domaine `ADMIN` (`SPEC-ADMIN-03`, `SPEC-ADMIN-04`).
- Couvre la réalisation UI de l'affichage de l'alerte prioritaire en cas de vigilance officielle majeure (`R-19`) sur la zone météo du spot consulté (rattachement par `position précise` → `SPEC-METEO-02`, `SPEC-REF-06` ; détection/indisponibilité → `SPEC-METEO-06`), en indiquant qu'aucune sortie n'est jugée favorable sous vigilance majeure (`R-19`) ; en cas d'indisponibilité ou de péremption de la source des vigilances officielles sur la zone du spot (`R-07`, `REQ-103`), le signalement suit `SPEC-METEO-06` (cas limite 5 : l'absence de vigilance n'est jamais présentée comme confirmée et aucun statut « sans vigilance » n'est inventé).
- Couvre la réalisation UI de l'affichage de la date de mise à jour de chaque information externe présentée sur la page du spot (prévisions météo `REQ-031` / `REQ-104`, données marines *(extension d'équipe validée le 30/11/2026 hors lettre stricte de `REQ-031`, alignée sur `SPEC-METEO-03`, sous réserve de disponibilité gratuite dans `SPEC-METEO-01`)* et, si affichées, vigilances officielles `R-19` *(extension d'équipe validée le 30/11/2026 hors lettre stricte de `REQ-104`, alignée sur `SPEC-METEO-06`)*), ainsi que le repli d'affichage en cas d'indisponibilité ou de péremption selon `SPEC-METEO-06` (`R-07`, `REQ-103` : date de la dernière donnée connue si elle existe, aucune date inventée sinon) ; renvoie à `SPEC-METEO-03` pour le cas d'une donnée marine sans source gratuite (`SPEC-METEO-03` cas limite 3) et le retrait des créneaux passés du jour même (`SPEC-METEO-03` cas limite 2 / `AC-4`).
- Ne couvre pas la détection d'indisponibilité, la nomenclature de message ni le paramétrage de l'âge maximal des données → `SPEC-METEO-06` / `SPEC-ARCH-05` (`R-07`, `REQ-103`, `REQ-115`).
- Ne couvre pas l'accès par un utilisateur non authentifié → domaine `AUTH` (`R-16`, `tdd/specs/comptes-profil.md`) ; ne couvre pas l'écran général d'absence de connexion → `SPEC-ARCH-06` (`REQ-109`).
- Ne couvre pas les prévisions le long d'un itinéraire trail → domaines `TRAIL` / `METEO` (`REQ-007`, `REQ-031`, `SPEC-METEO-03`, `SPEC-METEO-04`).
- Ne couvre pas l'affichage d'un historique météo à l'utilisateur → hors périmètre (CDC §6).

### Scénarios nominaux

```gherkin
Scénario : Consultation des prévisions sur un spot
  Étant donné un utilisateur authentifié (R-16)
  Et un spot de pêche du référentiel interne situé à La Réunion consulté (REQ-032, contrainte 4)
  Quand l'utilisateur consulte les prévisions météo de ce spot
  Alors l'application affiche les prévisions du jour même au surlendemain
  Et ces prévisions sont présentées heure par heure et par jour
  Et chaque information externe affichée indique sa date de mise à jour (REQ-104)

Scénario : Affichage des alertes en cours sur la page d'un spot consulté
  Étant donné un utilisateur authentifié (R-16)
  Et un spot de pêche du référentiel interne situé à La Réunion consulté (REQ-032, contrainte 4)
  Et une ou plusieurs alertes en cours qui lui sont rattachées (dont une alerte réglementaire du littoral : présence de la Réserve naturelle marine ou risque requin)
  Quand l'utilisateur consulte la page de ce spot
  Alors les alertes en cours rattachées au spot sont affichées (REQ-026, R-11)
  Et toute alerte réglementaire du littoral invite à vérifier la réglementation locale sur place (REQ-027, contrainte 10)

Scénario : Alerte prioritaire de vigilance officielle majeure sur la page d'un spot
  Étant donné un utilisateur authentifié (R-16)
  Et un spot de pêche du référentiel interne situé dans une zone météo en vigilance officielle majeure (SPEC-METEO-02, SPEC-REF-06, R-19)
  Quand l'utilisateur consulte la page de ce spot
  Alors l'alerte prioritaire de vigilance officielle majeure s'affiche (R-19, détection → SPEC-METEO-06)
  Et aucune sortie sur ce spot n'est présentée comme favorable (R-19)
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | L'utilisateur consulte les jours suivants | Les prévisions restent consultables sur 3 jours ; cela ne transforme pas la recommandation en recherche multi-jours (`R-18` ; CDC §6) |
| 2 | Aucune alerte en cours rattachée au spot consulté | Pas d'alerte administrateur affichée pour ce spot (`REQ-026`) |
| 3 | Donnée marine sans source gratuite ou heures passées du jour même | Traitement aligné sur `SPEC-METEO-03` : donnée marine affichée non disponible avec le motif (`SPEC-METEO-01`, `SPEC-METEO-03` cas limite 3) ; heures passées du jour même non affichées comme prévisions *(décision d'équipe validée le 30/11/2026, alignée sur `SPEC-METEO-03` cas limite 2 / `AC-4`)* |
| 4 | Vigilance officielle majeure sur la zone du spot consulté (`R-19`) | Alerte prioritaire `R-19` affichée sur la page du spot et aucune sortie sur ce spot n'est jugée favorable (détection → `SPEC-METEO-06`, rattachement par `position précise` → `SPEC-METEO-02` / `SPEC-REF-06`) |
| 5 | Prévision ou donnée externe indisponible / périmée ou sans donnée antérieure (`R-07`, `REQ-103`, `REQ-104`) | Affichage selon `SPEC-METEO-06` : signalement explicite pour la zone ou le spot nommé, avec la date de la dernière donnée connue si elle existe et sans date inventée sinon ; pour les vigilances officielles (`R-19`), l'absence de vigilance n'est jamais présentée comme confirmée et aucun statut « sans vigilance » n'est inventé (`SPEC-METEO-06` cas limite 5) |
| 6 | Consultation d'un spot absent du référentiel interne, identifiant invalide ou hors de La Réunion (`REQ-032`, contrainte 4) | Aucune page de prévisions ni donnée inventée : message explicite d'absence ou de hors périmètre, sans spot fictif |
| 7 | Utilisateur non authentifié (`R-16`) | Accès refusé : aucune consultation de fiche spot sans compte authentifié (`R-16` → domaine `AUTH`) |

### Ce qui n'est pas défini

- *26/11/2026* — Découpage météo concret rattaché aux spots (communes, secteurs, stations) : paramétrable au déploiement (`REQ-108`) dans `SPEC-METEO-02`, hors détail de cette spécification. Le mécanisme de rattachement est fixé par `SPEC-METEO-02` et `SPEC-REF-06` via la `position précise` du spot (`REQ-032`) pour les prévisions `REQ-031` et vigilances `R-19` (distincte du `secteur de pluie` `SPEC-REF-02` utilisé pour `R-10`).
- *30/11/2026* — Affichage des données marines sur 3 jours et retrait des heures passées du jour même sur la page d'un spot : extensions/décisions d'équipe validées le 30/11/2026 hors lettre stricte de `REQ-031` (alignées sur `SPEC-METEO-03`), sous réserve de la disponibilité gratuite des sources marines dans le catalogue (`SPEC-METEO-01`).

### Critères d'acceptation

- [ ] AC-1 — Sur un spot consulté, les prévisions couvrent du jour même au surlendemain, heure par heure et par jour (`REQ-031`, `R-18`) (`CASE-PECHE-03`).
- [ ] AC-2 — Aucun historique météo n'est affiché à l'utilisateur dans ce parcours (CDC §6) (`CASE-PECHE-03`).
- [ ] AC-3 — Sur la page d'un spot consulté, les alertes en cours qui lui sont rattachées sont affichées (`REQ-026`, `R-11`), et les alertes réglementaires du littoral (présence de la Réserve naturelle marine, risque requin) invitent à vérifier la réglementation locale sur place (`REQ-027`, contrainte 10) (`CASE-PECHE-03`).
- [ ] AC-4 — Chaque prévision météo (`REQ-031`) — et, sous réserve de disponibilité gratuite dans `SPEC-METEO-01` / `SPEC-METEO-03`, chaque donnée marine affichée sur la page du spot, ainsi que, si affichées, les vigilances officielles `R-19` *(extensions d'équipe validées le 30/11/2026 hors lettre stricte de `REQ-031` / `REQ-104`, alignées sur `SPEC-METEO-03` et `SPEC-METEO-06`)* — indique sa date de mise à jour (`REQ-104`) ; en cas d'indisponibilité ou de péremption, l'affichage suit `SPEC-METEO-06` (date de la dernière donnée connue si elle existe, aucune date inventée sinon ; `R-07`, `REQ-103`) (`CASE-PECHE-03`).
- [ ] AC-5 — En cas de vigilance officielle majeure sur la zone du spot consulté (rattachée via `position précise` selon `SPEC-METEO-02` / `SPEC-REF-06`), l'alerte prioritaire `R-19` s'affiche sur la page du spot (détection → `SPEC-METEO-06`) et aucune sortie sur ce spot n'est présentée comme favorable (`R-19`) (`CASE-PECHE-03`).
- [ ] AC-6 — La consultation d'un identifiant de spot absent du référentiel interne, invalide ou hors de La Réunion (`REQ-032`, contrainte 4) n'invente aucune page ni prévision et affiche un message explicite d'absence ou de hors périmètre (`CASE-PECHE-03`).
- [ ] AC-7 — Un utilisateur non authentifié ne peut pas accéder à la page de prévisions d'un spot (`R-16` ; coordination `SPEC-AUTH-02` `AC-3`) (`CASE-PECHE-03`).
- [ ] AC-8 — Si la source des vigilances officielles est indisponible ou périmée sur la zone du spot consulté, l'indisponibilité est signalée explicitement selon `SPEC-METEO-06` (cas limite 5) sans jamais présenter l'absence de vigilance comme confirmée ni inventer de statut « sans vigilance » (`R-07`, `REQ-103`, `R-19`) (`CASE-PECHE-03`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Audit CDC v1.3 (`ANOM-PECHE-01`, `03`, `04`, `06`, `08`, `09`, `AJOUT-V-03`) | Acceptée (v2, 26/11/2026) | Qualification extension données marines + renvoi `SPEC-METEO-03`, intégration vigilance `R-19`, repli `R-07`/`REQ-104` via `SPEC-METEO-06`, sync rattachement `position précise` (`SPEC-METEO-02`/`SPEC-REF-06`), en-tête et renvois complétés, cas limites spot absent/hors La Réunion et non authentifié |
| Audit v2 (`ANOM-PECHE-V2-01` à `04`) | Acceptée (v3, 26/11/2026) | Clause de non-favorabilité `R-19` ajoutée à `AC-5`, invariant d'indisponibilité des vigilances `SPEC-METEO-06` cas limite 5 + `AC-8` et extension `REQ-104` qualifiée (`AC-4`), ajout `AC-7` `R-16` (`SPEC-AUTH-02` `AC-3`), `Renvois` `AUTH`/`ARCH` complétés |
| Décision d'équipe du 30/11/2026 : extension 3 jours aux données marines (`SPEC-METEO-01`/`03`), retrait des heures passées du jour même (`cas limite 3`) et extension `REQ-104` aux vigilances (`AC-4`) | Acceptée (v4) | Cohérence complète avec `SPEC-METEO-03` et `SPEC-METEO-06`, sous réserve des sources marines gratuites au catalogue. |
