# ECR-PECHE-02 — Spots recommandés (ex-« Liste des spots avec filtres »)

**Statut Figma :** ✅ wireframe · ⬜ maquette à produire (priorité 2)
**Conformité :** ⚠ adapté — liste **classée par la recommandation**, sans filtre de technique
**Exigences :** REQ-024, REQ-025, REQ-026, REQ-027, REQ-104 ; R-07, R-10, R-11
**Specs :** `SPEC-PECHE-01`, `SPEC-PECHE-02`, `SPEC-ADMIN-04`, `SPEC-METEO-06`
**ADR :** `ADR-005` (sources, « sans source »), `ADR-008` (scoring pêche déterministe)
**Version :** v1 (26/11/2026)

## Objectif

Montrer, pour le créneau et le point de départ saisis, les spots aux **meilleures conditions**, avec les critères qui l'expliquent, la distance, les alertes en cours et la date de chaque donnée.

## Pourquoi l'écran demandé a été adapté

| Élément demandé | Décision | Source |
|---|---|---|
| Filtres | Les seules entrées sont le créneau et le point de départ (`ECR-PECHE-01`). **Pas de filtre de technique**. La distance n'exclut aucun spot : elle entre dans la recommandation. | REQ-024, REQ-025, `SPEC-PECHE-01` |
| Liste | Conservée, **classée** par la recommandation | `SPEC-PECHE-02` |

## Accès et navigation

- Entrée : `ECR-PECHE-01`.
- Sorties : tap sur un spot → `ECR-PECHE-03` ; « Carte » → `ECR-PECHE-04` ; « Modifier » → `ECR-PECHE-01`.

## Wireframe (mobile 360 px)

```text
┌────────────────────────────────────┐
│ ←  Spots pour 1 h · dép. Saint-Paul│
│                     [Carte] [Modifier]│
├────────────────────────────────────┤
│ ⚠ Critère retiré : houle (aucune   │
│   source gratuite)                 │ ← si un critère est sans source
├────────────────────────────────────┤
│ 1 ┌──────────────────────────────┐ │
│   │ Spot A           12 km · 18 min│
│   │ Meilleures conditions         │ │
│   │ ✓ Vent faible 8 km/h          │ │
│   │ ✓ Marée montante 10:40        │ │
│   │ ✓ Clarté estimée : bonne      │ │
│   │   (estimation, pluies récentes)│ │
│   │ ⚠ Réserve naturelle marine :  │ │
│   │   vérifiez la réglementation  │ │
│   │   locale sur place            │ │
│   │ ⚠ Risque requin : vérifiez la │ │
│   │   réglementation locale       │ │
│   │ Données du 26/11 06:00        │ │
│   └──────────────────────────────┘ │
│ 2 ┌──────────────────────────────┐ │
│   │ Spot B            4 km · 8 min│ │
│   │ ✓ Solunaire : période majeure │ │
│   │ ✗ Pluie prévue 11h            │ │
│   │ Clarté : indisponible         │ │
│   │ ⚠ Risque requin : vérifiez la │ │
│   │   réglementation locale       │ │
│   └──────────────────────────────┘ │
│ …                                  │
└────────────────────────────────────┘
```

## Contenu par spot

| Élément | Règle | Source |
|---|---|---|
| Rang | Ordre de la recommandation | `SPEC-PECHE-02` |
| Distance | Depuis le point de départ ; entre dans la recommandation sans exclure | `SPEC-PECHE-01` AC-3 |
| Critères | Vent, houle, marée, solunaire, pluie, clarté estimée — ceux qui expliquent le rang | AC-1 |
| Clarté | Toujours « estimation » ; « indisponible » sans valeur si la pluie manque | `SPEC-PECHE-02` AC-4, AC-5 |
| Critère sans source | Retiré **et signalé** | AC-3 |
| Alertes | Alertes en cours rattachées ; Réserve marine / requin → invitation à vérifier la réglementation locale | `SPEC-PECHE-01` AC-4, REQ-027 |
| Dates | Date de mise à jour de chaque donnée externe | AC-5, REQ-104 |

## États

- Source marine ou météo indisponible : message nommant **le spot** (données marines) ou **la zone** (météo), sans valeur inventée ; les autres spots restent affichés (`SPEC-METEO-06`).
- Aucun spot dans le référentiel : état vide (`ECR-TRANS-05`).
- Sans connexion : `ECR-TRANS-05`.

## Règles à respecter

- Une alerte ne retire pas un spot de la liste ; elle s'affiche dessus.
- Pas de segmentation par technique (`SPEC-PECHE-02` AC-2).
- Pas d'historique des pluies affiché (`SPEC-METEO-05` AC-4).

## Notes de maquette

- Les alertes réglementaires dans un style distinct des critères, toujours visibles sans dépliage.
- Critère favorable / défavorable : pictogramme + texte, pas couleur seule.

## Recette

`CASE-PECHE-01`, `CASE-PECHE-02`, `CASE-ADMIN-04`.

## Écarts et points ouverts

- Pondération et seuils de « meilleures conditions » : non définis (`SPEC-PECHE-02`).
- Nombre de spots affichés : non défini (proposition : tous les spots du référentiel, classés).
- Temps de trajet affiché : la spec parle de distance ; un temps de trajet serait une estimation à définir.
