# CASE-METEO-46 — Vigilances en panne sans fausse absence de vigilance

**Spécification :** `SPEC-METEO-06`
**Critère d'acceptation :** aucun AC dédié ; cas limite 5
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Quand la source des vigilances est en panne, l'application ne confirme jamais
l'absence de vigilance (`REQ-103`, `R-07`, `R-19`). Par prudence, l'équipe garde une
vigilance majeure jusqu'à l'âge maximal (`P-2`). La panne suit `P-16`, ou `P-18` si la
source refuse les appels pour quota. Si l'application s'arrête à son propre plafond,
ce n'est pas une panne, mais l'absence de vigilance n'est plus confirmée (`P-16`). Si
cette règle casse, l'utilisateur peut partir sans connaître un danger majeur.
**`P-2` et `P-16` restent à valider par l'équipe ; `P-2` aussi par le client.**

## Cas

```gherkin
Étant donné les zones « Z1 » et « Z2 », chacune avec un itinéraire et un spot
Et une collecte des vigilances le 15/01/2027 à 08h05, avec une mise à jour à 08h00
Et une vigilance majeure (orange) pour « Z1 » et aucune vigilance majeure pour « Z2 »
Et à partir de 08h20, un seul de ces problèmes par situation :
  | situation | problème                                                            |
  | A         | chaque essai échoue avec une erreur de la source                    |
  | B         | la source refuse l'essai pour quota, sans heure de reprise          |
  | C         | l'application n'appelle plus la source, car son plafond est atteint |
Et un utilisateur connecté

# Vigilance déjà reçue
Quand il consulte l'itinéraire et le spot de chaque zone, dans les trois situations
Alors les informations sur les vigilances sont :
  | horloge | zone | vigilance majeure affichée | absence de vigilance confirmée | date de mise à jour |
  | 08h10   | Z1   | oui                        | non                            | 08h00               |
  | 08h10   | Z2   | non                        | oui                            | 08h00               |
  | 08h30   | Z1   | oui                        | non                            | 08h00               |
  | 08h30   | Z2   | non                        | non                            | 08h00               |
  | 11h00   | Z1   | oui                        | non                            | 08h00               |
  | 11h00   | Z2   | non                        | non                            | 08h00               |
  | 11h01   | Z1   | non                        | non                            | 08h00               |
  | 11h01   | Z2   | non                        | non                            | 08h00               |
Et aucun message sur la source ou sur l'indisponibilité des vigilances n'est présent à 08h10
Et à partir de 08h30, un message de panne est présent dans les situations A et B, mais pas dans la situation C
Et à 08h30 et 11h00, un message indique pour « Z2 » que l'absence de vigilance ne peut pas être confirmée
Et à 11h01, un message indique pour les deux zones que les vigilances sont indisponibles
Et toutes les consultations réussissent

# Fin de la panne
Quand, dans la situation A, une collecte réussit à 11h20 avec une mise à jour à 11h15
Et cette réponse contient une vigilance majeure (rouge) pour « Z2 », mais aucune pour « Z1 »
Alors, à 11h25, l'absence de vigilance majeure est confirmée pour « Z1 »
Et la vigilance rouge est affichée pour « Z2 »
Et les deux zones ont la date de 11h15, sans message de panne ou d'indisponibilité

# Aucune donnée reçue
Étant donné une nouvelle base et une source des vigilances en panne depuis le début
Quand l'utilisateur consulte les deux zones à 08h30
Alors les vigilances sont signalées comme indisponibles, sans niveau ni date
Et l'absence de vigilance n'est confirmée pour aucune zone
```

## Données

| Élément | Valeur |
|---|---:|
| Date du test | 15/01/2027 (La Réunion, UTC+4), avec l'horloge injectée |
| Fuseau du test | UTC |
| Âge maximal des vigilances | 3 h (paramètre de test) |
| Passages de la collecte | 08h05, puis toutes les 15 minutes à partir de 08h20 |
| Situation A | un essai à chaque passage, jusqu'à celui de 11h20, qui réussit |
| Situation B | un essai refusé à 08h20, puis aucun autre essai ce jour-là (`P-18`) |
| Situation C | plafond de test d'un appel par jour, atteint à 08h05 ; aucun appel à partir de 08h20 |
| Vigilances par zone | source simulée avec une valeur par zone, seulement pour ce test |
| Niveaux majeurs du test | orange et rouge |
| Autres sources | disponibles et à jour |
| Base de données | une nouvelle base pour chaque situation, puis la même jusqu'à la fin de la situation |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Âge à 08h10 | 10 min : à jour | source disponible ; l'absence de vigilance est confirmée pour `Z2` |
| Âge à 08h30 | 30 min : à jour | vigilance majeure gardée pour `Z1` ; absence non confirmée pour `Z2` |
| Âge à 11h00 | 3 h : à jour | la limite est incluse |
| Âge à 11h01 | 3 h 01 : périmée | la vigilance orange n'est plus affichée |
| Appels de 08h20 à 11h05 | 12, 1 et 0 | A : un essai par passage, soit (165 min ÷ 15) + 1 ; B : un refus ; C : plafond atteint |
| Message de panne à partir de 08h30 | A et B seulement | un essai a échoué ; dans la situation C, aucun essai n'a été fait |
| Absence confirmée à partir de 08h30 | 0 sur 6 à chaque heure | 2 zones × 3 situations |
| Fin de la panne dans la situation A | 11h20 | premier essai réussi ; âge de 10 min à 11h25 |
| Sans donnée reçue | 0 niveau, 0 date et 0 absence confirmée | rien n'a été reçu |

## Ce que ce cas ne vérifie pas

- le verdict, couvert par `CASE-CALC-25`, dont il faudra compléter les données pour une panne avec des vigilances encore à jour (`P-2`) ;
- l'effet sur les spots, couvert par `CASE-PECHE-02`, sur la page d'un spot, couvert par `CASE-PECHE-03`, et sur le comparateur, couvert par `CASE-COMP-02` ;
- le trajet conseillé avec une vigilance disponible, couvert par `CASE-TRAIL-58` ;
- des vigilances périmées sans panne, couvertes par `CASE-METEO-26` ;
- la lecture des erreurs et des refus, couverte par `CASE-METEO-45`, et l'arrêt des appels communs à plusieurs sources, couvert par `CASE-METEO-35` ;
- le nom des éléments, couvert par `CASE-METEO-30`, et l'affichage, couvert par `CASE-METEO-43` ;
- les niveaux et les zones réels des vigilances, qui dépendent de la source choisie ;
- la formulation exacte des messages.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_46_vigilances_en_panne_absence_non_confirmee`
**Fichier :** server/tests/tests-integration/meteo/case-meteo-46.test.ts

## Revue du test automatisé

- [ ] Chaque situation commence avec une nouvelle base, une source simulée et des compteurs à 0.
- [ ] Les données passent par la collecte normale ; seule l'horloge avance pour les rendre périmées.
- [ ] Le test vérifie l'itinéraire et le spot de chaque zone à toutes les heures.
- [ ] Les trois états sont distincts : vigilance majeure, absence confirmée et information non confirmée.
- [ ] Le test vérifie séparément les messages de panne, d'absence non confirmée et d'indisponibilité.
- [ ] Le test compte les appels dans les trois situations.
- [ ] Pendant une panne, aucun champ ni aucun texte n'indique qu'il n'y a pas de vigilance.
- [ ] Le test échoue si l'absence de vigilance reste volontairement confirmée après le premier échec ou refus.
- [ ] Le test échoue si la vigilance orange disparaît volontairement au premier échec ou au refus.
- [ ] Le test échoue si la vigilance orange est volontairement gardée à 11h01.
- [ ] Le test échoue si le plafond de la situation C est volontairement signalé comme une panne.
- [ ] Le test échoue si l'absence de vigilance reste volontairement confirmée dans la situation C à 08h30.
- [ ] Le test échoue si l'ancienne vigilance ou le message de panne reste volontairement présent à 11h25.
- [ ] Le test échoue si l'absence de données est volontairement considérée comme une absence de vigilance.
- [ ] Le nom du test contient `CASE_METEO_46`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
