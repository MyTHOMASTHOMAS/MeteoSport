# CASE-ARCH-14 — Composition Root unique (server/src/index.ts), zéro effet de bord à l'import et arrêt gracieux SIGINT/SIGTERM

**Spécification :** `SPEC-ARCH-04`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-001`, `ADR-004`, `ADR-005`, `ADR-011`

## Ce que ce cas protège

`server/src/index.ts` est l'unique Composition Root de démarrage du backend Express 5 : il valide une fois la configuration au lancement, instancie les connecteurs, lance l'écoute HTTP (`listen`) et le planificateur de collecte sur l'application isolée dans `server/src/routes/app.routes.ts` (`ADR-011` point 2), puis libère proprement le serveur HTTP, le pool `pg`, `connect-pg-simple.close()` et les timers lors de la réception de `SIGINT` ou `SIGTERM`, sans laisser de handle résiduel.

## Cas

```gherkin
Étant donné le module "server/src/routes/app.routes.ts" et le point d'entrée terminal "server/src/index.ts"
Quand "creerApplication" est importé en test puis qu'un serveur démarré via le cycle de vie du Composition Root reçoit "SIGINT" ou "SIGTERM"
Alors l'importation de "app.routes.ts" ne déclenche ni "listen()", ni connexion BDD, ni timer de collecte
Et à la réception de "SIGINT" ou "SIGTERM", le serveur HTTP cesse d'accepter de nouvelles connexions, achève les requêtes en cours et ferme proprement le planificateur, "connect-pg-simple" ("close()") et le pool PostgreSQL sans handle ni timer actif résiduel
```

## Données

| Élément | Valeur |
|---|---:|
| Composition Root terminal | `server/src/index.ts` |
| Application testable sans effet de bord | `server/src/routes/app.routes.ts` (`creerApplication`) |
| Signaux interceptés | `SIGINT`, `SIGTERM` |
| Ressources à fermer à l'arrêt | Serveur HTTP, planificateur de collecte (`ADR-005`), `connect-pg-simple.close()` (`ADR-004`), pool `pg` (`ADR-002`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Timers / écoute ouverts à l'import de `app.routes.ts` | `0` | Contrôle d'absence d'effet de bord à l'importation |
| Handles/timers actifs résiduels après arrêt gracieux | `0` | Vérification après fermeture des pools et du store de session |

## Ce que ce cas ne vérifie pas

- La pureté du Micro-DAG `N0..N6` et la non-importation de `index.ts` → `CASE-ARCH-04` ;
- L'absence d'effet de bord à l'importation sur l'ensemble des autres modules → `CASE-ARCH-31`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_14_composition_root_and_graceful_shutdown`
**Fichier :** `server/tests/tests-integration/arch/case-arch-14.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie qu'importer `creerApplication` depuis `server/src/routes/app.routes.ts` ne démarre ni socket ni timer.
- [ ] Le test vérifie l'enchaînement de démarrage puis l'arrêt propre sur `SIGINT` et `SIGTERM` (serveur HTTP, planificateur, `connect-pg-simple.close()`, pool `pg`).
- [ ] Le test échoue si un timer ou pool reste ouvert après l'arrêt gracieux.
- [ ] Le nom du test contient `CASE_ARCH_14`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

