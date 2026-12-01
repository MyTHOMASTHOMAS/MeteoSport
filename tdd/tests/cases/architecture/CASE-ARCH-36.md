# CASE-ARCH-36 — Audit de coût nul et gratuité complète des dépendances, sources et CI (REQ-102)

**Spécification :** `SPEC-ARCH-11`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-001`, `ADR-005`, `ADR-009`, `ADR-010`, `ADR-012`

## Ce que ce cas protège

La Contrainte 2 et `REQ-102` (`CR-001/Q07`, `Q28`) imposent un budget d'exploitation et de réalisation strictement nul (`0 €`). Aucun composant requis pour les parcours Must ne doit dépendre d'un hébergement cloud payant, d'une API météo/cartographique/sentiers payante, d'un paquet à licence commerciale, ni d'une GitHub Action payante en dépôt privé (`gitleaks` devant être exécuté via son binaire CLI MIT gratuit et `IA_ACTIVE` restant `false` par défaut vers une API Ollama gratuite optionnelle).

## Cas

```gherkin
Étant donné l'inventaire des dépendances ("package.json", "package-lock.json"), des conteneurs ("docker-compose.yml"), du workflow CI (".github/workflows/qualite.yml") et des connecteurs configurés
Quand l'audit de conformité économique et de licences examine l'ensemble des composants
Alors aucune dépendance de production ou de développement ne possède de licence commerciale payante (validation incluse pour "xmllint-wasm", "xmlbuilder2", "suncalc", "pino", "argon2", "node-pg-migrate")
Et "docker-compose.yml" et ".github/workflows/qualite.yml" n'exigent aucun service ou action CI payante (utilisation directe du binaire CLI "gitleaks" sous licence MIT et de Mailpit en local)
Et l'option IA reste désactivée par défaut ("IA_ACTIVE=false") sans modèle ni conteneur payant géré dans le projet
```

## Données

| Élément | Valeur |
|---|---:|
| Artefacts audités | `package.json` (racine + 3 workspaces), `package-lock.json`, `docker-compose.yml`, `.github/workflows/qualite.yml`, `.env.example` |
| Coût récurrent autorisé | `0 €` (`REQ-102`, Contrainte 2) |
| Vérifications clés (`ADR-005`/`009`/`010`/`012`) | Licences OSI/MIT/ISC/BSD/Apache-2.0 ; binaire CLI `gitleaks` MIT ; aucune clé payante requise au démarrage |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Services ou dépendances payantes / non libres | `0` | Inspection licences npm + manifestes Compose et CI |
| Démarrage avec `IA_ACTIVE=false` sans service IA externe | `Réussi` | Absence de dépendance obligatoire à un fournisseur payant |

## Ce que ce cas ne vérifie pas

- Le bornage des appels gratuits par les quotas → `CASE-ARCH-19`, `CASE-ARCH-37` ;
- L'estimation prévisionnelle du volume d'appels Open-Meteo / Météo-France → `CASE-METEO-*`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_36_zero_cost_dependencies_and_services_audit`
**Fichier :** `server/tests/tests-unitaires/arch/case-arch-36.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie les licences des dépendances déclarées (`package.json` / `package-lock.json`, incluant `xmllint-wasm`, `xmlbuilder2`, `suncalc`, `pino`, `argon2`).
- [ ] Le test vérifie que `.github/workflows/qualite.yml` n'utilise pas d'action payante soumise à clé de licence pour `gitleaks` (binaire CLI MIT direct).
- [ ] Le test vérifie qu'aucun service cloud payant n'est exigé dans `docker-compose.yml` ni `.env.example`.
- [ ] Le nom du test contient `CASE_ARCH_36`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

