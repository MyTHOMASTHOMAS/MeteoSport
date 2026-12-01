# CASE-METEO-05 — Aucun nouvel appel avant la mise à jour prévue

**Spécification :** `SPEC-METEO-01`
**Critère d'acceptation :** `AC-5` ; cas limite 3
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

L'application n'appelle pas une source avant la prochaine mise à jour prévue de la
donnée. C'est un choix technique de l'équipe pour économiser les quotas (`REQ-102`,
contrainte 3). Après un échec, elle peut réessayer au prochain passage de la
collecte, et chaque essai est compté (`P-5`). Elle fait de même si la source renvoie
encore l'ancienne donnée, sans que ce soit une panne (`P-17`). Si cette règle casse,
des appels inutiles peuvent épuiser le quota, ou une donnée attendue peut ne jamais
arriver.

## Cas

```gherkin
Étant donné une source de prévisions qui met à jour ses données toutes les 3 heures
Et les zones « A » et « B », sans donnée, le 15/01/2027 à 05h00, heure de La Réunion
Et un compteur d'appels à 0 pour cette source
Et ces réponses de la source, dans l'ordre (erreur, ou donnée avec cette date de mise à jour) :
  | zone | réponse 1 | réponse 2 | réponse 3 | réponse 4 | réponse 5 |
  | A    | 05h00     | erreur    | 08h00     | 08h00     | 11h00     |
  | B    | 04h00     | 07h00     | 10h00     | aucune    | aucune    |

Quand la collecte passe à chacune de ces heures
Alors les zones demandées à la source et la date de la donnée gardée ensuite pour chaque zone sont :
  | passage | zones demandées | date pour A | date pour B |
  | 05h10   | A et B          | 05h00       | 04h00       |
  | 06h59   | aucune          | 05h00       | 04h00       |
  | 07h00   | B               | 05h00       | 07h00       |
  | 08h00   | A (échec)       | 05h00       | 07h00       |
  | 08h15   | A               | 08h00       | 07h00       |
  | 09h59   | aucune          | 08h00       | 07h00       |
  | 10h00   | B               | 08h00       | 10h00       |
  | 10h59   | aucune          | 08h00       | 10h00       |
  | 11h00   | A               | 08h00       | 10h00       |
  | 11h15   | A               | 11h00       | 10h00       |
  | 11h30   | aucune          | 11h00       | 10h00       |
Et le compteur d'appels vaut 8 à la fin

# Entre les passages
Quand un utilisateur connecté consulte les prévisions de « A » à 06h30
Alors la source n'est pas appelée
Quand l'application redémarre à 09h30, avant le passage de 09h59
Alors le passage de 09h59 ne demande toujours aucune zone
Quand un utilisateur connecté consulte les prévisions de « A » à 11h05
Alors elles sont affichées avec la date de 08h00, sans message de panne
Et la source n'est pas appelée
```

## Données

| Élément | Valeur |
|---|---:|
| Date du test | 15/01/2027 (La Réunion, UTC+4) |
| Prochaine mise à jour prévue | date de mise à jour de la donnée gardée + 3 h |
| Nouvel appel à l'heure exacte de la mise à jour prévue | autorisé |
| Passages de la collecte | déclenchés par le test, sans attente réelle |
| Plafond quotidien de la source | 100 appels (valeur de test) |
| Âge maximal des prévisions | 6 h (paramètre de test) |
| Base de données | la même avant et après le redémarrage |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Mises à jour prévues pour `A` | 08h00, 11h00, puis 14h00 | 05h00 + 3 h ; 08h00 + 3 h ; 11h00 + 3 h |
| Mises à jour prévues pour `B` | 07h00, 10h00, puis 13h00 | 04h00 + 3 h ; 07h00 + 3 h ; 10h00 + 3 h |
| Appels pour `A` | 5 | 05h10, 08h00 (échec), 08h15, 11h00 (ancienne donnée) et 11h15 |
| Appels pour `B` | 3 | 05h10, 07h00 et 10h00 |
| Compteur d'appels | 8 | 5 + 3 ; l'échec de 08h00 et la réponse de 11h00 sont comptés |
| Donnée de `A` après l'échec | encore celle de 05h00 | un échec ne remplace pas la donnée gardée |
| Donnée de `A` à 11h05 | celle de 08h00, vieille de 3 h 05 | la réponse de 11h00 ne change pas la date (`P-17`) ; 3 h 05 ≤ 6 h |
| Appels dus aux consultations ou au redémarrage | 0 | les consultations utilisent la donnée gardée ; les dates sont relues dans la base |

## Ce que ce cas ne vérifie pas

- l'estimation des appels, couverte par `CASE-METEO-03` ;
- l'arrêt des appels au plafond, couvert par `CASE-METEO-35` ;
- le compteur gardé après un redémarrage, couvert par `CASE-ARCH-37` ;
- un refus de la source pour quota, couvert par `CASE-METEO-35` ;
- une source qui ne fournit pas de date de mise à jour, couverte par `CASE-METEO-44` ;
- le message affiché après un échec et la donnée encore à jour, couverts par `CASE-METEO-27` ;
- la lecture des réponses et des erreurs par les connecteurs, couverte par `CASE-METEO-45` ;
- la régularité réelle des mises à jour de chaque source.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_05_pas_d_appel_avant_la_mise_a_jour_prevue`
**Fichier :** server/tests/tests-integration/meteo/case-meteo-05.test.ts

## Revue du test automatisé

- [ ] Le test avance l'horloge injectée et déclenche les onze passages dans l'ordre, sans attente réelle.
- [ ] Les consultations de 06h30 et 11h05 et le redémarrage de 09h30 ont lieu entre les passages prévus.
- [ ] Le test vérifie les zones demandées à chaque passage, et pas seulement le total.
- [ ] Les dates de mise à jour viennent de la source simulée ; elles sont différentes des heures de réception.
- [ ] Après chaque passage, le test vérifie la date de la donnée gardée pour les deux zones.
- [ ] Le redémarrage garde la base et recrée l'application.
- [ ] Le test échoue si la prochaine mise à jour est volontairement calculée à partir de l'heure de réception.
- [ ] Le test échoue si un appel à l'heure exacte de la mise à jour prévue est volontairement refusé.
- [ ] Le test échoue si les deux zones utilisent volontairement la même date.
- [ ] Le test échoue si l'échec de 08h00 empêche volontairement l'essai de 08h15 ou n'est pas compté.
- [ ] Le test échoue si la réponse de 11h00 est volontairement signalée comme une panne ou datée de 11h00.
- [ ] Le test échoue si la réponse de 11h00 empêche volontairement l'essai de 11h15 ou n'est pas comptée.
- [ ] Le test échoue si une consultation ou un redémarrage provoque volontairement un appel.
- [ ] Le nom du test contient `CASE_METEO_05`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
