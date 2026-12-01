# CASE-METEO-24 — Suppression des pluies trop anciennes

**Spécification :** `SPEC-METEO-05`
**Critère d'acceptation :** `AC-6` ; cas limite 4
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Les pluies plus anciennes que la durée de conservation choisie sont supprimées, et
les autres sont gardées (`R-10`). L'âge d'une pluie se compte depuis la fin de son
heure, limite incluse (`P-20`). Une durée plus courte que la période d'un cumul est
refusée (`P-21`, à valider par l'équipe). Si cette règle casse, l'historique peut
grossir sans limite, ou un cumul utilisé pour la sécurité peut rester indisponible.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 10h40, heure de La Réunion
Et une durée de conservation de 72 heures
Et ces pluies, enregistrées pour les zones « Z1 » et « Z2 » :
  | heure         | mise à jour   |
  | 12/01 à 08h00 | 12/01 à 08h00 |
  | 12/01 à 09h00 | 12/01 à 12h00 |
  | 12/01 à 11h00 | 12/01 à 06h00 |
  | 14/01 à 08h00 | 14/01 à 08h00 |
  | 14/01 à 12h00 | 14/01 à 12h00 |
  | 15/01 à 09h00 | 15/01 à 09h00 |
Et des prévisions pour les deux zones, de 10h00 le 15/01 à 23h00 le 17/01

Quand la suppression est lancée dans chacune de ces situations, dans l'ordre
Alors les pluies gardées pour chaque zone sont :
  | étape | durée de conservation | heures gardées                                               |
  | 1     | 72 h                  | 12/01 à 11h00, 14/01 à 08h00, 14/01 à 12h00 et 15/01 à 09h00 |
  | 2     | 72 h                  | les mêmes qu'à l'étape 1                                     |
  | 3     | 24 h                  | 14/01 à 12h00 et 15/01 à 09h00                               |
Et les pluies gardées ont toujours leur valeur et leur date de mise à jour
Et toutes les prévisions de l'heure en cours et des heures suivantes sont gardées
Et l'application n'est pas redémarrée entre les étapes

# Limite exacte
Étant donné un nouvel historique de « Z1 », avec 0,5 mm à chaque heure du 12/01 à 09h00 au 15/01 à 10h00
Et une durée de conservation de 72 heures
Quand la suppression est lancée à chacune de ces heures du 15/01, dans l'ordre
Et qu'on demande ensuite le cumul sur 72 heures
Alors la première heure gardée et le cumul sont :
  | horloge | première heure gardée | cumul sur 72 h |
  | 10h40   | 12/01 à 10h00         | 36 mm          |
  | 10h59   | 12/01 à 10h00         | 36 mm          |
  | 11h00   | 12/01 à 10h00         | 36 mm          |
  | 11h01   | 12/01 à 11h00         | 36 mm          |

# Durée de conservation trop courte
Étant donné ces réglages acceptés :
  | conservation | verdict | clarté | critère d'un sentier |
  | 72 h         | 48 h    | 24 h   | 60 h                 |
Quand chacun de ces changements est demandé, séparément, à partir de ces réglages
Alors les résultats sont :
  | n° | changement                                          | résultat |
  | 1  | conservation de 60 h, en modifiant ce réglage       | acceptée |
  | 2  | conservation de 59 h, en modifiant ce réglage       | refusée  |
  | 3  | période du verdict de 73 h, en modifiant ce réglage | refusée  |
  | 4  | période de la clarté de 73 h, au démarrage          | refusée  |
  | 5  | critère d'un sentier sur 72 h, à l'import           | accepté  |
  | 6  | critère d'un sentier sur 73 h, à l'import           | refusé   |
Et chaque refus indique la durée de conservation, la période trop longue et ce qui l'utilise
Et après les refus 2, 3 et 6, les anciens réglages et critères restent utilisés
Et au n° 4, l'application ne démarre pas
Et aucun refus ne supprime de pluie
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée aux trois étapes | 15/01/2027 à 10h40 (La Réunion, UTC+4) |
| Fuseau du test | UTC |
| Pluie de chaque heure | valeur de test différente pour chaque zone et chaque heure, dont une de 0 mm gardée à la fin |
| Durée de conservation | paramètre modifié dans l'application entre les étapes 2 et 3 |
| Périodes de cumul pendant les trois étapes | 12 h pour toutes les utilisations, donc inférieures aux deux durées de conservation |
| Périodes de cumul pour la limite exacte | 72 h pour toutes les utilisations |
| Date de mise à jour pour la limite exacte | début de chaque heure ; âge maximal des prévisions de 6 h |
| Dernière partie | fonction, démarrage et import normaux de l'application ; les autres réglages sont valides |
| Démarrage du n° 4 | réglages incorrects préparés avant le démarrage |
| Suppression | lancée par le test avec la tâche normale de l'application |
| Base de données | PostgreSQL (`db-test`), dont l'heure peut être différente de l'horloge injectée |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| 12/01 à 08h00 | supprimée à l'étape 1 | fin à 09h00 : 73 h 40 > 72 h |
| 12/01 à 09h00 | supprimée à l'étape 1 | fin à 10h00 : 72 h 40 > 72 h, même si sa mise à jour date de 70 h 40 |
| 12/01 à 11h00 | gardée avec 72 h, supprimée avec 24 h | fin à 12h00 : 70 h 40, entre 24 h et 72 h, même si sa mise à jour date de 76 h 40 |
| 14/01 à 08h00 | gardée avec 72 h, supprimée avec 24 h | fin à 09h00 : 25 h 40, entre 24 h et 72 h |
| 14/01 à 12h00 | gardée aux trois étapes | fin à 13h00 : 21 h 40 < 24 h |
| 15/01 à 09h00 | gardée aux trois étapes | fin à 10h00 : 40 min < 24 h |
| Pluies supprimées pour les deux zones | 4, 0, puis 4 | 2 par zone aux étapes 1 et 3 |
| Pluies gardées pour les deux zones | 8, 8, puis 4 | 12 − 4 ; 8 − 0 ; 8 − 4 |
| Prévisions gardées par zone | 62 | 14 le 15/01, puis 24 + 24 |
| Heure du 12/01 à 10h00, à 10h40 et à 10h59 | gardée | fin à 11h00 : 71 h 40, puis 71 h 59 |
| La même heure, à 11h00 et à 11h01 | gardée, puis supprimée | 72 h : limite incluse ; 72 h 01 > 72 h |
| Cumul aux quatre heures | 36 mm | 72 × 0,5 ; les 72 heures terminées sont présentes |
| Période la plus longue des réglages de départ | 60 h | la plus grande valeur entre 48, 24 et 60 |
| N° 1 et 2 | acceptée, puis refusée | 60 ≥ 60 ; 59 < 60 |
| N° 3, 4 et 6 | refusés | 72 < 73 |
| N° 5 | accepté | 72 ≥ 72 |

## Ce que ce cas ne vérifie pas

- les autres contrôles des réglages, couverts par `CASE-ARCH-17`, et ceux de l'import des critères, couverts par `CASE-REF-21` ;
- l'enregistrement des pluies, couvert par `CASE-METEO-19`, et le calcul du cumul, couvert par `CASE-METEO-20` ;
- le moment où la tâche est lancée automatiquement ;
- la durée de conservation des prévisions, qui est un réglage différent ;
- le mécanisme général de modification d'un paramètre, couvert par `CASE-ARCH-16` ;
- la suppression des pluies d'une zone retirée, qui n'est pas testée à part.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_24_suppression_des_pluies_trop_anciennes`
**Fichier :** server/tests/tests-integration/meteo/case-meteo-24.test.ts

## Revue du test automatisé

- [ ] Les données de départ peuvent être ajoutées directement dans la base, mais le test lance le vrai service de suppression.
- [ ] La suppression utilise l'horloge injectée et non l'heure de PostgreSQL (`ADR-011`, point 6).
- [ ] Le test modifie le paramètre avec la fonction prévue, sans redémarrer ni changer le code.
- [ ] À chaque étape, le test vérifie la liste exacte, les valeurs et les dates des deux zones.
- [ ] Le test vérifie que les prévisions en cours et à venir sont inchangées.
- [ ] Pour la limite exacte, chaque suppression continue avec la base de l'étape précédente.
- [ ] Pour les durées trop courtes, chaque changement repart des réglages acceptés.
- [ ] Le test échoue si l'âge est volontairement compté depuis le début de l'heure : le cumul serait alors indisponible à 10h40.
- [ ] Le test échoue si la limite exacte de 72 h est volontairement supprimée à 11h00 ou gardée à 11h01.
- [ ] Le test échoue si le contrôle oublie volontairement le verdict, la clarté ou les critères des sentiers.
- [ ] Le test échoue si ce contrôle est volontairement absent à la modification, au démarrage ou à l'import.
- [ ] Le test échoue si la date de mise à jour remplace volontairement l'heure de la pluie dans le calcul de son âge.
- [ ] Le test échoue si la durée de 72 h est volontairement écrite dans le code.
- [ ] Le test échoue si une seule zone est volontairement nettoyée.
- [ ] Le test échoue si tout l'historique ou des prévisions à venir sont volontairement supprimés.
- [ ] Le test échoue si la seconde suppression retire volontairement d'autres pluies.
- [ ] Le test échoue si l'heure de PostgreSQL est volontairement utilisée.
- [ ] Le nom du test contient `CASE_METEO_24`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
