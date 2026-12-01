# CASE-ADMIN-02 — Forçage, correction, saisie manuelle (CDC §1) et retrait de l'état d'un sentier (R-08)

**Spécification :** `SPEC-ADMIN-02`
**Critère d'acceptation :** `AC-1`, `AC-2`, `AC-3`, `AC-4`, `AC-5`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-002`, `ADR-004`, `ADR-008`, `ADR-011`

## Ce que ce cas protège

Seul un administrateur authentifié peut forcer, corriger, saisir manuellement (`CDC §1`) ou retirer le forçage d'état d'un sentier du référentiel interne (`ouvert` ou `fermé`), pour une durée fixée ou sans limite (`REQ-021`, `R-08`). Tout forçage doit enregistrer `auteur`, `date` et `motif`, remplacer l'information automatique reçue jusqu'à échéance ou retrait, résister aux arrivées ultérieures d'une source automatique, et **ne jamais exposer `auteur` ni `motif` à l'utilisateur final** (`AC-5`).

## Cas

```gherkin
Étant donné un sentier S1 (source automatique indiquant "ouvert") et un sentier S2 (sans source automatique), tous deux dans le référentiel interne
Et une Horloge fixe à "2026-12-01T08:00:00+04:00"
Quand l'administrateur force l'état de S1 à "fermé" pour 6 heures avec le motif "Éboulement km 4" (PUT /api/admin/sentiers/:id/forcage)
Alors S1 expose l'état effectif "fermé" à la place de l'état automatique "ouvert", avec auteur, date "2026-12-01T08:00:00+04:00" et motif enregistrés en base (AC-2, AC-3)
Et la consultation utilisateur de S1 ("GET /api/sentiers/:id" ou "/api/trail/recherche") indique "fermé" mais ne contient ni "auteur" ni "motif" (AC-5)
Quand l'administrateur corrige ou force S2 (sans source) à "ouvert" sans limite, puis qu'une collecte automatique ultérieure reçoit "fermé" pour S2
Alors S2 conserve l'état forcé "ouvert" jusqu'à retrait explicite (AC-4)
Quand l'Horloge avance de 6 h 01 sur S1 ou que l'administrateur exécute "DELETE /api/admin/sentiers/:id/forcage" sur S2
Alors les forçages cessent de remplacer les informations automatiques (AC-2)
Et toute tentative identique par un anonyme (401), un utilisateur ordinaire (403) ou sur un sentier absent du référentiel (404) est refusée (AC-1)
```

## Données

| Élément | Valeur |
|---|---:|
| Endpoints | `PUT /api/admin/sentiers/:id/forcage`, `DELETE /api/admin/sentiers/:id/forcage` |
| Valeurs d'état forçables | `ouvert`, `fermé` (décision du 30/11/2026) |
| Instant initial (`Horloge`) | `2026-12-01T08:00:00+04:00` ; échéance fixée : `expire_le = 2026-12-01T14:00:00+04:00` (`+6 h`) ; sans limite : `expire_le IS NULL` ; retrait : `retire_le` renseigné (`ADR-002`) |
| Champs journalisés `R-08` | `auteur_id` (compte admin), `cree_le` (`Horloge`), `motif` (ex. `"Éboulement km 4"`) |
| Endpoints utilisateur vérifiés (`AC-5`) | `GET /api/sentiers/:id`, `POST /api/trail/recherche`, `POST /api/trail/trajet-conseille` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| État effectif S1 à `08:00` et `13:59` (`+5 h 59`) | `fermé` (source auto `ouvert` masquée) | `retire_le IS NULL AND expire_le > maintenant` ⇒ forçage prioritaire |
| État effectif S1 à `14:01` (`+6 h 01`) | `ouvert` (reprise source auto) | `expire_le <= maintenant` ⇒ forçage expiré |
| Occurrences de `auteur` / `motif` côté utilisateur final | `0` | Inspection JSON de tous les endpoints utilisateur `TRAIL`/`GPX` |
| Statut sur sentier hors référentiel / anonyme / ordinaire | `404` / `401` / `403` | Contrôle d'accès et existence en base `db-test` |

## Ce que ce cas ne vérifie pas

- La conservation du forçage après réimport des référentiels → `CASE-REF-*` (`SPEC-REF-04` AC-4) ;
- La conservation des valeurs sources sous-jacentes pendant le forçage → `CASE-REF-*` (`SPEC-REF-06` cas limite 4) ;
- L'application restrictive d'une règle de sécurité sur un sentier forcé `ouvert` → `CASE-TRAIL-*` (`SPEC-TRAIL-05`).

---

## Test automatisé

**Nom attendu :**
`test_CASE_ADMIN_02_forcage_etat_sentier_duree_et_confidentialite`
**Fichier :** `server/tests/tests-integration/admin/case-admin-02.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie `PUT` (création/correction à durée fixée, sans limite, et saisie manuelle sans source) et `DELETE` (retrait) avec `Horloge.maintenant()`.
- [ ] Le test vérifie l'enregistrement en base de `auteur`, `date` et `motif`, ainsi que leur **absence totale** dans les réponses API destinées à l'utilisateur final (`AC-5`).
- [ ] Le test vérifie l'échéance temporelle par avance de `Horloge` (et non `NOW()` SQL) et la persistance du forçage si une source automatique arrive ensuite (`AC-4`).
- [ ] Le test vérifie les refus `401` (anonyme), `403` (utilisateur ordinaire) et `404` (sentier hors référentiel).
- [ ] Le nom du test contient `CASE_ADMIN_02`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

