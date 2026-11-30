# ECR-ADM-05 — Gestion des spots de pêche (créer, modifier, périmètres)

**Statut Figma :** — non produit (hors périmètre)
**Conformité :** ⛔ **hors de l'espace d'administration — ne pas maquetter**
**Exigences contraires :** REQ-023 phrase 2 (« L'espace d'administration reste limité aux statuts des sentiers et aux alertes »), REQ-032 (référentiels « chargés par import ») ; CDC §6 (carte des zones réglementées)
**Specs :** `SPEC-ADMIN-01` (AC-3), `SPEC-REF-02`, `SPEC-REF-04` (import lancé par l'équipe projet)
**ADR :** `ADR-007` (format d'import), `ADR-006` (pas de zones réglementées en mer)
**Version :** v1 (26/11/2026)

## Pourquoi l'écran n'est pas produit

| Fonction demandée | Motif | Source |
|---|---|---|
| Créer, modifier un spot | Le référentiel des spots est chargé **par import**, lancé par l'équipe ; un retrait passe par un import explicite | REQ-032, `SPEC-REF-04` |
| Le faire depuis l'admin | L'espace d'administration est limité aux statuts des sentiers et aux alertes | REQ-023, `SPEC-ADMIN-01` AC-3 |
| Périmètres | Carte des zones réglementées en mer hors périmètre ; remplacée par des alertes | CDC §6, R-11 |

## Ce qui couvre le besoin

- Ajouter ou corriger un spot : fichier d'import préparé et chargé par l'équipe (`SPEC-REF-04`, `ADR-007`), avec son rapport (ajouté, mis à jour, retiré, refusé).
- Signaler une réglementation sur un spot : alerte (`ECR-ADM-04`).

## Ce qui ferait revenir dessus

Le client veut gérer lui-même les spots → modification de REQ-023 et REQ-032, nouvelle spec `ADMIN`, contrôles d'import à reproduire dans l'interface.
