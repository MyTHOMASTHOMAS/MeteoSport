# CASE-REF-31 — Rattachement des données externes par élément (y compris multi-sentiers) avec conservation de la date

**Spécification :** `SPEC-REF-06`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-005`, `ADR-007`, `ADR-008`

## Ce que ce cas protège

Afin que chaque élément du référentiel restitue des informations externes fidèlement rattachées et datées (`REQ-032`, `REQ-104`), une information externe doit être rattachée à l'ensemble des éléments concernés (y compris lorsqu'une même décision/information porte sur plusieurs sentiers, `cas limite 1`) avec sa date exacte, tandis qu'un élément n'ayant reçu aucune information reste strictement sans date.

## Cas

```gherkin
Étant donné trois sentiers S1, S2 et S3 du référentiel
Et un lot d'informations d'état reçu d'une source externe à 2026-06-15T07:30:00+04:00 indiquant que "arrêté secteur Sud" ferme simultanément [S1, S2] (cas limite 1)
Et aucune information reçue pour S3
Quand le moteur de rattachement associe ces données externes aux sentiers (Horloge = 2026-06-15T08:00:00+04:00, TZ=UTC)
Alors S1 et S2 reçoivent tous deux l'état "fermé" et la date "2026-06-15T07:30:00+04:00"
Et S3 reste sans date (dateInfoEtat = null) et sans état externe rattaché
```

## Données

| Élément | Information externe reçue | Horodatage source | Attendu |
|---|---|---:|---|
| `S1`, `S2` (`cas limite 1`) | Fermeture commune `[S1, S2]` | `2026-06-15T07:30:00+04:00` | `fermé`, `dateInfoEtat = 2026-06-15T07:30:00+04:00` |
| `S3` | Aucune | — | Aucun état rattaché, `dateInfoEtat = null` |

## Résultat attendu, calculé à la main

| Sentier | État rattaché | `dateInfoEtat` |
|---|---|---:|
| `S1` | `fermé` | `2026-06-15T07:30:00+04:00` |
| `S2` | `fermé` | `2026-06-15T07:30:00+04:00` |
| `S3` | `aucune information d'état` | `null` |

## Ce que ce cas ne vérifie pas

- Le rejet et la consignation d'une information visant un élément hors référentiel → `CASE-REF-32` ;
- La péremption d'état et l'absence historique détaillée → `CASE-REF-34`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_31_rattachement_externe_multi_sentiers_avec_date_et_sans_date`
**Fichier :** `server/tests/tests-unitaires/ref/case-ref-31.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie le rattachement d'une même information externe sur plusieurs sentiers (`cas limite 1`) avec sa date exacte sous `TZ=UTC`.
- [ ] Le test vérifie qu'un sentier sans donnée externe reste avec `dateInfoEtat = null`.
- [ ] Le nom du test contient `CASE_REF_31`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

