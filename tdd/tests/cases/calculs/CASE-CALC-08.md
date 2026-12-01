# CASE-CALC-08 — Mise à jour dynamique des seuils de paliers VMA sans modifier le code (REQ-115)

**Spécification :** `SPEC-CALC-02`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** modéré
**ADR liés :** `ADR-003`, `ADR-008`

## Ce que ce cas protège

Afin que l'administrateur puisse recalibrer les paliers de niveau en base sans nouvelle livraison applicative (`REQ-115`, `ADR-003` Option C), une modification du paramétrage des paliers VMA injecté au moteur doit immédiatement réaffecter le niveau calculé d'un profil donné.

## Cas

```gherkin
Étant donné un utilisateur ayant une VMA de 13,5 km/h
Et un premier paramétrage où le palier "intermédiaire" couvre [11 ; 14[ km/h et "confirmé" couvre [14 ; 24[ km/h
Quand les paliers paramétrés sont modifiés pour définir "intermédiaire" sur [11 ; 13[ km/h et "confirmé" sur [13 ; 24[ km/h
Et que le niveau de l'utilisateur est recalculé avec ces paramètres mis à jour
Alors le niveau calculé passe de "intermédiaire" à "confirmé" sans modification du code moteur
```

## Données

| Élément | Paramétrage initial (J1) | Paramétrage modifié (J2) |
|---|---|---|
| Profil utilisateur | `vma = 13,5 km/h` | `vma = 13,5 km/h` |
| Palier `débutant` | `[0 ; 11[` | `[0 ; 11[` |
| Palier `intermédiaire` | `[11 ; 14[` | `[11 ; 13[` |
| Palier `confirmé` | `[14 ; 24[` | `[13 ; 24[` |

## Résultat attendu, calculé à la main

| Appel moteur | Palier vérifié | Niveau retourné |
|---|---|---|
| `userLevel(13,5 ; paliers J1)` | `13,5 ∈ [11 ; 14[` | `intermédiaire` |
| `userLevel(13,5 ; paliers J2)` | `13,5 ∈ [13 ; 24[` | `confirmé` |

## Ce que ce cas ne vérifie pas

- La persistance et la validation en base de l'interface d'administration → `CASE-ADMIN-*` ;
- Le calcul avec une VMA absente → `CASE-CALC-07`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_08_recalcul_niveau_apres_modification_seuils_vma`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-08.test.ts`

## Revue du test automatisé

- [ ] Le test invoque le même moteur avec deux jeux de paliers distincts sans état global caché.
- [ ] Le test vérifie le passage effectif de `intermédiaire` à `confirmé` pour `13,5 km/h`.
- [ ] Le nom du test contient `CASE_CALC_08`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

