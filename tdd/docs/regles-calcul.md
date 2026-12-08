# Règles de calcul

Ce document présente les tables de règles fixes utilisées par les moteurs de
calcul (`R-05`, `ADR-008` point 9). Pour chaque table, il donne sa référence
publique et sa date de validation client.

Les fichiers JSON de `server/data/regles/` font foi. Les valeurs initiales des
paliers de VMA et des valeurs par défaut du profil viennent du seed de
`ADR-003`, dans `server/data/parametres-initiaux.json`. Une table invalide
empêche le démarrage du serveur (`rule-tables.service.ts`). Ces tables ne se
modifient pas depuis l'application.

| Table | Fichier qui fait foi | Version |
|---|---|---|
| Temps de parcours | `server/data/regles/temps-parcours.json` | 2026-12-03 |
| Niveau VMA | `server/data/parametres-initiaux.json` (`TRAIL.paliers_vma`) | 2026-12-03 |
| Ravitaillement | `server/data/regles/ravitaillement.json` | 2026-12-03 |
| Équipement | `server/data/regles/equipement.json` | 2026-12-03 |
| Verdict | `server/data/regles/verdict.json` | 2026-12-03 |

## Temps de parcours

Le calcul repose sur le kilomètre-effort : la distance en km, plus le dénivelé
positif en m divisé par 100. Le dénivelé négatif ne compte pas (coefficient 0).
Le temps vaut kilomètres-effort ÷ allure. L'allure est un pourcentage de la VMA :

- randonnée : `CALC.pourcentage_vma_allure_randonnee` (40 %) ;
- trail : `CALC.pourcentage_vma_allure_trail` (55 %).

Le temps affiché est arrondi par pas de 5 minutes.

- Référence publique (R-05) : barème du kilomètre-effort de l'International
  Trail Running Association (ITRA), <https://itra.run>.
- Validation client : 2026-12-04.

## Niveau VMA (R-20)

Le niveau de l'utilisateur se déduit de sa VMA par paliers. La borne basse est
incluse et la borne haute exclue.

| Palier | VMA (km/h) | Allure | Durée cible |
|---|---|---|---|
| Débutant | 0 à 11 | randonnée | 1 à 3 h |
| Intermédiaire | 11 à 14 | randonnée | 3 à 5 h |
| Confirmé | 14 à 25 | trail | 5 à 8 h |

Un profil sans VMA prend la valeur par défaut `CALC.vma_defaut_kmh` (10 km/h).
L'administrateur peut régler ces paliers (`ADR-003`).

- Validation client : 2026-12-04.

## Ravitaillement

- Eau : 7 mL par kg et par heure, multipliés par un coefficient de chaleur,
  arrondis par pas de 0,25 L.
- Nourriture : 3 kcal par kg et par heure, arrondies par pas de 100 kcal.

| Température prévue | Coefficient eau |
|---|---|
| moins de 20 °C | 1 |
| 20 à 25 °C | 1,2 |
| 25 à 30 °C | 1,4 |
| 30 °C et plus | 1,6 |

- Référence publique (R-05) : ACSM Position Stand « Exercise and Fluid
  Replacement » (2007), apport de 0,4 à 0,8 L/h modulé par la chaleur ;
  ACSM « Nutrition and Athletic Performance » (2016), 30 à 60 g de glucides
  par heure en effort d'endurance.
- Validation client : 2026-12-04.

## Équipement (REQ-012)

La liste de base comprend toujours une lampe frontale, une couverture de survie
et une trousse de secours. Les conditions prévues à l'heure de passage ajoutent
les articles suivants :

| Condition | Articles ajoutés |
|---|---|
| Pluie ≥ 0,1 mm/h | Veste imperméable, housse de sac étanche |
| Indice UV ≥ 3 | Crème solaire, lunettes de soleil, chapeau ou casquette |
| Température ≤ 10 °C | Polaire ou doudoune légère |
| Température ≤ 5 °C | Gants et bonnet |
| Rafales ≥ 39 km/h | Coupe-vent |

- Référence publique : guide OMS « Global Solar UV Index » (protection dès
  l'indice 3) ; seuil de précipitation mesurable OMM (0,1 mm) ; échelle de
  Beaufort (force 6 ≥ 39 km/h).
- Validation client : 2026-12-04.

## Verdict

Une vigilance orange ou rouge, ou une alerte cyclonique, donne le verdict
« à risque ». Les autres conditions sont évaluées à l'heure de passage. Pour la
pluie récente, c'est le cumul sur la fenêtre paramétrée qui compte.

| Donnée | Défavorable (inconfort) | À risque (danger) |
|---|---|---|
| Pluie horaire | ≥ 2,5 mm/h | ≥ 7,6 mm/h |
| Rafales | ≥ 50 km/h | ≥ 75 km/h |
| Température | ≥ 27 °C | ≥ 32 °C |
| Pluies récentes (cumul) | ≥ 30 mm | ≥ 100 mm |

- Référence publique (R-05) : classes d'intensité de pluie OMM/AMS ; échelle de
  Beaufort (force 7 ≥ 50 km/h, force 9 ≥ 75 km/h) ; seuils « caution » 27 °C et
  « extreme caution » 32 °C de l'indice de chaleur NOAA,
  <https://www.weather.gov/ama/heatindex>.
- Validation client : 2026-12-04.

## Critères de sécurité des sentiers du panel pilote

Les critères de sécurité des sentiers du panel pilote (`SPEC-TRAIL-05` AC-10,
`REQ-023`) sont décrits dans `server/src/config/panel-safety-rules.config.ts`.
Chaque critère y porte sa citation publique et son statut de validation à la
recette.
