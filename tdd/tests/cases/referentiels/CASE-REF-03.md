# CASE-REF-03 — Enchaînement de sentiers par point de jonction déclaré et utilisation isolée sans jonction

**Spécification :** `SPEC-REF-01`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** modéré
**ADR liés :** `ADR-007`

## Ce que ce cas protège

Afin que la modélisation par graphe en mémoire (`ADR-007`) relie fidèlement les sentiers sans créer de faux carrefours lorsque deux tracés se croisent sans connexion réelle sur le terrain, l'application ne doit enchaîner deux sentiers que lorsqu'ils partagent un point de jonction déclaré, tout en gardant un sentier sans jonction utilisable seul (`cas limite 1`) et sans bloquer l'ajustement ultérieur d'itinéraire (`REQ-003`). *(Hypothèse de modélisation d'équipe — `SPEC-REF-01` AC-3.)*

## Cas

```gherkin
Étant donné trois sentiers S1, S2 et S3 et une jonction déclarée J1 reliant l'extrémité de S1 au départ de S2
Et un sentier S4 isolé sans aucune jonction déclarée avec S1, S2 ou S3 (cas limite 1)
Et que le tracé de S3 croise géométriquement celui de S1 sans jonction déclarée entre S1 et S3
Quand le constructeur de graphe en mémoire (graph-builder) assemble le référentiel
Alors un chemin continu peut enchaîner S1 -> S2 en passant par J1
Et aucun enchaînement n'est possible entre S1 et S3 faute de jonction déclarée
Et S4 reste néanmoins exploitable seul comme itinéraire autonome (cas limite 1)
```

## Données

| Élément | Valeur |
|---|---|
| Sentiers | `S1` (`N_A → N_B`), `S2` (`N_B → N_C`), `S3` (croise `S1` au milieu sans nœud commun), `S4` (`N_X → N_Y` isolé) |
| Jonction déclarée | `J1` : `N_B` partagé entre `S1` et `S2` |

## Résultat attendu, calculé à la main

| Paire / Sentier vérifié | Résultat graphe en mémoire |
|---|---|
| Enchaînement `S1` puis `S2` | Connecté via `J1` (`N_B`) |
| Enchaînement `S1` puis `S3` | Non connecté (`0` jonction déclarée malgré croisement géométrique) |
| Sentier isolé `S4` (`cas limite 1`) | Exploitable seul (`N_X → N_Y` valide sans erreur) |

## Ce que ce cas ne vérifie pas

- Le calcul d'itinéraire complet sous contraintes et l'ajustement → `CASE-TRAIL-06` à `10`, `CASE-TRAIL-56` ;
- L'ajustement interactif côté `REQ-003` → `SPEC-TRAIL-02` / `SPEC-TRAIL-03`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_03_enchainement_par_jonction_declaree_et_sentier_isole`
**Fichier :** `server/tests/tests-unitaires/ref/case-ref-03.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie l'enchaînement uniquement sur jonction déclarée (`S1 -> S2` oui, `S1 -> S3` non).
- [ ] Le test vérifie qu'un sentier sans jonction (`S4`, `cas limite 1`) reste utilisable seul.
- [ ] Le nom du test contient `CASE_REF_03`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

