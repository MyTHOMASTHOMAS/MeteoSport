# CASE-AUTH-79 — Suppression en libre-service refusée pour un compte administrateur

**Spécification :** `SPEC-AUTH-10`
**Critère d'acceptation :** aucun AC dédié ; cas limite 4 (et `ADR-004`, « Rôles ») ; décision du 01/12/2026 (`P-6`)
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Un compte qui a le rôle administrateur ne peut pas être supprimé depuis
l'application, même avec le bon mot de passe. Si cette règle casse, le client peut
perdre son seul accès à l'administration. Si l'équipe retire ce rôle, la suppression
redevient possible et les forçages créés par ce compte sont conservés (`ADR-004`,
`ADR-002`).

## Cas

```gherkin
Étant donné Nadia, connectée et non bloquée, avec les rôles utilisateur et administrateur
Et un forçage créé par Nadia
Quand elle demande la suppression de son compte avec son bon mot de passe
Alors la demande est refusée avec un message qui explique qu'un compte administrateur ne peut pas être supprimé ainsi
Et son compte, ses rôles, ses données et son forçage sont inchangés
Et sa session est toujours ouverte
Quand l'équipe retire le rôle administrateur de Nadia avec la commande prévue
Et que Nadia demande de nouveau la suppression avec la même session et le même mot de passe
Alors la suppression est acceptée et son compte n'existe plus
Et son forçage existe toujours, sans lien avec un compte
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Nadia | `nadia@exemple.re`, mot de passe `Volcan-2028` |
| Données de Nadia | 38 ans, 65,8 kg, 168,6 cm, 14,7 km/h, 1. trail, 2. pêche, consentement accordé |
| Rôles au départ | utilisateur et administrateur |
| Forçages créés par Nadia | 1 |
| Échecs avant la première demande | 0 |
| Retrait du rôle | commande de l'équipe prévue par `ADR-004` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Première demande | refusée, code `403` | bon mot de passe, mais rôle administrateur (`ADR-004`) |
| Compte et rôles après le refus | 1 compte, 2 rôles | 1 − 0 et 2 − 0 |
| Rôles après la commande | 1 | 2 − 1 : il reste le rôle utilisateur |
| Seconde demande | acceptée | bon mot de passe et plus de rôle administrateur |
| Compte de Nadia à la fin | 0 | 1 − 1 |
| Forçages conservés | 1, sans auteur lié | 1 − 0 ; l'auteur est mis à `NULL` (`ADR-002`) |

## Ce que ce cas ne vérifie pas

- la suppression normale et l'effacement des données, couverts par `CASE-AUTH-45` ;
- un mot de passe de confirmation non valide, couvert par `CASE-AUTH-47` ;
- la suppression pendant un blocage, couverte par `CASE-AUTH-60` ;
- l'affichage, dans l'interface, d'une explication à la place du bouton de suppression (`ECR-CPT-05`) ;
- la formulation exacte du message.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_79_suppression_compte_administrateur_refusee`
**Fichier :** server/tests/tests-integration/auth/case-auth-79.test.ts

## Revue du test automatisé

- [ ] Le test ajoute, puis retire le rôle administrateur avec les commandes de l'équipe, sans modifier directement la base.
- [ ] Le test utilise le bon mot de passe et un compte non bloqué : seul le rôle explique le refus.
- [ ] Le test vérifie que le message explique la raison et ne contient aucune donnée d'un autre compte.
- [ ] Après le refus, le test vérifie en base le compte, les rôles, les données et le forçage, puis consulte le profil avec la même session.
- [ ] Après le retrait du rôle, le test ne reconnecte pas Nadia avant la seconde demande.
- [ ] À la fin, le test vérifie que le compte n'existe plus et que le forçage est conservé, sans lien avec ce compte.
- [ ] Le test échoue si le contrôle du rôle est volontairement supprimé de la suppression.
- [ ] Le test échoue si la suppression reste volontairement refusée après le retrait du rôle.
- [ ] Le test échoue si la suppression du compte efface volontairement le forçage.
- [ ] Le nom du test contient `CASE_AUTH_79`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
