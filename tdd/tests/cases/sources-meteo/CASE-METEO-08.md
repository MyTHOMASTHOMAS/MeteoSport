# CASE-METEO-08 — Nouveau découpage appliqué au redémarrage

**Spécification :** `SPEC-METEO-02`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

L'équipe peut changer les limites des zones météo dans le paramétrage, puis
redémarrer l'application, sans modifier son code (`REQ-108`, contrainte 7). Chaque
zone modifiée reçoit un nouvel identifiant (`P-13`). Si cette règle casse, les
sentiers et les spots gardent leur ancienne zone et affichent la météo d'un autre
lieu.

## Cas

```gherkin
Étant donné un premier découpage, avec une limite d'altitude à 1 500 m et une frontière à 55,50° :
  | zone    | longitudes      | latitudes         | altitudes             | température prévue |
  | bas-1   | 55,40° à 55,60° | −21,10° à −21,00° | en dessous de 1 500 m | 24 °C              |
  | haut-1  | 55,40° à 55,60° | −21,10° à −21,00° | à partir de 1 500 m   | 15 °C              |
  | ouest-1 | 55,40° à 55,50° | −21,00° à −20,90° | toutes                | 28 °C              |
  | est-1   | 55,50° à 55,60° | −21,00° à −20,90° | toutes                | 26 °C              |
Et un second découpage, avec une limite d'altitude à 1 300 m et une frontière à 55,45° :
  | zone    | longitudes      | latitudes         | altitudes             | température prévue |
  | bas-2   | 55,40° à 55,60° | −21,10° à −21,00° | en dessous de 1 300 m | 23 °C              |
  | haut-2  | 55,40° à 55,60° | −21,10° à −21,00° | à partir de 1 300 m   | 14 °C              |
  | ouest-2 | 55,40° à 55,45° | −21,00° à −20,90° | toutes                | 27 °C              |
  | est-2   | 55,45° à 55,60° | −21,00° à −20,90° | toutes                | 25 °C              |
Et les sentiers « S1 », à 1 400 m, et « S2 », à 1 000 m, entièrement dans les zones « bas » et « haut »
Et les spots « P1 », à la longitude 55,48°, et « P2 », à 55,42°, tous deux à la latitude −20,95°
Et l'horloge injectée fixée au 15/01/2027 à 08h00, heure de La Réunion
Et un utilisateur connecté

Quand il consulte la météo de « S1 », « S2 », « P1 » et « P2 » à chaque étape
Alors les températures prévues à 09h00 sont :
  | étape                                                                               | S1    | S2    | P1    | P2    |
  | 1. l'application est démarrée avec le premier découpage, puis une collecte a lieu   | 24 °C | 24 °C | 28 °C | 28 °C |
  | 2. le fichier contient le second découpage, mais l'application n'est pas redémarrée | 24 °C | 24 °C | 28 °C | 28 °C |
  | 3. l'application est redémarrée, puis une collecte a lieu                           | 14 °C | 23 °C | 25 °C | 27 °C |
Et le code de l'application est le même aux trois étapes
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 08h00 (La Réunion, UTC+4) |
| Découpages | valides et fictifs ; les longitudes et les latitudes ne correspondent pas aux vraies zones |
| Identifiants | différents dans les deux découpages, car toutes les zones ont changé (`P-13`) |
| Altitudes de `S1` et de `S2` | constantes sur tout le tracé |
| Météo des sentiers | heure de passage entre 09h00 et 09h59 pour chaque sentier |
| Altitude utilisée pour les spots | 0 m (`P-6`), sans effet ici |
| Secteur de pluie et critères de sécurité | aucun spot ni sentier ne désigne une zone |
| Prévisions | source simulée, mises à jour à 08h00, avec un âge maximal de 6 h |
| Base de données | la même aux trois étapes ; les sentiers et les spots ne sont pas importés de nouveau |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| `S1`, étapes 1 et 2 | 24 °C, zone `bas-1` | 1 400 < 1 500 |
| `S1`, étape 3 | 14 °C, zone `haut-2` | 1 400 ≥ 1 300 |
| `S2`, étapes 1 et 2 | 24 °C, zone `bas-1` | 1 000 < 1 500 |
| `S2`, étape 3 | 23 °C, zone `bas-2` | 1 000 < 1 300 |
| `P1`, étapes 1 et 2 | 28 °C, zone `ouest-1` | 55,48 < 55,50 |
| `P1`, étape 3 | 25 °C, zone `est-2` | 55,48 > 55,45 |
| `P2`, étapes 1 et 2 | 28 °C, zone `ouest-1` | 55,42 < 55,50 |
| `P2`, étape 3 | 27 °C, zone `ouest-2` | 55,42 < 55,45 |
| Valeurs d'un ancien identifiant à l'étape 3 | 0 | les quatre zones ont été remplacées |

## Ce que ce cas ne vérifie pas

- les autres paramètres modifiés sans changer le code, couverts par `CASE-ARCH-16` ;
- un découpage refusé au démarrage, couvert par `CASE-METEO-09` et `CASE-ARCH-17` ;
- une zone retirée, mais encore désignée, couverte par `CASE-METEO-33` et `CASE-ARCH-18` ;
- un point exactement sur une limite, couvert par `CASE-METEO-07` et `CASE-METEO-38` ;
- l'historique des pluies après le changement, couvert par `CASE-METEO-42` ;
- le choix du nouvel identifiant, fait par l'équipe pendant le déploiement et non contrôlé par l'application (`P-13`).

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_08_nouveau_decoupage_au_redemarrage`
**Fichier :** server/tests/tests-integration/meteo/case-meteo-08.test.ts

## Revue du test automatisé

- [ ] Le test modifie seulement le fichier de paramétrage du découpage, puis recrée l'application.
- [ ] Les sentiers, les spots et la base restent les mêmes aux trois étapes.
- [ ] À l'étape 2, le test consulte de nouveau la météo avant le redémarrage.
- [ ] À l'étape 3, la collecte reçoit les prévisions des quatre nouvelles zones avant la consultation.
- [ ] Chaque zone a une température différente dans les deux découpages.
- [ ] Le test vérifie la température des quatre éléments à chaque étape, et pas seulement de ceux qui changent de type de zone.
- [ ] Le test utilise l'horloge injectée et une source simulée, sans internet ni attente réelle.
- [ ] Le test échoue si la limite de 1 500 m ou la frontière de 55,50° est volontairement écrite dans le code.
- [ ] Le test échoue si l'ancien rattachement d'un sentier ou d'un spot est volontairement gardé après le redémarrage.
- [ ] Le test échoue si le nouveau découpage est volontairement appliqué avant le redémarrage.
- [ ] Le nom du test contient `CASE_METEO_08`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
