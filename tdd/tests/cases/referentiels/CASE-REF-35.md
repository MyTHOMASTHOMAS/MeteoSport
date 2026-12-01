# CASE-REF-35 — Données marines des spots : rattachement avec date ou indisponibilité sans valeur inventée (R-07, REQ-104)

**Spécification :** `SPEC-REF-06`
**Critère d'acceptation :** `AC-5`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-003`, `ADR-005`, `ADR-008`, `ADR-011`

## Ce que ce cas protège

Afin que les conditions en mer rattachées à un spot (`REQ-024`, `REQ-104`, `R-07`) soient toujours exactes et honnêtes (`cas limite 7`), les données marines reçues doivent être associées au spot concerné (par son identifiant, sa `position précise` ou sa zone côtière) avec leur date de mise à jour, et lorsque aucune donnée marine n'a été reçue ou que la dernière donnée reçue est périmée, aucune valeur marine ni fausse date ne doit être inventée (statut indisponible/périmé + dernière date connue s'il y en a une).

## Cas

```gherkin
Étant donné trois spots SP_FRAIS, SP_PERIME et SP_AUCUNE et un âge maximal de fraîcheur marine fixé à 6 heures sous Horloge = 2026-06-15T12:00:00+04:00 (TZ=UTC)
Et des données marines rattachées à SP_FRAIS via sa position précise (MAJ 10:00+04:00, houle 1,1 m) et à SP_PERIME via son identifiant (MAJ 04:00+04:00, âge 8 h > 6 h), et aucune donnée pour SP_AUCUNE (cas limite 7)
Quand le moteur rattache et évalue la fraîcheur des données marines des trois spots
Alors SP_FRAIS expose houle = 1,1 m avec dateMiseAJour = "2026-06-15T10:00:00+04:00"
Et SP_PERIME marque ses données marines "perimee" / indisponibles, n'expose aucune valeur de houle exploitée et conserve dateMiseAJour = "2026-06-15T04:00:00+04:00"
Et SP_AUCUNE marque ses données marines "indisponible", sans valeur inventée et avec dateMiseAJour = null
```

## Données

| Spot | Clé de rattachement | Donnée reçue (`SourceSimulee`) | Âge sous `Horloge = 12:00+04:00` (max `6 h`) |
|---|---|---|---:|
| `SP_FRAIS` | `position précise` `(-21.028, 55.222)` | Houle `1,1 m`, MAJ `10:00+04:00` | `2 h <= 6 h` (`courante`) |
| `SP_PERIME` | `spotId = "SP_PERIME"` | Houle `0,7 m`, MAJ `04:00+04:00` | `8 h > 6 h` (`perimee`) |
| `SP_AUCUNE` (`cas limite 7`) | Aucune | Aucune donnée reçue | — (`indisponible`) |

## Résultat attendu, calculé à la main

| Spot | État fraîcheur | Valeur marine exposée | `dateMiseAJour` |
|---|---|---|---:|
| `SP_FRAIS` | `courante` | `houle = 1,1 m` | `2026-06-15T10:00:00+04:00` |
| `SP_PERIME` | `perimee` (indisponible) | `null` (aucune valeur périmée utilisée) | `2026-06-15T04:00:00+04:00` |
| `SP_AUCUNE` | `indisponible` | `null` (zéro valeur inventée) | `null` (zéro date inventée) |

## Ce que ce cas ne vérifie pas

- La consommation dans le classement de recommandation pêche → `CASE-PECHE-02` ;
- Les prévisions météo de la fiche spot → `CASE-PECHE-03`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_35_donnees_marines_rattachement_date_et_repli_indisponible`
**Fichier :** `server/tests/tests-unitaires/ref/case-ref-35.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie le rattachement par `position précise`, par identifiant/zone, la fraîcheur sous `Horloge` (`TZ=UTC`) et la non-réutilisation des valeurs périmées.
- [ ] Le test vérifie la conservation de la dernière date connue vs `null` sans aucune date ni valeur inventée (`cas limite 7`).
- [ ] Le nom du test contient `CASE_REF_35`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

