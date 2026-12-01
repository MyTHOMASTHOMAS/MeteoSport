# CASE-REF-01 — Consultation complète d'un sentier du référentiel interne (id, nom, cotation officielle, tracé 3D et dénivelés)

**Spécification :** `SPEC-REF-01`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-002`, `ADR-007`, `ADR-011`

## Ce que ce cas protège

Afin que les moteurs de calcul (`SPEC-CALC-01` / `SPEC-CALC-06`) et d'affichage (`SPEC-TRAIL-06` / `08`) disposent de données géométriques et réglementaires fiables, chaque sentier stocké dans le référentiel interne (`db-test` / `referential.repository.ts`) doit restituer son identifiant interne, son nom, sa cotation officielle (`REQ-032`), son tracé complet doté d'altitudes sur chaque sommet, sa longueur exacte et ses dénivelés positif et négatif.

## Cas

```gherkin
Étant donné la base de test "db-test" contenant le sentier "Roche Écrite" chargé via le dépôt référentiel
Quand le service de référentiel lit les données complètes du sentier "roche-ecrite"
Alors il obtient son identifiant interne, son nom "Roche Écrite" et sa cotation officielle ("T3" sur l'échelle injectée)
Et il restitue son tracé 3D comportant une altitude (Z) sur chacun de ses sommets
Et il restitue sa longueur (3 500 m) ainsi que ses dénivelés positif (+420 m) et négatif (-80 m)
```

## Données

*Échelle de cotation officielle injectée pour le test (telle que publiée par la source retenue, en attente de recette).*

| Champ du sentier importé en `db-test` | Valeur |
|---|---:|
| `id` | `"roche-ecrite"` |
| `nom` | `"Roche Écrite"` |
| `cotationOfficielle` | `"T3"` (échelle officielle de test `["T1", "T2", "T3", "T4"]`) |
| Sommets du tracé 3D (`WGS 84 + altitude m`) | `[(55.440, -20.960, 1200), (55.445, -20.968, 1620), (55.448, -20.972, 1540)]` |
| `longueurMetres` / `denivelePositifM` / `deniveleNegatifM` | `3 500 m` / `+420 m` (`1620 - 1200`) / `-80 m` (`1620 - 1540`) |

## Résultat attendu, calculé à la main

| Propriété lue par `referential.repository` | Valeur attendue |
|---|---:|
| `id` / `nom` / `cotationOfficielle` | `"roche-ecrite"` / `"Roche Écrite"` / `"T3"` |
| Sommets sans altitude | `0` (`altitude != null` sur tous les sommets) |
| `longueurMetres` | `3500` |
| `denivelePositifM` / `deniveleNegatifM` | `420` / `80` |

## Ce que ce cas ne vérifie pas

- Le refus à l'import d'un sentier sans cotation ou sans altitude → `CASE-REF-16`, `CASE-REF-20` ;
- L'affichage de la cotation côté utilisateur → `CASE-TRAIL-23` à `25` ;
- Le rattachement de l'appartenance au panel pilote → `CASE-REF-02`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_01_consultation_sentier_attributs_cotation_trace_3d_deniveles`
**Fichier :** `server/tests/tests-integration/ref/case-ref-01.test.ts`

## Revue du test automatisé

- [ ] Le test lit un sentier depuis `db-test` via `referential.repository` / `trail-graph.service`.
- [ ] Le test vérifie `id`, `nom`, `cotationOfficielle`, altitudes présentes sur 100 % des sommets, `longueurMetres` et dénivelés `+`/`-`.
- [ ] Le nom du test contient `CASE_REF_01`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

