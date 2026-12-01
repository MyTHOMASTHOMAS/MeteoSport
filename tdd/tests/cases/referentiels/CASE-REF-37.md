# CASE-REF-37 — Arbitrage d'informations d'état externes contradictoires (plus récente, « fermé » l'emporte, priorité R-08)

**Spécification :** `SPEC-REF-06`
**Critère d'acceptation :** `AC-7`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-005`, `ADR-007`, `ADR-008`, `ADR-011`

## Ce que ce cas protège

Afin que le moteur d'état (`trail-status.engine.ts` `SRV-DOM-046`) tranche de façon déterministe et prudente en présence de flux multiples (`cas limite 6`, décision d'équipe du 26/11/2026) : (1) pour une **même source**, l'information la plus récente fait foi (même si la plus récente réouvre le sentier), (2) entre **deux sources distinctes à jour** sans priorité définie au catalogue (`SPEC-METEO-01`), l'état le plus restrictif (« `fermé` ») l'emporte par prudence quelle que soit l'heure respective, et (3) un forçage administrateur actif `R-08` prime toujours sur toutes les sources externes.

## Cas

```gherkin
Étant donné trois scénarios d'informations externes toutes à jour (Horloge = 2026-06-15T12:00:00+04:00, TZ=UTC) sur le sentier S1 :
  - M1 (même source) : source A déclare "fermé" à 08:00 puis "ouvert" à 10:00 (et ordre d'entrée inversé dans le tableau) -> "ouvert" (plus récente)
  - M2 (deux sources distinctes sans priorité catalogue) : source A déclare "ouvert" à 11:00 (plus récente) et source B déclare "fermé" à 09:00 -> "fermé" (état le plus restrictif l'emporte par prudence)
  - M3 (forçage R-08 actif "ouvert") : mêmes sources qu'en M2 + forçage admin "ouvert" actif -> "ouvert" (sous réserve d'absence de critère pilote déclenché)
Quand trail-status.engine fusionne ces informations d'état
Alors M1 retient "ouvert" (date 10:00), M2 retient "fermé" (estDesactive = true, date 09:00) et M3 applique le forçage "ouvert" prioritaire
```

## Données

| Scénario (`cas limite 6`) | Flux d'entrée (tous frais `<= 24 h`) | Forçage `R-08` |
|---|---|---|
| `M1` (même source) | `[srcA: fermé @ 08:00, srcA: ouvert @ 10:00]` | Aucun |
| `M2` (`2` sources distinctes) | `[srcA: ouvert @ 11:00, srcB: fermé @ 09:00]` (aucune priorité dans `SPEC-METEO-01`) | Aucun |
| `M3` (priorité `R-08`) | Identique à `M2` (`srcB: fermé @ 09:00`) | Forçage `R-08` actif `"ouvert"` (`11:30`) |

## Résultat attendu, calculé à la main

| Scénario | Règle appliquée | État résultant | `estDesactive` |
|---|---|---|---:|
| `M1` | Plus récente pour une même source (`10:00 > 08:00`) | `ouvert` (`10:00`) | `false` |
| `M2` | État le plus restrictif entre sources distinctes à jour | `fermé` (`09:00`, invariant à l'ordre du tableau) | `true` |
| `M3` | Priorité absolue du forçage `R-08` sur sources externes | `ouvert` (`estForcage = true`, `11:30`) | `false` |

## Ce que ce cas ne vérifie pas

- La neutralisation d'un forçage « ouvert » si un critère de sécurité du panel pilote se déclenche → `CASE-TRAIL-18`..`22`, `CASE-ADMIN-02` ;
- La bascule lorsque l'une des deux sources est devenue périmée → `CASE-REF-34`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_37_arbitrage_etats_externes_contradictoires_meme_source_multi_sources_et_r08`
**Fichier :** `server/tests/tests-unitaires/ref/case-ref-37.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie `M1` (plus récente d'une même source), `M2` (`« fermé »` l'emporte entre deux sources distinctes à jour quel que soit l'ordre d'entrée) et `M3` (priorité `R-08`).
- [ ] Le nom du test contient `CASE_REF_37`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

