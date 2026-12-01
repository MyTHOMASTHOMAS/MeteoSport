# CASE-GPX-17 — Noms accentués et caractères spéciaux restitués sans altération

**Spécification :** `SPEC-GPX-03`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Les noms de lieux de La Réunion sont pleins d'accents (« Roche Écrite », « Îlet à
Cordes ») et certains contiennent des caractères réservés du format XML. Ils doivent
être échappés là où le format l'exige et restitués à l'identique (`REQ-110`). Le texte
n'est jamais translittéré dans le contenu du fichier, seulement dans son nom
(`ADR-010`, point 7). Si cette règle casse, la montre affiche « Roche Ã‰crite », ou
le fichier devient invalide à cause d'un « & ».

## Cas

```gherkin
Étant donné un tracé validé de « Îlet à Cordes » à « Gîte "Bras <Rouge>" & l'Ancien »
Et un point d'eau « Source de l'Îlet »
Et un tracé validé « Roche Écrite » et un tracé validé « Piton des Neiges »
Quand le document de chaque tracé est produit et écrit en XML
Alors chaque fichier est conforme au schéma GPX 1.1
Et le fichier déclare l'encodage UTF-8
Et après lecture du XML, chaque nom est identique, caractère pour caractère, au nom d'origine
Et le texte brut du fichier ne contient aucun « & » ni « < » non échappé
Et aucun nom n'apparaît sous une forme sans accent dans le contenu
```

## Données

| Élément | Valeur |
|---|---:|
| Jeu de référence | `server/tests/jeux-reference/gpx/noms-accentues-caracteres-speciaux.json` |
| Départ | `Îlet à Cordes` |
| Arrivée | `Gîte "Bras <Rouge>" & l'Ancien` |
| Point d'eau | `Source de l'Îlet` |
| Autres parcours | `Roche Écrite`, `Piton des Neiges` |
| Caractères réservés présents | `&`, `<`, `>`, apostrophe, guillemet |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Fichiers conformes au schéma | 3 sur 3 | échappement correct |
| Noms identiques après lecture du XML | 5 sur 5 | départ, arrivée, point d'eau, « Roche Écrite », « Piton des Neiges » |
| `&` non suivis d'une entité dans le texte brut | 0 | `&` toujours échappé (cas limite 4) |
| `<` dans un texte d'élément | 0 | `<` toujours échappé |
| Occurrences de « Roche Ecrite », « Ilet a Cordes » ou « Gite » dans le contenu | 0 | pas de translittération dans le contenu |

## Ce que ce cas ne vérifie pas

- la translittération dans le nom du fichier, couverte par `CASE-GPX-10` ;
- l'affichage des noms sur les montres et GPS, vérifié dans les fiches de `CASE-GPX-18` ;
- la forme exacte de l'échappement (entité nommée ou numérique, apostrophe échappée ou non dans un texte), libre tant que le fichier est conforme et le nom restitué.

---

## Test automatisé

**Nom attendu :**
`test_CASE_GPX_17_noms_accentues_et_caracteres_speciaux_restitues`
**Fichier :** server/tests/tests-unitaires/gpx/case-gpx-17.test.ts

## Revue du test automatisé

- [ ] Le test passe par le moteur du document puis par l'écriture XML, comme en production.
- [ ] Le test relit le XML avec un analyseur standard et compare les noms à ceux du jeu.
- [ ] Le test lit le fichier en UTF-8 et vérifie la déclaration d'encodage.
- [ ] Le test valide chaque fichier contre le schéma.
- [ ] Le test échoue si l'échappement de `&` est volontairement retiré.
- [ ] Le test échoue si la translittération du nom du fichier est volontairement appliquée au contenu.
- [ ] Le nom du test contient `CASE_GPX_17`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
