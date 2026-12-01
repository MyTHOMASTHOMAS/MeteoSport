# CASE-AUTH-16 — Même réponse pour une adresse connue ou inconnue

**Spécification :** `SPEC-AUTH-03`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

La demande de réinitialisation ne doit pas révéler si une adresse
correspond à un compte. Si cette règle casse, une personne extérieure peut le
savoir en comparant les réponses, ou leur délai si le serveur attend l'envoi du
courriel. Cette règle est une mesure de sécurité de l'équipe en appui de
`REQ-114`.

## Cas

```gherkin
Étant donné les comptes "julien@exemple.re" et "sarah@exemple.re"
Et aucun compte "inconnu@exemple.re"
Et un service de courriel dont tous les envois restent en attente
Quand une réinitialisation est demandée pour chacune des trois adresses
Alors les trois réponses sont reçues pendant que les envois sont en attente
Et rien dans les réponses ne permet de les distinguer
Quand l'envoi à Julien réussit et que l'envoi à Sarah échoue
Alors le seul courriel envoyé est adressé à "julien@exemple.re"
Et aucun envoi n'a été tenté vers "inconnu@exemple.re"
Et une nouvelle demande pour "inconnu@exemple.re" reçoit la même réponse
```

## Données

| Élément | Valeur |
|---|---:|
| Adresse connue, envoi réussi | `julien@exemple.re` |
| Adresse connue, envoi en échec | `sarah@exemple.re` |
| Adresse inconnue | `inconnu@exemple.re` |
| Service de courriel | en mémoire, envois bloqués puis terminés par le test |
| Demandes | 3 pendant l'attente, puis 1 après l'échec d'envoi |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Réponses reçues avant la fin des envois | 3 sur 3 | aucune réponse n'attend un envoi |
| Réponses différentes | 1 | 4 demandes, une seule réponse commune |
| Envois tentés | 2 | 1 pour Julien + 1 pour Sarah |
| Courriels envoyés | 1 | 2 tentatives − 1 échec |
| Envois tentés vers l'adresse inconnue | 0 | 2 demandes × 0 envoi |
| Réponse après l'échec d'envoi | reçue | l'échec n'arrête pas l'application |

## Ce que ce cas ne vérifie pas

- l'utilisation du lien envoyé, couverte par `CASE-AUTH-15` ;
- le message neutre à la connexion, couvert par `CASE-AUTH-10` et `CASE-AUTH-26` ;
- l'absence du lien et du mot de passe dans les journaux, couverte par `CASE-AUTH-25` ;
- la durée exacte des réponses, qui n'est pas mesurée : le test vérifie qu'elles n'attendent pas l'envoi ;
- la formulation exacte du message et le code de réponse : la fiche demande seulement qu'ils soient identiques ;
- un nouvel essai automatique après un échec d'envoi, que la spec ne demande pas.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_16_meme_reponse_adresse_connue_ou_inconnue`
**Fichier :** server/tests/tests-integration/auth/case-auth-16.test.ts

## Revue du test automatisé

- [ ] Le test bloque les envois et ne les termine qu'après avoir reçu les trois premières réponses.
- [ ] Le test compare le code, tout le contenu et les en-têtes, sauf ceux qui varient à chaque réponse, comme la date.
- [ ] Le test vérifie que le message commun n'est pas vide.
- [ ] Le test attend la fin des envois avec le mécanisme prévu par `ADR-004`, sans pause fixe, avant de les compter.
- [ ] Le test vérifie qu'une nouvelle demande reçoit la même réponse après l'échec d'envoi.
- [ ] Le test échoue si une réponse propre aux adresses inconnues est volontairement ajoutée au code.
- [ ] Le test échoue si le serveur attend volontairement l'envoi avant de répondre.
- [ ] Le nom du test contient `CASE_AUTH_16`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
