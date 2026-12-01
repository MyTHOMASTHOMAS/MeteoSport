# CASE-TRAIL-49 — Page d'un sentier sans alerte en cours

**Spécification :** `SPEC-TRAIL-08`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Si aucune alerte en cours n'est rattachée à un sentier, sa page reste accessible
mais ne contient aucune alerte (`REQ-026`). Si cette règle casse, l'utilisateur peut
voir une alerte qui ne concerne pas ce sentier, ou ne plus pouvoir consulter sa
page.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 10h00, heure de La Réunion
Et ces sentiers du référentiel :
  | sentier | alertes enregistrées                                          |
  | S1      | aucune alerte depuis sa création                              |
  | S2      | « travaux », terminée le 14/01/2027 à 18h00                   |
  | S3      | « arbre tombé », sans limite, retirée le 15/01/2027 à 09h00   |
  | S4      | « éboulement signalé », en cours jusqu'au 16/01/2027 à 18h00  |
Et « pont fragile », une alerte en cours sur un spot de pêche
Et un utilisateur connecté

Quand il consulte la page de chaque sentier
Alors les quatre pages sont accessibles et concernent le bon sentier
Et les pages de « S1 », « S2 » et « S3 » ne contiennent aucune alerte
Et la page de « S4 » contient seulement « éboulement signalé »
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 10h00 (La Réunion, UTC+4) |
| `S1` à `S4` | quatre sentiers du référentiel, tous ouverts |
| Spot de pêche | sans lien avec les quatre sentiers |
| Alerte du spot | sans limite |
| Utilisateur | `julien@exemple.re`, rôle utilisateur seulement |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Pages accessibles | 4 sur 4 | l'absence d'alerte n'empêche pas d'ouvrir la page |
| Alertes sur `S1`, `S2`, `S3` et `S4` | 0, 0, 0 et 1 | aucune, terminée, retirée, en cours |
| Alertes du spot sur les pages des sentiers | 0 sur 4 | l'alerte n'est rattachée à aucun sentier |

## Ce que ce cas ne vérifie pas

- toutes les alertes en cours d'un sentier, couvertes par `CASE-TRAIL-46` ;
- le moment exact où une alerte disparaît, couvert par `CASE-TRAIL-47` ;
- la page d'un sentier absent du référentiel, que `SPEC-TRAIL-08` ne définit pas ;
- les alertes d'un spot de pêche, qui relèvent du domaine `PECHE` ;
- l'absence d'alerte à l'écran, couverte par `CASE-TRAIL-74` ;
- l'accès sans compte, couvert par `CASE-AUTH-11`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_49_page_d_un_sentier_sans_alerte`
**Fichier :** server/tests/tests-integration/trail/case-trail-49.test.ts

## Revue du test automatisé

- [ ] Le test utilise l'horloge injectée et enregistre toutes les alertes en base.
- [ ] L'alerte de `S3` est retirée avec l'action de l'administrateur.
- [ ] Le test vérifie l'identifiant du sentier sur chaque page, et pas seulement que la réponse est acceptée.
- [ ] Pour `S1`, `S2` et `S3`, le test vérifie que la liste des alertes est vide.
- [ ] Le test vérifie que les alertes terminée et retirée existent toujours en base, mais pas sur les pages.
- [ ] La page de `S4` prouve que les alertes ne sont pas toujours absentes.
- [ ] Le test échoue si une alerte terminée, retirée ou rattachée au spot est volontairement renvoyée.
- [ ] Le test échoue si une page sans alerte est volontairement refusée.
- [ ] Le test échoue si une alerte fictive est volontairement ajoutée quand la liste est vide.
- [ ] Le nom du test contient `CASE_TRAIL_49`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
