# CASE-PECHE-03 — Fiche spot : prévisions 3 jours, données marines, alertes littoral, vigilance R-19 et garde d'accès (REQ-031, REQ-104, R-19)

**Spécification :** `SPEC-PECHE-03`
**Critère d'acceptation :** `AC-1`, `AC-2`, `AC-3`, `AC-4`, `AC-5`, `AC-6`, `AC-7`, `AC-8`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-002`, `ADR-004`, `ADR-005`, `ADR-011`

## Ce que ce cas protège

Afin que la consultation détaillée d'un spot (`GET /api/spots/:id`) fournisse une information fiable, datée et sûre sur trois jours sans confondre consultation et recommandation multi-jours (`R-18`), ce cas vérifie : (1) l'accès refusé aux anonymes (`AC-7`, `R-16`), (2) l'affichage des prévisions du jour même au surlendemain (`J` à `J+2`), heure par heure et par jour (`AC-1`), rattachées par `position précise` (`SPEC-METEO-02`, `SPEC-REF-06`), sans les heures passées du jour même (`cas limite 3`), (3) l'absence totale d'historique météo exposé (`AC-2`, `CDC §6`), (4) les alertes en cours et l'invitation réglementaire du littoral (`AC-3`, `REQ-026`, `REQ-027`, `R-11`), (5) la date de mise à jour sur prévisions météo, données marines (sous réserve de source gratuite) et vigilances (`AC-4`, `REQ-104`) ainsi que le repli `SPEC-METEO-06` sans date inventée (`cas limite 5`), (6) l'alerte prioritaire `R-19` et la mention de non-favorabilité en zone de vigilance majeure (`AC-5`, `cas limite 4`), (7) l'interdiction d'inventer « sans vigilance » si la source des vigilances est indisponible/périmée (`AC-8`, `cas limite 5`), et (8) le rejet explicite d'un spot absent ou hors de La Réunion (`AC-6`, `cas limite 6`).

## Cas

```gherkin
Étant donné l'application Express démarrée sur "db-test" avec Horloge.maintenant() = 2026-06-15T10:00:00+04:00 (TZ=UTC)
Et un spot SP1 ("Boucan") à La Réunion rattaché à la zone météo OUEST-COTIER via sa position précise
Et des alertes en cours sur SP1 (dont une alerte "Réserve naturelle marine"), un spot SP_HORS hors La Réunion et un identifiant inconnu "spot-inexistant"
Quand un visiteur non authentifié appelle GET /api/spots/SP1 (AC-7, cas limite 7)
Alors il reçoit HTTP 401 avec "{ message }" et "Clear-Site-Data: \"cache\""
Quand un utilisateur authentifié consulte GET /api/spots/spot-inexistant ou GET /api/spots/SP_HORS (AC-6, cas limite 6)
Alors l'API retourne HTTP 404 avec un message explicite sans inventer de page ni de prévision
Quand un utilisateur authentifié consulte GET /api/spots/SP1 (scénario nominal)
Alors la réponse contient les prévisions pour 2026-06-15, 2026-06-16 et 2026-06-17 heure par heure et par jour (AC-1)
Et les créneaux antérieurs à 10:00 le 2026-06-15 (ex. 08:00, 09:00) sont omis (cas limite 3)
Et aucun historique météo des jours passés n'est exposé dans la réponse (AC-2)
Et les alertes en cours de SP1 s'affichent avec l'invitation à vérifier la réglementation locale sur place (AC-3)
Et la consultation de SP3 (Manapany, aucune alerte) renvoie alertes = [] (cas limite 2)
Et chaque prévision météo, donnée marine (si source gratuite active) et vigilance porte sa date de mise à jour exacte (AC-4)
Quand la zone de SP1 passe en vigilance officielle majeure "rouge" (AC-5, cas limite 4)
Alors l'alerte prioritaire R-19 est affichée et le spot porte explicitement qu'aucune sortie n'est favorable
Quand la source marine est marquée sans source gratuite (cas limite 3), ou que les prévisions ou vigilances deviennent indisponibles/périmées (AC-4, AC-8, cas limite 5)
Alors la donnée marine est indiquée indisponible avec le motif sans source, la dernière date connue ou null (jamais inventée) est renvoyée, et aucun statut "sans vigilance" n'est présenté comme confirmé
```

## Données

| Élément | Valeur |
|---|---|
| Horloge (`Horloge.maintenant()`, `TZ=UTC`) | `2026-06-15T10:00:00+04:00` (`Indian/Reunion`) |
| Spots `db-test` | `SP1` (`Boucan`, zone météo `OUEST-COTIER`, `position précise`), `SP3` (`Manapany`, `0` alerte, `cas limite 2`), `SP_HORS` (hors La Réunion) |
| Alertes actives sur `SP1` | Alerte littorale `Réserve naturelle marine` (`REQ-027`) ; sous-cas `cas limite 2` : spot `SP3` (`Manapany`, `0` alerte) consulté pour vérifier `alertes = []` |
| Prévisions 3 jours en cache (`SPEC-METEO-03`) | `2026-06-15` (heures `00:00`..`23:00`), `2026-06-16` (`00:00`..`23:00`), `2026-06-17` (`00:00`..`23:00`), MAJ `2026-06-15T09:00+04:00`, plus relevés passés `2026-06-13` / `2026-06-14` présents en historique interne uniquement |
| États alternés testés | 1) Nominal avec vigilance verte ; 2) Vigilance `rouge` sur `OUEST-COTIER` ; 3) Source marine retirée (sans source gratuite) ; 4) Prévision périmée (`Horloge` avancée) + vigilance indisponible (`date = null`) |

## Résultat attendu, calculé à la main

| Critère (`AC`) | Valeur exacte attendue sur `GET /api/spots/:id` |
|---|---|
| `AC-7` (Anonyme `R-16`) | `HTTP 401`, `Clear-Site-Data: "cache"` |
| `AC-6` (`SP_HORS` / inexistant) | `HTTP 404`, corps `{ message }` explicite, `0` donnée de prévision |
| `AC-1` (Horizon 3 jours + heures passées) | Jours exacts : `["2026-06-15", "2026-06-16", "2026-06-17"]` ; créneaux `2026-06-15` commençant à `>= 10:00` (`08:00` et `09:00` absents) |
| `AC-2` (Zéro historique) | Aucune date `< 2026-06-15` ni propriété d'historique cumulé exposée dans le JSON retourné |
| `AC-3` (Alertes & littoral) | Alerte active présente sur `SP1` + invitation réglementaire du littoral ; `alertes = []` sur `SP3` (`cas limite 2`) |
| `AC-4` (Dates MAJ & repli) | Dates exactes sur météo, marines (ou motif indisponible sans source gratuite si retirée) et vigilances ; sur péremption/absence → dernière date connue ou `null`, jamais de date inventée |
| `AC-5` (Vigilance majeure `R-19`) | Alerte prioritaire `R-19` (`rouge`) présente et `sortieFavorableAutorisee = false` / mention explicite non favorable |
| `AC-8` (Vigilance indisponible/périmée) | Signalement explicite `SPEC-METEO-06` cas limite 5, jamais de statut « sans vigilance » confirmé |

## Ce que ce cas ne vérifie pas

- La recommandation de spots à partir d'un créneau et d'un point de départ → `CASE-PECHE-01` ;
- L'algorithme complet d'évaluation `REQ-024` et la clarté `R-10` → `CASE-PECHE-02` ;
- La consultation des prévisions d'une zone météo hors fiche spot → `CASE-METEO-11` à `CASE-METEO-15`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_PECHE_03_consultation_spot_previsions_3_jours_alertes_vigilance_et_acces`
**Fichier :** `server/tests/tests-integration/peche/case-peche-03.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie l'horizon exact des 3 jours (`J` à `J+2`), le retrait des heures passées du jour même (`cas limite 3`) et l'absence d'historique météo (`AC-1`, `AC-2`).
- [ ] Le test vérifie les alertes/littoral (`AC-3`, y compris `SP3` sans alerte), les dates de MAJ / repli sans source marine ou donnée périmée (`AC-4`), la vigilance majeure `R-19` (`AC-5`) et son indisponibilité (`AC-8`).
- [ ] Le test vérifie les refus `404` (spot absent ou hors La Réunion, `AC-6`) et `401` (anonyme, `AC-7`).
- [ ] Le nom du test contient `CASE_PECHE_03`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

