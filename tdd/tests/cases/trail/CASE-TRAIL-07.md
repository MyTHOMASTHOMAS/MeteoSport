# CASE-TRAIL-07 — Dénivelé accepté et difficulté maximale respectés

**Spécification :** `SPEC-TRAIL-02`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Le trajet construit respecte le dénivelé accepté (`REQ-003`) et, si elle est
saisie, la difficulté maximale (`REQ-008`). Le filtre de difficulté et le calcul du
dénivelé positif sur toute la sortie sont des décisions de l'équipe. Si cette règle
casse, l'utilisateur peut recevoir un trajet trop difficile pour lui. Au retour,
les descentes de l'aller deviennent des montées.

## Cas

```gherkin
# Réseau 1 : trois sentiers relient directement « A » et « B »
Étant donné ces trois sentiers :
  | sentier | longueur | dénivelé positif | dénivelé négatif | cotation  |
  | S1      | 5 km     | 900 m            | 100 m            | moyen     |
  | S2      | 7 km     | 600 m            | 200 m            | difficile |
  | S3      | 9 km     | 400 m            | 300 m            | facile    |
Quand l'application construit le trajet de « A » à « B » avec ces critères
Alors le trajet emprunte seulement le sentier attendu :
  | n° | type          | dénivelé accepté | difficulté maximale | sentier attendu |
  | 1  | aller simple  | 900 m            | aucune              | S1              |
  | 2  | aller simple  | 899 m            | aucune              | S2              |
  | 3  | aller-retour  | 1 000 m          | aucune              | S1              |
  | 4  | aller-retour  | 999 m            | aucune              | S2              |
  | 5  | aller simple  | 900 m            | moyen               | S1              |
  | 6  | aller simple  | 899 m            | moyen               | S3              |
  | 7  | aller simple  | 900 m            | facile              | S3              |

# Réseau 2 : la partie la plus courte empêche de respecter la limite
Étant donné deux sentiers de « A » à « M » et un sentier de « M » à « B » :
  | sentier | de  | à   | longueur | dénivelé positif |
  | M1      | A   | M   | 2 km     | 500 m            |
  | M2      | A   | M   | 4 km     | 100 m            |
  | M3      | M   | B   | 3 km     | 400 m            |
Quand l'application construit le trajet de « A » à « B » en aller simple, avec un dénivelé accepté de 600 m
Alors le trajet emprunte « M2 », puis « M3 »
```

## Données

| Élément | Valeur |
|---|---:|
| Échelle de cotation de test | « facile » < « moyen » < « difficile » |
| Dénivelés du réseau 1 | donnés dans le sens `A` → `B` |
| Réseau 2 | trois sentiers « facile », sans dénivelé négatif ni difficulté maximale |
| Jonctions déclarées | `A` et `B` pour le réseau 1 ; `A`, `M` et `B` pour le réseau 2 |
| Réseaux | indépendants l'un de l'autre |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Dénivelé positif en aller-retour : `S1`, `S2`, `S3` | 1 000 m, 800 m, 700 m | 900 + 100, 600 + 200, 400 + 300 |
| Essais 1 et 5 | `S1`, 5 km | 900 ≤ 900 ; « moyen » est accepté à l'essai 5 |
| Essai 2 | `S2`, 7 km | `S1` dépasse la limite (900 > 899) ; `S2` est plus court que `S3` |
| Essai 3 | `S1`, 10 km pour toute la sortie | 1 000 ≤ 1 000 |
| Essai 4 | `S2`, 14 km pour toute la sortie | 1 000 > 999 pour `S1` ; 800 ≤ 999 pour `S2` |
| Essai 6 | `S3`, 9 km | `S1` dépasse le dénivelé ; `S2` dépasse la difficulté |
| Essai 7 | `S3`, 9 km | seul `S3` est « facile » |
| Réseau 2, par `M1` | refusé, 900 m | 500 + 400 > 600, même s'il mesure 5 km |
| Réseau 2, par `M2` | retenu, 7 km et 500 m | 4 + 3 km ; 100 + 400 ≤ 600 |

## Ce que ce cas ne vérifie pas

- le choix du trajet le plus court et les égalités, couverts par `CASE-TRAIL-57` ;
- un dépassement après un ajustement, couvert par `CASE-TRAIL-56` ;
- l'absence d'itinéraire conforme, couverte par `CASE-TRAIL-11`, `CASE-TRAIL-38` et `CASE-TRAIL-40` ;
- les critères envoyés par le formulaire, couverts par `CASE-TRAIL-02` ;
- le calcul de la difficulté globale, couvert par `CASE-TRAIL-23` ;
- un sentier sans cotation quand une difficulté maximale est saisie, que la spec ne définit pas ;
- les filtres du trajet conseillé, couverts par `CASE-TRAIL-28`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_07_denivele_et_difficulte_respectes`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-07.test.ts

## Revue du test automatisé

- [ ] Le test appelle le moteur avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test construit chaque réseau séparément et effectue les 7 essais du réseau 1.
- [ ] Le test vérifie les sentiers, la longueur et le dénivelé de toute la sortie.
- [ ] Les essais 1 à 4 vérifient les valeurs égales à la limite et celles qui la dépassent de 1 m.
- [ ] Les essais 3 et 4 prouvent que le dénivelé négatif de l'aller est ajouté au retour.
- [ ] Dans le réseau 2, le chemin le plus court jusqu'à `M` est bien celui par `M1`.
- [ ] Le test échoue si seul le dénivelé de l'aller est volontairement contrôlé.
- [ ] Le test échoue si le dénivelé positif de l'aller est volontairement doublé pour obtenir celui d'un aller-retour.
- [ ] Le test échoue si une valeur égale à la limite est volontairement refusée.
- [ ] Le test échoue si le filtre de difficulté est volontairement supprimé.
- [ ] Le test échoue si, en `M`, seul le chemin le plus court est volontairement gardé.
- [ ] Le nom du test contient `CASE_TRAIL_07`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
