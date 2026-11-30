# ECR-TRANS-01 — « Que voulez-vous faire aujourd'hui ? » (comparateur trail / pêche)

**Statut Figma :** ✅ wireframe · ⬜ maquette à produire (priorité 1) — **absent de la liste demandée, ajouté** (exigence Must)
**Conformité :** ✅ conforme
**Exigences :** REQ-028 ; R-12, R-18, R-19 ; objectif 6
**Specs :** `SPEC-COMP-01`, `SPEC-COMP-02`, `SPEC-COMP-03`
**ADR :** `ADR-008` (comparateur déterministe, seuil paramétré), `ADR-003` (seuil d'équivalence)
**Version :** v1 (26/11/2026)

## Objectif

Répondre à la question du client : **quelle activité est la plus propice aujourd'hui ?** L'écran affiche un **score comparatif justifié** entre trail et pêche pour le temps disponible et le point de départ saisis. Proposé comme **écran d'accueil après connexion**.

## Accès et navigation

- Onglet « Aujourd'hui » (premier onglet) ; destination après connexion.
- Sorties : « Préparer une sortie trail » → `ECR-TRAIL-01` ; « Trouver un spot » → `ECR-PECHE-01` (point de départ et temps reportés si possible).

## Wireframe (mobile 360 px)

```text
SAISIE
┌────────────────────────────────────┐
│ Aujourd'hui                mer. 26/11│
├────────────────────────────────────┤
│ Que voulez-vous faire              │
│ aujourd'hui ?                      │
│ Point de départ                    │
│ [ La Possession            ⌖ 🗺 ] │
│ Temps disponible sur place         │
│ [ 3 h ▾ ]   (trajet en plus)       │
│ [          Comparer             ]  │
└────────────────────────────────────┘

RÉSULTAT — une activité devant
┌────────────────────────────────────┐
│ ⛰ Trail      72 / 100              │
│ 🎣 Pêche     48 / 100              │
│ → Le trail est le plus propice     │
│ Pourquoi ?                         │
│ • Trail : sentiers pilotes proches │
│   ouverts, pas de pluie prévue     │
│ • Pêche : vent fort sur la côte    │
│   ouest à 11h                      │
│ Données du 26/11 06:00             │
│ [Préparer une sortie trail]        │
│ [Voir les spots quand même]        │
└────────────────────────────────────┘

RÉSULTAT — équivalence (écart < seuil)
┌────────────────────────────────────┐
│ ⛰ Trail 61  ·  🎣 Pêche 58         │
│ Scores équivalents : votre sport   │
│ favori départage → Trail           │
└────────────────────────────────────┘

RÉSULTAT — aucune sortie
┌────────────────────────────────────┐
│ ✗ Trail et pêche sont défavorables │
│ aujourd'hui. Aucune sortie n'est   │
│ recommandée.                       │
│ ⛰ Trail 22 · 🎣 Pêche 18 (pour     │
│ information) + justification       │
└────────────────────────────────────┘

VIGILANCE MAJEURE
┌────────────────────────────────────┐
│ ⛔ Vigilance officielle majeure     │
│ sur le secteur. Aucune sortie      │
│ n'est jugée favorable.             │
└────────────────────────────────────┘
```

## Règles

| Situation | Affichage | Source |
|---|---|---|
| Nominal | Deux scores, justification, activité la plus propice ; **pas de sentier ni de spot précis** | `SPEC-COMP-01` |
| Côté trail | Évaluation des sentiers du **panel pilote** proches du départ | `SPEC-COMP-01` AC-2 |
| Temps disponible | Temps sur place, trajet en plus (même sens que le créneau pêche) | `SPEC-COMP-01` cas 2 |
| Équivalence | Écart < seuil paramétré → ordre des sports favoris seul | R-12, `SPEC-COMP-03` |
| Deux activités défavorables | « Aucune sortie recommandée », prime sur l'équivalence ; scores gardés à titre d'information | `SPEC-COMP-02` |
| Trail « à risque » | **N'est pas** « défavorable » pour ce cas | `SPEC-COMP-02` |
| Vigilance majeure | Alerte prioritaire ; aucune sortie favorable | R-19 |

## États

- Source indisponible : message nommant la zone ou le spot concerné (`SPEC-METEO-06`) ; ne pas afficher de score fondé sur une valeur inventée.
- Sans connexion : `ECR-TRANS-05`.

## Notes de maquette

- La forme du score (deux notes, écart, indicateur unique) n'est **pas définie** : la maquette propose deux notes sur 100, à valider.
- Pas d'alertes R-11 ici : le comparateur ne propose pas de sentier ni de spot précis (`SPEC-COMP-01`, portée).

## Recette

`CASE-COMP-01` à `CASE-COMP-03`.

## Écarts et points ouverts

- Formule des scores, sens de « proches du point de départ », contenu de la justification, valeur du seuil : non définis (`SPEC-COMP-01`, `-03`).
- Champs manquants : comportement non défini ; proposition : bouton désactivé.
