# ECR-TRAIL-04 — Carte plein écran de l'itinéraire

**Statut Figma :** ✅ wireframe · ✅ maquette
**Conformité :** ✅ conforme — carte **connectée uniquement**
**Exigences :** REQ-004, REQ-008, REQ-014, REQ-032, REQ-102 ; R-01, R-09
**Specs :** `SPEC-TRAIL-05`, `SPEC-TRAIL-07`, `SPEC-CALC-05`
**ADR :** `ADR-006` (Leaflet + `react-leaflet`, fond Plan IGN v2, OpenStreetMap en secours, aucune tuile en cache)
**Version :** v1 (26/11/2026)

## Objectif

Voir le tracé en grand : trajet choisi et trajet conseillé, état de chaque sentier, points d'eau, départ et arrivée.

## Accès et navigation

- Entrée : bouton « plein écran » de la carte de `ECR-TRAIL-03`.
- Sortie : « Fermer » → `ECR-TRAIL-03` à la même position de défilement.

## Wireframe (mobile 360 px)

```text
┌────────────────────────────────────┐
│ [✕]                    [⊕][⊖][⌖]  │
│                                    │
│     ●D                             │
│      ╲___                          │
│          ╲═══ S2 ⛔ ═══╗           │ ← sentier désactivé : trait
│           ╲            ║           │   hachuré + pictogramme
│            ╲__ 💧      ║           │
│               ╲_______●A           │
│     ┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄             │ ← trajet conseillé (pointillé)
│                                    │
├────────────────────────────────────┤
│ Légende ▾                          │
│ ━ trajet choisi  ┄ trajet conseillé│
│ ⛔ désactivé  ✖ fermé  ? inconnu    │
│ 💧 point d'eau (indicatif)         │
│ Disponibilité variable : emportez  │
│ toute votre réserve d'eau.         │
│ Source du 20/11                    │
├────────────────────────────────────┤
│ © IGN                              │ ← attribution du fond
└────────────────────────────────────┘
```

## Contenu

| Élément | Rendu | Source |
|---|---|---|
| Trajet choisi | Trait plein ; chaque sentier coloré selon son état, avec pictogramme | `SPEC-TRAIL-05` |
| Trajet conseillé | Trait pointillé, affiché seulement s'il existe ; bascule affichée/masquée | `SPEC-TRAIL-07` |
| Points d'eau | Marqueur 💧 ; avertissement R-09 et date de la source **toujours visibles**, même légende repliée ; au tap : nom et position | `SPEC-CALC-05` |
| Départ / arrivée | Marqueurs D et A | — |
| Fond de carte | Plan IGN v2 ; OpenStreetMap si l'IGN est indisponible ; attribution affichée | `ADR-006` |

## États

- Tuiles indisponibles : bascule sur le fond de secours (paramètre) ; si aucun fond ne charge, le tracé reste affiché sur fond neutre avec « Fond de carte indisponible ».
- Aucun point d'eau connu, ou source des points d'eau indisponible : message qui le dit, avec l'avertissement R-09 (`SPEC-CALC-05` AC-2, AC-3, cas limite 4).
- Sans connexion : `ECR-TRANS-05` — **aucune carte hors ligne** (`ADR-006`, CDC §6 « Consultation hors connexion »).

## Règles à respecter

- Aucune zone réglementée en mer dessinée (CDC §6).
- Les tuiles ne sont ni préchargées ni mises en cache par le Service Worker (`ADR-006`).
- Le relief 3D n'est pas prévu (Leaflet raster).

## Notes de maquette

- Icônes de marqueur importées explicitement (piège Vite, `ADR-006`).
- Boutons de zoom et recentrage ≥ 44 px ; gestes glisser/pincer natifs.
- Légende repliable pour libérer la carte.

## Recette

Pas de CASE propre ; l'affichage reprend `CASE-TRAIL-18`, `CASE-TRAIL-26`, `CASE-CALC-18`, `CASE-CALC-19`.

## Écarts et points ouverts

- Lisibilité du Plan IGN sur les sentiers du panel pilote : à vérifier en début d'implémentation (`ADR-006`).
