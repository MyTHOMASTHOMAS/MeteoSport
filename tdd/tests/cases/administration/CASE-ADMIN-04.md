# CASE-ADMIN-04 — Propagation transverse des alertes en cours (REQ-026) et alertes réglementaires du littoral (REQ-027, R-11)

**Spécification :** `SPEC-ADMIN-04`
**Critère d'acceptation :** `AC-1a`, `AC-1b`, `AC-1c`, `AC-2`, `AC-3`, `AC-4`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-002`, `ADR-004`, `ADR-008`, `ADR-011`

## Ce que ce cas protège

`SPEC-ADMIN-04` porte la garantie d'intégration transverse assurant que toute alerte administrateur en cours (`REQ-022`, `R-11`) remonte systématiquement sur chaque page de sentier (`SPEC-TRAIL-08`), chaque trajet choisi ou conseillé (`SPEC-TRAIL-05`), chaque page de spot de pêche (`SPEC-PECHE-03`), chaque recommandation de spot (`SPEC-PECHE-01`) et le comparateur s'il nomme une activité (`SPEC-COMP-01`), sans désactiver le sentier (`R-02`). Elle garantit également que les alertes réglementaires du littoral (`Réserve naturelle marine`, `risque requin` — `REQ-027`, Contrainte 10) utilisent le même mécanisme standard (`R-11`, sans traitement particulier) et portent l'invitation à vérifier la réglementation locale sur place.

## Cas

```gherkin
Étant donné un utilisateur authentifié et un administrateur authentifié sur "db-test" (Horloge à "2026-12-01T08:00:00+04:00")
Et un sentier S1 ("ouvert") et un spot de pêche côtier P1 du référentiel interne
Quand l'administrateur crée une alerte en cours rattachée à S1 (ex. "Passage glissant") et une alerte réglementaire du littoral sur P1 (ex. "Risque requin — Vérifiez la réglementation locale sur place") via POST /api/admin/alertes
Alors :
  - "GET /api/sentiers/:id" (S1) renvoie l'alerte de S1 et maintient l'état "ouvert" sans désactivation (AC-1c)
  - "POST /api/trail/recherche" et "POST /api/trail/trajet-conseille" incluant S1 renvoient l'alerte de S1 (AC-1b, AC-2)
  - "GET /api/spots/:id" (P1) et "POST /api/peche/recommandation" proposant P1 renvoient l'alerte littoral avec l'invitation à vérifier la réglementation locale sur place, traitée selon le modèle unique R-11 sans traitement spécial (AC-1a, AC-2, AC-3, AC-4)
  - un endpoint sur un sentier ou spot sans alerte rattachée renvoie une liste d'alertes vide (cas limite 1)
Quand l'alerte est retirée (DELETE) ou expire à l'Horloge
Alors elle n'apparaît plus dans aucun de ces endpoints (cas limites 2 et 3)
```

## Données

| Élément | Valeur |
|---|---:|
| Endpoints admin sources | `POST /api/admin/alertes`, `DELETE /api/admin/alertes/:id` (mécanisme unique `R-11`) |
| Endpoints consommateurs vérifiés | `GET /api/sentiers/:id`, `POST /api/trail/recherche`, `POST /api/trail/trajet-conseille`, `GET /api/spots/:id`, `POST /api/peche/recommandation` *(+ `POST /api/comparateur` si point nommé exposé)* |
| Cas littoral (`REQ-027`, Contrainte 10) | Alerte `Réserve naturelle marine` / `Risque requin` sur `P1` contenant l'invitation réglementaire sur place |
| Activité témoin sans alerte | Sentier `S2` ou spot `P2` → `alertes: []` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| État du sentier `S1` sous alerte `R-11` seule | `ouvert` (non désactivé) | `R-11` n'entraîne pas `R-02` |
| Présence alerte + invitation `REQ-027` sur endpoints spot | `100 %` tant qu'en cours | Vérification API page spot + recommandation spot |
| Alertes retournées après retrait `DELETE` ou expiration | `0` | Contrôle simultané sur les 5 endpoints après `DELETE` / avance `Horloge` |

## Ce que ce cas ne vérifie pas

- Le rendu graphique et les composants React des écrans finaux → `CASE-TRAIL-46`..`49` (`SPEC-TRAIL-08`), `CASE-TRAIL-*` (`SPEC-TRAIL-05`), `CASE-PECHE-*` (`SPEC-PECHE-01`, `03`) ;
- Le déclenchement de la confirmation GPX (`AC-3`) → `CASE-GPX-03` (`SPEC-GPX-01`, rappel `R-11` uniquement lors d'une confirmation existante).

---

## Test automatisé

**Noms attendus (plusieurs tests indépendants dans le même fichier) :**
- `test_CASE_ADMIN_04_propagation_alertes_sentier_et_trajets`
- `test_CASE_ADMIN_04_propagation_alertes_spot_et_recommandation`
- `test_CASE_ADMIN_04_alertes_littoral_invitation_et_modele_unique_r11`
- `test_CASE_ADMIN_04_disparition_apres_retrait_ou_echeance`

**Fichier :** `server/tests/tests-integration/admin/case-admin-04.test.ts`

## Revue du test automatisé

- [ ] Quatre tests distincts couvrent sentier/trajets, spot/recommandation, littoral `REQ-027`, et disparition après retrait/échéance (pas un seul monolithe).
- [ ] Les tests vérifient la propagation API vers `GET /api/sentiers/:id`, `POST /api/trail/recherche`, `POST /api/trail/trajet-conseille`, `GET /api/spots/:id` et `POST /api/peche/recommandation` (`AC-1a..c`, `AC-2`), plus le comparateur nommé si exposé.
- [ ] Le test sentier vérifie qu'une alerte sur un sentier ouvert ne le désactive pas (`AC-1c`).
- [ ] Le test littoral vérifie `Réserve naturelle marine` / `risque requin` avec invitation réglementaire et modèle unique `R-11` (`AC-3`, `AC-4`).
- [ ] Le test de disparition contrôle tous les endpoints après `DELETE` / avance `Horloge`, et la liste vide sans alerte rattachée.
- [ ] Chaque nom de test contient `CASE_ADMIN_04`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

