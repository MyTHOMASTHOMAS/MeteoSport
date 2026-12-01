# CASE-CALC-13 — Indépendance de la quantité d'eau calculée vis-à-vis des points d'eau (R-09)

**Spécification :** `SPEC-CALC-03`
**Critère d'acceptation :** `AC-5`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-008`

## Ce que ce cas protège

Afin de respecter la règle de sécurité métier `R-09` (*un point d'eau peut être tari ou coupé, le randonneur doit emporter toute sa réserve*), la présence de points d'eau sur ou près du parcours ne doit jamais réduire ni modifier la quantité d'eau calculée par le moteur de ravitaillement.

## Cas

```gherkin
Étant donné un parcours et un profil identiques donnant une quantité d'eau calculée de 3,00 L sans point d'eau connu
Quand le même calcul est exécuté alors que 3 points d'eau actifs existent sur le parcours (à 0 m, 200 m et 500 m)
Alors la quantité d'eau calculée reste strictement identique à 3,00 L
Et le module de ravitaillement ne déduit aucun volume des points d'eau
```

## Données

| Élément | Exécution sans points d'eau | Exécution avec 3 points d'eau |
|---|---|---|
| Parcours, durées, températures | Identiques au parcours nominal `CASE-CALC-09` (`4,75 h`, brute `2,975 L`) | Identiques au parcours nominal `CASE-CALC-09` |
| Points d'eau sur ou près du tracé | `0` point d'eau | `3` points d'eau actifs (`Source Bébour` à `0 m`, `Fontaine Takamaka` à `200 m`, `Borne Village` à `500 m`) |

## Résultat attendu, calculé à la main

| Grandeur | Sans point d'eau | Avec 3 points d'eau |
|---|---:|---:|
| Quantité d'eau calculée | `3,00 L` | `3,00 L` (strictement égale) |
| Déduction appliquée | `0,00 L` | `0,00 L` |

## Ce que ce cas ne vérifie pas

- La recherche, le filtrage par distance maximale et l'affichage des points d'eau → `CASE-CALC-18` à `CASE-CALC-20` et `CASE-CALC-38`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_13_quantite_eau_independante_des_points_eau`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-13.test.ts`

## Revue du test automatisé

- [ ] Le test exécute le calcul de ravitaillement avec `0` puis `3` points d'eau sur le tracé et vérifie l'égalité stricte de l'eau calculée.
- [ ] Le nom du test contient `CASE_CALC_13`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

