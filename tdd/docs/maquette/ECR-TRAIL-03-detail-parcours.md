# ECR-TRAIL-03 — Détail d'un itinéraire : météo par zone, état des sentiers, verdict

**Statut Figma :** ✅ wireframe · ✅ maquette
**Conformité :** ✅ conforme — maquette refaite le 30/11/2026 ; les points ouverts de la fiche restent à trancher
**Exigences :** REQ-002 à REQ-009, REQ-012 à REQ-014, REQ-026, REQ-029, REQ-031, REQ-103, REQ-104 ; R-02, R-03, R-04, R-07, R-09, R-11, R-17, R-19, R-20
**Specs :** `SPEC-TRAIL-02`, `-05`, `-06`, `-07`, `-08` ; `SPEC-METEO-03`, `-04`, `-06` ; `SPEC-CALC-01` à `-07`
**ADR :** `ADR-006` (carte Leaflet), `ADR-008` (calculs déterministes), `ADR-009` (explications)
**Version :** v2 (01/12/2026)

## Objectif

Afficher le **trajet choisi** et, si un sentier est désactivé, le **trajet conseillé à côté**, avec pour chacun : sentiers et état daté, difficulté, temps et heures de passage, météo de chaque zone à l'heure de passage, verdict et critères, explication, équipement, eau et nourriture, points d'eau, alertes. Point de départ de la validation et de l'export GPX.

## Accès et navigation

- Entrées : `ECR-TRAIL-02`, `ECR-TRAIL-07`.
- Sorties : carte plein écran → `ECR-TRAIL-04` ; « Valider ce tracé » → `ECR-TRAIL-05` ; « Modifier » → retour aux critères ; « Ajuster » (remplacer un sentier) ; tap sur un sentier → fiche sentier en panneau (voir « Fiche sentier »).

## Wireframe (mobile 360 px)

```text
┌────────────────────────────────────┐
│ ←  La Possession → Mafate   [Modifier]│
│ Aujourd'hui · départ 07:12 · A/R   │
├────────────────────────────────────┤
│ [ Trajet choisi ] [ Trajet conseillé ]│ ← onglets si conseillé affiché
├────────────────────────────────────┤
│ ┌──────── carte (hauteur fixe) ──┐ │
│ │ tracé + états + points d'eau   │ │
│ │                    [⤢ plein écran]│
│ └────────────────────────────────┘ │
├────────────────────────────────────┤
│ ⛔ Vigilance officielle majeure    │ ← alerte prioritaire si R-19
│ VERDICT                            │
│ ┌────────────────────────────────┐ │
│ │ ● À RISQUE                     │ │
│ │ • Vigilance officielle majeure │ │
│ │   sur le secteur               │ │
│ │ • Pluie 12 mm/h — zone Cirque  │ │
│ │   de Mafate, 10h, aller et     │ │
│ │   retour                       │ │
│ │ • S2, règle « radier           │ │
│ │   submersible » (pluie         │ │
│ │   récente) — zone Cirque de    │ │
│ │   Mafate, 10:05 (aller) et     │ │
│ │   10:44 (retour)               │ │
│ │ [Pourquoi ?] → explication     │ │
│ └────────────────────────────────┘ │
├────────────────────────────────────┤
│ 24,6 km · 1 950 m D+ · ~6 h 40     │
│ Difficulté : difficile             │
│ (déduite de la cotation officielle │
│  la plus élevée des sentiers)      │
│ ⚠ VMA non renseignée : allure par  │
│   défaut utilisée                  │
├────────────────────────────────────┤
│ SENTIERS (ordre du parcours)       │
│ 1 Sentier S1   ● ouvert            │
│   moyen · ONF 26/11 06:00          │
│   07:12–10:05 · zone La Possession │
│   7 h : 21 °C · vent 15 km/h · 0 mm│
│   8 h, 9 h, 10 h : une par heure   │
│   prévision du 26/11 05:00         │
│   ⚠ Alerte : travaux signalés      │
│   (l'état reste « ouvert »)        │
│ 2 Sentier S2   ⛔ désactivé (règle │
│   « radier submersible »)          │
│   10:05 aller, 10:44 retour        │
│   prévision du 26/11 05:00         │
│ 3 Sentier S6   ? inconnu — source  │
│   indisponible (secteur Cirque de  │
│   Mafate). Vérifiez l'état avant   │
│   de partir.                       │
│ Retour : S6 10:32, S2 10:44,       │
│ S1 11:00–13:52 (météo propre)      │
├────────────────────────────────────┤
│ TRAJET CONSEILLÉ                   │
│ Roche Écrite — évite S2 (radier)   │
│ Verdict : ● À RISQUE               │
│ [Voir le trajet conseillé]         │
├────────────────────────────────────┤
│ À EMPORTER                         │
│ Eau 3,2 L · Nourriture …           │
│ ⚠ Poids par défaut utilisé         │
│ Équipement : veste de pluie (pluie │
│ zone Mafate 10h), casquette, …     │
├────────────────────────────────────┤
│ POINTS D'EAU (indicatif)           │
│ ⚠ Disponibilité variable : emportez│
│ toute votre réserve d'eau.         │
│ • Point d'eau X — km 8,2           │
├────────────────────────────────────┤
│ PRÉVISIONS 3 JOURS PAR ZONE        │
│ [Auj.] [Demain] [Après-demain]     │
│ zone · heure par heure / par jour  │
├────────────────────────────────────┤
│ [      Valider ce tracé         ]  │ ← sticky
└────────────────────────────────────┘
```

## Contenu

| Bloc | Contenu obligatoire | Source |
|---|---|---|
| Verdict | Favorable / défavorable / à risque ; chaque critère avec zone, heure, passage aller/retour ; hors panel pilote : « indicatif, sentier non calibré » ; donnée manquante : critère « non évaluable » et « verdict incomplet » (au moins défavorable) | `SPEC-CALC-06` AC-1 à AC-7 |
| Alerte prioritaire | Vigilance officielle majeure : en tête, aucun verdict « favorable » | R-19, `SPEC-CALC-06` AC-5 |
| Explication | Texte courant reprenant le verdict et les critères ; pour le conseillé : sentiers évités et motif | REQ-009, `SPEC-CALC-07` |
| Résumé | Distance, D+, temps estimé (somme des tronçons), avertissement « valeur par défaut » si VMA absente | `SPEC-CALC-01` |
| Difficulté | Cotation officielle par sentier + difficulté globale « déduite » ; « cotation non renseignée » si absente | `SPEC-TRAIL-06` |
| Sentiers | Ordre du parcours ; état ouvert / fermé / désactivé par une règle de sécurité / inconnu — source indisponible ; **date** de l'information ; alertes R-11 en cours | `SPEC-TRAIL-05` |
| Météo par tronçon | Prévision de la zone à l'heure de passage ; une prévision par créneau traversé ; aller et retour séparés ; date de la prévision | `SPEC-METEO-04` |
| Trajet conseillé | Bloc avec son **verdict** sur l'écran du trajet choisi (décision `P-10` des cases TRAIL) et onglet détaillé, dès qu'un sentier du panel pilote est désactivé ; sinon messages « trajet conseillé non disponible pour ce parcours » ou « aucun trajet conseillé disponible » | `SPEC-TRAIL-07` |
| À emporter | Eau et nourriture (règles fixes) ; avertissement nommant chaque valeur par défaut ; équipement avec son motif, sans doublon | `SPEC-CALC-03`, `-04` |
| Points d'eau | Position, date de la source, avertissement R-09 **toujours**, y compris quand il n'y en a pas | `SPEC-CALC-05` |
| Prévisions 3 jours | Jour même au surlendemain, heure par heure et par jour, par zone de l'itinéraire ; heures passées du jour non affichées | `SPEC-METEO-03` |

### Fiche sentier (panneau)

Tap sur un sentier : nom, cotation officielle, état et date, source (automatique ou forçage administrateur avec sa date), règles déclenchées ou non évaluables, alertes en cours. Ce panneau tient lieu de « page de sentier » exigée par REQ-026 ; l'affichage des alertes en cours y suit `SPEC-TRAIL-08` (AC-1 à AC-4).

## États

| Situation | Affichage | Source |
|---|---|---|
| Aucun sentier désactivé | Pas de trajet conseillé, pas de message | `SPEC-TRAIL-07` AC-5 |
| Sentier désactivé hors panel | « Trajet conseillé non disponible pour ce parcours » | AC-4 |
| Aucun candidat | « Aucun trajet conseillé disponible » ; aucun tracé inventé | AC-6 |
| État inconnu / règle non évaluable | Message nommant le sentier et son secteur, invitation à vérifier ; pas de trajet conseillé pour ce seul motif | `SPEC-TRAIL-05` AC-4, `SPEC-TRAIL-07` AC-8 |
| Source météo indisponible ou périmée | Message nommant la **zone** (ou « hors des zones météo couvertes ») ; les autres zones restent affichées | `SPEC-METEO-06` AC-2 à AC-6 |
| Passage hors période couverte | « Prévision indisponible » pour ce tronçon | `SPEC-METEO-04` AC-3 |
| Après ajustement | Tout est recalculé (état, difficulté, heures, météo, verdict, conseillé, quantités, équipement) | `SPEC-TRAIL-02` AC-4 |

## Règles à respecter

- **Jamais d'autre horaire de départ proposé** (R-04, `SPEC-TRAIL-07` AC-7) : pas de « partez plutôt à 6 h ».
- **Aucun historique météo affiché** (pluie récente = critère interne, R-10, `SPEC-METEO-05` AC-4).
- **Aucune valeur inventée** : jamais de « — °C » rempli par une zone voisine (`SPEC-METEO-02` AC-4).
- Les quantités ne sont jamais réduites par les points d'eau (`SPEC-CALC-03` AC-5).
- Une alerte R-11 ne change pas l'état du sentier (« ouvert » + alerte).

## Notes de maquette

- Code couleur du verdict et des états **doublé d'un pictogramme et d'un libellé** (pas d'information portée par la couleur seule).
- La carte a une hauteur fixe pour que le défilement de la page reste possible (`ADR-006`).
- Bouton « Valider ce tracé » collant en bas ; sur l'onglet conseillé il valide le trajet conseillé.

## Recette

`CASE-TRAIL-05`, `-08`, `-09`, `-18` à `-32`, `-34` à `-37`, `-43` à `-50`, `-53` à `-56`, `-58` à `-61`, `-63`, `-64`, `-68` à `-77` ; `CASE-METEO-11` à `-18`, `-25` à `-34` ; `CASE-CALC-01` à `-31`.

## Écarts et points ouverts

- Ajustement du trajet : forme non définie (`SPEC-TRAIL-02`).
- « Page de sentier » (REQ-026) : domaine porteur **tranché** (`TRAIL`) et affichage des alertes en cours défini par `SPEC-TRAIL-08`. Restent ouverts : le contenu hors alertes, non défini par la spec (celui du panneau est une proposition), et l'accès à la page de **chaque** sentier du référentiel (AC-1), car le panneau ne s'ouvre que depuis un itinéraire.
