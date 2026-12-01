# CASE-GPX-09 — Altitude du référentiel sur chaque point, jamais supposée

**Spécification :** `SPEC-GPX-02`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

L'altitude de chaque point permet à la montre d'afficher le dénivelé restant. Elle
doit venir du référentiel, sans retouche. Un point dont le référentiel ne donne pas
l'altitude est exporté sans altitude : l'application ne la suppose jamais, ni à zéro ni
par interpolation (filet défensif aligné sur `SPEC-CALC-01` cas limite 5). Si cette règle
casse, la montre affiche un dénivelé faux, ou une altitude inventée passe pour une donnée
du référentiel.

## Cas

```gherkin
Étant donné un tracé validé en aller simple sur le sentier S8, de p1 à p5
Et les altitudes du référentiel : p1 1 203,4 m ; p2 1 251,0 m ; p3 sans altitude ; p4 1 348,7 m ; p5 1 402,2 m
Quand le document GPX est produit
Alors les points p1, p2, p4 et p5 portent exactement l'altitude du référentiel
Et le point p3 ne porte aucune altitude
Et aucun point ne porte une altitude de 0 m ou de 1 299,85 m
```

## Données

| Élément | Valeur |
|---|---:|
| Jeu de référence | `server/tests/jeux-reference/gpx/point-sans-altitude.json` |
| Sentier S8 | 5 points, p1 à p5 |
| Altitude de p1 | 1 203,4 m |
| Altitude de p2 | 1 251,0 m |
| Altitude de p3 | absente du référentiel |
| Altitude de p4 | 1 348,7 m |
| Altitude de p5 | 1 402,2 m |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Points avec une altitude | 4 sur 5 | p1, p2, p4 et p5 |
| Points sans altitude (`ele` absent) | 1 | p3 |
| Altitude de p4 dans le document | 1 348,7 m | reprise du référentiel |
| Altitude interpolée qui ne doit pas apparaître pour p3 | 1 299,85 m | (1 251,0 + 1 348,7) / 2 |
| Altitude nulle | 0 occurrence | aucune altitude par défaut |

## Ce que ce cas ne vérifie pas

- la conformité au schéma d'un fichier avec un point sans altitude, couverte par `CASE-GPX-16` ;
- le refus à l'import d'un sentier sans altitude, couvert par le domaine `REF` (`SPEC-REF-04` `AC-7`) ;
- l'altitude des points de passage des points d'eau, que la spec ne demande pas.

---

## Test automatisé

**Nom attendu :**
`test_CASE_GPX_09_altitude_du_referentiel_jamais_supposee`
**Fichier :** server/tests/tests-unitaires/gpx/case-gpx-09.test.ts

## Revue du test automatisé

- [ ] Le test lit le jeu de référence et appelle le moteur du document GPX, sans base ni réseau.
- [ ] Le test vérifie l'absence du champ d'altitude pour p3, et pas seulement une valeur vide.
- [ ] Le test compare les altitudes sans arrondi.
- [ ] Le test échoue si l'altitude manquante est volontairement remplacée par 0.
- [ ] Le test échoue si l'altitude manquante est volontairement interpolée entre ses voisines.
- [ ] Le nom du test contient `CASE_GPX_09`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
