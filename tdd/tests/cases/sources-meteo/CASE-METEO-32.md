# CASE-METEO-32 — Départ passé : dernière prévision à jour gardée

**Spécification :** `SPEC-METEO-04`
**Critère d'acceptation :** `AC-4` ; cas limite 4
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

L'utilisateur peut rouvrir dans la journée un itinéraire déjà préparé, même si son
départ est passé. Par décision de l'équipe, chaque tronçon garde alors la dernière
prévision reçue pour son heure de passage, si elle est encore à jour. Ce n'est
jamais une observation. Sinon, sa météo est indisponible (`REQ-103`, `REQ-104`,
`R-07`). Les heures passées ne reviennent pas dans la vue horaire. Si cette règle
casse, une collecte peut effacer une prévision utile, ou une prévision trop
ancienne peut sembler actuelle.

## Cas

```gherkin
Étant donné un itinéraire dans la zone « Z1 », préparé le 15/01/2027 à 07h30 avec un départ à 08h10
Et ces passages sur six tronçons :
  | tronçon | du    | au    |
  | T1      | 08h10 | 08h50 |
  | T2      | 09h10 | 09h50 |
  | T3      | 10h10 | 10h50 |
  | T4      | 11h10 | 11h50 |
  | T5      | 12h10 | 12h50 |
  | T6      | 13h10 | 13h50 |
Et ces trois collectes réussies de prévisions pour « Z1 » :
  | reçue à | mise à jour | 08h00  | 09h00  | 10h00  | 11h00  | 12h00 | 13h00 |
  | 07h05   | 07h00       | 18 °C  | 19 °C  | 20 °C  | aucune | 22 °C | 23 °C |
  | 09h05   | 09h00       | aucune | 29 °C  | 30 °C  | aucune | 32 °C | 33 °C |
  | 12h05   | 12h00       | aucune | aucune | aucune | aucune | 42 °C | 43 °C |

# Météo des tronçons
Quand l'application évalue de nouveau cet itinéraire à chacune de ces heures
Alors la température et la date de mise à jour de chaque tronçon sont :
  | horloge | T1                  | T2                  | T3                  | T4                 | T5           | T6           |
  | 12h30   | 18 °C, 07h00        | 29 °C, 09h00        | 30 °C, 09h00        | indisponible, sans | 42 °C, 12h00 | 43 °C, 12h00 |
  | 13h00   | 18 °C, 07h00        | 29 °C, 09h00        | 30 °C, 09h00        | indisponible, sans | 42 °C, 12h00 | 43 °C, 12h00 |
  | 13h01   | indisponible, 07h00 | 29 °C, 09h00        | 30 °C, 09h00        | indisponible, sans | 42 °C, 12h00 | 43 °C, 12h00 |
  | 15h01   | indisponible, 07h00 | indisponible, 09h00 | indisponible, 09h00 | indisponible, sans | 42 °C, 12h00 | 43 °C, 12h00 |
Et les passages gardent leurs heures de départ et d'arrivée
Et chaque valeur est présentée comme une prévision, jamais comme une observation
Et chaque météo indisponible est signalée, sans valeur

# Vue horaire
Quand l'application prépare la vue horaire de « Z1 » à ces mêmes heures
Alors la première heure affichée aujourd'hui est :
  | horloge | première heure |
  | 12h30   | 12h00          |
  | 13h00   | 13h00          |
  | 13h01   | 13h00          |
  | 15h01   | 15h00          |
Et aucune heure antérieure n'est présente
```

## Données

| Élément | Valeur |
|---|---:|
| Date du test | 15/01/2027 (La Réunion, UTC+4) |
| Fuseau du test | UTC |
| « indisponible, sans » | météo indisponible, sans date de mise à jour |
| Autre texte « indisponible » | météo indisponible, avec la date de la dernière mise à jour |
| Âge maximal des prévisions | 6 h (paramètre de test) |
| Heures de 14h00 à 23h00 | présentes dans les trois collectes, avec 35 °C |
| Heure de 11h00 | jamais fournie par la source |
| Heures absentes d'une collecte | absentes de la réponse ; elles ne contiennent pas de valeur vide |
| Autres mesures | présentes avec chaque température |
| Itinéraire | déjà construit et transmis au service d'évaluation, avec l'heure de départ d'origine |
| Base de données | la même pendant tout le test, sans purge |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Dernière prévision de `T1` | 18 °C, mise à jour à 07h00 | seule la première collecte contient 08h00 |
| Dernières prévisions de `T2` et `T3` | 29 et 30 °C, mises à jour à 09h00 | la deuxième collecte remplace la première ; la troisième ne contient pas ces heures |
| `T4` | indisponible, sans date | aucune prévision reçue pour 11h00 |
| Dernières prévisions de `T5` et `T6` | 42 et 43 °C, mises à jour à 12h00 | la troisième collecte contient les deux heures |
| Âge de la prévision de `T1` à 13h00 | 6 h : à jour | 13h00 − 07h00 ; la limite est incluse |
| Âge de la prévision de `T1` à 13h01 | 6 h 01 : périmée | 6 h 01 > 6 h |
| Âge des prévisions de `T2` et `T3` à 15h01 | 6 h 01 : périmées | 15h01 − 09h00 > 6 h |
| Âge des prévisions de `T5` et `T6` à 15h01 | 3 h 01 : à jour | 15h01 − 12h00 ≤ 6 h |
| Tronçons avec une météo | 5, 5, 4 et 2 sur 6 | à 12h30, 13h00, 13h01 et 15h01 |
| Heures passées dans la vue horaire | 0 à chaque fois | seules l'heure en cours et les suivantes sont affichées |

## Ce que ce cas ne vérifie pas

- le refus d'une heure de départ modifiée déjà passée, couvert par `CASE-TRAIL-04` ;
- la façon dont l'utilisateur rouvre l'itinéraire : aucune route n'est prévue pour cela, comme indiqué dans le sommaire ;
- les heures de passage, couvertes par `CASE-CALC-04` ;
- le choix de la prévision pour un passage, couvert par `CASE-METEO-16` ;
- les règles complètes de la vue horaire, couvertes par `CASE-METEO-14` ;
- l'âge maximal pour les autres données, couvert par `CASE-METEO-26` ;
- une réponse plus ancienne reçue en retard : pour l'historique des pluies, elle est couverte par `CASE-METEO-23` ;
- l'historique des pluies, qui n'est jamais affiché, couvert par `CASE-METEO-22` ;
- l'utilisation de ces prévisions dans le verdict et la formulation exacte des messages.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_32_depart_passe_derniere_prevision_a_jour`
**Fichier :** server/tests/tests-integration/meteo/case-meteo-32.test.ts

## Revue du test automatisé

- [ ] Les trois collectes passent par le vrai service et enregistrent leurs données dans `db-test`.
- [ ] Le test avance l'horloge injectée, sans attente réelle ni changement direct du statut des données.
- [ ] Le test appelle directement le service d'évaluation avec l'itinéraire déjà préparé ; il ne crée pas de route seulement pour le test.
- [ ] L'heure de départ reste 08h10 et n'est pas remplacée par l'heure actuelle.
- [ ] Le test vérifie les six tronçons et la vue horaire aux quatre heures.
- [ ] À 13h01 et 15h01, aucune valeur périmée n'est renvoyée, mais la date de mise à jour reste présente.
- [ ] Pour `T4`, aucune valeur ni date n'est inventée à partir de 10h00 ou de 12h00.
- [ ] Le test échoue si une collecte efface volontairement les heures absentes de sa réponse.
- [ ] Le test échoue si une ancienne prévision de la même heure est volontairement gardée.
- [ ] Le test échoue si la date de la dernière collecte de la zone est volontairement utilisée pour toutes ses heures.
- [ ] Le test échoue si une prévision de 6 h 01 est volontairement utilisée ou si celle de 6 h est refusée.
- [ ] Le test échoue si une heure passée est volontairement ajoutée à la vue horaire.
- [ ] Le test échoue si une prévision est volontairement présentée comme une observation.
- [ ] Le nom du test contient `CASE_METEO_32`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
