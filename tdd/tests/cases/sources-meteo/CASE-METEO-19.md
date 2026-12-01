# CASE-METEO-19 — Pluies reçues conservées par zone et par heure

**Spécification :** `SPEC-METEO-05`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

L'application conserve les pluies reçues pour chaque zone et chaque heure (`R-10`).
Faute d'observations gratuites, elle utilise la dernière prévision reçue pour chaque
heure terminée (`ADR-005`). Si cette règle casse, des pluies manquent ou sont
rattachées à une autre zone, et les cumuls utilisés pour la sécurité sont faux.

## Cas

```gherkin
Étant donné les zones « A » et « B », sans aucune pluie conservée le 15/01/2027 à 09h00
Et ces pluies reçues pendant deux collectes, en heure de La Réunion :
  | reçue à | mise à jour | zone | 09h00  | 10h00 | 11h00  |
  | 09h05   | 09h00       | A    | 1 mm   | 2 mm  | 3 mm   |
  | 09h05   | 09h00       | B    | 0 mm   | 5 mm  | aucune |
  | 10h05   | 10h00       | A    | aucune | 4 mm  | 6 mm   |
  | 10h05   | 10h00       | B    | aucune | 7 mm  | aucune |

Quand on lit l'historique des heures terminées à chacune de ces heures
Alors il contient exactement ces pluies, avec leur date de mise à jour :
  | horloge | zone | 09h00        | 10h00        | 11h00        |
  | 09h59   | A    | absente      | absente      | absente      |
  | 09h59   | B    | absente      | absente      | absente      |
  | 10h10   | A    | 1 mm (09h00) | absente      | absente      |
  | 10h10   | B    | 0 mm (09h00) | absente      | absente      |
  | 11h10   | A    | 1 mm (09h00) | 4 mm (10h00) | absente      |
  | 11h10   | B    | 0 mm (09h00) | 7 mm (10h00) | absente      |
  | 12h10   | A    | 1 mm (09h00) | 4 mm (10h00) | 6 mm (10h00) |
  | 12h10   | B    | 0 mm (09h00) | 7 mm (10h00) | absente      |
Et l'application est redémarrée avec la même base entre les lectures de 11h10 et de 12h10
Et aucune collecte n'a lieu après celle de 10h05
```

## Données

| Élément | Valeur |
|---|---:|
| Date du test | 15/01/2027 (La Réunion, UTC+4) |
| Fuseau du test | UTC |
| Collectes | passent par le service de collecte, avec une source simulée |
| « aucune » dans une réponse | l'heure est absente de la réponse |
| Autres mesures | présentes à chaque heure reçue |
| Autres heures | aucune |
| Âge maximal des prévisions | 6 h (paramètre de test) |
| Durée de conservation | 72 h (paramètre de test) ; aucune suppression pendant le test |
| Base de données | PostgreSQL (`db-test`), la même avant et après le redémarrage |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Heures terminées à 09h59 | aucune | l'heure de 09h00 finit à 10h00 |
| Pluie de `A` à 10h00 | 4 mm, mise à jour à 10h00 | la seconde prévision remplace les 2 mm |
| Pluie de `A` à 11h00 | 6 mm, mise à jour à 10h00 | dernière prévision reçue, disponible quand l'heure se termine à 12h00 |
| Pluie de `B` à 09h00 | 0 mm, mise à jour à 09h00 | une pluie nulle est une vraie valeur |
| Pluie de `B` à 11h00 | absente | jamais reçue ; elle n'est pas remplacée par 0 |
| Pluies lues à 10h10, 11h10 et 12h10 | 2, 4 et 5 | 1 + 1 ; 2 + 2 ; 3 + 2 |
| Début de l'heure de 09h00 en UTC | 05h00 | 09h00 − 4 h |

## Ce que ce cas ne vérifie pas

- le calcul d'un cumul, couvert par `CASE-METEO-20` ;
- une heure absente ou une prévision trop ancienne, couvertes par `CASE-METEO-21` ;
- l'ordre de réception et les dates identiques, couverts par `CASE-METEO-23` ;
- la suppression des anciennes pluies, couverte par `CASE-METEO-24` ;
- l'absence de l'historique dans les réponses destinées aux écrans, couverte par `CASE-METEO-22` ;
- une zone retirée, couverte par `CASE-METEO-42` ;
- la différence entre la pluie prévue et la pluie réelle : l'historique n'utilise pas d'observations.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_19_pluies_conservees_par_zone_et_par_heure`
**Fichier :** server/tests/tests-integration/meteo/case-meteo-19.test.ts

## Revue du test automatisé

- [ ] Les pluies sont enregistrées par le service de collecte ; le test ne les ajoute pas directement dans la base.
- [ ] Le test lit l'historique avec le dépôt ou le service interne, sans créer de route pour les écrans.
- [ ] Le test avance l'horloge injectée et s'exécute en UTC, sans attente réelle.
- [ ] Le test vérifie la zone, la date complète, la pluie et la date de mise à jour de chaque heure.
- [ ] Le redémarrage garde la base, mais aucune donnée en mémoire.
- [ ] Une pluie de 0 mm est distincte d'une pluie absente.
- [ ] Le test échoue si les pluies des deux zones sont volontairement mélangées.
- [ ] Le test échoue si une heure qui n'est pas terminée est volontairement ajoutée à l'historique.
- [ ] Le test échoue si la première prévision de 10h00 est volontairement gardée.
- [ ] Le test échoue si la pluie de 11h00 est volontairement perdue faute de nouvelle collecte.
- [ ] Le test échoue si la seconde collecte efface volontairement l'heure de 09h00.
- [ ] Le test échoue si l'heure UTC est volontairement enregistrée comme une heure de La Réunion.
- [ ] Le nom du test contient `CASE_METEO_19`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
