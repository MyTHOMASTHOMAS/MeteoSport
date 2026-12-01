# CASE-METEO-44 — Date de réception si la source ne fournit pas de date

**Spécification :** `SPEC-METEO-06`
**Critère d'acceptation :** aucun AC dédié ; cas limite 6
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Si une source ne fournit pas de date de mise à jour, l'application utilise la date
de réception et l'indique clairement (`REQ-104`, `REQ-113`, hypothèse de l'équipe).
Si cette règle casse, une date de réception peut être prise pour celle du
producteur, ou la donnée peut ne jamais devenir périmée.

## Cas

```gherkin
Étant donné la liste des connecteurs de l'application
Et pour chacun, une réponse réelle enregistrée, adaptée au test et sans date de mise à jour
Et un utilisateur connecté

# Réponse sans date
Quand on teste séparément chaque connecteur, avec une réponse reçue le 15/01/2027 à 08h07
Alors la réponse de l'application contient la valeur reçue et cette date, présentée comme une date de réception
Et les résultats aux heures suivantes du 15/01 sont :
  | horloge | valeur | date indiquée | nature de la date | message d'indisponibilité |
  | 08h30   | oui    | 15/01 à 08h07 | réception         | non                       |
  | 14h07   | oui    | 15/01 à 08h07 | réception         | non                       |
  | 14h08   | aucune | 15/01 à 08h07 | réception         | oui                       |
Et un redémarrage entre 08h30 et 14h07 ne change ni cette date ni sa nature

# Réponse avec une date
Étant donné chaque connecteur dont la source peut fournir une date de mise à jour
Quand il reçoit à 08h07, avec une nouvelle base, la même réponse avec une mise à jour à 08h00
Alors la réponse de l'application contient la date de 08h00, présentée comme une date de mise à jour
```

## Données

| Élément | Valeur |
|---|---:|
| Dates et heures | heure de La Réunion (UTC+4), avec l'horloge injectée |
| Fuseau du test | UTC |
| Connecteurs | nombre N, lu dans le registre de l'application |
| Connecteurs prévus par l'`ADR-005` | Open-Meteo Forecast, Open-Meteo Marine et vigilances Météo-France |
| Réponses | fichiers du test, obtenus à partir de vraies réponses ; `msw` les renvoie sans utiliser internet |
| Envoi de chaque demande | 15/01/2027 à 08h06 |
| Réponse sans date | la date de mise à jour est absente ; les heures des prévisions sont gardées |
| Sources qui peuvent fournir une date | indiquées dans les données du test, après vérification de leur format réel ; la liste peut être vide |
| Valeur et élément vérifiés | définis pour chaque réponse avant le test |
| Âge maximal de chaque type | 6 h (paramètre de test) |
| Base de données | vidée pour chaque connecteur et chaque réponse ; gardée pendant le redémarrage |
| Collecte | un seul essai réussi, puis aucun autre essai |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Connecteurs testés sans date | N sur N, avec N ≥ 3 | tous ceux du registre |
| Connecteurs testés avec une date | tous ceux qui peuvent en fournir une | selon leur format vérifié |
| Date utilisée sans date de la source | 08h07 | heure de réception, et non d'envoi ou de consultation |
| Date de réception en UTC | 04h07 | 08h07 − 4 h |
| Âge à 14h07 | 6 h : à jour | 14h07 − 08h07 ; la limite est incluse |
| Âge à 14h08 | 6 h 01 : périmée | 6 h 01 > 6 h |
| Nature de la date après le redémarrage | réception | enregistrée avec la date |
| Date utilisée avec une date de la source | 08h00, mise à jour | la réception à 08h07 ne la remplace pas |

## Ce que ce cas ne vérifie pas

- les autres réponses des connecteurs, couvertes par `CASE-METEO-45` ;
- les dates de mise à jour de toutes les informations, couvertes par `CASE-METEO-25` ;
- l'âge maximal de chaque type, couvert par `CASE-METEO-26` ;
- le choix entre deux réponses pour une même heure, couvert par `CASE-METEO-23` ;
- l'affichage de la nature de la date, couvert par `CASE-METEO-43` ;
- une date présente mais incorrecte, que la spec ne mentionne pas ;
- la présence réelle d'une date dans les réponses de chaque source, vérifiée avec leurs réponses enregistrées et pendant la revue du catalogue (`REQ-113`).

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_44_date_de_reception_sans_date_de_mise_a_jour`
**Fichier :** server/tests/tests-integration/meteo/case-meteo-44.test.ts

## Revue du test automatisé

- [ ] Le test utilise le vrai code de chaque connecteur, la collecte, la base et les réponses de l'application.
- [ ] Le test lit les connecteurs dans le registre ; un connecteur sans réponse de test le fait échouer.
- [ ] `msw` refuse toute demande non prévue, et aucun test n'utilise internet.
- [ ] L'horloge injectée avance entre l'envoi et la réception ; le test n'attend pas réellement.
- [ ] Seule la date de mise à jour est retirée des réponses ; les heures des données sont conservées.
- [ ] Pour chaque connecteur, le test vérifie la valeur, l'élément, la date et sa nature.
- [ ] Le redémarrage recrée l'application et garde la base.
- [ ] Le test échoue si l'heure d'envoi ou de consultation est volontairement utilisée.
- [ ] Le test échoue si l'heure d'une prévision est volontairement utilisée comme date de mise à jour.
- [ ] Le test échoue si la nature « réception » est volontairement absente ou perdue après le redémarrage.
- [ ] Le test échoue si une donnée sans date est volontairement toujours considérée comme à jour.
- [ ] Le test échoue si une date fournie par la source est volontairement remplacée par la date de réception.
- [ ] Le nom du test contient `CASE_METEO_44`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
