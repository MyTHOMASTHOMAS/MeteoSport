# CASE-AUTH-54 — Navigateurs sans donnée personnelle après la suppression

**Spécification :** `SPEC-AUTH-10`
**Critère d'acceptation :** `AC-5`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Après la suppression, aucune donnée du compte ne doit rester dans le
navigateur utilisé, ni dans les autres dès leur prochaine action. Cette purge est
une décision de l'équipe. L'application ne doit normalement rien y stocker : le
test ajoute donc des données témoins, sans lesquelles il réussirait même si la
purge était supprimée.

## Cas

```gherkin
Étant donné "julien@exemple.re" connecté dans les navigateurs A et B
Et son profil affiché : 43 ans, 71,9 kg, 178 cm et une VMA de 17,3 km/h
Et la même donnée témoin personnelle ajoutée dans cinq emplacements de A et de B :
  | emplacement                   |
  | localStorage                  |
  | sessionStorage                |
  | IndexedDB                     |
  | cookie lisible par script     |
  | cache autre que la coquille   |
Quand il supprime son compte depuis l'interface de A, avec son mot de passe
Et que l'écran de connexion est affiché dans A
Alors les cinq données témoins de A ont disparu
Et les cinq données témoins de B sont encore présentes avant sa prochaine action
Quand il demande de nouveau son profil dans B
Et que l'écran de connexion est affiché dans B
Alors les cinq données témoins de B ont disparu
Et aucun cookie ni aucune donnée du compte ne reste dans A ou B
Et seul le précache de la coquille peut rester dans chaque navigateur
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re`, mot de passe `Sentier-2026`, consentement accordé |
| Profil | 43 ans, 71,9 kg, 178 cm, VMA de 17,3 km/h |
| Classement | 1. pêche, 2. trail |
| Clé de la donnée témoin | `temoin-auth-54` |
| Contenu de la donnée témoin | identifiant, profil, classement et consentement ci-dessus |
| Emplacements dans chaque navigateur | `localStorage`, `sessionStorage`, IndexedDB, cookie lisible par script, cache `temoin-auth-54` |
| Prochaine action dans B | demande du profil au serveur depuis l'interface |
| Cache autorisé à la fin | nom commençant par `workbox-precache` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Données témoins au départ | 10 sur 10 | 2 navigateurs × 5 emplacements |
| Données témoins après la suppression dans A | 5 sur 10 | 10 − 5 dans A ; celles de B sont encore présentes |
| Données témoins après l'action dans B | 0 sur 10 | 5 − 5 dans B |
| Entrées dans `localStorage` et `sessionStorage` à la fin | 0 | les deux stockages sont vidés dans A et B |
| Bases IndexedDB à la fin | 0 | toutes les bases de l'application sont supprimées |
| Cookies à la fin | 0 | cookies témoins et cookies de session supprimés |
| Caches autres que la coquille à la fin | 0 | seul le précache, qui ne contient que du code, peut rester |
| Données du compte dans les précaches | 0 | aucune donnée personnelle ne doit y être enregistrée |

## Ce que ce cas ne vérifie pas

- l'effacement des données en base, couvert par `CASE-AUTH-45` ;
- la perte d'accès sur les autres appareils, couverte par `CASE-AUTH-48` ;
- la purge à la déconnexion, couverte par `CASE-AUTH-52` ;
- le mécanisme commun de purge, couvert par `CASE-ARCH-22` ;
- un appareil hors connexion, qui garde ses données jusqu'à sa prochaine action connectée : limite acceptée dans la spec ;
- le cache HTTP interne du navigateur, que le test ne peut pas lire ;
- les navigateurs autres que Chromium.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_54_suppression_sans_donnee_dans_les_navigateurs`
**Fichier :** e2e/tests/auth/case-auth-54.spec.ts

## Revue du test automatisé

- [ ] Le test utilise les images compilées et deux contextes Playwright isolés (`ADR-011`).
- [ ] Le test vérifie que les dix données témoins et les deux cookies de session existent au départ.
- [ ] Le test supprime le compte depuis l'interface de A, sans appeler directement l'API ni la fonction de purge.
- [ ] Le test ne recharge pas B et vérifie que ses cinq données témoins existent juste avant sa prochaine action.
- [ ] L'action dans B envoie bien une demande au serveur.
- [ ] Le test attend l'écran de connexion avant de vérifier chaque navigateur.
- [ ] Le test lit tous les cookies, y compris ceux que les scripts ne peuvent pas lire.
- [ ] Le test cherche l'identifiant, les données de forme, le classement et le consentement dans les caches restants, précaches compris.
- [ ] Le test échoue si la purge de l'un des cinq emplacements est volontairement supprimée du code.
- [ ] Le test échoue si la purge après la suppression dans A ou après le refus du serveur dans B est volontairement supprimée.
- [ ] Le nom du test contient `CASE_AUTH_54`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
