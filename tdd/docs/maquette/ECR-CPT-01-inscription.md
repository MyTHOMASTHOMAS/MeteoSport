# ECR-CPT-01 — Inscription

**Statut Figma :** ✅ wireframe · ⬜ maquette à produire (priorité 1)
**Conformité :** ✅ conforme — parcours en étapes imposé par la spec
**Exigences :** REQ-015, REQ-017, REQ-018, REQ-020, REQ-114 ; R-13, R-14, R-16
**Specs :** `SPEC-AUTH-01`, `SPEC-AUTH-04` (robustesse), `SPEC-AUTH-05` (consentement), `SPEC-AUTH-07` (classement)
**ADR :** `ADR-004` (sessions, hachage, rôles)
**Version :** v1 (26/11/2026)

## Objectif

Créer un compte en une seule fois. L'inscription **n'aboutit** qu'avec : identifiant (adresse électronique), mot de passe conforme, attestation « 15 ans ou plus », acceptation des CGU, **choix** du consentement aux données de forme (oui ou non) et classement des deux sports. À la fin, l'utilisateur est connecté et le profil facultatif lui est proposé (`ECR-CPT-04`).

## Accès et navigation

- Entrées : « Créer un compte » de la landing, lien depuis la connexion, redirection R-16.
- Sortie nominale : compte créé et connecté → `ECR-CPT-04` (profil facultatif proposé).
- Abandon : aucun compte créé, aucune donnée conservée (cas limite 3).

## Wireframe (mobile 360 px) — 4 étapes

```text
ÉTAPE 1/4 — Identifiants
┌────────────────────────────────────┐
│ ←  Créer un compte        1/4 ●○○○ │
├────────────────────────────────────┤
│ Adresse électronique               │
│ [ julien@exemple.re            ]   │
│ Elle sert d'identifiant et ne      │
│ pourra pas être modifiée.          │
│ Mot de passe                       │
│ [ ••••••••                 👁 ]   │
│ 8 caractères minimum               │
│ [         Continuer            ]   │
│ Déjà inscrit ? Se connecter        │
└────────────────────────────────────┘

ÉTAPE 2/4 — Âge et conditions
┌────────────────────────────────────┐
│ ←  Créer un compte        2/4 ●●○○ │
├────────────────────────────────────┤
│ ☐ J'atteste avoir 15 ans ou plus   │
│                                    │
│ ☐ J'accepte les conditions         │
│   d'utilisation  [Lire les CGU]    │
│ ┌────────────────────────────────┐ │
│ │ Aide à la décision indicative, │ │
│ │ ne remplace pas les bulletins  │ │
│ │ officiels.                     │ │
│ └────────────────────────────────┘ │
│ [         Continuer            ]   │
└────────────────────────────────────┘

ÉTAPE 3/4 — Données de forme physique
┌────────────────────────────────────┐
│ ←  Créer un compte        3/4 ●●●○ │
├────────────────────────────────────┤
│ Âge, poids, taille et VMA servent  │
│ à personnaliser temps de parcours, │
│ eau et nourriture. Ils sont        │
│ facultatifs.                       │
│ [Lire la politique de              │
│  confidentialité]                  │
│                                    │
│ ( ) J'accepte que ces données      │
│     soient enregistrées            │
│ ( ) Je refuse : valeurs par défaut │
│ ← aucun choix présélectionné       │
│ Vous pourrez changer d'avis dans   │
│ votre profil.                      │
│ [         Continuer            ]   │
└────────────────────────────────────┘

ÉTAPE 4/4 — Vos sports favoris
┌────────────────────────────────────┐
│ ←  Créer un compte        4/4 ●●●● │
├────────────────────────────────────┤
│ Classez vos deux sports. Ce        │
│ classement départage trail et      │
│ pêche quand leurs scores sont      │
│ équivalents.                       │
│  1. [≡ Trail          ]  ↑↓        │
│  2. [≡ Pêche          ]  ↑↓        │
│                                    │
│ [      Créer mon compte        ]   │
└────────────────────────────────────┘
```

## Contenu et validations

| Champ | Contrôle | Message d'erreur | Source |
|---|---|---|---|
| Adresse | Format ; non déjà utilisée | « Cet identifiant n'est pas disponible. » (sans autre info) | AC-4, cas limite 2 |
| Mot de passe | ≥ 8 caractères (proposition à valider) | Indique les critères attendus | `SPEC-AUTH-04` AC-5 |
| Attestation 15 ans | Obligatoire | Explique la limite d'âge | AC-3 |
| CGU | Obligatoire | « L'acceptation des CGU est obligatoire. » | AC-2, R-14 |
| Consentement | Choix obligatoire, **jamais pré-coché** ; refus accepté | — | `SPEC-AUTH-05` AC-1, AC-5 |
| Classement | Deux rangs distincts obligatoires | « Classez les deux sports. » | AC-8, `SPEC-AUTH-07` AC-2 |

## États

- Erreur de champ : message sous le champ, focus sur le premier champ en erreur.
- Erreur à la création (identifiant pris entre-temps) : retour à l'étape 1 avec le message.
- Sans connexion : écran d'indisponibilité (`ECR-TRANS-05`).
- Succès : connecté, puis `ECR-CPT-04`.

## Règles à respecter

- Les CGU et la politique s'ouvrent **sans perdre la saisie** (AC-9, cas limite 5) → `ECR-PUB-03`.
- Rien n'est créé avant « Créer mon compte » ; aucune donnée conservée en cas d'abandon (cas limite 3).
- Aucune donnée saisie stockée dans `localStorage`/`sessionStorage` entre les étapes : état en mémoire de la page (`ADR-006`, décision 2).
- Le mot de passe n'est jamais réaffiché après soumission (REQ-114).
- Pas de champ « position », « activité unique » ni autre donnée : profil limité aux 4 données et au classement (CDC §6, Q20, Q39).

## Notes de maquette

- Indicateur d'étapes ; bouton « Continuer » désactivé tant que l'étape est incomplète **et** message explicite au tap.
- Classement : glisser-déposer + flèches (accessibilité). Ordre initial à afficher sans être validé implicitement : l'utilisateur doit confirmer (cas limite 4).
- Le consentement en boutons radio sans valeur par défaut évite la case pré-cochée interdite.

## Recette

`CASE-AUTH-01` à `CASE-AUTH-08`, `CASE-AUTH-24`, `CASE-AUTH-27`, `CASE-AUTH-37`, `CASE-AUTH-38`, `CASE-AUTH-49`.

## Écarts et points ouverts

- Vérification des 15 ans par attestation déclarative : hypothèse « à confirmer avec le client » (`SPEC-AUTH-01`).
- Robustesse du mot de passe (8 caractères) : proposition à valider (`SPEC-AUTH-04`).
- Le découpage en 4 étapes est un choix d'ergonomie ; la spec impose seulement que tout soit recueilli dans le parcours de création.
