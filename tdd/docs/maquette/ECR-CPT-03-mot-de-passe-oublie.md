# ECR-CPT-03 — Mot de passe oublié (demande et nouveau mot de passe)

**Statut Figma :** ✅ wireframe · ⬜ maquette à produire (priorité 1)
**Conformité :** ✅ conforme
**Exigences :** REQ-015, REQ-114
**Specs :** `SPEC-AUTH-03`, `SPEC-AUTH-04` (robustesse)
**ADR :** `ADR-004` (lien à usage unique, 30 min proposées, réception locale par Mailpit en démo)
**Version :** v1 (26/11/2026)

## Objectif

Deux écrans : (A) demander un lien de réinitialisation ; (B) définir un nouveau mot de passe depuis ce lien.

## Accès et navigation

- A : depuis `ECR-CPT-02` « Mot de passe oublié ».
- B : ouverture du lien reçu par courriel. Succès → `ECR-CPT-02` avec bandeau « Mot de passe modifié, connectez-vous ».

## Wireframe (mobile 360 px)

```text
A — DEMANDE
┌────────────────────────────────────┐
│ ←  Mot de passe oublié             │
├────────────────────────────────────┤
│ Saisissez votre adresse : si un    │
│ compte existe, un lien vous sera   │
│ envoyé.                            │
│ [ adresse électronique         ]   │
│ [    Envoyer le lien           ]   │
└────────────────────────────────────┘
        ↓ (même réponse, adresse connue ou non)
┌────────────────────────────────────┐
│ ✉ Si un compte correspond à cette  │
│ adresse, un lien vient d'être      │
│ envoyé. Il est valable 30 minutes  │
│ et ne fonctionne qu'une fois.      │
│ [  Retour à la connexion       ]   │
└────────────────────────────────────┘

B — NOUVEAU MOT DE PASSE
┌────────────────────────────────────┐
│    Nouveau mot de passe            │
├────────────────────────────────────┤
│ Nouveau mot de passe               │
│ [                          👁 ]   │
│ 8 caractères minimum               │
│ [        Enregistrer           ]   │
└────────────────────────────────────┘

B — LIEN INVALIDE
┌────────────────────────────────────┐
│ Ce lien n'est plus valable         │
│ (expiré, déjà utilisé ou remplacé  │
│ par une demande plus récente).     │
│ [  Faire une nouvelle demande  ]   │
└────────────────────────────────────┘
```

## États

| État | Comportement | Source |
|---|---|---|
| Adresse connue ou inconnue | **Même message**, même délai | AC-2 |
| Lien expiré / déjà utilisé / remplacé | Écran « lien invalide », invitation à refaire une demande | AC-3, AC-4 |
| Nouveau mot de passe non conforme | Refus avec motif ; le lien reste valable jusqu'à expiration | cas limite 4 |
| Succès | Ancien mot de passe refusé ; blocage levé et compteur remis à zéro | AC-1, AC-5 |
| Sans connexion | `ECR-TRANS-05` | REQ-109 |

## Règles à respecter

- Écran A : aucune indication d'existence du compte.
- Pas de saisie de confirmation exigée par la spec ; un second champ « confirmer » est un confort facultatif.
- La durée de validité affichée vient du paramétrage (`ADR-003`), pas d'une valeur codée.

## Notes de maquette

- En démo locale, les courriels sont lus dans Mailpit (`ADR-004`) : rien à prévoir dans l'interface.

## Recette

`CASE-AUTH-15` à `CASE-AUTH-19`.

## Écarts et points ouverts

- Durée du lien (30 min) : à valider. Effet sur les sessions déjà ouvertes : elles restent actives (hypothèse `SPEC-AUTH-03`).
