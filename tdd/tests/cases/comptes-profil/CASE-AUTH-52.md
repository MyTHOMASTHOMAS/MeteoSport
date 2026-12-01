# CASE-AUTH-52 — Aucune donnée personnelle dans le navigateur après déconnexion

**Spécification :** `SPEC-AUTH-02`
**Critère d'acceptation :** `AC-7`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Après la déconnexion, la personne qui utilise ensuite l'appareil ne doit
trouver aucune donnée du compte dans le navigateur. Cette purge est une décision
de l'équipe. L'application ne doit normalement rien y stocker : le test ajoute donc
des données témoins, sans lesquelles il réussirait même si la purge était
supprimée.

## Cas

```gherkin
Étant donné "julien@exemple.re" connecté dans un vrai navigateur
Et son profil affiché : 43 ans, 71,9 kg, 178 cm et une VMA de 17,3 km/h
Et la même donnée témoin personnelle ajoutée dans cinq emplacements :
  | emplacement                   |
  | localStorage                  |
  | sessionStorage                |
  | IndexedDB                     |
  | cookie lisible par script     |
  | cache autre que la coquille   |
Quand il se déconnecte avec la commande de l'application
Et l'écran de connexion est affiché
Alors les cinq données témoins ont disparu
Et aucun cookie ne reste, pas même celui de la session
Et aucune donnée du compte ne reste dans les stockages ou les caches
Et seul le précache de la coquille peut rester
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re`, consentement accordé |
| Profil | 43 ans, 71,9 kg, 178 cm, VMA de 17,3 km/h |
| Classement | 1. pêche, 2. trail |
| Clé de la donnée témoin | `temoin-auth-52` |
| Contenu de la donnée témoin | identifiant, profil, classement et consentement ci-dessus |
| Emplacements | `localStorage`, `sessionStorage`, IndexedDB, cookie lisible par script, cache `temoin-auth-52` |
| Cache autorisé après la déconnexion | nom commençant par `workbox-precache` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Données témoins avant la déconnexion | 5 sur 5 | une par emplacement |
| Données témoins après la déconnexion | 0 sur 5 | 5 − 5 effacées |
| Entrées dans `localStorage` et `sessionStorage` | 0 | les deux stockages sont vidés |
| Bases IndexedDB | 0 | toutes les bases de l'application sont supprimées |
| Cookies | 0 | cookie témoin et cookie de session supprimés |
| Caches autres que la coquille | 0 | seul le précache, qui ne contient que du code, peut rester |
| Données du compte dans le précache | 0 | aucune donnée personnelle ne doit y être enregistrée |

## Ce que ce cas ne vérifie pas

- la fermeture de la session côté serveur, couverte par `CASE-AUTH-12` ;
- la purge après la suppression du compte, couverte par `CASE-AUTH-54` ;
- la purge après l'expiration d'une session : voir `P-14` dans le [sommaire](./sommaire.md) ;
- le mécanisme commun de purge, couvert par `CASE-ARCH-22`, dont la limite avec ce cas reste à fixer avec le domaine `ARCH` ;
- le cache HTTP interne du navigateur, que le test ne peut pas lire ;
- les navigateurs autres que Chromium.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_52_deconnexion_sans_donnee_dans_le_navigateur`
**Fichier :** e2e/tests/auth/case-auth-52.spec.ts

## Revue du test automatisé

- [ ] Le test utilise les images compilées et un vrai navigateur Chromium (`ADR-011`).
- [ ] Le test affiche le profil avant la déconnexion.
- [ ] Le test vérifie que les cinq données témoins et le cookie de session existent avant la déconnexion.
- [ ] Le test utilise la commande de déconnexion, sans appeler directement la fonction de purge.
- [ ] Le test attend l'écran de connexion avant de vérifier le navigateur.
- [ ] Le test lit tous les cookies, y compris ceux que les scripts ne peuvent pas lire.
- [ ] Le test cherche l'identifiant, les données de forme, le classement et le consentement dans les caches restants, précache compris.
- [ ] Le test échoue si la purge de l'un des cinq emplacements est volontairement supprimée du code.
- [ ] Le nom du test contient `CASE_AUTH_52`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
