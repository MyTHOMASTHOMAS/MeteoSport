# CASE-TRAIL-19 — Forçage prioritaire jusqu'à son échéance ou son retrait

**Spécification :** `SPEC-TRAIL-05`
**Critère d'acceptation :** `AC-2` ; cas limites 1, 1 bis et 7
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Un forçage remplace l'état reçu de la source jusqu'à son échéance ou son retrait
(`REQ-021`, `R-08`). Si cette règle casse, un sentier fermé par l'administrateur
peut être présenté comme ouvert, ou un ancien forçage peut rester actif. L'auteur
et le motif ne sont jamais envoyés à l'utilisateur, par décision de l'équipe.

## Cas

```gherkin
Étant donné un trajet choisi de « A » à « C », par « S1 », puis « S2 »
Et le 15/01/2027 à 06h00, la source déclare « S1 » ouvert et « S2 » fermé
Et le 14/01/2027 à 18h00, Paul a forcé « S1 » à l'état fermé jusqu'au 15/01/2027 à 18h00
Et le 14/01/2027 à 18h30, Paul a forcé « S2 » à l'état ouvert, sans limite
Et aucune règle de sécurité n'est déclenchée
Et Julien est connecté sans le rôle administrateur

Quand ces événements ont lieu le 15/01/2027 :
  | heure | événement                                        |
  | 09h00 | la source envoie de nouveau « ouvert » pour « S1 » |
  | 12h00 | Paul retire le forçage de « S2 »                   |
Et que Julien recherche ce trajet et ouvre la page de chaque sentier à chaque heure indiquée
Alors, dans le trajet, les états et leurs dates sont :
  | heure | S1                         | S2                          |
  | 10h00 | fermé, le 14/01 à 18h00     | ouvert, le 14/01 à 18h30     |
  | 12h00 | fermé, le 14/01 à 18h00     | fermé, le 15/01 à 06h00      |
  | 17h59 | fermé, le 14/01 à 18h00     | fermé, le 15/01 à 06h00      |
  | 18h00 | ouvert, le 15/01 à 09h00    | fermé, le 15/01 à 06h00      |
Et seuls les sentiers fermés ont une alerte de fermeture
Et aucune réponse envoyée à Julien ne contient l'auteur ni le motif d'un forçage
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | réglée sur chaque heure du cas (La Réunion, UTC+4) |
| Auteur des forçages | Paul, `paul@exemple.re`, rôles utilisateur et administrateur |
| Compte de Julien | `julien@exemple.re`, rôle utilisateur seulement |
| Motif du forçage de `S1` | « MOTIF-INTERNE-4827 » |
| Motif du forçage de `S2` | « MOTIF-INTERNE-9163 » |
| `S1` et `S2` | 1 km chacun, plats, « facile », hors panel pilote |
| Jonction déclarée | `B`, commune à `S1` et `S2` |
| Source d'état des sentiers | simulée, disponible pendant tout le cas |
| Âge maximal d'un état | 24 h (paramètre de test) |
| Critères de chaque recherche | heure de départ non modifiée, aller simple, dénivelé accepté de 500 m, sans difficulté maximale |
| À 12h00 | le retrait a lieu avant la recherche |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| `S1` après le nouvel état reçu à 09h00 | toujours fermé | le forçage est en cours jusqu'à 18h00 |
| `S1` à 17h59 | fermé | 17h59 < 18h00 |
| `S1` à 18h00 | ouvert, reçu à 09h00 | un forçage n'est plus en cours à son heure exacte d'échéance (`ADR-002`) ; âge de l'état : 9 h |
| `S2` à 12h00 | fermé, reçu à 06h00 | le forçage vient d'être retiré ; âge de l'état : 6 h |
| `S2` à 18h00 | fermé, encore à jour | 18h00 − 06h00 = 12 h ≤ 24 h |
| Sentiers fermés dans le trajet à 10h00, 12h00, 17h59 et 18h00 | 1, 2, 2 et 1 | `S1` ; `S1` et `S2` ; `S1` et `S2` ; `S2` |
| Réponses contenant une information interne de Paul | 0 | 4 recherches et 8 pages vérifiées |

## Ce que ce cas ne vérifie pas

- la création, le retrait et l'enregistrement d'un forçage par l'administrateur, couverts par `CASE-ADMIN-02` ;
- la fin d'un forçage sans source à jour ou sans donnée reçue, couverte par `CASE-TRAIL-21` ;
- un forçage « ouvert » avec une règle déclenchée, couvert par `CASE-TRAIL-35` ;
- le forçage pendant une panne de la source, couvert par `CASE-TRAIL-21` ;
- les textes d'explication ; `CASE-TRAIL-35` vérifie qu'ils ne contiennent ni l'auteur ni le motif ;
- l'état affiché sur la page d'un sentier, que la spec ne demande pas ;
- l'état « fermé » et la date du forçage à l'écran, couverts par `CASE-TRAIL-68`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_19_forcage_prioritaire_jusqu_a_sa_fin`
**Fichier :** server/tests/tests-integration/trail/case-trail-19.test.ts

## Revue du test automatisé

- [ ] Le test utilise l'horloge injectée et une source d'état simulée, sans attente réelle.
- [ ] Le test enregistre les états reçus et les forçages avec leurs dates, puis les laisse changer dans l'ordre du cas.
- [ ] Paul crée et retire les forçages avec son compte ; Julien fait toutes les consultations avec le sien.
- [ ] Après chaque changement d'heure, le test vérifie l'état et la date de `S1` et `S2` dans le trajet. Les pages des sentiers servent seulement à chercher l'auteur et le motif.
- [ ] Le test prouve que l'état reçu à 09h00 est enregistré, mais utilisé seulement à la fin du forçage de `S1`.
- [ ] Le test vérifie la présence et l'absence des alertes de fermeture dans chaque trajet.
- [ ] Les forçages, leur auteur et leurs motifs sont bien enregistrés en base avant les consultations.
- [ ] Le test cherche les motifs, l'adresse et l'identifiant interne de Paul dans toutes les réponses complètes envoyées à Julien.
- [ ] Le test échoue si l'état reçu remplace volontairement un forçage en cours.
- [ ] Le test échoue si un forçage reste volontairement actif à 18h00, ou après son retrait à 12h00.
- [ ] Le test échoue si l'auteur ou le motif est volontairement ajouté à une réponse.
- [ ] Le nom du test contient `CASE_TRAIL_19`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
