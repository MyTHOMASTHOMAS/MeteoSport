# CASE-TRAIL-77 — Arrivée tardive affichée sans bloquer l'utilisateur

**Spécification :** `SPEC-TRAIL-01`
**Critère d'acceptation :** aucun AC dédié ; cas limite 8 (interface)
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

L'écran signale une arrivée après minuit, hors du cadre d'une sortie à la journée
(`REQ-002`, `R-18`). Par décision de l'équipe, il signale aussi une arrivée après le
coucher du soleil. Si cette règle casse, l'utilisateur peut partir sans savoir
qu'il terminera de nuit. Le message ne bloque pas le trajet choisi.

## Cas

```gherkin
Étant donné un utilisateur connecté
Et ces réponses du serveur, affichées l'une après l'autre :
  | n° | arrivée estimée          | signalement reçu           |
  | 1  | le 15/01/2027 à 20h00    | après le coucher du soleil |
  | 2  | le 16/01/2027 à 01h00    | après minuit               |
  | 3  | le 15/01/2027 à 17h00    | aucun                      |

Quand chaque trajet choisi est affiché
Alors les heures d'arrivée et les messages affichés sont :
  | n° | arrivée affichée         | message sur l'arrivée                         |
  | 1  | 20h00                    | arrivée après le coucher du soleil            |
  | 2  | 01h00, le 16/01/2027     | arrivée après minuit, hors sortie à la journée |
  | 3  | 17h00                    | aucun                                         |
Et le trajet choisi reste affiché avec ses résultats dans les trois cas
Et l'utilisateur peut toujours choisir de le valider
Et aucune confirmation n'est demandée pour afficher le trajet
```

## Données

| Élément | Valeur |
|---|---:|
| Réponses du serveur | simulées, avec les heures d'arrivée en UTC et les signalements du tableau |
| Fuseau du test | UTC |
| Heures du tableau | à La Réunion (UTC+4) |
| Trajet choisi | le même sentier ouvert de 15 km, parcouru en 3 heures |
| Verdict | « favorable » dans les trois réponses |
| Trajet conseillé, alertes et vigilance | aucun |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Arrivée de la réponse 1 en UTC | 16h00, le 15/01/2027 | 20h00 − 4 h |
| Arrivée de la réponse 2 en UTC | 21h00, le 15/01/2027 | 01h00 le 16/01 − 4 h : la date UTC est celle de la veille |
| Arrivée de la réponse 3 en UTC | 13h00, le 15/01/2027 | 17h00 − 4 h |
| Messages sur l'arrivée | 1, 1 et 0 | un par signalement reçu |
| Trajets choisis affichés | 3 sur 3 | le message ne bloque pas |
| Actions de validation disponibles | 3 sur 3 | l'utilisateur peut toujours valider son trajet |

## Ce que ce cas ne vérifie pas

- la détection de l'arrivée tardive, couverte par `CASE-CALC-04` et `CASE-TRAIL-61` ;
- les deux signalements dans une même réponse : la spec ne précise pas s'ils doivent être affichés ensemble ;
- le signalement d'un trajet conseillé, que `SPEC-TRAIL-01` ne précise pas ;
- l'affichage du verdict, couvert par `CASE-TRAIL-60` ;
- la confirmation au moment de valider un trajet, couverte par `CASE-GPX-03` ;
- la formulation exacte des messages, les couleurs et les icônes.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_77_arrivee_tardive_affichee_sans_bloquer`
**Fichier :** web/tests/tests-composants/trail/case-trail-77.test.tsx

## Revue du test automatisé

- [ ] Le test s'exécute en UTC et affiche les trois réponses dans l'ordre, sans recharger entièrement l'application.
- [ ] L'écran utilise les signalements reçus ; le test ne fournit pas l'heure du coucher du soleil.
- [ ] Le test vérifie les heures à La Réunion et la date du 16/01/2027 pour la réponse 2.
- [ ] Le test distingue les deux types de message, sans comparer toute leur formulation.
- [ ] La réponse 3 prouve que les anciens messages ont disparu.
- [ ] Le test vérifie aussi les résultats du trajet et l'action de validation dans les trois cas.
- [ ] Le texte permet de comprendre chaque message sans les couleurs ni les icônes.
- [ ] Le test échoue si l'un des deux messages est volontairement masqué ou remplacé par l'autre.
- [ ] Le test échoue si la date de la réponse 2 est volontairement affichée en UTC.
- [ ] Le test échoue si un message bloque volontairement le trajet ou demande une confirmation pour l'afficher.
- [ ] Le nom du test contient `CASE_TRAIL_77`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
