# CASE-REF-33 — Correspondance externe indépendante du nom affiché (identifiant source / alias)

**Spécification :** `SPEC-REF-06`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** modéré
**ADR liés :** `ADR-007`, `ADR-008`

## Ce que ce cas protège

Afin qu'une simple variante typographique, d'accentuation ou de dénomination commerciale entre une source externe et le référentiel interne ne rompe pas le suivi de l'état d'un sentier ou des données d'un spot (`cas limite 5`), le rattachement doit s'appuyer sur l'identifiant interne ou l'alias de source et rester strictement indépendant du nom affiché. *(Choix de robustesse d'équipe hors CDC — sous réserve des identifiants des sources retenues au catalogue `REQ-113`.)*

## Cas

```gherkin
Étant donné un sentier interne { id: "roche-ecrite", nom: "Sentier de la Roche Écrite", aliases: ["EXT-RE-974"] }
Quand la source externe transmet un état "fermé" libellé sous le nom différent "Roche Ecrite (acces Picard)" avec l'identifiant alias "EXT-RE-974"
Alors l'état "fermé" est rattaché avec exactitude à "roche-ecrite" malgré l'écart de nom affiché (cas limite 5)
```

## Données

| Élément | Valeur |
|---|---|
| Élément du référentiel | `id = "roche-ecrite"`, `nom = "Sentier de la Roche Écrite"`, `aliases = ["EXT-RE-974"]` |
| Information externe reçue | `{ externalRef: "EXT-RE-974", libelleSource: "Roche Ecrite (acces Picard)", etat: "fermé", date: "2026-06-15T07:00+04:00" }` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue |
|---|---|
| Élément résolu | `"roche-ecrite"` (et non rejeté malgré la différence de libellé) |
| État et date rattachés | `"fermé"`, `"2026-06-15T07:00+04:00"` |

## Ce que ce cas ne vérifie pas

- La gestion des conflits d'alias lors de l'import → `CASE-REF-22` ;
- Une information dont ni l'identifiant ni aucun alias ne correspondent → `CASE-REF-32`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_33_correspondance_externe_independante_du_nom_affiche`
**Fichier :** `server/tests/tests-unitaires/ref/case-ref-33.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie le rattachement effectif via alias/identifiant lorsque le nom affiché diffère (`cas limite 5`).
- [ ] Le nom du test contient `CASE_REF_33`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

