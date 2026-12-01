# ECR-ADM-02 — État des sentiers : liste, forcer, corriger, saisir

**Statut Figma :** ✅ wireframe · ✅ maquette
**Conformité :** ✅ conforme — vérifier le wireframe existant sur les règles ci-dessous
**Exigences :** REQ-021, REQ-004, REQ-104, REQ-106 ; R-02, R-07, R-08 ; CDC §1 (saisie manuelle sans source)
**Specs :** `SPEC-ADMIN-02`, `SPEC-TRAIL-05` (effet d'un forçage côté utilisateur)
**ADR :** `ADR-002` (forçages journalisés), `ADR-004` (routes `/api/admin`)
**Version :** v1 (26/11/2026)

## Objectif

Voir l'état de chaque sentier du référentiel et le **forcer ou corriger** pour une durée fixée ou sans limite, avec un **motif** ; **saisir l'état à la main** pour un sentier sans source automatique ; **retirer** un forçage.

## Accès et navigation

- Onglet « État des sentiers » de l'espace d'administration (`ECR-ADM-01`).
- Tap sur un sentier → `ECR-ADM-03` (fiche et historique).

## Wireframe (mobile 360 px)

```text
LISTE
┌────────────────────────────────────┐
│ ←  État des sentiers               │
├────────────────────────────────────┤
│ [🔍 Rechercher un sentier       ]  │
│ [Tous ▾] [Forcés] [Source indispo.]│
├────────────────────────────────────┤
│ Sentier S1 · panel pilote          │
│ ● ouvert · source ONF 26/11 06:00  │
├────────────────────────────────────┤
│ Sentier S3                         │
│ ✖ fermé · FORCÉ jusqu'au 28/11     │
│ par Administrateur                 │
│ « Éboulement signalé km 4 »        │
├────────────────────────────────────┤
│ Sentier S6 · panel pilote          │
│ ? source indisponible depuis 25/11 │
├────────────────────────────────────┤
│ Sentier S9                         │
│ aucune source automatique          │
│ saisie manuelle : ouvert 20/11     │
└────────────────────────────────────┘

FORCER L'ÉTAT (panneau)
┌────────────────────────────────────┐
│ Forcer l'état — Sentier S3         │
├────────────────────────────────────┤
│ État reçu : ouvert (ONF 26/11 06h) │
│ Nouvel état                        │
│ ( ) Ouvert   ( ) Fermé             │
│ Durée                              │
│ ( ) Jusqu'au [ 28/11 ] [ 18:00 ]   │
│ ( ) Sans limite (jusqu'au retrait) │
│ Motif *                            │
│ [ Éboulement signalé km 4      ]   │
│ ⓘ Un forçage « ouvert » ne lève    │
│   pas une désactivation par une    │
│   règle de sécurité.               │
│ [Annuler]          [Enregistrer]   │
└────────────────────────────────────┘
```

## Règles

| Règle | Comportement | Source |
|---|---|---|
| Accès | Rôle administrateur seulement | `SPEC-ADMIN-02` AC-1 |
| Remplacement | L'état forcé remplace l'état **reçu de la source** pendant la durée ou jusqu'au retrait | AC-2, R-08 |
| Journal | Auteur, date et motif enregistrés pour chaque forçage ; l'auteur est affiché comme « Administrateur », sans adresse électronique (décision du 01/12/2026, à valider par l'équipe) | AC-3, R-08 |
| Sans source | Saisie manuelle de l'état | AC-4, CDC §1 |
| Fin | À l'échéance ou au retrait, l'état reçu de la source s'applique de nouveau | AC-2 |
| Règles de sécurité | Continuent de s'appliquer à un sentier forcé « ouvert » : l'info-bulle doit le dire | `SPEC-TRAIL-05` (règle, cas limite 7, AC-7) |
| Périmètre | Seuls les sentiers du référentiel interne ; pas de création ni de modification de sentier | `SPEC-ADMIN-02` cas 4, REQ-023 |

## États

- Liste vide (référentiel non chargé) : « Aucun sentier dans le référentiel ».
- Erreur d'enregistrement : message, panneau conservé.
- Sans connexion : `ECR-TRANS-05`.

## Règles à respecter (contrôle du wireframe existant)

- **Motif obligatoire** (R-08) ; durée obligatoire : date de fin **ou** « sans limite ».
- **Pas** de champ « critères de sécurité », « seuil de pluie », « radier » : hors de l'espace d'administration (`SPEC-ADMIN-01` AC-4).
- Afficher la **date** de l'état reçu et la **source** (automatique, forçage, saisie manuelle).

## Notes de maquette

- Filtres rapides : forcés, source indisponible (pour repérer les sentiers à corriger).
- Sur grand écran : tableau (sentier, panel, état effectif, origine, date, échéance, actions).

## Recette

`CASE-ADMIN-02`, `CASE-TRAIL-19`, `CASE-TRAIL-35`.

## Écarts et points ouverts

- Liste des valeurs d'état forçables : non définie (`SPEC-ADMIN-02`) ; la maquette propose « ouvert / fermé », seules valeurs reçues d'une source (« désactivé » résulte d'une règle, il ne se force pas).
- Statut et péremption d'une saisie manuelle : non tranchés (`SPEC-TRAIL-05`, « Ce qui n'est pas défini »).
