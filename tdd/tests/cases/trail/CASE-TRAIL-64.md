# CASE-TRAIL-64 — Trajet conseillé ajouté à un parcours proche

**Spécification :** `SPEC-TRAIL-03`
**Critère d'acceptation :** aucun AC dédié ; cas limite 4 (et `AC-1` de `SPEC-TRAIL-07`)
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Un parcours proche affiché suit les mêmes règles qu'un trajet choisi (`REQ-003`). Si
l'un de ses sentiers du panel pilote est désactivé, un trajet conseillé doit donc
s'ajouter (`REQ-008`). Si cette règle casse, l'utilisateur peut recevoir un parcours
avec un sentier désactivé, sans l'alternative sûre qui existe.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 07h00, heure de La Réunion
Et « S1 », le seul itinéraire de « A » à « B », avec 1 800 m de dénivelé positif
Et « S2 » de « A » à « M », puis « S3 » de « M » à « N », avec 900 m de dénivelé positif au total
Et « S2 » dans le panel pilote
Et « Roche Écrite », un parcours du panel sans lien avec ces sentiers, disponible et conforme aux critères
Et un utilisateur connecté

# Sentier du panel fermé
Étant donné « S2 » fermé par sa source
Quand l'utilisateur recherche un trajet de « A » à « B » avec un dénivelé accepté de 1 000 m
Et qu'il affiche le parcours proche proposé comme trajet choisi
Alors ce parcours emprunte toujours « S2 », puis « S3 »
Et « Roche Écrite » est ajouté comme trajet conseillé

# Sentier du panel ouvert
Étant donné les mêmes données, mais avec « S2 » ouvert
Quand l'utilisateur refait cette recherche et affiche le parcours proche proposé
Alors ce parcours emprunte « S2 », puis « S3 »
Et aucun trajet conseillé n'est ajouté
Et aucun message d'absence de trajet conseillé n'est affiché
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 07h00 (La Réunion, UTC+4) |
| `S1` | 10 km, 1 800 m de dénivelé positif, ouvert, hors panel pilote |
| `S2` | 5 km, 400 m de dénivelé positif, sur le parcours pilote « La Possession → Mafate » |
| `S3` | 5 km, 500 m de dénivelé positif, ouvert, hors panel pilote |
| « Roche Écrite » | `S4`, 6 km, 500 m de dénivelé positif, ouvert |
| « Piton des Neiges » | `S5`, 8 km, fermé par sa source dans les deux essais |
| Dénivelés négatifs et cotations | 0 m et « facile » pour les cinq sentiers |
| Jonctions déclarées | `A` (`S1` et `S2`) et `M` (`S2` et `S3`) |
| Règles de sécurité | aucune règle n'est déclenchée |
| Critères | aller simple, 08h00 (heure modifiée), dénivelé accepté de 1 000 m, sans difficulté maximale |
| États et météo | données à jour et météo favorable ; aucun forçage, vigilance ni alerte |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Itinéraire jusqu'à `B` | bloqué | 1 800 > 1 000 |
| Parcours proche | `S2`, puis `S3`, 900 m | 400 + 500 ≤ 1 000 ; `S2` seul n'a que 400 m |
| Parcours « La Possession → Mafate » | écarté dans le premier essai | il emprunte `S2`, fermé |
| Parcours « Piton des Neiges » | écarté dans le premier essai | il emprunte `S5`, fermé |
| Parcours « Roche Écrite » | conseillé dans le premier essai | `S4` est ouvert et 500 ≤ 1 000 |
| Trajets conseillés | 1, puis 0 | `S2` est fermé dans le premier essai et ouvert dans le second |

## Ce que ce cas ne vérifie pas

- les alertes du parcours proche, couvertes par `CASE-TRAIL-50` ;
- le choix du parcours proche, couvert par `CASE-TRAIL-11` et `CASE-TRAIL-12` ;
- le déclenchement par une règle de sécurité ou sur un trajet mixte construit normalement, couvert par `CASE-TRAIL-26` ;
- le choix entre plusieurs candidats, couvert par `CASE-TRAIL-59` ;
- un sentier désactivé seulement hors panel, couvert par `CASE-TRAIL-29` ;
- l'affichage des deux trajets et de leurs verdicts, couvert par `CASE-TRAIL-60`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_64_trajet_conseille_pour_un_parcours_proche`
**Fichier :** server/tests/tests-integration/trail/case-trail-64.test.ts

## Revue du test automatisé

- [ ] Le test utilise l'horloge injectée et rétablit les données avant chaque essai.
- [ ] Entre les deux essais, seul l'état reçu pour `S2` change.
- [ ] Le test vérifie que la recherche est bloquée, puis utilise le parcours proche qu'elle propose.
- [ ] Si l'affichage du parcours proche ou le trajet conseillé demande un autre appel, le test le fait avec les mêmes critères.
- [ ] Le test vérifie que « Roche Écrite » est un trajet conseillé, et non le parcours proche.
- [ ] Le test vérifie que le parcours proche n'est pas remplacé par le trajet conseillé.
- [ ] Le second essai prouve que le trajet conseillé dépend bien de la fermeture de `S2`.
- [ ] Le test échoue si un trajet conseillé est volontairement calculé seulement pour un itinéraire valide.
- [ ] Le test échoue si un trajet conseillé est volontairement ajouté à tous les parcours proches.
- [ ] Le test échoue si `S2` est volontairement retiré du parcours proche parce qu'il est fermé.
- [ ] Le nom du test contient `CASE_TRAIL_64`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
