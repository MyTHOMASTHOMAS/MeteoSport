# CASE-GPX-20 — Un fichier non conforme au schéma n'est jamais remis

**Spécification :** `SPEC-GPX-03`
**Critère d'acceptation :** `AC-5`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Chaque fichier est contrôlé contre le schéma GPX 1.1 avant d'être remis (décision du
30/11/2026). En zone sans réseau, un fichier inutilisable est pire qu'aucun fichier :
l'utilisateur part en croyant être guidé. Un fichier non conforme n'est donc jamais
remis, même en partie, et un message signale l'erreur. Ce cas prouve aussi que le
validateur refuse bien un fichier invalide. Si cette règle casse, une erreur
d'écriture XML passe jusqu'à la montre.

## Cas

```gherkin
Étant donné le validateur xmllint-wasm et le schéma GPX 1.1 du dépôt
Quand le validateur contrôle un document GPX conforme
Alors il ne relève aucun écart
Quand le validateur contrôle le même document dont un point de trace n'a pas d'attribut « lat »
Alors il relève au moins un écart

Étant donné l'application démarrée avec une écriture XML de test qui retire l'attribut « lat » du premier point de trace
Et le vrai validateur
Et Julien connecté avec un tracé validé « La Possession → Mafate »
Quand Julien télécharge le fichier
Alors aucun fichier n'est remis, ni complet ni partiel
Et la réponse porte un message d'erreur
Et le journal contient l'écart relevé, avec le parcours concerné
Quand l'application est démarrée avec la vraie écriture XML et que Julien télécharge de nouveau après une nouvelle validation
Alors le fichier est remis
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re` |
| Tracé validé | « La Possession → Mafate », aller simple |
| Défaut introduit | attribut `lat` absent du premier `trkpt` (obligatoire dans le schéma) |
| Écriture XML de test | double du port d'écriture GPX (`SRV-TYP-012`), injecté par `creerApplication` |
| Validateur | vrai `xmllint-wasm` |
| Journal | journaliseur de test, en mémoire |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Écarts relevés sur le document conforme | 0 | témoin du validateur |
| Écarts relevés sur le document sans `lat` | ≥ 1 | `lat` est obligatoire sur `trkpt` |
| Réponses avec un en-tête de pièce jointe ou du contenu GPX | 0 | aucun fichier remis (`ADR-010`, point 15) |
| Réponses avec un message non vide | 1 | message d'erreur à l'utilisateur |
| Entrées de journal signalant l'écart | ≥ 1 | `ADR-010`, point 13 |
| Fichiers remis avec la vraie écriture XML | 1 | témoin de la chaîne complète |

## Ce que ce cas ne vérifie pas

- la conformité des fichiers des jeux de référence, couverte par `CASE-GPX-16` ;
- la perte de connexion côté navigateur, couverte par `CASE-GPX-13` ;
- le message affiché par l'interface (maquette `ECR-TRAIL-05`) ;
- le code de la réponse, non fixé par les signatures (sommaire, § 4) ;
- le contenu des réponses d'erreur en général, couvert par `CASE-ARCH-15`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_GPX_20_fichier_non_conforme_jamais_remis`
**Fichier :** server/tests/tests-integration/gpx/case-gpx-20.test.ts

## Revue du test automatisé

- [ ] Le test utilise le vrai validateur et le vrai schéma ; seule l'écriture XML est remplacée.
- [ ] Le test contrôle d'abord le validateur seul sur un document conforme et sur un document sans `lat`.
- [ ] Le test vérifie l'absence d'en-tête `Content-Disposition: attachment` et de toute balise `<gpx` dans la réponse.
- [ ] Le test lit le journal de test pour trouver l'écart.
- [ ] Le test garde le téléchargement avec la vraie écriture XML comme témoin.
- [ ] Le test échoue si la validation est volontairement retirée avant l'envoi.
- [ ] Le test échoue si le fichier est volontairement envoyé au fil de son écriture, avant la validation.
- [ ] Le nom du test contient `CASE_GPX_20`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
