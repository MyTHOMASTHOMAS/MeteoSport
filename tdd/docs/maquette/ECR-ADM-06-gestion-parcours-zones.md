# ECR-ADM-06 — Gestion des parcours et des zones

**Statut Figma :** — non produit (hors périmètre)
**Conformité :** ⛔ **hors de l'espace d'administration — ne pas maquetter**
**Exigences contraires :** REQ-023 (critères du panel pilote proposés par l'équipe, validés à la recette, consignés dans le référentiel ; admin limité aux statuts et alertes), REQ-032 (import), REQ-108 (découpage météo paramétré **au déploiement**)
**Specs :** `SPEC-ADMIN-01` (AC-3, AC-4), `SPEC-REF-01`, `SPEC-REF-04`, `SPEC-REF-05`, `SPEC-METEO-02`
**ADR :** `ADR-003` (paramétrage externalisé, contrôle au démarrage), `ADR-007` (import et graphe des sentiers)
**Version :** v1 (26/11/2026)

## Pourquoi l'écran n'est pas produit

| Fonction demandée | Motif | Source |
|---|---|---|
| Créer, modifier des sentiers et parcours | Référentiel chargé par import par l'équipe | REQ-032, `SPEC-REF-04` |
| Critères de sécurité du panel pilote | Proposés par l'équipe, validés à la recette ; **aucune action** dans l'espace d'administration | REQ-023, `SPEC-ADMIN-01` AC-4 |
| Zones météo | Paramètre de déploiement (fichier), validé au démarrage : refus si deux zones se chevauchent | REQ-108, `SPEC-METEO-02` AC-2, AC-3, `ADR-003` |

## Ce qui couvre le besoin

- Sentiers, parcours pilotes, variantes, points d'eau et critères : fichiers d'import (`ADR-007`).
- Zones météo : fichier de paramétrage (`ADR-003`) ; une modification prend effet sans changer l'application (REQ-108).
- État d'un sentier : `ECR-ADM-02`.

## Ce qui ferait revenir dessus

Demande du client de gérer le référentiel ou le découpage depuis l'interface → modification de REQ-023, REQ-032, REQ-108.
