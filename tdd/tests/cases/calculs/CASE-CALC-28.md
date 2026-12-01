# CASE-CALC-28 — Texte type d'explication du verdict (fidélité, ordre et nuances)

**Spécification :** `SPEC-CALC-07`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-008`, `ADR-009`

## Ce que ce cas protège

Afin que l'explication du verdict soit toujours intelligible, exacte et 100 % reproductible (`ADR-009`), les textes types doivent restituer exactement la valeur du verdict, mentionner la vigilance majeure en premier (`cas limite 7`), détailler chaque critère déclenché avec sa localisation et son créneau (`aller` ou `retour`), indiquer explicitement `verdict incomplet` et les données manquantes si applicable (`cas limite 3`), porter la nuance `indicatif, sentier non calibré` (`cas limite 5`), et produire une formulation brève lorsque le verdict est `favorable` (`cas limite 6`).

## Cas

```gherkin
Étant donné des faits d'explication typés issus de quatre verdicts distincts :
  - V1 : "à risque" avec vigilance orange sur C2 ET vent 85 km/h en Zone A au retour à 13:00 (cas limite 7)
  - V2 : "défavorable" avec "verdict incomplet" suite à prévision absente en Zone B (cas limite 3)
  - V3 : "favorable" sur sentier non pilote NP1 (cas limite 5)
  - V4 : "favorable" complet sans alerte (cas limite 6)
Quand le rédacteur de textes types génère l'explication de chaque verdict
Alors chaque texte reprend exactement la valeur du verdict sans l'altérer
Et V1 place la vigilance orange de C2 en tête avant le vent de Zone A (13:00, retour)
Et V2 inclut "verdict incomplet" et nomme "Zone B" parmi les données manquantes
Et V3 inclut la mention "indicatif, sentier non calibré" pour NP1
Et V4 produit une formulation concise adaptée à un verdict favorable sans critère défavorable
```

## Données

| Scénario | Faits d'explication structurés (`faits`) | Contraintes de texte type attendues (`ADR-009`) |
|---|---|---|
| `V1` | `verdict = "à risque"`, `vigilances = [{ commune: "C2", niveau: "orange" }]`, `criteres = [{ nom: "vent", zone: "Zone A", heure: "13:00", passage: "retour", valeur: "85 km/h" }]` | Ordre : `vigilance C2 orange` avant `vent Zone A (13:00, retour)` |
| `V2` | `verdict = "défavorable"`, `incomplet = true`, `donneesManquantes = ["prévision Zone B"]` | Présence explicite de `défavorable`, `verdict incomplet` et `Zone B` |
| `V3` | `verdict = "favorable"`, `sentiersNonPilotes = ["NP1"]` | Présence de `favorable` et `indicatif, sentier non calibré` sur `NP1` |
| `V4` | `verdict = "favorable"`, `criteres = []`, `incomplet = false`, `sentiersNonPilotes = []` | Formulation brève sans critère alarmant |

## Résultat attendu, calculé à la main

| Scénario | Vérifications déterministes sur la chaîne retournée |
|---|---|
| `V1` | `indexOf("orange") < indexOf("Zone A")`, contient `"à risque"`, `"C2"`, `"Zone A"`, `"13:00"`, `"retour"` ; `estGenereParIA = false` |
| `V2` | Contient `"défavorable"`, `"verdict incomplet"` et `"Zone B"` ; `estGenereParIA = false` |
| `V3` | Contient `"favorable"`, `"NP1"` et `"indicatif, sentier non calibré"` |
| `V4` | Contient `"favorable"`, longueur bornée / concise, zéro faux critère |

## Ce que ce cas ne vérifie pas

- Le texte type de l'itinéraire conseillé → `CASE-CALC-29` ;
- L'appel optionnel à l'API externe Ollama et le contrôleur de fidélité `controler` → `CASE-CALC-30` à `CASE-CALC-32` (notamment `CASE-CALC-31`).

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_28_texte_type_explication_verdict`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-28.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie `V1` (vigilance en tête + aller/retour), `V2` (`verdict incomplet`), `V3` (`indicatif, sentier non calibré`) et `V4` (`favorable` bref).
- [ ] Le nom du test contient `CASE_CALC_28`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

