# CASE-AUTH-59 — Mots de passe actuels erronés comptés comme des échecs

**Spécification :** `SPEC-AUTH-11`
**Critère d'acceptation :** `AC-5`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Chaque mot de passe actuel erroné saisi lors d'un changement compte comme un
échec de connexion, par décision de l'équipe. Si cette règle casse, une personne qui
utilise une session restée ouverte peut essayer de nombreux mots de passe sans
bloquer le compte.

## Cas

```gherkin
Étant donné un seuil de 5 échecs et un blocage de 15 minutes
Et l'horloge injectée fixe
Et Julien et Sarah connectés chacun sur leur appareil, sans échec
Quand Julien essaie 3 fois de changer son mot de passe avec "Mauvais-2026"
Et que 2 connexions de Julien échouent sur un autre appareil
Alors une connexion de Julien avec son bon mot de passe est refusée
Et sa session déjà ouverte permet encore de consulter son profil
Quand Sarah essaie 3 fois de changer son mot de passe avec "Mauvais-2026"
Et qu'une connexion de Sarah échoue sur un autre appareil
Alors une connexion de Sarah avec son bon mot de passe est acceptée
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, mot de passe `Sentier-2026` |
| Compte de Sarah | `sarah@exemple.re`, mot de passe `Mafate-2025` |
| Mot de passe erroné | `Mauvais-2026` |
| Seuil de blocage, lu dans les paramètres | 5 échecs consécutifs |
| Durée du blocage, lue dans les paramètres | 15 minutes |
| Horloge injectée | 15/01/2027 à 10h00 (La Réunion), fixe |
| Échecs de Julien | 3 demandes de changement + 2 connexions |
| Échecs de Sarah | 3 demandes de changement + 1 connexion |
| Nouveau mot de passe demandé | `Lagon-2027` (10 caractères) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Échecs de Julien | 5 : compte bloqué | 3 + 2 = 5, seuil atteint |
| Échecs de Julien si les erreurs de cette action ne comptaient pas | 2 : pas de blocage | 0 + 2 = 2 < 5 |
| Connexion de Julien avec le bon mot de passe | refusée | 0 minute écoulée < 15 : compte encore bloqué |
| Consultation du profil avec la session de Julien | acceptée | le blocage ne ferme pas sa session |
| Échecs de Sarah | 4 : pas de blocage | 3 + 1 = 4 < 5 |
| Échecs de Sarah si chaque erreur de cette action comptait deux fois | 7 : compte bloqué | 3 × 2 + 1 = 7 ≥ 5 |
| Connexion de Sarah avec le bon mot de passe | acceptée | son compte n'est pas bloqué |

## Ce que ce cas ne vérifie pas

- le refus du changement et le mot de passe inchangé, couverts par `CASE-AUTH-56` ;
- le changement pendant un blocage et son message, couverts par `CASE-AUTH-61` ;
- les erreurs lors d'une suppression du compte, couvertes par `CASE-AUTH-62` ;
- la durée et la fin du blocage, couvertes par `CASE-AUTH-21` ;
- un mot de passe vide ou absent : la spec ne dit pas s'il compte comme un échec.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_59_changement_mots_de_passe_errones_comptes`
**Fichier :** server/tests/tests-integration/auth/case-auth-59.test.ts

## Revue du test automatisé

- [ ] Les sessions de Julien et de Sarah sont ouvertes avant le premier échec : aucune connexion réussie ne remet ensuite le compteur à zéro.
- [ ] Le test lit le seuil dans les paramètres et en déduit le nombre d'échecs.
- [ ] Le test utilise les fonctions de l'application, sans lire ni modifier le compteur en base.
- [ ] Les demandes de cette action sont valides, sauf le mot de passe saisi pour les confirmer.
- [ ] Le test essaie le bon mot de passe de chaque compte depuis un nouveau client.
- [ ] Après le blocage, le test consulte le profil avec la session déjà ouverte de Julien.
- [ ] Le test échoue si les mots de passe actuels erronés ne sont volontairement pas comptés ou ont leur propre compteur.
- [ ] Le test échoue si un mot de passe actuel erroné compte volontairement pour deux.
- [ ] Le nom du test contient `CASE_AUTH_59`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
