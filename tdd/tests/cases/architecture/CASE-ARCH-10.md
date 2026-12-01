# CASE-ARCH-10 — Monopole de process.env et process.cwd() dans le connecteur dédié de server/src/libs/

**Spécification :** `SPEC-ARCH-03`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-003`, `ADR-005`, `ADR-009`, `ADR-012`

## Ce que ce cas protège

Les variables d'environnement (`DATABASE_URL`, `SESSION_SECRET`, clé Météo-France, `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `IA_ACTIVE`, quotas, réglages `AUTH`/`SMTP`) ne doivent être lues à l'état brut que dans un unique connecteur sous `server/src/libs/`, puis validées au démarrage par le service de réunification (`services/` interprétant les schémas Zod de `config/`). Des lectures dispersées de `process.env` empêcheraient la validation bloquante au démarrage (`SPEC-ARCH-05`) et l'injection de réglages en test.

## Cas

```gherkin
Étant donné l'ensemble des fichiers sous "server/src/"
Quand on recherche toutes les références AST à "process.env" et "process.cwd()"
Alors aucune occurrence n'apparaît hors du connecteur dédié dans "server/src/libs/" (ex. "server/src/libs/env/")
Et le reste du serveur ("domain/", "config/", "services/", "controllers/", "middlewares/", "routes/", "index.ts") consomme exclusivement la configuration validée issue du service de réunification
```

## Données

| Élément | Valeur |
|---|---:|
| Périmètre analysé | `server/src/**/*.{ts,tsx}` |
| Connecteur seul autorisé | `server/src/libs/env/` (connecteur brut sans validation métier ni schéma Zod) |
| Symboles surveillés | `process.env`, `process.cwd()` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Accès `process.env` / `process.cwd()` hors `libs/env/` | `0` | Scan AST des `PropertyAccessExpression` et `CallExpression` sur `process` |

## Ce que ce cas ne vérifie pas

- La lecture de `import.meta.env` côté navigateur → `CASE-ARCH-12` ;
- Le refus bloquant d'une configuration invalide au démarrage → `CASE-ARCH-17` ;
- La présence de secrets en dur dans le dépôt → `gitleaks` (`ADR-012` point 12).

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_10_server_process_env_and_cwd_monopoly`
**Fichier :** `server/tests/tests-unitaires/arch/case-arch-10.test.ts`

## Revue du test automatisé

- [ ] Le test scanne tous les fichiers de `server/src/` hors connecteur d'environnement sous `server/src/libs/`.
- [ ] Le test détecte tout accès à `process.env` (lecture directe ou déstructuration) et tout appel à `process.cwd()`.
- [ ] Le test échoue si `server/src/config/`, `server/src/services/` ou `server/src/index.ts` accède directement à `process.env`.
- [ ] Le nom du test contient `CASE_ARCH_10`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

