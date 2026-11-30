# ECR-TRANS-05 — États vides, erreurs et « hors connexion »

**Statut Figma :** ✅ wireframe · ✅ maquette
**Conformité :** ✅ conforme
**Exigences :** REQ-103, REQ-104, REQ-109 ; R-07 ; contrainte 6
**Specs :** `SPEC-METEO-06` (AC-6, AC-7), `SPEC-AUTH-02` (cas 3 et 5), `SPEC-TRAIL-03`, `SPEC-TRAIL-05`, `SPEC-TRAIL-07`, `SPEC-CALC-05`, `SPEC-GPX-02` (AC-7), `SPEC-ARCH-06` (AC-2)
**ADR :** `ADR-006` (deux causes, deux écrans ; `502`/`504` = service indisponible)
**Version :** v1 (26/11/2026)

## Objectif

Définir une fois pour toutes les états non nominaux réutilisés par tous les écrans. **Trois situations techniques donnent trois affichages distincts** (`ADR-006`, `SPEC-METEO-06` AC-7).

## 1. Pas de connexion (plein écran)

Déclenché quand une requête `/api` n'obtient **aucune réponse** (erreur réseau). Affiché aussi au démarrage hors ligne grâce à la coquille PWA.

```text
┌────────────────────────────────────┐
│                                    │
│            📶✕                     │
│   Pas de connexion internet        │
│                                    │
│   Les informations ne sont pas     │
│   disponibles hors connexion.      │
│   Reconnectez-vous pour continuer. │
│                                    │
│   Sur le sentier, suivez le        │
│   fichier .gpx de votre montre     │
│   ou de votre GPS.                 │
│                                    │
│   [        Réessayer           ]   │
└────────────────────────────────────┘
```

- Aucune donnée personnelle affichée, **aucun formulaire de connexion** (`SPEC-AUTH-02` cas 5, `ADR-006`).
- Rechargement automatique sur l'évènement `online` ; « Réessayer » relance l'appel.

## 2. Service indisponible (plein écran)

Réponse `502` / `504` (serveur arrêté) : ce n'est pas l'utilisateur qui est hors ligne.

```text
┌────────────────────────────────────┐
│   Service momentanément            │
│   indisponible                     │
│   Réessayez dans quelques minutes. │
│   [        Réessayer           ]   │
└────────────────────────────────────┘
```

## 3. Source externe indisponible ou périmée (dans la page)

Bandeau **dans le bloc concerné**, le reste de la page reste affiché (`SPEC-METEO-06` AC-4).

```text
┌────────────────────────────────────┐
│ ⚠ Prévision indisponible pour la   │
│   zone Cirque de Mafate, sentiers  │
│   S2 et S6 (dernière mise à jour : │
│   25/11 18:00).                    │
│   Aucune valeur n'est estimée.     │
└────────────────────────────────────┘
```

| Type de donnée | Le message nomme | Source |
|---|---|---|
| Prévision, vigilance | La zone météo par son nom, et les tronçons ou le spot concernés | `SPEC-METEO-06` |
| Point hors découpage | Le sentier et la portion (ou le spot) + « hors des zones météo couvertes » | idem |
| Données marines | Le spot | idem |
| État d'un sentier | Le sentier et son secteur : « inconnu — source indisponible, vérifiez l'état avant de partir » | `SPEC-TRAIL-05` AC-4 |
| Source des vigilances indisponible | La zone et les tronçons ou le spot ; inviter à consulter les bulletins officiels, sans jamais laisser croire qu'il n'y a pas de vigilance | `SPEC-METEO-06` cas 5, `SPEC-CALC-06` cas 9 |
| Valeur manquante pour une heure | L'heure concernée, sans interpolation ; les autres heures restent affichées | `SPEC-METEO-06` cas 3 |
| Source sans date de mise à jour | La date de réception, indiquée comme telle | `SPEC-METEO-06` cas 6 |

**Interdit :** « ce secteur », « cette zone » sans nom ; valeur de remplacement ; météo empruntée à une zone voisine.

## 4. États vides et absences de résultat

| Situation | Message | Source |
|---|---|---|
| Aucun itinéraire valide | Contraintes bloquantes nommées + parcours proche, ou « aucun parcours proche trouvé » sans tracé | `SPEC-TRAIL-03` |
| Trajet conseillé impossible | « Trajet conseillé non disponible pour ce parcours » / « Aucun trajet conseillé disponible » | `SPEC-TRAIL-07` |
| Aucun point d'eau connu | Message + rappel « emportez toute votre réserve d'eau » | `SPEC-CALC-05` AC-3 |
| Aucune alerte | Bloc absent (pas de « 0 alerte ») | `SPEC-ADMIN-04` cas 1 |
| Clarté sans données de pluie | « Clarté : indisponible » | R-10 |
| Critère pêche sans source | « Critère retiré : … (aucune source gratuite) » | REQ-024 |
| Référentiel vide (démo) | « Aucun parcours / spot chargé » | REQ-032 |

## 5. Session

| Situation | Comportement | Source |
|---|---|---|
| Session expirée (`401`) | Purge locale puis connexion avec bandeau « session expirée » | `SPEC-AUTH-02` AC-6, `ADR-006` |
| Compte supprimé depuis un autre appareil | Même traitement | `SPEC-AUTH-10` AC-4, AC-5 |

## Notes de maquette

- Écrans 1 et 2 : même gabarit, pictogramme et texte différents ; jamais le même libellé.
- Bandeau 3 : couleur d'avertissement + pictogramme ⚠ + texte ; date de dernière mise à jour quand elle existe.
- Libellé de l'écran 1 : à proposer par l'équipe (`ADR-006`) ; celui ci-dessus est une proposition.

## Recette

`CASE-METEO-26` à `CASE-METEO-31`, `CASE-TRAIL-13`, `CASE-TRAIL-21`, `CASE-TRAIL-29` à `CASE-TRAIL-31`, `CASE-CALC-20`, `CASE-GPX-13`, `CASE-AUTH-14`, `CASE-ARCH-21` (test en mode avion, REQ-109).
