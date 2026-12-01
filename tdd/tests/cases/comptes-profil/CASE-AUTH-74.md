# CASE-AUTH-74 — Retour à la connexion sans session valide

**Spécification :** `SPEC-AUTH-02`
**Critère d'acceptation :** `AC-6` (interface) ; scénario « Déconnexion » et cas limites 2 et 3 (et `SPEC-AUTH-01`, cas limite 6)
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Sans session valide, l'interface affiche l'écran de connexion (`R-16`).
Après une expiration, elle ne doit pas montrer les données du compte précédent à la
personne suivante. Si cette règle casse, des données personnelles peuvent rester
visibles sur un appareil partagé. Cette fiche couvre la partie interface de `AC-6` ;
`CASE-AUTH-14` couvre la partie serveur.

## Cas

```gherkin
# Aucune session
Étant donné un visiteur qui n'a jamais ouvert de session
Quand il ouvre directement l'adresse du profil
Alors l'écran de connexion s'affiche, avec un lien vers l'inscription
Et aucune demande de profil n'est envoyée

# Après une déconnexion
Étant donné Julien, dont le profil est affiché
Quand il se déconnecte, puis ouvre l'adresse du profil
Alors l'écran de connexion s'affiche et son profil n'est plus visible

# Après une expiration
Étant donné Julien de nouveau connecté, avec une VMA de 17,3 km/h affichée
Quand il demande de nouveau son profil et que le serveur répond que la session n'est plus valide
Alors l'écran de connexion s'affiche et l'invite à se reconnecter
Et aucune donnée de Julien n'est visible
Quand Sarah se connecte ensuite et ouvre son profil, avec une réponse du serveur retardée
Alors aucune donnée de Julien n'est visible pendant l'attente
Et une fois la réponse reçue, sa VMA de 12,6 km/h s'affiche
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, VMA de 17,3 km/h |
| Compte de Sarah | `sarah@exemple.re`, VMA de 12,6 km/h |
| Adresse ouverte directement | page du profil |
| Réponses du serveur | simulées, dont une session qui n'est plus valide |
| Réponse du profil de Sarah | retardée pour vérifier ce qui s'affiche pendant l'attente |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Situations qui affichent l'écran de connexion | 3 sur 3 | aucune session + déconnexion + expiration |
| Demandes de profil sans session | 0 | le profil n'est demandé qu'après confirmation d'une session (`ADR-004`) |
| Données de Julien visibles après la déconnexion ou l'expiration | 0 | ses données sont retirées de l'écran |
| Données de Julien visibles après la connexion de Sarah | 0 | pendant l'attente et après la réponse |
| VMA de Sarah à la fin | 12,6 km/h | valeur de son compte |

## Ce que ce cas ne vérifie pas

- le refus des demandes par le serveur, couvert par `CASE-AUTH-11`, `CASE-AUTH-12` et `CASE-AUTH-14` ;
- l'effacement des stockages, des caches et des cookies du navigateur, couvert par `CASE-AUTH-52` et `CASE-ARCH-22` ;
- la perte d'accès après une suppression sur un autre appareil, couverte par `CASE-AUTH-48` ;
- le rechargement réel de la page, que l'environnement du test de composant ne fournit pas ;
- le retour à la page demandée après la connexion, volontairement sans critère dans la spec ;
- la formulation exacte du message.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_74_retour_connexion_sans_session_valide`
**Fichier :** web/tests/tests-composants/auth/case-auth-74.test.tsx

## Revue du test automatisé

- [ ] Le test utilise le routeur et le client HTTP de l'application, et simule seulement les réponses du serveur et le rechargement de la page.
- [ ] Le test vérifie les trois situations, ainsi que le lien vers l'inscription dans la première.
- [ ] Le test vérifie que les données de Julien sont affichées avant la déconnexion, puis avant l'expiration.
- [ ] Pour l'expiration, le serveur répond que la session n'est plus valide à une demande de profil, sans que le test appelle lui-même la déconnexion.
- [ ] Le test vérifie que l'application demande le rechargement vers la connexion ; il remonte alors l'application comme le ferait le navigateur.
- [ ] Après l'expiration, le test vérifie le message qui invite à se reconnecter.
- [ ] Le test retarde la réponse du profil de Sarah et cherche les données de Julien pendant l'attente, puis après la réponse.
- [ ] Le test échoue si la protection des pages internes est volontairement supprimée de l'interface.
- [ ] Le test échoue si une session qui n'est plus valide ne provoque volontairement pas le retour à la connexion.
- [ ] Le test échoue si le profil de Julien est volontairement gardé pour Sarah.
- [ ] Le nom du test contient `CASE_AUTH_74`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
