# CASE-ARCH-16 — Paramétrage externalisé sans recompilation (scalaires métier via API admin + découpage GeoJSON / réglages techniques au redémarrage)

**Spécification :** `SPEC-ARCH-05`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-003`, `ADR-011`

## Ce que ce cas protège

Conformément à `REQ-108`, `REQ-115` et à la décision assumée sur `ADR-003` (Option C pour les scalaires métier en PostgreSQL + configuration statique/env validée par Zod au démarrage pour les paramètres techniques et le découpage GeoJSON), aucun seuil métier ni découpage zonal ne doit être figé en dur dans le code. Modifier un paramètre métier via `/api/admin/...` doit prendre effet immédiatement sur les calculs suivants (tout en gardant le jeu figé pour un calcul déjà en cours, `ADR-003` point 5), tandis que modifier le découpage `REQ-108` ou un paramètre technique prend effet après redémarrage sans recompilation.

## Cas

Les trois scénarios ci-dessous sont **indépendants** (trois tests dans le même fichier) ; un échec isolé ne doit pas masquer les autres.

```gherkin
Scénario A — Scalaire métier immédiat (REQ-115)
  Étant donné l'application démarrée sur "db-test" avec le catalogue initial des paramètres métier
  Quand un administrateur modifie un paramètre scalaire métier "REQ-115" (ex. distance maximale point d'eau) via "/api/admin/..." avec un motif
  Alors le calcul suivant utilise la nouvelle valeur sans redémarrage ni recompilation
  Et la modification est tracée dans l'historique d'audit

Scénario B — Snapshot figé d'un calcul déjà en cours (ADR-003 point 5)
  Étant donné un calcul métier démarré avec le jeu de paramètres P0
  Quand un administrateur publie P1 pendant que ce calcul est encore en cours
  Alors le calcul en cours conserve P0 jusqu'à sa fin
  Et seul un nouveau calcul démarré après P1 consomme P1

Scénario C — Découpage GeoJSON / paramètre technique après réinstanciation (REQ-108)
  Étant donné un découpage météo GeoJSON et un paramètre technique initial
  Quand le fichier GeoJSON ou le paramètre technique est modifié puis que l'application est réinstanciée ("creerApplication")
  Alors le nouveau découpage ou réglage technique prend effet sans modification ni recompilation du code
```

## Données

| Élément | Valeur |
|---|---:|
| Scénario A | 1 scalaire `REQ-115` (ex. distance max point d'eau) via `PUT/PATCH /api/admin/...` + contrôle historique |
| Scénario B | Même scalaire ; calcul concurrent démarré avant publication ; assertion d'isolation P0 vs P1 |
| Scénario C | 1 fichier GeoJSON `REQ-108` **ou** 1 paramètre technique (`AUTH` / routage `ADR-007` / `IA_ACTIVE`) + `creerApplication` |
| Recompilations autorisées | `0` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Recompilations requises (A/B/C) | `0` | Changement de comportement uniquement par données/config |
| Scénario A — effet immédiat sur calcul suivant | `Oui` | Comparaison résultat avant/après publication |
| Scénario B — isolation calcul concurrent | `100 %` | Snapshot P0 figé vs calcul suivant sur P1 |
| Scénario C — prise d'effet post-`creerApplication` | `Oui` | Observation du comportement après réinstanciation |

## Ce que ce cas ne vérifie pas

- Le refus d'une configuration invalide ou d'un chevauchement de zones → `CASE-ARCH-17` ;
- Le signalement d'une zone retirée → `CASE-ARCH-18` ;
- Les droits d'accès administrateur (`403` pour compte ordinaire `REQ-106`) → `CASE-AUTH-*` / `CASE-ADMIN-*` ;
- L'effet d'un plafond de quota technique → `CASE-ARCH-19`.

---

## Test automatisé

**Noms attendus (3 tests indépendants dans le même fichier) :**
- `test_CASE_ARCH_16_scalar_param_immediate_effect`
- `test_CASE_ARCH_16_in_flight_calculation_keeps_snapshot`
- `test_CASE_ARCH_16_geojson_or_technical_param_reload`

**Fichier :** `server/tests/tests-integration/arch/case-arch-16.test.ts`

## Revue du test automatisé

- [ ] Trois tests distincts couvrent respectivement les scénarios A, B et C (pas un seul monolithe).
- [ ] Le scénario A vérifie l'effet immédiat + historique d'audit.
- [ ] Le scénario B vérifie le jeu figé du calcul en cours vs le calcul suivant.
- [ ] Le scénario C réinstancie `creerApplication` après modification GeoJSON/technique et vérifie la prise d'effet.
- [ ] Chaque nom de test contient `CASE_ARCH_16`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*
