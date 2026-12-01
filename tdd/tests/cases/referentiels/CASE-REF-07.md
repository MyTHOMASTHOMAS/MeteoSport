# CASE-REF-07 — Neutralité des spots de pêche vis-à-vis des techniques de pêche

**Spécification :** `SPEC-REF-02`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** modéré
**ADR liés :** `ADR-007`, `ADR-012`

## Ce que ce cas protège

Afin de respecter le périmètre produit excluant toute distinction de technique de pêche (`CDC §6`, `CR-001/Q08` : un lieu utilisé aussi bien du bord qu'en chasse sous-marine ne forme qu'un seul spot sans typage `cas limite 4`), les schémas partagés (`SHD-SCH-012`) et modèles de référentiel ne doivent porter aucun attribut, énumération ni filtre de technique de pêche sur un spot.

## Cas

```gherkin
Étant donné le schéma partagé d'un spot de pêche (referential.schema.ts) et un enregistrement canonique du référentiel
Quand les clés autorisées du schéma et la représentation d'un spot utilisé pour la pêche du bord et la chasse sous-marine sont inspectées
Alors le contrat Zod et le modèle ne comportent aucun champ ni constante relatif à une technique de pêche (technique, modePeche, chasseSousMarine, bord)
Et le lieu est représenté par une entité unique de type générique "spot de pêche"
```

## Données

| Élément | Valeur |
|---|---|
| Schéma / modèle inspecté | Schéma Zod spot de pêche (`SHD-SCH-012` / `SRV-CFG-004`) et objet spot mappé par le domaine |
| Clés strictement proscrites | `technique`, `techniques`, `modePeche`, `typePeche`, `pecheDuBord`, `chasseSousMarine` |

## Résultat attendu, calculé à la main

| Vérification | Valeur attendue |
|---|---|
| Inspection `Object.keys` / `.shape` du schéma spot | `0` clé correspondant à une technique de pêche ; parsing strict (`strict()` ou suppression) n'accepte pas de segmentation par technique |
| Nombre d'entités pour un spot mixte bord / chasse (`cas limite 4`) | `1` entité spot unique sans attribut de technique |

## Ce que ce cas ne vérifie pas

- L'absence de filtre par technique dans l'algorithme de recommandation → `CASE-PECHE-02` (`AC-2`) ;
- La présence des champs obligatoires d'un spot → `CASE-REF-06`, `CASE-REF-16`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_07_spot_peche_sans_attribut_technique`
**Fichier :** `server/tests/tests-unitaires/ref/case-ref-07.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie au niveau schéma et modèle qu'aucun attribut de technique de pêche n'est défini ni propagé.
- [ ] Le nom du test contient `CASE_REF_07`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

