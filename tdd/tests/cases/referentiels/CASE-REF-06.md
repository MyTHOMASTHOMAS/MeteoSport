# CASE-REF-06 — Consultation d'un spot de pêche : identifiant, nom, position précise et commune facultative (REQ-032)

**Spécification :** `SPEC-REF-02`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-002`, `ADR-007`, `ADR-011`

## Ce que ce cas protège

Afin que les fonctionnalités pêche (`SPEC-PECHE-01` à `03`) s'appuient sur une localisation exacte tout en évitant d'écarter un spot dépourvu de nom de commune (`commune` étant un ajout descriptif facultatif hors `REQ-032`), la lecture d'un spot depuis `db-test` doit restituer son identifiant interne, son nom, sa `position précise` (`WGS 84`), sa `commune` si renseignée, accepter un spot sans `commune` (`cas limite 5`), distinguer deux spots très proches (`cas limite 1`) et accepter un spot à l'intérieur des terres tant qu'il est à La Réunion (`cas limite 7`).

## Cas

```gherkin
Étant donné la base de test "db-test" contenant :
  - SP1 "Boucan Nord" avec position précise (-21.0281, 55.2225) et commune "Saint-Paul"
  - SP2 "Boucan Sud" très proche à (-21.0295, 55.2230) avec commune = null (cas limites 1 et 5)
  - SP3 "Bassin Boeuf" situé à l'intérieur des terres de La Réunion à (-21.0150, 55.6050) (cas limite 7)
Quand le service référentiel consulte ces spots
Alors SP1 retourne id, nom, position précise et commune "Saint-Paul"
Et SP2 est retourné distinctement de SP1 avec commune = null sans erreur
Et SP3 est lu normalement tant que sa position précise est à La Réunion
```

## Données

| Spot en `db-test` | Coordonnées (`lat, lon`) | `commune` | Secteur |
|---|---|---|---|
| `SP1` (`Boucan Nord`) | `(-21.0281, 55.2225)` | `"Saint-Paul"` | Littoral Ouest |
| `SP2` (`Boucan Sud`, ~165 m de `SP1`) | `(-21.0295, 55.2230)` | `null` | Littoral Ouest |
| `SP3` (`Bassin Boeuf`) | `(-21.0150, 55.6050)` | `"Sainte-Suzanne"` | Intérieur La Réunion |

## Résultat attendu, calculé à la main

| Spot lu | Valeur attendue |
|---|---|
| `SP1` | `{ id: "SP1", nom: "Boucan Nord", position: { lat: -21.0281, lon: 55.2225 }, commune: "Saint-Paul" }` |
| `SP2` (`cas limites 1 et 5`) | Distinct de `SP1`, `commune: null` accepté |
| `SP3` (`cas limite 7`) | Présent et lisible (la position précise fait foi) |

## Ce que ce cas ne vérifie pas

- Le refus à l'import d'un spot hors de La Réunion ou sans position précise → `CASE-REF-16` ;
- L'absence d'attribut de technique de pêche → `CASE-REF-07`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_06_consultation_spot_position_precise_et_commune_facultative`
**Fichier :** `server/tests/tests-integration/ref/case-ref-06.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie `id`, `nom`, `position précise` et la nature facultative de `commune` (`cas limite 5`).
- [ ] Le test vérifie `cas limite 1` (deux spots proches non fusionnés) et `cas limite 7` (position à La Réunion hors littoral).
- [ ] Le nom du test contient `CASE_REF_06`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

