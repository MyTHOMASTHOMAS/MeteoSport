# CASE-PECHE-01 — Recommandation de spots jour même : créneau sur place, distance, alertes, vigilances et dates de mise à jour (REQ-025, R-18, R-19, REQ-104)

**Spécification :** `SPEC-PECHE-01`
**Critère d'acceptation :** `AC-1`, `AC-2`, `AC-3`, `AC-4`, `AC-5`, `AC-6`, `AC-7`, `AC-8` (+ couverture opérationnelle `SPEC-PECHE-02` `AC-9` via `401`)
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-002`, `ADR-003`, `ADR-004`, `ADR-005`, `ADR-008`, `ADR-011`

## Ce que ce cas protège

Afin que l'utilisateur authentifié obtienne une recommandation de pêche fiable sur `POST /api/peche/recommandation`, ce cas vérifie bout en bout : (1) l'accès refusé aux anonymes (`R-16`), (2) l'évaluation bornée au jour même (`R-18`) sur le créneau passé sur place sans soustraction du trajet (`REQ-025`, Option A : calage par défaut à l'heure courante ou heure ultérieure du jour même), (3) la prise en compte de la distance depuis le point de départ sur les seuls spots du référentiel interne à La Réunion sans filtre dur d'exclusion (`REQ-032`, Contrainte 4), (4) l'affichage des alertes en cours et de l'invitation réglementaire du littoral (`REQ-026`, `REQ-027`, `R-11`, Contrainte 10), (5) l'affichage de l'alerte prioritaire `R-19` en zone de vigilance majeure, (6) la mention des dates de mise à jour (`REQ-104`) et le repli `SPEC-METEO-06` sans date inventée (`R-07`, `REQ-103`), et (7) la gestion d'un référentiel vide sans spot inventé.

## Cas

```gherkin
Étant donné l'application Express démarrée sur "db-test" avec Horloge.maintenant() fixée au 2026-06-15T09:00:00+04:00 (TZ=UTC) et des sources simulées
Et un référentiel interne contenant trois spots à La Réunion (SP1 "Boucan", SP2 "Saint-Leu", SP3 "Manapany") et un spot hors La Réunion (SP_HORS)
Et une alerte en cours "Risque requin / Réserve naturelle marine" rattachée à SP1, une vigilance officielle majeure "orange" sur la zone de SP2 (rattachement position précise) et aucune alerte sur SP3
Quand un utilisateur non authentifié appelle POST /api/peche/recommandation (cas limite 7, AC-8 et SPEC-PECHE-02 AC-9)
Alors il reçoit HTTP 401 avec "{ message }" et "Clear-Site-Data: \"cache\""
Quand un utilisateur authentifié saisit un point de départ à Saint-Paul et une durée sur place de 2 h (sans heure de début, puis avec début 15:00 et trajet estimé 35 min)
Alors la recommandation porte uniquement sur le jour même 2026-06-15 (AC-1)
Et le créneau évalué est [09:00 ; 11:00[ par défaut puis [15:00 ; 17:00[ sur place sans amputer le trajet (AC-2)
Et seuls SP1, SP2, SP3 entrent dans la recommandation (SP_HORS exclu, cas limite 2) avec leur distance depuis Saint-Paul prise en compte sans filtre dur (AC-3)
Et SP1 affiche son alerte avec invitation à vérifier la réglementation locale sur place, tandis que SP3 n'affiche aucune alerte admin (AC-4, cas limite 4)
Et SP2 affiche l'alerte prioritaire de vigilance majeure R-19 (AC-6, cas limite 5)
Et chaque donnée externe affichée (météo, marines, vigilances) porte sa date de mise à jour ou suit le repli SPEC-METEO-06 si indisponible/périmée sans date inventée ni confirmation d'absence de vigilance (AC-5, cas limite 6)
Quand la base des spots à La Réunion est vidée et l'appel relancé (cas limite 3, AC-7)
Alors la liste retournée est vide avec un message explicite et zéro spot inventé
```

## Données

*Pondération chiffrée de la distance injectée explicitement pour le test (`REQ-025`, en attente de validation définitive à la recette).*

| Élément | Valeur |
|---|---|
| Horloge (`Horloge.maintenant()`, `TZ=UTC`) | `2026-06-15T09:00:00+04:00` (`Indian/Reunion`) |
| Point de départ utilisateur (`Saint-Paul`) | `(-21.0097, 55.2706)` |
| Créneau test A / Créneau test B | A : `dureeMinutes = 120`, `heureDebut = null` → `[09:00 ; 11:00[` ; B : `dureeMinutes = 120`, `heureDebut = "15:00"` (trajet `35 min` non déduit) → `[15:00 ; 17:00[` |
| Spots `db-test` | `SP1` (`Boucan`, `~6 km`, alerte littoral active `Réserve / Requin`), `SP2` (`Saint-Leu`, `~22 km`, zone météo `OUEST-COTIER` en vigilance `orange`), `SP3` (`Manapany`, `~65 km` au-delà d'un éventuel seuil de confort mais retenu sans filtre dur, `0` alerte), `SP_HORS` (Maurice, hors emprise La Réunion) |
| État sources `SourceSimulee` | Nominal : météo MAJ `2026-06-15T08:00+04:00`, marines MAJ `2026-06-15T07:30+04:00`, vigilances MAJ `2026-06-15T08:30+04:00` ; Dégradé (`cas limite 6`) : météo zone `OUEST-COTIER` périmée (dernière MAJ `2026-06-14T20:00+04:00`) et source marine `SP3` jamais reçue (`dateMiseAJour = null`) + vigilance indisponible |

## Résultat attendu, calculé à la main

| Critère (`AC`) | Attendu exact |
|---|---|
| `AC-8` (+ `SPEC-PECHE-02` `AC-9`, anonyme `R-16`) | `HTTP 401`, en-tête `Clear-Site-Data: "cache"`, zéro recommandation |
| `AC-1`, `AC-2` (Créneau jour même) | Date évaluée = `2026-06-15` ; fenêtres = `[09:00 ; 11:00[` (A) et `[15:00 ; 17:00[` (B), durée sur place `120 min` intacte |
| `AC-3` (Distance & La Réunion) | `SP1`, `SP2`, `SP3` tous présents (même `SP3` à `~65 km` sans filtre dur) avec distance calculée et influant le score ; `SP_HORS` absent (`0` occurrence) |
| `AC-4` (Alertes & littoral) | `SP1` porte l'alerte active + champ/mention d'invitation à vérifier la réglementation locale sur place ; `SP3` porte `alertes = []` |
| `AC-6` (Vigilance majeure `R-19`) | `SP2` porte l'alerte prioritaire `R-19` (`orange`) dans sa restitution |
| `AC-5` (Dates MAJ & repli) | Nominal : dates exactes sur météo, marines, vigilances ; Dégradé : dernière date connue (`2026-06-14T20:00+04:00`) affichée sur donnée périmée, `null` (jamais de date inventée) sur donnée marine sans historique, et aucun statut « sans vigilance » si vigilance indisponible |
| `AC-7` (Référentiel vide) | `spots = []` et message explicite non vide (`HTTP 200`), zéro spot fictif |

## Ce que ce cas ne vérifie pas

- Le détail des critères météo/marins/clarté et les règles de classement et de non-favorabilité → `CASE-PECHE-02` ;
- La page de prévisions à 3 jours d'un spot (`GET /api/spots/:id`) → `CASE-PECHE-03` ;
- La création/retrait des alertes par l'administrateur et la garantie transverse multi-domaines → `CASE-ADMIN-03` / `CASE-ADMIN-04` ;
- La détection catalogue / fraîcheur météo pure → `SPEC-METEO-01` / `SPEC-METEO-06` ; l'import référentiel → `SPEC-REF-*` ; le hors-connexion → `CASE-ARCH-21`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_PECHE_01_recommandation_creneau_distance_alertes_dates_et_acces`
**Fichier :** `server/tests/tests-integration/peche/case-peche-01.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie l'authentification (`401` anonyme, `AC-8` et couverture `SPEC-PECHE-02` `AC-9`) et la sélection exclusive des spots à La Réunion (`AC-3`, `cas limite 2` et `AC-7` référentiel vide `cas limite 3`).
- [ ] Le test vérifie le calage du créneau sur le jour même et la durée sur place sans déduction du trajet (`AC-1`, `AC-2`).
- [ ] Le test vérifie l'affichage des alertes en cours et l'invitation réglementaire du littoral (`AC-4`), l'alerte prioritaire `R-19` (`AC-6`) et les dates de MAJ / repli `SPEC-METEO-06` (`AC-5`).
- [ ] Le nom du test contient `CASE_PECHE_01`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

