# CASE-ARCH-31 — Documentation TSDoc des exports publics et zéro effet de bord à l'importation

**Spécification :** `SPEC-ARCH-09`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** modéré
**ADR liés :** `ADR-001`, `ADR-011`, `ADR-012`

## Ce que ce cas protège

Pour permettre une compréhension rapide des contrats inter-couches et empêcher que l'importation d'un module en test (notamment `server/src/routes/app.routes.ts`, `libs/`, `services/`) n'ouvre une connexion SQL, ne lance un `setInterval` ou ne démarre un serveur HTTP, chaque export public doit porter un bloc TSDoc complet adapté à sa nature et aucun module hors points d'entrée terminaux (`server/src/index.ts`, `web/src/app/main.tsx`, `web/src/app/sw.ts`/`service-worker.ts`) ne doit exécuter d'effet de bord de niveau module à l'importation.

## Cas

```gherkin
Étant donné l'ensemble des modules sous "shared/src/", "web/src/" et "server/src/"
Quand on vérifie les exports publics et les instructions de niveau racine de chaque fichier
Alors chaque fonction, méthode, custom hook ou composant React exporté possède un bloc TSDoc avec description, "@param" (si arité > 0), "@returns" et "@throws" (si exception levée)
Et chaque constante, schéma Zod, type ou interface exporté possède un bloc TSDoc descriptif
Et aucun module hors points d'entrée terminaux ("server/src/index.ts", "web/src/app/main.tsx", "sw.ts"/"service-worker.ts") n'exécute d'appel I/O, timer ("setInterval"/"setTimeout") ou "listen()" au chargement du module
```

## Données

| Élément | Valeur |
|---|---:|
| Exigences TSDoc fonctions/composants | Description + `@param` (si `params.length > 0`) + `@returns` + `@throws` (si `throw` présent) |
| Exigences TSDoc types/constantes/Zod | Description TSDoc uniquement (sans `@param`/`@returns`/`@throws`) |
| Points d'entrée autorisés pour démarrage | `server/src/index.ts`, `web/src/app/main.tsx`, `web/src/app/sw.ts` / `service-worker.ts` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Exports publics sans TSDoc conforme | `0` | Inspection AST par kind d'exportation |
| Appels d'effet de bord top-level hors points d'entrée | `0` | Scan AST des statements racine (hors déclarations/constantes pures) |

## Ce que ce cas ne vérifie pas

- La présence des balises `@fileExemption` / `@functionExemption` / `@complexityExemption` → `CASE-ARCH-23`, `CASE-ARCH-24`, `CASE-ARCH-29` ;
- L'arrêt gracieux effectif de `server/src/index.ts` sur signaux OS → `CASE-ARCH-14`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_31_public_exports_tsdoc_and_zero_import_side_effects`
**Fichier :** `server/tests/tests-unitaires/arch/case-arch-31.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie les blocs TSDoc des exports publics selon leur kind AST (fonction/composant vs constante/schéma/type).
- [ ] Le test détecte les appels d'I/O, timers ou `listen()` exécutés au niveau module hors des 3 points d'entrée.
- [ ] Le test échoue si un module de `libs/` ouvre une connexion BDD au simple `import`.
- [ ] Le nom du test contient `CASE_ARCH_31`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

