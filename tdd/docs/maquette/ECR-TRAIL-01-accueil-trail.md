# ECR-TRAIL-01 — Accueil Trail

**Statut Figma :** ✅ wireframe · ✅ maquette
**Conformité :** ⚠ à vérifier sur la maquette existante (voir « Règles à respecter »)
**Exigences :** REQ-001, REQ-010, REQ-023, REQ-031 ; R-16, R-18
**Specs :** `SPEC-TRAIL-01`, `SPEC-TRAIL-04`, `SPEC-METEO-03`
**ADR :** `ADR-006`
**Version :** v1 (26/11/2026)

## Objectif

Point d'entrée du volet trail : lancer une recherche **pour aujourd'hui**, dans l'un des deux modes, et accéder rapidement aux 3 parcours du panel pilote.

## Accès et navigation

- Onglet « Trail » de la barre de navigation.
- Sorties : « Départ → arrivée » → `ECR-TRAIL-02` ; « Par distance ou niveau » → `ECR-TRAIL-07` ; carte d'un parcours pilote → `ECR-TRAIL-02` pré-rempli avec son départ et son arrivée.

## Wireframe (mobile 360 px)

```text
┌────────────────────────────────────┐
│ Trail              Aujourd'hui 26/11│
├────────────────────────────────────┤
│ Préparer ma sortie du jour         │
│ ┌────────────────────────────────┐ │
│ │ ⇢ Départ → arrivée             │ │
│ │   Je sais où je vais           │ │
│ └────────────────────────────────┘ │
│ ┌────────────────────────────────┐ │
│ │ ◎ Par distance ou niveau       │ │
│ │   Ex. 40 à 50 km depuis        │ │
│ │   La Possession                │ │
│ └────────────────────────────────┘ │
├────────────────────────────────────┤
│ PARCOURS PILOTES (règles de        │
│ sécurité calibrées)                │
│ ┌────────────────────────────────┐ │
│ │ La Possession → Mafate         │ │
│ │ cotation officielle : …        │ │
│ └────────────────────────────────┘ │
│ ┌────────────────────────────────┐ │
│ │ Roche Écrite                   │ │
│ └────────────────────────────────┘ │
│ ┌────────────────────────────────┐ │
│ │ Piton des Neiges               │ │
│ └────────────────────────────────┘ │
├────────────────────────────────────┤
│ ⓘ Sans réseau sur le terrain :     │
│   exportez votre tracé .gpx avant  │
│   de partir.                       │
├────────────────────────────────────┤
│ [Aujourd'hui] [Trail] [Pêche] [Compte] │
└────────────────────────────────────┘
```

## Contenu

| Zone | Contenu | Source |
|---|---|---|
| Date | Toujours « aujourd'hui », non modifiable | R-18 |
| Modes | Départ → arrivée ; distance ou niveau | REQ-001, REQ-010 |
| Parcours pilotes | 3 parcours, nom et cotation officielle | REQ-023, REQ-006 |
| Rappel GPX | Le `.gpx` prend le relais sans réseau | contrainte 6 |

## États

- Sans connexion : `ECR-TRAIL-01` n'est pas affiché ; écran d'indisponibilité (`ECR-TRANS-05`).
- Référentiel vide (démo non chargée) : état vide « Aucun parcours chargé » (`ECR-TRANS-05`).

## Règles à respecter (contrôle de la maquette existante)

- **Pas de sélecteur de date** ni de « demain » : la recherche porte sur le jour même (R-18). Les prévisions à 3 jours se consultent dans le détail (`ECR-TRAIL-03`), pas ici comme recherche.
- **Pas de verdict ni de météo « du parcours » sans recherche** : le verdict dépend de l'heure de départ et des heures de passage (R-03, R-19). Si la maquette affiche une météo ou un statut sur les cartes des parcours pilotes, elle doit porter sa **date de mise à jour** (REQ-104) et ne pas être présentée comme un verdict.
- Seuls les parcours du référentiel interne sont proposés (REQ-032).

## Notes de maquette

- Les deux modes en cartes d'égale importance ; le mode distance/niveau correspond au besoin cité par le client (40/50 km vers Mafate).

## Recette

`CASE-TRAIL-01`, `CASE-TRAIL-03`.

## Écarts et points ouverts

- La mise en avant des 3 parcours pilotes est un choix d'ergonomie (aucune exigence ne l'impose ni ne l'interdit).
