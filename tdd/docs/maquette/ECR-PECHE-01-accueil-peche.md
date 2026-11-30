# ECR-PECHE-01 — Accueil Pêche (saisie du créneau et du point de départ)

**Statut Figma :** ✅ wireframe · ✅ maquette
**Conformité :** ⚠ à vérifier sur la maquette existante
**Exigences :** REQ-025, REQ-024 ; R-16, R-18 ; contrainte 4
**Specs :** `SPEC-PECHE-01`
**ADR :** `ADR-006`
**Version :** v1 (26/11/2026)

## Objectif

Saisir le **créneau disponible sur place** et le **point de départ**, pour aujourd'hui, et lancer la recommandation de spots (`ECR-PECHE-02`).

## Accès et navigation

- Onglet « Pêche » de la barre de navigation.
- Sortie : « Trouver un spot » → `ECR-PECHE-02`.

## Wireframe (mobile 360 px)

```text
┌────────────────────────────────────┐
│ Pêche              Aujourd'hui 26/11│
├────────────────────────────────────┤
│ Où pêcher aujourd'hui ?            │
│                                    │
│ Point de départ                    │
│ [ Saint-Paul               ⌖ 🗺 ] │
│                                    │
│ Temps disponible sur place         │
│ [ 1 h ▾ ]  à partir de maintenant  │
│ ⓘ Le trajet s'ajoute à ce temps.   │
│                                    │
│ [        Trouver un spot        ]  │
├────────────────────────────────────┤
│ ⓘ Pêche du bord et chasse sous-    │
│   marine : un seul type de spot,   │
│   sans distinction de technique.   │
├────────────────────────────────────┤
│ [Aujourd'hui] [Trail] [Pêche] [Compte] │
└────────────────────────────────────┘
```

## Contenu

| Zone | Contenu | Source |
|---|---|---|
| Date | Aujourd'hui, non modifiable | R-18 |
| Point de départ | Lieu à La Réunion | REQ-025, contrainte 4 |
| Créneau | Durée sur place, calée à partir de l'heure courante (hypothèse) ; trajet en plus | REQ-025, `SPEC-PECHE-01` |
| Mention | Pas de distinction de technique | REQ-024, CDC §6 |

## États

- Point de départ ou créneau manquant : comportement **non défini** par la spec ; proposition : bouton désactivé + message sur le champ (à valider).
- Sans connexion : `ECR-TRANS-05`.

## Règles à respecter (contrôle de la maquette existante)

- **Pas de sélecteur de technique** (lancer, surfcasting, chasse…) ni de filtre « bateau / kayak » (CDC §6).
- **Pas de recommandation pour un autre jour** (R-18).
- **Pas de « niveau de risque requin » calculé** : le risque requin est une **alerte** créée par l'administrateur (R-11, R-15 supprimée).

## Recette

`CASE-PECHE-01`.

## Écarts et points ouverts

- Format exact de saisie du créneau et du point de départ : non défini (`SPEC-PECHE-01`).
- Calage du créneau sur l'heure courante : hypothèse de la spec.
