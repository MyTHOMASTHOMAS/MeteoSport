# CASE-TRAIL-04 — Saisie incomplète ou invalide : recherche refusée

**Spécification :** `SPEC-TRAIL-01`
**Critère d'acceptation :** `AC-4` ; cas limites 1 à 4 et 6
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Le serveur ne construit un itinéraire qu'avec des critères complets et valides, à
La Réunion (`REQ-001`, `REQ-002`, contrainte 4). Refuser une heure modifiée déjà
passée et exiger un dénivelé positif sont des décisions de l'équipe. Refuser un
aller-retour vers le point de départ est la décision `P-14` : il ferait 0 km. Si
cette règle casse, l'utilisateur peut recevoir un itinéraire qui ne correspond pas
à sa demande. Une heure non modifiée ne doit jamais être refusée parce que la minute a
changé pendant l'envoi.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 07h30 et 45 secondes
Et un itinéraire possible de « A » à « B »
Et un utilisateur connecté
Et une recherche valide, acceptée, de « A » à « B »

# Saisies refusées
Quand il renvoie cette recherche avec une seule erreur à la fois :
  | n° | champ concerné   | erreur                                         |
  | 1  | départ           | absent                                         |
  | 2  | arrivée          | absente                                        |
  | 3  | arrivée          | identique au départ « A », en aller simple     |
  | 4  | arrivée          | identique au départ « A », en aller-retour     |
  | 5  | départ           | à l'île Maurice                                |
  | 6  | arrivée          | à l'île Maurice                                |
  | 7  | heure de départ  | absente, alors qu'elle est indiquée modifiée   |
  | 8  | heure de départ  | « 25:00 », modifiée                            |
  | 9  | heure de départ  | « matin », modifiée                            |
  | 10 | heure de départ  | 07h29, modifiée                                |
  | 11 | dénivelé accepté | absent                                         |
  | 12 | dénivelé accepté | 0                                              |
  | 13 | dénivelé accepté | -100                                           |
  | 14 | dénivelé accepté | « beaucoup »                                   |
Alors chaque recherche est refusée avec un message qui indique le champ concerné
Et le message de l'essai 3 invite à choisir l'aller-retour ou une autre arrivée
Et celui de l'essai 4 invite à choisir une autre arrivée ou la suggestion de trace
Et aucune réponse ne contient d'itinéraire

# Heures acceptées
Quand il renvoie la recherche valide avec 07h30, indiquée comme modifiée
Alors elle est acceptée avec un départ à 07h30
Quand il la renvoie avec 07h29, indiquée comme non modifiée
Alors elle est acceptée avec un départ à 07h30
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 07h30 et 45 secondes (La Réunion, UTC+4) |
| Recherche valide | de « A » à « B », aller simple, 08h00 modifiée, dénivelé accepté de 500 m |
| Itinéraire de « A » à « B » | un sentier officiel balisé de 5 km, avec 300 m de dénivelé positif |
| Points « A » et « B » | deux points différents de La Réunion, sur ce sentier |
| Point à l'île Maurice | latitude −20,16, longitude 57,50 |
| Nombre d'erreurs par essai | 1 ; tous les autres champs gardent leur valeur valide |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Saisies refusées | 14 | 6 pour les lieux + 4 pour l'heure + 4 pour le dénivelé |
| Réponses contenant un itinéraire parmi les refus | 0 sur 14 | aucune construction après un refus |
| Longueur de l'aller-retour de l'essai 4 | 0 km : refusé | 2 × 0, car le retour suit le même tracé (décision `P-14` du [sommaire](./sommaire.md)) |
| Heure modifiée 07h29 | refusée | 07h29 < 07h30, minute en cours |
| Heure modifiée 07h30 | acceptée, départ à 07h30 | comparaison à la minute : 07h30 = 07h30 (décision `P-2`) |
| Heure non modifiée 07h29 | acceptée, départ à 07h30 | le serveur la remplace par la minute en cours (décision `P-2`) |

## Ce que ce cas ne vérifie pas

- les messages et les champs signalés à l'écran, couverts par `CASE-TRAIL-62` ;
- l'heure envoyée par le formulaire, couverte par `CASE-TRAIL-01` ;
- une autre date que celle du jour, couverte par `CASE-TRAIL-03` ;
- un point de La Réunion trop éloigné des sentiers, couvert par `CASE-TRAIL-39` ;
- les saisies invalides du mode suggestion, couvertes par `CASE-TRAIL-33` et `CASE-TRAIL-41` ;
- plusieurs erreurs dans une même demande ;
- l'accès sans compte, couvert par `CASE-AUTH-11` ;
- le contour précis de l'île, la façon de saisir un lieu, la formulation exacte des messages, la route et les codes de réponse.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_04_saisie_invalide_refusee`
**Fichier :** server/tests/tests-integration/trail/case-trail-04.test.ts

## Revue du test automatisé

- [ ] Le test utilise l'horloge injectée, fixée à 07h30 et 45 secondes à La Réunion.
- [ ] La recherche valide est d'abord acceptée avec un itinéraire : les refus ne viennent donc pas d'un autre problème.
- [ ] Le test effectue les 14 essais et ne change qu'un champ à la fois ; à l'essai 4, il choisit aussi l'aller-retour.
- [ ] Le test vérifie que chaque refus contient un message non vide, qui permet de reconnaître le champ concerné.
- [ ] Le test distingue les messages des essais 3 et 4 et vérifie les deux solutions proposées par chacun.
- [ ] Le test vérifie qu'aucun refus ne contient d'itinéraire, de parcours proche ni de trajet conseillé.
- [ ] Le test lit l'heure de départ utilisée dans le résultat des deux demandes acceptées.
- [ ] Le test échoue si l'un des 14 contrôles est volontairement supprimé.
- [ ] Le test échoue si les secondes sont volontairement prises en compte dans la comparaison des heures.
- [ ] Le test échoue si une heure non modifiée est volontairement refusée ou utilisée sans être remplacée.
- [ ] Le nom du test contient `CASE_TRAIL_04`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
