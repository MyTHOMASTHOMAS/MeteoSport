# CASE-METEO-33 — Liste des spots et critères qui désignent une zone disparue

**Spécification :** `SPEC-METEO-02`
**Critère d'acceptation :** `AC-5` (signalement) ; cas limite 4
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Un spot ou un critère de sécurité peut désigner une zone qui n'existe plus dans le
découpage. Par décision de l'équipe, l'application démarre quand même et lui
signale chaque référence invalide. Si cette règle casse, l'équipe peut ne pas voir
qu'une donnée de sécurité ou la clarté de l'eau n'est plus disponible.

## Cas

```gherkin
Étant donné ces références à une zone, par son identifiant :
  | élément                      | zone désignée |
  | spot « P1 »                  | z-a           |
  | spot « P2 »                  | z-b           |
  | spot « P3 »                  | aucune        |
  | spot « P4 »                  | z-a           |
  | critère « C1 » du sentier S1 | z-a           |
  | critère « C2 » du sentier S1 | aucune        |
  | critère « C3 » du sentier S2 | z-b           |

Quand l'application contrôle ces références avec chacun de ces découpages, séparément :
  | n° | zones du découpage (identifiant et nom) | changement                        |
  | 1  | z-a « Cirque », z-b « Côte »            | aucun                             |
  | 2  | z-b « Côte »                            | z-a est retirée                   |
  | 3  | z-c « Cirque », z-b « Côte »            | z-a devient z-c, avec le même nom |
  | 4  | z-a « Grand cirque », z-b « Côte »      | seul le nom de z-a change         |
  | 5  | z-c « Cirque »                          | z-a devient z-c, z-b est retirée  |
Alors les éléments signalés sont :
  | n° | éléments signalés              | zones manquantes |
  | 1  | aucun                          | aucune           |
  | 2  | P1, P4 et C1 (S1)              | z-a              |
  | 3  | P1, P4 et C1 (S1)              | z-a              |
  | 4  | aucun                          | aucune           |
  | 5  | P1, P2, P4, C1 (S1) et C3 (S2) | z-a et z-b       |
Et chaque ligne signalée indique le type de l'élément, son identifiant et la zone manquante
Et pour un critère, elle indique aussi l'identifiant du sentier
Et le contrôle se termine sans erreur dans les cinq situations
Et aucune référence n'est modifiée ou remplacée

Quand les références et les zones sont fournies dans l'ordre inverse
Alors chaque situation signale les mêmes éléments, une seule fois chacun
```

## Données

| Élément | Valeur |
|---|---:|
| Zone désignée par un spot | son secteur de pluie |
| `P3` | spot sans secteur de pluie |
| Zone désignée par un critère | zone choisie pour ce critère |
| `C2` | critère sans zone choisie : il utilise la zone traversée |
| Emprises et altitudes | identiques pour `z-a` et `z-c` |
| Comparaison | avec les identifiants, jamais avec les noms |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Références à `z-a` | 3 | `P1`, `P4` et `C1` |
| Références à `z-b` | 2 | `P2` et `C3` |
| Éléments sans référence, jamais signalés | 2 | `P3` et `C2` |
| Éléments signalés dans les situations 1 à 5 | 0, 3, 3, 0 et 5 | `z-a` manque dans les situations 2, 3 et 5 ; `z-b` manque aussi dans la situation 5 |
| Références remplacées par `z-c` | 0 | le même nom et la même emprise ne suffisent pas |
| Erreurs qui arrêtent le contrôle | 0 sur 5 | le résultat est une liste, éventuellement vide |

## Ce que ce cas ne vérifie pas

- le démarrage réussi et le journal, couverts par `CASE-ARCH-18` ;
- l'état du spot dans le référentiel, couvert par `CASE-REF-09`, et la clarté de l'eau, couverte par `CASE-PECHE-02` ;
- le critère qui devient non évaluable, couvert par `CASE-REF-29` ;
- le refus d'un critère dont la zone n'existe pas au moment de l'import, couvert par `CASE-REF-21` ;
- l'historique des pluies d'une zone retirée, couvert par `CASE-METEO-42` ;
- la mise en forme du rapport destiné à l'équipe, car le mode de signalement n'est pas défini par la spec.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_33_references_a_une_zone_disparue`
**Fichier :** server/tests/tests-unitaires/meteo/case-meteo-33.test.ts

## Revue du test automatisé

- [ ] Le test compare la liste complète des éléments signalés et leurs zones manquantes pour chaque situation.
- [ ] Les spots et les critères sont tous fournis dans les cinq situations.
- [ ] Les données fournies au contrôle restent identiques après son exécution.
- [ ] Les calculs dans l'ordre inverse ne réutilisent pas les premiers résultats.
- [ ] Le test échoue si seul le premier élément touché est volontairement signalé.
- [ ] Le test échoue si les critères ou les spots sont volontairement oubliés.
- [ ] Le test échoue si la zone de même nom remplace volontairement la zone disparue dans la situation 3.
- [ ] Le test échoue si un changement de nom est volontairement signalé dans la situation 4.
- [ ] Le test échoue si `P3` ou `C2` est volontairement signalé.
- [ ] Le test échoue si une zone manquante provoque volontairement une erreur qui arrête le contrôle.
- [ ] Le nom du test contient `CASE_METEO_33`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
