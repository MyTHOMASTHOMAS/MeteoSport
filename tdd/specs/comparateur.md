# Spécifications — Comparateur d'activités

**Domaine :** `COMP`

Sources : `tdd/docs/cdc/cahier-des-charges-v1.md` (v1.3) — exigence `REQ-028` (et objectif 6) ; règles `R-12`, `R-18`, `R-19`, `R-07` (avec `REQ-103`, `REQ-104` conditionnel — délégation d'effet depuis `SPEC-METEO-06`), `R-10` (pluies récentes / clarté via `SPEC-METEO-05` et `SPEC-METEO-06`), `R-02`, `R-08` (impact sentier fermé/désactivé/forcé du panel pilote) ; prérequis de domaine `R-16` (compte authentifié → `tdd/specs/comptes-profil.md`, `SPEC-AUTH-02`) et `REQ-109` / contrainte 6 (fonctionnement uniquement connecté → `SPEC-ARCH-06` dans `tdd/specs/architecture.md`) ; territoire : contrainte 4 (La Réunion uniquement) et `CDC §6` (hors périmètre : zones hors de La Réunion) ; références et appuis : `REQ-017` (`SPEC-AUTH-07`), `REQ-021` (`SPEC-ADMIN-02`), `REQ-023` (référence composition du panel pilote → `SPEC-REF-05`), `REQ-024` (retrait signalé d'un critère pêche sans source gratuite → `SPEC-PECHE-02`), `REQ-025` (alignement sémantique du temps disponible sur le créneau via `tdd/docs/cr/cr-001.md` `Q12`), `REQ-026`, `REQ-027`, `R-11` (clause conditionnelle si un sentier/spot nommé était affiché → `SPEC-ADMIN-04`), `REQ-032` (référentiels internes des sentiers et des spots → `REF`), `REQ-115` (`SPEC-ARCH-05`).

Pré-requis commun à toutes les spécifications du domaine : l'utilisateur est connecté avec un compte authentifié (`R-16` → `SPEC-AUTH-02` dans `tdd/specs/comptes-profil.md`, aucune consultation sans compte) et dispose d'une connexion internet active (`REQ-109`, contrainte 6 → `SPEC-ARCH-06` dans `tdd/specs/architecture.md` : hors connexion, l'écran général d'absence de connexion s'affiche, distinct d'une panne de source externe `REQ-103`).

---

## SPEC-COMP-01 — Score comparatif trail / pêche pour le jour même

**Exigence :** REQ-028 (avec R-16, R-18, R-07, contrainte 4 ; en appui : R-10 [pluies récentes / clarté], REQ-023 [référence composition du panel pilote], REQ-024 [retrait d'un critère pêche sans source gratuite], REQ-025 [alignement sémantique du temps disponible], REQ-032, REQ-103, REQ-104 [conditionnel], REQ-109, contrainte 6, CDC §6)
**Renvois :** double défavorable et vigilance majeure REQ-028, R-19 → `SPEC-COMP-02` ; équivalence et sports favoris R-12 → `SPEC-COMP-03` ; fraîcheur, indisponibilité et nomenclature par secteur R-07, REQ-103, REQ-104 → `SPEC-METEO-06` (contrat de délégation d'effet vers `COMP`), catalogue des sources REQ-113 → `SPEC-METEO-01`, rattachement zonal R-03 → `SPEC-METEO-02` (`tdd/specs/sources-meteo.md`) ; évaluation trail et verdict R-19 → `SPEC-CALC-06` (`tdd/specs/calculs.md`) ; sentiers pilotes et état des sentiers REQ-023, R-02 → `SPEC-TRAIL-01`, `SPEC-TRAIL-05`, `SPEC-TRAIL-08` (`tdd/specs/trail.md`) ; évaluation pêche et saisie créneau REQ-024, REQ-025 → `SPEC-PECHE-01`, `SPEC-PECHE-02` (`tdd/specs/peche.md`) ; référentiels sentiers/spots et rattachement REQ-032 → `SPEC-REF-01`, `SPEC-REF-02`, `SPEC-REF-05`, `SPEC-REF-06` (`tdd/specs/referentiels.md`) ; authentification R-16 → `SPEC-AUTH-02`, classement des sports favoris REQ-017 → `SPEC-AUTH-07` (`tdd/specs/comptes-profil.md`) ; fonctionnement connecté REQ-109 → `SPEC-ARCH-06`, paramétrage REQ-115 → `SPEC-ARCH-05` (`tdd/specs/architecture.md`) ; garantie alertes et forçage → `SPEC-ADMIN-02`, `SPEC-ADMIN-03`, `SPEC-ADMIN-04` (`tdd/specs/administration.md`)
**Statut :** revue IA faite
**Version :** v5 (01/12/2026)

### Règle

> À « Que voulez-vous faire aujourd'hui ? », l'application affiche un score comparatif justifié entre trail et pêche, pour le jour même, le temps disponible et le point de départ saisis. Côté trail, elle évalue les sentiers du panel pilote proches du point de départ.

### Portée

- Couvre l'entrée « Que voulez-vous faire aujourd'hui ? » avec saisie du temps disponible et du point de départ (`REQ-028`), limitée au territoire de **La Réunion uniquement** (`contrainte 4` ; les zones hors de La Réunion sont hors périmètre selon `CDC §6`).
- Couvre l'interprétation du « temps disponible » dans le même sens que le « créneau » de `REQ-025` (temps passé sur place, trajet en plus) *(décision d'équipe retenue le 30/11/2026 en cohérence avec `SPEC-PECHE-01` : si seule une durée est saisie, calage par défaut à compter de l'heure courante pour le jour même, avec possibilité optionnelle d'indiquer une heure de début ultérieure dans la journée)*.
- Couvre l'affichage d'un score comparatif justifié entre trail et pêche (`REQ-028`).
- Hors double défavorable et hors restriction liée à une vigilance officielle majeure (`SPEC-COMP-02`, `R-19` — voir `SPEC-COMP-02` cas limite 6), et hors équivalence (`SPEC-COMP-03`), le livrable normatif est le score comparatif justifié entre trail et pêche (`REQ-028`), qui permet à l'utilisateur de connaître l'activité la plus propice (objectif 6) sans proposer de sentier ni de spot précis *(décision de conception d'équipe retenue le 30/11/2026 hors lettre stricte de `REQ-028` : elle dispense `COMP` des alertes locales `REQ-026`/`R-11` tant qu'aucun sentier ou spot individuel n'est nommé ; les messages `R-07` s'expriment prioritairement au niveau de la zone/secteur météo, et si une évolution affiche un sentier ou un spot nommé, les alertes en cours `REQ-026`, `R-11` et le cas échéant l'invitation réglementaire du littoral `REQ-027` / `contrainte 10` s'appliquent obligatoirement — cf. `SPEC-ADMIN-04`, `SPEC-TRAIL-05`, `SPEC-TRAIL-08`, `SPEC-PECHE-01`)*.
- Couvre le fait que la comparaison porte sur le jour même (`REQ-028`, `R-18`).
- Couvre, côté trail, l'évaluation des sentiers du panel pilote (`REQ-023`) proches du point de départ (`REQ-028`).
- Côté pêche, le comparateur évalue les spots de pêche du référentiel interne (`REQ-032`) situés à La Réunion (`contrainte 4`) proches du point de départ *(décision de modélisation d'équipe retenue le 30/11/2026 par symétrie avec les sentiers du panel pilote côté trail, le rayon/critère exact de « proches » relevant du paramétrage / recette)*.
- Couvre la répercussion, dans l'évaluation pêche du comparateur, du retrait signalé de tout critère `REQ-024` dépourvu de source gratuite (`SPEC-PECHE-02` `AC-3`, `SPEC-METEO-01` `AC-4`).
- Couvre l'effet métier sur le comparateur (délégation contractuelle de `SPEC-METEO-06`) lorsqu'une donnée externe nécessaire à l'évaluation d'une activité (prévisions météo, données marines, état des sentiers, pluies récentes `R-10`) est indisponible ou périmée : un message explicite l'indique pour le secteur concerné selon la nomenclature de `SPEC-METEO-06`, appliquée au niveau de la zone météo nommée sans nommer de sentier ni de spot, sans aucune valeur de remplacement inventée (`R-07`, `REQ-103` ; voir « Ce qui n'est pas défini » pour l'articulation avec la restitution UI agrégée du comparateur).
- Couvre, **si** une information externe (météo, données marines, état d'un sentier, ou par extension d'équipe alignée sur `SPEC-METEO-06` les vigilances officielles `R-19`) est affichée dans la justification du score comparatif, l'indication de sa date de mise à jour (`REQ-104`), avec repli sans date inventée selon `SPEC-METEO-06`.
- Ne couvre pas les flux complets de recommandation trail / pêche → `SPEC-TRAIL-01` à `SPEC-TRAIL-08` (`tdd/specs/trail.md`), `SPEC-PECHE-01`, `SPEC-PECHE-02` (`tdd/specs/peche.md`) (`REQ-024`, `REQ-025`).
- Ne couvre pas le chargement ni l'import des référentiels internes des sentiers et des spots → `SPEC-REF-01` à `SPEC-REF-06` (`tdd/specs/referentiels.md`) ; consomme les éléments déjà chargés (`REQ-032`).
- Ne couvre pas la gestion des alertes en cours (`REQ-022`, `REQ-026`, `R-11`) → `SPEC-ADMIN-03`, `SPEC-ADMIN-04` (`tdd/specs/administration.md`) ; l'affichage des alertes rattachées s'effectue sur les pages de sentier, de spot et de recommandation dédiées (`SPEC-TRAIL-05`, `SPEC-TRAIL-08`, `SPEC-PECHE-01`, `SPEC-PECHE-03`).
- Ne couvre pas le calcul détaillé du verdict trail (`R-19` → `SPEC-CALC-06`) ni le détail de la recommandation de spots de pêche → `SPEC-PECHE-02` (`REQ-024`, `REQ-025`).
- Ne couvre pas la recherche d'itinéraire trail (départ/arrivée, trajet conseillé) → `SPEC-TRAIL-01`, `SPEC-TRAIL-02`, `SPEC-TRAIL-07`.
- Ne couvre pas le classement des sports favoris à l'inscription → `SPEC-AUTH-07` (`REQ-017`, `tdd/specs/comptes-profil.md`) ; son usage pour départager est dans `SPEC-COMP-03` (`R-12`, seuil `REQ-115` → `SPEC-ARCH-05`).
- Ne couvre pas l'accès par un utilisateur non authentifié → `SPEC-AUTH-02` (`R-16`) ; ne couvre pas l'écran général d'absence de connexion → `SPEC-ARCH-06` (`REQ-109`, `contrainte 6`) ; ne couvre pas la détection d'indisponibilité/péremption ni la nomenclature sectorielle → `SPEC-METEO-06`.
- Ne couvre pas une comparaison pour un autre jour que le jour même → hors périmètre (`CDC §6` ; `R-18`), ni un point de départ hors de La Réunion → hors périmètre (`CDC §6` ; `contrainte 4`).

### Scénarios nominaux

```gherkin
Scénario : Score comparatif pour le jour même
  Étant donné un utilisateur authentifié (R-16) disposant d'une connexion active (REQ-109)
  Et des sentiers du panel pilote (REQ-023, REQ-028) et des spots du référentiel interne des spots de pêche (REQ-032) situés à La Réunion (contrainte 4)
  Quand l'utilisateur demande « Que voulez-vous faire aujourd'hui ? »
  Et qu'il saisit un temps disponible et un point de départ à La Réunion
  Alors l'application affiche un score comparatif justifié entre trail et pêche (REQ-028)
  Et ce score justifié permet de savoir quelle activité (trail ou pêche) est la plus propice (objectif 6), hors restriction liée à une vigilance officielle majeure (SPEC-COMP-02, R-19)
  Et cette comparaison porte sur le jour même (R-18)
  Et côté trail, l'évaluation porte sur les sentiers du panel pilote proches du point de départ (REQ-028)
  Et si une information externe est affichée dans la justification, sa date de mise à jour est indiquée (REQ-104)

Scénario : Source externe indisponible ou périmée lors du calcul comparatif
  Étant donné un utilisateur authentifié (R-16) ayant saisi un temps disponible et un point de départ à La Réunion
  Et qu'une source externe nécessaire à l'évaluation d'une activité (météo, données marines, état des sentiers ou pluies récentes R-10) est indisponible ou périmée
  Quand l'application produit le résultat de « Que voulez-vous faire aujourd'hui ? »
  Alors un message explicite signale l'indisponibilité ou la péremption pour le secteur concerné conformément à SPEC-METEO-06 (R-07, REQ-103)
  Et aucune valeur de remplacement ni date antérieure inexistante n'est inventée (R-07, REQ-104)
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Comparaison d'activités hors du jour même | Non couverte : la recommandation d'activité porte sur le jour même (`REQ-028`, `R-18` ; `CDC §6` hors périmètre) |
| 2 | Interprétation du temps disponible | Temps passé sur place ; le trajet s'ajoute et n'est pas déduit du temps saisi *(décision retenue le 30/11/2026 : calage par défaut à l'heure courante si seule une durée est saisie, aligné sur `SPEC-PECHE-01`)* |
| 3 | Une activité mieux scorée que l'autre (hors double défavorable et hors restriction liée à une vigilance officielle majeure `SPEC-COMP-02` / `R-19`, et hors équivalence `SPEC-COMP-03`) | Affichage du score comparatif justifié (`REQ-028`), indiquant le type d'activité le plus propice (objectif 6) sans recommander de point précis *(décision UI retenue le 30/11/2026 ; si un sentier ou un spot nommé était affiché, `REQ-026`/`R-11`/`REQ-027` s'appliqueraient ; voir `SPEC-COMP-02` cas limite 6 pour la formulation du résultat sous `R-19`)* |
| 4 | Point de départ saisi hors de La Réunion | Rejeté avec un message explicite hors périmètre : aucune comparaison ni recommandation inventée (`contrainte 4` ; `CDC §6` « Zones hors de La Réunion ») |
| 5 | Source externe nécessaire à l'évaluation (météo, données marines, état des sentiers, pluies récentes `R-10`) indisponible ou périmée | Aucune valeur de remplacement inventée (`R-07`, `REQ-103`) ; un message explicite signale l'indisponibilité ou la péremption pour le secteur concerné selon la nomenclature de `SPEC-METEO-06` (avec date de dernière donnée connue si une info externe est affichée, aucune date inventée sinon — `REQ-104` conditionnel). Calcul partiel sur les critères disponibles avec signalement, et activité marquée non évaluable si aucune source ne permet son évaluation *(décision retenue le 30/11/2026)* ; une indisponibilité partielle ne déclenche jamais à elle seule le double défavorable (`SPEC-COMP-02` cas limite 8, décision du 01/12/2026) |
| 6 | Aucun sentier du panel pilote (`REQ-023`) proche du point de départ, ou aucun spot de pêche disponible dans le référentiel (`REQ-032`) | Aucun sentier ni spot fictif inventé (`REQ-028`, `REQ-032`) ; *(décision retenue le 30/11/2026)* message explicite d'absence de données comparables sans produire de comparaison faussée unilatérale |
| 7 | Critère pêche sans source gratuite (`REQ-024`) | Critère retiré du calcul côté pêche et retrait signalé (`REQ-024`, en cohérence avec `SPEC-PECHE-02` et `SPEC-METEO-01`) |
| 8 | Temps disponible ou point de départ non saisi | La comparaison n'est pas lancée / modalité exacte de blocage et message d'erreur à confirmer à la recette (voir « Ce qui n'est pas défini ») |
| 9 | Utilisateur non authentifié (`R-16`) | Accès refusé : aucune comparaison ni recommandation sans compte authentifié (`R-16` → `SPEC-AUTH-02` `AC-3`) |

### Ce qui n'est pas défini

- *24/11/2026* — Formule de calcul des scores trail et pêche (`REQ-028` exige un score comparatif justifié, sans formule).
- *24/11/2026* — Sens précis de « proches du point de départ » (distance ou critère géographique) pour les sentiers du panel pilote côté trail (`REQ-028`).
- *30/11/2026* — Périmètre des spots de pêche pour le score comparatif : décision de modélisation d'équipe retenue le 30/11/2026 = filtrage sur les spots proches du point de départ (par symétrie avec les sentiers pilotes côté trail ; définition chiffrée de « proches » arrêtée à la recette / `ADR-008`).
- *30/11/2026* — Restitution UI du comparateur : décision retenue le 30/11/2026 = affichage d'un score comparatif justifié et du type d'activité le plus propice sans nommer de sentier ni de spot précis *(dispensant `COMP` des alertes locales `REQ-026`/`R-11`/`REQ-027` ; si une évolution affiche un sentier ou un spot nommé, ces alertes s'appliquent obligatoirement)*.
- *30/11/2026* — Articulation avec la nomenclature de `SPEC-METEO-06` (`R-07` / `REQ-103`) : décision retenue le 30/11/2026 = les messages d'indisponibilité dans le comparateur désignent la **zone / le secteur météo concerné** (`AC-5`) sans nommer de sentier ni de spot précis ; si un sentier ou un spot individuel devait être nommé, la clause conditionnelle `REQ-026`/`R-11`/`REQ-027` (et `contrainte 10`) s'applique.
- *30/11/2026* — Sens et calage horaire du « temps disponible » (`REQ-028`) : décision retenue le 30/11/2026, alignée sur `SPEC-PECHE-01` (v4) = temps passé sur place, trajet en plus (`REQ-025`, `tdd/docs/cr/cr-001.md` `Q12`) ; si seule une durée est saisie, calage par défaut à l'heure courante, avec possibilité optionnelle d'indiquer une heure de début ultérieure dans le jour même (`R-18`). *(La pondération exacte dans les scores trail et pêche reste pour la recette / `ADR-008`.)*
- *24/11/2026* — Contenu exact de la « justification » du score (`REQ-028` dit « justifié » sans modèle de texte), et présence éventuelle d'informations externes affichées dans cette justification (déclenchant `REQ-104`).
- *25/11/2026* — Comportement si le temps disponible ou le point de départ ne sont pas saisis (`REQ-028` les suppose saisis, sans modalité d'erreur ni de blocage).
- *25/11/2026* — Forme du « score comparatif justifié » (deux scores trail vs pêche, écart ou indicateur unique) (`REQ-028`, objectif 6).
- *30/11/2026* — Effet métier d'une indisponibilité ou péremption partielle de source externe (`R-07`, `REQ-103`, délégation `SPEC-METEO-06`) sur le score comparatif : décision retenue le 30/11/2026 = calcul partiel sur les critères disponibles avec signalement explicite (`AC-5`, aucune valeur inventée) ; si aucune source ne permet d'évaluer une activité, celle-ci est marquée non évaluable.
- *30/11/2026* — Ensemble vide (`cas limite 6`) : décision retenue le 30/11/2026 = lorsqu'aucun sentier du panel pilote (`REQ-023`) n'est proche du point de départ ou qu'aucun spot (`REQ-032`) n'est disponible/éligible, aucun point fictif n'est inventé et un message explicite d'absence de données comparables est affiché (sans comparaison faussée unilatérale).

### Critères d'acceptation

- [ ] AC-1 — Après saisie du temps disponible et du point de départ à La Réunion, un score comparatif justifié trail / pêche est affiché pour le jour même (`CASE-COMP-01`).
- [ ] AC-2 — Côté trail, l'évaluation porte sur les sentiers du panel pilote proches du point de départ (`CASE-COMP-01`).
- [ ] AC-3 — Hors double défavorable et hors restriction liée à une vigilance officielle majeure (`SPEC-COMP-02`, `R-19` — voir `SPEC-COMP-02` cas limite 6), et hors équivalence (`SPEC-COMP-03`), le score comparatif justifié affiché (`REQ-028`) permet de connaître l'activité la plus propice entre trail et pêche (objectif 6) (`CASE-COMP-01`).
- [ ] AC-4 — Un point de départ saisi hors de La Réunion est rejeté avec un message explicite hors périmètre, sans comparaison ni recommandation inventée (`contrainte 4`, `CDC §6`) (`CASE-COMP-01`).
- [ ] AC-5 — Lorsqu'une source externe nécessaire à l'évaluation d'une activité est indisponible ou périmée, un message explicite l'indique pour le secteur concerné selon la nomenclature de `SPEC-METEO-06`, appliquée au niveau de la zone météo nommée, sans nommer de sentier ni de spot (y compris pour les données marines ; décision du 30/11/2026), et sans aucune valeur de remplacement inventée (`R-07`, `REQ-103`) (`CASE-COMP-01`).
- [ ] AC-6 — *(Conditionnel à l'affichage d'informations externes dans la justification)* Si une information externe (météo, données marines, état d'un sentier, ou par extension d'équipe les vigilances `R-19`) est affichée dans la justification du score, sa date de mise à jour est indiquée (`REQ-104`), avec repli sans date inventée selon `SPEC-METEO-06` (`CASE-COMP-01`).
- [ ] AC-7 — Un utilisateur non authentifié ne peut pas accéder au comparateur (`R-16` ; coordination `SPEC-AUTH-02` `AC-3`) (`CASE-COMP-01`).
- [ ] AC-8 — Côté trail, l'évaluation porte sur des sentiers du panel pilote (`REQ-023`) et, côté pêche, sur des spots du référentiel interne situés à La Réunion (`REQ-032`, `contrainte 4`) ; lorsqu'aucun sentier pilote n'est proche du point de départ ou qu'aucun spot n'est disponible, aucun sentier ni spot fictif n'est inventé (cas limite 6) (`CASE-COMP-01`).
- [ ] AC-9 — Tout critère pêche dépourvu de source gratuite est retiré du calcul côté pêche du comparateur et ce retrait est signalé (`REQ-024`, en cohérence avec `SPEC-PECHE-02` `AC-3` et `SPEC-METEO-01` `AC-4`) (`CASE-COMP-01`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Précondition « utilisateur authentifié » | Acceptée | CDC `R-16` : toute utilisation exige un compte authentifié |
| Inventer une formule de score | Refusée | Absente du CDC ; placée en « Ce qui n'est pas défini » |
| AC-2 avec « seuls » les sentiers pilotes | Refusée / reformulée | `REQ-028` dit « elle évalue les sentiers du panel pilote proches », sans le mot « seuls » |
| Sens de « temps disponible » | Requalifiée (v2, 26/11/2026) | Déduction d'équipe issue de `REQ-025` et `tdd/docs/cr/cr-001.md` `Q12` (à confirmer à la recette, avec le calage horaire) |
| Restitution sans point précis | Requalifiée (v2, 26/11/2026) | Hypothèse UI hors lettre stricte de `REQ-028` (à valider à la recette) ; clause conditionnelle ajoutée si un sentier/spot nommé est affiché (`REQ-026`/`R-11`/`REQ-027`) |
| Miroir pêche « spots proches du point de départ » | Requalifiée (v2, 26/11/2026) | Hypothèse de modélisation d'équipe hors lettre stricte de `REQ-028`, ouverte face à `REQ-025` en « Ce qui n'est pas défini » |
| Audit CDC v1.3 (`ANOM-COMP-01` à `06`, `09`, `10`, `V-COMP-01`, `V-COMP-02`) | Acceptée (v2, 26/11/2026) | Ajout `R-07`/`REQ-103` (contrat `SPEC-METEO-06`), `contrainte 4`/`CDC §6`, `REQ-104` conditionnel, `REQ-109`, `R-16`, `REQ-023`/`REQ-024`, levée contradiction `REQ-032`, retrait mention sommaire, renvois `SPEC-xxx-nn` |
| Itération 2 CDC v1.3 (`ANOM-COMP-V2-01` à `05`, `AJOUT-V-COMP-V2-01`, `02`) | Acceptée (v3, 26/11/2026) | Alignement nomenclature « secteur concerné » (`R-07`/`REQ-103`/`SPEC-METEO-06`) et point ouvert UI, réserve `R-19` étendue au Scénario 1/`Portée`/`Cas limite 3`/`AC-3`, puce Portée positive `REQ-024`, traçabilité `R-10`, ajouts `AC-8` (`REQ-032`) et `AC-9` (`REQ-024`) |
| Décision d'équipe du 30/11/2026 : spots proches en miroir du trail, restitution sans point précis (messages `R-07` au niveau secteur météo), calage horaire du temps disponible aligné sur `SPEC-PECHE-01`, calcul partiel sur indisponibilité partielle (`cas limite 5`) et absence de comparaison unilatérale si ensemble vide (`cas limite 6`) | Acceptée (v4) | Alignement complet avec `PECHE` (`v4`–`v5`) et `SPEC-METEO-06`, sans modification des `AC` existants ; formule chiffrée et rayon « proches » en attente recette / `ADR-008`. |
| Analyse de cohérence du 01/12/2026 : `AC-8` réintroduisait « Seuls » (refusé pour `AC-2`, `REQ-028` ne le dit pas) ; cas limite 5 muet sur l'effet d'une indisponibilité partielle sur le double défavorable | Acceptée (v5) | `AC-8` reformulé sans « Seuls » ; renvoi du cas limite 5 vers `SPEC-COMP-02` cas limite 8 (l'indisponibilité partielle ne déclenche pas le double défavorable). |
| Analyse de cohérence `CASE-COMP-01` ↔ spec du 01/12/2026 : `AC-5` renvoyait à la nomenclature de `SPEC-METEO-06`, qui désigne le spot pour les données marines, alors que la décision du 30/11/2026 impose la zone météo sans nommer de spot | Acceptée (v5) | `AC-5` et puce Portée précisés : nomenclature `SPEC-METEO-06` appliquée au niveau de la zone météo, sans sentier ni spot nommé. |

---

## SPEC-COMP-02 — Aucune sortie si trail et pêche sont défavorables

**Exigence :** REQ-028 (avec R-18, R-19, R-07, R-16 ; en appui : R-02, R-08, REQ-021, REQ-029, REQ-103, REQ-104 [conditionnel], REQ-109, contrainte 4, contrainte 6)
**Renvois :** score comparatif trail / pêche REQ-028 → `SPEC-COMP-01` ; équivalence et départage R-12 → `SPEC-COMP-03` ; verdict trail et coordination « à risque » vs « défavorable » REQ-029, R-19, R-02, R-08 → `SPEC-CALC-06` (`tdd/specs/calculs.md`) ; détection indisponibilité/péremption vigilances R-07, REQ-103, REQ-104 → `SPEC-METEO-06` (contrat de délégation d'effet vers `COMP`, `tdd/specs/sources-meteo.md`) ; statut et forçage sentiers R-02, R-08 → `SPEC-TRAIL-05` (`tdd/specs/trail.md`), `SPEC-ADMIN-02` (`tdd/specs/administration.md`) ; vigilance majeure côté pêche R-19 → `SPEC-PECHE-01`, `SPEC-PECHE-02` (`tdd/specs/peche.md`) ; authentification R-16 → `SPEC-AUTH-02` (`tdd/specs/comptes-profil.md`) ; fonctionnement connecté REQ-109 → `SPEC-ARCH-06` (`tdd/specs/architecture.md`)
**Statut :** revue IA faite
**Version :** v6 (01/12/2026)

### Règle

> Si les deux activités (trail et pêche) sont défavorables, l'application le dit et ne recommande aucune sortie.

Règle R-19 associée (vigilance officielle majeure) :

> En cas de vigilance officielle majeure sur le secteur, une alerte prioritaire s'affiche et aucune sortie n'est jugée favorable.

### Portée

- Couvre le cas où trail et pêche sont toutes deux défavorables (`REQ-028`) : l'application l'indique et ne recommande aucune sortie (`REQ-028`).
- Couvre l'articulation côté trail pour le cas double défavorable *(décisions validées les 26–30/11/2026 en coordination avec `SPEC-CALC-06`)* : tout verdict trail au moins « défavorable » (« défavorable » ou « à risque », y compris par fermeture de sentier ou vigilance officielle majeure `R-19`) compte pour déclencher `REQ-028` si l'activité pêche est également défavorable ; l'activité trail est considérée comme telle lorsque **tous** les sentiers du panel pilote proches du point de départ sont défavorables ou à risque. Ce caractère défavorable doit être établi sur des données disponibles : un verdict « défavorable » dû au seul plancher « verdict incomplet » ne compte pas (voir la puce sur l'indisponibilité partielle ci-dessous).
- Couvre la coordination pour un sentier du panel pilote fermé, désactivé par règle de sécurité (`R-02`) ou forcé « fermé » ou « ouvert » par l'administrateur (`R-08`, `REQ-021`) : conformément à `SPEC-CALC-06` (cas limite 8), la fermeture produit « à risque » et compte ainsi comme au moins défavorable au titre de `REQ-028` dans cette agrégation (un forçage « ouvert » maintenant l'évaluation des règles de sécurité selon `SPEC-TRAIL-05` cas limite 7 ; décisions validées les 26–30/11/2026).
- Couvre la priorité du cas double défavorable (`REQ-028`) sur le départage par équivalence (`R-12`, `SPEC-COMP-03`) lorsque les deux activités sont défavorables.
- Couvre, en cas de vigilance officielle majeure sur le secteur, l'affichage d'une alerte prioritaire et le fait qu'aucune sortie n'est jugée favorable (`R-19`) ; l'effet distinct « ne recommande aucune sortie » (`REQ-028`) se déclenche lorsque les deux activités sont au moins défavorables — y compris avec un trail « à risque » sous vigilance majeure `R-19` si la pêche est également défavorable — et ne se déclenche pas si la pêche reste non défavorable *(le libellé UI explicite sous `R-19` sans double défavorable évite tout terme « sortie favorable » ou « propice », voir « Ce qui n'est pas défini »)*.
- Couvre le maintien de l'affichage du score comparatif justifié à titre explicatif, y compris lorsqu'aucune sortie n'est recommandée (`REQ-028`) ou en cas de vigilance officielle majeure (`R-19`) *(décision retenue le 30/11/2026)*.
- Couvre l'effet métier sur le comparateur (délégation contractuelle de `SPEC-METEO-06` cas limite 5) lorsque la source des vigilances officielles (`R-19`) est indisponible ou périmée : l'indisponibilité est signalée explicitement sans jamais présenter l'absence de vigilance comme confirmée ni inventer de statut « sans vigilance » (`R-07`, `REQ-103`).
- Couvre l'indisponibilité ou la péremption **partielle** des sources externes *(décision d'équipe du 01/12/2026)* : une activité dont le caractère défavorable résulte **uniquement** de critères non évaluables — côté trail, le plancher « défavorable » avec mention « verdict incomplet » de `SPEC-CALC-06` (cas limite 9, `AC-7`), par exemple lorsque seule la source des vigilances `R-19` est indisponible — n'est pas comptée comme défavorable au titre de `REQ-028`. Le double défavorable n'est donc pas déclenché ; le score comparatif reste affiché avec le signalement de l'indisponibilité selon `SPEC-METEO-06` (`R-07`, `REQ-103`), sans que le critère manquant soit présenté comme favorable. Un critère défavorable ou à risque établi sur des données disponibles continue de compter, même si d'autres critères sont non évaluables.
- Couvre, **si** une information externe est affichée dans l'alerte `R-19` ou dans la justification associée, l'indication de sa date de mise à jour (`REQ-104`, avec extension d'équipe aux vigilances `R-19` et repli sans date inventée selon `SPEC-METEO-06`).
- Ne couvre pas le calcul détaillé du verdict à trois niveaux d'un itinéraire trail → `SPEC-CALC-06` (`tdd/specs/calculs.md`, `REQ-029`, `R-19`).
- Ne couvre pas l'identification des spots aux meilleures conditions ni l'effet de `R-19` sur la recommandation pêche dédiée → `SPEC-PECHE-01`, `SPEC-PECHE-02` (`tdd/specs/peche.md`, `REQ-024`).
- Ne couvre pas l'accès sans compte authentifié → `SPEC-AUTH-02` (`R-16`), l'écran général hors connexion → `SPEC-ARCH-06` (`REQ-109`), ni la détection/nomenclature d'indisponibilité des sources → `SPEC-METEO-06`.

### Scénarios nominaux

```gherkin
Scénario : Les deux activités sont défavorables
  Étant donné un utilisateur authentifié (R-16) ayant saisi un temps disponible et un point de départ à La Réunion
  Et que l'évaluation du jour même juge le trail défavorable (R-19)
  Et que l'évaluation du jour même juge la pêche défavorable
  Quand l'application affiche le résultat de « Que voulez-vous faire aujourd'hui ? »
  Alors elle indique que les deux activités sont défavorables
  Et elle ne recommande aucune sortie

Scénario : Vigilance officielle majeure
  Étant donné un utilisateur authentifié (R-16) ayant saisi un temps disponible et un point de départ à La Réunion
  Et une vigilance officielle majeure sur le secteur (R-19)
  Quand l'application affiche le résultat de « Que voulez-vous faire aujourd'hui ? »
  Alors une alerte prioritaire s'affiche (R-19)
  Et aucune sortie n'est jugée favorable (R-19)
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Une seule des deux activités est défavorable | Hors portée de cette spécification : `REQ-028` ne décrit que le cas où les deux sont défavorables ; le score comparatif de `SPEC-COMP-01` s'applique autrement |
| 2 | Vigilance officielle majeure sur le secteur (`R-19`) | Alerte prioritaire affichée et aucune sortie n'est jugée favorable (`R-19`) ; le message « aucune sortie recommandée » (`REQ-028`) s'y ajoute dès lors que les deux activités sont au moins défavorables (y compris un trail « à risque » sous `R-19` si la pêche est également défavorable) |
| 3 | Les deux activités sont défavorables et l'écart des scores est inférieur au seuil `R-12` | Le cas « aucune sortie recommandée » (`REQ-028`) prime : le départage `R-12` (`SPEC-COMP-03`) ne s'applique pas pour recommander une sortie |
| 4 | Source des vigilances officielles (`R-19`) indisponible ou périmée | Signalement explicite de l'indisponibilité selon `SPEC-METEO-06` (cas limite 5, avec date de la dernière donnée connue si elle existe et aucune date inventée sinon — `R-07`, `REQ-103`, extension `REQ-104`) ; l'absence de vigilance n'est jamais présentée comme confirmée et aucun statut « sans vigilance » n'est inventé ; le verdict trail « défavorable » qui en résulte (« verdict incomplet », `SPEC-CALC-06` cas limite 9) ne déclenche pas à lui seul le double défavorable (cas limite 8) |
| 5 | Sentier du panel pilote fermé, désactivé par règle de sécurité (`R-02`) ou forcé « fermé » ou « ouvert » par l'administrateur (`R-08`) | Coordonné avec `SPEC-CALC-06` (cas limite 8) et `SPEC-TRAIL-05` (y compris cas limite 7 pour un forçage « ouvert » maintenant l'évaluation des règles de sécurité) : la fermeture produit « à risque » et compte comme au moins défavorable au titre de `REQ-028` *(décision validée le 26/11/2026)* ; dans l'agrégation multi-sentiers, ce sentier reste compté parmi les sentiers proches évalués (pas d'exclusion des candidats) *(décision validée le 30/11/2026, voir « Ce qui n'est pas défini »)* |
| 6 | Vigilance officielle majeure (`R-19`) sans double cas défavorable (ex. trail « à risque » mais pêche non défavorable) | L'alerte prioritaire `R-19` s'affiche et aucune sortie n'est jugée favorable (`R-19`), sans déclencher « aucune sortie recommandée » (`REQ-028`) tant que la pêche n'est pas défavorable ; le score comparatif reste affiché à titre explicatif avec un libellé prudent, sans « activité la plus propice » (objectif 6) ni « sortie favorable » *(décision validée le 30/11/2026, voir « Ce qui n'est pas défini »)* |
| 7 | Utilisateur non authentifié (`R-16`) | Accès refusé : aucune évaluation ni alerte comparateur sans compte authentifié (`R-16` → `SPEC-AUTH-02` `AC-3`) |
| 8 | Indisponibilité partielle : une activité n'est défavorable qu'en raison de critères non évaluables (ex. trail « défavorable » avec « verdict incomplet » parce que seule la source des vigilances est indisponible), l'autre étant défavorable | Le double défavorable (`REQ-028`) n'est **pas** déclenché : pas de message « aucune sortie recommandée » ; le score comparatif reste affiché avec le signalement de l'indisponibilité selon `SPEC-METEO-06` (`R-07`, `REQ-103`), sans présenter le critère manquant comme favorable *(décision d'équipe du 01/12/2026)*. Si un autre critère défavorable ou à risque est établi sur des données disponibles, l'activité compte comme défavorable. |

### Ce qui n'est pas défini

- *24/11/2026* — Critères qui rendent l'activité pêche « défavorable » dans le comparateur (`REQ-028` utilise le terme sans grille pêche dédiée ; `R-19` porte sur le verdict d'itinéraire trail).
- *26/11/2026* — Distinction des statuts *(décision d'équipe validée le 26/11/2026, coordonnée avec `SPEC-CALC-06`)* : dans le comparateur, un verdict trail « à risque » (`R-19`, plus grave que « défavorable », y compris par fermeture de sentier ou vigilance officielle majeure) compte comme au moins défavorable pour déclencher le cas double défavorable de `REQ-028` lorsque la pêche est également défavorable.
- *30/11/2026* — Règle d'agrégation trail *(décision validée)* : l'activité trail est considérée défavorable ou à risque pour `REQ-028` lorsque **tous** les sentiers du panel pilote proches du point de départ sont défavorables ou à risque sous `R-19` (incluant tout sentier fermé, désactivé `R-02` ou forcé « fermé », ainsi que le maintien de l'évaluation sécurité pour un sentier forcé « ouvert » `R-08`, `REQ-021`, `SPEC-CALC-06` cas limite 8 et `SPEC-TRAIL-05` cas limite 7).
- *30/11/2026* — Maintien et formulation UI du score comparatif sous double verdict défavorable ou vigilance officielle majeure `R-19` *(décision validée)* : le score comparatif justifié reste affiché à titre explicatif ; lorsque `R-19` s'applique sans double verdict défavorable `REQ-028`, la formulation du résultat évite tout libellé ambigu (ex. pas de « activité la plus propice ») afin de respecter à la fois l'affichage du score justifié et l'interdiction qu'aucune sortie ne soit jugée favorable (`R-19`).
- *30/11/2026* — Effet sur le cas double défavorable d'une indisponibilité ou péremption des sources externes `R-07`, `REQ-103` *(décision validée, délégation `SPEC-METEO-06`)* : l'activité dont les sources requises sont indisponibles ou périmées bascule en état non évaluable sans déclencher le message « aucune des deux activités n'est recommandée » ni masquer l'absence de données exploitables. *(Précision du 01/12/2026, décision d'équipe)* : il en va de même d'une indisponibilité **partielle** — un caractère défavorable qui ne résulte que de critères non évaluables (plancher « verdict incomplet » de `SPEC-CALC-06`) ne compte pas pour le double défavorable (cas limite 8, `AC-7`).
- *25/11/2026* — Modalités d'application du verdict `R-19` (rattaché à un itinéraire par `REQ-029` → `SPEC-CALC-06`) à un sentier ou ensemble de sentiers du panel pilote évalués par le comparateur sans construction d'itinéraire (`REQ-028`, `R-19`).
- *25/11/2026* — Périmètre géographique du « secteur » (`R-19`) pour l'affichage de la vigilance officielle majeure depuis l'écran comparateur, en l'absence d'itinéraire construit (autour du point de départ saisi / zones des sentiers pilotes ou spots évalués) (voir aussi `SPEC-CALC-06`, domaine primaire `R-19`).

### Critères d'acceptation

- [ ] AC-1 — Si trail (verdict `R-19` « défavorable » ou « à risque », *décision validée le 26/11/2026 en coordination avec `SPEC-CALC-06`*) et pêche sont tous deux au moins défavorables, l'application l'indique (`CASE-COMP-02`).
- [ ] AC-2 — Dans ce cas, aucune sortie n'est recommandée, y compris si l'écart des scores est inférieur au seuil `R-12` (`CASE-COMP-02`).
- [ ] AC-3 — En cas de vigilance officielle majeure sur le secteur, une alerte prioritaire s'affiche et aucune sortie n'est jugée favorable (`R-19`) (`CASE-COMP-02`).
- [ ] AC-4 — Si la source des vigilances officielles est indisponible ou périmée, l'indisponibilité est signalée explicitement selon `SPEC-METEO-06` (cas limite 5) sans jamais présenter l'absence de vigilance comme confirmée ni inventer de statut « sans vigilance » (`R-07`, `REQ-103`, `R-19`) (`CASE-COMP-02`).
- [ ] AC-5 — *(Conditionnel à l'affichage d'informations externes dans l'alerte `R-19` ou la justification)* Toute information externe affichée indique sa date de mise à jour (`REQ-104`, avec extension d'équipe aux vigilances `R-19` et repli sans date inventée selon `SPEC-METEO-06`) (`CASE-COMP-02`).
- [ ] AC-6 — Un utilisateur non authentifié ne peut pas accéder au comparateur (`R-16` ; coordination `SPEC-AUTH-02` `AC-3`) (`CASE-COMP-02`).
- [ ] AC-7 — Une activité entièrement non évaluable (aucune source exploitable, indisponibilité ou péremption totale) ou dont le caractère défavorable résulte uniquement de critères non évaluables (indisponibilité ou péremption partielle, « verdict incomplet » côté trail) ne déclenche pas le double défavorable : aucun message « aucune sortie recommandée » n'est affiché et l'indisponibilité est signalée selon `SPEC-METEO-06` (`R-07`, `REQ-103`, cas limite 8) (`CASE-COMP-02`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Définir une grille « défavorable » pour la pêche | Refusée | Non écrite dans le CDC pour le comparateur ; listée en « Ce qui n'est pas défini » |
| Assimiler `à risque` (`R-19`) à `défavorable` (`REQ-028`) | Refusée (qualifiée hypothèse v2) | `R-19` distingue trois verdicts (`favorable`, `défavorable`, `à risque`) ; `REQ-028` ne vise que « défavorables » (distinction maintenue comme hypothèse d'équipe à valider à la recette) |
| Déclencher directement « aucune sortie recommandée » (`REQ-028`) sur vigilance majeure (`R-19`) | Refusée | `R-19` impose l'alerte prioritaire et qu'« aucune sortie n'est jugée favorable » (conservé), distinct de « ne recommande aucune sortie » (`REQ-028`) qui requiert le double défavorable |
| Maintenir l'affichage du score quand aucune sortie n'est recommandée | Requalifiée (v2, 26/11/2026) | Hypothèse d'équipe à valider à la recette (avec point ouvert sémantique sous `R-19`) |
| Audit CDC v1.3 (`ANOM-COMP-01`, `03`, `07`, `09`, `V-COMP-02`, `V-COMP-03`) | Acceptée (v2, 26/11/2026) | Ajout `R-07`/`REQ-103` sur les vigilances (`SPEC-METEO-06` cas limite 5), `REQ-104` conditionnel, qualification des hypothèses et reformulation en points ouverts, ajout `R-02`/`R-08`, point sémantique `R-19` vs « propice », `R-16` et renvois `SPEC-xxx-nn` |
| Itération 2 CDC v1.3 (`ANOM-COMP-V2-05`) | Acceptée (v3, 26/11/2026) | Ajout `contrainte 4` en appui d'exigence et extension de la coordination `R-08` au forçage « ouvert » (`SPEC-TRAIL-05` cas limite 7) |
| Décision d'équipe du 26/11/2026 (coordination `SPEC-CALC-06`) : un verdict trail « à risque » (`R-19`, y compris par fermeture de sentier ou vigilance officielle majeure) compte comme au moins défavorable pour déclencher `REQ-028` si la pêche est également défavorable | Acceptée (v4) | Cohérence sécurité avec l'échelle `favorable < défavorable < à risque` de `SPEC-CALC-06` ; l'agrégation multi-sentiers et la formulation UI sous `R-19` restent à confirmer à la recette. |
| Décision d'équipe du 30/11/2026 : agrégation trail par tous les sentiers proches (incluant fermés/désactivés à risque), maintien explicatif du score avec libellé prudent sous `R-19`, et non-évaluabilité sans faux double défavorable en cas d'indisponibilité totale | Acceptée (v5) | Clôture des points ouverts `R-02`/`R-08`, `R-07` et sémantique `R-19` ; définition pêche de « défavorable » et périmètre géographique comparateur `R-19` restent à préciser en recette / `ADR-008`. |
| Analyse de cohérence du 01/12/2026 : le plancher « défavorable / verdict incomplet » de `SPEC-CALC-06` (cas limite 9, `AC-7`) déclenchait le double défavorable sur une simple indisponibilité partielle (vigilance seule), en contradiction avec la non-évaluabilité retenue le 30/11 ; cas limites 5 et 6 encore « à confirmer à la recette » alors que les décisions étaient validées | Acceptée (v6) | Décision d'équipe du 01/12/2026 : l'indisponibilité partielle ne déclenche pas le double défavorable (ajout puce Portée, cas limite 8, `AC-7`) ; cas limites 5 et 6 alignés sur les décisions du 30/11/2026. |
| Analyse de cohérence `CASE-COMP-02` ↔ spec du 01/12/2026 : la non-évaluabilité totale sans double défavorable n'était portée que par « Ce qui n'est pas défini » (30/11), sans critère d'acceptation | Acceptée (v6) | `AC-7` étendu à l'activité entièrement non évaluable (indisponibilité totale). |

---

## SPEC-COMP-03 — Équivalence des scores et sports favoris

**Exigence :** REQ-028 (avec R-12, R-16, R-18 ; en appui : REQ-017, REQ-115, R-19, REQ-109, contrainte 6)
**Renvois :** score comparatif trail / pêche REQ-028 → `SPEC-COMP-01` ; double défavorable et vigilance majeure REQ-028, R-19 → `SPEC-COMP-02` ; saisie et modification du classement des sports favoris REQ-017 → `SPEC-AUTH-07`, authentification R-16 → `SPEC-AUTH-02` (`tdd/specs/comptes-profil.md`) ; paramétrage du seuil d'équivalence R-12, REQ-115 → `SPEC-ARCH-05`, fonctionnement connecté REQ-109 → `SPEC-ARCH-06` (`tdd/specs/architecture.md`)
**Statut :** revue IA faite
**Version :** v3 (30/11/2026)

### Règle

> En cas d'équivalence, la règle R-12 s'applique : quand l'écart entre les scores du trail et de la pêche est inférieur à un seuil paramétrable, seul l'ordre des sports favoris du profil les départage.

### Portée

- Couvre le cas d'équivalence entre les scores trail et pêche (`REQ-028`).
- Couvre le départage uniquement par l'ordre des sports favoris du profil lorsque l'écart est inférieur au seuil paramétrable (`R-12`), en désignant le type d'activité retenu selon cet ordre.
- Couvre l'articulation avec `R-19` en cas d'équivalence départagée par `R-12` sous vigilance officielle majeure sur le secteur : l'alerte prioritaire `R-19` s'affiche et aucune sortie n'est jugée favorable (`SPEC-COMP-02`).
- Ne couvre pas le cas où les deux activités sont défavorables, qui prime et empêche toute recommandation de sortie → `SPEC-COMP-02` (`REQ-028`).
- Ne couvre pas la saisie ni la modification du classement des sports favoris → `SPEC-AUTH-07` (`REQ-017`, `tdd/specs/comptes-profil.md`).
- Ne couvre pas le mécanisme technique de paramétrage du seuil → `SPEC-ARCH-05` (`REQ-115`, `tdd/specs/architecture.md`).
- Ne couvre pas l'accès sans compte authentifié → `SPEC-AUTH-02` (`R-16`), ni l'écran général hors connexion → `SPEC-ARCH-06` (`REQ-109`, `contrainte 6`).

### Scénarios nominaux

```gherkin
Scénario : Équivalence départagée par les sports favoris
  Étant donné un utilisateur authentifié (R-16) ayant un classement des sports favoris renseigné
  Et que les deux activités ne sont pas toutes deux défavorables (REQ-028)
  Et que l'écart entre les scores trail et pêche est inférieur au seuil paramétrable
  Quand l'application produit le score comparatif de « Que voulez-vous faire aujourd'hui ? »
  Alors le départage s'effectue uniquement selon l'ordre des sports favoris du profil (R-12)
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Écart entre scores supérieur ou égal au seuil paramétrable | `R-12` ne s'applique pas : pas de départage par les sports favoris au titre de l'équivalence (`R-12`) |
| 2 | Écart inférieur au seuil paramétrable alors que trail et pêche sont toutes deux défavorables | `R-12` ne s'applique pas pour recommander une sortie : le cas double défavorable (`REQ-028` → `SPEC-COMP-02`) prime |
| 3 | Écart inférieur au seuil paramétrable sous vigilance officielle majeure sur le secteur (`R-19`), sans double défavorable | Même après départage selon l'ordre des sports favoris (`R-12`), l'alerte prioritaire `R-19` s'affiche et aucune sortie n'est jugée favorable (`SPEC-COMP-02`) ; la présentation UI suit le libellé prudent sans mention de « sortie favorable » *(décision retenue le 30/11/2026)* |
| 4 | Utilisateur non authentifié (`R-16`) | Accès refusé : aucune comparaison ni départage `R-12` sans compte authentifié (`R-16` → `SPEC-AUTH-02` `AC-3`) |

### Ce qui n'est pas défini

- *24/11/2026* — Valeur du seuil d'équivalence (`R-12` et `REQ-115` : paramétrable, non chiffré dans le CDC ; externalisé via `SPEC-ARCH-05`).
- *30/11/2026* — Repli défensif en cas d'absence anormale du classement des sports favoris dans le profil (`SPEC-AUTH-07` cas limite 2, `REQ-017`) : décision retenue le 30/11/2026 = si la donnée de profil est corrompue ou manquante, le départage `R-12` ne s'applique pas et l'utilisateur est invité à re-renseigner son classement (aucune préférence inventée).
- *30/11/2026* — Présentation UI et formulation du résultat départagé par `R-12` lorsqu'une vigilance officielle majeure (`R-19`) est active sur le secteur (`SPEC-COMP-02`) : décision retenue le 30/11/2026 = affichage de l'alerte prioritaire `R-19` et libellé indicatif évitant toute mention de « sortie favorable » ou « activité propice », en cohérence avec `SPEC-COMP-02`.

### Critères d'acceptation

- [ ] AC-1 — Si l'écart des scores est inférieur au seuil paramétrable (hors double défavorable), le départage utilise uniquement l'ordre des sports favoris (`CASE-COMP-03`).
- [ ] AC-2 — Si l'écart n'est pas inférieur au seuil, le départage par sports favoris au titre de `R-12` n'est pas appliqué (`CASE-COMP-03`).
- [ ] AC-3 — En cas d'équivalence départagée par `R-12` alors qu'une vigilance officielle majeure (`R-19`) est active sur le secteur, l'alerte prioritaire `R-19` s'affiche et aucune sortie n'est jugée favorable (`SPEC-COMP-02`) (`CASE-COMP-03`).
- [ ] AC-4 — Un utilisateur non authentifié ne peut pas accéder au comparateur ni déclencher le départage `R-12` (`R-16` ; coordination `SPEC-AUTH-02` `AC-3`) (`CASE-COMP-03`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Fixer une valeur numérique de seuil | Refusée | CDC : seuil paramétrable, sans valeur |
| Étendre le départage à d'autres éléments du profil | Refusée | `R-12` : seul l'ordre des sports favoris |
| Audit CDC v1.3 (`ANOM-COMP-08`, `ANOM-COMP-09`, `V-COMP-03`) | Acceptée (v2, 26/11/2026) | Traçabilité `REQ-017`, `REQ-115`, `R-16`, `R-18`, `R-19` ; articulation `R-19` sous équivalence ; coordination `SPEC-AUTH-07` cas limite 2 ; `AC-3`/`AC-4` et renvois `SPEC-xxx-nn` |
| Décision d'équipe du 30/11/2026 : repli défensif sans préférence inventée si profil corrompu et libellé prudent sous `R-19` aligné sur `SPEC-COMP-02` (`cas limite 3`) | Acceptée (v3) | Respect de `R-12` et `R-19` sans contredire « aucune sortie n'est jugée favorable ». |
