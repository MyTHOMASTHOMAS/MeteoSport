# CASE-ARCH-18 — Signalement non bloquant au démarrage des spots ou critères désignant une zone météo retirée

**Spécification :** `SPEC-ARCH-05`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-003`, `ADR-005`, `ADR-008`

## Ce que ce cas protège

Lorsqu'une mise à jour du découpage météo (`REQ-108`) retire ou renomme une zone encore désignée par un spot de pêche ou un critère de sécurité d'un sentier pilote, l'application ne doit ni planter au démarrage (bloquant toute la plateforme) ni rester silencieuse (masquant la perte de couverture). Elle doit démarrer et émettre un signalement explicite listant précisément les spots et critères impactés (`SPEC-ARCH-05` AC-3, `SPEC-METEO-02`).

## Cas

```gherkin
Étant donné un jeu de référentiels ("spots de pêche" et "critères de sentiers pilotes") dont deux éléments référencent l'identifiant de zone "zone-cirque-sud"
Et un nouveau découpage météo GeoJSON valide ne contenant plus "zone-cirque-sud"
Quand l'application démarre sur "db-test" avec ce découpage
Alors le démarrage réussit sans exception bloquante
Et le journal de démarrage ("logger") émet un signalement structuré listant explicitement les identifiants des spots et critères orphelins référençant "zone-cirque-sud"
```

## Données

| Élément | Valeur |
|---|---:|
| Zone retirée | `zone-cirque-sud` |
| Références orphelines | `1` spot de pêche explicite + `1` critère de sécurité de sentier pilote |
| Canal vérifié | Flux mémoire du journaliseur structuré `pino` (`ADR-004`) au démarrage |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Statut de démarrage | `Réussi (non bloquant)` | Serveur prêt et sain malgré la référence orpheline |
| Éléments signalés dans le journal | `2` (spot + critère exacts) | Croisement `identifiants référencés − identifiants du GeoJSON` |

## Ce que ce cas ne vérifie pas

- Le comportement d'évaluation « non évaluable » (sans désactivation automatique du sentier) à l'exécution → `CASE-TRAIL-*` / `CASE-PECHE-*` (`ADR-008`) ;
- Le refus bloquant d'un chevauchement géométrique → `CASE-ARCH-17`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_18_orphaned_zone_startup_warning`
**Fichier :** `server/tests/tests-integration/arch/case-arch-18.test.ts`

## Revue du test automatisé

- [ ] Le test démarre l'application avec un GeoJSON dont une zone référencée par un spot et un critère a été retirée.
- [ ] Le test vérifie que le démarrage n'échoue pas.
- [ ] Le test capture les journaux `pino` en mémoire et vérifie la présence explicite des références impactées.
- [ ] Le test échoue si le signalement est omis ou si le démarrage plante.
- [ ] Le nom du test contient `CASE_ARCH_18`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

