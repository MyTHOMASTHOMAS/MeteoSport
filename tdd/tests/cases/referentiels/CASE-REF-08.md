# CASE-REF-08 — Exclusion d'un spot de pêche absent du référentiel interne (REQ-032)

**Spécification :** `SPEC-REF-02`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-002`, `ADR-007`, `ADR-011`

## Ce que ce cas protège

Afin que seuls les spots connus du référentiel interne puissent être proposés aux utilisateurs (`REQ-032`), une lecture directe par identifiant ou une extraction des spots disponibles depuis `db-test` ne doit jamais retourner ni inventer un lieu de pêche absent du référentiel.

## Cas

```gherkin
Étant donné la base de test "db-test" contenant uniquement SP1 ("Boucan") et SP2 ("Saint-Leu")
Et un lieu de pêche réel connu localement ("spot-cap-lahoussaye") mais absent de la table des spots
Quand le dépôt référentiel recherche les spots existants ou lit "spot-cap-lahoussaye" par identifiant
Alors "findSpotById('spot-cap-lahoussaye')" retourne null
Et la liste des spots disponibles ne contient que SP1 et SP2 (jamais "spot-cap-lahoussaye")
```

## Données

| Élément | Valeur |
|---|---|
| Spots en `db-test` | `SP1` (`Boucan`), `SP2` (`Saint-Leu`) |
| Identifiant interrogé absent | `"spot-cap-lahoussaye"` |

## Résultat attendu, calculé à la main

| Appel | Valeur attendue |
|---|---|
| `findSpotById("spot-cap-lahoussaye")` | `null` |
| `listSpots()` | `["SP1", "SP2"]` (`cardinal = 2`) |

## Ce que ce cas ne vérifie pas

- La recommandation complète et les critères météo/marins des spots → `CASE-PECHE-01`, `CASE-PECHE-02`, `CASE-PECHE-03` ;
- Le refus à l'import d'un spot hors La Réunion → `CASE-REF-16`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_08_spot_absent_du_referentiel_jamais_retourne`
**Fichier :** `server/tests/tests-integration/ref/case-ref-08.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie sur `db-test` qu'un spot absent n'est jamais retourné ni synthétisé.
- [ ] Le nom du test contient `CASE_REF_08`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

