# ECR-TRANS-06 — Installation de l'application (écran d'accueil)

**Statut Figma :** ✅ wireframe · ✅ maquette
**Conformité :** ✅ conforme
**Exigences :** REQ-101 ; contrainte 5
**Specs :** — (`SPEC-ARCH-nn` non rédigée ; décisions portées par `ADR-006`)
**ADR :** `ADR-006` (manifeste, `vite-plugin-pwa`, bouton seulement sur `beforeinstallprompt`, aide pour iOS et Firefox)
**Version :** v1 (26/11/2026)

## Objectif

Proposer l'installation sur l'écran d'accueil **sur les navigateurs qui le permettent**, sans la rendre obligatoire, et sans laisser croire qu'elle permet un usage hors ligne.

## Accès et navigation

- Bandeau discret affiché après connexion, sur l'accueil « Aujourd'hui », **uniquement** si le navigateur émet `beforeinstallprompt` (Chromium).
- Entrée permanente : `ECR-CPT-05` › « Installer l'application » (aide selon le navigateur).

## Wireframe (mobile 360 px)

```text
A — CHROMIUM (bouton natif disponible)
┌────────────────────────────────────┐
│ ⤓ Ajoutez l'application à votre    │
│   écran d'accueil pour l'ouvrir    │
│   plus vite.                       │
│   Une connexion internet reste     │
│   nécessaire.                      │
│   [Installer]          [Plus tard] │
└────────────────────────────────────┘
→ « Installer » ouvre l'invite du navigateur.

B — iOS SAFARI / FIREFOX (aide)
┌────────────────────────────────────┐
│ ←  Installer l'application         │
├────────────────────────────────────┤
│ Sur iPhone (Safari) :              │
│ 1. Touchez [⎋ Partager]            │
│ 2. « Sur l'écran d'accueil »       │
│ Sur Firefox (Android) :            │
│ 1. Menu ⋮                          │
│ 2. « Installer »                   │
│                                    │
│ ⓘ L'application installée          │
│   nécessite toujours une connexion │
│   internet.                        │
└────────────────────────────────────┘
```

## Règles à respecter

- Bouton « Installer » **jamais affiché** sans `beforeinstallprompt` (`ADR-006`).
- « Plus tard » masque le bandeau pour la session ; le choix n'est **pas** stocké avec des données du compte (`ADR-006`, décision 2). Un indicateur technique non personnel est acceptable ; à défaut, le bandeau réapparaît à la session suivante.
- Mention obligatoire : **connexion requise** même installée (REQ-109, CR-001/Q27).
- Pas d'invite sur la landing ni pendant l'inscription.

## Notes de maquette

- Prévoir les icônes du manifeste : 192 px, 512 px, `maskable`, `apple-touch-icon` (`ADR-006`), couleurs de thème et de fond.
- Rendu `display: standalone` : vérifier la barre d'état et l'encoche.

## Recette

Installation sur les navigateurs compatibles par l'équipe, hors démo client (REQ-101).

## Écarts et points ouverts

- La démo en HTTP sur réseau local exige le réglage « origine sécurisée » du navigateur du téléphone, sinon pas de Service Worker ni d'installation (`ADR-006`, `ADR-004`).
