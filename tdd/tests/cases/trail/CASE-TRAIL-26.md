# CASE-TRAIL-26 — Sentier du panel désactivé : trajet conseillé ajouté

**Spécification :** `SPEC-TRAIL-07`
**Critère d'acceptation :** `AC-1` ; cas limite 6
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Si un sentier du panel pilote est fermé ou désactivé par une règle, un trajet
conseillé s'ajoute au trajet choisi (`REQ-008`, `R-02`). Par décision de l'équipe,
cela vaut aussi pour un trajet qui emprunte des sentiers hors panel. Si cette règle
casse, l'utilisateur ne voit pas l'alternative sûre, ou son trajet est remplacé
sans son accord.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 07h00, heure de La Réunion
Et un trajet choisi par « S1 », hors panel, puis « S2 », dans le panel
Et « Roche Écrite », un parcours pilote disponible et conforme aux critères
Et un utilisateur connecté
Et ces situations, préparées séparément :
  | n° | état reçu de S1 | état reçu de S2 | forçage de S2 | pluie prévue sur S2 |
  | 1  | ouvert          | ouvert          | aucun         | 2 mm/h              |
  | 2  | ouvert          | fermé           | aucun         | 2 mm/h              |
  | 3  | ouvert          | ouvert          | aucun         | 12 mm/h             |
  | 4  | ouvert          | ouvert          | fermé         | 2 mm/h              |
  | 5  | fermé           | fermé           | aucun         | 2 mm/h              |

Quand l'utilisateur recherche ce trajet avec un départ à 08h00
Alors les résultats sont :
  | n° | état de S2                          | trajet conseillé |
  | 1  | ouvert                              | aucun            |
  | 2  | fermé                               | Roche Écrite     |
  | 3  | désactivé par une règle de sécurité | Roche Écrite     |
  | 4  | fermé                               | Roche Écrite     |
  | 5  | fermé                               | Roche Écrite     |
Et le trajet choisi emprunte toujours « S1 », puis « S2 »
Et le trajet conseillé emprunte seulement « S4 »
Et aucun message d'absence de trajet conseillé n'est présent
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 07h00 (La Réunion, UTC+4) |
| `S1` et `S2` | 5 km chacun, reliés par une jonction |
| `S2` | sur le parcours pilote « La Possession → Mafate » |
| Règle de `S2` | « radier submersible », déclenchée au-delà de 10 mm/h ; règle de test marquée comme validée |
| « Roche Écrite » | `S4`, 6 km, ouvert, sans règle déclenchée et sans lien avec `S1` ou `S2` |
| « Piton des Neiges » | `S5`, fermé par sa source dans les cinq situations |
| Dénivelés et cotations | 0 m et « facile » pour tous les sentiers |
| Vitesse de test | 5 km/h (VMA par défaut de 10 km/h × 50 %) |
| Pluie prévue sur `S2` | donnée pour sa zone météo, de 09h00 à 10h59 |
| Autres données | à jour et favorables ; aucune alerte ni vigilance |
| Critères | 08h00 (heure modifiée), aller simple, dénivelé accepté de 500 m, sans difficulté maximale |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Passage sur `S2` | de 09h00 à 10h00 | 08h00 + 1 h sur `S1`, puis 1 h sur `S2` |
| Règle de `S2` | déclenchée seulement dans la situation 3 | 12 > 10 ; 2 ≤ 10 |
| Parcours pilote de `S2` | écarté dans les situations 2 à 5 | il emprunte un sentier désactivé |
| « Piton des Neiges » | écarté | `S5` est fermé |
| Trajets conseillés | 0 dans la situation 1, 1 dans les quatre autres | `S2` est désactivé dans les situations 2 à 5 |
| Situation 5 | « Roche Écrite » | un seul sentier désactivé du panel suffit, même si `S1`, hors panel, est aussi fermé |

## Ce que ce cas ne vérifie pas

- la disponibilité des candidats à chaque passage, couverte par `CASE-TRAIL-27` ;
- les filtres et le classement, couverts par `CASE-TRAIL-28` et `CASE-TRAIL-59` ;
- un sentier désactivé seulement hors panel, couvert par `CASE-TRAIL-29` ;
- l'absence de sentier désactivé dans d'autres situations, couverte par `CASE-TRAIL-30` ;
- un parcours proche, couvert par `CASE-TRAIL-64` ;
- les deux trajets et leurs verdicts à l'écran, couverts par `CASE-TRAIL-60` ;
- l'explication du trajet conseillé, couverte par `CASE-CALC-29`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_26_sentier_du_panel_desactive_trajet_conseille`
**Fichier :** server/tests/tests-integration/trail/case-trail-26.test.ts

## Revue du test automatisé

- [ ] Le test utilise l'horloge injectée et rétablit les données avant chaque situation.
- [ ] Le test enregistre les états, le forçage et les prévisions ; il ne fournit pas directement l'état calculé ni le trajet conseillé.
- [ ] Si le trajet conseillé demande un second appel, le test le fait avec les mêmes critères dans les cinq situations.
- [ ] Le test distingue le trajet choisi du trajet conseillé et vérifie tous leurs sentiers.
- [ ] Le test vérifie l'état de `S2` dans chaque situation.
- [ ] La situation 1 prouve qu'un trajet conseillé n'est pas toujours ajouté.
- [ ] Les situations 2 à 4 vérifient séparément une fermeture par la source, une règle et un forçage.
- [ ] Le test échoue si seules les fermetures ou seules les règles déclenchent volontairement un trajet conseillé.
- [ ] Le test échoue si un trajet mixte est volontairement traité comme un trajet hors panel.
- [ ] Le test échoue si le trajet conseillé remplace volontairement le trajet choisi.
- [ ] Le nom du test contient `CASE_TRAIL_26`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
