# Signature de Domaine — `server/src/domain/` (Backend N2 : Moteurs métier purs et déterministes)

**Date de signature :** 30/11/2026  
**Statut :** proposé — à valider collégialement (TiBenoit, MaxLaMenace, Ivan)  
**Auteur :** MaxLaMenace  
**Projet :** MeteoSport  
**Domaine :** `SERVER-DOMAIN`  
**Couche DAG :** Étage 2C — N2 `domain/` (parallèle à `libs/` et `config/`)  
**Peut importer :** `shared/`, `server/src/types/`, `server/src/utils/`  
**Peut être importé par :** `server/src/services/` et la racine N6 (`app.ts`, `dependencies.ts`, `index.ts`, `cli/`) uniquement  
**Référentiel :** [`signature.md`](./signature.md), [`architecture.md`](../../specs/architecture.md) (`SPEC-ARCH-02`, `SPEC-ARCH-08`), [`calculs.md`](../../specs/calculs.md), [`trail.md`](../../specs/trail.md), [`peche.md`](../../specs/peche.md), [`comparateur.md`](../../specs/comparateur.md), [`export-gpx.md`](../../specs/export-gpx.md), [`sources-meteo.md`](../../specs/sources-meteo.md), [`referentiels.md`](../../specs/referentiels.md), [`ADR-005`](../adr/ADR-005-sources-gratuites-quotas-cache.md), [`ADR-007`](../adr/ADR-007-graphe-sentiers-import-routage.md), [`ADR-008`](../adr/ADR-008-moteurs-calcul-deterministes.md), [`ADR-009`](../adr/ADR-009-explications-textes-types-ia.md), [`ADR-010`](../adr/ADR-010-generation-validation-gpx.md), [`ADR-012`](../adr/ADR-012-controle-qualite-statique.md).

---

## 1. Contexte, Rôle & Principes Directeurs

`server/src/domain/` contient **tous les moteurs de décision** de MeteoSport : routage sur le graphe des sentiers, temps et heures de passage, quantités, équipement, verdict, état des sentiers, scoring pêche, comparateur, simplification et contenu du GPX, rédaction et contrôle des explications. C'est le « module de calcul » d'`ADR-008` et le périmètre des jeux de référence de `REQ-107`.

Ce document tranche le point laissé ouvert par `SPEC-ARCH-02` (« répartition interne des sous-dossiers de `domain/` ») : 12 sous-domaines (2 supports D0 : `geo/`, `rules/` ; 10 métier), chacun exposé par son propre `index.ts`.

### 1.1 Principes d'Ingénierie & Règles d'Or

1. **Zéro I/O, zéro IA (`SPEC-ARCH-02` AC-1, `R-05`) :** aucun module Node.js, aucun `fetch`, aucun accès à la base, aucun connecteur de `libs/`, aucun client d'IA.
2. **Zéro non-déterminisme (`SPEC-ARCH-02` AC-2) :** ni `Date.now()`, ni `new Date()` sans argument, ni `Math.random()`, ni lecture de `process.env`. L'instant de référence, les paramètres, les tables de règles et les données externes datées arrivent **en entrée** (`ADR-008` point 2).
3. **Même entrée, même sortie (`REQ-107`) :** les collections sont triées par identifiant avant toute agrégation (`stable-order.utils.ts`), les valeurs restent non arrondies, aucune entrée n'est mutée (`SPEC-ARCH-08` AC-2).
4. **Sortie tracée (`ADR-008` point 3) :** chaque moteur renvoie son résultat **et** sa trace (critères évalués et issue, zone, heure, passage, dates des données, valeurs par défaut appliquées, versions des tables et paramètres). Une valeur impossible à calculer est rendue « non calculable » avec son motif, jamais remplacée par une valeur supposée.
5. **Non évaluable n'est jamais respecté (`R-07`) :** une règle dont la donnée manque ou est périmée donne l'issue `non_evaluable`, qui ne compte jamais comme « respectée ».
6. **Frontières entre sous-domaines (`ADR-012` point 6) :** un sous-domaine n'importe un autre sous-domaine que par son `index.ts`, et seulement s'il est situé plus bas dans le micro-DAG.

---

## 2. Graphes Acycliques de Dépendances (DAG Macro & Micro)

### 2.1 Positionnement dans le DAG Macro

```text
       ┌──────────────────────────────────────────┐
       │  shared/  ·  server/src/types/  ·  utils/ │
       └──────────────────────▲───────────────────┘
                              │
   ┌──────────────────┐  ┌────┴─────────────┐  ┌──────────────────┐
   │     domain/      │  │      libs/       │  │     config/      │
   │ moteurs purs (N2)│ ✗│ connecteurs I/O  │ ✗│ schémas Zod purs │
   └────────▲─────────┘  └────────▲─────────┘  └────────▲─────────┘
            └─────────────────────┼─────────────────────┘
                                  │
                       ┌──────────┴──────────┐
                       │   services/ (N3)    │  construit le contexte, appelle les moteurs
                       └─────────────────────┘
```

### 2.2 Micro-DAG Intra-Couche (Ordre Topologique Strict)

$$(\text{geo} \parallel \text{rules}) \prec (\text{meteo} \parallel \text{referential} \parallel \text{auth} \parallel \text{admin} \parallel \text{gpx}) \prec \text{calc} \prec (\text{trail} \parallel \text{peche}) \prec (\text{explanation} \parallel \text{comp})$$

```text
 D0   ┌─────────┐   ┌─────────┐
      │  geo/   │   │ rules/  │   géométrie 3D · évaluateur commun de règles
      └────┬────┘   └────┬────┘
           └──────┬──────┘
 D1   ┌───────┬───┴────┬──────────┬────────┬───────┐
      │meteo/ │referen-│  auth/   │ admin/ │ gpx/  │   zones, fraîcheur, pluies, solunaire ·
      │       │ tial/  │          │        │       │   contrôles d'import · blocage · forçages,
      └───┬───┴───┬────┴────┬─────┴───┬────┴───┬───┘   alertes · simplification et document GPX
          └───────┴────┬────┴─────────┘        │
 D2              ┌─────▼─────┐                 │
                 │   calc/   │  profil effectif, niveau, temps, quantités, équipement,
                 └─────┬─────┘  points d'eau, verdict
              ┌────────┴────────┐
 D3      ┌────▼────┐       ┌────▼────┐
         │ trail/  │       │ peche/  │   graphe, routage, état des sentiers, trajet conseillé ·
         └────┬────┘       └────┬────┘   clarté, marée, scoring des spots
              └───────┬─────────┘
 D4      ┌────────────┴───┐  ┌─────────┐
         │  explanation/  │  │  comp/  │   faits, texte type, contrôle de fidélité · comparateur
         └────────────────┘  └─────────┘
```

> **Garantie d'acyclicité :** un sous-domaine ne dépend que de sous-domaines de niveau strictement inférieur. Quand un moteur a besoin d'un résultat calculé plus haut (par exemple le verdict a besoin de l'état des sentiers, calculé dans `trail/`), ce résultat lui est **passé en entrée** par le service, au lieu d'être importé. `gpx/` ne dépend que de `geo/` : les points d'eau à placer dans le fichier lui sont fournis en entrée.

---

## 3. Inventaire & Arborescence des Fichiers

### 3.1 Schéma d'Arbre de Scène (`server/src/domain/`)

```text
server/src/domain/
├── geo/
│   ├── line-geometry.helper.ts           # [SRV-DOM-001] Longueur 3D, dénivelés, interpolation
│   ├── projection.helper.ts              # [SRV-DOM-002] Projection d'un point, distance point–ligne
│   ├── polygon.helper.ts                 # [SRV-DOM-003] Point dans emprise, intersections, découpe d'une ligne
│   └── index.ts                          # [SRV-DOM-004] Point d'entrée de geo/
├── rules/
│   ├── rule-table.types.ts               # [SRV-DOM-005] Forme d'une table de règles et d'une issue
│   ├── rule-evaluator.engine.ts          # [SRV-DOM-006] Évaluateur commun à trois issues
│   └── index.ts                          # [SRV-DOM-007] Point d'entrée de rules/
├── meteo/
│   ├── zone-segment.types.ts             # [SRV-DOM-008] Zone météo et tronçon de sentier par zone
│   ├── zone-overlap.engine.ts            # [SRV-DOM-009] Chevauchement de zones (emprise et altitude)
│   ├── zone-cutting.engine.ts            # [SRV-DOM-010] Découpage d'une arête par zone, zone d'un point
│   ├── freshness.engine.ts               # [SRV-DOM-011] État de fraîcheur d'une donnée datée
│   ├── rain-history.engine.ts            # [SRV-DOM-012] Cumul des pluies récentes sur une fenêtre
│   ├── passage-weather.engine.ts         # [SRV-DOM-013] Météo d'une zone à l'heure de passage
│   ├── forecast-window.engine.ts         # [SRV-DOM-014] Prévisions 3 jours des zones d'un itinéraire
│   ├── solunar.engine.ts                 # [SRV-DOM-015] Lune, lever et coucher du soleil (calcul local)
│   └── index.ts                          # [SRV-DOM-016] Point d'entrée de meteo/
├── referential/
│   ├── import-check.engine.ts            # [SRV-DOM-017] Contrôles de cohérence d'un import
│   ├── zone-reference.engine.ts          # [SRV-DOM-018] Références à des zones absentes du découpage
│   └── index.ts                          # [SRV-DOM-019] Point d'entrée de referential/
├── auth/
│   ├── account-rules.engine.ts           # [SRV-DOM-020] Âge minimal, robustesse, suppression autorisée
│   ├── lockout.engine.ts                 # [SRV-DOM-021] Décision de blocage après échecs
│   └── index.ts                          # [SRV-DOM-022] Point d'entrée de auth/
├── admin/
│   ├── forcing.engine.ts                 # [SRV-DOM-023] Forçage d'état en vigueur à un instant
│   ├── alert-visibility.engine.ts        # [SRV-DOM-024] Alertes actives d'un sentier ou d'un spot
│   └── index.ts                          # [SRV-DOM-025] Point d'entrée de admin/
├── gpx/
│   ├── validated-track.engine.ts         # [SRV-DOM-026] Règles de validation et d'annulation du tracé
│   ├── track-simplification.engine.ts    # [SRV-DOM-027] Douglas-Peucker par morceaux, projection UTM, écarts
│   ├── gpx-document.engine.ts            # [SRV-DOM-028] Modèle du document GPX 1.1
│   └── index.ts                          # [SRV-DOM-029] Point d'entrée de gpx/
├── calc/
│   ├── calculation-context.types.ts      # [SRV-DOM-030] Contexte complet d'entrée et trace de sortie
│   ├── profile-defaults.engine.ts        # [SRV-DOM-031] Profil effectif et valeurs par défaut
│   ├── user-level.engine.ts              # [SRV-DOM-032] Niveau par paliers de VMA
│   ├── travel-time.engine.ts             # [SRV-DOM-033] Temps et heures de passage par tronçon
│   ├── supplies.engine.ts                # [SRV-DOM-034] Quantités d'eau et de nourriture
│   ├── equipment.engine.ts               # [SRV-DOM-035] Liste d'équipement selon la météo
│   ├── water-points.engine.ts            # [SRV-DOM-036] Points d'eau indicatifs
│   ├── verdict.engine.ts                 # [SRV-DOM-037] Verdict à trois niveaux
│   └── index.ts                          # [SRV-DOM-038] Point d'entrée de calc/
├── trail/
│   ├── trail-graph.types.ts              # [SRV-DOM-039] Nœuds, arêtes et chemins du graphe
│   ├── graph-builder.engine.ts           # [SRV-DOM-040] Construction du graphe des sentiers
│   ├── point-snapping.engine.ts          # [SRV-DOM-041] Rattachement du départ et de l'arrivée
│   ├── constrained-path.engine.ts        # [SRV-DOM-042] Plus court chemin sous contraintes
│   ├── blocking-constraints.engine.ts    # [SRV-DOM-043] Contraintes bloquantes et parcours proche
│   ├── route-suggestion.engine.ts        # [SRV-DOM-044] Suggestion par distance ou par niveau
│   ├── route-adjustment.engine.ts        # [SRV-DOM-045] Remplacement d'un sentier du trajet
│   ├── trail-status.engine.ts            # [SRV-DOM-046] État (fusion des sources) et désactivation d'un sentier
│   ├── route-difficulty.engine.ts        # [SRV-DOM-047] Difficulté du parcours
│   ├── advised-route.engine.ts           # [SRV-DOM-048] Déclenchement, filtrage et classement du trajet conseillé
│   └── index.ts                          # [SRV-DOM-049] Point d'entrée de trail/
├── peche/
│   ├── water-clarity.engine.ts           # [SRV-DOM-050] Clarté de l'eau estimée
│   ├── tide-trend.engine.ts              # [SRV-DOM-051] Tendance de la marée
│   ├── spot-scoring.engine.ts            # [SRV-DOM-052] Score et classement des spots
│   └── index.ts                          # [SRV-DOM-053] Point d'entrée de peche/
├── explanation/
│   ├── explanation-facts.engine.ts       # [SRV-DOM-054] Faits d'explication sans donnée personnelle
│   ├── explanation-templates.constants.ts # [SRV-DOM-055] Gabarits de phrases en français
│   ├── explanation-writer.engine.ts      # [SRV-DOM-056] Rédaction du texte type
│   ├── fidelity-check.engine.ts          # [SRV-DOM-057] Contrôle de fidélité d'un texte
│   └── index.ts                          # [SRV-DOM-058] Point d'entrée de explanation/
└── comp/
    ├── comparator.engine.ts              # [SRV-DOM-059] Score comparatif trail / pêche
    └── index.ts                          # [SRV-DOM-060] Point d'entrée de comp/
```

### 3.2 Tableau Normalisé des Fichiers du Module

<!-- SIGNATURE-INVENTORY-START -->
| fileId | filepath | file description |
| :--- | :--- | :--- |
| SRV-DOM-001 | server/src/domain/geo/line-geometry.helper.ts | Longueur 3D d'une ligne, dénivelés positif et négatif dans chaque sens, interpolation d'un point (altitude comprise) le long du tracé. |
| SRV-DOM-002 | server/src/domain/geo/projection.helper.ts | Projection d'un point sur une ligne, distance d'un point à une ligne, position curviligne. |
| SRV-DOM-003 | server/src/domain/geo/polygon.helper.ts | Appartenance d'un point à une emprise, intersection de deux emprises, découpe d'une ligne par une emprise. |
| SRV-DOM-004 | server/src/domain/geo/index.ts | Point d'entrée public du sous-domaine `geo/`. |
| SRV-DOM-005 | server/src/domain/rules/rule-table.types.ts | Forme d'une table de règles (identifiant, version, référence publique, date de validation client ; lignes : donnée nommée, agrégation, opérateur de comparaison, seuil, résultat ; pour un critère de sentier : zone météo, période, sensibilité, statut de validation à la recette), d'un contexte d'évaluation et d'une issue. |
| SRV-DOM-006 | server/src/domain/rules/rule-evaluator.engine.ts | Évaluateur commun : chaque ligne donne `declenchee`, `non_declenchee` ou `non_evaluable` (donnée manquante ou périmée, heure non estimable). « Donnée manquante » est une valeur générique de `rules/`, renseignée par l'appelant (par exemple pour un tronçon sans zone), et non un type de `meteo/`. |
| SRV-DOM-007 | server/src/domain/rules/index.ts | Point d'entrée public du sous-domaine `rules/`. |
| SRV-DOM-008 | server/src/domain/meteo/zone-segment.types.ts | Types d'une zone météo (emprise, plage d'altitude) et d'un tronçon de sentier rattaché à une zone ou à aucune. |
| SRV-DOM-009 | server/src/domain/meteo/zone-overlap.engine.ts | Détection des zones qui se chevauchent (emprises **et** plages d'altitude, limite au secteur supérieur), avec les zones en cause. |
| SRV-DOM-010 | server/src/domain/meteo/zone-cutting.engine.ts | Découpage d'une arête en tronçons par zone : intersection des emprises puis coupure aux limites d'altitude par interpolation. Zone d'un point (spot, point saisi) : au plus une zone, limite d'altitude incluse dans le secteur supérieur ; sans zone, la météo est indisponible, jamais celle d'une zone voisine (`SPEC-METEO-02` AC-1, AC-4). |
| SRV-DOM-011 | server/src/domain/meteo/freshness.engine.ts | État d'une donnée datée (`courante`, `perimee`, `indisponible`) selon l'instant et l'âge maximal de son type ; aucune extrapolation. |
| SRV-DOM-012 | server/src/domain/meteo/rain-history.engine.ts | Cumul des pluies récentes d'une zone sur la fenêtre paramétrée à partir de l'historique horaire ; heure manquante rendue non évaluable. |
| SRV-DOM-013 | server/src/domain/meteo/passage-weather.engine.ts | Météo de chaque tronçon à son heure de passage, aller et retour séparés, avec date et fraîcheur de la donnée. |
| SRV-DOM-014 | server/src/domain/meteo/forecast-window.engine.ts | Prévisions heure par heure et par jour sur 3 jours pour les zones d'un itinéraire ou d'un spot. |
| SRV-DOM-015 | server/src/domain/meteo/solunar.engine.ts | Phase de la lune, lever et coucher du soleil par calcul astronomique local, sans appel externe. |
| SRV-DOM-016 | server/src/domain/meteo/index.ts | Point d'entrée public du sous-domaine `meteo/`. |
| SRV-DOM-017 | server/src/domain/referential/import-check.engine.ts | Contrôles de cohérence d'un import : altitude sur chaque sommet, position dans l'emprise, jonction sur le tracé, distance du point d'eau, unicité des identifiants et alias, cohérence panel / parcours ; calcul de la longueur et des dénivelés. |
| SRV-DOM-018 | server/src/domain/referential/zone-reference.engine.ts | Liste des spots et critères du panel pilote qui désignent une zone absente du découpage. |
| SRV-DOM-019 | server/src/domain/referential/index.ts | Point d'entrée public du sous-domaine `referential/`. |
| SRV-DOM-020 | server/src/domain/auth/account-rules.engine.ts | Règles de compte : âge minimal de 15 ans, robustesse du mot de passe, refus de supprimer un compte portant le rôle administrateur. |
| SRV-DOM-021 | server/src/domain/auth/lockout.engine.ts | Décision de blocage : refus pendant le blocage sans toucher au compteur, déclenchement au seuil, fin de blocage, remise à zéro. |
| SRV-DOM-022 | server/src/domain/auth/index.ts | Point d'entrée public du sous-domaine `auth/`. |
| SRV-DOM-023 | server/src/domain/admin/forcing.engine.ts | Forçage d'état en vigueur à un instant donné (temporaire avec échéance ou permanent). |
| SRV-DOM-024 | server/src/domain/admin/alert-visibility.engine.ts | Alertes actives d'un sentier ou d'un spot à un instant donné, et présence de l'invitation réglementaire du littoral. |
| SRV-DOM-025 | server/src/domain/admin/index.ts | Point d'entrée public du sous-domaine `admin/`. |
| SRV-DOM-026 | server/src/domain/gpx/validated-track.engine.ts | Règles du tracé validé : confirmation exigée (sentier fermé ou verdict non favorable), empreinte des critères, annulation à toute modification. « Empreinte des critères » = forme canonique triée des critères, comparée par égalité, sans hachage. Relecture à la validation : trajet conseillé devenu désactivé ou à état inconnu, validation refusée et recalcul ; trajet choisi à état inconnu, avertissement avant confirmation. Relecture au téléchargement : sentier devenu fermé ou désactivé depuis la validation, annulation sans fichier (`SPEC-GPX-01` AC-6, `SPEC-GPX-02` AC-8). |
| SRV-DOM-027 | server/src/domain/gpx/track-simplification.engine.ts | Simplification Douglas-Peucker par morceaux, points clés protégés, tolérance relevée jusqu'au plafond de points. Projection WGS 84 vers UTM 40 Sud pour mesurer les écarts ; écart maximal effectif, écart de distance et indicateur de dépassement des tolérances (dont 2 % en distance) (`ADR-010`). |
| SRV-DOM-028 | server/src/domain/gpx/gpx-document.engine.ts | Modèle du document GPX 1.1 : métadonnées, trace aller et retour, points de passage des points d'eau avec avertissement ; ni donnée personnelle ni temps estimé. |
| SRV-DOM-029 | server/src/domain/gpx/index.ts | Point d'entrée public du sous-domaine `gpx/`. |
| SRV-DOM-030 | server/src/domain/calc/calculation-context.types.ts | Contexte complet d'entrée des moteurs (trajet, tronçons, heure de référence, coucher du soleil, profil, données datées, forçages, paramètres, tables) et forme de la trace. |
| SRV-DOM-031 | server/src/domain/calc/profile-defaults.engine.ts | Profil effectif : valeur saisie ou valeur par défaut paramétrée pour chaque champ, avec la liste des défauts appliqués. |
| SRV-DOM-032 | server/src/domain/calc/user-level.engine.ts | Niveau de l'utilisateur déduit de la VMA par les paliers paramétrés. |
| SRV-DOM-033 | server/src/domain/calc/travel-time.engine.ts | Temps de parcours et heure de passage de chaque tronçon, aller et retour, et signalement d'une arrivée après le coucher du soleil ou après minuit. |
| SRV-DOM-034 | server/src/domain/calc/supplies.engine.ts | Quantités d'eau et de nourriture selon la durée, l'effort et la chaleur prévue ; sans prévision de température pour une zone, quantité de base affichée comme un minimum, avec un message nommant la ou les zones sans prévision. |
| SRV-DOM-035 | server/src/domain/calc/equipment.engine.ts | Liste d'équipement : liste de base et articles déclenchés par la grille, un article unique avec tous ses motifs ; prévision d'une zone indisponible : message nommant la zone, aucune condition supposée ; heure de passage non estimable : conditions du tronçon non évaluées, manque signalé. |
| SRV-DOM-036 | server/src/domain/calc/water-points.engine.ts | Points d'eau situés à moins de la distance maximale du tracé, présentés à titre indicatif avec avertissement ; point partagé à une jonction ou emprunté à l'aller et au retour affiché une seule fois ; sans point d'eau connu, message rappelant d'emporter toute sa réserve ; source indisponible ou périmée, aucun point affiché et manque signalé. |
| SRV-DOM-037 | server/src/domain/calc/verdict.engine.ts | Verdict `favorable` / `defavorable` / `a_risque` : valeur la plus grave des critères déclenchés. `a_risque` sous vigilance majeure (jamais favorable), pour un sentier fermé, une règle de sécurité de sentier déclenchée ou un seuil de danger dépassé ; `defavorable` si seul un seuil d'inconfort est dépassé. Critère non évaluable : affiché « non évaluable », verdict au moins `defavorable` avec la mention « verdict incomplet ». Hors panel pilote et sur un itinéraire mixte : mention « indicatif, sentier non calibré » (`SPEC-CALC-06` cas limites 1, 3, 6, 8, 9). |
| SRV-DOM-038 | server/src/domain/calc/index.ts | Point d'entrée public du sous-domaine `calc/`. |
| SRV-DOM-039 | server/src/domain/trail/trail-graph.types.ts | Types du graphe : nœuds (jonctions déclarées, extrémités), arêtes (sentier, géométrie 3D, longueur, dénivelés, cotation), chemins. |
| SRV-DOM-040 | server/src/domain/trail/graph-builder.engine.ts | Construction du graphe à partir des sentiers et des jonctions déclarées ; deux sentiers qui se croisent sans jonction ne communiquent pas. |
| SRV-DOM-041 | server/src/domain/trail/point-snapping.engine.ts | Rattachement d'un départ ou d'une arrivée à l'arête la plus proche ; au-delà de la distance maximale, contrainte « point hors référentiel ». |
| SRV-DOM-042 | server/src/domain/trail/constrained-path.engine.ts | Plus court chemin respectant la difficulté maximale et le dénivelé accepté (étiquettes non dominées), égalités départagées par identifiant. |
| SRV-DOM-043 | server/src/domain/trail/blocking-constraints.engine.ts | Identification de chaque contrainte bloquante (levée une à une), dénivelé minimal nécessaire et parcours proche réalisable. |
| SRV-DOM-044 | server/src/domain/trail/route-suggestion.engine.ts | Énumération plafonnée des chemins simples par plage de distance ou par niveau, choix du candidat le plus proche du milieu de la plage. |
| SRV-DOM-045 | server/src/domain/trail/route-adjustment.engine.ts | Remplacement d'un sentier du trajet choisi, accepté seulement si le résultat reste une suite d'arêtes reliées ; avertissement non bloquant quand le résultat dépasse le dénivelé accepté ou la difficulté maximale saisis (`SPEC-TRAIL-02` AC-6). |
| SRV-DOM-046 | server/src/domain/trail/trail-status.engine.ts | État d'un sentier à son heure de passage : forçage, fermeture, critères de sécurité ; désactivation, état inconnu. État reçu = fusion des informations d'état : pour une même source, la plus récente ; entre sources distinctes, « fermé » l'emporte ; le forçage reste toujours prioritaire (`SPEC-REF-06` AC-7, `CASE-REF-37`). Zone disparue du découpage : critère « non évaluable », sentier **non** désactivé (`SPEC-REF-05` cas limite 6). |
| SRV-DOM-047 | server/src/domain/trail/route-difficulty.engine.ts | Difficulté d'un parcours à partir des cotations officielles des sentiers empruntés ; sentier sans cotation : difficulté calculée sur les sentiers cotés avec le manque signalé, « non renseignée » si aucun n'est coté. |
| SRV-DOM-048 | server/src/domain/trail/advised-route.engine.ts | Trajet conseillé : déclenchement et issues (sentier désactivé du panel : calcul ; sentier désactivé hors panel : « trajet conseillé non disponible pour ce parcours » ; aucun sentier désactivé ou état inconnu : rien ; aucun candidat : « aucun trajet conseillé disponible »), filtrage des 3 parcours pilotes selon les critères, l'état des sentiers et le verdict, puis classement et départage (`SPEC-TRAIL-07` AC-4 à AC-6). |
| SRV-DOM-049 | server/src/domain/trail/index.ts | Point d'entrée public du sous-domaine `trail/`. |
| SRV-DOM-050 | server/src/domain/peche/water-clarity.engine.ts | Clarté de l'eau estimée à partir du cumul des pluies récentes ; « indisponible » sans cumul ou si le spot n'a pas de secteur de pluie valide, sans valeur de remplacement. |
| SRV-DOM-051 | server/src/domain/peche/tide-trend.engine.ts | Tendance de la marée (montante, descendante, étale) déduite des hauteurs modélisées, présentée comme une estimation. |
| SRV-DOM-052 | server/src/domain/peche/spot-scoring.engine.ts | Score de chaque spot sur le créneau (vent, houle, marée, solunaire, pluie, clarté, distance), retrait signalé d'un critère sans source, justification. Critère dont la source est indisponible ou périmée : écarté provisoirement et signalé, sans bloquer le classement (distinct du retrait « sans source »). Statut favorable ou non favorable de chaque spot ; sous vigilance majeure, spot maintenu au classement avec alerte prioritaire et statut non favorable ; source des vigilances indisponible : signalée, jamais présentée comme « sans vigilance ». Tous les critères sans source : aucune recommandation qualifiée ; tous les spots défavorables : classement informatif nommant les critères défavorables (`SPEC-PECHE-02` AC-7, AC-8, AC-10, cas limites 4 à 7). |
| SRV-DOM-053 | server/src/domain/peche/index.ts | Point d'entrée public du sous-domaine `peche/`. |
| SRV-DOM-054 | server/src/domain/explanation/explanation-facts.engine.ts | Construction des faits d'explication à partir des traces, dont l'écart avec la plage demandée ; le type exclut toute donnée du profil et tout identifiant de compte. |
| SRV-DOM-055 | server/src/domain/explanation/explanation-templates.constants.ts | Gabarits de phrases en français, une phrase type par cas limite 3 à 10 de `SPEC-CALC-07` (les cas limites 1 et 2, textes d'IA rejetés, relèvent du contrôle de fidélité). |
| SRV-DOM-056 | server/src/domain/explanation/explanation-writer.engine.ts | Rédaction du texte type à partir des faits, dans l'ordre fixe d'`ADR-009` (vigilance, verdict, critères par heure, données manquantes, sentiers évités, secteur, écart avec la plage demandée, mention indicative). |
| SRV-DOM-057 | server/src/domain/explanation/fidelity-check.engine.ts | Contrôle de fidélité d'un texte : verdict, critères, zones, heures et nombres présents dans les faits, longueur bornée. |
| SRV-DOM-058 | server/src/domain/explanation/index.ts | Point d'entrée public du sous-domaine `explanation/`. |
| SRV-DOM-059 | server/src/domain/comp/comparator.engine.ts | Score comparatif trail / pêche du jour même : double défavorable prioritaire, seuil d'équivalence, puis ordre des sports favoris. Un verdict trail `a_risque` compte comme au moins défavorable ; trail défavorable quand tous les sentiers proches sont défavorables ou à risque. Activité « non évaluable » (sources indisponibles) : aucun faux double défavorable, calcul partiel sur les critères disponibles. Indisponibilité partielle : une activité défavorable uniquement par des critères non évaluables (« verdict incomplet », ex. vigilance seule indisponible) ne déclenche pas le double défavorable ; un critère défavorable ou à risque établi sur des données disponibles compte toujours (`SPEC-COMP-02` cas limite 8, AC-7). Ensemble vide (aucun sentier proche ou aucun spot) : message d'absence de données comparables, sans comparaison unilatérale. Classement des sports favoris absent : pas de départage. Sous vigilance majeure : alerte prioritaire, libellé prudent, aucune sortie jugée favorable. |
| SRV-DOM-060 | server/src/domain/comp/index.ts | Point d'entrée public du sous-domaine `comp/`. |
<!-- SIGNATURE-INVENTORY-END -->

---

## 4. Spécifications Extérieures des Contrats & Rôles

- **Contexte construit par les services :** le module ne va rien chercher. `services/` lit l'heure (`Horloge`), les paramètres, les tables de règles, le cache météo, les forçages et le profil, puis passe un contexte complet (`calculation-context.types.ts`).
- **Tables de règles hors du code :** les grilles (verdict, équipement, barème de pêche, comparateur, coefficients de temps et de quantités) sont des fichiers JSON versionnés hors de `src/` (`server/data/regles/`), validés au démarrage par `config/` (`ADR-008` point 8). Le domaine ne connaît que leur forme (`rule-table.types.ts`).
- **Découpage par zone en TypeScript :** `zone-cutting.engine.ts` suit `ADR-007` point 12 (découpage précalculé au démarrage, en mémoire). `ADR-002` confie lui aussi ce découpage à `domain/` (« Répartition nette `domain/` vs PostGIS ») : PostGIS, dans `libs/`, ne garde que la persistance 3D, les contrôles d'import et le rattachement des spots. Point A-02 de la revue de cohérence tranché.
- **Créneau horaire :** `passage-weather.engine.ts` couvre le sous-découpage par créneau horaire de `SPEC-METEO-04` AC-5, aller et retour séparément, que portent `ADR-008` (moteurs de calcul) et `ADR-007` point 13. Point A-10 de la revue de cohérence tranché.
- **Vigilance indisponible :** sans vigilance fraîche, le critère « vigilance » est non évaluable, donc le verdict est au mieux « défavorable » (`SPEC-CALC-06` cas limite 9 et AC-7 pour la valeur du verdict ; `SPEC-METEO-06` cas limite 5 pour le message). Une panne de l'API Météo-France empêche donc tout verdict favorable, y compris pendant la démonstration (revue de cohérence, point A-09).
- **IA hors du domaine :** `explanation/` rédige et contrôle ; l'appel à l'IA locale et le délai d'attente relèvent de `services/` (`ADR-009` point 8).
- **XML hors du domaine :** `gpx-document.engine.ts` produit un modèle d'objet ; l'écriture XML (`xmlbuilder2`) et la validation XSD (`xmllint-wasm`) relèvent de `libs/` (`ADR-010`).

---

## 5. Matrice des Dépendances & Flux d'Imports

| Couche source | Ce qu'elle PEUT importer | Ce qu'elle NE PEUT PAS importer | Qui PEUT l'importer | Sanctions & Contrôles Vitest |
| :--- | :--- | :--- | :--- | :--- |
| **`domain/` (global)** | `shared/`, `server/src/types/`, `server/src/utils/` | `libs/`, `config/`, `services/`, N4 à N6, tout module Node.js, `fetch`, `process.env`, `Date.now()`, `new Date()` sans argument, `Math.random()`, client d'IA | `services/`, racine N6 | `CASE-ARCH-04`, `CASE-ARCH-06`, `CASE-ARCH-07`, `CASE-ARCH-08` |
| **`geo/`, `rules/` (D0)** | Racine du domaine (aucun sous-domaine) | Tout autre sous-domaine | Tous les sous-domaines D1 à D4 | `ADR-012` point 6 |
| **`meteo/`, `referential/`, `auth/`, `admin/`, `gpx/` (D1)** | `geo/`, `rules/` (par `index.ts`) | Sous-domaines de même niveau ou supérieurs | D2 à D4, `services/` | `ADR-012` point 6 |
| **`calc/` (D2)** | D0, D1 (par `index.ts`) | `trail/`, `peche/`, `explanation/`, `comp/` | D3, D4, `services/` | `ADR-012` point 6 |
| **`trail/`, `peche/` (D3)** | D0 à D2 (par `index.ts`) | `explanation/`, `comp/`, l'autre sous-domaine D3 | D4, `services/` | `ADR-012` point 6 |
| **`explanation/`, `comp/` (D4)** | D0 à D3 (par `index.ts`) | L'autre sous-domaine D4 | `services/` | `ADR-012` point 6 |

---

## 6. Attestation de Validation & Conformité

### 6.1 Matrice de Traçabilité

| ID Fichier | Specs couvertes | ADRs liés | CASEs associés |
| :--- | :--- | :--- | :--- |
| `SRV-DOM-001..004` | `SPEC-REF-01`, `SPEC-REF-04`, `SPEC-METEO-02` | `ADR-007` | `CASE-REF-01..05` |
| `SRV-DOM-005..007` | `SPEC-CALC-06`, `SPEC-CALC-08`, `SPEC-REF-05` | `ADR-008` | `CASE-CALC-21..27`, `CASE-REF-25..30` |
| `SRV-DOM-008..010` | `SPEC-METEO-02`, `SPEC-METEO-04` | `ADR-002`, `ADR-003`, `ADR-007`, `ADR-008` | `CASE-METEO-07..10`, `CASE-METEO-33` |
| `SRV-DOM-011` | `SPEC-METEO-06`, `SPEC-REF-06`, `R-07` | `ADR-005` | `CASE-METEO-25..31`, `CASE-REF-31`, `CASE-REF-35` |
| `SRV-DOM-012` | `SPEC-METEO-05`, `R-10` | `ADR-005` | `CASE-METEO-19..24` |
| `SRV-DOM-013` | `SPEC-METEO-04`, `R-03` | `ADR-007` | `CASE-METEO-16..18`, `CASE-METEO-32`, `CASE-METEO-34` |
| `SRV-DOM-014` | `SPEC-METEO-03`, `R-18` | `ADR-005` | `CASE-METEO-11..15` |
| `SRV-DOM-015` | `SPEC-METEO-01`, `SPEC-PECHE-02` | `ADR-005` | `CASE-METEO-01..06` |
| `SRV-DOM-016` | `SPEC-ARCH-02` | `ADR-012` | `CASE-ARCH-06` |
| `SRV-DOM-017..019` | `SPEC-REF-01..06` | `ADR-007` | `CASE-REF-14..24` |
| `SRV-DOM-020..022` | `SPEC-AUTH-01`, `SPEC-AUTH-04`, `SPEC-AUTH-10` | `ADR-004` | `CASE-AUTH-01..08`, `CASE-AUTH-20..26` |
| `SRV-DOM-023..025` | `SPEC-ADMIN-02`, `SPEC-ADMIN-04`, `SPEC-REF-06`, `R-08`, `R-11` | `ADR-008` | `CASE-ADMIN-02`, `CASE-ADMIN-04`, `CASE-REF-36` |
| `SRV-DOM-026` | `SPEC-GPX-01`, `SPEC-GPX-02` | `ADR-010` | `CASE-GPX-01..06`, `CASE-GPX-14` |
| `SRV-DOM-027` | `SPEC-GPX-03` | `ADR-010` | `CASE-GPX-16..19` |
| `SRV-DOM-028` | `SPEC-GPX-02`, `R-09` | `ADR-010` | `CASE-GPX-07..13`, `CASE-GPX-15`, `CASE-GPX-21` |
| `SRV-DOM-029` | `SPEC-ARCH-02` | `ADR-012` | `CASE-ARCH-06` |
| `SRV-DOM-030..031` | `SPEC-CALC-08`, `SPEC-AUTH-06`, `R-17` | `ADR-008` | `CASE-AUTH-33..36`, `CASE-CALC-33..36` |
| `SRV-DOM-032` | `SPEC-CALC-02`, `R-20` | `ADR-008` | `CASE-CALC-06..08` |
| `SRV-DOM-033` | `SPEC-CALC-01` | `ADR-008` | `CASE-CALC-01..05` |
| `SRV-DOM-034` | `SPEC-CALC-03` | `ADR-008` | `CASE-CALC-09..13`, `CASE-CALC-37` |
| `SRV-DOM-035` | `SPEC-CALC-04` | `ADR-008` | `CASE-CALC-14..17` |
| `SRV-DOM-036` | `SPEC-CALC-05`, `R-09` | `ADR-008` | `CASE-CALC-18..20`, `CASE-CALC-38` |
| `SRV-DOM-037` | `SPEC-CALC-06`, `R-19` | `ADR-008` | `CASE-CALC-21..27`, `CASE-CALC-39` |
| `SRV-DOM-038` | `SPEC-ARCH-02` | `ADR-012` | `CASE-ARCH-06` |
| `SRV-DOM-039..042` | `SPEC-TRAIL-02`, `R-01`, `R-02` | `ADR-007` | `CASE-TRAIL-06..10`, `CASE-TRAIL-57` |
| `SRV-DOM-043` | `SPEC-TRAIL-03`, `R-04` | `ADR-007` | `CASE-TRAIL-11..13`, `CASE-TRAIL-38..40`, `CASE-TRAIL-50` |
| `SRV-DOM-044` | `SPEC-TRAIL-04`, `REQ-010` | `ADR-007` | `CASE-TRAIL-14..17`, `CASE-TRAIL-33`, `CASE-TRAIL-41`, `CASE-TRAIL-42`, `CASE-TRAIL-51`, `CASE-TRAIL-52` |
| `SRV-DOM-045` | `SPEC-TRAIL-02` | `ADR-007` | `CASE-TRAIL-06..10`, `CASE-TRAIL-56` |
| `SRV-DOM-046` | `SPEC-TRAIL-05`, `SPEC-REF-05`, `SPEC-REF-06`, `R-08` | `ADR-008` | `CASE-TRAIL-18..22`, `CASE-TRAIL-34`, `CASE-TRAIL-35`, `CASE-TRAIL-45`, `CASE-TRAIL-53`, `CASE-TRAIL-55`, `CASE-REF-29`, `CASE-REF-34`, `CASE-REF-37` |
| `SRV-DOM-047` | `SPEC-TRAIL-06`, `REQ-006` | `ADR-007` | `CASE-TRAIL-23..25` |
| `SRV-DOM-048` | `SPEC-TRAIL-07`, `R-06`, `R-19` | `ADR-007`, `ADR-008` | `CASE-TRAIL-26..32`, `CASE-TRAIL-36`, `CASE-TRAIL-37`, `CASE-TRAIL-43`, `CASE-TRAIL-44`, `CASE-TRAIL-54`, `CASE-TRAIL-58..60` |
| `SRV-DOM-049` | `SPEC-ARCH-02` | `ADR-012` | `CASE-ARCH-06` |
| `SRV-DOM-050..053` | `SPEC-PECHE-02`, `REQ-024`, `R-10` | `ADR-005`, `ADR-008` | `CASE-PECHE-02` |
| `SRV-DOM-054..058` | `SPEC-CALC-07`, `REQ-009` | `ADR-009` | `CASE-CALC-28..32` |
| `SRV-DOM-059..060` | `SPEC-COMP-01..03`, `R-12`, `R-19`, `R-07` | `ADR-008` | `CASE-COMP-01..03` |

### 6.2 Sceau Formel d'Attestation

Ce document fixe l'inventaire cible du cœur métier du backend : 60 fichiers (`SRV-DOM-001..060`) répartis en 12 sous-domaines (2 supports D0 : `geo/`, `rules/` ; 10 métier) ordonnés de D0 à D4. Le code n'existe pas encore. La pureté (`CASE-ARCH-06`, `CASE-ARCH-07`), la reproductibilité (`CASE-ARCH-08`, jeux de référence `CASE-CALC-33..36`) et l'ordre entre sous-domaines (règles ESLint d'`ADR-012` point 6) seront vérifiés dès la création des fichiers.

*Document proposé pour les moteurs métier du backend (`server/src/domain/`), en attente de validation collégiale.*
