# CASE-REF-05 — État initial d'un sentier à son entrée dans le référentiel : disponibilité R-02 et signalement R-07

**Spécification :** `SPEC-REF-01`
**Critère d'acceptation :** `AC-5`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-005`, `ADR-007`, `ADR-011`

## Ce que ce cas protège

Afin de garantir simultanément la règle `R-02` (*disponible par défaut en l'absence d'information d'état*) et la règle `R-07` / `REQ-103` (*ne jamais inventer de statut confirmé ni de date fictive*), un sentier nouvellement chargé sans information d'état externe ni forçage administrateur doit rester disponible dans un trajet choisi, ne porter aucune date d'information d'état, et signaler explicitement l'absence d'information d'état (`cas limite 2`).

## Cas

```gherkin
Étant donné un sentier S_NOUVEAU fraîchement inséré en "db-test" lors de l'import, sans aucune information externe d'état reçue ni forçage administrateur actif
Quand l'application charge et évalue l'état initial du sentier via le service référentiel (Horloge.maintenant() = 2026-06-15T08:00:00+04:00)
Alors le sentier est disponible par défaut (estDesactive = false, R-02)
Et la date d'information d'état est absente (dateEtat = null, aucune date d'import recyclée comme date d'état)
Et le libellé d'état signale l'absence d'information d'état ("aucune information d'état — disponible par défaut") sans jamais inventer "ouvert" confirmé (R-07, REQ-103)
```

## Données

| Élément | Valeur |
|---|---|
| Sentier inséré en `db-test` | `S_NOUVEAU`, importé à `2026-06-15T07:00:00+04:00`, `0` ligne d'état externe, `0` forçage `R-08`, `0` critère pilote déclenché |
| Horloge (`Horloge.maintenant()`) | `2026-06-15T08:00:00+04:00` (`TZ=UTC`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue |
|---|---|
| `estDesactive` (`R-02`) | `false` (disponible par défaut dans un trajet choisi) |
| `dateInfoEtat` | `null` (aucune date d'état inventée) |
| Libellé / indicateur d'état | « `aucune information d'état — disponible par défaut` » (jamais `"ouvert"` confirmé par défaut) |

## Ce que ce cas ne vérifie pas

- La bascule vers « `inconnu — source indisponible` » lorsque la source d'état reçue précédemment est coupée ou périmée → `CASE-REF-34` ;
- La prise en compte d'un forçage administrateur `R-08` → `CASE-REF-36`, `CASE-ADMIN-02`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_05_etat_initial_sentier_disponible_par_defaut_et_signalement_sans_date`
**Fichier :** `server/tests/tests-integration/ref/case-ref-05.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie `estDesactive = false` (`R-02`) et `dateInfoEtat = null` dès l'entrée dans le référentiel sans donnée externe.
- [ ] Le test vérifie l'absence d'état « `ouvert` » confirmé inventé et le libellé indicatif conforme à `SPEC-REF-01` / `R-07`.
- [ ] Le nom du test contient `CASE_REF_05`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

