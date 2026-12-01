# CASE-ARCH-35 — Démonstration de bout en bout en local via Docker Compose (REQ-111)

**Spécification :** `SPEC-ARCH-11`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-001`, `ADR-002`, `ADR-004`, `ADR-005`, `ADR-006`, `ADR-011`

## Ce que ce cas protège

Conformément à `REQ-111` (Contrainte 8, Objectif 7, `CR-001/Q37`), le client exige une démonstration fonctionnelle complète **en local** avant tout investissement d'hébergement cloud. Le démarrage via Docker Compose (`docker compose up --build` lançant Nginx, Express 5, PostgreSQL/PostGIS et Mailpit, sans `db-test` ni IA par défaut) doit permettre d'exécuter de bout en bout en local les parcours du panel pilote trail ainsi que la recommandation pêche et le comparateur, sans aucune mise en ligne publique.

Pour rester exécutable en CI, le cas est découpé en **smoke CI** (bloquant) et **suite démo complète** (complément de recette / nightly).

## Cas

```gherkin
Scénario Smoke CI (bloquant)
  Étant donné la pile Docker Compose compilée et démarrée en local ("docker compose up --build" sur "localhost")
  Quand un utilisateur authentifié exécute le parcours trail "La Possession -> Mafate" jusqu'à l'affichage météo/verdict et un export GPX 1.1 valide
  Alors le parcours aboutit de bout en bout exclusivement via localhost / Nginx (0 exposition publique)

Scénario Suite démo complète (complément REQ-111 + Objectifs 5/6)
  Étant donné la même pile locale
  Quand l'utilisateur enchaîne les parcours "Roche Écrite", "Piton des Neiges", la recommandation pêche et le comparateur trail/pêche
  Alors les 4 parcours complémentaires aboutissent (affichage météo/verdict/classement/score et export GPX quand applicable)
```

## Données

| Élément | Valeur |
|---|---:|
| Pile locale par défaut (`ADR-001`) | `nginx` (`web`), `api` (`server` Express 5), `db` (PostgreSQL/PostGIS), `mailpit` (SMTP local) |
| Smoke CI **obligatoire** | `1 / 1` parcours : `La Possession → Mafate` (+ export GPX 1.1) |
| Suite démo complète | `Roche Écrite`, `Piton des Neiges`, recommandation pêche (`REQ-024`/`025`), comparateur (`REQ-028`/`R-12`) |
| Total démonstration client | `5 / 5` (smoke + suite) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Déploiement public ou cloud requis | `0 (100 % localhost)` | Toutes URL d'accès applicatif pointent vers `localhost` |
| Smoke CI | `1 / 1` réussi | Playwright sur images compilées |
| Suite démo complète | `4 / 4` réussis | Playwright (nightly / fiche démo) ; requis pour clôturer `AC-1` |

## Ce que ce cas ne vérifie pas

- L'ergonomie mobile et l'installabilité PWA hors démonstration client → `CASE-ARCH-20` ;
- L'audit de coût nul des dépendances et services → `CASE-ARCH-36` ;
- La modification de quota en conditions réelles → `CASE-ARCH-37`.

---

## Test automatisé

**Noms attendus :**
- `test_CASE_ARCH_35_local_e2e_smoke_possession_mafate` *(CI bloquante)*
- `test_CASE_ARCH_35_local_e2e_demo_suite_remaining_parcours` *(nightly / complément démo)*

**Fichier :** `e2e/tests/arch/case-arch-35.spec.ts`

## Revue du test automatisé

- [ ] Le smoke CI démarre contre les images Docker locales (`localhost`) et couvre uniquement `La Possession → Mafate` (+ GPX).
- [ ] La suite démo complète couvre les 4 parcours restants sans les fusionner dans le smoke CI.
- [ ] Chaque nom de test contient `CASE_ARCH_35`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*
