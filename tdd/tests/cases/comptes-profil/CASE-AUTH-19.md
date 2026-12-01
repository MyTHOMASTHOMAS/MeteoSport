# CASE-AUTH-19 — Une réinitialisation réussie lève le blocage

**Spécification :** `SPEC-AUTH-03`
**Critère d'acceptation :** `AC-5`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Une personne extérieure peut bloquer un compte en échouant plusieurs
fois. Une réinitialisation réussie permet au titulaire de retrouver l'accès sans
attendre, par décision de l'équipe. Si cette règle casse, le blocage peut être
renouvelé sans fin. La demande de lien seule ne doit pas lever le blocage : tout le
monde peut la faire.

## Cas

```gherkin
Étant donné un seuil de 5 échecs et un blocage de 15 minutes
Et une durée de validité du lien de 30 minutes
Et "julien@exemple.re" avec le mot de passe "Sentier-2026"
Et le compte bloqué par 5 échecs consécutifs le 15/01/2027 à 10h00
Quand un lien de réinitialisation est demandé à 10h02
Et une connexion est tentée avec "Sentier-2026" à 10h02
Alors la connexion est refusée, car le compte est encore bloqué
Quand l'utilisateur choisit "Lagon-2027" avec le lien à 10h03
Alors la réinitialisation est acceptée
Quand il se connecte avec "Lagon-2027" à 10h04
Alors la connexion est acceptée
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re`, mot de passe `Sentier-2026` |
| Seuil de blocage, lu dans les paramètres | 5 échecs |
| Durée du blocage, lue dans les paramètres | 15 minutes |
| Durée de validité du lien, lue dans les paramètres | 30 minutes (valeur proposée, à valider à la recette) |
| Mot de passe des échecs | `Mauvais-2026` |
| Nouveau mot de passe | `Lagon-2027` (10 caractères) |
| Début du blocage | 15/01/2027 à 10h00 (La Réunion) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Fin du blocage sans réinitialisation | 10h15 | 10h00 + 15 minutes |
| Connexion à 10h02, après la demande | refusée | 10h02 < 10h15 : la demande seule ne lève pas le blocage |
| Âge du lien à son utilisation | 1 minute | 10h03 − 10h02 = 1 < 30 : lien valable |
| Connexion à 10h04, après la réinitialisation | acceptée | le blocage est levé |
| Avance sur la fin normale du blocage | 11 minutes | 10h15 − 10h04 |

## Ce que ce cas ne vérifie pas

- la remise à zéro du compteur d'échecs et la fin normale du blocage, couvertes par `CASE-AUTH-21` ;
- la remise à zéro du compteur avant un blocage, couverte par `CASE-AUTH-22` ;
- les sessions ouvertes pendant le blocage, couvertes par `CASE-AUTH-53` ;
- les actions sensibles pendant le blocage, couvertes par `CASE-AUTH-60` et `CASE-AUTH-61` ;
- le refus de l'ancien mot de passe après la réinitialisation, couvert par `CASE-AUTH-15`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_19_reinitialisation_reussie_leve_blocage`
**Fichier :** server/tests/tests-integration/auth/case-auth-19.test.ts

## Revue du test automatisé

- [ ] Le test bloque le compte avec de vrais échecs, en lisant le seuil dans les paramètres.
- [ ] Le test utilise le bon mot de passe à 10h02 et vérifie que la connexion est refusée.
- [ ] Le test demande le lien avant l'essai de 10h02.
- [ ] Le test récupère le lien dans le courriel envoyé.
- [ ] Le test calcule les heures à partir des paramètres et vérifie que 10h04 est avant la fin normale du blocage.
- [ ] Le test échoue si la levée du blocage est volontairement supprimée de la réinitialisation.
- [ ] Le test échoue si la demande de lien lève volontairement le blocage.
- [ ] Le nom du test contient `CASE_AUTH_19`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
