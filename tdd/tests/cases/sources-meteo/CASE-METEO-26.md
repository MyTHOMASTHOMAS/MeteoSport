# CASE-METEO-26 — Donnée à jour jusqu'à l'âge maximal inclus

**Spécification :** `SPEC-METEO-06`
**Critère d'acceptation :** `AC-2` ; cas limite 1
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Une donnée reste utilisable jusqu'à l'âge maximal de son type. Au-delà, elle est
remplacée par un message avec sa dernière date (`REQ-103`, `REQ-104`, `R-07`).
L'équipe inclut la limite : une donnée qui a exactement l'âge maximal est encore à
jour. Si cette règle casse, une information ancienne peut sembler actuelle, ou une
information encore utile peut disparaître.

## Cas

```gherkin
Étant donné ces informations, reçues de sources qui n'ont jamais été en panne :
  | information     | élément          | valeur reçue             | mise à jour        | âge maximal |
  | prévisions      | Cirque de Mafate | 18 °C à 13h00            | 15/01/2027 à 06h00 | 6 h         |
  | données marines | Spot témoin      | houle de 1,2 m           | 15/01/2027 à 07h00 | 4 h         |
  | vigilances      | Cirque de Mafate | aucune vigilance majeure | 15/01/2027 à 08h30 | 3 h         |
  | état du sentier | S1               | ouvert                   | 14/01/2027 à 09h00 | 24 h        |
  | points d'eau    | S1               | 1 point d'eau            | 16/12/2026 à 10h00 | 30 jours    |
Et aucune nouvelle collecte avant la dernière partie du test
Et un utilisateur connecté

# Limite de chaque type
Quand il consulte chaque information à ces deux heures du 15/01/2027
Alors elle est à jour à la première heure et périmée à la seconde :
  | information     | encore à jour | périmée |
  | état du sentier | 09h00         | 09h01   |
  | points d'eau    | 10h00         | 10h01   |
  | données marines | 11h00         | 11h01   |
  | vigilances      | 11h30         | 11h31   |
  | prévisions      | 12h00         | 12h01   |
Et à la première heure, sa valeur et sa date de mise à jour sont fournies, sans message d'indisponibilité
Et à la seconde heure, aucune valeur n'est fournie
Et un message concerne l'élément indiqué et donne la dernière date de mise à jour
Et à 11h31, l'absence de vigilance n'est plus confirmée
Et à 09h01, l'état de « S1 » est « inconnu — source indisponible » et le sentier n'est pas désactivé
Et aucun message ne signale une panne de la source

# Nouvelle donnée
Quand une collecte reçoit à 12h05 des prévisions mises à jour à 12h00, avec 23 °C à 13h00
Et que l'utilisateur consulte de nouveau les prévisions de « Cirque de Mafate »
Alors il reçoit 23 °C et la date du 15/01/2027 à 12h00, sans message d'indisponibilité
```

## Données

| Élément | Valeur |
|---|---:|
| Heures | heure de La Réunion (UTC+4), avec l'horloge injectée |
| Fuseau du test | UTC |
| Date de réception | 10 minutes après chaque mise à jour |
| Âges maximaux | paramètres de test, différents pour chaque type |
| Sources d'état et de points d'eau | simulées pour ce test |
| « S1 » | aucune règle de sécurité ni aucun forçage ; un point d'eau sur son tracé |
| Type de consultation | la réponse normale de l'application pour chaque information : itinéraire, prévisions ou spot |
| Base de données | la même pendant tout le test ; les données ne sont pas modifiées directement |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| État à 09h00 et à 09h01 | 24 h, puis 24 h 01 | depuis le 14/01 à 09h00 |
| Points d'eau à 10h00 et à 10h01 | 30 jours, puis 30 jours et 1 min | 15 jours en décembre + 15 jours en janvier |
| Données marines à 11h00 et à 11h01 | 4 h, puis 4 h 01 | depuis 07h00 |
| Vigilances à 11h30 et à 11h31 | 3 h, puis 3 h 01 | depuis 08h30 |
| Prévisions à 12h00 et à 12h01 | 6 h, puis 6 h 01 | depuis 06h00 |
| Informations à jour à la première heure | 5 sur 5 | âge égal à l'âge maximal |
| Informations périmées à la seconde heure | 5 sur 5 | âge supérieur à l'âge maximal d'une minute |
| Âge depuis la réception à la seconde heure | encore inférieur à l'âge maximal | 10 min de moins ; cette date n'est pas utilisée |
| Nouvelle prévision à 12h05 | à jour, 5 min | 12h05 − 12h00 |

## Ce que ce cas ne vérifie pas

- la date de mise à jour des autres informations, couverte par `CASE-METEO-25` ;
- une source en panne, couverte par `CASE-METEO-27`, et une panne des vigilances, couverte par `CASE-METEO-46` ;
- les autres zones et sources qui restent disponibles, couvertes par `CASE-METEO-28` ;
- la modification de l'âge maximal, couverte par `CASE-METEO-29` ;
- une source sans date de mise à jour, couverte par `CASE-METEO-44` ;
- les différents états d'un sentier, couverts par `CASE-TRAIL-21`, et l'avertissement des points d'eau, couvert par `CASE-CALC-38` ;
- les effets sur le verdict, couverts par `CASE-CALC-25` et `CASE-CALC-27`, et sur la pêche, couverts par `CASE-PECHE-02` ;
- l'affichage des dates et des messages, couvert par `CASE-METEO-43` et `CASE-TRAIL-68`, et leur formulation exacte.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_26_donnee_a_jour_jusqu_a_l_age_maximal`
**Fichier :** server/tests/tests-integration/meteo/case-meteo-26.test.ts

## Revue du test automatisé

- [ ] Les données sont reçues normalement, puis l'horloge injectée avance ; le test ne change pas directement leur statut.
- [ ] Le test consulte chaque information aux deux heures, dans l'ordre du temps.
- [ ] Les collectes sont arrêtées sans simuler d'erreur : aucune source n'est en panne.
- [ ] Le test vérifie la valeur à la première heure et son absence complète à la seconde.
- [ ] Le test vérifie la date et l'élément indiqués dans chaque message.
- [ ] Les âges maximaux sont lus dans les paramètres ; ils ne sont pas écrits dans le code de l'application.
- [ ] Le test échoue si une donnée qui a exactement l'âge maximal est volontairement refusée.
- [ ] Le test échoue si une donnée périmée est volontairement encore utilisée.
- [ ] Le test échoue si l'âge est volontairement compté depuis la réception.
- [ ] Le test échoue si le même âge maximal est volontairement utilisé pour tous les types.
- [ ] Le test échoue si la dernière date disparaît volontairement du message.
- [ ] Le test échoue si des vigilances périmées confirment volontairement l'absence de vigilance.
- [ ] Le test échoue si la nouvelle prévision n'est volontairement pas utilisée.
- [ ] Le nom du test contient `CASE_METEO_26`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
