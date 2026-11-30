# ECR-ADM-01 — Connexion administrateur et entrée dans l'espace d'administration

**Statut Figma :** ✅ wireframe · ⬜ maquette à produire (priorité 4)
**Conformité :** ⚠ adapté — **pas d'écran de connexion séparé**
**Exigences :** REQ-106, REQ-023 (phrase 2), REQ-114 ; R-16
**Specs :** `SPEC-ADMIN-01`, `SPEC-AUTH-02`, `SPEC-AUTH-08`
**ADR :** `ADR-004` (« Le compte se connecte par le même écran et est soumis au même blocage » ; un compte peut porter les rôles utilisateur et administrateur ; rôle attribué par commande de l'équipe)
**Version :** v1 (26/11/2026)

## Décision

L'administrateur (le client, qui est aussi sportif) **se connecte par `ECR-CPT-02`** avec son compte unique. Si ce compte porte le rôle administrateur, une entrée « Administration » apparaît dans `ECR-CPT-05`. Il n'y a ni URL de connexion dédiée ni second identifiant.

## Entrée dans l'espace

```text
┌────────────────────────────────────┐
│ ←  Administration                  │
├────────────────────────────────────┤
│ [ État des sentiers ] [ Alertes ]  │ ← les deux seules fonctions
├────────────────────────────────────┤
│ … contenu de ECR-ADM-02 …          │
└────────────────────────────────────┘
```

- L'espace se limite à **deux fonctions** : état des sentiers et alertes (REQ-023 phrase 2, `SPEC-ADMIN-01` AC-3).
- Aucun écran, aucune action sur les **critères de sécurité du panel pilote** (`SPEC-ADMIN-01` AC-4) ni sur les **données personnelles** des utilisateurs (`SPEC-AUTH-08` AC-2).
- Mise en page : mobile d'abord comme le reste ; sur grand écran, onglets en barre latérale.

## États

| Situation | Comportement | Source |
|---|---|---|
| Compte sans rôle administrateur | Entrée absente ; accès direct à l'URL refusé par le serveur | REQ-106, `ADR-004` |
| Rôle retiré pendant la session | Refus dès la requête suivante, sans déconnexion | `ADR-004` |
| Blocage après échecs | Même règle que tout compte | `SPEC-AUTH-04` |

## Recette

`CASE-ADMIN-01`, `CASE-AUTH-40`.

## Écarts et points ouverts

- Fonction de Maximilien et décideur final (ZO-01, ouvert) : sans effet sur cet écran, le rôle étant attribué par l'équipe.
- Compte administrateur non supprimable depuis l'interface (`ADR-004`) : à refléter dans `ECR-CPT-05`.
