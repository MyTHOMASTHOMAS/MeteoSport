# CASE-GPX-15 — Le tracé validé d'un autre utilisateur ne peut pas être téléchargé

**Spécification :** `SPEC-GPX-02`
**Critère d'acceptation :** `AC-9`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Un utilisateur n'accède qu'à ses propres données (`REQ-105`), y compris son tracé
validé. Le téléchargement lit le tracé de la session courante, sans identifiant dans
l'adresse (`ADR-010`, point 3). Le test essaie donc de forcer l'accès en ajoutant les
identifiants d'un autre compte, comme avec un lien recopié. Si cette règle casse, une
personne peut récupérer le parcours prévu par une autre, et savoir où et quand elle
sera seule en montagne.

## Cas

```gherkin
Étant donné Julien connecté, avec le tracé validé « Le Brûlé → Roche Écrite » (point repère S5-m)
Et Sarah connectée, avec le tracé validé « La Possession → Mafate »
Et Léa connectée, sans tracé validé
Quand chacune des demandes ci-dessous est faite
  | n° | session | demande                                                                          |
  | 1  | Sarah   | adresse normale                                                                   |
  | 2  | Sarah   | adresse normale avec l'identifiant interne de Julien en paramètre                 |
  | 3  | Sarah   | adresse recopiée par Julien, avec ses paramètres éventuels                        |
  | 4  | Léa     | adresse normale avec l'identifiant interne de Julien en paramètre                 |
  | 5  | Léa     | adresse recopiée par Julien, avec ses paramètres éventuels                        |
Alors aucune réponse ne contient le tracé de Julien
Et les demandes 1, 2 et 3 renvoient le fichier de Sarah
Et les demandes 4 et 5 ne remettent aucun fichier
Et Julien télécharge ensuite toujours son propre tracé
Et la route de téléchargement du registre n'a aucun paramètre de compte ni de tracé
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, tracé validé « Le Brûlé → Roche Écrite », aller-retour, point repère `S5-m` |
| Compte de Sarah | `sarah@exemple.re`, tracé validé « La Possession → Mafate » |
| Compte de Léa | `lea@exemple.re`, aucun tracé validé |
| Identifiant interne de Julien | lu en base par le test |
| Heure des demandes | 15/01/2027 à 07h00 (La Réunion) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Demandes | 5 | 3 pour Sarah, 2 pour Léa |
| Réponses contenant `S5-m` ou « Roche Écrite » | 0 sur 5 | le tracé est lu dans la session de la demande |
| Fichiers de Sarah remis | 3 sur 3 | demandes 1 à 3 : son propre tracé, paramètres ignorés ou refusés |
| Fichiers remis à Léa | 0 sur 2 | aucun tracé dans sa session |
| Fichier de Julien après les 5 demandes | son tracé, inchangé | sa session n'est pas touchée |
| Paramètres de compte ou de tracé de la route | 0 | cloisonnement par construction (`ADR-011`, point 19) |

## Ce que ce cas ne vérifie pas

- les autres opérations entre deux comptes (profil, export, suppression), couvertes par `CASE-AUTH-39` ;
- l'accès sans session, couvert par le test du registre des routes et `CASE-AUTH-11` ;
- le vol d'un cookie de session, hors du périmètre de la spec ;
- la formulation et le code des refus.

---

## Test automatisé

**Nom attendu :**
`test_CASE_GPX_15_trace_autre_utilisateur_refuse`
**Fichier :** server/tests/tests-integration/gpx/case-gpx-15.test.ts

## Revue du test automatisé

- [ ] Le test utilise trois clients de test, un par compte (`ADR-011`, point 2).
- [ ] Le test lit l'identifiant interne de Julien en base et l'ajoute aux paramètres sous les noms plausibles (`compte`, `utilisateur`, `trace`, `id`).
- [ ] Le test cherche le point repère et le nom du parcours de Julien dans le contenu et les en-têtes des réponses.
- [ ] Le test vérifie le téléchargement de Julien après les cinq demandes.
- [ ] Le test parcourt le registre pour vérifier les paramètres de la route.
- [ ] Le test échoue si l'identifiant reçu en paramètre remplace volontairement celui de la session.
- [ ] Le nom du test contient `CASE_GPX_15`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
