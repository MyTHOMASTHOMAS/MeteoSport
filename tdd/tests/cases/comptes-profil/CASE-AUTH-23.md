# CASE-AUTH-23 — Seuil et durée du blocage modifiables par paramétrage

**Spécification :** `SPEC-AUTH-04`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Le seuil et la durée du blocage peuvent changer sans modifier
l'application, par choix d'architecture de l'équipe, hors `REQ-115`. Si cette règle
casse, le paramétrage affiche des valeurs que l'application n'applique pas, et
chaque ajustement demande de modifier le code.

## Cas

```gherkin
Étant donné un compte non bloqué et sans échec pour chaque ligne
Et l'application relancée avec la configuration de la ligne
Quand les connexions de la ligne échouent le 15/01/2027 à 10h00
Et qu'une connexion avec le bon mot de passe est tentée à l'heure indiquée
Alors le résultat est celui de la ligne :
  | configuration | seuil | durée  | échecs | heure | résultat |
  | A             | 5     | 15 min | 3      | 10h00 | acceptée |
  | A             | 5     | 15 min | 5      | 10h05 | refusée  |
  | B             | 3     | 15 min | 3      | 10h00 | refusée  |
  | C             | 5     | 5 min  | 5      | 10h05 | acceptée |
```

## Données

| Élément | Valeur |
|---|---:|
| Compte, recréé pour chaque ligne | `julien@exemple.re`, mot de passe `Sentier-2026` |
| Mot de passe erroné | `Mauvais-2026` |
| Configuration A | 5 échecs, 15 minutes |
| Configuration B : seul le seuil change | 3 échecs, 15 minutes |
| Configuration C : seule la durée change | 5 échecs, 5 minutes |
| Prise en compte | application relancée avec la nouvelle configuration (`ADR-011`, point 14) |
| Horloge injectée au départ | 15/01/2027 à 10h00 (La Réunion) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| A, 3 échecs, 10h00 | acceptée | 3 < 5 : pas de blocage |
| A, 5 échecs, 10h05 | refusée | 5 = 5 : blocage jusqu'à 10h00 + 15 min = 10h15 |
| B, 3 échecs, 10h00 | refusée | 3 = 3 : blocage jusqu'à 10h15 |
| C, 5 échecs, 10h05 | acceptée | 5 = 5 : blocage jusqu'à 10h00 + 5 min = 10h05, levé à cette heure (`ADR-004`) |

## Ce que ce cas ne vérifie pas

- le fonctionnement complet du blocage, couvert par `CASE-AUTH-21` ;
- le refus d'une configuration invalide, couvert par `CASE-ARCH-17` ;
- la modification générale des paramètres, couverte par `CASE-ARCH-16` ;
- une modification sans relancer l'application, que `ADR-004` ne prévoit pas pour ces paramètres ;
- les valeurs retenues pour l'application, 5 échecs et 15 minutes, à valider à la recette selon `ADR-004`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_23_seuil_et_duree_blocage_parametrables`
**Fichier :** server/tests/tests-integration/auth/case-auth-23.test.ts

## Revue du test automatisé

- [ ] Le test recrée l'application avec chaque configuration, sans modifier son code.
- [ ] Le test utilise un compte sans échec pour chaque ligne.
- [ ] Entre A et B, seul le seuil change ; entre A et C, seule la durée change.
- [ ] Le test avance l'horloge injectée, sans attente réelle.
- [ ] Le test échoue si le seuil ou la durée est volontairement écrit en dur dans le code.
- [ ] Le nom du test contient `CASE_AUTH_23`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
