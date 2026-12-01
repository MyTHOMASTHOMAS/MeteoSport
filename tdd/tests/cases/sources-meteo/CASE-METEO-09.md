# CASE-METEO-09 — Zones qui se chevauchent détectées et nommées

**Spécification :** `SPEC-METEO-02`
**Critère d'acceptation :** `AC-3` (détection) ; cas limite 3
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Un même point, avec son altitude, ne peut pas appartenir à deux zones (`REQ-108`,
`R-03`). L'application détecte donc les zones qui partagent à la fois une surface et
des altitudes. La définition du chevauchement et le refus au démarrage sont des
précisions de l'équipe. Deux zones peuvent avoir une frontière ou une limite
d'altitude commune. Si cette règle casse, un sentier peut recevoir la météo de la
mauvaise zone, ou un découpage correct peut être refusé.

## Cas

```gherkin
Étant donné une zone « X », un secteur d'altitude rectangulaire :
  | longitudes      | latitudes         | altitudes                                |
  | 55,40° à 55,50° | −21,10° à −21,00° | à partir de 500 m, en dessous de 1 500 m |

# Deux zones
Quand l'application compare « X » à chacune de ces zones « Y », séparément :
  | n° | type    | longitudes      | latitudes         | altitudes                                  |
  | 1  | secteur | 55,45° à 55,55° | −21,10° à −21,00° | à partir de 1 000 m, en dessous de 2 000 m |
  | 2  | secteur | 55,45° à 55,55° | −21,10° à −21,00° | à partir de 1 499 m, en dessous de 1 600 m |
  | 3  | secteur | 55,40° à 55,50° | −21,10° à −21,00° | à partir de 500 m, en dessous de 1 500 m   |
  | 4  | commune | 55,42° à 55,48° | −21,08° à −21,02° | toutes                                     |
  | 5  | commune | 55,30° à 55,60° | −21,20° à −20,90° | toutes                                     |
  | 6  | station | 55,45° à 55,55° | −21,05° à −20,95° | toutes                                     |
  | 7  | secteur | 55,45° à 55,55° | −21,10° à −21,00° | à partir de 1 500 m                        |
  | 8  | secteur | 55,45° à 55,55° | −21,10° à −21,00° | en dessous de 500 m                        |
  | 9  | secteur | 55,40° à 55,50° | −21,10° à −21,00° | à partir de 2 000 m                        |
  | 10 | commune | 55,50° à 55,60° | −21,10° à −21,00° | toutes                                     |
  | 11 | commune | 55,50° à 55,60° | −21,00° à −20,90° | toutes                                     |
  | 12 | commune | 55,60° à 55,70° | −21,10° à −21,00° | toutes                                     |
  | 13 | commune | forme en L      | forme en L        | toutes                                     |
Alors un chevauchement entre « X » et « Y » est détecté pour les situations 1 à 6
Et aucun chevauchement n'est détecté pour les situations 7 à 13

# Plusieurs zones en cause
Étant donné un découpage de cinq zones, « A » à « E », à toutes les altitudes
Et « A » qui chevauche « B », et « C » qui chevauche « D », sans autre chevauchement
Quand l'application contrôle ce découpage
Alors le résultat contient exactement les paires « A et B » et « C et D »
Quand les zones sont fournies dans l'ordre inverse
Alors le résultat contient les deux mêmes paires, une seule fois chacune
```

## Données

| Élément | Valeur |
|---|---:|
| Limites d'altitude | limite basse incluse, limite haute exclue |
| Situations 1 à 6, 7 à 9 et 10 à 12 | rectangles fictifs |
| Situation 13, forme en L | points reliés dans l'ordre : (55,38° ; −21,12°), (55,52° ; −21,12°), (55,52° ; −21,10°), (55,40° ; −21,10°), (55,40° ; −21,00°) et (55,38° ; −21,00°), puis retour au premier |
| Zones `A` et `B` | longitudes 55,20° à 55,24° et 55,23° à 55,27° |
| Zones `C` et `D` | longitudes 55,30° à 55,34° et 55,33° à 55,37° |
| Zone `E` | longitudes 55,27° à 55,30° |
| Latitudes de `A` à `E` | −21,10° à −21,00° |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Situation 1 | chevauchement | surface commune de 55,45° à 55,50° ; altitudes communes de 1 000 m à 1 500 m |
| Situation 2 | chevauchement | même surface commune ; altitudes communes de 1 499 m à 1 500 m |
| Situation 3 | chevauchement | zones identiques |
| Situations 4 et 5 | chevauchement | `X` contient `Y`, puis `Y` contient `X` ; altitudes communes de 500 m à 1 500 m |
| Situation 6 | chevauchement | surface commune : 55,45° à 55,50° et −21,05° à −21,00° |
| Situations 7 et 8 | aucun chevauchement | limite commune à 1 500 m, puis à 500 m ; elle appartient seulement à la zone supérieure |
| Situation 9 | aucun chevauchement | même surface, mais 2 000 > 1 500 |
| Situation 10 | aucun chevauchement | seulement une frontière commune à 55,50° : surface commune nulle |
| Situation 11 | aucun chevauchement | seulement un angle commun : surface commune nulle |
| Situation 12 | aucun chevauchement | `X` et `Y` sont séparées de 0,10° |
| Situation 13 | aucun chevauchement | `Y` longe seulement deux côtés de `X`, même si le rectangle qui entoure `Y` contient `X` |
| Situations avec chevauchement | 6 sur 13 | situations 1 à 6 |
| Paires en cause parmi `A` à `E` | 2 | `A` et `B` de 55,23° à 55,24° ; `C` et `D` de 55,33° à 55,34° |
| Zone `E` | dans aucune paire | elle touche seulement `B` à 55,27° et `C` à 55,30° |

## Ce que ce cas ne vérifie pas

- le refus de démarrer et le motif affiché, couverts par `CASE-ARCH-17` ;
- la zone choisie pour un point sur une frontière, couverte par `CASE-METEO-07` et `CASE-METEO-38` ;
- la forme du fichier de découpage et les polygones invalides ;
- les limites réelles des zones, à définir par l'équipe.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_09_zones_qui_se_chevauchent`
**Fichier :** server/tests/tests-unitaires/meteo/case-meteo-09.test.ts

## Revue du test automatisé

- [ ] Le test compare « X » et « Y » dans les deux sens pour les treize situations.
- [ ] Le résultat nomme les deux zones en cause, et pas seulement un refus.
- [ ] Les frontières communes utilisent exactement les mêmes coordonnées.
- [ ] Le test vérifie la liste exacte des paires, sans doublon, dans les deux ordres.
- [ ] Le test échoue si seule la surface ou seules les altitudes sont volontairement comparées.
- [ ] Le test échoue si une frontière, un angle ou une limite d'altitude commune est volontairement refusé.
- [ ] Le test échoue si une zone contenue dans une autre est volontairement acceptée.
- [ ] Le test échoue si seuls les rectangles qui entourent les zones sont volontairement comparés.
- [ ] Le test échoue si deux zones de types différents ne sont volontairement pas comparées.
- [ ] Le test échoue si le contrôle s'arrête volontairement à la première paire.
- [ ] Le nom du test contient `CASE_METEO_09`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
