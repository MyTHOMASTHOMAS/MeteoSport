# CASE-REF-29 — Zone météo d'un critère disparue après import : non évaluable sans désactivation automatique (R-07)

**Spécification :** `SPEC-REF-05`
**Critère d'acceptation :** `AC-5`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-003`, `ADR-007`, `ADR-008`

## Ce que ce cas protège

Afin que la règle `R-07` s'applique aussi lors d'une refonte du découpage météo paramétré (`SPEC-METEO-02`) après l'import (`cas limite 6`), lorsqu'un critère du panel pilote pointe vers une zone météo supprimée ou renommée : (1) ce critère n'est **jamais** traité comme respecté ni évalué avec une valeur inventée, (2) il est retourné comme « `non évaluable` » vers `SPEC-CALC-06` et `SPEC-TRAIL-05`, (3) la référence invalide est signalée à l'équipe au démarrage (`zone-reference.engine.ts` `SRV-DOM-018`), et (4) le sentier n'est **pas** automatiquement désactivé (`trail-status.engine.ts` `SRV-DOM-046`).

## Cas

```gherkin
Étant donné un sentier pilote S1 dont le critère C1 référence la zone météo "Z_DISPARUE"
Et un découpage météo actif ne contenant plus "Z_DISPARUE" (contient seulement ["Z_ACTUELLE"])
Quand le vérificateur de références (zone-reference.engine) et le moteur d'état/règles (trail-status.engine / rule-evaluator) s'exécutent
Alors "zone-reference.engine" signale à l'équipe que C1 sur S1 référence une zone invalide ("Z_DISPARUE")
Et C1 obtient l'issue "non_evaluable" (jamais "non_declenchee" ni valeur météo supposée)
Et S1 n'est PAS automatiquement désactivé du seul fait de cette zone disparue (estDesactive = false si aucune autre fermeture/règle déclenchée)
```

## Données

| Élément | Valeur |
|---|---|
| Sentier pilote `S1` | État externe `ouvert` (`à jour`), `0` forçage `R-08`, critère `C1` validé à la recette visant `zoneId = "Z_DISPARUE"` |
| Découpage météo actif (`SPEC-ARCH-05`) | Zones `["Z_ACTUELLE"]` (`"Z_DISPARUE"` absente) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue |
|---|---|
| Liste des références invalides (`SRV-DOM-018`) | Contient `{ sentierId: "S1", critereId: "C1", zoneId: "Z_DISPARUE" }` |
| Issue du critère `C1` (`SRV-DOM-006`) | `"non_evaluable"` (jamais `"non_declenchee"`) |
| `estDesactive` de `S1` (`SRV-DOM-046`) | `false` (pas de désactivation automatique, `cas limite 6`) |

## Ce que ce cas ne vérifie pas

- Le refus initial à l'import d'une zone inexistante → `CASE-REF-21` ;
- L'effet sur le verdict `SPEC-CALC-06` (« `verdict incomplet` ») et sur l'affichage sentier → `CASE-CALC-27`, `CASE-TRAIL-*`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_29_critere_zone_disparue_non_evaluable_signale_sans_desactivation`
**Fichier :** `server/tests/tests-unitaires/ref/case-ref-29.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie `zone-reference.engine` (signalement de la référence invalide) et `rule-evaluator`/`trail-status.engine` (`non_evaluable` sans valeur inventée).
- [ ] Le test vérifie l'absence de désactivation automatique du sentier (`cas limite 6`).
- [ ] Le nom du test contient `CASE_REF_29`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

