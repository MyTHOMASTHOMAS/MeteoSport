# ECR-CPT-02 — Connexion

**Statut Figma :** ✅ wireframe · ⬜ maquette à produire (priorité 1)
**Conformité :** ✅ conforme
**Exigences :** REQ-015, REQ-106, REQ-114 ; R-16
**Specs :** `SPEC-AUTH-02`, `SPEC-AUTH-04`
**ADR :** `ADR-004` (session cookie `HttpOnly`, message neutre, rôles), `ADR-006` (purge à la déconnexion)
**Version :** v1 (26/11/2026)

## Objectif

Se connecter avec adresse et mot de passe. C'est **le même écran pour les utilisateurs et l'administrateur** (`ADR-004` : « Le compte se connecte par le même écran »).

## Accès et navigation

- Entrées : landing, redirection de toute page interne sans session (R-16), fin de session, déconnexion, suppression de compte sur un autre appareil (réponse `401`).
- Sorties : accueil « Aujourd'hui » (`ECR-TRANS-01`) ; « Mot de passe oublié » → `ECR-CPT-03` ; « Créer un compte » → `ECR-CPT-01`.
- Retour à la page demandée après connexion : confort proposé, non exigé (`SPEC-AUTH-02` cas limite 2).

## Wireframe (mobile 360 px)

```text
┌────────────────────────────────────┐
│            [Logo]                  │
│         Se connecter               │
├────────────────────────────────────┤
│ Adresse électronique               │
│ [                              ]   │
│ Mot de passe                       │
│ [                          👁 ]   │
│                Mot de passe oublié │
│                                    │
│ ┌────────────────────────────────┐ │
│ │ Identifiant ou mot de passe    │ │ ← message neutre unique
│ │ incorrect, ou accès            │ │   (affiché après un refus)
│ │ temporairement indisponible.   │ │
│ │ Réessayez plus tard ou         │ │
│ │ réinitialisez votre mot de     │ │
│ │ passe.                         │ │
│ └────────────────────────────────┘ │
│ [         Se connecter         ]   │
│                                    │
│ Pas encore de compte ?             │
│ Créer un compte                    │
└────────────────────────────────────┘
```

## États

| État | Affichage | Source |
|---|---|---|
| Nominal | Formulaire vide | — |
| Refus (inconnu, mot de passe erroné, compte bloqué) | **Un seul message neutre**, dès le premier échec ; aucun compteur visible | `SPEC-AUTH-04` AC-7, `SPEC-AUTH-02` AC-2 |
| Session expirée | Bandeau « Votre session a expiré, reconnectez-vous » ; aucune donnée d'un autre compte | `SPEC-AUTH-02` AC-6 |
| Sans connexion | Écran d'indisponibilité, pas de tentative hors ligne | `SPEC-AUTH-02` cas 5, `ECR-TRANS-05` |
| Envoi en cours | Bouton désactivé + indicateur | — |

## Règles à respecter

- Le message ne révèle **ni l'existence du compte ni son blocage** (anti-énumération).
- Le formulaire ne conserve pas le mot de passe après un refus.
- Après connexion, profil et classement sont rechargés depuis l'API, jamais depuis un stockage local (`ADR-006`).
- Un compte qui porte le rôle administrateur voit en plus l'entrée « Administration » dans son compte (`ECR-ADM-01`) ; aucune entrée séparée sur cet écran.

## Notes de maquette

- Champs `type="email"` et `autocomplete="username"` / `current-password` pour les gestionnaires de mots de passe.
- Message neutre en bloc d'information (pas en rouge alarmant), au-dessus du bouton.

## Recette

`CASE-AUTH-09` à `CASE-AUTH-14`, `CASE-AUTH-21`, `CASE-AUTH-22`, `CASE-AUTH-26`, `CASE-AUTH-52`.

## Écarts et points ouverts

- Seuil et durée du blocage (5 échecs, 15 min) et libellé exact du message : à valider à la recette (`SPEC-AUTH-04`).
- Durée d'inactivité de la session : à paramétrer (`SPEC-AUTH-02`).
