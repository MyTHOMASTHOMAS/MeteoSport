# CASE-AUTH-14 — Session expirée : accès refusé, données des comptes séparées

**Spécification :** `SPEC-AUTH-02`
**Critère d'acceptation :** `AC-6`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Une session inactive trop longtemps ne donne plus accès à l'application.
Si cette règle casse, un appareil oublié reste connecté, ou la personne suivante
peut voir les données du compte précédent. Cette fiche couvre la partie serveur de
`AC-6` ; le retour de l'interface vers la connexion relève de `P-14`.

## Cas

```gherkin
Étant donné une durée d'inactivité fixée à 7 jours par les paramètres du test
Et "julien@exemple.re" avec une VMA de 17,3 km/h
Et "sarah@exemple.re" avec une VMA de 12,6 km/h
Et Julien connecté sur les appareils A et B le 15/01/2027 à 10h00
Et aucune activité sur ces deux appareils depuis cette heure
Quand A demande le profil le 22/01/2027 à 09h59
Alors la demande est acceptée et renvoie une VMA de 17,3 km/h
Quand B demande le profil le 22/01/2027 à 10h01
Alors la demande est refusée parce que la session n'est plus valide
Et la réponse ne contient aucune donnée de Julien ni de Sarah
Et B n'est plus connecté
Quand Sarah se connecte ensuite sur B et demande son profil
Alors elle obtient une VMA de 12,6 km/h et aucune donnée de Julien
```

## Données

| Élément | Valeur |
|---|---:|
| Durée d'inactivité, lue dans les paramètres | 7 jours (valeur proposée, à valider à la recette) |
| Dernière activité de A et de B | 15/01/2027 à 10h00 (La Réunion) |
| Première demande de A | 22/01/2027 à 09h59 (La Réunion) |
| Première demande de B | 22/01/2027 à 10h01 (La Réunion) |
| Compte de Julien | `julien@exemple.re`, VMA de 17,3 km/h |
| Compte de Sarah | `sarah@exemple.re`, VMA de 12,6 km/h |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Durée d'inactivité en minutes | 10 080 | 7 × 24 × 60 |
| Inactivité de A | 10 079 minutes : demande acceptée | 10 080 − 1 |
| Inactivité de B | 10 081 minutes : demande refusée | 10 080 + 1 |
| Données de Julien ou de Sarah dans le refus | 0 | la demande est refusée avant la lecture |
| VMA obtenue par Sarah sur B | 12,6 km/h | valeur de son compte |
| Données de Julien obtenues par Sarah | 0 | la nouvelle session est liée au compte de Sarah |

## Ce que ce cas ne vérifie pas

- le retour de l'interface vers la connexion et l'effacement des données affichées, compris dans `AC-6` mais visibles seulement dans le navigateur : voir `P-14` dans le [sommaire](./sommaire.md) ;
- l'accès sans aucune session et après une déconnexion, couverts par `CASE-AUTH-11` et `CASE-AUTH-12` ;
- les tentatives d'accès croisé entre deux comptes connectés, couvertes par `CASE-AUTH-39` ;
- l'instant exact de 10 080 minutes, que la spec ne définit pas ;
- la durée d'inactivité retenue pour l'application, à valider à la recette.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_14_session_expiree_refusee_sans_donnee_autre_compte`
**Fichier :** server/tests/tests-integration/auth/case-auth-14.test.ts

## Revue du test automatisé

- [ ] Le test utilise deux sessions différentes de Julien, sans activité avant leur première vérification.
- [ ] Le test fixe la durée dans les paramètres et calcule les deux instants à partir de cette valeur.
- [ ] Le test fait expirer la session comme le prévoit `ADR-011`, point 6 : colonne `expire` et heure de Node.js contrôlées, sans attente réelle.
- [ ] Le test ne supprime pas la session pour simuler son expiration.
- [ ] Le test connecte Sarah avec le même client que B, en gardant son ancien cookie jusqu'à la connexion.
- [ ] Le test vérifie que la réponse à Sarah contient sa VMA et aucune donnée de Julien.
- [ ] Le test échoue si le contrôle de l'expiration est volontairement supprimé.
- [ ] Le test échoue si la connexion de Sarah garde volontairement le compte de l'ancienne session.
- [ ] Le nom du test contient `CASE_AUTH_14`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
