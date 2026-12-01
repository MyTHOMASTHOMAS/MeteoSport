# CASE-AUTH-56 — Mot de passe actuel incorrect : aucun changement

**Spécification :** `SPEC-AUTH-11`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Changer de mot de passe exige de connaître le mot de passe actuel. Si
cette règle casse, une personne qui utilise une session restée ouverte peut prendre
le contrôle du compte.

## Cas

```gherkin
Étant donné "julien@exemple.re", connecté et non bloqué
Et son mot de passe "Sentier-2026"
Quand il demande le nouveau mot de passe "Lagon-2027" avec le mot de passe actuel <actuel>
Alors le changement est refusé
Et une connexion avec "Lagon-2027" est refusée
Et une connexion avec "Sentier-2026" est acceptée

Exemples :
  | actuel         |
  | "Mauvais-2026" |
  | vide           |
  | absent         |
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, mot de passe `Sentier-2026` |
| Mot de passe erroné | `Mauvais-2026` |
| Nouveau mot de passe demandé | `Lagon-2027` (10 caractères) |
| Échecs avant chaque essai | 0 |
| Mots de passe actuels essayés | erroné, vide, puis absent |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Changements refusés | 3 sur 3 | aucun mot de passe actuel n'est correct |
| Connexions avec `Lagon-2027` | 0 sur 3 acceptée | le changement n'est jamais enregistré |
| Connexions avec `Sentier-2026` | 3 sur 3 acceptées | au plus 2 échecs < 5 : le compte n'est pas bloqué |

## Ce que ce cas ne vérifie pas

- le message neutre d'action sensible, couvert par `CASE-AUTH-61` ;
- le compteur d'échecs, couvert par `CASE-AUTH-59` ; la spec ne dit pas si un mot de passe vide ou absent compte comme un échec ;
- le bon mot de passe actuel pendant un blocage, couvert par `CASE-AUTH-61` ;
- un nouveau mot de passe non conforme, couvert par `CASE-AUTH-57`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_56_mot_de_passe_actuel_incorrect_aucun_changement`
**Fichier :** server/tests/tests-integration/auth/case-auth-56.test.ts

## Revue du test automatisé

- [ ] Le test rétablit le compte, la session et un compteur à zéro avant chaque essai.
- [ ] Le test envoie les trois demandes directement au serveur.
- [ ] Seul le mot de passe actuel n'est pas valide dans chaque demande.
- [ ] Après chaque refus, le test essaie d'abord `Lagon-2027`, puis `Sentier-2026`, depuis des clients sans session.
- [ ] Le test échoue si la vérification du mot de passe actuel est volontairement supprimée.
- [ ] Le test échoue si un mot de passe actuel vide ou absent est volontairement accepté.
- [ ] Le nom du test contient `CASE_AUTH_56`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
