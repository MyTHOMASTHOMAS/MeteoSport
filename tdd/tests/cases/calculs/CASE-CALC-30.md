# CASE-CALC-30 — Repli garanti vers les textes types et hygiène des logs Ollama (ADR-009, ADR-011)

**Spécification :** `SPEC-CALC-07`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-009`, `ADR-011`

## Ce que ce cas protège

Afin que l'indisponibilité, la désactivation ou le dérapage de la reformulation par IA ne bloque jamais l'affichage des calculs ni ne fuite de données dans les journaux (`ADR-009`, `ADR-011` point 12), le système doit : (1) utiliser directement le texte type sans appel HTTP quand `IA_ACTIVE=false` (avec un log unique au démarrage), et (2) basculer automatiquement sur le texte type sous `IA_DELAI_ATTENTE = 4000 ms` si l'API Ollama externe (`OLLAMA_BASE_URL` / `OLLAMA_MODEL`, interceptée via `msw`) est en erreur HTTP, dépasse le délai, ou échoue le contrôle de fidélité — sans jamais écrire le contenu des `faits` dans les logs de repli.

## Cas

```gherkin
Étant donné un adaptateur HTTP Ollama configuré sur OLLAMA_BASE_URL et OLLAMA_MODEL avec IA_DELAI_ATTENTE = 4000 ms
Quand IA_ACTIVE = false
Alors aucun appel HTTP n'est envoyé à Ollama, un log unique de désactivation est émis au démarrage et le texte type est retourné
Quand IA_ACTIVE = true et que le serveur Ollama simulé via msw répond en erreur HTTP 500, ou répond après 4500 ms (timeout > 4000 ms), ou retourne un texte infidèle
Alors l'appel n'excède pas le budget du délai d'attente, le texte type exact est retourné en repli (estGenereParIA = false)
Et les journaux de repli contiennent la cause technique (timeout, statut HTTP ou infidélité) mais ne contiennent aucun fait métier (ni zone, ni verdict, ni critère)
```

## Données

| Scénario `msw` / Env | Configuration | Réponse simulée de l'API Ollama externe |
|---|---|---|
| `F1` (`IA_ACTIVE=false`) | `IA_ACTIVE = false` | Intercepteur `msw` vérifiant `0` requête sortante |
| `F2` (Erreur HTTP `500`) | `IA_ACTIVE = true`, `IA_DELAI_ATTENTE = 4000 ms` | HTTP `500 Internal Server Error` sur `POST ${OLLAMA_BASE_URL}/api/generate` |
| `F3` (Dépassement délai) | `IA_ACTIVE = true`, `IA_DELAI_ATTENTE = 4000 ms` (ou délai injecté raccourci en test) | Réponse différée `> IA_DELAI_ATTENTE` |
| `F4` (Réponse infidèle) | `IA_ACTIVE = true` | Texte inversant le verdict (`"favorable"` au lieu de `"à risque"`) |

## Résultat attendu, calculé à la main

| Scénario | Appels HTTP interceptés (`msw`) | Texte retourné | Hygiène des logs |
|---|---:|---|---|
| `F1` (`IA_ACTIVE=false`) | `0` | Texte type exact (`estGenereParIA = false`) | 1 seul log au démarrage signalant l'IA désactivée |
| `F2`, `F3`, `F4` | `1` | Texte type exact (`estGenereParIA = false`), sans blocage au-delà de `IA_DELAI_ATTENTE` | Log de repli avec cause technique (`HTTP 500` / `timeout` / `fidelity_rejected`), **0 occurrence** de `faits` (`nomZone`, `verdict`, valeurs météo) |

## Ce que ce cas ne vérifie pas

- Le détail des règles du contrôleur de fidélité `controler` → `CASE-CALC-31` ;
- L'inspection fine du corps JSON envoyé à Ollama quand il réussit → `CASE-CALC-32`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_30_repli_deterministe_ia_desactivee_timeout_erreur_et_logs`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-30.test.ts`

## Revue du test automatisé

- [ ] Le test intercepte l'API externe Ollama via `msw` (`OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `IA_DELAI_ATTENTE`).
- [ ] Le test vérifie `IA_ACTIVE=false` (0 appel + log unique au démarrage), HTTP 500, timeout et rejet de fidélité.
- [ ] Le test asserte que les logs de repli ne contiennent aucune donnée issue des `faits` (`ADR-011` point 12).
- [ ] Le nom du test contient `CASE_CALC_30`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

