# ECR-TRAIL-02 — Recherche d'itinéraire départ → arrivée (ex-« Liste des parcours avec filtres »)

**Statut Figma :** ✅ wireframe · ✅ maquette
**Conformité :** ⚠ adapté — le CDC prévoit une **recherche** qui construit **un** trajet choisi, pas un catalogue filtrable
**Exigences :** REQ-001, REQ-002, REQ-003, REQ-008 (filtres) ; R-01, R-16, R-18 ; contrainte 4
**Specs :** `SPEC-TRAIL-01`, `SPEC-TRAIL-02`, `SPEC-TRAIL-03`
**ADR :** `ADR-007` (routage), `ADR-006` (saisie possible par un point sur la carte)
**Version :** v2 (01/12/2026)

## Objectif

Saisir les critères d'une sortie à la journée, pour aujourd'hui, et lancer la construction du trajet choisi sur sentiers officiels balisés.

## Pourquoi l'écran demandé a été adapté

| Filtre demandé | Décision | Source |
|---|---|---|
| Distance | **Déplacé** vers le mode « par distance ou niveau » (`ECR-TRAIL-07`) | REQ-010, `SPEC-TRAIL-04` |
| D+ | **Conservé** : « dénivelé accepté », obligatoire dans ce mode | REQ-002, `SPEC-TRAIL-01` |
| Zone | **Retiré** comme filtre : le départ et l'arrivée définissent le secteur ; les zones météo sont calculées, pas choisies | R-03, REQ-108 |
| Créneau | **Remplacé** par l'heure de départ, pré-remplie avec l'heure courante | REQ-001 |
| Liste de résultats | **Remplacée** : un seul trajet choisi est construit (le plus court respectant les filtres, hypothèse) | `SPEC-TRAIL-02` cas limite 3 |
| (ajout) Aller simple / aller-retour | Obligatoire | REQ-002 |
| (ajout) Difficulté maximale | Facultative, échelle de cotation officielle | `SPEC-TRAIL-01` (hypothèse dérivée de REQ-008) |

## Accès et navigation

- Entrées : `ECR-TRAIL-01`, carte d'un parcours pilote (pré-remplie).
- Sorties : résultat → `ECR-TRAIL-03` ; aucun itinéraire → état « contrainte bloquante » (ci-dessous).

## Wireframe (mobile 360 px)

```text
FORMULAIRE
┌────────────────────────────────────┐
│ ←  Départ → arrivée                │
├────────────────────────────────────┤
│ Aujourd'hui, jeu. 26/11  (fixe)    │
│ Départ                             │
│ [ La Possession            ⌖ 🗺 ] │
│ Arrivée                            │
│ [ Mafate                   ⌖ 🗺 ] │
│ Heure de départ  [ 07:12 ]         │
│ Type de sortie                     │
│ ( • Aller simple ) ( Aller-retour )│
│ Dénivelé positif accepté *         │
│ [ 2500 ] m  (toute la sortie)      │
│ Difficulté maximale (facultatif)   │
│ [ Toutes ▾ ]                       │
│ [      Construire l'itinéraire  ]  │
└────────────────────────────────────┘

AUCUN ITINÉRAIRE VALIDE
┌────────────────────────────────────┐
│ ⚠ Aucun itinéraire ne respecte vos │
│ critères                           │
│ • Dénivelé accepté insuffisant :   │
│   1 800 m nécessaires (1 000 saisis)│
│ Parcours proche réalisable :       │
│ ┌────────────────────────────────┐ │
│ │ La Possession → … · 980 m D+   │ │
│ │ [Voir ce parcours]             │ │
│ └────────────────────────────────┘ │
│ [Modifier mes critères]            │
└────────────────────────────────────┘
```

## Validations

| Situation | Comportement | Source |
|---|---|---|
| Départ ou arrivée vide | Recherche bloquée, champ signalé | `SPEC-TRAIL-01` cas 1 |
| Départ = arrivée en aller simple | Message : choisir l'aller-retour ou une autre arrivée | cas 2 |
| Départ = arrivée en aller-retour | Message : choisir une autre arrivée ou la suggestion de trace | décision `P-14` des cases TRAIL |
| Heure modifiée antérieure à maintenant | Refus avec message (à valider) ; heure pré-remplie non modifiée remise à l'heure courante | cas 3, AC-1 |
| Dénivelé nul, négatif, non numérique | Refus avec message | cas 4 |
| Point hors de La Réunion | Refus | cas 6, contrainte 4 |
| Arrivée estimée après le coucher du soleil ou après minuit | Signalée sur le résultat, recherche non refusée | cas 8 (à valider) |

## États

- Recherche en cours : indicateur « Construction de l'itinéraire… ».
- Aucun itinéraire : **toutes** les contraintes bloquantes nommées + parcours proche ; sans parcours proche, message seul, **aucun tracé inventé** (`SPEC-TRAIL-03` AC-1 à AC-6).
- Sans connexion : `ECR-TRANS-05`.

## Règles à respecter

- Pas de sélecteur de date (R-18) ; un paramètre de date forcé est ramené au jour même.
- Seuls les sentiers du référentiel interne (R-01).

## Notes de maquette

- Saisie du lieu : nom de lieu, position actuelle (⌖) ou point sur la carte (🗺) — la forme exacte est **non définie** (`SPEC-TRAIL-01`) ; la maquette peut proposer les trois sans en imposer une.
- Le dénivelé porte sur **toute la sortie** (aller-retour compris), à rappeler sous le champ.

## Recette

`CASE-TRAIL-01` à `CASE-TRAIL-13`, `CASE-TRAIL-38` à `CASE-TRAIL-40`, `CASE-TRAIL-57`, `CASE-TRAIL-61`, `CASE-TRAIL-62`, `CASE-TRAIL-65`.

## Écarts et points ouverts

- Forme de saisie du départ et de l'arrivée, règle de rattachement d'un lieu à un sentier : non définies (`SPEC-TRAIL-01`).
- Un catalogue de parcours filtrable n'est demandé nulle part ; si le client le souhaite, c'est une évolution du CDC.
