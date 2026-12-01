# CASE-METEO-12 — Prévisions datées des zones d'un itinéraire et d'un spot

**Spécification :** `SPEC-METEO-03`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

L'utilisateur peut consulter les prévisions sur 3 jours de chaque zone de son
itinéraire, ou de la zone d'un spot (`REQ-031`). Chaque prévision a sa propre date
de mise à jour (`REQ-104`). Si cette règle casse, une zone traversée peut être
oubliée, ou une prévision peut être affichée pour la mauvaise zone ou avec la
mauvaise date.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 08h00, heure de La Réunion
Et ces prévisions reçues pour quatre zones :
  | zone | mise à jour   | 15/01 à 09h00 | 16/01 à 09h00 | 17/01 à 09h00 |
  | Z1   | 15/01 à 05h00 | 20 °C         | 21 °C         | 22 °C         |
  | Z2   | 15/01 à 06h00 | 16 °C         | 17 °C         | 18 °C         |
  | Z3   | 15/01 à 05h30 | 12 °C         | 13 °C         | 14 °C         |
  | Z4   | 15/01 à 06h30 | 28 °C         | 29 °C         | 30 °C         |
Et un itinéraire aller-retour qui traverse « Z1 », « Z2 », « Z1 » puis « Z3 » à l'aller
Et le spot « Spot témoin » dans « Z4 »
Et un utilisateur connecté

Quand il consulte les prévisions de l'itinéraire
Alors il reçoit exactement celles de « Z1 », « Z2 » et « Z3 », une seule fois chacune
Et chaque zone a les températures à 09h00 et la date de mise à jour du tableau
Quand il consulte les prévisions du « Spot témoin »
Alors il reçoit exactement celles de « Z4 »
Et elles ont les températures à 09h00 et la date de mise à jour du tableau
Et chaque zone reçue a la vue horaire et la synthèse par jour pour les trois jours
Et ces consultations n'appellent aucune source
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 08h00 (La Réunion, UTC+4) |
| Zones | quatre zones fictives et valides, sans chevauchement |
| Itinéraire | quatre tronçons à l'aller, puis les mêmes dans l'ordre inverse |
| Départ | 15/01/2027 à 09h00 (heure modifiée) ; retour terminé le même jour |
| Prévisions | source simulée ; toutes les heures des trois jours sont complètes |
| Réception des prévisions | 15/01/2027 à 07h00 pour les quatre zones |
| Âge maximal des prévisions | 6 h (paramètre de test) |
| Secteur de pluie du spot | aucun |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Zones de l'itinéraire | 3 : `Z1`, `Z2` et `Z3` | `Z1` est traversée plusieurs fois, mais donnée une seule fois |
| Zone du spot | 1 : `Z4` | zone qui contient sa position |
| Heures par zone | 64 | 16 aujourd'hui (de 08h00 à 23h00), puis 24 + 24 |
| Heures pour l'itinéraire | 192 | 3 × 64 |
| Synthèses pour l'itinéraire et le spot | 9 et 3 | 3 zones × 3 jours ; 1 zone × 3 jours |
| Dates de mise à jour | 05h00, 06h00, 05h30 et 06h30 | dates de la source, et non l'heure de réception |
| Âges des prévisions à 08h00 | 3 h, 2 h, 2 h 30 et 1 h 30 | tous ≤ 6 h : données à jour |
| Appels à la source pendant les consultations | 0 | les données ont déjà été reçues |

## Ce que ce cas ne vérifie pas

- le contenu complet des vues, couvert par `CASE-METEO-11`, et les heures passées, couvertes par `CASE-METEO-14` ;
- la coupure d'un tronçon entre deux zones, couverte par `CASE-METEO-39`, et la recherche de la zone d'un spot, couverte par `CASE-METEO-38` ;
- la météo à chaque passage, couverte par `CASE-METEO-16` et `CASE-METEO-17` ;
- une portion ou un spot sans zone, couverts par `CASE-METEO-10` ;
- une zone périmée ou indisponible, couverte par `CASE-METEO-26` à `CASE-METEO-28` ;
- une source sans date de mise à jour, couverte par `CASE-METEO-44` ;
- la page complète du spot, couverte par `CASE-PECHE-03` ;
- l'affichage des prévisions, couvert par `CASE-METEO-40`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_12_previsions_des_zones_de_l_itineraire_et_du_spot`
**Fichier :** server/tests/tests-integration/meteo/case-meteo-12.test.ts

## Revue du test automatisé

- [ ] Le test obtient l'itinéraire avec la recherche de l'application ; il ne fournit pas lui-même la liste de ses zones.
- [ ] Le test lit toutes les réponses nécessaires, même si chaque zone demande un appel séparé à l'application.
- [ ] Le test vérifie la liste exacte des zones, sans doublon, pour l'itinéraire et pour le spot.
- [ ] Pour chaque zone, le test vérifie les trois températures et la date de mise à jour.
- [ ] Le test vérifie que les 64 heures et les trois synthèses sont présentes pour chaque zone.
- [ ] Les dates de mise à jour sont différentes de l'heure de réception et de l'horloge.
- [ ] Le test compte les appels à la source pendant les consultations.
- [ ] Le test échoue si seule la zone de départ ou d'arrivée est volontairement utilisée.
- [ ] Le test échoue si `Z1` est volontairement donnée plusieurs fois ou si `Z4` est ajoutée à l'itinéraire.
- [ ] Le test échoue si une même date est volontairement utilisée pour toutes les zones.
- [ ] Le test échoue si l'heure de réception remplace volontairement la date de mise à jour.
- [ ] Le nom du test contient `CASE_METEO_12`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
