# ECR-PECHE-03 — Détail d'un spot : conditions, prévisions 3 jours, alertes

**Statut Figma :** ✅ wireframe · ✅ maquette
**Conformité :** ⚠ à vérifier — la réserve marine et le risque requin sont des **alertes**, pas des indicateurs calculés
**Exigences :** REQ-024, REQ-026, REQ-027, REQ-031, REQ-103, REQ-104 ; R-07, R-10, R-11, R-18
**Specs :** `SPEC-PECHE-02`, `SPEC-PECHE-03`, `SPEC-ADMIN-04`, `SPEC-METEO-03`, `SPEC-METEO-06`
**ADR :** `ADR-005`, `ADR-006` (carte : position du spot uniquement)
**Version :** v1 (26/11/2026)

## Objectif

Page d'un spot : conditions du créneau (si l'utilisateur vient de la recommandation), prévisions sur 3 jours, alertes en cours, position.

## Accès et navigation

- Entrées : `ECR-PECHE-02`, `ECR-PECHE-04`.
- Sortie : retour à la liste.

## Wireframe (mobile 360 px)

```text
┌────────────────────────────────────┐
│ ←  Spot A                          │
├────────────────────────────────────┤
│ ALERTES EN COURS                   │
│ ┌────────────────────────────────┐ │
│ │ ⚠ Réserve naturelle marine     │ │
│ │ Vérifiez la réglementation     │ │
│ │ locale sur place.              │ │
│ │ Sans limite (jusqu'au retrait) │ │
│ └────────────────────────────────┘ │
│ ┌────────────────────────────────┐ │
│ │ ⚠ Risque requin                │ │
│ │ Vérifiez la réglementation     │ │
│ │ locale sur place.              │ │
│ └────────────────────────────────┘ │
├────────────────────────────────────┤
│ [ mini-carte : position du spot ]  │
│ 12 km de Saint-Paul                │
├────────────────────────────────────┤
│ CONDITIONS POUR VOTRE CRÉNEAU      │
│ 10:15–11:15                        │
│ Vent      8 km/h NE    ✓  06:00    │
│ Houle     —  sans source gratuite  │
│ Marée     montante 10:40 ✓  05:00  │
│ Solunaire période majeure ✓ calculé│
│ Pluie     0 mm         ✓  06:00    │
│ Clarté    bonne (estimation,       │
│           pluies récentes)         │
├────────────────────────────────────┤
│ PRÉVISIONS                         │
│ [Auj.] [Demain] [Après-demain]     │
│ [Heure par heure | Par jour]       │
│ 11h ☀ 27° vent 10  …               │
│ 12h ⛅ 28° vent 12  …              │
│ Prévision du 26/11 05:00 · zone …  │
└────────────────────────────────────┘
```

## Contenu

| Bloc | Règle | Source |
|---|---|---|
| Alertes | En tête ; toutes les alertes en cours rattachées ; Réserve marine et requin invitent à vérifier la réglementation locale ; aucune alerte → bloc absent | `SPEC-PECHE-03` AC-3, `SPEC-ADMIN-04` |
| Position | Point du spot sur la carte ; **aucun périmètre réglementé** dessiné | CDC §6, `ADR-006` |
| Conditions du créneau | Critères de REQ-024 avec date ; critère sans source signalé ; clarté estimée ou indisponible | `SPEC-PECHE-02` |
| Prévisions | Jour même → surlendemain, heure par heure et par jour ; heures passées non affichées ; heure non couverte « indisponible » | `SPEC-PECHE-03` AC-1, `SPEC-METEO-03` |
| Dates | Sur chaque donnée externe | REQ-104 |

## États

- Spot consulté hors recommandation : bloc « Conditions pour votre créneau » remplacé par les prévisions seules.
- Données marines indisponibles : message nommant **le spot** ; prévisions météo indisponibles : message nommant **la zone** (`SPEC-METEO-06`).
- Sans connexion : `ECR-TRANS-05`.

## Règles à respecter (contrôle de la maquette existante)

- **Pas de jauge ni de score « risque requin »** : aucune règle de calcul n'existe ; c'est une alerte R-11 « sans traitement particulier ».
- **Pas de carte des limites de la réserve marine** (CDC §6, CR-001/Q32).
- **Pas d'historique météo** (`SPEC-PECHE-03` AC-2).
- Les jours suivants sont consultables mais ne deviennent pas une recommandation (R-18).

## Recette

`CASE-PECHE-02`, `CASE-PECHE-03`, `CASE-ADMIN-04`, `CASE-METEO-11` à `CASE-METEO-15`.

## Écarts et points ouverts

- Contenu d'une alerte (titre, texte, gravité) : non défini (`SPEC-ADMIN-03`) ; la maquette suppose titre + texte + échéance.
