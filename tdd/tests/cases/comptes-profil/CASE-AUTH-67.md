# CASE-AUTH-67 — Nouvelle inscription avec l'identifiant d'un compte supprimé

**Spécification :** `SPEC-AUTH-10`
**Critère d'acceptation :** aucun AC dédié ; cas limite 3
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Après une suppression, le même identifiant peut servir à créer un nouveau
compte, sans aucune donnée de l'ancien. Si cette règle casse, l'utilisateur ne peut
plus s'inscrire ou retrouve des données effacées. L'ancien mot de passe, une
ancienne session ou un ancien lien ne doivent pas donner accès au nouveau compte.

## Cas

```gherkin
Étant donné un seuil de 5 échecs, un blocage de 15 minutes et un lien valable 30 minutes
Et l'ancien compte de Julien, créé le 15/01/2027 avec son consentement
Et Julien connecté à ce compte sur les appareils A et B le 20/01/2027 à 9h55
Et 4 connexions échouées pour ce compte à 9h57
Et un lien de réinitialisation demandé à 9h58 et non utilisé
Quand Julien supprime son ancien compte depuis A à 10h00
Et qu'il s'inscrit de nouveau à 10h10 avec le même identifiant et "Lagon-2027"
Et qu'il refuse le consentement et choisit le classement 1. trail, 2. pêche
Alors la nouvelle inscription est acceptée
Et la date d'inscription et celle d'acceptation des CGU sont le 20/01/2027
Et le nouveau compte n'a ni donnée de forme ni date de consentement
Et son classement est 1. trail, 2. pêche
Quand B demande le profil avec son ancienne session à 10h11
Alors la demande est refusée et ne renvoie aucune donnée
Quand l'ancien lien est utilisé à 10h11 pour choisir "Volcan-2028"
Alors la réinitialisation est refusée
Quand une connexion est tentée avec l'ancien mot de passe "Sentier-2026" à 10h11
Alors elle est refusée
Quand une connexion est ensuite tentée avec "Lagon-2027" à 10h11
Alors elle est acceptée
```

## Données

| Élément | Valeur |
|---|---:|
| Identifiant des deux comptes | `julien@exemple.re` |
| Ancien compte | `Sentier-2026`, 43 ans, 71,9 kg, 178,4 cm, 17,3 km/h, 1. pêche, 2. trail |
| Création de l'ancien compte | 15/01/2027 à 10h00 (La Réunion), consentement accordé |
| Nouveau compte | `Lagon-2027`, consentement refusé, 1. trail, 2. pêche, attestation et CGU cochées |
| Suppression et nouvelle inscription | 20/01/2027 à 10h00, puis 10h10 (La Réunion) |
| Mot de passe erroné | `Mauvais-2026` |
| Seuil de blocage, lu dans les paramètres | 5 échecs consécutifs |
| Durée du blocage, lue dans les paramètres | 15 minutes |
| Durée de validité du lien, lue dans les paramètres | 30 minutes (valeur proposée, à valider à la recette) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Comptes avec cet identifiant à la fin | 1 | 1 − 1 supprimé + 1 créé |
| Données de forme et dates de consentement du nouveau compte | 0 | 0 donnée de forme + 0 date |
| Âge de l'ancien lien à 10h11 | 13 minutes : refusé | 10h11 − 9h58 = 13 < 30 : pas expiré, mais lié à l'ancien compte |
| Échecs du nouveau compte à 10h11 | 1 : pas de blocage | 0 + 1 échec avec l'ancien mot de passe |
| Échecs si l'ancien compteur avait été gardé | 5 : compte bloqué | 4 + 1 = 5, seuil atteint |
| Accès avec les anciens éléments | 0 sur 3 | ancienne session, ancien lien et ancien mot de passe refusés |
| Connexion avec `Lagon-2027` | acceptée | mot de passe du nouveau compte, qui n'est pas bloqué |

## Ce que ce cas ne vérifie pas

- l'effacement complet de l'ancien compte, couvert par `CASE-AUTH-45` ;
- l'identifiant d'un compte existant, refusé à l'inscription et couvert par `CASE-AUTH-04` ;
- les règles normales d'inscription, couvertes par `CASE-AUTH-01` à `CASE-AUTH-08` ;
- la fermeture des sessions des autres appareils dans un vrai navigateur, couverte par `CASE-AUTH-48` ;
- un identifiant avec d'autres majuscules, couvert par `CASE-AUTH-77`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_67_reinscription_sans_donnee_de_l_ancien_compte`
**Fichier :** server/tests/tests-integration/auth/case-auth-67.test.ts

## Revue du test automatisé

- [ ] Le test crée et supprime l'ancien compte avec les fonctions de l'application.
- [ ] Le test lit le lien dans le courriel et garde l'ancienne session de B avant la suppression.
- [ ] Le test avance l'horloge injectée et ouvre les sessions de A et B avant les quatre échecs.
- [ ] L'ancienne session et l'ancien lien n'ont pas expiré et n'ont pas été utilisés après la suppression.
- [ ] Le test vérifie les données du nouveau compte en base, y compris l'absence des valeurs 71,9, 178,4 et 17,3.
- [ ] Le test essaie l'ancienne session, l'ancien lien, puis l'ancien mot de passe avant le nouveau mot de passe.
- [ ] Le test échoue si l'identifiant d'un compte supprimé est volontairement refusé à l'inscription.
- [ ] Le test échoue si une donnée ou le compteur de l'ancien compte est volontairement repris.
- [ ] Le test échoue si une session ou un lien est volontairement rattaché à l'adresse électronique au lieu du compte, sans être effacé avec lui.
- [ ] Le nom du test contient `CASE_AUTH_67`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
