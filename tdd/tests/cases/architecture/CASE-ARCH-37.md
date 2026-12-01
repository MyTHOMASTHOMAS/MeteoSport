# CASE-ARCH-37 — Respect effectif en exécution locale d'un plafond de quota (persistance + signalement)

**Spécification :** `SPEC-ARCH-11`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-003`, `ADR-005`, `ADR-011` (point 2 bis)

## Ce que ce cas protège

En appui de `REQ-102` et de la Contrainte 3, au-delà de la simple application d'un plafond lu en config (`CASE-ARCH-19`), l'exécution doit démontrer que le **compteur quotidien persisté en base** survit à un redémarrage le même jour (`ADR-005`), qu'aucun appel supplémentaire ne part vers l'API externe une fois le plafond atteint, et que la réponse exposée signale l'indisponibilité sectorielle (`R-07`, `SPEC-METEO-06`) sans inventer de valeur. La recette Docker locale est tracée par une fiche manuelle sous `tdd/docs/`.

**Frontière avec `CASE-ARCH-19` :** `19` = plafond config + `creerApplication` + borne connecteur. `37` = **persistance compteur** + **2ᵉ redémarrage même jour** + **signalement `SPEC-METEO-06`/`R-07`** + fiche manuelle Docker.

## Cas

```gherkin
Étant donné l'application démarrée avec une limite de quota configurée (ex. 1 appel/jour) et une source externe interceptée par "msw"
Quand une première collecte consomme le quota puis que l'application est redémarrée une seconde fois le même jour ("Horloge" figée)
Alors le compteur quotidien persisté en base ("db-test") est relu après redémarrage
Et toute collecte suivante est bloquée par la garde de quota sans requête HTTP sortante
Et la réponse API (et la vue en recette manuelle) expose les données en cache datées ou le message d'indisponibilité "SPEC-METEO-06" sans extrapoler ("R-07")
```

## Données

| Élément | Valeur |
|---|---:|
| Plafond configuré | `1` appel / jour (`ADR-003` / `ADR-005`) |
| Persistance testée | Compteur quotidien de quotas en PostgreSQL, conservé après **2ᵉ** redémarrage le même jour |
| Signalement obligatoire | Corps API conforme `SPEC-METEO-06` / `R-07` (pas de valeur inventée) |
| Traçabilité manuelle (`ADR-011` pt 2 bis) | Fiche de recette sous `tdd/docs/` sur l'instance Docker Compose (hors `db-test`) |
| Hors périmètre | Seule lecture/application du plafond config après une réinstanciation → `CASE-ARCH-19` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Requêtes HTTP sortantes après atteinte du plafond (y compris post-2ᵉ redémarrage) | `0` | Comptage `msw` sur la journée `Horloge` |
| Compteur quotidien relu après 2ᵉ redémarrage | `≥ plafond` | Lecture SQL / repository sur `db-test` |
| Valeurs météo inventées après blocage quota | `0` | Réponse API conforme `R-07` / `SPEC-METEO-06` |

## Ce que ce cas ne vérifie pas

- L'application du plafond config après une seule réinstanciation `creerApplication` → `CASE-ARCH-19` ;
- L'inventaire complet des licences gratuites → `CASE-ARCH-36` ;
- La démonstration des parcours pilote trail/pêche/comparateur → `CASE-ARCH-35`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_37_runtime_quota_cap_persisted_after_restart`
**Fichier :** `server/tests/tests-integration/arch/case-arch-37.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie la persistance du compteur de quota en base après un **second** redémarrage le même jour (`Horloge.maintenant()`).
- [ ] Le test vérifie via `msw` qu'aucun appel sortant ne part une fois le plafond atteint (y compris après ce 2ᵉ redémarrage).
- [ ] Le test vérifie que la réponse suit `SPEC-METEO-06` sans valeur inventée (`R-07`).
- [ ] Le test ne duplique pas le seul scénario « plafond config → creerApplication » de `CASE-ARCH-19`.
- [ ] Le nom du test contient `CASE_ARCH_37`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*
