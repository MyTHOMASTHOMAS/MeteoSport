# CASE-CALC-17 — Prévision absente ou périmée sur une zone : aucune condition supposée et avertissement nominatif (R-07, REQ-103)

**Spécification :** `SPEC-CALC-04`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-008`, `ADR-011`

## Ce que ce cas protège

Afin qu'une panne ou péremption météo (`R-07`, `REQ-103`) ne fasse jamais croire à un équipement complet par défaut, une prévision manquante ou périmée sur une zone traversée doit : (1) maintenir le calcul sur les autres zones disponibles, (2) ne jamais inventer de condition météo clémente ou extrême sur la zone en défaut, et (3) émettre un message explicite nommant la ou les zones sans prévision utilisable (`SPEC-METEO-06`).

## Cas

```gherkin
Étant donné un parcours traversant Zone 1 (prévision fraîche avec pluie >= 0,5 mm/h à 08:00) et Zone 2 (prévision absente ou périmée selon la fraîcheur configurée)
Quand la recommandation d'équipement est calculée sous horloge explicite
Alors la liste inclut les équipements déclenchés sur Zone 1 ("Veste imperméable")
Et aucune condition météo n'est supposée ou ajoutée pour Zone 2
Et un message d'information explicite nomme "Zone 2" et indique que sa prévision météo est absente ou périmée
```

## Données

| Élément | Valeur |
|---|---|
| Horloge simulée (`Horloge.maintenant()`) | `2026-06-15T06:00:00+04:00` (`TZ=UTC`) |
| Fraîcheur maximale prévision (`SPEC-ARCH-05`) | `360 minutes` (`6 h`) |
| `Zone 1` (`08:00`, aller) | Prévision collectée à `2026-06-15T05:00:00+04:00` (fraîche) : `pluie = 1,5 mm/h` |
| `Zone 2` (`10:00`, sommet) | Cas A : aucune prévision (`null`) ; Cas B : prévision collectée à `2026-06-14T22:00:00+04:00` (âge `8 h > 6 h`, périmée) |

## Résultat attendu, calculé à la main

| Grandeur | Cas A (`Zone 2` absente) & Cas B (`Zone 2` périmée) |
|---|---|
| Équipement retenu | Liste de base + `Veste imperméable`, `Protection de sac` (motif `Zone 1`, `08:00`) |
| Ajouts imputés à `Zone 2` | `0` (aucune condition inventée ni supposée favorable) |
| Message explicite (`SPEC-METEO-06`) | Présent, nomme `Zone 2`, signale la prévision manquante / périmée |

## Ce que ce cas ne vérifie pas

- Le blocage ou marquage `verdict incomplet` côté verdict → `CASE-CALC-27` ;
- L'impact sur le ravitaillement en eau si température manquante → `CASE-CALC-37`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_17_equipement_prevision_absente_ou_perimee_par_zone`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-17.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie les deux sous-cas (`prévision null` et `prévision périmée`) sans polluer `Zone 1`.
- [ ] Le test vérifie que le message nomme explicitement `Zone 2`.
- [ ] Le nom du test contient `CASE_CALC_17`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

