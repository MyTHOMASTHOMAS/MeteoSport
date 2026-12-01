# CASE-AUTH-76 — Suppression annulée à l'étape de confirmation

**Spécification :** `SPEC-AUTH-10`
**Critère d'acceptation :** `AC-3` (interface) ; scénario « Suppression annulée »
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

L'utilisateur peut changer d'avis avant de confirmer la suppression. Si
cette règle casse, « Annuler » peut supprimer définitivement son compte et ses
données.

## Cas

```gherkin
Étant donné l'utilisateur connecté "julien@exemple.re" sur la page de son compte
Quand il ouvre la confirmation de suppression
Alors aucune demande de suppression n'est envoyée
Quand il saisit son bon mot de passe et choisit « Annuler »
Alors la confirmation se ferme et la page de son compte s'affiche
Et il est toujours connecté à "julien@exemple.re"
Et aucune demande de suppression n'est envoyée
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, mot de passe `Sentier-2026` |
| Mot de passe saisi avant l'annulation | `Sentier-2026`, correct |
| Action choisie | « Annuler » (`ECR-CPT-05`) |
| Réponses du serveur | simulées ; une demande de suppression serait acceptée |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Demandes de suppression à l'ouverture de la confirmation | 0 | ouvrir la confirmation ne supprime rien |
| Demandes de suppression après « Annuler » | 0 | 0 + 0, même avec le bon mot de passe saisi |
| Compte affiché à la fin | `julien@exemple.re` | aucune suppression ni déconnexion |

## Ce que ce cas ne vérifie pas

- la suppression sans confirmation valide côté serveur, couverte par `CASE-AUTH-47` ;
- la suppression confirmée, couverte par `CASE-AUTH-45`, `CASE-AUTH-48` et `CASE-AUTH-54` ;
- la fermeture de l'application ou de l'onglet pendant la confirmation, que la spec ne définit pas.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_76_suppression_annulee_sans_demande_envoyee`
**Fichier :** web/tests/tests-composants/auth/case-auth-76.test.tsx

## Revue du test automatisé

- [ ] Le test ouvre la confirmation depuis la page du compte.
- [ ] Le test saisit le bon mot de passe avant d'annuler : s'il était absent, ce serait peut-être son absence qui empêche la suppression.
- [ ] Le serveur simulé accepterait une demande de suppression : seule l'annulation empêche donc de l'envoyer.
- [ ] Le test vérifie toutes les demandes envoyées après l'ouverture, puis après « Annuler ».
- [ ] Le test vérifie que la confirmation est fermée et que Julien est toujours connecté.
- [ ] Le test échoue si « Annuler » ou l'ouverture de la confirmation envoie volontairement une demande de suppression.
- [ ] Le nom du test contient `CASE_AUTH_76`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
