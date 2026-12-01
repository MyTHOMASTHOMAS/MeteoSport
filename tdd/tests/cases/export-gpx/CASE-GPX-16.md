# CASE-GPX-16 — Fichiers des jeux de référence conformes au schéma GPX 1.1

**Spécification :** `SPEC-GPX-03`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Un fichier qui ne respecte pas le format standard peut être refusé par la montre, ou
importé à moitié (`REQ-110`). L'équipe a retenu GPX 1.1 (décision du 30/11/2026) et
contrôle chaque fichier contre son schéma public. Ce cas fait produire un fichier pour
chaque situation difficile connue et vérifie qu'aucun ne s'écarte du schéma. Si cette
règle casse, l'utilisateur découvre au départ du sentier que sa montre n'affiche rien.

## Cas

```gherkin
Étant donné le schéma XSD GPX 1.1 versionné dans le dépôt
Et les 11 jeux de référence ci-dessous
  | n° | jeu                                                         |
  | 1  | La Possession → Mafate, aller simple                        |
  | 2  | La Possession → Mafate, aller-retour                        |
  | 3  | Roche Écrite, aller simple                                  |
  | 4  | Roche Écrite, aller-retour                                  |
  | 5  | Piton des Neiges, aller simple                              |
  | 6  | Piton des Neiges, aller-retour                              |
  | 7  | trace d'environ 50 km, simplifiée sous le plafond de points |
  | 8  | noms accentués et caractères spéciaux                       |
  | 9  | point sans altitude                                         |
  | 10 | parcours sans point d'eau                                   |
  | 11 | source des points d'eau indisponible                        |
Quand le fichier de chaque jeu est produit puis contrôlé avec le validateur xmllint-wasm
Alors aucun écart au schéma n'est relevé
Et chaque fichier déclare la version 1.1, l'espace de noms GPX 1.1 et l'encodage UTF-8
```

## Données

| Élément | Valeur |
|---|---:|
| Schéma | XSD GPX 1.1 publié par Topografix, copié dans le dépôt (`ADR-011`, point 16 ; emplacement à confirmer, sommaire § 4) |
| Validateur | `xmllint-wasm` (`ADR-010`, option V1) |
| Jeux de référence | `server/tests/jeux-reference/gpx/` |
| Horloge injectée | 15/01/2027 à 02h00 UTC |
| Plafond de points du jeu 7 | lu dans les paramètres du test, inférieur au nombre de points de la trace |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Fichiers produits | 11 | un par jeu |
| Écarts au schéma | 0 sur 11 | GPX 1.1 respecté |
| Attribut `version` | `1.1` | 11 sur 11 |
| Espace de noms | `http://www.topografix.com/GPX/1/1` | 11 sur 11 |
| Encodage déclaré | UTF-8 | 11 sur 11 |
| Fichier du jeu 9 conforme sans altitude sur un point | oui | l'altitude est facultative dans le format (cas limite 5) |

## Ce que ce cas ne vérifie pas

- le refus d'un fichier non conforme, et la preuve que le validateur n'accepte pas tout, couverts par `CASE-GPX-20` ;
- le contenu de chaque fichier, couvert par `CASE-GPX-07` à `CASE-GPX-12` ;
- la restitution des noms à l'import, couverte par `CASE-GPX-17` et `CASE-GPX-18` ;
- l'import sur les appareils de test, couvert par `CASE-GPX-18`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_GPX_16_fichiers_conformes_schema_gpx_1_1`
**Fichier :** server/tests/tests-unitaires/gpx/case-gpx-16.test.ts

## Revue du test automatisé

- [ ] Le test lit le schéma dans le dépôt, sans téléchargement.
- [ ] Le test produit chaque fichier par la même chaîne que la production (document, écriture XML, validation), avec l'horloge injectée.
- [ ] Le test fait un test par jeu (`test.each`) et affiche les écarts relevés en cas d'échec.
- [ ] Le test vérifie la version, l'espace de noms et l'encodage dans chaque fichier.
- [ ] Le test échoue si l'espace de noms GPX 1.0 est volontairement utilisé.
- [ ] Le nom du test contient `CASE_GPX_16`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
