# CASE-METEO-25 — Date de mise à jour de chaque information externe

**Spécification :** `SPEC-METEO-06`
**Critère d'acceptation :** `AC-1` ; cas limite 10
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Le serveur joint une date de mise à jour à chaque information externe (`REQ-104`).
Pour les vigilances et les points d'eau, c'est une extension décidée par l'équipe.
Si rien n'a été reçu, aucune date n'est inventée (`R-07`). Si cette règle casse,
l'utilisateur ne peut pas savoir si une information est récente, ou peut faire
confiance à une fausse date.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 08h00, heure de La Réunion
Et la zone « Côte Ouest », traversée par le sentier « S1 », et le « Spot témoin » dans cette zone
Et un utilisateur connecté

# Données reçues
Étant donné ces informations, à jour, reçues de sources simulées :
  | information     | élément               | mise à jour   | reçue à       |
  | prévisions      | Côte Ouest            | 15/01 à 07h00 | 15/01 à 07h05 |
  | vigilances      | Côte Ouest            | 15/01 à 07h30 | 15/01 à 07h35 |
  | données marines | Spot témoin           | 15/01 à 06h00 | 15/01 à 06h10 |
  | état du sentier | S1                    | 14/01 à 18h00 | 15/01 à 05h00 |
  | points d'eau    | itinéraire sur « S1 » | 10/01 à 12h00 | 12/01 à 09h00 |
Quand l'utilisateur consulte l'itinéraire sur « S1 », puis les prévisions de sa zone et la page du « Spot témoin »
Alors chaque information reçue est présente avec sa propre date de mise à jour
Et les prévisions et les vigilances ont la même date dans toutes les réponses qui les contiennent

# Aucune donnée reçue
Étant donné une base sans information externe
Et chacune des cinq sources en panne depuis le début
Quand l'utilisateur fait les mêmes consultations
Alors chacune des cinq informations est signalée comme indisponible
Et aucune n'a de valeur, de date de mise à jour ou de date de réception
Et les consultations réussissent
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 08h00 (La Réunion, UTC+4) |
| Fuseau du test | UTC ; les dates des réponses sont comparées avec leur décalage horaire |
| Âges maximaux | prévisions et données marines : 6 h ; vigilances : 3 h ; état : 24 h ; points d'eau : 30 jours (paramètres de test) |
| Sources d'état et de points d'eau | simulées pour ce test ; l'`ADR-005` ne prévoit pas de source automatique pour l'état |
| Prévisions | couvrent l'itinéraire et les trois jours |
| Point d'eau de départ | un point, sur le tracé de « S1 » |
| État de « S1 » | « ouvert » ; aucun forçage ni règle de sécurité |
| Seconde partie | nouvelle base ; les sentiers, les spots, les zones et le compte sont gardés |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Informations avec une date | 5 sur 5 | une date par type de donnée |
| Dates égales à la date de réception | 0 sur 5 | les dates de mise à jour sont toutes différentes des dates de réception |
| Dates égales à l'horloge | 0 sur 5 | aucune mise à jour n'a eu lieu le 15/01 à 08h00 |
| Âge des prévisions | 1 h ≤ 6 h | 08h00 − 07h00 |
| Âge des vigilances | 30 min ≤ 3 h | 08h00 − 07h30 |
| Âge des données marines | 2 h ≤ 6 h | 08h00 − 06h00 |
| Âge de l'état | 14 h ≤ 24 h | du 14/01 à 18h00 au 15/01 à 08h00 |
| Âge des points d'eau | 4 jours et 20 h ≤ 30 jours | du 10/01 à 12h00 au 15/01 à 08h00 |
| Sans donnée reçue | 5 messages, 0 valeur et 0 date | un message par type de donnée |

## Ce que ce cas ne vérifie pas

- la durée pendant laquelle une donnée reste utilisable, couverte par `CASE-METEO-26` ;
- les pannes de chaque source après une première réponse, couvertes par `CASE-METEO-27` ;
- une réponse sans date de mise à jour, couverte par `CASE-METEO-44` ;
- les dates de plusieurs zones, couvertes par `CASE-METEO-12` ;
- l'état d'un sentier sans source ou avec un forçage, couvert par `CASE-TRAIL-21` ;
- la date enregistrée pour les points d'eau, couverte par `CASE-REF-13`, leur choix et leur date dans le résultat, couverts par `CASE-CALC-18`, et l'avertissement `R-09`, couvert par `CASE-CALC-38` ;
- les dates dans la recommandation de pêche, couvertes par `CASE-PECHE-02`, et dans le comparateur, couvertes par `CASE-COMP-01` ;
- le nom de l'élément dans chaque message, couvert par `CASE-METEO-30` ;
- l'affichage des dates : `CASE-TRAIL-68` pour les états et `CASE-METEO-43` pour les autres données.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_25_date_de_chaque_information_externe`
**Fichier :** server/tests/tests-integration/meteo/case-meteo-25.test.ts

## Revue du test automatisé

- [ ] Les cinq informations sont enregistrées par leur collecte ou leur import normal, pas directement dans la base.
- [ ] Le test vérifie que chaque information est présente avant de vérifier sa date.
- [ ] Les cinq dates de mise à jour sont différentes entre elles, de la date de réception et de l'horloge.
- [ ] Le test vérifie toutes les réponses qui contiennent les prévisions ou les vigilances.
- [ ] La seconde partie commence avec une base sans donnée externe et des sources déjà en panne.
- [ ] Sans donnée reçue, aucun champ ne contient de date vide, minimale ou égale à l'horloge.
- [ ] Le test échoue si la date de réception remplace volontairement la date de mise à jour.
- [ ] Le test échoue si l'heure de consultation est volontairement donnée comme date.
- [ ] Le test échoue si une seule date est volontairement utilisée pour toutes les informations.
- [ ] Le test échoue si la date d'un des cinq types est volontairement absente.
- [ ] Le test échoue si une date est volontairement inventée quand rien n'a été reçu.
- [ ] Le nom du test contient `CASE_METEO_25`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
