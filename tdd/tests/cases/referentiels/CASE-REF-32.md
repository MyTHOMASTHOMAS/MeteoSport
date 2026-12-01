# CASE-REF-32 — Information externe sans correspondance : jamais affichée et consignée en journal

**Spécification :** `SPEC-REF-06`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-002`, `ADR-007`, `ADR-011`

## Ce que ce cas protège

Afin qu'aucune information externe orpheline (portant un identifiant inconnu ou mal aligné) ne crée d'élément fantôme ni ne passe inaperçue lors d'une désynchronisation entre une source et le référentiel interne, une information sans correspondance en base doit être ignorée pour l'affichage utilisateur tout en étant explicitement consignée dans les journaux pour vérification par l'équipe.

## Cas

```gherkin
Étant donné la base de test "db-test" contenant uniquement le sentier S1 et un journaliseur capturé en mémoire
Quand une source externe émet une fermeture pour "SENTIER_EXTERNE_INCONNU" absent des sentiers et de la table d'alias
Alors aucune entrée d'état n'est rattachée à S1 ni exposée aux utilisateurs (0 élément créé/affiché)
Et le journaliseur enregistre un avertissement explicite mentionnant l'identifiant non résolu "SENTIER_EXTERNE_INCONNU"
```

## Données

| Élément | Valeur |
|---|---|
| Référentiel `db-test` | Uniquement `S1` (sans alias `"SENTIER_EXTERNE_INCONNU"`) |
| Information externe reçue | `{ sourceId: "src-onf", externalRef: "SENTIER_EXTERNE_INCONNU", etat: "fermé", date: "2026-06-15T07:00+04:00" }` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue |
|---|---|
| Données exposées à l'usager / sur `S1` | Inchangées (`0` élément fictif ajouté ou affiché) |
| Journal applicatif capturé | Contient `1` trace de niveau `warn` nommant `"src-onf"` et `"SENTIER_EXTERNE_INCONNU"` |

## Ce que ce cas ne vérifie pas

- La résolution réussie par identifiant source ou alias lorsque le libellé diffère → `CASE-REF-33` ;
- L'absence totale de correspondance de spot à l'affichage → `CASE-REF-08`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_32_information_externe_sans_correspondance_ignoree_et_consignee`
**Fichier :** `server/tests/tests-integration/ref/case-ref-32.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie qu'aucune donnée orpheline n'est rattachée ni affichée (`0` fantôme).
- [ ] Le test vérifie la consignation dans le journaliseur capturé avec l'identifiant sans correspondance.
- [ ] Le nom du test contient `CASE_REF_32`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

