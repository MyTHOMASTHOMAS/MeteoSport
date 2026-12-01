# CASE-REF-25 — Description ordonnée des 3 parcours pilotes et fermeture du panel (REQ-023, CR-001/§5.3)

**Spécification :** `SPEC-REF-05`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-007`, `ADR-008`, `ADR-012`

## Ce que ce cas protège

Afin que le panel pilote demeure borné strictement aux 3 parcours uniques convenus avec le client (`La Possession → Mafate`, `Roche Écrite`, `Piton des Neiges` selon `REQ-023` et `CR-001/§5.3`) sans dérive vers d'autres parcours ni variantes non validées (`cas limite 4`), les validateurs et modèles de parcours pilotes doivent : (1) décrire chaque parcours pilote comme une liste ordonnée de sentiers du référentiel, et (2) rejeter l'ajout d'un 4e parcours pilote ou d'une variante parallèle.

## Cas

```gherkin
Étant donné la définition des 3 parcours pilotes :
  1) "possession-mafate" -> ordre strict [S1, S2, S3]
  2) "roche-ecrite" -> ordre strict [S4, S5]
  3) "piton-des-neiges" -> ordre strict [S6, S7]
Quand le contrôleur du référentiel pilote (import-check / modèle) valide ce panel
Alors les 3 parcours conservent exactement l'ordre de leurs sentiers (S1 -> S2 -> S3, etc.)
Et une tentative d'ajout d'un 4e parcours pilote ("grand-benare") ou d'une variante ("roche-ecrite-variante", cas limite 4) est refusée (panel pilote fermé)
```

## Données

| Élément | Valeur |
|---|---|
| Parcours pilotes autorisés (`3` uniques) | `possession-mafate` (`["S1", "S2", "S3"]`), `roche-ecrite` (`["S4", "S5"]`), `piton-des-neiges` (`["S6", "S7"]`) |
| Cas limite 4 (hors panel) | Ajout d'un 4e parcours `grand-benare` ou variante `roche-ecrite-variante` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue |
|---|---|
| Cardinal des parcours pilotes admis | `3` exactement |
| Ordre des sentiers dans `possession-mafate` | Strictement `["S1", "S2", "S3"]` (toute inversion modifie le trajet) |
| Validation d'un 4e parcours / variante | Refusée (`panel pilote fermé`) |

## Ce que ce cas ne vérifie pas

- Le refus d'un parcours pilote pointant sur un sentier inexistant à l'import → `CASE-REF-21` ;
- La sélection du trajet conseillé entre les 3 parcours pilotes → `CASE-TRAIL-26` à `32`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_25_trois_parcours_pilotes_ordonnes_et_panel_ferme`
**Fichier :** `server/tests/tests-unitaires/ref/case-ref-25.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie la description ordonnée des 3 parcours pilotes uniques (`La Possession -> Mafate`, `Roche Écrite`, `Piton des Neiges`).
- [ ] Le test vérifie `cas limite 4` (refus d'un 4e parcours ou d'une variante hors panel fermé).
- [ ] Le nom du test contient `CASE_REF_25`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

