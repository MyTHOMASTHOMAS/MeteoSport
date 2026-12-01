# CASE-AUTH-64 — Mot de passe refusé : le lien reste valable jusqu'à son expiration

**Spécification :** `SPEC-AUTH-03`
**Critère d'acceptation :** aucun AC dédié ; cas limite 4
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Un utilisateur qui choisit un mot de passe non conforme peut en essayer un
autre avec le même lien. Si cette règle casse, il doit refaire une demande après
chaque erreur. Le refus ne doit pas non plus prolonger le lien, sinon celui-ci
pourrait rester valable sans limite.

## Cas

```gherkin
Étant donné une durée de validité du lien fixée à 30 minutes par les paramètres du test
Et "julien@exemple.re" avec le mot de passe "Sentier-2026"
Et "sarah@exemple.re" avec le mot de passe "Mafate-2025"
Et un lien demandé pour chaque compte le 15/01/2027 à 10h00
Quand Julien choisit "Court-7" avec son lien à 10h05
Alors la réinitialisation est refusée, car le mot de passe est trop court
Quand il choisit "Lagon-2027" avec le même lien à 10h29
Alors la réinitialisation est acceptée
Et une connexion de Julien avec "Lagon-2027" est acceptée
Quand Sarah choisit "Court-7" avec son lien à 10h29
Alors la réinitialisation est refusée, car le mot de passe est trop court
Quand elle choisit "Lagon-2027" avec le même lien à 10h31
Alors la réinitialisation est refusée, car le lien est expiré
Et une connexion de Sarah avec "Mafate-2025" est acceptée
```

## Données

| Élément | Valeur |
|---|---:|
| Durée de validité du lien, lue dans les paramètres | 30 minutes (valeur proposée, à valider à la recette) |
| Création des deux liens | 15/01/2027 à 10h00 (La Réunion) |
| Compte de Julien | `julien@exemple.re`, mot de passe `Sentier-2026` |
| Compte de Sarah | `sarah@exemple.re`, mot de passe `Mafate-2025` |
| Mot de passe non conforme | `Court-7` (7 caractères) |
| Mot de passe conforme | `Lagon-2027` (10 caractères) |
| Longueur minimale | 8 caractères |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Longueur de `Court-7` | 7 : refusé | 7 < 8 |
| Longueur de `Lagon-2027` | 10 : conforme | 10 ≥ 8 |
| Second essai de Julien | accepté | 10h29 − 10h00 = 29 < 30 : lien encore valable après le refus |
| Second essai de Sarah | refusé | 10h31 − 10h00 = 31 > 30 : le refus de 10h29 n'a pas prolongé le lien |
| Mot de passe de Julien | `Lagon-2027` | son second essai est accepté |
| Mot de passe de Sarah | `Mafate-2025` | ses deux essais sont refusés |

## Ce que ce cas ne vérifie pas

- la règle de longueur et le motif du refus, couverts par `CASE-AUTH-24` ;
- un lien expiré ou déjà utilisé sans refus préalable, couvert par `CASE-AUTH-17` ;
- un lien remplacé par une demande plus récente, couvert par `CASE-AUTH-18` ;
- l'instant exact de 30 minutes, que la spec ne définit pas ;
- un nombre maximal d'essais avec le même lien, que la spec ne demande pas.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_64_lien_valable_apres_refus_jusqu_a_expiration`
**Fichier :** server/tests/tests-integration/auth/case-auth-64.test.ts

## Revue du test automatisé

- [ ] Le test récupère les deux liens dans les courriels envoyés.
- [ ] Le test utilise un seul lien par compte, sans nouvelle demande.
- [ ] Le premier essai de chaque compte est refusé seulement à cause du mot de passe.
- [ ] Le test avance l'horloge injectée selon la durée lue dans les paramètres, sans attente réelle.
- [ ] Le test vérifie le résultat final des deux comptes par une connexion.
- [ ] Le test échoue si un mot de passe refusé annule volontairement le lien.
- [ ] Le test échoue si un mot de passe refusé prolonge volontairement le lien.
- [ ] Le nom du test contient `CASE_AUTH_64`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
