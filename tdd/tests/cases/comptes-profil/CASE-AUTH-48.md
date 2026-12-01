# CASE-AUTH-48 — Sessions des autres appareils fermées après la suppression

**Spécification :** `SPEC-AUTH-10`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Quand un compte est supprimé, les autres appareils connectés à ce compte
perdent l'accès dès leur prochaine action (`REQ-019`). Si cette règle casse, un
appareil resté connecté peut continuer à utiliser l'application ou à afficher des
données effacées. Les sessions d'un autre compte doivent rester ouvertes.

## Cas

```gherkin
Étant donné Julien connecté dans les navigateurs A et B
Et Sarah connectée dans le navigateur C
Et le profil de chacun affiché avant la suppression
Quand Julien supprime son compte depuis l'interface de A, avec son mot de passe
Alors A affiche l'écran de connexion
Quand il demande de nouveau son profil dans B, sans recharger la page avant
Alors B affiche l'écran de connexion et plus aucune donnée de Julien
Quand il ouvre ensuite l'adresse du profil dans B
Alors B affiche encore l'écran de connexion
Quand Sarah demande de nouveau son profil dans C
Alors son profil s'affiche sans nouvelle connexion
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, `Sentier-2026`, VMA de 17,3 km/h |
| Compte de Sarah | `sarah@exemple.re`, `Mafate-2025`, VMA de 12,8 km/h |
| Navigateurs A et B | deux sessions différentes de Julien |
| Navigateur C | session de Sarah |
| Prochaine action dans B | demande du profil au serveur depuis l'interface |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Sessions ouvertes avant la suppression | 3 | 2 pour Julien + 1 pour Sarah |
| Sessions ouvertes à la fin | 1 | 3 − 2 : celle de Sarah |
| Accès au profil depuis B après la suppression | 0 sur 2 | 1 demande depuis l'interface + 1 ouverture directe, toutes deux refusées |
| Profil de Julien affiché dans B à la fin | non | B affiche l'écran de connexion |
| Profil de Sarah dans C | VMA de 12,8 km/h | son compte et sa session n'ont pas changé |

## Ce que ce cas ne vérifie pas

- l'effacement des données en base, couvert par `CASE-AUTH-45` ;
- l'effacement des stockages et des caches des navigateurs, couvert par `CASE-AUTH-54` ;
- une action de l'interface qui n'appelle pas le serveur ;
- un appareil hors connexion, qui garde ses données jusqu'à sa prochaine action connectée : limite acceptée dans la spec ;
- les navigateurs autres que Chromium.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_48_suppression_ferme_sessions_autres_appareils`
**Fichier :** e2e/tests/auth/case-auth-48.spec.ts

## Revue du test automatisé

- [ ] Le test utilise les images compilées et trois contextes Playwright isolés (`ADR-011`).
- [ ] Le test vérifie que les trois profils sont affichés avant la suppression.
- [ ] Le test supprime le compte depuis l'interface de A, sans appeler directement l'API.
- [ ] Le test ne recharge pas B et ne ferme pas sa session avant l'action vérifiée.
- [ ] L'action dans B envoie bien une demande au serveur.
- [ ] Après cette action, le test ouvre directement l'adresse du profil dans B.
- [ ] Le test vérifie que l'écran de connexion est affiché et que la VMA de Julien n'est plus visible.
- [ ] Le test vérifie que Sarah peut encore consulter son profil sans se reconnecter.
- [ ] Le test échoue si la session de B reste volontairement valable après la suppression.
- [ ] Le test échoue si la suppression ferme volontairement la session de Sarah.
- [ ] Le nom du test contient `CASE_AUTH_48`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
