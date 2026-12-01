# CASE-TRAIL-28 — Trajet conseillé conforme aux filtres de l'utilisateur

**Spécification :** `SPEC-TRAIL-07`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Le trajet conseillé respecte le type de sortie et, s'ils sont saisis, le dénivelé
accepté et la difficulté maximale (`REQ-008`). Il peut être dans un autre secteur.
L'équipe suppose que ces trois filtres sont les seuls. Si cette règle casse,
l'alternative peut être trop difficile, ou un bon parcours peut être écarté parce
qu'il est loin.

## Cas

```gherkin
Étant donné un trajet choisi sur « La Possession → Mafate », dont un sentier est fermé
Et les deux autres parcours pilotes, disponibles et avec un verdict « favorable » :
  | parcours         | dénivelé positif | dénivelé négatif | cotation  | départ du parcours  |
  | Roche Écrite     | 800 m            | 100 m            | moyen     | à 30 km             |
  | Piton des Neiges | 1 200 m          | 200 m            | difficile | à 5 km              |

Quand l'application choisit le trajet conseillé avec ces filtres :
  | n° | type         | dénivelé accepté | difficulté maximale |
  | 1  | aller simple | 1 000 m          | non saisie          |
  | 2  | aller simple | 2 000 m          | moyen               |
  | 3  | aller simple | 2 000 m          | non saisie          |
  | 4  | aller-retour | 900 m            | non saisie          |
  | 5  | aller-retour | 899 m            | non saisie          |
  | 6  | aller simple | 800 m            | non saisie          |
  | 7  | aller simple | non saisi        | non saisie          |
  | 8  | aller simple | non saisi        | moyen               |
Alors les trajets conseillés sont :
  | n° | trajet conseillé |
  | 1  | Roche Écrite     |
  | 2  | Roche Écrite     |
  | 3  | Piton des Neiges |
  | 4  | Roche Écrite     |
  | 5  | aucun            |
  | 6  | Roche Écrite     |
  | 7  | Piton des Neiges |
  | 8  | Roche Écrite     |
Et chaque trajet conseillé a le type de sortie demandé
```

## Données

| Élément | Valeur |
|---|---:|
| Échelle de cotation de test | « facile » < « moyen » < « difficile » |
| Dénivelés | donnés dans le sens de l'aller |
| Distance jusqu'au départ du parcours | à vol d'oiseau, depuis le départ saisi |
| Départ et arrivée des deux candidats | différents de ceux du trajet choisi |
| Secteurs | trois secteurs différents pour les trois parcours |
| Essais sans dénivelé accepté | possibles dans une suggestion de trace |
| Alertes et vigilance | aucune |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Dénivelé en aller simple | 800 et 1 200 m | « Roche Écrite », puis « Piton des Neiges » |
| Dénivelé en aller-retour | 900 et 1 400 m | 800 + 100, puis 1 200 + 200 |
| Essai 1 | « Roche Écrite » | 800 ≤ 1 000, mais 1 200 > 1 000 |
| Essai 2 | « Roche Écrite » | « moyen » est accepté, mais pas « difficile » |
| Essais 3 et 7 | « Piton des Neiges » | les deux respectent les filtres ; 5 km < 30 km |
| Essai 4 | « Roche Écrite » | 900 ≤ 900, mais 1 400 > 900 |
| Essai 5 | aucun | 900 > 899 et 1 400 > 899 |
| Essai 6 | « Roche Écrite » | 800 ≤ 800, mais 1 200 > 800 |
| Essai 8 | « Roche Écrite » | « difficile » dépasse la difficulté maximale |

## Ce que ce cas ne vérifie pas

- les filtres appliqués au trajet choisi, couverts par `CASE-TRAIL-07` ;
- la disponibilité des sentiers, couverte par `CASE-TRAIL-27` ;
- le classement complet des candidats, couvert par `CASE-TRAIL-59` ;
- le message quand aucun candidat ne convient, couvert par `CASE-TRAIL-31` ;
- la plage de distance ou de durée d'une suggestion, couverte par `CASE-TRAIL-44` ;
- un candidat dont un sentier n'a pas de cotation, que la spec ne définit pas ;
- l'explication du changement de secteur, couverte par `CASE-CALC-29`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_28_trajet_conseille_conforme_aux_filtres`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-28.test.ts

## Revue du test automatisé

- [ ] Le test appelle le moteur avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Les deux candidats sont disponibles, avec le même verdict ; seuls les filtres et la distance les départagent.
- [ ] Le test vérifie le parcours, son type et son dénivelé pour toute la sortie.
- [ ] Les essais 2, 3, 7 et 8 prouvent qu'un filtre ne s'applique que s'il est saisi.
- [ ] Les essais 4 et 5 vérifient la limite à 1 m près et le dénivelé du retour.
- [ ] L'essai 6 prouve que le dénivelé du retour n'est pas ajouté à un aller simple.
- [ ] Le test fournit l'ordre des cotations, sans utiliser l'ordre alphabétique.
- [ ] Le test échoue si le type de sortie, le dénivelé ou la difficulté est volontairement ignoré.
- [ ] Le test échoue si une valeur égale à la limite est volontairement refusée.
- [ ] Le test échoue si la distance de 30 km ou le changement de secteur écarte volontairement un candidat.
- [ ] Le test échoue si un filtre absent est volontairement remplacé par une valeur par défaut.
- [ ] Le nom du test contient `CASE_TRAIL_28`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
