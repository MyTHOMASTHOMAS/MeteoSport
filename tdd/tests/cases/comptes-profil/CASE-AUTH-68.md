# CASE-AUTH-68 — Nouveau mot de passe identique à l'actuel : accepté

**Spécification :** `SPEC-AUTH-11`
**Critère d'acceptation :** aucun AC dédié ; cas limite 2
**Type :** acceptation
**Niveau de risque :** faible

## Ce que ce cas protège

Aucune règle n'interdit de choisir de nouveau le mot de passe actuel, s'il
est conforme. Si cette règle casse, l'application applique une interdiction qui
n'est pas prévue et refuse une demande valide.

## Cas

```gherkin
Étant donné "julien@exemple.re", connecté et non bloqué
Et son mot de passe actuel "Sentier-2026", qui est conforme
Quand il demande "Sentier-2026" comme nouveau mot de passe
Et qu'il saisit le bon mot de passe actuel
Alors le changement est accepté
Et une connexion avec "Sentier-2026" est acceptée sur un autre appareil
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, mot de passe `Sentier-2026` |
| Nouveau mot de passe | `Sentier-2026` (12 caractères), identique à l'actuel |
| Longueur minimale | 8 caractères |
| Autre appareil | sans session avant la connexion |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Longueur du nouveau mot de passe | 12 : conforme | 12 ≥ 8 |
| Changement | accepté | mot de passe actuel correct et nouveau mot de passe conforme |
| Connexion avec `Sentier-2026` | acceptée | le mot de passe choisi est le même |

## Ce que ce cas ne vérifie pas

- un nouveau mot de passe différent, couvert par `CASE-AUTH-55` ;
- un nouveau mot de passe non conforme, couvert par `CASE-AUTH-57` ;
- la réutilisation d'un mot de passe plus ancien : aucune interdiction n'est prévue ;
- un nouveau mot de passe identique lors d'une réinitialisation, que ce cas limite ne vise pas.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_68_nouveau_mot_de_passe_identique_accepte`
**Fichier :** server/tests/tests-integration/auth/case-auth-68.test.ts

## Revue du test automatisé

- [ ] Le mot de passe actuel et le nouveau sont exactement les mêmes.
- [ ] Le test vérifie que le changement lui-même est accepté, et pas seulement que la connexion fonctionne ensuite.
- [ ] Le test se connecte ensuite depuis un client sans session.
- [ ] Le test échoue si un nouveau mot de passe identique à l'actuel est volontairement refusé.
- [ ] Le nom du test contient `CASE_AUTH_68`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
