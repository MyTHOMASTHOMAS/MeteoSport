# CASE-TRAIL-30 — Sans sentier désactivé : ni trajet conseillé ni message

**Spécification :** `SPEC-TRAIL-07`
**Critère d'acceptation :** `AC-5` ; cas limites 7 et 9
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Le trajet conseillé dépend seulement de la désactivation d'un sentier (`REQ-008`).
Un verdict « à risque », une alerte ou une vigilance ne suffit pas. Si cette règle
casse, l'application peut laisser croire qu'un sentier est désactivé, ou qu'une
alternative a été cherchée sans résultat.

## Cas

```gherkin
Étant donné « Roche Écrite », un parcours pilote disponible et conforme aux filtres
Et « H1 » hors panel, et « P1 » dans le panel
Et ces trajets choisis, testés séparément :
  | n° | sentiers et états    | autre information sur le trajet                |
  | 1  | P1 ouvert            | verdict « favorable »                          |
  | 2  | P1 ouvert            | verdict « à risque » à cause du vent           |
  | 3  | P1 ouvert            | vigilance officielle majeure, verdict « à risque » |
  | 4  | P1 ouvert            | alerte « travaux » en cours sur P1             |
  | 5  | H1 ouvert            | verdict « à risque » à cause du vent           |
  | 6  | H1 ouvert, P1 ouvert | verdict « favorable »                          |
  | 7  | P1 fermé             | verdict « à risque » à cause de la fermeture   |

Quand l'application détermine s'il faut un trajet conseillé
Alors les essais 1 à 6 ne donnent ni trajet conseillé ni message sur son absence
Et l'essai 7 donne « Roche Écrite » comme trajet conseillé
```

## Données

| Élément | Valeur |
|---|---:|
| `P1` | sur le parcours « La Possession → Mafate », mais pas sur « Roche Écrite » |
| « Roche Écrite » | tous ses sentiers sont ouverts, avec un verdict « favorable » ; aucune vigilance dans son secteur |
| « Piton des Neiges » | fermé |
| États | connus et à jour ; aucun forçage |
| Règles de sécurité | aucune règle déclenchée ou non évaluable |
| Vent des essais 2 et 5 | dépasse un seuil de la grille générale, mais aucune règle propre à un sentier |
| Verdict de l'essai 4 | « favorable » |
| Filtres | aller simple, dénivelé accepté de 1 000 m, respecté par « Roche Écrite » |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Sentiers désactivés dans les essais 1 à 6 | 0 | tous les sentiers sont ouverts et aucune règle n'est déclenchée |
| Trajets conseillés dans les essais 1 à 6 | 0 sur 6 | ni le verdict, ni la vigilance, ni l'alerte ne désactive un sentier |
| Messages sur l'absence d'un trajet conseillé | 0 sur 6 | aucun trajet conseillé n'est nécessaire |
| Essai 7 | « Roche Écrite » | `P1` est fermé et dans le panel |

## Ce que ce cas ne vérifie pas

- un état inconnu, une règle non évaluable ou une donnée jamais reçue, couverts par `CASE-TRAIL-36` ;
- les autres façons de déclencher un trajet conseillé, couvertes par `CASE-TRAIL-26` ;
- un sentier désactivé seulement hors panel, couvert par `CASE-TRAIL-29` ;
- la vigilance dans le secteur du trajet conseillé, couverte par `CASE-TRAIL-58` ;
- le calcul du verdict, couvert par `CASE-CALC-21` et `CASE-CALC-25` ;
- l'absence de message à l'écran, couverte par `CASE-TRAIL-73`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_30_sans_sentier_desactive_rien_a_conseiller`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-30.test.ts

## Revue du test automatisé

- [ ] Le test appelle le moteur avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] « Roche Écrite » peut être conseillé dans les sept essais.
- [ ] Le test fournit le verdict, la vigilance et l'alerte de chaque essai ; aucune de ces informations ne change l'état du sentier.
- [ ] Pour les essais 1 à 6, le test vérifie l'absence des deux messages possibles, et pas seulement du trajet.
- [ ] L'essai 5 prouve qu'un trajet hors panel sans sentier désactivé n'affiche aucun message.
- [ ] L'essai 7 prouve que le moteur peut proposer « Roche Écrite » avec les mêmes données générales.
- [ ] Le test échoue si un verdict « à risque » déclenche volontairement un trajet conseillé.
- [ ] Le test échoue si une vigilance ou une alerte déclenche volontairement un trajet conseillé.
- [ ] Le test échoue si tout trajet hors panel déclenche volontairement un message.
- [ ] Le nom du test contient `CASE_TRAIL_30`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
