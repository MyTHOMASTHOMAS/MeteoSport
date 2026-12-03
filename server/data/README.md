# `server/data/` — Données de démarrage versionnées (hors `src/`)

Fichiers lus au démarrage par `server/src/libs/` (lecture brute), validés par les
schémas Zod de `server/src/config/`, puis réunis par `server/src/services/config/`
(`SPEC-ARCH-05`, `ADR-003`, `ADR-008`). Aucun de ces fichiers n'est importé par le
code : ils peuvent changer sans recompiler l'application.

| Fichier | Rôle | Prise d'effet | Référence |
| :--- | :--- | :--- | :--- |
| `weather-zones.geojson` | Découpage météo (`FeatureCollection`, une zone par `Feature`) | Redémarrage | `REQ-108`, `SPEC-METEO-02`, `ADR-003` points 6 à 9 |
| `parametres-initiaux.json` | Valeurs initiales des paramètres métier, chargées en base par le seed | Seed (puis administration) | `REQ-115`, `ADR-003` point 2 |
| `regles/verdict.json` | Grille générale du verdict (pluie, vent, chaleur, pluie récente, vigilance majeure) | Redémarrage | `SPEC-CALC-06`, `R-19` |
| `regles/equipement.json` | Liste de base et grille d'équipement | Redémarrage | `SPEC-CALC-04`, `REQ-012` |
| `regles/temps-parcours.json` | Coefficients d'effort équivalent du temps de parcours | Redémarrage | `SPEC-CALC-01`, `R-05` |
| `regles/ravitaillement.json` | Eau et nourriture par heure, coefficients de chaleur, arrondis | Redémarrage | `SPEC-CALC-03`, `R-05` |
| `regles/bareme-peche.json` | Barème des critères de pêche | Redémarrage | `SPEC-PECHE-02`, `REQ-024` |
| `regles/comparateur.json` | Formule du score comparatif trail / pêche | Redémarrage | `SPEC-COMP-01..03`, `REQ-028` |

## Statut des valeurs

Toutes les valeurs sont **provisoires** (`dateValidationClient: null`) : les seuils
chiffrés sont à arrêter à la recette client (`CR-001/§6`). Chaque fichier cite sa
référence publique dans `referencePublique` (`R-05`, `ADR-008` point 5).

## Découpage météo

- Douze zones de type `secteur_altitude` : six secteurs géographiques (Nord, Ouest,
  Cirques, Est, Sud, Sud-Est et Volcan) qui pavent l'emprise rectangulaire de l'île
  (`EMPRISE_REUNION`, `SHD-CST-007`), chacun coupé à 1 500 m d'altitude.
- Plages d'altitude semi-ouvertes `[altitudeMin, altitudeMax[` ; `null` signifie
  « sans limite ». La limite de 1 500 m appartient au secteur supérieur
  (`SPEC-METEO-02` cas limite 1).
- Les secteurs ne partagent que des frontières 2D (aire commune nulle) : aucun
  chevauchement au sens d'`ADR-002` / `SPEC-METEO-02` AC-3.
- Les emprises sont des rectangles faute de source retenue pour le contour de l'île
  et les limites communales (point ouvert `A-08`) ; elles seront remplacées par des
  emprises communales lorsque la source sera choisie.
- Estimation des appels Open-Meteo Forecast : `24 × 12 = 288` appels par jour
  (`ADR-005` point 6), très en dessous du quota publié.

## Paramètres métier

- Clé au format `<GROUPE>.<nom>`, le suffixe d'unité (`_h`, `_m`, `_kmh`, `_j`, `_ans`…)
  étant employé quand il lève une ambiguïté ; les clés reprennent celles attendues par
  les tests d'intégration (`CALC.distance_max_point_eau_m`, `METEO.age_max_previsions_h`,
  `REF.age_max_source_points_eau_j`, `TRAIL.paliers_vma`). La colonne `domaine` reprend
  l'une des valeurs admises par le MPD (`CALC`, `GPX`, `METEO`, `TRAIL`, `AUTH`) : les
  groupes `COMP` et `REF` sont donc rangés respectivement dans `CALC` et `METEO`.
- `borneMin` / `borneMax` reprennent les bornes de validité (colonnes `borne_min` /
  `borne_max`) ; `null` pour une valeur structurée (paliers de VMA).
- `TRAIL.paliers_vma` : paliers continus et croissants, borne basse incluse et borne
  haute exclue (`SPEC-CALC-02`), avec l'allure (`randonnee` / `trail`,
  `SPEC-CALC-01` AC-5) et la plage de durée cible du palier (`SPEC-TRAIL-04`). La
  VMA par défaut appartient au premier palier. Le palier `confirmé` porte une borne
  haute de 25 km/h qui ne sert qu'au contrôle de plausibilité : `SPEC-CALC-02` (cas
  limite 2) rattache toute VMA supérieure au dernier palier, sans borne haute
  métier.
