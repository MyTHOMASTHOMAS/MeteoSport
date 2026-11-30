# ECR-TRANS-03 — Mes sorties (enregistrées, à venir)

**Statut Figma :** — non produit (hors périmètre)
**Conformité :** ⛔ **hors périmètre — ne pas maquetter**
**Exigences contraires :** REQ-015 et R-18 ; CDC §6 (recherche bornée au jour même ; sorties sur plusieurs jours ; apprentissage après sortie)
**Specs :** `SPEC-AUTH-02` (portée : « Ne couvre pas la synchronisation des recherches, itinéraires ou historiques de sortie → hors périmètre », décision validée CR-001/§5.2 n° 17)
**ADR :** `ADR-006` (aucune donnée du compte stockée sur l'appareil)
**Version :** v1 (26/11/2026)

## Pourquoi l'écran n'est pas produit

| Élément | Motif | Source |
|---|---|---|
| Sorties « à venir » | La recherche et la recommandation portent sur **le jour même** uniquement | R-18, CDC §6 |
| Sorties « enregistrées » | Seuls le profil et le classement des sports sont conservés et retrouvés entre appareils | REQ-015, `SPEC-AUTH-02` |
| Historique / retours de sortie | Apprentissage après sortie hors périmètre | CDC §6 (CR-001/Q22) |
| Stockage local | Aucune donnée personnelle écrite sur l'appareil | `ADR-006` |

Conserver des itinéraires ajouterait aussi des données personnelles à l'export et à la suppression (`SPEC-AUTH-09`, `SPEC-AUTH-10`) et à la durée de conservation encore ouverte (ZO-26).

## Ce qui couvre le besoin

- Le fichier `.gpx` téléchargé (`ECR-TRAIL-05`) est la trace « enregistrée » de la sortie, sur l'appareil de l'utilisateur.

## Ce qui ferait revenir dessus

Demande explicite du client → modification de REQ-015 et des specs `AUTH`, nouvelles données dans l'export et la suppression.
