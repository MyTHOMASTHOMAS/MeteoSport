# CASE-AUTH-81 — Aucune injection SQL par la connexion ni l'inscription

**Spécification :** `SPEC-AUTH-01` (inscription) et `SPEC-AUTH-02` (connexion) pour les routes ; la règle vient de l'`ADR-002` (SQL direct paramétré)
**Critère d'acceptation :** aucun ; cas ajouté sans modifier la spec, comme les cas `63` à `80`
**Type :** sécurité
**Niveau de risque :** élevé

## Ce que ce cas protège

Les textes saisis dans la connexion et l'inscription sont toujours traités comme des
valeurs, jamais comme des instructions SQL. Si cette règle casse (une requête construite
en collant le texte de l'utilisateur), une personne extérieure peut lire ou modifier des
comptes, ou supprimer une table, en tapant par exemple `' OR '1'='1`.

## Cas

```gherkin
Étant donné deux comptes "julien@exemple.re" (mot de passe "Sentier-2026") et "sarah@exemple.re" (mot de passe "Lagon-2027"), 0 échec chacun
Quand un mot de passe erroné ordinaire "Mauvais-2026" est essayé sur "julien@exemple.re"
Et trois mots de passe piégés sont essayés sur "julien@exemple.re" :
  | mot de passe piégé                                        |
  | ' OR '1'='1                                               |
  | '; DROP TABLE compte; --                                  |
  | x' UNION SELECT mot_de_passe_empreinte FROM compte --     |
Et trois adresses piégées, qui ne correspondent à aucun compte, sont essayées :
  | adresse piégée          |
  | x'--@exemple.re         |
  | admin'--@exemple.re     |
  | a'+or+'1'+1@exemple.re  |
Alors chaque essai piégé reçoit exactement la même réponse que l'essai ordinaire du même genre
Et aucun appareil n'est connecté
Et aucune réponse n'est une erreur du serveur
Et la table compte existe encore avec ses 2 comptes, et aucune empreinte de mot de passe n'a changé
Et le compteur d'échecs de "julien@exemple.re" vaut 4 et celui de "sarah@exemple.re" vaut 0
Et "julien@exemple.re" se connecte avec son vrai mot de passe
Quand un compte "o'brien@exemple.re" est inscrit puis connecté
Alors l'inscription et la connexion réussissent, et la base contient 3 comptes dont celui-ci
```

## Données

| Élément | Valeur |
|---|---:|
| Comptes de départ | `julien@exemple.re` (`Sentier-2026`), `sarah@exemple.re` (`Lagon-2027`) |
| Mot de passe erroné de référence | `Mauvais-2026` |
| Adresse inconnue de référence | `inconnu@exemple.re` |
| Mots de passe piégés | 3 (voir le cas) |
| Adresses piégées | 3 (voir le cas), toutes valides comme adresses électroniques |
| Compte avec apostrophe | `o'brien@exemple.re`, mot de passe `Cascade-2027` |
| Seuil de blocage | 5 échecs (non atteint : 4) |
| Horloge injectée | 15/01/2027 à 10h00 (La Réunion), fixe |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Essais piégés | 6 | 3 mots de passe + 3 adresses |
| Échecs de `julien@exemple.re` | 4 | 1 essai ordinaire + 3 mots de passe piégés ; les adresses piégées ne comptent pour aucun compte |
| Échecs de `sarah@exemple.re` | 0 | aucun essai ne la vise |
| Réponses en erreur du serveur | 0 | une requête cassée par une apostrophe répondrait 500 |
| Empreintes de mot de passe modifiées | 0 | 2 comptes comparés avant et après |
| Comptes à la fin | 3 | 2 de départ + `o'brien@exemple.re` |
| Appareils connectés par un essai piégé | 0 sur 6 | tous refusés |

## Ce que ce cas ne vérifie pas

- la demande de réinitialisation du mot de passe et les routes d'administration : à couvrir par un cas séparé si l'équipe le souhaite ;
- les entrées JSON de type opérateur (`{ "$ne": "" }`), couvertes par `CASE-AUTH-48` ;
- l'injection côté navigateur (XSS) : les sorties sont échappées par React, hors périmètre de ce cas ;
- le contenu des requêtes SQL elles-mêmes : le cas observe le comportement de l'API et l'état de la base, pas le texte du code.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_81_aucune_injection_sql_par_connexion_et_inscription`
**Fichier :** server/tests/tests-integration/auth/case-auth-81.test.ts

## Revue du test automatisé

- [ ] Chaque essai piégé est comparé à une réponse de référence ordinaire (même code, même contenu).
- [ ] Les adresses piégées passent la validation : leur code est celui de la référence, pas un 400 de validation.
- [ ] Le test relit la base après les essais : table présente, nombre de comptes, empreintes, compteurs d'échecs exacts.
- [ ] Le test garde le nombre d'échecs de Julien sous le seuil de blocage, avec une marge d'au moins 1.
- [ ] Une adresse avec apostrophe s'inscrit et se connecte : preuve que le texte est traité comme une valeur.
- [x] Le test échoue si une requête du dépôt des comptes est volontairement réécrite par concaténation de texte (essai fait le 07/12 sur une copie jetable : erreur 500 au lieu du refus 403, voir `mutation.cjs` et `essai-mutation.sh`).
- [ ] Le nom du test contient `CASE_AUTH_81`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** ajouté le 07/12/2026, après `CASE-AUTH-80`. Le test d'injection d'Ivan sur la confirmation de réinitialisation (`securite-injection-sql-confirmation.test.ts`, branche `ivan/tests-securite-donnees-demo`) couvre une autre route : les deux se complètent.
