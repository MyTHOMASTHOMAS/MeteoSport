# CASE-GPX-03 — Confirmation exigée après rappel des alertes et du verdict

**Spécification :** `SPEC-GPX-01`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Un tracé qui contient un sentier fermé ou désactivé, dont le verdict n'est pas
favorable ou qui traverse un secteur sous vigilance officielle majeure ne se valide
qu'après une confirmation explicite, une fois les alertes et le verdict rappelés
(décision d'équipe du 30/11/2026, `REQ-004`, `REQ-029`, `R-02`, `R-19`). Une alerte
administrateur `R-11` seule, sur un sentier ouvert à verdict favorable, ne demande pas de
confirmation. Si cette règle casse, l'utilisateur emporte un parcours dangereux sans
l'avoir accepté en connaissance de cause, ou doit confirmer pour un simple signalement.

## Cas

```gherkin
Étant donné Julien connecté
Et chacune des situations ci-dessous, préparée dans une nouvelle session
  | n° | tracé           | situation                                                        |
  | 1  | trajet choisi   | S2 désactivé par sa règle « radier submersible », verdict à risque |
  | 2  | trajet choisi   | S3 forcé fermé par l'administrateur, verdict à risque (SPEC-CALC-06 cas limite 8) |
  | 3  | trajet conseillé| sentiers ouverts, verdict à risque                                 |
  | 4  | trajet conseillé| sentiers ouverts, verdict défavorable                              |
  | 5  | trajet choisi   | sentiers ouverts, vigilance officielle majeure sur le secteur      |
  | 6  | parcours proche | sentiers ouverts, verdict à risque                                 |
  | 7  | trajet choisi   | S2 désactivé et alerte R-11 « éboulement signalé » en cours sur S4 |
  | 8  | trajet choisi   | sentiers ouverts, verdict favorable, alerte R-11 « éboulement signalé » sur S4 |
Quand Julien demande la validation sans confirmer
Alors les situations 1 à 7 renvoient « confirmation requise » avec le rappel des alertes et du verdict
Et aucun tracé n'est validé pour ces situations
Et la situation 8 est validée directement
Quand Julien renouvelle la demande en confirmant, pour les situations 1 à 7
Alors le tracé est validé
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re` |
| Règle de S2 | « radier submersible », déclenchée à l'heure estimée de passage |
| Forçage de S3 | état fermé, en cours, auteur `admin@exemple.re`, motif « Travaux ONF » |
| Alerte `R-11` sur S4 | « éboulement signalé », en cours jusqu'au 20/01/2027 |
| Vigilance de la situation 5 | vigilance officielle majeure en cours sur le secteur traversé |
| Heure de la demande | 15/01/2027 à 06h00 (La Réunion) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Réponses « confirmation requise » | 7 sur 8 | situations 1 à 7 : sentier fermé/désactivé, verdict non favorable ou vigilance majeure |
| Tracés validés sans confirmation | 1 sur 8 | situation 8 : alerte `R-11` seule, sentier ouvert, verdict favorable |
| Tracés validés après confirmation | 7 sur 7 | la confirmation explicite suffit |
| Rappel de S2 dans les situations 1 et 7 | 2 sur 2 | sentier désactivé du tracé |
| Rappel de l'alerte « éboulement signalé » dans la situation 7 | 1 | alerte `R-11` en cours sur le tracé |
| Verdict rappelé dans les situations 1 à 7 | 7 sur 7 | à risque, défavorable, ou plafonné par la vigilance |
| Alerte prioritaire rappelée dans la situation 5 | 1 | vigilance officielle majeure (`R-19`) |
| « Travaux ONF » ou `admin@exemple.re` dans les réponses | 0 | auteur et motif d'un forçage jamais montrés (`R-08`) |

## Ce que ce cas ne vérifie pas

- un changement d'état ou de verdict entre l'affichage et la validation, couvert par `CASE-GPX-06` ;
- le calcul du verdict et de l'état des sentiers, couverts par les domaines `CALC` et `TRAIL` ;
- la fenêtre de confirmation de l'interface (maquette `ECR-TRAIL-05`, écran A) ;
- la session expirée au moment de valider, couverte par `CASE-AUTH-14` (délégation de la spec).

---

## Test automatisé

**Nom attendu :**
`test_CASE_GPX_03_confirmation_exigee_apres_rappel_alertes_verdict`
**Fichier :** server/tests/tests-integration/gpx/case-gpx-03.test.ts

## Revue du test automatisé

- [ ] Le test prépare chaque situation dans une session neuve (`test.each`).
- [ ] Le test obtient les états, le verdict et les vigilances par les sources simulées et le forçage, sans écrire le résultat attendu à la place des moteurs.
- [ ] Le test vérifie qu'aucun tracé n'est en session après une réponse « confirmation requise ».
- [ ] Le test vérifie le contenu du rappel : sentiers concernés, verdict, alerte prioritaire et alertes `R-11`.
- [ ] Le test cherche l'auteur et le motif du forçage dans toutes les réponses.
- [ ] Le test échoue si la confirmation est volontairement exigée pour une alerte `R-11` seule.
- [ ] Le test échoue si le trajet conseillé est volontairement dispensé de confirmation quand son verdict n'est pas favorable.
- [ ] Le nom du test contient `CASE_GPX_03`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
