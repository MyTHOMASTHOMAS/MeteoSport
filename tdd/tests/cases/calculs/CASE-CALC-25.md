# CASE-CALC-25 — Vigilance officielle majeure prioritaire, ciblage géographique et source indisponible (R-19, R-07)

**Spécification :** `SPEC-CALC-06`
**Critère d'acceptation :** `AC-5`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-008`, `ADR-011`

## Ce que ce cas protège

Afin que les alertes officielles (ex. vigilance orange, rouge ou alerte cyclonique) priment sur tout calcul local tout en évitant les faux positifs hors parcours, une vigilance majeure touchant une zone ou commune traversée doit apparaître en priorité absolue et interdire le verdict `favorable` (en classant `à risque`), une vigilance sur un secteur non traversé doit être ignorée (`cas limite 5`), et une source de vigilance indisponible ou périmée (`cas limite 9`, `R-07`) doit empêcher un verdict `favorable` en marquant `verdict incomplet` et en invitant à consulter les bulletins officiels.

## Cas

```gherkin
Étant donné une météo prévue localement clémente sur les communes C1 et C2 traversées par l'itinéraire
Quand une vigilance officielle majeure ("orange") concerne C2 (et un autre cas concerne C3 hors parcours, cas limite 5)
Alors la vigilance sur C2 est affichée en priorité absolue avant les autres critères et impose un verdict "à risque"
Et la vigilance sur C3 hors parcours n'altère pas un verdict "favorable"
Quand la source des vigilances pour C1/C2 est indisponible ou périmée (cas limite 9)
Alors le moteur ne suppose jamais l'absence de vigilance, produit un verdict au moins "défavorable" avec la mention "verdict incomplet" et invite à consulter les bulletins officiels en nommant C1/C2
```

## Données

| Scénario | Communes / zones traversées | État source vigilance (`SPEC-ARCH-05` fraîcheur `180 min`) | Météo locale |
|---|---|---|---|
| `V1` (Vigilance majeure sur parcours) | `C1`, `C2` | `C2` : vigilance `orange` (`frais`) ; `C1` : `verte` | Clémente (`21 °C`, vent `15 km/h`, pluie `0`) |
| `V2` (`cas limite 5`, hors parcours) | `C1`, `C2` | `C1`, `C2` : `vertes` ; `C3` (hors tracé) : vigilance `rouge` | Clémente |
| `V3` (`cas limite 9`, source absente/périmée) | `C1`, `C2` | `null` ou périmée (`âge > 180 min` sous `Horloge.maintenant()`) | Clémente |

## Résultat attendu, calculé à la main

| Scénario | Verdict | Alerte vigilance & ordre | Incomplétude |
|---|---|---|---|
| `V1` | `à risque` (jamais `favorable`) | Alerte majeure `C2 (orange)` en position `0` (prioritaire) | `false` |
| `V2` | `favorable` | Aucune alerte vigilance sur l'itinéraire (`C3` ignorée) | `false` |
| `V3` | `défavorable` (au moins) | Message nommant `C1`, `C2` invitant à consulter les bulletins officiels | `verdict incomplet` (`true`) |

## Ce que ce cas ne vérifie pas

- Les autres sources indisponibles (`prévision`, `pluie récente`, `statut sentier`) → `CASE-CALC-27` ;
- L'ordre de mise en forme littéraire de l'explication → `CASE-CALC-28`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_25_vigilance_officielle_prioritaire_filtrage_et_indisponibilite`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-25.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie l'alerte prioritaire et le passage à `à risque` pour une vigilance majeure traversée.
- [ ] Le test vérifie `cas limite 5` (vigilance hors parcours ignorée) et `cas limite 9` (source absente/périmée → `verdict incomplet` + invitation bulletins officiels).
- [ ] Le nom du test contient `CASE_CALC_25`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

