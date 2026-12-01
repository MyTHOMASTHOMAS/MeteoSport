# CASE-CALC-32 — Isolation stricte de la charge utile envoyée à l'API Ollama externe (ADR-009, ADR-011)

**Spécification :** `SPEC-CALC-07`
**Critère d'acceptation :** `AC-5`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-009`, `ADR-011`

## Ce que ce cas protège

Afin qu'aucune donnée personnelle ni donnée interne d'administration ne transite dans le prompt envoyé au LLM (`ADR-009`, `ADR-011` point 12), la requête HTTP sortante interceptée via `msw` vers l'API Ollama externe ne doit contenir que les `faits d'explication` typés issus des moteurs de calcul, et ne doit jamais contenir de données de profil (`âge`, `poids`, `taille`, `VMA`, email, identifiant utilisateur) ni le `motif` ou l'`auteur` d'un forçage administrateur `R-08`.

## Cas

```gherkin
Étant donné un calcul lancé pour un utilisateur ayant un profil complet (age = 34, poids = 72, taille = 178, vma = 14.5, email = "jean@exemple.re", compteId = "usr-99")
Et un sentier fermé par forçage R-08 avec auteur = "admin_ivan" et motif = "Éboulement secret dossier #42"
Quand l'adaptateur Ollama est appelé (IA_ACTIVE = true) et que la requête HTTP POST est capturée par msw
Alors le corps JSON de la requête envoyée à Ollama contient uniquement les faits d'explication calculés (verdict, critères, zones, heures de passage, sentiers, fait du forçage + date)
Et le corps JSON capturé ne contient aucune occurrence de 34, 72, 178, 14.5, "jean@exemple.re", "usr-99", "admin_ivan" ni "Éboulement secret dossier #42"
```

## Données

| Catégorie | Valeurs de test (à inclure en amont du pipeline) | Doit figurer dans le payload HTTP Ollama ? |
|---|---|---:|
| Profil utilisateur | `age = 34`, `poids = 72`, `taille = 178`, `vma = 14.5`, `email = "jean@exemple.re"`, `compteId = "usr-99"` | **Non** (`0` champ profil) |
| Secrets forçage `R-08` | `auteur = "admin_ivan"`, `motif = "Éboulement secret dossier #42"` | **Non** (`0` champ auteur/motif) |
| `faits` calculés autorisés | `verdict = "à risque"`, `sentier = "Sentier X"`, `estForcageAdmin = true`, `dateForcage = "2026-06-14"`, `zone = "Zone A"`, `heure = "10:00"` | **Oui** |

## Résultat attendu, calculé à la main

| Vérification sur la requête capturée par `msw` | Valeur attendue |
|---|---|
| Méthode et URL cible | `POST ${OLLAMA_BASE_URL}/api/generate` (ou `/api/chat` selon contrat adaptateur) avec `model = OLLAMA_MODEL` |
| Sous-chaînes autorisées dans le prompt | `"à risque"`, `"Sentier X"`, `"2026-06-14"`, `"Zone A"`, `"10:00"` |
| Sous-chaînes strictement interdites dans tout le body HTTP | `"jean@exemple.re"`, `"usr-99"`, `"admin_ivan"`, `"Éboulement secret dossier #42"`, `"14.5"`, `"72 kg"`, `"178"`, `"34 ans"` |

## Ce que ce cas ne vérifie pas

- Le contrôle de fidélité sur la réponse de retour d'Ollama → `CASE-CALC-31` ;
- Le repli en cas d'erreur réseau/timeout → `CASE-CALC-30`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_32_isolation_charge_utile_requete_ollama_msw`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-32.test.ts`

## Revue du test automatisé

- [ ] Le test capture le corps brut de la requête `POST` envoyée vers `OLLAMA_BASE_URL` via `msw`.
- [ ] Le test vérifie l'absence absolue des données de profil utilisateur (`age`, `poids`, `taille`, `VMA`, email, id) et de `R-08` (`auteur`, `motif`).
- [ ] Le nom du test contient `CASE_CALC_32`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

