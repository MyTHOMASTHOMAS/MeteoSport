# CASE-METEO-14 — Heures passées retirées, heure en cours gardée

**Spécification :** `SPEC-METEO-03`
**Critère d'acceptation :** `AC-4` ; cas limite 2
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Pour aujourd'hui, la vue horaire ne montre plus les heures passées (`REQ-031`,
hypothèse de l'équipe). L'heure en cours reste affichée jusqu'à sa fin (`P-7`). La
synthèse d'aujourd'hui utilise les mêmes heures et indique son heure de début
(`P-8`). Si cette règle casse, une météo passée peut ressembler à une prévision, ou
l'heure en cours peut disparaître trop tôt.

## Cas

```gherkin
Étant donné ces prévisions pour le 15/01/2027, en heure de La Réunion :
  | heures           | température | pluie | vent moyen | rafales |
  | de 00h00 à 08h00 | 15 °C       | 0 mm  | 10 km/h    | 15 km/h |
  | 09h00            | 35 °C       | 8 mm  | 60 km/h    | 90 km/h |
  | 10h00            | 30 °C       | 3 mm  | 40 km/h    | 70 km/h |
  | de 11h00 à 22h00 | 25 °C       | 0 mm  | 10 km/h    | 15 km/h |
  | 23h00            | 20 °C       | 1 mm  | 20 km/h    | 30 km/h |
Et des prévisions complètes pour le 16/01 et le 17/01

# Heures affichées et synthèse
Quand l'application prépare les prévisions à chacune de ces heures du 15/01
Alors, pour aujourd'hui, les heures affichées et la synthèse sont :
  | horloge | première heure | nombre d'heures | température minimale | température maximale | pluie totale | vent moyen maximal | rafales maximales |
  | 00h00   | 00h00          | 24              | 15 °C                | 35 °C                | 12 mm        | 60 km/h            | 90 km/h           |
  | 10h40   | 10h00          | 14              | 20 °C                | 30 °C                | 4 mm         | 40 km/h            | 70 km/h           |
  | 10h59   | 10h00          | 14              | 20 °C                | 30 °C                | 4 mm         | 40 km/h            | 70 km/h           |
  | 11h00   | 11h00          | 13              | 20 °C                | 25 °C                | 1 mm         | 20 km/h            | 30 km/h           |
  | 23h59   | 23h00          | 1               | 20 °C                | 20 °C                | 1 mm         | 20 km/h            | 30 km/h           |
Et la synthèse d'aujourd'hui indique la première heure utilisée
Et elle n'est jamais indiquée comme partielle
Et demain et après-demain gardent leurs 24 heures et leur synthèse complète

# Heure passée manquante
Étant donné qu'il manque seulement la prévision du 15/01 à 09h00
Quand l'application prépare les prévisions à 10h40
Alors aujourd'hui a les mêmes heures et la même synthèse que dans le tableau à 10h40
Et sa synthèse n'est pas indiquée comme partielle
```

## Données

| Élément | Valeur |
|---|---:|
| Date du test | 15/01/2027 (La Réunion, UTC+4) |
| Fuseau du test | UTC |
| Durée d'une prévision horaire | de son heure de début incluse à l'heure suivante, exclue |
| Prévisions | fournies de nouveau pour chaque calcul, mises à jour à la dernière heure exacte ; âge maximal de 6 h |
| Ensoleillement | présent à chaque heure ; il n'entre pas dans la synthèse |
| Prévisions de demain et d'après-demain | 24 °C, 0,5 mm, vent moyen de 12 km/h et rafales de 25 km/h à chaque heure |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Heures à 00h00 | 24 | de 00h00 à 23h00 ; aucune heure n'est passée |
| Heures à 10h40 et à 10h59 | 14 | de 10h00 à 23h00 : 24 − 10 |
| Heures à 11h00 | 13 | l'heure de 10h00 est terminée : 24 − 11 |
| Heures à 23h59 | 1 | seulement 23h00 |
| Pluie à 00h00 | 12 mm | 8 + 3 + 1 |
| Pluie à 10h40 et à 10h59 | 4 mm | 3 + 1 ; les 8 mm de 09h00 sont passés |
| Pluie à 11h00 et à 23h59 | 1 mm | seulement à 23h00 |
| Températures à 10h40 | 20 et 30 °C | 15 et 35 °C concernent des heures passées |
| Synthèses de demain et d'après-demain | 24 °C (minimum et maximum), 12 mm, 12 et 25 km/h | 24 × 0,5 = 12 mm ; autres valeurs constantes |
| Synthèses partielles | 0 | les heures passées ne sont pas attendues, même si l'une d'elles manque |

## Ce que ce cas ne vérifie pas

- une heure en cours ou à venir manquante, couverte par `CASE-METEO-13` ;
- le changement de jour, couvert par `CASE-METEO-15` ;
- la météo gardée sur un tronçon si le départ est passé, et son absence de la vue horaire, couvertes par `CASE-METEO-32` ;
- les heures affichées sur la page complète d'un spot, couvertes par `CASE-PECHE-03` ;
- l'affichage de l'heure de début de la synthèse, couvert par `CASE-METEO-40` ;
- la mise à jour automatique d'une page restée ouverte, que la spec ne définit pas.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_14_heures_passees_et_heure_en_cours`
**Fichier :** server/tests/tests-unitaires/meteo/case-meteo-14.test.ts

## Revue du test automatisé

- [ ] Le test s'exécute en UTC et utilise l'horloge injectée pour les cinq heures.
- [ ] Chaque calcul reçoit toutes les heures du jour, y compris celles déjà passées.
- [ ] Le test vérifie la liste exacte des heures, et pas seulement leur nombre.
- [ ] Le test vérifie les cinq valeurs de la synthèse et son heure de début à chaque fois.
- [ ] Pour l'heure passée manquante, seule la prévision de 09h00 est retirée.
- [ ] Le test échoue si l'heure de 10h00 est volontairement retirée à 10h40 ou gardée à 11h00.
- [ ] Le test échoue si les heures passées sont volontairement utilisées dans la synthèse.
- [ ] Le test échoue si une heure passée manquante rend volontairement la synthèse partielle.
- [ ] Le test échoue si les mêmes heures de demain ou d'après-demain sont volontairement retirées.
- [ ] Le test échoue si l'heure en cours est volontairement calculée en UTC.
- [ ] Le nom du test contient `CASE_METEO_14`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
