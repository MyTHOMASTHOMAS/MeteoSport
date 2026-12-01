# ECR-TRAIL-07 — Suggestion de trace par distance ou par niveau

**Statut Figma :** ✅ wireframe · ✅ maquette — **à ne plus marquer « à confirmer »** : c'est une exigence Must du CDC
**Conformité :** ✅ conforme — écran **de l'application** (second mode de recherche)
**Exigences :** REQ-010 (Must), REQ-001, REQ-002, REQ-005 ; R-01, R-17, R-18, R-20
**Specs :** `SPEC-TRAIL-04`, `SPEC-TRAIL-03` (aucune trace dans la plage), `SPEC-CALC-02` (niveau)
**ADR :** `ADR-007` (recherche par distance ou durée)
**Version :** v2 (01/12/2026)

## Objectif

Depuis un point de départ, obtenir une trace sur sentiers officiels balisés qui correspond à une **plage de distance** (ex. 40 à 50 km, besoin cité par le client) **ou** à un **niveau souhaité** (proposé d'après la VMA, modifiable). La trace suggérée devient le trajet choisi et s'affiche dans `ECR-TRAIL-03`.

> Réponse au point « à valider avec le client » de la liste : la suggestion de trace est dans le CDC (§6 Périmètre, REQ-010, objectif 1) et dans `SPEC-TRAIL-04`. C'est un écran de l'application, pas un service hors application.

## Accès et navigation

- Entrée : `ECR-TRAIL-01` « Par distance ou niveau ».
- Sortie : trace suggérée → `ECR-TRAIL-03`.

## Wireframe (mobile 360 px)

```text
┌────────────────────────────────────┐
│ ←  Suggestion de trace             │
├────────────────────────────────────┤
│ Aujourd'hui, jeu. 26/11  (fixe)    │
│ Départ                             │
│ [ La Possession            ⌖ 🗺 ] │
│ Heure de départ  [ 07:12 ]         │
│ Type de sortie                     │
│ ( • Aller simple ) ( Aller-retour )│
│                                    │
│ Je cherche                         │
│ [ • Une distance ] [ Un niveau ]   │
│                                    │
│ ── si distance ──                  │
│ Entre [ 40 ] et [ 50 ] km          │
│ (toute la sortie)                  │
│                                    │
│ ── si niveau ──                    │
│ Niveau souhaité  [ « … »      ▾ ]  │
│ (proposé d'après votre VMA,        │
│  14 km/h, modifiable)              │
│ ⚠ ou : VMA non renseignée, niveau  │
│   par défaut proposé, modifiable   │
│                                    │
│ ▸ Options (facultatif)             │
│   Dénivelé positif accepté [   ] m │
│   Difficulté maximale [Toutes ▾]   │
│                                    │
│ [      Suggérer une trace       ]  │
└────────────────────────────────────┘

AUCUNE TRACE DANS LA PLAGE
┌────────────────────────────────────┐
│ ⚠ Aucune trace de 40 à 50 km       │
│ depuis La Possession.              │
│ Trace la plus proche : 32 km       │
│ [Voir cette trace]                 │
└────────────────────────────────────┘
```

## Règles

| Règle | Comportement | Source |
|---|---|---|
| Distance | Plage min–max ; min > max, nulle, négative ou non numérique → refus | `SPEC-TRAIL-04` AC-6 |
| Plusieurs traces | La plus proche du milieu de la plage | AC-7 (distance), AC-8 (niveau) |
| Niveau | **Proposé d'après la VMA, modifiable** (décision du 26/11/2026) ; borne la **durée estimée**, jamais la cotation | AC-2, R-20 |
| Distance ou niveau | L'un **ou** l'autre, jamais les deux | AC-9 |
| Sans VMA | Niveau par défaut proposé avec un avertissement, modifiable | AC-3 |
| Heure, type de sortie | Mêmes règles que `ECR-TRAIL-02` | AC-5 |
| Aucune trace | Contrainte « distance » ou « niveau » indiquée + trace la plus proche | AC-4 |
| Trajet conseillé | La plage n'est pas un filtre du trajet conseillé : il peut être nettement plus court | `SPEC-TRAIL-07` AC-11 |

## États

- Recherche en cours, aucune trace, sans connexion (`ECR-TRANS-05`).

## Notes de maquette

- Afficher la liste des niveaux, avec le niveau proposé déjà sélectionné. Le choix ne modifie ni le profil ni la cotation.
- Sur `ECR-TRAIL-03`, rappeler la demande initiale (« demandé : 40–50 km ») pour rendre visible un écart du trajet conseillé.

## Recette

`CASE-TRAIL-14` à `CASE-TRAIL-17`, `CASE-TRAIL-33`, `CASE-TRAIL-41`, `CASE-TRAIL-42`, `CASE-TRAIL-44`, `CASE-TRAIL-51`, `CASE-TRAIL-52`, `CASE-TRAIL-66`, `CASE-TRAIL-67`, `CASE-TRAIL-78`, `CASE-TRAIL-79`.

## Écarts et points ouverts

- Plage de durée par palier : paramètre à valider à la recette.
