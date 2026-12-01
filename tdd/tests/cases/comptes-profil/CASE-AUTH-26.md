# CASE-AUTH-26 — Message neutre à chaque refus, jusqu'au blocage

**Spécification :** `SPEC-AUTH-04`
**Critère d'acceptation :** `AC-7`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Le message de refus reste le même du premier échec jusqu'au blocage, pour
un compte existant, inconnu ou supprimé. Si cette règle casse, répéter les essais
permet de savoir qu'un compte existe ou vient d'être bloqué. Pour un identifiant
inconnu, le serveur calcule aussi un hachage factice afin que sa réponse ne soit pas
nettement plus rapide (`ADR-004`).

## Cas

```gherkin
Étant donné un seuil de 5 échecs, un blocage de 15 minutes et l'horloge injectée fixe
Et le compte non bloqué "julien@exemple.re" avec le mot de passe "Sentier-2026"
Et le compte "sarah@exemple.re", supprimé avec la fonction de l'application
Et aucun compte "inconnu@exemple.re"
Quand 5 connexions de Julien échouent avec "Mauvais-2026"
Et que Julien essaie "Sentier-2026", puis "Mauvais-2026", pendant le blocage
Et que 7 connexions sont tentées avec "inconnu@exemple.re"
Et qu'une connexion est tentée avec les anciens identifiants de Sarah
Alors les 15 connexions sont refusées avec le même message neutre
Et rien d'autre dans les réponses ne permet de les distinguer
Et un hachage est calculé à chaque essai avec "inconnu@exemple.re"
Quand une personne s'inscrit ensuite avec "inconnu@exemple.re" et "Lagon-2027"
Alors une connexion avec ces identifiants est acceptée sur un autre appareil
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, mot de passe `Sentier-2026` |
| Ancien compte de Sarah | `sarah@exemple.re`, mot de passe `Mafate-2025` |
| Identifiant inconnu | `inconnu@exemple.re` |
| Mot de passe erroné | `Mauvais-2026` |
| Mot de passe de l'inscription finale | `Lagon-2027`, inscription valide et complète |
| Seuil de blocage, lu dans les paramètres | 5 échecs consécutifs |
| Durée du blocage, lue dans les paramètres | 15 minutes |
| Horloge injectée | 15/01/2027 à 10h00 (La Réunion), fixe |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Connexions de Julien refusées | 7 | 5 échecs + 2 essais pendant le blocage |
| Total des connexions refusées | 15 | 7 pour Julien + 7 pour l'inconnu + 1 pour Sarah |
| Réponses différentes | 1 | 15 refus, une seule réponse commune |
| Essais de l'inconnu avec un hachage calculé | 7 sur 7 | au moins un hachage par essai |
| Compte `inconnu@exemple.re` avant l'inscription | 0 | les essais n'ont créé aucun compte |
| Connexion après l'inscription | acceptée | 7 ≥ 5, mais aucun compteur n'est tenu pour un identifiant inconnu |

## Ce que ce cas ne vérifie pas

- la comparaison entre un compte non bloqué, un compte bloqué et un identifiant inconnu, chacun essayé une fois, couverte par `CASE-AUTH-10` ;
- le blocage et sa durée, couverts par `CASE-AUTH-21` ;
- le refus complet des anciens identifiants d'un compte supprimé, couvert par `CASE-AUTH-46` ;
- les messages des actions sensibles, couverts par `CASE-AUTH-60` et `CASE-AUTH-61` ;
- la durée des réponses, qui n'est pas mesurée ; pour un compte bloqué, le risque est accepté (décision `P-17` du [sommaire](./sommaire.md)) ;
- la formulation exacte du message et le code de réponse : la fiche demande seulement qu'ils soient identiques.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_26_message_neutre_a_chaque_refus`
**Fichier :** server/tests/tests-integration/auth/case-auth-26.test.ts

## Revue du test automatisé

- [ ] Le test lit le seuil dans les paramètres et en déduit le nombre d'essais.
- [ ] Les deux derniers essais de Julien ont lieu pendant le blocage, dont un avec le bon mot de passe.
- [ ] Le test supprime le compte de Sarah avec la fonction de l'application.
- [ ] Le test compare le code, tout le contenu et les en-têtes, sauf ceux qui varient à chaque réponse, comme la date.
- [ ] Le test vérifie que le message commun n'est pas vide.
- [ ] Le test observe le service de hachage à chaque essai de l'inconnu, sans mesurer de durée (`ADR-011`, point 20).
- [ ] Après l'inscription, le test se connecte avec un autre client, sans session.
- [ ] Le test échoue si une réponse propre au blocage, à l'inconnu ou au compte supprimé est volontairement ajoutée.
- [ ] Le test échoue si le hachage factice est volontairement supprimé.
- [ ] Le test échoue si un compteur est volontairement tenu pour les identifiants inconnus.
- [ ] Le nom du test contient `CASE_AUTH_26`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
