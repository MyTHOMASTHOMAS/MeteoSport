# CASE-TRAIL-42 — Suggestion par distance la plus proche du milieu

**Spécification :** `SPEC-TRAIL-04`
**Critère d'acceptation :** `AC-7` ; cas limite 5
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Si plusieurs traces conviennent, l'application suggère celle dont la longueur est
la plus proche du milieu de la plage (`REQ-010`, décision de l'équipe). Si cette
règle casse, elle peut toujours suggérer la plus courte, ou changer de réponse pour
une même demande. À écart égal, l'ordre des identifiants départage les traces
(décision `P-9`).

## Cas

```gherkin
# Réseau 1
Étant donné trois sentiers plats qui partent de « A » :
  | sentier | longueur | cotation  |
  | S1      | 42 km    | facile    |
  | S2      | 44 km    | difficile |
  | S3      | 49 km    | facile    |
Quand l'utilisateur demande une trace de 40 à 50 km depuis « A », sans filtre
Alors la seule trace suggérée emprunte « S2 »
Quand il refait cette demande avec la difficulté maximale « moyen »
Alors la seule trace suggérée emprunte « S1 »

# Réseau 2 : écarts égaux
Étant donné deux sentiers plats qui partent de « A » :
  | sentier | longueur |
  | S4      | 47 km    |
  | S5      | 43 km    |
Quand l'utilisateur demande une trace de 40 à 50 km depuis « A », sans filtre
Alors la seule trace suggérée emprunte « S4 »

# Ordre des données
Quand les trois demandes sont refaites avec les sentiers fournis dans l'ordre inverse
Alors les trois traces suggérées sont les mêmes
```

## Données

| Élément | Valeur |
|---|---:|
| Échelle de cotation de test | « facile » < « moyen » < « difficile » |
| Jonction déclarée | `A`, commune à tous les sentiers de chaque réseau |
| Dénivelé positif et négatif | 0 m pour tous les sentiers |
| Cotations du réseau 2 | « facile » pour les deux sentiers |
| Réseaux | indépendants l'un de l'autre |
| Autres critères | aller simple, dénivelé accepté non saisi |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Milieu de la plage | 45 km | (40 + 50) ÷ 2 |
| Écarts de `S1`, `S2` et `S3` | 3, 1 et 4 km | 45 − 42, 45 − 44, 49 − 45 |
| Sans filtre | `S2` | plus petit écart : 1 km |
| Avec la difficulté maximale « moyen » | `S1` | `S2` est trop difficile ; 3 < 4 |
| Réseau 2 | `S4` | écart de 2 km pour les deux (47 − 45 et 45 − 43), puis ordre des identifiants |
| Résultats différents avec les données inversées | 0 sur 3 | l'ordre reçu n'a aucun effet |

## Ce que ce cas ne vérifie pas

- la longueur dans la plage et l'aller-retour, couverts par `CASE-TRAIL-14` ;
- l'absence de trace dans la plage, couverte par `CASE-TRAIL-17` ;
- le choix entre plusieurs traces par niveau, couvert par `CASE-TRAIL-51` ;
- le choix du trajet le plus court entre un départ et une arrivée, couvert par `CASE-TRAIL-57` ;
- l'effet de l'état des sentiers sur une suggestion, couvert par `CASE-TRAIL-44`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_42_distance_la_plus_proche_du_milieu`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-42.test.ts

## Revue du test automatisé

- [ ] Le test appelle les moteurs avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test construit les deux réseaux séparément.
- [ ] Le test vérifie qu'une seule trace est renvoyée pour chaque demande.
- [ ] Toutes les traces ont une longueur dans la plage avant l'application du filtre.
- [ ] `S2` n'est ni la plus courte, ni la plus longue, ni la première de la liste.
- [ ] Dans le réseau 2, les écarts sont exactement égaux et `S5` est plus court que `S4`.
- [ ] Le test refait les trois demandes avec les sentiers dans l'ordre inverse.
- [ ] Le test échoue si la trace la plus courte ou la plus longue est volontairement choisie.
- [ ] Le test échoue si le choix est volontairement fait avant d'appliquer le filtre de difficulté.
- [ ] Le test échoue si une égalité est volontairement départagée par la longueur ou l'ordre des données reçues.
- [ ] Le nom du test contient `CASE_TRAIL_42`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
