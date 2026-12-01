# CASE-AUTH-22 — Réussite avant blocage : compteur d'échecs remis à zéro

**Spécification :** `SPEC-AUTH-04`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Seuls des échecs consécutifs bloquent un compte (`REQ-114`). Une connexion
réussie remet donc le compteur à zéro ; l'équipe a étendu cette règle au changement
de mot de passe. Si elle casse, un utilisateur est bloqué à cause d'anciennes
erreurs, même après une réussite.

## Cas

```gherkin
Étant donné un seuil de 5 échecs et l'horloge injectée fixe
Et les comptes non bloqués de Julien et de Sarah
Et Sarah déjà connectée sur l'appareil S

# Connexion réussie
Quand 4 connexions de Julien échouent
Alors une connexion avec le bon mot de passe est acceptée
Quand 4 nouvelles connexions de Julien échouent
Alors une connexion avec le bon mot de passe est acceptée

# Changement de mot de passe réussi
Quand 4 connexions de Sarah échouent sur un autre appareil
Et qu'elle change "Mafate-2025" pour "Lagon-2027" depuis l'appareil S
Alors le changement est accepté
Quand 4 nouvelles connexions de Sarah échouent
Alors une connexion avec "Lagon-2027" est acceptée
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, mot de passe `Sentier-2026` |
| Compte de Sarah | `sarah@exemple.re`, mot de passe `Mafate-2025` |
| Mot de passe erroné | `Mauvais-2026` |
| Nouveau mot de passe de Sarah | `Lagon-2027` (10 caractères) |
| Seuil de blocage, lu dans les paramètres | 5 échecs consécutifs |
| Échecs avant et après chaque réussite | 4, soit un de moins que le seuil |
| Horloge injectée | 15/01/2027 à 10h00 (La Réunion), fixe |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Échecs avant la première réussite de chaque compte | 4 : pas de blocage | 0 + 4 = 4 < 5 |
| Compteur après cette réussite | 0 | 4 remis à 0 |
| Échecs consécutifs après cette réussite | 4 : pas de blocage | 0 + 4 = 4 < 5 |
| Total sans remise à zéro | 8 : compte bloqué | 4 + 4 = 8 ≥ 5 |
| Dernière connexion de Julien et de Sarah | acceptée | aucun compte n'a 5 échecs consécutifs |

## Ce que ce cas ne vérifie pas

- la remise à zéro après un blocage, couverte par `CASE-AUTH-21` ;
- les mots de passe acceptés après un changement, couverts par `CASE-AUTH-55` ;
- les mots de passe actuels erronés lors d'un changement, couverts par `CASE-AUTH-59` ;
- le changement de mot de passe pendant un blocage, couvert par `CASE-AUTH-61`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_22_reussite_avant_blocage_compteur_remis_a_zero`
**Fichier :** server/tests/tests-integration/auth/case-auth-22.test.ts

## Revue du test automatisé

- [ ] Le test provoque les échecs avec de vraies connexions, sans lire ni modifier le compteur en base.
- [ ] Le test lit le seuil dans les paramètres et provoque chaque fois un échec de moins.
- [ ] Sarah est connectée avant ses premiers échecs et ne se reconnecte pas avant le changement.
- [ ] Le test garde l'horloge fixe : le temps ne peut pas expliquer la remise à zéro.
- [ ] Le test échoue si la remise à zéro après une connexion réussie est volontairement supprimée.
- [ ] Le test échoue si la remise à zéro après un changement réussi est volontairement supprimée.
- [ ] Le nom du test contient `CASE_AUTH_22`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
