# CASE-AUTH-45 — Suppression du compte : toutes les données personnelles effacées

**Spécification :** `SPEC-AUTH-10`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Supprimer son compte efface réellement toutes ses données personnelles
(`REQ-019`). Si cette règle casse, l'application garde des données que
l'utilisateur a demandé d'effacer. La suppression ne doit pas non plus toucher aux
données d'une autre personne (`REQ-105`).

## Cas

```gherkin
Étant donné Julien et Sarah, avec un profil, un classement et une attestation
Et Julien a donné, retiré, puis redonné son consentement avant de remplir son profil
Et Julien a deux sessions ouvertes et un lien de réinitialisation non utilisé
Et Sarah a une session ouverte
Quand Julien confirme la suppression de son compte avec son mot de passe
Alors son compte, son profil, son attestation et son classement sont effacés
Et tout l'historique de son consentement est effacé
Et ses rôles, son lien et ses deux sessions sont effacés
Et aucune table ne contient une de ses valeurs témoins
Et toutes les données et la session de Sarah sont inchangées
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, `Sentier-2026`, 43 ans, 71,9 kg, 178,4 cm, 17,3 km/h, 1. pêche, 2. trail |
| Historique du consentement de Julien | accord, retrait, nouvel accord |
| Sessions de Julien | appareils A et B ; la suppression est faite sur A |
| Compte de Sarah | `sarah@exemple.re`, `Mafate-2025`, 52 ans, 64,6 kg, 166,2 cm, 12,8 km/h, 1. trail, 2. pêche |
| Valeurs témoins de Julien | adresse électronique, identifiant interne, haché du mot de passe, empreinte du lien, 71,9, 178,4 et 17,3 |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Comptes après la suppression | 1 | 2 − 1 : celui de Sarah |
| Événements de consentement de Julien | 0 | 3 − 3 effacés |
| Sessions de Julien | 0 | 2 − 2 effacées |
| Sessions de Sarah | 1 | 1 − 0 |
| Valeurs témoins de Julien trouvées en base | 0 sur 7 | 3 identifiants ou secrets, 1 empreinte et 3 décimales cherchés dans toutes les tables |
| Données de Sarah modifiées | 0 | seul le compte de Julien est supprimé |

## Ce que ce cas ne vérifie pas

- le refus des anciens identifiants, couvert par `CASE-AUTH-46` ;
- la suppression sans confirmation valide, couverte par `CASE-AUTH-47` ;
- l'effet de la suppression sur les autres appareils et les navigateurs, couvert par `CASE-AUTH-48` et `CASE-AUTH-54` ;
- la nouvelle inscription avec le même identifiant, couverte par `CASE-AUTH-67` ;
- la suppression d'un compte administrateur, couverte par `CASE-AUTH-79` ;
- les journaux, les courriels déjà envoyés et les sauvegardes ;
- la conservation éventuelle d'une preuve après la suppression (`ZO-26`, à fixer par le client) : selon l'hypothèse actuelle, tout est effacé.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_45_suppression_efface_toutes_les_donnees`
**Fichier :** server/tests/tests-integration/auth/case-auth-45.test.ts

## Revue du test automatisé

- [ ] Le test crée toutes les données avec les fonctions de l'application.
- [ ] Le test lit les sept valeurs témoins et vérifie qu'elles existent en base avant la suppression.
- [ ] Le test supprime le compte avec la fonction de l'application, et pas directement en base.
- [ ] Après la suppression, le test vérifie chaque type de donnée, puis cherche les sept valeurs dans toutes les tables, y compris celle des sessions.
- [ ] Le test compare toutes les données de Sarah avant et après, et vérifie que sa session fonctionne encore.
- [ ] Le test échoue si le compte est volontairement masqué au lieu d'être effacé.
- [ ] Le test échoue si l'effacement d'un type de donnée, des sessions ou du lien est volontairement supprimé du code.
- [ ] Le test échoue si la suppression efface volontairement une donnée d'un autre compte.
- [ ] Le nom du test contient `CASE_AUTH_45`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
