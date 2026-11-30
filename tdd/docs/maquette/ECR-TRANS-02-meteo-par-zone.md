# ECR-TRANS-02 — Onglet Météo : vue d'ensemble par zone

**Statut Figma :** ✅ wireframe (si validé) · ⬜ maquette en attente du client
**Conformité :** ⚠ **non couvert par le CDC ni les specs — à arbitrer avant de maquetter**
**Exigences liées :** REQ-031 (prévisions 3 jours « pour les zones de l'itinéraire ou pour le spot de pêche consulté »), REQ-102, REQ-108, REQ-104 ; R-07, R-18
**Specs :** `SPEC-METEO-02`, `SPEC-METEO-03`, `SPEC-METEO-06`
**ADR :** `ADR-005` (cache par zone, quotas), `ADR-003` (découpage paramétré)
**Version :** v1 (26/11/2026)

## Constat

REQ-031 et `SPEC-METEO-03` limitent l'affichage des prévisions aux **zones d'un itinéraire** et au **spot consulté**. Une vue de toutes les zones de l'île n'est demandée nulle part. Elle n'est pas interdite, mais :

- elle multiplie les zones affichées, donc les appels aux sources, à confronter aux quotas (REQ-102, `SPEC-METEO-01` AC-3) ; le cache par zone d'`ADR-005` limite ce risque ;
- les zones sont un **découpage technique paramétré** (communes, secteurs d'altitude ou stations, REQ-108), pas forcément lisible pour un utilisateur.

**Recommandation :** ne pas en faire un onglet en v1. Les prévisions restent accessibles depuis `ECR-TRAIL-03` et `ECR-PECHE-03`. Si le client la veut, l'ajouter au CDC (extension de REQ-031) puis appliquer la version ci-dessous.

## Version conforme si le client la valide

```text
┌────────────────────────────────────┐
│ Météo                              │
├────────────────────────────────────┤
│ [Auj.] [Demain] [Après-demain]     │
├────────────────────────────────────┤
│ [ carte des zones du découpage ]   │
├────────────────────────────────────┤
│ La Possession (commune)            │
│ ☀ 29° · vent 12 · 0 mm  06:00      │
│ Cirque de Mafate (secteur > 800 m) │
│ ⛅ 21° · vent 8 · 2 mm   06:00      │
│ Plaine des Cafres                  │
│ ⚠ Prévision indisponible pour la   │
│   zone Plaine des Cafres           │
│ …                                  │
└────────────────────────────────────┘
```

| Règle | Source |
|---|---|
| 3 jours, heure par heure et par jour ; heures passées masquées | `SPEC-METEO-03` |
| Date de mise à jour sur chaque zone | REQ-104 |
| Zone indisponible ou périmée nommée, sans valeur inventée ; les autres restent affichées | `SPEC-METEO-06` |
| Aucun historique | `SPEC-METEO-05` AC-4 |
| Aucune recommandation pour demain | R-18 |

## Écarts et points ouverts

- **À soumettre au client** : besoin d'une vue météo de toute l'île.
