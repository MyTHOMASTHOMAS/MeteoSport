# CASE-TRAIL-68 — États, dates et messages des sentiers à l'écran

**Spécification :** `SPEC-TRAIL-05`
**Critère d'acceptation :** `AC-1` et `AC-4` (interface)
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

L'écran montre l'état de chaque sentier, la date de l'information si elle existe et
les messages utiles (`REQ-004`, `REQ-103`, `REQ-104`). Si cette règle casse, un
sentier peut sembler ouvert alors qu'il est fermé, désactivé ou que son état est
inconnu. Les libellés et les messages sur les données manquantes suivent des
décisions de l'équipe.

## Cas

```gherkin
Étant donné un utilisateur connecté
Et un trajet choisi dont le serveur renvoie ces six sentiers :
  | sentier | état                                              | date de l'information |
  | S1      | ouvert                                            | 15/01/2027 à 06h00    |
  | S2      | fermé                                             | 14/01/2027 à 18h00    |
  | S3      | désactivé par une règle de sécurité               | 15/01/2027 à 05h00    |
  | S4      | inconnu — source indisponible                     | 13/01/2027 à 06h00    |
  | S5      | aucune information d'état — disponible par défaut | aucune                |
  | S6      | ouvert, avec une règle non évaluable              | 15/01/2027 à 06h30    |

Quand le trajet choisi est affiché
Alors les six états et les cinq dates sont affichés, chacun avec le bon sentier
Et aucune date n'est affichée pour « S5 »
Et « S2 » porte une alerte de fermeture
Et « S3 » porte une alerte avec « radier submersible », le passage retour et l'heure de 13h10
Et « S4 » porte un message qui nomme ce sentier et invite à vérifier son état avant de partir
Et « S5 » ne porte aucun message de source indisponible
Et « S6 » indique que la règle « pluie forte » est « non évaluable »
Et le message de « S6 » nomme ce sentier et la zone « Cirque de Mafate », et invite à vérifier son état avant de partir
Et « S1 » ne porte ni alerte ni message d'indisponibilité
```

## Données

| Élément | Valeur |
|---|---:|
| Réponse du serveur | simulée, avec les états, les dates et les informations des alertes et messages |
| Dates de la réponse | en UTC ; le tableau donne l'heure de La Réunion (UTC+4) |
| Date de `S2` | date d'un forçage « fermé » |
| Date de `S3` | date de la prévision utilisée par la règle |
| Règle et passage de `S3` | « radier submersible », au retour, à 13h10 |
| Règle et zone de `S6` | « pluie forte », « Cirque de Mafate » sans prévision |
| Autres alertes, trajet conseillé et vigilance | aucun |
| Fuseau du test | UTC |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| États affichés | 6 sur 6 | un par sentier |
| Dates affichées | 5 | 6 sentiers − `S5`, sans date |
| Date de `S1` dans la réponse | 15/01/2027 à 02h00 UTC | 06h00 − 4 h |
| Sentiers avec une alerte de fermeture ou de désactivation | 2 | `S2` et `S3` |
| Sentiers avec une invitation à vérifier l'état | 2 | `S4` et `S6` |
| Sentiers avec une règle non évaluable | 1 | `S6` |
| Sentiers sans alerte ni message d'indisponibilité | 2 | `S1` et `S5` |

## Ce que ce cas ne vérifie pas

- le calcul des états, des dates et des messages, couvert par `CASE-TRAIL-18` à `CASE-TRAIL-21` ;
- une désactivation avec plusieurs dates, couverte côté calcul par `CASE-TRAIL-18` ;
- la mention d'un forçage « ouvert » dans l'alerte, couverte côté serveur par `CASE-TRAIL-35` ;
- les alertes créées par l'administrateur, couvertes côté serveur par `CASE-TRAIL-34` ;
- la cotation affichée pour chaque sentier, couverte par `CASE-TRAIL-70` ;
- les couleurs, les icônes et l'affichage des états sur la carte ;
- la formulation exacte des libellés indicatifs, des alertes et des messages.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_68_etats_dates_et_messages_affiches`
**Fichier :** web/tests/tests-composants/trail/case-trail-68.test.tsx

## Revue du test automatisé

- [ ] Le test s'exécute en UTC et affiche un trajet à partir d'une réponse simulée du serveur.
- [ ] Le test cherche l'état, la date et les messages dans la partie de l'écran propre à chaque sentier.
- [ ] Le test compare exactement « inconnu — source indisponible » et « non évaluable ».
- [ ] Pour les libellés indicatifs, le test vérifie leur sens sans comparer toute la phrase.
- [ ] « S5 » est différent de « ouvert » et d'« inconnu », et n'affiche aucune date, même vide.
- [ ] Le test vérifie les cinq dates à l'heure de La Réunion, et celle du forçage pour `S2`.
- [ ] Le test vérifie la règle, le passage et l'heure de l'alerte de `S3`.
- [ ] Chaque état peut être compris grâce au texte, même sans les couleurs ni les icônes.
- [ ] Le test échoue si deux états sont volontairement affichés avec le même libellé.
- [ ] Le test échoue si une date, une alerte ou un message est volontairement retiré ou rattaché au mauvais sentier.
- [ ] Le test échoue si une date est volontairement inventée pour `S5`.
- [ ] Le test échoue si les dates sont volontairement affichées en UTC.
- [ ] Le nom du test contient `CASE_TRAIL_68`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
