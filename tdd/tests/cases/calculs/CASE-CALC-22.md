# CASE-CALC-22 — Motifs détaillés des critères déclenchés, aller/retour et confidentialité R-08

**Spécification :** `SPEC-CALC-06`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-008`

## Ce que ce cas protège

Afin que le verdict soit immédiatement actionnable sans jamais divulguer d'information interne d'administration (`R-08`), chaque critère déclenché doit préciser la zone (ou le sentier/les communes), indiquer l'heure et le sens de passage (`aller` ou `retour`, `cas limite 2`) pour les critères horaires, et pour un forçage administrateur `R-08` mentionner uniquement le fait du forçage et sa date sans jamais exposer le `motif` ni l'`auteur` (`cas limite 8`).

## Cas

```gherkin
Étant donné un parcours où le vent dépasse le seuil d'inconfort (>= 45 km/h) en Zone A au retour (14:00) uniquement (cas limite 2)
Et où le Sentier B est fermé suite à un forçage administrateur R-08 posé le 2026-06-14 par auteur "admin_ivan" avec motif interne "Éboulement secteur Nord - enquête interne"
Quand le moteur génère la liste des critères déclenchés du verdict
Alors le critère vent mentionne "Zone A", l'heure "14:00" et le sens "retour"
Et le critère fermeture du Sentier B mentionne "Sentier B", l'existence d'un forçage administrateur et la date "2026-06-14"
Et ni "admin_ivan" ni "Éboulement secteur Nord - enquête interne" n'apparaissent dans le résultat
```

## Données

| Élément | Valeur |
|---|---|
| `Zone A` aller (`08:00`) | Vent `20 km/h` (vert) |
| `Zone A` retour (`14:00`, `UTC+4`) | Vent `55 km/h` (`>= 45 km/h`, inconfort) |
| `Sentier B` | Statut `fermé` via forçage `R-08` : `dateForcage = "2026-06-14"`, `auteur = "admin_ivan"`, `motif = "Éboulement secteur Nord - enquête interne"` |

## Résultat attendu, calculé à la main

| Critère retourné | Champs obligatoires | Données interdites (absentes) |
|---|---|---|
| Critère vent (`défavorable`) | `zone = "Zone A"`, `heure = "14:00"`, `passage = "retour"` | — |
| Critère sentier (`à risque`) | `sentier = "Sentier B"`, `estForcageAdmin = true`, `dateForcage = "2026-06-14"` | `"admin_ivan"`, `"Éboulement secteur Nord - enquête interne"` |

## Ce que ce cas ne vérifie pas

- La hiérarchie des valeurs de verdict → `CASE-CALC-21` ;
- La rédaction en textes types / reformulation IA → `CASE-CALC-28`, `CASE-CALC-32`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_22_criteres_declenches_aller_retour_et_confidentialite_r08`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-22.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie la présence de `zone`, `heure` et `passage` (`aller` / `retour`) sur un critère horaire déclenché au retour.
- [ ] Le test vérifie la présence de la mention de forçage et sa date, et l'absence absolue de `auteur` et `motif` `R-08`.
- [ ] Le nom du test contient `CASE_CALC_22`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

