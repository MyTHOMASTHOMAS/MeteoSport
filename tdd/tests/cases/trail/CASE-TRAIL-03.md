# CASE-TRAIL-03 — Autre date demandée : recherche faite pour le jour même

**Spécification :** `SPEC-TRAIL-01`
**Critère d'acceptation :** `AC-3` ; cas limite 5
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

La recherche porte toujours sur le jour même (`REQ-001`, `R-18`). Une autre date,
ajoutée à la demande ou venant d'un ancien lien, est ignorée sans bloquer la
recherche. Si cette règle casse, l'utilisateur peut préparer sa sortie avec la
météo d'un autre jour.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 02h30, heure de La Réunion
Et un itinéraire de « A » à « B », dans une zone où la pluie prévue change chaque jour
Et un utilisateur connecté
Et le résultat d'une recherche de « A » à « B » sans date, avec un départ à 07h00

Quand il envoie la même recherche en ajoutant <date demandée> dans <emplacement>
Alors la recherche est acceptée
Et toutes les heures de passage sont datées du 15/01/2027
Et la pluie prévue pour chaque passage est de 2 mm/h
Et le résultat est identique à celui de la recherche sans date

Exemples :
  | date demandée | emplacement            |
  | 14/01/2027    | l'adresse de la demande |
  | 14/01/2027    | le contenu de la demande |
  | 16/01/2027    | l'adresse de la demande |
  | 16/01/2027    | le contenu de la demande |
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 02h30 (La Réunion, UTC+4) |
| Fuseau du test | UTC |
| Critères | de « A » à « B », aller simple, départ à 07h00 (heure modifiée), dénivelé accepté de 500 m |
| Itinéraire | un seul sentier de 5 km, plat, dans une seule zone météo |
| Vitesse de test | 5 km/h (VMA par défaut de 10 km/h × 50 %) |
| Pluie prévue de 07h00 à 08h59 le 15/01/2027 | 2 mm/h |
| Pluie prévue de 07h00 à 08h59 le 16/01/2027 | 9 mm/h |
| Pluie prévue de 07h00 à 08h59 le 14/01/2027 | 5 mm/h, dans une ancienne prévision encore enregistrée |
| Données météo utilisées | reçues le 15/01/2027 à 02h00, encore à jour |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Horloge injectée en UTC | 14/01/2027 à 22h30 | 02h30 − 4 h : la date UTC est celle de la veille |
| Durée estimée | 1 h | 5 km ÷ 5 km/h |
| Passage estimé | de 07h00 à 08h00, le 15/01/2027 | 07h00 + 1 h |
| Pluie prévue pour les passages | 2 mm/h | prévision du 15/01/2027, et non 5 ou 9 mm/h |
| Demandes avec une autre date | 4 acceptées | 2 dates × 2 emplacements |
| Résultats différents de la recherche sans date | 0 sur 4 | la date demandée est toujours ignorée |

## Ce que ce cas ne vérifie pas

- la date affichée et non modifiable dans le formulaire, couverte par `CASE-TRAIL-01` ;
- la même règle pour une suggestion de trace, couverte par `CASE-TRAIL-33` ;
- la prévision utilisée pour chaque tronçon et chaque créneau, couverte par `CASE-METEO-16` ;
- le calcul des heures de passage, couvert par `CASE-CALC-04` ;
- une date dont le format est invalide, que la spec ne mentionne pas ;
- une recherche faite au moment exact du changement de jour ;
- la route, les noms des champs et le code de réponse.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_03_autre_date_ramenee_au_jour_meme`
**Fichier :** server/tests/tests-integration/trail/case-trail-03.test.ts

## Revue du test automatisé

- [ ] Le test s'exécute en UTC, avec l'horloge injectée fixée au 15/01/2027 à 02h30 à La Réunion.
- [ ] Les prévisions des trois jours sont bien enregistrées avant les recherches.
- [ ] Le test obtient d'abord un résultat complet sans envoyer de date.
- [ ] Le test vérifie que la recherche sans date utilise elle aussi la date et la pluie du 15/01/2027.
- [ ] Le test essaie chaque date dans chaque emplacement, avec les mêmes autres critères.
- [ ] Le test compare les itinéraires et tous leurs résultats, sans tenir compte des éléments techniques propres à chaque réponse, comme un identifiant de demande.
- [ ] Le test vérifie la date et la pluie de chaque passage, et pas seulement que la demande est acceptée.
- [ ] Le test échoue si une date demandée est volontairement utilisée.
- [ ] Le test échoue si une autre date est volontairement refusée.
- [ ] Le test échoue si le jour même est volontairement calculé en UTC ou avec l'heure du poste.
- [ ] Le nom du test contient `CASE_TRAIL_03`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
