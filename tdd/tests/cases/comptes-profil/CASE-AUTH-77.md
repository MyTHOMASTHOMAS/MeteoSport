# CASE-AUTH-77 — Majuscules ignorées dans l'identifiant

**Spécification :** `SPEC-AUTH-01`
**Critère d'acceptation :** aucun AC dédié ; décision du 01/12/2026 (`P-11`), rattachée à `AC-4` (et à `SPEC-AUTH-02` `AC-1`, `SPEC-AUTH-03` `AC-1` et `SPEC-AUTH-04` `AC-2`)
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Les majuscules ne changent pas le compte désigné par une adresse
électronique. Si cette règle casse, une personne peut créer deux comptes avec la
même adresse, ne plus pouvoir se connecter à cause d'une majuscule, ou contourner le
blocage en changeant la façon d'écrire son adresse.

## Cas

```gherkin
Étant donné un seuil de 5 échecs, un blocage de 15 minutes et l'horloge injectée fixe
Et aucun compte enregistré

# Inscription, connexion et réinitialisation
Quand Julien s'inscrit avec "Julien@Exemple.RE" et le mot de passe "Sentier-2026"
Alors son identifiant enregistré est "julien@exemple.re"
Quand une autre inscription valide utilise "JULIEN@EXEMPLE.RE"
Alors elle est refusée, car l'identifiant est indisponible
Et il existe toujours un seul compte avec cette adresse
Quand une connexion est faite avec "jULIEN@exemple.re" et "Sentier-2026"
Alors elle est acceptée et ouvre le compte de Julien
Quand une réinitialisation est demandée pour "JULIEN@exemple.RE"
Alors un seul courriel est envoyé, à "julien@exemple.re"
Quand Julien choisit "Lagon-2027" avec le lien reçu
Alors une connexion avec "Julien@exemple.re" et "Lagon-2027" est acceptée

# Blocage
Étant donné Sarah, inscrite avec "sarah@exemple.re" et le mot de passe "Mafate-2025"
Quand 3 connexions échouent avec "SARAH@exemple.re", puis 2 avec "Sarah@Exemple.re"
Alors une connexion avec "sarah@exemple.re" et "Mafate-2025" est refusée
```

## Données

| Élément | Valeur |
|---|---:|
| Adresse enregistrée pour Julien | `julien@exemple.re` |
| Autres écritures de cette adresse | `Julien@Exemple.RE`, `JULIEN@EXEMPLE.RE`, `jULIEN@exemple.re`, `JULIEN@exemple.RE` et `Julien@exemple.re` |
| Mots de passe de Julien | `Sentier-2026`, puis `Lagon-2027` |
| Compte de Sarah | `sarah@exemple.re`, mot de passe `Mafate-2025` |
| Autres écritures de l'adresse de Sarah | `SARAH@exemple.re` et `Sarah@Exemple.re` |
| Mot de passe erroné | `Mauvais-2026` |
| Seuil de blocage, lu dans les paramètres | 5 échecs consécutifs |
| Durée du blocage, lue dans les paramètres | 15 minutes |
| Horloge injectée | 15/01/2027 à 10h00 (La Réunion), fixe |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Comptes avec l'adresse de Julien | 1 | 1 + 0 : la seconde inscription est refusée |
| Identifiant enregistré | `julien@exemple.re` | adresse convertie en minuscules |
| Connexions de Julien avec une autre écriture | 2 sur 2 acceptées | 1 avant + 1 après la réinitialisation |
| Courriels de réinitialisation | 1 | 1 demande × 1 lien |
| Échecs de Sarah | 5 : compte bloqué | 3 + 2 = 5, même compteur pour les deux écritures |
| Échecs de Sarah si chaque écriture avait son propre compteur | 3 et 2 : pas de blocage | 3 < 5 et 2 < 5 |
| Connexion de Sarah avec le bon mot de passe | refusée | 0 minute écoulée < 15 : compte encore bloqué |

## Ce que ce cas ne vérifie pas

- l'inscription avec un identifiant existant écrit de la même façon, couverte par `CASE-AUTH-04` ;
- la connexion, la réinitialisation et le blocage sans différence de majuscules, couverts par `CASE-AUTH-09`, `CASE-AUTH-15` et `CASE-AUTH-21` ;
- les espaces, les lettres accentuées et les alias d'adresse, que la décision ne traite pas ;
- les majuscules dans le mot de passe : elles restent prises en compte.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_77_majuscules_ignorees_dans_identifiant`
**Fichier :** server/tests/tests-integration/auth/case-auth-77.test.ts

## Revue du test automatisé

- [ ] Le test utilise les fonctions de l'application, sans convertir lui-même les adresses en minuscules.
- [ ] Le test vérifie l'identifiant de Julien enregistré en base après son inscription.
- [ ] La seconde inscription est valide, sauf pour l'identifiant déjà utilisé.
- [ ] Chaque connexion utilise un client sans session, et le test vérifie que les connexions acceptées ouvrent le compte de Julien.
- [ ] Le test vérifie le destinataire du courriel, puis utilise le lien reçu.
- [ ] Le test lit le seuil dans les paramètres et répartit les échecs de Sarah entre deux écritures de son adresse.
- [ ] Le test échoue si la conversion en minuscules est volontairement supprimée de l'inscription, de la connexion ou de la réinitialisation.
- [ ] Le test échoue si les échecs sont volontairement comptés séparément selon les majuscules.
- [ ] Le nom du test contient `CASE_AUTH_77`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
