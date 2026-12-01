# CASE-METEO-30 — Élément nommé dans chaque message d'indisponibilité

**Spécification :** `SPEC-METEO-06`
**Critère d'acceptation :** `AC-6` (et `SPEC-METEO-02`, cas limite 2)
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Chaque message d'indisponibilité nomme l'élément concerné (`REQ-103`, `R-07`). Le
choix du nom selon le type de donnée est une précision de l'équipe. Les termes
« ce secteur » et « cette zone » ne suffisent pas. Si cette règle casse,
l'utilisateur ne sait pas quelle partie de sa sortie est concernée.

## Cas

```gherkin
Étant donné les zones « Cirque de Mafate », « Côte Ouest » et « Plaine des Cafres »
Et un itinéraire qui passe par « Sentier du Bord », « Sentier Haut » et « Sentier des Crêtes »
Et « Sentier Haut » et « Sentier des Crêtes » dans « Cirque de Mafate »
Et « Sentier du Bord » dans « Côte Ouest », sauf la portion du km 2 au km 2,5, qui n'a aucune zone
Et « Spot Témoin » dans « Côte Ouest », et « Spot Isolé », qui n'a aucune zone
Et un utilisateur connecté

Quand il consulte l'élément indiqué dans chacune de ces situations, séparément
Alors le message concerné nomme exactement :
  | n° | élément consulté | donnée indisponible                | noms présents dans le message                        |
  | 1  | itinéraire       | prévisions de « Cirque de Mafate » | Cirque de Mafate, Sentier Haut et Sentier des Crêtes |
  | 2  | Spot Témoin      | prévisions de « Côte Ouest »       | Côte Ouest et Spot Témoin                            |
  | 3  | itinéraire       | vigilances de « Cirque de Mafate » | Cirque de Mafate, Sentier Haut et Sentier des Crêtes |
  | 4  | Spot Témoin      | vigilances de « Côte Ouest »       | Côte Ouest et Spot Témoin                            |
  | 5  | itinéraire       | météo de la portion sans zone      | Sentier du Bord et portion du km 2 au km 2,5         |
  | 6  | Spot Isolé       | météo du spot sans zone            | Spot Isolé                                           |
  | 7  | Spot Témoin      | données marines                    | Spot Témoin                                          |
  | 8  | itinéraire       | état de « Sentier Haut »           | Sentier Haut                                         |
  | 9  | itinéraire       | points d'eau                       | Sentier du Bord, Sentier Haut et Sentier des Crêtes  |
Et aux n° 5 et 6, le message ajoute « hors des zones météo couvertes », sans nom de zone
Et chaque message indique le type de donnée indisponible
Et les noms des autres zones, sentiers et spots du test sont absents du message
Et aucun message ne contient « ce secteur », « cette zone » ou un identifiant technique à la place d'un nom

# Deux zones
Quand l'utilisateur consulte l'itinéraire alors que les prévisions de « Cirque de Mafate » et de « Côte Ouest » sont indisponibles
Alors deux messages distincts nomment chacun leur zone et les sentiers qui en dépendent
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 08h00 (La Réunion, UTC+4) |
| Cause des indisponibilités, sauf aux n° 5 et 6 | une source simulée en panne, qui n'a jamais envoyé la donnée concernée |
| N° 5 et 6 | aucune panne ; le point n'a pas de zone |
| Autres données | disponibles et à jour |
| Points d'eau | une source simulée pour tout l'itinéraire ; chaque sentier concerné est nommé |
| Identifiants des zones, sentiers et spots | différents de leurs noms, par exemple `z-101` |
| Tronçons d'un sentier | désignés par le nom du sentier ; la portion est ajoutée seulement au n° 5 |
| Comparaison des messages | type de donnée, noms et mentions obligatoires, sans comparer toute la phrase |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Situations vérifiées | 9, puis deux zones à la fois | cinq lignes du tableau de `SPEC-METEO-06`, avec plusieurs éléments possibles |
| Lignes du tableau de `SPEC-METEO-06` | 5 sur 5 | n° 1 à 4 ; 5 et 6 ; 7 ; 8 ; 9 |
| Messages sans nom de zone | 5 sur 9 | n° 5 à 9 |
| Messages « hors des zones météo couvertes » | 2 sur 9 | n° 5 et 6 |
| Zones nommées dans la dernière partie | 2 | « Cirque de Mafate », puis « Côte Ouest » |
| Sentiers nommés avec « Cirque de Mafate » | 2 | « Sentier Haut » et « Sentier des Crêtes » |
| Sentier nommé avec « Côte Ouest » | 1 | « Sentier du Bord » |
| Termes interdits et identifiants techniques | 0 | dans tous les messages |

## Ce que ce cas ne vérifie pas

- le comparateur : par exception, il nomme seulement la zone, même pour les données marines, ce que couvre `CASE-COMP-01` ;
- les valeurs et les dates pendant une panne, couvertes par `CASE-METEO-27`, et l'absence de météo sans zone, couverte par `CASE-METEO-10` ;
- les valeurs et les dates des autres données, couvertes par `CASE-METEO-28` ;
- le message d'un critère de sécurité non évaluable, couvert par `CASE-TRAIL-21` ;
- l'avertissement `R-09` des points d'eau, couvert par `CASE-CALC-38`, et l'invitation à vérifier l'état d'un sentier, couverte par `CASE-TRAIL-21` ;
- l'affichage des noms à côté des bonnes données, couvert par `CASE-METEO-43`, `CASE-METEO-41` et `CASE-TRAIL-68` ;
- la phrase exacte, à confirmer à la recette.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_30_element_nomme_dans_chaque_message`
**Fichier :** server/tests/tests-integration/meteo/case-meteo-30.test.ts

## Revue du test automatisé

- [ ] Chaque situation repart de données complètes, avec une seule donnée indisponible.
- [ ] Le test lit les messages dans les réponses normales, sans appeler directement la fonction qui les rédige.
- [ ] Le test vérifie tous les noms attendus et l'absence des autres noms du test.
- [ ] Les termes interdits sont recherchés sans tenir compte des majuscules.
- [ ] Les identifiants techniques ne contiennent aucun des noms attendus.
- [ ] Si le message est construit à partir de plusieurs champs, le test vérifie le texte complet fourni à l'écran.
- [ ] Le test échoue si un nom est volontairement remplacé par « ce secteur », « cette zone » ou un identifiant.
- [ ] Le test échoue si un seul des deux sentiers concernés est volontairement nommé aux n° 1 et 3.
- [ ] Le test échoue si le spot est volontairement oublié aux n° 2 et 4.
- [ ] Le test échoue si la portion ou la mention « hors des zones météo couvertes » est volontairement absente au n° 5.
- [ ] Le test échoue si une zone voisine est volontairement nommée au n° 5 ou 6.
- [ ] Le test échoue si la zone remplace volontairement le spot au n° 7.
- [ ] Le test échoue si les deux zones sont volontairement réunies dans un message qui mélange leurs sentiers.
- [ ] Le nom du test contient `CASE_METEO_30`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
