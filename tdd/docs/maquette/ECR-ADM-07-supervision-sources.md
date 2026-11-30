# ECR-ADM-07 — Supervision des sources de données

**Statut Figma :** — non produit (hors périmètre)
**Conformité :** ⛔ **hors de l'espace d'administration en v1 — ne pas maquetter** · la partie « état des sentiers » est déjà couverte
**Exigences liées :** REQ-023 phrase 2 (admin limité aux statuts des sentiers et aux alertes), REQ-103, REQ-104, REQ-113 ; R-07
**Specs :** `SPEC-ADMIN-01` (AC-3), `SPEC-METEO-01` (catalogue), `SPEC-METEO-06`
**ADR :** `ADR-005` (erreurs de source journalisées), `ADR-003` (signalement au journal de démarrage)
**Version :** v1 (26/11/2026)

## Pourquoi l'écran n'est pas produit

- L'espace d'administration est **borné** aux statuts des sentiers et aux alertes (REQ-023, `SPEC-ADMIN-01` AC-3). Une page de supervision des sources météo et marines n'y entre pas.
- La surveillance technique est prévue côté équipe : erreurs de source **journalisées** (`ADR-005`), références invalides signalées au journal de démarrage (`ADR-003`, `SPEC-METEO-02` AC-5).
- Côté utilisateur, chaque indisponibilité est déjà visible, datée et nommée par zone, spot ou sentier (`SPEC-METEO-06`, `ECR-TRANS-05`).
- Le catalogue des sources (producteur, fréquence, quotas, conditions) est un **document** revu avec le client (REQ-113), pas un écran.

## Ce qui couvre le besoin de l'administrateur

| Besoin | Écran |
|---|---|
| Savoir quels sentiers n'ont plus de source à jour, pour les corriger | `ECR-ADM-02` : filtre « Source indispo. », date de l'état reçu |
| Voir l'origine de l'état d'un sentier | `ECR-ADM-03` |

## Ce qui ferait revenir dessus

Le client veut suivre les sources dans l'interface → extension de REQ-023, nouvelle spec `ADMIN`.
