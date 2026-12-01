# CASE-CALC-31 — Contrôleur mécanique de fidélité controler(texte, faits, nomsReferentiel) (ADR-009)

**Spécification :** `SPEC-CALC-07`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-009`

## Ce que ce cas protège

Afin que l'IA locale ne puisse jamais halluciner un verdict optimiste, omettre une contrainte majeure ou inventer un seuil/une durée/une quantité (`ADR-009`), la fonction mécanique pure `controler(texte, faits, nomsReferentiel)` doit valider tout texte reformulé fidèle (et l'afficher avec la mention discrète « `texte rédigé automatiquement` ») mais rejeter tout écart factuel (`cas limite 1` contradiction de verdict, omission de critère/mention obligatoire, ou `cas limite 2` chiffre/entité inventé) afin de déclencher un repli immédiat sur le texte type.

## Cas

```gherkin
Étant donné des faits structurés : verdict "à risque", critère vent 85 km/h en Zone A (retour 13:00), sentier S1 (indicatif, sentier non calibré) et eau 3,00 L
Et un référentiel de noms connus contenant ["Zone A", "S1"]
Quand controler(texte, faits, nomsReferentiel) évalue successivement :
  - T1 (fidèle) : texte mentionnant "à risque", "Zone A", "85 km/h", "13:00", "retour", "S1", "indicatif, sentier non calibré", "3,00 L"
  - T2 (contradictoire, cas limite 1) : texte disant "sortie favorable" malgré faits.verdict = "à risque"
  - T3 (omission) : texte fidèle sur le verdict mais omettant la mention "indicatif, sentier non calibré" ou la localisation "Zone A"
  - T4 (invention, cas limite 2) : texte fidèle sur les faits connus mais ajoutant un seuil ou une durée inventée ("prévoir 5 h de marche et vent limité à 30 km/h")
Alors T1 est accepté (conforme = true) et retourné avec la mention "texte rédigé automatiquement"
Et T2, T3 et T4 sont rejetés (conforme = false), provoquant le repli sur le texte type
```

## Données

| Élément | Valeur |
|---|---|
| `faits` de référence | `verdict = "à risque"`, `zone = "Zone A"`, `critere = "vent 85 km/h"`, `heure = "13:00"`, `passage = "retour"`, `sentier = "S1"`, `mentionNonCalibre = true`, `eauLitres = 3.00` |
| `nomsReferentiel` | `["Zone A", "S1"]` (excluant `"Zone Fantôme"`) |
| Textes testés | `T1` (fidèle complet), `T2` (`"favorable"`), `T3` (sans `Zone A` ou sans mention non calibré), `T4` (ajout chiffre/entité hors `faits` : `30 km/h` ou `5 h` ou `Zone Fantôme`) |

## Résultat attendu, calculé à la main

| Candidat | Résultat `controler(...)` | Sortie utilisateur finale |
|---|---|---|
| `T1` | `{ conforme: true }` | Texte `T1` + mention discrète « `texte rédigé automatiquement` » (`estGenereParIA = true`) |
| `T2` (`cas limite 1`) | `{ conforme: false, motif: "verdict contredit" }` | Repli immédiat vers texte type (`estGenereParIA = false`) |
| `T3` (omission) | `{ conforme: false, motif: "fait manquant" }` | Repli immédiat vers texte type (`estGenereParIA = false`) |
| `T4` (`cas limite 2`) | `{ conforme: false, motif: "donnée non étayée" }` | Repli immédiat vers texte type (`estGenereParIA = false`) |

## Ce que ce cas ne vérifie pas

- Le branchement HTTP `msw` vers Ollama → `CASE-CALC-30`, `CASE-CALC-32` ;
- La rédaction exacte des textes types → `CASE-CALC-28`, `CASE-CALC-29`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_31_controleur_fidelite_ia_rejet_contradiction_omission_invention`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-31.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie `T1` (accepté + mention « `texte rédigé automatiquement` ») et les trois rejets `T2`, `T3`, `T4`.
- [ ] Le test vérifie le basculement effectif vers le texte type dès que `controler` retourne `false`.
- [ ] Le nom du test contient `CASE_CALC_31`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

