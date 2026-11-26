# ECR-ADM-04 — Alertes : liste, création, modification, retrait, rattachement

**Statut Figma :** 🟡 wireframe (« Alertes littorales ») → maquette à produire (priorité 4)
**Conformité :** ⚠ adapté — écran de **toutes** les alertes (sentiers **et** spots), pas seulement littorales
**Exigences :** REQ-022, REQ-026, REQ-027, REQ-106 ; R-11 ; contrainte 10
**Specs :** `SPEC-ADMIN-03`, `SPEC-ADMIN-04`
**ADR :** `ADR-002` (alertes et rattachements), `ADR-004`
**Version :** v1 (26/11/2026)

## Objectif

Créer, modifier et retirer des alertes ; les rattacher à **un ou plusieurs sentiers ou spots choisis un par un** ; fixer une durée ou « sans limite ». La Réserve naturelle marine et le risque requin sont des alertes **comme les autres** (R-11), avec l'invitation obligatoire à vérifier la réglementation locale (REQ-027).

## Pourquoi l'écran demandé a été adapté

R-11 et REQ-022 décrivent un mécanisme unique pour les sentiers et les spots ; un écran limité au littoral laisserait sans interface les alertes de sentier (ex. « éboulement signalé », `SPEC-TRAIL-05`). Le filtre « littoral » est conservé dans la liste.

## Wireframe (mobile 360 px)

```text
LISTE
┌────────────────────────────────────┐
│ ←  Alertes              [+ Créer]  │
├────────────────────────────────────┤
│ [En cours] [Expirées/retirées]     │
│ [Toutes ▾ | Sentiers | Spots]      │
├────────────────────────────────────┤
│ ⚠ Risque requin                    │
│ Spots : A, B, D · sans limite      │
├────────────────────────────────────┤
│ ⚠ Réserve naturelle marine         │
│ Spots : A, C · sans limite         │
├────────────────────────────────────┤
│ ⚠ Éboulement signalé               │
│ Sentier : S3 · jusqu'au 28/11      │
└────────────────────────────────────┘

CRÉER / MODIFIER
┌────────────────────────────────────┐
│ ←  Nouvelle alerte                 │
├────────────────────────────────────┤
│ Modèle                             │
│ [ Libre ▾ | Réserve marine |       │
│   Risque requin ]                  │
│ Titre      [                    ]  │
│ Texte      [                    ]  │
│ ┌ si Réserve marine ou requin ───┐ │
│ │ « Vérifiez la réglementation   │ │
│ │ locale sur place. » (imposé)   │ │
│ └────────────────────────────────┘ │
│ Rattachée à *                      │
│ [+ Ajouter un sentier ou un spot]  │
│  ✕ Spot A   ✕ Spot B               │
│ Durée *                            │
│ ( ) Jusqu'au [ jj/mm ] [ hh:mm ]   │
│ ( ) Sans limite (jusqu'au retrait) │
│ [Retirer l'alerte]   [Enregistrer] │
└────────────────────────────────────┘

AJOUTER UN RATTACHEMENT (recherche)
┌────────────────────────────────────┐
│ [🔍 Nom du sentier ou du spot   ]  │
│ ☐ Spot A (Saint-Paul)              │
│ ☐ Spot C                           │
│ ☐ Sentier S3                       │
└────────────────────────────────────┘
```

## Règles

| Règle | Comportement | Source |
|---|---|---|
| Rattachement | Au moins un sentier ou spot, **choisis un par un** ; pas de secteur ni de zone géographique | `SPEC-ADMIN-03` AC-2, cas 4 |
| Dernier rattachement | Impossible à retirer (pas d'alerte sans activité) | cas 5 |
| Durée | Date de fin ou sans limite | AC-3 |
| Fin | Retirée ou échue → n'est plus « en cours », plus affichée côté utilisateur | AC-4 |
| Littoral | Réserve marine / requin → invitation « vérifier la réglementation locale sur place » toujours présente | `SPEC-ADMIN-04` AC-3 |
| Effet | Une alerte **ne ferme pas** un sentier et ne retire pas un spot | `SPEC-TRAIL-05` |
| Accès | Rôle administrateur seulement | AC-5 |

## États

- Aucune alerte en cours : « Aucune alerte en cours ».
- Rattachement vide à l'enregistrement : message sur le champ.
- Sans connexion : `ECR-TRANS-05`.

## Règles à respecter (contrôle du wireframe existant)

- **Aucun dessin de périmètre** sur carte (CDC §6, `ADR-006`).
- La sélection des activités se fait **à l'unité** (liste cochée), pas par zone dessinée ni « tous les spots de la côte ouest ».

## Notes de maquette

- Les modèles « Réserve marine » et « Risque requin » pré-remplissent titre et invitation ; ils n'ajoutent aucun traitement particulier (R-11).
- Aperçu de l'alerte telle qu'elle apparaîtra sur `ECR-PECHE-03`.

## Recette

`CASE-ADMIN-03`, `CASE-ADMIN-04`.

## Écarts et points ouverts

- Champs d'une alerte (titre, texte, gravité) : non définis (`SPEC-ADMIN-03`) ; la maquette propose titre + texte, sans gravité.
- Libellé exact de l'invitation réglementaire et liste des spots concernés : non définis (`SPEC-ADMIN-04`).
