# CASE-CALC-26 — Évaluation de la pluie récente sur fenêtre configurable sans exposer d'historique météo (R-10)

**Spécification :** `SPEC-CALC-06`
**Critère d'acceptation :** `AC-6`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-003`, `ADR-008`, `ADR-011`

## Ce que ce cas protège

Afin de prévenir les crues de radiers et terrains glissants après de fortes précipitations (`R-10`) sans transformer l'application en historique météo grand public, le cumul de pluie récente sur la fenêtre paramétrée (`48 heures` par défaut dans `SPEC-ARCH-05`) doit déclencher le critère correspondant sur sentier pilote comme sur sentier non pilote tout en n'exposant aucun historique météo chiffré à l'usager.

## Cas

```gherkin
Étant donné une fenêtre de pluie récente paramétrée à 48 heures et un temps sec prévu le jour de la sortie
Et un sentier pilote S3 (règle propre « boue » à 25 mm sur 48 h -> à risque) et un sentier non pilote NP2 (seuil général pluie récente à 60 mm sur 48 h -> à risque)
Quand un cumul de pluie sur les dernières 48 heures atteint 30 mm sur S3 et 70 mm sur NP2 (alors qu'un épisode ancien à -60 h hors fenêtre est ignoré)
Alors le critère de pluie récente / règle « boue » est déclenché pour S3 et pour NP2 selon leurs seuils respectifs, avec verdict « à risque » dans les deux cas
Et aucun tableau ou série d'historique météo n'est exposé dans la sortie destinée à l'usager
```

## Données

| Élément | Valeur |
|---|---|
| Horloge (`Horloge.maintenant()`) | `2026-06-15T06:00:00+04:00` (`TZ=UTC`) |
| Fenêtre `fenetrePluieRecenteHeures` | `48 heures` (`[2026-06-13T06:00 ; 2026-06-15T06:00[`) |
| Précipitations passées `Zone S3` | `30 mm` dans les `48 h` + `90 mm` à `-60 h` (hors fenêtre) |
| Précipitations passées `Zone NP2` | `70 mm` dans les `48 h` |
| Seuils injectés (`R-10`, `R-06`) | Pilote `S3` règle « boue » : `>= 25 mm` (`à risque`, règle propre de sentier) ; Grille générale `NP2` : `>= 40 mm` (`défavorable`), `>= 60 mm` (`à risque`) |

## Résultat attendu, calculé à la main

| Sentier | Cumul retenu sur `48 h` | Critère déclenché | Historique météo exposé |
|---|---:|---|---|
| `S3` (pilote) | `30 mm` (`90 mm` à `-60 h` exclu) | Règle « boue » `S3` (`à risque`, motif pluie récente) | Aucun relevé daté ni cumul horaire exposé |
| `NP2` (non pilote) | `70 mm` | Critère grille générale pluie récente (`à risque`) + mention `indicatif, sentier non calibré` | Aucun relevé daté ni cumul horaire exposé |

## Ce que ce cas ne vérifie pas

- L'indisponibilité de la source de pluie récente (`R-07`) → `CASE-CALC-27` ;
- Les autres seuils horaires des sentiers pilotes → `CASE-CALC-23`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_26_pluie_recente_fenetre_configurable_sans_historique_expose`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-26.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie l'exclusion des pluies antérieures à la fenêtre configurée (`48 h`) et l'application aux sentiers pilotes et non pilotes.
- [ ] Le test vérifie qu'aucun historique météo chiffré n'est retourné dans le contrat destiné à l'usager.
- [ ] Le nom du test contient `CASE_CALC_26`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

