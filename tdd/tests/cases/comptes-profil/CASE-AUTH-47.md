# CASE-AUTH-47 — Sans confirmation valide, aucune suppression

**Spécification :** `SPEC-AUTH-10`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

La suppression ne peut pas être annulée une fois faite : elle exige donc de
saisir de nouveau son mot de passe, par choix de sécurité de l'équipe. Si cette
règle casse, une erreur ou une personne qui utilise une session restée ouverte peut
effacer le compte.

## Cas

```gherkin
Étant donné "julien@exemple.re", connecté et non bloqué
Et son profil, son consentement et son classement enregistrés
Quand il demande la suppression avec la confirmation <confirmation>
Alors la suppression est refusée
Et toutes les données de son compte sont inchangées
Et sa session est toujours ouverte

Exemples :
  | confirmation   |
  | "Mauvais-2026" |
  | vide           |
  | absente        |
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, mot de passe `Sentier-2026` |
| Mot de passe erroné | `Mauvais-2026` |
| Données de Julien | 43 ans, 71,9 kg, 178,4 cm, 17,3 km/h, 1. pêche, 2. trail |
| Échecs avant chaque essai | 0 |
| Confirmations essayées | mot de passe erroné, vide, puis absent |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Demandes refusées | 3 sur 3 | aucune confirmation n'est valide |
| Comptes après chaque essai | 1 | 1 − 0 |
| Données modifiées après chaque essai | 0 | la suppression est refusée avant tout effacement |
| Session de Julien après chaque essai | ouverte | le compte existe toujours |

## Ce que ce cas ne vérifie pas

- l'annulation à l'étape de confirmation, couverte par `CASE-AUTH-76` ;
- la suppression avec le bon mot de passe, couverte par `CASE-AUTH-45` ;
- le message neutre, couvert par `CASE-AUTH-60` ;
- le bon mot de passe pendant un blocage, couvert par `CASE-AUTH-60` ;
- le compteur d'échecs, couvert par `CASE-AUTH-62` ; la spec ne dit pas si un mot de passe vide ou absent compte comme un échec.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_47_sans_confirmation_valide_aucune_suppression`
**Fichier :** server/tests/tests-integration/auth/case-auth-47.test.ts

## Revue du test automatisé

- [ ] Le test rétablit le compte, la session et un compteur à zéro avant chaque essai.
- [ ] Le test envoie les trois demandes directement au serveur.
- [ ] Seule la confirmation n'est pas valide dans chaque demande.
- [ ] Après chaque essai, le test compare toutes les données du compte en base à leur état de départ, sauf le compteur d'échecs.
- [ ] Après chaque essai, le test consulte le profil avec la même session.
- [ ] Le test échoue si la vérification du mot de passe est volontairement supprimée.
- [ ] Le test échoue si un mot de passe vide ou absent est volontairement accepté.
- [ ] Le nom du test contient `CASE_AUTH_47`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
