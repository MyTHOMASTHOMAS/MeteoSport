# CASE-ARCH-32 — Réconciliation bloquante Lcode ↔ Ldoc depuis tdd/docs/signature/ (371 modules cibles)

**Spécification :** `SPEC-ARCH-10`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-001`, `ADR-011` (point 2 bis), `ADR-012`

## Ce que ce cas protège

Les 13 inventaires de couches dans `tdd/docs/signature/signature-*.md` (hors `signature.md` sans bloc et hors gabarits `*.template.md`) déclarent `371` modules cibles (`40` `shared/src/`, `190` `server/src/`, `141` `web/src/`) entre les balises `<!-- SIGNATURE-INVENTORY-START -->` et `<!-- SIGNATURE-INVENTORY-END -->`. Toute divergence non déclarée (fichier signé absent du disque, fichier intrus sur disque absent des signatures sans `@pendingAudit`, ou fichier `@deprecated` restant dans les signatures) doit faire échouer l'audit de manière bloquante.

## Cas

```gherkin
Étant donné l'ensemble Ldoc extrait depuis les balises "<!-- SIGNATURE-INVENTORY-START/END -->" des 13 fichiers "tdd/docs/signature/signature-*.md" (en excluant "*.template.md")
Et l'ensemble Lcode des fichiers ".ts" et ".tsx" sur disque sous "shared/src/", "web/src/" et "server/src/" (hors "*.generated.ts", "*.d.ts", "*.css", assets, "dist/", "node_modules/", "reports/")
Quand l'audit d'inventaire exécute la réconciliation bidirectionnelle Lcode <-> Ldoc
Alors chaque fichier déclaré dans Ldoc existe exactement à son chemin relatif sur disque (0 manquant)
Et aucun fichier de Lcode absent de Ldoc n'est dépourvu de balise "@pendingAudit <motif>"
Et aucun fichier portant "@deprecated" ne figure encore dans Ldoc
```

## Données

| Élément | Valeur |
|---|---:|
| Source de vérité `Ldoc` | `13` fichiers `tdd/docs/signature/signature-*.md` (`371` modules : `40` + `190` + `141`) |
| Exclusions de scan | `*.template.md`, `signature.md`, `*.generated.ts`, `*.d.ts`, `*.css`, assets statiques, `dist/`, `reports/` |
| Causes d'échec bloquant (`ÉCHEC`) | Fichier `Ldoc` absent du disque ; fichier `Lcode` hors `Ldoc` sans `@pendingAudit` ; fichier `@deprecated` présent dans `Ldoc` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Modules déclarés dans `Ldoc` manquants sur disque | `0` | `Ldoc \ Lcode` |
| Fichiers intrus sur disque sans `@pendingAudit` | `0` | `(Lcode \ Ldoc) sans @pendingAudit` |
| Fichiers `@deprecated` encore dans `Ldoc` | `0` | Intersection `Ldoc ∩ deprecated` |

## Ce que ce cas ne vérifie pas

- Les avertissements non bloquants des fichiers `@pendingAudit` ou `@deprecated` valides → `CASE-ARCH-33` ;
- La génération des fichiers `reports/rapport-arch.md` et `reports/arch-report.json` → `CASE-ARCH-34`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_32_signature_inventory_reconciliation`
**Fichier :** `server/tests/tests-unitaires/arch/case-arch-32.test.ts`

## Revue du test automatisé

- [ ] Le test extrait automatiquement `Ldoc` uniquement entre `<!-- SIGNATURE-INVENTORY-START -->` et `<!-- SIGNATURE-INVENTORY-END -->` en excluant `*.template.md`.
- [ ] Le test exclut `*.generated.ts`, `*.d.ts`, `*.css` et assets statiques de `Lcode`.
- [ ] Le test échoue si un fichier déclaré manque sur disque, si un intrus sans `@pendingAudit` est présent, ou si un `@deprecated` reste dans `Ldoc`.
- [ ] Le nom du test contient `CASE_ARCH_32`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

