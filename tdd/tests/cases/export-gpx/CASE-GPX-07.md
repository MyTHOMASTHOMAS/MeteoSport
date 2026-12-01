# CASE-GPX-07 — La trace suit le tracé validé sentier par sentier, sans tronçon inventé

**Spécification :** `SPEC-GPX-02`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Sur le terrain, sans réseau, la montre ne suit que la trace du fichier (contrainte 6).
Cette trace doit reprendre le tracé validé sentier par sentier, dans l'ordre et dans le
sens du parcours, sans aucun tronçon hors du référentiel (`R-01`). Si cette règle casse,
la montre guide l'utilisateur dans le mauvais sens sur un sentier, saute une jonction ou
trace une ligne droite vers le lieu saisi, à travers un relief infranchissable.

## Cas

```gherkin
Étant donné un tracé validé en aller simple qui emprunte S1 dans son sens d'enregistrement, puis S2 en sens inverse
Et S1 enregistré de a1 à a3
Et S2 enregistré de c1 à c3, c3 étant le même point que a3 (jonction J1)
Et le lieu de départ saisi « La Possession », à 1 200 m de a1
Et un plafond de points de 500, non atteint
Quand le document GPX est produit
Alors il contient une seule trace et un seul segment
Et les points de la trace sont, dans l'ordre : a1, a2, a3, c2, c1
Et chaque point a exactement la position du point du référentiel correspondant
Et aucun point ne se trouve hors des géométries de S1 et S2

Étant donné le même tracé, dont le départ est projeté au milieu du segment a1–a2, au point d0
Quand le document GPX est produit
Alors les points de la trace sont, dans l'ordre : d0, a2, a3, c2, c1
Et d0 se trouve sur le segment a1–a2 du référentiel
Et a1 n'appartient pas à la trace
```

## Données

| Élément | Valeur |
|---|---:|
| Jeu de référence | `server/tests/jeux-reference/gpx/aller-simple-deux-sentiers.json` |
| S1, sens d'enregistrement | a1 → a2 → a3 |
| S2, sens d'enregistrement | c1 → c2 → c3 (c3 = a3 = J1) |
| Sens de parcours de S2 dans le tracé | inverse (de c3 vers c1) |
| Positions (mètres Est, Nord, depuis une origine en UTM 40 Sud ; stockées en WGS 84) | a1 (0, 0) ; a2 (150, 40) ; a3 (300, 0) ; c2 (450, 60) ; c1 (600, 0) |
| Lieu de départ saisi | « La Possession », 1 200 m à l'ouest de a1 |
| Départ projeté de la seconde situation | d0 (75, 20), milieu du segment a1–a2 (projection sur l'arête, `ADR-010` point 1) |
| Plafond de points | 500 |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Traces (`trk`) | 1 | une seule trace (décision du 30/11/2026) |
| Segments (`trkseg`) | 1 | trace continue |
| Points de la trace | 5 | 3 (S1) + 3 (S2) − 1 (J1 partagé, non dupliqué) |
| Ordre des points | a1, a2, a3, c2, c1 | S1 à l'endroit, puis S2 à l'envers depuis J1 |
| Premier point | a1 | le départ est sur le référentiel, pas au lieu saisi (`R-01`) |
| Points hors du référentiel | 0 | aucun segment ajouté vers « La Possession » |
| Points du référentiel absents | 0 | 5 points sous le plafond de 500 : aucune simplification |
| Trace avec départ projeté | d0, a2, a3, c2, c1 | d0 = a1 + 0,5 × (a2 − a1) = (75, 20) ; a1 est avant le départ |
| Distance de d0 au segment a1–a2 | 0 m | d0 est sur la géométrie du référentiel (`R-01`) |

## Ce que ce cas ne vérifie pas

- l'aller-retour, couvert par `CASE-GPX-08` ;
- les altitudes, couvertes par `CASE-GPX-09` ;
- la simplification d'une trace au-delà du plafond, couverte par `CASE-GPX-19` ;
- le fait que le serveur exporte bien le tracé validé de la session, couvert par `CASE-GPX-01` ;
- le calcul de l'itinéraire lui-même, couvert par le domaine `TRAIL`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_GPX_07_trace_suit_trace_valide_sans_troncon_invente`
**Fichier :** server/tests/tests-unitaires/gpx/case-gpx-07.test.ts

## Revue du test automatisé

- [ ] Le test lit le jeu de référence et appelle le moteur du document GPX, sans base ni réseau.
- [ ] Le test compare les positions à celles du jeu sans arrondi, sauf d0, dont il vérifie la distance au segment a1–a2 à 0,01 m près.
- [ ] Le test vérifie l'ordre complet des 5 points, pas seulement le premier et le dernier.
- [ ] Le test donne les entrées gelées (`Object.freeze` récursif, `ADR-011`, point 2 bis).
- [ ] Le test échoue si le sens de parcours de S2 est volontairement ignoré.
- [ ] Le test échoue si la jonction J1 est volontairement dupliquée.
- [ ] Le test échoue si un point du lieu saisi est volontairement ajouté en tête de trace.
- [ ] Le nom du test contient `CASE_GPX_07`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
