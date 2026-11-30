# ECR-PUB-03 — Mentions légales, CGU et politique de confidentialité

**Statut Figma :** ✅ wireframe · ⬜ maquette à produire (priorité 5)
**Conformité :** ✅ conforme (CGU et politique) · ⚠ mentions légales hors CDC
**Exigences :** REQ-018, REQ-020, R-14 ; ZO-26, ZO-33 (CDC §11, ouvertes)
**Specs :** `SPEC-AUTH-01` (cas limites 5 et 9, AC-7, AC-9, AC-11), `SPEC-AUTH-05` (AC-5)
**ADR :** `ADR-004` (RGPD)
**Version :** v1 (26/11/2026)

## Objectif

Afficher trois documents en lecture seule : **conditions d'utilisation (CGU)**, **politique de confidentialité**, **mentions légales**. Les CGU et la politique sont consultables avant l'inscription, pendant le parcours d'inscription **sans perdre la saisie**, et depuis le compte.

## Accès et navigation

- Depuis la landing (pied de page), depuis l'inscription (liens dans les étapes CGU et consentement), depuis le profil (`ECR-CPT-05`).
- Depuis l'inscription : ouverture en **panneau superposé** (ou nouvel onglet) avec bouton « Revenir à l'inscription » ; la saisie en cours est conservée (`SPEC-AUTH-01` AC-9).

## Wireframe (mobile 360 px)

```text
┌────────────────────────────────────┐
│ ←  Conditions d'utilisation        │
├────────────────────────────────────┤
│ [ CGU ] [ Confidentialité ] [ Mentions ] │ ← onglets
├────────────────────────────────────┤
│ Version en vigueur du JJ/MM/AAAA   │
│                                    │
│ ┌────────────────────────────────┐ │
│ │ ⚠ Aide à la décision          │ │
│ │ indicative. Ne remplace pas    │ │
│ │ les bulletins officiels.       │ │
│ └────────────────────────────────┘ │
│                                    │
│ 1. Objet                           │
│ 2. Accès au service (15 ans +)     │
│ 3. Responsabilité — clause de      │
│    non-responsabilité en cas       │
│    d'accident                      │
│ 4. ...                             │
│                                    │
│ [ Revenir à l'inscription ]        │ ← seulement depuis l'inscription
└────────────────────────────────────┘
```

## Contenu

| Document | Contenu obligatoire | Source |
|---|---|---|
| CGU | Aide indicative, ne remplace pas les bulletins officiels ; clause de non-responsabilité en cas d'accident ; âge minimal 15 ans | R-14, REQ-015, REQ-020 |
| Politique de confidentialité | Données collectées (identifiant, attestation d'âge, consentement, âge, poids, taille, VMA, classement) ; consentement et retrait ; export ; suppression ; durée de conservation **à fixer (ZO-26)** | REQ-018, REQ-019, R-13 |
| Mentions légales | Éditeur, hébergement : **à fournir par le client** | hors CDC |

## États

- Nominal : document affiché avec sa date de version.
- Document non encore validé par le client : bandeau « Modèle en attente de validation » (démo uniquement).

## Règles à respecter

- Le texte est un **modèle fourni par l'équipe** ; le client le fait valider et en porte la responsabilité (REQ-020).
- Sans session, `SPEC-AUTH-02` n'ouvre les CGU et la politique que dans le parcours d'inscription (hypothèse à valider) ; l'accès depuis le pied de page de la landing suit la même hypothèse que la landing (`ECR-PUB-01`).

## Notes de maquette

- Typographie de lecture longue (16 px min, interligne 1,5). Sommaire ancré en haut du document.
- L'encadré d'avertissement R-14 est en tête des CGU, jamais en bas de page.

## Recette

- `CASE-AUTH-07` (avertissement et clause dans les CGU), `CASE-AUTH-49` (CGU consultables sans perte de saisie), `CASE-AUTH-51` (CGU depuis le compte), `CASE-AUTH-31` (politique à l'inscription et depuis le compte).

## Écarts et points ouverts

- **Mentions légales** : non demandées par le CDC. Nécessaires seulement en cas de mise en ligne publique, qui relève d'une décision du client (contrainte 8). À garder en onglet vide en démo.
- Durée de conservation (ZO-26) et qualification des données de forme (ZO-33) : ouvertes au CDC §11 ; la politique les signale « à préciser ».
