# CASE-TRAIL-25 — Cotation absente signalée et jamais déduite

**Spécification :** `SPEC-TRAIL-06`
**Critère d'acceptation :** `AC-3` ; cas limites 1 et 2
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Si la cotation d'un sentier est absente, l'application le signale et ne la déduit
jamais (`REQ-006`). La difficulté du parcours utilise seulement les sentiers cotés,
par décision de l'équipe. Si cette règle casse, l'utilisateur peut croire que cette
difficulté tient compte de tout le parcours, alors qu'un sentier non coté peut être
plus difficile.

## Cas

```gherkin
Étant donné l'échelle de cotation « facile » < « moyen » < « difficile »
Et ces parcours, dont les sentiers sont donnés dans l'ordre :
  | n° | sentiers et cotations                              |
  | 1  | S1 « moyen », S2 sans cotation                     |
  | 2  | S2 sans cotation, S3 « facile », S4 sans cotation  |
  | 3  | S2 sans cotation, S4 sans cotation                 |
  | 4  | S2 sans cotation                                   |
  | 5  | S1 « moyen », S3 « facile »                        |

Quand l'application détermine la difficulté de chaque parcours
Alors les résultats sont :
  | n° | difficulté du parcours | sentiers signalés sans cotation |
  | 1  | moyen                  | S2                              |
  | 2  | facile                 | S2 et S4                        |
  | 3  | non renseignée         | S2 et S4                        |
  | 4  | non renseignée         | S2                              |
  | 5  | moyen                  | aucun                           |
Et « S2 » et « S4 » ont toujours « cotation non renseignée »
Et « S1 » et « S3 » gardent toujours leur cotation
Et les résultats 1 et 2 indiquent que la difficulté est calculée sans tous les sentiers
Et les résultats 1, 2 et 5 indiquent que la difficulté est déduite de la cotation la plus élevée
```

## Données

| Élément | Valeur |
|---|---:|
| Échelle de cotation | échelle de test ; l'échelle officielle reste à fixer avec `REF` |
| `S1` et `S3` | 3 km et 200 m de dénivelé positif chacun |
| `S2` et `S4` | 15 km et 1 500 m de dénivelé positif chacun |
| Cotations de `S2` et `S4` | absentes des données, et non remplacées par « facile » |
| Type de sortie | aller simple |
| Import | normalement, il refuse un sentier sans cotation ; les données sont fournies directement au moteur |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Parcours 1 | « moyen », calcul partiel | seul `S1` est coté |
| Parcours 2 | « facile », calcul partiel | seul `S3` est coté, même si `S2` et `S4` sont plus longs et plus raides |
| Parcours 3 et 4 | « non renseignée » | 0 sentier coté sur 2, puis 0 sur 1 |
| Parcours 5 | « moyen », calcul complet | « moyen » > « facile » ; aucune cotation ne manque |
| Parcours avec un manque signalé | 4 sur 5 | parcours 1 à 4 |
| Cotations déduites de la longueur, du dénivelé ou d'un autre sentier | 0 | une cotation absente reste « non renseignée » |

## Ce que ce cas ne vérifie pas

- le choix de la cotation la plus élevée quand toutes sont présentes, couvert en détail par `CASE-TRAIL-23` ;
- l'affichage des cotations manquantes, couvert par `CASE-TRAIL-70` ;
- le refus à l'import d'un sentier sans cotation, couvert par `CASE-REF-16` ;
- un filtre de difficulté appliqué à un sentier sans cotation, que la spec ne définit pas ;
- la mention « difficulté déduite » quand aucun sentier n'est coté, que la spec ne définit pas ;
- la formulation exacte du signalement.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_25_cotation_absente_jamais_deduite`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-25.test.ts

## Revue du test automatisé

- [ ] Le test appelle le moteur avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Les cotations de `S2` et `S4` sont réellement absentes des données.
- [ ] Le test vérifie la cotation de chaque sentier, la difficulté du parcours et les sentiers signalés.
- [ ] Le test distingue une difficulté partielle, une difficulté complète et une difficulté non renseignée.
- [ ] Le parcours 2 contient deux cotations absentes, avant et après le seul sentier coté.
- [ ] Le parcours 5 prouve qu'aucun manque n'est signalé quand toutes les cotations sont présentes.
- [ ] Le test vérifie la mention « difficulté déduite » des résultats 1, 2 et 5.
- [ ] Le test échoue si une cotation absente est volontairement remplacée ou déduite.
- [ ] Le test échoue si un seul sentier sans cotation rend volontairement tout le parcours « non renseigné ».
- [ ] Le test échoue si un manque n'est volontairement pas signalé, ou si un seul des deux sentiers est cité.
- [ ] Le nom du test contient `CASE_TRAIL_25`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
