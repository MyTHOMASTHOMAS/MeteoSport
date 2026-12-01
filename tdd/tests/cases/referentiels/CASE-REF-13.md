# CASE-REF-13 — Source externe de points d'eau : date de mise à jour et indisponibilité sans donnée supposée (R-07, REQ-104)

**Spécification :** `SPEC-REF-03`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-002`, `ADR-003`, `ADR-005`, `ADR-007`, `ADR-011`

## Ce que ce cas protège

Afin que les points d'eau issus d'une source externe gratuite (ex. extraction OpenStreetMap, `CR-001/Q35`) respectent la transparence `REQ-104` et le filet de sûreté `R-07` (`cas limite 4`), le référentiel doit conserver la date de mise à jour de leur source externe et, lorsque cette source est indisponible ou plus ancienne que l'âge maximal paramétré (sous horloge contrôlée `Horloge.maintenant()`), exposer la dernière date connue et signaler l'indisponibilité/péremption sans supposer la présence ou l'absence de points d'eau. *(Extension inter-specs alignée sur `SPEC-CALC-05`.)*

## Cas

```gherkin
Étant donné la base de test "db-test" contenant des points d'eau provenant d'une source externe avec dateMiseAJourSource = 2026-06-01T08:00:00+04:00
Et un âge maximal paramétré de 30 jours pour la fraîcheur des points d'eau
Quand Horloge.maintenant() vaut 2026-06-15T10:00:00+04:00 (âge 14 jours <= 30 jours)
Alors le dépôt et le service restituent les points d'eau avec leur dateMiseAJourSource = "2026-06-01T08:00:00+04:00" et statut frais ("courante")
Quand Horloge.maintenant() avance au 2026-07-05T10:00:00+04:00 (âge 34 jours > 30 jours, donnée périmée) ou que la source est marquée indisponible (cas limite 4)
Alors l'indisponibilité ou péremption est explicitement signalée avec conservation de la dernière date connue ("2026-06-01T08:00:00+04:00") sans donnée ni disponibilité inventée
```

## Données

| Élément | Valeur |
|---|---|
| Âge maximal paramétré (`ADR-003`) | `30 jours` |
| `dateMiseAJourSource` enregistrée | `2026-06-01T08:00:00+04:00` (`TZ=UTC`) |
| Instant `T1` (frais) / `T2` (expiré) | `T1 = 2026-06-15T10:00:00+04:00` (`14 j`) ; `T2 = 2026-07-05T10:00:00+04:00` (`34 j`) |

## Résultat attendu, calculé à la main

| Scénario | État fraîcheur | Date restituée | Comportement attendu |
|---|---|---|---|
| `T1` (`14 j <= 30 j`) | `courante` | `2026-06-01T08:00:00+04:00` | Points d'eau exploitables avec date source |
| `T2` (`34 j > 30 j`) | `perimee` | `2026-06-01T08:00:00+04:00` (dernière connue) | Signalement explicite péremption/indisponibilité (`R-07`, `REQ-104`), aucune supposition sur la présence réelle d'eau |
| Source coupée sans historique | `indisponible` | `null` (zéro date inventée) | Signalement explicite d'indisponibilité |

## Ce que ce cas ne vérifie pas

- La conservation initiale de cette date au moment de l'import → `CASE-REF-24` ;
- L'effet côté affichage utilisateur → `CASE-CALC-38`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_13_source_externe_points_eau_date_et_peremption`
**Fichier :** `server/tests/tests-integration/ref/case-ref-13.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie le basculement de `courante` à `perimee` en faisant avancer `Horloge.maintenant()` (`ADR-011` point 10).
- [ ] Le test vérifie la conservation de la dernière date connue sans donnée inventée ni date fabriquée si aucune donnée antérieure n'existe.
- [ ] Le nom du test contient `CASE_REF_13`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

