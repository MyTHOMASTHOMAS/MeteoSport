# ADR-012 — Contrôle qualité statique du code et barrière de fusion

**Statut :** accepté
**Date :** 26/11/2026 (accepté le 30/11/2026)
**Décidé par :** équipe projet

---

## Contexte

Le cahier des charges ne contient **aucune exigence sur la qualité du code**.
Cet ADR n'en invente pas au titre du CDC ; il outille en revanche les règles de
code posées par les autres ADR **et** les conventions techniques d'équipe
`SPEC-ARCH-01` à `SPEC-ARCH-10` (maintenues hors CDC par `ARB-ARCH-01` sur
`shared/src/`, `web/src/` et `server/src/`, hors `tests/`) que **rien ne fait
respecter**, sinon la relecture.

| Règle posée | Où | Comment elle est tenue aujourd'hui |
|---|---|---|
| L'heure courante passe uniquement par le service `Horloge` | `ADR-011`, point 6 | Revue de code |
| Les moteurs de calcul (`server/src/domain/`) et `shared/src/` n'importent ni la base, ni le réseau, ni Node.js, ni l'horloge, ni l'aléatoire, ni l'IA | `ADR-008`, point 1 ; `SPEC-ARCH-02` | Renvoi au point 6 du présent ADR et suite `CASE-ARCH-*` (`ADR-011`) |
| Le monorepo respecte le Double DAG à 3 workspaces (`shared/`, `web/`, `server/`) et le confinement I/O | `ADR-001` ; `SPEC-ARCH-01`, `SPEC-ARCH-03` | Renvoi au point 6 du présent ADR et suite `CASE-ARCH-*` (`ADR-011`) |
| Aucun secret dans les journaux | `ADR-004`, `CASE-AUTH-25` | Masquage dans le journaliseur et un test sur les journaux capturés ; rien n'empêche un `console.log` qui contourne le journaliseur |
| Données externes validées à l'entrée (Zod) | `ADR-001` | Rien n'empêche de les typer « à la confiance » |
| Clé Météo-France hors du dépôt | `ADR-005` | Renvoi au point 12 du présent ADR (initialement renvoyé à `ADR-004`, qui ne traite pas les secrets) |
| Tests au vert avant chaque fusion | `ADR-011`, point 22 | Coordonné avec les points 13 à 15 du présent ADR (l'offre gratuite GitHub Actions tranchant la réserve initiale d'`ADR-011`) |

Ces règles protègent des exigences du CDC :
- l'horloge et la pureté des moteurs protègent la reproductibilité (`REQ-107`) ;
- le passage obligé par le journaliseur protège la confidentialité des mots de
  passe (`REQ-114`).

Elles cassent **en silence**. Un `Date.now()` placé dans un moteur ne fait
échouer aucun test, puisque les tests tournent avec une horloge fixe. Il ne
s'arrête qu'en revue, si quelqu'un le voit.

Les outils déjà choisis ne vérifient pas les types non plus. Vite (build du
frontend), Vitest (tests) et `tsx` (rechargement à chaud du backend) retirent
les types sans les contrôler. Si `tsc` n'est lancé nulle part, une erreur de
type passe jusqu'à la démonstration.

Contraintes : outils libres et gratuits (`Contrainte 2`, `REQ-102`, `SPEC-ARCH-11` `AC-2`) ; trois développeurs ; fin
de cycle le 09/12/2026, avec une charge déjà jugée trop lourde (`CR-001/§6` n° 3). Le dispositif doit donc être **léger**. Il doit être en place
**avant la première ligne de code** : aucun code n'existe encore dans le dépôt.

Trois décisions outillées sont comparées en options — le niveau d'exigence de
TypeScript, l'outil d'analyse statique et de formatage, et l'endroit où le
contrôle bloque une fusion — dont découle la délimitation de ce qui reste à la
revue humaine (point 17).

## Options envisagées

### Niveau d'exigence de TypeScript

#### Option T1 — `strict` et contrôles complémentaires choisis

| | |
|---|---|
| Ce qu'elle apporte | `strict` (valeurs `null`/`undefined`, `any` implicite, `unknown` dans les `catch`) plus `noUncheckedIndexedAccess` : `tableau[i]` est typé « peut-être absent ». C'est le cas le plus fréquent dans les moteurs : tronçon absent, palier de VMA introuvable, heure sans prévision (`R-07`). |
| Ce qu'elle coûte | Plus de vérifications d'absence à écrire dans le code de calcul et de routage. |
| Ce qu'elle rend difficile plus tard | Rien : c'est le réglage le plus coûteux à **ajouter** après coup, pas à retirer. |

#### Option T2 — `strict` seul

| | |
|---|---|
| Ce qu'elle apporte | Le réglage recommandé par défaut, sans surcoût. |
| Ce qu'elle coûte | Un accès hors limites d'un tableau ou d'un dictionnaire est typé comme une valeur présente. |
| Ce qu'elle rend difficile plus tard | Activer `noUncheckedIndexedAccess` une fois le code écrit fait apparaître des dizaines d'erreurs d'un coup. |

#### Option T3 — Non strict, durci plus tard

| | |
|---|---|
| Ce qu'elle apporte | Démarrage plus rapide. |
| Ce qu'elle coûte | Les `null` et `any` implicites traversent tout le code ; les données externes sont typées sans contrôle. |
| Ce qu'elle rend difficile plus tard | Le durcissement : il n'arrive jamais sur un cycle de deux semaines. |

### Analyse statique et formatage

#### Option L1 — ESLint avec typescript-eslint, et Prettier

| | |
|---|---|
| Ce qu'elle apporte | Règles qui s'appuient sur les types (promesses oubliées, `switch` incomplet). `no-restricted-imports` et `no-restricted-syntax` par dossier traduisent directement les règles d'`ADR-008` et d'`ADR-011`. Règles React (hooks). Outils standards, documentés, gratuits. |
| Ce qu'elle coûte | Deux outils et quelques paquets. Le lint qui lit les types est plus lent (quelques secondes à quelques dizaines de secondes). |
| Ce qu'elle rend difficile plus tard | Rien de notable. |

#### Option L2 — Biome (lint et formatage en un seul outil)

| | |
|---|---|
| Ce qu'elle apporte | Un seul outil, très rapide, configuration courte. |
| Ce qu'elle coûte | Ses règles qui lisent les types sont plus récentes et moins complètes. Moins d'exemples pour les restrictions par dossier dont cet ADR a besoin. |
| Ce qu'elle rend difficile plus tard | Ajouter une règle qui n'existe que dans l'écosystème ESLint. |

#### Option L3 — Plateforme d'analyse (SonarQube Community, SonarCloud)

| | |
|---|---|
| Ce qu'elle apporte | Tableau de bord, métriques, historique. |
| Ce qu'elle coûte | Un serveur à héberger, ou une offre gratuite réservée aux dépôts publics (`Contrainte 2`, `REQ-102`). Fait doublon avec un linter. Les règles propres au projet (horloge, pureté) restent à écrire ailleurs. |
| Ce qu'elle rend difficile plus tard | Rien, mais elle n'apporte rien que L1 n'apporte déjà ici. |

### Où le contrôle bloque

#### Option G1 — Intégration continue sur chaque demande de fusion (GitHub Actions)

| | |
|---|---|
| Ce qu'elle apporte | Les fusions passent par des PR GitHub. Le contrôle tourne sur une machine neuve, à l'identique pour tous, et son résultat s'affiche dans la PR. Il concrétise en CI le point 22 d'`ADR-011` (aligné sur les points 13 à 15). Les runners Linux fournissent Docker, donc la base `db-test` d'`ADR-011`. |
| Ce qu'elle coûte | Un fichier de workflow à écrire. Sur un dépôt privé avec l'offre gratuite : quota de minutes (2 000 par mois) et pas de vérifications obligatoires par règle de branche. |
| Ce qu'elle rend difficile plus tard | Rien de notable. |

#### Option G2 — Hooks Git locaux (Husky, lint-staged)

| | |
|---|---|
| Ce qu'elle apporte | Retour immédiat, avant même le commit. |
| Ce qu'elle coûte | Contournable par `--no-verify`. Ralentit chaque commit. Ne lance pas les tests d'intégration (trop lents pour un commit). Dépend du poste de chacun. |
| Ce qu'elle rend difficile plus tard | Rien, mais elle ne prouve rien à la fusion. |

#### Option G3 — Contrôle manuel par l'auteur, déclaré dans la PR

| | |
|---|---|
| Ce qu'elle apporte | Aucun outillage. |
| Ce qu'elle coûte | Repose sur la mémoire de chacun en fin de cycle, quand la pression est la plus forte. |
| Ce qu'elle rend difficile plus tard | Savoir si la branche principale est saine à un instant donné. |

## Décision

Nous retenons **TypeScript `strict` avec `noUncheckedIndexedAccess` et
`verbatimModuleSyntax: true`** (option **T1 enrichie**) sur les trois
workspaces (`shared/`, `web/`, `server/`) et `e2e/`, **ESLint avec
typescript-eslint** pour l'analyse statique, y compris des **règles
d'architecture** qui font respecter `ADR-001` (Double DAG), `ADR-004`,
`ADR-006`, `ADR-008` et `ADR-011`, et **Prettier** pour le formatage (option
**L1**). L'ensemble est lancé avec les tests (y compris la suite `CASE-ARCH-*`
d'`ADR-011`) par **GitHub Actions sur chaque demande de fusion** (option
**G1**), et une vérification rouge interdit la fusion. Ce que les outils ne
voient pas reste à la **revue humaine**, avec une liste courte.

### TypeScript

1. **Configuration commune.** Un `tsconfig.base.json` à la racine, étendu par
   les trois workspaces (`shared/`, `web/`, `server/`) et `e2e/` :
   - `strict: true` ;
   - `noUncheckedIndexedAccess: true` ;
   - `verbatimModuleSyntax: true` (garantit l'effacement intégral des dossiers
     `types/` à la compilation sans chargement runtime, `SPEC-ARCH-01` `AC-5` et
     `SPEC-ARCH-08` `AC-3`, synchronisé dans `ADR-006`) ;
   - `noImplicitOverride: true` ;
   - `noFallthroughCasesInSwitch: true`.

   `exactOptionalPropertyTypes` n'est **pas** retenu : il entre en conflit avec
   les types de plusieurs bibliothèques et rapporte peu ici.
2. **`npm run typecheck`** lance `tsc --noEmit` sur chaque projet. C'est le seul
   endroit où les types sont vérifiés (voir Contexte).
3. **Pas de `any` d'origine extérieure** (`SPEC-ARCH-08` `AC-1`, `AC-3`, `CASE-ARCH-26`, `CASE-ARCH-28`). Les données qui viennent de
   l'extérieur arrivent en `unknown` et passent par un schéma Zod (`ADR-001`, `SPEC-ARCH-08`)
   avant usage : corps de requête, réponses HTTP/API et variables
   d'environnement côté frontend (`ADR-006`), résultats SQL `pg` (`ADR-002`),
   réponses des sources (`ADR-005`), fichiers d'import (`ADR-007`), tables de
   règles (`ADR-008`), configuration et environnement (`SPEC-ARCH-05`) /
   paramètres (`ADR-003`), ainsi que la réponse JSON IA si elle est maintenue
   (`ADR-009`). `any` explicite est interdit par le lint. `@ts-ignore` est
   interdit ; `@ts-expect-error` est accepté avec une explication.

### Analyse statique (ESLint)

4. **Une configuration à la racine** (`eslint.config.js`, format « flat »),
   qui couvre les trois workspaces (`shared/`, `web/`, `server/`) et `e2e/`. Base :
   `recommendedTypeChecked` de typescript-eslint, plus les règles des hooks
   React pour `web/`.
5. **Règles générales retenues**, toutes en erreur :

   | Règle | Ce qu'elle évite ici |
   |---|---|
   | `@typescript-eslint/no-floating-promises`, `no-misused-promises` | Une tâche de collecte lancée sans `await` : son erreur est perdue et la source paraît à jour alors qu'elle est en panne (`R-07`) |
   | `@typescript-eslint/switch-exhaustiveness-check` | Un `switch` sur le verdict (`favorable`, `défavorable`, `à risque`, `R-19`) ou sur l'issue d'une règle (déclenchée, non déclenchée, non évaluable, `ADR-008`) qui oublie un cas |
   | `@typescript-eslint/no-explicit-any`, `ban-ts-comment` | Voir point 3 (`SPEC-ARCH-08` `AC-1`, `CASE-ARCH-26`) |
   | `eqeqeq` | Comparaisons avec conversion implicite (`0 == ""`) dans les seuils |
   | `no-console` (sauf `e2e/` et `server/src/scripts/`, CLI d'import `ADR-007`) | Un journal qui contourne `pino` et son masquage `redact` des secrets (`ADR-004`, `CASE-AUTH-25`). Le backend applicatif écrit uniquement par le journaliseur `pino` injecté (`ADR-011`, point 2 ; Composition Root `SPEC-ARCH-04`) |

6. **Règles d'architecture**, limitées aux dossiers concernés (`shared/src/`, `web/src/`, `server/src/`, hors `tests/`) :

   | Portée | Interdit | Règle protégée |
   |---|---|---|
   | Tout `server/src/`, sauf le service `Horloge` | `Date.now()`, `new Date()` **sans argument** (`new Date(valeur)` reste permis pour lire une date) | `ADR-011`, point 6 |
   | `server/src/domain/` (`ADR-008`) et `shared/src/` (`SPEC-ARCH-02`) | Pureté zéro-I/O : tout module Node.js (avec ou sans préfixe `node:` et sous-chemins : `fs`, `http`, `https`, `net`, etc.), `fetch`, `process.env`, `process.cwd()`, `Date.now()`, `new Date()` sans argument, `Math.random()`, base de données, adaptateurs de sources et module d'IA (`ADR-009`) | `ADR-008`, point 1 ; `REQ-107` (`SPEC-ARCH-02`, `SPEC-ARCH-09`) |
   | Monorepo et couches de `shared/src/`, `server/src/` et `web/src/` | Violation du Double DAG (`SPEC-ARCH-01` `AC-1`..`AC-4` : `shared ≺ (web ∥ server)`, ordre topologique interne sans cycle, isolation `libs/` vs `config/` et étanchéité `controllers/`/`middlewares/` vis-à-vis de `domain/`/`libs/`/`config/`) ; confinement des effets de bord hors `server/src/libs/` et `web/src/libs/` (exception explicite : `web/src/app/sw.ts` / `service-worker.ts`, `SPEC-ARCH-03` `AC-1`..`04`) ; appels directs à `localStorage`, `sessionStorage`, `indexedDB` ou `fetch` dans `web/src/` hors client HTTP unique et `purgerDonneesLocales()` (`ADR-006`) | `ADR-001`, `ADR-006`, `SPEC-ARCH-01` à `04` |

   Ces règles utilisent `no-restricted-imports` et `no-restricted-syntax`,
   fournies par ESLint : aucune dépendance de plus. Les couches générales sont
   déjà nommées par `SPEC-ARCH-01` (en articulation avec la nomenclature de
   `SPEC-ARCH-09` et l'injection par le Composition Root `SPEC-ARCH-04`), seuls
   les sous-dossiers et fichiers exacts étant fixés dans les signatures
   (`tdd/docs/signature/`). L'immutabilité des entrées (`SPEC-ARCH-08` `AC-2` /
   `CASE-ARCH-27`) est assurée conjointement par `readonly` et `Object.freeze`
   dans les tests unitaires (`ADR-011`, point 2 bis).
7. **Zéro avertissement ESLint et frontière avec `ADR-011`.** Dans
   `npm run qualite` (`tsc --noEmit`, ESLint, `prettier --check`), toute règle
   ESLint est soit en erreur, soit désactivée : ESLint tourne avec
   `--max-warnings 0`. Les contrôles structurels et métriques de `SPEC-ARCH-07`
   et `SPEC-ARCH-09` (compacité `<= 300` lignes hors TSDoc, arité `<= 4`,
   complexité `CC <= 10`, profondeur `<= 3`, nommage `kebab-case.<suffixe>.ts`,
   TSDoc et exemptions `@fileExemption`, `@functionExemption`,
   `@complexityExemption`) ainsi que la réconciliation `tdd/docs/signature/`
   (`SPEC-ARCH-10`, dont `@pendingAudit` et `@deprecated` émettant un
   `AVERTISSEMENT` non bloquant) et la génération de `reports/rapport-arch.md` et
   `reports/arch-report.json` relèvent de la suite `CASE-ARCH-*` et de
   `npm run arch:rapport` (`ADR-011`, point 2 bis), sans déclencher d'échec
   `--max-warnings 0`.
8. **Dérogations visibles et justifiées.** Pour les règles ESLint de
   `npm run qualite`, la seule forme admise est
   `// eslint-disable-next-line <règle> -- <raison>`, sur une ligne (les
   exemptions TSDoc `@fileExemption`, `@functionExemption` et
   `@complexityExemption` relèvent de `SPEC-ARCH-07`/`09` dans la suite
   `ADR-011`). Les directives inutiles sont signalées en erreur
   (`reportUnusedDisableDirectives`). Une dérogation à une règle
   d'architecture (point 6) se discute en équipe avant la fusion.

### Formatage

9. **Prettier**, configuration par défaut (aucun débat de style). Il est
   complété par `eslint-config-prettier`, pour qu'ESLint ne juge pas la mise
   en forme. Un `.editorconfig` est fourni, et le formatage à l'enregistrement
   est recommandé dans l'éditeur. La CI vérifie seulement (`prettier --check`).

### Dépendances, secrets et environnement

10. **Version de Node.js unique**, écrite dans `.nvmrc` et lue par la CI et les
    `Dockerfile` (`ADR-001`). Le `package-lock.json` est versionné. La CI et
    les images installent avec `npm ci`.
11. **Audit des dépendances** : `npm audit --omit=dev --audit-level=high` dans
    la CI, **sans bloquer**. Le résultat est visible dans la PR. Une alerte est
    examinée en revue : on met à jour, ou on accepte en le notant dans la PR.
12. **Secrets hors du dépôt** (`ADR-005`, clé Météo-France ; `ADR-004`, secret de session ; `ADR-002`, identifiants de base de données) :
    - `.env` est ignoré par Git ;
    - un `.env.example` sans valeur est versionné ;
    - exécution directe du **binaire CLI `gitleaks` (licence MIT, coût nul
      `REQ-102` / `Contrainte 2` y compris sur dépôt privé, sans recours à une
      GitHub Action tierce payante)** pour analyser les commits de la PR dans la
      CI et **bloquer** si un secret est détecté. Une clé publiée doit être
      révoquée, pas seulement retirée de l'historique.

### Barrière de fusion

13. **`npm run qualite`** enchaîne `typecheck`, `lint` et `format:check`. La
    commande est rapide, sans Docker, et faite pour être lancée en local avant
    de pousser.
14. **Workflow `.github/workflows/qualite.yml`**, déclenché à chaque demande
    de fusion vers la branche principale et à chaque push sur elle :

    | Étape | Commande | Bloquante |
    |---|---|---|
    | Qualité statique | `npm run qualite` | oui |
    | Secrets | binaire CLI `gitleaks` (MIT, 0 €) | oui |
    | Tests unitaires et de composants (incl. `CASE-ARCH-*`) | `npm run test:unit` (`ADR-011`, points 1 et 2 bis) | oui |
    | Rapport architecture & signatures (`SPEC-ARCH-10`) | `npm run arch:rapport` → `reports/rapport-arch.md` et `reports/arch-report.json` (publiés en artefact CI ; `@pendingAudit`/`@deprecated` en `AVERTISSEMENT` non bloquant) | oui (hors `@pendingAudit`/`@deprecated`) |
    | Traçabilité CASE ↔ test | `npm run tracabilite` (`ADR-011`, point 5) | oui |
    | Tests d'intégration | `npm run test:integration` (démarre `db-test` via le profil `test` de `docker-compose.yml`, `ADR-011` point 14) | oui |
    | Audit des dépendances | `npm audit …` | non (point 11) |
    | Couverture | rapport Vitest | non (`ADR-011`, point 23 : sans seuil) |

    Les tests de bout en bout restent **hors CI**, comme le prévoit
    `ADR-011` (point 22) : avant chaque démonstration et pour les
    modifications concernées.
15. **Une vérification rouge interdit la fusion.**
    - Si le dépôt le permet (dépôt public, ou offre qui inclut les règles de
      branche), la vérification est rendue **obligatoire** par une règle de
      protection de la branche principale.
    - Sinon, c'est une règle d'équipe : aucune PR fusionnée avec une
      vérification rouge ou en cours.
16. **Hooks Git locaux non imposés** (option G2). Chacun peut en installer
    pour son confort ; la référence reste la CI.

### Ce qui reste à la revue humaine

17. Les outils ci-dessus ne voient pas tout. La personne qui relit une PR
    (autre que son auteur) vérifie aussi :
    - que le test a été vu **rouge avant le code** (gabarit CASE, `ADR-011`,
      conséquences) ;
    - qu'aucune requête SQL ni aucun fichier de migration SQL (`node-pg-migrate`,
      `ADR-002`) n'utilise `now()` ou `CURRENT_TIMESTAMP` pour du temps métier
      (`ADR-011`, point 6) : ce n'est pas vérifiable par ESLint ;
    - que chaque dérogation au lint (point 8) est justifiée ;
    - que les alertes d'audit (point 11) sont traitées ou acceptées par écrit.

## Raisons

- **Les règles d'architecture des autres ADR sont la vraie cible.** Le style de
  code ne justifierait pas un ADR. En revanche, l'horloge unique, la pureté des
  moteurs et le passage par le journaliseur protègent `REQ-107` et `REQ-114`,
  et leur violation ne fait échouer aucun test. Une règle de lint transforme
  une convention en erreur de compilation. C'est ce qu'`ADR-008` envisageait
  à l'origine (« si un écart est constaté ») et renvoie désormais ici (point 6) :
  la règle coûte quelques lignes, et un écart découvert pendant la recette
  coûterait beaucoup plus.
- **Le mode strict ne s'ajoute pas après coup.** C'est la seule décision de cet
  ADR difficile à reprendre. Activée sur une base vide, elle ne coûte presque
  rien ; activée sur du code écrit, elle fait apparaître des centaines
  d'erreurs. `noUncheckedIndexedAccess` cible précisément les accès qui
  échouent dans les moteurs, par exemple une heure sans prévision ou un palier
  absent.
- **Personne ne vérifie les types aujourd'hui.** Vite, Vitest et `tsx` les
  ignorent. Sans `tsc` dans la barrière, le typage n'est qu'une indication pour
  l'éditeur.
- **ESLint plutôt que Biome :** les règles dont nous avons le plus besoin
  (promesses oubliées, `switch` complet, imports interdits par dossier) sont
  matures dans typescript-eslint. Biome serait plus rapide, mais la vitesse
  n'est pas notre contrainte, et un second outil à apprendre si une règle
  manque coûterait plus cher.
- **Pas de plateforme d'analyse :** serveur ou dépôt public obligatoire
  (`Contrainte 2`, `REQ-102`), doublon avec le linter, et ses métriques générales ne
  protègent aucune règle propre au projet.
- **La CI plutôt que des hooks :** une barrière contournable par une option de
  ligne de commande n'en est pas une, surtout en fin de cycle. La CI tourne
  dans le même environnement pour tous et son résultat est visible dans la PR.
  `npm run qualite` garde un retour rapide en local, sans imposer de hook.
- **Une estimation du quota, qui tient.** Avec une dizaine d'exécutions par
  jour pendant 13 jours, à environ 8 minutes chacune (installation, base
  PostGIS, tests), on compte autour de 1 000 minutes, sous les 2 000 minutes
  mensuelles de l'offre gratuite pour un dépôt privé. Un dépôt public n'a pas
  de quota.
- **Audit non bloquant :** une faille publiée la veille de la démonstration,
  dans une dépendance sans correctif, ne doit pas empêcher toute fusion. Le
  risque est rendu visible et arbitré, pas ignoré.
- **Zéro avertissement :** sur un cycle court, un avertissement n'est jamais
  traité. Il devient du bruit qui masque le suivant.

## Conséquences acceptées

- **Une demi-journée de mise en place** pour une personne, dans la PR qui crée
  le squelette du dépôt (configurations, scripts, workflow), avant tout code
  métier.
- **Plus de vérifications d'absence** dans le code, à cause de
  `noUncheckedIndexedAccess`, surtout dans les moteurs et le routage.
- **Lint plus lent** que sans lecture des types (quelques dizaines de
  secondes sur le projet complet).
- **Les règles d'architecture dépendent de l'arborescence.** Elles sont
  écrites quand les signatures fixent les dossiers. D'ici là, seules les
  règles générales s'appliquent.
- **Une partie reste humaine** : le `now()` en SQL, le test vu rouge, la
  justification des dérogations. Le lint peut être contourné par une
  dérogation ; elle est au moins visible dans le diff.
- **Quota de minutes et règles de branche** : sur un dépôt privé avec l'offre
  gratuite, la barrière de fusion repose sur une règle d'équipe et la
  consommation de minutes est à surveiller.
- **Vulnérabilités acceptées en connaissance de cause** : l'audit ne bloque
  pas.
- **Synchronisation effective avec les autres ADR et caractère réversible** :
  - `ADR-008` renvoie désormais au point 6 du présent ADR pour garantir
    techniquement la pureté des moteurs ;
  - `ADR-011` (points 2 bis et 22) s'appuie sur `npm run qualite`, la suite
    `CASE-ARCH-*` / `npm run arch:rapport` et les points 13 à 15 pour
    l'intégration continue ;
  - `ADR-005` renvoie au point 12 pour la protection de la clé Météo-France ;
  - `ADR-006` partage le réglage `verbatimModuleSyntax: true` en plus de
    `strict` et `noUncheckedIndexedAccess` ;
  - les dépendances réversibles envers les arbitrages connexes (`ARB-ADR-003-01`
    et `02` pour la validation Zod des paramètres en base vs env/statique,
    `ARB-ADR-004-02` pour `pino` + `redact` et `no-console`, `ARB-ADR-009-01`
    pour le schéma Zod de l'adaptateur Ollama externe et l'exclusion d'IA dans
    `domain/`, `ARB-ADR-011-01` pour la frontière `CASE-ARCH-*`) sont toutes
    tranchées et alignées dans le présent ADR ; `.nvmrc` et `npm audit
    --audit-level=high` restent des politiques d'outillage et de CI propres au
    présent ADR.

## Ce qui nous ferait revenir dessus

- Le lint dépasse environ une minute en local : règles qui lisent les types
  gardées pour la CI seulement, ou passage du formatage à Biome.
- Le quota de minutes s'épuise : tests d'intégration lancés seulement sur les
  demandes de fusion (pas sur chaque push), ou retour à l'option G3 pour cette
  seule étape.
- Une même règle reçoit régulièrement des dérogations : la règle est fausse ou
  mal placée ; on la corrige ou on la retire, plutôt que de laisser les
  dérogations se multiplier.
- Les motifs de chemins des règles du Double DAG entre couches et workspaces deviennent trop nombreux à
  tenir à la main : `eslint-plugin-boundaries`.
- Un défaut constaté en recette aurait été arrêté par une règle existante non
  activée : on l'active, et on vérifie les autres règles du même type.
- Un secret est trouvé dans l'historique malgré gitleaks : révocation de la
  clé, puis analyse de tout l'historique et pas seulement des commits de la PR.
