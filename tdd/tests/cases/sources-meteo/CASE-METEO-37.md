# CASE-METEO-37 — Lune et soleil calculés par l'application, sans appel externe

**Spécification :** `SPEC-METEO-01`
**Critère d'acceptation :** `AC-6` (calcul du solunaire) ; portée de la spec
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

L'application calcule elle-même la phase et la position de la lune, ainsi que le
lever et le coucher du soleil (`REQ-024`, `REQ-113`, décision de l'équipe du
26/11/2026). Elle n'appelle aucune source, et les mêmes données donnent toujours le
même résultat (`REQ-107`). Si cette règle casse, une recommandation de pêche ou
l'heure du coucher du soleil peut être fausse, ou dépendre du fuseau de la machine.

## Cas

```gherkin
Étant donné un point à Saint-Denis : latitude −20,88° et longitude 55,45°
Et des dates et heures de La Réunion (UTC+4)
Et un test exécuté en UTC, sans accès à internet

# Phase de la lune
Quand l'application calcule la phase de la lune à ces dates, à 12h00
Alors les résultats respectent les tolérances :
  | date       | angle de phase | partie éclairée | évolution    |
  | 08/01/2027 | 5°             | 0,00            | croissante   |
  | 15/01/2027 | 84°            | 0,45            | croissante   |
  | 22/01/2027 | 178°           | 1,00            | croissante   |
  | 29/01/2027 | 269°           | 0,51            | décroissante |

# Position de la lune
Quand l'application calcule la position de la lune le 15/01/2027 à ces heures
Alors les résultats respectent les tolérances :
  | heure | hauteur | direction |
  | 15h00 | 37°     | 55°       |
  | 21h00 | 33°     | 304°      |

# Soleil
Quand l'application calcule le lever et le coucher du soleil à ces dates
Alors les résultats respectent les tolérances :
  | date       | lever | coucher |
  | 15/01/2027 | 05h49 | 19h05   |
  | 21/06/2027 | 06h54 | 17h46   |

# Même résultat et aucun appel
Quand tous les calculs sont refaits avec les mêmes données
Alors chaque résultat non arrondi est strictement identique au premier
Quand tous les calculs sont refaits dans un processus réglé sur le fuseau de Paris
Alors chaque résultat non arrondi est encore strictement identique
Et aucun appel réseau n'est envoyé
```

## Données

| Élément | Valeur |
|---|---:|
| Angle de phase | 0° : nouvelle lune ; 90° : premier quartier ; 180° : pleine lune ; 270° : dernier quartier |
| Partie éclairée | de 0 (aucune) à 1 (toute la face visible) |
| Hauteur | angle au-dessus de l'horizon |
| Direction | angle depuis le nord, dans le sens des aiguilles d'une montre (90° : est) |
| Tolérance pour l'angle de phase | ± 5° |
| Tolérance pour la partie éclairée | ± 0,03, dans la limite de 0 à 1 |
| Tolérance pour la hauteur et la direction | ± 3° |
| Tolérance pour le lever et le coucher du soleil | ± 3 minutes |
| Lever et coucher du soleil | bord supérieur du soleil sur un horizon plat (centre à −0,833°) |
| Fuseaux des processus de test | UTC, puis `Europe/Paris` |

## Résultat attendu, calculé à la main

Ces valeurs ont été calculées avec les formules du livre *Astronomical Algorithms*
(Jean Meeus), sans `suncalc` : le test ne compare donc pas la bibliothèque à
elle-même. Les formules simplifiées de `suncalc`, reproduites à part, s'en écartent au plus de
2,2° pour l'angle de phase et la position de la lune, de 0,018 pour la partie
éclairée et de 1 min 15 s pour le soleil. Les tolérances sont un peu plus larges.
Elles sont à relire par l'équipe.

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Angles de phase | 5,2° ; 83,6° ; 177,5° ; 268,6° | longitude de la lune − longitude du soleil, vues depuis la Terre |
| Parties éclairées | 0,003 ; 0,445 ; 0,999 ; 0,512 | (1 − cosinus de l'écart entre la lune et le soleil) ÷ 2 |
| Évolution | croissante 3 fois, puis décroissante | angle inférieur, puis supérieur à 180° |
| Nouvelle lune | 08/01/2027 à 00h24 | 07/01 à 20h24 UTC + 4 h ; angle de 0° |
| Premier quartier | 16/01/2027 à 00h35 | 15/01 à 20h35 UTC + 4 h ; angle de 90° |
| Pleine lune | 22/01/2027 à 16h16 | 12h16 UTC + 4 h ; angle de 180° |
| Dernier quartier | 29/01/2027 à 14h55 | 10h55 UTC + 4 h ; angle de 270° |
| Hauteurs de la lune | 36,6° et 32,9° | position vue depuis le point choisi |
| Directions de la lune | 55,1° et 303,6° | nord-est, puis nord-ouest |
| Soleil, le 15/01/2027 | 05h49 min 29 s et 19h05 min 17 s | le centre du soleil est à −0,833° |
| Soleil, le 21/06/2027 | 06h54 min 03 s et 17h45 min 52 s | même règle |
| Appels réseau | 0 | calcul local |

Les quatre heures de phase servent seulement à vérifier les valeurs de référence.
Elles correspondent, à 1 minute près, à des heures publiées en ligne.

## Ce que ce cas ne vérifie pas

- la description de la méthode et sa référence dans le catalogue, couvertes par `CASE-METEO-06` ;
- l'utilisation du solunaire dans le classement des spots, couverte par `CASE-PECHE-02` ;
- le signalement d'une arrivée après le coucher du soleil, couvert par `CASE-CALC-04` ;
- les périodes favorables à la pêche, qui dépendent des règles de `SPEC-PECHE-02` ;
- l'effet du relief, qui peut cacher le soleil ou la lune ;
- la précision du calcul pour d'autres dates ou d'autres lieux ;
- l'arrondi et l'affichage des heures.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_37_lune_et_soleil_calcules_localement`
**Fichier :** server/tests/tests-unitaires/meteo/case-meteo-37.test.ts

## Revue du test automatisé

- [ ] Les valeurs attendues sont écrites dans le test ; elles ne sont pas produites par `suncalc`.
- [ ] Chaque résultat est comparé à la valeur non arrondie du calcul, avec la tolérance indiquée.
- [ ] Le test vérifie l'évolution de la lune, et pas seulement sa partie éclairée.
- [ ] Les angles sont convertis en degrés et la direction est mesurée depuis le nord avant la comparaison.
- [ ] Les dates sont fixes et contiennent le décalage UTC+4.
- [ ] Le lever et le coucher sont cherchés pour le jour de La Réunion, même si le lever a lieu la veille en UTC.
- [ ] Le test lance un processus en UTC et un autre avec le fuseau `Europe/Paris`.
- [ ] Les nouveaux calculs ne réutilisent aucun résultat gardé en mémoire.
- [ ] Le test échoue au moindre appel réseau.
- [ ] Le test échoue si les heures utilisent volontairement le fuseau de la machine.
- [ ] Le test échoue si la lune croissante et la lune décroissante sont volontairement confondues.
- [ ] Le test échoue si la latitude et la longitude sont volontairement inversées.
- [ ] Le test échoue si la direction est volontairement mesurée depuis le sud.
- [ ] Le nom du test contient `CASE_METEO_37`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
