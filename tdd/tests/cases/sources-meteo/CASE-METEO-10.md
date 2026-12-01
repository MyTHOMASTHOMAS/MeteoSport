# CASE-METEO-10 — Aucune météo d'une zone voisine pour un point sans zone

**Spécification :** `SPEC-METEO-02`
**Critère d'acceptation :** `AC-4` ; cas limite 2
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

La météo d'un point de sentier ou d'un spot sans zone est indisponible. Elle n'est
jamais remplacée par celle d'une zone voisine (`REQ-103`, `R-07`). Si cette règle
casse, l'utilisateur peut préparer sa sortie avec la météo d'un autre lieu ou d'une
autre altitude, sans le savoir.

## Cas

```gherkin
Étant donné une seule zone, « Voisine » :
  | longitudes      | latitudes         | altitudes             |
  | 55,40° à 55,50° | −21,10° à −21,00° | en dessous de 1 500 m |
Et ses prévisions à jour pour les 3 jours, avec 22 °C et 4 mm de pluie à 09h00

# Portions de sentier
Quand l'application cherche la zone de ces portions, puis leur météo pour un passage à 09h00
Alors les résultats sont :
  | portion | longitude | latitude | altitude | zone    | météo        |
  | 1       | 55,450°   | −21,050° | 1 400 m  | Voisine | 22 °C, 4 mm  |
  | 2       | 55,501°   | −21,050° | 1 400 m  | aucune  | indisponible |
  | 3       | 55,450°   | −21,050° | 1 600 m  | aucune  | indisponible |

# Spots
Quand l'application prépare les prévisions sur 3 jours de ces spots
Alors les résultats sont :
  | spot | zone fournie | prévisions                          |
  | P1   | Voisine      | 3 jours, avec 22 °C et 4 mm à 09h00 |
  | P2   | aucune       | indisponibles                       |

# Éléments sans zone
Et les portions 2 et 3 et le spot « P2 » sont signalés comme hors des zones météo couvertes
Et leurs résultats ne contiennent ni valeur, ni date de mise à jour, ni nom de zone
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge fournie au calcul | 15/01/2027 à 08h00 (La Réunion, UTC+4) |
| Portions | position et altitude constantes sur chaque portion ; passage de 09h00 à 09h10 |
| Distance entre la portion 2 et la zone | environ 104 m |
| Prévisions de « Voisine » | mises à jour à 07h00, avec un âge maximal de 6 h |
| Autres heures de prévision | valeurs de test à jour |
| Zone des spots | fournie au calcul ; sa recherche est vérifiée par `CASE-METEO-38` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Portion 1 | zone « Voisine », 22 °C et 4 mm | 55,450° est entre 55,40° et 55,50° ; 1 400 < 1 500 |
| Portion 2 | aucune zone | 55,501° > 55,50° |
| Écart entre la portion 2 et la zone | environ 104 m | 0,001° × 111,3 km × cos(21,05°) |
| Portion 3 | aucune zone | 1 600 ≥ 1 500, même si la position est dans l'emprise |
| Éléments avec une météo | 2 sur 5 | portion 1 et `P1` |
| Éléments hors des zones couvertes | 3 sur 5 | portions 2 et 3, et `P2` |
| Valeurs, dates et noms de zone pour ces trois éléments | 0 | rien n'est emprunté à « Voisine » |

## Ce que ce cas ne vérifie pas

- la recherche de la zone sur une limite, couverte par `CASE-METEO-07` ;
- la recherche de la zone d'un spot dans la base, couverte par `CASE-METEO-38` ;
- la coupure d'un sentier à la sortie d'une zone, couverte par `CASE-METEO-39` ;
- le nom du sentier, de la portion ou du spot dans le message, couvert par `CASE-METEO-30`, et son affichage, couvert par `CASE-METEO-41` et `CASE-METEO-43` ;
- une zone connue dont les prévisions manquent, couverte par `CASE-METEO-13` et `CASE-METEO-18` ;
- l'effet sur une règle de sécurité, couvert par `CASE-TRAIL-45`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_10_pas_de_meteo_d_une_zone_voisine`
**Fichier :** server/tests/tests-unitaires/meteo/case-meteo-10.test.ts

## Revue du test automatisé

- [ ] Pour les portions, le test cherche d'abord la zone, puis utilise ce résultat pour obtenir la météo.
- [ ] Les prévisions de « Voisine » sont fournies pour toutes les portions et pour les deux spots.
- [ ] Le test vérifie les valeurs de la portion 1 et de `P1`, pour prouver que les prévisions sont bien utilisables.
- [ ] Pour les trois éléments sans zone, aucun champ ne contient une valeur, une date ou le nom « Voisine ».
- [ ] Une valeur absente n'est pas remplacée par 0.
- [ ] L'absence de zone est distincte d'une prévision absente ou périmée.
- [ ] Le test échoue si la zone la plus proche est volontairement utilisée pour la portion 2.
- [ ] Le test échoue si l'altitude est volontairement ignorée pour la portion 3.
- [ ] Le test échoue si l'unique zone est volontairement utilisée par défaut pour `P2`.
- [ ] Le nom du test contient `CASE_METEO_10`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
