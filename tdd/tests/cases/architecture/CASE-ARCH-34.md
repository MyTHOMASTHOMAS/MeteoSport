# CASE-ARCH-34 — Génération automatique de reports/rapport-arch.md et reports/arch-report.json via npm run arch:rapport

**Spécification :** `SPEC-ARCH-10`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-001`, `ADR-011` (point 2 bis), `ADR-012` (point 14)

## Ce que ce cas protège

Chaque exécution de la suite d'audit d'architecture et du script CI `npm run arch:rapport` doit produire deux livrables opposables dans le répertoire `reports/` (`tdd/projet/README.template.md` §3, créé automatiquement s'il est absent) : `reports/rapport-arch.md` pour la revue humaine et `reports/arch-report.json` pour l'exploitation automatisée CI. Aucune exemption TSDoc (`@fileExemption`, `@functionExemption`, `@complexityExemption`) ni aucun avertissement (`@pendingAudit`, `@deprecated`) ne doit rester caché sans trace.

## Cas

```gherkin
Étant donné l'exécution complète de l'audit d'architecture ("npm run arch:rapport") avec ou sans répertoire "reports/" préexistant
Quand la génération des rapports s'achève
Alors le répertoire "reports/" est créé si absent et contient "rapport-arch.md" et "arch-report.json"
Et "arch-report.json" est un JSON valide exposant horodatage, statut global ("SUCCÈS" / "AVERTISSEMENTS" / "ÉCHEC"), bilan d'inventaire Lcode <-> Ldoc, matrice du Double DAG, avertissements de transition, métriques (CC max, décompte de "any") et registre des exemptions TSDoc
Et "rapport-arch.md" restitue de façon lisible l'ensemble de ces sections (ou mentionne explicitement "Aucune exemption active requise" si le registre est vide)
```

## Données

| Élément | Valeur |
|---|---:|
| Livrables générés | `reports/rapport-arch.md` et `reports/arch-report.json` (via `npm run arch:rapport`) |
| Balises d'exemption inventoriées | `@fileExemption`, `@functionExemption`, `@complexityExemption` (fichier, ligne, symbole, motif) |
| Cas limite sans exemption | Mention explicite « `Aucune exemption active requise` » |
| Création de dossier | Création automatique de `reports/` s'il n'existe pas |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Présence `rapport-arch.md` + `arch-report.json` | `2 / 2` | Vérification existence après exécution |
| Validité `arch-report.json` | `JSON valide` | `JSON.parse` + présence champs requis et matrice Double DAG |

## Ce que ce cas ne vérifie pas

- La logique bloquante de réconciliation `Lcode ↔ Ldoc` → `CASE-ARCH-32` ;
- Les seuils individuels de taille ou de complexité → `CASE-ARCH-23`..`25`, `CASE-ARCH-29`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_34_architecture_reports_md_and_json_generation`
**Fichier :** `server/tests/tests-unitaires/arch/case-arch-34.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie la création automatique du dossier `reports/` si absent et la production conjointe de `rapport-arch.md` et `arch-report.json`.
- [ ] Le test valide le schéma JSON de `arch-report.json` (horodatage, statut, inventaire, matrice Double DAG, avertissements, métriques, exemptions).
- [ ] Le test vérifie la présence de la mention `Aucune exemption active requise` lorsqu'aucune exemption TSDoc n'existe.
- [ ] Le nom du test contient `CASE_ARCH_34`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

