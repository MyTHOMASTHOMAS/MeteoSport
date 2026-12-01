# CASE-REF-23 — Refus à l'import d'un sentier non pilote porteur de critères de sécurité (REQ-023, R-19)

**Spécification :** `SPEC-REF-04`
**Critère d'acceptation :** `AC-10`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-002`, `ADR-007`, `ADR-011`

## Ce que ce cas protège

Afin de garantir le cloisonnement réglementaire `REQ-023` / `R-19` (*seuls les sentiers du panel pilote portent des critères de sécurité propres ; tout sentier hors panel relève exclusivement de la grille générale*), l'import doit refuser avec le motif « `critères réservés au panel pilote` » tout sentier n'appartenant à aucun des 3 parcours pilotes mais déclarant des critères de sécurité (`cas limite 15`).

## Cas

```gherkin
Étant donné un fichier d'import contenant :
  - le sentier S_PILOTE membre d'un parcours pilote avec un critère de sécurité C1
  - le sentier S_HORS_PANEL n'appartenant à aucun des 3 parcours pilotes mais auquel est attaché un critère C_INTERDIT (cas limite 15)
Quand l'import est exécuté sur "db-test"
Alors S_PILOTE et son critère C1 sont importés avec succès
Et le critère C_INTERDIT sur S_HORS_PANEL est refusé avec le motif explicite "critères réservés au panel pilote" et absent de "db-test"
```

## Données

| Élément | Appartenance panel pilote | Critères déclarés | Attendu |
|---|---|---:|---|
| `S_PILOTE` | Oui (`Roche Écrite`) | `C1` (`boue`) | `S_PILOTE` + `C1` importés |
| `S_HORS_PANEL` | Non (`aucun parcours pilote`) | `C_INTERDIT` (`radier`) | Refus avec motif `« critères réservés au panel pilote »` (`0` critère inséré sur `S_HORS_PANEL`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue |
|---|---|
| Motif exact du refus (`cas limite 15`) | Contient `« critères réservés au panel pilote »` |
| Critères enregistrés en base pour `S_HORS_PANEL` | `0` |

## Ce que ce cas ne vérifie pas

- La vérification unitaire sur les règles de modèle `SPEC-REF-05` → `CASE-REF-27` ;
- L'évaluation par la grille générale seule d'un sentier hors panel → `CASE-CALC-24`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_23_refus_criteres_securite_sur_sentier_hors_panel_pilote`
**Fichier :** `server/tests/tests-integration/ref/case-ref-23.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie le rejet avec le motif « `critères réservés au panel pilote` » (`cas limite 15`) sans enregistrer de critère sur le sentier hors panel.
- [ ] Le nom du test contient `CASE_REF_23`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

