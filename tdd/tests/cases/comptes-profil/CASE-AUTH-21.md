# CASE-AUTH-21 — Blocage au seuil, puis levée et remise à zéro du compteur

**Spécification :** `SPEC-AUTH-04`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Le blocage empêche d'essayer un grand nombre de mots de passe (`REQ-114`).
Les échecs comptent ensemble sur tous les appareils, et les essais pendant le
blocage ne le prolongent pas. À la fin du blocage, le compteur repart de zéro. Si
cette règle casse, le compte est mal protégé, ou son titulaire est de nouveau
bloqué dès sa première erreur.

## Cas

```gherkin
Étant donné un seuil de 5 échecs et un blocage de 15 minutes
Et l'horloge injectée fixée au 15/01/2027 à 10h00
Et les comptes non bloqués de Julien et de Sarah

# Fin normale du blocage
Quand 3 connexions de Julien échouent sur l'appareil A, puis 2 sur l'appareil B
Alors une connexion de Julien avec le bon mot de passe est refusée à 10h00
Et une connexion avec un mot de passe erroné est refusée à 10h10
Et une connexion avec le bon mot de passe est refusée à 10h14
Quand 4 connexions de Julien échouent à 10h15
Alors une connexion avec le bon mot de passe est acceptée à 10h15

# Levée par réinitialisation, avec un nouveau départ à 10h00
Quand 5 connexions de Sarah échouent à 10h00
Et qu'elle choisit "Lagon-2027" par réinitialisation à 10h03
Et que 4 connexions échouent à 10h04
Alors une connexion avec "Lagon-2027" est acceptée à 10h04
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, mot de passe `Sentier-2026` |
| Compte de Sarah | `sarah@exemple.re`, mot de passe `Mafate-2025` |
| Mot de passe erroné | `Mauvais-2026` |
| Seuil de blocage, lu dans les paramètres | 5 échecs consécutifs |
| Durée du blocage, lue dans les paramètres | 15 minutes |
| Horloge injectée au départ | 15/01/2027 à 10h00 (La Réunion) |
| Appareils de Julien | A et B, sans session |
| Nouveau mot de passe de Sarah | `Lagon-2027` (10 caractères) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Échecs de Julien avant le blocage | 5 | 3 sur A + 2 sur B |
| Fin normale du blocage | 10h15 | 10h00 + 15 minutes |
| Bon mot de passe de Julien à 10h00 et à 10h14 | refusé | 10h00 < 10h15 et 10h14 < 10h15 |
| Fin du blocage après l'essai de 10h10 | 10h15 | cet essai ne compte pas et ne prolonge pas la durée |
| Échecs de Julien depuis la levée | 4 : pas de blocage | 0 + 4 = 4 < 5 |
| Bon mot de passe de Julien à 10h15, après ces échecs | accepté | compte débloqué dès 10h15 (`ADR-004`) |
| Fin normale du blocage de Sarah | 10h15 | 10h00 + 15 minutes ; levé dès 10h03 par la réinitialisation |
| Échecs de Sarah depuis la réinitialisation | 4 : pas de blocage | 0 + 4 = 4 < 5 |
| Connexion de Sarah à 10h04 | acceptée | compteur remis à zéro et blocage levé |

## Ce que ce cas ne vérifie pas

- l'effet de la demande de lien seule, couvert par `CASE-AUTH-19` ;
- la remise à zéro avant un blocage, couverte par `CASE-AUTH-22` ;
- la modification du seuil et de la durée, couverte par `CASE-AUTH-23` ;
- le contenu des refus, couvert par `CASE-AUTH-10` et `CASE-AUTH-26` ;
- les échecs venant du changement de mot de passe ou de la suppression du compte, couverts par `CASE-AUTH-59` et `CASE-AUTH-62` ;
- deux échecs exactement simultanés : la règle reste dans `ADR-004`, sans CASE (décision `P-15` du [sommaire](./sommaire.md)).

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_21_blocage_levee_et_remise_a_zero_du_compteur`
**Fichier :** server/tests/tests-integration/auth/case-auth-21.test.ts

## Revue du test automatisé

- [ ] Le test provoque les échecs avec de vraies connexions, sans modifier le compteur en base.
- [ ] Le test lit le seuil et la durée dans les paramètres, puis en déduit le nombre d'échecs et les heures.
- [ ] Le test répartit les échecs de Julien entre deux clients.
- [ ] Le test avance l'horloge injectée, sans attente réelle, et la remet à 10h00 avant le scénario de Sarah.
- [ ] Le test fait un essai erroné pendant le blocage, puis vérifie que le compte est débloqué dès 10h15.
- [ ] Après chaque levée, le test provoque un échec de moins que le seuil avant d'essayer le bon mot de passe.
- [ ] Le test échoue si le blocage est volontairement supprimé ou si chaque appareil a son propre compteur.
- [ ] Le test échoue si un essai pendant le blocage le prolonge volontairement.
- [ ] Le test échoue si la remise à zéro est volontairement supprimée pour l'un des deux modes de levée.
- [ ] Le nom du test contient `CASE_AUTH_21`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
