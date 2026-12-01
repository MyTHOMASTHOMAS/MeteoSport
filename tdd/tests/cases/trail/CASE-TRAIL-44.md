# CASE-TRAIL-44 — La plage demandée ne filtre pas le trajet conseillé

**Spécification :** `SPEC-TRAIL-07`
**Critère d'acceptation :** `AC-11` ; cas limite 11
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Une trace suggérée devient le trajet choisi, même si l'un de ses sentiers est fermé
(`REQ-010`). Par décision de l'équipe, la distance ou la durée demandée ne filtre
pas le trajet conseillé (`REQ-008`). Si cette règle casse, une alternative
disponible peut être écartée parce qu'elle est plus courte. Les filtres habituels
restent appliqués.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 07h00, heure de La Réunion
Et « S2 », un sentier de 45 km du panel, qui part de « A » et est fermé
Et « S3 », un sentier de 48 km hors panel, qui part de « A » et est ouvert
Et « Roche Écrite », un parcours pilote disponible de 6 km
Et un utilisateur connecté

Quand il demande ces suggestions depuis « A », en aller simple et avec un départ à 08h00 :
  | n° | demande                                 | dénivelé accepté |
  | 1  | de 40 à 50 km                           | 500 m            |
  | 2  | niveau « endurant », de 8 à 10 h        | 500 m            |
  | 3  | de 40 à 50 km                           | 200 m            |
Alors « S2 » devient à chaque fois le trajet choisi, avec une alerte de fermeture
Et les trajets conseillés sont :
  | n° | trajet conseillé | message                                |
  | 1  | Roche Écrite     | aucun                                  |
  | 2  | Roche Écrite     | aucun                                  |
  | 3  | aucun            | aucun trajet conseillé disponible      |
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 07h00 (La Réunion, UTC+4) |
| `S2` | sur le parcours « La Possession → Mafate » ; 100 m de dénivelé positif |
| `S3` | 100 m de dénivelé positif |
| « Roche Écrite » | `S4`, 6 km et 300 m de dénivelé positif, ouvert, sans lien avec `A` |
| « Piton des Neiges » | fermé dans les trois essais |
| Dénivelés négatifs et cotations | 0 m et « facile » pour tous les sentiers |
| Vitesse de test | 5 km/h (VMA par défaut de 10 km/h × 50 %) ; le dénivelé n'a pas d'effet dans cette règle de test |
| Plage du niveau « endurant » | de 8 à 10 h (paramètre de test) |
| Difficulté maximale | non saisie |
| Règles de sécurité | aucune règle déclenchée ou non évaluable |
| Autres données | à jour et favorables ; aucun forçage, alerte ni vigilance |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Choix par distance | `S2` | 45 km, au milieu de la plage ; `S3` est à 3 km du milieu |
| Durées de `S2` et de `S3` | 9 h et 9 h 36 | 45 ÷ 5 et 48 ÷ 5 |
| Choix par niveau | `S2` | 9 h, au milieu de la plage ; `S3` est à 36 min du milieu |
| « Roche Écrite » | 6 km et 1 h 12 | 6 < 40 km et 1,2 < 8 h : en dehors des deux plages |
| Essais 1 et 2 | « Roche Écrite » conseillé | 300 ≤ 500 m ; la plage ne s'applique pas |
| Essai 3 | aucun trajet conseillé | 300 > 200 m ; le dénivelé accepté s'applique toujours |

## Ce que ce cas ne vérifie pas

- le choix général d'une trace suggérée, couvert par `CASE-TRAIL-14`, `CASE-TRAIL-15`, `CASE-TRAIL-42` et `CASE-TRAIL-51` ;
- tous les filtres du trajet conseillé, couverts par `CASE-TRAIL-28` ;
- l'explication de l'écart avec la plage demandée, couverte par `CASE-CALC-29` ;
- le classement de plusieurs candidats, couvert par `CASE-TRAIL-59` ;
- l'affichage des deux trajets, couvert par `CASE-TRAIL-60`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_44_plage_de_suggestion_sans_effet_sur_le_conseil`
**Fichier :** server/tests/tests-integration/trail/case-trail-44.test.ts

## Revue du test automatisé

- [ ] Le test utilise l'horloge injectée et rétablit les données avant chaque essai.
- [ ] Le test lance une vraie suggestion dans chaque mode ; il ne fournit pas directement le trajet choisi.
- [ ] Si le trajet conseillé demande un second appel, le test le fait à partir de cette suggestion.
- [ ] Le test vérifie que `S2` est une trace dans la plage, et non une trace proche.
- [ ] `S3` est ouvert et dans les deux plages : sa présence prouve que l'état n'est pas utilisé pour la suggestion.
- [ ] Le test vérifie l'état fermé de `S2`, son alerte et les sentiers du trajet conseillé.
- [ ] Les essais 1 et 3 ne diffèrent que par le dénivelé accepté.
- [ ] Le test échoue si la plage de distance ou de durée écarte volontairement « Roche Écrite ».
- [ ] Le test échoue si le dénivelé accepté est volontairement ignoré pour le trajet conseillé.
- [ ] Le test échoue si la suggestion évite volontairement `S2` parce qu'il est fermé.
- [ ] Le test échoue si la trace suggérée ne suit volontairement pas les règles d'un trajet choisi.
- [ ] Le nom du test contient `CASE_TRAIL_44`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
