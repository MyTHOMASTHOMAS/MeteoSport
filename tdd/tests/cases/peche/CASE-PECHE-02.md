# CASE-PECHE-02 — Évaluation déterministe des critères de pêche, clarté R-10, retrait/indisponibilité et vigilance R-19 (REQ-024, R-07)

**Spécification :** `SPEC-PECHE-02`
**Critère d'acceptation :** `AC-1`, `AC-2`, `AC-3`, `AC-4`, `AC-5`, `AC-6`, `AC-7`, `AC-8`, `AC-10` (`AC-9` → `CASE-PECHE-01`)
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-003`, `ADR-005`, `ADR-008`, `ADR-011`

## Ce que ce cas protège

Afin que l'identification des meilleurs spots par les moteurs purs `server/src/domain/peche/` (`water-clarity`, `tide-trend`, `spot-scoring`) reste déterministe, transparente et prudente (`ADR-008`, `REQ-024`), ce cas vérifie : (1) l'évaluation multi-critères `REQ-024` (`vent`, `houle`, `marée`, `solunaire`, `pluie`, `clarté estimée`) avec la distance en entrée (`REQ-025`) et l'explication des critères, sans aucune distinction de technique (`AC-1`, `AC-2`), (2) la distinction entre critère retiré faute de source gratuite (`AC-3`, et zéro recommandation qualifiée si tous manquent, `cas limite 6`) et critère momentanément indisponible/périmé exclu provisoirement avec signalement (`AC-7`, `R-07`, `REQ-103`), (3) la clarté estimée sur le `secteur de pluie` (`AC-5`, `R-10`) ou « indisponible » sans estimation si pluie/secteur absent (`AC-4`), (4) les dates de mise à jour (`AC-6`, `REQ-104`), (5) le maintien au classement avec alerte prioritaire et statut non favorable sous vigilance majeure `R-19` (`AC-8`), (6) l'interdiction d'inventer « sans vigilance » si la source des vigilances est indisponible/périmée (`AC-10`), et (7) l'information de non-favorabilité si tous les spots sont défavorables (`cas limite 7`). *(La garde HTTP `401` `AC-9` `R-16` s'applique sur la route partagée `/api/peche/recommandation` vérifiée par `CASE-PECHE-01` et le registre des routes.)*

## Cas

```gherkin
Étant donné des paramètres et un barème de pêche injectés explicitement aux moteurs purs (TZ=UTC, horodatage courant 2026-06-15T09:00:00+04:00)
Et trois spots à La Réunion : S_BON (secteur de pluie PL_NORD, cumul 2 mm), S_INCOMPLET (sans secteur de pluie valide), S_VIGILANCE (en zone météo vigilance orange)
Quand le moteur évalue le jeu nominal avec sources complètes
Alors S_BON est classé premier selon les critères REQ-024 (vent, houle, marée estimée, solunaire local, pluie, clarté qualifiée d'estimation R-10) et la distance en entrée (REQ-025), avec critères explicatifs et dates de MAJ (AC-1, AC-5, AC-6)
Et aucune segmentation ou champ de technique de pêche n'existe dans la sortie ni dans le barème (AC-2)
Et S_INCOMPLET affiche clarté = "indisponible" sans valeur inventée ni injectée au score (AC-4, idem si cumul pluie manquant)
Et S_VIGILANCE reste dans le classement avec statut non favorable (favorable = false) et alerte prioritaire R-19 (AC-8)
Quand le critère "houle" est déclaré sans source gratuite dans le catalogue (cas limite 1, AC-3)
Alors il est retiré du calcul et ce retrait permanent est signalé ; et si tous les critères REQ-024 sont sans source, aucune recommandation qualifiée n'est produite (cas limite 6)
Quand la météo de S_BON ou la source de vigilance de S_VIGILANCE devient momentanément indisponible ou périmée (cas limites 4 et 5 bis, AC-7, AC-10)
Alors aucune valeur de remplacement n'est inventée : le critère affecté est provisoirement écarté et nommé (SPEC-METEO-06), la dernière date connue ou null est conservée (AC-6), et aucun statut "sans vigilance" n'est confirmé (AC-10)
Et quand tous les spots présentent des critères défavorables (cas limite 7), un classement informatif nomme les critères défavorables en indiquant qu'aucun spot n'est favorable
```

## Données

*Barème et fenêtre `R-10` injectés explicitement pour le test (en attente de validation client dans `tdd/docs/regles-calcul.md`) :*

| Élément | Valeur injectée |
|---|---|
| Barème pêche `REQ-024` (poids / seuils favorables) | Vent (`<= 25 km/h` → favorable, `>= 40 km/h` → défavorable), Houle (`<= 1,5 m`), Marée (tendance favorable selon barème), Solunaire (coefficient local `>= 50`), Pluie (`<= 0,5 mm/h`), Clarté (`cumul 48 h <= 10 mm` → « claire estimée » ; `> 30 mm` → défavorable) |
| Distance en entrée (`REQ-025`, hors critères `REQ-024`) | Pénalité linéaire injectée sans exclusion automatique ; distances fixtures : `S_BON = 5 km`, `S_INCOMPLET = 4 km`, `S_VIGILANCE` selon jeu |
| Spots & secteurs (`SPEC-REF-02`, `SPEC-REF-06`) | `S_BON` (`secteurPluie = "PL_NORD"`, cumul `2 mm`, vent `12 km/h`, houle `0,8 m`, pluie `0`) ; `S_INCOMPLET` (`secteurPluie = null`, vent `15 km/h`, houle `0,9 m`) ; `S_VIGILANCE` (`secteurPluie = "PL_OUEST"`, cumul `2 mm`, zone météo en vigilance `orange`) |
| Dates externes (`SourceSimulee`) | Fraîches (`2026-06-15T08:30+04:00`), puis scénario dégradé : `S_BON` vent périmé (`2026-06-14T18:00+04:00`), vigilance `S_VIGILANCE` absente (`date = null`) |

## Résultat attendu, calculé à la main

| Scénario / `AC` | Résultat exact attendu |
|---|---|
| Nominal (`AC-1`, `AC-2`, `AC-5`, `AC-6`, `AC-8`) | `S_BON` (`favorable = true`, critères expliqués + clarté marquée `estimation`, `0` champ technique, dates exactes) devant `S_INCOMPLET` (`clarté = "indisponible"`, `AC-4`) ; `S_VIGILANCE` conservé dans le classement avec `favorable = false` et alerte prioritaire `R-19` (`AC-8`) |
| Sans source gratuite (`AC-3`, `cas limite 1` & `6`) | `houle` absente du calcul et présente dans `criteresRetiresSansSource` ; si les `6` critères `REQ-024` sont sans source → `recommandationQualifiee = false`, classement vide + message explicite |
| Donnée indisponible/périmée (`AC-7`, `cas limite 4`) | Critère vent sur `S_BON` provisoirement écarté (nommé sur `S_BON`, dernière date `2026-06-14T18:00+04:00` sans valeur inventée), reste du classement calculé |
| Vigilance indisponible (`AC-10`, `cas limite 5 bis`) | Signalement explicite `SPEC-METEO-06` cas limite 5 sur la zone de `S_VIGILANCE`, champ `vigilanceConfirmeeAbsente` interdit (`false`), `dateMiseAJour = null` |
| Tous défavorables (`cas limite 7`) | Classement retourné à titre informatif avec `aucunSpotFavorable = true` et liste des critères défavorables par spot |

## Ce que ce cas ne vérifie pas

- Le refus HTTP `401` sur l'API pêche pour un utilisateur non authentifié (`AC-9` `R-16`) → `CASE-PECHE-01` (`POST /api/peche/recommandation`) et registre unique des routes (`ADR-011` pt 18) ;
- La saisie du créneau et l'intégration PostGIS / alertes admin → `CASE-PECHE-01` ;
- L'affichage des prévisions 3 jours d'un spot → `CASE-PECHE-03`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_PECHE_02_evaluation_criteres_clarte_retrait_sources_et_vigilance`
**Fichier :** `server/tests/tests-unitaires/peche/case-peche-02.test.ts`

## Revue du test automatisé

- [ ] Le test appelle directement les moteurs purs de `server/src/domain/peche/` (`Object.freeze` sur les entrées, zéro I/O).
- [ ] Le test distingue nettement le retrait permanent « sans source gratuite » (`AC-3`, `cas limite 6`) de l'exclusion provisoire d'une source momentanément indisponible/périmée (`AC-7`, `cas limite 4`).
- [ ] Le test vérifie `R-10` (`AC-4`, `AC-5`), `R-19` (`AC-8`, `AC-10`), l'absence de technique de pêche (`AC-2`) et le cas tous défavorables (`cas limite 7`).
- [ ] Le nom du test contient `CASE_PECHE_02`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

