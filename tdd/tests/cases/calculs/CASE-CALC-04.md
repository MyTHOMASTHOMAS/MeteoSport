# CASE-CALC-04 — Cumul des heures de passage (aller/retour), plage entrée–sortie, coucher du soleil et arrondi d'affichage

**Spécification :** `SPEC-CALC-01`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-005`, `ADR-008`, `ADR-011`

## Ce que ce cas protège

L'heure estimée de passage conditionne directement l'évaluation des prévisions météo (`R-03`, `SPEC-METEO-04`) et des règles de sécurité sur chaque tronçon, tant à l'aller qu'au retour (où le dénivelé s'inverse). Le calcul doit cumuler exactement la plage `[entrée ; sortie]` en heure de La Réunion (`UTC+4`) sous fuseau processus `UTC`, sans inclure de pause ni appliquer d'arrondi avant l'affichage (`pas de 5 min`), et signaler toute arrivée après le coucher du soleil ou après minuit (`cas limite 6`).

## Cas

```gherkin
Étant donné une exécution sous fuseau processus "UTC" et une heure de départ saisie à "2026-12-01T06:00:00+04:00" (La Réunion UTC+4)
Et un trajet en aller-retour composé à l'aller de T1 (estimé 1h30) et T2 (estimé 2h00), et au retour de T2 inverse (estimé 1h15) et T1 inverse (estimé 1h00)
Et l'heure locale du coucher du soleil fournie en entrée ("18:35+04:00")
Quand le moteur calcule les heures estimées de passage
Alors à l'aller T1 va de 06h00 à 07h30 et T2 de 07h30 à 09h30 (arrivée aller 09h30)
Et le retour commence à 09h30 : T2 inverse va de 09h30 à 10h45 et T1 inverse de 10h45 à 11h45 (retour au départ à 11h45, pauses exclues)
Et avec un départ tardif à "17:00+04:00", l'arrivée à "22:45" déclenche le signalement explicite après coucher du soleil
Et avec un départ nocturne à "21:00+04:00" sur le même trajet (durée totale 345 min), l'arrivée à "02:45+04:00" le lendemain déclenche le signalement explicite après minuit
```

## Données

| Élément | Valeur |
|---|---:|
| Départ nominal (`UTC+4`) | `06:00` (sous `TZ=UTC` pour valider l'indépendance fuseau machine, `ADR-011` pt 7) |
| Durées aller (`T1`, `T2`) | `T1 = 90 min` (`1 h 30`), `T2 = 120 min` (`2 h 00`) |
| Durées retour (`T2 inv.`, `T1 inv.`) | `T2 inv. = 75 min` (`1 h 15`), `T1 inv. = 60 min` (`1 h 00`) |
| Durée totale aller-retour | `345 min` (`5 h 45`) |
| Données astronomiques injectées | Coucher du soleil `18:35+04:00` |
| Sous-cas `cas limite 6` — coucher | Départ `17:00+04:00` → arrivée `22:45+04:00` |
| Sous-cas `cas limite 6` — minuit | Départ `21:00+04:00` → arrivée `02:45+04:00` (lendemain) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Plages aller (`T1`, `T2`) | `[06:00 ; 07:30]`, `[07:30 ; 09:30]` | `06:00 + 90 min = 07:30` ; `+ 120 min = 09:30` |
| Plages retour (`T2 inv.`, `T1 inv.`) | `[09:30 ; 10:45]`, `[10:45 ; 11:45]` | `09:30 + 75 min = 10:45` ; `+ 60 min = 11:45` |
| Signalement départ `17:00` | `apresCoucherSoleil = true`, `apresMinuit = false` | `17:00 + 345 min = 22:45 > 18:35` et `22:45 < 00:00+1j` |
| Signalement départ `21:00` | `apresCoucherSoleil = true`, `apresMinuit = true` | `21:00 + 345 min = 02:45` (lendemain) |
| Précision affichage | Arrondi aux `5 min` à l'affichage ; calcul interne exact | Ex. `73 min` bruts gardés pour le cumul, affichés `1 h 15` |

## Ce que ce cas ne vérifie pas

- La formule effort équivalent / dénivelé → `CASE-CALC-01`, `CASE-CALC-02` ;
- Le découpage horaire côté `METEO` pour un tronçon chevauchant deux heures → `CASE-METEO-*`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_04_heures_passage_cumul_aller_retour_et_coucher_soleil`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-04.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie les plages `[entrée ; sortie]` en heure `UTC+4` sous environnement `TZ=UTC` à l'aller et au retour (avec temps retour recalculé selon dénivelé inverse).
- [ ] Le test vérifie l'absence de pause intégrée, la conservation de l'arrondi aux 5 minutes à l'affichage uniquement, le signalement après coucher du soleil (départ `17:00`) et après minuit (départ `21:00` → arrivée `02:45`) (`cas limite 6`).
- [ ] Le nom du test contient `CASE_CALC_04`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

