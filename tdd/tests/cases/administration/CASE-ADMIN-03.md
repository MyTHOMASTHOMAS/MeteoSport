# CASE-ADMIN-03 — Création, modification, retrait, rattachements et durée des alertes (REQ-022, R-11)

**Spécification :** `SPEC-ADMIN-03`
**Critère d'acceptation :** `AC-1`, `AC-2`, `AC-3`, `AC-4`, `AC-5`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-002`, `ADR-004`, `ADR-011`

## Ce que ce cas protège

L'administrateur doit pouvoir créer, modifier et retirer des alertes (`REQ-022`), en les rattachant impérativement — dès la création et après toute modification — à une ou plusieurs activités précises du référentiel interne (sentier ou spot de pêche de `REQ-032`, choisies une par une), pour une durée fixée ou sans limite (`R-11`). Toute tentative de créer un brouillon sans activité, de détacher la dernière activité, de cibler un secteur géographique global ou une activité hors référentiel doit être bloquée, et une alerte retirée ou expirée cesse immédiatement d'être « en cours ».

## Cas

```gherkin
Étant donné un administrateur authentifié et une Horloge fixe à "2026-12-01T08:00:00+04:00"
Et un sentier S1 et un spot de pêche P1 présents dans le référentiel interne (REQ-032)
Quand l'administrateur crée une alerte rattachée à [S1, P1] pour une durée de 2 heures ("POST /api/admin/alertes")
Alors l'alerte est créée comme alerte "en cours" avec ses deux rattachements et sa date de fin "10:00" (AC-1, AC-2, AC-3)
Quand l'administrateur modifie l'alerte ("PUT /api/admin/alertes/:id") pour la passer sans limite et ne garder que [S1]
Alors les rattachements et la durée sont mis à jour sans erreur (AC-1, AC-3)
Quand l'administrateur tente de créer une alerte sans activité ("activiteIds: []"), de retirer le dernier rattachement, ou de rattacher à un secteur géographique global
Alors l'API refuse avec HTTP 400 (AC-2, cas limites 4 et 5)
Quand l'administrateur tente de rattacher une activité absente du référentiel interne
Alors l'API refuse avec HTTP 404 (cas limite 3)
Quand l'administrateur retire l'alerte ("DELETE /api/admin/alertes/:id") ou qu'une seconde alerte temporaire dépasse son échéance via l'Horloge
Alors l'alerte n'apparaît plus comme alerte "en cours" (AC-4)
Et un utilisateur non authentifié (401) ou non administrateur (403) est refusé sur toutes ces opérations (AC-5)
```

## Données

| Élément | Valeur |
|---|---:|
| Endpoints | `GET`/`POST /api/admin/alertes`, `PUT`/`DELETE /api/admin/alertes/:id` |
| Activités valides (`db-test`) | Sentier `S1` + spot de pêche `P1` (`REQ-032`) |
| Rejets attendus (`400` / `404`) | `activiteIds: []` (`400`), champ secteur global (`400`), ID activité inconnu (`404`) |
| Horloge test | Création `08:00`, `expire_le = 10:00` (`+2 h`), test échéance à `10:01` ; sans limite = `expire_le IS NULL` ; retrait = `retire_le` (`ADR-002`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Alertes créées sans activité ou sur secteur global | `0` (rejet `400`) | Validation Zod + règle `R-11` |
| Alertes encore « en cours » après `DELETE` ou `now > expire_le` | `0` | Filtrage `ADR-002` : `retire_le IS NULL AND (expire_le IS NULL OR expire_le > maintenant)` |
| Accès non authentifié / non administrateur | `401` / `403` | Contrôle d'accès sur les 4 opérations |

## Ce que ce cas ne vérifie pas

- La propagation effective de l'affichage sur les pages et recommandations utilisateur ni les alertes réglementaires du littoral → `CASE-ADMIN-04` ;
- La conservation des alertes après réimport des référentiels → `CASE-REF-*` (`SPEC-REF-04` AC-4).

---

## Test automatisé

**Nom attendu :**
`test_CASE_ADMIN_03_gestion_alertes_rattachements_et_duree`
**Fichier :** `server/tests/tests-integration/admin/case-admin-03.test.ts`

## Revue du test automatisé

- [ ] Le test couvre création, lecture, modification (ajout/retrait partiel de rattachement, durée) et retrait d'alerte (`AC-1`, `AC-3`).
- [ ] Le test vérifie le rejet d'une création sans activité, d'une modification vidant le dernier rattachement, d'un rattachement par secteur global et d'une activité absente du référentiel (`AC-2`).
- [ ] Le test vérifie qu'après retrait ou dépassement d'échéance via `Horloge.maintenant()`, l'alerte n'est plus « en cours » (`AC-4`).
- [ ] Le test vérifie les refus `401` et `403` (`AC-5`).
- [ ] Le nom du test contient `CASE_ADMIN_03`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

