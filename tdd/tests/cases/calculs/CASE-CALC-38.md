# CASE-CALC-38 — Source de points d'eau indisponible ou périmée : aucun point affiché et message nominatif (R-07, REQ-103)

**Spécification :** `SPEC-CALC-05`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-008`, `ADR-011`

## Ce que ce cas protège

Afin que l'utilisateur ne confonde jamais une panne ou péremption du référentiel des points d'eau (`R-07`, `REQ-103`, `SPEC-CALC-05` `cas limite 4`) avec une absence réelle de points d'eau sur le terrain, une source indisponible ou périmée doit : (1) n'afficher aucun point d'eau périmé ni supposer leur absence sur le terrain, (2) émettre un message explicite nommant l'itinéraire ou le sentier affecté (`SPEC-METEO-06`), et (3) conserver l'avertissement obligatoire `R-09`.

## Cas

```gherkin
Étant donné un itinéraire "Sentier Mafate" (horodatage courant 2026-06-15T06:00:00+04:00, fraîcheur max points d'eau = 30 jours)
Quand la source de points d'eau est soit indisponible (null / erreur source), soit périmée (dernière mise à jour 2026-04-01, âgée de 75 jours > 30 jours)
Alors aucun point d'eau n'est affiché ni supposé absent (sourceIndisponible = true)
Et un message explicite nomme "Sentier Mafate" et indique que la liste des points d'eau n'a pas pu être obtenue ou est périmée
Et l'avertissement obligatoire R-09 (disponibilité variable, emporter toute sa réserve d'eau) reste affiché
```

## Données

| Élément | Cas A (source en erreur / absente) | Cas B (source périmée) |
|---|---|---|
| Sentier / itinéraire | `Sentier Mafate` | `Sentier Mafate` |
| Horloge (`Horloge.maintenant()`) | `2026-06-15T06:00:00+04:00` (`TZ=UTC`) | `2026-06-15T06:00:00+04:00` (`TZ=UTC`) |
| Fraîcheur max points d'eau (`SPEC-ARCH-05`) | `30 jours` | `30 jours` |
| État source | `indisponible` (`null`) | MAJ `2026-04-01` (`75 jours > 30 jours`), contenait `P1` périmé |

## Résultat attendu, calculé à la main

| Grandeur | Cas A & Cas B |
|---|---|
| `pointsEau` affichés | `[]` (y compris suppression de `P1` périmé dans Cas B) |
| `sourceIndisponible` | `true` |
| `message` (`SPEC-METEO-06`) | Présent, nomme `"Sentier Mafate"`, signale source indisponible / périmée sans prétendre qu'il n'existe aucun point d'eau |
| `avertissementObligatoireR09` | Présent et actif (`R-09`) |

## Ce que ce cas ne vérifie pas

- Une source disponible et fraîche sans aucun point d'eau dans le rayon → `CASE-CALC-20` ;
- La recherche nominale avec points d'eau frais → `CASE-CALC-18`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_38_source_points_eau_indisponible_ou_perimee_message_et_r09`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-38.test.ts`

## Revue du test automatisé

- [ ] Le test couvre la source indisponible et la source périmée (même si des données périmées existaient).
- [ ] Le test vérifie `sourceIndisponible = true`, la mention nominative de `"Sentier Mafate"` et la présence permanente de `R-09`.
- [ ] Le nom du test contient `CASE_CALC_38`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

