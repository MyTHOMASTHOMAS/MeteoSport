# CASE-TRAIL-38 — Toutes les contraintes bloquantes indiquées

**Spécification :** `SPEC-TRAIL-03`
**Critère d'acceptation :** `AC-4` ; cas limite 1
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Quand plusieurs contraintes empêchent de construire un itinéraire, l'application
les indique toutes (`REQ-003`). Si cette règle casse, l'utilisateur corrige un
critère, puis découvre que sa recherche est toujours bloquée. Si changer le
dénivelé **ou** la difficulté suffit, les deux sont indiqués (décision `P-3`). Si
changer un seul des deux suffit, seul celui-ci est indiqué. Le dénivelé minimal
suit la décision `P-4`. Si les deux points sont hors référentiel, la décision `P-5`
exclut tout parcours proche.

## Cas

```gherkin
# Dénivelé et difficulté
Étant donné ces réseaux, testés séparément, où « S1 » et « S2 » vont directement de « A » à « B » :
  | n° | S1                   | S2                   |
  | 1  | 1 800 m, « difficile » | absent               |
  | 2  | 800 m, « difficile »   | 1 800 m, « moyen »     |
  | 3  | 1 800 m, « difficile » | 2 200 m, « moyen »     |
  | 4  | 800 m, « difficile »   | 1 800 m, « difficile » |
Et dans chaque réseau, « S9 » va de « A » à « N », avec 900 m de dénivelé positif et la cotation « moyen »

Quand l'utilisateur recherche un trajet de « A » à « B », avec un dénivelé accepté de 1 000 m et la difficulté maximale « moyen »
Alors aucun trajet choisi n'est construit jusqu'à « B »
Et les contraintes bloquantes et le dénivelé minimal sont :
  | n° | contraintes bloquantes                     | dénivelé minimal nécessaire |
  | 1  | dénivelé accepté et difficulté maximale    | 1 800 m                     |
  | 2  | dénivelé accepté et difficulté maximale    | 1 800 m                     |
  | 3  | dénivelé accepté seulement                 | 2 200 m                     |
  | 4  | difficulté maximale seulement              | aucun                       |
Et le parcours proche emprunte « S9 » dans les quatre réseaux

# Départ et arrivée hors référentiel
Étant donné un départ et une arrivée tous deux trop éloignés des sentiers du réseau 1
Quand l'utilisateur recherche un trajet entre ces deux points
Alors les deux contraintes « départ hors référentiel » et « arrivée hors référentiel » sont indiquées
Et aucun parcours proche n'est proposé
```

## Données

| Élément | Valeur |
|---|---:|
| Échelle de cotation de test | « facile » < « moyen » < « difficile » |
| Longueurs de `S1`, `S2` et `S9` | 6 km, 8 km et 5 km |
| Valeurs en mètres | dénivelé positif ; dénivelé négatif de 0 m pour tous les sentiers |
| Jonctions déclarées | `A` pour tous les sentiers, `B` pour `S1` et `S2` |
| Type de sortie | aller simple |
| Distance maximale entre un point saisi et un sentier | 200 m (paramètre de test) |
| Départ et arrivée hors référentiel | chacun à 1 km du sentier le plus proche |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Réseau 1 | les deux, minimum de 1 800 m | changer un seul critère ne suffit pas : `S1` dépasse les deux limites ; minimum calculé sans le filtre de difficulté (`P-4`) |
| Réseau 2 | les deux, minimum de 1 800 m | accepter 1 800 m permet `S2` ; accepter « difficile » permet `S1` ; minimum calculé avec la difficulté saisie (`P-4`) |
| Réseau 3 | dénivelé seul, minimum de 2 200 m | accepter 2 200 m permet `S2` ; accepter « difficile » ne suffit pas, car 1 800 > 1 000 pour `S1` |
| Réseau 4 | difficulté seule, sans minimum | accepter « difficile » permet `S1` (800 ≤ 1 000) ; aucun autre dénivelé ne suffit |
| Parcours proche | `S9` dans les quatre réseaux | 900 ≤ 1 000, « moyen » ≤ « moyen » : seul sentier conforme |
| Points hors référentiel | 2 contraintes, aucun parcours proche | 1 km > 200 m pour les deux points ; pas de point de départ utilisable (`P-5`) |

## Ce que ce cas ne vérifie pas

- le dénivelé bloquant sans filtre de difficulté et le choix du parcours proche, couverts par `CASE-TRAIL-11` ;
- la difficulté seule et le choix du parcours proche, couverts par `CASE-TRAIL-40` ;
- deux points non reliés, couverts par `CASE-TRAIL-12` ;
- un seul point hors référentiel et la distance limite, couverts par `CASE-TRAIL-39` ;
- l'affichage de toutes les contraintes, couvert par `CASE-TRAIL-65` ;
- la combinaison « points non reliés » et dénivelé ou difficulté : sans liaison, aucun dénivelé ni difficulté ne peut être comparé ;
- l'ordre d'affichage et la formulation exacte des contraintes.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_38_toutes_les_contraintes_indiquees`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-38.test.ts

## Revue du test automatisé

- [ ] Le test appelle les moteurs avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test construit les quatre réseaux séparément et ajoute `S9` à chacun.
- [ ] Le test compare toutes les contraintes renvoyées, sans dépendre de leur ordre.
- [ ] Le test vérifie le minimum exact, ou son absence dans le réseau 4.
- [ ] Les réseaux 3 et 4 prouvent que les deux contraintes ne sont pas toujours indiquées ensemble.
- [ ] Dans le réseau 3, le test distingue le minimum attendu (2 200 m) des 1 800 m de `S1`, trop difficile.
- [ ] Le test vérifie que le parcours proche respecte les deux limites.
- [ ] Pour les points hors référentiel, le test vérifie les deux contraintes et l'absence de tracé.
- [ ] Le test échoue si la recherche s'arrête volontairement à la première contrainte trouvée.
- [ ] Le test échoue si une contrainte est volontairement ignorée quand changer l'autre suffit (réseau 2).
- [ ] Le test échoue si le minimum est volontairement toujours calculé avec la difficulté saisie, ou toujours sans elle.
- [ ] Le nom du test contient `CASE_TRAIL_38`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
