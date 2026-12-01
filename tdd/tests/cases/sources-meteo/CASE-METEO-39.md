# CASE-METEO-39 — Tronçon coupé à chaque changement de zone

**Spécification :** `SPEC-METEO-02`
**Critère d'acceptation :** aucun AC dédié ; cas limite 5
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Un tronçon qui traverse plusieurs zones est coupé à chaque changement de zone, y
compris à une limite d'altitude (`REQ-108`, `R-03`). Chaque partie peut ainsi
recevoir sa propre météo. Si cette règle casse, la météo d'une seule zone peut être
utilisée pour tout le tronçon et cacher un danger.

## Cas

```gherkin
Étant donné ces zones rectangulaires, bords compris :
  | zone   | longitudes      | latitudes         | altitudes             |
  | a-haut | 55,38° à 55,50° | −21,10° à −21,00° | à partir de 1 500 m   |
  | b-est  | 55,50° à 55,58° | −21,10° à −21,00° | toutes                |
  | c-bas  | 55,38° à 55,50° | −21,10° à −21,00° | en dessous de 1 500 m |

# Plusieurs zones
Étant donné le tronçon « T1 », qui relie ces points en ligne droite, à la latitude −21,05° :
  | point | longitude | altitude |
  | A     | 55,40°    | 1 400 m  |
  | B     | 55,44°    | 1 600 m  |
  | C     | 55,48°    | 1 400 m  |
  | D     | 55,60°    | 1 400 m  |
Quand l'application coupe « T1 » selon les zones, de « A » vers « D »
Alors les parties obtenues sont, dans cet ordre :
  | partie | zone   | longitudes      | part de la longueur | montée | descente |
  | 1      | c-bas  | 55,40° à 55,42° | 10 %                | 100 m  | 0 m      |
  | 2      | a-haut | 55,42° à 55,46° | 20 %                | 100 m  | 100 m    |
  | 3      | c-bas  | 55,46° à 55,50° | 20 %                | 0 m    | 100 m    |
  | 4      | b-est  | 55,50° à 55,58° | 40 %                | 0 m    | 0 m      |
  | 5      | aucune | 55,58° à 55,60° | 10 %                | 0 m    | 0 m      |
Et la fin de chaque partie est exactement le début de la suivante

Quand l'application coupe le même tronçon de « D » vers « A »
Alors elle obtient les mêmes parties dans l'ordre inverse
Et la montée et la descente de chaque partie sont échangées

# Une seule zone
Quand l'application coupe chacun de ces tronçons, séparément :
  | tronçon | de                 | à                  | altitude constante |
  | T2      | (55,40° ; −21,05°) | (55,44° ; −21,05°) | 1 400 m            |
  | T3      | (55,40° ; −21,05°) | (55,44° ; −21,05°) | 1 500 m            |
  | T4      | (55,50° ; −21,08°) | (55,50° ; −21,02°) | 1 400 m            |
Alors « T2 », « T3 » et « T4 » restent chacun en une seule partie
Et leurs zones sont « c-bas », « a-haut » et « b-est »

# Ordre des zones
Quand les zones sont fournies dans l'ordre inverse
Alors toutes les parties restent identiques
```

## Données

| Élément | Valeur |
|---|---:|
| Coordonnées | longitude, puis latitude |
| Entre deux points d'un tracé | la position et l'altitude changent régulièrement |
| Limites d'altitude | limite basse incluse, limite haute exclue |
| Frontière entre deux zones | premier identifiant dans l'ordre alphabétique, parmi les zones possibles à cette altitude |
| Milieu de `T2` | un point supplémentaire est ajouté à 55,42° et 1 400 m, sans changement de zone |
| Tolérance pour les positions | ± 0,00001° |
| Tolérance pour les longueurs et les altitudes | ± 0,1 point de pourcentage et ± 1 m |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Longueur de `T1` en longitude | 0,20° | 55,60 − 55,40, à latitude constante |
| Première coupure | 55,42° et 1 500 m | milieu de `A` et `B` : (1 400 + 1 600) ÷ 2 = 1 500 |
| Deuxième coupure | 55,46° et 1 500 m | milieu de `B` et `C` : (1 600 + 1 400) ÷ 2 = 1 500 |
| Troisième et quatrième coupures | 55,50° et 55,58° | frontière entre `c-bas` et `b-est`, puis sortie de `b-est` |
| Parties de `T1` | 5 | 4 coupures |
| Parts de la longueur | 10, 20, 20, 40 et 10 % | 0,02 ; 0,04 ; 0,04 ; 0,08 et 0,02, divisés par 0,20 |
| Total des parts | 100 % | 10 + 20 + 20 + 40 + 10 |
| Montée totale, de `A` vers `D` | 200 m | 100 + 100, comme de 1 400 m à 1 600 m |
| Descente totale, de `A` vers `D` | 200 m | 100 + 100, comme de 1 600 m à 1 400 m |
| Parties de `D` vers `A` | 10, 40, 20, 20 et 10 % | même découpage dans l'ordre inverse |
| `T2`, `T3` et `T4` | 1 partie chacun | 1 400 < 1 500 ; 1 500 m inclus dans `a-haut` ; `b-est` avant `c-bas` sur la frontière |

## Ce que ce cas ne vérifie pas

- la zone de chaque point isolé, couverte par `CASE-METEO-07` ;
- la météo utilisée pour chaque partie, couverte par `CASE-METEO-16` ;
- la partie sans zone, dont la météo est couverte par `CASE-METEO-10` ;
- la coupure à chaque changement d'heure, couverte par `CASE-METEO-34` ;
- les heures de passage, couvertes par `CASE-CALC-04` ;
- un tracé qui touche une limite en un seul point, sans la traverser ;
- l'exactitude des altitudes des vrais tracés.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_39_troncon_coupe_a_chaque_zone`
**Fichier :** server/tests/tests-unitaires/meteo/case-meteo-39.test.ts

## Revue du test automatisé

- [ ] Le test vérifie l'ordre, la zone, les positions, la longueur et les dénivelés des cinq parties.
- [ ] Les coupures à 1 500 m sont entre les points du tracé, et non sur un point existant.
- [ ] La somme des longueurs et celle des dénivelés sont égales à celles du tronçon entier.
- [ ] Le test vérifie qu'il n'y a ni partie oubliée, ni partie en double, ni partie de longueur nulle.
- [ ] Le tracé d'origine n'est pas modifié par le calcul.
- [ ] Les calculs dans l'autre sens et avec les zones dans l'ordre inverse ne réutilisent pas les premiers résultats.
- [ ] Le test échoue si le tronçon est volontairement coupé seulement aux frontières, sans tenir compte des altitudes.
- [ ] Le test échoue si les coupures sont volontairement placées seulement sur les points existants.
- [ ] Le test échoue si la partie sans zone est volontairement supprimée ou rattachée à `b-est`.
- [ ] Le test échoue si les deux parties dans `c-bas` sont volontairement réunies.
- [ ] Le test échoue si `T2` est volontairement coupé à son point supplémentaire.
- [ ] Le test échoue si la montée et la descente ne sont volontairement pas échangées au retour.
- [ ] Le nom du test contient `CASE_METEO_39`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
