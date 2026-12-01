# CASE-CALC-02 — Correction par le dénivelé positif/négatif et positivité stricte du temps estimé

**Spécification :** `SPEC-CALC-01`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-008`, `ADR-011`

## Ce que ce cas protège

La règle d'effort équivalent (`REQ-005`, `R-05`) doit refléter la pénibilité du relief réunionnais : à longueur horizontale égale et profil identique, un dénivelé positif augmente systématiquement le temps estimé. En descente (`dénivelé négatif`, `cas limite 1`), la correction propre éventuelle de la règle paramétrée s'applique tout en garantissant qu'aucun temps estimé ne puisse être nul ou négatif.

## Cas

```gherkin
Étant donné un utilisateur de VMA 12 km/h et une table/formule d'effort équivalent injectée en entrée (ex. facteur d'effort D+ = +1 km par 100 m D+, descente bornée)
Et trois tronçons de même distance horizontale (4,0 km) :
  - T_plat : 0 m D+, 0 m D-
  - T_montee : 500 m D+, 0 m D-
  - T_descente : 0 m D+, 800 m D-
Quand le moteur calcule les temps de chaque tronçon
Alors temps(T_montee) > temps(T_plat)
Et temps(T_plat) > 0 et temps(T_descente) > 0 (aucun temps nul ni négatif)
```

## Données

| Élément | Valeur |
|---|---:|
| Distance commune | `4,0 km` sur `T_plat`, `T_montee`, `T_descente` |
| Dénivelés | `T_plat` (`0 m` / `0 m`) ; `T_montee` (`+500 m D+`) ; `T_descente` (`+800 m D-`) |
| Jeu de paramètres d'essai | `allure = 6,0 km/h`, équivalent effort `+1 km / 100 m D+`, plancher positif garanti |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Temps `T_plat` | `40 min` | `4,0 km / 6,0 km/h = 40 min > 0` |
| Temps `T_montee` | `90 min` | `(4,0 + 5,0) km / 6,0 km/h = 90 min > 40 min` |
| Positivité `T_descente` | `> 0 min` | Jamais nul ni négatif (`cas limite 1`) |

## Ce que ce cas ne vérifie pas

- La somme des tronçons et le filet sans altitude → `CASE-CALC-01` ;
- La référence publique finale `R-05` validée en recette → `CASE-CALC-36`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_02_denivele_augmente_temps_et_positivite_stricte`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-02.test.ts`

## Revue du test automatisé

- [ ] Le test compare deux tronçons de longueur égale (`0 m D+` vs `500 m D+`) pour le même utilisateur et vérifie `temps(T_montee) > temps(T_plat)`.
- [ ] Le test inclut un tronçon en forte descente et vérifie que le temps reste strictement supérieur à `0`.
- [ ] Le nom du test contient `CASE_CALC_02`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

