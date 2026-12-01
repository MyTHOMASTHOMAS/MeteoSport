# CASE-REF-04 — Exclusion d'un sentier absent du référentiel et distinction de noms identiques par ID (R-01)

**Spécification :** `SPEC-REF-01`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-002`, `ADR-007`, `ADR-011`

## Ce que ce cas protège

Afin de respecter la règle `R-01` (*seuls les sentiers officiels présents dans le référentiel interne existent pour l'application*), une interrogation par identifiant ou secteur ne doit jamais proposer ni synthétiser un sentier absent du référentiel, et deux sentiers officiels portant le même nom doivent rester distinctement adressables par leur identifiant interne (`cas limite 4`).

## Cas

```gherkin
Étant donné la base de test "db-test" contenant deux sentiers distincts portant tous deux le nom "Sentier du Piton" (id "sentier-piton-nord" et "sentier-piton-sud")
Et un sentier "Sentier Sauvage Hors Référentiel" absent de la base (R-01)
Quand le dépôt et service de référentiel recherche les sentiers du secteur ou lit un sentier par identifiant
Alors seul "sentier-piton-nord" et "sentier-piton-sud" existent et sont distincts par leur identifiant interne (cas limite 4)
Et aucune lecture ni recherche ne retourne "Sentier Sauvage Hors Référentiel" (absent => null / liste sans cet élément)
```

## Données

| Élément | Valeur |
|---|---|
| Sentiers en `db-test` | `{ id: "sentier-piton-nord", nom: "Sentier du Piton" }`, `{ id: "sentier-piton-sud", nom: "Sentier du Piton" }` |
| Sentier absent interrogé | `id = "sentier-sauvage-inconnu"` / zone géographique chevauchant le sentier sauvage |

## Résultat attendu, calculé à la main

| Appel | Valeur attendue |
|---|---|
| `findTrailById("sentier-sauvage-inconnu")` | `null` (`0` résultat inventé) |
| Liste complète du secteur | Contient `["sentier-piton-nord", "sentier-piton-sud"]` (`cardinal = 2`), distincts malgré nom identique |

## Ce que ce cas ne vérifie pas

- L'exclusion en recherche d'itinéraire côté endpoint HTTP → `CASE-TRAIL-*` ;
- L'import refusé d'un élément hors La Réunion → `CASE-REF-16`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_04_sentier_absent_jamais_propose_et_homonymes_distingues_par_id`
**Fichier :** `server/tests/tests-integration/ref/case-ref-04.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie sur `db-test` qu'un identifiant inconnu renvoie `null` sans objet synthétisé.
- [ ] Le test vérifie que deux sentiers homonymes restent tous deux accessibles sans collision grâce à leur `id` (`cas limite 4`).
- [ ] Le nom du test contient `CASE_REF_04`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

