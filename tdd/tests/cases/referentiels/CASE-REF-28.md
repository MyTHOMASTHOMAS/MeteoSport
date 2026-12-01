# CASE-REF-28 — Jeu unique de critères partagé pour un sentier commun à deux parcours pilotes

**Spécification :** `SPEC-REF-05`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** modéré
**ADR liés :** `ADR-007`, `ADR-008`

## Ce que ce cas protège

Afin d'éviter des contradictions de règles lorsqu'un même sentier figure sur deux parcours pilotes (`cas limite 2`), les critères de sécurité doivent être rattachés au sentier lui-même (sous un jeu unique par `sentierId`) et non dupliqués par parcours pilote, de sorte que les deux parcours consultent et appliquent strictement le même jeu de critères.

## Cas

```gherkin
Étant donné le sentier S_COMMUN présent à la fois dans la liste ordonnée de "La Possession -> Mafate" et de "Roche Écrite" (cas limite 2)
Et portant un jeu de critères [C_RADIER, C_RAVINE]
Quand l'application consulte les critères de S_COMMUN via "La Possession -> Mafate" puis via "Roche Écrite"
Alors les deux consultations retournent exactement le même jeu unique [C_RADIER, C_RAVINE] sans duplication ni divergence
```

## Données

| Élément | Valeur |
|---|---|
| Parcours pilotes | `possession-mafate` (`[..., "S_COMMUN", ...]`) et `roche-ecrite` (`[..., "S_COMMUN", ...]`) |
| Jeu de critères de `S_COMMUN` | `[C_RADIER, C_RAVINE]` |

## Résultat attendu, calculé à la main

| Consultation | Jeu retourné | Égalité |
|---|---|---|
| Via `possession-mafate` | `[C_RADIER, C_RAVINE]` (`cardinal = 2`) | `deepEqual` avec via `roche-ecrite` |
| Via `roche-ecrite` | `[C_RADIER, C_RAVINE]` (`cardinal = 2`) | Même identifiants de critères et mêmes seuils |

## Ce que ce cas ne vérifie pas

- L'évaluation météo et l'état du sentier → `CASE-REF-26`, `CASE-CALC-23`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_28_sentier_commun_deux_parcours_pilotes_jeu_criteres_unique`
**Fichier :** `server/tests/tests-unitaires/ref/case-ref-28.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie l'unicité et l'égalité stricte du jeu de critères retourné sur deux parcours pilotes partageant un sentier (`cas limite 2`).
- [ ] Le nom du test contient `CASE_REF_28`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

