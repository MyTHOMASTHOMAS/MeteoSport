# CASE-REF-11 — Statut strictement indicatif porté par tout point d'eau du référentiel (R-09)

**Spécification :** `SPEC-REF-03`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-007`, `ADR-012`

## Ce que ce cas protège

Afin que la règle `R-09` (*disponibilité réelle non garantie : un point d'eau est strictement indicatif*) soit structurellement garantie dès la source référentielle et impossible à contourner dans les couches aval, chaque point d'eau représenté par le schéma et les constructeurs du référentiel doit porter le statut strictement indicatif (`estIndicatif = true` / statut `indicatif`).

## Cas

```gherkin
Étant donné le schéma partagé et le constructeur/mapper de points d'eau du référentiel (SHD-SCH-012)
Quand un point d'eau est instancié ou mappé depuis les données brutes du référentiel
Alors il porte obligatoirement la propriété de statut indicatif à true (estIndicatif = true)
Et le modèle ne permet pas de marquer un point d'eau comme garanti ou permanent
```

## Données

| Élément | Valeur |
|---|---|
| Données brutes d'un point d'eau | `{ id: "PE1", nom: "Source Bébour", position: { lat: -21.11, lon: 55.56 }, sentierIds: ["S1"] }` |

## Résultat attendu, calculé à la main

| Propriété vérifiée | Valeur attendue |
|---|---|
| `pointEau.estIndicatif` (ou `statut === "indicatif"`) | Strictement `true` / `"indicatif"` |
| Tentative de forcer un statut garanti non indicatif | Rejetée par le schéma Zod ou normalisée/verrouillée à indicatif |

## Ce que ce cas ne vérifie pas

- Le rendu visuel de l'avertissement `R-09` et l'absence d'impact sur le calcul d'eau → `CASE-CALC-13`, `CASE-CALC-19` ;
- La trace GPX des points d'eau → `CASE-GPX-*`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_11_point_eau_toujours_marque_indicatif`
**Fichier :** `server/tests/tests-unitaires/ref/case-ref-11.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie sur le schéma et le mapping du référentiel que tout point d'eau porte le marquage indicatif (`R-09`).
- [ ] Le nom du test contient `CASE_REF_11`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

