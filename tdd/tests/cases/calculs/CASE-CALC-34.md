# CASE-CALC-34 — Exécution du jeu de référence JSON des sentiers pilotes sous TZ=UTC (ADR-008, ADR-011)

**Spécification :** `SPEC-CALC-08`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-008`, `ADR-011`

## Ce que ce cas protège

Afin de détecter immédiatement toute régression sur les formules métier validées (`ADR-008`, `ADR-011` points 7 et 15), l'exécution automatisée de l'ensemble du répertoire `server/tests/jeux-reference/calc/*.json` — incluant notamment les scénarios représentatifs des sentiers pilotes (`La Possession -> Mafate`, `Roche Écrite`, `Piton des Neiges`) et exécutée sous fuseau processus forcé `TZ=UTC` (heures métier en `UTC+4`) — doit produire des résultats et traces strictement égaux aux valeurs attendues consignées dans chaque JSON (avant arrondi d'affichage inclus). Le périmètre d'assertion obligatoire reste celui de `SPEC-CALC-08` : `SPEC-CALC-01`..`04` et `06` (temps, niveau, eau/nourriture, équipement, verdict/critères). Les champs éventuels points d'eau ou textes types dans un JSON sont hors assertion de ce CASE.

## Cas

```gherkin
Étant donné le répertoire de jeux de référence server/tests/jeux-reference/calc/*.json couvrant les sentiers pilotes et scénarios limites validés
Et un environnement de test démarré avec TZ=UTC et les horloges explicites en UTC+4 définies dans chaque fichier JSON
Quand le harnais de non-régression exécute le pipeline SPEC-CALC-01..04 et 06 sur chaque fichier JSON (dans l'ordre nominal puis après permutation des collections d'entrée)
Alors chaque résultat calculé (temps bruts/arrondis, niveau, eau, nourriture, équipement, verdict et critères) est strictement égal aux valeurs attendues du JSON de référence
```

## Données

| Élément | Valeur |
|---|---|
| Emplacement cible des jeux (`ADR-011` pt 15) | `server/tests/jeux-reference/calc/*.json` |
| Sentiers pilotes représentatifs couverts | `La Possession -> Mafate`, `Roche Écrite`, `Piton des Neiges` (+ variantes avec et sans VMA, météo dégradée, données manquantes) |
| Contrainte fuseau (`ADR-011` pt 7) | Variable d'environnement `TZ=UTC` ; comparaison exacte sur `dureeBruteMinutes`, `heuresPassageExactes`, grandeurs arrondies, `verdict`, `trace` |
| Assertions hors périmètre | Points d'eau (`SPEC-CALC-05`) et textes types / `faits` (`SPEC-CALC-07`) non exigés ici |

## Résultat attendu, calculé à la main

| Vérification | Critère de succès |
|---|---|
| Chargement des fixtures `*.json` | Au moins les jeux des 3 sentiers pilotes sont exécutés sans fixture ignorée |
| Comparaison contre attendu du JSON | `0` écart sur les grandeurs brutes (`avantArrondiAffichage`), grandeurs affichées et critères déclenchés du périmètre `01`–`04` + `06` |
| Stabilité sous `TZ=UTC` et permutation | Résultat identique sous `TZ=UTC` et après permutation des collections en entrée |

## Ce que ce cas ne vérifie pas

- La sélection / affichage des points d'eau → `CASE-CALC-18` (`SPEC-CALC-05`) ;
- La rédaction d'explication (textes types / Ollama) → `CASE-CALC-28` à `CASE-CALC-32` ;
- La validation documentaire de `tdd/docs/regles-calcul.md` → `CASE-CALC-36`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_34_execution_jeux_reference_json_sous_tz_utc`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-34.test.ts`

## Revue du test automatisé

- [ ] Le test lit dynamiquement tous les fichiers `server/tests/jeux-reference/calc/*.json` (incluant `La Possession -> Mafate`, `Roche Écrite`, `Piton des Neiges`).
- [ ] Le test s'exécute sous `TZ=UTC` et compare grandeurs brutes, grandeurs affichées et trace du périmètre `01`–`04` + `06`.
- [ ] Le test n'échoue pas sur l'absence d'assertions points d'eau / textes types.
- [ ] Le nom du test contient `CASE_CALC_34`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*
