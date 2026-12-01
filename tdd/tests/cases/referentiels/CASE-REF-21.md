# CASE-REF-21 — Refus de critère à zone météo inexistante ou de parcours pilote à sentier absent

**Spécification :** `SPEC-REF-04`
**Critère d'acceptation :** `AC-8`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-002`, `ADR-003`, `ADR-007`, `ADR-011`

## Ce que ce cas protège

Afin que les règles de sécurité du panel pilote (`SPEC-REF-05`) et la composition des 3 parcours pilotes restent référentiellement intègres, l'import doit : (1) refuser avec motif tout critère de sécurité dont la zone météo désignée explicitement n'existe pas dans le découpage paramétré (`cas limite 10`, `SPEC-METEO-02`), (2) refuser avec motif tout parcours pilote référençant un sentier absent du référentiel et du fichier (`cas limite 11`), et (3) accepter un sentier pilote sans critère de sécurité propre (`cas limite 3`).

## Cas

```gherkin
Étant donné la base "db-test" et le découpage météo paramétré contenant ["Z_MAFATE", "Z_CILAOS"]
Et un fichier d'import contenant :
  - le sentier pilote S1 (critère C_OK pointant vers "Z_MAFATE", plus critère C_ZONE_INCONNUE pointant vers "Z_INEXISTANTE", cas limite 10)
  - le sentier pilote S2 sans aucun critère de sécurité propre (cas limite 3)
  - le parcours pilote P1 ("La Possession -> Mafate") référençant [S1, S2] (valide)
  - le parcours pilote P2 ("Roche Écrite") référençant [S1, "SENTIER_FANTOME"] (cas limite 11)
Quand l'import est exécuté
Alors S1 (avec C_OK seul) et S2 (sans critère propre) sont ajoutés, et P1 est ajouté
Et C_ZONE_INCONNUE est refusé avec le motif "zone météo inexistante" (cas limite 10)
Et la composition P2 est refusée avec le motif "sentier absent du référentiel" (cas limite 11)
```

## Données

| Élément | Valeur | Attendu |
|---|---|---|
| Découpage météo paramétré | `["Z_MAFATE", "Z_CILAOS"]` | Référence valide |
| Critère `C_OK` sur `S1` / `C_ZONE_INCONNUE` sur `S1` | `zoneId = "Z_MAFATE"` / `zoneId = "Z_INEXISTANTE"` | `C_OK` accepté / `C_ZONE_INCONNUE` refusé (`cas limite 10`) |
| Sentier pilote `S2` | `0` critère propre (`cas limite 3`) | Accepté (relève de `R-19`) |
| Parcours pilotes `P1` / `P2` | `P1: ["S1", "S2"]` / `P2: ["S1", "SENTIER_FANTOME"]` | `P1` accepté / `P2` refusé (`cas limite 11`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue |
|---|---|
| `S1`, `S2`, `C_OK`, `P1` en `db-test` | Présents et actifs |
| `C_ZONE_INCONNUE` & `P2` en `db-test` | Absents (`0` écriture) ; `refuses` = `2` avec motifs nommant `Z_INEXISTANTE` et `SENTIER_FANTOME` |

## Ce que ce cas ne vérifie pas

- Le cas où une zone météo disparaît *après* l'import → `CASE-REF-29` ;
- Le refus de critères sur un sentier hors panel → `CASE-REF-23`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_21_refus_critere_zone_inexistante_et_parcours_pilote_sentier_absent`
**Fichier :** `server/tests/tests-integration/ref/case-ref-21.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie `cas limite 10` (zone météo absente), `cas limite 11` (parcours pilote visant un sentier absent) et `cas limite 3` (sentier pilote sans critère propre accepté).
- [ ] Le nom du test contient `CASE_REF_21`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

