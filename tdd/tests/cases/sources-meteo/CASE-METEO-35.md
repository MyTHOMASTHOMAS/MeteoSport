# CASE-METEO-35 — Aucun appel quand le quota est atteint, puis reprise

**Spécification :** `SPEC-METEO-01`
**Critère d'acceptation :** aucun AC dédié ; cas limite 2
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Quand le plafond d'appels est atteint, l'application n'appelle plus la source
jusqu'au renouvellement du quota (`REQ-102`, contrainte 3). Les sources qui
partagent un quota s'arrêtent ensemble (`P-4`). Ce n'est pas une panne : les données
gardent leur date et vieillissent normalement (`P-16`). Si la source refuse un appel
pour quota avant ce plafond, les appels s'arrêtent aussi, mais c'est une panne
(`P-18`). Elle concerne toutes les zones et tous les spots des sources qui partagent
ce quota, même ceux non essayés (`P-19`). Si cette règle casse, l'application peut
dépasser un quota, rester bloquée le lendemain ou présenter une donnée trop ancienne
comme actuelle (`REQ-103`).

## Cas

```gherkin
Étant donné les sources de test « Prévisions » et « Marine », avec un plafond commun de 6 appels par jour
Et une troisième source, « Autre », avec son propre plafond de 100 appels par jour
Et les zones « A » et « B » et le spot « S », sans donnée, le 15/01/2027 à 07h59
Et tous les compteurs d'appels à 0

# Plafond atteint, puis reprise
Quand la collecte passe à chacune de ces heures de La Réunion
Alors les appels envoyés pendant ce passage sont :
  | passage       | Prévisions | Marine | Autre |
  | 15/01 à 08h00 | 2          | 1      | 1     |
  | 15/01 à 09h00 | 2          | 1      | 1     |
  | 15/01 à 10h00 | 0          | 0      | 1     |
  | 15/01 à 15h00 | 0          | 0      | 1     |
  | 15/01 à 23h59 | 0          | 0      | 1     |
  | 16/01 à 00h00 | 2          | 1      | 1     |

# Données pendant l'arrêt des appels
Quand un utilisateur connecté consulte les prévisions de « A » et de « B » et les données marines de « S » à ces heures
Alors les trois réponses ont le même résultat :
  | consultation  | valeurs | date de mise à jour | message d'indisponibilité |
  | 15/01 à 10h30 | oui     | 15/01 à 09h00       | non                       |
  | 15/01 à 15h00 | oui     | 15/01 à 09h00       | non                       |
  | 15/01 à 15h01 | aucune  | 15/01 à 09h00       | oui                       |
  | 16/01 à 00h01 | oui     | 16/01 à 00h00       | non                       |
Et aucune réponse ne signale une panne de source

# Refus de la source avant le plafond
Étant donné les mêmes sources, zones et spot, avec une base vide et un plafond commun de 100 appels par jour
Et « Prévisions » et « Marine », qui refusent tous leurs appels pour quota pendant le passage de 09h00
Et ces deux situations, testées séparément :
  | n° | heure de reprise indiquée dans le refus |
  | 1  | aucune                                  |
  | 2  | 15/01 à 11h30                           |
Quand la collecte passe à chacune de ces heures de La Réunion
Alors les appels envoyés pendant ce passage sont :
  | passage       | Prévisions et Marine, n° 1 | Prévisions et Marine, n° 2 | Autre, n° 1 et 2 |
  | 15/01 à 08h00 | 3                          | 3                          | 1                |
  | 15/01 à 09h00 | 1 (refusé)                 | 1 (refusé)                 | 1                |
  | 15/01 à 10h00 | 0                          | 0                          | 1                |
  | 15/01 à 11h29 | 0                          | 0                          | 1                |
  | 15/01 à 11h30 | 0                          | 3                          | 0                |
  | 15/01 à 23h59 | 0                          | 3                          | 1                |
  | 16/01 à 00h00 | 3                          | 3                          | 1                |
Quand un utilisateur connecté consulte les prévisions de « A » et de « B » et les données marines de « S » à ces heures
Alors, dans chaque situation, les trois réponses ont des valeurs et le même résultat :
  | consultation  | n° 1, date et message de panne | n° 2, date et message de panne |
  | 15/01 à 10h30 | 15/01 à 08h00, avec message    | 15/01 à 08h00, avec message    |
  | 15/01 à 11h31 | 15/01 à 08h00, avec message    | 15/01 à 11h00, sans message    |
  | 16/01 à 00h01 | 16/01 à 00h00, sans message    | 16/01 à 00h00, sans message    |
```

## Données

| Élément | Valeur |
|---|---:|
| Fréquence de mise à jour des trois sources | toutes les heures, à l'heure exacte |
| Date de mise à jour renvoyée | dernière heure exacte, par exemple 23h00 pour le passage de 23h59 |
| Appels d'un passage sans plafond atteint | un pour chaque zone (« Prévisions »), un pour le spot (« Marine ») et un pour « Autre » |
| Plafonds | 6 appels pour le plafond commun (100 pour la partie sur le refus) et 100 pour « Autre », après la marge de sécurité (valeurs de test) |
| Âge maximal des prévisions et des données marines | 6 h (paramètre de test) |
| Renouvellement du quota | à 00h00, heure de La Réunion (convention du sommaire) |
| Consultations de 15h00 et de 00h01 | après le passage précédent |
| Prévisions renvoyées | couvrent toute la durée du test |
| Réponses des sources | toutes réussies, sauf les refus de 09h00 dans la dernière partie |
| Appel refusé à 09h00 | le premier envoyé, quel que soit l'ordre des appels |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Appels avec le plafond commun, le 15/01 | 6 | (2 + 1) à 08h00 et (2 + 1) à 09h00 |
| Appels de chaque source, le 15/01 | 4 pour « Prévisions », 2 pour « Marine » | chacune est sous 6, mais leur total atteint le plafond |
| Appels de « Autre » | 5 le 15/01 et 1 le 16/01 | un par passage, avec son propre plafond |
| Compteur commun, le 16/01 après 00h00 | 3 | nouveau jour, puis 2 + 1 |
| Passage de 00h00 en UTC | le 15/01 à 20h00 | 00h00 − 4 h : le jour n'a pas encore changé en UTC |
| Âge des données à 15h00 | 6 h : à jour | 15h00 − 09h00 ; la limite est incluse |
| Âge des données à 15h01 | 6 h 01 : périmées | 6 h 01 > 6 h |
| Messages d'indisponibilité | 3, à 15h01 | un par zone et un pour le spot |
| Messages de panne avec le plafond atteint | 0 | aucun essai n'a échoué (`P-16`) |
| Appels communs à 09h00, avec un refus | 1 | le premier refus arrête les deux sources ; les deux autres appels ne sont pas envoyés |
| Reprise de la situation 1 | 16/01 à 00h00 | aucune heure indiquée : jour suivant à La Réunion |
| Reprise de la situation 2 | 15/01 à 11h30 | heure indiquée par la source |
| Compteur commun le 15/01, situation 1 | 4 | 3 + 1 ; le refus est compté, et 4 < 100 |
| Compteur commun le 15/01, situation 2 | 10 | 3 + 1 + 3 + 3 ; 10 < 100 |
| « Autre » à 11h30 | 0 appel | sa donnée de 11h00 est attendue de nouveau à 12h00 |
| Éléments en panne après le refus | 3 sur 3 | 1 élément essayé et 2 non essayés (`P-19`) |
| Fin de la panne | situation 1 : 16/01 à 00h00 ; situation 2 : 15/01 à 11h30 | premier essai réussi de chaque élément |
| Âge des données gardées à 10h30 et à 11h31 | 2 h 30 et 3 h 31 : encore à jour | depuis 08h00 ; ≤ 6 h, donc gardées pendant la panne (`P-1`) |

## Ce que ce cas ne vérifie pas

- l'estimation des appels, couverte par `CASE-METEO-03` ;
- les appels évités avant la mise à jour prévue, couverts par `CASE-METEO-05` ;
- le plafond configuré, couvert par `CASE-ARCH-19`, et le compteur gardé après un redémarrage, couvert par `CASE-ARCH-37` ;
- la lecture du refus et de l'heure de reprise par chaque connecteur, couverte par `CASE-METEO-45` ;
- la fin de la panne à des moments différents pour chaque élément ;
- une source qui refuse encore les appels à l'heure de reprise ;
- les vigilances quand leur plafond est atteint, couvertes par `CASE-METEO-46` ;
- l'ordre des appels pendant un passage et un plafond atteint au milieu d'un passage ;
- les limites par heure ou par minute, vérifiées dans l'estimation par `CASE-METEO-03` ;
- l'heure réelle de renouvellement des quotas, à vérifier dans les conditions de chaque source ;
- l'affichage des dates et des messages, couvert par `CASE-METEO-43`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_35_arret_au_plafond_et_reprise_le_lendemain`
**Fichier :** server/tests/tests-integration/meteo/case-meteo-35.test.ts

## Revue du test automatisé

- [ ] Le test s'exécute en UTC, avance l'horloge injectée et déclenche chaque passage, sans attente réelle.
- [ ] Dans chaque partie, les passages et les consultations ont lieu dans l'ordre du temps, avec la même base.
- [ ] Chacune des deux situations de refus commence avec une base vide et des compteurs à 0.
- [ ] Le test compte les appels réellement envoyés par source et par passage, sans se limiter au compteur enregistré.
- [ ] Le plafond commun est lu dans la configuration ; il n'est pas écrit dans le code de l'application.
- [ ] À 10h00, 15h00 et 23h59, une mise à jour est attendue : seul le plafond empêche les appels.
- [ ] Les données sont reçues normalement, puis l'horloge avance ; le test ne change pas directement leur statut.
- [ ] Le test vérifie les valeurs, la date et les messages des trois réponses à chaque consultation.
- [ ] Le test échoue si les sources qui partagent le quota ont volontairement chacune un plafond de 6.
- [ ] Le test échoue si le plafond commun arrête volontairement les appels de « Autre ».
- [ ] Le test échoue si le compteur change volontairement de jour à 00h00 UTC.
- [ ] Le test échoue si le plafond atteint est volontairement signalé comme une panne.
- [ ] Après le refus, le test vérifie les trois réponses, sans supposer quel élément a été essayé.
- [ ] Le test échoue si seul l'élément essayé est volontairement signalé en panne.
- [ ] Le test échoue si une panne continue volontairement après le premier essai réussi.
- [ ] Le test échoue si un autre appel commun est volontairement envoyé après le refus, ou au passage de 10h00.
- [ ] Le test échoue si le refus n'est volontairement ni compté ni signalé comme une panne.
- [ ] Le test échoue si l'heure de reprise indiquée par la source est volontairement ignorée.
- [ ] Le test échoue si l'arrêt des appels rend volontairement une donnée indisponible à 15h00 ou la garde à jour à 15h01.
- [ ] Le nom du test contient `CASE_METEO_35`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
