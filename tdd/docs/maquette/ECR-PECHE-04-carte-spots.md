# ECR-PECHE-04 — Carte des spots (ex-« Carte plein écran des périmètres »)

**Statut Figma :** ✅ wireframe (positions seulement) · ⬜ maquette facultative
**Conformité :** ⛔ périmètres : **hors périmètre** · ⚠ carte des positions de spots : adaptation possible
**Exigences :** REQ-032, REQ-026 ; CDC §6 « Carte précise des zones réglementées en mer » hors périmètre (CR-001/Q32)
**Specs :** `SPEC-PECHE-02` (portée : carte des zones réglementées exclue), `SPEC-ADMIN-03`, `SPEC-ADMIN-04`
**ADR :** `ADR-006` (carte des spots autorisée ; zones réglementées en mer hors périmètre), index des ADR « Non retenus »
**Version :** v1 (26/11/2026)

## Pourquoi les périmètres ne sont pas dessinés

- Le client a remplacé la carte des zones réglementées par **des alertes rattachées aux spots** (CDC §6, R-11, REQ-027).
- `ADR-006` et l'index des ADR écartent explicitement la cartographie SIG de la Réserve marine et du risque requin.
- Dessiner un périmètre approximatif exposerait l'utilisateur à une information réglementaire erronée ; l'application invite au contraire à **vérifier la réglementation locale sur place**.

## Version conforme proposée : carte des positions

Affichage plein écran des **spots de la recommandation** à leur position précise (REQ-032), avec un pictogramme d'alerte quand une alerte est en cours.

```text
┌────────────────────────────────────┐
│ [✕]  Spots · 1 h · Saint-Paul      │
│                       [⊕][⊖][⌖]   │
│   ⌂ départ                         │
│        ①⚠                          │
│              ②⚠                    │
│                     ③              │
├────────────────────────────────────┤
│ ② Spot B · 4 km                    │
│ ⚠ Risque requin : vérifiez la      │
│   réglementation locale sur place  │
│ [Voir le spot]                     │
├────────────────────────────────────┤
│ © IGN                              │
└────────────────────────────────────┘
```

| Élément | Règle | Source |
|---|---|---|
| Marqueurs | Numéro = rang de la recommandation | `SPEC-PECHE-02` |
| Pictogramme ⚠ | Alerte en cours ; au tap, texte complet + invitation réglementaire | REQ-026, REQ-027 |
| Fond | Plan IGN v2, OpenStreetMap en secours, attribution | `ADR-006` |
| Aucun polygone | Ni réserve, ni zone requin, ni secteur | CDC §6 |

## États

- Sans connexion : `ECR-TRANS-05` (aucune carte hors ligne).

## Recette

Reprend `CASE-PECHE-01` (alertes dans toute recommandation).

## Écarts et points ouverts

- Ce plein écran est un confort d'ergonomie : aucune exigence ne l'impose. À maquetter seulement si le temps le permet.
