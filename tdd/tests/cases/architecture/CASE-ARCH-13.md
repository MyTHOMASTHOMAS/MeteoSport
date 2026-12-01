# CASE-ARCH-13 — Découplage par injection de dépendances (server/src/types/) et substituabilité des connecteurs en test

**Spécification :** `SPEC-ARCH-04`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-003`, `ADR-004`, `ADR-005`, `ADR-009`, `ADR-010`, `ADR-011`

## Ce que ce cas protège

L'inversion de contrôle garantit que les services métier, contrôleurs et middlewares consomment exclusivement des ports définis dans `server/src/types/` et une configuration validée transmise via `creerApplication(dependances)` (`ADR-011` point 2), sans lecture directe de `libs/env/` ni instanciation interne cachée. Cela permet de substituer chaque dépendance externe (sources météo/marines/vigilances `REQ-103`, base `db-test`, transport SMTP, journaliseur `pino`, adaptateur Ollama, horloge `Horloge`, validateur XSD `xmllint-wasm`) sans aucun appel réseau réel.

## Cas

```gherkin
Étant donné la fabrique "creerApplication(dependances)" exposée par "server/src/routes/app.routes.ts"
Quand un test d'intégration instancie l'application Express sur le port 0 avec une configuration validée de test et le jeu complet de doubles injectés
Alors aucune requête HTTP sortante vers Internet n'est émise lors de l'exécution des endpoints obligatoires
Et chaque service, contrôleur et middleware utilise exclusivement les dépendances et réglages injectés
```

## Données

| Élément | Valeur |
|---|---:|
| Fabrique testée | `creerApplication(dependances)` (`server/src/routes/app.routes.ts`) |
| Ports **obligatoires** injectés (`ADR-011` pt 2) — couverture `8 / 8` | `horloge`, `configValidée`, `registreSources`, `transportCourriel`, `journaliseur`, `clientIA`, `validateurXsdGpx`, `accesBdd` |
| Doubles attendus | `Horloge` fixe ; `SourceSimulee` (registre) ; transport Nodemailer mémoire ; `clientIA` simulé ; `validateurXsdGpx` simulé ; `accesBdd` → `db-test` ; `journaliseur` mémoire / sink test |
| Endpoints **obligatoires** exercés (minimum) | `GET /api/sante` ; `POST /api/auth/connexion` (ou équivalent session) ; une route métier météo/collecte (`METEO`) ; une route de validation/génération GPX (`GPX`) |
| Garde réseau en test | `msw` configuré en `onUnhandledRequest: 'error'` pour toute requête sortante imprévue |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Appels réseau externes réels émis | `0` | Garde `msw` (`onUnhandledRequest: 'error'`) |
| Ports substitués et observés | `8 / 8` | Chaque double injecté est effectivement consommé (spy/compteur) sur au moins un des endpoints obligatoires |
| Contournement `libs/env/` / instanciation cachée | `0` | Aucun accès `process.env` hors Composition Root / `libs/` pendant l'exercice des endpoints |

## Ce que ce cas ne vérifie pas

- Le monopole de `process.env` dans `server/src/libs/` → `CASE-ARCH-10` ;
- L'arrêt gracieux du processus `server/src/index.ts` sur `SIGINT`/`SIGTERM` → `CASE-ARCH-14` ;
- La matrice exhaustive de panne/péremption de chaque source `REQ-103` → `CASE-METEO-*`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_13_dependency_inversion_and_test_doubles`
**Fichier :** `server/tests/tests-integration/arch/case-arch-13.test.ts`

## Revue du test automatisé

- [ ] Le test appelle `creerApplication(dependances)` en injectant **les 8 ports obligatoires** (`horloge`, `configValidée`, `registreSources`, `transportCourriel`, `journaliseur`, `clientIA`, `validateurXsdGpx`, `accesBdd`).
- [ ] Le test exerce au minimum `GET /api/sante`, une route `AUTH`, une route `METEO` et une route `GPX`, et vérifie qu'aucun appel Internet réel n'est émis (`msw`).
- [ ] Le test échoue si un port obligatoire est omis, ignoré, ou si un appel réseau externe non stubbé part.
- [ ] Le nom du test contient `CASE_ARCH_13`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*
