# CASE-METEO-03 — Appels estimés strictement sous chaque quota

**Spécification :** `SPEC-METEO-01`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Le nombre d'appels prévu reste sous les quotas des sources gratuites (`REQ-102`,
contrainte 3). Plus il y a de zones et de spots, plus il y a d'appels. Si cette
règle casse, une source peut bloquer l'application en cours de journée. Deux
sources peuvent partager un quota (`P-4`), et certaines limites portent sur une
heure ou une minute (`P-15`).

## Cas

```gherkin
Étant donné les sources de test « Prévisions » et « Marine », qui partagent les mêmes limites
Et « Prévisions », appelée une fois par heure pour chaque zone
Et « Marine », appelée une fois par heure pour chaque spot

# Limites partagées
Quand on estime les appels pour chacune de ces situations, séparément :
  | n° | zones | spots | limite par jour | limite par heure | limite par minute |
  | 1  | 40    | 30    | 10 000          | 5 000            | 600               |
  | 2  | 6     | 3     | 240             | 60               | 60                |
  | 3  | 7     | 3     | 240             | 60               | 60                |
  | 4  | 6     | 4     | 1 000           | 10               | 60                |
  | 5  | 6     | 4     | 1 000           | 60               | 10                |
  | 6  | 6     | 4     | 241             | 11               | 11                |
Alors les situations 1, 2 et 6 sont acceptées
Et la situation 3 est refusée à cause de la limite par jour
Et la situation 4 est refusée à cause de la limite par heure
Et la situation 5 est refusée à cause de la limite par minute
Et chaque refus nomme les deux sources, la limite dépassée ou atteinte, sa valeur et l'estimation

# Source sans quota quotidien publié
Étant donné la source de test « Vigilances », appelée une fois toutes les 15 minutes pour toute l'île
Et sa limite publiée de 60 appels par minute
Quand on estime ses appels pour chacune de ces situations, séparément :
  | n° | zones | spots | plafond quotidien fixé par l'équipe |
  | 7  | 6     | 3     | 97                                  |
  | 8  | 40    | 30    | 97                                  |
  | 9  | 6     | 3     | 96                                  |
  | 10 | 6     | 3     | aucun                               |
Alors les situations 7 et 8 sont acceptées avec la même estimation
Et la situation 9 est refusée à cause du plafond quotidien
Et la situation 10 est refusée, car il manque le plafond quotidien
Et chaque refus nomme « Vigilances »

# Application réelle
Étant donné le découpage, les spots, les sources et les limites utilisés par l'application
Quand on estime les appels
Alors l'estimation est strictement inférieure à chaque limite publiée de chaque source
Et elle est aussi strictement inférieure au plafond de l'équipe si aucun quota quotidien n'est publié
Et les limites partagées sont comparées au total des appels des sources concernées
```

## Données

| Élément | Valeur |
|---|---:|
| Situation 1 | exemple et limites de l'`ADR-005` pour Open-Meteo |
| Limites des autres situations | valeurs de test |
| Appels d'une même collecte | comptés comme s'ils partaient pendant la même minute |
| Appels d'une collecte de « Vigilances » | 1, quel que soit le découpage |
| Règle de comparaison | estimation strictement inférieure à chaque limite |
| Changement entre les situations 2 et 3 | une zone ajoutée au découpage |
| Découpage, spots, sources et limites réels | lus dans les données et la configuration de l'application |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Situation 1, par jour | 1 680 appels | (24 × 40) + (24 × 30) = 960 + 720 < 10 000 |
| Situation 1, par heure et par minute | 70 appels | 40 + 30 ; 70 < 5 000 et 70 < 600 |
| Situation 2 | 216 appels par jour, 9 par heure et par minute | 24 × (6 + 3) ; 216 < 240 et 9 < 60 |
| Situation 3 | 240 appels par jour | 24 × (7 + 3) ; 240 n'est pas inférieur à 240 |
| Situation 3, chaque source séparément | 168 et 72 appels par jour | 24 × 7 et 24 × 3 : chacune est sous 240, mais leur total ne l'est pas |
| Situations 4 et 5 | 10 appels par heure et par minute | 6 + 4 ; 10 n'est pas inférieur à 10 |
| Situation 6 | 240 appels par jour, 10 par heure et par minute | 240 < 241 et 10 < 11 |
| Situations 7 à 10, par jour | 96 appels | 24 h × 4 collectes par heure, sans dépendre du découpage |
| Situations 7 à 10, par minute | 1 appel | 1 < 60 |
| Situations 7 et 8 | acceptées | 96 < 97 |
| Situation 9 | refusée | 96 n'est pas inférieur à 96 |
| Situations acceptées | 5 sur 10 | situations 1, 2, 6, 7 et 8 |

## Ce que ce cas ne vérifie pas

- la fréquence réelle des appels, couverte par `CASE-METEO-05` ;
- l'arrêt des appels au plafond, couvert par `CASE-METEO-35` ;
- le plafond configuré, couvert par `CASE-ARCH-19`, et le compteur gardé après un redémarrage, couvert par `CASE-ARCH-37` ;
- les nouveaux essais après un échec, qui s'ajoutent à cette estimation et sont comptés à chaque essai (`P-5`) ;
- la présence des quotas dans les fiches du catalogue, couverte par `CASE-METEO-01` ;
- les conditions réelles des sources, dont le partage du quota d'Open-Meteo, à vérifier par l'équipe.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_03_appels_estimes_sous_chaque_quota`
**Fichier :** server/tests/tests-unitaires/meteo/case-meteo-03.test.ts

## Revue du test automatisé

- [ ] Le test vérifie les estimations par jour, par heure et par minute, et pas seulement l'acceptation ou le refus.
- [ ] Les situations 2 et 3 utilisent les mêmes sources et les mêmes limites ; seul le nombre de zones change.
- [ ] L'estimation est refaite à chaque situation, sans garder un ancien résultat.
- [ ] Chaque situation refusée ne l'est que pour la raison indiquée.
- [ ] Pour l'application réelle, le test lit le découpage, les spots, les fréquences, les limites et leur partage ; il ne les recopie pas dans son code.
- [ ] Le test échoue si la liste réelle des sources, des zones ou des spots est vide.
- [ ] Le test n'appelle aucune source et n'utilise pas internet.
- [ ] Le test échoue si une estimation égale à une limite est volontairement acceptée.
- [ ] Le test échoue si les appels des sources qui partagent un quota sont volontairement comparés séparément.
- [ ] Le test échoue si la limite par heure ou par minute est volontairement ignorée.
- [ ] Le test échoue si les appels de « Vigilances » sont volontairement multipliés par le nombre de zones.
- [ ] Le test échoue si l'absence de plafond quotidien est volontairement acceptée dans la situation 10.
- [ ] Le nom du test contient `CASE_METEO_03`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
