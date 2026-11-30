# ECR-TRAIL-05 — Validation du tracé et export GPX

**Statut Figma :** ✅ wireframe · ✅ maquette
**Conformité :** ✅ conforme
**Exigences :** REQ-011, REQ-110, REQ-109 ; R-09 ; contrainte 6
**Specs :** `SPEC-GPX-01`, `SPEC-GPX-02`, `SPEC-GPX-03`
**ADR :** `ADR-010` (GPX 1.1, simplification, validation XSD), `ADR-006`
**Version :** v1 (26/11/2026)

## Objectif

Valider **un** tracé (trajet choisi ou trajet conseillé), puis télécharger son fichier `.gpx` pour la montre ou le GPS. C'est la réponse de l'application aux zones sans réseau.

## Accès et navigation

- Entrée : « Valider ce tracé » sur `ECR-TRAIL-03` (onglet choisi ou conseillé).
- Sorties : téléchargement du fichier ; « Retour à l'itinéraire ».

## Wireframe (mobile 360 px)

```text
A — CONFIRMATION RENFORCÉE (si alerte, verdict non favorable ou vigilance)
┌────────────────────────────────────┐
│ Valider ce tracé ?                 │
├────────────────────────────────────┤
│ ● Verdict : À RISQUE               │
│ • Sentier S2 désactivé (radier)    │
│ • Alerte : travaux signalés (S1)   │
│ ⛔ Vigilance officielle majeure     │
│ Vous partez sous votre             │
│ responsabilité.                    │
│ [Annuler]   [Je confirme]          │
└────────────────────────────────────┘

B — TRACÉ VALIDÉ
┌────────────────────────────────────┐
│ ←  Tracé validé ✓                  │
├────────────────────────────────────┤
│ Trajet choisi                      │
│ La Possession → Mafate · A/R       │
│ Préparé le 26/11 à 07:20           │
│                                    │
│ [   ⬇ Télécharger le fichier .gpx ]│
│                                    │
│ Le fichier contient :              │
│ • le tracé aller puis retour       │
│ • les points d'eau (indicatifs)    │
│ • la mention « aide indicative »   │
│ Il ne contient ni vos données      │
│ personnelles ni de temps estimé.   │
│ Ni état des sentiers ni météo :    │
│ à vérifier avant de partir.        │
│                                    │
│ ⓘ Sans réseau sur le sentier,      │
│   l'application ne fonctionne pas :│
│   votre montre suit ce fichier.    │
│ › Comment importer sur ma montre ? │
└────────────────────────────────────┘

C — VALIDATION ANNULÉE
┌────────────────────────────────────┐
│ ⚠ La validation a été annulée :    │
│ le sentier S1 est désormais fermé. │
│ Aucun fichier n'a été produit.     │
│ [Revoir l'itinéraire]              │
└────────────────────────────────────┘
```

## Règles

| Règle | Comportement | Source |
|---|---|---|
| Un seul tracé validé | Choisi **ou** conseillé | `SPEC-GPX-01` AC-1 |
| Pas de téléchargement sans validation | Bouton absent tant que rien n'est validé | AC-2 |
| Confirmation renforcée | Sentier fermé/désactivé, verdict non favorable ou vigilance majeure → rappel des alertes et du verdict + confirmation | AC-3 |
| Toute modification annule | Modifier un trajet ou un critère invalide la validation | AC-4 |
| Relecture à la validation | Un trajet conseillé qui emprunte désormais un sentier désactivé ne peut pas être validé | AC-6 |
| Parcours proche | Se valide comme un trajet choisi | AC-5 |
| Contenu du fichier | Nom = départ + arrivée ; date et heure de préparation ; mention d'aide indicative (ni état des sentiers ni météo : à vérifier avant le départ) nommant les sentiers fermés/désactivés ; points d'eau avec avertissement R-09 ; altitudes du référentiel ; aucune donnée personnelle ni temps estimé | `SPEC-GPX-02` |
| Conformité | Fichier non conforme au schéma GPX 1.1 jamais remis : message d'erreur | `SPEC-GPX-03` AC-5 |

## États

- Génération en cours : bouton désactivé + « Préparation du fichier… ».
- Sans connexion : aucun fichier produit, message invitant à se reconnecter (`SPEC-GPX-02` AC-7).
- Erreur de conformité : « Le fichier n'a pas pu être produit » (sans fichier).
- Sentier devenu fermé depuis la validation : écran C (AC-8).

## Notes de maquette

- L'aide « Comment importer sur ma montre ? » est une page d'aide statique (non exigée, confort).
- Le récapitulatif ne réaffiche pas le temps estimé, absent du fichier par choix de la spec.

## Recette

`CASE-GPX-01` à `CASE-GPX-20`.

## Écarts et points ouverts

- Liste des appareils de test et tolérances de simplification : à fixer à la recette (`ADR-010`).
