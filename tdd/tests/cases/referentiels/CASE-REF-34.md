# CASE-REF-34 — Absence historique (disponible par défaut R-02) vs source indisponible ou fermeture périmée (R-07, REQ-103)

**Spécification :** `SPEC-REF-06`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-005`, `ADR-008`, `ADR-011`

## Ce que ce cas protège

Afin d'appliquer rigoureusement l'arbitrage de glossaire entre `R-02` et `R-07` (`cas limites 2 et 3`, `SPEC-TRAIL-05`), sans forçage actif `R-08` ni règle de sécurité déclenchée : (1) un sentier qui n'a jamais reçu d'information d'état reste disponible par défaut (`R-02`, `estDesactive = false`), sans date, avec le libellé « `aucune information d'état — disponible par défaut` », et (2) si sa source est coupée ou sa dernière information reçue (même « `fermé` ») devient plus ancienne que l'âge maximal paramétré sous `Horloge.maintenant()`, l'état bascule sur « `inconnu — source indisponible` » **sans maintenir de désactivation sur la donnée périmée**, avec la date de la dernière information connue s'il y en a une (`REQ-104`).

## Cas

```gherkin
Étant donné un âge maximal d'état sentier paramétré à 24 heures et une horloge explicite en TZ=UTC
Et trois situations sans forçage administrateur actif ni critère pilote déclenché :
  - T_AUCUNE : aucune information d'état jamais reçue (cas limite 2)
  - T_FERME_FRAIS : état "fermé" reçu il y a 4 heures (âge 4 h <= 24 h)
  - T_FERME_PERIME : ce même dernier état "fermé" devenu âgé de 28 heures (> 24 h) après avance d'horloge, ou source coupée (cas limite 3)
Quand trail-status.engine évalue T_AUCUNE, T_FERME_FRAIS puis T_FERME_PERIME
Alors T_AUCUNE retourne estDesactive = false (R-02), dateInfoEtat = null et libellé "aucune information d'état — disponible par défaut"
Et T_FERME_FRAIS retourne estDesactive = true et libellé "fermé" daté
Et T_FERME_PERIME bascule vers estDesactive = false (aucune désactivation maintenue sur donnée périmée), dateInfoEtat = dernière date connue et libellé "inconnu — source indisponible"
```

## Données

| Cas | Dernier état externe reçu | Âge sous `Horloge` (max `24 h`) | Forçage / Critères |
|---|---|---:|---|
| `T_AUCUNE` (`cas limite 2`) | Aucun (`null`) | — | Aucun |
| `T_FERME_FRAIS` | `"fermé"` (`2026-06-15T06:00+04:00`) | `4 h` (`10:00+04:00`) | Aucun |
| `T_FERME_PERIME` (`cas limite 3`) | `"fermé"` (`2026-06-15T06:00+04:00`) | `28 h` (`2026-06-16T10:00+04:00 > 24 h`) | Aucun |

## Résultat attendu, calculé à la main

| Cas | `estDesactive` | `etatAffiche` | `dateInfoEtat` |
|---|---:|---|---:|
| `T_AUCUNE` | `false` (`R-02`) | `« aucune information d'état — disponible par défaut »` | `null` |
| `T_FERME_FRAIS` | `true` | `« fermé »` | `2026-06-15T06:00:00+04:00` |
| `T_FERME_PERIME` | `false` (donnée périmée non maintenue) | `« inconnu — source indisponible »` + invitation à vérifier | `2026-06-15T06:00:00+04:00` (dernière connue) |

## Ce que ce cas ne vérifie pas

- Le maintien de fermeture par un forçage administrateur actif → `CASE-REF-36` ;
- L'impact sur le trajet conseillé → `CASE-TRAIL-29` à `32`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_34_absence_historique_disponible_defaut_et_fermeture_perimee_inconnu`
**Fichier :** `server/tests/tests-unitaires/ref/case-ref-34.test.ts`

## Revue du test automatisé

- [ ] Le test distingue strictement l'absence historique (`« aucune information d'état — disponible par défaut »`, sans date) de la source indisponible/périmée (`« inconnu — source indisponible »`).
- [ ] Le test vérifie qu'un dernier état « `fermé` » devenu périmé ne maintient pas la désactivation (`estDesactive = false`) et conserve la dernière date connue (`TZ=UTC`).
- [ ] Le nom du test contient `CASE_REF_34`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

