# CASE-AUTH-61 — Changement de mot de passe refusé pendant un blocage

**Spécification :** `SPEC-AUTH-11`
**Critère d'acceptation :** `AC-6`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Pendant un blocage, une session déjà ouverte ne permet pas de changer le mot
de passe, même avec le mot de passe actuel correct, par décision de l'équipe. Si
cette règle casse, une session restée ouverte permet de contourner le blocage et de
prendre le contrôle du compte. Le message ne doit pas révéler le blocage.

## Cas

```gherkin
Étant donné un seuil de 5 échecs et un blocage de 15 minutes
Et une durée de validité du lien de 30 minutes
Et Julien, Sarah et Nadia connectés chacun sur leur appareil, sans échec
Et les comptes de Julien et de Nadia bloqués le 15/01/2027 à 10h00
Et le compte de Sarah non bloqué

# Pendant le blocage
Quand Julien essaie de changer son mot de passe à 10h01 avec son bon mot de passe actuel
Et qu'il essaie de nouveau avec "Mauvais-2026"
Et que Sarah essaie de changer son mot de passe avec "Mauvais-2026"
Alors les trois demandes sont refusées avec le même message neutre d'action sensible
Et rien d'autre dans les réponses ne permet de les distinguer
Et ce message est différent de celui d'une connexion refusée
Et les mots de passe de Julien et de Sarah sont inchangés
Et les sessions de Julien et de Sarah sont toujours ouvertes

# Fin normale du blocage
Quand Julien essaie de changer son mot de passe à 10h15 avec son bon mot de passe actuel
Alors le changement est accepté et "Lagon-2027" permet de se connecter

# Levée par réinitialisation, avec un nouveau départ à 10h00
Quand Nadia choisit "Cilaos-2029" par réinitialisation à 10h03
Et qu'elle essaie de changer son mot de passe à 10h04 avec "Cilaos-2029" comme mot de passe actuel
Alors le changement est accepté et "Lagon-2027" permet de se connecter
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, mot de passe `Sentier-2026` |
| Compte de Sarah | `sarah@exemple.re`, mot de passe `Mafate-2025` |
| Compte de Nadia | `nadia@exemple.re`, mot de passe `Volcan-2028` |
| Mot de passe erroné | `Mauvais-2026` |
| Seuil de blocage, lu dans les paramètres | 5 échecs consécutifs |
| Durée du blocage, lue dans les paramètres | 15 minutes |
| Durée de validité du lien, lue dans les paramètres | 30 minutes (valeur proposée, à valider à la recette) |
| Horloge injectée au départ | 15/01/2027 à 10h00 (La Réunion) |
| Échecs qui bloquent Julien et Nadia | 5 connexions pour chacun, sur un autre appareil |
| Mot de passe choisi par Nadia à la réinitialisation | `Cilaos-2029` (11 caractères) |
| Nouveau mot de passe demandé dans chaque essai | `Lagon-2027` (10 caractères) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Fin normale du blocage | 10h15 | 10h00 + 15 minutes |
| Bon mot de passe de Julien à 10h01 | refusé | 10h01 < 10h15 : compte encore bloqué |
| Réponses différentes pour les trois refus | 1 | 3 refus, une seule réponse commune |
| Messages de connexion et d'action sensible | 2 messages différents | 1 par situation |
| Essai de Julien à 10h15 | accepté, mot de passe changé | compte débloqué dès 10h15 (`ADR-004`) |
| Essai de Nadia à 10h04 | accepté, mot de passe changé | blocage levé par sa réinitialisation, 11 minutes avant 10h15 |

## Ce que ce cas ne vérifie pas

- le changement avec un mot de passe actuel incorrect hors blocage, couvert par `CASE-AUTH-56` ;
- le compteur partagé, couvert par `CASE-AUTH-59` ;
- la suppression du compte pendant un blocage, couverte par `CASE-AUTH-60` ;
- les sessions conservées pour l'utilisation courante pendant le blocage, couvertes par `CASE-AUTH-53` ;
- la durée des réponses pendant le blocage : le risque est accepté (décision `P-17` du [sommaire](./sommaire.md)) ;
- la formulation exacte des messages et les codes de réponse : la fiche demande seulement que les trois refus soient identiques.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_61_changement_refuse_pendant_blocage`
**Fichier :** server/tests/tests-integration/auth/case-auth-61.test.ts

## Revue du test automatisé

- [ ] Le test ouvre les sessions de Julien, Sarah et Nadia avant les échecs et les garde jusqu'à la fin de leur scénario.
- [ ] Le test bloque Julien et Nadia avec de vraies connexions, en lisant le seuil et la durée dans les paramètres.
- [ ] Le premier essai de Julien utilise son bon mot de passe ; le compte de Sarah n'est pas bloqué.
- [ ] Le test compare le code, tout le contenu et les en-têtes des trois refus, sauf ceux qui varient à chaque réponse, comme la date.
- [ ] Le test vérifie que le message n'est pas vide et qu'il est différent du message d'une connexion refusée.
- [ ] Après chaque refus, le test vérifie en base que le haché du mot de passe n'a pas changé. Après chaque changement accepté, il vérifie par une connexion que `Lagon-2027` fonctionne.
- [ ] Le test avance l'horloge injectée, sans attente réelle, et rétablit la situation de départ avant le scénario de Nadia.
- [ ] Nadia utilise le lien reçu par courriel, puis son nouveau mot de passe.
- [ ] Le test échoue si le contrôle du blocage est volontairement supprimé du changement de mot de passe.
- [ ] Le test échoue si un message propre au blocage est volontairement ajouté.
- [ ] Le test échoue si l'action reste volontairement refusée après la fin du blocage ou après la réinitialisation.
- [ ] Le nom du test contient `CASE_AUTH_61`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
