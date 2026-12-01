# CASE-METEO-38 — Zone d'un spot selon sa position précise

**Spécification :** `SPEC-METEO-02`
**Critère d'acceptation :** `AC-1` (spots)
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Un spot utilise les prévisions et les vigilances de la zone qui contient sa position
précise (`REQ-032`, `REQ-108`, décision de l'équipe). Son secteur de pluie sert
seulement à estimer la clarté de l'eau. Comme un spot n'a pas d'altitude,
l'application utilise 0 m (`P-6`). Si cette règle casse, un pêcheur peut consulter
la météo d'un autre lieu ou ne pas voir une vigilance qui concerne son spot.

## Cas

```gherkin
Étant donné ces zones rectangulaires, bords compris :
  | zone   | longitudes      | latitudes         | altitudes           | température prévue à 09h00 |
  | a-haut | 55,40° à 55,50° | −21,10° à −21,00° | à partir de 500 m   | 15 °C                      |
  | b-est  | 55,50° à 55,60° | −21,10° à −21,00° | toutes              | 26 °C                      |
  | c-bas  | 55,40° à 55,50° | −21,10° à −21,00° | en dessous de 500 m | 24 °C                      |
  | d-mer  | 55,40° à 55,50° | −20,98° à −20,90° | en dessous de 0 m   | 20 °C                      |
  | e-cote | 55,40° à 55,50° | −20,98° à −20,90° | à partir de 0 m     | 28 °C                      |
Et une vigilance majeure seulement pour « b-est »
Et ces spots enregistrés dans la base :
  | spot | longitude | latitude | secteur de pluie |
  | P1   | 55,450°   | −21,050° | b-est            |
  | P2   | 55,500°   | −21,050° | c-bas            |
  | P3   | 55,550°   | −21,050° | c-bas            |
  | P4   | 55,600°   | −21,050° | aucun            |
  | P5   | 55,450°   | −20,950° | aucun            |
  | P6   | 55,601°   | −21,050° | b-est            |
Et l'horloge injectée fixée au 15/01/2027 à 08h00, heure de La Réunion
Et un utilisateur connecté

Quand il consulte les prévisions et les vigilances de chaque spot
Alors les résultats sont :
  | spot | zone   | température à 09h00 | vigilance majeure affichée |
  | P1   | c-bas  | 24 °C               | non                        |
  | P2   | b-est  | 26 °C               | oui                        |
  | P3   | b-est  | 26 °C               | oui                        |
  | P4   | b-est  | 26 °C               | oui                        |
  | P5   | e-cote | 28 °C               | non                        |
  | P6   | aucune | indisponible        | non                        |
Et pour « P6 », l'absence de vigilance n'est pas confirmée
Et aucune valeur de « b-est » n'est utilisée pour « P6 »

Quand les mêmes zones sont enregistrées dans l'ordre inverse, puis l'application redémarrée
Alors les six résultats restent identiques
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 08h00 (La Réunion, UTC+4) |
| Altitude utilisée pour les spots | 0 m (`P-6`) |
| Limites d'altitude | limite basse incluse, limite haute exclue |
| Zones | fictives et valides, sans chevauchement |
| Prévisions et vigilances | sources simulées disponibles ; données mises à jour à 07h00 |
| Âges maximaux | 6 h pour les prévisions et les vigilances (paramètres de test) |
| Vigilances simulées | données pour chaque zone, seulement pour ce test |
| Base de données | PostGIS (`db-test`) ; les spots gardent les mêmes positions |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| `P1` | `c-bas` | 0 m est en dessous de 500 m ; son secteur de pluie `b-est` n'est pas utilisé |
| `P2` | `b-est` | sur la frontière ; `a-haut` est exclue à 0 m, puis `b-est` vient avant `c-bas` |
| `P3` | `b-est` | 55,550° est entre 55,50° et 55,60° ; son secteur de pluie `c-bas` n'est pas utilisé |
| `P4` | `b-est` | il est sur le bord extérieur, à 55,600° |
| `P5` | `e-cote` | 0 m fait partie de `e-cote`, mais pas de `d-mer` |
| `P6` | aucune zone | 55,601° > 55,60° |
| Spots avec la vigilance majeure | 3 sur 6 | `P2`, `P3` et `P4` |
| Spots avec une température | 5 sur 6 | tous, sauf `P6` |
| Absence de vigilance confirmée | 2 sur 6 | `P1` et `P5` ; la source est disponible et leurs données sont à jour |

## Ce que ce cas ne vérifie pas

- la zone des points d'un sentier, couverte par `CASE-METEO-07` ;
- la clarté de l'eau à partir du secteur de pluie, couverte par `CASE-PECHE-02` ;
- les 3 jours et la date des prévisions, couverts par `CASE-METEO-11` et `CASE-METEO-12`, et la page complète du spot, couverte par `CASE-PECHE-03` ;
- les vigilances pendant une panne, couvertes par `CASE-METEO-46` ;
- le nom de `P6` dans le message, couvert par `CASE-METEO-30` ;
- un spot à l'intérieur de l'île : son altitude doit être fournie avant de l'utiliser (`P-6`) ;
- les zones réelles des vigilances, qui dépendent de la source choisie.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_38_zone_du_spot_selon_sa_position`
**Fichier :** server/tests/tests-integration/meteo/case-meteo-38.test.ts

## Revue du test automatisé

- [ ] Les spots et les zones sont lus dans la vraie base de test PostGIS ; la recherche de zone n'est pas simulée.
- [ ] Le test vérifie la zone, la température et la vigilance des six spots.
- [ ] Les spots `P2` et `P4` ont exactement la même longitude que la frontière ou le bord.
- [ ] Le test recharge les zones dans l'ordre inverse, sans garder les anciens rattachements.
- [ ] Pour `P6`, aucune température, vigilance ou date de « b-est » n'est renvoyée.
- [ ] Le test distingue une absence de vigilance confirmée (`P1` et `P5`) d'une information indisponible (`P6`).
- [ ] Le test échoue si le secteur de pluie est volontairement utilisé pour `P1`, `P3` ou `P6`.
- [ ] Le test échoue si `P2` ou `P4` n'a volontairement aucune zone.
- [ ] Le test échoue si l'altitude est volontairement ignorée pour `P2`.
- [ ] Le test échoue si 0 m est volontairement rattaché à `d-mer`.
- [ ] Le test échoue si la zone la plus proche est volontairement utilisée pour `P6`.
- [ ] Le test échoue si les prévisions et les vigilances utilisent volontairement des zones différentes.
- [ ] Le nom du test contient `CASE_METEO_38`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
