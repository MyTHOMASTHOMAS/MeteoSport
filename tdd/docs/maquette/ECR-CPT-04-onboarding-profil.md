# ECR-CPT-04 — Onboarding : profil facultatif après inscription

**Statut Figma :** ✅ wireframe · ✅ maquette
**Conformité :** ⚠ adapté — « choix de l'activité » et « position » retirés
**Exigences :** REQ-016, REQ-017, REQ-018 ; R-13, R-17, R-20
**Specs :** `SPEC-AUTH-01` (scénario 1 : « le formulaire de profil facultatif lui est proposé »), `SPEC-AUTH-05`, `SPEC-AUTH-06`
**ADR :** `ADR-004`, `ADR-006` (données personnelles en mémoire uniquement)
**Version :** v1 (26/11/2026)

## Objectif

Juste après l'inscription, proposer de renseigner **âge, poids, taille et VMA**, tous facultatifs, pour personnaliser le temps de parcours et les quantités d'eau et de nourriture. L'utilisateur peut passer.

## Pourquoi l'écran demandé a été adapté

| Élément demandé | Décision | Source |
|---|---|---|
| Choix de l'activité « trail, pêche, les deux » | **Remplacé** par le classement des deux sports, déjà fait à l'inscription (étape 4 de `ECR-CPT-01`). Les deux sports sont toujours classés ; il n'y a pas de choix exclusif. | REQ-017, `SPEC-AUTH-07` (hypothèse : les deux sports toujours classés) |
| Choix de la position | **Retiré** : aucune position n'est enregistrée dans le profil. Le point de départ se saisit à chaque recherche (trail, pêche, comparateur). | CDC §6 « Données de profil autres que les 4 de base et les sports favoris » hors périmètre (Q20, Q39) ; REQ-001, REQ-025, REQ-028 |

## Accès et navigation

- Entrée : fin de `ECR-CPT-01`.
- Sorties : « Enregistrer » ou « Plus tard » → accueil « Aujourd'hui » (`ECR-TRANS-01`).
- Modifiable ensuite dans `ECR-CPT-05`.

## Wireframe (mobile 360 px)

```text
CAS 1 — consentement donné à l'inscription
┌────────────────────────────────────┐
│ Bienvenue                 [Plus tard] │
├────────────────────────────────────┤
│ Personnalisez vos calculs          │
│ (tout est facultatif)              │
│                                    │
│ Âge        [    ] ans   15–100     │
│ Poids      [    ] kg    30–250     │
│ Taille     [    ] cm    120–230    │
│ VMA        [    ] km/h  6–25       │
│  ⓘ Vous ne connaissez pas votre    │
│    VMA ? Laissez vide : une allure │
│    par défaut sera utilisée.       │
│                                    │
│ [         Enregistrer          ]   │
└────────────────────────────────────┘

CAS 2 — consentement refusé à l'inscription
┌────────────────────────────────────┐
│ Bienvenue                 [Continuer] │
├────────────────────────────────────┤
│ Vous avez refusé l'enregistrement  │
│ des données de forme : les calculs │
│ utilisent des valeurs par défaut.  │
│ Vous pourrez donner votre accord   │
│ plus tard depuis votre profil.     │
└────────────────────────────────────┘
```

## Contenu et validations

| Donnée | Plage proposée | Format | Source |
|---|---|---|---|
| Âge | 15–100 ans | entier ; décimal refusé | `SPEC-AUTH-06` cas 3 et 7 |
| Poids | 30–250 kg | décimal accepté | `SPEC-AUTH-06` |
| Taille | 120–230 cm | décimal accepté | `SPEC-AUTH-06` |
| VMA | 6–25 km/h | décimal accepté | `SPEC-AUTH-06` |

Bornes incluses ; hors plage → refus avec la plage acceptée (AC-2).

## États

- Champs vides laissés : valeur par défaut appliquée et signalée plus tard dans les calculs (R-17).
- Saisie hors plage : message sous le champ.
- Consentement refusé : champs **non affichés** (cas 2) — saisie impossible sans consentement (`SPEC-AUTH-05` AC-2).

## Règles à respecter

- La VMA donne le niveau par paliers paramétrables (R-20) ; ne pas afficher de « niveau » à choisir dans le profil. Le niveau souhaité se choisit seulement dans la suggestion de trace (`ECR-TRAIL-07`, `SPEC-TRAIL-04` AC-2).
- Le profil n'influe jamais sur la difficulté affichée des sentiers (R-20).

## Notes de maquette

- Clavier numérique (`inputmode="decimal"`, `numeric` pour l'âge).
- Afficher la plage acceptée en aide sous chaque champ.

## Recette

`CASE-AUTH-28`, `CASE-AUTH-33`, `CASE-AUTH-34`, `CASE-AUTH-35`.

## Écarts et points ouverts

- Plages plausibles : proposition de l'équipe, à valider à la recette (`SPEC-AUTH-06`).
- Qualification RGPD de ces données (ZO-33) : consentement explicite maintenu en attendant.
