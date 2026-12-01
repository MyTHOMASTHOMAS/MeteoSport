# CASE-ARCH-33 — Gouvernance des transitions (@pendingAudit et @deprecated en AVERTISSEMENT non bloquant)

**Spécification :** `SPEC-ARCH-10`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** modéré
**ADR liés :** `ADR-011` (point 2 bis), `ADR-012` (points 7–8)

## Ce que ce cas protège

Pour permettre une évolution incrémentale propre sans recourir à des suffixes destructeurs (`*.added.ts`, `*.del.ts`) ni bloquer l'intégration continue pendant qu'un fichier est en cours d'homologation dans les signatures, les balises TSDoc `@pendingAudit <motif>` (sur un fichier absent de `Ldoc`) et `@deprecated <motif>` (sur un fichier déjà retiré de `Ldoc`) doivent produire un `AVERTISSEMENT` visible dans les rapports sans faire échouer le build (ni déclencher `--max-warnings 0` côté ESLint, `ADR-012` point 7). À l'inverse, un cumul contradictoire `@pendingAudit` + `@deprecated` ou un suffixe `*.added.ts`/`*.del.ts` est bloquant.

## Cas

```gherkin
Étant donné des fichiers sources portant une balise de transition TSDoc dans "shared/src/", "web/src/" ou "server/src/"
Quand l'audit d'inventaire s'exécute ("CASE-ARCH-*" / "npm run arch:rapport")
Alors un fichier portant "@pendingAudit <motif>" (hors signature) et un fichier portant "@deprecated <motif>" (déjà retiré de Ldoc) génèrent chacun un AVERTISSEMENT sans échec du job
Et tout fichier portant simultanément "@pendingAudit" et "@deprecated", dépourvu de motif non vide, ou nommé "*.added.ts" / "*.del.ts" provoque un ÉCHEC bloquant
```

## Données

| Élément | Valeur |
|---|---:|
| Balises de transition tolérées | `@pendingAudit <motif>` (hors `Ldoc`) et `@deprecated <motif>` (hors `Ldoc`) |
| Statut généré | `AVERTISSEMENT` (build vert, visible dans `rapport-arch.md` et `arch-report.json`) |
| Cas rejetés en erreur bloquante | Double balise `@pendingAudit` + `@deprecated` ; motif vide ; suffixes `*.added.ts` / `*.del.ts` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Échec build sur `@pendingAudit` / `@deprecated` valides | `0 (statut AVERTISSEMENTS)` | Code de retour nul sur la suite d'audit |
| Fichiers `*.added.ts` / `*.del.ts` ou double balise acceptés | `0 (rejet bloquant)` | Validation de cohérence des transitions |

## Ce que ce cas ne vérifie pas

- Le blocage sur fichier manquant ou intrus nu → `CASE-ARCH-32` ;
- La structure des rapports générés → `CASE-ARCH-34`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_33_transition_tags_warnings_governance`
**Fichier :** `server/tests/tests-unitaires/arch/case-arch-33.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie qu'un fichier `@pendingAudit <motif>` (hors `Ldoc`) et un `@deprecated <motif>` (retiré de `Ldoc`) émettent un `AVERTISSEMENT` sans bloquer l'audit.
- [ ] Le test rejette en erreur bloquante la coexistence `@pendingAudit` + `@deprecated`, l'absence de motif, et tout fichier `*.added.ts` ou `*.del.ts`.
- [ ] Le nom du test contient `CASE_ARCH_33`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

