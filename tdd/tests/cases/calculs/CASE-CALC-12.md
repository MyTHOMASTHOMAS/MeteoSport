# CASE-CALC-12 — Valeurs par défaut et avertissement ciblé si poids ou VMA absent (R-13, R-17)

**Spécification :** `SPEC-CALC-03`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-003`, `ADR-008`

## Ce que ce cas protège

Afin que le calcul reste réalisable sans profil complet tout en informant l'utilisateur de la perte de personnalisation (`R-17`, `R-13`), toute donnée manquante ou effacée effectivement utilisée par la formule (`poids` ou `VMA`) doit être remplacée par sa valeur par défaut et nommée dans un avertissement, tandis qu'une donnée absente non utilisée par les formules (ex. `âge`, `taille`) ne doit déclencher aucun avertissement superflu (`cas limite 6`).

## Cas

```gherkin
Étant donné des paramètres par défaut (poidsDefaut = 70 kg, vmaDefaut = 9 km/h) et une formule ravitaillement qui utilise poids et durée issue de la VMA
Quand le ravitaillement est calculé avec poids = 68 kg mais VMA = null (cas limite 6)
Alors la durée et le ravitaillement utilisent vmaDefaut (9 km/h) et le poids réel (68 kg)
Et l'avertissement nomme uniquement la VMA (pas le poids)
Quand poids et VMA sont tous deux null ou effacés après retrait de consentement (R-13)
Alors les deux valeurs par défaut sont appliquées et l'avertissement nomme le poids et la VMA
Quand poids et VMA sont renseignés mais âge et taille sont null
Alors aucun avertissement de valeur par défaut n'est émis sur le ravitaillement
```

## Données

| Élément | Profil A (`VMA null` seul) | Profil B (`R-13` effacé) | Profil C (`âge/taille null` seuls) |
|---|---|---|---|
| `poids` | `68 kg` | `null` (`poidsDefaut = 70 kg`) | `68 kg` |
| `vma` | `null` (`vmaDefaut = 9 km/h`) | `null` (`vmaDefaut = 9 km/h`) | `12 km/h` |
| `age`, `taille` | `30`, `175` | `null`, `null` | `null`, `null` |
| Parcours & météo | `9 km` plat, `20 °C`, `eauBase = 0,50 L/h × coefPoids(poids/70)`, `kcalBase = 250 × (poids/70)` | Identique | Identique |

## Résultat attendu, calculé à la main

| Cas | Durée (`%VMA 55 %` rando) | Eau (`1,20` à `20 °C`) / Nourriture | Avertissements émis |
|---|---|---|---|
| Profil A (`poids = 68`, `vma = null`) | `9 / (9 × 0,55) = 1,818 h` | `1,818 × 0,50 × (68/70) × 1,20 = 1,060 L` → **`1,25 L`** ; `1,818 × 250 × (68/70) = 441,5 kcal` → **`500 kcal`** | `["VMA"]` (poids absent des défauts) |
| Profil B (`poids = null`, `vma = null`) | `9 / (9 × 0,55) = 1,818 h` | `1,818 × 0,50 × (70/70) × 1,20 = 1,091 L` → **`1,25 L`** ; `1,818 × 250 = 454,5 kcal` → **`500 kcal`** | `["VMA", "poids"]` |
| Profil C (`âge/taille null`) | `9 / (12 × 0,55) = 1,364 h` | `1,364 × 0,50 × (68/70) × 1,20 = 0,795 L` → **`1,00 L`** ; `1,364 × 250 × (68/70) = 331,1 kcal` → **`400 kcal`** | `[]` (aucun avertissement) |

## Ce que ce cas ne vérifie pas

- L'effacement effectif du profil lors du retrait de consentement en base → cas d'authentification / compte ;
- La disponibilité des points d'eau → `CASE-CALC-13`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_12_valeurs_defaut_et_avertissements_poids_vma_ravitaillement`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-12.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie les trois profils (VMA manquante seule, `R-13` VMA+poids absents, champs non utilisés absents).
- [ ] Le test vérifie que l'avertissement nomme exactement les champs substitués et ignore `âge`/`taille`.
- [ ] Le nom du test contient `CASE_CALC_12`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

