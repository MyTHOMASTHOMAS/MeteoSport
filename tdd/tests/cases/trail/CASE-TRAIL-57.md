# CASE-TRAIL-57 — Le plus court itinéraire conforme est choisi

**Spécification :** `SPEC-TRAIL-02`
**Critère d'acceptation :** `AC-7` ; cas limite 3
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Quand plusieurs itinéraires respectent les critères, un seul devient le trajet
choisi (`REQ-003`). Par décision de l'équipe, c'est le plus court en distance. Si
cette règle casse, l'utilisateur peut recevoir un trajet inutilement long, ou un
résultat différent pour une même recherche. À distance égale, l'ordre des
identifiants départage les itinéraires (décision `P-9`).

## Cas

```gherkin
# Itinéraire le plus court
Étant donné ces trois itinéraires de « A » à « B » :
  | itinéraire     | longueur | dénivelé positif |
  | S1             | 8 km     | 200 m            |
  | S2, puis S3    | 7 km     | 500 m            |
  | S4             | 6 km     | 900 m            |
Quand l'application construit un trajet de « A » à « B » avec un dénivelé accepté de 1 000 m
Alors le seul trajet choisi emprunte « S4 »
Quand elle le construit avec un dénivelé accepté de 600 m
Alors le seul trajet choisi emprunte « S2 », puis « S3 »

# Distances égales
Étant donné deux itinéraires de « C » à « D » de 5 km chacun :
  | itinéraire | dénivelé positif |
  | S5         | 300 m            |
  | S6         | 100 m            |
Quand l'application construit un trajet de « C » à « D » avec un dénivelé accepté de 1 000 m
Alors le seul trajet choisi emprunte « S5 »

# Ordre des données
Quand les trois constructions sont refaites avec les sentiers fournis dans l'ordre inverse
Alors les trois trajets choisis sont les mêmes
```

## Données

| Élément | Valeur |
|---|---:|
| `S1` | de `A` à `B`, 8 km, 200 m de dénivelé positif |
| `S2` | de `A` à `M`, 3 km, 200 m de dénivelé positif |
| `S3` | de `M` à `B`, 4 km, 300 m de dénivelé positif |
| `S4` | de `A` à `B`, 6 km, 900 m de dénivelé positif |
| `S5` et `S6` | de `C` à `D`, 5 km chacun, avec 300 m et 100 m de dénivelé positif |
| Jonctions déclarées | `A`, `M` et `B` pour `S1` à `S4` ; `C` et `D` pour `S5` et `S6` |
| Dénivelé négatif | 0 m pour tous les sentiers |
| Cotations | « difficile » pour `S4` et `S5`, « facile » pour les autres |
| Critères | aller simple, sans difficulté maximale |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| `S2`, puis `S3` | 7 km et 500 m | 3 + 4 km ; 200 + 300 m |
| Dénivelé accepté de 1 000 m | `S4`, 6 km | 6 < 7 < 8, et 900 ≤ 1 000 |
| Dénivelé accepté de 600 m | `S2`, puis `S3`, 7 km | `S4` dépasse la limite (900 > 600) ; 7 < 8 |
| Distances égales | `S5` | 5 = 5, puis `S5` avant `S6` dans l'ordre des identifiants |
| Trajets choisis par construction | 1 | aucune liste de résultats |
| Résultats différents avec les données inversées | 0 sur 3 | l'ordre reçu n'a aucun effet |

## Ce que ce cas ne vérifie pas

- les limites de dénivelé et de difficulté, couvertes par `CASE-TRAIL-07` ;
- l'effet de l'état des sentiers sur la construction, couvert par `CASE-TRAIL-08` ;
- l'ajustement du trajet par l'utilisateur, couvert par `CASE-TRAIL-09` ;
- le choix d'une trace suggérée, couvert par `CASE-TRAIL-42` et `CASE-TRAIL-51` ;
- le choix du trajet conseillé, couvert par `CASE-TRAIL-59`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_57_itineraire_le_plus_court_choisi`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-57.test.ts

## Revue du test automatisé

- [ ] Le test appelle le moteur avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test vérifie qu'un seul trajet est renvoyé, ainsi que ses sentiers, leur ordre et sa longueur.
- [ ] `S4` est le plus court, mais il n'a ni le plus petit dénivelé ni la cotation la plus basse.
- [ ] À 600 m, l'itinéraire attendu est le plus court conforme, même s'il contient plus de sentiers que `S1`.
- [ ] `S5` et `S6` ont exactement la même longueur dans les données utilisées par le moteur.
- [ ] `S5` a un dénivelé et une cotation plus élevés que `S6` : seul son identifiant peut le faire choisir.
- [ ] Le test refait les trois constructions avec les sentiers et les jonctions dans l'ordre inverse.
- [ ] Le test échoue si le choix dépend volontairement du dénivelé, de la cotation ou du nombre de sentiers.
- [ ] Le test échoue si un itinéraire plus court mais non conforme est volontairement choisi.
- [ ] Le test échoue si une égalité est volontairement départagée par l'ordre des données reçues.
- [ ] Le nom du test contient `CASE_TRAIL_57`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
