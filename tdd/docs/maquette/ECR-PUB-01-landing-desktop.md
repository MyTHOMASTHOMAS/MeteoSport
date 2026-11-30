# ECR-PUB-01 — Landing desktop

**Statut Figma :** ✅ wireframe · ✅ maquette
**Conformité :** ⚠ adapté — page hors session à valider à la recette
**Exigences :** REQ-101, REQ-015, R-14, R-16 ; objectif 7 (démo locale, REQ-111)
**Specs :** `SPEC-AUTH-01`, `SPEC-AUTH-02` (pages accessibles sans session)
**ADR :** `ADR-001` (frontend servi par Nginx en local), `ADR-006` (mobile-first, installation)
**Version :** v1 (26/11/2026)

## Objectif

Présenter l'application à un visiteur sans compte et l'amener à **créer un compte** ou à **se connecter**. La landing ne montre aucune donnée de l'application : toute consultation exige un compte (R-16).

## Accès et navigation

- Entrée : URL racine pour un visiteur sans session. Un utilisateur connecté est redirigé vers l'accueil « Aujourd'hui » (`ECR-TRANS-01`).
- Sorties : « Créer un compte » → `ECR-CPT-01` ; « Se connecter » → `ECR-CPT-02` ; pied de page → `ECR-PUB-03`.

## Wireframe (desktop 1440 px)

```text
┌──────────────────────────────────────────────────────────────────────┐
│ [Logo] Sentier & Marée (provisoire)          [Se connecter] [Créer un compte] │
├──────────────────────────────────────────────────────────────────────┤
│  HÉRO                                                                │
│  « Trail ou pêche : décidez où et quand sortir, selon la météo        │
│    de chaque zone de La Réunion. »                                    │
│  [ Créer un compte ]   Déjà inscrit ? Se connecter                    │
│                                         [ visuel illustratif, pas de  │
│                                           données réelles ]           │
├──────────────────────────────────────────────────────────────────────┤
│  3 BLOCS « CE QUE FAIT L'APPLICATION »                               │
│  [Trail]                 [Pêche]                  [Aujourd'hui]       │
│  Météo par zone à        Spots aux meilleures     Trail ou pêche ?    │
│  l'heure de passage,     conditions pour votre    Score comparatif    │
│  état des sentiers,      créneau, alertes         justifié            │
│  trajet conseillé, GPX   réglementaires                               │
├──────────────────────────────────────────────────────────────────────┤
│  BANDEAU « SUR LE TERRAIN »                                          │
│  Pas de réseau en montagne ? Téléchargez votre tracé .gpx            │
│  pour votre montre ou votre GPS avant de partir.                     │
├──────────────────────────────────────────────────────────────────────┤
│  AVERTISSEMENT : aide à la décision indicative, ne remplace pas       │
│  les bulletins officiels.                                            │
├──────────────────────────────────────────────────────────────────────┤
│  Pied : Mentions légales · CGU · Confidentialité                     │
└──────────────────────────────────────────────────────────────────────┘
```

## Contenu

| Zone | Contenu | Source |
|---|---|---|
| En-tête | Logo, « Se connecter », « Créer un compte » | R-16, REQ-015 |
| Héro | Promesse, appel principal « Créer un compte » | objectifs 1, 5, 6 |
| Blocs | Trail, Pêche, Aujourd'hui (comparateur) | REQ-001 à REQ-011, REQ-024, REQ-028 |
| Bandeau terrain | Le `.gpx` prend le relais en zone sans réseau | contrainte 6, REQ-011 |
| Avertissement | Aide indicative, ne remplace pas les bulletins officiels | R-14 |
| Pied | Liens `ECR-PUB-03` | REQ-018, REQ-020 |

## États

- Nominal uniquement (page statique).
- Sans connexion : écran d'indisponibilité (`ECR-TRANS-05`) si la coquille PWA est installée ; sinon page d'erreur du navigateur (`ADR-006`).

## Règles à respecter

- **Aucune donnée réelle** : ni météo, ni état de sentier, ni spot. Les visuels sont illustratifs et marqués comme tels (R-16).
- Ne pas promettre ce qui est hors périmètre : pas de « hors ligne », pas de « carte des zones réglementées », pas de « notifications », pas de « autres sports », pas d'« historique de sorties » (CDC §6).
- Pas d'appel « Installer l'application » ici : l'invite d'installation suit `ECR-TRANS-06`.

## Notes de maquette

- Desktop = déclinaison secondaire : l'application est orientée mobile (contrainte 5). Largeur de contenu max conseillée ~1200 px.
- Nom de marque et visuels provisoires.

## Recette

- `CASE-AUTH-11` (aucune page fonctionnelle sans session) : la landing ne doit exposer aucune route `/api`.

## Écarts et points ouverts

- **Landing accessible sans session** : `SPEC-AUTH-02` ne liste comme pages sans session que connexion, inscription, réinitialisation, et CGU et politique **dans le parcours d'inscription** (« Ce qui n'est pas défini », 25/11/2026). Une page de présentation statique, sans donnée, et l'accès aux documents depuis son pied de page sont une **hypothèse à valider à la recette** (voir `ECR-PUB-03`).
- Le CDC ne demande pas de site d'acquisition : la démonstration se fait **en local**, sans mise en ligne publique (REQ-111, contrainte 8).
