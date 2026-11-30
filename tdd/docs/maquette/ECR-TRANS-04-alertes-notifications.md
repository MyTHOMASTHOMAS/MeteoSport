# ECR-TRANS-04 — Alertes (centre de notifications)

**Statut Figma :** — non produit (hors périmètre)
**Conformité :** ⛔ notifications : **hors exigences** · ⚠ liste des alertes : non demandée, à arbitrer
**Exigences liées :** REQ-026, REQ-027 ; R-11, R-19
**Specs :** `SPEC-ADMIN-04`, `SPEC-TRAIL-05` (AC-6), `SPEC-PECHE-01` (AC-4), `SPEC-PECHE-03` (AC-3)
**ADR :** `ADR-006` (Service Worker limité à la coquille, aucun push)
**Version :** v1 (26/11/2026)

## Constat

- Le CDC fixe **où** s'affichent les alertes : « sur la page de chaque activité concernée et dans toute recommandation qui la propose » (R-11, REQ-026). Aucune exigence ne demande un centre d'alertes ni des **notifications** (push, courriel).
- Des notifications push demanderaient un Service Worker qui reçoit des messages, un abonnement par appareil et un service d'envoi : `ADR-006` limite le Service Worker à la coquille de l'application.
- Les « alertes » au sens du CDC sont de trois natures distinctes qu'un centre unique mélangerait : alertes administrateur (R-11), état fermé / désactivé d'un sentier (R-02), alerte prioritaire de vigilance (R-19) (`SPEC-ADMIN-03`, portée).

**Recommandation :** ne pas produire cet écran en v1. Question déjà inscrite dans les points à valider : « Faut-il des notifications ? ».

## Où les alertes sont déjà visibles

| Alerte | Écrans |
|---|---|
| Alerte administrateur sur un sentier | `ECR-TRAIL-03` (sentier, fiche sentier, trajet conseillé) |
| Alerte sur un spot (dont Réserve marine, requin) | `ECR-PECHE-02`, `ECR-PECHE-03`, `ECR-PECHE-04` |
| Vigilance officielle majeure | `ECR-TRAIL-03`, `ECR-TRANS-01` |

## Version possible si le client la valide (liste en lecture, sans push)

Liste des alertes R-11 en cours, chacune avec ses activités rattachées et son échéance ; tap → page du sentier ou du spot. Aucune notification. Exige l'ajout d'une exigence au CDC.

## Écarts et points ouverts

- **À soumettre au client** : besoin de notifications (alerte requin, fenêtre idéale). Une « fenêtre idéale » pour un autre jour irait aussi contre R-18.
