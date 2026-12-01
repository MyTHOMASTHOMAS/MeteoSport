# CASE-GPX-04 — Toute modification après validation annule la validation

**Spécification :** `SPEC-GPX-01`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Le fichier doit correspondre à ce que l'utilisateur a vu et accepté au moment de la
validation (`REQ-011`). Toute modification du trajet choisi, du trajet conseillé ou des
critères annule la validation, quel que soit le tracé validé : le trajet conseillé
dépend du trajet choisi et peut être recalculé (`SPEC-TRAIL-07`). Toute nouvelle recherche,
même aux mêmes critères, l'annule aussi (cas limite 11, décision d'équipe du 01/12/2026).
Si cette règle casse,
l'utilisateur télécharge un tracé validé pour une autre heure de départ ou un autre
parcours, avec des alertes et un verdict qui ne valent plus.

## Cas

```gherkin
Étant donné Julien connecté
Et chacune des situations ci-dessous, préparée dans une nouvelle session
  | n° | tracé validé     | action faite ensuite                                         |
  | 1  | trajet choisi    | ajustement du trajet choisi (S2 remplacé par S3)             |
  | 2  | trajet conseillé | ajustement du trajet choisi (S1 remplacé par S6)             |
  | 3  | trajet choisi    | heure de départ changée de 06h00 à 07h00                     |
  | 4  | trajet conseillé | heure de départ changée de 06h00 à 07h00                     |
  | 5  | trajet choisi    | aller simple remplacé par aller-retour                       |
  | 6  | trajet choisi    | nouvelle recherche avec les mêmes critères                   |
  | 7  | trajet choisi    | suggestion de trace par distance                             |
  | 8  | trajet choisi    | consultation du profil puis de la page du sentier S1          |
Quand Julien demande le fichier .gpx
Alors aucun fichier n'est remis pour les situations 1 à 7
Et un message l'invite à valider un tracé
Et le fichier est remis pour la situation 8
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re` |
| Recherche validée | « La Possession → Mafate », départ le 16/01/2027 à 06h00, aller simple |
| Trajet choisi (situations 1, 3, 5, 6, 7 et 8) | S1 puis S2, ouverts, verdict favorable |
| Trajet conseillé (situations 2 et 4) | S1 puis S3, ouverts, verdict favorable, affiché parce que S2 est désactivé dans ces deux situations |
| Heure de la validation | 15/01/2027 à 20h00 (La Réunion) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Validations annulées | 7 sur 8 | situations 1 à 7 : trajet, critère ou nouvelle recherche |
| Validations annulées alors que le trajet conseillé validé n'a pas été touché | 2 sur 2 | situations 2 et 4 : le trajet conseillé dépend du trajet choisi et des critères |
| Validation annulée par une recherche aux mêmes critères | 1 | situation 6 : cas limite 11 |
| Validations conservées | 1 sur 8 | situation 8 : consultations sans modification |
| Fichiers remis | 1 sur 8 | seule la situation 8 garde un tracé validé |

## Ce que ce cas ne vérifie pas

- le refus du téléchargement sans tracé validé pour une autre cause, couvert par `CASE-GPX-02` ;
- un changement d'état d'un sentier ou du verdict, couvert par `CASE-GPX-06` et `CASE-GPX-14` ;
- le recalcul du trajet conseillé lui-même, couvert par le domaine `TRAIL` (`SPEC-TRAIL-07`) ;
- l'ajustement direct du trajet conseillé, impossible en v1 (`SPEC-TRAIL-07`) ;
- l'indicateur « tracé validé » vidé côté navigateur (`signature-web-etat.md`), sans critère distinct dans la spec.

---

## Test automatisé

**Nom attendu :**
`test_CASE_GPX_04_modification_apres_validation_annule`
**Fichier :** server/tests/tests-integration/gpx/case-gpx-04.test.ts

## Revue du test automatisé

- [ ] Le test fait chaque modification par la route `TRAIL` correspondante, comme l'interface, et non en modifiant la session.
- [ ] Le test vérifie qu'un tracé était bien téléchargeable juste avant chaque action.
- [ ] Le test garde la situation 8 comme témoin : des requêtes sans modification n'annulent rien.
- [ ] Le test échoue si l'annulation est volontairement limitée au cas où le tracé validé est le trajet choisi.
- [ ] Le test échoue si le changement d'heure de départ volontairement n'annule plus la validation.
- [ ] Le test échoue si toute requête volontairement annule la validation (situation 8).
- [ ] Le nom du test contient `CASE_GPX_04`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
