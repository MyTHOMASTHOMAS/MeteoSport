# CASE-TRAIL-61 — Arrivée tardive signalée sans refuser la recherche

**Spécification :** `SPEC-TRAIL-01`
**Critère d'acceptation :** aucun AC dédié ; cas limite 8
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Une arrivée après minuit ne correspond plus à une sortie à la journée (`REQ-002`,
`R-18`). Une arrivée après le coucher du soleil peut être dangereuse : la signaler
est une décision de l'équipe, hors CDC. Si cette règle casse, l'utilisateur peut
partir sans savoir qu'il terminera de nuit. La recherche n'est pas refusée, car le
choix du trajet lui appartient. Ce signalement figure aussi dans `SPEC-CALC-01`
(cas limite 6), sans critère dédié.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 10h00, heure de La Réunion
Et un itinéraire de « A » à « B » dont la durée estimée est de 3 heures
Et un utilisateur connecté

Quand il recherche cet itinéraire avec un départ à 14h00
Alors la recherche est acceptée, avec une arrivée estimée le 15/01/2027 à 17h00
Et aucune arrivée tardive n'est signalée

Quand il recherche cet itinéraire avec un départ à 17h00
Alors la recherche est acceptée, avec une arrivée estimée le 15/01/2027 à 20h00
Et l'arrivée après le coucher du soleil est signalée
Et aucune arrivée après minuit n'est signalée

Quand il recherche cet itinéraire avec un départ à 22h00
Alors la recherche est acceptée, avec une arrivée estimée le 16/01/2027 à 01h00
Et l'arrivée après minuit est signalée comme hors du cadre d'une sortie à la journée
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 10h00 (La Réunion, UTC+4) |
| Fuseau du test | UTC |
| Itinéraire | un seul sentier ouvert de 15 km, plat, sans règle de sécurité |
| Vitesse de test | 5 km/h (VMA par défaut de 10 km/h × 50 %) |
| Coucher du soleil le 15/01/2027 | vers 19h05, calculé localement par l'application |
| Autres critères | aller simple, dénivelé accepté de 500 m, sans difficulté maximale |
| Heures de départ demandées | 14h00, 17h00 et 22h00, toutes modifiées par l'utilisateur |
| Données météo | disponibles et à jour pour le 15/01/2027 et le 16/01/2027 |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Durée estimée | 3 h | 15 km ÷ 5 km/h |
| Départ à 14h00 | arrivée à 17h00, rien à signaler | environ 2 h avant le coucher du soleil |
| Départ à 17h00 | arrivée à 20h00, coucher du soleil signalé | près de 1 h après le coucher et 4 h avant minuit |
| Départ à 22h00 | arrivée le 16/01/2027 à 01h00, minuit signalé | 22h00 + 3 h, soit 1 h après minuit |
| Départ de 22h00 et arrivée de 01h00 en UTC | 18h00 et 21h00, le 15/01/2027 | heures de La Réunion − 4 h : la date UTC ne change pas |
| Recherches refusées | 0 sur 3 | l'arrivée tardive est seulement signalée |

## Ce que ce cas ne vérifie pas

- le calcul du temps et des heures de passage, couvert par `CASE-CALC-01` et `CASE-CALC-04` ; `CASE-CALC-04` vérifie aussi le signalement dans le moteur, et ce cas vérifie la réponse complète sans refus ;
- une arrivée à l'heure exacte du coucher du soleil ou à minuit, que la spec ne définit pas ;
- un second signalement pour le coucher du soleil quand l'arrivée a lieu après minuit, que la spec ne précise pas ;
- une prévision qui ne couvre pas l'heure de passage, couverte par `CASE-METEO-18` et `CASE-TRAIL-45` ;
- une heure de départ modifiée déjà passée, couverte par `CASE-TRAIL-04` ;
- l'affichage des signalements, couvert par `CASE-TRAIL-77`, et leur formulation exacte.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_61_arrivee_tardive_signalee_sans_refus`
**Fichier :** server/tests/tests-integration/trail/case-trail-61.test.ts

## Revue du test automatisé

- [ ] Le test s'exécute en UTC et utilise l'horloge injectée, sans attente réelle.
- [ ] Le test fixe les règles de temps et les paramètres qui donnent 5 km/h.
- [ ] Le coucher du soleil est calculé par le code réel ; ce n'est pas une heure imposée par le test.
- [ ] Le test vérifie que les trois recherches renvoient l'itinéraire, la date et l'heure d'arrivée attendues.
- [ ] Le test vérifie qu'aucun des deux signalements n'apparaît pour l'arrivée à 17h00.
- [ ] Le test distingue le signalement du coucher du soleil de celui de minuit.
- [ ] Le test échoue si l'un des deux signalements est volontairement supprimé.
- [ ] Le test échoue si une arrivée tardive bloque volontairement la recherche.
- [ ] Le test échoue si le passage à minuit est volontairement déterminé en UTC.
- [ ] Le nom du test contient `CASE_TRAIL_61`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
