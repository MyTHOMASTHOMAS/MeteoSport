# CASE-GPX-14 — Sentiers signalés dans la mention et relecture au téléchargement

**Spécification :** `SPEC-GPX-02`
**Critère d'acceptation :** `AC-8`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Entre la validation et le téléchargement, un sentier peut fermer, sa source peut
tomber, le verdict peut se dégrader. Le téléchargement relit donc l'état, le verdict et
les vigilances (décision du 30/11/2026). Un sentier devenu fermé ou désactivé annule la
validation et aucun fichier n'est produit. Un trajet conseillé dont un sentier passe à
`état inconnu` est annulé et recalculé ; un trajet choisi dans ce cas, ou un verdict
dégradé, demande une nouvelle confirmation. Le fichier nomme les sentiers signalés
fermés ou désactivés à la date de préparation, sans l'auteur ni le motif d'un forçage
(`R-08`). Si cette règle casse, le fichier part avec un sentier fermé depuis le matin
sans que personne ne le sache.

## Cas

```gherkin
Étant donné Julien connecté
Et chacune des situations ci-dessous, avec un tracé validé à 06h00 et un téléchargement à 06h20
  | n° | tracé validé     | état à la validation                         | changement à 06h10                          |
  | 1  | trajet choisi    | S1, S2 ouverts, verdict favorable            | S2 forcé fermé par l'administrateur          |
  | 2  | trajet conseillé | S1, S3 ouverts, verdict favorable            | S3 désactivé par sa règle de sécurité        |
  | 3  | trajet conseillé | S1, S3 ouverts, verdict favorable            | source d'état de S3 indisponible             |
  | 4  | trajet choisi    | S1, S2 ouverts, verdict favorable            | source d'état de S1 indisponible             |
  | 5  | trajet choisi    | S1, S2 ouverts, verdict favorable            | verdict devenu « à risque »                  |
  | 6  | trajet choisi    | S1, S2 ouverts, verdict favorable            | vigilance officielle majeure sur le secteur  |
  | 7  | trajet choisi    | S2 forcé fermé, validé après confirmation    | aucun                                        |
  | 8  | trajet choisi    | S1, S2 ouverts, verdict favorable            | aucun                                        |
Quand Julien demande le fichier sans nouvelle confirmation
Alors les situations 1 à 6 ne produisent aucun fichier
Et les situations 1, 2 et 3 annulent la validation, avec un trajet conseillé recalculé pour 2 et 3
Et les situations 4, 5 et 6 demandent une nouvelle confirmation après rappel, la validation restant en place
Et les situations 7 et 8 produisent le fichier
Et la mention du fichier de la situation 7 nomme S2, sans « Travaux ONF » ni « admin@exemple.re »
Et la mention du fichier de la situation 8 ne nomme aucun sentier
Quand Julien confirme les situations 4, 5 et 6
Alors le fichier est produit
Et la mention du fichier de la situation 4 ne nomme pas S1, qui n'est ni fermé ni désactivé
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re` |
| Trajet choisi | S1 puis S2 |
| Trajet conseillé (situations 2 et 3) | S1 puis S3, affiché parce que S2 est désactivé dans ces situations |
| Forçage de S2 | état fermé, auteur `admin@exemple.re`, motif « Travaux ONF » |
| Validation | 15/01/2027 à 06h00 (La Réunion) |
| Changement | 15/01/2027 à 06h10 |
| Téléchargement | 15/01/2027 à 06h20 |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Situations sans fichier à la première demande | 6 sur 8 | situations 1 à 6 |
| Validations annulées | 3 | 1 (sentier devenu fermé), 2 (trajet conseillé désactivé), 3 (trajet conseillé à état inconnu) |
| Trajets conseillés recalculés empruntant S3 | 0 sur 2 | situations 2 et 3 |
| Nouvelles confirmations demandées, validation conservée | 3 | 4 (trajet choisi à état inconnu), 5 (verdict), 6 (vigilance) |
| Fichiers produits sans nouvelle confirmation | 2 | situation 7 (état inchangé depuis la validation) et 8 (témoin) |
| Fichiers produits après confirmation | 3 sur 3 | situations 4, 5 et 6 |
| Sentiers nommés dans la mention de la situation 7 | S2 | fermé à la date de préparation |
| « Travaux ONF » ou `admin@exemple.re` dans les réponses et les fichiers | 0 | auteur et motif jamais montrés (`R-08`) |
| Fichier après l'annulation de la situation 1, à une seconde demande | 0 | plus aucun tracé validé |

## Ce que ce cas ne vérifie pas

- la relecture au moment de la validation, couverte par `CASE-GPX-06` ;
- la réévaluation de la source des points d'eau, couverte par `CASE-GPX-11` ;
- le choix du nouveau trajet conseillé, couvert par le domaine `TRAIL` (`SPEC-TRAIL-07`) ;
- l'écran « Validation annulée » de l'interface (maquette `ECR-TRAIL-05`, écran C) ;
- le moyen de transmettre la nouvelle confirmation au téléchargement, non fixé par les signatures (sommaire, § 4) : la fiche demande seulement qu'aucun fichier ne parte sans elle.

---

## Test automatisé

**Nom attendu :**
`test_CASE_GPX_14_relecture_au_telechargement_et_sentiers_signales`
**Fichier :** server/tests/tests-integration/gpx/case-gpx-14.test.ts

## Revue du test automatisé

- [ ] Le test prépare chaque situation dans une session neuve (`test.each`).
- [ ] Le test fait chaque changement par les sources simulées, le forçage ou l'horloge, entre la validation et le téléchargement.
- [ ] Le test vérifie, après les situations 1 à 3, qu'une seconde demande ne remet aucun fichier.
- [ ] Le test vérifie, après les situations 4 à 6, que le tracé validé est toujours en session.
- [ ] Le test cherche l'auteur et le motif du forçage dans les réponses et dans les fichiers.
- [ ] Le test garde la situation 8 comme témoin.
- [ ] Le test échoue si le téléchargement volontairement se fie à l'instantané de la validation sans relire l'état.
- [ ] Le test échoue si le motif du forçage est volontairement ajouté à la mention.
- [ ] Le nom du test contient `CASE_GPX_14`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
