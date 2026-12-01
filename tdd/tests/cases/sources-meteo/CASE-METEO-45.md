# CASE-METEO-45 — Réponses et erreurs de chaque connecteur

**Spécification :** `SPEC-METEO-06`
**Critère d'acceptation :** `AC-3` (connecteurs) ; cas limite 8
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Chaque connecteur lit correctement les réponses de sa source et reconnaît chaque
type d'échec, sans inventer de valeur (`REQ-103`, `R-07`). En cas de refus pour
quota, il transmet aussi l'heure de reprise si la source l'indique (`P-18`). Si cette
règle casse, une erreur de la source peut sembler être une vraie donnée ou bloquer
l'application.

## Cas

```gherkin
Étant donné la liste des connecteurs de l'application
Et pour chacun, une réponse réelle enregistrée et des valeurs attendues lues à la main
Et l'horloge injectée fixée au 15/01/2027 à 08h00, heure de La Réunion

# Réponse normale
Quand chaque connecteur reçoit sa réponse enregistrée
Alors il renvoie les valeurs attendues avec leurs unités, leur élément et leurs heures en UTC
Et si une mesure facultative vaut « null » dans une copie de la réponse, il garde les autres valeurs et indique que cette mesure est absente

# Échecs
Quand chaque connecteur reçoit séparément chacune de ces réponses
Alors il renvoie ce type d'échec :
  | n° | réponse de la source                                | résultat du connecteur | heure de reprise |
  | 1  | erreur 500                                          | source en erreur       | aucune           |
  | 2  | erreur 503                                          | source en erreur       | aucune           |
  | 3  | aucune réponse après le délai maximal               | délai dépassé          | aucune           |
  | 4  | connexion interrompue                               | source en erreur       | aucune           |
  | 5  | réponse 200, mais JSON incomplet                    | réponse illisible      | aucune           |
  | 6  | réponse 200, mais un champ obligatoire est absent   | réponse illisible      | aucune           |
  | 7  | réponse 200, mais une valeur numérique est un texte | réponse illisible      | aucune           |
  | 8  | refus pour quota, sans heure de reprise             | quota refusé           | aucune           |
  | 9  | refus pour quota, reprise dans 3 600 secondes       | quota refusé           | 15/01 à 09h00    |
  | 10 | refus pour quota, reprise le 15/01/2027 à 11h30     | quota refusé           | 15/01 à 11h30    |
Et chaque échec ne contient ni valeur ni date de mise à jour
Et chaque connecteur envoie une seule demande par essai
Et aucun échec n'arrête l'application

# Nouvel essai réussi
Quand chaque connecteur reçoit de nouveau sa réponse normale après chacun de ces dix échecs
Alors il renvoie les valeurs attendues
```

## Données

| Élément | Valeur |
|---|---:|
| Connecteurs | nombre N, lu dans le registre de l'application |
| Connecteurs prévus par l'`ADR-005` | Open-Meteo Forecast, Open-Meteo Marine et vigilances Météo-France |
| Réponses | enregistrées une fois depuis chaque vraie source (`ADR-011`, point 8), sans clé ni donnée personnelle |
| Réponses d'échec | créées pour le test ; la réponse pour quota suit le format documenté par chaque source |
| Valeurs attendues | lues à la main dans la réponse enregistrée, avant de coder le connecteur |
| Copie avec « null » | une mesure facultative définie pour chaque source, si son format permet une valeur absente |
| N° 6 et 7 | champ obligatoire et valeur numérique définis pour chaque source ; la n° 7 n'est pas testée si la source n'envoie aucun nombre obligatoire |
| Heure de reprise | en-tête HTTP `Retry-After`, en secondes ou sous forme de date ; si la source utilise un autre format documenté, les n° 9 et 10 l'utilisent |
| Absence d'heure de reprise dans le format de la source | les n° 9 et 10 ne sont pas testés pour cette source |
| Délai maximal d'un appel | 5 secondes (valeur de test), avec une horloge simulée |
| Clé des vigilances | fausse clé de test, fournie par la configuration |
| Réseau | simulé par `msw` ; toute demande non prévue fait échouer le test |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Connecteurs testés | N sur N, avec N ≥ 3 | tous ceux du registre |
| Échecs communs | 7 par connecteur | n° 1 à 6 et n° 8 |
| Échecs qui dépendent du format | 0 à 3 par connecteur | n° 7, 9 et 10 |
| Types d'échec | 4 | source en erreur, délai dépassé, réponse illisible et quota refusé |
| Reprise au n° 9 | 15/01 à 09h00 | 08h00 + 3 600 s, soit 1 h |
| Reprise aux n° 9 et 10 en UTC | 05h00 et 07h30 | 09h00 − 4 h et 11h30 − 4 h |
| Échec au n° 3 | après 5 secondes simulées | délai maximal du test |
| Demandes par essai | 1 | un nouvel essai est décidé par la collecte, pas par le connecteur |
| Valeurs dans les échecs | 0 | pas de 0, de valeur vide ou de valeur d'une ancienne réponse |

## Ce que ce cas ne vérifie pas

- une réponse normale sans date de mise à jour, couverte par `CASE-METEO-44` ;
- les nouveaux essais de la collecte, couverts par `CASE-METEO-05`, et l'arrêt des appels après un refus, couvert par `CASE-METEO-35` ;
- l'effet d'une panne dans les réponses de l'application, couvert par `CASE-METEO-27` et `CASE-METEO-46` ;
- la poursuite de la collecte pour les autres zones et sources, couverte par `CASE-METEO-28` ;
- une heure de reprise absente de la spec de la source, incorrecte ou déjà passée ;
- un changement du format réel d'une source après l'enregistrement des réponses (`ADR-011`) ;
- l'absence des clés dans les journaux, que ce cas ne vérifie pas.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_45_reponses_et_erreurs_de_chaque_connecteur`
**Fichier :** server/tests/tests-integration/meteo/case-meteo-45.test.ts

## Revue du test automatisé

- [ ] Le test lit les connecteurs dans le registre ; un connecteur sans scénario le fait échouer.
- [ ] Le test utilise le vrai code des connecteurs, y compris l'appel HTTP et la lecture de la réponse.
- [ ] Les réponses normales viennent des vraies sources et sont enregistrées dans le dépôt sans clé.
- [ ] Les valeurs attendues sont écrites à la main ; elles ne sont pas produites par le connecteur.
- [ ] Chaque scénario non testé à cause du format d'une source est justifié dans les données du test.
- [ ] Le délai maximal est simulé, sans attente réelle.
- [ ] Le test vérifie l'unité et l'heure UTC des valeurs, et pas seulement leur nombre.
- [ ] Le test compte les demandes envoyées et `msw` refuse celles qui ne sont pas prévues.
- [ ] Le test échoue si une mesure absente est volontairement remplacée par 0.
- [ ] Le test échoue si une réponse 200 incorrecte est volontairement acceptée.
- [ ] Le test échoue si deux types d'échec sont volontairement confondus.
- [ ] Le test échoue si l'heure de reprise est volontairement ignorée ou inventée.
- [ ] Le test échoue si une ancienne valeur est volontairement renvoyée après un échec.
- [ ] Le test échoue si le connecteur refait volontairement un appel après un échec ou dépasse le délai maximal.
- [ ] Le nom du test contient `CASE_METEO_45`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
