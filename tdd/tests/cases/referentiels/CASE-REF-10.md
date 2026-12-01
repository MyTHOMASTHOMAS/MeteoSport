# CASE-REF-10 — Points d'eau rattachés à au moins un sentier avec position et sentier sans point d'eau

**Spécification :** `SPEC-REF-03`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** modéré
**ADR liés :** `ADR-002`, `ADR-007`, `ADR-011`

## Ce que ce cas protège

Afin que les points d'eau soient systématiquement reliés aux itinéraires sans erreur lorsqu'un sentier n'en compte aucun (`cas limite 1`), chaque point d'eau lu depuis `db-test` doit être rattaché à au moins un sentier avec sa position géographique (`nom` restant facultatif), et un sentier dépourvu de point d'eau doit retourner une liste vide sans erreur. *(Hypothèse d'équipe : points d'eau enregistrés dans le référentiel des sentiers.)*

## Cas

```gherkin
Étant donné la base de test "db-test" contenant :
  - le sentier S1 rattaché à deux points d'eau PE1 ("Source du Bras", position valide) et PE2 (nom = null, position valide)
  - le sentier S2 sans aucun point d'eau (cas limite 1)
Quand le dépôt référentiel lit les points d'eau de S1 puis de S2
Alors pour S1, PE1 et PE2 sont retournés chacun avec leur position et rattachés à S1 (y compris PE2 sans nom)
Et pour S2, la lecture retourne une liste vide [] sans aucune erreur
```

## Données

| Élément | Valeur |
|---|---|
| `S1` | Points d'eau rattachés : `PE1` (`nom: "Source du Bras"`, `(-21.05, 55.43)`), `PE2` (`nom: null`, `(-21.06, 55.44)`) |
| `S2` | `0` point d'eau |

## Résultat attendu, calculé à la main

| Sentier interrogé | Points d'eau retournés | Contraintes vérifiées |
|---|---:|---|
| `S1` | `[PE1, PE2]` (`cardinal = 2`) | Chaque point porte `position` + au moins 1 `sentierId` (`PE2.nom = null` admis) |
| `S2` (`cas limite 1`) | `[]` (`cardinal = 0`) | Aucune exception ni message d'erreur |

## Ce que ce cas ne vérifie pas

- Le refus à l'import d'un point d'eau orphelin ou trop éloigné du tracé → `CASE-REF-19` ;
- L'affichage des points d'eau à l'utilisateur et le rappel `R-09` → `CASE-CALC-18` à `20`, `CASE-CALC-38`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_10_points_eau_rattaches_au_moins_un_sentier_et_sentier_sans_point`
**Fichier :** `server/tests/tests-integration/ref/case-ref-10.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie `PE1` + `PE2` (`nom = null` accepté) rattachés à `S1` avec position valide.
- [ ] Le test vérifie `cas limite 1` (sentier sans point d'eau → `[]` sans erreur).
- [ ] Le nom du test contient `CASE_REF_10`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

