# CASE-CALC-18 — Points d'eau dans le rayon max, sur sentier fermé, déduplication et date source

**Spécification :** `SPEC-CALC-05`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** modéré
**ADR liés :** `ADR-003`, `ADR-008`

## Ce que ce cas protège

Afin que l'usager visualise exactement les points d'eau potentiels situés le long de sa sortie sans doublons ni données fantômes, la sélection doit retenir les points d'eau dans la distance maximale paramétrée (`SPEC-ARCH-05`) sur l'aller et le retour (`cas limite 1`), les afficher même si le sentier associé est fermé ou désactivé (`cas limite 2`), dédupliquer un point commun à plusieurs sentiers ou vu à l'aller et au retour (`cas limite 5`), et exposer la date de mise à jour de source lorsqu'elle est externe (`SPEC-REF-03`).

## Cas

```gherkin
Étant donné une distance maximale paramétrée de 500 m autour du tracé
Et quatre points d'eau :
  - P1 "Source Bébour" à 120 m sur Sentier A (traversé à l'aller et au retour, jonction avec Sentier B, source externe mise à jour le 2026-05-20)
  - P2 "Fontaine Takamaka" à 450 m sur Sentier B (statut fermé/désactivé R-02)
  - P3 "Borne Hors Zone" à 800 m (> 500 m)
  - P4 "Robinet Retour" à 300 m visible sur la branche retour
Quand le moteur identifie les points d'eau de l'itinéraire aller-retour
Alors P1, P2 et P4 sont retournés et P3 est exclu (> 500 m)
Et P1 n'apparaît qu'une seule fois malgré la jonction et le passage aller-retour (cas limite 5)
Et P2 reste affiché malgré la fermeture du sentier (cas limite 2)
Et P1 expose la date de mise à jour de sa source externe ("2026-05-20")
```

## Données

| Point d'eau | Distance au tracé | Sentiers / Passages | Source / Date MAJ | Attendu |
|---|---:|---|---|---|
| `P1` (`Source Bébour`) | `120 m` | `Sentier A` + `Sentier B` (aller + retour) | Externe (`2026-05-20`) | Inclus `1` fois |
| `P2` (`Fontaine Takamaka`) | `450 m` | `Sentier B` (`fermé R-02`) | Interne | Inclus (`cas limite 2`) |
| `P3` (`Borne Hors Zone`) | `800 m` | `Sentier A` (`> rayonMaxM = 500 m`) | Interne | Exclu |
| `P4` (`Robinet Retour`) | `300 m` | Branche retour | Interne | Inclus (`cas limite 1`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue |
|---|---|
| Identifiants retournés | `["P1", "P2", "P4"]` (cardinal `3`, zéro doublon sur `P1`, `P3` absent) |
| Métadonnée source `P1` | `dateMiseAJourSource = "2026-05-20"` |
| Statut sentier sur `P2` | N'exclut pas `P2` des résultats |

## Ce que ce cas ne vérifie pas

- La mention obligatoire de réserve d'eau `R-09` → `CASE-CALC-19` ;
- L'absence totale de points d'eau connus ou source indisponible → `CASE-CALC-20`, `CASE-CALC-38` ;
- La non-réduction de la quantité d'eau calculée → `CASE-CALC-13`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_18_points_eau_rayon_sentier_ferme_deduplication_et_date`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-18.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie le filtrage par `rayonMaxM` paramétré, l'aller-retour, la présence sur sentier fermé et la déduplication.
- [ ] Le test vérifie l'exposition de la date de mise à jour de la source externe.
- [ ] Le nom du test contient `CASE_CALC_18`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

