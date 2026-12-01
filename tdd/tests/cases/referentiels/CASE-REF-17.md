# CASE-REF-17 — Conservation des forçages R-08 et des alertes R-11 lors d'un réimport (cas limite 5)

**Spécification :** `SPEC-REF-04`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-002`, `ADR-007`, `ADR-011`

## Ce que ce cas protège

Afin qu'une mise à jour technique des référentiels n'efface jamais une fermeture d'urgence posée par un administrateur (`R-08`) ni une alerte sécurité en cours (`R-11` — ex. risque requin ou éboulement), le réimport d'un sentier ou d'un spot déjà présent en `db-test` (`cas limite 5`) doit conserver intactes toutes ses lignes de forçage actif et d'alertes rattachées.

## Cas

```gherkin
Étant donné la base de test "db-test" contenant :
  - le sentier S1 avec un forçage administrateur actif "fermé" (auteur, motif, échéance future) et une alerte active AL_S1
  - le spot SP1 avec une alerte active AL_SP1 ("Réserve naturelle marine")
Quand un nouvel import met à jour la description/cotation de S1 et le nom de SP1
Alors le forçage actif sur S1 reste strictement conservé (état "fermé", auteur, date, motif et échéance inchangés)
Et les alertes AL_S1 (sur S1) et AL_SP1 (sur SP1) restent rattachées et actives sans altération
```

## Données

| Élément en `db-test` | Décisions admin associées avant réimport | Modification apportée par le réimport |
|---|---|---|
| Sentier `S1` | Forçage `R-08` `fermé` (actif) + alerte `AL_S1` | `cotationOfficielle` passe de `T2` à `T3` |
| Spot `SP1` | Alerte `AL_SP1` (littoral actif) | `nom` mis à jour (`"Boucan v2"`) |

## Résultat attendu, calculé à la main

| Grandeur vérifiée après réimport | Valeur attendue |
|---|---|
| `S1.cotationOfficielle` / `SP1.nom` | Mis à jour (`"T3"` / `"Boucan v2"`) |
| Enregistrement forçage `R-08` sur `S1` | Intact (`estActif = true`, même `auteur`, `motif`, `expire_le`) |
| Enregistrements alertes `AL_S1` et `AL_SP1` | Intacts et toujours rattachés à `S1` et `SP1` (`0` perte) |

## Ce que ce cas ne vérifie pas

- La création, modification et priorité d'affichage des forçages/alertes → `CASE-ADMIN-02` à `04`, `CASE-REF-36` ;
- L'écriture transactionnelle sur fichier illisible → `CASE-REF-18`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_17_reimport_conserve_forcages_r08_et_alertes_r11`
**Fichier :** `server/tests/tests-integration/ref/case-ref-17.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie qu'une mise à jour réussie d'un sentier et d'un spot conserve intactes les lignes de forçages `R-08` et d'alertes `R-11` en `db-test`.
- [ ] Le nom du test contient `CASE_REF_17`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

