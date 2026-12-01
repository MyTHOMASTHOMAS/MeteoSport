# CASE-TRAIL-33 — Critères communs contrôlés et utilisés pour une suggestion

**Spécification :** `SPEC-TRAIL-04`
**Critère d'acceptation :** `AC-5` ; cas limites 6, 8 et 9
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Une suggestion de trace suit les mêmes règles que la recherche départ → arrivée
pour le départ, la date, l'heure et les filtres (`REQ-001`, `REQ-002`, `REQ-008`,
`REQ-010`, `R-18`, contrainte 4). À part le départ obligatoire, cette reprise est
une décision de l'équipe. Si cette règle casse, la trace peut être calculée pour un
autre jour, une autre heure ou des limites que l'utilisateur n'a pas choisies.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 07h30 et 45 secondes
Et un utilisateur connecté
Et une demande valide par distance et une autre par niveau, toutes deux acceptées

# Saisies refusées
Quand il renvoie chacune des deux demandes avec une seule erreur à la fois :
  | n° | champ concerné   | erreur                                       |
  | 1  | départ           | absent                                       |
  | 2  | départ           | à l'île Maurice                              |
  | 3  | heure de départ  | absente, alors qu'elle est indiquée modifiée |
  | 4  | heure de départ  | « 25:00 », modifiée                          |
  | 5  | heure de départ  | « matin », modifiée                          |
  | 6  | heure de départ  | 07h29, modifiée                              |
  | 7  | dénivelé accepté | 0                                            |
  | 8  | dénivelé accepté | -100                                         |
  | 9  | dénivelé accepté | « beaucoup »                                 |
Alors chaque demande est refusée avec un message qui indique le champ concerné
Et aucune réponse ne contient de trace

# Heure et date
Quand il renvoie la demande par distance avec 07h30, modifiée, puis avec 07h29, non modifiée
Alors les deux demandes sont acceptées avec un départ à 07h30
Quand il la renvoie avec la date du 16/01/2027, dans l'adresse puis dans le contenu
Alors les deux demandes sont acceptées
Et tous les passages sont datés du 15/01/2027

# Type de sortie et filtres
Quand il demande une trace de 4 à 6 km, avec un départ à 08h00 et ces critères :
  | n° | type         | dénivelé accepté | difficulté maximale |
  | 1  | aller simple | non saisi        | non saisie          |
  | 2  | aller simple | 250 m            | non saisie          |
  | 3  | aller simple | non saisi        | facile              |
  | 4  | aller-retour | non saisi        | non saisie          |
Alors les traces et leurs passages sont :
  | n° | trace | passages                                         |
  | 1  | S1    | 08h00 à 09h00                                    |
  | 2  | S2    | 08h00 à 09h06                                    |
  | 3  | S3    | 08h00 à 09h12                                    |
  | 4  | S4    | aller de 08h00 à 08h30, retour de 08h30 à 09h00   |
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 07h30 et 45 secondes (La Réunion, UTC+4) |
| `S1` | depuis `A` : 5 km, 400 m de dénivelé positif, « difficile » |
| `S2` | depuis `A` : 5,5 km, 200 m de dénivelé positif, « moyen » |
| `S3` | depuis `A` : 6 km, 300 m de dénivelé positif, « facile » |
| `S4` | depuis `A` : 2,5 km, 100 m de dénivelé positif, « facile » |
| Jonction déclarée et dénivelé négatif | `A`, commune aux quatre sentiers ; 0 m pour tous |
| Demande valide par distance | depuis `A`, 08h00 (modifiée), aller simple, de 4 à 6 km, sans filtre |
| Demande valide par niveau | mêmes critères, mais niveau « débutant » au lieu de la distance |
| Plage du niveau « débutant » | de 30 min à 1 h 30 (paramètre de test) |
| Vitesse de test | 5 km/h (VMA par défaut de 10 km/h × 50 %) ; le dénivelé n'a pas d'effet dans cette règle de test |
| Point à l'île Maurice | latitude −20,16, longitude 57,50 |
| États et météo | données à jour pour les 15 et 16/01/2027, sentiers ouverts, aucune règle de sécurité |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Demandes refusées | 18 | 9 erreurs × 2 modes |
| Heures 07h30 modifiée et 07h29 non modifiée | départ à 07h30 | comparaison à la minute, puis heure du serveur (`P-2`) |
| Date des passages | 15/01/2027 pour les 2 demandes | la date demandée est ignorée |
| Demande 1 | `S1` | 5 km, au milieu de la plage ; 5 ÷ 5 = 1 h |
| Demande 2 | `S2` | 400 et 300 m dépassent 250 m ; 5,5 ÷ 5 = 1 h 06 |
| Demande 3 | `S3` | seule trace « facile » de 4 à 6 km ; 6 ÷ 5 = 1 h 12 |
| Demande 4 | `S4`, 5 km au total | 2,5 × 2 : seul aller-retour de 4 à 6 km ; 30 min par sens |

## Ce que ce cas ne vérifie pas

- les mêmes contrôles pour la recherche départ → arrivée, couverts par `CASE-TRAIL-03` et `CASE-TRAIL-04` ;
- la plage de distance invalide, couverte par `CASE-TRAIL-41` ;
- la distance et le niveau envoyés ensemble, couverts par `CASE-TRAIL-52` ;
- l'heure, le type et les filtres envoyés par le formulaire, couverts par `CASE-TRAIL-67` ;
- le calcul réel du temps selon le dénivelé, couvert par `CASE-CALC-02` ;
- le choix entre plusieurs traces, couvert par `CASE-TRAIL-42` et `CASE-TRAIL-51` ;
- la formulation exacte des messages, la route et les codes de réponse.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_33_criteres_communs_de_la_suggestion`
**Fichier :** server/tests/tests-integration/trail/case-trail-33.test.ts

## Revue du test automatisé

- [ ] Le test utilise l'horloge injectée, fixée à 07h30 et 45 secondes à La Réunion.
- [ ] Les deux demandes valides renvoient une trace avant les essais refusés.
- [ ] Le test envoie les 9 erreurs dans chaque mode et ne change qu'un champ à la fois.
- [ ] Chaque message n'est pas vide et permet de reconnaître le champ concerné ; aucun refus ne contient de trace.
- [ ] Le test lit l'heure de départ et la date dans les passages, et pas seulement dans les critères renvoyés.
- [ ] Le test vérifie les sentiers et les heures avant arrondi dans les quatre dernières demandes.
- [ ] La demande 1 prouve que les deux filtres sont facultatifs.
- [ ] Les demandes 2 et 3 prouvent que chaque filtre est réellement utilisé.
- [ ] Le test échoue si l'un des 9 contrôles est volontairement supprimé dans un seul des deux modes.
- [ ] Le test échoue si une autre date est volontairement utilisée ou refusée.
- [ ] Le test échoue si l'heure, le type de sortie ou l'un des filtres est volontairement ignoré.
- [ ] Le test échoue si une heure non modifiée est volontairement refusée.
- [ ] Le nom du test contient `CASE_TRAIL_33`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
