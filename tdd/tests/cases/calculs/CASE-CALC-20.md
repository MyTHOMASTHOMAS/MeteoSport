# CASE-CALC-20 — Aucun point d'eau connu sur l'itinéraire : message explicite et rappel R-09

**Spécification :** `SPEC-CALC-05`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** modéré
**ADR liés :** `ADR-008`

## Ce que ce cas protège

Afin que l'utilisateur sache clairement qu'aucun point d'eau n'est répertorié le long de sa sortie (et ne confonde pas un résultat vide avec un oubli d'affichage), le module doit retourner une liste vide accompagnée d'un message explicite indiquant l'absence de point d'eau connu et rappelant d'emporter toute la réserve d'eau (`R-09`).

## Cas

```gherkin
Étant donné une source de points d'eau fraîche et disponible mais ne contenant aucun point d'eau dans le rayon maximal autour de l'itinéraire
Quand le moteur recherche les points d'eau de l'itinéraire
Alors la liste retournée est vide ([])
Et le message signale explicitement qu'aucun point d'eau n'est connu sur cet itinéraire et rappelle d'emporter toute sa réserve d'eau (R-09)
```

## Données

| Élément | Valeur |
|---|---|
| État de la source de points d'eau | Disponible et fraîche (MAJ `2026-06-14`, seuil `30 jours`) |
| Points d'eau dans le rayon `500 m` | `0` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue |
|---|---|
| `pointsEau` | `[]` |
| `sourceIndisponible` | `false` |
| `message` + `avertissementObligatoireR09` | Message explicite indiquant « aucun point d'eau connu » + rappel `R-09` d'emporter toute la réserve d'eau |

## Ce que ce cas ne vérifie pas

- Une source de points d'eau indisponible ou périmée (`R-07`) → `CASE-CALC-38` ;
- La présence de points d'eau dans le rayon → `CASE-CALC-18`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_20_aucun_point_eau_connu_message_et_rappel_r09`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-20.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie le retour d'une liste vide distincte d'une indisponibilité de source (`sourceIndisponible = false`).
- [ ] Le test vérifie le message explicite et le rappel d'emporter toute sa réserve d'eau (`R-09`).
- [ ] Le nom du test contient `CASE_CALC_20`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

