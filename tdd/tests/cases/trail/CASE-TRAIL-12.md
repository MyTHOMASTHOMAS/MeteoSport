# CASE-TRAIL-12 — Départ et arrivée non reliés : parcours proche proposé

**Spécification :** `SPEC-TRAIL-03`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Si aucun sentier officiel balisé ne relie le départ à l'arrivée, l'application le
dit et propose un parcours proche depuis le départ (`REQ-003`, `R-01`). Si cette
règle casse, elle peut inventer un passage entre deux réseaux de sentiers et
conduire l'utilisateur hors des sentiers balisés.

## Cas

```gherkin
Étant donné ces sentiers du référentiel, tous « facile » :
  | sentier | de  | à   | longueur | dénivelé positif |
  | S1      | A   | D   | 3 km     | 400 m            |
  | S2      | A   | E   | 3 km     | 400 m            |
  | S3      | A   | F   | 2 km     | 300 m            |
  | S4      | C   | G   | 2 km     | 100 m            |
Et aucune jonction entre « S4 » et les trois autres sentiers
Et ces distances à vol d'oiseau jusqu'à « C » : 4 km depuis « D », 1 km depuis « E » et 500 m depuis « F »

Quand l'utilisateur recherche un trajet de « A » à « C » avec un dénivelé accepté de 500 m
Alors aucun trajet choisi n'est construit jusqu'à « C »
Et la seule contrainte bloquante indique que « A » et « C » ne sont pas reliés par des sentiers officiels balisés
Et aucun dénivelé minimal nécessaire n'est indiqué
Et le parcours proche emprunte seulement « S2 », de « A » à « E »
```

## Données

| Élément | Valeur |
|---|---:|
| Jonction déclarée | `A`, commune à `S1`, `S2` et `S3` |
| Départ et arrivée saisis | exactement en `A` et en `C`, donc tous deux sur un sentier du référentiel |
| Dénivelé négatif | 0 m pour tous les sentiers |
| Critères | aller simple, dénivelé accepté de 500 m, sans difficulté maximale |
| Choix du parcours proche | départ conservé, puis dénivelé le plus proche sous la limite, puis proximité de l'arrivée |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Itinéraires entre `A` et `C`, sans filtre | 0 | aucune jonction commune entre les deux réseaux |
| Parcours proches possibles | `S1`, `S2` et `S3` | 400, 400 et 300 m ≤ 500 m |
| Écart avec le dénivelé accepté | 100, 100 et 200 m | 500 − 400, 500 − 400, 500 − 300 |
| Égalité entre `S1` et `S2` | `S2` est choisi | `E` est à 1 km de `C`, contre 4 km pour `D` |
| Dénivelé minimal nécessaire | aucun | aucun dénivelé ne permettrait de relier `A` et `C` |

## Ce que ce cas ne vérifie pas

- un départ ou une arrivée trop éloigné des sentiers, couvert par `CASE-TRAIL-39` ;
- l'absence de parcours proche, couverte par `CASE-TRAIL-13` ;
- deux sentiers qui se croisent sans jonction déclarée, couverts par `CASE-TRAIL-06` ;
- un parcours proche qui contient un sentier désactivé, couvert par `CASE-TRAIL-50` ;
- deux parcours proches encore à égalité après tous les critères, que les données du cas évitent ;
- l'affichage des contraintes, couvert par `CASE-TRAIL-65`, et leur formulation exacte.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_12_points_non_relies_avec_parcours_proche`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-12.test.ts

## Revue du test automatisé

- [ ] Le test appelle les moteurs avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Les positions des points respectent les trois distances à `C` données dans le cas.
- [ ] `A` et `C` sont bien sur des sentiers : la contrainte n'est donc pas « hors référentiel ».
- [ ] Le test vérifie que la liste contient seulement la contrainte « non reliés », sans dénivelé minimal.
- [ ] Le test vérifie les sentiers, le départ et la fin du parcours proche.
- [ ] `S1` et `S2` ont exactement le même dénivelé, et l'ordre des identifiants donnerait `S1`.
- [ ] `F` est le point le plus proche de `C`, mais le dénivelé de `S3` est plus éloigné de la limite.
- [ ] Le test échoue si un passage est volontairement ajouté entre les deux réseaux.
- [ ] Le test échoue si le parcours proche ne part volontairement pas de « A ».
- [ ] Le test échoue si la proximité de l'arrivée est volontairement ignorée ou passe avant le dénivelé.
- [ ] Le test échoue si le dénivelé accepté est volontairement ajouté aux contraintes.
- [ ] Le nom du test contient `CASE_TRAIL_12`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
