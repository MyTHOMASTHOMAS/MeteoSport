# CASE-GPX-19 — Simplification sous le plafond de points, points clés conservés

**Spécification :** `SPEC-GPX-03`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Les montres n'acceptent qu'un nombre limité de points. Une trace trop longue est
simplifiée sous le plafond paramétré, dans la tolérance d'écart et la tolérance de
distance ; le départ, l'arrivée, le point de demi-tour et les jonctions restent des
points de la trace, et les points d'eau ne bougent pas. En cas de conflit, le plafond
prime et le dépassement des tolérances est signalé pour la recette (décision du
30/11/2026, `ADR-010` points 8 à 11). Si cette règle casse, la montre refuse le fichier,
ou la trace coupe une jonction et envoie l'utilisateur sur le mauvais sentier.

## Cas

```gherkin
Étant donné une tolérance d'écart de 10 m et une tolérance de distance de 2 %, fixées dans les paramètres du test
Et un aller simple sur S1 puis S2, de 9 points, de P0 (départ) à A (arrivée), avec la jonction J
Et un point d'eau E près du tracé
Quand la trace est simplifiée avec chacun des plafonds ci-dessous (cas 1 à 5)
  | n° | sortie       | plafond |
  | 1  | aller simple | 7       |
  | 2  | aller simple | 3       |
  | 3  | aller-retour | 7       |
  | 4  | aller simple | 2       |
  | 5  | aller simple | 9       |
Alors la trace obtenue est celle du tableau « Résultat attendu »
Et la position de E est inchangée dans ces cinq cas
Et un dépassement de la tolérance d'écart est signalé pour les cas 2 et 4 seulement

Étant donné un aller simple sur le sentier en lacets S9, de 9 points, de L0 à L8
Quand la trace est simplifiée avec un plafond de 7 (cas 6)
Alors la trace obtenue est L0, L8
Et un dépassement de la tolérance de distance est signalé, sans dépassement de la tolérance d'écart
Et la trace est remise

Quand le cas 1 est simplifié une seconde fois
Alors le résultat est identique
```

## Données

| Élément | Valeur |
|---|---:|
| Jeu de référence | `server/tests/jeux-reference/gpx/simplification-deux-sentiers.json` |
| Positions (mètres Est, Nord, depuis une origine en UTM 40 Sud ; stockées en WGS 84) | |
| S1 | P0 (0, 0) ; P1 (100, 3) ; P2 (200, −2) ; P3 (300, 4) ; J (400, 0) |
| S2 | J (400, 0) ; Q1 (500, 19) ; Q2 (600, 40) ; Q3 (700, 21) ; A (800, 0) |
| Points protégés | P0 (départ), J (jonction), A (arrivée ou demi-tour) |
| Point d'eau E | (300, 15) |
| S9, sentier en lacets (cas 6) | L0 (0, 0) ; L1 (10, 9) ; L2 (20, 0) ; L3 (30, 9) ; L4 (40, 0) ; L5 (50, 9) ; L6 (60, 0) ; L7 (70, 9) ; L8 (80, 0) |
| Tolérance d'écart | 10 m (hypothèse de la spec) |
| Tolérance de distance | 2 % (hypothèse de la spec) |

## Résultat attendu, calculé à la main

Écart d'un point : distance perpendiculaire au segment qui le remplace.

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Écarts sur S1, segment P0–J | 3 m, 2 m, 4 m | P1, P2, P3 contre la droite N = 0 : tous ≤ 10 m, supprimés |
| Écart de Q2, segment J–A | 40 m | Q2 contre la droite N = 0 : > 10 m, conservé |
| Écart de Q1, segment J–Q2 | 0,98 m | à E = 500, la droite J–Q2 passe à N = 20 ; Q1 est à N = 19 : 1 m vertical × 200 ÷ √(200² + 40²) = 200 ÷ 203,96 ≤ 10 m, supprimé |
| Écart de Q3, segment Q2–A | 0,98 m | à E = 700, la droite Q2–A passe à N = 20 ; Q3 est à N = 21 : même calcul, supprimé |
| **Cas 1** : trace | P0, J, Q2, A (4 points) | 9 > 7 : simplification à 10 m ; 4 ≤ 7 |
| Cas 1 : écart maximal effectif | 4 m | P3 |
| Longueur d'origine | 808,37 m | S1 : 100,045 + 100,125 + 100,180 + 100,080 = 400,430 ; S2 : 2 × (101,789 + 102,181) = 407,940 |
| Cas 1 : longueur simplifiée | 807,92 m | 400 + 2 × √(200² + 40²) = 400 + 2 × 203,961 |
| Cas 1 : écart de distance | 0,06 % | (808,37 − 807,92) ÷ 808,37 = 0,45 ÷ 808,37 |
| **Cas 2** : trace | P0, J, A (3 points) | à 10 m, 4 > 3 ; la tolérance est relevée au-delà de 40 m, Q2 est supprimé |
| Cas 2 : écart maximal effectif | 40 m | > 10 m : dépassement signalé, trace remise quand même |
| Cas 2 : écart de distance | 1,04 % | (808,37 − 800) ÷ 808,37 = 8,37 ÷ 808,37 ≤ 2 % |
| **Cas 3** : trace | P0, J, Q2, A, Q2, J, P0 (7 points) | aller visé à ⌊(7 + 1) ÷ 2⌋ = 4 points ; 2 × 4 − 1 = 7 ≤ 7 ; d'origine 2 × 9 − 1 = 17 > 7 |
| Cas 3 : occurrences de A | 1 | demi-tour non dupliqué |
| **Cas 4** : trace | P0, A (2 points) | points protégés (3) > 2 : départ et arrivée gardés, jonction J retirée en dernier recours |
| Cas 4 : écart maximal effectif | 40 m | Q2 contre P0–A : dépassement signalé |
| **Cas 5** : trace | les 9 points | 9 n'est pas supérieur à 9 : aucune simplification (cas limite 3) |
| **Cas 6** : trace | L0, L8 (2 points) | 9 > 7 ; écarts de L1, L3, L5, L7 = 9 m ≤ 10 m, ceux des points pairs = 0 : tous supprimés à la tolérance nominale |
| Cas 6 : écart maximal effectif | 9 m | ≤ 10 m : pas de dépassement d'écart |
| Cas 6 : longueur d'origine | 107,63 m | 8 × √(10² + 9²) = 8 × 13,454 |
| Cas 6 : écart de distance | 25,67 % | (107,63 − 80) ÷ 107,63 = 27,63 ÷ 107,63 > 2 % : dépassement signalé, trace remise |
| Position de E | (300, 15) dans les 5 premiers cas | les points d'eau ne sont pas des points de la trace |
| Dépassements signalés | écart : cas 2 et 4 ; distance : cas 6 | écart de distance ≤ 2 % dans les cas 1 à 5 |

## Ce que ce cas ne vérifie pas

- la conformité au schéma de la trace simplifiée, couverte par `CASE-GPX-16` (jeu de 50 km) ;
- l'écriture du dépassement dans le journal, faite par le service à partir de l'indicateur du moteur (`ADR-010`, point 11) ;
- les valeurs finales du plafond et des tolérances, arrêtées à la recette sur les appareils (`CASE-GPX-18`) ;
- l'import réel d'une trace simplifiée sur une montre, couvert par `CASE-GPX-18`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_GPX_19_simplification_sous_plafond_points_cles_conserves`
**Fichier :** server/tests/tests-unitaires/gpx/case-gpx-19.test.ts

## Revue du test automatisé

- [ ] Le test passe le plafond et les tolérances au moteur comme paramètres, sans valeur écrite dans le code du moteur.
- [ ] Le test construit les positions en mètres puis les convertit en WGS 84 dans le jeu de référence ; les comparaisons de longueur tolèrent 0,01 m.
- [ ] Le test vérifie la liste exacte des points conservés dans chaque cas, pas seulement leur nombre.
- [ ] Le test vérifie les indicateurs de dépassement (écart et distance) renvoyés par le moteur dans les six cas.
- [ ] Le test échoue si le cas 6 volontairement fait échouer la production au lieu de remettre la trace.
- [ ] Le test donne les entrées gelées (`Object.freeze` récursif) et compare deux exécutions du cas 1.
- [ ] Le test échoue si la jonction J est volontairement retirée de la liste des points protégés.
- [ ] Le test échoue si le plafond est volontairement ignoré quand il oblige à dépasser la tolérance.
- [ ] Le test échoue si la simplification se déclenche volontairement à un nombre de points égal au plafond.
- [ ] Le nom du test contient `CASE_GPX_19`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
