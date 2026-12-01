# CASE-CALC-21 — Calcul du verdict à trois valeurs, agrégation par sévérité maximale et double verdict

**Spécification :** `SPEC-CALC-06`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-003`, `ADR-008`

## Ce que ce cas protège

Afin que le randonneur obtienne une synthèse immédiate et prudente des risques de sa sortie, le verdict doit prendre exactement l'une des trois valeurs ordonnées `favorable < défavorable < à risque`, retenir systématiquement la gravité maximale parmi tous les critères évalués (inconfort → `défavorable`, danger ou sentier fermé `R-02` → `à risque`), et calculer un verdict distinct pour l'itinéraire choisi et pour l'itinéraire conseillé (`cas limite 7`).

## Cas

```gherkin
Étant donné une grille générale paramétrée (seuils d'inconfort et de danger pour vent, pluie, froid, chaleur)
Et quatre scénarios :
  - S1 : tous critères en dessous des seuils d'inconfort -> favorable
  - S2 : vent en inconfort (50 km/h) sur un tronçon et tous autres critères verts -> défavorable
  - S3 : vent en inconfort sur l'aller (50 km/h) ET vent en danger (85 km/h) sur le sommet -> à risque
  - S4 : météo verte partout mais un tronçon est un sentier fermé R-02 (cas limite 8) -> à risque
Et qu'un itinéraire conseillé parallèle ne traverse aucun danger ni fermeture mais subit un inconfort de chaleur (cas limite 7)
Quand le moteur calcule le verdict
Alors S1 = "favorable", S2 = "défavorable", S3 = "à risque" et S4 = "à risque"
Et l'itinéraire choisi et l'itinéraire conseillé reçoivent chacun leur propre verdict ("à risque" vs "défavorable")
```

## Données

*Seuils généraux paramétrés pour le test (`R-19`, en attente de validation client dans `tdd/docs/regles-calcul.md`) :*

| Critère | Seuil inconfort (`défavorable`) | Seuil danger (`à risque`) |
|---|---|---|
| Vent en rafales | `>= 45 km/h` | `>= 80 km/h` |
| Température élevée | `>= 28 °C` | `>= 34 °C` |
| Pluie horaire | `>= 2 mm/h` | `>= 10 mm/h` |
| Statut sentier `R-02` | — | `fermé` |

| Scénario | Observations sur les tronçons | Itinéraire conseillé éventuel |
|---|---|---|
| `S1` | `22 °C`, vent `20 km/h`, pluie `0 mm/h`, sentiers `ouvert` | Aucun |
| `S2` | `22 °C`, vent `50 km/h` (Zone A), pluie `0 mm/h`, sentiers `ouvert` | Aucun |
| `S3` | Aller `50 km/h` + Sommet `85 km/h` (Zone B) | Variante abritée à `29 °C`, vent `25 km/h`, sentiers `ouvert` |
| `S4` (`cas limite 8`) | `20 °C`, vent `15 km/h`, pluie `0 mm/h`, `Sentier X` `fermé R-02` | Variante ouverte à `20 °C`, vent `15 km/h` |

## Résultat attendu, calculé à la main

| Scénario | Gravité maximale calculée | Verdict choisi | Verdict conseillé |
|---|---|---|---|
| `S1` | `aucun seuil franchi` | `favorable` | — |
| `S2` | `inconfort` (`50 >= 45`) | `défavorable` | — |
| `S3` (`cas limite 7`) | `max(inconfort, danger) = danger` | `à risque` | `défavorable` (`29 >= 28 °C`) |
| `S4` (`cas limite 8`) | `sentier fermé R-02` → `danger` | `à risque` | `favorable` |

## Ce que ce cas ne vérifie pas

- Le détail des motifs par zone, heure et forçage `R-08` → `CASE-CALC-22` ;
- Les règles propres aux sentiers pilotes → `CASE-CALC-23` ;
- L'incomplétude due à une donnée absente ou heure non estimable → `CASE-CALC-27`, `CASE-CALC-39`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_21_verdict_trois_valeurs_max_severite_et_double_verdict`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-21.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie `favorable`, `défavorable` et `à risque` avec règle du maximum et fermeture `R-02`.
- [ ] Le test vérifie la séparation stricte entre verdict de l'itinéraire choisi et verdict de l'itinéraire conseillé (`cas limite 7`).
- [ ] Le nom du test contient `CASE_CALC_21`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

