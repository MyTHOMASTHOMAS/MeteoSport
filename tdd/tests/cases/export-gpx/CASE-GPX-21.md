# CASE-GPX-21 — Session expirée : aucun fichier, tracé validé perdu

**Spécification :** `SPEC-GPX-02`
**Critère d'acceptation :** `AC-10`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Le téléchargement est réservé à un utilisateur connecté (`R-16`). Si la session a
expiré entre la validation et le téléchargement, aucun fichier n'est produit et
l'utilisateur est invité à se reconnecter. Le tracé validé n'est pas conservé au-delà
de la session (décision du 30/11/2026) : après reconnexion, il faut valider de nouveau.
Si cette règle casse, un appareil oublié permet de télécharger le parcours de son
propriétaire, ou un tracé validé avec des informations de la veille ressort après
reconnexion.

## Cas

```gherkin
Étant donné une durée d'inactivité fixée à 7 jours par les paramètres du test
Et Julien connecté sur les appareils A et B le 15/01/2027 à 10h00
Et le même tracé validé « La Possession → Mafate » sur A et sur B à 10h00
Et aucune activité sur ces deux appareils depuis cette heure
Quand A demande le fichier le 22/01/2027 à 09h59
Alors le fichier est remis
Quand B demande le fichier le 22/01/2027 à 10h01
Alors aucun fichier n'est remis
Et la réponse invite à se reconnecter
Quand Julien se reconnecte sur B et demande le fichier
Alors aucun fichier n'est remis
Et un message l'invite à valider un tracé
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re` |
| Durée d'inactivité, lue dans les paramètres | 7 jours (valeur proposée, à valider à la recette) |
| Validation sur A et sur B | 15/01/2027 à 10h00 (La Réunion) |
| Demande de A | 22/01/2027 à 09h59 |
| Demande de B | 22/01/2027 à 10h01 |
| Tracé validé | « La Possession → Mafate », aller simple |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Durée d'inactivité en minutes | 10 080 | 7 × 24 × 60 |
| Inactivité de A | 10 079 minutes : fichier remis | 10 080 − 1 (témoin) |
| Inactivité de B | 10 081 minutes : aucun fichier | 10 080 + 1 |
| Fichiers remis à B avant reconnexion | 0 | session expirée (`R-16`) |
| Fichiers remis à B après reconnexion | 0 | le tracé validé a disparu avec la session |

## Ce que ce cas ne vérifie pas

- la session expirée au moment de valider, couverte par `CASE-AUTH-14` (délégation de `SPEC-GPX-01`, cas limite 9) ;
- le mécanisme d'expiration lui-même et l'absence de données d'un autre compte, couverts par `CASE-AUTH-14` ;
- le retour de l'interface vers la connexion, couvert par `CASE-AUTH-74` ;
- la perte du tracé validé à la déconnexion, qui détruit la session comme l'expiration (`ADR-010`, point 2).

---

## Test automatisé

**Nom attendu :**
`test_CASE_GPX_21_session_expiree_aucun_fichier_trace_perdu`
**Fichier :** server/tests/tests-integration/gpx/case-gpx-21.test.ts

## Revue du test automatisé

- [ ] Le test utilise deux clients de test pour Julien, sans activité après la validation.
- [ ] Le test fait expirer la session comme le prévoit `ADR-011`, point 6 : colonne `expire` et heure de Node.js contrôlées, sans attente réelle.
- [ ] Le test lit la durée dans les paramètres et calcule les deux instants à partir de cette valeur.
- [ ] Le test se reconnecte avec le même client que B.
- [ ] Le test échoue si le contrôle de session est volontairement retiré de la route de téléchargement.
- [ ] Le test échoue si le tracé validé est volontairement rattaché au compte au lieu de la session.
- [ ] Le nom du test contient `CASE_GPX_21`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
