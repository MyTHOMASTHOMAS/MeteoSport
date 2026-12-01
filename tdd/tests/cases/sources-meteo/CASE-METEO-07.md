# CASE-METEO-07 — Au plus une zone pour chaque point d'un tracé

**Spécification :** `SPEC-METEO-02`
**Critère d'acceptation :** `AC-1` ; cas limite 1
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Chaque point d'un tracé est rattaché à au plus une zone météo, selon sa position et
son altitude (`REQ-108`, `R-03`). Les règles sur les limites sont des choix de
l'équipe. À une limite d'altitude, la zone supérieure est utilisée. À une frontière,
c'est le premier identifiant, dans l'ordre alphabétique, parmi les zones possibles à
cette altitude. Si cette règle casse, un sentier peut recevoir la météo d'un autre
lieu ou changer de zone d'un calcul à l'autre.

## Cas

```gherkin
Étant donné ces zones rectangulaires, bords compris :
  | zone   | type               | longitudes      | latitudes         | altitudes             |
  | a-haut | secteur d'altitude | 55,40° à 55,50° | −21,10° à −21,00° | à partir de 1 500 m   |
  | b-est  | station            | 55,50° à 55,60° | −21,10° à −21,00° | toutes                |
  | c-bas  | secteur d'altitude | 55,40° à 55,50° | −21,10° à −21,00° | en dessous de 1 500 m |
  | d-nord | commune            | 55,40° à 55,60° | −21,00° à −20,90° | toutes                |

Quand l'application cherche la zone de chaque point de ce tracé
Alors les résultats sont :
  | point | longitude | latitude | altitude | zone   |
  | 1     | 55,45°    | −21,05°  | 1 000 m  | c-bas  |
  | 2     | 55,45°    | −21,05°  | 1 499 m  | c-bas  |
  | 3     | 55,45°    | −21,05°  | 1 500 m  | a-haut |
  | 4     | 55,45°    | −21,05°  | 1 800 m  | a-haut |
  | 5     | 55,55°    | −21,05°  | 1 000 m  | b-est  |
  | 6     | 55,45°    | −20,95°  | 500 m    | d-nord |
  | 7     | 55,50°    | −21,05°  | 1 000 m  | b-est  |
  | 8     | 55,50°    | −21,05°  | 1 499 m  | b-est  |
  | 9     | 55,50°    | −21,05°  | 1 500 m  | a-haut |
  | 10    | 55,50°    | −21,00°  | 1 000 m  | b-est  |
  | 11    | 55,50°    | −21,00°  | 1 800 m  | a-haut |
  | 12    | 55,40°    | −21,05°  | 1 000 m  | c-bas  |
  | 13    | 55,65°    | −21,05°  | 1 000 m  | aucune |

Quand les zones sont fournies dans l'ordre inverse
Alors les treize résultats restent identiques
```

## Données

| Élément | Valeur |
|---|---:|
| Zones | zones fictives, qui ne se chevauchent pas ; elles ne correspondent pas aux limites réelles |
| Altitudes de `a-haut` | 1 500 m inclus, sans limite haute |
| Altitudes de `c-bas` | sans limite basse, 1 500 m exclu |
| Position d'un point | longitude, latitude et altitude du tracé |
| Points 7 à 9 | sur la frontière entre `b-est` et les zones `a-haut` et `c-bas` |
| Points 10 et 11 | dans l'angle commun aux quatre zones |
| Point 12 | sur le bord extérieur de `c-bas` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Points 1 à 4 | `c-bas` deux fois, puis `a-haut` deux fois | 1 000 et 1 499 < 1 500 ; 1 500 et 1 800 ≥ 1 500 |
| Points 5 et 6 | `b-est` et `d-nord` | une seule zone contient chaque point |
| Points 7 et 8 | `b-est` | zones possibles : `b-est` et `c-bas` ; `a-haut` commence à 1 500 m |
| Point 9 | `a-haut` | zones possibles : `a-haut` et `b-est` |
| Point 10 | `b-est` | zones possibles : `b-est`, `c-bas` et `d-nord` |
| Point 11 | `a-haut` | zones possibles : `a-haut`, `b-est` et `d-nord` |
| Point 12 | `c-bas` | le bord fait partie de la zone |
| Point 13 | aucune | 55,65° > 55,60° |
| Zones par point | 1 pour les points 1 à 12, 0 pour le point 13 | au plus une zone |

## Ce que ce cas ne vérifie pas

- la météo d'un point sans zone, couverte par `CASE-METEO-10` ;
- la zone d'un spot, couverte par `CASE-METEO-38` ;
- la coupure d'un tronçon entre deux zones, couverte par `CASE-METEO-39` ;
- les zones qui se chevauchent, couvertes par `CASE-METEO-09`, et leur refus au démarrage, couvert par `CASE-ARCH-17` ;
- la modification du découpage, couverte par `CASE-METEO-08` ;
- les limites réelles des zones, à définir par l'équipe.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_07_au_plus_une_zone_par_point`
**Fichier :** server/tests/tests-unitaires/meteo/case-meteo-07.test.ts

## Revue du test automatisé

- [ ] Le test vérifie l'identifiant de la zone pour chacun des treize points.
- [ ] Le résultat contient une zone ou aucune, jamais une liste de zones possibles.
- [ ] Les quatre zones de test ne se chevauchent pas.
- [ ] Les points placés sur une limite utilisent exactement les mêmes coordonnées ou la même altitude que cette limite.
- [ ] Le test refait tous les calculs avec les zones dans l'ordre inverse, sans réutiliser les premiers résultats.
- [ ] Le test échoue si le point 3 est volontairement rattaché à `c-bas`.
- [ ] Le test échoue si l'altitude est volontairement ignorée pour les points 7, 8 ou 10.
- [ ] Le test échoue si la première zone de la liste est volontairement choisie à une frontière.
- [ ] Le test échoue si un point situé sur un bord n'a volontairement aucune zone.
- [ ] Le test échoue si la longitude et la latitude sont volontairement inversées.
- [ ] Le nom du test contient `CASE_METEO_07`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
