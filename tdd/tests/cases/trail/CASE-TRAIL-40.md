# CASE-TRAIL-40 — Difficulté maximale trop basse : parcours proche proposé

**Spécification :** `SPEC-TRAIL-03`
**Critère d'acceptation :** `AC-6`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Si tous les itinéraires sont trop difficiles, l'application indique que la
difficulté maximale bloque la recherche et propose un parcours proche (`REQ-003`).
Ce filtre, tiré de `REQ-008`, est une décision de l'équipe. Si cette règle casse,
l'utilisateur ne sait pas quel critère changer, ou reçoit un parcours trop
difficile pour lui.

## Cas

```gherkin
Étant donné ces sentiers du référentiel :
  | sentier | de  | à   | longueur | dénivelé positif | cotation  |
  | S1      | A   | B   | 4 km     | 800 m            | difficile |
  | S2      | A   | N   | 5 km     | 600 m            | moyen     |
  | S3      | A   | P   | 3 km     | 900 m            | difficile |
  | S4      | A   | Q   | 3 km     | 500 m            | facile    |

Quand l'utilisateur recherche un trajet de « A » à « B », avec un dénivelé accepté de 1 000 m et la difficulté maximale « moyen »
Alors aucun trajet choisi n'est construit jusqu'à « B »
Et la seule contrainte bloquante est la difficulté maximale
Et aucun dénivelé minimal nécessaire n'est indiqué
Et le parcours proche emprunte « S2 » jusqu'à « N »

# Le réseau permet bien un trajet plus difficile
Quand l'utilisateur refait cette recherche avec la difficulté maximale « difficile »
Alors le trajet choisi emprunte « S1 » jusqu'à « B »
Et aucune contrainte bloquante n'est indiquée
```

## Données

| Élément | Valeur |
|---|---:|
| Échelle de cotation de test | « facile » < « moyen » < « difficile » |
| Dénivelé négatif | 0 m pour tous les sentiers |
| Jonction déclarée | `A`, commune aux quatre sentiers |
| Type de sortie | aller simple |
| Choix du parcours proche | départ conservé, puis dénivelé le plus proche sous la limite, puis proximité de l'arrivée |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Contrainte bloquante | difficulté seulement | pour `S1` : 800 ≤ 1 000, mais « difficile » > « moyen » |
| Parcours proches possibles | `S2` et `S4` | « moyen » et « facile » respectent la limite ; `S3` est trop difficile |
| Parcours proche choisi | `S2`, 600 m | à 400 m du dénivelé accepté, contre 500 m pour `S4` |
| Parcours par `S3` | écarté | ses 900 m sont plus proches de la limite, mais il est « difficile » |
| Recherche avec « difficile » | `S1`, 4 km | « difficile » ≤ « difficile » et 800 ≤ 1 000 |

## Ce que ce cas ne vérifie pas

- la difficulté bloquante en même temps que le dénivelé, couverte par `CASE-TRAIL-38` ;
- l'absence de parcours proche, couverte par `CASE-TRAIL-13` ;
- la difficulté maximale appliquée à un trajet valide, couverte par `CASE-TRAIL-07` ;
- l'affichage de la contrainte et du parcours proche, couvert par `CASE-TRAIL-65` ;
- un sentier sans cotation, que la spec ne définit pas pour ce filtre ;
- l'échelle officielle de cotation et la formulation exacte du message.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_40_difficulte_bloquante_avec_parcours_proche`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-40.test.ts

## Revue du test automatisé

- [ ] Le test appelle les moteurs avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test vérifie que la liste contient seulement la difficulté, sans dénivelé minimal.
- [ ] Le test vérifie les sentiers, la fin, le dénivelé et la cotation du parcours proche.
- [ ] `S3` a le dénivelé le plus proche de la limite, mais sa cotation doit l'écarter.
- [ ] `S2` prouve qu'une cotation égale à la difficulté maximale est acceptée.
- [ ] La seconde recherche prouve que le dénivelé de `S1` ne bloque pas et que « B » peut être atteint.
- [ ] Le test échoue si la difficulté est volontairement ignorée pour choisir le parcours proche.
- [ ] Le test échoue si le dénivelé est volontairement ajouté aux contraintes.
- [ ] Le test échoue si une cotation égale à la limite est volontairement refusée.
- [ ] Le nom du test contient `CASE_TRAIL_40`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
