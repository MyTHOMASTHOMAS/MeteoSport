# ECR-TRAIL-06 — Parcours enregistré hors ligne

**Statut Figma :** — non produit (hors périmètre)
**Conformité :** ⛔ **hors périmètre — ne pas maquetter**
**Exigences contraires :** REQ-101, REQ-109 ; contrainte 6 ; CDC §6 « Consultation hors connexion » (CR-001/Q27)
**Specs :** `SPEC-AUTH-02` (cas 5 : aucune tentative hors ligne), `SPEC-GPX-02` (AC-7)
**ADR :** `ADR-006` (option « mode hors ligne complet » explicitement non retenue), index des ADR « Non retenus »
**Version :** v1 (26/11/2026)

## Pourquoi l'écran n'est pas produit

- Le client a tranché : **l'application ne fonctionne que connectée** ; en zone blanche, **le fichier `.gpx` sur montre ou GPS prend le relais** (CDC §1, contrainte 6, CR-001/Q27).
- `ADR-006` limite le Service Worker à la coquille de l'application : aucune donnée métier, aucune tuile de carte en cache. Un écran « parcours enregistré » imposerait de stocker sur l'appareil des données de l'itinéraire, ce que l'ADR exclut.
- Aucune synchronisation des itinéraires entre appareils n'est prévue (`SPEC-AUTH-02` : seuls profil et classement sont retrouvés).

## Ce qui couvre le besoin

| Besoin « zone blanche » | Écran qui y répond |
|---|---|
| Suivre son itinéraire sans réseau | `ECR-TRAIL-05` — export `.gpx` |
| Savoir que l'app ne marchera pas sur place | Rappels sur `ECR-TRAIL-01` et `ECR-TRAIL-05` |
| Ouvrir l'app sans réseau | `ECR-TRANS-05` — écran d'indisponibilité |

## Ce qui ferait revenir dessus

Le client demande un récapitulatif, une carte ou une liste d'équipement consultables hors ligne → nouvel ADR (règles de cache sur `/api` et les tuiles, purge à revoir), comme prévu par `ADR-006` (« Ce qui nous ferait revenir dessus »), et modification du CDC.
