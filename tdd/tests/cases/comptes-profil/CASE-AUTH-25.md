# CASE-AUTH-25 — Aucun mot de passe dans les réponses, courriels et journaux

**Spécification :** `SPEC-AUTH-04`
**Critère d'acceptation :** `AC-6`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Aucun mot de passe ne doit apparaître dans un affichage ou un journal
(`REQ-114`). Les journaux peuvent être lus ou copiés par d'autres personnes : ils ne
doivent contenir aucun secret donnant accès au compte (`ADR-004`). Les erreurs sont
incluses, car elles peuvent recopier les données reçues.

## Cas

```gherkin
Étant donné les journaux enregistrés en mémoire au niveau le plus détaillé
Et un service de courriel en mémoire
Quand on effectue dans l'ordre, pour Julien :
  | opération                                       | mots de passe envoyés     | résultat  |
  | inscription avec un mot de passe trop court     | Court-7                   | refusée   |
  | inscription                                     | Sentier-2026              | acceptée  |
  | connexion                                       | Mauvais-2026              | refusée   |
  | connexion                                       | Sentier-2026              | acceptée  |
  | réinitialisation, avec le lien reçu             | Lagon-2027                | acceptée  |
  | connexion avec une demande JSON mal formée      | Fuite-2029                | refusée   |
  | changement depuis une session ouverte           | Lagon-2027 et Volcan-2028 | acceptée  |
  | suppression du compte                           | Mauvais-2026              | refusée   |
  | consultation du profil                          | aucun                     | acceptée  |
Alors aucune réponse ni aucun courriel ne contient un mot de passe ou un haché
Et aucun journal ne contient un mot de passe, un haché, le jeton du lien ou un identifiant de session
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re` |
| Mots de passe cherchés | `Court-7`, `Sentier-2026`, `Mauvais-2026`, `Lagon-2027`, `Fuite-2029`, `Volcan-2028` |
| Hachés cherchés | ceux de `Sentier-2026`, `Lagon-2027` et `Volcan-2028`, lus en base après leur enregistrement |
| Jeton cherché dans les journaux | jeton du lien reçu par courriel |
| Identifiants de session cherchés dans les journaux | S identifiants, lus dans les cookies reçus |
| Formes cherchées | texte brut et texte encodé pour une adresse web |
| Niveau des journaux | le plus détaillé |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Opérations effectuées | 9 | 5 acceptées + 4 refusées |
| Mots de passe ou hachés dans les réponses et les courriels | 0 | 6 mots de passe + 3 hachés = 9 valeurs cherchées |
| Secrets dans les journaux | 0 | 6 mots de passe + 3 hachés + 1 jeton + S sessions = 10 + S valeurs cherchées |
| Lignes de journal enregistrées | au moins 1 | un journal vide ne prouverait rien |

## Ce que ce cas ne vérifie pas

- le contenu de l'export, couvert par `CASE-AUTH-42` ;
- la conservation des mots de passe en base, couverte par `CASE-AUTH-20` ;
- le jeton dans le courriel et l'identifiant de session dans le cookie, nécessaires à leur fonctionnement ;
- un message écrit hors du journaliseur, que le contrôle de code d'`ADR-012` interdit ;
- l'affichage du mot de passe pendant sa saisie, avec le bouton 👁 des maquettes : voir `P-16` dans le [sommaire](./sommaire.md).

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_25_aucun_secret_dans_reponses_courriels_et_journaux`
**Fichier :** server/tests/tests-integration/auth/case-auth-25.test.ts

## Revue du test automatisé

- [ ] Le test effectue les neuf opérations et vérifie le résultat de chacune.
- [ ] Le test règle les journaux au niveau le plus détaillé et vérifie qu'ils ne sont pas vides.
- [ ] Le test lit les trois hachés, le jeton et les identifiants de session réels.
- [ ] Dans les réponses, le test vérifie le contenu et les en-têtes ; dans les courriels, l'objet et le texte.
- [ ] Le test cherche toutes les valeurs en texte brut et encodées pour une adresse web.
- [ ] La demande mal formée contient vraiment `Fuite-2029` et provoque une erreur de lecture.
- [ ] Le test échoue si le contenu des demandes, y compris mal formées, est volontairement ajouté aux journaux sans masquage.
- [ ] Le test échoue si le haché est volontairement ajouté à la réponse du profil.
- [ ] Le nom du test contient `CASE_AUTH_25`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
