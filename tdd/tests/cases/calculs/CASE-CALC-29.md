# CASE-CALC-29 — Texte type d'explication de l'itinéraire conseillé (cas limites et R-08)

**Spécification :** `SPEC-CALC-07`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-008`, `ADR-009`

## Ce que ce cas protège

Afin que l'utilisateur comprenne pourquoi une alternative lui est proposée — ou pourquoi aucune n'est disponible — le texte type d'itinéraire conseillé doit nommer les sentiers évités et leur raison (incluant forçage `R-08` + date sans `motif` ni `auteur`, `cas limite 8`), expliquer l'absence d'alternative disponible (`cas limite 4`), signaler explicitement un changement de secteur géographique (`cas limite 9`), et préciser le décalage en mode suggestion si distance ou durée sortent de la fourchette demandée (`cas limite 10`, `SPEC-TRAIL-07`).

## Cas

```gherkin
Étant donné quatre situations typées pour l'itinéraire conseillé :
  - A1 : itinéraire choisi évitant Sentier X (fermé par forçage R-08 du 2026-06-14, motif interne confidentiel, auteur "admin") -> alternative Sentier Y ouverte dans le même secteur
  - A2 : aucun itinéraire alternatif trouvé (cas limite 4)
  - A3 : alternative Sentier Z proposée dans un autre secteur ("Secteur Est" != "Secteur Nord", cas limite 9)
  - A4 : alternative en mode suggestion dépassant la fourchette demandée (16 km pour [8 ; 12] km demandés, cas limite 10)
Quand le rédacteur de textes types génère l'explication correspondante
Alors A1 nomme Sentier X et Sentier Y, mentionne le forçage du 2026-06-14 sans exposer le motif interne ni l'auteur
Et A2 indique clairement qu'aucun itinéraire alternatif sûr n'est disponible
Et A3 signale explicitement que Sentier Z se situe dans un secteur différent ("Secteur Est")
Et A4 indique explicitement que l'itinéraire suggéré dépasse la fourchette demandée (16 km)
```

## Données

| Cas | Entrée structurée (`faitsItineraireConseille`) | Données interdites |
|---|---|---|
| `A1` (`cas limite 8`) | `sentiersEvites: [{ nom: "Sentier X", raison: "ferme_forcage", dateForcage: "2026-06-14" }]`, `conseille: "Sentier Y"` (NB : `auteur` / `motif` `R-08` absents des faits) | `"admin"`, motif interne `R-08` |
| `A2` (`cas limite 4`) | `conseille: null`, `motifAbsence: "aucune alternative disponible sans danger"` | Aucune alternative inventée |
| `A3` (`cas limite 9`) | `secteurDemande: "Secteur Nord"`, `conseille: { nom: "Sentier Z", secteur: "Secteur Est" }` | — |
| `A4` (`cas limite 10`) | `modeSuggestion: true`, `fourchetteDemandeeKm: [8, 12]`, `distanceConseilleeKm: 16` | — |

## Résultat attendu, calculé à la main

| Cas | Contenu obligatoire de la sortie textuelle déterministe |
|---|---|
| `A1` | Contient `"Sentier X"`, `"Sentier Y"`, mention de forçage et `"2026-06-14"` ; ne contient ni `auteur` ni `motif` `R-08` |
| `A2` | Indique explicitement qu'aucun itinéraire alternatif n'est disponible |
| `A3` | Contient `"Sentier Z"` et mentionne explicitement le secteur différent (`"Secteur Est"`) |
| `A4` | Mentionne le mode suggestion et que la distance/durée (`16 km`) sort de la fourchette demandée (`8–12 km`) |

## Ce que ce cas ne vérifie pas

- La sélection géométrique ou métier de l'itinéraire conseillé → `CASE-TRAIL-*` (`SPEC-TRAIL-07`) ;
- L'isolation de charge utile Ollama → `CASE-CALC-32`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_29_texte_type_itineraire_conseille`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-29.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie les 4 cas (`A1` confidentialité `R-08`, `A2` aucune alternative, `A3` secteur différent, `A4` suggestion hors fourchette).
- [ ] Le nom du test contient `CASE_CALC_29`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

