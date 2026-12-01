# CASE-TRAIL-29 — Sentier désactivé hors panel : message d'indisponibilité

**Spécification :** `SPEC-TRAIL-07`
**Critère d'acceptation :** `AC-4` ; cas limite 6
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Si tous les sentiers désactivés sont hors du panel pilote, un message indique que
le trajet conseillé n'est pas disponible pour ce parcours (`REQ-008`). Pour un
trajet mixte, c'est une décision de l'équipe. Si cette règle casse, l'utilisateur
peut croire qu'aucun problème n'a été détecté, ou recevoir un trajet conseillé alors
qu'il ne devrait pas être calculé.

## Cas

```gherkin
Étant donné « Roche Écrite », un parcours pilote disponible et conforme aux filtres
Et « H1 » et « H2 » hors panel, et « P1 » dans le panel
Et ces trajets choisis, testés séparément :
  | n° | sentiers du trajet, avec leur état |
  | 1  | H1 fermé, H2 ouvert                |
  | 2  | H1 fermé, P1 ouvert                |
  | 3  | H1 fermé, H2 fermé                 |
  | 4  | H1 fermé, P1 fermé                 |

Quand l'application détermine s'il faut un trajet conseillé
Alors les résultats sont :
  | n° | trajet conseillé | message                                                   |
  | 1  | aucun            | trajet conseillé non disponible pour ce parcours          |
  | 2  | aucun            | trajet conseillé non disponible pour ce parcours          |
  | 3  | aucun            | trajet conseillé non disponible pour ce parcours          |
  | 4  | Roche Écrite     | aucun                                                     |
Et le trajet choisi n'est jamais modifié
```

## Données

| Élément | Valeur |
|---|---:|
| `P1` | sur le parcours « La Possession → Mafate », mais pas sur « Roche Écrite » |
| « Roche Écrite » | tous ses sentiers sont ouverts, avec un verdict « favorable » |
| « Piton des Neiges » | fermé |
| États | connus et à jour ; aucun forçage |
| Règles de sécurité | aucune règle déclenchée ou non évaluable |
| Filtres | aller simple, dénivelé accepté de 1 000 m, respecté par « Roche Écrite » |
| Alertes et vigilance | aucune |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Essais 1 à 3 | message, sans trajet conseillé | 1, 1 et 2 sentiers désactivés, tous hors panel |
| Essai 2 | message | `P1` est dans le panel, mais il est ouvert |
| Essai 4 | « Roche Écrite », sans message | un des deux sentiers désactivés, `P1`, est dans le panel |
| Trajets choisis modifiés | 0 sur 4 | les sentiers fermés y restent |

## Ce que ce cas ne vérifie pas

- les autres façons de déclencher un trajet conseillé, couvertes par `CASE-TRAIL-26` ;
- un trajet sans sentier désactivé, couvert par `CASE-TRAIL-30` ;
- l'absence de candidat pour un sentier du panel désactivé, couverte par `CASE-TRAIL-31` ;
- l'alerte sur chaque sentier fermé, couverte par `CASE-TRAIL-18` ;
- l'affichage du message, couvert par `CASE-TRAIL-73` ;
- la formulation exacte du message.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_29_sentier_desactive_hors_panel_message`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-29.test.ts

## Revue du test automatisé

- [ ] Le test appelle le moteur avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] « Roche Écrite » peut être conseillé dans les quatre essais : il n'est donc pas absent faute de candidat.
- [ ] Le test vérifie le type de message, sans comparer toute sa formulation.
- [ ] Le test distingue ce message de « aucun trajet conseillé disponible ».
- [ ] L'essai 2 prouve qu'un sentier ouvert du panel ne suffit pas à déclencher un trajet conseillé.
- [ ] L'essai 4 prouve que le message disparaît dès qu'un sentier désactivé est dans le panel.
- [ ] Le test vérifie que les sentiers du trajet choisi et leur ordre ne changent pas.
- [ ] Le test échoue si un trajet conseillé est volontairement calculé pour un sentier fermé hors panel.
- [ ] Le test échoue si tout trajet mixte est volontairement traité de la même façon.
- [ ] Le test échoue si le message est volontairement supprimé ou remplacé par celui d'absence de candidat.
- [ ] Le nom du test contient `CASE_TRAIL_29`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
