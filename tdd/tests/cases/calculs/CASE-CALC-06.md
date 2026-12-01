# CASE-CALC-06 — Attribution du palier de niveau VMA (borne basse incluse et cas hors bornes)

**Spécification :** `SPEC-CALC-02`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-003`, `ADR-008`, `ADR-011`

## Ce que ce cas protège

Le niveau déduit de la VMA (`R-20`) sert notamment à la suggestion d'itinéraires (`SPEC-TRAIL-04`) et à la sélection d'allure (`SPEC-CALC-01`). Pour éviter toute discontinuité ou ambiguïté aux frontières des paliers, chaque palier suit l'intervalle `[borneBasse ; borneHaute[` (la borne basse lui appartient, la borne haute appartient au palier suivant), les valeurs hors bornes extrêmes se rattachent au premier ou au dernier palier (`cas limite 2`), et la cotation d'un sentier n'altère jamais le niveau calculé.

## Cas

```gherkin
Étant donné des paliers paramétrés :
  - "débutant" : [6 ; 11[ km/h
  - "intermédiaire" : [11 ; 14[ km/h
  - "confirmé" : [14 ; 24[ km/h
Quand le moteur "user-level.engine" évalue successivement les VMA : 15 km/h, 14 km/h (borne exacte), 11 km/h (borne exacte), 4 km/h (< 1er palier) et 26 km/h (> dernier palier)
Alors 15 km/h -> "confirmé", 14 km/h -> "confirmé", 11 km/h -> "intermédiaire"
Et 4 km/h -> "débutant" (premier palier) et 26 km/h -> "confirmé" (dernier palier)
Et la cotation officielle d'un sentier consulté reste sans aucun effet sur le niveau calculé
```

## Données

| Élément | Valeur |
|---|---:|
| Paliers injectés | `debutant [6 ; 11[`, `intermediaire [11 ; 14[`, `confirme [14 ; 24[` |
| VMA testées | `15`, `14` (borne haute/basse), `11` (borne haute/basse), `4` (sous min), `26` (au-delà max) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| `VMA = 15` et `VMA = 14` | `confirme` | `14 >= borneBasse(14)` ⇒ palier supérieur |
| `VMA = 11` | `intermediaire` | `11 >= borneBasse(11)` ⇒ palier supérieur |
| `VMA = 4` / `VMA = 26` | `debutant` / `confirme` | Rattachement aux bornes extrêmes (`cas limite 2`) |

## Ce que ce cas ne vérifie pas

- Le niveau par défaut en absence de VMA → `CASE-CALC-07` ;
- L'effet d'une modification dynamique des paliers → `CASE-CALC-08` ;
- L'utilisation du niveau dans la suggestion d'itinéraire → `CASE-TRAIL-*` (`SPEC-TRAIL-04`).

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_06_niveau_utilisateur_paliers_vma_et_bornes`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-06.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie la convention `[borneBasse ; borneHaute[` aux bornes exactes (`11`, `14`).
- [ ] Le test vérifie le rattachement au premier et au dernier palier pour les valeurs extrêmes (`cas limite 2`).
- [ ] Le test vérifie l'absence d'effet de la cotation d'un sentier sur le niveau retourné.
- [ ] Le nom du test contient `CASE_CALC_06`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

