# CASE-METEO-29 — Nouvel âge maximal appliqué à la lecture suivante

**Spécification :** `SPEC-METEO-06`
**Critère d'acceptation :** `AC-5` ; cas limite 4
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

L'âge maximal de chaque type de donnée peut être modifié sans changer le code de
l'application (`REQ-115`, `R-07`). Le nouveau réglage s'applique dès la lecture
suivante, même aux données déjà reçues. Si cette règle casse, une donnée trop
ancienne peut rester affichée, ou une donnée encore utile peut rester masquée.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 10h00, heure de La Réunion
Et des prévisions de « Cirque de Mafate » et des données marines du « Spot témoin », mises à jour à 05h00
Et des âges maximaux de 6 h pour les prévisions et de 6 h pour les données marines
Et un utilisateur connecté

Quand les âges maximaux sont modifiés à chaque étape, dans l'ordre
Et que l'utilisateur consulte les deux informations après chaque étape
Alors les résultats sont :
  | étape | âge maximal des prévisions | âge maximal des données marines | prévisions  | données marines |
  | 1     | 6 h                        | 6 h                             | disponibles | disponibles     |
  | 2     | 4 h                        | 6 h                             | périmées    | disponibles     |
  | 3     | 5 h                        | 6 h                             | disponibles | disponibles     |
  | 4     | 5 h                        | 4 h                             | disponibles | périmées        |
  | 5     | 6 h                        | 6 h                             | disponibles | disponibles     |
Et une donnée disponible a sa valeur d'origine et la date de 05h00, sans message d'indisponibilité
Et une donnée périmée n'a pas de valeur, mais un message et la date de 05h00
Et pendant les cinq étapes, l'horloge ne change pas, l'application n'est pas redémarrée et aucune source n'est appelée
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 10h00 (La Réunion, UTC+4) |
| Étape 1 | réglages de départ, sans modification |
| Réception des deux informations | 15/01/2027 à 05h05, par la collecte normale |
| Valeurs reçues | 18 °C à 10h00 pour les prévisions, et houle de 1,2 m |
| Modification d'un âge maximal | par la fonction prévue, comme dans `CASE-ARCH-16` |
| Collecte | arrêtée après la première réception, sans échec |
| Base de données | la même pendant tout le test ; les données reçues ne sont pas modifiées |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Âge des deux informations | 5 h aux cinq étapes | 10h00 − 05h00 |
| Étape 1 | deux données disponibles | 5 ≤ 6 |
| Étape 2 | prévisions périmées | 5 > 4 ; pour les données marines, 5 ≤ 6 |
| Étape 3 | prévisions disponibles | 5 ≤ 5 : la limite est incluse |
| Étape 4 | données marines périmées | 5 > 4 ; pour les prévisions, 5 ≤ 5 |
| Étape 5 | deux données disponibles | 5 ≤ 6 ; les valeurs d'origine ont été conservées |
| Appels aux sources et redémarrages | 0 | les mêmes données sont relues |

## Ce que ce cas ne vérifie pas

- la limite de chaque type quand l'horloge avance, couverte par `CASE-METEO-26` ;
- les droits, l'enregistrement et le mécanisme général de modification, couverts par `CASE-ARCH-16` ;
- le refus d'un âge nul ou négatif, couvert par `CASE-ARCH-17` ;
- l'effet de l'âge maximal sur les pluies conservées, couvert par `CASE-METEO-21` ;
- les valeurs réelles des âges maximaux, à proposer par l'équipe ;
- un calcul déjà commencé pendant la modification, couvert par `CASE-ARCH-16`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_29_nouvel_age_maximal_a_la_lecture_suivante`
**Fichier :** server/tests/tests-integration/meteo/case-meteo-29.test.ts

## Revue du test automatisé

- [ ] Le test modifie les réglages avec la fonction prévue, sans changer directement une valeur en mémoire.
- [ ] Les cinq étapes utilisent la même application, la même base et la même horloge.
- [ ] Le test consulte les deux informations par les réponses normales après chaque étape.
- [ ] Le test vérifie les valeurs, la date de mise à jour et l'absence de valeur périmée.
- [ ] Le test compte les appels aux sources pendant les cinq étapes.
- [ ] Le test échoue si l'ancien âge maximal est volontairement gardé en mémoire.
- [ ] Le test échoue si l'âge maximal est volontairement appliqué seulement aux nouvelles données.
- [ ] Le test échoue si un changement des prévisions modifie volontairement les données marines, ou l'inverse.
- [ ] Le test échoue si la limite de 5 h est volontairement exclue à l'étape 3.
- [ ] Le test échoue si une donnée périmée est volontairement supprimée et ne peut plus revenir à l'étape 5.
- [ ] Le nom du test contient `CASE_METEO_29`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
