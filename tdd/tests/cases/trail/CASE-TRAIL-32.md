# CASE-TRAIL-32 — Aucun autre horaire de départ proposé

**Spécification :** `SPEC-TRAIL-07`
**Critère d'acceptation :** `AC-7` ; cas limite 4
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Pour s'adapter à la météo, l'application peut conseiller un autre tracé, mais
jamais un autre horaire (`R-04`). Si cette règle casse, elle prend une décision que
le client a exclue et peut encourager l'utilisateur à partir à une heure qu'il n'a
pas choisie.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 06h00, heure de La Réunion
Et un trajet choisi par « S2 », un sentier du panel parcouru en 1 heure
Et sa règle « pluie forte », déclenchée au-delà de 10 mm/h
Et une pluie prévue sur « S2 » de 2 mm/h avant 09h00, puis de 12 mm/h de 09h00 à 11h59
Et un utilisateur connecté, qui choisit un départ à 09h00

# Avec un trajet conseillé
Étant donné « Roche Écrite », disponible pour un départ à 09h00
Quand l'utilisateur recherche son trajet
Alors « S2 » est désactivé
Et « Roche Écrite » est conseillé, avec un départ à 09h00
Et aucune autre heure de départ n'est proposée

# Sans trajet conseillé
Étant donné les mêmes données, mais avec « Roche Écrite » fermé
Quand l'utilisateur recherche son trajet
Alors « S2 » est désactivé
Et le résultat indique qu'aucun trajet conseillé n'est disponible
Et aucune autre heure de départ n'est proposée
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 06h00 (La Réunion, UTC+4) |
| `S2` | 5 km, sur le parcours pilote « La Possession → Mafate », ouvert selon sa source |
| « Roche Écrite » | `S4`, 6 km, dans une autre zone où la pluie prévue est de 2 mm/h |
| « Piton des Neiges » | fermé dans les deux essais |
| Dénivelés et cotations | 0 m et « facile » pour tous les sentiers |
| Vitesse de test | 5 km/h (VMA par défaut de 10 km/h × 50 %) |
| Règle de `S2` | règle de test marquée comme validée |
| Critères | 09h00 (heure modifiée), aller simple, dénivelé accepté de 500 m, sans difficulté maximale |
| Explications | textes types, IA désactivée |
| Autres données | à jour et favorables ; aucune alerte ni vigilance |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Passage avec un départ à 09h00 | de 09h00 à 10h00, sentier désactivé | 12 > 10 mm/h |
| Passage avec un départ à 07h00 | de 07h00 à 08h00, sentier disponible | 2 ≤ 10 mm/h : cette heure serait possible, mais elle ne doit pas être proposée |
| Passage sur « Roche Écrite » | de 09h00 à 10h12 | 6 ÷ 5 = 1 h 12, avec le départ choisi |
| Trajet conseillé | 1, puis 0 | `S4` est ouvert, puis fermé |
| Autres heures de départ proposées | 0 dans les deux essais | seul le départ à 09h00 est utilisé |

## Ce que ce cas ne vérifie pas

- une nouvelle heure choisie par l'utilisateur, couverte par `CASE-TRAIL-71` ;
- le choix du trajet conseillé, couvert par `CASE-TRAIL-27`, `CASE-TRAIL-28` et `CASE-TRAIL-59` ;
- l'absence de candidat, couverte en détail par `CASE-TRAIL-31` ;
- l'absence de calcul dans les textes rédigés par l'IA, couverte par `CASE-CALC-31` ;
- les textes fixes de l'interface, à vérifier pendant la relecture des écrans.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_32_aucun_autre_horaire_propose`
**Fichier :** server/tests/tests-integration/trail/case-trail-32.test.ts

## Revue du test automatisé

- [ ] Le test utilise l'horloge injectée et rétablit les données avant chaque essai.
- [ ] Les prévisions permettent vraiment un départ à 07h00 : le test contrôle cette situation à part, avec les moteurs et un départ à 07h00.
- [ ] Ce contrôle est fait sans demande à l'API ; les recherches testées utilisent seulement 09h00.
- [ ] Si le trajet conseillé ou les explications demandent un autre appel, le test vérifie aussi ces réponses.
- [ ] Le test vérifie que les deux trajets partent à 09h00.
- [ ] Le test cherche toute autre heure de départ, même dans les listes, les messages et les explications.
- [ ] Les heures de passage, d'arrivée et des données météo ne sont pas confondues avec un horaire proposé.
- [ ] Le test vérifie aussi qu'aucun texte ne conseille de partir plus tôt ou plus tard, même sans donner d'heure.
- [ ] Le test échoue si un départ à 07h00 est volontairement proposé dans les données ou dans un texte.
- [ ] Le test échoue si « Roche Écrite » est volontairement calculé avec une autre heure de départ.
- [ ] Le nom du test contient `CASE_TRAIL_32`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
