# CASE-METEO-27 — Chaque source coupée, puis périmée

**Spécification :** `SPEC-METEO-06`
**Critère d'acceptation :** `AC-3` ; cas limites 8 et 10
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Chaque source est coupée, puis sa donnée devient périmée. L'application doit donner
un message clair et n'inventer aucune valeur (`REQ-103`, `R-07`). Une panne commence
au premier échec et finit au premier essai réussi (`P-16`). Pendant une panne, une
prévision ou une donnée marine encore à jour est gardée avec sa date (`P-1`, à
valider par l'équipe et le client). Si cette règle casse, une panne peut passer
inaperçue, ou une fausse valeur peut sembler réelle.

## Cas

```gherkin
Étant donné toutes les sources du registre de l'application
Et un scénario de test pour chaque source, chacun de ses types de données et chaque réponse qui les utilise
Et un utilisateur connecté

# Toutes les sources
Quand on compare la liste des scénarios au registre
Alors chaque source du registre a un scénario pour chacun de ses types de données
Et chaque scénario correspond à une source et à un type de données du registre
Quand une source de test sans scénario est ajoutée à une copie du registre
Alors cette comparaison échoue et nomme la source

# Source coupée ou donnée périmée
Quand on teste séparément chaque source, avec une nouvelle base, dans ces situations :
  | n° | première donnée | essais suivants                             | horloge |
  | 1  | aucune          | échecs depuis 07h05                         | 08h30   |
  | 2  | reçue à 07h05   | échecs depuis 08h05                         | 08h30   |
  | 3  | reçue à 07h05   | échecs depuis 08h05                         | 13h01   |
  | 4  | reçue à 07h05   | aucun essai                                 | 13h01   |
  | 5  | reçue à 07h05   | échec à 08h05, puis nouvelle donnée à 09h05 | 09h30   |
Alors, pour les prévisions et les données marines, chaque réponse concernée donne :
  | n° | valeur               | date de mise à jour | message             |
  | 1  | aucune               | aucune              | panne, indisponible |
  | 2  | valeur reçue à 07h05 | 07h00               | panne               |
  | 3  | aucune               | 07h00               | panne, indisponible |
  | 4  | aucune               | 07h00               | indisponible        |
  | 5  | nouvelle valeur      | 09h00               | aucun               |
Et pour les vigilances, les dates et les messages sont les mêmes que dans ce tableau
Et leurs niveaux sont absents dans les situations 1, 3 et 4
Et l'absence de vigilance n'est jamais confirmée dans les situations 1 à 4
Et aucune valeur absente des données reçues n'apparaît
Et aucune source n'est remplacée par une autre
Et dans chaque situation, la consultation réussit sans signaler que l'utilisateur est hors connexion
```

## Données

| Élément | Valeur |
|---|---:|
| Date du test | 15/01/2027 (La Réunion, UTC+4), avec l'horloge injectée |
| Fuseau du test | UTC |
| Registre | celui de l'application, lu par le test ; les connecteurs sont remplacés par des sources simulées |
| Sources prévues par l'`ADR-005` | Open-Meteo Forecast, Open-Meteo Marine et vigilances Météo-France |
| Première donnée | mise à jour à 07h00, avec des valeurs de test différentes pour chaque source |
| Nouvelle donnée dans la situation 5 | mise à jour à 09h00, avec d'autres valeurs |
| Vigilance dans la première et la nouvelle donnée | jaune pour la zone testée : ce n'est pas une vigilance majeure |
| Âge maximal de chaque type | 6 h (paramètre de test) |
| Essais suivants | toutes les heures, sauf dans la situation 4 ; la source est prévue pour être mise à jour chaque heure |
| Plafonds d'appels | 100 par source, jamais atteints |
| Éléments consultés | deux zones, un itinéraire qui les traverse et deux spots dans ces zones |
| Réponses vérifiées | prévisions, itinéraire, recommandation de pêche, spots et comparateur, quand ils utilisent la donnée |
| Réponses avec une donnée utilisée sans être affichée | pas de valeur ni de date exigée ; le message reste obligatoire |
| Autres sources | disponibles et à jour |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Sources testées | N sur N, avec N ≥ 3 | toutes les sources du registre |
| Situations testées | 5 × le nombre de paires source et type de données | une fois par réponse concernée |
| Âge de la donnée dans la situation 2 | 1 h 30 : à jour | 08h30 − 07h00 ≤ 6 h |
| Âge dans les situations 3 et 4 | 6 h 01 : périmée | 13h01 − 07h00 > 6 h |
| Situation 2, prévisions et données marines | valeur gardée, avec sa date et un message de panne | encore à jour (`P-1`) |
| Situation 3 | panne et donnée périmée : dernière date seulement | 6 h 01 > 6 h |
| Situation 4 | donnée périmée, mais aucune panne | aucun essai n'a échoué |
| Situation 5 | fin de la panne à 09h05 | premier essai réussi ; âge de 30 min à 09h30 |
| Valeurs inventées ou venant d'une autre source | 0 | dans toutes les réponses |

## Ce que ce cas ne vérifie pas

- le niveau d'une vigilance encore à jour pendant une panne, couvert par `CASE-METEO-46`, ainsi qu'un plafond ou un quota atteint pour cette source ;
- l'état des sentiers : `CASE-TRAIL-21` couvre les pannes et les données périmées, `CASE-REF-34` une donnée jamais reçue ou périmée et `CASE-REF-36` un forçage ;
- les points d'eau indisponibles, couverts par `CASE-REF-13` et `CASE-CALC-38`, car leur import n'est pas une collecte planifiée ;
- l'âge exact de 6 h, couvert par `CASE-METEO-26` ;
- les autres zones et sources qui restent disponibles, couvertes par `CASE-METEO-28` ;
- un plafond ou un quota atteint pour les autres sources, couvert par `CASE-METEO-35` ;
- le nom de l'élément, couvert par `CASE-METEO-30` ou par `CASE-COMP-01` pour le comparateur ;
- la lecture des erreurs par les connecteurs, couverte par `CASE-METEO-45`, et l'affichage, couvert par `CASE-METEO-31` et `CASE-METEO-43` ;
- les effets sur les calculs, couverts par `CASE-CALC-25`, `CASE-CALC-27`, `CASE-PECHE-02` et `CASE-COMP-02`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_27_chaque_source_coupee_puis_perimee`
**Fichier :** server/tests/tests-integration/meteo/case-meteo-27.test.ts

## Revue du test automatisé

- [ ] Le test lit les sources et leurs types dans le registre de l'application ; il ne recopie pas cette liste dans son code.
- [ ] La liste des scénarios est séparée du registre, et le test les compare dans les deux sens.
- [ ] L'ajout d'une source dans une copie du registre prouve que l'oubli d'un scénario est détecté.
- [ ] Chaque situation commence avec une nouvelle base et une seule source à tester.
- [ ] Les données passent par la collecte normale ; seule l'horloge avance pour les rendre périmées.
- [ ] Toutes les réponses concernées sont vérifiées pour les deux zones et les deux spots.
- [ ] Le test vérifie la valeur, la date, la panne et l'indisponibilité séparément.
- [ ] Dans la situation 4, la collecte est arrêtée sans simuler d'échec.
- [ ] Le test échoue si la donnée à jour disparaît volontairement dans la situation 2.
- [ ] Le test échoue si une donnée périmée est volontairement gardée dans la situation 3 ou 4.
- [ ] Le test échoue si la panne n'est volontairement pas signalée ou continue après 09h05.
- [ ] Le test échoue si une donnée périmée est volontairement signalée comme une panne dans la situation 4.
- [ ] Le test échoue si une valeur ou une date est volontairement inventée, ou si une autre source est utilisée.
- [ ] Le test échoue si l'absence de vigilance est volontairement confirmée dans les situations 1 à 4.
- [ ] Le test échoue si le scénario d'une source ou d'un type de données est volontairement supprimé.
- [ ] Le nom du test contient `CASE_METEO_27`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
