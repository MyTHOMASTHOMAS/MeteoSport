# Écrans — wireframes et maquettes — MeteoSport

Une fiche `.md` par écran, alignée sur le CDC v1.3 (`tdd/docs/cdc/cahier-des-charges-v1.md`), le CR-001 (`tdd/docs/cr/cr-001.md`), les specs (`tdd/specs/`) et les ADR (`tdd/docs/adr/`).
Fichier Figma : pages « Maquette » et « Wireframes ». Nom de marque « Sentier & Marée » et données affichées : **provisoires**.

**Version :** v1 (26/11/2026)

## Légende

| Conformité | Sens |
|---|---|
| ✅ conforme | Écran prévu par le CDC et les specs, à produire tel que décrit |
| ⚠ adapté | Écran demandé, modifié pour respecter le CDC (la fiche dit quoi et pourquoi) ; ou écran non couvert, à arbitrer |
| ⛔ hors périmètre | Écran contraire au CDC ou aux ADR : **ne pas maquetter** ; la fiche explique et indique ce qui couvre le besoin |

Statut Figma : ✅ fait · 🟡 wireframe seul · ⬜ à produire.

## Index

### 1. Site public

| Code | Écran | Figma | Conformité |
|---|---|---|---|
| [ECR-PUB-01](./ECR-PUB-01-landing-desktop.md) | Landing desktop | ✅ maquette · 🟡 wireframe | ⚠ page sans session à valider |
| [ECR-PUB-02](./ECR-PUB-02-landing-mobile.md) | Landing mobile | ✅ maquette · ⬜ wireframe | ⚠ idem |
| [ECR-PUB-03](./ECR-PUB-03-mentions-cgu-confidentialite.md) | Mentions légales, CGU, confidentialité | ⬜ | ✅ (mentions légales hors CDC) |

### 2. Compte

| Code | Écran | Figma | Conformité |
|---|---|---|---|
| [ECR-CPT-01](./ECR-CPT-01-inscription.md) | Inscription (4 étapes) | ⬜ | ✅ |
| [ECR-CPT-02](./ECR-CPT-02-connexion.md) | Connexion (utilisateurs **et** administrateur) | ⬜ | ✅ |
| [ECR-CPT-03](./ECR-CPT-03-mot-de-passe-oublie.md) | Mot de passe oublié + nouveau mot de passe | ⬜ | ✅ |
| [ECR-CPT-04](./ECR-CPT-04-onboarding-profil.md) | Onboarding : profil facultatif | ⬜ | ⚠ activité et position retirées |
| [ECR-CPT-05](./ECR-CPT-05-profil-reglages.md) | Profil et compte (consentement, export, suppression…) | ⬜ | ⚠ unités et notifications retirées |

### 3. Trail

| Code | Écran | Figma | Conformité |
|---|---|---|---|
| [ECR-TRAIL-01](./ECR-TRAIL-01-accueil-trail.md) | Accueil Trail | ✅ maquette · 🟡 wireframe | ⚠ maquette à vérifier |
| [ECR-TRAIL-02](./ECR-TRAIL-02-recherche-parcours.md) | Recherche départ → arrivée (ex-liste avec filtres) | ⬜ | ⚠ recherche, pas catalogue |
| [ECR-TRAIL-03](./ECR-TRAIL-03-detail-parcours.md) | Détail d'itinéraire : météo, état, verdict, conseillé | ✅ maquette · 🟡 wireframe | ⚠ à compléter |
| [ECR-TRAIL-04](./ECR-TRAIL-04-carte-plein-ecran.md) | Carte plein écran | ⬜ | ✅ connectée uniquement |
| [ECR-TRAIL-05](./ECR-TRAIL-05-export-gpx.md) | Validation du tracé et export GPX | ⬜ | ✅ |
| [ECR-TRAIL-06](./ECR-TRAIL-06-parcours-hors-ligne.md) | Parcours enregistré hors ligne | ⬜ | ⛔ |
| [ECR-TRAIL-07](./ECR-TRAIL-07-suggestion-trace.md) | Suggestion de trace par distance ou niveau | ⬜ | ✅ (REQ-010 Must) |

### 4. Pêche

| Code | Écran | Figma | Conformité |
|---|---|---|---|
| [ECR-PECHE-01](./ECR-PECHE-01-accueil-peche.md) | Accueil Pêche (créneau, départ) | ✅ maquette · 🟡 wireframe | ⚠ maquette à vérifier |
| [ECR-PECHE-02](./ECR-PECHE-02-recommandation-spots.md) | Spots recommandés (ex-liste avec filtres) | ⬜ | ⚠ sans filtre de technique |
| [ECR-PECHE-03](./ECR-PECHE-03-detail-spot.md) | Détail d'un spot | ✅ maquette · 🟡 wireframe | ⚠ requin = alerte, pas indicateur |
| [ECR-PECHE-04](./ECR-PECHE-04-carte-spots.md) | Carte des spots (ex-carte des périmètres) | ⬜ | ⛔ périmètres · ⚠ positions |

### 5. Transverse

| Code | Écran | Figma | Conformité |
|---|---|---|---|
| [ECR-TRANS-01](./ECR-TRANS-01-aujourdhui-comparateur.md) | « Que voulez-vous faire aujourd'hui ? » | **ajouté** | ✅ (REQ-028 Must) |
| [ECR-TRANS-02](./ECR-TRANS-02-meteo-par-zone.md) | Onglet Météo par zone | ⬜ | ⚠ non couvert, à arbitrer |
| [ECR-TRANS-03](./ECR-TRANS-03-mes-sorties.md) | Mes sorties | ⬜ | ⛔ |
| [ECR-TRANS-04](./ECR-TRANS-04-alertes-notifications.md) | Centre d'alertes et notifications | ⬜ | ⛔ notifications · ⚠ liste |
| [ECR-TRANS-05](./ECR-TRANS-05-etats-vides-erreurs-hors-ligne.md) | États vides, erreurs, hors connexion | ⬜ | ✅ |
| [ECR-TRANS-06](./ECR-TRANS-06-installation-pwa.md) | Installation de l'application | ⬜ | ✅ |

### 6. Administration

| Code | Écran | Figma | Conformité |
|---|---|---|---|
| [ECR-ADM-01](./ECR-ADM-01-connexion-admin.md) | Connexion admin → entrée de l'espace | ⬜ | ⚠ pas d'écran séparé |
| [ECR-ADM-02](./ECR-ADM-02-etat-sentiers.md) | État des sentiers | 🟡 wireframe | ✅ |
| [ECR-ADM-03](./ECR-ADM-03-fiche-sentier.md) | Fiche sentier et historique | ⬜ | ✅ |
| [ECR-ADM-04](./ECR-ADM-04-alertes.md) | Alertes (sentiers et spots) | 🟡 wireframe | ⚠ toutes alertes, pas que littorales |
| [ECR-ADM-05](./ECR-ADM-05-gestion-spots.md) | Gestion des spots | ⬜ | ⛔ |
| [ECR-ADM-06](./ECR-ADM-06-gestion-parcours-zones.md) | Gestion des parcours et zones | ⬜ | ⛔ |
| [ECR-ADM-07](./ECR-ADM-07-supervision-sources.md) | Supervision des sources | ⬜ | ⛔ |

**Bilan :** 32 fiches — 12 ✅ conformes, 13 ⚠ adaptées ou à arbitrer, 7 ⛔ à ne pas maquetter (dont 1 adaptable : `ECR-PECHE-04`).

## Navigation

```text
Visiteur ── Landing (PUB-01/02) ──┬─ Inscription (CPT-01) ─ Profil facultatif (CPT-04) ─┐
                                  └─ Connexion (CPT-02) ─┬───────────────────────────────┤
                                     Mdp oublié (CPT-03) ┘                               ▼
Barre d'onglets : [Aujourd'hui TRANS-01] [Trail] [Pêche] [Compte CPT-05]
  Trail : TRAIL-01 ─┬─ TRAIL-02 (départ→arrivée) ─┐
                    └─ TRAIL-07 (distance/niveau) ┴─ TRAIL-03 ─┬─ TRAIL-04 (carte)
                                                               └─ TRAIL-05 (valider, .gpx)
  Pêche : PECHE-01 ─ PECHE-02 ─┬─ PECHE-03
                               └─ PECHE-04 (positions)
  Compte : CPT-05 ─┬─ PUB-03 (CGU, confidentialité)
                   ├─ TRANS-06 (installer)
                   └─ Administration (rôle admin) : ADM-02 ─ ADM-03 ; ADM-04
Partout : TRANS-05 (hors connexion, service indisponible, source indisponible)
```

## Règles communes à tous les écrans

| Règle | Source |
|---|---|
| Toute page fonctionnelle exige un compte connecté | R-16, `SPEC-AUTH-02` |
| Recherche et recommandation pour **aujourd'hui** seulement ; prévisions consultables sur 3 jours | R-18 |
| Chaque donnée externe affichée porte sa **date de mise à jour** | REQ-104, `SPEC-METEO-06` AC-1 |
| Donnée indisponible ou périmée : message qui **nomme** la zone, le spot ou le sentier ; **aucune valeur inventée** | R-07, REQ-103, `SPEC-METEO-06` |
| Pas de connexion ≠ source en panne ≠ service arrêté : trois affichages | `ADR-006`, `SPEC-METEO-06` AC-7 |
| Aucun mode hors ligne ; aucune donnée du compte stockée sur l'appareil | REQ-109, `ADR-006` |
| Alertes administrateur affichées sur la page de l'activité et dans toute recommandation qui la propose | REQ-026, R-11 |
| Valeur par défaut utilisée → l'utilisateur est averti | R-17 |
| Mobile d'abord ; zones tactiles ≥ 44 px ; zoom non bloqué ; information jamais portée par la couleur seule | REQ-101, `ADR-006` |
| Cartes : Leaflet, Plan IGN v2 (OpenStreetMap en secours), attribution visible ; aucune zone réglementée en mer | `ADR-006`, CDC §6 |
| Vocabulaire des états de sentier : ouvert · fermé · désactivé par une règle de sécurité · inconnu — source indisponible | REQ-004, `SPEC-TRAIL-05` |
| Vocabulaire du verdict : favorable · défavorable · à risque (+ « indicatif, sentier non calibré », « verdict incomplet ») | R-19, `SPEC-CALC-06` |

## Priorité de production

1. `ECR-CPT-01`, `-02`, `-03`, `-04` (derrière le bouton principal de la landing) et `ECR-TRANS-01` (accueil après connexion).
2. `ECR-TRAIL-02`, `ECR-TRAIL-07`, `ECR-PECHE-02` (lien entre accueils et détails) ; revue des maquettes existantes `ECR-TRAIL-01`, `-03`, `ECR-PECHE-01`, `-03` avec les règles de leurs fiches.
3. `ECR-TRAIL-04`, `ECR-TRAIL-05` (réponse à la zone blanche : le `.gpx`).
4. `ECR-ADM-02`, `-04` en maquette, puis `ECR-ADM-03`, `-01`.
5. `ECR-TRANS-05`, `ECR-TRANS-06`, `ECR-CPT-05`, `ECR-PUB-03`.

## Points à valider avec le client

| # | Question | Fiches | Ancrage |
|---|---|---|---|
| 1 | Suggestion de trace 40/50 km : **déjà tranchée** — écran de l'application (REQ-010 Must) | `ECR-TRAIL-07` | CDC §6, REQ-010 |
| 2 | Notifications (alerte requin, fenêtre idéale) : non prévues ; à ajouter au CDC si souhaitées | `ECR-TRANS-04` | REQ-026, R-11, R-18 |
| 3 | Vue météo de toute l'île : non prévue (REQ-031 limité à l'itinéraire et au spot) | `ECR-TRANS-02` | REQ-031, REQ-102 |
| 4 | Page de présentation accessible sans compte | `ECR-PUB-01`, `-02` | R-16, `SPEC-AUTH-02` |
| 5 | Fonction de Maximilien et décideur final : sans effet sur le back-office (rôle attribué par l'équipe, admin limité aux statuts et alertes) | `ECR-ADM-01` | ZO-01, REQ-023, `ADR-004` |
| 6 | Hors ligne, mes sorties, gestion des spots/parcours/zones, supervision : hors périmètre ; toute demande = évolution du CDC | fiches ⛔ | CDC §6, REQ-023, REQ-032 |
