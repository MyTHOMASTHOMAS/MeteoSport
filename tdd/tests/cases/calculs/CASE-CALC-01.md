# CASE-CALC-01 — Temps estimé par tronçon, somme du parcours et filet défensif sans altitude

**Spécification :** `SPEC-CALC-01`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-008`, `ADR-011`

## Ce que ce cas protège

Les temps estimés par tronçon et pour le parcours entier (`REQ-005`, `R-05`) guident l'heure estimée d'arrivée, l'évaluation météo aux heures de passage et les besoins en eau/nourriture. La somme totale doit égaler exactement la somme des temps des tronçons sans supposer d'altitude manquante : si un tronçon du référentiel est dépourvu d'altitude (`cas limite 5`, filet défensif complémentaire au refus d'import `SPEC-REF-04` AC-7), le moteur ne doit inventer aucune altitude ni aucun temps, et signaler explicitement le manque en aval.

## Cas

```gherkin
Étant donné un utilisateur avec une VMA de 14 km/h et une règle de calcul d'effort équivalent injectée en entrée
Et un trajet choisi composé de 3 tronçons pourvus d'altitudes : T1 (est. 45 min), T2 (est. 62 min) et T3 (est. 33 min)
Quand le moteur "travel-time.engine" calcule le temps de parcours
Alors un temps estimé est retourné pour T1, T2 et T3
Et le temps total du parcours vaut exactement la somme T1 + T2 + T3 (140 min bruts, arrondi à 140 min à l'affichage par pas de 5 min)
Et aucun avertissement de valeur par défaut ni d'altitude manquante n'est émis
Quand un trajet contient un tronçon T_sans_alt dépourvu d'altitude (cas limite 5)
Alors aucune altitude ni aucun temps n'est supposé pour T_sans_alt, le total n'est pas estimé et le manque est signalé aux calculs en aval
```

## Données

| Élément | Valeur |
|---|---:|
| Profil | `VMA = 14 km/h` (renseignée) |
| Cas nominal (3 tronçons avec altitude) | `T1` (`45 min` bruts), `T2` (`62 min` bruts), `T3` (`33 min` bruts) |
| Cas limite 5 (résilience altitude) | `T1` (`45 min`), `T_sans_alt` (`altitudes: null`) |
| Règle d'arrondi (`SPEC-CALC-01`) | Calcul interne exact non arrondi ; affichage par pas de `5 min` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Temps brut parcours nominal | `140 min` | `45 + 62 + 33 = 140` (somme exacte des tronçons) |
| Avertissements (cas nominal) | `0` | VMA renseignée et altitudes complètes |
| Temps estimé et total avec `T_sans_alt` | `null` (non estimé) + signalement | Aucune altitude supposée (`cas limite 5`) |

## Ce que ce cas ne vérifie pas

- La monotonicité vis-à-vis du dénivelé positif → `CASE-CALC-02` ;
- La VMA par défaut → `CASE-CALC-03` ;
- Le cumul horaire aller/retour → `CASE-CALC-04` ;
- La propagation aval de l'absence d'altitude dans `SPEC-CALC-06` → `CASE-CALC-39`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_01_temps_par_troncon_somme_et_filet_altitude`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-01.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie le calcul de chaque tronçon (`T1`, `T2`, `T3`) et l'égalité exacte du total à la somme brute des tronçons.
- [ ] Le test vérifie qu'un tronçon sans altitude produit un temps non estimé (`null` / absent) avec signalement explicite, sans valeur inventée (`cas limite 5`).
- [ ] Le nom du test contient `CASE_CALC_01`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

