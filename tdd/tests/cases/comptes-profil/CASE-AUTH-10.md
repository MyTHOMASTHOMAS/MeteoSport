# CASE-AUTH-10 — Même refus de connexion pour les trois causes

**Spécification :** `SPEC-AUTH-02`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Un identifiant inconnu, un mot de passe erroné et un compte bloqué donnent
le même message neutre. Si cette règle casse, une personne extérieure peut savoir
qu'un compte existe ou qu'il est bloqué en comparant les réponses.

## Cas

```gherkin
Étant donné un compte non bloqué "julien@exemple.re" avec le mot de passe "Sentier-2026"
Et un compte "sarah@exemple.re" avec le mot de passe "Lagon-2027"
Et le compte "sarah@exemple.re" bloqué par 5 échecs consécutifs
Et aucun compte "inconnu@exemple.re"
Quand chacun des trois essais de connexion est fait depuis un appareil sans session :
  | cause               | identifiant        | mot de passe  |
  | identifiant inconnu | inconnu@exemple.re | Sentier-2026  |
  | mot de passe erroné | julien@exemple.re  | Mauvais-2026  |
  | compte bloqué       | sarah@exemple.re   | Lagon-2027    |
Alors les trois essais sont refusés avec le même message neutre
Et rien d'autre dans les réponses ne permet de distinguer les trois causes
Et aucun des trois appareils n'est connecté
```

## Données

| Élément | Valeur |
|---|---:|
| Compte non bloqué | `julien@exemple.re`, mot de passe `Sentier-2026`, 0 échec |
| Compte bloqué | `sarah@exemple.re`, mot de passe `Lagon-2027` |
| Identifiant inconnu | `inconnu@exemple.re` |
| Mot de passe erroné | `Mauvais-2026` |
| Seuil de blocage, lu dans les paramètres | 5 échecs |
| Durée du blocage, lue dans les paramètres | 15 minutes |
| Horloge injectée | 15/01/2027 à 10h00 (La Réunion), fixe |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Échecs qui bloquent `sarah@exemple.re` | 5 | seuil paramétré |
| Temps écoulé depuis le blocage | 0 minute | horloge fixe : 0 < 15, le compte est encore bloqué |
| Réponses différentes | 1 | 3 essais, une seule réponse commune |
| Appareils connectés | 0 sur 3 | les trois essais sont refusés |

## Ce que ce cas ne vérifie pas

- le message du premier échec jusqu'au blocage, les essais répétés sur un identifiant inconnu et le hachage factice, couverts par `CASE-AUTH-26` ;
- le seuil, la durée et la fin du blocage, couverts par `CASE-AUTH-21` ;
- la neutralité de la demande de réinitialisation, couverte par `CASE-AUTH-16` ;
- le temps de réponse, qui n'est pas mesuré (`ADR-011`, point 20) ;
- la formulation exacte du message et le code de réponse : la fiche demande seulement qu'ils soient identiques.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_10_meme_message_pour_trois_causes_de_refus`
**Fichier :** server/tests/tests-integration/auth/case-auth-10.test.ts

## Revue du test automatisé

- [ ] Le test bloque le compte de Sarah avec de vrais échecs, en lisant le seuil dans les paramètres.
- [ ] L'essai sur le compte bloqué utilise le bon mot de passe.
- [ ] Le test essaie une seule fois chaque cause, depuis trois clients sans session.
- [ ] Le test compare le code, tout le contenu et les en-têtes, sauf ceux qui varient à chaque réponse, comme la date.
- [ ] Le test vérifie que le message n'est pas vide et qu'aucun client n'est connecté.
- [ ] Le test échoue si une réponse propre au compte bloqué ou à l'identifiant inconnu est volontairement ajoutée au code.
- [ ] Le nom du test contient `CASE_AUTH_10`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
