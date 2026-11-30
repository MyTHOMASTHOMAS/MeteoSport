# ECR-CPT-05 — Profil et compte

**Statut Figma :** ✅ wireframe · ✅ maquette
**Conformité :** ⚠ adapté — « unités » et « notifications » retirés ; sous-écrans RGPD ajoutés
**Exigences :** REQ-015 à REQ-020, REQ-105, REQ-114 ; R-13, R-17 ; ZO-26
**Specs :** `SPEC-AUTH-01` (AC-10, AC-11), `SPEC-AUTH-02`, `SPEC-AUTH-05`, `SPEC-AUTH-06`, `SPEC-AUTH-07`, `SPEC-AUTH-09`, `SPEC-AUTH-10`, `SPEC-AUTH-11`, `SPEC-ARCH-06` (AC-3)
**ADR :** `ADR-004` (export JSON, suppression, rôles), `ADR-006` (purge locale)
**Version :** v1 (26/11/2026)

## Objectif

Regrouper tout ce qui concerne le compte : données de forme, consentement, classement des sports, mot de passe, documents, export, suppression, déconnexion, et l'accès à l'administration pour un compte qui en a le rôle.

## Pourquoi l'écran demandé a été adapté

| Élément demandé | Décision | Source |
|---|---|---|
| Unités | **Retiré** : aucune exigence ; unités fixes (km, m, km/h, °C, L). | CDC muet |
| Notifications | **Retiré** : aucune notification n'est demandée ; les alertes s'affichent sur les pages concernées. Voir `ECR-TRANS-04`. | REQ-026, R-11 |
| Modifier l'adresse | **Non proposé** : identifiant non modifiable en v1. | `SPEC-AUTH-01` AC-10 |

## Accès et navigation

- Onglet « Compte » de la barre de navigation.
- Sous-écrans : 5a Données de forme · 5b Classement · 5c Mot de passe · 5d Mes données (export) · 5e Supprimer mon compte · documents → `ECR-PUB-03` · Administration → `ECR-ADM-01` (entrée de l'espace, rôle administrateur seulement).

## Wireframe (mobile 360 px)

```text
ÉCRAN PRINCIPAL
┌────────────────────────────────────┐
│ Compte                             │
├────────────────────────────────────┤
│ julien@exemple.re  (non modifiable)│
├────────────────────────────────────┤
│ DONNÉES DE FORME                   │
│ Âge     34 ans        saisie       │
│ Poids   —             par défaut ⚠ │
│ Taille  178 cm        saisie       │
│ VMA     14 km/h       saisie       │
│ Niveau déduit : palier « … »       │
│ [Modifier]                         │
│ Consentement : accordé le 24/11    │
│ [Retirer mon consentement]         │
├────────────────────────────────────┤
│ SPORTS FAVORIS   1. Trail 2. Pêche │
│ [Modifier le classement]           │
├────────────────────────────────────┤
│ SÉCURITÉ                           │
│ › Changer mon mot de passe         │
├────────────────────────────────────┤
│ DOCUMENTS                          │
│ › Conditions d'utilisation         │
│ › Politique de confidentialité     │
├────────────────────────────────────┤
│ MES DONNÉES                        │
│ › Télécharger mes données (JSON)   │
│ › Supprimer mon compte             │
├────────────────────────────────────┤
│ › Installer l'application          │ ← aide, voir ECR-TRANS-06
├────────────────────────────────────┤
│ › Administration      (rôle admin) │
├────────────────────────────────────┤
│ [        Se déconnecter        ]   │
└────────────────────────────────────┘

5a — DONNÉES DE FORME : RETRAIT DU CONSENTEMENT (confirmation)
┌────────────────────────────────────┐
│ Retirer votre consentement ?       │
│ Votre âge, poids, taille et VMA    │
│ seront effacés. Les calculs        │
│ utiliseront les valeurs par défaut.│
│ Votre compte et votre classement   │
│ sont conservés.                    │
│ [Annuler]        [Retirer]         │
└────────────────────────────────────┘

5c — CHANGER LE MOT DE PASSE
┌────────────────────────────────────┐
│ Mot de passe actuel  [        👁]  │
│ Nouveau mot de passe [        👁]  │
│ 8 caractères minimum               │
│ [        Enregistrer           ]   │
└────────────────────────────────────┘

5e — SUPPRIMER MON COMPTE
┌────────────────────────────────────┐
│ Supprimer définitivement votre     │
│ compte ?                           │
│ Toutes vos données seront effacées │
│ et vous serez déconnecté de tous   │
│ vos appareils.                     │
│ › Télécharger mes données avant    │
│ Mot de passe  [            👁]     │
│ [Annuler]   [Supprimer mon compte] │
└────────────────────────────────────┘
```

## États et règles par sous-écran

| Sous-écran | Règle | Source |
|---|---|---|
| Données de forme | Chaque donnée indique « saisie » ou « par défaut » | `SPEC-AUTH-06` AC-4 |
| Sans consentement | Champs non disponibles + « Donner mon consentement » (non pré-coché) | `SPEC-AUTH-05` AC-2, AC-6 |
| Effacer une donnée | Ne retire pas le consentement | `SPEC-AUTH-05` cas 8 |
| Retrait du consentement | Efface les 4 données ; conserve compte, attestation, classement ; date enregistrée | `SPEC-AUTH-05` AC-3, AC-4 |
| Classement | Rangs uniques | `SPEC-AUTH-07` AC-2 |
| Mot de passe | Actuel obligatoire ; erreurs répétées comptent pour le blocage ; reste connecté | `SPEC-AUTH-11` |
| Export | Fichier lisible et standard (JSON, `ADR-004`) ; jamais le mot de passe ; données non renseignées marquées comme telles | `SPEC-AUTH-09` |
| Suppression | Confirmation par mot de passe ; refusée pendant un blocage avec le message neutre ; compte administrateur non supprimable depuis l'interface | `SPEC-AUTH-10`, `ADR-004` |
| Déconnexion | Purge locale puis retour à `ECR-CPT-02` | `SPEC-AUTH-02` AC-7, `ADR-006` |

## Notes de maquette

- Les actions destructrices (retrait, suppression) en style « danger » et toujours derrière une confirmation.
- Le lien « Administration » n'apparaît que pour le rôle administrateur ; le contrôle réel est fait côté serveur (`ADR-004`).
- Compte portant le rôle administrateur : « Supprimer mon compte » est remplacé par « Ce compte administrateur ne peut pas être supprimé ici ; contactez l'équipe » (`ADR-004`).

## Recette

`CASE-AUTH-12`, `CASE-AUTH-13`, `CASE-AUTH-29` à `CASE-AUTH-39`, `CASE-AUTH-41` à `CASE-AUTH-48`, `CASE-AUTH-50` à `CASE-AUTH-60`, `CASE-ARCH-22`.

## Écarts et points ouverts

- Durée de conservation (ZO-26) : la suppression est immédiate et définitive en attendant (`SPEC-AUTH-10`).
- Format d'export : JSON retenu par `ADR-004`.
