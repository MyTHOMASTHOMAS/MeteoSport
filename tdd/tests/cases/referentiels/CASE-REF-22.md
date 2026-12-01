# CASE-REF-22 — Chargement de la table d'alias et refus non bloquant des conflits intra-fichier et inter-imports

**Spécification :** `SPEC-REF-04`
**Critère d'acceptation :** `AC-9`
**Type :** acceptation
**Niveau de risque :** modéré
**ADR liés :** `ADR-002`, `ADR-007`, `ADR-011`

## Ce que ce cas protège

Afin que le rattachement ultérieur des données externes via identifiants de sources (`SPEC-REF-06` `AC-3`) ne souffre jamais d'ambiguïté ni d'écrasement silencieux en base (`ADR-002`), l'import d'alias de sources doit enregistrer les alias sans ambiguïté et refuser sans bloquer le chargement des éléments eux-mêmes : (1) deux occurrences d'un même alias dans le fichier (`cas limite 12` « correspondance ambiguë »), et (2) un alias entrant attribué à un élément B alors qu'il est déjà porté en base par un autre élément A (`cas limite 12 bis` conservation de l'alias existant sur A, refus du seul nouvel alias sur B). *(Choix technique d'équipe hors CDC.)*

## Cas

```gherkin
Étant donné la base de test "db-test" contenant l'élément A (sentier S_A) portant déjà l'alias source "EXT-100"
Et un lot d'import contenant :
  - l'élément S_C avec l'alias unique "EXT-200" (valide)
  - deux éléments S_D et S_E revendiquant tous deux l'alias "EXT-AMBIGU" dans le même fichier (cas limite 12)
  - un nouvel élément S_B revendiquant l'alias "EXT-100" déjà détenu en base par S_A (cas limite 12 bis)
Quand l'import est exécuté
Alors les 4 éléments S_C, S_D, S_E et S_B sont bien chargés en base (non bloquant)
Et l'alias "EXT-200" est rattaché à S_C
Et les deux occurrences de "EXT-AMBIGU" sont refusées avec motif "correspondance ambiguë" (0 enregistrement en table d'alias)
Et S_A conserve intact son alias "EXT-100", tandis que la demande d'alias "EXT-100" sur S_B est refusée avec motif "alias déjà utilisé par un autre élément en base"
```

## Données

| Alias / Élément | État initial `db-test` | Déclaration dans le lot | Résultat table d'alias |
|---|---|---|---|
| `S_A` ← `"EXT-100"` | Présent en base | Non modifié | Conservé sur `S_A` |
| `S_C` ← `"EXT-200"` | Absent | Unique dans le lot | Ajouté sur `S_C` |
| `S_D`, `S_E` ← `"EXT-AMBIGU"` | Absent | En conflit dans le lot (`cas limite 12`) | Refusé (`2` refus « correspondance ambiguë ») |
| `S_B` ← `"EXT-100"` | Absent | Conflit avec `S_A` en base (`cas limite 12 bis`) | Refusé sur `S_B` (« alias déjà utilisé par un autre élément en base ») |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue |
|---|---|
| Éléments `S_C`, `S_D`, `S_E`, `S_B` | Tous `4` présents en table `sentiers` |
| Alias en table `alias_sources` | Uniquement `("EXT-100" -> S_A)` et `("EXT-200" -> S_C)` (`0` entrée `"EXT-AMBIGU"`, `0` écrasement de `S_A`) |
| Compte rendu d'import | Signale `2` alias refusés (`cas limite 12`) + `1` alias refusé (`cas limite 12 bis`) |

## Ce que ce cas ne vérifie pas

- L'utilisation effective des alias lors du rattachement d'un état externe → `CASE-REF-33`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_22_table_alias_refus_non_bloquant_conflits_fichier_et_base`
**Fichier :** `server/tests/tests-integration/ref/case-ref-22.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie le chargement des alias valides, le refus non bloquant `cas limite 12` (ambiguïté intra-fichier) et `cas limite 12 bis` (conflit inter-imports avec préservation de l'existant en base).
- [ ] Le nom du test contient `CASE_REF_22`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

