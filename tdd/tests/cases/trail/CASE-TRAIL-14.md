# CASE-TRAIL-14 — Suggestion par distance, pour toute la sortie

**Spécification :** `SPEC-TRAIL-04`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Une trace suggérée par distance reste sur les sentiers du référentiel (`REQ-010`,
`R-01`). Sa longueur totale, retour compris, est dans la plage demandée. Si cette
règle casse, l'utilisateur peut recevoir une sortie deux fois trop longue ou
quitter les sentiers balisés.

## Cas

```gherkin
Étant donné ces sentiers du référentiel, tous plats et « facile » :
  | sentier | de  | à   | longueur |
  | S1      | A   | B   | 20 km    |
  | S2      | B   | C   | 22 km    |
  | S3      | A   | D   | 30 km    |
  | S4      | A   | E   | 55 km    |
  | S5      | F   | G   | 45 km    |
Et « S5 » n'a aucune jonction avec les autres sentiers

Quand l'utilisateur demande une trace depuis « A » :
  | n° | type         | distance souhaitée |
  | 1  | aller simple | de 40 à 50 km      |
  | 2  | aller simple | de 35 à 42 km      |
  | 3  | aller-retour | de 40 à 50 km      |
Alors une seule trace est suggérée pour chaque demande :
  | n° | sentiers empruntés                     | longueur de toute la sortie |
  | 1  | S1, puis S2                            | 42 km                       |
  | 2  | S1, puis S2                            | 42 km                       |
  | 3  | S1 à l'aller, puis S1 au retour         | 40 km                       |
Et tous les tronçons appartiennent aux sentiers indiqués
Et chaque trace commence en « A »
```

## Données

| Élément | Valeur |
|---|---:|
| Jonctions déclarées | `A` (`S1`, `S3` et `S4`) et `B` (`S1` et `S2`) |
| Dénivelé positif et négatif | 0 m pour les cinq sentiers |
| Dénivelé accepté et difficulté maximale | non saisis : ces filtres sont facultatifs |
| Retour | même tracé en sens inverse (hypothèse de l'équipe) |
| Nombre maximal de chemins explorés | 100 (paramètre de test), limite non atteinte |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Traces possibles depuis `A` en aller simple | 20, 42, 30 et 55 km | `S1`, `S1` + `S2`, `S3`, `S4` |
| Demande 1 | 42 km | 20 + 22 : seule valeur entre 40 et 50 |
| Demande 2 | 42 km | seule valeur entre 35 et 42 ; le maximum est accepté |
| Traces possibles en aller-retour | 40, 84, 60 et 110 km | longueurs ci-dessus × 2 |
| Demande 3 | 40 km | seule valeur entre 40 et 50 ; le minimum est accepté |
| Trace par `S5` | écartée | 45 km, mais `S5` ne part pas de `A` et n'y est pas relié |

## Ce que ce cas ne vérifie pas

- le choix entre plusieurs traces dans la plage, couvert par `CASE-TRAIL-42` ;
- l'absence de trace dans la plage, couverte par `CASE-TRAIL-17` ;
- les plages invalides, couvertes par `CASE-TRAIL-41` ;
- les filtres facultatifs, couverts par `CASE-TRAIL-33` ;
- la trace devenue trajet choisi et un éventuel trajet conseillé, couverts par `CASE-TRAIL-44` ;
- un réseau dont tous les chemins ne peuvent pas être explorés : l'`ADR-007` accepte cette limite ;
- une trace en boucle : l'équipe suppose un retour par le même tracé.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_14_suggestion_par_distance_totale`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-14.test.ts

## Revue du test automatisé

- [ ] Le test appelle les moteurs avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test construit le graphe à partir des sentiers et des jonctions déclarées.
- [ ] Le test vérifie qu'une seule trace est renvoyée, ainsi que ses sentiers, leur ordre et leur sens.
- [ ] Le test calcule la longueur de toute la sortie à partir des tronçons renvoyés.
- [ ] Le test compare les points du tracé à ceux des sentiers.
- [ ] Les demandes 1 et 2 prouvent qu'une trace peut enchaîner plusieurs sentiers.
- [ ] Les demandes 2 et 3 vérifient que les deux limites de la plage sont acceptées.
- [ ] Le test échoue si seule la longueur de l'aller est volontairement comparée à la plage.
- [ ] Le test échoue si une trace qui ne part pas de « A » est volontairement acceptée.
- [ ] Le test échoue si une longueur égale au minimum ou au maximum est volontairement refusée.
- [ ] Le nom du test contient `CASE_TRAIL_14`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
