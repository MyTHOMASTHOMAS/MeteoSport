# CASE-AUTH-12 — Aucun accès aux fonctions internes après déconnexion

**Spécification :** `SPEC-AUTH-02`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

La déconnexion ferme la session côté serveur : effacer le cookie du
navigateur ne suffit pas. Si cette règle casse, une personne qui a gardé l'ancien
cookie peut encore utiliser le compte. La déconnexion ne concerne que l'appareil
utilisé (`REQ-015`, `R-16`).

## Cas

```gherkin
Étant donné l'utilisateur "julien@exemple.re" connecté sur les appareils A et B
Et une copie du cookie de session de l'appareil A
Et la consultation du profil acceptée sur les deux appareils
Quand il se déconnecte sur l'appareil A
Alors l'appareil A n'est plus connecté
Quand l'ancien cookie de A est présenté à chaque fonction réservée aux utilisateurs
Alors chaque appel est refusé parce que la session n'est plus valide
Et aucune réponse ne contient la VMA de 17,3 km/h
Et l'appareil B peut toujours consulter le profil
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re`, rôle utilisateur |
| Appareils | A et B, une session chacun |
| Donnée témoin | VMA de 17,3 km/h |
| Cookie réutilisé | copie du cookie de A, prise avant la déconnexion |
| Fonctions appelées | U, nombre de fonctions de niveau `utilisateur` lu dans le registre |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Sessions ouvertes | 1 sur 2 | 2 − 1 session fermée |
| Appels refusés avec l'ancien cookie de A | U | U − 0 : aucun appel n'est accepté |
| Réponses de ces appels contenant la VMA | 0 | chaque appel est refusé avant la lecture |
| Consultation du profil depuis B | acceptée | la session de B reste ouverte |

## Ce que ce cas ne vérifie pas

- le retour de l'interface vers la connexion : voir `P-14` dans le [sommaire](./sommaire.md) ;
- l'effacement des données du navigateur, couvert par `CASE-AUTH-52` ;
- les fonctions d'administration sans session, couvertes par `CASE-AUTH-11` ;
- l'expiration d'une session, couverte par `CASE-AUTH-14` ;
- la fermeture des sessions à la suppression du compte, couverte par `CASE-AUTH-48` ;
- la déconnexion de tous les appareils à la fois, qui n'est pas prévue.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_12_aucun_acces_interne_apres_deconnexion`
**Fichier :** server/tests/tests-integration/auth/case-auth-12.test.ts

## Revue du test automatisé

- [ ] Le test vérifie que A et B ont accès au profil avant la déconnexion.
- [ ] Le test copie le cookie de A avant la déconnexion et le présente de nouveau à chaque appel.
- [ ] Le test lit dans le registre la liste des fonctions de niveau `utilisateur`.
- [ ] Le test vérifie que chaque refus est dû à la session, et pas à une demande mal formée ou à une donnée introuvable.
- [ ] Le test vérifie que B reste connecté.
- [ ] Le test échoue si le code efface seulement le cookie, sans fermer la session côté serveur.
- [ ] Le test échoue si la déconnexion ferme volontairement toutes les sessions du compte.
- [ ] Le nom du test contient `CASE_AUTH_12`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
