# CASE-REF-12 — Identifiant unique d'un point d'eau partagé entre plusieurs sentiers (jonction)

**Spécification :** `SPEC-REF-03`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** modéré
**ADR liés :** `ADR-002`, `ADR-007`, `ADR-011`

## Ce que ce cas protège

Afin qu'un point d'eau situé à la jonction de plusieurs sentiers (`cas limite 2`) puisse être dédupliqué sans ambiguïté par les moteurs aval (`SPEC-CALC-05`), il doit être stocké sous un identifiant interne unique et rattaché en base (`db-test`) à l'ensemble de ses sentiers sans créer plusieurs entités dupliquées.

## Cas

```gherkin
Étant donné un point d'eau PE_JONCTION situé au croisement de S1 et S2, importé en "db-test" avec son identifiant unique
Quand l'application interroge les points d'eau de S1 puis de S2
Alors PE_JONCTION est retourné dans les deux cas avec strictement le même identifiant unique "PE_JONCTION"
Et sa liste de rattachement sentierIds contient à la fois S1 et S2
Et la table des points d'eau ne contient qu'un seul enregistrement pour "PE_JONCTION"
```

## Données

| Élément | Valeur |
|---|---|
| Point d'eau partagé | `id = "PE_JONCTION"`, `nom = "Fontaine du Col"`, `sentierIds = ["S1", "S2"]` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue |
|---|---|
| Nombre de lignes en table `points_eau` pour `PE_JONCTION` | `1` (unicité de la clé primaire) |
| Résultat sur `S1` et sur `S2` | Même `id = "PE_JONCTION"` avec `sentierIds` contenant `["S1", "S2"]` |

## Ce que ce cas ne vérifie pas

- La déduplication visuelle le long d'un itinéraire combinant `S1 + S2` ou en aller-retour → `CASE-CALC-18` ;
- Le refus d'un doublon d'identifiant dans un fichier d'import → `CASE-REF-14`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_12_point_eau_identifiant_unique_rattache_plusieurs_sentiers`
**Fichier :** `server/tests/tests-integration/ref/case-ref-12.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie l'unicité en `db-test` d'un point d'eau rattaché à deux sentiers sur une jonction (`cas limite 2`).
- [ ] Le test vérifie que les deux sentiers exposent exactement le même identifiant unique.
- [ ] Le nom du test contient `CASE_REF_12`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

