# CASE-AUTH-53 — Session ouverte conservée pendant le blocage

**Spécification :** `SPEC-AUTH-04`
**Critère d'acceptation :** `AC-8`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Le blocage refuse les nouvelles connexions, mais ne ferme pas les
sessions déjà ouvertes, par décision de l'équipe. Si cette règle casse, une personne
extérieure peut déconnecter le titulaire en échouant volontairement plusieurs fois,
ou se connecter malgré le blocage.

## Cas

```gherkin
Étant donné un seuil de 5 échecs et un blocage de 15 minutes
Et l'utilisateur "julien@exemple.re" connecté sur l'appareil A
Et les appareils B et C sans session
Quand 5 connexions de Julien échouent sur B le 15/01/2027 à 10h00
Alors A peut consulter le profil de Julien à 10h01
Quand une connexion est tentée sur C avec le bon mot de passe à 10h01
Alors cette connexion est refusée et C n'est pas connecté
Et A peut encore consulter le profil de Julien, sans s'être reconnecté
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, mot de passe `Sentier-2026` |
| VMA de Julien | 17,3 km/h |
| Mot de passe erroné | `Mauvais-2026` |
| Seuil de blocage, lu dans les paramètres | 5 échecs consécutifs |
| Durée du blocage, lue dans les paramètres | 15 minutes |
| Appareil A | connecté avant les échecs |
| Appareils B et C | sans session : échecs sur B, nouvelle connexion sur C |
| Début du blocage | 15/01/2027 à 10h00 (La Réunion) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Fin normale du blocage | 10h15 | 10h00 + 15 minutes |
| Connexion sur C à 10h01 | refusée | 10h01 < 10h15 : compte encore bloqué |
| Consultations du profil sur A | 2 sur 2 acceptées | une avant et une après le refus sur C |
| VMA lue sur A | 17,3 km/h les deux fois | la session donne toujours accès au compte de Julien |
| Appareils connectés à la fin | 1 sur 3 | A reste connecté ; B et C ne le sont pas |

## Ce que ce cas ne vérifie pas

- la suppression du compte pendant le blocage, couverte par `CASE-AUTH-60` ;
- le changement de mot de passe pendant le blocage, couvert par `CASE-AUTH-61` ;
- la fin du blocage, couverte par `CASE-AUTH-21` ;
- l'expiration normale d'une session, couverte par `CASE-AUTH-14` ;
- les calculs pendant le blocage (cas limite 7) : le test vérifie l'accès avec la consultation du profil, sans lancer de calcul.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_53_session_ouverte_conservee_pendant_blocage`
**Fichier :** server/tests/tests-integration/auth/case-auth-53.test.ts

## Revue du test automatisé

- [ ] A se connecte avant les échecs et garde la même session jusqu'à la fin.
- [ ] Le test bloque le compte avec de vrais échecs sur B, en lisant le seuil dans les paramètres.
- [ ] Le test utilise le bon mot de passe sur C et vérifie que la connexion est refusée.
- [ ] Le test consulte le profil sur A avant et après le refus sur C.
- [ ] Le test vérifie la VMA à chaque consultation, et pas seulement l'état de session.
- [ ] Le test échoue si le blocage ferme volontairement les sessions ouvertes.
- [ ] Le test échoue si une nouvelle connexion est volontairement acceptée pendant le blocage.
- [ ] Le nom du test contient `CASE_AUTH_53`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
