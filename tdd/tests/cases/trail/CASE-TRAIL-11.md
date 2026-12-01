# CASE-TRAIL-11 — Dénivelé insuffisant : minimum et parcours proche indiqués

**Spécification :** `SPEC-TRAIL-03`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Si le dénivelé accepté est trop faible, l'application le dit et propose un parcours
proche réalisable (`REQ-003`). Elle indique aussi le dénivelé minimal nécessaire,
par décision de l'équipe. Si cette règle casse, l'utilisateur ne sait pas quel
critère changer, ou reçoit un parcours qui dépasse encore sa limite.

## Cas

```gherkin
Étant donné ces sentiers du référentiel, tous « facile » :
  | sentier | de  | à   | longueur | dénivelé positif | dénivelé négatif |
  | S1      | A   | M   | 3 km     | 900 m            | 100 m            |
  | S2      | M   | B   | 4 km     | 900 m            | 200 m            |
  | S3      | A   | N   | 5 km     | 950 m            | 150 m            |
  | S4      | A   | P   | 2 km     | 1 100 m          | 200 m            |
  | S5      | A   | B   | 3 km     | 2 000 m          | 300 m            |
Et « M » plus proche de « B » que « N » et « P »

# Aller simple
Quand l'utilisateur recherche un trajet de « A » à « B » avec un dénivelé accepté de 1 000 m
Alors aucun trajet choisi n'est construit jusqu'à « B »
Et la seule contrainte bloquante est le dénivelé accepté
Et le dénivelé minimal nécessaire est de 1 800 m
Et le parcours proche emprunte « S3 » jusqu'à « N », avec 950 m de dénivelé positif

# Aller-retour
Quand l'utilisateur fait la même recherche en aller-retour, avec un dénivelé accepté de 2 000 m
Alors aucun trajet choisi n'est construit jusqu'à « B »
Et la seule contrainte bloquante est le dénivelé accepté
Et le dénivelé minimal nécessaire est de 2 100 m
Et le parcours proche emprunte « S4 » jusqu'à « P » et retour, avec 1 300 m de dénivelé positif
```

## Données

| Élément | Valeur |
|---|---:|
| Dénivelés du tableau | donnés dans le sens de l'aller |
| Jonctions déclarées | `A` (`S1`, `S3`, `S4` et `S5`), `M` (`S1` et `S2`), `B` (`S2` et `S5`) |
| Difficulté maximale | aucune |
| Choix du parcours proche | départ conservé, puis dénivelé le plus proche sous la limite, puis proximité de l'arrivée |
| Distances entre l'arrivée « B » et `M`, `N`, `P` | 1 km, 4 km et 4,5 km à vol d'oiseau |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Minimum en aller simple | 1 800 m | `S1` + `S2` : 900 + 900, et non 2 000 m par `S5`, plus court |
| Parcours proches possibles en aller simple | `S3` et `S1` | 950 ≤ 1 000 et 900 ≤ 1 000 ; `S4` dépasse la limite |
| Parcours proche en aller simple | `S3`, 950 m | à 50 m de la limite, contre 100 m pour `S1`, même si `M` est plus proche de `B` |
| Minimum en aller-retour | 2 100 m | 1 800 + (100 + 200) ; par `S5` : 2 000 + 300 = 2 300 m |
| Aller-retour sur `S1`, `S3` et `S4` | 1 000, 1 100 et 1 300 m | 900 + 100, 950 + 150, 1 100 + 200 |
| Parcours proche en aller-retour | `S4`, 1 300 m | dénivelé le plus proche sous 2 000 m |

## Ce que ce cas ne vérifie pas

- le dénivelé bloquant en même temps que la difficulté, couvert par `CASE-TRAIL-38` ;
- la difficulté seule, couverte par `CASE-TRAIL-40` ;
- l'absence de parcours proche, couverte par `CASE-TRAIL-13` ;
- le départage de deux parcours proches au même dénivelé, couvert par `CASE-TRAIL-12` ;
- les états et les alertes du parcours proche, couverts par `CASE-TRAIL-50` ;
- l'affichage de la contrainte, du minimum et du parcours proche, couvert par `CASE-TRAIL-65` ;
- la formulation exacte des messages.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_11_denivele_insuffisant_avec_parcours_proche`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-11.test.ts

## Revue du test automatisé

- [ ] Le test appelle les moteurs avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Les positions des points respectent les distances à « B » données dans le cas.
- [ ] Le test vérifie la liste complète des contraintes, et pas seulement la présence du dénivelé.
- [ ] Le test vérifie que le minimum est un nombre exact, calculé sur toute la sortie.
- [ ] Le test distingue le parcours proche d'un trajet construit jusqu'à « B ».
- [ ] Le test vérifie les sentiers, la fin et le dénivelé de chaque parcours proche.
- [ ] Le test échoue si le minimum vient volontairement de l'itinéraire le plus court (`S5`).
- [ ] Le test échoue si le dénivelé positif du retour est volontairement ignoré.
- [ ] Le test échoue si le parcours proche dépasse volontairement la limite.
- [ ] Le test échoue si la proximité de « B » passe volontairement avant le dénivelé.
- [ ] Le nom du test contient `CASE_TRAIL_11`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
