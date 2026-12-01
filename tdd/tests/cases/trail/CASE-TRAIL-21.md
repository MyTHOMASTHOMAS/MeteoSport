# CASE-TRAIL-21 — Information manquante signalée sans valeur inventée

**Spécification :** `SPEC-TRAIL-05`
**Critère d'acceptation :** `AC-4` ; cas limites 1, 1 bis, 3, 3 bis, 4, 11 et 12
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Si une information manque ou est périmée, l'application le dit et n'invente rien
(`REQ-103`, `REQ-104`, `R-07`). Un sentier dont l'état n'a jamais été reçu reste
disponible par défaut (`R-02`), sauf si sa source est en panne (`P-16`). Les
messages et les distinctions entre ces situations suivent des décisions de l'équipe.
Si cette règle casse, un ancien état peut sembler actuel, ou une panne peut cacher
une fermeture ou un danger déjà connus. Pendant une panne, un état encore à jour
suit la décision `P-17`. Pour un sentier fermé, `P-17` s'écarte du cas limite 3 de
la spec : à valider par l'équipe et le client.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 07h00, heure de La Réunion
Et un trajet choisi qui emprunte les sentiers « S1 » à « S16 »
Et ces informations d'état :
  | sentier | source et dernier état reçu                   | forçage                                    |
  | S1      | en panne ; ouvert, le 13/01 à 06h00           | aucun                                      |
  | S2      | disponible ; fermé, le 13/01 à 06h00          | aucun                                      |
  | S3      | aucune source, aucun état                     | aucun                                      |
  | S4      | en panne ; ouvert, le 13/01 à 06h00           | fermé, le 14/01 à 18h00, sans limite       |
  | S5      | en panne ; ouvert, le 13/01 à 06h00           | aucun                                      |
  | S6      | disponible ; ouvert, le 15/01 à 06h00         | aucun                                      |
  | S7      | disponible ; fermé, le 15/01 à 06h00          | aucun                                      |
  | S8      | en panne ; ouvert, le 13/01 à 06h00           | fermé, terminé le 15/01 à 06h30            |
  | S9      | aucune source, aucun état                     | ouvert, retiré le 15/01 à 06h45            |
  | S10     | disponible ; ouvert, le 14/01 à 07h00         | aucun                                      |
  | S11     | en panne ; aucun état jamais reçu             | aucun                                      |
  | S12     | disponible ; aucun état jamais reçu           | aucun                                      |
  | S13     | en panne ; fermé, le 15/01 à 06h00            | aucun                                      |
  | S14     | en panne ; ouvert, le 15/01 à 06h00           | aucun                                      |
  | S15     | en panne ; fermé, le 14/01 à 07h00            | aucun                                      |
  | S16     | en panne ; fermé, le 13/01 à 06h00            | aucun                                      |
Et la règle « pluies récentes » de « S5 » est déclenchée
Et la prévision nécessaire à la règle « pluie forte » de « S6 » et « S7 » est indisponible

Quand un utilisateur connecté recherche ce trajet
Alors les résultats sont :
  | sentier | état                                               | date           | désactivé |
  | S1      | inconnu — source indisponible                      | 13/01 à 06h00  | non       |
  | S2      | inconnu — source indisponible                      | 13/01 à 06h00  | non       |
  | S3      | aucune information d'état — disponible par défaut  | aucune         | non       |
  | S4      | fermé                                              | 14/01 à 18h00  | oui       |
  | S5      | désactivé par une règle de sécurité                | 15/01 à 06h30  | oui       |
  | S6      | ouvert                                             | 15/01 à 06h00  | non       |
  | S7      | fermé                                              | 15/01 à 06h00  | oui       |
  | S8      | inconnu — source indisponible                      | 13/01 à 06h00  | non       |
  | S9      | aucune information d'état — disponible par défaut  | aucune         | non       |
  | S10     | ouvert                                             | 14/01 à 07h00  | non       |
  | S11     | inconnu — source indisponible                      | aucune         | non       |
  | S12     | aucune information d'état — disponible par défaut  | aucune         | non       |
  | S13     | fermé                                              | 15/01 à 06h00  | oui       |
  | S14     | inconnu — source indisponible                      | 15/01 à 06h00  | non       |
  | S15     | fermé                                              | 14/01 à 07h00  | oui       |
  | S16     | inconnu — source indisponible                      | 13/01 à 06h00  | non       |
Et pour « S1 », « S2 », « S8 », « S11 », « S14 » et « S16 », un message nomme le sentier et invite à vérifier son état avant de partir
Et pour « S5 », « S13 » et « S15 », un message nomme le sentier et indique que sa source d'état est indisponible
Et « S4 », « S7 », « S13 » et « S15 » portent une alerte de fermeture
Et la règle « pluie forte » de « S6 » et « S7 » est « non évaluable »
Et le message de chaque règle non évaluable nomme le sentier et la zone sans prévision
Et le message de « S6 » invite aussi à vérifier son état avant de partir
Et « S3 », « S9 » et « S12 » n'ont aucun message de source indisponible
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 07h00 (La Réunion, UTC+4) |
| Sentiers | seize sentiers de 1 km, plats et « facile », parcourus dans l'ordre |
| Panel pilote | `S5`, `S6` et `S7` seulement |
| Source d'état | source simulée distincte pour chaque sentier concerné |
| Début des pannes | le 15/01/2027 à 06h50, sauf pour `S11`, dont la source est en panne depuis le début |
| Âges maximaux | 24 h pour les états, 6 h pour les données de pluie (paramètres de test) |
| Règle « pluies récentes » | déclenchée si le cumul des dernières 24 heures dépasse 50 mm |
| Cumul de pluie de `S5` | 72 mm, donnée complète mise à jour le 15/01/2027 à 06h30 |
| Règle « pluie forte » | déclenchée si la pluie prévue dépasse 10 mm/h à l'heure de passage |
| Zone de `S6` et `S7` | « Cirque de Mafate », sans prévision pour le 15/01/2027 |
| Règles de test | marquées comme validées |
| Critères | départ à 08h00 (heure modifiée), aller simple, dénivelé accepté de 500 m, sans difficulté maximale |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Âge des états du 13/01 | 49 h : périmés | du 13/01 à 06h00 au 15/01 à 07h00 ; 49 > 24 |
| Âge des états de `S10` et `S15` | 24 h : à jour | la limite est incluse (`SPEC-METEO-06`, cas limite 1) |
| Âge des états de `S13` et `S14` | 1 h : à jour | 07h00 − 06h00 ≤ 24 h |
| `S13` et `S15` | fermés et désactivés malgré la panne | état « fermé » gardé jusqu'à l'âge maximal (`P-17`) |
| `S14` et `S16` | inconnus et non désactivés | « ouvert » n'est pas gardé pendant une panne ; l'état « fermé » de `S16` est périmé (49 > 24) |
| `S11` et `S12` | inconnu, puis disponible par défaut | aucun état reçu pour les deux, mais seule la source de `S11` est en panne (`P-16`) |
| Règle de `S5` | déclenchée | 72 > 50 mm ; donnée vieille de 30 min ≤ 6 h |
| Fin du forçage de `S8` et de `S9` | déjà passée | 06h30 < 07h00 et 06h45 < 07h00 |
| Sentiers désactivés | 5 sur 16 | `S4` (forçage), `S5` (règle), `S7`, `S13` et `S15` (fermetures à jour) |
| Sentiers « inconnu — source indisponible » | 6, dont 5 avec une date | `S1`, `S2`, `S8`, `S14` et `S16` avec une date ; `S11` sans date |
| Sentiers sans information d'état | 3, sans date | `S3`, `S9` et `S12` : aucun état reçu et aucune source en panne |
| Sentiers avec une règle non évaluable | 2 | `S6` et `S7` |
| Sentiers qui invitent à vérifier l'état | 7 | les 6 sentiers « inconnu » et `S6` |

## Ce que ce cas ne vérifie pas

- le nom d'un secteur distinct du sentier pour une information d'état : `SPEC-METEO-06` désigne le sentier lui-même ;
- la règle déclenchée malgré une information manquante, couverte en détail par `CASE-TRAIL-20` ;
- la zone ou l'heure manquante, couverte par `CASE-TRAIL-45` et `CASE-TRAIL-69` ;
- l'affichage des états et des messages, couvert par `CASE-TRAIL-68` ;
- les effets sur le trajet conseillé, couverts par `CASE-TRAIL-36` et `CASE-TRAIL-37` ;
- le rattachement d'un état au référentiel, couvert par `CASE-REF-34` ;
- la formulation exacte des messages d'indisponibilité.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_21_information_manquante_signalee`
**Fichier :** server/tests/tests-integration/trail/case-trail-21.test.ts

## Revue du test automatisé

- [ ] Le test utilise l'horloge injectée et des sources simulées, sans attente réelle.
- [ ] Tous les états reçus le sont à leur date, puis l'horloge avance et les pannes commencent le 15/01 à 06h50 ; le test ne change pas directement leur statut.
- [ ] La source de `S11` est en panne dès le début et ne lui envoie jamais d'état.
- [ ] Les forçages de `S8` et `S9` sont créés, puis leur fin ou leur retrait a lieu à l'heure prévue.
- [ ] Le test compare l'état, la date et le statut désactivé ou non des seize sentiers.
- [ ] Le test vérifie les messages de chaque sentier, y compris leur absence pour `S3`, `S9` et `S12`.
- [ ] Les données de `S3`, `S9`, `S11` et `S12` ne contiennent aucune date, même vide ou égale à l'heure du calcul.
- [ ] Les états de `S10` et `S15` ont exactement 24 heures et sont encore à jour.
- [ ] `S13` et `S14` ont la même date et une source en panne ; seul l'état reçu est différent.
- [ ] `S11` et `S12` n'ont reçu aucun état ; seule la disponibilité de leur source est différente.
- [ ] Pour `S6` et `S7`, la prévision est absente ; elle n'est pas remplacée par 0.
- [ ] Le test vérifie aussi qu'aucune valeur de pluie n'est renvoyée pour les passages sur `S6` et `S7`.
- [ ] Le test échoue si un état périmé, ouvert ou fermé, est volontairement présenté comme actuel.
- [ ] Le test échoue si, pendant une panne, l'état « fermé » encore à jour est volontairement abandonné ou si « ouvert » est gardé.
- [ ] Le test échoue si `S11` est volontairement disponible par défaut.
- [ ] Le test échoue si une panne ou une règle non évaluable annule volontairement une désactivation connue.
- [ ] Le test échoue si `S3`, `S9` ou `S12` est volontairement affiché comme « ouvert » ou « inconnu ».
- [ ] Le test échoue si une règle sans prévision est volontairement considérée comme respectée.
- [ ] Le nom du test contient `CASE_TRAIL_21`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
