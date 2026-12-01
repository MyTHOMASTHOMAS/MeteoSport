# CASE-GPX-01 — Un seul tracé validé à la fois, trajet choisi ou trajet conseillé

**Spécification :** `SPEC-GPX-01`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

L'utilisateur valide le trajet choisi ou, s'il est affiché, le trajet conseillé, et
c'est ce tracé-là qui sera téléchargé (`REQ-011`). Un seul tracé est validé à la fois :
le dernier validé remplace le précédent. Si cette règle casse, la montre peut recevoir
un autre parcours que celui que l'utilisateur a choisi, par exemple le trajet choisi
avec un sentier désactivé alors qu'il a retenu le trajet conseillé.

## Cas

```gherkin
Étant donné Julien connecté
Et une recherche « La Possession → Mafate » dont le trajet choisi emprunte S1 puis S2, ouverts, verdict favorable
Et aucun trajet conseillé affiché
Quand Julien valide le trajet choisi
Alors le trajet choisi est le tracé validé
Et le fichier téléchargé suit S1 puis S2

Étant donné une nouvelle recherche dont le trajet choisi emprunte S1 puis S2
Et S2 désactivé par sa règle « radier submersible »
Et un trajet conseillé affiché, qui emprunte S1 puis S3, ouverts, verdict favorable
Quand Julien valide le trajet choisi en confirmant son choix
Puis valide le trajet conseillé
Alors le trajet conseillé est le seul tracé validé
Et le fichier téléchargé suit S1 puis S3 et ne contient aucun point propre à S2

Étant donné une recherche « Roche Écrite » en aller-retour sur S5, ouvert, verdict favorable
Quand Julien valide le trajet choisi
Alors le tracé validé est la sortie entière, aller et retour
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re` |
| S1 | 3 points, de « La Possession » à la jonction J1 |
| S2 | 3 points, de J1 à « Mafate », point repère `S2-m` au milieu |
| S3 | 3 points, de J1 à « Mafate » par un autre versant, point repère `S3-m` au milieu |
| S5 | 4 points, de « Le Brûlé » à « Roche Écrite » |
| Heure de préparation (horloge du test) | 15/01/2027 à 06h00 (La Réunion) |
| Plafond de points, lu dans les paramètres du test | 500 (aucune simplification) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Tracés validés après la 1re validation | 1, trajet choisi | une seule validation |
| Points de la trace téléchargée (1re recherche) | 5 | 3 (S1) + 3 (S2) − 1 (J1 partagé) |
| Tracés validés après les deux validations de la 2e recherche | 1, trajet conseillé | le dernier remplace le précédent |
| Présence de `S2-m` dans le fichier du trajet conseillé | 0 | S2 n'appartient pas au trajet conseillé |
| Présence de `S3-m` dans le fichier du trajet conseillé | 1 | S3 appartient au trajet conseillé |
| Type de sortie du tracé validé « Roche Écrite » | aller-retour | la validation porte sur la sortie entière |

## Ce que ce cas ne vérifie pas

- la confirmation elle-même (rappel des alertes et du verdict), couverte par `CASE-GPX-03` ;
- l'annulation après une modification, couverte par `CASE-GPX-04` ;
- la forme de la trace aller-retour dans le fichier, couverte par `CASE-GPX-08` ;
- la fidélité de la trace au référentiel point par point, couverte par `CASE-GPX-07` ;
- l'affichage du tracé validé dans l'interface.

---

## Test automatisé

**Nom attendu :**
`test_CASE_GPX_01_un_seul_trace_valide_choisi_ou_conseille`
**Fichier :** server/tests/tests-integration/gpx/case-gpx-01.test.ts

## Revue du test automatisé

- [ ] Le test passe par les routes de validation et de téléchargement, avec la session de Julien.
- [ ] Le test reconnaît le tracé exporté par les points repères `S2-m` et `S3-m`, et non par un nom.
- [ ] Le test valide le trajet choisi puis le trajet conseillé dans la même session, sans nouvelle recherche entre les deux.
- [ ] Le test vérifie la sortie aller-retour dans l'issue de la validation, sans contrôler la forme du fichier.
- [ ] Le test échoue si la validation du trajet conseillé est volontairement ajoutée à côté de la précédente au lieu de la remplacer.
- [ ] Le test échoue si le téléchargement exporte volontairement le trajet choisi quel que soit le tracé validé.
- [ ] Le nom du test contient `CASE_GPX_01`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
