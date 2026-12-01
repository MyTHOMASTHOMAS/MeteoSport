# CASE-TRAIL-23 — Difficulté du parcours égale à la cotation la plus élevée

**Spécification :** `SPEC-TRAIL-06`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Chaque sentier garde sa cotation officielle (`REQ-006`, `REQ-032`). Pour tout le
parcours, l'équipe a choisi la cotation la plus élevée, avec une mention qui
l'explique. Si cette règle casse, l'utilisateur peut choisir un parcours plus
difficile qu'annoncé, ou croire que cette difficulté globale est officielle.

## Cas

```gherkin
Étant donné l'échelle de cotation « facile » < « moyen » < « difficile »
Et ces parcours, dont les sentiers sont donnés dans l'ordre :
  | n° | type         | sentiers et cotations                                   |
  | 1  | aller simple | S1 « moyen », S2 « difficile »                          |
  | 2  | aller simple | S2 « difficile », S3 « facile », S4 « facile »          |
  | 3  | aller simple | S3 « facile », S1 « moyen », S4 « facile »              |
  | 4  | aller simple | S3 « facile », S4 « facile »                            |
  | 5  | aller simple | S1 « moyen »                                            |
  | 6  | aller-retour | S1 « moyen », S2 « difficile »                          |

Quand l'application détermine la difficulté de chaque parcours
Alors la difficulté du parcours est :
  | n° | difficulté du parcours |
  | 1  | difficile              |
  | 2  | difficile              |
  | 3  | moyen                  |
  | 4  | facile                 |
  | 5  | moyen                  |
  | 6  | difficile              |
Et chaque sentier garde sa cotation, y compris au retour
Et chaque difficulté est accompagnée d'une mention indiquant qu'elle est déduite de la cotation la plus élevée
```

## Données

| Élément | Valeur |
|---|---:|
| Échelle de cotation | échelle de test ; l'échelle officielle reste à fixer avec `REF` |
| `S1` | 2 km, 300 m de dénivelé positif, « moyen » |
| `S2` | 1 km, 100 m de dénivelé positif, « difficile » |
| `S3` et `S4` | 10 km et 900 m de dénivelé positif chacun, « facile » |
| Sentiers sans cotation | aucun |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Parcours 1 | « difficile » | « difficile » > « moyen » |
| Parcours 2 | « difficile » | un seul sentier « difficile » suffit, même s'il ne représente que 1 km sur 21 |
| Parcours 3 | « moyen » | plus haute cotation entre « facile », « moyen » et « facile » |
| Parcours 4 et 5 | « facile » et « moyen » | une seule valeur de cotation dans chaque parcours |
| Parcours 6 | « difficile » | mêmes sentiers à l'aller et au retour |
| Difficultés avec la mention | 6 sur 6 | y compris pour un seul sentier |
| Cotations modifiées | 0 | seule la difficulté du parcours est déduite |

## Ce que ce cas ne vérifie pas

- un sentier sans cotation, couvert par `CASE-TRAIL-25` ;
- l'absence d'effet du profil, couverte par `CASE-TRAIL-24` ;
- l'affichage des cotations et de la mention, couvert par `CASE-TRAIL-70` ;
- la difficulté maximale utilisée pour construire un trajet, couverte par `CASE-TRAIL-07` ;
- l'enregistrement des cotations officielles, couvert par `CASE-REF-01` ;
- l'échelle officielle et la formulation exacte de la mention.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_23_cotation_la_plus_elevee_du_parcours`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-23.test.ts

## Revue du test automatisé

- [ ] Le test appelle le moteur avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test fournit l'ordre des cotations, sans utiliser l'ordre alphabétique.
- [ ] Le test vérifie la cotation de chaque sentier, la difficulté du parcours et le type de mention.
- [ ] Dans les parcours 1 et 2, le sentier le plus difficile est le dernier, puis le premier.
- [ ] Dans le parcours 2, « difficile » n'est ni la cotation la plus fréquente, ni celle du sentier le plus long ou au plus fort dénivelé.
- [ ] Le parcours 6 vérifie les cotations à l'aller et au retour.
- [ ] Le test refait les calculs avec les sentiers dans l'ordre inverse et obtient les mêmes difficultés.
- [ ] Le test échoue si la première, la dernière, la plus fréquente ou la moyenne des cotations est volontairement utilisée.
- [ ] Le test échoue si les cotations sont volontairement comparées par ordre alphabétique.
- [ ] Le test échoue si la mention est volontairement supprimée ou si la cotation d'un sentier est remplacée.
- [ ] Le nom du test contient `CASE_TRAIL_23`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
