# CASE-METEO-41 — Météo de chaque passage affichée sur l'itinéraire

**Spécification :** `SPEC-METEO-04`
**Critère d'acceptation :** `AC-1` à `AC-3` et `AC-5` (interface) ; cas limites 3, 5 et 6
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

L'écran affiche la météo de chaque passage et de chaque heure, avec sa zone et sa
date de mise à jour (`REQ-002`, `REQ-007`, `REQ-104`). Il sépare l'aller du retour
et signale les valeurs indisponibles (`R-07`). Si cette règle casse, l'utilisateur
peut ne pas voir un danger prévu seulement au retour, ou prendre une météo absente
pour une météo sans risque.

## Cas

```gherkin
Étant donné un utilisateur connecté, le 15/01/2027 à 07h00, heure de La Réunion
Et cette réponse du serveur pour un itinéraire aller-retour :
  | ligne | sentier | sens   | zone             | passage       | heure | température | pluie  | vent moyen |
  | 1     | S1      | aller  | La Possession    | 08h10 à 09h20 | 08h00 | 24 °C       | 0 mm   | 10 km/h    |
  | 2     | S1      | aller  | La Possession    | 08h10 à 09h20 | 09h00 | 25 °C       | 1 mm   | 12 km/h    |
  | 3     | S2      | aller  | Cirque de Mafate | 09h20 à 11h10 | 09h00 | 17 °C       | 2 mm   | 20 km/h    |
  | 4     | S2      | aller  | Cirque de Mafate | 09h20 à 11h10 | 10h00 | 18 °C       | 3 mm   | 22 km/h    |
  | 5     | S2      | aller  | Cirque de Mafate | 09h20 à 11h10 | 11h00 | 19 °C       | 4 mm   | 24 km/h    |
  | 6     | S3      | aller  | aucune           | 11h10 à 11h20 | 11h00 | aucune      | aucune | aucun      |
  | 7     | S3      | retour | aucune           | 11h20 à 11h30 | 11h00 | aucune      | aucune | aucun      |
  | 8     | S2      | retour | Cirque de Mafate | 11h30 à 13h10 | 11h00 | 19 °C       | 4 mm   | 24 km/h    |
  | 9     | S2      | retour | Cirque de Mafate | 11h30 à 13h10 | 12h00 | aucune      | aucune | aucun      |
  | 10    | S2      | retour | Cirque de Mafate | 11h30 à 13h10 | 13h00 | 16 °C       | 6 mm   | 30 km/h    |
  | 11    | S1      | retour | La Possession    | 13h10 à 14h00 | 13h00 | 26 °C       | 0 mm   | 14 km/h    |
Et les lignes 6 et 7, signalées comme hors des zones météo couvertes pour la portion « km 8 à 8,5 » de « S3 »
Et la ligne 9, signalée comme une heure non couverte pour « Cirque de Mafate »

# Aller-retour
Quand l'utilisateur ouvre le détail de l'itinéraire
Alors les onze lignes de météo sont affichées dans l'ordre, avec leur sentier, leur sens et leur heure
Et les huit lignes avec une météo affichent leurs valeurs, leur zone et sa date de mise à jour
Et les passages aller et retour de chaque sentier sont séparés, même avec la même météo
Et les lignes 1 et 11 affichent « 0 mm »
Et la ligne 9 indique que la météo de « Cirque de Mafate » est indisponible à 12h00, sans valeur
Et les lignes 6 et 7 nomment « S3 » et la portion « km 8 à 8,5 », avec « hors des zones météo couvertes »
Et les lignes 6 et 7 n'affichent ni valeur, ni nom de zone, ni date de mise à jour

# Aller simple
Quand l'utilisateur affiche ensuite un itinéraire aller simple qui contient seulement les lignes 1 à 6
Alors les six lignes sont affichées avec les mêmes informations
Et aucune ligne ni indication de retour n'est affichée
```

## Données

| Élément | Valeur |
|---|---:|
| Réponses du serveur | simulées ; dans les données, une valeur absente n'est pas égale à 0 |
| Dates | 15/01/2027 pour tous les passages |
| Mise à jour des prévisions | « La Possession » : 15/01 à 06h00 ; « Cirque de Mafate » : 15/01 à 05h00 |
| Rafales et ensoleillement | valeurs de test fournies pour les huit lignes avec une météo, absentes pour les trois autres |
| Autres informations des itinéraires | complètes et valides |
| Passage entre les deux itinéraires | dans l'application, sans la recharger |
| Taille de l'écran | mobile, 360 px de large |
| Fuseau du test | UTC |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Lignes de météo en aller-retour | 11 | 6 à l'aller et 5 au retour |
| Lignes avec des valeurs | 8 | lignes 1 à 5, 8, 10 et 11 |
| Lignes indisponibles | 3 | 2 sans zone et 1 heure non couverte |
| Passages différents | 6 | 3 sentiers × 2 sens |
| `S2` à 11h00 | 2 lignes : une à l'aller et une au retour | mêmes valeurs, mais passages différents |
| Dernière heure de `S1` au retour | 13h00 | le passage finit à 14h00 et le serveur n'envoie pas cette heure |
| Lignes avec « 0 mm » | 2 | lignes 1 et 11 ; les 3 lignes indisponibles n'en affichent pas |
| Lignes mises à jour à 06h00 et à 05h00 | 3 et 5 | lignes 1, 2 et 11 ; lignes 3 à 5, 8 et 10 |
| Aller simple | 6 lignes, dont 5 avec des valeurs | lignes 1 à 5 disponibles ; ligne 6 sans zone |

## Ce que ce cas ne vérifie pas

- le choix des prévisions par le serveur, couvert par `CASE-METEO-16` à `CASE-METEO-18` et `CASE-METEO-34` ;
- un itinéraire rouvert après son départ ; la préparation de sa météo est couverte par `CASE-METEO-32` ;
- l'affichage des prévisions sur 3 jours, couvert par `CASE-METEO-40` ;
- l'affichage d'une panne ou de prévisions périmées, couvert par `CASE-METEO-43` ;
- le nom des éléments dans la réponse du serveur, couvert par `CASE-METEO-30` ;
- la date de mise à jour de la ligne 9 : la spec ne dit pas s'il faut l'afficher ;
- l'affichage du verdict, dont les données sont couvertes par `CASE-CALC-25` à `CASE-CALC-27`, et des états des sentiers, couvert par `CASE-TRAIL-68` ;
- la formulation exacte des textes, les couleurs et les icônes.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_41_meteo_de_chaque_passage_affichee`
**Fichier :** web/tests/tests-composants/meteo/case-meteo-41.test.tsx

## Revue du test automatisé

- [ ] Le test utilise l'écran complet du détail de l'itinéraire et les actions disponibles pour afficher toutes les lignes.
- [ ] Le test vérifie chaque valeur avec son sentier, son sens, sa zone, son heure et sa date de mise à jour.
- [ ] Le test vérifie aussi les rafales et l'ensoleillement des huit lignes disponibles.
- [ ] Les textes permettent de comprendre le sens du passage et les valeurs indisponibles sans les couleurs ni les icônes.
- [ ] Le test vérifie que les heures affichées ne dépendent pas du fuseau de la machine.
- [ ] Pour l'aller simple, le test vérifie qu'aucune ligne de l'itinéraire précédent ne reste affichée.
- [ ] Le test échoue si seule la première heure de chaque passage est volontairement affichée.
- [ ] Le test échoue si les deux lignes de `S2` à 11h00 sont volontairement réunies.
- [ ] Le test échoue si la météo de l'aller remplace volontairement celle du retour.
- [ ] Le test échoue si une valeur absente est volontairement affichée « 0 » ou si « 0 mm » est caché.
- [ ] Le test échoue si la zone ou la date d'une autre ligne est volontairement utilisée pour « S3 ».
- [ ] Le test échoue si la ligne 9 est volontairement cachée au lieu d'être signalée.
- [ ] Le nom du test contient `CASE_METEO_41`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
