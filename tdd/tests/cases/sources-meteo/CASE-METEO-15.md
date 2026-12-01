# CASE-METEO-15 — Nouveau jour après minuit au rechargement

**Spécification :** `SPEC-METEO-03`
**Critère d'acceptation :** `AC-5` ; cas limite 4
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Après minuit à La Réunion, « aujourd'hui » désigne le nouveau jour quand
l'utilisateur recharge les prévisions (`REQ-031`, `R-18`). Si cette règle casse, il
peut prendre la météo de la veille pour celle du jour, surtout si l'application
utilise le jour en UTC, qui change à 04h00 à La Réunion.

## Cas

```gherkin
Étant donné une première prévision de la zone « Z1 », mise à jour le 15/01/2027 à 23h00
Et qui couvre toutes les heures du 15/01, du 16/01 et du 17/01
Et une seconde prévision de « Z1 », mise à jour le 16/01/2027 à 00h00
Et qui couvre toutes les heures du 16/01, du 17/01 et du 18/01
Et ces températures constantes pendant chaque jour :
  | prévision | 15/01  | 16/01 | 17/01 | 18/01  |
  | première  | 25 °C  | 26 °C | 27 °C | aucune |
  | seconde   | aucune | 21 °C | 22 °C | 23 °C  |
Et la première prévision reçue le 15/01 à 23h10, et la seconde le 16/01 à 00h05
Et un utilisateur connecté

Quand il charge, puis recharge les prévisions de « Z1 » à ces heures de La Réunion
Alors les jours et les températures sont :
  | consultation  | aujourd'hui  | demain       | après-demain        |
  | 15/01 à 23h59 | 15/01, 25 °C | 16/01, 26 °C | 17/01, 27 °C        |
  | 16/01 à 00h00 | 16/01, 26 °C | 17/01, 27 °C | 18/01, indisponible |
  | 16/01 à 00h06 | 16/01, 21 °C | 17/01, 22 °C | 18/01, 23 °C        |
  | 16/01 à 03h59 | 16/01, 21 °C | 17/01, 22 °C | 18/01, 23 °C        |
  | 16/01 à 04h00 | 16/01, 21 °C | 17/01, 22 °C | 18/01, 23 °C        |
Et à partir du 16/01 à 00h00, aucune réponse ne contient d'heure du 15/01
Et à la consultation du 16/01 à 00h00, les 24 heures du 18/01 sont indisponibles et la synthèse de ce jour est partielle
```

## Données

| Élément | Valeur |
|---|---:|
| Heures de consultation | heure de La Réunion (UTC+4), avec l'horloge injectée |
| Fuseau du test | UTC |
| Source des prévisions | source simulée ; aucune autre réception pendant le test |
| Âge maximal des prévisions | 6 h (paramètre de test) |
| Application et session | les mêmes pour les cinq consultations, sans redémarrage ni reconnexion |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Changement de jour | 16/01/2027 à 00h00 | 15/01/2027 à 20h00 UTC + 4 h |
| Jours à 23h59 | 15, 16 et 17/01 | à partir du 15/01 |
| Jours à 00h00 | 16, 17 et 18/01 | à partir du 16/01 |
| Le 18/01, à 00h00 | indisponible | la première prévision s'arrête le 17/01 à 23h00 |
| Le 18/01, à 00h06 | 23 °C | la seconde prévision a été reçue à 00h05 |
| Jours à 03h59 et à 04h00 | 16, 17 et 18/01 | le jour change en UTC (00h00 UTC = 04h00 à La Réunion), mais pas à La Réunion |
| Âge de la première prévision | 59 min, puis 1 h | 23h59 − 23h00 ; 00h00 − 23h00 ; ≤ 6 h |
| Âge de la seconde prévision à 04h00 | 4 h : à jour | 04h00 − 00h00 ≤ 6 h |

## Ce que ce cas ne vérifie pas

- le contenu des vues, couvert par `CASE-METEO-11` ;
- les heures ou valeurs manquantes dans un jour, couvertes par `CASE-METEO-13` ;
- les heures affichées pendant la journée, couvertes par `CASE-METEO-14` ;
- la mise à jour automatique d'une page restée ouverte : la spec demande ce changement seulement au rechargement ;
- la météo d'un passage après minuit, couverte par `CASE-METEO-16` ;
- le moment où la collecte demande de nouvelles prévisions, couvert par `CASE-METEO-05`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_15_nouveau_jour_apres_minuit`
**Fichier :** server/tests/tests-integration/meteo/case-meteo-15.test.ts

## Revue du test automatisé

- [ ] Le test s'exécute en UTC et avance l'horloge injectée, sans attente réelle.
- [ ] Les deux prévisions passent par la collecte aux heures indiquées.
- [ ] Le test envoie une nouvelle demande à chaque consultation, avec la même session et sans redémarrer l'application.
- [ ] Le test vérifie les dates complètes et les températures des trois jours.
- [ ] À la consultation du 16/01 à 00h00, aucune valeur du 17/01 n'est répétée pour le 18/01.
- [ ] Le test échoue si « aujourd'hui » change volontairement à 04h00 au lieu de 00h00.
- [ ] Le test échoue si la date du premier chargement est volontairement gardée en mémoire.
- [ ] Le test échoue si une heure du 15/01 est volontairement gardée après minuit.
- [ ] Le test échoue si le 18/01 est volontairement absent de la réponse ou rempli avec des valeurs d'un autre jour.
- [ ] Le nom du test contient `CASE_METEO_15`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
