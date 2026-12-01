# CASE-AUTH-44 — Export après le retrait du consentement

**Spécification :** `SPEC-AUTH-09`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Après le retrait du consentement, l'export ne contient plus aucune donnée
de forme (`REQ-019`, `R-13`). Il contient toutes les dates d'accord et de retrait,
gardées comme preuve par décision de l'équipe. Si cette règle casse, des données
effacées sont encore transmises, ou l'historique est incomplet.

## Cas

```gherkin
Étant donné Julien et Sarah, inscrits le 24/11/2026 avec leur consentement
Et une VMA de 17,3 km/h pour Julien et de 12,8 km/h pour Sarah
Et les autres événements suivants, tous à 10h00 :
  | utilisateur | retrait    | nouvel accord | nouveau retrait |
  | Julien      | 30/11/2026 | aucun         | aucun           |
  | Sarah       | 27/11/2026 | 30/11/2026    | 03/12/2026      |
Et Sarah a saisi 64,6 kg après son nouvel accord
Quand chacun télécharge l'export de ses données le 05/12/2026 à 10h00
Alors chaque consentement est indiqué comme retiré
Et l'export de Julien contient, dans l'ordre, son accord et son retrait avec leurs dates
Et celui de Sarah contient, dans l'ordre, ses deux accords et ses deux retraits avec leurs dates
Et aucun export ne contient de valeur d'âge, de poids, de taille ou de VMA
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, VMA de 17,3 km/h avant le retrait |
| Compte de Sarah | `sarah@exemple.re`, VMA de 12,8 km/h avant le premier retrait, puis 64,6 kg avant le second |
| Historique de Julien | accord le 24/11/2026, retrait le 30/11/2026 |
| Historique de Sarah | accord le 24/11/2026, retrait le 27/11/2026, accord le 30/11/2026, retrait le 03/12/2026 |
| Date des exports | 05/12/2026 à 10h00 (La Réunion) |
| Heure de tous les événements | 10h00 (La Réunion), soit 06h00 UTC |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Consentements indiqués comme retirés | 2 sur 2 | le dernier événement de chaque compte est un retrait |
| Dates dans l'historique de Julien | 2 | 1 accord + 1 retrait |
| Dates dans l'historique de Sarah | 4 | 2 accords + 2 retraits |
| Heure de chaque événement en UTC | 06h00 | 10h00 − 4 h |
| Valeurs de forme dans les exports | 0 sur 8 | 2 exports × 4 données, toutes effacées ou jamais saisies |
| Anciennes valeurs trouvées | 0 sur 3 | 17,3, 12,8 et 64,6 ont été effacées |

## Ce que ce cas ne vérifie pas

- l'effacement en base et les valeurs par défaut, couverts par `CASE-AUTH-29` ;
- ce que le retrait conserve en base, couvert par `CASE-AUTH-30` ;
- l'enregistrement de plusieurs accords, couvert par `CASE-AUTH-32` ;
- l'export d'un compte qui n'a jamais donné son consentement et les autres informations de l'export, couverts par `CASE-AUTH-41` ;
- la durée de conservation des dates (`ZO-26`, à fixer par le client).

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_44_export_apres_retrait_du_consentement`
**Fichier :** server/tests/tests-integration/auth/case-auth-44.test.ts

## Revue du test automatisé

- [ ] Le test utilise les fonctions de l'application pour les accords, les saisies et les retraits.
- [ ] Le test fait avancer l'horloge injectée à chaque date et ouvre une session valide avant chaque action.
- [ ] Le test vérifie que les trois valeurs sont enregistrées avant leur effacement.
- [ ] Le test vérifie l'état du consentement, ainsi que le type, l'ordre et l'instant exact de chaque événement exporté.
- [ ] Le test vérifie que les quatre données de forme n'ont aucune valeur dans les deux exports.
- [ ] Le test cherche aussi 17,3, 12,8 et 64,6 dans tout le contenu des exports, sans tenir compte de leur emplacement.
- [ ] Le test échoue si une date est volontairement supprimée ou remplacée après un nouvel accord.
- [ ] Le test échoue si une donnée effacée est volontairement gardée dans l'export.
- [ ] Le test échoue si l'état « retiré » est volontairement remplacé par « non accordé ».
- [ ] Le nom du test contient `CASE_AUTH_44`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
