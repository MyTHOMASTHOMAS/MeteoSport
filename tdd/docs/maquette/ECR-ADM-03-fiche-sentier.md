# ECR-ADM-03 — Fiche sentier (administration) : état, origine, historique des forçages

**Statut Figma :** ✅ wireframe · ✅ maquette
**Conformité :** ✅ conforme (lecture + actions de `ECR-ADM-02`)
**Exigences :** REQ-021, REQ-022, REQ-104 ; R-08, R-11
**Specs :** `SPEC-ADMIN-02`, `SPEC-ADMIN-03`
**ADR :** `ADR-002` (historique des forçages)
**Version :** v1 (26/11/2026)

## Objectif

Pour un sentier : voir son état effectif et **d'où il vient** (source automatique, forçage, saisie manuelle), l'**historique** des forçages (auteur, date, motif, durée, retrait) et les alertes qui lui sont rattachées.

## Accès et navigation

- Entrée : tap sur un sentier dans `ECR-ADM-02`.
- Actions : « Forcer l'état », « Retirer le forçage » (panneaux de `ECR-ADM-02`) ; « Nouvelle alerte sur ce sentier » → `ECR-ADM-04` pré-rempli.

## Wireframe (mobile 360 px)

```text
┌────────────────────────────────────┐
│ ←  Sentier S3                      │
│ Panel pilote : non · cotation : …  │
├────────────────────────────────────┤
│ ÉTAT EFFECTIF                      │
│ ✖ fermé — FORCÉ                    │
│ jusqu'au 28/11 18:00               │
│ [Retirer le forçage] [Modifier]    │
│ État reçu de la source :           │
│ ouvert · ONF · 26/11 06:00         │
├────────────────────────────────────┤
│ ALERTES EN COURS                   │
│ ⚠ Éboulement signalé — jusqu'au 28/11│
│ [+ Nouvelle alerte]                │
├────────────────────────────────────┤
│ HISTORIQUE DES FORÇAGES            │
│ 26/11 08:14 · Administrateur       │
│  fermé jusqu'au 28/11              │
│  « Éboulement signalé km 4 »       │
│ 12/11 07:02 · Administrateur       │
│  fermé, sans limite                │
│  « Radier endommagé »              │
│  retiré le 15/11 09:30             │
└────────────────────────────────────┘
```

## Contenu

| Bloc | Règle | Source |
|---|---|---|
| Origine de l'état | Automatique (source + date) / forçage (échéance) / saisie manuelle (date) | R-08, CDC §1, REQ-104 |
| Historique | Chaque forçage : auteur affiché comme « Administrateur », sans adresse électronique, date, motif, durée, retrait éventuel ; lecture seule | R-08, `SPEC-ADMIN-02` AC-3 |
| Alertes | Alertes en cours rattachées ; lien vers leur édition | R-11 |

## Règles à respecter

- **Aucune donnée du référentiel modifiable** ici (tracé, cotation, points d'eau, critères de sécurité) : chargés par import par l'équipe (`SPEC-REF-04`, REQ-023 phrase 2).
- Les règles de sécurité du panel pilote ne sont ni affichées en édition ni modifiables ; l'état « désactivé par une règle » est calculé à l'heure de passage d'un utilisateur et n'a pas de sens dans cette fiche.

## Recette

`CASE-ADMIN-02`.

## Écarts et points ouverts

- Auteur affiché après la suppression de son compte : non défini (`ADR-002`).
- Conservation de l'historique des forçages (durée) : non définie ; dépend de ZO-26 si l'auteur est considéré comme donnée personnelle.
