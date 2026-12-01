# CASE-ARCH-19 — Effet sans recompilation d'une limite de quota externalisée après réinstanciation

**Spécification :** `SPEC-ARCH-05`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-003`, `ADR-005`

## Ce que ce cas protège

Les sources gratuites (`Open-Meteo`, `Météo-France` Vigilance) imposent des plafonds d'appels stricts (`REQ-102`, Contrainte 3). Conformément à `SPEC-ARCH-05` AC-4 et `ADR-003` (paramètres techniques externalisés hors base/UI admin), modifier le plafond quotidien ou la marge de sécurité d'une source dans la configuration technique puis réinstancier le serveur via `creerApplication` doit effectivement borner les appels émis par le connecteur sans toucher au code source.

**Frontière avec `CASE-ARCH-37` :** ce cas vérifie uniquement que le **plafond lu depuis la config technique** est appliqué par le connecteur après `creerApplication` (intégration API, `msw`). Il ne couvre ni la **persistance du compteur quotidien après un second redémarrage**, ni l'affichage UI `SPEC-METEO-06` / `R-07`, ni la fiche de recette Docker locale.

## Cas

```gherkin
Étant donné l'application configurée avec une limite technique de quota (ex. plafond = 3 appels/jour pour une source simulée)
Quand la configuration technique est modifiée à un nouveau plafond (ex. plafond = 1 appel/jour) et que l'application est réinstanciée ("creerApplication")
Alors dès que le premier appel externe a été consommé, les sollicitations suivantes du connecteur n'émettent aucun appel HTTP externe au-delà de 1
Et le comportement observé change sans modification ni recompilation du code
```

## Données

| Élément | Valeur |
|---|---:|
| Configuration initiale | `quotaMax = 3` appels/jour |
| Configuration après réinstanciation | `quotaMax = 1` appel/jour |
| Connecteur observé | Adaptateur source derrière `msw` |
| Périmètre exclus | Persistance compteur post-2ᵉ redémarrage ; message UI `SPEC-METEO-06` ; fiche manuelle Docker → `CASE-ARCH-37` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Appels HTTP sortants émis après le 1er appel sous `quotaMax = 1` | `0` | Garde de quota bloquée à `1` après `creerApplication` |

## Ce que ce cas ne vérifie pas

- La persistance du compteur quotidien après un second redémarrage le même jour → `CASE-ARCH-37` ;
- L'indisponibilité sectorielle exposée à l'UI (`SPEC-METEO-06`, `R-07`) → `CASE-ARCH-37` / `CASE-METEO-*` ;
- La fiche manuelle de démonstration Docker locale → `CASE-ARCH-37`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_19_externalized_quota_limit_effect`
**Fichier :** `server/tests/tests-integration/arch/case-arch-19.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie qu'un changement de plafond de quota suivi d'une réinstanciation de `creerApplication` borne effectivement les appels du connecteur.
- [ ] Le test vérifie que les appels au-delà du plafond ne partent pas vers la source (compteur `msw`).
- [ ] Le test n'affirme pas la persistance multi-redémarrage ni le message UI `SPEC-METEO-06` (réservés à `CASE-ARCH-37`).
- [ ] Le test échoue si un plafond codé en dur ignore la configuration technique.
- [ ] Le nom du test contient `CASE_ARCH_19`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*
