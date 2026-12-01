# CASE-REF-09 — Spot sans secteur de pluie ou à secteur supprimé : acceptation référentiel (R-10, R-07)

**Spécification :** `SPEC-REF-02`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-002`, `ADR-003`, `ADR-007`, `ADR-011`

## Ce que ce cas protège

Afin qu'un spot reste consultable même s'il ne dispose pas de `secteur de pluie` rattaché (ou si ce secteur disparaît du découpage météo après l'import, `cas limites 3 et 6`), le référentiel doit accepter ce spot, exposer l'absence ou l'invalidité du secteur sans inventer de valeur de pluie/secteur, et signaler à l'équipe une référence de zone invalide. L'affichage de la clarté « `indisponible` » sans estimation (`R-10`) relève de `SPEC-PECHE-02` / `CASE-PECHE-02`.

## Cas

```gherkin
Étant donné la base de test "db-test" contenant :
  - SP_SANS_SECTEUR avec secteurPluieId = null (cas limite 3)
  - SP_SECTEUR_SUPPRIME avec secteurPluieId = "PL_DISPARU" absent du découpage météo actif (cas limite 6)
Quand l'application charge le référentiel des spots et contrôle les références de zones (zone-reference.engine)
Alors SP_SANS_SECTEUR et SP_SECTEUR_SUPPRIME sont tous deux présents et acceptés dans le référentiel
Et SP_SANS_SECTEUR expose secteurPluieId = null sans secteur ni cumul de pluie inventé
Et "PL_DISPARU" est signalé comme référence de zone invalide pour SP_SECTEUR_SUPPRIME (cas limite 6), sans substitution de secteur
```

## Données

| Élément | Valeur |
|---|---|
| `SP_SANS_SECTEUR` | `position (-21.03, 55.22)`, `secteurPluieId = null` |
| `SP_SECTEUR_SUPPRIME` | `position (-21.15, 55.28)`, `secteurPluieId = "PL_DISPARU"` |
| Découpage météo actif (`SPEC-METEO-02`) | Zones `["Z_OUEST", "Z_SUD"]` (ne contient pas `"PL_DISPARU"`) |

## Résultat attendu, calculé à la main

| Grandeur | `SP_SANS_SECTEUR` | `SP_SECTEUR_SUPPRIME` |
|---|---|---|
| Présence dans le référentiel | Accepté et lisible | Accepté et lisible |
| Secteur exposé | `secteurPluieId = null` (zéro invention) | Référence `"PL_DISPARU"` conservée telle quelle, non remplacée |
| Référence invalide signalée | Aucune (`null` légitime) | `["SP_SECTEUR_SUPPRIME -> PL_DISPARU"]` signalée à l'équipe |

## Ce que ce cas ne vérifie pas

- L'évaluation / affichage de la clarté « `indisponible` » sans estimation (`R-10`, y compris secteur absent ou invalide) → `CASE-PECHE-02` (`SPEC-PECHE-02`) ;
- L'import refusé d'un spot hors La Réunion → `CASE-REF-16`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_09_spot_sans_secteur_pluie_ou_secteur_invalide_accepte`
**Fichier :** `server/tests/tests-integration/ref/case-ref-09.test.ts`

## Revue du test automatisé

- [ ] Le test couvre `cas limite 3` (`secteurPluieId = null`) et `cas limite 6` (secteur supprimé après import).
- [ ] Le test vérifie l'acceptation du spot, l'absence d'invention de secteur/pluie et le signalement de la référence invalide — sans assertter le moteur de clarté `PECHE`.
- [ ] Le nom du test contient `CASE_REF_09`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*
