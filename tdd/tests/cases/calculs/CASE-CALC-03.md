# CASE-CALC-03 — VMA absente ou effacée (R-13) : allure déduite de la VMA par défaut et avertissement (R-17)

**Spécification :** `SPEC-CALC-01`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-003`, `ADR-008`, `ADR-011`

## Ce que ce cas protège

Lorsque la VMA est absente du profil facultatif (`R-17`, y compris sur un profil partiel où seul le poids est renseigné, `cas limite 3`, ou après retrait du consentement effaçant la VMA, `R-13`, `cas limite 7`), le moteur doit utiliser la VMA par défaut paramétrée (et donc l'allure qui en découle, en randonnée), avertir explicitement l'utilisateur que le temps n'est pas personnalisé et nommer la `VMA` comme donnée remplacée.

## Cas

```gherkin
Étant donné une VMA par défaut paramétrée à 9 km/h en entrée
Et un utilisateur sans VMA renseignée (profil vide, ou profil partiel avec poids = 70 kg mais VMA = null, ou profil après retrait de consentement)
Et un trajet de 6,0 km plat
Quand le temps de parcours est calculé
Alors le moteur applique l'allure déduite de la VMA par défaut (9 km/h)
Et la trace d'avertissements indique que le temps n'est pas personnalisé et nomme explicitement "VMA" comme donnée remplacée
```

## Données

| Élément | Valeur |
|---|---:|
| Paramètre `vmaDefaut` | `9 km/h` (palier bas = allure randonnée, ex. `50 %` = `4,5 km/h`) |
| Cas profils testés | (a) VMA `null` seule ; (b) poids `70 kg`, VMA `null` (`cas limite 3`) ; (c) consentement retiré (`cas limite 7`) |
| Parcours test | `6,0 km` plat (`0 m D+`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Temps estimé avec `vmaDefaut` | `80 min` (`1 h 20`) | `6,0 km / 4,5 km/h = 1,333 h = 80 min` |
| Avertissements retournés | Contient `"VMA"` et `"non personnalisé"` | Produit par `profile-defaults.engine` + `travel-time.engine` |

## Ce que ce cas ne vérifie pas

- Le calcul de niveau sans VMA → `CASE-CALC-07` ;
- L'avertissement sur le poids manquant dans les quantités d'eau/nourriture → `CASE-CALC-12` ;
- L'effet d'une modification de `vmaDefaut` → `CASE-CALC-35`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_03_vma_absente_allure_defaut_et_avertissement`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-03.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie l'application de l'allure issue de `vmaDefaut` (et non une valeur codée en dur) lorsque la VMA est `null` ou effacée (`R-13`).
- [ ] Le test vérifie que l'avertissement signale le caractère non personnalisé et nomme explicitement `VMA` (y compris si le poids est renseigné).
- [ ] Le nom du test contient `CASE_CALC_03`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

