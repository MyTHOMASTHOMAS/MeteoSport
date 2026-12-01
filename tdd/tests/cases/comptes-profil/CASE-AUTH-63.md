# CASE-AUTH-63 — Inscription abandonnée : aucun compte ni donnée conservés

**Spécification :** `SPEC-AUTH-01`
**Critère d'acceptation :** aucun AC dédié ; cas limite 3
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Tant que le visiteur n'a pas validé toute son inscription, aucun compte
n'est créé et aucune donnée n'est conservée. Si cette règle casse, l'application
garde son adresse, son mot de passe ou ses choix alors qu'il a renoncé à
s'inscrire.

## Cas

```gherkin
Étant donné un visiteur sans session, sans donnée enregistrée dans le navigateur
Et une inscription remplie jusqu'à l'étape <étape>, sans validation finale
Quand il quitte l'inscription
Alors aucune demande d'inscription n'a été envoyée
Et aucune demande envoyée ne contient une valeur saisie
Et le stockage du navigateur ne contient aucune valeur saisie
Quand il rouvre l'inscription
Alors elle reprend à la première étape, sans aucune valeur saisie

Exemples :
  | étape |
  | 1     |
  | 2     |
  | 3     |
  | 4     |
```

## Données

| Élément | Valeur |
|---|---:|
| Étape 1 | `julien@exemple.re` et `Sentier-2026` |
| Étape 2 | attestation et acceptation des CGU cochées |
| Étape 3 | consentement accordé |
| Étape 4 | 1. trail, 2. pêche, sans « Créer mon compte » |
| Stockage vérifié | `localStorage` et `sessionStorage` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Abandons essayés | 4 | un par étape de `ECR-CPT-01` |
| Demandes d'inscription envoyées | 0 | 4 abandons × 0 demande |
| Demandes contenant une valeur saisie | 0 | rien n'est envoyé avant la validation finale |
| Valeurs saisies dans le stockage | 0 | la saisie reste en mémoire (`ADR-006`) |
| Formulaire rouvert | étape 1, sans valeur saisie | aucune donnée n'est conservée |

## Ce que ce cas ne vérifie pas

- le refus d'une inscription incomplète envoyée au serveur, couvert par `CASE-AUTH-02`, `CASE-AUTH-03` et `CASE-AUTH-08` ;
- la conservation de la saisie pendant la lecture des CGU, qui n'est pas un abandon, couverte par `CASE-AUTH-49` ;
- la purge du navigateur à la déconnexion, couverte par `CASE-AUTH-52` ;
- `IndexedDB` et les caches du navigateur, que l'environnement du test de composant ne fournit pas ;
- la base de données : le test vérifie que rien n'est envoyé au serveur avant la validation finale.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_63_abandon_sans_compte_ni_donnee`
**Fichier :** web/tests/tests-composants/auth/case-auth-63.test.tsx

## Revue du test automatisé

- [ ] Le test abandonne l'inscription à chacune des quatre étapes.
- [ ] Le test remplit aussi toutes les étapes précédentes.
- [ ] Le test vérifie toutes les demandes envoyées, et pas seulement celle de l'inscription.
- [ ] Le test cherche l'adresse, le mot de passe et les choix saisis dans les deux stockages.
- [ ] Le test quitte vraiment l'inscription, puis l'ouvre de nouveau.
- [ ] Le test échoue si le code envoie ou stocke volontairement la saisie à chaque étape.
- [ ] Le nom du test contient `CASE_AUTH_63`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
