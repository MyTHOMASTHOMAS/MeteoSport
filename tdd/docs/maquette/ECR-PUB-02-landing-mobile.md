# ECR-PUB-02 — Landing mobile

**Statut Figma :** ✅ maquette · ⬜ wireframe détaillé
**Conformité :** ⚠ adapté — page hors session à valider à la recette (voir `ECR-PUB-01`)
**Exigences :** REQ-101, REQ-015, R-14, R-16
**Specs :** `SPEC-AUTH-01`, `SPEC-AUTH-02`
**ADR :** `ADR-006` (mobile-first, zones tactiles ≥ 44 px, zoom non bloqué)
**Version :** v1 (26/11/2026)

## Objectif

Version mobile de `ECR-PUB-01`, **prioritaire** : l'application est d'abord utilisée sur smartphone (contrainte 5, REQ-101).

## Accès et navigation

Identiques à `ECR-PUB-01`.

## Wireframe (mobile 360 px)

```text
┌────────────────────────────────────┐
│ [Logo]                 [Connexion] │
├────────────────────────────────────┤
│                                    │
│  Trail ou pêche ?                  │
│  Décidez où et quand sortir,       │
│  selon la météo de chaque zone     │
│  de La Réunion.                    │
│                                    │
│  ┌──────────────────────────────┐  │
│  │      Créer un compte         │  │  ← bouton principal, 48 px
│  └──────────────────────────────┘  │
│  Déjà inscrit ? Se connecter       │
│                                    │
│  [ visuel illustratif ]            │
├────────────────────────────────────┤
│  ▸ Trail                           │
│    Météo à l'heure de passage,     │
│    état des sentiers, trajet       │
│    conseillé, export .gpx          │
│  ▸ Pêche                           │
│    Meilleurs spots pour votre      │
│    créneau, alertes du littoral    │
│  ▸ Aujourd'hui                     │
│    Trail ou pêche : score justifié │
├────────────────────────────────────┤
│  Sans réseau sur le sentier ?      │
│  Votre montre suit le .gpx.        │
├────────────────────────────────────┤
│  Aide indicative : ne remplace     │
│  pas les bulletins officiels.      │
├────────────────────────────────────┤
│  Mentions légales · CGU ·          │
│  Confidentialité                   │
└────────────────────────────────────┘
```

## Contenu

Même contenu que `ECR-PUB-01`, en une colonne. Les trois blocs sont empilés ; le bouton « Créer un compte » reste visible au premier écran (au-dessus de la ligne de flottaison sur un écran de 640 px de haut).

## États

Identiques à `ECR-PUB-01`.

## Règles à respecter

- Zones tactiles d'au moins 44 px ; balise `viewport` sans blocage du zoom (`ADR-006`).
- Mêmes interdits de contenu que `ECR-PUB-01` (aucune donnée réelle, aucune promesse hors périmètre).

## Notes de maquette

- Styles écrits d'abord pour 360 px, élargis par `min-width` (`ADR-006`).
- Prévoir le rendu en mode « application installée » (`display: standalone`) : pas de barre d'adresse, marge haute pour l'encoche.

## Recette

- Parcours complet sur les smartphones de test (REQ-101).

## Écarts et points ouverts

- Voir `ECR-PUB-01` (page sans session = hypothèse).
